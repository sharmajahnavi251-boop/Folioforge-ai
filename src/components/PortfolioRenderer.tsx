import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  GitBranch,
  GitCommit,
  GitFork,
  Loader2,
  Mail,
  MapPin,
  Printer,
  QrCode,
  Send,
  Star,
  Users,
  X,
} from 'lucide-react';
import { submitPublicClientInquiry } from '../lib/api';
import type {
  AnalyticsEventType,
  GitHubRepoEvidence,
  PortfolioAccent,
  PortfolioData,
  PortfolioProject,
} from '../types/portfolio';
import { computePortfolioEvidenceOverview, sanitizeExternalUrl } from '../types/portfolio';
import { PortfolioRepresentativeChat } from './PortfolioRepresentativeChat';
import { QrCodeCard } from './QrCodeCard';
import { SafeImage } from './SafeImage';

export interface TailoredViewBannerMeta {
  tailoredId: string;
  opportunityTitle: string;
  matchPercentage: number;
  evidenceBackedCount: number;
  totalRequiredSkills: number;
}

interface PortfolioRendererProps {
  portfolio: PortfolioData;
  isPreview?: boolean;
  onBackToBuilder?: () => void;
  tailoredMeta?: TailoredViewBannerMeta;
  onTrackEvent?: (
    eventType: AnalyticsEventType,
    targetId?: string,
    targetLabel?: string,
  ) => void;
}

const ACCENT_MAP: Record<
  PortfolioAccent,
  {
    buttonBg: string;
    buttonHover: string;
    textAccent: string;
    darkTextAccent: string;
    ringFocus: string;
  }
> = {
  cobalt: {
    buttonBg: 'bg-blue-600',
    buttonHover: 'hover:bg-blue-700',
    textAccent: 'text-blue-600',
    darkTextAccent: 'text-blue-400',
    ringFocus: 'focus-visible:ring-blue-600',
  },
  emerald: {
    buttonBg: 'bg-emerald-700',
    buttonHover: 'hover:bg-emerald-800',
    textAccent: 'text-emerald-700',
    darkTextAccent: 'text-emerald-400',
    ringFocus: 'focus-visible:ring-emerald-600',
  },
  amber: {
    buttonBg: 'bg-amber-700',
    buttonHover: 'hover:bg-amber-800',
    textAccent: 'text-amber-700',
    darkTextAccent: 'text-amber-400',
    ringFocus: 'focus-visible:ring-amber-600',
  },
  crimson: {
    buttonBg: 'bg-rose-700',
    buttonHover: 'hover:bg-rose-800',
    textAccent: 'text-rose-700',
    darkTextAccent: 'text-rose-400',
    ringFocus: 'focus-visible:ring-rose-600',
  },
};

