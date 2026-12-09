# FolioForge AI — Freelancer Portfolio Builder

**FolioForge AI** is a full-stack portfolio builder platform for students, early-career developers, designers, and independent freelancers. Built for the **GLA University Super 300 Promptathon**, it enables creators to transform real projects, verified GitHub repositories, and mapped skills into a polished public portfolio (`/p/<slug>`) without writing code—while retaining a private, authenticated editing workspace (`/studio`).

---

## Key Capabilities & Innovations

1. **Skill-to-Evidence Mapping (`EvidenceLab` + Project Editor)**
   - Links declared skills directly to portfolio projects and analyzed public GitHub repositories.
   - Distinguishes three evidence tiers truthfully across Studio and public portfolios:
     - **Repository-checked**: Verified via live GitHub REST API analysis and tagged to matching skills.
     - **Project-backed (`evidence_attached`)**: Connected to one or more portfolio projects carrying proof (live demo URL, repository URL, cover/evidence screenshots, or measurable outcome).
     - **Declared Only**: Listed without supporting project or repository proof yet.
   - Automatic cascading cleanup removes orphaned skill or project references whenever items are deleted.

2. **GitHub Repository Evidence Analyzer (`server/github.ts`)**
   - Protected by Firebase ID token authentication (`POST /api/github/analyze`).
   - Analyzes real public GitHub repositories using **optional** `GITHUB_TOKEN`:
     - Works out of the box via unauthenticated GitHub REST API (`60 req/hr/IP`) when no token is configured.
     - Uses authenticated GitHub REST API (`5,000 req/hr`) automatically when `GITHUB_TOKEN` is set in server secrets, and automatically falls back to unauthenticated requests for public repos if a configured token expires (`401`).
   - Extracts live stars, forks, total commits (via `Link` header pagination), 90-day commit activity, top contributors, README presence, license, topics, and exact byte-weighted language percentages—with 15-minute server caching (`X-Cache: HIT/MISS`) and zero fabricated mock stats.

3. **Opportunity-Adaptive Portfolio (`OpportunityLab` + `/api/ai/opportunity-match`)**
   - Paste any job description or client requirement brief; Gemini (`gemini-4-hydrogen`) extracts required skills and suggests positioning recommendations.
   - **Deterministic Match Calculation**: Computes match score strictly as:
     $$\text{Match \%} = \text{round}\left(\frac{\text{Evidence-Backed Matched Skills}}{\text{Total Required Skills}} \times 100\right)$$
     Separates `Evidence-Backed`, `Declared Only (Needs Proof)`, and `Missing Skills` alongside ranked relevant projects.
   - Generates a curated tailored portfolio variant stored separately in `/tailoredPortfolios/{tailoredId}` with a unique shareable URL (`/p/<tailored-slug>`), **preserving the original portfolio untouched** and requiring **explicit owner approval** before publishing.

4. **Dynamic Portfolio Health Score (`HealthScorePanel` — 100-Point Rubric)**
   - Automatically recalculates on every draft change across five transparent categories:
     - **Profile Completeness**: 20 pts
     - **Project Evidence**: 30 pts
     - **Skill-to-Project Mapping**: 25 pts
     - **Contact Information**: 10 pts
     - **Project Descriptions**: 15 pts
   - Renders an SVG score ring, category progress bars, and prioritized 1-click **Fix Now** suggestions linked directly to the target Studio section.

5. **AI Freelancer Representative (`PortfolioRepresentativeChat` + `POST /api/public/portfolio-chat`)**
   - Floating assistant available on published public portfolios (`/p/<slug>`) **without requiring client/recruiter login**.
   - Server fetches published portfolio data via the public Firestore REST API (`server/publicFirestore.ts`) so **Firestore Security Rules act as the single visibility gate** (unpublished drafts return `404` and cannot be queried).
   - Strictly grounded in published portfolio content with input validation, per-IP/slug sliding-window rate limiting (`429` + `Retry-After`), and explicit offline fallback notice only if Gemini is unavailable.

6. **Client Engagement Analytics (`AnalyticsDashboard`)**
   - Tracks real public events (`portfolio_view`, `project_click`, `github_click`, `contact_click`) in `/portfolios/{uid}/analyticsEvents`.
   - Excludes Studio previews and signed-in owner visits automatically, and never fabricates placeholder statistics.

---

## Architecture & Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide React
- **Authentication**: Single Google Sign-In system (`Firebase Auth` `signInWithPopup`) exclusively for portfolio owners; public portfolio viewers, tailored links, analytics capture, and the AI Representative work with zero login
- **Database & Security**: Cloud Firestore (`ai-studio-freelancerportfo-2070d60d-f568-4b00-acda-d100340e9d4e`) with strict `firestore.rules` schema validation and atomic `runTransaction` unique slug reservations
- **Backend Server**: Node.js + Express (`server.ts`) verifying Firebase ID tokens (`firebase-admin/auth`) for Studio AI & GitHub routes and exposing `/api/public/portfolio-chat` for public visitors
- **AI Engine**: `@google/genai` (`gemini-4-hydrogen`, server-side only; `GEMINI_API_KEY` never exposed to the browser)

---

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Environment variables** (configure in **Settings > Secrets** or `.env` for local runs; see `.env.example`):
   - `GEMINI_API_KEY`: Required for live Gemini AI writing assistant, Opportunity Lab extraction, and AI Portfolio Representative replies. When absent, server endpoints return HTTP `503 GEMINI_UNAVAILABLE` and UI panels transparently offer explicitly labelled `[Offline Mock]` fallbacks rather than silently faking AI results.
   - `GITHUB_TOKEN`: **Optional**. Leave unset to analyze public GitHub repositories via unauthenticated GitHub REST API (`60 req/hr`), or configure a read-only public token for higher rate limits (`5,000 req/hr`).
3. **Firebase configuration**:
   - Configured in `firebase-applet-config.json` (Project ID: `gen-lang-client-0055139000`).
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
- **Studio Sample Starter**: Open `/studio`, sign in with Google, click **Load Sample Content** under **Profile & Appearance**, explore **Evidence Lab** (try analyzing `https://github.com/honojs/hono` or any public repo), then click **Save Draft** / **Publish Portfolio**.

---

## Tests & Verification Commands

```bash
npx eslint firestore.rules   # Security rules static & schema audit
npm test                     # 37 Vitest tests (mapping, GitHub API, health, opportunity, rate-limit, rules)
npm run lint                 # TypeScript strict check (tsc --noEmit)
npm run build                # Vite production bundle + asset copy into dist/
```

---

## Google Cloud Run Deployment

Includes a production `Dockerfile` and `"start": "node server.ts"` binding `0.0.0.0:${PORT}`:

```bash
gcloud run deploy folioforge-ai \
  --source . \
  --region asia-northeast1 \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest
```

**Post-deploy checklist**:
1. Review `firestore.rules` in the Firebase Console.
2. Add your Cloud Run service hostname under **Firebase Console > Authentication > Settings > Authorized domains** so Google Sign-In popups succeed on the deployed domain.
