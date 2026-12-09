export type PortfolioTemplate = 'editorial' | 'noir' | 'minimal' | 'terminal';
export type PortfolioAccent = 'cobalt' | 'emerald' | 'amber' | 'crimson';
export type SkillProficiency = 'Core' | 'Advanced' | 'Working';
export type SkillEvidenceTier = 'declared' | 'evidence_attached' | 'repo_checked';

export interface PortfolioSkill {
  id: string;
  name: string;
  category: string;
  proficiency: SkillProficiency;
  years?: string;
}

export interface PortfolioProject {
  id: string;
  title: string;
  role: string;
  year: string;
  category: string;
  summary: string;
  outcome: string;
  technologies: string[];
  skillIds: string[];
  liveUrl: string;
  repoUrl: string;
  coverImage: string;
  evidenceImages: string[];
  featured: boolean;
}

export interface GithubLanguageBreakdown {
  name: string;
  bytes: number;
  percentage: number;
}

export interface GithubContributorSummary {
  login: string;
  avatarUrl: string;
  contributions: number;
  htmlUrl: string;
}

export interface GitHubRepoEvidence {
  id: string;
  projectId: string;
  repoFullName: string;
  repoUrl: string;
  description: string;
  defaultBranch: string;
  licenseName: string;
  stars: number;
  forks: number;
  openIssues: number;
  recentCommitCount: number;
  totalCommits: number;
  contributorCount: number;
  hasReadme: boolean;
  lastUpdatedAt: string;
  fetchedAt: string;
  languages: GithubLanguageBreakdown[];
  topics: string[];
  topContributors: GithubContributorSummary[];
  matchedSkillIds: string[];
}

export interface PortfolioTestimonial {
  id: string;
  quote: string;
  author: string;
  role: string;
  organization: string;
}

export interface PortfolioContact {
  email: string;
  website: string;
  github: string;
  linkedin: string;
  dribbble: string;
  twitter: string;
  bookingUrl: string;
  ctaLabel: string;
}

export interface PortfolioProfile {
  fullName: string;
  headline: string;
  tagline: string;
  bio: string;
  location: string;
  availability: string;
  avatarUrl: string;
  experienceYears: string;
  completedProjectsLabel: string;
  educationOrFocus: string;
}

export interface PortfolioData {
  id: string;
  ownerId: string;
  slug: string;
  published: boolean;
  publishedAt: string | null;
  publishedRevisionAt?: string | null;
  hasUnpublishedChanges?: boolean;
  updatedAt: string;
  template: PortfolioTemplate;
  accent: PortfolioAccent;
  profile: PortfolioProfile;
  skills: PortfolioSkill[];
  projects: PortfolioProject[];
  testimonials: PortfolioTestimonial[];
  githubEvidence: GitHubRepoEvidence[];
  contact: PortfolioContact;
}

export interface PortfolioChatCitation {
  projectId: string;
  projectTitle: string;
  reason: string;
}

export interface GithubOwnershipAssessment {
  status: 'handle_matches_owner' | 'listed_contributor' | 'unverified_ownership' | 'no_handle_provided';
  ownerLogin: string;
  claimedHandle: string;
  contributorMatchLogin: string | null;
  contributorCommits: number | null;
  summary: string;
}

export type ClientInquiryStatus = 'new' | 'read' | 'archived';

export interface ClientInquiryRecord {
  id: string;
  portfolioOwnerId: string;
  portfolioSlug: string;
  portfolioTitle: string;
  senderName: string;
  senderEmail: string;
  companyOrRole: string;
  projectScope: string;
  budgetOrTimeline: string;
  message: string;
  status: ClientInquiryStatus;
  createdAt: string;
}

export interface ParsedResumeImport {
  fullName: string;
  headline: string;
  tagline: string;
  bio: string;
  location: string;
  experienceYears: string;
  educationOrFocus: string;
  skills: Array<{
    name: string;
    category: string;
    proficiency: SkillProficiency;
    years?: string;
  }>;
  projects: Array<{
    title: string;
    role: string;
    year: string;
    category: string;
    summary: string;
    outcome: string;
    technologies: string[];
    repoUrl: string;
    liveUrl: string;
  }>;
  contactEmail: string;
  contactGithub: string;
  contactLinkedin: string;
  contactWebsite: string;
  isMock?: boolean;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  photoUrl?: string;
}

export interface SkillEvidenceRecord {
  skill: PortfolioSkill;
  tier: SkillEvidenceTier;
  connectedProjects: PortfolioProject[];
  projectsWithProof: PortfolioProject[];
  matchedRepos: GitHubRepoEvidence[];
  hasScreenshots: boolean;
  hasLiveDemo: boolean;
  hasRepoLink: boolean;
}

export interface PortfolioEvidenceOverview {
  records: SkillEvidenceRecord[];
  bySkillId: Map<string, SkillEvidenceRecord>;
  totalSkills: number;
  declaredOnlyCount: number;
  evidenceAttachedCount: number;
  repoCheckedCount: number;
  coveredCount: number;
  coveragePercent: number;
  missingEvidenceSkills: PortfolioSkill[];
}

export const RESERVED_SLUGS = new Set([
  'api',
  'studio',
  'admin',
  'login',
  'register',
  'signup',
  'signin',
  'logout',
  'p',
  'assets',
  'health',
  'showcase',
]);

export const PRESET_COVERS = [
  {
    label: 'Financial Web App',
    url: '/src/assets/images/project_fintech_cover_1796796596829.jpg',
  },
  {
    label: 'Design System & Grid',
    url: '/src/assets/images/project_ai_workspace_cover_1796796596876.jpg',
  },
  {
    label: 'Mobile Reader App',
    url: '/src/assets/images/project_mobile_commerce_cover_1796796597216.jpg',
  },
  {
    label: 'Studio Desk Setup',
    url: '/src/assets/images/hero_portfolio_studio_1796796595919.jpg',
  },
];

export const PRESET_AVATARS = [
  {
    label: 'Editorial Portrait',
    url: '/src/assets/images/avatar_showcase_creator_1796796596430.jpg',
  },
];

export function normalizeSlug(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-\s]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);
}

export function isValidSlug(slug: string): boolean {
  if (!slug || slug.length < 3 || slug.length > 60) return false;
  if (RESERVED_SLUGS.has(slug)) return false;
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
}

const LOCAL_ASSET_URL_REGEX = /^\/src\/assets\/images\/[A-Za-z0-9_.-]+$/;
const LOCAL_MEDIA_URL_REGEX = /^\/api\/media\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/;

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    (LOCAL_ASSET_URL_REGEX.test(trimmed) || LOCAL_MEDIA_URL_REGEX.test(trimmed)) &&
    !trimmed.includes('..')
  ) {
    return trimmed.slice(0, 500);
  }
  if (trimmed.startsWith('/')) {
    return '';
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString().slice(0, 500);
    }
    return '';
  } catch {
    if (!trimmed.includes(':') && !trimmed.startsWith('//')) {
      return `https://${trimmed}`.slice(0, 500);
    }
    return '';
  }
}

