import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server.ts';
import {
  GithubApiError,
  analyzeGithubRepositoryOnServer,
  analyzeGithubRepositoryWithMeta,
  clearGithubAnalysisCache,
  getGithubAuthMode,
  parseGithubRepoUrl,
  resolveGithubToken,
} from '../server/github.ts';
import { fetchPublishedPortfolioForServer } from '../server/publicFirestore.ts';
import { SlidingWindowRateLimiter } from '../server/rateLimit.ts';
import {
  buildExplicitMockAiSuggestion,
  buildExplicitMockOpportunityExtraction,
  buildExplicitMockRepresentativeReply,
  buildExplicitMockResumeImport,
} from '../src/lib/api.ts';
import {
  SHOWCASE_REFERENCE_PORTFOLIO,
  computeAnalyticsSummary,
  computeDeterministicOpportunityMatch,
  computeGithubOwnershipAssessment,
  computePortfolioEvidenceOverview,
  computePortfolioHealthScore,
  createBlankStarterPortfolio,
  filterAnalyticsEvents,
  formatAnalyticsEventsToCsv,
  formatUtcDateKey,
  isValidSlug,
  normalizePortfolioRelationships,
  normalizeSlug,
  removeProjectWithCascade,
  removeSkillWithCascade,
  sanitizeExternalUrl,
  type AnalyticsEventRecord,
  type PortfolioData,
} from '../src/types/portfolio.ts';

function makeTestPortfolio(): PortfolioData {
  return {
    ...SHOWCASE_REFERENCE_PORTFOLIO,
    id: 'user-test',
    ownerId: 'user-test',
    slug: 'test-portfolio',
    skills: [
      { id: 'sk-ts', name: 'TypeScript', category: 'Engineering', proficiency: 'Core' },
      { id: 'sk-react', name: 'React', category: 'Engineering', proficiency: 'Core' },
      { id: 'sk-figma', name: 'Figma', category: 'Design', proficiency: 'Working' },
    ],
    projects: [
      {
        id: 'prj-1',
        title: 'Ledger Flow',
        role: 'Lead Engineer',
        year: '2026',
        category: 'Web App',
        summary: 'Built a real-time ledger web application.',
        outcome: 'Reduced reconciliation time by 40%',
        technologies: ['TypeScript', 'React'],
        skillIds: ['sk-ts', 'sk-react'],
        liveUrl: 'https://ledgerflow.example.com',
        repoUrl: 'https://github.com/octocat/Hello-World',
        coverImage: '/src/assets/images/project_fintech_cover_1796796596829.jpg',
        evidenceImages: ['https://cdn.example.com/screen-1.png'],
        featured: true,
      },
    ],
    githubEvidence: [
      {
        id: 'gh-1',
        projectId: 'prj-1',
        repoFullName: 'octocat/Hello-World',
        repoUrl: 'https://github.com/octocat/Hello-World',
        description: 'Demo repo',
        defaultBranch: 'main',
        licenseName: 'MIT',
        stars: 120,
        forks: 30,
        openIssues: 2,
        recentCommitCount: 8,
        totalCommits: 42,
        contributorCount: 4,
        hasReadme: true,
        lastUpdatedAt: '2026-01-15T00:00:00Z',
        fetchedAt: '2026-02-01T00:00:00Z',
        languages: [
          { name: 'TypeScript', bytes: 8000, percentage: 80 },
          { name: 'CSS', bytes: 2000, percentage: 20 },
        ],
        topics: ['typescript'],
        topContributors: [
          {
            login: 'octocat',
            avatarUrl: 'https://avatars.githubusercontent.com/u/583231?v=4',
            contributions: 40,
            htmlUrl: 'https://github.com/octocat',
          },
        ],
        matchedSkillIds: ['sk-ts'],
      },
    ],
  };
}

