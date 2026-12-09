import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import {
  computePortfolioHealthScore,
  type PortfolioData,
} from '../types/portfolio';

interface HealthNavigateTarget {
  sectionTarget: 'profile' | 'skills' | 'projects' | 'evidence' | 'contact';
  fieldHint?: string;
  projectId?: string;
}

interface HealthScorePanelProps {
  portfolio: PortfolioData;
  onNavigateSection: (target: HealthNavigateTarget) => void;
}

export function HealthScorePanel({
  portfolio,
  onNavigateSection,
}: HealthScorePanelProps) {
  const report = computePortfolioHealthScore(portfolio);

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset =
    circumference - (Math.max(0, Math.min(100, report.totalScore)) / 100) * circumference;

  const ringColorClass =
    report.totalScore >= 85
      ? 'text-emerald-600'
      : report.totalScore >= 65
        ? 'text-blue-600'
        : report.totalScore >= 40
          ? 'text-amber-600'
          : 'text-zinc-500';

  const gradeTextClass =
    report.totalScore >= 85
      ? 'text-emerald-700'
      : report.totalScore >= 65
        ? 'text-blue-700'
        : report.totalScore >= 40
          ? 'text-amber-700'
          : 'text-zinc-700';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-xl font-semibold text-zinc-900">
          Portfolio Health Score
        </h2>
        <p className="text-xs text-zinc-500 mt-1">
          Evaluates your actual saved profile, project evidence, skill mapping, contact channels,
          and descriptions out of 100 points. Recalculates live as you edit.
        </p>
      </div>

      {/* Score Ring Hero Card */}
      <div className="rounded-xl border border-zinc-200 bg-zinc-50/70 p-5 flex flex-col sm:flex-row items-center gap-6">
        <div className="relative w-28 h-28 shrink-0 flex items-center justify-center">
          <svg
            className="w-28 h-28 -rotate-90"
            viewBox="0 0 112 112"
            role="img"
            aria-label={`Portfolio Health Score ${report.totalScore} out of 100`}
          >
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="9"
              className="text-zinc-200"
            />
            <circle
              cx="56"
              cy="56"
              r={radius}
              fill="none"
              stroke="currentColor"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className={`${ringColorClass} transition-all duration-500`}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="font-display text-2xl font-semibold tabular-nums text-zinc-900">
              {report.totalScore}
            </span>
            <span className="text-[11px] font-medium text-zinc-500">/ 100</span>
          </div>
        </div>

        <div className="flex-1 space-y-2 text-center sm:text-left">
          <div className={`text-xs font-semibold uppercase tracking-wide ${gradeTextClass}`}>
            {report.gradeLabel}
          </div>
          <p className="text-sm font-medium text-zinc-900">
            {report.totalScore >= 85
              ? 'Your portfolio demonstrates strong, verifiable project evidence ready for clients.'
              : report.totalScore >= 65
                ? 'Solid foundation. Complete the prioritized items below to maximize recruiter trust.'
                : 'Add missing links, descriptions, and skill-to-project evidence to boost credibility.'}
          </p>
          <p className="text-xs text-zinc-500">
            Weighted rubric: Profile (20) · Project Evidence (30) · Skill Mapping (25) · Contact (10)
            · Descriptions (15)
          </p>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-zinc-900">Category Breakdown</h3>
        <div className="space-y-3">
          {report.categories.map((cat) => {
            const pct = Math.round((cat.score / cat.maxScore) * 100);
            return (
              <div
                key={cat.key}
                className="rounded-xl border border-zinc-200 bg-white p-4 space-y-2"
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-semibold text-zinc-900">{cat.label}</span>
                  <span className="text-xs font-mono-tabular font-semibold text-zinc-800">
                    {cat.score} / {cat.maxScore} pts
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-zinc-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      pct >= 85
                        ? 'bg-emerald-600'
                        : pct >= 55
                          ? 'bg-blue-600'
                          : 'bg-amber-600'
                    }`}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
                <p className="text-xs text-zinc-500">{cat.summary}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Actionable Suggestions */}
      <div className="space-y-3 pt-2 border-t border-zinc-200">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-zinc-900">
            Actionable Improvements ({report.suggestions.length})
          </h3>
          <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
            <Sparkles className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
            <span>Ranked by point impact</span>
          </span>
        </div>

        {report.suggestions.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 flex items-center gap-3 text-xs text-emerald-900">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>
              All portfolio completeness, evidence, and description benchmarks are currently met (100/100).
            </span>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {report.suggestions.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-zinc-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`font-semibold uppercase tracking-wide ${
                        item.priority === 'high'
                          ? 'text-rose-700'
                          : item.priority === 'medium'
                            ? 'text-amber-700'
                            : 'text-zinc-600'
                      }`}
                    >
                      {item.priority} priority
                    </span>
                    <span className="text-zinc-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono-tabular text-blue-700 font-medium">
                      +{item.pointsAvailable} pts available
                    </span>
                  </div>
                  <p className="text-sm font-medium text-zinc-900">{item.title}</p>
                  <p className="text-xs text-zinc-600 leading-relaxed">{item.detail}</p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onNavigateSection({
                      sectionTarget: item.sectionTarget,
                      fieldHint: item.fieldHint,
                      projectId: item.projectId,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Fix Now</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
