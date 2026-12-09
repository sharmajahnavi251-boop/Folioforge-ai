import type {
  ExtractedRequirementSkill,
  GitHubRepoEvidence,
  ParsedResumeImport,
  PortfolioChatCitation,
  PortfolioData,
  SkillProficiency,
} from '../types/portfolio';
import { clampStr, computePortfolioEvidenceOverview, sanitizeExternalUrl } from '../types/portfolio';
import { auth } from './firebase';

export class AiServiceError extends Error {
  code?: string;
  retryAfterSeconds?: number;

  constructor(message: string, code?: string, retryAfterSeconds?: number) {
    super(message);
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class GithubServiceError extends Error {
  code?: string;
  status?: number;

  constructor(message: string, code?: string, status?: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export type GithubRepoApiPayload = Omit<
  GitHubRepoEvidence,
  'id' | 'projectId' | 'matchedSkillIds'
>;

export interface GithubAnalysisMeta {
  cached: boolean;
  authMode: 'authenticated' | 'unauthenticated';
  rateLimitRemaining: number | null;
  rateLimitResetAt: string | null;
}

export interface OpportunityAiExtractionResponse {
  opportunityTitle: string;
  extractedSkills: ExtractedRequirementSkill[];
  recommendations: string[];
  tailoredHeadline: string;
  tailoredTagline: string;
  tailoredBio: string;
  isMock?: boolean;
}

export interface RepresentativeChatTurnPayload {
  role: 'user' | 'assistant';
  text: string;
}

export async function analyzeGithubRepositoryDetailed(
  repoUrl: string,
  options?: { refresh?: boolean },
): Promise<{ evidence: GithubRepoApiPayload; meta?: GithubAnalysisMeta }> {
  const user = auth.currentUser;
  if (!user) {
    throw new GithubServiceError(
      'Please sign in with Google to run live GitHub repository analysis.',
      'AUTH_REQUIRED',
      401,
    );
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/github/analyze', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ repoUrl, refresh: Boolean(options?.refresh) }),
  });

  const text = await res.text();
  let parsed: { error?: string; code?: string; meta?: GithubAnalysisMeta } & Record<string, unknown> =
    {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new GithubServiceError(
      typeof parsed.error === 'string'
        ? parsed.error
        : `GitHub repository analysis failed (${res.status})`,
      typeof parsed.code === 'string' ? parsed.code : undefined,
      res.status,
    );
  }

  const { meta, ...rest } = parsed;
  return {
    evidence: rest as unknown as GithubRepoApiPayload,
    meta,
  };
}

export async function analyzeGithubRepository(
  repoUrl: string,
  options?: { refresh?: boolean },
): Promise<GithubRepoApiPayload> {
  const { evidence } = await analyzeGithubRepositoryDetailed(repoUrl, options);
  return evidence;
}

export async function enhanceWithAi(input: {
  task: 'bio' | 'tagline' | 'project_summary' | 'skills';
  role?: string;
  notes: string;
  projectTitle?: string;
}): Promise<{
  task: string;
  text?: string;
  skills?: Array<{ name: string; category: string; proficiency: SkillProficiency }>;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new AiServiceError('Please sign in with Google to use the AI writing assistant.');
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/ai/enhance', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify(input),
  });

  const text = await res.text();
  let parsed: { error?: string; code?: string } & Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new AiServiceError(
      typeof parsed.error === 'string' ? parsed.error : `AI request failed (${res.status})`,
      typeof parsed.code === 'string' ? parsed.code : undefined,
    );
  }

  return parsed as {
    task: string;
    text?: string;
    skills?: Array<{ name: string; category: string; proficiency: SkillProficiency }>;
  };
}

export async function requestOpportunityMatchAi(input: {
  opportunityTitle?: string;
  requirementText: string;
  portfolio: PortfolioData;
}): Promise<OpportunityAiExtractionResponse> {
  const user = auth.currentUser;
  if (!user) {
    throw new AiServiceError(
      'Please sign in with Google to run Gemini requirement matching.',
      'AUTH_REQUIRED',
    );
  }

  const idToken = await user.getIdToken();
  const res = await fetch('/api/ai/opportunity-match', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      opportunityTitle: input.opportunityTitle,
      requirementText: input.requirementText,
      portfolioSkills: input.portfolio.skills.map((s) => ({
        id: s.id,
        name: s.name,
        category: s.category,
      })),
      projectSummaries: input.portfolio.projects.map((p) => ({
        title: p.title,
        summary: p.summary,
        technologies: p.technologies,
      })),
    }),
  });

  const text = await res.text();
  let parsed: { error?: string; code?: string } & Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new AiServiceError(
      typeof parsed.error === 'string'
        ? parsed.error
        : `Opportunity analysis failed (${res.status})`,
      typeof parsed.code === 'string' ? parsed.code : undefined,
    );
  }

  return parsed as unknown as OpportunityAiExtractionResponse;
}

