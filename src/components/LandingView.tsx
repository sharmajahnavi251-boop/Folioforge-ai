import { useEffect, useState } from 'react';
import { ArrowRight, ExternalLink, Globe, Layers, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { fetchPublishedPortfolios } from '../lib/portfolioService';
import type { PortfolioData, PublicUser } from '../types/portfolio';
import { SafeImage } from './SafeImage';

interface LandingViewProps {
  user: PublicUser | null;
  onNavigate: (path: string) => void;
  onOpenAuth: () => void;
}

export function LandingView({ user, onNavigate, onOpenAuth }: LandingViewProps) {
  const [showcases, setShowcases] = useState<PortfolioData[]>([]);
  const [loadingShowcases, setLoadingShowcases] = useState(true);

  useEffect(() => {
    let active = true;
    fetchPublishedPortfolios(6)
      .then((list) => {
        if (active) setShowcases(list);
      })
      .catch(() => {
        if (active) setShowcases([]);
      })
      .finally(() => {
        if (active) setLoadingShowcases(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-zinc-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-zinc-200 bg-[#FAF9F6]/95 sticky top-0 z-30 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="font-display text-lg font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            FolioForge AI
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-600"
          >
            <a
              href="#showcase"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Showcase
            </a>
            <a
              href="#capabilities"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <button
              type="button"
              onClick={() => onNavigate('/studio')}
              className="hover:text-zinc-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Studio
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('/studio')}
              className="px-4 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {user ? 'Open My Studio' : 'Open Studio'}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-12 sm:py-16 space-y-20 sm:space-y-24">
        {/* Hero Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-between gap-8 py-2"
          >
            <div className="space-y-5">
              <div className="flex items-center gap-2 text-xs font-medium text-zinc-600">
                <span>For Students & Early-Career Creators</span>
                <span aria-hidden="true">·</span>
                <span>Zero Code Required</span>
              </div>

              <h1
                className="font-display text-4xl sm:text-5xl font-semibold tracking-tight leading-[1.08] text-zinc-900"
                style={{ textWrap: 'balance' }}
              >
                Turn verified project and GitHub evidence into a publishable portfolio.
              </h1>

              <p className="text-base sm:text-lg text-zinc-600 leading-relaxed max-w-xl">
                Map declared skills to real case studies, analyze live GitHub repositories, refine
                your story with AI assistance, and publish a recruiter-ready URL with zero code.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={() => onNavigate('/studio')}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>Start Building Free</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('/p/ananya-verma')}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-800 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>View Live Example</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-70" aria-hidden="true" />
              </button>

              {!user && (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-3 py-3 text-sm font-medium text-zinc-600 hover:text-zinc-900 underline underline-offset-4 whitespace-nowrap cursor-pointer"
                >
                  Sign In with Google
                </button>
              )}
            </div>
          </motion.div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-zinc-200 bg-white">
              <SafeImage
                src="/src/assets/images/hero_portfolio_studio_1796796595919.jpg"
                alt="Minimalist freelancer studio desk displaying an architectural portfolio layout"
                fallbackLabel="Freelancer Portfolio Studio"
                className="w-full h-full lg:h-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Full-Width Key Value Strip directly below Hero Split */}
        <section
          id="capabilities"
          className="grid grid-cols-1 md:grid-cols-3 gap-8 py-8 border-y border-zinc-200"
        >
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Layers className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Skill-to-Evidence Mapping</span>
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Connect skills to case studies, live demos, and screenshots with transparent tiers
              that distinguish declared skills from proven repository work.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Sparkles className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>GitHub API Analysis & AI Polish</span>
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Analyze public GitHub repositories for language ratios, commit activity, and READMEs,
              and sharpen project summaries without inflating your experience.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
              <Globe className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Zero-Login Client Viewing</span>
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed">
              Reserve your custom <span className="font-mono-tabular text-xs">/p/your-name</span>{' '}
              handle atomically so recruiters can inspect your work publicly while drafts stay private.
            </p>
          </div>
        </section>

        {/* Live Published Portfolios Showcase */}
        <section id="showcase" className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
                Published Portfolios
              </h2>
              <p className="mt-1.5 text-sm text-zinc-600">
                Inspect live portfolios built and verified with FolioForge AI.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('/studio')}
              className="text-sm font-medium text-blue-600 hover:underline underline-offset-4 cursor-pointer self-start sm:self-auto"
            >
              Publish yours in the Studio →
            </button>
          </div>

          {loadingShowcases ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[0, 1].map((idx) => (
                <div
                  key={idx}
                  className="h-64 rounded-2xl border border-zinc-200 bg-white animate-pulse"
                />
              ))}
            </div>
          ) : showcases.length === 0 ? (
            <div className="rounded-2xl border border-zinc-200 bg-white p-10 text-center text-sm text-zinc-500">
              No public portfolios published yet. Open the Studio to publish the first one.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {showcases.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-zinc-200 bg-white hover:border-zinc-300 transition-colors overflow-hidden flex flex-col justify-between"
                >
                  <div className="aspect-[16/10] w-full overflow-hidden border-b border-zinc-100">
                    <SafeImage
                      src={item.projects[0]?.coverImage || item.profile.avatarUrl}
                      alt={`${item.profile.fullName} portfolio preview`}
                      fallbackLabel={item.profile.fullName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-6 space-y-4 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="text-xs text-zinc-500 flex items-center gap-2">
                        <span>{item.profile.headline}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">{item.projects.length} works</span>
                      </div>
                      <h3 className="font-display text-xl font-semibold text-zinc-900">
                        {item.profile.fullName}
                      </h3>
                      <p className="text-sm text-zinc-600 line-clamp-2">{item.profile.tagline}</p>
                    </div>

                    <div className="pt-3 border-t border-zinc-100 flex items-center justify-between gap-3">
                      <span className="text-xs font-mono-tabular text-zinc-500 truncate">
                        /p/{item.slug}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigate(`/p/${item.slug}`)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <span>Open Portfolio</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* How It Works */}
        <section id="workflow" className="space-y-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-zinc-900">
              How It Works
            </h2>
            <p className="mt-1.5 text-sm text-zinc-600">
              Designed for first-time builders seeking internships, freelance clients, or full-time roles.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-2.5">
              <h3 className="text-base font-semibold text-zinc-900">
                01. Add Real Project Evidence
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Enter your role, summary, measurable results, screenshots, and live repository links
                without touching HTML or CSS.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-2.5">
              <h3 className="text-base font-semibold text-zinc-900">
                02. Refine & Preview Live
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Switch between Editorial Paper and Studio Noir themes, verify layout balance, and
                optionally polish rough notes with the AI assistant.
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-200 bg-white p-6 space-y-2.5">
              <h3 className="text-base font-semibold text-zinc-900">
                03. Publish Your Unique URL
              </h3>
              <p className="text-sm text-zinc-600 leading-relaxed">
                Reserve your personal slug and publish immediately. Your private editing workspace
                stays protected while your public page is live.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 py-8 px-6 text-xs text-zinc-500">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>FolioForge AI · Freelancer Portfolio Builder</span>
          <span>Built for students, developers, and independent creators</span>
        </div>
      </footer>
    </div>
  );
}