export function clampStr(value: string | undefined, max: number): string {
  return (value ?? '').trim().slice(0, max);
}

export function extractGithubUsernameFromUrl(rawUrl: string | undefined): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (!parsed.hostname.toLowerCase().endsWith('github.com')) return '';
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length === 0) return '';
    const handle = segments[0].replace(/^@/, '').trim();
    return /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/.test(handle) ? handle : '';
  } catch {
    return '';
  }
}

export function computeGithubOwnershipAssessment(
  evidence: GitHubRepoEvidence,
  contactGithubUrl?: string,
): GithubOwnershipAssessment {
  const ownerLogin = (evidence.repoFullName.split('/')[0] || '').trim();
  const claimedHandle = extractGithubUsernameFromUrl(contactGithubUrl);

  const contributorMatch = claimedHandle
    ? (evidence.topContributors || []).find(
        (c) => c.login.toLowerCase() === claimedHandle.toLowerCase(),
      )
    : undefined;

  if (!claimedHandle) {
    return {
      status: 'no_handle_provided',
      ownerLogin,
      claimedHandle: '',
      contributorMatchLogin: null,
      contributorCommits: null,
      summary:
        'Repository metrics were fetched from the public GitHub REST API. Individual authorship is not verified because no GitHub profile handle is set in Contact & Socials.',
    };
  }

  if (ownerLogin && ownerLogin.toLowerCase() === claimedHandle.toLowerCase()) {
    return {
      status: 'handle_matches_owner',
      ownerLogin,
      claimedHandle,
      contributorMatchLogin: contributorMatch?.login || claimedHandle,
      contributorCommits: contributorMatch?.contributions ?? null,
      summary: contributorMatch
        ? `Repository owner (@${ownerLogin}) matches your Contact GitHub handle, with ${contributorMatch.contributions} commits recorded in the top contributors list.`
        : `Repository namespace (@${ownerLogin}) matches your Contact GitHub handle. OAuth commit-email proof is not performed.`,
    };
  }

  if (contributorMatch) {
    return {
      status: 'listed_contributor',
      ownerLogin,
      claimedHandle,
      contributorMatchLogin: contributorMatch.login,
      contributorCommits: contributorMatch.contributions,
      summary: `@${contributorMatch.login} appears in public contributors (${contributorMatch.contributions} commits) under organization/owner @${ownerLogin}.`,
    };
  }

  return {
    status: 'unverified_ownership',
    ownerLogin,
    claimedHandle,
    contributorMatchLogin: null,
    contributorCommits: null,
    summary: `Analysis is live from GitHub REST API, but @${claimedHandle} does not match repo owner @${ownerLogin} or appear in top ${Math.max(1, (evidence.topContributors || []).length)} listed contributors. Treat as external reference unless team contribution is explained.`,
  };
}

export function projectHasProofEvidence(project: PortfolioProject): boolean {
  return Boolean(
    sanitizeExternalUrl(project.liveUrl) ||
      sanitizeExternalUrl(project.repoUrl) ||
      sanitizeExternalUrl(project.coverImage) ||
      (project.evidenceImages && project.evidenceImages.some((img) => Boolean(sanitizeExternalUrl(img)))) ||
      project.outcome.trim(),
  );
}

/**
 * Computes truthful Skill-to-Evidence tiers from persisted portfolio projects and GitHub analyses.
 * - `repo_checked`: Skill has a confirmed association with a real GitHub API repository analysis.
 * - `evidence_attached`: Skill is connected to >= 1 portfolio project carrying real proof (live URL, repo URL, screenshot, or outcome).
 * - `declared`: Skill has no connected projects with supporting evidence yet.
 */
export function computePortfolioEvidenceOverview(portfolio: PortfolioData): PortfolioEvidenceOverview {
  const githubList = portfolio.githubEvidence || [];
  const validProjectIds = new Set(portfolio.projects.map((p) => p.id));

  const records: SkillEvidenceRecord[] = portfolio.skills.map((skill) => {
    const connectedProjects = portfolio.projects.filter((p) =>
      (p.skillIds || []).includes(skill.id),
    );
    const projectsWithProof = connectedProjects.filter(projectHasProofEvidence);

    const matchedRepos = githubList.filter(
      (ev) =>
        (ev.matchedSkillIds || []).includes(skill.id) &&
        (!ev.projectId || validProjectIds.has(ev.projectId) || connectedProjects.length > 0),
    );

    const hasScreenshots = connectedProjects.some(
      (p) =>
        Boolean(sanitizeExternalUrl(p.coverImage)) ||
        (p.evidenceImages || []).some((img) => Boolean(sanitizeExternalUrl(img))),
    );
    const hasLiveDemo = connectedProjects.some((p) => Boolean(sanitizeExternalUrl(p.liveUrl)));
    const hasRepoLink =
      matchedRepos.length > 0 || connectedProjects.some((p) => Boolean(sanitizeExternalUrl(p.repoUrl)));

    let tier: SkillEvidenceTier = 'declared';
    if (matchedRepos.length > 0) {
      tier = 'repo_checked';
    } else if (projectsWithProof.length > 0) {
      tier = 'evidence_attached';
    }

    return {
      skill,
      tier,
      connectedProjects,
      projectsWithProof,
      matchedRepos,
      hasScreenshots,
      hasLiveDemo,
      hasRepoLink,
    };
  });

  const bySkillId = new Map(records.map((r) => [r.skill.id, r]));
  const totalSkills = records.length;
  const repoCheckedCount = records.filter((r) => r.tier === 'repo_checked').length;
  const evidenceAttachedCount = records.filter((r) => r.tier === 'evidence_attached').length;
  const declaredOnlyCount = records.filter((r) => r.tier === 'declared').length;
  const coveredCount = repoCheckedCount + evidenceAttachedCount;
  const coveragePercent = totalSkills === 0 ? 0 : Math.round((coveredCount / totalSkills) * 100);
  const missingEvidenceSkills = records
    .filter((r) => r.tier === 'declared')
    .map((r) => r.skill);

  return {
    records,
    bySkillId,
    totalSkills,
    declaredOnlyCount,
    evidenceAttachedCount,
    repoCheckedCount,
    coveredCount,
    coveragePercent,
    missingEvidenceSkills,
  };
}

/**
 * Cleanly cascades a skill deletion across projects and GitHub repository analyses.
 */
