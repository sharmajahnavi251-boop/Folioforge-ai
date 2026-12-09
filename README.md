# FolioForge AI — Freelancer Portfolio Builder

**FolioForge AI** is a full-stack portfolio builder platform for students, early-career developers, designers, and independent freelancers. Creators can transform real projects, verified GitHub repositories, resumes, and mapped skills into an interactive public portfolio (`/p/<slug>`) without writing code—while retaining a private, authenticated editing workspace (`/studio`) with strict draft-to-published snapshot isolation.

---

## Key Capabilities & Innovations

1. **Skill-to-Evidence Mapping (`EvidenceLab` + Project Editor)**
   - Links declared skills directly to portfolio projects and analyzed public GitHub repositories.
   - Distinguishes three evidence tiers truthfully across Studio and public portfolios:
     - **Repository-checked**: Verified via live GitHub REST API analysis and tagged to matching skills.
     - **Project-backed (`evidence_attached`)**: Connected to one or more portfolio projects carrying proof (live demo URL, repository URL, uploaded/preset cover or evidence screenshots, or measurable outcome).
     - **Declared Only**: Listed without supporting project or repository proof yet.
   - Automatic cascading cleanup removes orphaned skill or project references whenever items are deleted.

2. **GitHub Repository Evidence Analyzer (`server/github.ts`)**
   - Protected by Firebase ID token authentication (`POST /api/github/analyze`).
   - Analyzes real public GitHub repositories using **optional** `GITHUB_TOKEN`:
     - Works out of the box via unauthenticated GitHub REST API (`60 req/hr/IP`) when no token is configured.
     - Uses authenticated GitHub REST API (`5,000 req/hr`) automatically when `GITHUB_TOKEN` is set in server secrets, and automatically falls back to unauthenticated requests for public repos if a configured token expires (`401`).
   - Extracts live stars, forks, total commits (via `Link` header pagination), 90-day commit activity, top contributors, ownership assessment badge (`Handle Matches Owner`, `Listed Contributor`, `Unverified Ownership`, or `No Handle Provided`), README presence, license, topics, and byte-weighted language percentages—with 15-minute server caching (`X-Cache: HIT/MISS`) and zero fabricated stats.

3. **Opportunity-Adaptive Portfolio (`OpportunityLab` + `/api/ai/opportunity-match`)**
   - Paste any job description or client requirement brief; Gemini (`gemini-4-hydrogen`) extracts required skills and suggests positioning recommendations.
   - **Deterministic Match Calculation**: Computes match score strictly as:
     $$\text{Match \%} = \text{round}\left(\frac{\text{Evidence-Backed Matched Skills}}{\text{Total Required Skills}} \times 100\right)$$
     Separates `Evidence-Backed`, `Declared Only (Needs Proof)`, and `Missing Skills` alongside ranked relevant projects.
   - Generates a curated tailored portfolio variant stored separately in `/tailoredPortfolios/{tailoredId}` with a unique shareable URL (`/p/<tailored-slug>`), **preserving the base portfolio untouched** and requiring **explicit owner approval** before publishing.

4. **Dynamic Portfolio Health Score (`HealthScorePanel` — 100-Point Rubric)**
   - Automatically recalculates on every draft change across five transparent categories:
     - **Profile Completeness**: 20 pts
     - **Project Evidence**: 30 pts
     - **Skill-to-Project Mapping**: 25 pts
     - **Contact Information**: 10 pts
     - **Project Descriptions**: 15 pts
   - Renders an SVG score ring, category progress bars, and prioritized 1-click **Fix Now** suggestions linked directly to the target Studio section and field.

5. **AI Freelancer Representative (`PortfolioRepresentativeChat` + `POST /api/public/portfolio-chat`)**
   - Floating assistant available on published public portfolios (`/p/<slug>`) **without requiring client/recruiter login**.
   - Server reads exclusively from the published public snapshot (`/publicPortfolios/{slug}` and approved `/tailoredPortfolios/{id}`) via the public Firestore REST API (`server/publicFirestore.ts`) so **unpublished drafts and unpublished client requirements never become publicly readable** (`404 PORTFOLIO_NOT_FOUND`).
   - Strictly grounded in published portfolio content with input validation, per-IP/slug sliding-window rate limiting (`429` + `Retry-After`), and explicit offline fallback notice only if Gemini is unavailable.

6. **Client Engagement Analytics & Direct Client Inquiry Inbox**
   - Tracks real public engagement (`portfolio_view`, `project_click`, `github_click`, `contact_click`) in `/portfolios/{uid}/analyticsEvents` with session deduplication and server/rule constraints; owner visits and Studio previews are automatically excluded.
   - Zero-login public **Direct Project / Role Inquiry** form on published portfolios validates input and honeypot fields (`POST /api/public/inquiry`) and stores messages directly in `/portfolios/{uid}/inquiries` for review in the Studio **Client Inbox** tab (`new` -> `replied` -> `archived`).

