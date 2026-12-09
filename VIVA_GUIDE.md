# Promptathon Viva & Technical Defense Guide — FolioForge AI

## 1. Why Firestore Rules Enforce Security Without Relying on Trusting the Client
- Every write in the Studio targets schema-validated paths in `firestore.rules` enforcing `request.auth.token.email_verified == true`, strict key allowlists (`hasAll`, `hasOnly`, `affectedKeys().hasOnly(...)`), string/list length caps, and URL protocol sanitization (`^https?://.*`).
- Public slug uniqueness (`/slugs/{slug}`) uses Firestore `runTransaction` paired with `existsAfter` / `getAfter` checks across `/portfolios/{uid}` and `/tailoredPortfolios/{tailoredId}`, preventing race conditions or slug hijacking.
- Tailored portfolios enforce `(!data.published || data.approved == true)` directly in `firestore.rules` so no tailored variant can ever be made public without explicit owner approval.

## 2. How the Public AI Representative Protects Unpublished Drafts Without Client Login
- Clients visiting `/p/:slug` do not sign in. When they ask the AI Representative a question (`POST /api/public/portfolio-chat`), the Express server does **not** use privileged Admin credentials to read Firestore (which would risk leaking unpublished drafts).
- Instead, `server/publicFirestore.ts` queries the **public Firestore REST API** using the public project key. Firestore Security Rules automatically evaluate the request as an unauthenticated reader: if `published != true` or `approved != true`, Firestore returns `403/404` and the server responds with `404 PORTFOLIO_NOT_FOUND`.
- Furthermore, `/api/public/portfolio-chat` enforces an in-memory sliding-window rate limiter (`SlidingWindowRateLimiter`, returning `429` + `Retry-After`), caps input/history lengths, and restricts the Gemini system prompt strictly to published fields.

## 3. Where Deterministic Engineering Is Used vs. Generative AI (Gemini)
- **Deterministic Computation (No AI guesswork)**:
  - **Portfolio Health Score (0–100)**: Calculated deterministically in `computePortfolioHealthScore()` (`20 + 30 + 25 + 10 + 15` across actual saved profile, links, screenshots, GitHub analyses, skill mappings, and descriptions).
  - **Opportunity Match %**: Always calculated deterministically in `computeDeterministicOpportunityMatch()` as `Math.round((evidenceBackedCount / totalRequiredSkills) * 100)`. Even if Gemini extracts required skills from noisy JD text, only skills backed by linked projects or GitHub repositories count toward the verified match percentage.
  - **GitHub Repository Stats**: Fetched directly from `api.github.com` with byte-weighted language percentages, commit pagination, 15-minute cache, and optional `GITHUB_TOKEN`.
  - **Engagement Analytics**: Real Firestore `analyticsEvents` documents filtered to non-owner, non-preview visitor actions; never pre-seeded with fake chart numbers.
- **Generative AI (`@google/genai` `gemini-4-hydrogen`, server-side only)**:
  - Copy refinement (`bio`, `tagline`, `project_summary`, `skills`)
  - Structured JSON extraction of job requirement skills & tailored intro copy (`/api/ai/opportunity-match`)
  - Strictly grounded visitor Q&A (`/api/public/portfolio-chat`)

## 4. Real Integrations vs. Explicitly Labelled Fallbacks
- **Firebase Auth & Cloud Firestore**: Live provisioned project (`gen-lang-client-0055139000`).
- **GitHub REST API**: Live unauthenticated or optional-token requests; no mock repository stats exist in the codebase.
- **Google Gemini AI**: Live via server `process.env.GEMINI_API_KEY`. When `GEMINI_API_KEY` is missing or quota-unavailable, the API cleanly returns HTTP `503 GEMINI_UNAVAILABLE` (`429` for quota), and the UI surfaces a clear notice with an **opt-in**, explicitly labelled **`Offline Mock`** sample preview button rather than pretending mock output came from AI.