export function removeSkillWithCascade(portfolio: PortfolioData, skillId: string): PortfolioData {
  return {
    ...portfolio,
    skills: portfolio.skills.filter((s) => s.id !== skillId),
    projects: portfolio.projects.map((p) => ({
      ...p,
      skillIds: (p.skillIds || []).filter((id) => id !== skillId),
    })),
    githubEvidence: (portfolio.githubEvidence || []).map((ev) => ({
      ...ev,
      matchedSkillIds: (ev.matchedSkillIds || []).filter((id) => id !== skillId),
    })),
  };
}

/**
 * Cleanly cascades a project deletion across skill connections and GitHub repository project links.
 */
export function removeProjectWithCascade(portfolio: PortfolioData, projectId: string): PortfolioData {
  return {
    ...portfolio,
    projects: portfolio.projects.filter((p) => p.id !== projectId),
    githubEvidence: (portfolio.githubEvidence || []).map((ev) =>
      ev.projectId === projectId ? { ...ev, projectId: '' } : ev,
    ),
  };
}

/**
 * Normalizes relationships so no stale skill IDs or project IDs remain.
 */
export function normalizePortfolioRelationships(portfolio: PortfolioData): PortfolioData {
  const validSkillIds = new Set(portfolio.skills.map((s) => s.id));
  const validProjectIds = new Set(portfolio.projects.map((p) => p.id));

  return {
    ...portfolio,
    projects: portfolio.projects.map((p) => ({
      ...p,
      skillIds: Array.from(new Set((p.skillIds || []).filter((id) => validSkillIds.has(id)))),
      evidenceImages: Array.from(
        new Set((p.evidenceImages || []).map((img) => sanitizeExternalUrl(img)).filter(Boolean)),
      ).slice(0, 4),
    })),
    githubEvidence: (portfolio.githubEvidence || []).map((ev) => ({
      ...ev,
      projectId: ev.projectId && validProjectIds.has(ev.projectId) ? ev.projectId : '',
      matchedSkillIds: Array.from(
        new Set((ev.matchedSkillIds || []).filter((id) => validSkillIds.has(id))),
      ),
    })),
  };
}

export const SHOWCASE_REFERENCE_PORTFOLIO: PortfolioData = {
  id: 'showcase-ananya-verma',
  ownerId: 'showcase-system',
  slug: 'ananya-verma',
  published: true,
  publishedAt: '2026-11-12T09:30:00.000Z',
  updatedAt: '2026-12-01T14:15:00.000Z',
  template: 'editorial',
  accent: 'cobalt',
  profile: {
    fullName: 'Ananya Verma',
    headline: 'Full-Stack Product Engineer & Interface Designer',
    tagline:
      'I help early-stage fintech and education teams ship fast, accessible web applications from architecture to polished UI.',
    bio: 'Final-year Computer Science student and independent product engineer based in Bengaluru. Over the past three years, I have partnered with seed-stage founders and university research labs to design and ship TypeScript web platforms, accessible design systems, and real-time analytics dashboards.',
    location: 'Bengaluru, India · Remote Worldwide',
    availability: 'Available for freelance sprints & 2027 engineering roles',
    avatarUrl: '/src/assets/images/avatar_showcase_creator_1796796596430.jpg',
    experienceYears: '3+ Years',
    completedProjectsLabel: '14 Shipped Products',
    educationOrFocus: 'B.Tech Computer Science · Interface Systems',
  },
  skills: [
    { id: 'sk-1', name: 'TypeScript & React', category: 'Engineering', proficiency: 'Core', years: '3 yrs' },
    { id: 'sk-2', name: 'Node.js & Express APIs', category: 'Engineering', proficiency: 'Core', years: '3 yrs' },
    { id: 'sk-3', name: 'Cloud Firestore & Security', category: 'Engineering', proficiency: 'Advanced', years: '2 yrs' },
    { id: 'sk-4', name: 'Tailwind CSS & Design Tokens', category: 'Design & UI', proficiency: 'Core', years: '3 yrs' },
    { id: 'sk-5', name: 'Figma Component Systems', category: 'Design & UI', proficiency: 'Advanced', years: '2 yrs' },
    { id: 'sk-6', name: 'WCAG AA Accessibility Audits', category: 'Design & UI', proficiency: 'Advanced', years: '2 yrs' },
    { id: 'sk-7', name: 'Google Cloud Run & Docker', category: 'Infrastructure', proficiency: 'Working', years: '1.5 yrs' },
    { id: 'sk-8', name: 'Vitest & Automated QA', category: 'Infrastructure', proficiency: 'Advanced', years: '2 yrs' },
  ],
  projects: [
    {
      id: 'prj-1',
      title: 'ClearLedger Freelance Cashflow',
      role: 'Lead Product Engineer',
      year: '2026',
      category: 'Fintech Web App',
      summary:
        'Built a multi-currency invoice reconciliation and quarterly cashflow dashboard for independent consultants, replacing error-prone spreadsheets with automated ledger categorization and PDF exports.',
      outcome: 'Reduced monthly bookkeeping time by 64% across 180 beta freelancers.',
      technologies: ['React', 'TypeScript', 'Node.js', 'Tailwind CSS'],
      skillIds: ['sk-1', 'sk-2', 'sk-3', 'sk-4'],
      liveUrl: 'https://clearledger.example.com',
      repoUrl: 'https://github.com/example/clearledger',
      coverImage: '/src/assets/images/project_fintech_cover_1796796596829.jpg',
      evidenceImages: [],
      featured: true,
    },
    {
      id: 'prj-2',
      title: 'Gridline Architectural Design System',
      role: 'Design Systems Engineer',
      year: '2025',
      category: 'Design Systems',
      summary:
        'Architected a shared 36-component UI kit and documentation portal unifying four university engineering portals under a single accessible typographic and spacing specification.',
      outcome: 'Cut front-end feature delivery time by 40% across 3 student product teams.',
      technologies: ['TypeScript', 'Figma', 'CSS Variables', 'Vitest'],
      skillIds: ['sk-1', 'sk-4', 'sk-5', 'sk-6', 'sk-8'],
      liveUrl: 'https://gridline.example.com',
      repoUrl: 'https://github.com/example/gridline-ui',
      coverImage: '/src/assets/images/project_ai_workspace_cover_1796796596876.jpg',
      evidenceImages: [],
      featured: true,
    },
    {
      id: 'prj-3',
      title: 'Monograph Mobile Reader',
      role: 'Frontend & UX Designer',
      year: '2025',
      category: 'Mobile Web',
      summary:
        'Designed and implemented a distraction-free daily reflection and long-form reading companion optimized for offline reading, crisp serif-sans pairing, and one-handed mobile navigation.',
      outcome: 'Achieved 98/100 Lighthouse performance and 4.8/5 usability rating in student pilot.',
      technologies: ['React', 'Vite', 'IndexedDB', 'Motion'],
      skillIds: ['sk-1', 'sk-6'],
      liveUrl: 'https://monograph.example.com',
      repoUrl: 'https://github.com/example/monograph-reader',
      coverImage: '/src/assets/images/project_mobile_commerce_cover_1796796597216.jpg',
      evidenceImages: [],
      featured: false,
    },
  ],
  testimonials: [
    {
      id: 'test-1',
      quote:
        'Ananya translated our messy financial spreadsheet requirements into a calm, reliable web interface in four weeks—and documented every edge case cleanly.',
      author: 'Rohan Kulkarni',
      role: 'Founder',
      organization: 'ClearLedger Labs',
    },
  ],
  githubEvidence: [],
  contact: {
    email: 'ananya.verma@example.com',
    website: 'https://ananyaverma.example.com',
    github: 'https://github.com/example',
    linkedin: 'https://linkedin.com/in/example',
    dribbble: 'https://dribbble.com/example',
    twitter: '',
    bookingUrl: '',
    ctaLabel: 'Send a Project Inquiry',
  },
};