describe('Portfolio domain validation & sanitization', () => {
  it('normalizes and validates public URL slugs while rejecting reserved routes', () => {
    expect(normalizeSlug('  Jahnavi Sharma! 2026 ')).toBe('jahnavi-sharma-2026');
    expect(isValidSlug('jahnavi-sharma')).toBe(true);
    expect(isValidSlug('ab')).toBe(false);
    expect(isValidSlug('studio')).toBe(false);
    expect(isValidSlug('api')).toBe(false);
    expect(isValidSlug('bad_slug!')).toBe(false);
  });

  it('sanitizes external URLs and blocks javascript:/data: XSS and path traversal vectors', () => {
    expect(sanitizeExternalUrl('https://github.com/example')).toBe('https://github.com/example');
    expect(sanitizeExternalUrl('example.com/demo')).toBe('https://example.com/demo');
    expect(sanitizeExternalUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeExternalUrl('data:text/html,<script>alert(1)</script>')).toBe('');
    expect(sanitizeExternalUrl('/src/assets/images/hero.jpg')).toBe('/src/assets/images/hero.jpg');
    expect(sanitizeExternalUrl('/src/assets/images/../../etc/passwd')).toBe('');
    expect(sanitizeExternalUrl('/etc/passwd')).toBe('');
  });

  it('provides a complete showcase reference portfolio for first-time visitors', () => {
    expect(SHOWCASE_REFERENCE_PORTFOLIO.slug).toBe('ananya-verma');
    expect(SHOWCASE_REFERENCE_PORTFOLIO.published).toBe(true);
    expect(SHOWCASE_REFERENCE_PORTFOLIO.projects.length).toBeGreaterThanOrEqual(3);
    expect(SHOWCASE_REFERENCE_PORTFOLIO.skills.length).toBeGreaterThanOrEqual(6);
    expect(
      SHOWCASE_REFERENCE_PORTFOLIO.projects.some((p) => p.skillIds.length > 0),
    ).toBe(true);
  });

  it('builds an explicitly labelled offline mock suggestion when Gemini is unavailable', () => {
    const mockBio = buildExplicitMockAiSuggestion({
      task: 'bio',
      role: 'Full-Stack Developer',
      notes: 'Built React and Firebase apps during internship',
    });
    expect(mockBio.isMock).toBe(true);
    expect(mockBio.text).toContain('Full-Stack Developer');

    const mockSkills = buildExplicitMockAiSuggestion({
      task: 'skills',
      notes: 'React, TypeScript, Firestore',
    });
    expect(mockSkills.isMock).toBe(true);
    expect(mockSkills.skills?.length).toBeGreaterThan(0);

    const starter = createBlankStarterPortfolio({
      id: 'uid-99',
      name: 'Priya Nair',
      email: 'priya@example.com',
      photoUrl: '',
    });
    expect(starter.projects).toHaveLength(0);
    expect(starter.skills).toHaveLength(0);
    expect(starter.githubEvidence).toHaveLength(0);
    expect(starter.published).toBe(false);
    expect(starter.slug).toBe('priya-nair');

    const resumeMock = buildExplicitMockResumeImport(
      'Riya Sen - Senior Full-Stack Engineer in Pune. Built fintech apps with React, TypeScript, and Node.js. https://github.com/riyasen',
    );
    expect(resumeMock.isMock).toBe(true);
    expect(resumeMock.skills.some((s) => s.name === 'React')).toBe(true);
    expect(resumeMock.contactGithub).toContain('github.com/riyasen');
  });

  it('assesses GitHub repository ownership truthfully against the creator contact profile', () => {
    const basePortfolio = makeTestPortfolio();
    const ev = basePortfolio.githubEvidence[0];

    const unlinked = computeGithubOwnershipAssessment(ev, '');
    expect(unlinked.status).toBe('no_handle_provided');

    const ownerMatch = computeGithubOwnershipAssessment(ev, 'https://github.com/octocat');
    expect(ownerMatch.status).toBe('handle_matches_owner');

    const outsideRepo = computeGithubOwnershipAssessment(ev, 'https://github.com/different-user');
    expect(outsideRepo.status).toBe('unverified_ownership');
  });
});

describe('Innovation 1 — Skill-to-Evidence Mapping & Cascade Integrity', () => {
  it('distinguishes declared, evidence_attached, and repo_checked skills truthfully', () => {
    const data = makeTestPortfolio();
    const overview = computePortfolioEvidenceOverview(data);

    expect(overview.totalSkills).toBe(3);
    expect(overview.bySkillId.get('sk-ts')?.tier).toBe('repo_checked');
    expect(overview.bySkillId.get('sk-react')?.tier).toBe('evidence_attached');
    expect(overview.bySkillId.get('sk-figma')?.tier).toBe('declared');
    expect(overview.repoCheckedCount).toBe(1);
    expect(overview.evidenceAttachedCount).toBe(1);
    expect(overview.declaredOnlyCount).toBe(1);
    expect(overview.coveragePercent).toBe(67);
    expect(overview.missingEvidenceSkills.map((s) => s.id)).toEqual(['sk-figma']);
  });

  it('cascades skill deletions cleanly across projects and GitHub evidence', () => {
    const data = makeTestPortfolio();
    const after = removeSkillWithCascade(data, 'sk-ts');

    expect(after.skills.map((s) => s.id)).toEqual(['sk-react', 'sk-figma']);
    expect(after.projects[0].skillIds).toEqual(['sk-react']);
    expect(after.githubEvidence[0].matchedSkillIds).toEqual([]);
  });

  it('cascades project deletions cleanly and clears orphaned evidence projectId links', () => {
    const data = makeTestPortfolio();
    const after = removeProjectWithCascade(data, 'prj-1');

    expect(after.projects).toHaveLength(0);
    expect(after.githubEvidence[0].projectId).toBe('');
  });

  it('normalizes stale skillIds, projectIds, and unsafe evidenceImages', () => {
    const data = makeTestPortfolio();
    data.projects[0].skillIds = ['sk-ts', 'sk-ts', 'missing-skill'];
    data.projects[0].evidenceImages = ['javascript:alert(1)', 'https://cdn.example.com/ok.png'];
    data.githubEvidence[0].matchedSkillIds = ['sk-ts', 'missing-skill'];
    data.githubEvidence[0].projectId = 'missing-proj';

    const clean = normalizePortfolioRelationships(data);
    expect(clean.projects[0].skillIds).toEqual(['sk-ts']);
    expect(clean.projects[0].evidenceImages).toEqual(['https://cdn.example.com/ok.png']);
    expect(clean.githubEvidence[0].matchedSkillIds).toEqual(['sk-ts']);
    expect(clean.githubEvidence[0].projectId).toBe('');
  });
});