export function PortfolioRenderer({
  portfolio,
  isPreview = false,
  onBackToBuilder,
  tailoredMeta,
  onTrackEvent,
}: PortfolioRendererProps) {
  const isTerminal = portfolio.template === 'terminal';
  const isMinimal = portfolio.template === 'minimal';
  const isNoir = portfolio.template === 'noir' || isTerminal;
  const headingFontClass = isTerminal
    ? 'font-mono-heading tracking-tight'
    : isMinimal
      ? 'font-sans tracking-tight'
      : 'font-display tracking-tight';
  const accent = ACCENT_MAP[portfolio.accent] || ACCENT_MAP.cobalt;

  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [filterBySkillId, setFilterBySkillId] = useState<string | null>(null);
  const [activeProject, setActiveProject] = useState<PortfolioProject | null>(null);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [showQrPanel, setShowQrPanel] = useState(false);

  // Client inquiry form state
  const [inqName, setInqName] = useState('');
  const [inqEmail, setInqEmail] = useState('');
  const [inqCompany, setInqCompany] = useState('');
  const [inqScope, setInqScope] = useState('');
  const [inqBudget, setInqBudget] = useState('');
  const [inqMessage, setInqMessage] = useState('');
  const [inqWebsite, setInqWebsite] = useState('');
  const [inqSubmitting, setInqSubmitting] = useState(false);
  const [inqError, setInqError] = useState<string | null>(null);
  const [inqSuccess, setInqSuccess] = useState<string | null>(null);

  const evidenceOverview = useMemo(() => computePortfolioEvidenceOverview(portfolio), [portfolio]);

  const skillNameById = useMemo(
    () => new Map(portfolio.skills.map((s) => [s.id, s.name])),
    [portfolio.skills],
  );

  const getProjectGithubSnapshot = (project: PortfolioProject): GitHubRepoEvidence | null => {
    const list = portfolio.githubEvidence || [];
    const byId = list.find((ev) => ev.projectId && ev.projectId === project.id);
    if (byId) return byId;
    const cleanRepo = sanitizeExternalUrl(project.repoUrl).toLowerCase();
    if (!cleanRepo) return null;
    return list.find((ev) => ev.repoUrl.toLowerCase() === cleanRepo) || null;
  };

  const categories = useMemo(() => {
    const unique = Array.from(
      new Set(portfolio.projects.map((p) => p.category.trim()).filter(Boolean)),
    );
    return ['All', ...unique];
  }, [portfolio.projects]);

  const filteredProjects = useMemo(() => {
    return portfolio.projects.filter((p) => {
      const catOk = selectedCategory === 'All' || p.category.trim() === selectedCategory;
      const skillOk = !filterBySkillId || (p.skillIds || []).includes(filterBySkillId);
      return catOk && skillOk;
    });
  }, [portfolio.projects, selectedCategory, filterBySkillId]);

  const groupedSkills = useMemo(() => {
    const groups = new Map<string, typeof portfolio.skills>();
    for (const skill of portfolio.skills) {
      const cat = skill.category.trim() || 'Core Skills';
      const existing = groups.get(cat) || [];
      existing.push(skill);
      groups.set(cat, existing);
    }
    return Array.from(groups.entries());
  }, [portfolio.skills]);

  const selectedSkillRecord = selectedSkillId
    ? evidenceOverview.bySkillId.get(selectedSkillId) || null
    : null;

  const activeProjectGithub = activeProject ? getProjectGithubSnapshot(activeProject) : null;

  useEffect(() => {
    if (!activeProject) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveProject(null);
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [activeProject]);

  const publicUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/p/${portfolio.slug}`
      : `/p/${portfolio.slug}`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      setCopiedUrl(false);
    }
  };

  const contactLinks = [
    { label: 'Website', href: sanitizeExternalUrl(portfolio.contact.website) },
    { label: 'GitHub', href: sanitizeExternalUrl(portfolio.contact.github) },
    { label: 'LinkedIn', href: sanitizeExternalUrl(portfolio.contact.linkedin) },
    { label: 'Dribbble', href: sanitizeExternalUrl(portfolio.contact.dribbble) },
    { label: 'X / Twitter', href: sanitizeExternalUrl(portfolio.contact.twitter) },
    { label: 'Schedule Call', href: sanitizeExternalUrl(portfolio.contact.bookingUrl) },
  ].filter((item) => Boolean(item.href));

  const initials = portfolio.profile.fullName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  const handleInquirySubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isPreview) return;
    setInqError(null);
    setInqSuccess(null);
    if (inqName.trim().length < 2) {
      setInqError('Please enter your name.');
      return;
    }
    if (!inqEmail.trim().includes('@')) {
      setInqError('Please enter a valid work or personal email address.');
      return;
    }
    if (inqMessage.trim().length < 10) {
      setInqError('Please share a brief message (at least 10 characters).');
      return;
    }

    setInqSubmitting(true);
    try {
      const res = await submitPublicClientInquiry({
        slug: portfolio.slug,
        senderName: inqName.trim(),
        senderEmail: inqEmail.trim(),
        companyOrRole: inqCompany.trim(),
        projectScope: inqScope.trim(),
        budgetOrTimeline: inqBudget.trim(),
        message: inqMessage.trim(),
        website: inqWebsite,
      });
      onTrackEvent?.('contact_click', 'inquiry-form', 'Submitted Inquiry Form');
      setInqSuccess(
        res.note ||
          `Inquiry delivered to ${res.recipientName || portfolio.profile.fullName}'s private Studio inbox.`,
      );
      setInqName('');
      setInqEmail('');
      setInqCompany('');
      setInqScope('');
      setInqBudget('');
      setInqMessage('');
    } catch (err) {
      setInqError(
        err instanceof Error ? err.message : 'Unable to send your inquiry right now.',
      );
    } finally {
      setInqSubmitting(false);
    }
  };

  return (
    <div
      className={`min-h-screen transition-colors ${
        isTerminal
          ? 'bg-[#0B1120] text-slate-100'
          : isNoir
            ? 'bg-[#09090B] text-zinc-100'
            : isMinimal
              ? 'bg-white text-zinc-950'
              : 'bg-[#FAF9F6] text-zinc-900'
      }`}
    >
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header
        className={`border-b ${
          isTerminal
            ? 'border-slate-800 bg-[#0B1120]/95'
            : isNoir
              ? 'border-zinc-800 bg-[#09090B]/95'
              : isMinimal
                ? 'border-zinc-900 bg-white/95'
                : 'border-zinc-200 bg-[#FAF9F6]/95'
        } ${isPreview ? '' : 'sticky top-0 z-30 backdrop-blur-sm'} no-print`}
      >
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#overview"
            onClick={(e) => {
              if (isPreview) e.preventDefault();
            }}
            className={`${headingFontClass} text-lg font-semibold whitespace-nowrap shrink-0`}
          >
            {portfolio.profile.fullName}
          </a>

          <nav
            aria-label="Portfolio sections"
            className={`hidden md:flex items-center gap-6 text-sm font-medium ${
              isNoir ? 'text-zinc-400' : 'text-zinc-600'
            }`}
          >
            <a
              href="#overview"
              className={`whitespace-nowrap shrink-0 transition-colors ${
                isNoir ? 'hover:text-white' : 'hover:text-zinc-900'
              }`}
            >
              Overview
            </a>
            <a
              href="#works"
              className={`whitespace-nowrap shrink-0 transition-colors ${
                isNoir ? 'hover:text-white' : 'hover:text-zinc-900'
              }`}
            >
              Works
            </a>
            <a
              href="#capabilities"
              className={`whitespace-nowrap shrink-0 transition-colors ${
                isNoir ? 'hover:text-white' : 'hover:text-zinc-900'
              }`}
            >
              Capabilities
            </a>
            <a
              href="#contact"
              className={`whitespace-nowrap shrink-0 transition-colors ${
                isNoir ? 'hover:text-white' : 'hover:text-zinc-900'
              }`}
            >
              Contact
            </a>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {!isPreview && (
              <>
                <button
                  type="button"
                  onClick={() => window.print()}
                  title="Download printable PDF"
                  className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    isNoir
                      ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-900'
                      : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowQrPanel((prev) => !prev)}
                  title="Show scannable QR code"
                  aria-expanded={showQrPanel}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                    isNoir
                      ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-900'
                      : 'border-zinc-300 text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>QR</span>
                </button>
              </>
            )}

            {onBackToBuilder && !isPreview ? (
              <button
                type="button"
                onClick={onBackToBuilder}
                className={`px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${accent.buttonBg} ${accent.buttonHover}`}
              >
                Edit in Studio
              </button>
            ) : (
              <a
                href="#contact"
                onClick={() =>
                  onTrackEvent?.('contact_click', 'header-cta', portfolio.contact.ctaLabel || 'Header CTA')
                }
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white rounded-lg transition-colors whitespace-nowrap shrink-0 ${accent.buttonBg} ${accent.buttonHover}`}
              >
                <span>{portfolio.contact.ctaLabel || 'Get in Touch'}</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-12 sm:py-16 space-y-16 sm:space-y-24">
        {tailoredMeta && (
          <div
            className={`rounded-xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
              isNoir
                ? 'border-zinc-800 bg-zinc-900/70 text-zinc-200'
                : 'border-zinc-200 bg-white text-zinc-800'
            }`}
          >
            <div>
              <span className={isNoir ? 'text-zinc-400' : 'text-zinc-500'}>
                Opportunity-Tailored Portfolio:{' '}
              </span>
              <strong className="font-semibold">{tailoredMeta.opportunityTitle}</strong>
            </div>
            <span className="font-mono-tabular font-semibold">
              {tailoredMeta.matchPercentage}% evidence match ({tailoredMeta.evidenceBackedCount}/
              {tailoredMeta.totalRequiredSkills} required skills backed)
            </span>
          </div>
        )}
        {/* Hero Split */}
        <section id="overview" className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-7 flex flex-col justify-between gap-8">
            <div className="space-y-5">
              {/* Unboxed typographic metadata (Zero-Pill Discipline) */}
              <div
                className={`flex flex-wrap items-center gap-2 text-xs font-medium ${
                  isNoir ? 'text-zinc-400' : 'text-zinc-600'
                }`}
              >
                <span>{portfolio.profile.headline || 'Independent Creator'}</span>
                {portfolio.profile.location && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                      {portfolio.profile.location}
                    </span>
                  </>
                )}
              </div>

              <h1
                className={`${headingFontClass} text-4xl sm:text-5xl font-semibold leading-[1.08]`}
                style={{ textWrap: 'balance' }}
              >
                {portfolio.profile.tagline ||
                  `Building thoughtful digital products with precision and clarity.`}
              </h1>

              {portfolio.profile.bio && (
                <p
                  className={`text-base sm:text-lg leading-relaxed max-w-2xl ${
                    isNoir ? 'text-zinc-300' : 'text-zinc-600'
                  }`}
                >
                  {portfolio.profile.bio}
                </p>
              )}
            </div>

            <div className="space-y-4">
              {portfolio.profile.availability && (
                <p
                  className={`text-xs font-medium ${
                    isNoir ? accent.darkTextAccent : accent.textAccent
                  }`}
                >
                  {portfolio.profile.availability}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-4">
                <a
                  href="#contact"
                  onClick={() =>
                    onTrackEvent?.('contact_click', 'hero-cta', portfolio.contact.ctaLabel || 'Hero CTA')
                  }
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium text-white transition-colors whitespace-nowrap ${accent.buttonBg} ${accent.buttonHover}`}
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>{portfolio.contact.ctaLabel || 'Start a Conversation'}</span>
                </a>
                <a
                  href="#works"
                  className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap ${
                    isNoir
                      ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-900'
                      : 'border-zinc-300 text-zinc-800 hover:bg-zinc-100'
                  }`}
                >
                  <span>Explore Selected Works</span>
                </a>
              </div>
            </div>
          </div>

          {/* Right Column Visual Container matching height */}
          <div className="lg:col-span-5">
            <div
              className={`h-full min-h-[320px] rounded-2xl overflow-hidden border ${
                isNoir ? 'border-zinc-800 bg-zinc-900' : 'border-zinc-200 bg-white'
              }`}
            >
              {portfolio.profile.avatarUrl ? (
                <SafeImage
                  src={portfolio.profile.avatarUrl}
                  alt={`Portrait of ${portfolio.profile.fullName}`}
                  fallbackLabel={portfolio.profile.fullName}
                  darkSurface={isNoir}
                  className="w-full h-full min-h-[320px] max-h-[460px] object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[320px] flex flex-col items-center justify-center p-10 text-center">
                  <div
                    className={`w-24 h-24 rounded-2xl flex items-center justify-center font-display text-3xl font-semibold mb-4 ${
                      isNoir ? 'bg-zinc-800 text-zinc-100' : 'bg-zinc-100 text-zinc-800'
                    }`}
                  >
                    {initials || 'FP'}
                  </div>
                  <p className={`${headingFontClass} text-xl font-medium`}>{portfolio.profile.fullName}</p>
                  <p className={`text-sm mt-1 ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    {portfolio.profile.headline}
                  </p>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Full-Width Key Credentials Strip below Hero Split */}
        <section
          aria-label="Portfolio highlights"
          className={`grid grid-cols-1 sm:grid-cols-3 gap-6 py-6 border-y ${
            isNoir ? 'border-zinc-800' : 'border-zinc-200'
          }`}
        >
          <div>
            <p className={`text-xs font-medium ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Experience
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {portfolio.profile.experienceYears || 'Early Career'}
            </p>
          </div>
          <div>
            <p className={`text-xs font-medium ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Project Evidence
            </p>
            <p className="mt-1 text-lg font-semibold tabular-nums">
              {portfolio.profile.completedProjectsLabel ||
                `${portfolio.projects.length} Selected Projects`}
            </p>
          </div>
          <div>
            <p className={`text-xs font-medium ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Discipline & Focus
            </p>
            <p className="mt-1 text-lg font-semibold">
              {portfolio.profile.educationOrFocus || portfolio.profile.headline}
            </p>
          </div>
        </section>

        {/* Selected Works / Project Evidence */}
        <section id="works" className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className={`${headingFontClass} text-2xl sm:text-3xl font-semibold tracking-tight`}>
                Selected Works
              </h2>
              <p className={`mt-1.5 text-sm ${isNoir ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Real projects, measurable outcomes, and verifiable links. Click any project to read full details.
              </p>
            </div>

            {categories.length > 1 && (
              <div
                className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg ${
                  isNoir ? 'bg-zinc-900 border border-zinc-800' : 'bg-zinc-100'
                }`}
              >
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      selectedCategory === cat
                        ? isNoir
                          ? 'bg-zinc-800 text-white'
                          : 'bg-white text-zinc-900 shadow-xs'
                        : isNoir
                          ? 'text-zinc-400 hover:text-zinc-200'
                          : 'text-zinc-600 hover:text-zinc-900'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filterBySkillId && (
            <div
              className={`rounded-xl border px-4 py-2.5 flex items-center justify-between gap-4 text-xs ${
                isNoir
                  ? 'border-zinc-800 bg-zinc-900/70 text-zinc-300'
                  : 'border-zinc-200 bg-white text-zinc-700'
              }`}
            >
              <span>
                Filtered by connected skill:{' '}
                <strong className={isNoir ? 'text-white' : 'text-zinc-900'}>
                  {skillNameById.get(filterBySkillId) || 'Selected Skill'}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => setFilterBySkillId(null)}
                className={`font-medium underline underline-offset-4 cursor-pointer ${
                  isNoir ? accent.darkTextAccent : accent.textAccent
                }`}
              >
                Clear skill filter
              </button>
            </div>
          )}

          {filteredProjects.length === 0 ? (
            <div
              className={`rounded-2xl border p-10 text-center ${
                isNoir ? 'border-zinc-800 bg-zinc-900/50 text-zinc-400' : 'border-zinc-200 bg-white text-zinc-500'
              }`}
            >
              <p className="text-sm">No projects match this filter yet.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              {filteredProjects.map((project, idx) => (
                <article
                  key={project.id}
                  className={`group rounded-2xl border overflow-hidden transition-colors flex flex-col ${
                    isNoir
                      ? 'border-zinc-800 bg-[#111114] hover:border-zinc-700'
                      : 'border-zinc-200 bg-white hover:border-zinc-300'
                  } ${project.featured && idx === 0 && filteredProjects.length > 2 ? 'md:col-span-2 lg:grid lg:grid-cols-12' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onTrackEvent?.('project_click', project.id, project.title);
                      setActiveProject(project);
                    }}
                    className={`block text-left overflow-hidden cursor-pointer ${
                      project.featured && idx === 0 && filteredProjects.length > 2
                        ? 'lg:col-span-6 aspect-[4/3] lg:aspect-auto lg:h-full'
                        : 'aspect-[4/3] w-full'
                    }`}
                  >
                    <SafeImage
                      src={project.coverImage}
                      alt={project.title}
                      fallbackLabel={project.title}
                      darkSurface={isNoir}
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  </button>

                  <div
                    className={`p-6 sm:p-7 flex flex-col justify-between gap-5 ${
                      project.featured && idx === 0 && filteredProjects.length > 2
                        ? 'lg:col-span-6'
                        : 'flex-1'
                    }`}
                  >
                    <div className="space-y-3">
                      {/* Clean unboxed metadata */}
                      <div
                        className={`flex flex-wrap items-center gap-2 text-xs font-medium ${
                          isNoir ? 'text-zinc-400' : 'text-zinc-500'
                        }`}
                      >
                        {project.category && <span>{project.category}</span>}
                        {project.category && project.role && <span aria-hidden="true">·</span>}
                        {project.role && <span>{project.role}</span>}
                        {project.year && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{project.year}</span>
                          </>
                        )}
                      </div>

                      <h3 className={`${headingFontClass} text-xl sm:text-2xl font-semibold tracking-tight`}>
                        <button
                          type="button"
                          onClick={() => {
                            onTrackEvent?.('project_click', project.id, project.title);
                            setActiveProject(project);
                          }}
                          className="text-left hover:underline underline-offset-4 cursor-pointer"
                        >
                          {project.title}
                        </button>
                      </h3>

                      <p
                        className={`text-sm leading-relaxed ${
                          isNoir ? 'text-zinc-300' : 'text-zinc-600'
                        }`}
                      >
                        {project.summary}
                      </p>

                      {project.outcome && (
                        <p
                          className={`text-sm font-medium ${
                            isNoir ? accent.darkTextAccent : accent.textAccent
                          }`}
                        >
                          Outcome: {project.outcome}
                        </p>
                      )}
                    </div>

                    <div
                      className={`pt-4 border-t flex flex-wrap items-center justify-between gap-4 ${
                        isNoir ? 'border-zinc-800' : 'border-zinc-100'
                      }`}
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div
                          className={`text-xs ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}
                        >
                          {project.technologies.join(' · ')}
                        </div>
                        {(() => {
                          const linkedNames = (project.skillIds || [])
                            .map((id) => skillNameById.get(id))
                            .filter((n): n is string => Boolean(n));
                          const gh = getProjectGithubSnapshot(project);
                          if (linkedNames.length === 0 && !gh) return null;
                          return (
                            <div
                              className={`text-xs flex flex-wrap items-center gap-2 ${
                                isNoir ? 'text-zinc-400' : 'text-zinc-600'
                              }`}
                            >
                              {linkedNames.length > 0 && (
                                <span>Proves: {linkedNames.slice(0, 3).join(', ')}{linkedNames.length > 3 ? ` +${linkedNames.length - 3}` : ''}</span>
                              )}
                              {gh && (
                                <>
                                  {linkedNames.length > 0 && <span aria-hidden="true">·</span>}
                                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                                    <GitBranch className="w-3 h-3" aria-hidden="true" />
                                    {gh.repoFullName} ({gh.stars}★)
                                  </span>
                                </>
                              )}
                            </div>
                          );
                        })()}
                      </div>

                      <div className="flex items-center gap-4 text-xs font-medium shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onTrackEvent?.('project_click', project.id, project.title);
                            setActiveProject(project);
                          }}
                          className={`inline-flex items-center gap-1 cursor-pointer ${
                            isNoir ? 'text-zinc-200 hover:text-white' : 'text-zinc-900 hover:text-blue-600'
                          }`}
                        >
                          <span>Case Study</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Capabilities & Skills */}
        <section id="capabilities" className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className={`${headingFontClass} text-2xl sm:text-3xl font-semibold tracking-tight`}>
                Skills & Capabilities
              </h2>
              <p className={`mt-1.5 text-sm ${isNoir ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Click any skill to inspect connected project evidence and analyzed GitHub repositories.
              </p>
            </div>
            {evidenceOverview.totalSkills > 0 && (
              <p
                className={`text-xs font-medium tabular-nums shrink-0 ${
                  isNoir ? 'text-zinc-400' : 'text-zinc-600'
                }`}
              >
                {evidenceOverview.coveredCount}/{evidenceOverview.totalSkills} skills backed by project proof ({evidenceOverview.coveragePercent}%)
              </p>
            )}
          </div>

          {groupedSkills.length === 0 ? (
            <p className={`text-sm ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
              Add your skills in the Studio to display them here.
            </p>
          ) : (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                {groupedSkills.map(([category, items]) => (
                  <div
                    key={category}
                    className={`rounded-2xl border p-6 space-y-4 ${
                      isNoir ? 'border-zinc-800 bg-[#111114]' : 'border-zinc-200 bg-white'
                    }`}
                  >
                    <h3 className="text-sm font-semibold tracking-tight">{category}</h3>
                    <ul className={`divide-y ${isNoir ? 'divide-zinc-800' : 'divide-zinc-100'}`}>
                      {items.map((skill) => {
                        const record = evidenceOverview.bySkillId.get(skill.id);
                        const isSelected = selectedSkillId === skill.id;
                        const evidenceLabel =
                          record?.tier === 'repo_checked'
                            ? 'Repo-checked'
                            : record?.tier === 'evidence_attached'
                              ? `${record.connectedProjects.length} project${record.connectedProjects.length === 1 ? '' : 's'}`
                              : 'Declared';
                        return (
                          <li key={skill.id} className="py-2 first:pt-0 last:pb-0">
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedSkillId((prev) => (prev === skill.id ? null : skill.id))
                              }
                              className={`w-full py-1.5 px-2 -mx-2 rounded-lg flex items-center justify-between gap-4 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? isNoir
                                    ? 'bg-zinc-800 text-white'
                                    : 'bg-zinc-100 text-zinc-900'
                                  : isNoir
                                    ? 'hover:bg-zinc-900'
                                    : 'hover:bg-zinc-50'
                              }`}
                            >
                              <span className="text-sm font-medium">{skill.name}</span>
                              <span
                                className={`text-xs tabular-nums shrink-0 ${
                                  record?.tier === 'repo_checked'
                                    ? isNoir
                                      ? accent.darkTextAccent
                                      : accent.textAccent
                                    : isNoir
                                      ? 'text-zinc-400'
                                      : 'text-zinc-500'
                                }`}
                              >
                                {skill.proficiency}
                                {skill.years ? ` · ${skill.years}` : ''} · {evidenceLabel}
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>

              {selectedSkillRecord && (
                <div
                  className={`rounded-2xl border p-6 sm:p-7 space-y-5 ${
                    isNoir ? 'border-zinc-800 bg-[#111114]' : 'border-zinc-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div
                        className={`text-xs font-medium ${
                          isNoir ? 'text-zinc-400' : 'text-zinc-500'
                        }`}
                      >
                        {selectedSkillRecord.skill.category} · {selectedSkillRecord.skill.proficiency} ·{' '}
                        {selectedSkillRecord.tier === 'repo_checked'
                          ? 'Repository-checked via GitHub REST API'
                          : selectedSkillRecord.tier === 'evidence_attached'
                            ? 'Project evidence attached'
                            : 'Declared skill (no connected project proof yet)'}
                      </div>
                      <h3 className={`${headingFontClass} text-xl font-semibold mt-1`}>
                        Evidence for {selectedSkillRecord.skill.name}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3">
                      {selectedSkillRecord.connectedProjects.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setFilterBySkillId(selectedSkillRecord.skill.id);
                            document.getElementById('works')?.scrollIntoView({ behavior: 'smooth' });
                          }}
                          className={`text-xs font-medium underline underline-offset-4 cursor-pointer ${
                            isNoir ? accent.darkTextAccent : accent.textAccent
                          }`}
                        >
                          Filter works by this skill
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedSkillId(null)}
                        aria-label="Close skill evidence panel"
                        className={`p-1.5 rounded-lg cursor-pointer ${
                          isNoir ? 'text-zinc-400 hover:bg-zinc-800' : 'text-zinc-500 hover:bg-zinc-100'
                        }`}
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {selectedSkillRecord.connectedProjects.length === 0 &&
                  selectedSkillRecord.matchedRepos.length === 0 ? (
                    <p className={`text-sm ${isNoir ? 'text-zinc-400' : 'text-zinc-600'}`}>
                      This skill is currently declared on the portfolio without linked project case
                      studies or analyzed repositories yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {selectedSkillRecord.connectedProjects.map((proj) => (
                        <div
                          key={proj.id}
                          className={`rounded-xl border p-4 space-y-2 ${
                            isNoir ? 'border-zinc-800 bg-zinc-900/50' : 'border-zinc-200 bg-zinc-50/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-semibold">{proj.title}</p>
                            <button
                              type="button"
                              onClick={() => {
                                onTrackEvent?.('project_click', proj.id, proj.title);
                                setActiveProject(proj);
                              }}
                              className={`text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                                isNoir ? accent.darkTextAccent : accent.textAccent
                              }`}
                            >
                              <span>Case Study</span>
                              <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                            </button>
                          </div>
                          {proj.outcome && (
                            <p className={`text-xs ${isNoir ? 'text-zinc-300' : 'text-zinc-700'}`}>
                              Outcome: {proj.outcome}
                            </p>
                          )}
                          <div
                            className={`text-xs flex flex-wrap gap-3 ${
                              isNoir ? 'text-zinc-400' : 'text-zinc-500'
                            }`}
                          >
                            {sanitizeExternalUrl(proj.liveUrl) && (
                              <a
                                href={sanitizeExternalUrl(proj.liveUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  onTrackEvent?.('project_click', proj.id, `${proj.title} (Live)`)
                                }
                                className="hover:underline inline-flex items-center gap-1"
                              >
                                <span>Live Demo</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                            {sanitizeExternalUrl(proj.repoUrl) && (
                              <a
                                href={sanitizeExternalUrl(proj.repoUrl)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  onTrackEvent?.('github_click', proj.id, `${proj.title} Repo`)
                                }
                                className="hover:underline inline-flex items-center gap-1"
                              >
                                <span>Repository</span>
                                <ExternalLink className="w-3 h-3" aria-hidden="true" />
                              </a>
                            )}
                          </div>
                        </div>
                      ))}

                      {selectedSkillRecord.matchedRepos.map((repo) => (
                        <div
                          key={repo.id}
                          className={`rounded-xl border p-4 space-y-2 ${
                            isNoir ? 'border-zinc-800 bg-zinc-900/50' : 'border-zinc-200 bg-zinc-50/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <a
                              href={sanitizeExternalUrl(repo.repoUrl)}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={() =>
                                onTrackEvent?.('github_click', repo.id, repo.repoFullName)
                              }
                              className="text-sm font-semibold font-mono-tabular hover:underline inline-flex items-center gap-1.5"
                            >
                              <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>{repo.repoFullName}</span>
                            </a>
                            <span
                              className={`text-xs font-mono-tabular ${
                                isNoir ? 'text-zinc-400' : 'text-zinc-500'
                              }`}
                            >
                              {repo.stars}★ · {repo.totalCommits} commits
                            </span>
                          </div>
                          {repo.languages.length > 0 && (
                            <p className={`text-xs ${isNoir ? 'text-zinc-400' : 'text-zinc-600'}`}>
                              {repo.languages
                                .slice(0, 4)
                                .map((l) => `${l.name} ${l.percentage}%`)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Client / Mentor Testimonials */}
        {portfolio.testimonials.length > 0 && (
          <section className="space-y-6">
            <h2 className={`${headingFontClass} text-2xl font-semibold tracking-tight`}>
              Recommendations
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {portfolio.testimonials.map((item) => (
                <blockquote
                  key={item.id}
                  className={`rounded-2xl border p-6 sm:p-7 space-y-4 ${
                    isNoir ? 'border-zinc-800 bg-[#111114]' : 'border-zinc-200 bg-white'
                  }`}
                >
                  <p className={`text-sm sm:text-base leading-relaxed ${isNoir ? 'text-zinc-200' : 'text-zinc-700'}`}>
                    “{item.quote}”
                  </p>
                  <footer className={`text-xs ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    <span className={`font-semibold ${isNoir ? 'text-zinc-200' : 'text-zinc-900'}`}>
                      {item.author}
                    </span>
                    {item.role && <span> · {item.role}</span>}
                    {item.organization && <span> · {item.organization}</span>}
                  </footer>
                </blockquote>
              ))}
            </div>
          </section>
        )}

        {/* Contact & Zero-Login Client Inquiry Section */}
        <section
          id="contact"
          className={`rounded-2xl border p-8 sm:p-10 space-y-8 ${
            isTerminal
              ? 'border-slate-800 bg-slate-900/70'
              : isNoir
                ? 'border-zinc-800 bg-[#111114]'
                : isMinimal
                  ? 'border-zinc-900 bg-white'
                  : 'border-zinc-200 bg-white'
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2 className={`${headingFontClass} text-2xl sm:text-3xl font-semibold`}>
                Let’s work together
              </h2>
              <p className={`text-sm leading-relaxed ${isNoir ? 'text-zinc-400' : 'text-zinc-600'}`}>
                Send a direct project inquiry below (no login required) or reach out via external
                links.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 no-print">
              {portfolio.contact.email && (
                <a
                  href={`mailto:${portfolio.contact.email}`}
                  onClick={() =>
                    onTrackEvent?.('contact_click', 'email', portfolio.contact.email)
                  }
                  className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium text-white transition-colors whitespace-nowrap ${accent.buttonBg} ${accent.buttonHover}`}
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  <span>{portfolio.contact.email}</span>
                </a>
              )}
              <button
                type="button"
                onClick={handleCopyUrl}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                  isNoir
                    ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                    : 'border-zinc-300 text-zinc-800 hover:bg-zinc-50'
                }`}
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    <span>Link Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" aria-hidden="true" />
                    <span>Copy Portfolio URL</span>
                  </>
                )}
              </button>
              {!isPreview && (
                <>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      isNoir
                        ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                        : 'border-zinc-300 text-zinc-800 hover:bg-zinc-50'
                    }`}
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    <span>Download PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowQrPanel((prev) => !prev)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                      isNoir
                        ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                        : 'border-zinc-300 text-zinc-800 hover:bg-zinc-50'
                    }`}
                  >
                    <QrCode className="w-4 h-4" aria-hidden="true" />
                    <span>{showQrPanel ? 'Hide QR' : 'QR Share'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {showQrPanel && !isPreview && (
            <div className="no-print">
              <QrCodeCard
                url={publicUrl}
                label={`Share ${portfolio.profile.fullName}'s portfolio`}
                darkSurface={isNoir}
              />
            </div>
          )}

          {/* Direct Client Inquiry Form */}
          <form
            onSubmit={handleInquirySubmit}
            className={`no-print pt-6 border-t space-y-4 ${
              isNoir ? 'border-zinc-800' : 'border-zinc-100'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Direct Project / Role Inquiry</h3>
              {isPreview && (
                <span className={`text-xs ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                  Preview mode — live visitors submit messages to your Studio Inbox here
                </span>
              )}
            </div>

            {/* Honeypot anti-spam field */}
            <div className="hidden" aria-hidden="true">
              <label htmlFor="inq-website">Website</label>
              <input
                id="inq-website"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={inqWebsite}
                onChange={(e) => setInqWebsite(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label
                  htmlFor="inq-name"
                  className={`block text-xs font-medium mb-1 ${
                    isNoir ? 'text-zinc-300' : 'text-zinc-700'
                  }`}
                >
                  Your Name *
                </label>
                <input
                  id="inq-name"
                  type="text"
                  required
                  maxLength={80}
                  disabled={isPreview || inqSubmitting}
                  value={inqName}
                  onChange={(e) => setInqName(e.target.value)}
                  placeholder="Alex Rivera"
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                    isNoir
                      ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
                      : 'border-zinc-300 bg-white text-zinc-900'
                  }`}
                />
              </div>
              <div>
                <label
                  htmlFor="inq-email"
                  className={`block text-xs font-medium mb-1 ${
                    isNoir ? 'text-zinc-300' : 'text-zinc-700'
                  }`}
                >
                  Work or Personal Email *
                </label>
                <input
                  id="inq-email"
                  type="email"
                  required
                  maxLength={120}
                  disabled={isPreview || inqSubmitting}
                  value={inqEmail}
                  onChange={(e) => setInqEmail(e.target.value)}
                  placeholder="alex@company.com"
                  className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                    isNoir
                      ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
                      : 'border-zinc-300 bg-white text-zinc-900'
                  }`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <input
                type="text"
                aria-label="Company or Role"
                maxLength={100}
                disabled={isPreview || inqSubmitting}
                value={inqCompany}
                onChange={(e) => setInqCompany(e.target.value)}
                placeholder="Company / Team (optional)"
                className={`rounded-lg border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                  isNoir
                    ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
                    : 'border-zinc-300 bg-white text-zinc-900'
                }`}
              />
              <input
                type="text"
                aria-label="Project Scope"
                maxLength={120}
                disabled={isPreview || inqSubmitting}
                value={inqScope}
                onChange={(e) => setInqScope(e.target.value)}
                placeholder="Scope (e.g., MVP build, Frontend sprint)"
                className={`rounded-lg border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                  isNoir
                    ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
                    : 'border-zinc-300 bg-white text-zinc-900'
                }`}
              />
              <input
                type="text"
                aria-label="Timeline or Budget"
                maxLength={80}
                disabled={isPreview || inqSubmitting}
                value={inqBudget}
                onChange={(e) => setInqBudget(e.target.value)}
                placeholder="Timeline / Budget (optional)"
                className={`rounded-lg border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                  isNoir
                    ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
                    : 'border-zinc-300 bg-white text-zinc-900'
                }`}
              />
            </div>

            <div>
              <label
                htmlFor="inq-message"
                className={`block text-xs font-medium mb-1 ${
                  isNoir ? 'text-zinc-300' : 'text-zinc-700'
                }`}
              >
                Project Details or Opportunity Brief *
              </label>
              <textarea
                id="inq-message"
                rows={3}
                required
                maxLength={2000}
                disabled={isPreview || inqSubmitting}
                value={inqMessage}
                onChange={(e) => setInqMessage(e.target.value)}
                placeholder="Tell me what you're building, target timeline, or role details..."
                className={`w-full rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 ${
                  isNoir
                    ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
                    : 'border-zinc-300 bg-white text-zinc-900'
                }`}
              />
            </div>

            {inqError && (
              <div
                role="alert"
                className="rounded-lg border border-red-300 bg-red-50 px-3.5 py-2 text-xs text-red-700"
              >
                {inqError}
              </div>
            )}
            {inqSuccess && (
              <div
                role="status"
                className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{inqSuccess}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isPreview || inqSubmitting}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-medium text-white transition-colors cursor-pointer disabled:opacity-50 ${accent.buttonBg} ${accent.buttonHover}`}
              >
                {inqSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{inqSubmitting ? 'Sending...' : 'Send Direct Inquiry'}</span>
              </button>
            </div>
          </form>

          {contactLinks.length > 0 && (
            <div
              className={`pt-6 border-t flex flex-wrap items-center gap-6 text-sm font-medium ${
                isNoir ? 'border-zinc-800 text-zinc-300' : 'border-zinc-100 text-zinc-700'
              }`}
            >
              {contactLinks.map((link) => (
                <a
                  key={link.label}
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    if (link.label === 'GitHub') {
                      onTrackEvent?.('github_click', 'profile-github', 'Profile GitHub Link');
                    } else {
                      onTrackEvent?.('contact_click', link.label.toLowerCase(), link.label);
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 hover:underline underline-offset-4 ${
                    isNoir ? 'hover:text-white' : 'hover:text-zinc-950'
                  }`}
                >
                  <span>{link.label}</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                </a>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer
        className={`border-t py-8 px-6 text-xs ${
          isNoir ? 'border-zinc-800 text-zinc-500' : 'border-zinc-200 text-zinc-500'
        }`}
      >
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>
            © {new Date().getFullYear()} {portfolio.profile.fullName}
          </span>
          <span className="font-mono-tabular">/p/{portfolio.slug}</span>
        </div>
      </footer>

      {/* Project Evidence Lightbox Modal */}
      {activeProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="project-lightbox-title"
          onClick={() => setActiveProject(null)}
        >
          <div
            className={`w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl border shadow-2xl ${
              isNoir ? 'bg-[#111114] border-zinc-800 text-zinc-100' : 'bg-white border-zinc-200 text-zinc-900'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="relative aspect-[16/10] w-full overflow-hidden">
              <SafeImage
                src={activeProject.coverImage}
                alt={activeProject.title}
                fallbackLabel={activeProject.title}
                darkSurface={isNoir}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setActiveProject(null)}
                aria-label="Close project details"
                className="absolute top-4 right-4 p-2 rounded-lg bg-zinc-950/75 text-white hover:bg-zinc-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              <div
                className={`flex flex-wrap items-center gap-2 text-xs font-medium ${
                  isNoir ? 'text-zinc-400' : 'text-zinc-500'
                }`}
              >
                {activeProject.category && <span>{activeProject.category}</span>}
                {activeProject.role && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{activeProject.role}</span>
                  </>
                )}
                {activeProject.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{activeProject.year}</span>
                  </>
                )}
              </div>

              <h3 id="project-lightbox-title" className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
                {activeProject.title}
              </h3>

              <p className={`text-sm sm:text-base leading-relaxed ${isNoir ? 'text-zinc-300' : 'text-zinc-600'}`}>
                {activeProject.summary}
              </p>

              {activeProject.outcome && (
                <div
                  className={`rounded-xl border p-4 ${
                    isNoir ? 'border-zinc-800 bg-zinc-900/60' : 'border-zinc-200 bg-zinc-50'
                  }`}
                >
                  <p className={`text-xs font-medium mb-1 ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Measured Outcome
                  </p>
                  <p className="text-sm font-medium">{activeProject.outcome}</p>
                </div>
              )}

              {activeProject.technologies.length > 0 && (
                <div>
                  <p className={`text-xs font-medium mb-1.5 ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Tools & Technologies
                  </p>
                  <p className="text-sm font-medium">{activeProject.technologies.join(' · ')}</p>
                </div>
              )}

              {(activeProject.skillIds || []).some((id) => skillNameById.has(id)) && (
                <div>
                  <p className={`text-xs font-medium mb-1.5 ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Demonstrated Portfolio Skills
                  </p>
                  <p className="text-sm font-medium">
                    {(activeProject.skillIds || [])
                      .map((id) => skillNameById.get(id))
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>
              )}

              {activeProjectGithub && (
                <div
                  className={`rounded-xl border p-4 space-y-3 ${
                    isNoir ? 'border-zinc-800 bg-zinc-900/60' : 'border-zinc-200 bg-zinc-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold font-mono-tabular">
                      <GitBranch className="w-3.5 h-3.5" aria-hidden="true" />
                      {activeProjectGithub.repoFullName}
                    </span>
                    <span className={`text-xs ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                      GitHub REST API snapshot
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      <Star className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                      <span className="tabular-nums font-medium">{activeProjectGithub.stars} stars</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <GitFork className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                      <span className="tabular-nums font-medium">{activeProjectGithub.forks} forks</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <GitCommit className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                      <span className="tabular-nums font-medium">
                        {activeProjectGithub.totalCommits} commits ({activeProjectGithub.recentCommitCount}/90d)
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
                      <span className="tabular-nums font-medium">
                        {activeProjectGithub.contributorCount} contributors
                      </span>
                    </div>
                  </div>

                  {activeProjectGithub.languages.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="h-2 w-full rounded-full overflow-hidden flex bg-zinc-200 dark:bg-zinc-800">
                        {activeProjectGithub.languages.slice(0, 5).map((lang, lIdx) => (
                          <div
                            key={lang.name}
                            style={{ width: `${Math.max(lang.percentage, 2)}%` }}
                            className={
                              ['bg-blue-600', 'bg-emerald-600', 'bg-amber-600', 'bg-rose-600', 'bg-indigo-600'][
                                lIdx % 5
                              ]
                            }
                            title={`${lang.name} (${lang.percentage}%)`}
                          />
                        ))}
                      </div>
                      <p className={`text-xs ${isNoir ? 'text-zinc-400' : 'text-zinc-600'}`}>
                        {activeProjectGithub.languages
                          .slice(0, 5)
                          .map((l) => `${l.name} ${l.percentage}%`)
                          .join(' · ')}
                      </p>
                    </div>
                  )}

                  <div
                    className={`flex flex-wrap items-center gap-4 text-xs ${
                      isNoir ? 'text-zinc-400' : 'text-zinc-500'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      {activeProjectGithub.hasReadme ? 'README present' : 'No README detected'}
                    </span>
                    {activeProjectGithub.lastUpdatedAt && (
                      <span>
                        Last updated {new Date(activeProjectGithub.lastUpdatedAt).toLocaleDateString()}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {(activeProject.evidenceImages || []).length > 0 && (
                <div className="space-y-2">
                  <p className={`text-xs font-medium ${isNoir ? 'text-zinc-400' : 'text-zinc-500'}`}>
                    Supporting Evidence Screenshots
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {(activeProject.evidenceImages || []).map((img) => (
                      <a
                        key={img}
                        href={sanitizeExternalUrl(img)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`block rounded-xl overflow-hidden border aspect-[4/3] ${
                          isNoir ? 'border-zinc-800' : 'border-zinc-200'
                        }`}
                      >
                        <SafeImage
                          src={img}
                          alt={`${activeProject.title} supporting evidence`}
                          darkSurface={isNoir}
                          className="w-full h-full object-cover"
                        />
                      </a>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-3">
                {sanitizeExternalUrl(activeProject.liveUrl) && (
                  <a
                    href={sanitizeExternalUrl(activeProject.liveUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      onTrackEvent?.('project_click', activeProject.id, `${activeProject.title} (Live)`)
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors ${accent.buttonBg} ${accent.buttonHover}`}
                  >
                    <span>Visit Live Project</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
                {sanitizeExternalUrl(activeProject.repoUrl) && (
                  <a
                    href={sanitizeExternalUrl(activeProject.repoUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() =>
                      onTrackEvent?.('github_click', activeProject.id, `${activeProject.title} Repo`)
                    }
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors ${
                      isNoir
                        ? 'border-zinc-700 text-zinc-200 hover:bg-zinc-800'
                        : 'border-zinc-300 text-zinc-800 hover:bg-zinc-50'
                    }`}
                  >
                    <span>Source Code</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Public AI Portfolio Representative (zero login required; never shown in Studio preview) */}
      {!isPreview && (
        <PortfolioRepresentativeChat
          portfolio={portfolio}
          isNoir={isNoir}
          accent={portfolio.accent}
          onSelectProject={(projectId) => {
            const match = portfolio.projects.find((p) => p.id === projectId);
            if (match) {
              onTrackEvent?.('project_click', match.id, `${match.title} (AI Citation)`);
              setActiveProject(match);
            }
          }}
        />
      )}
    </div>
  );
}