7. **Studio Productivity, Themes, Resume Import & Sharing**
   - **Draft vs. Published Snapshot Isolation**: Edits in `/studio` stay private inside `/portfolios/{uid}` until you click **Publish Portfolio** or **Publish Updated Snapshot**, which writes an immutable public snapshot to `/publicPortfolios/{slug}`.
   - **Dashboard & 4-Step Launch Checklist**: Overview of Health Score, Evidence Coverage, Published Status, Engagement, Inbox count, and deep-linked onboarding steps.
   - **4 Visual Themes + 4 Accent Palettes**: `Editorial Paper`, `Studio Noir`, `Minimal Swiss`, and `Developer Terminal`, with `Split View`, `Editor`, `Preview`, and **Live Public Link** actions.
   - **AI Resume / CV Extraction (`ResumeImportModal`)**: Extracts structured profile, skill, project, and contact fields from pasted CV/LinkedIn text or `.txt`/`.md` files (`POST /api/ai/resume-import`), with selective merge into the draft.
   - **Direct Compressed Photo Uploads & Print/QR**: Client-side image compression (`src/lib/mediaUpload.ts`) stored in `/portfolioMedia/{uid}/items/{mediaId}` and served at `/api/media/{uid}/{mediaId}`, plus instant QR code sharing and print-friendly PDF export.

---

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React, `qrcode`
- **Authentication**: Single Google Sign-In system (`Firebase Auth` `signInWithPopup`) exclusively for portfolio owners; public portfolio viewers, tailored links, inquiry submission, analytics capture, and the AI Representative work with zero login
- **Database & Security**: Cloud Firestore (`ai-studio-freelancerportfo-2070d60d-f568-4b00-acda-d100340e9d4e`) with strict `firestore.rules` schema validation and atomic `runTransaction` unique slug reservations
- **Backend Server**:
  - Local Dev / Cloud Run: Node.js + Express (`server.ts`, `"start": "node server.ts"`)
  - Vercel Serverless Deployment: `vercel.json` + `api/index.ts` (auto-detected Node.js Serverless runtime, `/api/(.*)` -> `/api/index`, SPA fallback to `/index.html`)
- **AI Engine**: `@google/genai` (`gemini-4-hydrogen`, server-side only; `GEMINI_API_KEY` is never exposed to browser code)

---

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Environment variables** (configure in AI Studio **Settings > Secrets**, Vercel **Project Settings > Environment Variables**, or `.env` for local runs; see `.env.example`):
   - `GEMINI_API_KEY`: Required for live Gemini AI writing assistant, Resume Import, Opportunity Lab extraction, and AI Portfolio Representative replies. When absent, server endpoints return HTTP `503 GEMINI_UNAVAILABLE` and UI panels transparently offer explicitly labelled `[Offline Mock]` fallbacks rather than silently faking AI results.
   - `GITHUB_TOKEN`: **Optional**. Leave unset to analyze public GitHub repositories via unauthenticated GitHub REST API (`60 req/hr`), or configure a read-only public token for higher rate limits (`5,000 req/hr`).
   - `APP_URL`: **Optional**. Canonical origin (e.g., `https://folioforge-ai-pink.vercel.app`) for SEO/canonical URL metadata.
3. **Firebase configuration**:
   - Configured in `firebase-applet-config.json` (Project ID: `gen-lang-client-0055139000`, Firestore Database ID: `ai-studio-freelancerportfo-2070d60d-f568-4b00-acda-d100340e9d4e`).
4. **Lint & Deploy Firestore Security Rules** (after any edit to `firestore.rules`):
   ```bash
   npx eslint firestore.rules
   firebase deploy --only firestore:rules
   ```
5. **Run locally**:
   ```bash
   npm run dev
   ```
   Opens on `http://localhost:3000`. Unknown `/api/*` routes return structured `404` JSON, and `npm run build` bundles `dist/src/assets/images/` alongside the Vite app.

---

## Seeding Sample Portfolio Content

- **Built-in Public Showcase**: Visit `/p/ananya-verma` directly (or click **View Live Example** from the landing page) to inspect a complete portfolio with no login required.
- **Studio Sample Starter**: Open `/studio`, sign in with Google, click **Load Sample Content** under **Profile & Appearance**, explore **Evidence Lab** (try analyzing `https://github.com/honojs/hono` or any public repo), then click **Save Draft** and **Publish Portfolio**.

---

## Tests & Verification Commands

```bash
npx eslint firestore.rules   # Security rules static & schema audit
npm test                     # 40 Vitest tests (29 core/API/upload/mapping + 11 rules tests)
npm run lint                 # TypeScript strict check (tsc --noEmit)
npm run build                # Vite production bundle + asset copy into dist/
```

---

## Deployment Guides

- **Vercel Production Deployment (`https://folioforge-ai-pink.vercel.app/`)**: See [`VERCEL_DEPLOYMENT.md`](./VERCEL_DEPLOYMENT.md) for `vercel.json` setup, environment variables, and Firebase Authorized Domains steps.
- **Google Cloud Run Deployment**: Includes a production `Dockerfile` and `"start": "node server.ts"` binding `0.0.0.0:${PORT}`:
  ```bash
  gcloud run deploy folioforge-ai \
    --source . \
    --region asia-northeast1 \
    --allow-unauthenticated \
    --set-env-vars NODE_ENV=production \
    --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
  ```
  Ensure your deployed domain (Cloud Run URL or `folioforge-ai-pink.vercel.app`) is added under **Firebase Console > Authentication > Settings > Authorized domains**.