describe('Innovation 2 — GitHub URL parsing, Optional Token, Caching & REST API Analyzer', () => {
  const originalToken = process.env.GITHUB_TOKEN;

  beforeEach(() => {
    clearGithubAnalysisCache();
    if (originalToken === undefined) {
      delete process.env.GITHUB_TOKEN;
    } else {
      process.env.GITHUB_TOKEN = originalToken;
    }
  });

  afterAll(() => {
    clearGithubAnalysisCache();
    if (originalToken === undefined) {
      delete process.env.GITHUB_TOKEN;
    } else {
      process.env.GITHUB_TOKEN = originalToken;
    }
  });

  it('treats GITHUB_TOKEN as optional and ignores placeholder values', () => {
    delete process.env.GITHUB_TOKEN;
    expect(resolveGithubToken()).toBeNull();
    expect(getGithubAuthMode()).toBe('unauthenticated');

    process.env.GITHUB_TOKEN = 'MY_GITHUB_TOKEN';
    expect(resolveGithubToken()).toBeNull();
    expect(getGithubAuthMode()).toBe('unauthenticated');

    process.env.GITHUB_TOKEN = 'ghp_example_test_token';
    expect(resolveGithubToken()).toBe('ghp_example_test_token');
    expect(getGithubAuthMode()).toBe('authenticated');
  });

  it('validates canonical GitHub repo URLs and rejects SSRF / non-GitHub hosts', () => {
    expect(parseGithubRepoUrl('https://github.com/vercel/next.js.git')).toEqual({
      owner: 'vercel',
      repo: 'next.js',
      fullName: 'vercel/next.js',
      canonicalUrl: 'https://github.com/vercel/next.js',
    });
    expect(parseGithubRepoUrl('github.com/facebook/react/issues')).toEqual({
      owner: 'facebook',
      repo: 'react',
      fullName: 'facebook/react',
      canonicalUrl: 'https://github.com/facebook/react',
    });

    expect(() => parseGithubRepoUrl('https://gitlab.com/user/repo')).toThrowError(GithubApiError);
    expect(() => parseGithubRepoUrl('http://127.0.0.1:3000/user/repo')).toThrowError(GithubApiError);
    expect(() => parseGithubRepoUrl('https://github.com/only-owner')).toThrowError(GithubApiError);
    expect(() => parseGithubRepoUrl('')).toThrowError(GithubApiError);
  });

  it('uses unauthenticated requests by default, sends token when set, and falls back to unauthenticated if token gets 401', async () => {
    delete process.env.GITHUB_TOKEN;
    const seenHeaders: Array<string | null> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const hdrs = (init?.headers || {}) as Record<string, string>;
      if (url.endsWith('/repos/demo/public')) {
        seenHeaders.push(hdrs.Authorization ?? null);
        if (hdrs.Authorization === 'Bearer expired-token') {
          return new Response(JSON.stringify({ message: 'Bad credentials' }), { status: 401 });
        }
        return new Response(
          JSON.stringify({
            full_name: 'demo/public',
            html_url: 'https://github.com/demo/public',
            stargazers_count: 10,
            forks_count: 2,
            open_issues_count: 0,
            private: false,
          }),
          { status: 200, headers: { 'x-ratelimit-remaining': '59' } },
        );
      }
      if (url.endsWith('/languages')) return new Response(JSON.stringify({ TypeScript: 1000 }), { status: 200 });
      if (url.includes('/commits')) return new Response(JSON.stringify([]), { status: 200 });
      if (url.includes('/contributors')) return new Response(JSON.stringify([]), { status: 200 });
      return new Response(null, { status: 404 });
    };

    const unauthOutcome = await analyzeGithubRepositoryWithMeta(
      'https://github.com/demo/public',
      mockFetch,
    );
    expect(unauthOutcome.meta.authMode).toBe('unauthenticated');
    expect(unauthOutcome.meta.rateLimitRemaining).toBe(59);
    expect(seenHeaders[0]).toBeNull();

    process.env.GITHUB_TOKEN = 'expired-token';
    const fallbackOutcome = await analyzeGithubRepositoryWithMeta(
      'https://github.com/demo/public',
      mockFetch,
    );
    expect(seenHeaders[1]).toBe('Bearer expired-token');
    expect(seenHeaders[2]).toBeNull();
    expect(fallbackOutcome.meta.authMode).toBe('unauthenticated');
    expect(fallbackOutcome.analysis.stars).toBe(10);
  });

  it('caches repository responses, supports refresh bypass, and propagates sub-request rate limits', async () => {
    delete process.env.GITHUB_TOKEN;
    let repoFetches = 0;

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/repos/demo/cached')) {
        repoFetches += 1;
        return new Response(
          JSON.stringify({
            full_name: 'demo/cached',
            html_url: 'https://github.com/demo/cached',
            stargazers_count: repoFetches * 10,
            forks_count: 1,
            open_issues_count: 0,
            private: false,
          }),
          { status: 200, headers: { 'x-ratelimit-remaining': '50' } },
        );
      }
      if (url.endsWith('/languages')) return new Response(JSON.stringify({ TypeScript: 500 }), { status: 200 });
      if (url.includes('/commits')) return new Response(JSON.stringify([]), { status: 200 });
      if (url.includes('/contributors')) return new Response(JSON.stringify([]), { status: 200 });
      return new Response(null, { status: 404 });
    };

    const first = await analyzeGithubRepositoryWithMeta('https://github.com/demo/cached', mockFetch, {
      enableCache: true,
    });
    expect(first.meta.cached).toBe(false);
    expect(first.analysis.stars).toBe(10);

    const second = await analyzeGithubRepositoryWithMeta('https://github.com/demo/cached', mockFetch, {
      enableCache: true,
    });
    expect(second.meta.cached).toBe(true);
    expect(second.analysis.stars).toBe(10);
    expect(repoFetches).toBe(1);

    const refreshed = await analyzeGithubRepositoryWithMeta(
      'https://github.com/demo/cached',
      mockFetch,
      { enableCache: true, refresh: true },
    );
    expect(refreshed.meta.cached).toBe(false);
    expect(refreshed.analysis.stars).toBe(20);
    expect(repoFetches).toBe(2);

    // Sub-request rate-limit must throw RATE_LIMITED rather than misreporting 0 commits
    await expect(
      analyzeGithubRepositoryOnServer('https://github.com/demo/sublimit', async (input) => {
        const url = String(input);
        if (url.endsWith('/repos/demo/sublimit')) {
          return new Response(
            JSON.stringify({
              full_name: 'demo/sublimit',
              html_url: 'https://github.com/demo/sublimit',
              stargazers_count: 5,
              forks_count: 0,
              private: false,
            }),
            { status: 200 },
          );
        }
        if (url.includes('/commits')) {
          return new Response(JSON.stringify({ message: 'rate limit' }), {
            status: 403,
            headers: {
              'x-ratelimit-remaining': '0',
              'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600),
            },
          });
        }
        return new Response(JSON.stringify({}), { status: 200 });
      }),
    ).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED' });
  });

  it('computes accurate repository stats, languages %, commit totals, contributors, and README presence', async () => {
    const recentIso = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString();
    const oldIso = '2020-01-01T00:00:00Z';

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/repos/demo/app')) {
        return new Response(
          JSON.stringify({
            full_name: 'demo/app',
            html_url: 'https://github.com/demo/app',
            description: 'Portfolio workbench',
            default_branch: 'main',
            license: { spdx_id: 'MIT' },
            stargazers_count: 55,
            forks_count: 11,
            open_issues_count: 3,
            pushed_at: recentIso,
            topics: ['react', 'typescript'],
            private: false,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/languages')) {
        return new Response(JSON.stringify({ TypeScript: 7500, CSS: 2500 }), { status: 200 });
      }
      if (url.endsWith('/commits?per_page=100')) {
        return new Response(
          JSON.stringify([
            { commit: { author: { date: recentIso } } },
            { commit: { author: { date: oldIso } } },
          ]),
          {
            status: 200,
            headers: {
              Link: '<https://api.github.com/repos/demo/app/commits?per_page=100&page=2>; rel="last"',
            },
          },
        );
      }
      if (url.endsWith('/commits?per_page=1')) {
        return new Response(JSON.stringify([]), {
          status: 200,
          headers: {
            Link: '<https://api.github.com/repos/demo/app/commits?per_page=1&page=134>; rel="last"',
          },
        });
      }
      if (url.endsWith('/contributors?per_page=8')) {
        return new Response(
          JSON.stringify([
            {
              login: 'alice',
              avatar_url: 'https://avatars.githubusercontent.com/u/1?v=4',
              contributions: 120,
              html_url: 'https://github.com/alice',
            },
          ]),
          { status: 200 },
        );
      }
      if (url.endsWith('/readme')) {
        return new Response(JSON.stringify({ name: 'README.md' }), { status: 200 });
      }
      return new Response(null, { status: 404 });
    };

    const result = await analyzeGithubRepositoryOnServer('https://github.com/demo/app', mockFetch);
    expect(result.repoFullName).toBe('demo/app');
    expect(result.stars).toBe(55);
    expect(result.forks).toBe(11);
    expect(result.totalCommits).toBe(134);
    expect(result.recentCommitCount).toBe(1);
    expect(result.contributorCount).toBe(1);
    expect(result.hasReadme).toBe(true);
    expect(result.licenseName).toBe('MIT');
    expect(result.languages).toEqual([
      { name: 'TypeScript', bytes: 7500, percentage: 75 },
      { name: 'CSS', bytes: 2500, percentage: 25 },
    ]);
  });

  it('surfaces real 404, rate-limit, and empty-repo error conditions cleanly', async () => {
    await expect(
      analyzeGithubRepositoryOnServer('https://github.com/demo/missing', async () => {
        return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
      }),
    ).rejects.toMatchObject({ status: 404, code: 'REPO_NOT_FOUND' });

    await expect(
      analyzeGithubRepositoryOnServer('https://github.com/demo/ratelimited', async () => {
        return new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
          status: 403,
          headers: {
            'x-ratelimit-remaining': '0',
            'x-ratelimit-reset': String(Math.floor(Date.now() / 1000) + 600),
          },
        });
      }),
    ).rejects.toMatchObject({ status: 429, code: 'RATE_LIMITED' });

    const emptyRepoResult = await analyzeGithubRepositoryOnServer(
      'https://github.com/demo/empty',
      async (input) => {
        const url = String(input);
        if (url.endsWith('/repos/demo/empty')) {
          return new Response(
            JSON.stringify({
              full_name: 'demo/empty',
              html_url: 'https://github.com/demo/empty',
              stargazers_count: 0,
              forks_count: 0,
              open_issues_count: 0,
              private: false,
            }),
            { status: 200 },
          );
        }
        if (url.includes('/commits')) {
          return new Response(JSON.stringify({ message: 'Git Repository is empty.' }), {
            status: 409,
          });
        }
        return new Response(JSON.stringify({}), { status: 404 });
      },
    );
    expect(emptyRepoResult.totalCommits).toBe(0);
    expect(emptyRepoResult.hasReadme).toBe(false);
  });

  it('analyzes a real public GitHub repository without GITHUB_TOKEN', async () => {
    delete process.env.GITHUB_TOKEN;
    try {
      const outcome = await analyzeGithubRepositoryWithMeta('https://github.com/octocat/Hello-World');
      expect(outcome.meta.authMode).toBe('unauthenticated');
      expect(outcome.analysis.repoFullName).toBe('octocat/Hello-World');
      expect(outcome.analysis.stars).toBeGreaterThan(0);
      expect(outcome.analysis.totalCommits).toBeGreaterThan(0);
      expect(outcome.analysis.hasReadme).toBe(true);
    } catch (err) {
      if (err instanceof GithubApiError && err.code === 'RATE_LIMITED') {
        expect(err.status).toBe(429);
      } else {
        throw err;
      }
    }
  });
});

