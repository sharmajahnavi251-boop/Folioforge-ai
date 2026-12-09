import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import firebaseAppletConfig from './firebase-applet-config.json' with { type: 'json' };
import {
  chatWithPortfolioRepresentative,
  enhancePortfolioContent,
  extractOpportunityMatchWithAi,
  importResumeContentWithAi,
  type RepresentativeChatTurn,
} from './server/ai.ts';
import {
  GithubApiError,
  analyzeGithubRepositoryWithMeta,
  getGithubAuthMode,
} from './server/github.ts';
import {
  commitPublicFirestoreCreate,
  fetchPublicMediaAsset,
  fetchPublishedPortfolioForServer,
  type ServerPublicPortfolioResult,
} from './server/publicFirestore.ts';
import { SlidingWindowRateLimiter } from './server/rateLimit.ts';
import { clampString } from './server/types.ts';
import { formatUtcDateKey, isValidSlug, normalizeSlug } from './src/types/portfolio.ts';

dotenv.config();

interface FirebaseAppletConfig {
  projectId?: string;
}

function loadFirebaseProjectId(): string | undefined {
  if (firebaseAppletConfig?.projectId) {
    return firebaseAppletConfig.projectId;
  }
  try {
    const candidates = [
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'firebase-applet-config.json'),
    ];
    for (const cfgPath of candidates) {
      if (!fs.existsSync(cfgPath)) continue;
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseAppletConfig;
      if (raw.projectId) return raw.projectId;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function getFirebaseAdminAuth() {
  const projectId = loadFirebaseProjectId();
  if (!projectId) return null;
  const adminApp = getApps().length ? getApp() : initializeApp({ projectId });
  return getAuth(adminApp);
}

interface AuthedRequest extends Request {
  firebaseUid?: string;
}

async function requireFirebaseIdToken(
  req: AuthedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in with Google to use this Studio feature.' });
    return;
  }
  const idToken = header.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  const adminAuth = getFirebaseAdminAuth();
  if (!adminAuth) {
    res.status(503).json({ error: 'Firebase project configuration not found on server.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    req.firebaseUid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired Firebase session. Please sign in again.' });
  }
}

function getClientIp(req: Request): string {
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  return req.ip || req.socket.remoteAddress || 'unknown';
}

function mapGeminiError(error: unknown, res: Response): void {
  const message = error instanceof Error ? error.message : 'AI service error';
  if (message === 'GEMINI_API_KEY_MISSING') {
    res.status(503).json({
      code: 'GEMINI_UNAVAILABLE',
      error:
        'GEMINI_API_KEY is not configured in server secrets. Configure it in Settings > Secrets or use the explicit offline sample preview.',
    });
    return;
  }
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
    res.status(403).json({
      code: 'GEMINI_UNAVAILABLE',
      error:
        'Gemini API key appears invalid or lacks permission. Check Settings > Secrets or use the sample mock preview.',
    });
    return;
  }
  if (message.includes('RESOURCE_EXHAUSTED')) {
    res.status(429).json({
      code: 'GEMINI_RATE_LIMITED',
      error: 'Gemini API quota reached. Wait a moment and try again.',
    });
    return;
  }
  res.status(502).json({
    code: 'GEMINI_UNAVAILABLE',
    error: `Unable to reach Gemini right now: ${message}`,
  });
}

export interface AppOptions {
  enableVite?: boolean;
  publicPortfolioLoader?: (slug: string) => Promise<ServerPublicPortfolioResult | null>;
  publicEventWriter?: (docPath: string, fields: Record<string, unknown>, tsField: string) => Promise<boolean>;
  publicMediaLoader?: (ownerId: string, assetId: string) => Promise<{ mimeType: string; buffer: Buffer } | null>;
  chatRateLimitMax?: number;
  chatRateLimitWindowMs?: number;
  analyticsRateLimitMax?: number;
  inquiryRateLimitMax?: number;
}

