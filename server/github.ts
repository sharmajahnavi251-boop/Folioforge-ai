export interface ParsedGithubRepo {
  owner: string;
  repo: string;
  fullName: string;
  canonicalUrl: string;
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

export interface GithubAnalysisResult {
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
}

export type GithubAuthMode = 'authenticated' | 'unauthenticated';

export interface GithubAnalysisMeta {
  cached: boolean;
  authMode: GithubAuthMode;
  rateLimitRemaining: number | null;
  rateLimitResetAt: string | null;
}

export interface GithubAnalysisOutcome {
  analysis: GithubAnalysisResult;
  meta: GithubAnalysisMeta;
}

export interface GithubAnalyzeOptions {
  refresh?: boolean;
  disableCache?: boolean;
  enableCache?: boolean;
}

export class GithubApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const GITHUB_OWNER_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/;
const GITHUB_REPO_REGEX = /^[A-Za-z0-9_.-]{1,100}$/;
const GITHUB_CACHE_TTL_MS = 10 * 60 * 1000;
const GITHUB_STALE_CACHE_TTL_MS = 60 * 60 * 1000;
const MAX_CACHE_ENTRIES = 200;

interface CachedGithubEntry {
  analysis: GithubAnalysisResult;
  meta: Omit<GithubAnalysisMeta, 'cached'>;
  cachedAt: number;
}

const githubCache = new Map<string, CachedGithubEntry>();
const inFlightRequests = new Map<string, Promise<GithubAnalysisOutcome>>();

export function clearGithubAnalysisCache(): void {
  githubCache.clear();
  inFlightRequests.clear();
}

export function resolveGithubToken(): string | null {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token || token === 'MY_GITHUB_TOKEN' || token === 'YOUR_GITHUB_TOKEN') {
    return null;
  }
  return token;
}

export function getGithubAuthMode(): GithubAuthMode {
  return resolveGithubToken() ? 'authenticated' : 'unauthenticated';
}

export function parseGithubRepoUrl(rawInput: string): ParsedGithubRepo {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw new GithubApiError(
      'Please paste a public GitHub repository URL (e.g., https://github.com/owner/repo).',
      400,
      'INVALID_URL',
    );
  }

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (candidate.startsWith('github.com/') || candidate.startsWith('www.github.com/')) {
      candidate = `https://${candidate}`;
    } else {
      throw new GithubApiError(
        'Enter a full public GitHub repository URL starting with https://github.com/',
        400,
        'INVALID_URL',
      );
    }
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new GithubApiError('The GitHub repository URL format is invalid.', 400, 'INVALID_URL');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new GithubApiError('Only HTTPS GitHub repository URLs are supported.', 400, 'INVALID_URL');
  }

  const host = parsed.hostname.toLowerCase();
  if (host !== 'github.com' && host !== 'www.github.com') {
    throw new GithubApiError(
      'Only public github.com repository URLs are supported for repository analysis.',
      400,
      'INVALID_HOST',
    );
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length < 2) {
    throw new GithubApiError(
      'Please include both owner and repository name (e.g., https://github.com/owner/repo).',
      400,
      'INVALID_URL',
    );
  }

  const owner = segments[0];
  const repo = segments[1].replace(/\.git$/i, '');

  if (
    !GITHUB_OWNER_REGEX.test(owner) ||
    !GITHUB_REPO_REGEX.test(repo) ||
    repo === '.' ||
    repo === '..'
  ) {
    throw new GithubApiError(
      'Invalid GitHub owner or repository name in URL.',
      400,
      'INVALID_URL',
    );
  }

  return {
    owner,
    repo,
    fullName: `${owner}/${repo}`,
    canonicalUrl: `https://github.com/${owner}/${repo}`,
  };
}

