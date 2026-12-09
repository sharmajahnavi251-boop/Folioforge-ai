import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import firebaseAppletConfig from '../firebase-applet-config.json' with { type: 'json' };
import {
  SHOWCASE_REFERENCE_PORTFOLIO,
  isValidSlug,
  normalizePortfolioRelationships,
  normalizeSlug,
  type GitHubRepoEvidence,
  type PortfolioAccent,
  type PortfolioData,
  type PortfolioProject,
  type PortfolioSkill,
  type PortfolioTemplate,
  type PortfolioTestimonial,
  type SkillProficiency,
} from '../src/types/portfolio.ts';

export interface FirestorePublicConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

export interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: null;
  arrayValue?: { values?: FirestoreRestValue[] };
  mapValue?: { fields?: Record<string, FirestoreRestValue> };
}

interface FirestoreRestDocument {
  name?: string;
  fields?: Record<string, FirestoreRestValue>;
}

interface FirestoreRestListResponse {
  documents?: FirestoreRestDocument[];
}

export function loadFirestorePublicConfig(): FirestorePublicConfig | null {
  try {
    if (firebaseAppletConfig?.projectId && firebaseAppletConfig?.apiKey) {
      return {
        projectId: firebaseAppletConfig.projectId,
        firestoreDatabaseId: firebaseAppletConfig.firestoreDatabaseId || '(default)',
        apiKey: firebaseAppletConfig.apiKey,
      };
    }
    const candidates = [
      path.resolve(process.cwd(), 'firebase-applet-config.json'),
      path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../firebase-applet-config.json'),
    ];
    for (const cfgPath of candidates) {
      if (!fs.existsSync(cfgPath)) continue;
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirestorePublicConfig>;
      if (raw.projectId && raw.apiKey) {
        return {
          projectId: raw.projectId,
          firestoreDatabaseId: raw.firestoreDatabaseId || '(default)',
          apiKey: raw.apiKey,
        };
      }
    }
    return null;
  } catch {
    return null;
  }
}

function decodeFirestoreValue(val: FirestoreRestValue | undefined): unknown {
  if (!val || typeof val !== 'object') return undefined;
  if ('stringValue' in val) return val.stringValue ?? '';
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('integerValue' in val) return Number(val.integerValue ?? 0);
  if ('doubleValue' in val) return Number(val.doubleValue ?? 0);
  if ('timestampValue' in val) return val.timestampValue ?? '';
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue?.values || []).map((item) => decodeFirestoreValue(item));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    const fields = val.mapValue?.fields || {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return undefined;
}

export function decodeFirestoreFields(
  fields: Record<string, FirestoreRestValue> | undefined,
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  if (!fields) return result;
  for (const [key, value] of Object.entries(fields)) {
    result[key] = decodeFirestoreValue(value);
  }
  return result;
}

export function encodeFirestoreValue(val: unknown): FirestoreRestValue {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map((item) => encodeFirestoreValue(item)) } };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreRestValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = encodeFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function docIdFromName(name: string | undefined, fallbackPrefix: string, index: number): string {
  if (!name) return `${fallbackPrefix}-${index + 1}`;
  const parts = name.split('/');
  return parts[parts.length - 1] || `${fallbackPrefix}-${index + 1}`;
}

async function fetchRestDocument(
  cfg: FirestorePublicConfig,
  docPath: string,
  fetchImpl: typeof fetch,
): Promise<{ id: string; data: Record<string, unknown> } | null> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/${docPath}?key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetchImpl(url, { method: 'GET' });
  if (res.status === 404 || res.status === 403) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`FIRESTORE_REST_ERROR_${res.status}`);
  }
  const doc = (await res.json()) as FirestoreRestDocument;
  return {
    id: docIdFromName(doc.name, 'doc', 0),
    data: decodeFirestoreFields(doc.fields),
  };
}

async function fetchRestSubcollection(
  cfg: FirestorePublicConfig,
  collectionPath: string,
  pageSize: number,
  fetchImpl: typeof fetch,
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents/${collectionPath}?pageSize=${pageSize}&key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetchImpl(url, { method: 'GET' });
  if (res.status === 404 || res.status === 403) {
    return [];
  }
  if (!res.ok) {
    return [];
  }
  const body = (await res.json()) as FirestoreRestListResponse;
  const docs = (body.documents || []).map((doc, idx) => ({
    id: docIdFromName(doc.name, 'item', idx),
    data: decodeFirestoreFields(doc.fields),
  }));
  docs.sort((a, b) => (Number(a.data.sortOrder) || 0) - (Number(b.data.sortOrder) || 0));
  return docs;
}

export interface ServerPublicPortfolioResult {
  portfolio: PortfolioData;
  isTailored: boolean;
  opportunityTitle?: string;
}

