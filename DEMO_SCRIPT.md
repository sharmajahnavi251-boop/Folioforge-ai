# Live Demo Script — FolioForge AI

**Estimated Duration**: 5–6 minutes  
**Audience**: Promptathon judges, technical reviewers, and recruiters

---

## Scene 1: Landing Preview & Zero-Login Public Experience (60 seconds)
1. Open the landing page (`/`) — highlight the live interactive Studio + Public Portfolio showcase preview, 4 visual themes, and 6 verified capabilities with **zero stock placeholder filler**.
2. Click **View Live Example** (`/p/ananya-verma`) — emphasize **no sign-in is required for recruiters or clients**.
3. Click any skill under **Skills & Capabilities** to open its **Skill Evidence Drawer** (`Repo-checked`, backed by `X projects`, or `Declared`).
4. Click **QR** or **PDF** in the top bar to demonstrate instant mobile sharing and print-clean resume export, then open the floating **Ask AI Representative** drawer to ask a grounded question (*"Which projects prove TypeScript & React?"*).

## Scene 2: Single Freelancer Login, Dashboard & AI Resume Import (60 seconds)
1. Click **Open Studio** (`/studio`) and sign in with Google (`AuthModal`).
2. Start on the **Dashboard** overview tab:
   - Point out the live **Portfolio Health**, **Evidence Coverage**, **Publishing Status**, **Engagement**, and **Client Inbox** cards, plus the 4-step **Launch Checklist** guiding new users from draft to published URL.
3. Click **Import Resume / CV** to demonstrate pasting a resume/LinkedIn bio into Gemini extraction and selectively merging skills and projects straight into the draft.

## Scene 3: Snapshot Isolation, Themes & Direct Photo Uploads (60 seconds)
1. Switch to **Profile & Appearance**, upload a portrait or cover image directly from disk (automatically client-compressed to `/portfolioMedia/{uid}`), and toggle between the **4 templates** (`Editorial Paper`, `Studio Noir`, `Minimal Swiss`, `Developer Terminal`) in **Split View**.
2. Notice the **Unpublished Draft Changes** status bar: visitors on `/p/<slug>` still see the clean last-published snapshot until you explicitly click **Publish Updated Snapshot** or **Publish Portfolio**.

## Scene 4: Evidence Lab, Health Score & Opportunity Lab (75 seconds)
1. Open **Evidence Lab**, paste any public GitHub URL (e.g., `https://github.com/honojs/hono`), and click **Analyze Repository**.
   - Show live stars, forks, total commits, contributors, ownership badge (`Handle Matches Owner` / `Listed Contributor` / `Unverified Ownership`), README status, and language breakdown—with no mandatory `GITHUB_TOKEN`.
2. Open **Health (XX/100)** to inspect the 5-category SVG ring and click **Fix Now** on an item to jump directly to the target Studio field.
3. Open **Opportunity Lab**, load or paste a brief, run **Analyze Evidence Match** (deterministic `Evidence-Backed ÷ Total Required`), create a unique `/p/<tailored-slug>` draft preserving the primary portfolio, and check **Owner Approval** before publishing.

## Scene 5: Client Inquiry Inbox, Engagement Analytics & Privacy Isolation (45 seconds)
1. Open your public `/p/<slug>` URL in an **Incognito** tab, click a project/GitHub link, and submit a message in the **Direct Project / Role Inquiry** form (zero login required for clients).
2. Return to **Studio -> Client Inbox** to mark the inquiry as `Replied`, and check **Analytics** to see real incremented views and clicks (owner previews automatically excluded).
3. In **Publish & URL**, click **Unpublish Portfolio** and refresh Incognito to confirm private draft isolation takes effect immediately.
