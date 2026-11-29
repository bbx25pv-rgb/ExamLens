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

## Local Setup

1. **Install dependencies** (requires Node.js `>= 22.18.0`):
   ```bash
   npm install
   ```

2. **Configure environment variables & Firebase**:
   ```bash
   cp .env.example .env
   ```
   Fill in `GEMINI_API_KEY` and either:
   - Set all `VITE_FIREBASE_*` values in `.env`, **or**
   - Copy `firebase-applet-config.example.json` to `firebase-applet-config.json` with your Firebase project's web config (both `.env` and `firebase-applet-config.json` are gitignored).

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

## Removing `firebase-applet-config.json` from an Existing GitHub Repo

If `firebase-applet-config.json` was previously committed to a public GitHub repository, untrack it while keeping your local copy:

```bash
git rm --cached firebase-applet-config.json
git add .gitignore .env.example firebase-applet-config.example.json src/lib/firebase.ts render.yaml README.md
git commit -m "chore: load Firebase config from env vars and untrack local config"
git push
```

Then in Google Cloud Console (**APIs & Services > Credentials**):
- Restrict or rotate the flagged Firebase Web API key, limit it to your website HTTP referrers, and restrict API access to Firebase client APIs only (never Gemini API).
- Dismiss the resolved alert in GitHub **Security > Secret scanning**.

## Hosting & Deployment

### Option A: GitHub Pages (Frontend Static Hosting)

The repository includes `.github/workflows/deploy-pages.yml` to build and publish `dist/` automatically:

1. In your GitHub repository, open **Settings > Pages** and set **Build and deployment > Source** to **GitHub Actions** (do **not** select "Deploy from a branch", which serves raw `.tsx` source files and shows a blank page).
2. In **Settings > Secrets and variables > Actions** (under **Variables** or **Secrets**), add:
   - `VITE_FIREBASE_API_KEY`
   - `VITE_FIREBASE_AUTH_DOMAIN`
   - `VITE_FIREBASE_PROJECT_ID`
   - `VITE_FIREBASE_STORAGE_BUCKET`
   - `VITE_FIREBASE_MESSAGING_SENDER_ID`
   - `VITE_FIREBASE_APP_ID`
   - `VITE_FIREBASE_FIRESTORE_DATABASE_ID`
   - Optional: `VITE_API_BASE_URL` (HTTPS URL of your deployed Express OCR backend, e.g. on Render or Cloud Run).
3. In **Firebase Console > Authentication > Settings > Authorized domains**, add `<your-username>.github.io`.
4. On your backend server (Render/Cloud Run), set `ALLOWED_ORIGINS=https://<your-username>.github.io` and `ADMIN_EMAIL` in server environment variables so CORS and admin OCR verification work securely without exposing secrets in GitHub.

### Option B: Full-Stack Hosting (Frontend + Gemini OCR Backend)

Because ExamLens runs server-side OCR routes (`/api/ocr/extract` and `/api/ocr/answer-key`) to keep `GEMINI_API_KEY` private, deploy the full stack to a Node.js or container host connected to your GitHub repository:

- **Render**: Connect your GitHub repo using `render.yaml` and set `GEMINI_API_KEY`, `ADMIN_EMAIL`, `ALLOWED_ORIGINS`, and `VITE_FIREBASE_*` in Environment Variables.
- **Railway / Fly.io / Google Cloud Run**: Deploy with `Dockerfile` and set `GEMINI_API_KEY`, `ADMIN_EMAIL`, `ALLOWED_ORIGINS`, and `VITE_FIREBASE_*` build/runtime environment variables.

### Firebase Setup Checklist for Public Hosting

1. **Authorized Domains**: In the [Firebase Console](https://console.firebase.google.com/), go to **Authentication > Settings > Authorized domains** and add your live domain (e.g. `<your-username>.github.io` or `examlens.onrender.com`).
2. **Auth Providers**: In **Authentication > Sign-in method**, enable **Google** and **Email/Password**.
3. **Security Rules**: Deploy `firestore.rules` to your Firebase project (`firebase deploy --only firestore:rules`) and review rules for your admin email before sharing broadly.
