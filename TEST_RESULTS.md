# Test Results & Acceptance Verification — FolioForge AI

**Audit Date**: 2026-12-09  
**Firebase Project**: `gen-lang-client-0055139000` (Firestore Database ID: `ai-studio-freelancerportfo-2070d60d-f568-4b00-acda-d100340e9d4e`)  
**Target Vercel Deployment**: `https://folioforge-ai-pink.vercel.app/` (`api/index.ts` + `vercel.json`)  
**Firestore Security Rules**: Linted cleanly (`npx eslint firestore.rules`, `0` errors / `0` warnings) and deployed live to `gen-lang-client-0055139000` via `DeployRules`.

---

## 1. Execution Scope & Environment Constraints

To keep every result strictly factual without fabricated pass claims:
- **Verified Automatically & Live**:
  - Static TypeScript check (`npm run lint` / `tsc --noEmit`: `0` errors)
  - Vite production bundle (`compile_applet` / `npm run build`: succeeded)
  - Firestore security rules ESLint audit (`npx eslint firestore.rules`: `0` errors / `0` warnings) + deployed live
  - **40 / 40 Vitest tests passed** (`29` in `tests/portfolio.test.ts` covering mapping, optional-token GitHub REST API, Health Score, Opportunity Match, rate-limiting, inquiries, snapshot isolation, media MIME validation, and resume import parsing; `11` in `firestore.rules.test.ts` covering owner isolation, snapshot isolation, inquiries, and media collection limits)
  - Live Express server HTTP verification on `http://127.0.0.1:3000` (`geminiConfigured: true`, `githubAuthMode: "unauthenticated"`) after restart
- **Container Browser Constraint (`NO_HEADLESS_BROWSER`)**: Neither Playwright, Chromium, Chrome, nor Firefox is installed in this container, and Google Sign-In (`signInWithPopup`) requires an interactive browser user session. Interactive browser UI flows and live Vercel deployment verification after setting Vercel environment variables + Firebase Authorized Domains are therefore marked **BLOCKED (Manual Browser / Vercel Check Required)** rather than claimed as run.

---

## 2. Automated Verification Summary

| Check | Command | Actual Observed Result | Status |
| :--- | :--- | :--- | :--- |
| **Security Rules Lint** | `npx eslint firestore.rules` | Exit code `0` (`0` errors, `0` warnings) | **PASS** |
| **Rules Live Deploy** | `DeployRules` (`gen-lang-client-0055139000`) | Active rules deployed with `/publicPortfolios/{slug}` snapshot isolation, `/portfolios/{uid}/inquiries`, `/portfolioMedia/{uid}/items`, and `evidenceImages[0..3]` checks | **PASS** |
| **TypeScript Typecheck** | `lint_applet` (`tsc --noEmit`) | Exit code `0` (`0` errors) | **PASS** |
| **Production Build** | `compile_applet` (`npm run build`) | Build succeeded cleanly | **PASS** |
| **Unit, Security & API Tests** | `npm test` (`vitest run`) | **40 / 40 passed** across 2 files (`29` in `tests/portfolio.test.ts`, `11` in `firestore.rules.test.ts`, `1.17s`) | **PASS** |
| **Live Public GitHub API** | `analyzeGithubRepositoryWithMeta('https://github.com/octocat/Hello-World')` (`GITHUB_TOKEN` unset) | Unauthenticated GitHub REST API returned live stars, forks, commit counts, ownership assessment, README status, and languages (`589ms`) | **PASS** |

### Live HTTP Server Checks (`http://127.0.0.1:3000`)

Executed immediately after `restart_dev_server`:
1. `GET /api/health` -> **`200 OK`** (`{"status":"ok","firebaseProjectId":"gen-lang-client-0055139000","geminiConfigured":true,"githubAuthMode":"unauthenticated","timestamp":"2026-12-09T10:51:27.817Z"}`)
2. `GET /studio` (SPA direct route) -> **`200 OK`**
3. `GET /p/ananya-verma` (SPA direct route) -> **`200 OK`**
4. `POST /api/public/inquiry` (invalid email / short message) -> **`400 Bad Request`** (`{"code":"INVALID_EMAIL","error":"Please provide a valid reply email address."}`)
5. `POST /api/public/inquiry` (honeypot field populated) -> **`201 Created`** (`{"received":true,"id":"accepted"}`)
6. `POST /api/ai/resume-import` (unauthenticated) -> **`401 Unauthorized`** (`{"error":"Please sign in with Google to use this Studio feature."}`)
7. `GET /api/media/nonexistent/none` -> **`404 Not Found`** (`{"code":"MEDIA_NOT_FOUND","error":"Media asset not found."}`)
8. `POST /api/public/portfolio-chat` (`{"slug":"ananya-verma","question":"What TypeScript and React projects has Ananya shipped?"}`) -> **`200 OK`** with real Gemini reply grounding `ClearLedger Freelance Cashflow`, `Gridline Architectural Design System`, and `Monograph Mobile Reader`

---

## 3. Production Security & Architecture Upgrades Verified

