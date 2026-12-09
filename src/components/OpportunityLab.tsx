import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  GitBranch,
  Loader2,
  QrCode,
  ShieldCheck,
  Sparkles,
  Target,
  Trash2,
} from 'lucide-react';
import {
  AiServiceError,
  buildExplicitMockOpportunityExtraction,
  requestOpportunityMatchAi,
} from '../lib/api';
import {
  approveAndPublishTailoredPortfolio,
  checkSlugAvailability,
  createTailoredPortfolioDraft,
  deleteOpportunityAnalysis,
  deleteTailoredPortfolioTransaction,
  fetchOwnerOpportunities,
  fetchOwnerTailoredPortfolios,
  saveOpportunityAnalysis,
} from '../lib/portfolioService';
import {
  computeDeterministicOpportunityMatch,
  isValidSlug,
  normalizeSlug,
  type OpportunityMatchAnalysis,
  type OpportunitySavedRecord,
  type PortfolioData,
  type PublicUser,
  type TailoredPortfolioRecord,
} from '../types/portfolio';
import { QrCodeCard } from './QrCodeCard';

interface OpportunityLabProps {
  user: PublicUser | null;
  portfolio: PortfolioData;
  onRequireAuth: (message: string) => void;
  onNavigateSection: (section: 'skills' | 'projects' | 'evidence') => void;
  onNavigatePublic: (path: string) => void;
}

const SAMPLE_BRIEF_TITLE = 'Frontend & Firebase Product Engineer (Fintech Dashboard)';
const SAMPLE_BRIEF_TEXT = `We are looking for an early-career Full-Stack Product Engineer to build a responsive client analytics and invoice portal.
Must-have requirements:
- Strong React and TypeScript UI architecture with clean component systems
- Tailwind CSS and WCAG accessibility best practices
- Cloud Firestore data modeling & security rules
- Node.js & Express REST APIs
Nice to have:
- Vitest automated testing and Figma collaboration`;