export async function sendRepresentativeChatMessage(input: {
  slug: string;
  question: string;
  history: RepresentativeChatTurnPayload[];
}): Promise<{
  reply: string;
  citations: PortfolioChatCitation[];
  portfolioName: string;
  slug: string;
}> {
  const res = await fetch('/api/public/portfolio-chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });

  const text = await res.text();
  let parsed: {
    error?: string;
    code?: string;
    retryAfterSeconds?: number;
    reply?: string;
    citations?: PortfolioChatCitation[];
    portfolioName?: string;
    slug?: string;
  } = {};
  try {
    parsed = text ? (JSON.parse(text) as typeof parsed) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new AiServiceError(
      typeof parsed.error === 'string' ? parsed.error : `Chat request failed (${res.status})`,
      typeof parsed.code === 'string' ? parsed.code : undefined,
      typeof parsed.retryAfterSeconds === 'number' ? parsed.retryAfterSeconds : undefined,
    );
  }

  return {
    reply: String(parsed.reply || ''),
    citations: Array.isArray(parsed.citations) ? parsed.citations : [],
    portfolioName: String(parsed.portfolioName || ''),
    slug: String(parsed.slug || input.slug),
  };
}

export async function importResumeWithAi(resumeText: string): Promise<ParsedResumeImport> {
  const user = auth.currentUser;
  if (!user) {
    throw new AiServiceError('Please sign in with Google to run AI resume extraction.', 'AUTH_REQUIRED');
  }
  const idToken = await user.getIdToken();
  const res = await fetch('/api/ai/resume-import', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ resumeText }),
  });

  const text = await res.text();
  let parsed: { error?: string; code?: string } & Record<string, unknown> = {};
  try {
    parsed = text ? (JSON.parse(text) as typeof parsed) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new AiServiceError(
      typeof parsed.error === 'string' ? parsed.error : `Resume extraction failed (${res.status})`,
      typeof parsed.code === 'string' ? parsed.code : undefined,
    );
  }

  return parsed as unknown as ParsedResumeImport;
}