export async function createApp(options: AppOptions = {}) {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));

  const portfolioLoader =
    options.publicPortfolioLoader ?? ((slug: string) => fetchPublishedPortfolioForServer(slug));
  const eventWriter =
    options.publicEventWriter ??
    ((docPath: string, fields: Record<string, unknown>, tsField: string) =>
      commitPublicFirestoreCreate(docPath, fields, tsField));
  const mediaLoader =
    options.publicMediaLoader ??
    ((ownerId: string, assetId: string) => fetchPublicMediaAsset(ownerId, assetId));

  const publicChatIpLimiter = new SlidingWindowRateLimiter({
    windowMs: options.chatRateLimitWindowMs ?? 60_000,
    maxRequests: options.chatRateLimitMax ?? 12,
  });

  const publicAnalyticsLimiter = new SlidingWindowRateLimiter({
    windowMs: 60_000,
    maxRequests: options.analyticsRateLimitMax ?? 25,
  });

  const publicInquiryLimiter = new SlidingWindowRateLimiter({
    windowMs: 15 * 60_000,
    maxRequests: options.inquiryRateLimitMax ?? 5,
  });

  // Short-window view deduplication cache (prevents reload spam inflating portfolio_view counts)
  const recentViewCache = new Map<string, number>();

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      firebaseProjectId: loadFirebaseProjectId() || null,
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
      ),
      githubAuthMode: getGithubAuthMode(),
      timestamp: new Date().toISOString(),
    });
  });

  // --- Uploaded Owner Media Asset Delivery (Avatar & Evidence Screenshots) ---
  app.get('/api/media/:ownerId/:assetId', async (req, res) => {
    const ownerId = clampString(req.params.ownerId, 128);
    const assetId = clampString(req.params.assetId, 128);
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(ownerId) || !/^[A-Za-z0-9_.-]{1,128}$/.test(assetId)) {
      res.status(400).json({ code: 'INVALID_MEDIA_ID', error: 'Invalid media identifier.' });
      return;
    }

    try {
      const asset = await mediaLoader(ownerId, assetId);
      if (!asset) {
        res.status(404).json({ code: 'MEDIA_NOT_FOUND', error: 'Media asset not found.' });
        return;
      }
      res.setHeader('Content-Type', asset.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.send(asset.buffer);
    } catch {
      res.status(502).json({ code: 'MEDIA_LOAD_FAILED', error: 'Unable to load media asset.' });
    }
  });

  // --- Server-Side Gemini Portfolio Assistant (Protected by Firebase ID Token) ---
  app.post('/api/ai/enhance', requireFirebaseIdToken, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const task = body.task;
    if (task !== 'bio' && task !== 'tagline' && task !== 'project_summary' && task !== 'skills') {
      res.status(400).json({ error: 'Unsupported enhancement task.' });
      return;
    }
    const notes = clampString(body.notes, 1800);
    if (!notes) {
      res.status(400).json({
        error: 'Please enter a few notes first so the assistant can refine them.',
      });
      return;
    }

    try {
      const result = await enhancePortfolioContent({
        task,
        role: clampString(body.role, 120),
        notes,
        projectTitle: clampString(body.projectTitle, 100),
      });
      res.json(result);
    } catch (error) {
      mapGeminiError(error, res);
    }
  });

  // --- Server-Side AI Resume Import (Protected by Firebase ID Token) ---
  app.post('/api/ai/resume-import', requireFirebaseIdToken, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const resumeText = clampString(body.resumeText, 24000);
    if (resumeText.length < 40) {
      res.status(400).json({
        code: 'RESUME_TOO_SHORT',
        error: 'Please paste or upload at least 40 characters of resume text to extract.',
      });
      return;
    }

    try {
      const parsed = await importResumeContentWithAi(resumeText);
      res.json(parsed);
    } catch (error) {
      mapGeminiError(error, res);
    }
  });

  // --- Server-Side Opportunity-Adaptive Requirement Analyzer (Protected by Firebase ID Token) ---
  app.post('/api/ai/opportunity-match', requireFirebaseIdToken, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const requirementText = clampString(body.requirementText, 5000);
    if (requirementText.length < 15) {
      res.status(400).json({
        code: 'INVALID_REQUIREMENT',
        error: 'Please paste at least 15 characters of client requirements or a job description.',
      });
      return;
    }

    const rawSkills = Array.isArray(body.portfolioSkills) ? body.portfolioSkills : [];
    const portfolioSkills = rawSkills
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .slice(0, 40)
      .map((s) => ({
        id: clampString(s.id, 64),
        name: clampString(s.name, 60),
        category: clampString(s.category, 50) || 'Engineering',
      }))
      .filter((s) => s.id && s.name);

    const rawProjects = Array.isArray(body.projectSummaries) ? body.projectSummaries : [];
    const projectSummaries = rawProjects
      .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
      .slice(0, 20)
      .map((p) => ({
        title: clampString(p.title, 100),
        summary: clampString(p.summary, 300),
        technologies: Array.isArray(p.technologies)
          ? p.technologies.map((t) => clampString(t, 40)).filter(Boolean).slice(0, 12)
          : [],
      }))
      .filter((p) => p.title);

    try {
      const extraction = await extractOpportunityMatchWithAi({
        opportunityTitle: clampString(body.opportunityTitle, 120),
        requirementText,
        portfolioSkills,
        projectSummaries,
      });
      res.json(extraction);
    } catch (error) {
      mapGeminiError(error, res);
    }
  });

  // --- Server-Side Public AI Portfolio Representative (No Login Required; Published Snapshot Only) ---
  app.post('/api/public/portfolio-chat', async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const slug = normalizeSlug(clampString(body.slug, 80));
    if (!isValidSlug(slug)) {
      res.status(400).json({ code: 'INVALID_SLUG', error: 'Invalid portfolio handle.' });
      return;
    }

    const question = clampString(body.question, 500);
    if (question.length < 2) {
      res.status(400).json({
        code: 'INVALID_QUESTION',
        error: 'Please enter a short question (at least 2 characters).',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const rateDecision = publicChatIpLimiter.check(`${clientIp}:${slug}`);
    res.setHeader('X-RateLimit-Remaining', String(rateDecision.remaining));
    if (!rateDecision.allowed) {
      res.setHeader('Retry-After', String(rateDecision.retryAfterSeconds));
      res.status(429).json({
        code: 'RATE_LIMITED',
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        error: `Too many chat questions in a short window. Please wait ${rateDecision.retryAfterSeconds}s and try again.`,
      });
      return;
    }

    const rawHistory = Array.isArray(body.history) ? body.history : [];
    const history: RepresentativeChatTurn[] = rawHistory
      .filter((turn): turn is Record<string, unknown> => Boolean(turn && typeof turn === 'object'))
      .slice(-6)
      .map((turn) => ({
        role: (turn.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
        text: clampString(turn.text, 600),
      }))
      .filter((turn) => turn.text.length > 0);

    try {
      const loaded = await portfolioLoader(slug);
      if (!loaded || !loaded.portfolio.published) {
        res.status(404).json({
          code: 'PORTFOLIO_NOT_FOUND',
          error: 'No published portfolio is available at this handle.',
        });
        return;
      }

      const result = await chatWithPortfolioRepresentative({
        portfolio: loaded.portfolio,
        question,
        history,
        opportunityTitle: loaded.opportunityTitle,
      });

      res.json({
        reply: result.reply,
        citations: result.citations,
        portfolioName: loaded.portfolio.profile.fullName,
        slug: loaded.portfolio.slug,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI service error';
      if (message.startsWith('FIRESTORE_REST_ERROR_')) {
        res.status(502).json({
          code: 'PORTFOLIO_FETCH_FAILED',
          error: 'Unable to verify published portfolio data right now.',
        });
        return;
      }
      mapGeminiError(error, res);
    }
  });

  // --- Server-Side Spam-Protected Engagement Event Tracking (No Client Login Required) ---
  app.post('/api/public/analytics', async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const slug = normalizeSlug(clampString(body.slug, 80));
    const eventType = body.eventType;
    if (
      !isValidSlug(slug) ||
      (eventType !== 'portfolio_view' &&
        eventType !== 'project_click' &&
        eventType !== 'github_click' &&
        eventType !== 'contact_click')
    ) {
      res.status(400).json({ code: 'INVALID_ANALYTICS_PAYLOAD', error: 'Invalid analytics event payload.' });
      return;
    }

    const clientIp = getClientIp(req);
    const rateDecision = publicAnalyticsLimiter.check(`${clientIp}:${slug}`);
    res.setHeader('X-RateLimit-Remaining', String(rateDecision.remaining));
    if (!rateDecision.allowed) {
      res.setHeader('Retry-After', String(rateDecision.retryAfterSeconds));
      res.status(429).json({
        code: 'RATE_LIMITED',
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        error: 'Analytics rate limit reached.',
      });
      return;
    }

    const dateKey = formatUtcDateKey();
    if (eventType === 'portfolio_view') {
      const dedupKey = `${clientIp}:${slug}:${dateKey}`;
      const lastSeen = recentViewCache.get(dedupKey);
      const now = Date.now();
      if (lastSeen && now - lastSeen < 10 * 60_000) {
        res.status(200).json({ recorded: false, deduplicated: true });
        return;
      }
      if (recentViewCache.size > 5000) recentViewCache.clear();
      recentViewCache.set(dedupKey, now);
    }

    try {
      const loaded = await portfolioLoader(slug);
      if (!loaded || !loaded.portfolio.published || !loaded.portfolio.ownerId) {
        res.status(404).json({ code: 'PORTFOLIO_NOT_FOUND', error: 'No published portfolio at handle.' });
        return;
      }

      if (loaded.portfolio.ownerId === 'showcase-system') {
        res.status(200).json({ recorded: false, referenceShowcase: true });
        return;
      }

      const eventId = `ev-${crypto.randomUUID().slice(0, 16)}`;
      const ownerId = loaded.portfolio.ownerId;
      const docPath = `portfolios/${encodeURIComponent(ownerId)}/analyticsEvents/${encodeURIComponent(eventId)}`;
      const written = await eventWriter(
        docPath,
        {
          portfolioOwnerId: ownerId,
          portfolioSlug: loaded.portfolio.slug,
          tailoredId: loaded.isTailored ? loaded.portfolio.id.slice(0, 128) : '',
          eventType,
          dateKey,
          targetId: clampString(body.targetId, 64) || loaded.portfolio.slug.slice(0, 64),
          targetLabel: clampString(body.targetLabel, 140) || loaded.portfolio.profile.fullName.slice(0, 140),
          isTailored: loaded.isTailored,
        },
        'createdAt',
      );

      res.status(written ? 201 : 202).json({ recorded: written });
    } catch {
      res.status(502).json({ code: 'ANALYTICS_FAILED', error: 'Unable to record event right now.' });
    }
  });

  // --- Server-Side Spam-Protected Public Client Inquiry Form (No Client Login Required) ---
  app.post('/api/public/inquiry', async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;

    // Silent honeypot drop for automated form bots
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      res.status(201).json({ received: true, id: 'accepted' });
      return;
    }

    const slug = normalizeSlug(clampString(body.slug, 80));
    const senderName = clampString(body.senderName, 80);
    const senderEmail = clampString(body.senderEmail, 120);
    const message = clampString(body.message, 2000);

    if (!isValidSlug(slug)) {
      res.status(400).json({ code: 'INVALID_SLUG', error: 'Invalid portfolio handle.' });
      return;
    }
    if (!senderName) {
      res.status(400).json({ code: 'INVALID_NAME', error: 'Please provide your name.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(senderEmail)) {
      res.status(400).json({ code: 'INVALID_EMAIL', error: 'Please provide a valid reply email address.' });
      return;
    }
    if (message.length < 5) {
      res.status(400).json({
        code: 'INVALID_MESSAGE',
        error: 'Please enter a short message describing your project or role (at least 5 characters).',
      });
      return;
    }

    const clientIp = getClientIp(req);
    const rateDecision = publicInquiryLimiter.check(`${clientIp}:${slug}`);
    res.setHeader('X-RateLimit-Remaining', String(rateDecision.remaining));
    if (!rateDecision.allowed) {
      res.setHeader('Retry-After', String(rateDecision.retryAfterSeconds));
      res.status(429).json({
        code: 'RATE_LIMITED',
        retryAfterSeconds: rateDecision.retryAfterSeconds,
        error: `Inquiry limit reached for this portfolio. Please wait ${rateDecision.retryAfterSeconds}s before sending another message.`,
      });
      return;
    }

    try {
      const loaded = await portfolioLoader(slug);
      if (!loaded || !loaded.portfolio.published || !loaded.portfolio.ownerId) {
        res.status(404).json({ code: 'PORTFOLIO_NOT_FOUND', error: 'Published portfolio not found.' });
        return;
      }

      if (loaded.portfolio.ownerId === 'showcase-system') {
        res.status(201).json({
          received: true,
          id: 'showcase-demo',
          recipientName: loaded.portfolio.profile.fullName,
          note: 'Reference showcase inquiry previewed (no email sent to demo profile).',
        });
        return;
      }

      const inquiryId = `inq-${crypto.randomUUID().slice(0, 16)}`;
      const ownerId = loaded.portfolio.ownerId;
      const docPath = `portfolios/${encodeURIComponent(ownerId)}/inquiries/${encodeURIComponent(inquiryId)}`;
      const written = await eventWriter(
        docPath,
        {
          portfolioOwnerId: ownerId,
          portfolioSlug: loaded.portfolio.slug,
          portfolioTitle: clampString(
            loaded.opportunityTitle || loaded.portfolio.profile.fullName,
            120,
          ),
          senderName,
          senderEmail,
          companyOrRole: clampString(body.companyOrRole, 100),
          projectScope: clampString(body.projectScope, 140),
          budgetOrTimeline: clampString(body.budgetOrTimeline, 100),
          message,
          status: 'new',
        },
        'createdAt',
      );

      if (!written) {
        res.status(502).json({
          code: 'INQUIRY_PERSIST_FAILED',
          error: 'Unable to deliver inquiry to the owner inbox right now. Please try email.',
        });
        return;
      }

      res.status(201).json({
        received: true,
        id: inquiryId,
        recipientName: loaded.portfolio.profile.fullName,
      });
    } catch {
      res.status(502).json({
        code: 'INQUIRY_FAILED',
        error: 'Unable to send inquiry right now. Please try again.',
      });
    }
  });

  // --- Server-Side GitHub Repository Evidence Analyzer (Protected by Firebase ID Token) ---
  app.post('/api/github/analyze', requireFirebaseIdToken, async (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const repoUrl = clampString(body.repoUrl, 500);
    const refresh = body.refresh === true;
    if (!repoUrl) {
      res.status(400).json({ code: 'INVALID_URL', error: 'Please provide a public GitHub repository URL.' });
      return;
    }

    try {
      const outcome = await analyzeGithubRepositoryWithMeta(repoUrl, fetch, { refresh });
      res.setHeader('X-Cache', outcome.meta.cached ? 'HIT' : 'MISS');
      res.json({
        ...outcome.analysis,
        meta: outcome.meta,
      });
    } catch (error) {
      if (error instanceof GithubApiError) {
        res.status(error.status).json({
          code: error.code,
          error: error.message,
        });
        return;
      }
      res.status(502).json({
        code: 'GITHUB_ANALYSIS_FAILED',
        error: 'Unable to analyze GitHub repository right now. Please verify the URL and try again.',
      });
    }
  });

  // Reject unknown API paths cleanly with 404 JSON rather than falling back to SPA index.html
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'API route not found.' });
  });

  // --- Frontend Serving (Vite Dev Middleware or Production Static) ---
  const shouldUseVite = options.enableVite ?? process.env.NODE_ENV !== 'production';
  if (shouldUseVite) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const currentFilePath = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFilePath) {
  const port = Number(process.env.PORT || 3000);
  createApp().then((app) => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`FolioForge AI running on http://0.0.0.0:${port}`);
    });
  });
}
