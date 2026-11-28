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

app.use(express.json({ limit: '30mb' }));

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

interface UploadedImageInput {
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

function normalizeImageParts(images: UploadedImageInput[]) {
  return images.map((img) => {
    const cleanBase64 = img.data.includes(',') ? img.data.split(',')[1] : img.data;
    return {
      inlineData: {
        mimeType: img.mimeType || 'image/jpeg',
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
      images?: UploadedImageInput[];
      answerKeyImages?: UploadedImageInput[];
      defaultSubject?: string;
    } = req.body ?? {};

    if (!Array.isArray(images) || images.length === 0) {
      res.status(400).json({ error: 'Please upload at least one question paper image.' });
      return;
    }

    if (images.length > 10) {
      res.status(400).json({ error: 'Maximum 10 question paper images per OCR batch.' });
      return;
    }

    const ai = getGenAIClient();

    const questionParts = normalizeImageParts(images);
    const answerParts = Array.isArray(answerKeyImages) && answerKeyImages.length > 0
      ? normalizeImageParts(answerKeyImages.slice(0, 6))
      : [];

    const hasAnswerSheet = answerParts.length > 0;
    const promptText = [
      'You are an academic exam digitization engine performing high-precision OCR on uploaded question paper images.',
      hasAnswerSheet
        ? 'The first group of images are question paper pages. The final group of images are answer key sheets—match every question number to its correct option (0=A, 1=B, 2=C, 3=D).'
        : 'Read all MCQ questions from the uploaded question paper images. If correct answers are marked/circled/ticked or printed at the bottom, set correctIndex (0=A, 1=B, 2=C, 3=D); otherwise set correctIndex to -1.',
      defaultSubject ? `Default subject hint: ${defaultSubject}.` : '',
      'Rules:',
      '1. Preserve mathematical expressions, units, and chemical formulas clearly in plain Unicode text.',
      '2. Extract exactly 4 options per MCQ in order A, B, C, D, stripping leading "A.", "(a)", "1)" prefixes from the option text.',
      '3. If a question has fewer than 4 options in the image, pad or infer only what is printed; if more than 4, take the 4 primary options.',
      '4. Assign a concise 1-3 word topic label (e.g. "Kinematics", "Organic Chemistry", "Quadratic Equations") and difficulty ("Easy", "Medium", or "Hard") to each question for student analytics.',
      '5. Provide a concise 1-2 sentence explanation if the correct answer is known or clearly solvable.',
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
              description: 'Concise exam title inferred from the paper header or subject.',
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
        error: 'No MCQ questions could be detected in the uploaded image. Please try a clearer image.',
      });
      return;
    }

    res.json(parsed);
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
      images?: UploadedImageInput[];
      questionNumbers?: number[];
    } = req.body ?? {};

    if (!Array.isArray(images) || images.length === 0) {
      res.status(400).json({ error: 'Please upload at least one answer key image.' });
      return;
    }

    const ai = getGenAIClient();
    const imageParts = normalizeImageParts(images.slice(0, 6));
    const expectedList = Array.isArray(questionNumbers) && questionNumbers.length > 0
      ? `Expected question numbers: ${questionNumbers.join(', ')}.`
      : '';

    const promptText = [
      'Perform OCR on the uploaded answer key image(s) (printed table, OMR grid, or handwritten key).',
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