describe('Express server & Endpoint Security', () => {
  let baseUrl: string;
  let closeServer: () => Promise<void>;

  beforeAll(async () => {
    const app = await createApp({ enableVite: false });
    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    closeServer = () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
  });

  afterAll(async () => {
    await closeServer();
  });

  it('exposes /api/health with Firebase project readiness and GitHub auth mode', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      status: string;
      firebaseProjectId: string | null;
      githubAuthMode: string;
    };
    expect(body.status).toBe('ok');
    expect(body.firebaseProjectId).toBe('gen-lang-client-0055139000');
    expect(['authenticated', 'unauthenticated']).toContain(body.githubAuthMode);
  });

  it('rejects unauthenticated requests to /api/ai/enhance and /api/github/analyze with 401', async () => {
    const aiRes = await fetch(`${baseUrl}/api/ai/enhance`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task: 'bio', notes: 'test' }),
    });
    expect(aiRes.status).toBe(401);

    const ghRes = await fetch(`${baseUrl}/api/github/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ repoUrl: 'https://github.com/octocat/Hello-World' }),
    });
    expect(ghRes.status).toBe(401);
  });

  it('rejects forged Bearer tokens on /api/ai/enhance and /api/github/analyze with 401', async () => {
    const aiRes = await fetch(`${baseUrl}/api/ai/enhance`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.jwt.token',
      },
      body: JSON.stringify({ task: 'bio', notes: 'test' }),
    });
    expect(aiRes.status).toBe(401);

    const ghRes = await fetch(`${baseUrl}/api/github/analyze`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer invalid.jwt.token',
      },
      body: JSON.stringify({ repoUrl: 'https://github.com/octocat/Hello-World' }),
    });
    expect(ghRes.status).toBe(401);

    const oppRes = await fetch(`${baseUrl}/api/ai/opportunity-match`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requirementText: 'Looking for React, TypeScript, and Node.js developer',
      }),
    });
    expect(oppRes.status).toBe(401);
  });

  it('returns 404 JSON for unknown /api/* routes instead of falling back to SPA HTML', async () => {
    const unknownGet = await fetch(`${baseUrl}/api/unknown-endpoint`);
    expect(unknownGet.status).toBe(404);
    const body = (await unknownGet.json()) as { code: string; error: string };
    expect(body.code).toBe('NOT_FOUND');

    const unknownPost = await fetch(`${baseUrl}/api/v1/anything`, { method: 'POST' });
    expect(unknownPost.status).toBe(404);
  });

  it('validates inputs and enforces 404 & rate limiting on public /api/public/portfolio-chat without login', async () => {
    const restrictedApp = await createApp({
      enableVite: false,
      chatRateLimitMax: 2,
      chatRateLimitWindowMs: 60_000,
      publicPortfolioLoader: async (slug) => {
        if (slug === 'published-demo') {
          return {
            portfolio: { ...makeTestPortfolio(), slug: 'published-demo', published: true },
            isTailored: false,
          };
        }
        return null;
      },
    });

    const server = await new Promise<ReturnType<typeof restrictedApp.listen>>((resolve) => {
      const s = restrictedApp.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    const localUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const badSlugRes = await fetch(`${localUrl}/api/public/portfolio-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'studio', question: 'Hello' }),
      });
      expect(badSlugRes.status).toBe(400);

      const shortQuestionRes = await fetch(`${localUrl}/api/public/portfolio-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'published-demo', question: 'a' }),
      });
      expect(shortQuestionRes.status).toBe(400);

      // Hit 1 & 2 reach unpublished slug -> 404 (not blocked by auth, blocked by visibility)
      const missing1 = await fetch(`${localUrl}/api/public/portfolio-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'secret-draft', question: 'What projects are built?' }),
      });
      expect(missing1.status).toBe(404);

      const missing2 = await fetch(`${localUrl}/api/public/portfolio-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'secret-draft', question: 'Tell me about skills?' }),
      });
      expect(missing2.status).toBe(404);

      // Hit 3 on same IP + slug triggers 429 rate limit
      const limited = await fetch(`${localUrl}/api/public/portfolio-chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'secret-draft', question: 'One more question' }),
      });
      expect(limited.status).toBe(429);
      expect(limited.headers.get('retry-after')).toBeTruthy();
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  it('enforces auth on /api/ai/resume-import, serves /api/media safely, deduplicates analytics, and validates /api/public/inquiry', async () => {
    const writtenPaths: string[] = [];
    const pngBytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const app = await createApp({
      enableVite: false,
      analyticsRateLimitMax: 20,
      inquiryRateLimitMax: 2,
      publicPortfolioLoader: async (slug) => {
        if (slug === 'live-creator') {
          return {
            portfolio: { ...makeTestPortfolio(), ownerId: 'owner-1', slug: 'live-creator', published: true },
            isTailored: false,
          };
        }
        return null;
      },
      publicEventWriter: async (docPath) => {
        writtenPaths.push(docPath);
        return true;
      },
      publicMediaLoader: async (ownerId, assetId) => {
        if (ownerId === 'owner-1' && assetId === 'avatar-1') {
          return { mimeType: 'image/png', buffer: pngBytes };
        }
        return null;
      },
    });

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    const localUrl = `http://127.0.0.1:${addr.port}`;

    try {
      const resumeUnauth = await fetch(`${localUrl}/api/ai/resume-import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resumeText: 'Long enough sample resume text for validation check 1234567890' }),
      });
      expect(resumeUnauth.status).toBe(401);

      const mediaOk = await fetch(`${localUrl}/api/media/owner-1/avatar-1`);
      expect(mediaOk.status).toBe(200);
      expect(mediaOk.headers.get('content-type')).toContain('image/png');
      expect(mediaOk.headers.get('x-content-type-options')).toBe('nosniff');

      const mediaMissing = await fetch(`${localUrl}/api/media/owner-1/missing`);
      expect(mediaMissing.status).toBe(404);

      // First portfolio_view records cleanly; immediate second view deduplicates without adding write
      const view1 = await fetch(`${localUrl}/api/public/analytics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'live-creator', eventType: 'portfolio_view' }),
      });
      expect(view1.status).toBe(201);

      const view2 = await fetch(`${localUrl}/api/public/analytics`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: 'live-creator', eventType: 'portfolio_view' }),
      });
      expect(view2.status).toBe(200);
      expect((await view2.json()) as { deduplicated: boolean }).toMatchObject({ deduplicated: true });

      // Honeypot bot submission is silently accepted without writing to Firestore
      const writesBeforeBot = writtenPaths.length;
      const botRes = await fetch(`${localUrl}/api/public/inquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'live-creator',
          senderName: 'Bot',
          senderEmail: 'bot@example.com',
          message: 'Buy crypto now',
          website: 'http://spam.example.com',
        }),
      });
      expect(botRes.status).toBe(201);
      expect(writtenPaths.length).toBe(writesBeforeBot);

      // Invalid email rejects 400
      const badInquiry = await fetch(`${localUrl}/api/public/inquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'live-creator',
          senderName: 'Client',
          senderEmail: 'not-an-email',
          message: 'Looking to hire for a React sprint.',
        }),
      });
      expect(badInquiry.status).toBe(400);

      // Valid inquiries hit rate limit on 3rd try
      const inq1 = await fetch(`${localUrl}/api/public/inquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'live-creator',
          senderName: 'Meera',
          senderEmail: 'meera@client.co',
          message: 'Interested in a 3-week design system sprint.',
        }),
      });
      expect(inq1.status).toBe(201);
      expect(writtenPaths.some((p) => p.includes('portfolios/owner-1/inquiries/'))).toBe(true);

      const inq2 = await fetch(`${localUrl}/api/public/inquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'live-creator',
          senderName: 'Meera',
          senderEmail: 'meera@client.co',
          message: 'Follow-up details for our product sprint.',
        }),
      });
      expect(inq2.status).toBe(201);

      const inq3 = await fetch(`${localUrl}/api/public/inquiry`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          slug: 'live-creator',
          senderName: 'Meera',
          senderEmail: 'meera@client.co',
          message: 'Third inquiry should be rate-limited cleanly.',
        }),
      });
      expect(inq3.status).toBe(429);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });
});