export function createBlankStarterPortfolio(user?: PublicUser | null): PortfolioData {
  const rawName = clampStr(user?.name, 80);
  const candidateSlug = rawName ? normalizeSlug(rawName) : '';
  const initialSlug = isValidSlug(candidateSlug)
    ? candidateSlug
    : `portfolio-${Math.random().toString(36).slice(2, 6)}`;

  return {
    id: user?.id || 'local-draft',
    ownerId: user?.id || 'guest',
    slug: initialSlug,
    published: false,
    publishedAt: null,
    publishedRevisionAt: null,
    hasUnpublishedChanges: false,
    updatedAt: new Date().toISOString(),
    template: 'editorial',
    accent: 'cobalt',
    profile: {
      fullName: rawName || 'Your Name',
      headline: '',
      tagline: '',
      bio: '',
      location: '',
      availability: '',
      avatarUrl: '',
      experienceYears: '',
      completedProjectsLabel: '',
      educationOrFocus: '',
    },
    skills: [],
    projects: [],
    testimonials: [],
    githubEvidence: [],
    contact: {
      email: clampStr(user?.email, 120),
      website: '',
      github: '',
      linkedin: '',
      dribbble: '',
      twitter: '',
      bookingUrl: '',
      ctaLabel: 'Send an Inquiry',
    },
  };
}

export function createDefaultGuestDraft(): PortfolioData {
  return createBlankStarterPortfolio(null);
}

// ============================================================================
// Innovation 3: Portfolio Health Score (Deterministic 100-Point Rubric)
// ============================================================================

export type HealthCategoryKey =
  | 'profile'
  | 'projectEvidence'
  | 'skillMapping'
  | 'contact'
  | 'projectDescriptions';

export interface HealthCategoryBreakdown {
  key: HealthCategoryKey;
  label: string;
  score: number;
  maxScore: number;
  summary: string;
}

export interface HealthImprovementAction {
  id: string;
  category: HealthCategoryKey;
  sectionTarget: 'profile' | 'skills' | 'projects' | 'evidence' | 'contact';
  fieldHint?: string;
  projectId?: string;
  priority: 'high' | 'medium' | 'low';
  pointsAvailable: number;
  title: string;
  detail: string;
}

export interface PortfolioHealthReport {
  totalScore: number;
  maxScore: 100;
  gradeLabel: 'Recruiter Ready' | 'Strong Draft' | 'Needs Evidence' | 'Starter Draft';
  categories: HealthCategoryBreakdown[];
  suggestions: HealthImprovementAction[];
}

