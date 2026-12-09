# Vercel Deployment Guide — FolioForge AI

**Target Production Domain**: `https://folioforge-ai-pink.vercel.app/`  
**Firebase Project ID**: `gen-lang-client-0055139000`  
**Firestore Database ID**: `ai-studio-freelancerportfo-2070d60d-f568-4b00-acda-d100340e9d4e`

---

## 1. Architecture Configured in This Repository

- **`api/index.ts`**: Exports a cached Express serverless handler (`createApp({ enableVite: false })`) compatible with Vercel's auto-detected Node.js Serverless Functions runtime.
- **`vercel.json`**:
  - Builds the static SPA using `npm run build` into `dist/`.
  - Routes all `/api/(.*)` traffic (`/api/health`, `/api/ai/*`, `/api/github/analyze`, `/api/public/portfolio-chat`, `/api/public/inquiry`, `/api/media/:uid/:mediaId`) to `/api/index`.
  - Routes all non-asset client paths (`/studio`, `/p/:slug`, etc.) to `/index.html` so direct loads and browser refreshes never 404.
  - Bundles `firebase-applet-config.json`, `server/**`, and `src/types/portfolio.ts` inside `includeFiles` so the serverless function has full access to Firestore config and shared domain utilities.
  - Sets security response headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`) without setting `X-Frame-Options` (preserving embedded preview support), and `Cache-Control: no-store, max-age=0` on `/api/*`.

---

## 2. Environment Variables (Vercel Project Settings)

In the **Vercel Dashboard -> Your Project (`folioforge-ai-pink`) -> Settings -> Environment Variables**, configure the following for **Production** (and Preview if desired):

| Variable | Required? | Purpose | Notes |
| :--- | :--- | :--- | :--- |
| `GEMINI_API_KEY` | **Required** for live AI features | Powers `/api/ai/enhance`, `/api/ai/resume-import`, `/api/ai/opportunity-match`, and `/api/public/portfolio-chat` using `@google/genai` (`gemini-4-hydrogen`). | **Server-side only.** Never prefix with `VITE_`. Without it, AI routes return `503 GEMINI_UNAVAILABLE` and UI shows explicit `[Offline Mock]` options. |
| `GITHUB_TOKEN` | **Optional** | Increases GitHub REST API rate limit from `60 req/hr/IP` to `5,000 req/hr`. | Read-only public-repo PAT only. Leave blank to run unauthenticated public repo analysis. |
| `APP_URL` | **Optional** | Canonical origin used by SEO metadata (`https://folioforge-ai-pink.vercel.app`). | Omit `https://` trailing slash. |

> **Security Note**: Do **not** store `GEMINI_API_KEY` or `GITHUB_TOKEN` in `.env` committed to Git or prefixed with `VITE_`. Only `firebase-applet-config.json` (which contains standard public Firebase web client config) is read client-side.

---

## 3. Mandatory Firebase & Google OAuth Domain Configuration

Before Google Sign-In (`signInWithPopup`) will work on `https://folioforge-ai-pink.vercel.app/`:

1. **Firebase Authorized Domains**:
   - Open [Firebase Console](https://console.firebase.google.com/) -> Project **`gen-lang-client-0055139000`** -> **Authentication** -> **Settings** -> **Authorized domains**.
   - Click **Add domain** and add:
     - `folioforge-ai-pink.vercel.app`
     - *(Optional)* Any custom domain or Vercel preview domain you test with.
2. **Firestore Security Rules**:
   - Ensure the updated `firestore.rules` (supporting `/publicPortfolios/{slug}` snapshot isolation, `/portfolios/{userId}/inquiries/{inquiryId}`, and `/portfolioMedia/{userId}/items/{mediaId}`) is deployed to project `gen-lang-client-0055139000`:
     ```bash
     npx eslint firestore.rules
     firebase deploy --only firestore:rules
     ```
3. **Verify Post-Deploy Endpoints**:
   After deploying to Vercel (`vercel --prod` or pushing to your connected branch):
   - `GET https://folioforge-ai-pink.vercel.app/api/health` -> should return `200 OK` JSON with `"firebaseProjectId": "gen-lang-client-0055139000"` and `"geminiConfigured": true`.
   - `GET https://folioforge-ai-pink.vercel.app/studio` (hard refresh) -> should return `200 OK` SPA HTML.
   - `GET https://folioforge-ai-pink.vercel.app/p/ananya-verma` (hard refresh in Incognito) -> should render immediately without login.
   - Open `/p/ananya-verma`, test **Ask AI Representative**, and open `/studio` to test **Sign in with Google**.
