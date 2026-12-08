# Findora AI — Campus Lost & Found Detective

AI-powered campus Lost & Found MVP built with **Next.js (App Router + TypeScript)**, **CSS Modules**, **Google Gemini API (`@google/genai`, `gemini-4-hydrogen`)**, and **Cloud Firestore** (Spark Free Plan compatible — no Firebase Storage required).

## Architecture Overview

- **Central Agent Orchestrator** ([src/agents/orchestrator.ts](src/agents/orchestrator.ts)) coordinates four specialized Gemini agent modules:
  1. **Vision Analyst** ([src/agents/visionAnalyst.ts](src/agents/visionAnalyst.ts)) — Extracts strictly observable item attributes from uploaded photos without inventing hidden details.
  2. **Detective Matcher** ([src/agents/detectiveMatcher.ts](src/agents/detectiveMatcher.ts)) — Compares Lost vs. Found reports (multimodal + metadata) to score matches and list clues/discrepancies.
  3. **Guardian Verifier** ([src/agents/guardianVerifier.ts](src/agents/guardianVerifier.ts)) — Generates ownership challenge questions from confidential finder notes stored in `itemSecrets` and grades claimant answers before unlocking pickup contact details.
  4. **Concierge Notifier** ([src/agents/conciergeNotifier.ts](src/agents/conciergeNotifier.ts)) — Sends privacy-safe match and verification notifications to Firestore.
- **Local Image Processing** ([src/lib/imageStore.ts](src/lib/imageStore.ts)) — Uploaded files are sent directly to Next.js API routes as `FormData`, forwarded as base64 `inlineData` to Gemini, and stored locally in `uploads/` (served via `/api/images/[filename]`).
- **Demo Login + Optional Google Sign-In** ([src/lib/auth/demoAuth.tsx](src/lib/auth/demoAuth.tsx)) — Switch between *Alex Rivera (Lost)*, *Maya Patel (Finder)*, and *Hackathon Judge* in one click, or optionally sign in with Google via Firebase Auth.

## Local Setup

1. Copy `.env.local.example` to `.env.local`:
   ```powershell
   Copy-Item .env.local.example .env.local
   ```
2. Fill in `.env.local`:
   - `GEMINI_API_KEY`: From Google AI Studio (`aistudio.google.com`)
   - `NEXT_PUBLIC_FIREBASE_*`: From your Firebase Console Web App config
   - `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, and `FIREBASE_ADMIN_PRIVATE_KEY`: server-only credentials from a Firebase service account. Keep these out of client code and never prefix them with `NEXT_PUBLIC_`.
3. In Firebase Console, enable **Cloud Firestore** and **Google** under Authentication -> Sign-in method. Demo personas still work for the public feed, but only Google-authenticated reports are linked to a private My Submissions account.
4. Deploy the included Firestore rules to protect client access:
   ```powershell
   firebase use your_firebase_project_id
   firebase deploy --only firestore:rules
   ```
   Server API routes use Firebase Admin and enforce account ownership using verified Firebase ID tokens; the Admin SDK bypasses Firestore rules.
5. Start the dev server:
   ```powershell
   npm run dev
   ```
6. Open `http://localhost:3000`.

## Account Features

- **My Submissions** reads only `items` whose `reporterId` matches the verified Firebase UID. Related match summaries are restricted to matches involving those owned item IDs.
- **Findora AI Assistant** uses Gemini to classify a question. The API constructs answers from the authenticated user's Firestore reports and related matches; it does not ask Gemini to invent statuses, dates, or match outcomes.
- Greetings, thanks, and goodbyes are answered directly. Chatbot Gemini requests time out after 12 seconds and use at most three exponential-backoff retries; if Gemini remains unavailable, the assistant shows a friendly retry message and lets the user retry the question.
- No additional Firestore collections are required. Add the three `FIREBASE_ADMIN_*` values as server-side environment variables in the hosting provider before deploying.

## Deployment Notes

Deploy the existing Next.js app using its current hosting setup, configure the existing `GEMINI_API_KEY` / `NEXT_PUBLIC_FIREBASE_*` values and server-only Firebase Admin credentials, then deploy Firestore rules with the Firebase CLI commands above. The existing image store writes uploads to local `uploads/`; on hosts with ephemeral filesystems, configure persistent/object storage before relying on uploaded images across deployments.