describe('Innovation 3 — Dynamic Portfolio Health Score (100-pt Rubric)', () => {
  it('computes exact category sums up to 100 and improves deterministically when evidence is added', () => {
    const emptyDraft: PortfolioData = {
      id: 'empty',
      ownerId: 'u-1',
      slug: 'empty-user',
      published: false,
      publishedAt: null,
      updatedAt: '2026-01-01T00:00:00Z',
      template: 'editorial',
      accent: 'cobalt',
      profile: {
        fullName: 'Sam',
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
        email: '',
        website: '',
        github: '',
        linkedin: '',
        dribbble: '',
        twitter: '',
        bookingUrl: '',
        ctaLabel: '',
      },
    };

    const lowReport = computePortfolioHealthScore(emptyDraft);
    expect(lowReport.totalScore).toBeLessThan(15);
    expect(lowReport.gradeLabel).toBe('Starter Draft');
    expect(lowReport.categories.reduce((acc, c) => acc + c.maxScore, 0)).toBe(100);
    expect(lowReport.suggestions.length).toBeGreaterThan(0);

    const richPortfolio = makeTestPortfolio();
    const richReport = computePortfolioHealthScore(richPortfolio);
    expect(richReport.totalScore).toBeGreaterThan(lowReport.totalScore);
    expect(richReport.categories.find((c) => c.key === 'profile')?.score).toBeLessThanOrEqual(20);
    expect(richReport.categories.find((c) => c.key === 'projectEvidence')?.score).toBeLessThanOrEqual(30);
    expect(richReport.categories.find((c) => c.key === 'skillMapping')?.score).toBeLessThanOrEqual(25);
    expect(richReport.categories.find((c) => c.key === 'contact')?.score).toBeLessThanOrEqual(10);
    expect(richReport.categories.find((c) => c.key === 'projectDescriptions')?.score).toBeLessThanOrEqual(15);
  });
});