export function computePortfolioHealthScore(portfolio: PortfolioData): PortfolioHealthReport {
  const suggestions: HealthImprovementAction[] = [];

  // 1. Profile completeness (20 points)
  let profileScore = 0;
  const fullNameOk = portfolio.profile.fullName.trim().length >= 2;
  const headlineOk = portfolio.profile.headline.trim().length >= 4;
  const taglineOk = portfolio.profile.tagline.trim().length >= 20;
  const bioOk = portfolio.profile.bio.trim().length >= 60;
  const metaPair1 =
    Boolean(portfolio.profile.location.trim()) && Boolean(portfolio.profile.availability.trim());
  const metaPair2 =
    Boolean(portfolio.profile.experienceYears.trim()) &&
    Boolean(portfolio.profile.educationOrFocus.trim());

  if (fullNameOk) profileScore += 3;
  if (headlineOk) profileScore += 4;
  else {
    suggestions.push({
      id: 'prof-headline',
      category: 'profile',
      sectionTarget: 'profile',
      fieldHint: 'profile-headline',
      priority: 'high',
      pointsAvailable: 4,
      title: 'Add a specific Role / Headline',
      detail: 'Clients scan your role first (e.g., Full-Stack React & Firebase Engineer).',
    });
  }

  if (taglineOk) profileScore += 4;
  else {
    suggestions.push({
      id: 'prof-tagline',
      category: 'profile',
      sectionTarget: 'profile',
      fieldHint: 'profile-tagline',
      priority: 'high',
      pointsAvailable: 4,
      title: 'Expand your Hero Positioning Statement',
      detail: 'Write at least 20 characters explaining who you help and what you ship.',
    });
  }

  if (bioOk) profileScore += 5;
  else {
    suggestions.push({
      id: 'prof-bio',
      category: 'profile',
      sectionTarget: 'profile',
      fieldHint: 'profile-bio',
      priority: 'medium',
      pointsAvailable: 5,
      title: 'Flesh out your About Bio (60+ characters)',
      detail: 'Describe your domain focus, recent work, and engineering or design strengths.',
    });
  }

  if (metaPair1) profileScore += 2;
  else {
    suggestions.push({
      id: 'prof-location',
      category: 'profile',
      sectionTarget: 'profile',
      fieldHint: 'profile-location',
      priority: 'low',
      pointsAvailable: 2,
      title: 'Set your Location and Availability Status',
      detail: 'Tell recruiters your timezone and whether you are open for sprints or roles.',
    });
  }

  if (metaPair2) profileScore += 2;
  else {
    suggestions.push({
      id: 'prof-creds',
      category: 'profile',
      sectionTarget: 'profile',
      fieldHint: 'profile-experience',
      priority: 'low',
      pointsAvailable: 2,
      title: 'Fill Experience and Education / Focus fields',
      detail: 'Populates the credential strip directly beneath your portfolio hero.',
    });
  }
  profileScore = Math.min(20, profileScore);

  // 2. Project evidence (30 points)
  const projects = portfolio.projects || [];
  const githubList = portfolio.githubEvidence || [];
  let projectEvidenceScore = 0;

  if (projects.length >= 2) {
    projectEvidenceScore += 8;
  } else if (projects.length === 1) {
    projectEvidenceScore += 4;
    suggestions.push({
      id: 'ev-more-projects',
      category: 'projectEvidence',
      sectionTarget: 'projects',
      priority: 'high',
      pointsAvailable: 4,
      title: 'Add a second portfolio project',
      detail: 'Having at least 2 concrete projects gives clients comparative confidence.',
    });
  } else {
    suggestions.push({
      id: 'ev-first-project',
      category: 'projectEvidence',
      sectionTarget: 'projects',
      priority: 'high',
      pointsAvailable: 8,
      title: 'Create your first project case study',
      detail: 'Projects anchor your claims with real outcomes and external links.',
    });
  }

  if (projects.length > 0) {
    const projectsWithLinks = projects.filter(
      (p) => Boolean(sanitizeExternalUrl(p.liveUrl)) || Boolean(sanitizeExternalUrl(p.repoUrl)),
    ).length;
    const linkPoints = Math.round((projectsWithLinks / projects.length) * 10);
    projectEvidenceScore += linkPoints;
    if (linkPoints < 10) {
      const missingLinkProj = projects.find(
        (p) => !sanitizeExternalUrl(p.liveUrl) && !sanitizeExternalUrl(p.repoUrl),
      );
      suggestions.push({
        id: 'ev-project-links',
        category: 'projectEvidence',
        sectionTarget: 'projects',
        fieldHint: 'project-live-url',
        projectId: missingLinkProj?.id,
        priority: 'high',
        pointsAvailable: 10 - linkPoints,
        title: `Attach live demo or repo URL to "${missingLinkProj?.title || 'projects'}"`,
        detail: 'Verifiable URLs raise your Project Evidence score significantly.',
      });
    }

    const projectsWithVisuals = projects.filter(
      (p) =>
        Boolean(sanitizeExternalUrl(p.coverImage)) ||
        (p.evidenceImages || []).some((img) => Boolean(sanitizeExternalUrl(img))),
    ).length;
    const visualPoints = Math.round((projectsWithVisuals / projects.length) * 6);
    projectEvidenceScore += visualPoints;
    if (visualPoints < 6) {
      const missingVisualProj = projects.find(
        (p) =>
          !sanitizeExternalUrl(p.coverImage) &&
          !(p.evidenceImages || []).some((img) => Boolean(sanitizeExternalUrl(img))),
      );
      suggestions.push({
        id: 'ev-visuals',
        category: 'projectEvidence',
        sectionTarget: 'projects',
        fieldHint: 'project-cover',
        projectId: missingVisualProj?.id,
        priority: 'medium',
        pointsAvailable: 6 - visualPoints,
        title: 'Add cover images or evidence screenshots to all projects',
        detail: 'Visual artifacts help non-technical clients evaluate interface quality quickly.',
      });
    }
  }

  if (githubList.length >= 1) {
    projectEvidenceScore += 6;
  } else {
    suggestions.push({
      id: 'ev-github-analysis',
      category: 'projectEvidence',
      sectionTarget: 'evidence',
      priority: 'high',
      pointsAvailable: 6,
      title: 'Analyze a public GitHub repository in Evidence Lab',
      detail: 'Live commit history, languages, and contributors upgrade project credibility.',
    });
  }
  projectEvidenceScore = Math.min(30, projectEvidenceScore);

  // 3. Skill-to-project mapping (25 points)
  const overview = computePortfolioEvidenceOverview(portfolio);
  let skillMappingScore = 0;

  if (overview.totalSkills >= 3) {
    skillMappingScore += 5;
  } else if (overview.totalSkills > 0) {
    skillMappingScore += Math.round((overview.totalSkills / 3) * 5);
    suggestions.push({
      id: 'sk-add-three',
      category: 'skillMapping',
      sectionTarget: 'skills',
      priority: 'medium',
      pointsAvailable: 5 - Math.round((overview.totalSkills / 3) * 5),
      title: 'List at least 3 core portfolio skills',
      detail: 'Helps Opportunity Lab match your profile accurately against client briefs.',
    });
  } else {
    suggestions.push({
      id: 'sk-add-first',
      category: 'skillMapping',
      sectionTarget: 'skills',
      priority: 'high',
      pointsAvailable: 5,
      title: 'Add your core skills in Skills & Stack',
      detail: 'Declared skills can be mapped directly to projects and GitHub repos.',
    });
  }

  if (overview.totalSkills > 0) {
    const ratioPoints = Math.round((overview.coveredCount / overview.totalSkills) * 15);
    skillMappingScore += ratioPoints;
    if (overview.missingEvidenceSkills.length > 0) {
      const sampleMissing = overview.missingEvidenceSkills
        .slice(0, 2)
        .map((s) => s.name)
        .join(', ');
      suggestions.push({
        id: 'sk-link-missing',
        category: 'skillMapping',
        sectionTarget: 'evidence',
        priority: 'high',
        pointsAvailable: Math.max(1, 15 - ratioPoints),
        title: `Link evidence to ${overview.missingEvidenceSkills.length} unbacked skill(s)`,
        detail: `Connect projects or GitHub repos to: ${sampleMissing}.`,
      });
    }

    const repoTarget = Math.min(3, overview.totalSkills);
    const repoPoints = Math.min(
      5,
      Math.round((Math.min(overview.repoCheckedCount, repoTarget) / Math.max(1, repoTarget)) * 5),
    );
    skillMappingScore += repoPoints;
    if (repoPoints < 5) {
      suggestions.push({
        id: 'sk-repo-checked',
        category: 'skillMapping',
        sectionTarget: 'evidence',
        priority: 'medium',
        pointsAvailable: 5 - repoPoints,
        title: 'Confirm skill associations inside Evidence Lab',
        detail: 'Tag skills on analyzed GitHub repositories to earn Repository-checked status.',
      });
    }
  }
  skillMappingScore = Math.min(25, skillMappingScore);

  // 4. Contact information (10 points)
  let contactScore = 0;
  const emailValid = portfolio.contact.email.trim().includes('@');
  if (emailValid) {
    contactScore += 4;
  } else {
    suggestions.push({
      id: 'ct-email',
      category: 'contact',
      sectionTarget: 'contact',
      fieldHint: 'contact-email',
      priority: 'high',
      pointsAvailable: 4,
      title: 'Add a public contact email address',
      detail: 'Clients need a direct way to send inquiries from your portfolio header and footer.',
    });
  }

  const externalChannels = [
    sanitizeExternalUrl(portfolio.contact.github),
    sanitizeExternalUrl(portfolio.contact.linkedin),
    sanitizeExternalUrl(portfolio.contact.website),
    sanitizeExternalUrl(portfolio.contact.dribbble),
    sanitizeExternalUrl(portfolio.contact.twitter),
    sanitizeExternalUrl(portfolio.contact.bookingUrl),
  ].filter(Boolean);

  const linkCountPts = Math.min(4, externalChannels.length * 2);
  contactScore += linkCountPts;
  if (linkCountPts < 4) {
    suggestions.push({
      id: 'ct-links',
      category: 'contact',
      sectionTarget: 'contact',
      fieldHint: 'contact-github',
      priority: 'medium',
      pointsAvailable: 4 - linkCountPts,
      title: 'Add GitHub, LinkedIn, or website links',
      detail: 'Provide at least 2 verified external profiles so recruiters can inspect your footprint.',
    });
  }

  const hasGithubAndLinkedinOrBooking =
    (Boolean(sanitizeExternalUrl(portfolio.contact.github)) &&
      Boolean(sanitizeExternalUrl(portfolio.contact.linkedin))) ||
    Boolean(sanitizeExternalUrl(portfolio.contact.bookingUrl));
  if (hasGithubAndLinkedinOrBooking && portfolio.contact.ctaLabel.trim().length >= 3) {
    contactScore += 2;
  } else {
    suggestions.push({
      id: 'ct-cta-pair',
      category: 'contact',
      sectionTarget: 'contact',
      fieldHint: 'contact-linkedin',
      priority: 'low',
      pointsAvailable: 2,
      title: 'Pair GitHub + LinkedIn (or a booking link) with a clear CTA',
      detail: 'Completes your Contact & Socials credibility checklist.',
    });
  }
  contactScore = Math.min(10, contactScore);

  // 5. Project descriptions (15 points)
  let projectDescriptionsScore = 0;
  if (projects.length > 0) {
    const clearSummaries = projects.filter((p) => p.summary.trim().length >= 80).length;
    const summaryPts = Math.round((clearSummaries / projects.length) * 8);
    projectDescriptionsScore += summaryPts;
    if (summaryPts < 8) {
      const shortProj = projects.find((p) => p.summary.trim().length < 80);
      suggestions.push({
        id: 'desc-summary',
        category: 'projectDescriptions',
        sectionTarget: 'projects',
        fieldHint: 'project-summary',
        projectId: shortProj?.id,
        priority: 'medium',
        pointsAvailable: 8 - summaryPts,
        title: `Expand summary for "${shortProj?.title || 'projects'}" (80+ chars)`,
        detail: 'Explain the problem, architecture choices, and your specific contribution.',
      });
    }

    const withOutcome = projects.filter((p) => p.outcome.trim().length >= 10).length;
    const outcomePts = Math.round((withOutcome / projects.length) * 5);
    projectDescriptionsScore += outcomePts;
    if (outcomePts < 5) {
      const missingOutcome = projects.find((p) => p.outcome.trim().length < 10);
      suggestions.push({
        id: 'desc-outcome',
        category: 'projectDescriptions',
        sectionTarget: 'projects',
        fieldHint: 'project-outcome',
        projectId: missingOutcome?.id,
        priority: 'high',
        pointsAvailable: 5 - outcomePts,
        title: `Add measurable outcome for "${missingOutcome?.title || 'projects'}"`,
        detail: 'Highlight concrete impact such as latency reduction, adoption, or speed gains.',
      });
    }

    const withTech = projects.filter((p) => (p.technologies || []).length >= 2).length;
    const techPts = Math.round((withTech / projects.length) * 2);
    projectDescriptionsScore += techPts;
  } else {
    suggestions.push({
      id: 'desc-no-projects',
      category: 'projectDescriptions',
      sectionTarget: 'projects',
      priority: 'high',
      pointsAvailable: 15,
      title: 'Write detailed project case studies with outcomes',
      detail: 'Each case study unlocks up to 15 points in Project Descriptions.',
    });
  }
  projectDescriptionsScore = Math.min(15, projectDescriptionsScore);

  const totalScore = Math.min(
    100,
    profileScore +
      projectEvidenceScore +
      skillMappingScore +
      contactScore +
      projectDescriptionsScore,
  );

  const gradeLabel: PortfolioHealthReport['gradeLabel'] =
    totalScore >= 85
      ? 'Recruiter Ready'
      : totalScore >= 65
        ? 'Strong Draft'
        : totalScore >= 40
          ? 'Needs Evidence'
          : 'Starter Draft';

  const categories: HealthCategoryBreakdown[] = [
    {
      key: 'profile',
      label: 'Profile Completeness',
      score: profileScore,
      maxScore: 20,
      summary: 'Headline, positioning tagline, bio, location, and availability.',
    },
    {
      key: 'projectEvidence',
      label: 'Project Evidence',
      score: projectEvidenceScore,
      maxScore: 30,
      summary: 'Multiple projects, live/repo URLs, visuals, and GitHub API snapshots.',
    },
    {
      key: 'skillMapping',
      label: 'Skill-to-Project Mapping',
      score: skillMappingScore,
      maxScore: 25,
      summary: `${overview.coveredCount}/${overview.totalSkills} skills backed (${overview.repoCheckedCount} repo-checked).`,
    },
    {
      key: 'contact',
      label: 'Contact Information',
      score: contactScore,
      maxScore: 10,
      summary: 'Direct email, external developer/design profiles, and CTA label.',
    },
    {
      key: 'projectDescriptions',
      label: 'Project Descriptions',
      score: projectDescriptionsScore,
      maxScore: 15,
      summary: 'Detailed summaries, measured outcomes, and tech tags.',
    },
  ];

  const priorityRank = { high: 0, medium: 1, low: 2 };
  suggestions.sort(
    (a, b) =>
      priorityRank[a.priority] - priorityRank[b.priority] || b.pointsAvailable - a.pointsAvailable,
  );

  return {
    totalScore,
    maxScore: 100,
    gradeLabel,
    categories,
    suggestions: suggestions.slice(0, 8),
  };
}