export function OpportunityLab({
  user,
  portfolio,
  onRequireAuth,
  onNavigateSection,
  onNavigatePublic,
}: OpportunityLabProps) {
  const [opportunityTitle, setOpportunityTitle] = useState('');
  const [requirementText, setRequirementText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [geminiUnavailableReason, setGeminiUnavailableReason] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [analysis, setAnalysis] = useState<OpportunityMatchAnalysis | null>(null);
  const [selectedProjectIds, setSelectedProjectIds] = useState<string[]>([]);
  const [tailoredHeadline, setTailoredHeadline] = useState('');
  const [tailoredTagline, setTailoredTagline] = useState('');
  const [tailoredBio, setTailoredBio] = useState('');
  const [tailoredSlug, setTailoredSlug] = useState('');
  const [slugCheck, setSlugCheck] = useState<{
    checking: boolean;
    valid: boolean;
    available: boolean;
    reason: string | null;
  }>({ checking: false, valid: true, available: true, reason: null });

  const [creatingDraft, setCreatingDraft] = useState(false);
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [savedAnalyses, setSavedAnalyses] = useState<OpportunitySavedRecord[]>([]);
  const [tailoredPortfolios, setTailoredPortfolios] = useState<TailoredPortfolioRecord[]>([]);
  const [approvalCheckedMap, setApprovalCheckedMap] = useState<Record<string, boolean>>({});
  const [busyTailoredId, setBusyTailoredId] = useState<string | null>(null);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [openQrTailoredId, setOpenQrTailoredId] = useState<string | null>(null);

  const loadSavedHistory = useCallback(async () => {
    if (!user) {
      setSavedAnalyses([]);
      setTailoredPortfolios([]);
      return;
    }
    setLoadingSaved(true);
    try {
      const [opps, tailored] = await Promise.all([
        fetchOwnerOpportunities(user.id),
        fetchOwnerTailoredPortfolios(user.id),
      ]);
      setSavedAnalyses(opps);
      setTailoredPortfolios(tailored);
      setApprovalCheckedMap((prev) => {
        const next = { ...prev };
        tailored.forEach((t) => {
          if (next[t.id] === undefined) {
            next[t.id] = t.approved;
          }
        });
        return next;
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load saved opportunity history.',
      );
    } finally {
      setLoadingSaved(false);
    }
  }, [user]);

  useEffect(() => {
    void loadSavedHistory();
  }, [loadSavedHistory]);

  useEffect(() => {
    if (!tailoredSlug) {
      setSlugCheck({ checking: false, valid: false, available: false, reason: null });
      return;
    }
    const clean = normalizeSlug(tailoredSlug);
    if (!isValidSlug(clean)) {
      setSlugCheck({
        checking: false,
        valid: false,
        available: false,
        reason: 'Use 3–60 lowercase letters, numbers, or hyphens.',
      });
      return;
    }

    let cancelled = false;
    setSlugCheck((p) => ({ ...p, checking: true }));
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkSlugAvailability(clean, undefined);
        if (!cancelled) {
          setSlugCheck({
            checking: false,
            valid: res.valid,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setSlugCheck({ checking: false, valid: true, available: true, reason: null });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tailoredSlug]);

  const applyExtractionToResult = (
    extraction: ReturnType<typeof buildExplicitMockOpportunityExtraction> | Awaited<ReturnType<typeof requestOpportunityMatchAi>>,
    rawReqText: string,
  ) => {
    const computed = computeDeterministicOpportunityMatch(portfolio, {
      opportunityTitle: extraction.opportunityTitle || opportunityTitle,
      requirementText: rawReqText,
      extractedSkills: extraction.extractedSkills,
      recommendations: extraction.recommendations,
      tailoredHeadline: extraction.tailoredHeadline,
      tailoredTagline: extraction.tailoredTagline,
      tailoredBio: extraction.tailoredBio,
      isMock: extraction.isMock,
    });

    setAnalysis(computed);
    const rankedIds = computed.relevantProjects.map((r) => r.project.id);
    setSelectedProjectIds(
      rankedIds.length > 0 ? rankedIds : portfolio.projects.slice(0, 2).map((p) => p.id),
    );
    setTailoredHeadline(computed.tailoredHeadline);
    setTailoredTagline(computed.tailoredTagline);
    setTailoredBio(computed.tailoredBio);

    const basePrefix = normalizeSlug(portfolio.slug || portfolio.profile.fullName || 'creator') || 'creator';
    const roleSuffix = normalizeSlug(computed.opportunityTitle).slice(0, 24) || 'role';
    const candidate = `${basePrefix.slice(0, 26)}-${roleSuffix}`.slice(0, 56);
    setTailoredSlug(candidate);
  };

  const handleAnalyze = async () => {
    if (!user) {
      onRequireAuth('Sign in with Google to analyze client opportunities against your saved portfolio.');
      return;
    }
    const cleanReq = requirementText.trim();
    if (cleanReq.length < 15) {
      setErrorMsg('Please paste at least 15 characters of a job description or client brief.');
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);
    setStatusMsg(null);
    setGeminiUnavailableReason(null);

    try {
      const extraction = await requestOpportunityMatchAi({
        opportunityTitle: opportunityTitle.trim() || undefined,
        requirementText: cleanReq,
        portfolio,
      });
      applyExtractionToResult(extraction, cleanReq);
    } catch (err) {
      if (err instanceof AiServiceError && err.code === 'GEMINI_UNAVAILABLE') {
        setGeminiUnavailableReason(err.message);
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze requirement brief.');
      }
    } finally {
      setAnalyzing(false);
    }
  };

  const handleUseMockExtraction = () => {
    const cleanReq = requirementText.trim();
    if (cleanReq.length < 15) {
      setErrorMsg('Please enter client requirement text first.');
      return;
    }
    const mock = buildExplicitMockOpportunityExtraction(
      { opportunityTitle: opportunityTitle.trim() || undefined, requirementText: cleanReq },
      portfolio,
    );
    applyExtractionToResult(mock, cleanReq);
    setGeminiUnavailableReason(null);
  };

  const handleCreateTailoredDraft = async () => {
    if (!user || !analysis) {
      onRequireAuth('Sign in with Google to save opportunity analyses and create tailored drafts.');
      return;
    }
    const cleanSlug = normalizeSlug(tailoredSlug);
    if (!isValidSlug(cleanSlug) || !slugCheck.available) {
      setErrorMsg(slugCheck.reason || 'Choose an available public handle for this tailored draft.');
      return;
    }

    setCreatingDraft(true);
    setErrorMsg(null);
    setStatusMsg(null);

    try {
      const created = await createTailoredPortfolioDraft(user.id, portfolio, {
        tailoredSlug: cleanSlug,
        opportunityTitle: analysis.opportunityTitle,
        requirementExcerpt: analysis.requirementText.slice(0, 380),
        matchPercentage: analysis.matchPercentage,
        evidenceBackedCount: analysis.evidenceBackedCount,
        totalRequiredSkills: analysis.totalRequiredSkills,
        matchedSkillNames: analysis.skills
          .filter((s) => s.status === 'evidence_backed')
          .map((s) => s.requiredName),
        missingSkillNames: analysis.skills
          .filter((s) => s.status !== 'evidence_backed')
          .map((s) => s.requiredName),
        recommendations: analysis.recommendations,
        headline: tailoredHeadline,
        tagline: tailoredTagline,
        bio: tailoredBio,
        selectedProjectIds,
      });

      await saveOpportunityAnalysis(user.id, analysis, {
        tailoredPortfolioId: created.id,
        tailoredSlug: created.slug,
      });

      setStatusMsg(
        `Created tailored draft "/p/${created.slug}" (pending your approval before publishing). Primary portfolio "/p/${portfolio.slug}" was preserved unchanged.`,
      );
      await loadSavedHistory();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save tailored portfolio draft.');
    } finally {
      setCreatingDraft(false);
    }
  };

  const handleApproveAndPublish = async (
    item: TailoredPortfolioRecord,
    nextPublished: boolean,
  ) => {
    if (!user) return;
    const ownerApproved = Boolean(approvalCheckedMap[item.id] || item.approved);
    if (nextPublished && !ownerApproved) {
      setErrorMsg(
        'Check the owner approval box first to confirm you reviewed this tailored portfolio.',
      );
      return;
    }

    setBusyTailoredId(item.id);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const updated = await approveAndPublishTailoredPortfolio(
        user.id,
        item.id,
        item.slug,
        ownerApproved,
        nextPublished,
      );
      setTailoredPortfolios((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setStatusMsg(
        updated.published
          ? `Approved & published tailored URL live at /p/${updated.slug}`
          : `Set tailored portfolio "/p/${updated.slug}" back to private draft.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update tailored publish state.');
    } finally {
      setBusyTailoredId(null);
    }
  };

  const handleDeleteTailored = async (item: TailoredPortfolioRecord) => {
    if (!user) return;
    setBusyTailoredId(item.id);
    setErrorMsg(null);
    try {
      await deleteTailoredPortfolioTransaction(user.id, item.id, item.slug);
      setTailoredPortfolios((prev) => prev.filter((t) => t.id !== item.id));
      setStatusMsg(`Removed tailored variant "/p/${item.slug}".`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete tailored variant.');
    } finally {
      setBusyTailoredId(null);
    }
  };

  const handleCopyTailoredUrl = async (slug: string) => {
    const full =
      typeof window !== 'undefined' ? `${window.location.origin}/p/${slug}` : `/p/${slug}`;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedSlug(slug);
      window.setTimeout(() => setCopiedSlug(null), 2000);
    } catch {
      setCopiedSlug(null);
    }
  };

  const toggleProjectSelection = (projectId: string) => {
    setSelectedProjectIds((prev) =>
      prev.includes(projectId) ? prev.filter((id) => id !== projectId) : [...prev, projectId],
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-zinc-900">
            Opportunity Lab
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Paste a client brief or job description to compare required skills against your verified
            project evidence and spin up an owner-approved tailored portfolio link.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setOpportunityTitle(SAMPLE_BRIEF_TITLE);
            setRequirementText(SAMPLE_BRIEF_TEXT);
            setErrorMsg(null);
          }}
          className="px-3 py-1.5 rounded-lg border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 whitespace-nowrap cursor-pointer"
        >
          Load Sample Brief
        </button>
      </div>

      {/* Requirement Input Form */}
      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
        <div>
          <label htmlFor="opp-title" className="block text-xs font-medium text-zinc-700 mb-1">
            Client Role or Opportunity Title
          </label>
          <input
            id="opp-title"
            type="text"
            maxLength={120}
            value={opportunityTitle}
            onChange={(e) => setOpportunityTitle(e.target.value)}
            placeholder="e.g., React & Firebase Product Engineer — Seed Startup"
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div>
          <label htmlFor="opp-req" className="block text-xs font-medium text-zinc-700 mb-1">
            Job Description or Client Requirements
          </label>
          <textarea
            id="opp-req"
            rows={5}
            maxLength={5000}
            value={requirementText}
            onChange={(e) => setRequirementText(e.target.value)}
            placeholder="Paste required tech stack, deliverables, or recruiter brief here..."
            className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-zinc-500">
            Deterministic score formula: Evidence-backed matched skills ÷ Total required skills
          </span>
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={analyzing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer disabled:opacity-60"
          >
            {analyzing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{analyzing ? 'Extracting & Matching...' : 'Analyze Evidence Match'}</span>
          </button>
        </div>
      </div>

      {geminiUnavailableReason && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
          <p className="text-xs font-semibold text-amber-900">
            Live Gemini Extraction Unavailable
          </p>
          <p className="text-xs text-amber-800 leading-relaxed">{geminiUnavailableReason}</p>
          <button
            type="button"
            onClick={handleUseMockExtraction}
            className="px-3.5 py-1.5 rounded-lg bg-amber-900 hover:bg-amber-950 text-white text-xs font-medium cursor-pointer"
          >
            Run Offline Keyword Match (Explicit Mock)
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" aria-hidden="true" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Analysis Output */}
      {analysis && (
        <div className="space-y-5 rounded-xl border border-zinc-200 bg-white p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-200">
            <div>
              <div className="text-xs font-medium text-zinc-500">
                {analysis.isMock ? 'Offline Keyword Match (Mock Extraction)' : 'Gemini Skill Extraction + Deterministic Scoring'}
              </div>
              <h3 className="font-display text-lg font-semibold text-zinc-900 mt-0.5">
                {analysis.opportunityTitle}
              </h3>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <div className="font-display text-3xl font-semibold tabular-nums text-blue-700">
                {analysis.matchPercentage}%
              </div>
              <div className="text-xs text-zinc-600 tabular-nums">
                {analysis.evidenceBackedCount} / {analysis.totalRequiredSkills} verified skills backed by proof
              </div>
            </div>
          </div>

          {/* Skill Match Breakdown */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-emerald-900">
                Evidence-Backed ({analysis.evidenceBackedCount})
              </div>
              {analysis.skills.filter((s) => s.status === 'evidence_backed').length === 0 ? (
                <p className="text-xs text-emerald-800/80">None matched with project proof yet.</p>
              ) : (
                <ul className="space-y-1.5 text-xs text-emerald-900">
                  {analysis.skills
                    .filter((s) => s.status === 'evidence_backed')
                    .map((s) => (
                      <li key={s.requiredName} className="space-y-0.5">
                        <div className="font-medium">{s.requiredName}</div>
                        <div className="text-[11px] text-emerald-800">
                          {s.evidenceTier === 'repo_checked' ? 'GitHub repo-checked' : 'Project-backed'}
                          {s.supportingProjects[0] ? ` · ${s.supportingProjects[0].title}` : ''}
                        </div>
                      </li>
                    ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-amber-900">
                Declared Only ({analysis.declaredOnlyCount})
              </div>
              {analysis.declaredOnlyCount === 0 ? (
                <p className="text-xs text-amber-800/80">No unbacked skill claims matched.</p>
              ) : (
                <>
                  <ul className="space-y-1 text-xs text-amber-900">
                    {analysis.skills
                      .filter((s) => s.status === 'declared_only')
                      .map((s) => (
                        <li key={s.requiredName} className="font-medium">
                          {s.requiredName}
                        </li>
                      ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('evidence')}
                    className="text-[11px] font-medium text-amber-900 underline cursor-pointer"
                  >
                    Link projects in Evidence Lab
                  </button>
                </>
              )}
            </div>

            <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 space-y-2">
              <div className="text-xs font-semibold text-zinc-900">
                Missing Skills ({analysis.missingCount})
              </div>
              {analysis.missingCount === 0 ? (
                <p className="text-xs text-zinc-600">All extracted skills appear on your profile.</p>
              ) : (
                <>
                  <ul className="space-y-1 text-xs text-zinc-700">
                    {analysis.skills
                      .filter((s) => s.status === 'missing')
                      .map((s) => (
                        <li key={s.requiredName}>
                          {s.requiredName}{' '}
                          <span className="text-[11px] text-zinc-500">
                            ({s.importance === 'nice_to_have' ? 'bonus' : 'core'})
                          </span>
                        </li>
                      ))}
                  </ul>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('skills')}
                    className="text-[11px] font-medium text-blue-700 underline cursor-pointer"
                  >
                    Update Skills & Stack
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Recommendations */}
          {analysis.recommendations.length > 0 && (
            <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-2">
              <div className="text-xs font-semibold text-zinc-900">
                Improvement Recommendations
              </div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-zinc-700">
                {analysis.recommendations.map((rec) => (
                  <li key={rec}>{rec}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Curate Projects & Customize Tailored Portfolio */}
          <div className="space-y-4 pt-3 border-t border-zinc-200">
            <div>
              <h4 className="text-sm font-semibold text-zinc-900">
                Build Tailored Portfolio Variant (Preserves Original)
              </h4>
              <p className="text-xs text-zinc-500 mt-0.5">
                Select relevant projects and review customized copy. New drafts remain private until
                you explicitly approve and publish them.
              </p>
            </div>

            {portfolio.projects.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-medium text-zinc-700">
                  Projects Included in Tailored Portfolio ({selectedProjectIds.length}/
                  {portfolio.projects.length})
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {portfolio.projects.map((proj) => {
                    const relevance = analysis.relevantProjects.find(
                      (r) => r.project.id === proj.id,
                    );
                    const checked = selectedProjectIds.includes(proj.id);
                    return (
                      <label
                        key={proj.id}
                        className={`flex items-start gap-2.5 rounded-lg border p-3 text-xs cursor-pointer transition-colors ${
                          checked
                            ? 'border-blue-600 bg-blue-50/60 text-zinc-900'
                            : 'border-zinc-200 bg-white text-zinc-600'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleProjectSelection(proj.id)}
                          className="mt-0.5 accent-blue-600"
                        />
                        <span className="min-w-0">
                          <span className="font-semibold block truncate">{proj.title}</span>
                          {relevance && relevance.matchedRequiredSkills.length > 0 ? (
                            <span className="text-[11px] text-blue-700">
                              Matches: {relevance.matchedRequiredSkills.slice(0, 3).join(', ')}
                            </span>
                          ) : (
                            <span className="text-[11px] text-zinc-500">General portfolio case study</span>
                          )}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Tailored Role / Headline
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={tailoredHeadline}
                  onChange={(e) => setTailoredHeadline(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Unique Tailored Public URL
                </label>
                <div className="flex items-center rounded-lg border border-zinc-300 bg-white overflow-hidden">
                  <span className="px-2.5 py-2 text-xs font-mono-tabular text-zinc-500 bg-zinc-50 border-r border-zinc-200">
                    /p/
                  </span>
                  <input
                    type="text"
                    maxLength={60}
                    value={tailoredSlug}
                    onChange={(e) => setTailoredSlug(normalizeSlug(e.target.value))}
                    className="flex-1 px-2.5 py-2 text-xs font-mono-tabular focus:outline-none"
                  />
                </div>
                <div className="mt-1 text-[11px]">
                  {slugCheck.checking ? (
                    <span className="text-zinc-500">Checking handle...</span>
                  ) : !slugCheck.valid || !slugCheck.available ? (
                    <span className="text-red-600">{slugCheck.reason || 'Unavailable handle.'}</span>
                  ) : (
                    <span className="text-emerald-700">Available for tailored portfolio</span>
                  )}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Tailored Tagline
              </label>
              <input
                type="text"
                maxLength={240}
                value={tailoredTagline}
                onChange={(e) => setTailoredTagline(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">
                Tailored Intro Bio
              </label>
              <textarea
                rows={3}
                maxLength={1500}
                value={tailoredBio}
                onChange={(e) => setTailoredBio(e.target.value)}
                className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
              />
            </div>

            {/* Side-by-Side Original vs. Tailored Comparison */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 text-xs">
              <div className="space-y-1.5">
                <div className="font-semibold text-zinc-900">Original Portfolio (Preserved)</div>
                <p className="text-[11px] font-mono-tabular text-zinc-500">/p/{portfolio.slug}</p>
                <p className="font-medium text-zinc-800">{portfolio.profile.headline || 'No headline set'}</p>
                <p className="text-zinc-600 line-clamp-2">{portfolio.profile.tagline || 'No tagline set'}</p>
                <p className="text-[11px] text-zinc-500">
                  {portfolio.projects.length} project(s) · Public status unchanged
                </p>
              </div>
              <div className="space-y-1.5 sm:border-l sm:border-zinc-200 sm:pl-3.5">
                <div className="font-semibold text-blue-800">Tailored Variant Preview</div>
                <p className="text-[11px] font-mono-tabular text-blue-700">/p/{tailoredSlug || '...'}</p>
                <p className="font-medium text-zinc-900">{tailoredHeadline || portfolio.profile.headline}</p>
                <p className="text-zinc-700 line-clamp-2">{tailoredTagline || portfolio.profile.tagline}</p>
                <p className="text-[11px] text-blue-700">
                  {selectedProjectIds.length} curated project(s) · Requires your approval to publish
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[11px] text-zinc-500">
                Primary portfolio <span className="font-mono-tabular">/p/{portfolio.slug}</span> stays untouched.
              </span>
              <button
                type="button"
                onClick={handleCreateTailoredDraft}
                disabled={creatingDraft || !slugCheck.valid || !slugCheck.available}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {creatingDraft ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Target className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Create Tailored Portfolio Draft</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Approved Tailored Portfolios */}
      <div className="space-y-3 pt-2 border-t border-zinc-200">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-zinc-900">
            Tailored Portfolio Variants ({tailoredPortfolios.length})
          </h3>
          {loadingSaved && <Loader2 className="w-3.5 h-3.5 animate-spin text-zinc-400" />}
        </div>

        {!user ? (
          <p className="text-xs text-zinc-500">
            Sign in with Google to save tailored portfolio links and publish them with your approval.
          </p>
        ) : tailoredPortfolios.length === 0 ? (
          <p className="text-xs text-zinc-500">
            No tailored portfolio variants yet. Analyze a client brief above to create one.
          </p>
        ) : (
          <div className="space-y-3">
            {tailoredPortfolios.map((item) => {
              const checked = Boolean(approvalCheckedMap[item.id] ?? item.approved);
              const busy = busyTailoredId === item.id;
              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            item.published
                              ? 'text-emerald-700'
                              : item.approved
                                ? 'text-blue-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {item.published
                            ? 'Published Live'
                            : item.approved
                              ? 'Approved Draft'
                              : 'Pending Owner Approval'}
                        </span>
                        <span className="text-zinc-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono-tabular text-zinc-600">/p/{item.slug}</span>
                        <span className="text-zinc-300" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-semibold text-zinc-800 tabular-nums">
                          {item.matchPercentage}% evidence match
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-zinc-900">{item.opportunityTitle}</p>
                      <p className="text-xs text-zinc-500">
                        {item.projects.length} curated project(s) · {item.evidenceBackedCount}/
                        {item.totalRequiredSkills} required skills proved
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleDeleteTailored(item)}
                      aria-label={`Delete tailored portfolio ${item.opportunityTitle}`}
                      className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Mandatory Owner Approval Gate */}
                  <label className="flex items-start gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy || item.published}
                      onChange={(e) =>
                        setApprovalCheckedMap((prev) => ({
                          ...prev,
                          [item.id]: e.target.checked,
                        }))
                      }
                      className="mt-0.5 accent-blue-600"
                    />
                    <span className="flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" aria-hidden="true" />
                      <span>
                        Owner approval: I reviewed the tailored copy and project list for{' '}
                        <strong>/p/{item.slug}</strong> and approve it for public access.
                      </span>
                    </span>
                  </label>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {!item.published ? (
                      <button
                        type="button"
                        disabled={busy || !checked}
                        onClick={() => handleApproveAndPublish(item, true)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                      >
                        {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Approve & Publish Tailored URL</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleApproveAndPublish(item, false)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                        >
                          <span>Unpublish</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigatePublic(`/p/${item.slug}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer"
                        >
                          <span>Open Live URL</span>
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyTailoredUrl(item.slug)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer"
                        >
                          {copiedSlug === item.slug ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenQrTailoredId((prev) => (prev === item.id ? null : item.id))
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{openQrTailoredId === item.id ? 'Hide QR' : 'QR Code'}</span>
                        </button>
                      </>
                    )}
                  </div>

                  {item.published && openQrTailoredId === item.id && (
                    <QrCodeCard
                      url={
                        typeof window !== 'undefined'
                          ? `${window.location.origin}/p/${item.slug}`
                          : `/p/${item.slug}`
                      }
                      label={`QR Code for ${item.opportunityTitle}`}
                      compact
                    />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Saved Opportunity Analyses Log */}
      {user && savedAnalyses.length > 0 && (
        <div className="space-y-2.5 pt-2 border-t border-zinc-200">
          <h3 className="text-sm font-semibold text-zinc-900">
            Recent Opportunity Analyses ({savedAnalyses.length})
          </h3>
          <ul className="space-y-2">
            {savedAnalyses.slice(0, 6).map((opp) => (
              <li
                key={opp.id}
                className="rounded-xl border border-zinc-200 bg-white px-4 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="font-semibold text-zinc-900 truncate">
                    {opp.opportunityTitle}
                  </div>
                  <div className="text-zinc-500 flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-blue-700 tabular-nums">
                      {opp.matchPercentage}% verified match
                    </span>
                    <span>·</span>
                    <span>
                      {opp.evidenceBackedCount}/{opp.totalRequiredSkills} skills
                    </span>
                    {opp.tailoredSlug && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1 font-mono-tabular">
                          <GitBranch className="w-3 h-3" aria-hidden="true" />
                          /p/{opp.tailoredSlug}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    setErrorMsg(null);
                    try {
                      await deleteOpportunityAnalysis(user.id, opp.id);
                      setSavedAnalyses((prev) => prev.filter((item) => item.id !== opp.id));
                    } catch (err) {
                      setErrorMsg(
                        err instanceof Error
                          ? err.message
                          : 'Unable to delete opportunity analysis.',
                      );
                    }
                  }}
                  aria-label={`Delete analysis ${opp.opportunityTitle}`}
                  className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
