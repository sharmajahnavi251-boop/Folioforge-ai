import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  Check,
  ExternalLink,
  FileText,
  FolderKanban,
  GitBranch,
  GitCommit,
  GitFork,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import {
  GithubServiceError,
  analyzeGithubRepositoryDetailed,
  type GithubRepoApiPayload,
} from '../lib/api';
import {
  computeGithubOwnershipAssessment,
  computePortfolioEvidenceOverview,
  sanitizeExternalUrl,
  type GitHubRepoEvidence,
  type PortfolioData,
  type PortfolioProject,
  type PortfolioSkill,
  type PublicUser,
  type SkillEvidenceTier,
} from '../types/portfolio';
import { SafeImage } from './SafeImage';

interface EvidenceLabProps {
  user: PublicUser | null;
  portfolio: PortfolioData;
  onChangePortfolio: (next: PortfolioData) => void;
  onPersistPortfolio?: (next: PortfolioData) => Promise<void>;
  onRequireAuth: (message: string) => void;
  onNavigateToProject: (projectId: string) => void;
  onNavigateToSkills: () => void;
  initialRepoUrl?: string;
}

type TierFilter = 'all' | SkillEvidenceTier;

const LANGUAGE_COLORS = [
  'bg-blue-600',
  'bg-emerald-600',
  'bg-amber-600',
  'bg-rose-600',
  'bg-indigo-600',
  'bg-zinc-600',
];

