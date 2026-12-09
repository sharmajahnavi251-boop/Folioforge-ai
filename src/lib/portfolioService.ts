import type { User } from 'firebase/auth';
import {
  Timestamp,
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  SHOWCASE_REFERENCE_PORTFOLIO,
  clampStr,
  formatUtcDateKey,
  isValidSlug,
  normalizePortfolioRelationships,
  normalizeSlug,
  sanitizeExternalUrl,
  type AnalyticsEventRecord,
  type AnalyticsEventType,
  type GitHubRepoEvidence,
  type OpportunityMatchAnalysis,
  type OpportunitySavedRecord,
  type PortfolioAccent,
  type PortfolioData,
  type PortfolioProject,
  type PortfolioSkill,
  type PortfolioTemplate,
  type PortfolioTestimonial,
  type SkillProficiency,
  type TailoredPortfolioRecord,
} from '../types/portfolio';
import { OperationType, db, handleFirestoreError } from './firebase';

function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function sanitizeId(raw: string, fallbackPrefix: string, index: number): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `${fallbackPrefix}-${index + 1}`;
}

function canonicalGithubRepoUrl(raw: string): string {
  const cleaned = sanitizeExternalUrl(raw).replace(/\.git$/i, '').replace(/\/+$/, '');
  return cleaned.slice(0, 500);
}

function mapDocToPortfolio(
  id: string,
  root: Record<string, unknown>,
  skills: PortfolioSkill[],
  projects: PortfolioProject[],
  testimonials: PortfolioTestimonial[],
  githubEvidence: GitHubRepoEvidence[],
): PortfolioData {
  const template: PortfolioTemplate = root.template === 'noir' ? 'noir' : 'editorial';
  const accents: PortfolioAccent[] = ['cobalt', 'emerald', 'amber', 'crimson'];
  const accent: PortfolioAccent = accents.includes(root.accent as PortfolioAccent)
    ? (root.accent as PortfolioAccent)
    : 'cobalt';

  return normalizePortfolioRelationships({
    id,
    ownerId: String(root.ownerId || id),
    slug: String(root.slug || ''),
    published: Boolean(root.published),
    publishedAt: root.publishedAt ? tsToIso(root.publishedAt) : null,
    updatedAt: tsToIso(root.updatedAt),
    template,
    accent,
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
    skills,
    projects,
    testimonials,
    githubEvidence,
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
}

async function fetchSubcollectionsAtRoot(basePath: string): Promise<{
  skills: PortfolioSkill[];
  projects: PortfolioProject[];
  testimonials: PortfolioTestimonial[];
  githubEvidence: GitHubRepoEvidence[];
}> {
  const skillsPath = `${basePath}/skills`;
  const projectsPath = `${basePath}/projects`;
  const testimonialsPath = `${basePath}/testimonials`;
  const githubPath = `${basePath}/githubEvidence`;

  let skillsSnap;
  try {
    skillsSnap = await getDocs(
      query(collection(db, skillsPath), orderBy('sortOrder', 'asc'), limit(50)),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, skillsPath);
  }

  let projectsSnap;
  try {
    projectsSnap = await getDocs(
      query(collection(db, projectsPath), orderBy('sortOrder', 'asc'), limit(50)),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, projectsPath);
  }

  let testimonialsSnap;
  try {
    testimonialsSnap = await getDocs(
      query(collection(db, testimonialsPath), orderBy('sortOrder', 'asc'), limit(25)),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, testimonialsPath);
  }

  let githubSnap;
  try {
    githubSnap = await getDocs(
      query(collection(db, githubPath), orderBy('sortOrder', 'asc'), limit(20)),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, githubPath);
  }

  const skills: PortfolioSkill[] = skillsSnap.docs.map((d) => {
    const data = d.data();
    const prof = data.proficiency;
    const proficiency: SkillProficiency =
      prof === 'Core' || prof === 'Advanced' || prof === 'Working' ? prof : 'Core';
    return {
      id: d.id,
      name: String(data.name || ''),
      category: String(data.category || 'General'),
      proficiency,
      years: data.years ? String(data.years) : '',
    };
  });

  const projects: PortfolioProject[] = projectsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      title: String(data.title || ''),
      role: String(data.role || ''),
      year: String(data.year || ''),
      category: String(data.category || ''),
      summary: String(data.summary || ''),
      outcome: String(data.outcome || ''),
      technologies: Array.isArray(data.technologies)
        ? data.technologies.map((t) => String(t)).slice(0, 12)
        : [],
      skillIds: Array.isArray(data.skillIds)
        ? data.skillIds.map((s) => String(s)).slice(0, 25)
        : [],
      liveUrl: String(data.liveUrl || ''),
      repoUrl: String(data.repoUrl || ''),
      coverImage: String(data.coverImage || ''),
      evidenceImages: Array.isArray(data.evidenceImages)
        ? data.evidenceImages.map((img) => String(img)).slice(0, 4)
        : [],
      featured: Boolean(data.featured),
    };
  });

  const testimonials: PortfolioTestimonial[] = testimonialsSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      quote: String(data.quote || ''),
      author: String(data.author || ''),
      role: String(data.role || ''),
      organization: String(data.organization || ''),
    };
  });

  const githubEvidence: GitHubRepoEvidence[] = githubSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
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
    };
  });

  return { skills, projects, testimonials, githubEvidence };
}

async function fetchPortfolioSubcollections(ownerId: string) {
  return fetchSubcollectionsAtRoot(`portfolios/${ownerId}`);
}

