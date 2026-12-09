# Live Demo Script — FolioForge AI

**Estimated Duration**: 5–6 minutes  
**Audience**: Promptathon judges, technical reviewers, and recruiters

---

## Scene 1: Public Client Experience & Zero-Login AI Representative (60 seconds)
1. Open the landing page (`/`) and click **View Live Example** (`/p/ananya-verma`) — note **no sign-in is required for recruiters or clients**.
2. Click any skill under **Skills & Capabilities** to open its interactive **Skill Evidence Drawer** showing whether the skill is `Repo-checked`, backed by `X projects`, or `Declared`.
3. Click a project card to view the **Case Study Modal** (outcome metrics, linked skills, live/source URLs, and GitHub stats if attached).
4. Click the floating **Ask AI Representative** button in the bottom-right corner and select a suggested question (e.g., *"Which projects prove TypeScript & React?"*) to show strictly grounded public Q&A.

## Scene 2: Single Freelancer Login & Private Studio Workspace (60 seconds)
1. Click **Open Studio** (`/studio`) and sign in with Google (`AuthModal`).
2. Confirm top toolbar reads **Synced with Firestore** and open **Health (XX/100)** in the left rail.
3. Show the **SVG Health Score Ring** breaking down the 100-point rubric (`Profile 20 · Project Evidence 30 · Skill Mapping 25 · Contact 10 · Descriptions 15`). Click **Fix Now** on an improvement suggestion to jump straight to that editor tab and watch the score update immediately upon editing.

## Scene 3: Skill-to-Evidence Mapping & GitHub Evidence Lab (75 seconds)
1. Open **Projects**, edit or add a project, and check skills under **Demonstrated Portfolio Skills** to link evidence directly.
2. Open **Evidence Lab**, paste any public GitHub URL (e.g., `https://github.com/honojs/hono`), and click **Analyze Repository**.
   - Highlight live stars, forks, total commits, contributors, README status, and byte-weighted language bars—retrieved directly from GitHub REST API with no mandatory token required.
3. Link the analyzed repo to a project and tag matching skills, then click **Confirm Skill Associations** so those skills upgrade to **Repository-checked** (`repo_checked`). Click **Save Draft** if you made profile/project edits alongside the evidence sync.

## Scene 4: Opportunity Lab & Owner-Approved Tailored Portfolio (75 seconds)
1. Open **Opportunity Lab** and click **Load Sample Brief** (or paste any real job description).
2. Click **Analyze Evidence Match**:
   - Point out the transparent formula (`Evidence-backed matched skills ÷ Total required skills`) and how `Declared Only` skills are intentionally excluded from the verified percentage until backed by proof.
3. Review the ranked **Relevant Projects**, customize the unique handle `/p/<tailored-slug>`, and click **Create Tailored Portfolio Draft**.
   - Emphasize that your original primary portfolio (`/p/<slug>`) remains untouched and the tailored draft starts **private & pending owner approval**.
4. Check the **Owner Approval** confirmation box, click **Approve & Publish Tailored URL**, and open `/p/<tailored-slug>` to show the tailored edition banner.

## Scene 5: Client Engagement Analytics & Privacy Isolation (45 seconds)
1. Open the tailored or primary public URL in an **Incognito / Private browser window**, click a project card, click its GitHub link, and click the Contact CTA.
2. Return to **Studio -> Analytics**, click **Refresh**, and observe real incremented **Portfolio Views**, **Project Clicks**, **GitHub Clicks**, and **Contact Clicks** (noting that owner visits & Studio previews are automatically excluded).
3. In **Publish & URL**, click **Unpublish Portfolio** and refresh the incognito tab to confirm private isolation takes effect immediately.