function formatShortDate(iso: string): string {
  if (!iso) return 'Unknown';
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return iso.slice(0, 10);
  return new Date(parsed).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function tierDisplayLabel(tier: SkillEvidenceTier): string {
  if (tier === 'repo_checked') return 'Repository-checked';
  if (tier === 'evidence_attached') return 'Evidence-attached';
  return 'Declared only';
}

function suggestMatchingSkills(
  repo: GithubRepoApiPayload | GitHubRepoEvidence,
  skills: PortfolioSkill[],
): string[] {
  const tokens = [
    ...repo.languages.map((l) => l.name.toLowerCase()),
    ...repo.topics.map((t) => t.toLowerCase()),
  ];
  return skills
    .filter((skill) => {
      const skillLower = skill.name.toLowerCase();
      return tokens.some((tok) => {
        if (tok.length < 2) return false;
        return skillLower.includes(tok) || tok.includes(skillLower);
      });
    })
    .map((s) => s.id);
}

export function EvidenceLab({
  user,
  portfolio,
  onChangePortfolio,
  onPersistPortfolio,
  onRequireAuth,
  onNavigateToProject,
  onNavigateToSkills,
  initialRepoUrl = '',
}: EvidenceLabProps) {
  const overview = useMemo(() => computePortfolioEvidenceOverview(portfolio), [portfolio]);

  const [tierFilter, setTierFilter] = useState<TierFilter>('all');
  const [selectedSkillId, setSelectedSkillId] = useState<string>(
    portfolio.skills[0]?.id || '',
  );

  // GitHub analyzer state
  const [repoInput, setRepoInput] = useState(initialRepoUrl);
  const [analyzing, setAnalyzing] = useState(false);
  const [refreshingId, setRefreshingId] = useState<string | null>(null);
  const [repoError, setRepoError] = useState<string | null>(null);
  const [repoNotice, setRepoNotice] = useState<string | null>(null);

  // Pending draft selection per GitHub analysis card before confirmation
  const [pendingSkillDrafts, setPendingSkillDrafts] = useState<Record<string, string[]>>({});

  useEffect(() => {
    if (initialRepoUrl) {
      setRepoInput(initialRepoUrl);
    }
  }, [initialRepoUrl]);

  useEffect(() => {
    if (portfolio.skills.length === 0) {
      setSelectedSkillId('');
      return;
    }
    if (!portfolio.skills.some((s) => s.id === selectedSkillId)) {
      setSelectedSkillId(portfolio.skills[0].id);
    }
  }, [portfolio.skills, selectedSkillId]);

  const filteredRecords = useMemo(() => {
    if (tierFilter === 'all') return overview.records;
    return overview.records.filter((r) => r.tier === tierFilter);
  }, [overview.records, tierFilter]);

  const selectedRecord =
    overview.bySkillId.get(selectedSkillId) || overview.records[0] || null;

  const projectGithubUrls = useMemo(() => {
    const seen = new Set<string>();
    return portfolio.projects
      .map((p) => ({
        projectId: p.id,
        title: p.title,
        repoUrl: sanitizeExternalUrl(p.repoUrl),
      }))
      .filter((item) => {
        if (!item.repoUrl || !item.repoUrl.includes('github.com/')) return false;
        const lower = item.repoUrl.toLowerCase();
        if (seen.has(lower)) return false;
        seen.add(lower);
        return true;
      });
  }, [portfolio.projects]);

  const commitPortfolioUpdate = async (next: PortfolioData, persistMessage?: string) => {
    onChangePortfolio(next);
    if (user && onPersistPortfolio) {
      try {
        await onPersistPortfolio(next);
        if (persistMessage) setRepoNotice(persistMessage);
      } catch {
        // Parent displays error banner cleanly if Firestore save fails
      }
    } else if (persistMessage) {
      setRepoNotice(persistMessage);
    }
  };

  const handleAnalyzeRepository = async (targetUrl?: string, existingEvidenceId?: string) => {
    const candidate = (targetUrl ?? repoInput).trim();
    if (!candidate) {
      setRepoError('Enter a public GitHub repository URL (e.g., https://github.com/owner/repo).');
      return;
    }
    if (!user) {
      onRequireAuth('Sign in with Google to analyze public GitHub repositories and save evidence.');
      return;
    }

    setRepoError(null);
    setRepoNotice(null);
    if (existingEvidenceId) {
      setRefreshingId(existingEvidenceId);
    } else {
      setAnalyzing(true);
    }

    try {
      const { evidence: apiResult, meta } = await analyzeGithubRepositoryDetailed(candidate, {
        refresh: Boolean(existingEvidenceId),
      });
      const existingList = portfolio.githubEvidence || [];
      const existingMatch = existingEvidenceId
        ? existingList.find((e) => e.id === existingEvidenceId)
        : existingList.find(
            (e) => e.repoFullName.toLowerCase() === apiResult.repoFullName.toLowerCase(),
          );

      const matchedProject = portfolio.projects.find((p) => {
        const cleanProjRepo = sanitizeExternalUrl(p.repoUrl)
          .replace(/\.git$/i, '')
          .replace(/\/+$/, '')
          .toLowerCase();
        return cleanProjRepo === apiResult.repoUrl.toLowerCase();
      });

      const nextId = existingMatch?.id || `gh-${Date.now()}`;
      const record: GitHubRepoEvidence = {
        id: nextId,
        projectId: existingMatch?.projectId || matchedProject?.id || '',
        matchedSkillIds: existingMatch?.matchedSkillIds || [],
        ...apiResult,
      };

      const nextGithubEvidence = existingMatch
        ? existingList.map((item) => (item.id === existingMatch.id ? record : item))
        : [record, ...existingList];

      const suggested =
        record.matchedSkillIds.length > 0
          ? record.matchedSkillIds
          : suggestMatchingSkills(record, portfolio.skills);

      setPendingSkillDrafts((prev) => ({ ...prev, [nextId]: suggested }));
      setRepoInput('');

      const nextPortfolio: PortfolioData = {
        ...portfolio,
        githubEvidence: nextGithubEvidence,
      };
      const sourceText = meta?.cached
        ? `Loaded cached GitHub metadata for ${record.repoFullName}`
        : `Retrieved live metadata for ${record.repoFullName} via ${meta?.authMode === 'authenticated' ? 'authenticated' : 'unauthenticated'} GitHub REST API`;
      const remainingText =
        typeof meta?.rateLimitRemaining === 'number'
          ? ` (${meta.rateLimitRemaining} API requests remaining).`
          : '.';
      await commitPortfolioUpdate(
        nextPortfolio,
        `${sourceText}${remainingText} Confirm matching portfolio skills below to link this evidence.`,
      );
    } catch (err) {
      if (err instanceof GithubServiceError) {
        setRepoError(err.message);
      } else {
        setRepoError(
          err instanceof Error ? err.message : 'Unable to analyze GitHub repository right now.',
        );
      }
    } finally {
      setAnalyzing(false);
      setRefreshingId(null);
    }
  };

  const getDraftSkillIds = (ev: GitHubRepoEvidence): string[] =>
    pendingSkillDrafts[ev.id] ?? ev.matchedSkillIds ?? [];

  const toggleDraftSkill = (evidenceId: string, skillId: string, fallback: string[]) => {
    setPendingSkillDrafts((prev) => {
      const current = prev[evidenceId] ?? fallback;
      const next = current.includes(skillId)
        ? current.filter((id) => id !== skillId)
        : [...current, skillId];
      return { ...prev, [evidenceId]: next };
    });
  };

  const handleConfirmSkillAssociations = async (ev: GitHubRepoEvidence) => {
    const confirmedSkillIds = Array.from(new Set(getDraftSkillIds(ev)));
    const nextGithubEvidence = (portfolio.githubEvidence || []).map((item) =>
      item.id === ev.id ? { ...item, matchedSkillIds: confirmedSkillIds } : item,
    );

    const nextProjects = ev.projectId
      ? portfolio.projects.map((p) => {
          if (p.id !== ev.projectId) return p;
          const mergedSkills = Array.from(new Set([...(p.skillIds || []), ...confirmedSkillIds]));
          return {
            ...p,
            skillIds: mergedSkills,
            repoUrl: p.repoUrl || ev.repoUrl,
          };
        })
      : portfolio.projects;

    await commitPortfolioUpdate(
      {
        ...portfolio,
        projects: nextProjects,
        githubEvidence: nextGithubEvidence,
      },
      `Saved ${confirmedSkillIds.length} confirmed skill association(s) from ${ev.repoFullName}.`,
    );
  };

  const handleAddTechAsSkillAndLink = async (ev: GitHubRepoEvidence, techName: string) => {
    const cleanName = techName.trim().slice(0, 60);
    if (!cleanName) return;

    const existingSkill = portfolio.skills.find(
      (s) => s.name.toLowerCase() === cleanName.toLowerCase(),
    );

    let skillId = existingSkill?.id;
    let nextSkills = portfolio.skills;

    if (!skillId) {
      skillId = `sk-${Date.now()}-${portfolio.skills.length + 1}`;
      nextSkills = [
        ...portfolio.skills,
        {
          id: skillId,
          name: cleanName,
          category: 'Engineering',
          proficiency: 'Core',
          years: '',
        },
      ];
    }

    const updatedMatched = Array.from(new Set([...(ev.matchedSkillIds || []), skillId]));
    setPendingSkillDrafts((prev) => ({ ...prev, [ev.id]: updatedMatched }));

    const nextGithubEvidence = (portfolio.githubEvidence || []).map((item) =>
      item.id === ev.id ? { ...item, matchedSkillIds: updatedMatched } : item,
    );

    const nextProjects = ev.projectId
      ? portfolio.projects.map((p) =>
          p.id === ev.projectId
            ? { ...p, skillIds: Array.from(new Set([...(p.skillIds || []), skillId!])) }
            : p,
        )
      : portfolio.projects;

    await commitPortfolioUpdate(
      {
        ...portfolio,
        skills: nextSkills,
        projects: nextProjects,
        githubEvidence: nextGithubEvidence,
      },
      `Added "${cleanName}" to your portfolio skills and linked it to ${ev.repoFullName}.`,
    );
  };

  const handleAttachRepoToProject = async (ev: GitHubRepoEvidence, nextProjectId: string) => {
    const nextGithubEvidence = (portfolio.githubEvidence || []).map((item) =>
      item.id === ev.id ? { ...item, projectId: nextProjectId } : item,
    );

    const nextProjects = portfolio.projects.map((p) => {
      if (p.id !== nextProjectId) return p;
      return {
        ...p,
        repoUrl: p.repoUrl || ev.repoUrl,
        skillIds: Array.from(new Set([...(p.skillIds || []), ...(ev.matchedSkillIds || [])])),
      };
    });

    await commitPortfolioUpdate(
      {
        ...portfolio,
        projects: nextProjects,
        githubEvidence: nextGithubEvidence,
      },
      nextProjectId
        ? `Attached ${ev.repoFullName} to selected project.`
        : `Detached ${ev.repoFullName} from project.`,
    );
  };

  const handleDeleteGithubEvidence = async (evId: string) => {
    const nextPortfolio: PortfolioData = {
      ...portfolio,
      githubEvidence: (portfolio.githubEvidence || []).filter((e) => e.id !== evId),
    };
    await commitPortfolioUpdate(nextPortfolio, 'Removed repository analysis record.');
  };

  const handleToggleSkillProjectConnection = async (skillId: string, project: PortfolioProject) => {
    const currentlyLinked = (project.skillIds || []).includes(skillId);
    const nextProjects = portfolio.projects.map((p) => {
      if (p.id !== project.id) return p;
      const nextSkillIds = currentlyLinked
        ? (p.skillIds || []).filter((id) => id !== skillId)
        : [...(p.skillIds || []), skillId];
      return { ...p, skillIds: nextSkillIds };
    });

    await commitPortfolioUpdate({
      ...portfolio,
      projects: nextProjects,
    });
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-zinc-900">
            Evidence Lab & Skill Mapping
          </h2>
          <p className="text-xs text-zinc-500 mt-1 leading-relaxed">
            Map your claimed skills to real projects and public GitHub repository metadata.
            Every relationship persists in Cloud Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={onNavigateToSkills}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 whitespace-nowrap self-start sm:self-auto cursor-pointer"
        >
          Manage Skills List
        </button>
      </div>

      {/* Coverage Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
          <p className="text-xs text-zinc-500">Evidence Coverage</p>
          <p className="mt-1 text-2xl font-semibold text-zinc-900 font-mono-tabular">
            {overview.coveragePercent}%
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500 font-mono-tabular">
            {overview.coveredCount} of {overview.totalSkills} skills backed
          </p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
          <p className="text-xs text-zinc-500">Repo-Checked</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700 font-mono-tabular">
            {overview.repoCheckedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">GitHub API metadata</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
          <p className="text-xs text-zinc-500">Evidence-Attached</p>
          <p className="mt-1 text-2xl font-semibold text-blue-700 font-mono-tabular">
            {overview.evidenceAttachedCount}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">Linked project proof</p>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
          <p className="text-xs text-zinc-500">Missing Evidence</p>
          <p className="mt-1 text-2xl font-semibold text-amber-700 font-mono-tabular">
            {overview.declaredOnlyCount}
          </p>
          <p className="mt-0.5 text-[11px] text-zinc-500">Declared skills unlinked</p>
        </div>
      </div>

      {/* Interactive Skill Evidence Map */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              Interactive Skill Evidence Map
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Click any skill to inspect connected projects, proof artifacts, and repository evidence.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-lg">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'repo_checked', label: 'Repo-Checked' },
                { id: 'evidence_attached', label: 'Evidence' },
                { id: 'declared', label: 'Missing' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTierFilter(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tierFilter === tab.id
                    ? 'bg-white text-zinc-900 shadow-xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {portfolio.skills.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 p-6 text-center space-y-3">
            <p className="text-sm text-zinc-600">
              Add skills in Skills & Stack first to build your Skill Evidence Map.
            </p>
            <button
              type="button"
              onClick={onNavigateToSkills}
              className="px-3.5 py-2 rounded-lg bg-zinc-900 text-white text-xs font-medium cursor-pointer"
            >
              Go to Skills & Stack
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
            {/* Skill Nodes Column */}
            <div className="md:col-span-5 space-y-2">
              <p className="text-[11px] font-medium text-zinc-500">
                Portfolio Skills ({filteredRecords.length})
              </p>
              {filteredRecords.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">
                  No skills match this filter.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {filteredRecords.map((rec) => {
                    const isSelected = selectedRecord?.skill.id === rec.skill.id;
                    return (
                      <button
                        key={rec.skill.id}
                        type="button"
                        onClick={() => setSelectedSkillId(rec.skill.id)}
                        className={`w-full text-left rounded-lg border p-3 transition-colors cursor-pointer ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/70'
                            : 'border-zinc-200 bg-white hover:border-zinc-300'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-900 truncate">
                            {rec.skill.name}
                          </span>
                          <span
                            className={`text-[11px] font-medium shrink-0 ${
                              rec.tier === 'repo_checked'
                                ? 'text-emerald-700'
                                : rec.tier === 'evidence_attached'
                                  ? 'text-blue-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {tierDisplayLabel(rec.tier)}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-zinc-500 tabular-nums">
                          {rec.skill.category} · {rec.connectedProjects.length} connected project
                          {rec.connectedProjects.length === 1 ? '' : 's'}
                          {rec.matchedRepos.length > 0
                            ? ` · ${rec.matchedRepos.length} repo`
                            : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Visual Relationship Connector Spine: Skill -> Project -> GitHub Repo */}
            <div className="hidden md:flex md:col-span-2 flex-col items-center justify-center py-4">
              {selectedRecord ? (
                <div className="w-full flex flex-col items-center gap-2 text-center">
                  <svg
                    viewBox="0 0 140 160"
                    className="w-full h-36"
                    role="img"
                    aria-label="Skill to project and GitHub repository connection diagram"
                  >
                    {/* Left hub: Skill */}
                    <circle cx="12" cy="80" r="5" fill="#2563EB" />
                    {selectedRecord.connectedProjects.length === 0 ? (
                      <line
                        x1="17"
                        y1="80"
                        x2="128"
                        y2="80"
                        stroke="#F59E0B"
                        strokeWidth="2"
                        strokeDasharray="4 4"
                      />
                    ) : (
                      selectedRecord.connectedProjects.slice(0, 5).map((proj, idx, arr) => {
                        const targetY =
                          arr.length === 1
                            ? 80
                            : 24 + (idx * 112) / Math.max(1, arr.length - 1);
                        const hasAnalyzedRepo = (portfolio.githubEvidence || []).some(
                          (ev) =>
                            ev.projectId === proj.id &&
                            (ev.matchedSkillIds || []).includes(selectedRecord.skill.id),
                        );
                        return (
                          <g key={proj.id}>
                            <path
                              d={`M 17 80 C 52 80, 62 ${targetY}, 94 ${targetY}`}
                              fill="none"
                              stroke={hasAnalyzedRepo ? '#059669' : '#2563EB'}
                              strokeWidth="2"
                            />
                            <circle
                              cx="94"
                              cy={targetY}
                              r="4"
                              fill={hasAnalyzedRepo ? '#059669' : '#2563EB'}
                            />
                            {hasAnalyzedRepo && (
                              <>
                                <line
                                  x1="98"
                                  y1={targetY}
                                  x2="126"
                                  y2={targetY}
                                  stroke="#059669"
                                  strokeWidth="2"
                                />
                                <rect
                                  x="126"
                                  y={targetY - 4}
                                  width="8"
                                  height="8"
                                  rx="2"
                                  fill="#059669"
                                />
                              </>
                            )}
                          </g>
                        );
                      })
                    )}
                  </svg>
                  <span className="text-[11px] font-medium text-zinc-500 font-mono-tabular">
                    {selectedRecord.connectedProjects.length} project · {selectedRecord.matchedRepos.length} repo
                  </span>
                </div>
              ) : null}
            </div>

            {/* Connected Projects & Quick-Link Column */}
            <div className="md:col-span-5 space-y-2">
              <p className="text-[11px] font-medium text-zinc-500">
                {selectedRecord
                  ? `Connected Projects for "${selectedRecord.skill.name}"`
                  : 'Portfolio Projects'}
              </p>

              {portfolio.projects.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 border border-dashed border-zinc-200 rounded-lg text-center">
                  No projects created yet.
                </p>
              ) : (
                <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {portfolio.projects.map((proj) => {
                    const isLinked = Boolean(
                      selectedRecord && (proj.skillIds || []).includes(selectedRecord.skill.id),
                    );
                    const linkedRepo = (portfolio.githubEvidence || []).find(
                      (ev) =>
                        ev.projectId === proj.id ||
                        (proj.repoUrl &&
                          sanitizeExternalUrl(proj.repoUrl)
                            .replace(/\.git$/i, '')
                            .replace(/\/+$/, '')
                            .toLowerCase() === ev.repoUrl.toLowerCase()),
                    );

                    return (
                      <div
                        key={proj.id}
                        className={`rounded-lg border p-3 transition-colors ${
                          isLinked
                            ? 'border-blue-600 bg-blue-50/40'
                            : 'border-zinc-200 bg-zinc-50/50'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-900 truncate">
                              {proj.title}
                            </p>
                            <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                              {[
                                sanitizeExternalUrl(proj.liveUrl) ? 'Live Demo' : null,
                                sanitizeExternalUrl(proj.repoUrl) ? 'GitHub URL' : null,
                                sanitizeExternalUrl(proj.coverImage) ? 'Screenshot' : null,
                                linkedRepo ? `Analyzed (${linkedRepo.repoFullName})` : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'No external proof URLs yet'}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onNavigateToProject(proj.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            <span>Edit</span>
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>

                        {selectedRecord && (
                          <div className="mt-2 pt-2 border-t border-zinc-200/70 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleToggleSkillProjectConnection(
                                  selectedRecord.skill.id,
                                  proj,
                                )
                              }
                              className={`text-[11px] font-medium cursor-pointer ${
                                isLinked
                                  ? 'text-red-600 hover:underline'
                                  : 'text-blue-700 hover:underline'
                              }`}
                            >
                              {isLinked
                                ? 'Unlink from this skill'
                                : `+ Link "${selectedRecord.skill.name}"`}
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Selected Skill Detail Drawer */}
        {selectedRecord && (
          <div className="pt-4 border-t border-zinc-200 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-zinc-900">
                  {selectedRecord.skill.name} · {tierDisplayLabel(selectedRecord.tier)}
                </p>
                <p className="text-xs text-zinc-500 mt-0.5">
                  {selectedRecord.tier === 'repo_checked'
                    ? 'Supported by linked project(s) and confirmed public GitHub repository metrics.'
                    : selectedRecord.tier === 'evidence_attached'
                      ? 'Supported by linked portfolio project proof (demo link, repo URL, screenshot, or outcome).'
                      : 'Declared skill only. Connect a project with proof URLs or analyze a GitHub repo to substantiate it.'}
                </p>
              </div>
            </div>

            {selectedRecord.connectedProjects.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {selectedRecord.connectedProjects.map((proj) => (
                  <div
                    key={proj.id}
                    className="rounded-lg border border-zinc-200 bg-zinc-50/70 p-3 flex items-center gap-3"
                  >
                    <div className="w-14 h-10 rounded overflow-hidden border border-zinc-200 shrink-0 bg-white">
                      <SafeImage
                        src={proj.coverImage}
                        alt={proj.title}
                        fallbackLabel={proj.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-zinc-900 truncate">{proj.title}</p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-zinc-600">
                        {sanitizeExternalUrl(proj.liveUrl) && (
                          <a
                            href={sanitizeExternalUrl(proj.liveUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-700 hover:underline inline-flex items-center gap-0.5"
                          >
                            <span>Demo</span>
                            <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                          </a>
                        )}
                        {sanitizeExternalUrl(proj.repoUrl) && (
                          <a
                            href={sanitizeExternalUrl(proj.repoUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-zinc-700 hover:underline inline-flex items-center gap-0.5"
                          >
                            <span>Repo</span>
                            <ExternalLink className="w-2.5 h-2.5" aria-hidden="true" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigateToProject(proj.id)}
                          className="text-zinc-700 hover:text-blue-700 underline cursor-pointer"
                        >
                          Open Editor
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Skills Missing Supporting Evidence */}
      {overview.missingEvidenceSkills.length > 0 && (
        <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
          <div>
            <h3 className="text-xs font-semibold text-amber-950">
              Skills Missing Supporting Evidence ({overview.missingEvidenceSkills.length})
            </h3>
            <p className="text-xs text-amber-800 mt-0.5">
              These skills are declared on your profile without a connected project containing proof.
            </p>
          </div>

          <ul className="divide-y divide-amber-200/70 bg-white rounded-lg border border-amber-200/80">
            {overview.missingEvidenceSkills.map((skill) => (
              <li
                key={skill.id}
                className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="text-xs">
                  <span className="font-semibold text-zinc-900">{skill.name}</span>
                  <span className="text-zinc-500"> · {skill.category} · {skill.proficiency}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setTierFilter('all');
                      setSelectedSkillId(skill.id);
                    }}
                    className="px-2.5 py-1 rounded border border-zinc-300 bg-white hover:bg-zinc-50 text-[11px] font-medium text-zinc-800 cursor-pointer"
                  >
                    Select in Map
                  </button>
                  {portfolio.projects[0] && (
                    <button
                      type="button"
                      onClick={() => onNavigateToProject(portfolio.projects[0].id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-medium cursor-pointer"
                    >
                      <FolderKanban className="w-3 h-3" aria-hidden="true" />
                      <span>Link in Project Editor</span>
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* GitHub Evidence Analysis Section */}
      <section className="rounded-xl border border-zinc-200 bg-white p-5 space-y-5">
        <div>
          <h3 className="text-sm font-semibold text-zinc-900">
            GitHub Repository Evidence Analysis
          </h3>
          <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">
            Inspect any public GitHub repository via the live GitHub REST API, review actual language
            distribution and commit stats, and confirm which portfolio skills it supports.
          </p>
        </div>

        {/* Repository URL Form */}
        <div className="space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="url"
              aria-label="Public GitHub repository URL"
              value={repoInput}
              onChange={(e) => {
                setRepoInput(e.target.value);
                setRepoError(null);
              }}
              placeholder="https://github.com/owner/repository"
              className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
            />
            <button
              type="button"
              disabled={analyzing}
              onClick={() => handleAnalyzeRepository()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 disabled:opacity-60 text-white text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              {analyzing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Analyze Repository</span>
                </>
              )}
            </button>
          </div>

          {projectGithubUrls.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-500">
              <span>From your projects:</span>
              {projectGithubUrls.map((item) => (
                <button
                  key={item.projectId}
                  type="button"
                  onClick={() => {
                    setRepoInput(item.repoUrl);
                    setRepoError(null);
                  }}
                  className="px-2 py-1 rounded border border-zinc-200 bg-zinc-50 hover:border-zinc-300 text-zinc-700 font-medium cursor-pointer truncate max-w-[220px]"
                >
                  {item.title}
                </button>
              ))}
            </div>
          )}
        </div>

        {repoError && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{repoError}</span>
          </div>
        )}

        {repoNotice && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center justify-between gap-2"
          >
            <span>{repoNotice}</span>
            <button
              type="button"
              onClick={() => setRepoNotice(null)}
              className="underline shrink-0 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Analyzed Repository Cards */}
        {(portfolio.githubEvidence || []).length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 p-6 text-center space-y-1.5">
            <p className="text-xs font-medium text-zinc-700">No GitHub repositories analyzed yet</p>
            <p className="text-xs text-zinc-500">
              Paste a public repository URL above (for example, your own project or an open-source
              package you authored) to fetch live language, commit, and contributor data.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {(portfolio.githubEvidence || []).map((ev) => {
              const draftSkills = getDraftSkillIds(ev);
              const hasUnconfirmedChanges =
                JSON.stringify([...draftSkills].sort()) !==
                JSON.stringify([...(ev.matchedSkillIds || [])].sort());
              const existingSkillNames = new Set(
                portfolio.skills.map((s) => s.name.toLowerCase()),
              );
              const unlinkedLanguages = ev.languages.filter(
                (lang) => !existingSkillNames.has(lang.name.toLowerCase()),
              );

              const ownership = computeGithubOwnershipAssessment(ev, portfolio.contact.github);
              const ownershipTone =
                ownership.status === 'handle_matches_owner'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : ownership.status === 'listed_contributor'
                    ? 'border-blue-200 bg-blue-50 text-blue-900'
                    : 'border-amber-200 bg-amber-50 text-amber-900';

              return (
                <article
                  key={ev.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50/40 p-4 sm:p-5 space-y-4"
                >
                  {/* Honest Ownership & Contribution Verification Banner */}
                  <div className={`rounded-lg border px-3 py-2 text-[11px] flex items-start gap-2 ${ownershipTone}`}>
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{ownership.summary}</span>
                  </div>

                  {/* Card Header */}
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <a
                          href={ev.repoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-900 hover:text-blue-700"
                        >
                          <span>{ev.repoFullName}</span>
                          <ExternalLink className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                        </a>
                        {ev.licenseName && (
                          <span className="text-xs text-zinc-500">· {ev.licenseName}</span>
                        )}
                      </div>
                      {ev.description && (
                        <p className="text-xs text-zinc-600 leading-relaxed">{ev.description}</p>
                      )}
                      <p className="text-[11px] text-zinc-500 font-mono-tabular">
                        Branch: {ev.defaultBranch} · Last pushed {formatShortDate(ev.lastUpdatedAt)} ·{' '}
                        {ev.hasReadme ? 'README.md present' : 'No README found'}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={refreshingId === ev.id}
                        onClick={() => handleAnalyzeRepository(ev.repoUrl, ev.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs text-zinc-700 cursor-pointer disabled:opacity-50"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${refreshingId === ev.id ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        <span>Refresh</span>
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove analysis for ${ev.repoFullName}`}
                        onClick={() => handleDeleteGithubEvidence(ev.id)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Quantitative Repo Stats */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-white rounded-lg border border-zinc-200 p-3">
                    <div>
                      <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                        <Star className="w-3 h-3" aria-hidden="true" />
                        <span>Stars</span>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-zinc-900 font-mono-tabular">
                        {ev.stars.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                        <GitFork className="w-3 h-3" aria-hidden="true" />
                        <span>Forks</span>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-zinc-900 font-mono-tabular">
                        {ev.forks.toLocaleString()}
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                        <GitCommit className="w-3 h-3" aria-hidden="true" />
                        <span>Commits</span>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-zinc-900 font-mono-tabular">
                        {ev.totalCommits.toLocaleString()}
                        <span className="text-[11px] font-normal text-zinc-500">
                          {' '}
                          ({ev.recentCommitCount} in 90d)
                        </span>
                      </p>
                    </div>
                    <div>
                      <div className="flex items-center gap-1 text-[11px] text-zinc-500">
                        <Users className="w-3 h-3" aria-hidden="true" />
                        <span>Contributors</span>
                      </div>
                      <p className="mt-0.5 text-sm font-semibold text-zinc-900 font-mono-tabular">
                        {ev.contributorCount.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  {/* Languages Distribution Bar */}
                  {ev.languages.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-zinc-700">Language Distribution</span>
                        <span className="text-[11px] text-zinc-500 flex items-center gap-1">
                          <FileText className="w-3 h-3" aria-hidden="true" />
                          <span>Fetched {formatShortDate(ev.fetchedAt)}</span>
                        </span>
                      </div>

                      <div className="h-2.5 w-full rounded-full overflow-hidden bg-zinc-200 flex">
                        {ev.languages.map((lang, idx) => (
                          <div
                            key={lang.name}
                            style={{ width: `${Math.max(lang.percentage, 1)}%` }}
                            className={LANGUAGE_COLORS[idx % LANGUAGE_COLORS.length]}
                            title={`${lang.name}: ${lang.percentage}%`}
                          />
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-zinc-700 font-mono-tabular">
                        {ev.languages.slice(0, 6).map((lang, idx) => (
                          <span key={lang.name} className="inline-flex items-center gap-1.5">
                            <span
                              className={`w-2 h-2 rounded-xs ${
                                LANGUAGE_COLORS[idx % LANGUAGE_COLORS.length]
                              }`}
                              aria-hidden="true"
                            />
                            <span>{lang.name}</span>
                            <span className="text-zinc-500">{lang.percentage}%</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Top Contributors */}
                  {ev.topContributors.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-zinc-700">Top Contributors</p>
                      <div className="flex flex-wrap gap-2">
                        {ev.topContributors.slice(0, 5).map((contrib) => (
                          <a
                            key={contrib.login}
                            href={contrib.htmlUrl || ev.repoUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-700 hover:border-zinc-300"
                          >
                            {contrib.avatarUrl && (
                              <img
                                src={contrib.avatarUrl}
                                alt={contrib.login}
                                referrerPolicy="no-referrer"
                                className="w-4 h-4 rounded-full object-cover"
                              />
                            )}
                            <span className="font-medium">{contrib.login}</span>
                            <span className="text-[11px] text-zinc-500 font-mono-tabular">
                              {contrib.contributions}
                            </span>
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Project Link + Skill Association Confirmation */}
                  <div className="pt-3 border-t border-zinc-200 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                      <label className="text-xs font-medium text-zinc-700">
                        Attach to Portfolio Project
                      </label>
                      <select
                        value={ev.projectId}
                        onChange={(e) => handleAttachRepoToProject(ev, e.target.value)}
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs text-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      >
                        <option value="">Portfolio-level evidence (not linked to a project)</option>
                        {portfolio.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.title}
                          </option>
                        ))}
                      </select>
                    </div>

                    {portfolio.skills.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-medium text-zinc-700">
                          Associate Existing Portfolio Skills (Confirmation Required)
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {portfolio.skills.map((skill) => {
                            const selected = draftSkills.includes(skill.id);
                            return (
                              <button
                                key={skill.id}
                                type="button"
                                onClick={() =>
                                  toggleDraftSkill(ev.id, skill.id, ev.matchedSkillIds || [])
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                                  selected
                                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800 font-medium'
                                    : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                                }`}
                              >
                                {selected && <Check className="w-3 h-3" aria-hidden="true" />}
                                <span>{skill.name}</span>
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="text-[11px] text-zinc-500">
                            {ev.matchedSkillIds.length} skill(s) currently confirmed with this repo
                          </span>
                          <button
                            type="button"
                            onClick={() => handleConfirmSkillAssociations(ev)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                              hasUnconfirmedChanges
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>
                              {hasUnconfirmedChanges
                                ? 'Confirm Skill Associations'
                                : 'Update Confirmed Links'}
                            </span>
                          </button>
                        </div>
                      </div>
                    )}

                    {unlinkedLanguages.length > 0 && (
                      <div className="pt-2 border-t border-zinc-200/70 space-y-1.5">
                        <p className="text-[11px] text-zinc-500">
                          Detected languages not yet in your portfolio skills:
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {unlinkedLanguages.slice(0, 5).map((lang) => (
                            <button
                              key={lang.name}
                              type="button"
                              onClick={() => handleAddTechAsSkillAndLink(ev, lang.name)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 bg-white hover:border-blue-400 text-xs text-zinc-700 cursor-pointer"
                            >
                              <Plus className="w-3 h-3 text-blue-600" aria-hidden="true" />
                              <span>Add {lang.name} & Link</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