// ============================================================================
// Innovation 4: Opportunity-Adaptive Portfolio Types & Deterministic Matcher
// ============================================================================

export type ExtractedSkillImportance = 'must_have' | 'nice_to_have';

export interface ExtractedRequirementSkill {
  name: string;
  category: string;
  importance: ExtractedSkillImportance;
  matchedPortfolioSkillId?: string;
}

export type OpportunitySkillStatus = 'evidence_backed' | 'declared_only' | 'missing';

export interface EvaluatedOpportunitySkill {
  requiredName: string;
  category: string;
  importance: ExtractedSkillImportance;
  status: OpportunitySkillStatus;
  matchedSkill?: PortfolioSkill;
  evidenceTier?: SkillEvidenceTier;
  supportingProjects: PortfolioProject[];
}

export interface OpportunityRelevantProject {
  project: PortfolioProject;
  matchedRequiredSkills: string[];
  score: number;
}

export interface OpportunityMatchAnalysis {
  opportunityTitle: string;
  requirementText: string;
  matchPercentage: number;
  evidenceBackedCount: number;
  declaredOnlyCount: number;
  missingCount: number;
  totalRequiredSkills: number;
  skills: EvaluatedOpportunitySkill[];
  relevantProjects: OpportunityRelevantProject[];
  recommendations: string[];
  tailoredHeadline: string;
  tailoredTagline: string;
  tailoredBio: string;
  isMock?: boolean;
}