describe('Innovation 4 — Opportunity-Adaptive Matching & Explicit Mock Extraction', () => {
  it('calculates matchPercentage strictly from evidence-backed skills divided by total required skills', () => {
    const portfolio = makeTestPortfolio();
    // Portfolio has: TypeScript (repo_checked), React (evidence_attached), Figma (declared_only)
    const analysis = computeDeterministicOpportunityMatch(portfolio, {
      opportunityTitle: 'Product Frontend Role',
      requirementText: 'Need TypeScript, React, Figma, and PostgreSQL',
      extractedSkills: [
        { name: 'TypeScript', category: 'Engineering', importance: 'must_have', matchedPortfolioSkillId: 'sk-ts' },
        { name: 'React', category: 'Engineering', importance: 'must_have', matchedPortfolioSkillId: 'sk-react' },
        { name: 'Figma', category: 'Design', importance: 'must_have', matchedPortfolioSkillId: 'sk-figma' },
        { name: 'PostgreSQL', category: 'Data', importance: 'nice_to_have' },
      ],
    });

    // Only TypeScript + React have project evidence => 2 / 4 = 50% (Figma is declared_only and excluded from verified percentage)
    expect(analysis.totalRequiredSkills).toBe(4);
    expect(analysis.evidenceBackedCount).toBe(2);
    expect(analysis.declaredOnlyCount).toBe(1);
    expect(analysis.missingCount).toBe(1);
    expect(analysis.matchPercentage).toBe(50);
    expect(analysis.relevantProjects.length).toBeGreaterThan(0);
    expect(analysis.relevantProjects[0].project.id).toBe('prj-1');
    expect(analysis.recommendations.some((r) => r.includes('Figma'))).toBe(true);
  });

  it('provides an explicitly marked offline keyword extraction fallback', () => {
    const portfolio = makeTestPortfolio();
    const mock = buildExplicitMockOpportunityExtraction(
      {
        opportunityTitle: 'React Engineer',
        requirementText: 'Seeking React and TypeScript engineer with Docker knowledge.',
      },
      portfolio,
    );
    expect(mock.isMock).toBe(true);
    expect(mock.extractedSkills.some((s) => s.name === 'React')).toBe(true);
    expect(mock.extractedSkills.some((s) => s.name === 'TypeScript')).toBe(true);
  });
});