export async function syncUserAccount(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const safeName =
    clampStr(user.displayName || user.email?.split('@')[0] || 'Creator', 80) || 'Creator';
  const safeEmail = clampStr(user.email || `${user.uid}@users.local`, 120);
  const safePhoto = sanitizeExternalUrl(user.photoURL || '');

  const allowedUserKeys = new Set(['uid', 'name', 'email', 'photoUrl', 'createdAt', 'updatedAt']);

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        name: safeName,
        email: safeEmail,
        photoUrl: safePhoto,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    const existing = snap.data();
    const hasOnlyAllowedKeys = Object.keys(existing).every((key) => allowedUserKeys.has(key));
    const hasValidPhoto =
      !('photoUrl' in existing) ||
      (typeof existing.photoUrl === 'string' &&
        (existing.photoUrl === '' ||
          existing.photoUrl.startsWith('http://') ||
          existing.photoUrl.startsWith('https://')));
    const matchesCoreSchema =
      existing.uid === user.uid &&
      typeof existing.name === 'string' &&
      existing.name.length >= 1 &&
      existing.name.length <= 80 &&
      typeof existing.email === 'string' &&
      existing.email.length >= 3 &&
      existing.email.length <= 120 &&
      existing.createdAt instanceof Timestamp &&
      existing.updatedAt instanceof Timestamp &&
      hasValidPhoto &&
      hasOnlyAllowedKeys;

    if (!matchesCoreSchema) {
      await deleteDoc(userRef);
      await setDoc(userRef, {
        uid: user.uid,
        name: safeName,
        email: safeEmail,
        photoUrl: safePhoto,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }

    if (existing.name === safeName && (existing.photoUrl || '') === safePhoto) {
      return;
    }

    await updateDoc(userRef, {
      name: safeName,
      photoUrl: safePhoto,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }
}

export async function fetchOwnerPortfolio(uid: string): Promise<PortfolioData | null> {
  const path = `portfolios/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'portfolios', uid));
    if (!snap.exists()) return null;
    const subs = await fetchPortfolioSubcollections(uid);
    return mapDocToPortfolio(
      snap.id,
      snap.data(),
      subs.skills,
      subs.projects,
      subs.testimonials,
      subs.githubEvidence,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

async function pickAvailableSlug(baseName: string, uid: string): Promise<string> {
  const base = normalizeSlug(baseName) || `creator-${uid.slice(0, 6).toLowerCase()}`;
  const validBase = isValidSlug(base) ? base : `creator-${uid.slice(0, 6).toLowerCase()}`;
  let candidate = validBase;

  for (let i = 0; i < 8; i += 1) {
    const snap = await getDoc(doc(db, 'slugs', candidate));
    if (!snap.exists() || snap.data().ownerId === uid) {
      return candidate;
    }
    candidate = `${validBase.slice(0, 52)}-${i + 2}`;
  }
  return `${validBase.slice(0, 48)}-${uid.slice(0, 6).toLowerCase()}`;
}

function buildPortfolioRootPayload(
  uid: string,
  portfolio: PortfolioData,
  cleanSlug: string,
  createdAtValue: unknown,
  publishedOverride?: boolean,
  publishedAtOverride?: unknown,
) {
  const isPublished = publishedOverride ?? portfolio.published;
  return {
    ownerId: uid,
    slug: cleanSlug,
    published: isPublished,
    publishedAt:
      publishedAtOverride !== undefined
        ? publishedAtOverride
        : portfolio.publishedAt
          ? Timestamp.fromDate(new Date(portfolio.publishedAt))
          : null,
    template: portfolio.template === 'noir' ? 'noir' : 'editorial',
    accent: ['cobalt', 'emerald', 'amber', 'crimson'].includes(portfolio.accent)
      ? portfolio.accent
      : 'cobalt',
    fullName: clampStr(portfolio.profile.fullName, 80) || 'Creator',
    headline: clampStr(portfolio.profile.headline, 120),
    tagline: clampStr(portfolio.profile.tagline, 240),
    bio: clampStr(portfolio.profile.bio, 1500),
    location: clampStr(portfolio.profile.location, 80),
    availability: clampStr(portfolio.profile.availability, 80),
    avatarUrl: sanitizeExternalUrl(portfolio.profile.avatarUrl),
    experienceYears: clampStr(portfolio.profile.experienceYears, 40),
    completedProjectsLabel: clampStr(portfolio.profile.completedProjectsLabel, 60),
    educationOrFocus: clampStr(portfolio.profile.educationOrFocus, 140),
    contactEmail: clampStr(portfolio.contact.email, 120),
    contactWebsite: sanitizeExternalUrl(portfolio.contact.website),
    contactGithub: sanitizeExternalUrl(portfolio.contact.github),
    contactLinkedin: sanitizeExternalUrl(portfolio.contact.linkedin),
    contactDribbble: sanitizeExternalUrl(portfolio.contact.dribbble),
    contactTwitter: sanitizeExternalUrl(portfolio.contact.twitter),
    contactBookingUrl: sanitizeExternalUrl(portfolio.contact.bookingUrl),
    contactCtaLabel: clampStr(portfolio.contact.ctaLabel, 60) || 'Start a Conversation',
    createdAt: createdAtValue,
    updatedAt: serverTimestamp(),
  };
}

async function syncSubcollections(uid: string, rawPortfolio: PortfolioData): Promise<void> {
  const portfolio = normalizePortfolioRelationships(rawPortfolio);
  const batch = writeBatch(db);
  const existing = await fetchPortfolioSubcollections(uid);

  const existingSkillIds = new Set(existing.skills.map((s) => s.id));
  const existingProjectIds = new Set(existing.projects.map((p) => p.id));
  const existingTestimonialIds = new Set(existing.testimonials.map((t) => t.id));
  const existingGithubIds = new Set(existing.githubEvidence.map((g) => g.id));

  const nextSkills = portfolio.skills.slice(0, 40).filter((s) => clampStr(s.name, 60).length > 0);
  const nextProjects = portfolio.projects
    .slice(0, 24)
    .filter((p) => clampStr(p.title, 100).length > 0);
  const nextTestimonials = portfolio.testimonials
    .slice(0, 12)
    .filter((t) => clampStr(t.quote, 600).length > 0 && clampStr(t.author, 80).length > 0);
  const nextGithubEvidence = (portfolio.githubEvidence || [])
    .slice(0, 20)
    .filter(
      (ev) =>
        clampStr(ev.repoFullName, 140).length >= 3 &&
        /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/i.test(
          canonicalGithubRepoUrl(ev.repoUrl),
        ),
    );

  // Sync Skills first and preserve exact ID mapping
  const nextSkillIds = new Set<string>();
  const skillIdMap = new Map<string, string>();
  nextSkills.forEach((s, idx) => {
    let id = sanitizeId(s.id, 'skill', idx);
    if (nextSkillIds.has(id)) {
      id = sanitizeId(`${id}-${idx + 1}`, 'skill', idx);
    }
    nextSkillIds.add(id);
    skillIdMap.set(s.id, id);
    const ref = doc(db, `portfolios/${uid}/skills`, id);
    const mutableFields = {
      name: clampStr(s.name, 60),
      category: clampStr(s.category, 50) || 'General',
      proficiency:
        s.proficiency === 'Core' || s.proficiency === 'Advanced' || s.proficiency === 'Working'
          ? s.proficiency
          : 'Core',
      years: clampStr(s.years, 24),
      sortOrder: idx,
      updatedAt: serverTimestamp(),
    };
    if (existingSkillIds.has(id)) {
      batch.update(ref, mutableFields);
    } else {
      batch.set(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  });

  existing.skills.forEach((old) => {
    if (!nextSkillIds.has(old.id)) {
      batch.delete(doc(db, `portfolios/${uid}/skills`, old.id));
    }
  });

  // Sync Projects
  const nextProjectIds = new Set<string>();
  const projectIdMap = new Map<string, string>();
  nextProjects.forEach((p, idx) => {
    let id = sanitizeId(p.id, 'project', idx);
    if (nextProjectIds.has(id)) {
      id = sanitizeId(`${id}-${idx + 1}`, 'project', idx);
    }
    nextProjectIds.add(id);
    projectIdMap.set(p.id, id);

    const mappedSkillIds = Array.from(
      new Set(
        (p.skillIds || [])
          .map((sid) => skillIdMap.get(sid) || sanitizeId(sid, 'skill', 0))
          .filter((sid) => nextSkillIds.has(sid)),
      ),
    ).slice(0, 25);

    const mappedEvidenceImages = (p.evidenceImages || [])
      .map((img) => sanitizeExternalUrl(img))
      .filter(Boolean)
      .slice(0, 4);

    const ref = doc(db, `portfolios/${uid}/projects`, id);
    const mutableFields = {
      title: clampStr(p.title, 100),
      role: clampStr(p.role, 80),
      year: clampStr(p.year, 20),
      category: clampStr(p.category, 50),
      summary: clampStr(p.summary, 1200),
      outcome: clampStr(p.outcome, 300),
      technologies: (p.technologies || [])
        .map((t) => clampStr(t, 40))
        .filter(Boolean)
        .slice(0, 12),
      skillIds: mappedSkillIds,
      liveUrl: sanitizeExternalUrl(p.liveUrl),
      repoUrl: sanitizeExternalUrl(p.repoUrl),
      coverImage: sanitizeExternalUrl(p.coverImage),
      evidenceImages: mappedEvidenceImages,
      featured: Boolean(p.featured),
      sortOrder: idx,
      updatedAt: serverTimestamp(),
    };
    if (existingProjectIds.has(id)) {
      batch.update(ref, mutableFields);
    } else {
      batch.set(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  });

  existing.projects.forEach((old) => {
    if (!nextProjectIds.has(old.id)) {
      batch.delete(doc(db, `portfolios/${uid}/projects`, old.id));
    }
  });

  // Sync Testimonials
  const nextTestimonialIds = new Set<string>();
  nextTestimonials.forEach((t, idx) => {
    let id = sanitizeId(t.id, 'testimonial', idx);
    if (nextTestimonialIds.has(id)) {
      id = sanitizeId(`${id}-${idx + 1}`, 'testimonial', idx);
    }
    nextTestimonialIds.add(id);
    const ref = doc(db, `portfolios/${uid}/testimonials`, id);
    const mutableFields = {
      quote: clampStr(t.quote, 600),
      author: clampStr(t.author, 80),
      role: clampStr(t.role, 80),
      organization: clampStr(t.organization, 80),
      sortOrder: idx,
      updatedAt: serverTimestamp(),
    };
    if (existingTestimonialIds.has(id)) {
      batch.update(ref, mutableFields);
    } else {
      batch.set(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  });

  existing.testimonials.forEach((old) => {
    if (!nextTestimonialIds.has(old.id)) {
      batch.delete(doc(db, `portfolios/${uid}/testimonials`, old.id));
    }
  });

  // Sync GitHub Evidence Analyses
  const nextGithubIds = new Set<string>();
  nextGithubEvidence.forEach((ev, idx) => {
    let id = sanitizeId(ev.id, 'gh', idx);
    if (nextGithubIds.has(id)) {
      id = sanitizeId(`${id}-${idx + 1}`, 'gh', idx);
    }
    nextGithubIds.add(id);

    const mappedProjectId = ev.projectId
      ? projectIdMap.get(ev.projectId) || (nextProjectIds.has(ev.projectId) ? ev.projectId : '')
      : '';

    const mappedMatchedSkillIds = Array.from(
      new Set(
        (ev.matchedSkillIds || [])
          .map((sid) => skillIdMap.get(sid) || sanitizeId(sid, 'skill', 0))
          .filter((sid) => nextSkillIds.has(sid)),
      ),
    ).slice(0, 25);

    const ref = doc(db, `portfolios/${uid}/githubEvidence`, id);
    const mutableFields = {
      projectId: clampStr(mappedProjectId, 64),
      repoFullName: clampStr(ev.repoFullName, 140),
      repoUrl: canonicalGithubRepoUrl(ev.repoUrl),
      description: clampStr(ev.description, 500),
      defaultBranch: clampStr(ev.defaultBranch, 60) || 'main',
      licenseName: clampStr(ev.licenseName, 60),
      stars: Math.max(0, Math.min(10000000, Math.round(Number(ev.stars) || 0))),
      forks: Math.max(0, Math.min(10000000, Math.round(Number(ev.forks) || 0))),
      openIssues: Math.max(0, Math.min(10000000, Math.round(Number(ev.openIssues) || 0))),
      recentCommitCount: Math.max(
        0,
        Math.min(1000000, Math.round(Number(ev.recentCommitCount) || 0)),
      ),
      totalCommits: Math.max(0, Math.min(10000000, Math.round(Number(ev.totalCommits) || 0))),
      contributorCount: Math.max(
        0,
        Math.min(1000000, Math.round(Number(ev.contributorCount) || 0)),
      ),
      hasReadme: Boolean(ev.hasReadme),
      lastUpdatedAt: clampStr(ev.lastUpdatedAt, 64),
      fetchedAt: clampStr(ev.fetchedAt, 64),
      languages: (ev.languages || []).slice(0, 12).map((l) => ({
        name: clampStr(l.name, 60) || 'Other',
        bytes: Math.max(0, Math.round(Number(l.bytes) || 0)),
        percentage: Math.max(0, Math.min(100, Number(l.percentage) || 0)),
      })),
      topics: (ev.topics || [])
        .map((t) => clampStr(t, 60))
        .filter(Boolean)
        .slice(0, 15),
      topContributors: (ev.topContributors || []).slice(0, 8).map((c) => ({
        login: clampStr(c.login, 80) || 'contributor',
        avatarUrl: sanitizeExternalUrl(c.avatarUrl),
        contributions: Math.max(0, Math.round(Number(c.contributions) || 0)),
        htmlUrl: sanitizeExternalUrl(c.htmlUrl),
      })),
      matchedSkillIds: mappedMatchedSkillIds,
      sortOrder: idx,
      updatedAt: serverTimestamp(),
    };

    if (existingGithubIds.has(id)) {
      batch.update(ref, mutableFields);
    } else {
      batch.set(ref, {
        ownerId: uid,
        ...mutableFields,
        createdAt: serverTimestamp(),
      });
    }
  });

  existing.githubEvidence.forEach((old) => {
    if (!nextGithubIds.has(old.id)) {
      batch.delete(doc(db, `portfolios/${uid}/githubEvidence`, old.id));
    }
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `portfolios/${uid}`);
  }
}

export async function initializePortfolioFromDraft(
  user: User,
  draft: PortfolioData,
): Promise<PortfolioData> {
  const existing = await fetchOwnerPortfolio(user.uid);
  if (existing) return existing;

  const preferredSlug = normalizeSlug(draft.slug);
  const chosenSlug =
    isValidSlug(preferredSlug) && !(await getDoc(doc(db, 'slugs', preferredSlug))).exists()
      ? preferredSlug
      : await pickAvailableSlug(user.displayName || draft.profile.fullName || 'creator', user.uid);

  const portfolioToSave: PortfolioData = {
    ...draft,
    id: user.uid,
    ownerId: user.uid,
    slug: chosenSlug,
    published: false,
    publishedAt: null,
    profile: {
      ...draft.profile,
      fullName: clampStr(draft.profile.fullName || user.displayName || 'Creator', 80),
    },
    contact: {
      ...draft.contact,
      email: clampStr(draft.contact.email || user.email || '', 120),
    },
  };

  return savePortfolioWithTransaction(user.uid, portfolioToSave);
}

/**
 * Atomically saves the portfolio document and reserves/updates its unique public URL slug
 * inside a Firestore transaction, rejecting duplicate slugs across users.
 */
export async function savePortfolioWithTransaction(
  uid: string,
  portfolio: PortfolioData,
): Promise<PortfolioData> {
  const cleanSlug = normalizeSlug(portfolio.slug);
  if (!isValidSlug(cleanSlug)) {
    throw new Error(
      'Public URL handle must be 3–60 lowercase letters, numbers, or hyphens and not a reserved route.',
    );
  }

  const portfolioRef = doc(db, 'portfolios', uid);
  const newSlugRef = doc(db, 'slugs', cleanSlug);

  // Clean up any legacy pre-migration portfolio root doc whose createdAt is not a Firestore Timestamp
  try {
    const preCheck = await getDoc(portfolioRef);
    if (preCheck.exists() && !(preCheck.data().createdAt instanceof Timestamp)) {
      await deleteDoc(portfolioRef);
    }
  } catch {
    // non-fatal precheck
  }

  try {
    await runTransaction(db, async (tx) => {
      const portfolioSnap = await tx.get(portfolioRef);
      const newSlugSnap = await tx.get(newSlugRef);

      if (newSlugSnap.exists() && newSlugSnap.data().ownerId !== uid) {
        throw new Error('SLUG_TAKEN');
      }

      const oldSlug = portfolioSnap.exists() ? String(portfolioSnap.data().slug || '') : '';
      if (oldSlug && oldSlug !== cleanSlug) {
        const oldSlugRef = doc(db, 'slugs', oldSlug);
        const oldSlugSnap = await tx.get(oldSlugRef);
        if (oldSlugSnap.exists() && oldSlugSnap.data().ownerId === uid) {
          tx.delete(oldSlugRef);
        }
      }

      const createdAtValue =
        portfolioSnap.exists() && portfolioSnap.data().createdAt instanceof Timestamp
          ? portfolioSnap.data().createdAt
          : serverTimestamp();
      const existingPublished = portfolioSnap.exists()
        ? Boolean(portfolioSnap.data().published)
        : false;
      const existingPublishedAt =
        portfolioSnap.exists() && portfolioSnap.data().publishedAt instanceof Timestamp
          ? portfolioSnap.data().publishedAt
          : null;

      if (newSlugSnap.exists()) {
        tx.update(newSlugRef, {
          published: existingPublished,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(newSlugRef, {
          slug: cleanSlug,
          ownerId: uid,
          portfolioId: uid,
          targetType: 'primary',
          published: existingPublished,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(
        portfolioRef,
        buildPortfolioRootPayload(
          uid,
          portfolio,
          cleanSlug,
          createdAtValue,
          existingPublished,
          existingPublishedAt,
        ),
      );
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'SLUG_TAKEN') {
      throw new Error(
        `The URL handle "/p/${cleanSlug}" is already claimed by another creator. Choose a different handle.`,
      );
    }
    handleFirestoreError(err, OperationType.WRITE, `portfolios/${uid}`);
  }

  await syncSubcollections(uid, portfolio);
  const reloaded = await fetchOwnerPortfolio(uid);
  if (!reloaded) {
    throw new Error('Unable to reload saved portfolio.');
  }
  return reloaded;
}

export async function setPortfolioPublishedTransaction(
  uid: string,
  slug: string,
  published: boolean,
): Promise<PortfolioData> {
  const cleanSlug = normalizeSlug(slug);
  if (!isValidSlug(cleanSlug)) {
    throw new Error('Choose a valid public URL handle before publishing.');
  }

  const portfolioRef = doc(db, 'portfolios', uid);
  const slugRef = doc(db, 'slugs', cleanSlug);

  try {
    await runTransaction(db, async (tx) => {
      const portfolioSnap = await tx.get(portfolioRef);
      if (!portfolioSnap.exists()) {
        throw new Error('PORTFOLIO_NOT_FOUND');
      }
      const slugSnap = await tx.get(slugRef);
      if (!slugSnap.exists() || slugSnap.data().ownerId !== uid) {
        throw new Error('SLUG_TAKEN');
      }

      const currentData = portfolioSnap.data();
      const nextPublishedAt = published
        ? currentData.publishedAt || serverTimestamp()
        : currentData.publishedAt ?? null;

      tx.update(slugRef, {
        published,
        updatedAt: serverTimestamp(),
      });

      tx.update(portfolioRef, {
        published,
        publishedAt: nextPublishedAt,
        updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'PORTFOLIO_NOT_FOUND') {
      throw new Error('Save your portfolio draft first before publishing.');
    }
    if (err instanceof Error && err.message === 'SLUG_TAKEN') {
      throw new Error('This public URL handle is unavailable.');
    }
    handleFirestoreError(err, OperationType.UPDATE, `portfolios/${uid}`);
  }

  const reloaded = await fetchOwnerPortfolio(uid);
  if (!reloaded) {
    throw new Error('Unable to verify updated publish status.');
  }
  return reloaded;
}

export async function checkSlugAvailability(
  rawSlug: string,
  currentUid?: string,
): Promise<{
  slug: string;
  valid: boolean;
  available: boolean;
  reason: string | null;
}> {
  const clean = normalizeSlug(rawSlug);
  if (!isValidSlug(clean)) {
    return {
      slug: clean,
      valid: false,
      available: false,
      reason: 'Use 3–60 lowercase letters, numbers, or hyphens (excluding reserved system paths).',
    };
  }

  if (clean === SHOWCASE_REFERENCE_PORTFOLIO.slug) {
    const snap = await getDoc(doc(db, 'slugs', clean));
    if (!snap.exists() || snap.data().ownerId !== currentUid) {
      return {
        slug: clean,
        valid: true,
        available: false,
        reason: 'This showcase URL handle is reserved.',
      };
    }
  }

  try {
    const snap = await getDoc(doc(db, 'slugs', clean));
    const available = !snap.exists() || snap.data().ownerId === currentUid;
    return {
      slug: clean,
      valid: true,
      available,
      reason: available ? null : 'This public URL handle is already taken.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `slugs/${clean}`);
  }
}

export interface PublicPortfolioLookupResult {
  portfolio: PortfolioData;
  isTailored: boolean;
  tailoredMeta?: {
    tailoredId: string;
    opportunityTitle: string;
    matchPercentage: number;
    evidenceBackedCount: number;
    totalRequiredSkills: number;
  };
}

export async function fetchPublicPortfolioDetailBySlug(
  rawSlug: string,
): Promise<PublicPortfolioLookupResult | null> {
  const clean = normalizeSlug(rawSlug);
  if (!isValidSlug(clean)) return null;

  try {
    const slugSnap = await getDoc(doc(db, 'slugs', clean));
    if (!slugSnap.exists()) {
      if (clean === SHOWCASE_REFERENCE_PORTFOLIO.slug) {
        return { portfolio: SHOWCASE_REFERENCE_PORTFOLIO, isTailored: false };
      }
      return null;
    }

    const slugData = slugSnap.data();
    if (slugData.published !== true) {
      return null;
    }

    const targetType = slugData.targetType === 'tailored' ? 'tailored' : 'primary';
    const targetId = String(slugData.portfolioId || slugData.ownerId);

    if (targetType === 'tailored') {
      const tailoredSnap = await getDoc(doc(db, 'tailoredPortfolios', targetId));
      if (
        !tailoredSnap.exists() ||
        tailoredSnap.data().published !== true ||
        tailoredSnap.data().approved !== true
      ) {
        return null;
      }
      const data = tailoredSnap.data();
      const subs = await fetchSubcollectionsAtRoot(`tailoredPortfolios/${targetId}`);
      const portfolio = mapDocToPortfolio(
        tailoredSnap.id,
        data,
        subs.skills,
        subs.projects,
        subs.testimonials,
        subs.githubEvidence,
      );
      return {
        portfolio,
        isTailored: true,
        tailoredMeta: {
          tailoredId: tailoredSnap.id,
          opportunityTitle: String(data.opportunityTitle || 'Tailored Opportunity'),
          matchPercentage: Number(data.matchPercentage) || 0,
          evidenceBackedCount: Number(data.evidenceBackedCount) || 0,
          totalRequiredSkills: Number(data.totalRequiredSkills) || 0,
        },
      };
    }

    const portfolioSnap = await getDoc(doc(db, 'portfolios', targetId));
    if (!portfolioSnap.exists() || portfolioSnap.data().published !== true) {
      return null;
    }

    const subs = await fetchPortfolioSubcollections(targetId);
    return {
      portfolio: mapDocToPortfolio(
        portfolioSnap.id,
        portfolioSnap.data(),
        subs.skills,
        subs.projects,
        subs.testimonials,
        subs.githubEvidence,
      ),
      isTailored: false,
    };
  } catch (err) {
    if (clean === SHOWCASE_REFERENCE_PORTFOLIO.slug) {
      return { portfolio: SHOWCASE_REFERENCE_PORTFOLIO, isTailored: false };
    }
    handleFirestoreError(err, OperationType.GET, `slugs/${clean}`);
  }
}

export async function fetchPublicPortfolioBySlug(rawSlug: string): Promise<PortfolioData | null> {
  const detail = await fetchPublicPortfolioDetailBySlug(rawSlug);
  return detail ? detail.portfolio : null;
}

export async function fetchPublishedPortfolios(maxResults = 6): Promise<PortfolioData[]> {
  try {
    const q = query(
      collection(db, 'portfolios'),
      where('published', '==', true),
      limit(maxResults),
    );
    const snap = await getDocs(q);
    const results: PortfolioData[] = await Promise.all(
      snap.docs.map(async (d) => {
        const projectsSnap = await getDocs(
          query(
            collection(db, `portfolios/${d.id}/projects`),
            orderBy('sortOrder', 'asc'),
            limit(6),
          ),
        );
        const projects: PortfolioProject[] = projectsSnap.docs.map((p) => {
          const data = p.data();
          return {
            id: p.id,
            title: String(data.title || ''),
            role: String(data.role || ''),
            year: String(data.year || ''),
            category: String(data.category || ''),
            summary: String(data.summary || ''),
            outcome: String(data.outcome || ''),
            technologies: Array.isArray(data.technologies) ? data.technologies.map(String) : [],
            skillIds: Array.isArray(data.skillIds) ? data.skillIds.map(String) : [],
            liveUrl: String(data.liveUrl || ''),
            repoUrl: String(data.repoUrl || ''),
            coverImage: String(data.coverImage || ''),
            evidenceImages: Array.isArray(data.evidenceImages)
              ? data.evidenceImages.map(String)
              : [],
            featured: Boolean(data.featured),
          };
        });
        return mapDocToPortfolio(d.id, d.data(), [], projects, [], []);
      }),
    );

    if (!results.some((r) => r.slug === SHOWCASE_REFERENCE_PORTFOLIO.slug)) {
      results.push(SHOWCASE_REFERENCE_PORTFOLIO);
    }
    return results.slice(0, maxResults);
  } catch {
    return [SHOWCASE_REFERENCE_PORTFOLIO];
  }
}

// ============================================================================
// Opportunity Lab & Tailored Portfolios Persistence
// ============================================================================

export async function fetchOwnerOpportunities(uid: string): Promise<OpportunitySavedRecord[]> {
  const path = `portfolios/${uid}/opportunities`;
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(20)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || uid),
        opportunityTitle: String(data.opportunityTitle || ''),
        requirementExcerpt: String(data.requirementExcerpt || ''),
        matchPercentage: Number(data.matchPercentage) || 0,
        evidenceBackedCount: Number(data.evidenceBackedCount) || 0,
        totalRequiredSkills: Number(data.totalRequiredSkills) || 0,
        matchedSkillNames: Array.isArray(data.matchedSkillNames)
          ? data.matchedSkillNames.map(String)
          : [],
        missingSkillNames: Array.isArray(data.missingSkillNames)
          ? data.missingSkillNames.map(String)
          : [],
        relevantProjectIds: Array.isArray(data.relevantProjectIds)
          ? data.relevantProjectIds.map(String)
          : [],
        recommendations: Array.isArray(data.recommendations)
          ? data.recommendations.map(String)
          : [],
        tailoredPortfolioId: data.tailoredPortfolioId ? String(data.tailoredPortfolioId) : undefined,
        tailoredSlug: data.tailoredSlug ? String(data.tailoredSlug) : undefined,
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function saveOpportunityAnalysis(
  uid: string,
  analysis: OpportunityMatchAnalysis,
  tailoredLink?: { tailoredPortfolioId: string; tailoredSlug: string },
): Promise<OpportunitySavedRecord> {
  const oppId = `opp-${Date.now()}`;
  const path = `portfolios/${uid}/opportunities/${oppId}`;
  const matchedNames = analysis.skills
    .filter((s) => s.status === 'evidence_backed')
    .map((s) => clampStr(s.requiredName, 80))
    .filter(Boolean)
    .slice(0, 25);
  const missingNames = analysis.skills
    .filter((s) => s.status !== 'evidence_backed')
    .map((s) => clampStr(s.requiredName, 80))
    .filter(Boolean)
    .slice(0, 25);

  const payload: Record<string, unknown> = {
    ownerId: uid,
    opportunityTitle: clampStr(analysis.opportunityTitle, 120) || 'Client Opportunity',
    requirementExcerpt: clampStr(analysis.requirementText, 580) || 'Client requirements',
    matchPercentage: Math.max(0, Math.min(100, Math.round(analysis.matchPercentage))),
    evidenceBackedCount: Math.max(0, Math.min(50, Math.round(analysis.evidenceBackedCount))),
    totalRequiredSkills: Math.max(0, Math.min(50, Math.round(analysis.totalRequiredSkills))),
    matchedSkillNames: matchedNames,
    missingSkillNames: missingNames,
    relevantProjectIds: analysis.relevantProjects
      .map((r) => clampStr(r.project.id, 64))
      .filter(Boolean)
      .slice(0, 24),
    recommendations: analysis.recommendations
      .map((r) => clampStr(r, 240))
      .filter(Boolean)
      .slice(0, 10),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (tailoredLink?.tailoredPortfolioId) {
    payload.tailoredPortfolioId = clampStr(tailoredLink.tailoredPortfolioId, 128);
  }
  if (tailoredLink?.tailoredSlug) {
    payload.tailoredSlug = clampStr(tailoredLink.tailoredSlug, 60);
  }

  try {
    await setDoc(doc(db, 'portfolios', uid, 'opportunities', oppId), payload);
    const now = new Date().toISOString();
    return {
      id: oppId,
      ownerId: uid,
      opportunityTitle: String(payload.opportunityTitle),
      requirementExcerpt: String(payload.requirementExcerpt),
      matchPercentage: Number(payload.matchPercentage),
      evidenceBackedCount: Number(payload.evidenceBackedCount),
      totalRequiredSkills: Number(payload.totalRequiredSkills),
      matchedSkillNames: matchedNames,
      missingSkillNames: missingNames,
      relevantProjectIds: payload.relevantProjectIds as string[],
      recommendations: payload.recommendations as string[],
      tailoredPortfolioId: tailoredLink?.tailoredPortfolioId,
      tailoredSlug: tailoredLink?.tailoredSlug,
      createdAt: now,
      updatedAt: now,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function linkOpportunityToTailored(
  uid: string,
  opportunityId: string,
  tailoredPortfolioId: string,
  tailoredSlug: string,
): Promise<void> {
  const ref = doc(db, 'portfolios', uid, 'opportunities', opportunityId);
  try {
    await updateDoc(ref, {
      tailoredPortfolioId: clampStr(tailoredPortfolioId, 128),
      tailoredSlug: clampStr(tailoredSlug, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `portfolios/${uid}/opportunities/${opportunityId}`,
    );
  }
}

export async function deleteOpportunityAnalysis(uid: string, opportunityId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'portfolios', uid, 'opportunities', opportunityId));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `portfolios/${uid}/opportunities/${opportunityId}`,
    );
  }
}

async function hydrateTailoredDoc(
  id: string,
  root: Record<string, unknown>,
): Promise<TailoredPortfolioRecord> {
  const subs = await fetchSubcollectionsAtRoot(`tailoredPortfolios/${id}`);
  const base = mapDocToPortfolio(
    id,
    root,
    subs.skills,
    subs.projects,
    subs.testimonials,
    subs.githubEvidence,
  );
  return {
    ...base,
    basePortfolioId: String(root.basePortfolioId || root.ownerId || ''),
    approved: Boolean(root.approved),
    approvedAt: root.approvedAt ? tsToIso(root.approvedAt) : null,
    opportunityTitle: String(root.opportunityTitle || 'Tailored Opportunity'),
    requirementExcerpt: String(root.requirementExcerpt || ''),
    matchPercentage: Number(root.matchPercentage) || 0,
    evidenceBackedCount: Number(root.evidenceBackedCount) || 0,
    totalRequiredSkills: Number(root.totalRequiredSkills) || 0,
    matchedSkillNames: Array.isArray(root.matchedSkillNames) ? root.matchedSkillNames.map(String) : [],
    missingSkillNames: Array.isArray(root.missingSkillNames) ? root.missingSkillNames.map(String) : [],
    recommendations: Array.isArray(root.recommendations) ? root.recommendations.map(String) : [],
  };
}

export async function fetchOwnerTailoredPortfolios(
  uid: string,
): Promise<TailoredPortfolioRecord[]> {
  try {
    const q = query(
      collection(db, 'tailoredPortfolios'),
      where('ownerId', '==', uid),
      limit(20),
    );
    const snap = await getDocs(q);
    const hydrated = await Promise.all(
      snap.docs.map((d) => hydrateTailoredDoc(d.id, d.data())),
    );
    return hydrated.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tailoredPortfolios');
  }
}

export async function createTailoredPortfolioDraft(
  uid: string,
  basePortfolio: PortfolioData,
  params: {
    tailoredSlug: string;
    opportunityTitle: string;
    requirementExcerpt: string;
    matchPercentage: number;
    evidenceBackedCount: number;
    totalRequiredSkills: number;
    matchedSkillNames: string[];
    missingSkillNames: string[];
    recommendations: string[];
    headline: string;
    tagline: string;
    bio: string;
    selectedProjectIds: string[];
  },
): Promise<TailoredPortfolioRecord> {
  const cleanSlug = normalizeSlug(params.tailoredSlug);
  if (!isValidSlug(cleanSlug)) {
    throw new Error(
      'Tailored URL handle must be 3–60 lowercase letters, numbers, or hyphens and not a reserved route.',
    );
  }

  const tailoredId = `tailored-${uid.slice(0, 8)}-${Date.now()}`;
  const tailoredRef = doc(db, 'tailoredPortfolios', tailoredId);
  const slugRef = doc(db, 'slugs', cleanSlug);

  const customizedBase: PortfolioData = {
    ...basePortfolio,
    profile: {
      ...basePortfolio.profile,
      headline: clampStr(params.headline, 120) || basePortfolio.profile.headline,
      tagline: clampStr(params.tagline, 240) || basePortfolio.profile.tagline,
      bio: clampStr(params.bio, 1500) || basePortfolio.profile.bio,
    },
  };

  try {
    await runTransaction(db, async (tx) => {
      const slugSnap = await tx.get(slugRef);
      if (slugSnap.exists()) {
        throw new Error('SLUG_TAKEN');
      }

      tx.set(slugRef, {
        slug: cleanSlug,
        ownerId: uid,
        portfolioId: tailoredId,
        targetType: 'tailored',
        published: false,
        updatedAt: serverTimestamp(),
      });

      const rootPayload = buildPortfolioRootPayload(
        uid,
        customizedBase,
        cleanSlug,
        serverTimestamp(),
        false,
        null,
      );

      tx.set(tailoredRef, {
        ...rootPayload,
        basePortfolioId: uid,
        approved: false,
        approvedAt: null,
        opportunityTitle: clampStr(params.opportunityTitle, 120) || 'Tailored Opportunity',
        requirementExcerpt: clampStr(params.requirementExcerpt, 400),
        matchPercentage: Math.max(0, Math.min(100, Math.round(params.matchPercentage))),
        evidenceBackedCount: Math.max(0, Math.min(50, Math.round(params.evidenceBackedCount))),
        totalRequiredSkills: Math.max(0, Math.min(50, Math.round(params.totalRequiredSkills))),
        matchedSkillNames: params.matchedSkillNames
          .map((s) => clampStr(s, 80))
          .filter(Boolean)
          .slice(0, 25),
        missingSkillNames: params.missingSkillNames
          .map((s) => clampStr(s, 80))
          .filter(Boolean)
          .slice(0, 25),
        recommendations: params.recommendations
          .map((r) => clampStr(r, 240))
          .filter(Boolean)
          .slice(0, 10),
      });
    });
  } catch (err) {
    if (err instanceof Error && err.message === 'SLUG_TAKEN') {
      throw new Error(
        `The tailored URL handle "/p/${cleanSlug}" is already taken. Choose another handle.`,
      );
    }
    handleFirestoreError(err, OperationType.CREATE, `tailoredPortfolios/${tailoredId}`);
  }

  // Write curated subcollections under tailoredPortfolios/{tailoredId} without mutating original portfolio
  const selectedIds = new Set(params.selectedProjectIds);
  const selectedProjects =
    selectedIds.size > 0
      ? basePortfolio.projects.filter((p) => selectedIds.has(p.id))
      : basePortfolio.projects;

  const batch = writeBatch(db);
  basePortfolio.skills.slice(0, 40).forEach((s, idx) => {
    const id = sanitizeId(s.id, 'skill', idx);
    batch.set(doc(db, `tailoredPortfolios/${tailoredId}/skills`, id), {
      ownerId: uid,
      name: clampStr(s.name, 60),
      category: clampStr(s.category, 50) || 'General',
      proficiency:
        s.proficiency === 'Core' || s.proficiency === 'Advanced' || s.proficiency === 'Working'
          ? s.proficiency
          : 'Core',
      years: clampStr(s.years, 24),
      sortOrder: idx,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const keptProjectIds = new Set<string>();
  selectedProjects.slice(0, 24).forEach((p, idx) => {
    const id = sanitizeId(p.id, 'project', idx);
    keptProjectIds.add(id);
    batch.set(doc(db, `tailoredPortfolios/${tailoredId}/projects`, id), {
      ownerId: uid,
      title: clampStr(p.title, 100),
      role: clampStr(p.role, 80),
      year: clampStr(p.year, 20),
      category: clampStr(p.category, 50),
      summary: clampStr(p.summary, 1200),
      outcome: clampStr(p.outcome, 300),
      technologies: (p.technologies || []).map((t) => clampStr(t, 40)).filter(Boolean).slice(0, 12),
      skillIds: (p.skillIds || []).map((sid) => sanitizeId(sid, 'skill', 0)).slice(0, 25),
      liveUrl: sanitizeExternalUrl(p.liveUrl),
      repoUrl: sanitizeExternalUrl(p.repoUrl),
      coverImage: sanitizeExternalUrl(p.coverImage),
      evidenceImages: (p.evidenceImages || [])
        .map((img) => sanitizeExternalUrl(img))
        .filter(Boolean)
        .slice(0, 4),
      featured: idx === 0 || Boolean(p.featured),
      sortOrder: idx,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  basePortfolio.testimonials.slice(0, 12).forEach((t, idx) => {
    const id = sanitizeId(t.id, 'testimonial', idx);
    batch.set(doc(db, `tailoredPortfolios/${tailoredId}/testimonials`, id), {
      ownerId: uid,
      quote: clampStr(t.quote, 600),
      author: clampStr(t.author, 80),
      role: clampStr(t.role, 80),
      organization: clampStr(t.organization, 80),
      sortOrder: idx,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  (basePortfolio.githubEvidence || [])
    .filter(
      (ev) =>
        (!ev.projectId || keptProjectIds.has(sanitizeId(ev.projectId, 'project', 0))) &&
        /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/i.test(
          canonicalGithubRepoUrl(ev.repoUrl),
        ),
    )
    .slice(0, 20)
    .forEach((ev, idx) => {
      const id = sanitizeId(ev.id, 'gh', idx);
      batch.set(doc(db, `tailoredPortfolios/${tailoredId}/githubEvidence`, id), {
        ownerId: uid,
        projectId: ev.projectId ? clampStr(sanitizeId(ev.projectId, 'project', 0), 64) : '',
        repoFullName: clampStr(ev.repoFullName, 140),
        repoUrl: canonicalGithubRepoUrl(ev.repoUrl),
        description: clampStr(ev.description, 500),
        defaultBranch: clampStr(ev.defaultBranch, 60) || 'main',
        licenseName: clampStr(ev.licenseName, 60),
        stars: Math.max(0, Math.round(Number(ev.stars) || 0)),
        forks: Math.max(0, Math.round(Number(ev.forks) || 0)),
        openIssues: Math.max(0, Math.round(Number(ev.openIssues) || 0)),
        recentCommitCount: Math.max(0, Math.round(Number(ev.recentCommitCount) || 0)),
        totalCommits: Math.max(0, Math.round(Number(ev.totalCommits) || 0)),
        contributorCount: Math.max(0, Math.round(Number(ev.contributorCount) || 0)),
        hasReadme: Boolean(ev.hasReadme),
        lastUpdatedAt: clampStr(ev.lastUpdatedAt, 64),
        fetchedAt: clampStr(ev.fetchedAt, 64),
        languages: (ev.languages || []).slice(0, 12).map((l) => ({
          name: clampStr(l.name, 60) || 'Other',
          bytes: Math.max(0, Math.round(Number(l.bytes) || 0)),
          percentage: Math.max(0, Math.min(100, Number(l.percentage) || 0)),
        })),
        topics: (ev.topics || []).map((t) => clampStr(t, 60)).filter(Boolean).slice(0, 15),
        topContributors: (ev.topContributors || []).slice(0, 8).map((c) => ({
          login: clampStr(c.login, 80) || 'contributor',
          avatarUrl: sanitizeExternalUrl(c.avatarUrl),
          contributions: Math.max(0, Math.round(Number(c.contributions) || 0)),
          htmlUrl: sanitizeExternalUrl(c.htmlUrl),
        })),
        matchedSkillIds: (ev.matchedSkillIds || [])
          .map((sid) => sanitizeId(sid, 'skill', 0))
          .slice(0, 25),
        sortOrder: idx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

  try {
    await batch.commit();
    const snap = await getDoc(tailoredRef);
    return hydrateTailoredDoc(tailoredId, snap.data() || {});
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tailoredPortfolios/${tailoredId}`);
  }
}

export async function approveAndPublishTailoredPortfolio(
  uid: string,
  tailoredId: string,
  slug: string,
  approved: boolean,
  published: boolean,
): Promise<TailoredPortfolioRecord> {
  if (published && !approved) {
    throw new Error('Explicit owner approval is required before publishing a tailored portfolio.');
  }
  const cleanSlug = normalizeSlug(slug);
  const tailoredRef = doc(db, 'tailoredPortfolios', tailoredId);
  const slugRef = doc(db, 'slugs', cleanSlug);

  try {
    await runTransaction(db, async (tx) => {
      const tailoredSnap = await tx.get(tailoredRef);
      const slugSnap = await tx.get(slugRef);
      if (!tailoredSnap.exists() || tailoredSnap.data().ownerId !== uid) {
        throw new Error('TAILORED_NOT_FOUND');
      }
      if (!slugSnap.exists() || slugSnap.data().ownerId !== uid) {
        throw new Error('SLUG_TAKEN');
      }
      const cur = tailoredSnap.data();

      tx.update(slugRef, {
        published,
        updatedAt: serverTimestamp(),
      });

      tx.update(tailoredRef, {
        approved,
        approvedAt: approved ? cur.approvedAt || serverTimestamp() : null,
        published,
        publishedAt: published ? cur.publishedAt || serverTimestamp() : cur.publishedAt ?? null,
        updatedAt: serverTimestamp(),
      });
    });

    const refreshed = await getDoc(tailoredRef);
    return hydrateTailoredDoc(tailoredId, refreshed.data() || {});
  } catch (err) {
    if (err instanceof Error && err.message === 'TAILORED_NOT_FOUND') {
      throw new Error('This tailored portfolio draft could not be found.');
    }
    if (err instanceof Error && err.message === 'SLUG_TAKEN') {
      throw new Error('This tailored public URL handle is no longer reserved under your account.');
    }
    handleFirestoreError(err, OperationType.UPDATE, `tailoredPortfolios/${tailoredId}`);
  }
}

export async function deleteTailoredPortfolioTransaction(
  uid: string,
  tailoredId: string,
  slug: string,
): Promise<void> {
  const cleanSlug = normalizeSlug(slug);
  const basePath = `tailoredPortfolios/${tailoredId}`;
  try {
    const subs = await fetchSubcollectionsAtRoot(basePath);
    const batch = writeBatch(db);
    subs.skills.forEach((s) => batch.delete(doc(db, `${basePath}/skills`, s.id)));
    subs.projects.forEach((p) => batch.delete(doc(db, `${basePath}/projects`, p.id)));
    subs.testimonials.forEach((t) => batch.delete(doc(db, `${basePath}/testimonials`, t.id)));
    subs.githubEvidence.forEach((g) => batch.delete(doc(db, `${basePath}/githubEvidence`, g.id)));
    batch.delete(doc(db, 'tailoredPortfolios', tailoredId));
    if (isValidSlug(cleanSlug)) {
      const slugSnap = await getDoc(doc(db, 'slugs', cleanSlug));
      if (slugSnap.exists() && slugSnap.data().ownerId === uid) {
        batch.delete(doc(db, 'slugs', cleanSlug));
      }
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, basePath);
  }
}

// ============================================================================
// Client Engagement Analytics (Real Public Events Only; Excludes Owner/Preview)
// ============================================================================

export async function trackPublicEngagementEvent(params: {
  portfolioOwnerId: string;
  portfolioSlug: string;
  tailoredId?: string;
  eventType: AnalyticsEventType;
  targetId?: string;
  targetLabel?: string;
}): Promise<void> {
  if (!params.portfolioOwnerId || params.portfolioOwnerId === 'showcase-system') {
    return;
  }
  const cleanSlug = normalizeSlug(params.portfolioSlug);
  if (!isValidSlug(cleanSlug)) return;

  const tailoredId = clampStr(params.tailoredId || '', 128);
  const payload = {
    portfolioOwnerId: params.portfolioOwnerId,
    portfolioSlug: cleanSlug,
    tailoredId,
    eventType: params.eventType,
    dateKey: formatUtcDateKey(),
    targetId: clampStr(params.targetId || '', 64),
    targetLabel: clampStr(params.targetLabel || '', 140),
    isTailored: Boolean(tailoredId),
    createdAt: serverTimestamp(),
  };

  try {
    await addDoc(
      collection(db, `portfolios/${params.portfolioOwnerId}/analyticsEvents`),
      payload,
    );
  } catch {
    // Non-critical public analytics tracking must never disrupt visitor reading experience
  }
}

export async function fetchOwnerAnalyticsEvents(
  uid: string,
  maxEvents = 300,
): Promise<AnalyticsEventRecord[]> {
  const path = `portfolios/${uid}/analyticsEvents`;
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxEvents)),
    );
    return snap.docs.map((d) => {
      const data = d.data();
      const rawType = String(data.eventType || 'portfolio_view');
      const eventType: AnalyticsEventType =
        rawType === 'project_click' ||
        rawType === 'github_click' ||
        rawType === 'contact_click'
          ? rawType
          : 'portfolio_view';
      return {
        id: d.id,
        portfolioOwnerId: String(data.portfolioOwnerId || uid),
        portfolioSlug: String(data.portfolioSlug || ''),
        tailoredId: String(data.tailoredId || ''),
        eventType,
        dateKey: String(data.dateKey || formatUtcDateKey()),
        targetId: String(data.targetId || ''),
        targetLabel: String(data.targetLabel || ''),
        isTailored: Boolean(data.isTailored),
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}