export interface OpportunitySavedRecord {
  id: string;
  ownerId: string;
  opportunityTitle: string;
  requirementExcerpt: string;
  matchPercentage: number;
  evidenceBackedCount: number;
  totalRequiredSkills: number;
  matchedSkillNames: string[];
  missingSkillNames: string[];
  relevantProjectIds: string[];
  recommendations: string[];
  tailoredPortfolioId?: string;
  tailoredSlug?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TailoredPortfolioRecord extends PortfolioData {
  basePortfolioId: string;
  approved: boolean;
  approvedAt: string | null;
  opportunityTitle: string;
  requirementExcerpt: string;
  matchPercentage: number;
  evidenceBackedCount: number;
  totalRequiredSkills: number;
  matchedSkillNames: string[];
  missingSkillNames: string[];
  recommendations: string[];
}

function normalizeTokenText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9+.#\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function skillMatchesRequirement(portfolioSkillName: string, requiredName: string): boolean {
  const a = normalizeTokenText(portfolioSkillName);
  const b = normalizeTokenText(requiredName);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return true;

  const aTokens = new Set(a.split(' ').filter((t) => t.length >= 2));
  const bTokens = b.split(' ').filter((t) => t.length >= 2);
  return bTokens.some((tok) => aTokens.has(tok));
}

function projectMatchesRequirement(project: PortfolioProject, requiredName: string): boolean {
  const target = normalizeTokenText(requiredName);
  if (!target) return false;
  const hay = normalizeTokenText(
    `${project.title} ${project.category} ${project.summary} ${project.outcome} ${(project.technologies || []).join(' ')}`,
  );
  if (hay.includes(target)) return true;
  const tokens = target.split(' ').filter((t) => t.length >= 3);
  return tokens.length > 0 && tokens.every((tok) => hay.includes(tok));
}

/**
 * Deterministic evidence-based match calculator:
 * matchPercentage = Math.round((evidenceBackedMatchedSkills / totalRequiredSkills) * 100).
 * Skills that are merely declared without connected project/GitHub evidence are separated as `declared_only`
 * and surfaced with an actionable recommendation to link evidence rather than inflating the verified score.
 */
