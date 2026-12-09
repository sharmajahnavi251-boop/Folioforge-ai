# Security Specification — FolioForge AI (Freelancer Portfolio Builder)

## 1. Data Invariants

1. **Owner Isolation on Accounts (`/users/{userId}`)**: A user account document contains private PII (`email`, `uid`) and may only be read, created, or updated by the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. **Public vs. Private Portfolio Visibility (`/portfolios/{userId}` & `/tailoredPortfolios/{tailoredId}`)**: Portfolios and their subcollections (`skills`, `projects`, `testimonials`, `githubEvidence`) are publicly readable (`get` and filtered `list`) **only** when `published == true`. Any unpublished draft (`published == false`) is strictly private to its owner.
3. **Owner-Approved Tailored Publishing (`/tailoredPortfolios/{tailoredId}`)**: Tailored portfolios cannot have `published == true` unless `approved == true`, and preserve the original `/portfolios/{userId}` document untouched.
4. **Atomic Unique Slug Integrity (`/slugs/{slug}`)**: Every primary and tailored portfolio reserves its unique public URL in `/slugs/{slug}` owned by the same `ownerId` (`existsAfter` / `getAfter` transaction invariant). One user cannot overwrite another user's slug reservation.
5. **Private Opportunity Lab & Analytics Reads**: Saved opportunity analyses (`/portfolios/{userId}/opportunities`) and engagement event logs (`/portfolios/{userId}/analyticsEvents`) are strictly readable only by the authenticated owner (`isOwner(userId)`). Public visitors may append (`create`) validated engagement events solely against published portfolios with `createdAt == request.time`, and cannot read, update, or delete events.
6. **Volumetric & Array Bounds**: Every string field enforces strict `.size()` bounds matching `firebase-blueprint.json`, IDs match `^[a-zA-Z0-9_-]+$`, slugs match `^[a-z0-9]+(?:-[a-z0-9]+)*$`, `technologies` is capped at 12 strings, `skillIds` at 25 IDs, `evidenceImages` at 4 safe URLs, and nested GitHub evidence arrays enforce strict element counts and key allowlists.
7. **Server-Side AI & GitHub Proxy Guards**: Authenticated Studio endpoints (`/api/ai/enhance`, `/api/ai/opportunity-match`, `/api/github/analyze`) verify Firebase ID tokens via `firebase-admin/auth`, keep `GEMINI_API_KEY` and optional `GITHUB_TOKEN` strictly on the server, parse GitHub URLs strictly for `https://github.com/<owner>/<repo>`, and enforce sliding-window rate limits + strict input bounds on the public AI representative (`/api/public/portfolio-chat`), which only reads published portfolio records via public Firestore rules.

## 2. Adversarial "Dirty Dozen" Payloads

1. **Identity Spoofing on User Account**: Authenticated as `userA`, attempt `setDoc(/users/userB, { uid: 'userA', ... })` -> Rejected (`isOwner(userId)` fails).
2. **Unverified Email Write**: Authenticated with `email_verified: false`, attempt to create `/portfolios/userA` -> Rejected (`email_verified == true` required).
3. **Private Draft Scrape**: Unauthenticated visitor attempts `getDoc(/portfolios/userA)` or `/tailoredPortfolios/t1` when `published == false` -> Rejected (`published == true || isOwner(userId)`).
4. **Unfiltered Portfolio List Scrape**: Unauthenticated visitor attempts `getDocs(collection(db, 'portfolios'))` or `tailoredPortfolios` without `where('published', '==', true)` -> Rejected by `allow list`.
5. **Slug Hijack**: Authenticated as `userB`, attempt to update `/slugs/ananya-verma` where `existing().ownerId == 'userA'` -> Rejected (`existing().ownerId == request.auth.uid` fails).
6. **Tailored Publish Without Approval**: Authenticated as `userA`, attempt to write `/tailoredPortfolios/t1` with `published: true, approved: false` -> Rejected (`!data.published || data.approved == true`).
7. **Orphaned Portfolio Without Slug Transaction**: Authenticated as `userA`, attempt to create `/portfolios/userA` or `/tailoredPortfolios/t1` without atomically claiming `/slugs/{slug}` -> Rejected (`existsAfter` / `getAfter` fails).
8. **Shadow Field Injection**: Authenticated as `userA`, attempt to write `/portfolios/userA`, `/tailoredPortfolios/t1`, or `analyticsEvents/ev1` with extra ghost key `isAdmin: true` -> Rejected (`keys().hasOnly(...)`).
9. **Private Analytics Scrape**: Authenticated as `userB` or unauthenticated client attempts `getDocs(/portfolios/userA/analyticsEvents)` or `opportunities` -> Rejected (`isOwner(userId)` fails).
10. **Fake / Backdated Analytics Event Injection**: Client attempts to create an analytics event on an unpublished draft or with backdated `createdAt` or invalid `dateKey` -> Rejected (`published == true` + `createdAt == request.time` + `dateKey` regex).
11. **Non-GitHub URL Injection on `githubEvidence`**: Attempt to write `repoUrl: "javascript:alert(1)"` or `"https://evil.test/x/y"` in `githubEvidence` -> Rejected (`repoUrl.matches('^https://github\\.com/...')`).
12. **ID & Array Poisoning**: Attempt to write `/portfolios/userA/projects/../../../etc/passwd`, 50,000-char bio, or 50 technologies -> Rejected (`isValidId` + size bounds).