export async function submitPublicClientInquiry(input: {
  slug: string;
  senderName: string;
  senderEmail: string;
  companyOrRole?: string;
  projectScope?: string;
  budgetOrTimeline?: string;
  message: string;
  website?: string;
}): Promise<{ received: boolean; id: string; recipientName?: string; note?: string }> {
  const res = await fetch('/api/public/inquiry', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const text = await res.text();
  let parsed: {
    error?: string;
    code?: string;
    received?: boolean;
    id?: string;
    recipientName?: string;
    note?: string;
  } = {};
  try {
    parsed = text ? (JSON.parse(text) as typeof parsed) : {};
  } catch {
    parsed = {};
  }

  if (!res.ok) {
    throw new AiServiceError(
      typeof parsed.error === 'string' ? parsed.error : `Inquiry failed (${res.status})`,
      typeof parsed.code === 'string' ? parsed.code : undefined,
    );
  }

  return {
    received: Boolean(parsed.received),
    id: String(parsed.id || ''),
    recipientName: parsed.recipientName,
    note: parsed.note,
  };
}

export function buildExplicitMockAiSuggestion(input: {
  task: 'bio' | 'tagline' | 'project_summary' | 'skills';
  role?: string;
  notes: string;
  projectTitle?: string;
}): {
  target: 'bio' | 'tagline' | 'project_summary' | 'skills';
  text?: string;
  skills?: Array<{ name: string; category: string; proficiency: SkillProficiency }>;
  isMock: true;
} {
  const cleanRole = (input.role || 'Full-Stack Developer & Designer').trim();
  const cleanTitle = (input.projectTitle || 'Selected Project').trim();

  if (input.task === 'tagline') {
    return {
      target: 'tagline',
      isMock: true,
      text: `I help teams turn early ideas into reliable, accessible web applications as a ${cleanRole.toLowerCase()}.`,
    };
  }

  if (input.task === 'project_summary') {
    return {
      target: 'project_summary',
      isMock: true,
      text: `Designed and engineered ${cleanTitle} to streamline user workflows with clear visual hierarchy, responsive components, and dependable backend integration.`,
    };
  }

  if (input.task === 'skills') {
    return {
      target: 'skills',
      isMock: true,
      skills: [
        { name: 'React & TypeScript', category: 'Engineering', proficiency: 'Core' },
        { name: 'Cloud Firestore & Auth', category: 'Engineering', proficiency: 'Advanced' },
        { name: 'Tailwind CSS', category: 'Design & UI', proficiency: 'Core' },
        { name: 'Vitest Testing', category: 'Quality', proficiency: 'Working' },
      ],
    };
  }

  return {
    target: 'bio',
    isMock: true,
    text: `I am an early-career ${cleanRole} focused on building clean, user-friendly web software from initial wireframes through deployment. I enjoy solving practical product problems, documenting my engineering decisions, and collaborating with teams seeking dependable delivery.`,
  };
}

const KNOWN_REQUIREMENT_TOKENS: Array<{ pattern: RegExp; label: string; category: string }> = [
  { pattern: /\breact\b/i, label: 'React', category: 'Engineering' },
  { pattern: /\btypescript\b/i, label: 'TypeScript', category: 'Engineering' },
  { pattern: /\bjavascript\b/i, label: 'JavaScript', category: 'Engineering' },
  { pattern: /\bnode\.?js\b|\bexpress\b/i, label: 'Node.js & Express', category: 'Engineering' },
  { pattern: /\bfirestore\b|\bfirebase\b/i, label: 'Firebase & Firestore', category: 'Engineering' },
  { pattern: /\btailwind\b/i, label: 'Tailwind CSS', category: 'Design & UI' },
  { pattern: /\bfigma\b/i, label: 'Figma', category: 'Design & UI' },
  { pattern: /\baccessibility\b|\bwcag\b/i, label: 'Accessibility (WCAG)', category: 'Design & UI' },
  { pattern: /\bnext\.?js\b/i, label: 'Next.js', category: 'Engineering' },
  { pattern: /\bpython\b/i, label: 'Python', category: 'Engineering' },
  { pattern: /\bgraphql\b/i, label: 'GraphQL', category: 'Engineering' },
  { pattern: /\brest\s*api\b|\bapis?\b/i, label: 'REST APIs', category: 'Engineering' },
  { pattern: /\bdocker\b|\bcloud run\b/i, label: 'Docker & Cloud Run', category: 'Infrastructure' },
  { pattern: /\bpostgres(?:ql)?\b|\bsql\b/i, label: 'PostgreSQL / SQL', category: 'Data' },
  { pattern: /\bvitest\b|\bjest\b|\btesting\b/i, label: 'Automated Testing', category: 'Quality' },
  { pattern: /\bgit(?:hub)?\b/i, label: 'Git & GitHub', category: 'Infrastructure' },
];

export function buildExplicitMockOpportunityExtraction(
  input: { opportunityTitle?: string; requirementText: string },
  portfolio: PortfolioData,
): OpportunityAiExtractionResponse & { isMock: true } {
  const lower = input.requirementText.toLowerCase();
  const matchedByPattern = KNOWN_REQUIREMENT_TOKENS.filter((entry) => entry.pattern.test(lower)).map(
    (entry) => ({
      name: entry.label,
      category: entry.category,
      importance: 'must_have' as const,
    }),
  );

  // Also check any declared portfolio skills explicitly mentioned in the brief
  const portfolioMentions = portfolio.skills
    .filter((sk) =>
      sk.name
        .toLowerCase()
        .split(/[\s&/]+/)
        .some((tok) => tok.length >= 3 && lower.includes(tok)),
    )
    .map((sk) => ({
      name: sk.name,
      category: sk.category,
      importance: 'must_have' as const,
      matchedPortfolioSkillId: sk.id,
    }));

  const merged: ExtractedRequirementSkill[] = [];
  const seen = new Set<string>();
  for (const item of [...portfolioMentions, ...matchedByPattern]) {
    const key = item.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }

  if (merged.length === 0) {
    merged.push(
      { name: 'Frontend Architecture', category: 'Engineering', importance: 'must_have' },
      { name: 'UI/UX Implementation', category: 'Design & UI', importance: 'must_have' },
      { name: 'API Integration', category: 'Engineering', importance: 'nice_to_have' },
    );
  }

  const cleanTitle = (input.opportunityTitle || 'Tailored Client Role').trim().slice(0, 120);

  return {
    isMock: true,
    opportunityTitle: cleanTitle,
    extractedSkills: merged.slice(0, 10),
    recommendations: [
      'Highlight your strongest project with live URL and GitHub proof near the top of this tailored portfolio.',
      'Attach repository or outcome evidence to any requirement skills currently marked as Declared Only.',
    ],
    tailoredHeadline: portfolio.profile.headline || cleanTitle,
    tailoredTagline: `Focused deliverables for ${cleanTitle} backed by verified case studies and production code.`,
    tailoredBio:
      portfolio.profile.bio ||
      `${portfolio.profile.fullName} brings practical experience delivering responsive web applications and documented project outcomes aligned with ${cleanTitle}.`,
  };
}

export function buildExplicitMockResumeImport(rawResumeText: string): ParsedResumeImport {
  const clean = rawResumeText.trim();
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const firstLine = lines[0] || '';
  const emailMatch = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.exec(clean);
  const githubMatch = /https?:\/\/github\.com\/[A-Za-z0-9_-]+/i.exec(clean);
  const linkedinMatch = /https?:\/\/(?:www\.)?linkedin\.com\/in\/[A-Za-z0-9_-]+/i.exec(clean);

  const extractedSkills = KNOWN_REQUIREMENT_TOKENS.filter((entry) => entry.pattern.test(clean)).map(
    (entry) => ({
      name: entry.label,
      category: entry.category,
      proficiency: 'Core' as SkillProficiency,
      years: '',
    }),
  );

  return {
    fullName:
      firstLine && firstLine.length <= 60 && !firstLine.includes('@') && !firstLine.startsWith('http')
        ? clampStr(firstLine, 80)
        : '',
    headline: lines[1] && lines[1].length <= 100 && !lines[1].includes('@') ? clampStr(lines[1], 120) : '',
    tagline: '',
    bio: clampStr(clean.slice(0, 600), 1500),
    location: '',
    experienceYears: '',
    educationOrFocus: '',
    skills: extractedSkills.slice(0, 15),
    projects: [],
    contactEmail: emailMatch ? clampStr(emailMatch[0], 120) : '',
    contactGithub: githubMatch ? sanitizeExternalUrl(githubMatch[0]) : '',
    contactLinkedin: linkedinMatch ? sanitizeExternalUrl(linkedinMatch[0]) : '',
    contactWebsite: '',
    isMock: true,
  };
}

export function buildExplicitMockRepresentativeReply(
  portfolio: PortfolioData,
  question: string,
): { reply: string; citations: PortfolioChatCitation[]; isMock: true } {
  const q = question.toLowerCase();
  const overview = computePortfolioEvidenceOverview(portfolio);

  if (/\bcontact\b|\bemail\b|\bhire\b|\bavailab|\breach\b|\bbook\b/.test(q)) {
    const contactParts = [
      portfolio.profile.availability ? `Availability: ${portfolio.profile.availability}.` : '',
      portfolio.contact.email ? `Email: ${portfolio.contact.email}.` : '',
      portfolio.contact.github ? `GitHub: ${portfolio.contact.github}.` : '',
      portfolio.contact.linkedin ? `LinkedIn: ${portfolio.contact.linkedin}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    return {
      isMock: true,
      citations: [],
      reply:
        contactParts ||
        `[Offline Sample Reply] ${portfolio.profile.fullName} has not listed direct contact channels on this portfolio yet.`,
    };
  }

  if (/\bproject\b|\bwork\b|\bbuilt\b|\bcase study\b|\bgithub\b/.test(q)) {
    const featured = portfolio.projects.slice(0, 3);
    const topProjects = featured
      .map(
        (p) =>
          `${p.title} (${p.year || 'Recent'}${p.outcome ? ` — ${p.outcome}` : ''})`,
      )
      .join('; ');
    return {
      isMock: true,
      citations: featured.map((p) => ({
        projectId: p.id,
        projectTitle: p.title,
        reason: p.outcome || 'Published portfolio case study',
      })),
      reply: topProjects
        ? `[Offline Sample Reply] Featured published projects by ${portfolio.profile.fullName}: ${topProjects}. Click any cited project below or on this page to inspect links and GitHub evidence.`
        : `[Offline Sample Reply] No published project case studies are listed on ${portfolio.profile.fullName}'s portfolio yet.`,
    };
  }

  if (/\bskill\b|\bstack\b|\btech\b|\bexperience\b/.test(q)) {
    const backed = overview.records
      .filter((r) => r.tier !== 'declared')
      .map((r) => `${r.skill.name} (${r.tier === 'repo_checked' ? 'repo-checked' : 'project-backed'})`)
      .slice(0, 6);
    const firstBackedProject = overview.records.find((r) => r.projectsWithProof.length > 0)
      ?.projectsWithProof[0];
    return {
      isMock: true,
      citations: firstBackedProject
        ? [
            {
              projectId: firstBackedProject.id,
              projectTitle: firstBackedProject.title,
              reason: 'Demonstrates verified portfolio skills',
            },
          ]
        : [],
      reply:
        backed.length > 0
          ? `[Offline Sample Reply] ${overview.coveredCount}/${overview.totalSkills} skills on this portfolio have linked project evidence, including: ${backed.join(', ')}.`
          : `[Offline Sample Reply] ${portfolio.profile.fullName} lists ${portfolio.skills.length} skills on this portfolio.`,
    };
  }

  return {
    isMock: true,
    citations: [],
    reply: `[Offline Sample Reply] ${portfolio.profile.fullName} is a ${portfolio.profile.headline || 'freelancer'} with ${portfolio.projects.length} published project(s) and ${overview.coveredCount}/${overview.totalSkills} evidence-backed skills. Ask about specific projects, tech stack, or how to get in touch.`,
  };
}


