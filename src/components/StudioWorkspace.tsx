import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowLeft,
  BarChart3,
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FolderKanban,
  GitBranch,
  Globe,
  Loader2,
  LogOut,
  Mail,
  Plus,
  Save,
  Sparkles,
  Target,
  Trash2,
  User,
  Wrench,
} from 'lucide-react';
import {
  AiServiceError,
  buildExplicitMockAiSuggestion,
  enhanceWithAi,
} from '../lib/api';
import {
  checkSlugAvailability,
  savePortfolioWithTransaction,
  setPortfolioPublishedTransaction,
} from '../lib/portfolioService';
import {
  PRESET_AVATARS,
  PRESET_COVERS,
  SHOWCASE_REFERENCE_PORTFOLIO,
  computePortfolioEvidenceOverview,
  computePortfolioHealthScore,
  isValidSlug,
  normalizePortfolioRelationships,
  normalizeSlug,
  removeProjectWithCascade,
  removeSkillWithCascade,
  sanitizeExternalUrl,
  type PortfolioAccent,
  type PortfolioData,
  type PortfolioProject,
  type PortfolioSkill,
  type PortfolioTemplate,
  type PortfolioTestimonial,
  type PublicUser,
  type SkillProficiency,
} from '../types/portfolio';
import { AnalyticsDashboard } from './AnalyticsDashboard';
import { EvidenceLab } from './EvidenceLab';
import { HealthScorePanel } from './HealthScorePanel';
import { OpportunityLab } from './OpportunityLab';
import { PortfolioRenderer } from './PortfolioRenderer';
import { SafeImage } from './SafeImage';

type StudioSection =
  | 'profile'
  | 'skills'
  | 'projects'
  | 'evidence'
  | 'health'
  | 'opportunity'
  | 'analytics'
  | 'contact'
  | 'publish';
type ViewMode = 'split' | 'editor' | 'preview';

interface StudioWorkspaceProps {
  user: PublicUser | null;
  portfolio: PortfolioData;
  onChangePortfolio: (next: PortfolioData) => void;
  onPortfolioSaved: (saved: PortfolioData) => void;
  onRequireAuth: (message: string, pendingAction?: 'save' | 'publish') => void;
  onSignOut: () => void;
  onNavigate: (path: string) => void;
}

