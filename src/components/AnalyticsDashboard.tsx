import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  ExternalLink,
  Eye,
  FolderKanban,
  GitBranch,
  Loader2,
  Mail,
  RefreshCw,
} from 'lucide-react';
import { fetchOwnerAnalyticsEvents } from '../lib/portfolioService';
import {
  computeAnalyticsSummary,
  filterAnalyticsEvents,
  formatAnalyticsEventsToCsv,
  type AnalyticsDateRange,
  type AnalyticsEventRecord,
  type AnalyticsEventType,
  type PortfolioData,
  type PublicUser,
} from '../types/portfolio';

interface AnalyticsDashboardProps {
  user: PublicUser | null;
  portfolio: PortfolioData;
  onRequireAuth: (message: string) => void;
  onNavigateSection: (section: 'publish') => void;
}

const EVENT_LABEL: Record<AnalyticsEventRecord['eventType'], string> = {
  portfolio_view: 'Portfolio View',
  project_click: 'Project Click',
  github_click: 'GitHub Link Click',
  contact_click: 'Contact Click',
};

export function AnalyticsDashboard({
  user,
  portfolio,
  onRequireAuth,
  onNavigateSection,
}: AnalyticsDashboardProps) {
  const [events, setEvents] = useState<AnalyticsEventRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dateRange, setDateRange] = useState<AnalyticsDateRange>('14d');
  const [eventTypeFilter, setEventTypeFilter] = useState<AnalyticsEventType | 'all'>('all');

  const loadAnalytics = useCallback(async () => {
    if (!user) {
      setEvents([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchOwnerAnalyticsEvents(user.id, 300);
      setEvents(list);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load engagement analytics.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const filteredEvents = filterAnalyticsEvents(events, {
    range: dateRange,
    eventType: eventTypeFilter,
  });
  const chartDays = dateRange === '7d' ? 7 : dateRange === '30d' ? 30 : 14;
  const summary = computeAnalyticsSummary(filteredEvents, chartDays);
  const maxDailyTotal = Math.max(1, ...summary.dailySeries.map((d) => d.total));

  const handleExportCsv = () => {
    const csv = formatAnalyticsEventsToCsv(filteredEvents);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${portfolio.slug || 'portfolio'}-analytics-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!user) {
    return (
      <div className="space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-zinc-900">
            Client Engagement Analytics
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Private engagement telemetry tracking views, project clicks, GitHub visits, and contact
            clicks on your published URLs.
          </p>
        </div>
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-6 text-center space-y-3">
          <BarChart3 className="w-6 h-6 text-blue-600 mx-auto" aria-hidden="true" />
          <p className="text-sm font-medium text-zinc-900">
            Sign in with Google to view private engagement analytics
          </p>
          <p className="text-xs text-zinc-600 max-w-md mx-auto">
            Analytics events are stored per authenticated owner in Cloud Firestore and exclude your
            own preview traffic.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in with Google to inspect your portfolio analytics.')}
            className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium cursor-pointer"
          >
            Sign In with Google
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold text-zinc-900">
            Client Engagement Analytics
          </h2>
          <p className="text-xs text-zinc-500 mt-1">
            Measured strictly from visitor activity on published public URLs (excludes Studio
            previews and signed-in owner visits).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredEvents.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={loadAnalytics}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 cursor-pointer disabled:opacity-60"
          >
            {loading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-medium text-zinc-500 mr-1">Range:</span>
          {(
            [
              { id: '7d', label: '7 days' },
              { id: '14d', label: '14 days' },
              { id: '30d', label: '30 days' },
              { id: 'all', label: 'All time' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setDateRange(opt.id)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                dateRange === opt.id
                  ? 'bg-white text-zinc-900 shadow-xs border border-zinc-200'
                  : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="analytics-event-filter" className="text-[11px] font-medium text-zinc-500">
            Event:
          </label>
          <select
            id="analytics-event-filter"
            value={eventTypeFilter}
            onChange={(e) => setEventTypeFilter(e.target.value as AnalyticsEventType | 'all')}
            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-xs text-zinc-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
          >
            <option value="all">All events</option>
            <option value="portfolio_view">Portfolio Views</option>
            <option value="project_click">Project Clicks</option>
            <option value="github_click">GitHub Clicks</option>
            <option value="contact_click">Contact Clicks</option>
          </select>
        </div>
      </div>

      {!portfolio.published && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-900">
          <span>
            Your primary portfolio <span className="font-mono-tabular">/p/{portfolio.slug}</span> is
            currently a private draft. Publish it to begin capturing visitor engagement.
          </span>
          <button
            type="button"
            onClick={() => onNavigateSection('publish')}
            className="inline-flex items-center gap-1 font-semibold underline cursor-pointer shrink-0"
          >
            <span>Go to Publish</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* 4 Summary Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Portfolio Views</span>
            <Eye className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
          </div>
          <div className="font-display text-2xl font-semibold tabular-nums text-zinc-900">
            {summary.totalViews}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Project Clicks</span>
            <FolderKanban className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
          </div>
          <div className="font-display text-2xl font-semibold tabular-nums text-zinc-900">
            {summary.totalProjectClicks}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>GitHub Clicks</span>
            <GitBranch className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
          </div>
          <div className="font-display text-2xl font-semibold tabular-nums text-zinc-900">
            {summary.totalGithubClicks}
          </div>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-zinc-500">
            <span>Contact Clicks</span>
            <Mail className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
          </div>
          <div className="font-display text-2xl font-semibold tabular-nums text-zinc-900">
            {summary.totalContactClicks}
          </div>
        </div>
      </div>

      {/* Daily Engagement Chart (dynamic UTC window) */}
      <div className="rounded-xl border border-zinc-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-zinc-900">
              {chartDays}-Day Engagement Activity
            </h3>
            <p className="text-xs text-zinc-500">
              Real daily totals recorded across primary and published tailored portfolio links.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-zinc-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
              Views
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600" />
              Interactions
            </span>
          </div>
        </div>

        {events.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-200 py-8 text-center text-xs text-zinc-500">
            No public client visits recorded yet. Share your live <span className="font-mono-tabular">/p/{portfolio.slug}</span> URL
            (or open it in an incognito/logged-out window) to record real engagement events.
          </div>
        ) : (
          <div className="space-y-2">
            <div
              className="h-36 flex items-end gap-1.5 pt-4 border-b border-zinc-200"
              role="img"
              aria-label="Daily engagement bar chart over the last 14 days"
            >
              {summary.dailySeries.map((day) => {
                const interactions = day.projectClicks + day.githubClicks + day.contactClicks;
                const totalHeightPct = day.total > 0 ? Math.max(8, Math.round((day.total / maxDailyTotal) * 100)) : 2;
                const viewsShare = day.total > 0 ? Math.round((day.views / day.total) * 100) : 0;
                const interactionsShare = day.total > 0 ? 100 - viewsShare : 0;

                return (
                  <div
                    key={day.dateKey}
                    className="flex-1 h-full flex flex-col justify-end items-center group"
                    title={`${day.label}: ${day.views} view(s), ${interactions} click(s)`}
                  >
                    <div
                      className={`w-full max-w-[26px] rounded-t-sm overflow-hidden flex flex-col justify-end transition-all ${
                        day.total === 0 ? 'bg-zinc-100' : ''
                      }`}
                      style={{ height: `${totalHeightPct}%` }}
                    >
                      {interactions > 0 && (
                        <div
                          className="w-full bg-emerald-600"
                          style={{ height: `${Math.max(12, interactionsShare)}%` }}
                        />
                      )}
                      {day.views > 0 && (
                        <div
                          className="w-full bg-blue-600"
                          style={{ height: `${Math.max(12, viewsShare)}%` }}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-[10px] font-mono-tabular text-zinc-500">
              <span>{summary.dailySeries[0]?.label}</span>
              <span>{summary.dailySeries[Math.floor(summary.dailySeries.length / 2)]?.label}</span>
              <span>{summary.dailySeries[summary.dailySeries.length - 1]?.label}</span>
            </div>
          </div>
        )}
      </div>

      {/* Most Clicked Projects & Recent Events */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900">Most-Clicked Projects</h3>
          {summary.topProjects.length === 0 ? (
            <p className="text-xs text-zinc-500">
              Project engagement appears here once visitors open case studies or live demos.
            </p>
          ) : (
            <ul className="divide-y divide-zinc-100">
              {summary.topProjects.map((proj) => (
                <li
                  key={proj.targetId || proj.title}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs"
                >
                  <span className="font-medium text-zinc-800 truncate">{proj.title}</span>
                  <span className="font-mono-tabular font-semibold text-zinc-900 shrink-0">
                    {proj.clicks} click{proj.clicks === 1 ? '' : 's'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-zinc-200 bg-white p-4 space-y-3">
          <h3 className="text-sm font-semibold text-zinc-900">Recent Visitor Activity</h3>
          {summary.recentEvents.length === 0 ? (
            <p className="text-xs text-zinc-500">No logged interactions yet.</p>
          ) : (
            <ul className="divide-y divide-zinc-100 max-h-52 overflow-y-auto pr-1">
              {summary.recentEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-zinc-900">
                      {EVENT_LABEL[ev.eventType]}
                    </span>
                    {ev.targetLabel && (
                      <span className="text-zinc-600"> · {ev.targetLabel}</span>
                    )}
                    <div className="text-[11px] font-mono-tabular text-zinc-400 truncate">
                      /p/{ev.portfolioSlug}
                      {ev.isTailored ? ' (tailored)' : ''}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-zinc-500 shrink-0">
                    {ev.dateKey}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