function buildGithubHeaders(token: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'FolioForge-AI',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

function parseLastPageFromLinkHeader(linkHeader: string | null): number | null {
  if (!linkHeader) return null;
  const match = /[?&]page=(\d+)>;\s*rel="last"/.exec(linkHeader);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function parseRateLimitHeaders(res: Response): {
  remaining: number | null;
  resetAt: string | null;
} {
  const rawRemaining = res.headers.get('x-ratelimit-remaining');
  const rawReset = res.headers.get('x-ratelimit-reset');
  const remainingNum = rawRemaining !== null ? Number(rawRemaining) : NaN;
  const resetEpoch = rawReset !== null ? Number(rawReset) : NaN;

  return {
    remaining: Number.isFinite(remainingNum) ? remainingNum : null,
    resetAt:
      Number.isFinite(resetEpoch) && resetEpoch > 0
        ? new Date(resetEpoch * 1000).toISOString()
        : null,
  };
}

function isRateLimitStatus(res: Response): boolean {
  if (res.status === 429) return true;
  if (res.status === 403) {
    const remaining = res.headers.get('x-ratelimit-remaining');
    const retryAfter = res.headers.get('retry-after');
    return remaining === '0' || retryAfter !== null;
  }
  return false;
}

function mapRateLimitError(res: Response, authMode: GithubAuthMode): GithubApiError {
  const { resetAt } = parseRateLimitHeaders(res);
  const resetHint = resetAt ? ` Reset expected at ${resetAt.slice(11, 16)} UTC.` : '';
  if (authMode === 'unauthenticated') {
    return new GithubApiError(
      `GitHub unauthenticated REST API rate limit reached (60 requests/hour).${resetHint} Wait until the limit resets or optionally set a server GITHUB_TOKEN for 5,000 requests/hour.`,
      429,
      'RATE_LIMITED',
    );
  }
  return new GithubApiError(
    `GitHub API rate limit reached.${resetHint} Please try again shortly.`,
    429,
    'RATE_LIMITED',
  );
}

function writeCache(key: string, entry: CachedGithubEntry): void {
  if (githubCache.size >= MAX_CACHE_ENTRIES && !githubCache.has(key)) {
    const oldestKey = githubCache.keys().next().value;
    if (oldestKey) githubCache.delete(oldestKey);
  }
  githubCache.set(key, entry);
}

async function executeGithubFetch(
  parsed: ParsedGithubRepo,
  fetchImpl: typeof fetch,
): Promise<GithubAnalysisOutcome> {
  let token = resolveGithubToken();
  let authMode: GithubAuthMode = token ? 'authenticated' : 'unauthenticated';
  let headers = buildGithubHeaders(token);
  const base = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;

  const fetchWithTimeout = async (url: string, hdrs: Record<string, string>): Promise<Response> => {
    try {
      return await fetchImpl(url, {
        headers: hdrs,
        signal: AbortSignal.timeout(10000),
      });
    } catch (err) {
      throw new GithubApiError(
        err instanceof Error && err.name === 'TimeoutError'
          ? 'Timed out while contacting GitHub API. Please retry.'
          : 'Network error while reaching GitHub API. Please try again.',
        504,
        'NETWORK_ERROR',
      );
    }
  };

  let repoRes = await fetchWithTimeout(base, headers);

  // If an invalid/expired optional GITHUB_TOKEN fails with 401, retry unauthenticated for public repos
  if (repoRes.status === 401 && token) {
    console.warn(
      'Configured GITHUB_TOKEN returned 401; retrying public repository analysis without authentication.',
    );
    token = null;
    authMode = 'unauthenticated';
    headers = buildGithubHeaders(null);
    repoRes = await fetchWithTimeout(base, headers);
  }

  if (repoRes.status === 404) {
    throw new GithubApiError(
      `Repository "${parsed.fullName}" was not found or is private. Public repository analysis only accesses public repositories.`,
      404,
      'REPO_NOT_FOUND',
    );
  }

  if (isRateLimitStatus(repoRes)) {
    throw mapRateLimitError(repoRes, authMode);
  }

  if (repoRes.status === 403) {
    throw new GithubApiError(
      `GitHub denied access to "${parsed.fullName}" (HTTP 403).`,
      403,
      'GITHUB_FORBIDDEN',
    );
  }

  if (!repoRes.ok) {
    throw new GithubApiError(
      `GitHub API returned status ${repoRes.status} for ${parsed.fullName}.`,
      502,
      'GITHUB_UPSTREAM_ERROR',
    );
  }

  const repoJson = (await repoRes.json()) as Record<string, unknown>;
  if (repoJson.private === true) {
    throw new GithubApiError(
      'Only public GitHub repositories can be analyzed.',
      403,
      'PRIVATE_REPO',
    );
  }

  let latestRateLimit = parseRateLimitHeaders(repoRes);

  const [langOutcome, commitsOutcome, contributorsOutcome, readmeOutcome] =
    await Promise.allSettled([
      fetchImpl(`${base}/languages`, { headers, signal: AbortSignal.timeout(10000) }),
      fetchImpl(`${base}/commits?per_page=100`, { headers, signal: AbortSignal.timeout(10000) }),
      fetchImpl(`${base}/contributors?per_page=8`, { headers, signal: AbortSignal.timeout(10000) }),
      fetchImpl(`${base}/readme`, { headers, signal: AbortSignal.timeout(10000) }),
    ]);

  for (const outcome of [langOutcome, commitsOutcome, contributorsOutcome]) {
    if (outcome.status === 'fulfilled') {
      if (isRateLimitStatus(outcome.value)) {
        throw mapRateLimitError(outcome.value, authMode);
      }
      const subLimit = parseRateLimitHeaders(outcome.value);
      if (subLimit.remaining !== null) {
        latestRateLimit = subLimit;
      }
    }
  }

  // Languages distribution
  let languages: GithubLanguageBreakdown[] = [];
  if (langOutcome.status === 'fulfilled' && langOutcome.value.ok) {
    const langObj = (await langOutcome.value.json()) as Record<string, unknown>;
    const entries = Object.entries(langObj)
      .filter(([, val]) => typeof val === 'number' && val > 0)
      .map(([name, val]) => ({ name: name.slice(0, 60), bytes: Number(val) }));
    const totalBytes = entries.reduce((sum, item) => sum + item.bytes, 0);
    if (totalBytes > 0) {
      languages = entries
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 12)
        .map((item) => ({
          name: item.name,
          bytes: item.bytes,
          percentage: Math.round((item.bytes / totalBytes) * 1000) / 10,
        }));
    }
  }

  // Commits activity + total commits
  let recentCommitCount = 0;
  let totalCommits = 0;
  if (commitsOutcome.status === 'fulfilled') {
    const cRes = commitsOutcome.value;
    if (cRes.ok) {
      const commitsJson = (await cRes.json()) as Array<{
        commit?: { author?: { date?: string }; committer?: { date?: string } };
      }>;
      const ninetyDaysAgo = Date.now() - 90 * 24 * 60 * 60 * 1000;
      if (Array.isArray(commitsJson)) {
        recentCommitCount = commitsJson.filter((c) => {
          const dt = c?.commit?.author?.date || c?.commit?.committer?.date;
          if (!dt) return false;
          const ms = Date.parse(dt);
          return Number.isFinite(ms) && ms >= ninetyDaysAgo;
        }).length;

        const lastPage = parseLastPageFromLinkHeader(cRes.headers.get('link'));
        if (!lastPage) {
          totalCommits = commitsJson.length;
        } else {
          try {
            const countRes = await fetchImpl(`${base}/commits?per_page=1`, {
              headers,
              signal: AbortSignal.timeout(8000),
            });
            const subLimit = parseRateLimitHeaders(countRes);
            if (subLimit.remaining !== null) latestRateLimit = subLimit;
            const exactTotal = parseLastPageFromLinkHeader(countRes.headers.get('link'));
            totalCommits = exactTotal ?? lastPage * 100;
          } catch {
            totalCommits = lastPage * 100;
          }
        }
      }
    } else if (cRes.status === 409) {
      // Empty Git repository
      recentCommitCount = 0;
      totalCommits = 0;
    }
  }

  // Contributors
  let topContributors: GithubContributorSummary[] = [];
  let contributorCount = 0;
  if (contributorsOutcome.status === 'fulfilled' && contributorsOutcome.value.ok) {
    const contribRes = contributorsOutcome.value;
    const contribJson = (await contribRes.json()) as Array<Record<string, unknown>>;
    if (Array.isArray(contribJson)) {
      topContributors = contribJson
        .filter((c) => typeof c.login === 'string')
        .slice(0, 8)
        .map((c) => ({
          login: String(c.login).slice(0, 80),
          avatarUrl: typeof c.avatar_url === 'string' ? c.avatar_url.slice(0, 500) : '',
          contributions: typeof c.contributions === 'number' ? c.contributions : 0,
          htmlUrl: typeof c.html_url === 'string' ? c.html_url.slice(0, 500) : '',
        }));

      const lastPage = parseLastPageFromLinkHeader(contribRes.headers.get('link'));
      if (!lastPage) {
        contributorCount = contribJson.length;
      } else {
        try {
          const countRes = await fetchImpl(`${base}/contributors?per_page=1`, {
            headers,
            signal: AbortSignal.timeout(8000),
          });
          const subLimit = parseRateLimitHeaders(countRes);
          if (subLimit.remaining !== null) latestRateLimit = subLimit;
          const exactCount = parseLastPageFromLinkHeader(countRes.headers.get('link'));
          contributorCount = exactCount ?? Math.max(topContributors.length, lastPage * 8);
        } catch {
          contributorCount = Math.max(topContributors.length, lastPage * 8);
        }
      }
    }
  }

  // README availability
  const hasReadme = readmeOutcome.status === 'fulfilled' && readmeOutcome.value.ok;

  const licenseObj =
    repoJson.license && typeof repoJson.license === 'object'
      ? (repoJson.license as Record<string, unknown>)
      : null;

  const topics = Array.isArray(repoJson.topics)
    ? repoJson.topics
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 15)
    : [];

  const analysis: GithubAnalysisResult = {
    repoFullName: String(repoJson.full_name || parsed.fullName).slice(0, 140),
    repoUrl: String(repoJson.html_url || parsed.canonicalUrl).slice(0, 500),
    description:
      typeof repoJson.description === 'string' ? repoJson.description.trim().slice(0, 500) : '',
    defaultBranch:
      typeof repoJson.default_branch === 'string' ? repoJson.default_branch.slice(0, 60) : 'main',
    licenseName:
      licenseObj && typeof licenseObj.spdx_id === 'string' && licenseObj.spdx_id !== 'NOASSERTION'
        ? licenseObj.spdx_id.slice(0, 60)
        : '',
    stars: typeof repoJson.stargazers_count === 'number' ? repoJson.stargazers_count : 0,
    forks: typeof repoJson.forks_count === 'number' ? repoJson.forks_count : 0,
    openIssues: typeof repoJson.open_issues_count === 'number' ? repoJson.open_issues_count : 0,
    recentCommitCount,
    totalCommits,
    contributorCount,
    hasReadme,
    lastUpdatedAt: String(repoJson.pushed_at || repoJson.updated_at || '').slice(0, 64),
    fetchedAt: new Date().toISOString(),
    languages,
    topics,
    topContributors,
  };

  return {
    analysis,
    meta: {
      cached: false,
      authMode,
      rateLimitRemaining: latestRateLimit.remaining,
      rateLimitResetAt: latestRateLimit.resetAt,
    },
  };
}