export function StudioWorkspace({
  user,
  portfolio,
  onChangePortfolio,
  onPortfolioSaved,
  onRequireAuth,
  onSignOut,
  onNavigate,
}: StudioWorkspaceProps) {
  const [section, setSection] = useState<StudioSection>('profile');
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Slug checker state
  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    valid: boolean;
    available: boolean;
    reason: string | null;
  }>({ checking: false, valid: true, available: true, reason: null });

  // Skill draft form
  const [newSkillName, setNewSkillName] = useState('');
  const [newSkillCategory, setNewSkillCategory] = useState('Engineering');
  const [newSkillProficiency, setNewSkillProficiency] = useState<SkillProficiency>('Core');
  const [newSkillYears, setNewSkillYears] = useState('');

  // Active project editor selection & supporting screenshots
  const [selectedProjectId, setSelectedProjectId] = useState<string>(
    portfolio.projects[0]?.id || '',
  );
  const [newEvidenceImageUrl, setNewEvidenceImageUrl] = useState('');
  const [evidencePreFillRepoUrl, setEvidencePreFillRepoUrl] = useState('');

  // Testimonial draft form
  const [newQuote, setNewQuote] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newAuthorRole, setNewAuthorRole] = useState('');
  const [newAuthorOrg, setNewAuthorOrg] = useState('');

  // AI suggestion state
  const [aiLoadingTask, setAiLoadingTask] = useState<string | null>(null);
  const [aiUnavailableContext, setAiUnavailableContext] = useState<{
    task: 'bio' | 'tagline' | 'project_summary' | 'skills';
    notes: string;
    project?: PortfolioProject;
    reason: string;
  } | null>(null);
  const [aiSuggestion, setAiSuggestion] = useState<{
    target: 'tagline' | 'bio' | 'project_summary' | 'skills';
    projectId?: string;
    text?: string;
    skills?: Array<{ name: string; category: string; proficiency: SkillProficiency }>;
    isMock?: boolean;
  } | null>(null);
  const [copiedLiveUrl, setCopiedLiveUrl] = useState(false);

  useEffect(() => {
    if (!portfolio.projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(portfolio.projects[0]?.id || '');
    }
  }, [portfolio.projects, selectedProjectId]);

  useEffect(() => {
    const clean = normalizeSlug(portfolio.slug);
    if (!isValidSlug(clean)) {
      setSlugStatus({
        checking: false,
        valid: false,
        available: false,
        reason: 'Use 3–60 lowercase letters, numbers, or hyphens (no reserved paths).',
      });
      return;
    }

    let cancelled = false;
    setSlugStatus((prev) => ({ ...prev, checking: true }));
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkSlugAvailability(clean, user?.id);
        if (!cancelled) {
          setSlugStatus({
            checking: false,
            valid: res.valid,
            available: res.available,
            reason: res.reason,
          });
        }
      } catch {
        if (!cancelled) {
          setSlugStatus({ checking: false, valid: true, available: true, reason: null });
        }
      }
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [portfolio.slug, user?.id]);

  const updateField = (updater: (prev: PortfolioData) => PortfolioData) => {
    setDirty(true);
    setStatusMessage(null);
    onChangePortfolio(updater(portfolio));
  };

  const handleSave = async (): Promise<PortfolioData | null> => {
    if (!user) {
      onRequireAuth('Sign in with Google to save your portfolio to Cloud Firestore.', 'save');
      return null;
    }
    setSaving(true);
    setStatusMessage(null);
    try {
      const saved = await savePortfolioWithTransaction(
        user.id,
        normalizePortfolioRelationships(portfolio),
      );
      onPortfolioSaved(saved);
      setDirty(false);
      setStatusMessage({ type: 'success', text: 'Saved to Cloud Firestore.' });
      return saved;
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save portfolio.',
      });
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handlePersistFromEvidenceLab = async (next: PortfolioData): Promise<void> => {
    if (!user) return;
    setSaving(true);
    try {
      const saved = await savePortfolioWithTransaction(
        user.id,
        normalizePortfolioRelationships(next),
      );
      onPortfolioSaved(saved);
      setDirty(false);
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to sync evidence update.',
      });
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (nextPublished: boolean) => {
    if (!user) {
      onRequireAuth('Sign in with Google to publish your public portfolio URL.', 'publish');
      return;
    }
    setPublishing(true);
    setStatusMessage(null);
    try {
      const saved = dirty
        ? await savePortfolioWithTransaction(user.id, normalizePortfolioRelationships(portfolio))
        : portfolio;
      const updated = await setPortfolioPublishedTransaction(user.id, saved.slug, nextPublished);
      onPortfolioSaved(updated);
      setDirty(false);
      setStatusMessage({
        type: 'success',
        text: nextPublished
          ? `Portfolio published live at /p/${updated.slug}`
          : 'Portfolio unpublished and set to private draft.',
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update publish status.',
      });
    } finally {
      setPublishing(false);
    }
  };

  const handleAiAssist = async (
    task: 'bio' | 'tagline' | 'project_summary' | 'skills',
    notes: string,
    project?: PortfolioProject,
  ) => {
    if (!user) {
      onRequireAuth('Sign in with Google to use the AI portfolio writing assistant.');
      return;
    }
    setAiLoadingTask(project ? `${task}-${project.id}` : task);
    setAiUnavailableContext(null);
    setStatusMessage(null);
    try {
      const res = await enhanceWithAi({
        task,
        role: portfolio.profile.headline,
        notes,
        projectTitle: project?.title,
      });
      if (task === 'skills' && res.skills) {
        setAiSuggestion({ target: 'skills', skills: res.skills, isMock: false });
      } else if (res.text) {
        setAiSuggestion({
          target: task,
          projectId: project?.id,
          text: res.text,
          isMock: false,
        });
      }
    } catch (err) {
      if (err instanceof AiServiceError && err.code === 'GEMINI_UNAVAILABLE') {
        setAiUnavailableContext({
          task,
          notes,
          project,
          reason: err.message,
        });
      } else {
        setStatusMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'AI assistant request failed.',
        });
      }
    } finally {
      setAiLoadingTask(null);
    }
  };

  const handleUseExplicitMockAi = () => {
    if (!aiUnavailableContext) return;
    const mock = buildExplicitMockAiSuggestion({
      task: aiUnavailableContext.task,
      role: portfolio.profile.headline,
      notes: aiUnavailableContext.notes,
      projectTitle: aiUnavailableContext.project?.title,
    });
    setAiSuggestion({
      target: mock.target,
      projectId: aiUnavailableContext.project?.id,
      text: mock.text,
      skills: mock.skills,
      isMock: true,
    });
    setAiUnavailableContext(null);
  };

  const applyAiSuggestion = () => {
    if (!aiSuggestion) return;
    if (aiSuggestion.target === 'tagline' && aiSuggestion.text) {
      updateField((prev) => ({
        ...prev,
        profile: { ...prev.profile, tagline: aiSuggestion.text! },
      }));
    } else if (aiSuggestion.target === 'bio' && aiSuggestion.text) {
      updateField((prev) => ({
        ...prev,
        profile: { ...prev.profile, bio: aiSuggestion.text! },
      }));
    } else if (
      aiSuggestion.target === 'project_summary' &&
      aiSuggestion.projectId &&
      aiSuggestion.text
    ) {
      updateField((prev) => ({
        ...prev,
        projects: prev.projects.map((p) =>
          p.id === aiSuggestion.projectId ? { ...p, summary: aiSuggestion.text! } : p,
        ),
      }));
    } else if (aiSuggestion.target === 'skills' && aiSuggestion.skills) {
      const existingNames = new Set(portfolio.skills.map((s) => s.name.toLowerCase()));
      const additions: PortfolioSkill[] = aiSuggestion.skills
        .filter((s) => !existingNames.has(s.name.toLowerCase()))
        .map((s, idx) => ({
          id: `sk-${Date.now()}-${idx}`,
          name: s.name,
          category: s.category,
          proficiency: s.proficiency,
          years: '',
        }));
      updateField((prev) => ({
        ...prev,
        skills: [...prev.skills, ...additions],
      }));
    }
    setAiSuggestion(null);
  };

  const handleAddSkill = () => {
    const cleanName = newSkillName.trim();
    if (!cleanName) return;
    const skill: PortfolioSkill = {
      id: `sk-${Date.now()}-${portfolio.skills.length + 1}`,
      name: cleanName,
      category: newSkillCategory.trim() || 'General',
      proficiency: newSkillProficiency,
      years: newSkillYears.trim(),
    };
    updateField((prev) => ({ ...prev, skills: [...prev.skills, skill] }));
    setNewSkillName('');
    setNewSkillYears('');
  };

  const handleAddProject = () => {
    const newProj: PortfolioProject = {
      id: `prj-${Date.now()}`,
      title: 'Untitled Case Study',
      role: 'Developer & Designer',
      year: String(new Date().getFullYear()),
      category: 'Web Application',
      summary: 'Describe the problem you solved, your technical approach, and what you delivered.',
      outcome: '',
      technologies: ['React', 'TypeScript'],
      skillIds: [],
      liveUrl: '',
      repoUrl: '',
      coverImage: PRESET_COVERS[portfolio.projects.length % PRESET_COVERS.length].url,
      evidenceImages: [],
      featured: portfolio.projects.length === 0,
    };
    updateField((prev) => ({ ...prev, projects: [...prev.projects, newProj] }));
    setSelectedProjectId(newProj.id);
  };

  const handleAddTestimonial = () => {
    if (!newQuote.trim() || !newAuthor.trim()) return;
    const nextItem: PortfolioTestimonial = {
      id: `test-${Date.now()}`,
      quote: newQuote.trim(),
      author: newAuthor.trim(),
      role: newAuthorRole.trim(),
      organization: newAuthorOrg.trim(),
    };
    updateField((prev) => ({ ...prev, testimonials: [...prev.testimonials, nextItem] }));
    setNewQuote('');
    setNewAuthor('');
    setNewAuthorRole('');
    setNewAuthorOrg('');
  };

  const handleLoadSampleTemplate = () => {
    const skillIdMap = new Map<string, string>();
    const sampleSkills = SHOWCASE_REFERENCE_PORTFOLIO.skills.map((s, idx) => {
      const nextId = `sk-sample-${idx + 1}`;
      skillIdMap.set(s.id, nextId);
      return {
        ...s,
        id: nextId,
      };
    });

    updateField((prev) => ({
      ...prev,
      profile: {
        ...SHOWCASE_REFERENCE_PORTFOLIO.profile,
        fullName: user?.name || prev.profile.fullName,
      },
      skills: sampleSkills,
      projects: SHOWCASE_REFERENCE_PORTFOLIO.projects.map((p, idx) => ({
        ...p,
        id: `prj-sample-${idx + 1}`,
        skillIds: (p.skillIds || [])
          .map((sid) => skillIdMap.get(sid) || sid)
          .filter((sid) => sampleSkills.some((sk) => sk.id === sid)),
      })),
      testimonials: SHOWCASE_REFERENCE_PORTFOLIO.testimonials.map((t, idx) => ({
        ...t,
        id: `test-sample-${idx + 1}`,
      })),
    }));
    setStatusMessage({
      type: 'success',
      text: 'Loaded sample portfolio structure into your draft. Click Save Draft to persist.',
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(portfolio, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${portfolio.slug || 'portfolio'}-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const activeProject = portfolio.projects.find((p) => p.id === selectedProjectId) || null;
  const liveUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/p/${portfolio.slug}`
      : `/p/${portfolio.slug}`;

  const copyLiveLink = async () => {
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopiedLiveUrl(true);
      window.setTimeout(() => setCopiedLiveUrl(false), 2000);
    } catch {
      setCopiedLiveUrl(false);
    }
  };

  const evidenceOverview = computePortfolioEvidenceOverview(portfolio);
  const healthReport = computePortfolioHealthScore(portfolio);

  const navItems: Array<{ id: StudioSection; label: string; icon: typeof User }> = [
    { id: 'profile', label: 'Profile & Theme', icon: User },
    { id: 'skills', label: 'Skills & Stack', icon: Wrench },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'evidence', label: 'Evidence Lab', icon: GitBranch },
    { id: 'health', label: `Health (${healthReport.totalScore}/100)`, icon: Activity },
    { id: 'opportunity', label: 'Opportunity Lab', icon: Target },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'contact', label: 'Contact & Socials', icon: Mail },
    { id: 'publish', label: 'Publish & URL', icon: Globe },
  ];

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-zinc-900 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-zinc-200">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-lg font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            FolioForge AI
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600">
            <button
              type="button"
              onClick={() => onNavigate('/')}
              className="inline-flex items-center gap-1.5 hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Overview</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/p/ananya-verma')}
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Live Example
            </button>
            <span className="text-zinc-900 font-semibold whitespace-nowrap shrink-0">
              Portfolio Studio
            </span>
          </nav>

          <div className="shrink-0">
            {user ? (
              <button
                type="button"
                onClick={onSignOut}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-zinc-700 bg-zinc-100 hover:bg-zinc-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span className="max-w-[140px] truncate">{user.name}</span>
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() =>
                  onRequireAuth(
                    'Sign in with Google to save your portfolio to Cloud Firestore and publish.',
                  )
                }
                className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In with Google
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Action Toolbar (below top bar) */}
      <div className="bg-white border-b border-zinc-200 px-4 sm:px-6 py-2.5">
        <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-zinc-100 rounded-lg">
              {(['split', 'editor', 'preview'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    viewMode === mode
                      ? 'bg-white text-zinc-900 shadow-xs'
                      : 'text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {mode === 'split' ? 'Split View' : mode === 'editor' ? 'Editor Only' : 'Live Preview'}
                </button>
              ))}
            </div>

            <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-zinc-600">
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" aria-hidden="true" />
                  <span>Saving to cloud...</span>
                </>
              ) : dirty ? (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>{user ? 'Unsaved changes' : 'Local guest draft'}</span>
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>{user ? 'Synced with Firestore' : 'Local guest draft'}</span>
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            {portfolio.published && user && (
              <button
                type="button"
                onClick={() => onNavigate(`/p/${portfolio.slug}`)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-zinc-700 border border-zinc-300 bg-white hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                <span>View Public URL</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-zinc-800 border border-zinc-300 bg-white hover:bg-zinc-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Save Draft</span>
            </button>

            <button
              type="button"
              onClick={() => handleTogglePublish(!portfolio.published)}
              disabled={publishing}
              className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                portfolio.published
                  ? 'bg-zinc-900 hover:bg-zinc-800 text-white'
                  : 'bg-blue-600 hover:bg-blue-700 text-white'
              }`}
            >
              {publishing && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              <span>{portfolio.published ? 'Unpublish' : 'Publish Portfolio'}</span>
            </button>
          </div>
        </div>
      </div>

      {statusMessage && (
        <div
          role="status"
          className={`px-6 py-2.5 text-xs font-medium border-b ${
            statusMessage.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
            <span>{statusMessage.text}</span>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Split Studio */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12">
        {/* Editor Pane */}
        {viewMode !== 'preview' && (
          <div
            className={`${
              viewMode === 'split' ? 'lg:col-span-5 xl:col-span-5 border-r border-zinc-200' : 'lg:col-span-12'
            } bg-white flex flex-col md:flex-row`}
          >
            {/* Left Section Rail */}
            <aside className="md:w-52 shrink-0 border-b md:border-b-0 md:border-r border-zinc-200 p-3 flex md:flex-col gap-1 overflow-x-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-left transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-50 text-blue-700'
                        : 'text-zinc-600 hover:text-zinc-900 hover:bg-zinc-50'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </aside>

            {/* Form Viewport */}
            <div className="flex-1 p-5 sm:p-6 overflow-y-auto max-h-[calc(100vh-140px)] space-y-6">
              {aiUnavailableContext && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1">
                      <p className="text-xs font-semibold text-amber-900">
                        Live Gemini AI Assistant Unavailable
                      </p>
                      <p className="text-xs text-amber-800 leading-relaxed">
                        {aiUnavailableContext.reason}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAiUnavailableContext(null)}
                      className="text-xs text-amber-800 hover:underline cursor-pointer shrink-0"
                    >
                      Dismiss
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleUseExplicitMockAi}
                    className="px-3.5 py-1.5 rounded-lg bg-amber-900 hover:bg-amber-950 text-white text-xs font-medium cursor-pointer"
                  >
                    Preview Offline Sample Draft (Mock)
                  </button>
                </div>
              )}

              {aiSuggestion && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-blue-900">
                      {aiSuggestion.isMock
                        ? `Sample Draft Preview (Offline Mock — ${aiSuggestion.target.replace('_', ' ')})`
                        : `Gemini AI Suggestion (${aiSuggestion.target.replace('_', ' ')})`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAiSuggestion(null)}
                      className="text-xs text-blue-700 hover:underline cursor-pointer"
                    >
                      Discard
                    </button>
                  </div>
                  {aiSuggestion.text && (
                    <p className="text-sm text-zinc-800 leading-relaxed bg-white rounded-lg border border-blue-100 p-3">
                      {aiSuggestion.text}
                    </p>
                  )}
                  {aiSuggestion.skills && (
                    <ul className="text-xs text-zinc-800 space-y-1 bg-white rounded-lg border border-blue-100 p-3">
                      {aiSuggestion.skills.map((sk) => (
                        <li key={sk.name}>
                          {sk.name} · {sk.category} · {sk.proficiency}
                        </li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={applyAiSuggestion}
                    className="px-3.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer"
                  >
                    Apply Suggestion
                  </button>
                </div>
              )}

              {/* Section 1: Profile & Theme */}
              {section === 'profile' && (
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-zinc-900">
                        Profile & Appearance
                      </h2>
                      <p className="text-xs text-zinc-500 mt-1">
                        Introduce yourself clearly and pick a visual style for your public portfolio.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleLoadSampleTemplate}
                      className="px-3 py-1.5 rounded-lg border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 whitespace-nowrap cursor-pointer"
                    >
                      Load Sample Content
                    </button>
                  </div>

                  {/* Theme & Accent */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Layout Theme
                      </span>
                      <div className="grid grid-cols-2 gap-1 p-1 bg-zinc-100 rounded-lg">
                        {(['editorial', 'noir'] as PortfolioTemplate[]).map((tpl) => (
                          <button
                            key={tpl}
                            type="button"
                            onClick={() => updateField((prev) => ({ ...prev, template: tpl }))}
                            className={`py-1.5 px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                              portfolio.template === tpl
                                ? 'bg-white text-zinc-900 shadow-xs'
                                : 'text-zinc-600 hover:text-zinc-900'
                            }`}
                          >
                            {tpl === 'editorial' ? 'Editorial Paper' : 'Studio Noir'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Accent Color
                      </span>
                      <div className="grid grid-cols-4 gap-1 p-1 bg-zinc-100 rounded-lg">
                        {(['cobalt', 'emerald', 'amber', 'crimson'] as PortfolioAccent[]).map(
                          (acc) => (
                            <button
                              key={acc}
                              type="button"
                              onClick={() => updateField((prev) => ({ ...prev, accent: acc }))}
                              className={`py-1.5 px-2 text-xs font-medium capitalize rounded-md transition-colors cursor-pointer ${
                                portfolio.accent === acc
                                  ? 'bg-white text-zinc-900 shadow-xs'
                                  : 'text-zinc-600 hover:text-zinc-900'
                              }`}
                            >
                              {acc}
                            </button>
                          ),
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="prof-name" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="prof-name"
                        type="text"
                        maxLength={80}
                        value={portfolio.profile.fullName}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, fullName: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>

                    <div>
                      <label htmlFor="prof-headline" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Role / Headline
                      </label>
                      <input
                        id="prof-headline"
                        type="text"
                        maxLength={120}
                        value={portfolio.profile.headline}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, headline: e.target.value },
                          }))
                        }
                        placeholder="e.g., Full-Stack Developer & UI Designer"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="prof-tagline" className="text-xs font-medium text-zinc-700">
                        Hero Positioning Statement
                      </label>
                      <button
                        type="button"
                        disabled={aiLoadingTask === 'tagline'}
                        onClick={() =>
                          handleAiAssist(
                            'tagline',
                            portfolio.profile.tagline || portfolio.profile.bio || portfolio.profile.headline,
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                      >
                        {aiLoadingTask === 'tagline' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>Polish with AI</span>
                      </button>
                    </div>
                    <textarea
                      id="prof-tagline"
                      rows={2}
                      maxLength={240}
                      value={portfolio.profile.tagline}
                      onChange={(e) =>
                        updateField((prev) => ({
                          ...prev,
                          profile: { ...prev.profile, tagline: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label htmlFor="prof-bio" className="text-xs font-medium text-zinc-700">
                        About Bio
                      </label>
                      <button
                        type="button"
                        disabled={aiLoadingTask === 'bio'}
                        onClick={() =>
                          handleAiAssist(
                            'bio',
                            portfolio.profile.bio || portfolio.profile.tagline || portfolio.profile.headline,
                          )
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                      >
                        {aiLoadingTask === 'bio' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        <span>Polish with AI</span>
                      </button>
                    </div>
                    <textarea
                      id="prof-bio"
                      rows={4}
                      maxLength={1500}
                      value={portfolio.profile.bio}
                      onChange={(e) =>
                        updateField((prev) => ({
                          ...prev,
                          profile: { ...prev.profile, bio: e.target.value },
                        }))
                      }
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="prof-location" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Location
                      </label>
                      <input
                        id="prof-location"
                        type="text"
                        maxLength={80}
                        value={portfolio.profile.location}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, location: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-avail" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Availability Status
                      </label>
                      <input
                        id="prof-avail"
                        type="text"
                        maxLength={80}
                        value={portfolio.profile.availability}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, availability: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="prof-exp" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Experience
                      </label>
                      <input
                        id="prof-exp"
                        type="text"
                        maxLength={40}
                        value={portfolio.profile.experienceYears}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, experienceYears: e.target.value },
                          }))
                        }
                        placeholder="e.g., 2+ Years"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-shipped" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Project Summary
                      </label>
                      <input
                        id="prof-shipped"
                        type="text"
                        maxLength={60}
                        value={portfolio.profile.completedProjectsLabel}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, completedProjectsLabel: e.target.value },
                          }))
                        }
                        placeholder="e.g., 8 Shipped Projects"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label htmlFor="prof-focus" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Education / Focus
                      </label>
                      <input
                        id="prof-focus"
                        type="text"
                        maxLength={140}
                        value={portfolio.profile.educationOrFocus}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            profile: { ...prev.profile, educationOrFocus: e.target.value },
                          }))
                        }
                        placeholder="e.g., B.Tech CS"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  {/* Portrait Preset or URL */}
                  <div className="space-y-3 pt-2 border-t border-zinc-200">
                    <span className="block text-xs font-medium text-zinc-700">
                      Profile Photo
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      {PRESET_AVATARS.map((preset) => (
                        <button
                          key={preset.url}
                          type="button"
                          onClick={() =>
                            updateField((prev) => ({
                              ...prev,
                              profile: { ...prev.profile, avatarUrl: preset.url },
                            }))
                          }
                          className="px-3 py-2 rounded-lg border border-zinc-200 hover:border-zinc-300 text-xs text-zinc-700 cursor-pointer"
                        >
                          Use {preset.label}
                        </button>
                      ))}

                      {portfolio.profile.avatarUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            updateField((prev) => ({
                              ...prev,
                              profile: { ...prev.profile, avatarUrl: '' },
                            }))
                          }
                          className="px-3 py-2 text-xs text-zinc-500 hover:text-red-600 cursor-pointer"
                        >
                          Use Monogram Instead
                        </button>
                      )}
                    </div>
                    <input
                      type="url"
                      aria-label="Profile photo URL"
                      value={portfolio.profile.avatarUrl}
                      onChange={(e) =>
                        updateField((prev) => ({
                          ...prev,
                          profile: { ...prev.profile, avatarUrl: e.target.value },
                        }))
                      }
                      placeholder="Paste an https:// portrait image URL"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                    />
                  </div>
                </div>
              )}

              {/* Section 2: Skills & Stack */}
              {section === 'skills' && (
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-zinc-900">
                        Skills & Capabilities
                      </h2>
                      <p className="text-xs text-zinc-500 mt-1">
                        Group your real strengths by discipline so recruiters can scan them quickly.
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={aiLoadingTask === 'skills'}
                      onClick={() =>
                        handleAiAssist(
                          'skills',
                          `${portfolio.profile.bio}\nProjects: ${portfolio.projects
                            .map((p) => `${p.title} (${p.technologies.join(', ')})`)
                            .join('; ')}`,
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-blue-200 bg-blue-50 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      {aiLoadingTask === 'skills' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Suggest Skills</span>
                    </button>
                  </div>

                  {/* Add Skill Form */}
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        maxLength={60}
                        value={newSkillName}
                        onChange={(e) => setNewSkillName(e.target.value)}
                        placeholder="Skill name (e.g., React & TypeScript)"
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                      <input
                        type="text"
                        maxLength={50}
                        value={newSkillCategory}
                        onChange={(e) => setNewSkillCategory(e.target.value)}
                        placeholder="Category (e.g., Engineering)"
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                      <select
                        value={newSkillProficiency}
                        onChange={(e) => setNewSkillProficiency(e.target.value as SkillProficiency)}
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      >
                        <option value="Core">Core</option>
                        <option value="Advanced">Advanced</option>
                        <option value="Working">Working</option>
                      </select>
                      <input
                        type="text"
                        maxLength={24}
                        value={newSkillYears}
                        onChange={(e) => setNewSkillYears(e.target.value)}
                        placeholder="Duration (e.g., 2 yrs)"
                        className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                      <button
                        type="button"
                        onClick={handleAddSkill}
                        className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Skill</span>
                      </button>
                    </div>
                  </div>

                  {/* Skill List */}
                  {portfolio.skills.length === 0 ? (
                    <p className="text-sm text-zinc-500 py-6 text-center border border-dashed border-zinc-300 rounded-xl">
                      No skills added yet. Add your first skill above.
                    </p>
                  ) : (
                    <ul className="divide-y divide-zinc-200 border border-zinc-200 rounded-xl bg-white">
                      {portfolio.skills.map((skill) => {
                        const ev = evidenceOverview.bySkillId.get(skill.id);
                        const tierText =
                          ev?.tier === 'repo_checked'
                            ? 'Repo-checked'
                            : ev?.tier === 'evidence_attached'
                              ? `${ev.connectedProjects.length} project(s)`
                              : 'No proof linked';
                        return (
                          <li
                            key={skill.id}
                            className="px-4 py-3 flex items-center justify-between gap-4"
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-zinc-900 truncate">{skill.name}</p>
                              <p className="text-xs text-zinc-500">
                                {skill.category} · {skill.proficiency}
                                {skill.years ? ` · ${skill.years}` : ''} · {tierText}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label={`Remove ${skill.name}`}
                              onClick={() =>
                                updateField((prev) => removeSkillWithCascade(prev, skill.id))
                              }
                              className="p-2 text-zinc-400 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {/* Section 3: Projects & Evidence */}
              {section === 'projects' && (
                <div className="space-y-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="font-display text-xl font-semibold text-zinc-900">
                        Projects & Evidence
                      </h2>
                      <p className="text-xs text-zinc-500 mt-1">
                        Showcase concrete work with outcomes, technologies, and verifiable links.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddProject}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Project</span>
                    </button>
                  </div>

                  {/* Project Selector Tabs */}
                  {portfolio.projects.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {portfolio.projects.map((proj, index) => (
                        <button
                          key={proj.id}
                          type="button"
                          onClick={() => setSelectedProjectId(proj.id)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer max-w-[200px] truncate ${
                            selectedProjectId === proj.id
                              ? 'border-blue-600 bg-blue-50 text-blue-700'
                              : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                          }`}
                        >
                          {index + 1}. {proj.title || 'Untitled'}
                        </button>
                      ))}
                    </div>
                  )}

                  {activeProject ? (
                    <div className="space-y-4 pt-2 border-t border-zinc-200">
                      <div className="flex items-center justify-between gap-4">
                        <label className="inline-flex items-center gap-2 text-xs font-medium text-zinc-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={activeProject.featured}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, featured: e.target.checked } : p,
                                ),
                              }))
                            }
                            className="rounded border-zinc-300 text-blue-600"
                          />
                          <span>Feature as lead case study</span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            updateField((prev) => removeProjectWithCascade(prev, activeProject.id))
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete Project</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                            Project Title
                          </label>
                          <input
                            type="text"
                            maxLength={100}
                            value={activeProject.title}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, title: e.target.value } : p,
                                ),
                              }))
                            }
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                            Your Role
                          </label>
                          <input
                            type="text"
                            maxLength={80}
                            value={activeProject.role}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, role: e.target.value } : p,
                                ),
                              }))
                            }
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                            Category
                          </label>
                          <input
                            type="text"
                            maxLength={50}
                            value={activeProject.category}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, category: e.target.value } : p,
                                ),
                              }))
                            }
                            placeholder="e.g., Web Application"
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                            Year
                          </label>
                          <input
                            type="text"
                            maxLength={20}
                            value={activeProject.year}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, year: e.target.value } : p,
                                ),
                              }))
                            }
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-medium text-zinc-700">
                            Project Summary
                          </label>
                          <button
                            type="button"
                            disabled={aiLoadingTask === `project_summary-${activeProject.id}`}
                            onClick={() =>
                              handleAiAssist(
                                'project_summary',
                                `${activeProject.summary}\nOutcome: ${activeProject.outcome}\nStack: ${activeProject.technologies.join(', ')}`,
                                activeProject,
                              )
                            }
                            className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 cursor-pointer disabled:opacity-50"
                          >
                            {aiLoadingTask === `project_summary-${activeProject.id}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            <span>Polish with AI</span>
                          </button>
                        </div>
                        <textarea
                          rows={3}
                          maxLength={1200}
                          value={activeProject.summary}
                          onChange={(e) =>
                            updateField((prev) => ({
                              ...prev,
                              projects: prev.projects.map((p) =>
                                p.id === activeProject.id ? { ...p, summary: e.target.value } : p,
                              ),
                            }))
                          }
                          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                          Measurable Outcome
                        </label>
                        <input
                          type="text"
                          maxLength={300}
                          value={activeProject.outcome}
                          onChange={(e) =>
                            updateField((prev) => ({
                              ...prev,
                              projects: prev.projects.map((p) =>
                                p.id === activeProject.id ? { ...p, outcome: e.target.value } : p,
                              ),
                            }))
                          }
                          placeholder="e.g., Cut onboarding time by 45% across 200 users"
                          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                          Technologies (comma-separated)
                        </label>
                        <input
                          type="text"
                          value={activeProject.technologies.join(', ')}
                          onChange={(e) => {
                            const list = e.target.value
                              .split(',')
                              .map((s) => s.trim())
                              .filter(Boolean)
                              .slice(0, 12);
                            updateField((prev) => ({
                              ...prev,
                              projects: prev.projects.map((p) =>
                                p.id === activeProject.id ? { ...p, technologies: list } : p,
                              ),
                            }));
                          }}
                          placeholder="React, TypeScript, Firebase, Tailwind CSS"
                          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </div>

                      {/* Skill-to-Evidence Selector inside Project Editor */}
                      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-zinc-900">
                            Connected Portfolio Skills ({(activeProject.skillIds || []).length})
                          </span>
                          <button
                            type="button"
                            onClick={() => setSection('evidence')}
                            className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                          >
                            Open Evidence Map
                          </button>
                        </div>
                        <p className="text-xs text-zinc-500">
                          Select which declared portfolio skills this project proves.
                        </p>
                        {portfolio.skills.length === 0 ? (
                          <button
                            type="button"
                            onClick={() => setSection('skills')}
                            className="text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                          >
                            Add skills in Skills & Stack first
                          </button>
                        ) : (
                          <div className="flex flex-wrap gap-2">
                            {portfolio.skills.map((skill) => {
                              const linked = (activeProject.skillIds || []).includes(skill.id);
                              return (
                                <button
                                  key={skill.id}
                                  type="button"
                                  onClick={() =>
                                    updateField((prev) => ({
                                      ...prev,
                                      projects: prev.projects.map((p) => {
                                        if (p.id !== activeProject.id) return p;
                                        const current = p.skillIds || [];
                                        const nextSkillIds = linked
                                          ? current.filter((id) => id !== skill.id)
                                          : Array.from(new Set([...current, skill.id])).slice(0, 25);
                                        return { ...p, skillIds: nextSkillIds };
                                      }),
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                                    linked
                                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                                      : 'border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300'
                                  }`}
                                >
                                  {linked ? (
                                    <Check className="w-3 h-3 text-blue-600" aria-hidden="true" />
                                  ) : (
                                    <Plus className="w-3 h-3 text-zinc-400" aria-hidden="true" />
                                  )}
                                  <span>{skill.name}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                            Live Demo URL
                          </label>
                          <input
                            type="url"
                            value={activeProject.liveUrl}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, liveUrl: e.target.value } : p,
                                ),
                              }))
                            }
                            placeholder="https://..."
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                        </div>
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="text-xs font-medium text-zinc-700">
                              GitHub Repository URL
                            </label>
                            {activeProject.repoUrl.trim() && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEvidencePreFillRepoUrl(activeProject.repoUrl.trim());
                                  setSection('evidence');
                                }}
                                className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                              >
                                <GitBranch className="w-3 h-3" aria-hidden="true" />
                                <span>Analyze Repo</span>
                              </button>
                            )}
                          </div>
                          <input
                            type="url"
                            value={activeProject.repoUrl}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, repoUrl: e.target.value } : p,
                                ),
                              }))
                            }
                            placeholder="https://github.com/owner/repo"
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                        </div>
                      </div>

                      {/* Cover Image Selection */}
                      <div className="space-y-3 pt-2 border-t border-zinc-200">
                        <span className="block text-xs font-medium text-zinc-700">
                          Project Cover Image
                        </span>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {PRESET_COVERS.map((preset) => (
                            <button
                              key={preset.url}
                              type="button"
                              onClick={() =>
                                updateField((prev) => ({
                                  ...prev,
                                  projects: prev.projects.map((p) =>
                                    p.id === activeProject.id ? { ...p, coverImage: preset.url } : p,
                                  ),
                                }))
                              }
                              className={`px-2.5 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                                activeProject.coverImage === preset.url
                                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                                  : 'border-zinc-200 text-zinc-600 hover:border-zinc-300'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                        <div className="flex items-center gap-3">
                          <div className="w-20 h-14 rounded-lg overflow-hidden border border-zinc-200 shrink-0">
                            <SafeImage
                              src={activeProject.coverImage}
                              alt={activeProject.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <input
                            type="url"
                            aria-label="Cover image URL"
                            value={activeProject.coverImage}
                            onChange={(e) =>
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id ? { ...p, coverImage: e.target.value } : p,
                                ),
                              }))
                            }
                            placeholder="Or paste an https:// screenshot URL"
                            className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                        </div>
                      </div>

                      {/* Additional Evidence Screenshots */}
                      <div className="space-y-3 pt-2 border-t border-zinc-200">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-zinc-700">
                            Supporting Evidence Screenshots ({(activeProject.evidenceImages || []).length}/4)
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="url"
                            value={newEvidenceImageUrl}
                            onChange={(e) => setNewEvidenceImageUrl(e.target.value)}
                            placeholder="https://... additional screenshot or architecture diagram"
                            className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const safe = sanitizeExternalUrl(newEvidenceImageUrl);
                              if (!safe) return;
                              updateField((prev) => ({
                                ...prev,
                                projects: prev.projects.map((p) =>
                                  p.id === activeProject.id
                                    ? {
                                        ...p,
                                        evidenceImages: Array.from(
                                          new Set([...(p.evidenceImages || []), safe]),
                                        ).slice(0, 4),
                                      }
                                    : p,
                                ),
                              }));
                              setNewEvidenceImageUrl('');
                            }}
                            disabled={(activeProject.evidenceImages || []).length >= 4}
                            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer disabled:opacity-50 shrink-0"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Add</span>
                          </button>
                        </div>

                        {(activeProject.evidenceImages || []).length > 0 && (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                            {(activeProject.evidenceImages || []).map((imgUrl) => (
                              <div
                                key={imgUrl}
                                className="relative rounded-lg border border-zinc-200 overflow-hidden aspect-[4/3] bg-zinc-50"
                              >
                                <SafeImage
                                  src={imgUrl}
                                  alt={`${activeProject.title} supporting screenshot`}
                                  className="w-full h-full object-cover"
                                />
                                <button
                                  type="button"
                                  aria-label="Remove supporting screenshot"
                                  onClick={() =>
                                    updateField((prev) => ({
                                      ...prev,
                                      projects: prev.projects.map((p) =>
                                        p.id === activeProject.id
                                          ? {
                                              ...p,
                                              evidenceImages: (p.evidenceImages || []).filter(
                                                (item) => item !== imgUrl,
                                              ),
                                            }
                                          : p,
                                      ),
                                    }))
                                  }
                                  className="absolute top-1.5 right-1.5 p-1 rounded bg-zinc-950/75 text-white hover:bg-red-600 cursor-pointer"
                                >
                                  <Trash2 className="w-3 h-3" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-zinc-300 p-8 text-center">
                      <p className="text-sm text-zinc-500">
                        Click “Add Project” to showcase your first case study.
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Section 3B: Evidence Lab (Skill Map & GitHub Repository Analysis) */}
              {section === 'evidence' && (
                <EvidenceLab
                  user={user}
                  portfolio={portfolio}
                  onChangePortfolio={(next) => {
                    setDirty(true);
                    setStatusMessage(null);
                    onChangePortfolio(next);
                  }}
                  onPersistPortfolio={user ? handlePersistFromEvidenceLab : undefined}
                  onRequireAuth={(msg) => onRequireAuth(msg)}
                  onNavigateToProject={(projectId) => {
                    setSelectedProjectId(projectId);
                    setSection('projects');
                  }}
                  onNavigateToSkills={() => setSection('skills')}
                  initialRepoUrl={evidencePreFillRepoUrl}
                />
              )}

              {/* Section 3C: Dynamic Portfolio Health Score */}
              {section === 'health' && (
                <HealthScorePanel
                  portfolio={portfolio}
                  onNavigateSection={(target) => setSection(target)}
                />
              )}

              {/* Section 3D: Opportunity-Adaptive Portfolio Lab */}
              {section === 'opportunity' && (
                <OpportunityLab
                  user={user}
                  portfolio={portfolio}
                  onRequireAuth={(msg) => onRequireAuth(msg)}
                  onNavigateSection={(target) => setSection(target)}
                  onNavigatePublic={onNavigate}
                />
              )}

              {/* Section 3E: Client Engagement Analytics */}
              {section === 'analytics' && (
                <AnalyticsDashboard
                  user={user}
                  portfolio={portfolio}
                  onRequireAuth={(msg) => onRequireAuth(msg)}
                  onNavigateSection={(target) => setSection(target)}
                />
              )}

              {/* Section 4: Contact & Testimonials */}
              {section === 'contact' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-zinc-900">
                      Contact Links & Proof
                    </h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Make it effortless for clients and hiring managers to reach you.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Public Contact Email
                      </label>
                      <input
                        type="email"
                        maxLength={120}
                        value={portfolio.contact.email}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            contact: { ...prev.contact, email: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Primary Button Label
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={portfolio.contact.ctaLabel}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            contact: { ...prev.contact, ctaLabel: e.target.value },
                          }))
                        }
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                        GitHub URL
                      </label>
                      <input
                        type="url"
                        value={portfolio.contact.github}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            contact: { ...prev.contact, github: e.target.value },
                          }))
                        }
                        placeholder="https://github.com/username"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                        LinkedIn URL
                      </label>
                      <input
                        type="url"
                        value={portfolio.contact.linkedin}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            contact: { ...prev.contact, linkedin: e.target.value },
                          }))
                        }
                        placeholder="https://linkedin.com/in/username"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Dribbble / Behance URL
                      </label>
                      <input
                        type="url"
                        value={portfolio.contact.dribbble}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            contact: { ...prev.contact, dribbble: e.target.value },
                          }))
                        }
                        placeholder="https://dribbble.com/username"
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Personal Website / Booking Link
                      </label>
                      <input
                        type="url"
                        value={portfolio.contact.website}
                        onChange={(e) =>
                          updateField((prev) => ({
                            ...prev,
                            contact: { ...prev.contact, website: e.target.value },
                          }))
                        }
                        placeholder="https://..."
                        className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs font-mono-tabular focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  {/* Testimonials */}
                  <div className="pt-4 border-t border-zinc-200 space-y-4">
                    <h3 className="text-sm font-semibold text-zinc-900">
                      Client or Mentor Recommendations
                    </h3>
                    <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 space-y-3">
                      <textarea
                        rows={2}
                        maxLength={600}
                        value={newQuote}
                        onChange={(e) => setNewQuote(e.target.value)}
                        placeholder="Quote describing your work, reliability, and outcome..."
                        className="w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                      />
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <input
                          type="text"
                          value={newAuthor}
                          onChange={(e) => setNewAuthor(e.target.value)}
                          placeholder="Author Name"
                          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                        <input
                          type="text"
                          value={newAuthorRole}
                          onChange={(e) => setNewAuthorRole(e.target.value)}
                          placeholder="Role (e.g., Founder)"
                          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                        <input
                          type="text"
                          value={newAuthorOrg}
                          onChange={(e) => setNewAuthorOrg(e.target.value)}
                          placeholder="Organization"
                          className="rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={handleAddTestimonial}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-medium cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Recommendation</span>
                      </button>
                    </div>

                    {portfolio.testimonials.length > 0 && (
                      <ul className="space-y-2">
                        {portfolio.testimonials.map((t) => (
                          <li
                            key={t.id}
                            className="rounded-xl border border-zinc-200 p-3.5 flex items-start justify-between gap-3"
                          >
                            <div className="text-xs space-y-1">
                              <p className="text-zinc-800">“{t.quote}”</p>
                              <p className="text-zinc-500">
                                {t.author}
                                {t.role ? ` · ${t.role}` : ''}
                                {t.organization ? ` · ${t.organization}` : ''}
                              </p>
                            </div>
                            <button
                              type="button"
                              aria-label="Remove testimonial"
                              onClick={() =>
                                updateField((prev) => ({
                                  ...prev,
                                  testimonials: prev.testimonials.filter((item) => item.id !== t.id),
                                }))
                              }
                              className="p-1.5 text-zinc-400 hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}

              {/* Section 5: Publish & Public URL */}
              {section === 'publish' && (
                <div className="space-y-6">
                  <div>
                    <h2 className="font-display text-xl font-semibold text-zinc-900">
                      Publish & Unique Public URL
                    </h2>
                    <p className="text-xs text-zinc-500 mt-1">
                      Claim a unique URL handle atomically via Firestore transactions and publish live.
                    </p>
                  </div>

                  <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 space-y-4">
                    <div>
                      <label htmlFor="pub-slug" className="block text-xs font-medium text-zinc-700 mb-1.5">
                        Public URL Handle
                      </label>
                      <div className="flex items-center rounded-lg border border-zinc-300 bg-white overflow-hidden focus-within:ring-2 focus-within:ring-blue-600/20 focus-within:border-blue-600">
                        <span className="px-3 py-2 text-xs font-mono-tabular text-zinc-500 bg-zinc-50 border-r border-zinc-200">
                          /p/
                        </span>
                        <input
                          id="pub-slug"
                          type="text"
                          maxLength={60}
                          value={portfolio.slug}
                          onChange={(e) =>
                            updateField((prev) => ({
                              ...prev,
                              slug: normalizeSlug(e.target.value),
                            }))
                          }
                          className="flex-1 px-3 py-2 text-sm font-mono-tabular text-zinc-900 focus:outline-none"
                        />
                      </div>

                      <div className="mt-2 text-xs">
                        {slugStatus.checking ? (
                          <span className="text-zinc-500">Checking Firestore availability...</span>
                        ) : !slugStatus.valid ? (
                          <span className="text-red-600">{slugStatus.reason}</span>
                        ) : !slugStatus.available ? (
                          <span className="text-red-600">{slugStatus.reason}</span>
                        ) : (
                          <span className="text-emerald-700">
                            Available: {liveUrl}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-zinc-200 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={publishing || !slugStatus.valid || !slugStatus.available}
                        onClick={() => handleTogglePublish(!portfolio.published)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50 ${
                          portfolio.published
                            ? 'bg-zinc-900 hover:bg-zinc-800'
                            : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                      >
                        {publishing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>
                          {portfolio.published ? 'Unpublish Portfolio' : 'Save & Publish Live'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={copyLiveLink}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer"
                      >
                        {copiedLiveUrl ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Copied URL</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy Public URL</span>
                          </>
                        )}
                      </button>

                      {portfolio.published && user && (
                        <button
                          type="button"
                          onClick={() => onNavigate(`/p/${portfolio.slug}`)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer"
                        >
                          <span>Open Live Portfolio</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-zinc-200 p-5 flex items-center justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-medium text-zinc-900">Export Portable Backup</h3>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Download your portfolio data as a clean JSON file anytime.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportJson}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download JSON</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Live Preview Pane */}
        {viewMode !== 'editor' && (
          <div
            className={`${
              viewMode === 'split' ? 'lg:col-span-7 xl:col-span-7' : 'lg:col-span-12'
            } bg-zinc-100 overflow-y-auto max-h-[calc(100vh-140px)] p-4 sm:p-6`}
          >
            <div className="rounded-2xl border border-zinc-300 overflow-hidden shadow-sm">
              <div className="bg-white border-b border-zinc-200 px-4 py-2 flex items-center justify-between gap-4 text-xs text-zinc-500">
                <span className="font-mono-tabular truncate">{liveUrl}</span>
                <span>{portfolio.published ? 'Published Live' : 'Draft Preview'}</span>
              </div>
              <PortfolioRenderer portfolio={portfolio} isPreview />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
