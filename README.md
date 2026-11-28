# ExamLens — OCR Mock Test Studio & Instant Analytics

ExamLens is a mobile-first mock test platform that digitizes uploaded question paper and answer key images into interactive MCQ quizzes using Gemini multimodal OCR, evaluates student responses automatically, and publishes instant performance analytics.

## Features

- **Admin OCR Studio**: Upload question paper images and optional answer key sheets to extract structured MCQs, topics, difficulty levels, and explanations via server-side `@google/genai` (`gemini-4-hydrogen`).
- **Interactive Quiz & Answer Key Editor**: Edit questions, assign answers (`A`/`B`/`C`/`D`), set marks/negative marking, save drafts, or publish tests.
- **Mobile-First MCQ Runner**: Thumb-zone navigation, countdown timer, question palette sheet, and answer preservation across sign-in.
- **Instant Results & Performance Analytics**: Topic-wise mastery bars, difficulty breakdown, pacing metrics, and filterable question-by-question solution reviews.
- **Firebase Auth & Firestore Security**: Supports Google Sign-In and Email/Password authentication with hardened Firestore security rules (`firestore.rules`).

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend**: Express (`server.ts`) + `@google/genai` server-side OCR endpoints
- **Database & Auth**: Firebase Firestore & Firebase Authentication

## Local Development

1. **Install dependencies** (requires Node.js `>= 22.18.0`):
   ```bash
   npm install
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` and add your Gemini API key:
   ```bash
   cp .env.example .env
   ```
   ```env
   GEMINI_API_KEY="your_gemini_api_key"
   APP_URL="http://localhost:3000"
   ```

3. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Production Build

```bash
npm run build
NODE_ENV=production npm start
```

## Pushing to GitHub

```bash
git init
git add .
git commit -m "Initial commit: ExamLens OCR mock test platform"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

## Hosting & Deployment

Because ExamLens includes server-side OCR API routes (`/api/ocr/extract` and `/api/ocr/answer-key`) that keep `GEMINI_API_KEY` private on the server, deploy it to a Node.js or container host connected to your GitHub repository rather than static-only GitHub Pages:

- **Render**: Connect your GitHub repo using the included `render.yaml` and set `GEMINI_API_KEY` in Environment Variables.
- **Railway / Fly.io / Google Cloud Run**: Connect your GitHub repo using the included `Dockerfile` and set `GEMINI_API_KEY`.

### Firebase Setup Checklist for Hosted Domains

1. **Authorized Domains**: In the [Firebase Console](https://console.firebase.google.com/), go to **Authentication > Settings > Authorized domains** and add your deployed domain (e.g. `examlens.onrender.com`).
2. **Email/Password Auth**: In **Authentication > Sign-in method**, ensure **Email/Password** and **Google** are enabled.
3. **Security Rules**: Deploy `firestore.rules` to your Firebase project (`firebase deploy --only firestore:rules`) and review rules before sharing broadly.