function normalizeTemplate(raw: unknown): PortfolioTemplate {
  return raw === 'noir' || raw === 'minimal' || raw === 'terminal' ? raw : 'editorial';
}

function normalizeAccent(raw: unknown): PortfolioAccent {
  return raw === 'emerald' || raw === 'amber' || raw === 'crimson' ? raw : 'cobalt';
}

function decodeSkillsList(entries: Array<{ id?: string; data: Record<string, unknown> }>): PortfolioSkill[] {
  return entries.map(({ id, data }, idx) => {
    const prof = data.proficiency;
    const proficiency: SkillProficiency =
      prof === 'Core' || prof === 'Advanced' || prof === 'Working' ? prof : 'Core';
    return {
      id: String(data.id || id || `skill-${idx + 1}`),
      name: String(data.name || ''),
      category: String(data.category || 'General'),
      proficiency,
      years: data.years ? String(data.years) : '',
    };
  });
}

function decodeProjectsList(entries: Array<{ id?: string; data: Record<string, unknown> }>): PortfolioProject[] {
  return entries.map(({ id, data }, idx) => ({
    id: String(data.id || id || `prj-${idx + 1}`),
    title: String(data.title || ''),
    role: String(data.role || ''),
    year: String(data.year || ''),
    category: String(data.category || ''),
    summary: String(data.summary || ''),
    outcome: String(data.outcome || ''),
    technologies: Array.isArray(data.technologies) ? data.technologies.map(String).slice(0, 12) : [],
    skillIds: Array.isArray(data.skillIds) ? data.skillIds.map(String).slice(0, 25) : [],
    liveUrl: String(data.liveUrl || ''),
    repoUrl: String(data.repoUrl || ''),
    coverImage: String(data.coverImage || ''),
    evidenceImages: Array.isArray(data.evidenceImages) ? data.evidenceImages.map(String).slice(0, 4) : [],
    featured: Boolean(data.featured),
  }));
}

function decodeTestimonialsList(entries: Array<{ id?: string; data: Record<string, unknown> }>): PortfolioTestimonial[] {
  return entries.map(({ id, data }, idx) => ({
    id: String(data.id || id || `test-${idx + 1}`),
    quote: String(data.quote || ''),
    author: String(data.author || ''),
    role: String(data.role || ''),
    organization: String(data.organization || ''),
  }));
}

function decodeGithubEvidenceList(entries: Array<{ id?: string; data: Record<string, unknown> }>): GitHubRepoEvidence[] {
  return entries.map(({ id, data }, idx) => ({
    id: String(data.id || id || `gh-${idx + 1}`),
    projectId: String(data.projectId || ''),
    repoFullName: String(data.repoFullName || ''),
    repoUrl: String(data.repoUrl || ''),
    description: String(data.description || ''),
    defaultBranch: String(data.defaultBranch || 'main'),
    licenseName: String(data.licenseName || ''),
    stars: Number(data.stars) || 0,
    forks: Number(data.forks) || 0,
    openIssues: Number(data.openIssues) || 0,
    recentCommitCount: Number(data.recentCommitCount) || 0,
    totalCommits: Number(data.totalCommits) || 0,
    contributorCount: Number(data.contributorCount) || 0,
    hasReadme: Boolean(data.hasReadme),
    lastUpdatedAt: String(data.lastUpdatedAt || ''),
    fetchedAt: String(data.fetchedAt || ''),
    languages: Array.isArray(data.languages)
      ? data.languages
          .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
          .map((l) => ({
            name: String(l.name || ''),
            bytes: Number(l.bytes) || 0,
            percentage: Number(l.percentage) || 0,
          }))
          .slice(0, 12)
      : [],
    topics: Array.isArray(data.topics) ? data.topics.map(String).slice(0, 15) : [],
    topContributors: Array.isArray(data.topContributors)
      ? data.topContributors
          .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
          .map((c) => ({
            login: String(c.login || ''),
            avatarUrl: String(c.avatarUrl || ''),
            contributions: Number(c.contributions) || 0,
            htmlUrl: String(c.htmlUrl || ''),
          }))
          .slice(0, 8)
      : [],
    matchedSkillIds: Array.isArray(data.matchedSkillIds)
      ? data.matchedSkillIds.map(String).slice(0, 25)
      : [],
  }));
}

/**
 * Fetches an explicitly published portfolio snapshot from `/publishedPortfolios/{slug}`
 * using the public Firestore REST API, so Firestore security rules remain the
 * single authoritative visibility gate (drafts and private client briefs are isolated).
 */
