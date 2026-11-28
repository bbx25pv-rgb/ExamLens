import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));

app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

const PDF_MAX_QUESTIONS = 25;

interface UploadedFileInput {
  data: string;
  mimeType: string;
}

function getGenAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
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

function normalizeMediaParts(files: UploadedFileInput[]) {
  return files.map((file) => {
    const cleanBase64 = file.data.includes(',') ? file.data.split(',')[1] : file.data;
    return {
      inlineData: {
        mimeType: file.mimeType || 'image/jpeg',
        data: cleanBase64,
      },
    };
  });
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ ok: true });
});

app.post('/api/ocr/extract', async (req: Request, res: Response) => {
  try {
    const {
      images,
      answerKeyImages,
      defaultSubject,
    }: {
      images?: UploadedFileInput[];
      answerKeyImages?: UploadedFileInput[];
      defaultSubject?: string;
    } = req.body ?? {};

    if (!Array.isArray(images) || images.length === 0) {
      res.status(400).json({ error: 'Please upload at least one question paper image or PDF.' });
      return;
    }

    if (images.length > 10) {
      res.status(400).json({ error: 'Maximum 10 question paper files per OCR batch.' });
      return;
    }

    const ai = getGenAIClient();

    const hasPdf = images.some((item) => item.mimeType === 'application/pdf');
    const questionParts = normalizeMediaParts(images);
    const answerParts = Array.isArray(answerKeyImages) && answerKeyImages.length > 0
      ? normalizeMediaParts(answerKeyImages.slice(0, 6))
      : [];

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
      defaultSubject ? `Default subject hint: ${defaultSubject}.` : '',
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
    const message = error instanceof Error ? error.message : 'OCR processing failed.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ocr/answer-key', async (req: Request, res: Response) => {
  try {
    const {
      images,
      questionNumbers,
    }: {
      images?: UploadedFileInput[];
      questionNumbers?: number[];
    } = req.body ?? {};

    if (!Array.isArray(images) || images.length === 0) {
      res.status(400).json({ error: 'Please upload at least one answer key image or PDF.' });
      return;
    }

    const ai = getGenAIClient();
    const imageParts = normalizeMediaParts(images.slice(0, 6));
    const expectedList = Array.isArray(questionNumbers) && questionNumbers.length > 0
      ? `Expected question numbers: ${questionNumbers.join(', ')}.`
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
    const message = error instanceof Error ? error.message : 'Answer key OCR failed.';
    res.status(500).json({ error: message });
  }
});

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