describe('Innovation 5 — Client Engagement Analytics & Zero-Fake-Data Guarantee', () => {
  it('returns exact zeros when no events exist and aggregates real clicks cleanly', () => {
    const empty = computeAnalyticsSummary([], 14);
    expect(empty.totalViews).toBe(0);
    expect(empty.totalProjectClicks).toBe(0);
    expect(empty.totalGithubClicks).toBe(0);
    expect(empty.totalContactClicks).toBe(0);
    expect(empty.dailySeries).toHaveLength(14);
    expect(empty.topProjects).toEqual([]);

    const todayKey = formatUtcDateKey(new Date('2026-12-08T12:00:00Z'));
    const events: AnalyticsEventRecord[] = [
      {
        id: '1',
        portfolioOwnerId: 'u-1',
        portfolioSlug: 'ananya',
        tailoredId: '',
        eventType: 'portfolio_view',
        dateKey: todayKey,
        targetId: 'ananya',
        targetLabel: 'Ananya',
        isTailored: false,
        createdAt: '2026-12-08T10:00:00Z',
      },
      {
        id: '2',
        portfolioOwnerId: 'u-1',
        portfolioSlug: 'ananya',
        tailoredId: '',
        eventType: 'project_click',
        dateKey: todayKey,
        targetId: 'prj-1',
        targetLabel: 'ClearLedger',
        isTailored: false,
        createdAt: '2026-12-08T10:01:00Z',
      },
      {
        id: '3',
        portfolioOwnerId: 'u-1',
        portfolioSlug: 'ananya',
        tailoredId: '',
        eventType: 'github_click',
        dateKey: todayKey,
        targetId: 'prj-1',
        targetLabel: 'ClearLedger Repo',
        isTailored: false,
        createdAt: '2026-12-08T10:02:00Z',
      },
      {
        id: '4',
        portfolioOwnerId: 'u-1',
        portfolioSlug: 'ananya',
        tailoredId: '',
        eventType: 'contact_click',
        dateKey: todayKey,
        targetId: 'email',
        targetLabel: 'ananya@example.com',
        isTailored: false,
        createdAt: '2026-12-08T10:03:00Z',
      },
    ];

    const summary = computeAnalyticsSummary(events, 14, new Date('2026-12-08T12:00:00Z'));
    expect(summary.totalViews).toBe(1);
    expect(summary.totalProjectClicks).toBe(1);
    expect(summary.totalGithubClicks).toBe(1);
    expect(summary.totalContactClicks).toBe(1);
    expect(summary.totalInteractions).toBe(3);
    expect(summary.topProjects).toEqual([{ targetId: 'prj-1', title: 'ClearLedger', clicks: 1 }]);
    expect(summary.dailySeries[summary.dailySeries.length - 1].total).toBe(4);

    // Date range & event type filters + CSV formula injection defense
    const filtered = filterAnalyticsEvents(events, {
      range: '7d',
      eventType: 'project_click',
      nowDate: new Date('2026-12-08T12:00:00Z'),
    });
    expect(filtered).toHaveLength(1);

    const csv = formatAnalyticsEventsToCsv([
      {
        ...events[0],
        targetLabel: '=CMD("calc")',
      },
    ]);
    expect(csv).toContain(`"'=CMD(""calc"")"`);
  });
});