export function computeDeterministicOpportunityMatch(
  portfolio: PortfolioData,
  params: {
    opportunityTitle: string;
    requirementText: string;
    extractedSkills: ExtractedRequirementSkill[];
    recommendations?: string[];
    tailoredHeadline?: string;
    tailoredTagline?: string;
    tailoredBio?: string;
    isMock?: boolean;
  },
): OpportunityMatchAnalysis {
  const overview = computePortfolioEvidenceOverview(portfolio);
  const dedupedRequired: ExtractedRequirementSkill[] = [];
  const seenNames = new Set<string>();

  for (const item of params.extractedSkills) {
    const clean = item.name.trim().slice(0, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    dedupedRequired.push({
      name: clean,
      category: (item.category || 'Engineering').trim().slice(0, 50),
      importance: item.importance === 'nice_to_have' ? 'nice_to_have' : 'must_have',
      matchedPortfolioSkillId: item.matchedPortfolioSkillId,
    });
  }

  const evaluated: EvaluatedOpportunitySkill[] = dedupedRequired.map((req) => {
    const matchedById = req.matchedPortfolioSkillId
      ? portfolio.skills.find((s) => s.id === req.matchedPortfolioSkillId)
      : undefined;

    const matchedSkill =
      matchedById ||
      portfolio.skills.find((s) => skillMatchesRequirement(s.name, req.name));

    if (!matchedSkill) {
      return {
        requiredName: req.name,
        category: req.category,
        importance: req.importance,
        status: 'missing',
        supportingProjects: [],
      };
    }

    const record = overview.bySkillId.get(matchedSkill.id);
    const hasEvidence =
      record && (record.tier === 'repo_checked' || record.tier === 'evidence_attached');

    return {
      requiredName: req.name,
      category: req.category,
      importance: req.importance,
      status: hasEvidence ? 'evidence_backed' : 'declared_only',
      matchedSkill,
      evidenceTier: record?.tier || 'declared',
      supportingProjects: record?.projectsWithProof || [],
    };
  });

  const evidenceBackedCount = evaluated.filter((s) => s.status === 'evidence_backed').length;
  const declaredOnlyCount = evaluated.filter((s) => s.status === 'declared_only').length;
  const missingCount = evaluated.filter((s) => s.status === 'missing').length;
  const totalRequiredSkills = evaluated.length;

  const matchPercentage =
    totalRequiredSkills === 0
      ? 0
      : Math.round((evidenceBackedCount / totalRequiredSkills) * 100);

  // Rank portfolio projects deterministically by overlap with extracted required skills + proof depth
  const relevantProjects: OpportunityRelevantProject[] = portfolio.projects
    .map((proj) => {
      const matchedReqNames = new Set<string>();
      for (const item of evaluated) {
        if (
          (item.matchedSkill && (proj.skillIds || []).includes(item.matchedSkill.id)) ||
          projectMatchesRequirement(proj, item.requiredName)
        ) {
          matchedReqNames.add(item.requiredName);
        }
      }
      const hasRepoSnapshot = (portfolio.githubEvidence || []).some(
        (ev) => ev.projectId === proj.id,
      );
      const proofBonus = projectHasProofEvidence(proj) ? 1 : 0;
      const repoBonus = hasRepoSnapshot ? 2 : 0;
      const score = matchedReqNames.size * 10 + proofBonus + repoBonus + (proj.featured ? 1 : 0);

      return {
        project: proj,
        matchedRequiredSkills: Array.from(matchedReqNames),
        score,
      };
    })
    .filter((entry) => entry.matchedRequiredSkills.length > 0 || entry.project.featured)
    .sort((a, b) => b.score - a.score);

  const deterministicSuggestions: string[] = [];
  const declaredList = evaluated.filter((e) => e.status === 'declared_only');
  if (declaredList.length > 0) {
    deterministicSuggestions.push(
      `Link project proof or GitHub evidence to declared skill(s): ${declaredList
        .slice(0, 3)
        .map((d) => d.requiredName)
        .join(', ')}.`,
    );
  }
  const missingMust = evaluated.filter((e) => e.status === 'missing' && e.importance === 'must_have');
  if (missingMust.length > 0) {
    deterministicSuggestions.push(
      `Build or document a focused sample project demonstrating: ${missingMust
        .slice(0, 3)
        .map((m) => m.requiredName)
        .join(', ')}.`,
    );
  }

  const mergedRecommendations = Array.from(
    new Set([
      ...deterministicSuggestions,
      ...(params.recommendations || []).map((r) => r.trim()).filter(Boolean),
    ]),
  ).slice(0, 6);

  const cleanTitle = params.opportunityTitle.trim().slice(0, 120) || 'Client Opportunity';

  return {
    opportunityTitle: cleanTitle,
    requirementText: params.requirementText.trim(),
    matchPercentage,
    evidenceBackedCount,
    declaredOnlyCount,
    missingCount,
    totalRequiredSkills,
    skills: evaluated,
    relevantProjects,
    recommendations: mergedRecommendations,
    tailoredHeadline:
      (params.tailoredHeadline || '').trim().slice(0, 120) ||
      portfolio.profile.headline ||
      cleanTitle,
    tailoredTagline:
      (params.tailoredTagline || '').trim().slice(0, 240) ||
      portfolio.profile.tagline,
    tailoredBio:
      (params.tailoredBio || '').trim().slice(0, 1500) ||
      portfolio.profile.bio,
    isMock: params.isMock,
  };
}

// ============================================================================
// Innovation 5: Client Engagement Analytics Types & Aggregators
// ============================================================================

export type AnalyticsEventType =
  | 'portfolio_view'
  | 'project_click'
  | 'github_click'
  | 'contact_click';

export interface AnalyticsEventRecord {
  id: string;
  portfolioOwnerId: string;
  portfolioSlug: string;
  tailoredId: string;
  eventType: AnalyticsEventType;
  dateKey: string;
  targetId: string;
  targetLabel: string;
  isTailored: boolean;
  createdAt: string;
}

export interface AnalyticsDailyPoint {
  dateKey: string;
  label: string;
  views: number;
  projectClicks: number;
  githubClicks: number;
  contactClicks: number;
  total: number;
}

export interface TopClickedProjectStat {
  targetId: string;
  title: string;
  clicks: number;
}

export interface AnalyticsSummary {
  totalViews: number;
  totalProjectClicks: number;
  totalGithubClicks: number;
  totalContactClicks: number;
  totalInteractions: number;
  dailySeries: AnalyticsDailyPoint[];
  topProjects: TopClickedProjectStat[];
  recentEvents: AnalyticsEventRecord[];
}

export function formatUtcDateKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function computeAnalyticsSummary(
  events: AnalyticsEventRecord[],
  days = 14,
  nowDate: Date = new Date(),
): AnalyticsSummary {
  let totalViews = 0;
  let totalProjectClicks = 0;
  let totalGithubClicks = 0;
  let totalContactClicks = 0;

  const projectClicksMap = new Map<string, { targetId: string; title: string; clicks: number }>();
  const dailyMap = new Map<string, AnalyticsDailyPoint>();

  // Pre-seed the trailing window (oldest -> newest) with factual zeros
  const normalizedDays = Math.max(7, Math.min(30, days));
  const todayUtc = new Date(
    Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()),
  );

  for (let offset = normalizedDays - 1; offset >= 0; offset -= 1) {
    const d = new Date(todayUtc.getTime() - offset * 24 * 60 * 60 * 1000);
    const key = formatUtcDateKey(d);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    dailyMap.set(key, {
      dateKey: key,
      label,
      views: 0,
      projectClicks: 0,
      githubClicks: 0,
      contactClicks: 0,
      total: 0,
    });
  }

  for (const ev of events) {
    const bucket = dailyMap.get(ev.dateKey);

    if (ev.eventType === 'portfolio_view') {
      totalViews += 1;
      if (bucket) {
        bucket.views += 1;
        bucket.total += 1;
      }
    } else if (ev.eventType === 'project_click') {
      totalProjectClicks += 1;
      if (bucket) {
        bucket.projectClicks += 1;
        bucket.total += 1;
      }
      const key = ev.targetId || ev.targetLabel || 'project';
      const existing = projectClicksMap.get(key) || {
        targetId: ev.targetId,
        title: ev.targetLabel || ev.targetId || 'Untitled Project',
        clicks: 0,
      };
      existing.clicks += 1;
      projectClicksMap.set(key, existing);
    } else if (ev.eventType === 'github_click') {
      totalGithubClicks += 1;
      if (bucket) {
        bucket.githubClicks += 1;
        bucket.total += 1;
      }
    } else if (ev.eventType === 'contact_click') {
      totalContactClicks += 1;
      if (bucket) {
        bucket.contactClicks += 1;
        bucket.total += 1;
      }
    }
  }

  const topProjects = Array.from(projectClicksMap.values())
    .sort((a, b) => b.clicks - a.clicks)
    .slice(0, 6);

  return {
    totalViews,
    totalProjectClicks,
    totalGithubClicks,
    totalContactClicks,
    totalInteractions: totalProjectClicks + totalGithubClicks + totalContactClicks,
    dailySeries: Array.from(dailyMap.values()),
    topProjects,
    recentEvents: events.slice(0, 16),
  };
}

export type AnalyticsDateRange = '7d' | '14d' | '30d' | 'all';

export function filterAnalyticsEvents(
  events: AnalyticsEventRecord[],
  options: {
    range?: AnalyticsDateRange;
    eventType?: AnalyticsEventType | 'all';
    nowDate?: Date;
  },
): AnalyticsEventRecord[] {
  const nowDate = options.nowDate || new Date();
  const cutoffKey = (() => {
    if (!options.range || options.range === 'all') return null;
    const span = options.range === '7d' ? 7 : options.range === '30d' ? 30 : 14;
    const todayUtc = new Date(
      Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate()),
    );
    const cutoff = new Date(todayUtc.getTime() - (span - 1) * 24 * 60 * 60 * 1000);
    return formatUtcDateKey(cutoff);
  })();

  return events.filter((ev) => {
    if (options.eventType && options.eventType !== 'all' && ev.eventType !== options.eventType) {
      return false;
    }
    if (cutoffKey && ev.dateKey < cutoffKey) {
      return false;
    }
    return true;
  });
}

export function escapeCsvCell(raw: string): string {
  const value = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function formatAnalyticsEventsToCsv(events: AnalyticsEventRecord[]): string {
  const header = [
    'timestamp',
    'date_utc',
    'event_type',
    'portfolio_slug',
    'variant',
    'target_id',
    'target_label',
  ].join(',');
  const rows = events.map((ev) =>
    [
      escapeCsvCell(ev.createdAt),
      escapeCsvCell(ev.dateKey),
      escapeCsvCell(ev.eventType),
      escapeCsvCell(ev.portfolioSlug),
      escapeCsvCell(ev.isTailored ? 'tailored' : 'primary'),
      escapeCsvCell(ev.targetId),
      escapeCsvCell(ev.targetLabel),
    ].join(','),
  );
  return [header, ...rows].join('\n');
}