export async function fetchPublishedPortfolioForServer(
  rawSlug: string,
  options?: {
    fetchImpl?: typeof fetch;
    config?: FirestorePublicConfig | null;
  },
): Promise<ServerPublicPortfolioResult | null> {
  const cleanSlug = normalizeSlug(rawSlug);
  if (!isValidSlug(cleanSlug)) {
    return null;
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const cfg = options?.config !== undefined ? options.config : loadFirestorePublicConfig();

  if (!cfg) {
    if (cleanSlug === SHOWCASE_REFERENCE_PORTFOLIO.slug) {
      return { portfolio: SHOWCASE_REFERENCE_PORTFOLIO, isTailored: false };
    }
    return null;
  }

  // Primary path: frozen explicit snapshot in /publishedPortfolios/{slug}
  const snapshotDoc = await fetchRestDocument(
    cfg,
    `publishedPortfolios/${encodeURIComponent(cleanSlug)}`,
    fetchImpl,
  );
  if (snapshotDoc) {
    const snap = snapshotDoc.data;
    if (snap.published !== true || snap.approved !== true) {
      return null;
    }

    const rawSkills = Array.isArray(snap.skills) ? snap.skills : [];
    const rawProjects = Array.isArray(snap.projects) ? snap.projects : [];
    const rawTestimonials = Array.isArray(snap.testimonials) ? snap.testimonials : [];
    const rawGithub = Array.isArray(snap.githubEvidence) ? snap.githubEvidence : [];

    const toEntries = (arr: unknown[]) =>
      arr
        .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
        .map((data) => ({ data }));

    const portfolio = normalizePortfolioRelationships({
      id: String(snap.portfolioId || cleanSlug),
      ownerId: String(snap.ownerId || ''),
      slug: String(snap.slug || cleanSlug),
      published: true,
      publishedAt: typeof snap.publishedAt === 'string' ? snap.publishedAt : null,
      updatedAt: typeof snap.updatedAt === 'string' ? snap.updatedAt : new Date().toISOString(),
      template: normalizeTemplate(snap.template),
      accent: normalizeAccent(snap.accent),
      profile: {
        fullName: String(snap.fullName || ''),
        headline: String(snap.headline || ''),
        tagline: String(snap.tagline || ''),
        bio: String(snap.bio || ''),
        location: String(snap.location || ''),
        availability: String(snap.availability || ''),
        avatarUrl: String(snap.avatarUrl || ''),
        experienceYears: String(snap.experienceYears || ''),
        completedProjectsLabel: String(snap.completedProjectsLabel || ''),
        educationOrFocus: String(snap.educationOrFocus || ''),
      },
      skills: decodeSkillsList(toEntries(rawSkills)),
      projects: decodeProjectsList(toEntries(rawProjects)),
      testimonials: decodeTestimonialsList(toEntries(rawTestimonials)),
      githubEvidence: decodeGithubEvidenceList(toEntries(rawGithub)),
      contact: {
        email: String(snap.contactEmail || ''),
        website: String(snap.contactWebsite || ''),
        github: String(snap.contactGithub || ''),
        linkedin: String(snap.contactLinkedin || ''),
        dribbble: String(snap.contactDribbble || ''),
        twitter: String(snap.contactTwitter || ''),
        bookingUrl: String(snap.contactBookingUrl || ''),
        ctaLabel: String(snap.contactCtaLabel || 'Send an Inquiry'),
      },
    });

    const isTailored = snap.targetType === 'tailored';
    return {
      portfolio,
      isTailored,
      opportunityTitle:
        isTailored && snap.opportunityTitle ? String(snap.opportunityTitle) : undefined,
    };
  }

  // Fallback for legacy published docs or unit-test mocks when /publishedPortfolios/{slug} is absent
  const slugDoc = await fetchRestDocument(cfg, `slugs/${encodeURIComponent(cleanSlug)}`, fetchImpl);
  if (!slugDoc) {
    if (cleanSlug === SHOWCASE_REFERENCE_PORTFOLIO.slug) {
      return { portfolio: SHOWCASE_REFERENCE_PORTFOLIO, isTailored: false };
    }
    return null;
  }

  if (slugDoc.data.published !== true) {
    return null;
  }

  const targetType = slugDoc.data.targetType === 'tailored' ? 'tailored' : 'primary';
  const targetId = String(slugDoc.data.portfolioId || slugDoc.data.ownerId || '').trim();
  if (!targetId) {
    return null;
  }

  const baseCollection = targetType === 'tailored' ? 'tailoredPortfolios' : 'portfolios';
  const rootPath = `${baseCollection}/${encodeURIComponent(targetId)}`;
  const rootDoc = await fetchRestDocument(cfg, rootPath, fetchImpl);

  if (!rootDoc || rootDoc.data.published !== true) {
    return null;
  }

  if (targetType === 'tailored' && rootDoc.data.approved !== true) {
    return null;
  }

  const [skillDocs, projectDocs, testimonialDocs, githubDocs] = await Promise.all([
    fetchRestSubcollection(cfg, `${rootPath}/skills`, 50, fetchImpl),
    fetchRestSubcollection(cfg, `${rootPath}/projects`, 50, fetchImpl),
    fetchRestSubcollection(cfg, `${rootPath}/testimonials`, 25, fetchImpl),
    fetchRestSubcollection(cfg, `${rootPath}/githubEvidence`, 20, fetchImpl),
  ]);

  const root = rootDoc.data;
  const portfolio = normalizePortfolioRelationships({
    id: rootDoc.id,
    ownerId: String(root.ownerId || rootDoc.id),
    slug: String(root.slug || cleanSlug),
    published: true,
    publishedAt: typeof root.publishedAt === 'string' ? root.publishedAt : null,
    updatedAt: typeof root.updatedAt === 'string' ? root.updatedAt : new Date().toISOString(),
    template: normalizeTemplate(root.template),
    accent: normalizeAccent(root.accent),
    profile: {
      fullName: String(root.fullName || ''),
      headline: String(root.headline || ''),
      tagline: String(root.tagline || ''),
      bio: String(root.bio || ''),
      location: String(root.location || ''),
      availability: String(root.availability || ''),
      avatarUrl: String(root.avatarUrl || ''),
      experienceYears: String(root.experienceYears || ''),
      completedProjectsLabel: String(root.completedProjectsLabel || ''),
      educationOrFocus: String(root.educationOrFocus || ''),
    },
    skills: decodeSkillsList(skillDocs),
    projects: decodeProjectsList(projectDocs),
    testimonials: decodeTestimonialsList(testimonialDocs),
    githubEvidence: decodeGithubEvidenceList(githubDocs),
    contact: {
      email: String(root.contactEmail || ''),
      website: String(root.contactWebsite || ''),
      github: String(root.contactGithub || ''),
      linkedin: String(root.contactLinkedin || ''),
      dribbble: String(root.contactDribbble || ''),
      twitter: String(root.contactTwitter || ''),
      bookingUrl: String(root.contactBookingUrl || ''),
      ctaLabel: String(root.contactCtaLabel || 'Start a Conversation'),
    },
  });

  return {
    portfolio,
    isTailored: targetType === 'tailored',
    opportunityTitle:
      targetType === 'tailored' && root.opportunityTitle
        ? String(root.opportunityTitle)
        : undefined,
  };
}

export async function fetchPublicMediaAsset(
  ownerId: string,
  assetId: string,
  options?: {
    fetchImpl?: typeof fetch;
    config?: FirestorePublicConfig | null;
  },
): Promise<{ mimeType: string; buffer: Buffer } | null> {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(ownerId) || !/^[A-Za-z0-9_.-]{1,128}$/.test(assetId)) {
    return null;
  }
  const fetchImpl = options?.fetchImpl ?? fetch;
  const cfg = options?.config !== undefined ? options.config : loadFirestorePublicConfig();
  if (!cfg) return null;

  const doc = await fetchRestDocument(
    cfg,
    `portfolios/${encodeURIComponent(ownerId)}/mediaAssets/${encodeURIComponent(assetId)}`,
    fetchImpl,
  );
  if (!doc || doc.data.isPublic !== true) {
    return null;
  }

  const mimeType = String(doc.data.mimeType || '');
  if (mimeType !== 'image/jpeg' && mimeType !== 'image/webp' && mimeType !== 'image/png') {
    return null;
  }

  const dataBase64 = String(doc.data.dataBase64 || '');
  if (!dataBase64) return null;

  return {
    mimeType,
    buffer: Buffer.from(dataBase64, 'base64'),
  };
}

export async function commitPublicFirestoreCreate(
  docPath: string,
  fieldsObj: Record<string, unknown>,
  serverTimestampField: string,
  options?: {
    fetchImpl?: typeof fetch;
    config?: FirestorePublicConfig | null;
  },
): Promise<boolean> {
  const fetchImpl = options?.fetchImpl ?? fetch;
  const cfg = options?.config !== undefined ? options.config : loadFirestorePublicConfig();
  if (!cfg) return false;

  const fullDocName = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/${docPath}`;
  const encodedFields: Record<string, FirestoreRestValue> = {};
  for (const [k, v] of Object.entries(fieldsObj)) {
    if (v !== undefined) {
      encodedFields[k] = encodeFirestoreValue(v);
    }
  }

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.firestoreDatabaseId)}/documents:commit?key=${encodeURIComponent(cfg.apiKey)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: fullDocName,
            fields: encodedFields,
          },
          updateTransforms: [
            {
              fieldPath: serverTimestampField,
              setToServerValue: 'REQUEST_TIME',
            },
          ],
          currentDocument: {
            exists: false,
          },
        },
      ],
    }),
  });

  return res.ok;
}