describe('Innovation 6 — Rate Limiter, Public Snapshot REST Gate & Offline Chatbot Fallback', () => {
  it('enforces sliding window rate limiting and calculates retryAfterSeconds', () => {
    const limiter = new SlidingWindowRateLimiter({ windowMs: 10_000, maxRequests: 2 });
    const t0 = 100_000;
    expect(limiter.check('1.2.3.4:demo', t0).allowed).toBe(true);
    expect(limiter.check('1.2.3.4:demo', t0 + 1000).allowed).toBe(true);
    const blocked = limiter.check('1.2.3.4:demo', t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBe(8);
    expect(limiter.check('1.2.3.4:demo', t0 + 11_000).allowed).toBe(true);
  });

  it('loads frozen /publishedPortfolios snapshots over REST API and rejects unapproved/unpublished snapshots', async () => {
    const cfg = {
      projectId: 'demo-proj',
      firestoreDatabaseId: '(default)',
      apiKey: 'fake-key',
    };

    const unapprovedResult = await fetchPublishedPortfolioForServer('tailored-unapproved', {
      config: cfg,
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes('/documents/publishedPortfolios/tailored-unapproved')) {
          return new Response(
            JSON.stringify({
              name: 'projects/demo-proj/databases/(default)/documents/publishedPortfolios/tailored-unapproved',
              fields: {
                ownerId: { stringValue: 'u-1' },
                portfolioId: { stringValue: 'tailored-1' },
                targetType: { stringValue: 'tailored' },
                slug: { stringValue: 'tailored-unapproved' },
                published: { booleanValue: true },
                approved: { booleanValue: false },
                fullName: { stringValue: 'Alex' },
                template: { stringValue: 'editorial' },
                accent: { stringValue: 'cobalt' },
              },
            }),
            { status: 200 },
          );
        }
        return new Response(null, { status: 404 });
      },
    });
    expect(unapprovedResult).toBeNull();

    const approvedResult = await fetchPublishedPortfolioForServer('tailored-live', {
      config: cfg,
      fetchImpl: async (input) => {
        const url = String(input);
        if (url.includes('/documents/publishedPortfolios/tailored-live')) {
          return new Response(
            JSON.stringify({
              name: 'projects/demo-proj/databases/(default)/documents/publishedPortfolios/tailored-live',
              fields: {
                ownerId: { stringValue: 'u-1' },
                portfolioId: { stringValue: 'tailored-2' },
                targetType: { stringValue: 'tailored' },
                slug: { stringValue: 'tailored-live' },
                published: { booleanValue: true },
                approved: { booleanValue: true },
                opportunityTitle: { stringValue: 'Fintech Sprint' },
                fullName: { stringValue: 'Ananya Verma' },
                headline: { stringValue: 'Product Engineer' },
                template: { stringValue: 'terminal' },
                accent: { stringValue: 'cobalt' },
                skills: { arrayValue: { values: [] } },
                projects: { arrayValue: { values: [] } },
                testimonials: { arrayValue: { values: [] } },
                githubEvidence: { arrayValue: { values: [] } },
              },
            }),
            { status: 200 },
          );
        }
        return new Response(null, { status: 404 });
      },
    });
    expect(approvedResult).not.toBeNull();
    expect(approvedResult?.isTailored).toBe(true);
    expect(approvedResult?.opportunityTitle).toBe('Fintech Sprint');
    expect(approvedResult?.portfolio.profile.fullName).toBe('Ananya Verma');
    expect(approvedResult?.portfolio.template).toBe('terminal');
  });

  it('builds grounded explicit offline mock replies referencing only published portfolio facts', () => {
    const portfolio = makeTestPortfolio();
    const reply = buildExplicitMockRepresentativeReply(portfolio, 'What projects have you built?');
    expect(reply.isMock).toBe(true);
    expect(reply.reply).toContain('Ledger Flow');
  });
});