export async function analyzeGithubRepositoryWithMeta(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
  options: GithubAnalyzeOptions = {},
): Promise<GithubAnalysisOutcome> {
  const parsed = parseGithubRepoUrl(rawUrl);
  const useCache = !options.disableCache && (fetchImpl === fetch || options.enableCache === true);
  const cacheKey = `${parsed.fullName.toLowerCase()}::${getGithubAuthMode()}`;
  const now = Date.now();

  if (useCache && !options.refresh) {
    const cached = githubCache.get(cacheKey);
    if (cached && now - cached.cachedAt < GITHUB_CACHE_TTL_MS) {
      return {
        analysis: cached.analysis,
        meta: {
          ...cached.meta,
          cached: true,
        },
      };
    }
  }

  const inflightKey = `${cacheKey}::${options.refresh ? 'refresh' : 'std'}`;
  if (useCache) {
    const existingFlight = inFlightRequests.get(inflightKey);
    if (existingFlight) {
      return existingFlight;
    }
  }

  const runPromise = (async (): Promise<GithubAnalysisOutcome> => {
    try {
      const outcome = await executeGithubFetch(parsed, fetchImpl);
      if (useCache) {
        const { cached: _ignored, ...metaWithoutCached } = outcome.meta;
        writeCache(cacheKey, {
          analysis: outcome.analysis,
          meta: metaWithoutCached,
          cachedAt: Date.now(),
        });
      }
      return outcome;
    } catch (err) {
      if (
        useCache &&
        !options.refresh &&
        err instanceof GithubApiError &&
        err.code === 'RATE_LIMITED'
      ) {
        const stale = githubCache.get(cacheKey);
        if (stale && Date.now() - stale.cachedAt < GITHUB_STALE_CACHE_TTL_MS) {
          return {
            analysis: stale.analysis,
            meta: {
              ...stale.meta,
              cached: true,
            },
          };
        }
      }
      throw err;
    } finally {
      if (useCache) {
        inFlightRequests.delete(inflightKey);
      }
    }
  })();

  if (useCache) {
    inFlightRequests.set(inflightKey, runPromise);
  }

  return runPromise;
}

export async function analyzeGithubRepositoryOnServer(
  rawUrl: string,
  fetchImpl: typeof fetch = fetch,
  options: GithubAnalyzeOptions = {},
): Promise<GithubAnalysisResult> {
  const { analysis } = await analyzeGithubRepositoryWithMeta(rawUrl, fetchImpl, options);
  return analysis;
}