| # | Area | Upgrade & Verification |
| :--- | :--- | :--- |
| **1** | **Vercel Node Serverless + SPA Routing** | `api/index.ts` exports cached Express handler for Vercel's auto-detected Node.js runtime; `vercel.json` maps `/api/(.*)` -> `/api/index` and rewrites SPA paths (`/studio`, `/p/:slug`) to `/index.html`. |
| **2** | **Draft vs. Published Snapshot Isolation** | Private `/portfolios/{uid}` drafts are owner-only in `firestore.rules`. Publishing syncs a clean snapshot into `/publicPortfolios/{slug}`; unpublishing deletes `/publicPortfolios/{slug}` and flips `/slugs/{slug}.published = false` atomically. Unpublished `/opportunities` briefs never leave `/portfolios/{uid}`. |
| **3** | **Client Inquiry Delivery & Inbox** | Public inquiry form validates email/lengths + honeypot server-side (`POST /api/public/inquiry`), writes via `server/publicFirestore.ts`, and surfaces inquiries privately in Studio's `Client Inbox` (`new` / `replied` / `archived`). Verified `400` validation and `201` honeypot drop live. |
| **4** | **Direct Image Storage** | Client compression (`src/lib/mediaUpload.ts`) writes safe base64 payloads to `/portfolioMedia/{uid}/items/{id}` (protected by owner-only rules & strict MIME/byte validation in `firestore.rules` + `tests/portfolio.test.ts`), served over `/api/media/:uid/:mediaId`. |
| **5** | **GitHub Ownership Transparency** | `computeGithubOwnershipAssessment` classifies analyzed repos cleanly as `handle_matches_owner`, `listed_contributor`, `unverified_ownership`, or `no_handle_provided` without misrepresenting authorship (`tests/portfolio.test.ts`). |

---

## 4. Original Master Prompt Acceptance Tests (`AT-1` to `AT-6`)

| ID | Acceptance Test | Code / Server / Rules Verification | Interactive Browser Status |
| :--- | :--- | :--- | :--- |
| **AT-1** | **Authentication & Single Private Workspace Access** | **PASS (Rules & API)**: Single Google OAuth (`AuthModal.tsx`), `isVerifiedOwner(userId)` rules (`firestore.rules`), and `requireFirebaseIdToken` (`server.ts`) returning `401` on all `/api/ai/*` & `/api/github/*` routes verified live + unit tested. | **BLOCKED** (`NO_HEADLESS_BROWSER`) |
| **AT-2** | **Persistent Profile, Skills, Projects & Contact CRUD** | **PASS (Logic & Rules)**: `savePortfolioWithTransaction`, cascading `normalizePortfolioRelationships`, resume import merge, and strict schema rules in `firestore.rules` verified by TypeScript & unit/rules tests. | **BLOCKED** (`NO_HEADLESS_BROWSER`) |
| **AT-3** | **Live Preview & Theme Customization** | **PASS (Logic & Build)**: `StudioWorkspace` (`split` / `editor` / `preview` modes, 4 templates `editorial`/`noir`/`minimal`/`terminal`, 4 accent tokens) and `PortfolioRenderer` pass `tsc --noEmit` & Vite build cleanly. | **BLOCKED** (`NO_HEADLESS_BROWSER`) |
| **AT-4** | **Atomic Duplicate Slug Rejection** | **PASS (Logic & Rules)**: `savePortfolioWithTransaction` and `createTailoredPortfolioDraft` claim `/slugs/{slug}` via `runTransaction`; `firestore.rules` enforces `existsAfter`/`getAfter` ownership and `published` parity; conflict messages covered in `portfolioService.ts`. | **BLOCKED** (`NO_HEADLESS_BROWSER`) |
| **AT-5** | **Public vs. Private Portfolio Isolation** | **PASS (Live Server & Rules)**: `GET /p/ananya-verma` (`200`), `POST /api/public/portfolio-chat` reading only `/publicPortfolios/{slug}` / approved `/tailoredPortfolios/{id}`, `/portfolios/{uid}` owner-only rules, and zero-login inquiry form verified. | **BLOCKED** (`NO_HEADLESS_BROWSER`) |
| **AT-6** | **Gemini AI Assistant & Deployment Readiness** | **PASS (Live Server & Build)**: Live Gemini reply (`200 OK` on `/api/public/portfolio-chat`), `401` guard on `/api/ai/resume-import`, clean `503 GEMINI_UNAVAILABLE` mock fallback behavior, `vercel.json` + `api/index.ts`, and `Dockerfile` verified. | **PASS (Server/Build)** / **BLOCKED (Browser UI clicks)** |

---

## 5. Manual Post-Deploy Verification Checklist

After deploying to `https://folioforge-ai-pink.vercel.app/` (see `VERCEL_DEPLOYMENT.md`):
1. Confirm `GEMINI_API_KEY` is set in Vercel Environment Variables and `folioforge-ai-pink.vercel.app` is added in **Firebase Console -> Authentication -> Settings -> Authorized domains**.
2. Open `https://folioforge-ai-pink.vercel.app/p/ananya-verma` in Incognito -> ask **AI Representative**, click **PDF**, toggle **QR**, and test the inquiry form validation.
3. Open `https://folioforge-ai-pink.vercel.app/studio` -> sign in with Google -> test **Import Resume/CV**, upload a compressed cover photo, edit draft -> confirm **Unpublished Draft Changes** banner -> click **Publish Updated Snapshot**.
4. In Incognito on `/p/<your-slug>`, submit a real inquiry -> confirm it appears in **Studio -> Client Inbox**.
