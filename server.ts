import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT) || 3000;
const PDF_MAX_QUESTIONS = 25;
const MAX_SINGLE_FILE_BYTES = 20 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);

interface UploadedFileInput {
  data: string;
  mimeType: string;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedFirebaseUser;
  authToken?: string;
}

interface FirebaseServerMeta {
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;
const adminStatusCache = new Map<string, { isAdmin: boolean; expiresAt: number }>();
const ocrRateLimitMap = new Map<string, number[]>();

function getFirebaseServerMeta(): FirebaseServerMeta {
  let fileCfg: { projectId?: string; firestoreDatabaseId?: string } = {};
  const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
  try {
    if (fs.existsSync(configPath)) {
      fileCfg = JSON.parse(fs.readFileSync(configPath, 'utf-8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
    }
  } catch {
    // ignore invalid local config file
  }

  const projectId = (
    process.env.FIREBASE_PROJECT_ID ||
    process.env.VITE_FIREBASE_PROJECT_ID ||
    fileCfg.projectId ||
    ''
  ).trim();
  const firestoreDatabaseId = (
    process.env.FIREBASE_FIRESTORE_DATABASE_ID ||
    process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID ||
    fileCfg.firestoreDatabaseId ||
    '(default)'
  ).trim();

  return { projectId, firestoreDatabaseId };
}

function getAllowedOrigins(req: Request): Set<string> {
  const allowed = new Set<string>();
  const hostHeader = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
  const protoHeader = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  if (hostHeader) {
    allowed.add(`${protoHeader}://${hostHeader}`);
    allowed.add(`https://${hostHeader}`);
    allowed.add(`http://${hostHeader}`);
  }

  const envOrigins = [
    process.env.APP_URL || '',
    ...(process.env.ALLOWED_ORIGINS || '').split(','),
  ];
  for (const raw of envOrigins) {
    const cleaned = raw.trim().replace(/\/$/, '');
    if (cleaned.startsWith('https://') || cleaned.startsWith('http://')) {
      try {
        allowed.add(new URL(cleaned).origin);
      } catch {
        // ignore malformed origin
      }
    }
  }
  return allowed;
}

// Security headers & strict origin-verified CORS (never wildcard '*')
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

  const origin = req.get('origin');
  if (origin) {
    const allowed = getAllowedOrigins(req);
    if (allowed.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    } else if (req.method === 'OPTIONS' || req.path.startsWith('/api/')) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return;
    }
  }

  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

const defaultJsonParser = express.json({ limit: '1mb' });
const ocrJsonParser = express.json({ limit: '35mb' });

function decodeBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '=');
  return Buffer.from(padded, 'base64');
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedCerts && cachedCerts.expiresAt > now) {
    return cachedCerts.certs;
  }

  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com',
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch token verification certificates.');
  }

  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? Math.min(86400, Math.max(60, Number(maxAgeMatch[1]))) : 3600;
  cachedCerts = { certs, expiresAt: now + maxAgeSec * 1000 };
  return certs;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const { projectId } = getFirebaseServerMeta();
  if (!projectId) {
    throw new Error('Firebase project ID is not configured on the server.');
  }

  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid authentication token.');
  }

  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8')) as {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    auth_time?: number;
    email?: string;
    email_verified?: boolean;
  };

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token signature algorithm.');
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Token signing key not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = decodeBase64Url(sigB64);
  if (!verifier.verify(certPem, sigBuf)) {
    throw new Error('Token signature verification failed.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId || payload.iss !== expectedIssuer) {
    throw new Error('Token audience or issuer mismatch.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length < 1 || payload.sub.length > 128) {
    throw new Error('Token subject is invalid.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Authentication session expired. Please sign in again.');
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Token issued-at timestamp is invalid.');
  }
  if (typeof payload.auth_time !== 'number' || payload.auth_time > nowSec + 300) {
    throw new Error('Token auth_time is invalid.');
  }
  if (payload.email_verified !== true) {
    throw new Error('Verified email is required.');
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: true,
  };
}

async function verifyAdminAccess(user: VerifiedFirebaseUser, rawIdToken: string): Promise<boolean> {
  const configuredAdminEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  if (configuredAdminEmail && user.email.trim().toLowerCase() === configuredAdminEmail) {
    return true;
  }

  const cached = adminStatusCache.get(user.uid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.isAdmin;
  }

  const { projectId, firestoreDatabaseId } = getFirebaseServerMeta();
  if (!projectId) return false;

  const dbSegment = encodeURIComponent(firestoreDatabaseId || '(default)');
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${dbSegment}/documents`;

  let isAdmin = false;
  try {
    // 1. Check /admins/{uid} document using caller's verified token
    const adminDocResp = await fetch(`${baseUrl}/admins/${encodeURIComponent(user.uid)}`, {
      headers: { Authorization: `Bearer ${rawIdToken}` },
    });
    if (adminDocResp.ok) {
      isAdmin = true;
    } else {
      // 2. Verify against Firestore security rules' admin-only draft test query
      const queryResp = await fetch(`${baseUrl}:runQuery`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${rawIdToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'tests' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'draft' },
              },
            },
            limit: 1,
          },
        }),
      });
      isAdmin = queryResp.ok;
    }
  } catch {
    isAdmin = false;
  }

  adminStatusCache.set(user.uid, { isAdmin, expiresAt: Date.now() + 60_000 });
  return isAdmin;
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length > 20 && token.length < 16384 ? token : null;
}

async function requireVerifiedAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  try {
    req.authUser = await verifyFirebaseIdToken(token);
    req.authToken = token;
    next();
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid authentication token.';
    res.status(401).json({ error: msg });
  }
}

async function requireAdminAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  await requireVerifiedAuth(req, res, async () => {
    if (!req.authUser || !req.authToken) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const isAdmin = await verifyAdminAccess(req.authUser, req.authToken);
    if (!isAdmin) {
      res.status(403).json({ error: 'Administrator privileges are required for this action.' });
      return;
    }
    next();
  });
}

function enforceOcrRateLimit(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const key = req.authUser?.uid || req.ip || 'unknown';
  const now = Date.now();
  const windowMs = 10 * 60 * 1000;
  const maxRequests = 15;
  const recent = (ocrRateLimitMap.get(key) || []).filter((ts) => now - ts < windowMs);
  if (recent.length >= maxRequests) {
    res.status(429).json({ error: 'Too many OCR requests. Please wait a few minutes before trying again.' });
    return;
  }
  recent.push(now);
  ocrRateLimitMap.set(key, recent);
  next();
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('Server OCR service is not configured.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeAndValidateMediaParts(files: unknown[], maxFiles: number) {
  if (files.length > maxFiles) {
    throw new Error(`Maximum ${maxFiles} files allowed per batch.`);
  }

  return files.map((raw) => {
    const file = raw as Partial<UploadedFileInput> | null;
    if (!file || typeof file.data !== 'string' || typeof file.mimeType !== 'string') {
      throw new Error('Each uploaded file must include valid base64 data and MIME type.');
    }

    const mimeType = file.mimeType.trim().toLowerCase();
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      throw new Error('Unsupported file type. Only JPEG, PNG, WebP, GIF, and PDF files are allowed.');
    }

    const cleanBase64 = (file.data.includes(',') ? file.data.split(',')[1] : file.data).trim();
    if (!cleanBase64 || !/^[A-Za-z0-9+/=]+$/.test(cleanBase64)) {
      throw new Error('Uploaded file payload is not valid base64 data.');
    }

    const approxBytes = Math.floor((cleanBase64.length * 3) / 4);
    if (approxBytes > MAX_SINGLE_FILE_BYTES) {
      throw new Error('One of the uploaded files exceeds the 20 MB limit.');
    }

    return {
      mimeType,
      part: {
        inlineData: {
          mimeType,
          data: cleanBase64,
        },
      },
    };
  });
}

function sanitizeSubjectHint(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\r\n\t<>`]/g, ' ').trim().slice(0, 80);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.get('/api/auth/admin-status', defaultJsonParser, requireVerifiedAuth, async (req: AuthenticatedRequest, res: Response) => {
  if (!req.authUser || !req.authToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const isAdmin = await verifyAdminAccess(req.authUser, req.authToken);
  res.json({ authenticated: true, isAdmin });
});

app.post(
  '/api/ocr/extract',
  requireAdminAuth,
  enforceOcrRateLimit,
  ocrJsonParser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        images,
        answerKeyImages,
        defaultSubject,
      }: {
        images?: unknown[];
        answerKeyImages?: unknown[];
        defaultSubject?: unknown;
      } = req.body ?? {};

      if (!Array.isArray(images) || images.length === 0) {
        res.status(400).json({ error: 'Please upload at least one question paper image or PDF.' });
        return;
      }

      let validatedQuestions: ReturnType<typeof normalizeAndValidateMediaParts>;
      let validatedAnswers: ReturnType<typeof normalizeAndValidateMediaParts> = [];
      try {
        validatedQuestions = normalizeAndValidateMediaParts(images, 10);
        if (Array.isArray(answerKeyImages) && answerKeyImages.length > 0) {
          validatedAnswers = normalizeAndValidateMediaParts(answerKeyImages, 6);
        }
      } catch (validationErr) {
        res.status(400).json({
          error: validationErr instanceof Error ? validationErr.message : 'Invalid file upload.',
        });
        return;
      }

      const ai = getGenAIClient();
      const hasPdf = validatedQuestions.some((item) => item.mimeType === 'application/pdf');
      const questionParts = validatedQuestions.map((item) => item.part);
      const answerParts = validatedAnswers.map((item) => item.part);
      const safeSubjectHint = sanitizeSubjectHint(defaultSubject);

      const hasAnswerSheet = answerParts.length > 0;
      const promptText = [
        hasPdf
          ? 'You are an academic exam digitization and assessment engine analyzing uploaded PDF document(s) (which may be a full textbook/study chapter OR a printed MCQ question paper) and optional answer key files.'
          : 'You are an academic exam digitization engine performing high-precision OCR on uploaded question paper images.',
        hasPdf
          ? `CRITICAL PDF LIMIT: Return AT MOST ${PDF_MAX_QUESTIONS} questions total (NEVER return more than ${PDF_MAX_QUESTIONS} questions). If the PDF is a full study chapter without pre-written MCQs, generate up to ${PDF_MAX_QUESTIONS} balanced, exam-grade MCQs spanning all major concepts in the chapter (with verified correctIndex 0-3 and concise explanations). If the PDF is an existing question paper with more than ${PDF_MAX_QUESTIONS} questions, select/extract the first or most representative ${PDF_MAX_QUESTIONS} questions only.`
          : '',
        hasAnswerSheet
          ? 'The first group of files are the chapter/question paper pages. The final group of files are answer key sheets—match every question number to its correct option (0=A, 1=B, 2=C, 3=D).'
          : hasPdf
          ? 'If answers are marked or printed in the PDF, use them; if generating MCQs from chapter material, compute and set the exact correctIndex (0=A, 1=B, 2=C, 3=D).'
          : 'Read all MCQ questions from the uploaded question paper images. If correct answers are marked/circled/ticked or printed at the bottom, set correctIndex (0=A, 1=B, 2=C, 3=D); otherwise set correctIndex to -1.',
        safeSubjectHint ? `Default subject hint: ${safeSubjectHint}.` : '',
        'Rules:',
        '1. Preserve mathematical expressions, units, and chemical formulas clearly in plain Unicode text.',
        '2. Extract or write exactly 4 options per MCQ in order A, B, C, D, stripping leading "A.", "(a)", "1)" prefixes from the option text.',
        '3. If a printed question has fewer than 4 options, infer or pad concisely; if more than 4, take the 4 primary options.',
        '4. Assign a concise 1-3 word topic label (e.g. "Kinematics", "Organic Chemistry", "Quadratic Equations") and difficulty ("Easy", "Medium", or "Hard") to each question for student analytics.',
        '5. Provide a concise 1-2 sentence explanation if the correct answer is known or solvable.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [...questionParts, ...answerParts, { text: promptText }],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              suggestedTitle: {
                type: Type.STRING,
                description: 'Concise exam title inferred from the paper or chapter header.',
              },
              suggestedSubject: {
                type: Type.STRING,
                description: 'Primary academic subject (e.g. Physics, Mathematics, Biology, General Aptitude).',
              },
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    number: { type: Type.INTEGER },
                    text: { type: Type.STRING },
                    options: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    topic: { type: Type.STRING },
                    difficulty: {
                      type: Type.STRING,
                      enum: ['Easy', 'Medium', 'Hard'],
                    },
                    correctIndex: {
                      type: Type.INTEGER,
                      description: '0 for A, 1 for B, 2 for C, 3 for D, or -1 if unknown.',
                    },
                    explanation: { type: Type.STRING },
                  },
                  required: ['number', 'text', 'options', 'topic', 'difficulty', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['suggestedTitle', 'suggestedSubject', 'questions'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);

      if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
        res.status(422).json({
          error: 'No MCQ questions could be generated or detected in the uploaded file. Please try a clearer file.',
        });
        return;
      }

      if (hasPdf && parsed.questions.length > PDF_MAX_QUESTIONS) {
        parsed.questions = parsed.questions.slice(0, PDF_MAX_QUESTIONS);
      }

      res.json({
        ...parsed,
        pdfCapped: hasPdf,
        maxQuestions: hasPdf ? PDF_MAX_QUESTIONS : undefined,
      });
    } catch (error) {
      console.error('OCR extraction failed:', error);
      res.status(500).json({ error: 'OCR processing failed. Please try again with a clearer file.' });
    }
  },
);

