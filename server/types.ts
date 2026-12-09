export type PortfolioTemplate = 'editorial' | 'noir' | 'minimal' | 'terminal';
export type PortfolioAccent = 'cobalt' | 'emerald' | 'amber' | 'crimson';
export type SkillProficiency = 'Core' | 'Advanced' | 'Working';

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
  liveUrl: string;
  repoUrl: string;
  coverImage: string;
  featured: boolean;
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
  updatedAt: string;
  template: PortfolioTemplate;
  accent: PortfolioAccent;
  profile: PortfolioProfile;
  skills: PortfolioSkill[];
  projects: PortfolioProject[];
  testimonials: PortfolioTestimonial[];
  contact: PortfolioContact;
}

export interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  createdAt: string;
}

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

const RESERVED_SLUGS = new Set([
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

export function sanitizeExternalUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (
    (/^\/src\/assets\/images\/[A-Za-z0-9_.-]+$/.test(trimmed) ||
      /^\/api\/media\/[A-Za-z0-9_-]+\/[A-Za-z0-9_.-]+$/.test(trimmed)) &&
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

export function clampString(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLength);
}

export function validatePortfolioPayload(
  raw: unknown,
  ownerId: string,
  existingId: string,
  existingPublished: boolean,
  existingPublishedAt: string | null,
): { ok: true; data: PortfolioData } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Portfolio payload must be a JSON object.' };
  }

  const input = raw as Record<string, unknown>;
  const rawSlug = typeof input.slug === 'string' ? normalizeSlug(input.slug) : '';
  if (!isValidSlug(rawSlug)) {
    return {
      ok: false,
      error: 'Portfolio URL slug must be 3–60 characters using lowercase letters, numbers, and hyphens.',
    };
  }

  const validTemplates: PortfolioTemplate[] = ['editorial', 'noir', 'minimal', 'terminal'];
  const template: PortfolioTemplate = validTemplates.includes(input.template as PortfolioTemplate)
    ? (input.template as PortfolioTemplate)
    : 'editorial';
  const validAccents: PortfolioAccent[] = ['cobalt', 'emerald', 'amber', 'crimson'];
  const accent: PortfolioAccent = validAccents.includes(input.accent as PortfolioAccent)
    ? (input.accent as PortfolioAccent)
    : 'cobalt';

  const p = (input.profile && typeof input.profile === 'object' ? input.profile : {}) as Record<string, unknown>;
  const fullName = clampString(p.fullName, 80);
  if (!fullName) {
    return { ok: false, error: 'Full name is required.' };
  }

  const profile: PortfolioProfile = {
    fullName,
    headline: clampString(p.headline, 120),
    tagline: clampString(p.tagline, 240),
    bio: clampString(p.bio, 1500),
    location: clampString(p.location, 80),
    availability: clampString(p.availability, 80),
    avatarUrl: sanitizeExternalUrl(clampString(p.avatarUrl, 500)),
    experienceYears: clampString(p.experienceYears, 40),
    completedProjectsLabel: clampString(p.completedProjectsLabel, 60),
    educationOrFocus: clampString(p.educationOrFocus, 140),
  };

  const rawSkills = Array.isArray(input.skills) ? input.skills.slice(0, 40) : [];
  const skills: PortfolioSkill[] = rawSkills
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, index) => {
      const prof = item.proficiency;
      const proficiency: SkillProficiency =
        prof === 'Core' || prof === 'Advanced' || prof === 'Working' ? prof : 'Core';
      return {
        id: clampString(item.id, 64) || `skill-${index + 1}`,
        name: clampString(item.name, 60),
        category: clampString(item.category, 50) || 'General',
        proficiency,
        years: clampString(item.years, 24),
      };
    })
    .filter((s) => s.name.length > 0);

  const rawProjects = Array.isArray(input.projects) ? input.projects.slice(0, 24) : [];
  const projects: PortfolioProject[] = rawProjects
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, index) => {
      const techs = Array.isArray(item.technologies)
        ? item.technologies
            .filter((t): t is string => typeof t === 'string')
            .map((t) => clampString(t, 40))
            .filter(Boolean)
            .slice(0, 12)
        : [];
      return {
        id: clampString(item.id, 64) || `project-${index + 1}`,
        title: clampString(item.title, 100),
        role: clampString(item.role, 80),
        year: clampString(item.year, 20),
        category: clampString(item.category, 50),
        summary: clampString(item.summary, 1200),
        outcome: clampString(item.outcome, 300),
        technologies: techs,
        liveUrl: sanitizeExternalUrl(clampString(item.liveUrl, 500)),
        repoUrl: sanitizeExternalUrl(clampString(item.repoUrl, 500)),
        coverImage: sanitizeExternalUrl(clampString(item.coverImage, 500)),
        featured: Boolean(item.featured),
      };
    })
    .filter((proj) => proj.title.length > 0);

  const rawTestimonials = Array.isArray(input.testimonials) ? input.testimonials.slice(0, 12) : [];
  const testimonials: PortfolioTestimonial[] = rawTestimonials
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, index) => ({
      id: clampString(item.id, 64) || `testimonial-${index + 1}`,
      quote: clampString(item.quote, 600),
      author: clampString(item.author, 80),
      role: clampString(item.role, 80),
      organization: clampString(item.organization, 80),
    }))
    .filter((t) => t.quote.length > 0 && t.author.length > 0);

  const c = (input.contact && typeof input.contact === 'object' ? input.contact : {}) as Record<string, unknown>;
  const contact: PortfolioContact = {
    email: clampString(c.email, 120),
    website: sanitizeExternalUrl(clampString(c.website, 500)),
    github: sanitizeExternalUrl(clampString(c.github, 500)),
    linkedin: sanitizeExternalUrl(clampString(c.linkedin, 500)),
    dribbble: sanitizeExternalUrl(clampString(c.dribbble, 500)),
    twitter: sanitizeExternalUrl(clampString(c.twitter, 500)),
    bookingUrl: sanitizeExternalUrl(clampString(c.bookingUrl, 500)),
    ctaLabel: clampString(c.ctaLabel, 60) || 'Start a Conversation',
  };

  return {
    ok: true,
    data: {
      id: existingId,
      ownerId,
      slug: rawSlug,
      published: existingPublished,
      publishedAt: existingPublishedAt,
      updatedAt: new Date().toISOString(),
      template,
      accent,
      profile,
      skills,
      projects,
      testimonials,
      contact,
    },
  };
}