app.post(
  '/api/ocr/answer-key',
  requireAdminAuth,
  enforceOcrRateLimit,
  ocrJsonParser,
  async (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        images,
        questionNumbers,
      }: {
        images?: unknown[];
        questionNumbers?: unknown[];
      } = req.body ?? {};

      if (!Array.isArray(images) || images.length === 0) {
        res.status(400).json({ error: 'Please upload at least one answer key image or PDF.' });
        return;
      }

      let validatedImages: ReturnType<typeof normalizeAndValidateMediaParts>;
      try {
        validatedImages = normalizeAndValidateMediaParts(images, 6);
      } catch (validationErr) {
        res.status(400).json({
          error: validationErr instanceof Error ? validationErr.message : 'Invalid answer key upload.',
        });
        return;
      }

      const validQuestionNums = Array.isArray(questionNumbers)
        ? questionNumbers
            .map((n) => Number(n))
            .filter((n) => Number.isInteger(n) && n >= 1 && n <= 150)
            .slice(0, 150)
        : [];

      const ai = getGenAIClient();
      const imageParts = validatedImages.map((item) => item.part);
      const expectedList = validQuestionNums.length > 0
        ? `Expected question numbers: ${validQuestionNums.join(', ')}.`
        : '';

      const promptText = [
        'Perform OCR on the uploaded answer key image(s) or PDF (printed table, OMR grid, or handwritten key).',
        expectedList,
        'Return each question number mapped to correctIndex (0=A, 1=B, 2=C, 3=D) and any printed solution/explanation text if present.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [...imageParts, { text: promptText }],
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              answers: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    number: { type: Type.INTEGER },
                    correctIndex: { type: Type.INTEGER },
                    explanation: { type: Type.STRING },
                  },
                  required: ['number', 'correctIndex', 'explanation'],
                },
              },
            },
            required: ['answers'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (error) {
      console.error('Answer key OCR failed:', error);
      res.status(500).json({ error: 'Answer key OCR failed. Please try again.' });
    }
  },
);

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);

    app.get('/{*splat}', async (req: Request, res: Response, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        let html = fs.readFileSync(indexPath, 'utf-8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
      } catch (err) {
        next(err);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ExamLens server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
