import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  History,
  MoreVertical,
  Plus,
  RefreshCw,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiDownload, apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { formatDateDMY, formatDateTimeDMY, formatScheduleTime } from '../../shared/dates';
import type {
  ActivityLogRecord,
  AppPage,
  CourtDairyRecord,
  DashboardSummary,
  JusticeScheduleRecord,
  VolumeBookRecord,
} from '../../shared/types';

interface DashboardPageProps {
  onNavigate: (page: AppPage) => void;
}

const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;

interface WidgetMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  actions: Array<{ label: string; onClick: () => void }>;
}

const WidgetMenu: React.FC<WidgetMenuProps> = ({ open, onToggle, onClose, actions }) => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, onClose]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={onToggle}
        className="rounded-md p-1 text-white/80 hover:text-white hover:bg-white/15 transition-colors"
        aria-label="Widget actions"
      >
        <MoreVertical className="w-4 h-4" />
      </button>
      {open && (
        <div className="absolute right-0 mt-1 w-44 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg py-1 z-20 text-left">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              onClick={() => {
                onClose();
                action.onClick();
              }}
              className="w-full px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-left transition-colors"
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { settings, hasPermission } = useAuth();
  const { theme } = useTheme();
  const { showToast } = useToast();

  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [recentCourtDairy, setRecentCourtDairy] = useState<CourtDairyRecord[]>([]);
  const [recentVolumeBook, setRecentVolumeBook] = useState<VolumeBookRecord[]>([]);
  const [recentActivities, setRecentActivities] = useState<ActivityLogRecord[]>([]);
  const [todaySchedules, setTodaySchedules] = useState<JusticeScheduleRecord[]>([]);
  const [upcomingSchedules, setUpcomingSchedules] = useState<JusticeScheduleRecord[]>([]);

  const [chartTab, setChartTab] = useState<'monthly' | 'yearly'>('monthly');
  const [tableTab, setTableTab] = useState<'court-dairy' | 'volume-book' | 'schedule'>('court-dairy');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const [sum, rec, sch] = await Promise.all([
        apiFetch<DashboardSummary>('/api/dashboard/summary'),
        apiFetch<{
          recentCourtDairy: CourtDairyRecord[];
          recentVolumeBook: VolumeBookRecord[];
          recentActivities: ActivityLogRecord[];
        }>('/api/dashboard/recent-records'),
        apiFetch<{
          todaySchedules: JusticeScheduleRecord[];
          upcomingSchedules: JusticeScheduleRecord[];
        }>('/api/dashboard/upcoming-schedules'),
      ]);
      setSummary(sum);
      setRecentCourtDairy(rec.recentCourtDairy);
      setRecentVolumeBook(rec.recentVolumeBook);
      setRecentActivities(rec.recentActivities);
      setTodaySchedules(sch.todaySchedules);
      setUpcomingSchedules(sch.upcomingSchedules);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load dashboard data.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const totalCourtDairy = summary?.totalCourtDairy ?? 0;
  const totalVolumeBook = summary?.totalVolumeBook ?? 0;
  const totalJusticeSchedules = summary?.totalJusticeSchedules ?? 0;
  const todayCount = summary?.todaySchedules ?? 0;
  const upcomingCount = summary?.upcomingSchedules ?? 0;
  const recentlyAddedCount = summary?.recentlyAddedCount ?? 0;
  const pendingDraftCount = summary?.pendingDraftCount ?? 0;
  const pendingFinalCount = summary?.pendingFinalCount ?? 0;
  const pendingTotal = pendingDraftCount + pendingFinalCount;
  const totalRecords = totalCourtDairy + totalVolumeBook + totalJusticeSchedules;

  const draftCompletedCount = Math.max(0, totalVolumeBook - pendingDraftCount);
  const finalCompletedCount = Math.max(0, totalVolumeBook - pendingFinalCount);

  const monthlyData = useMemo(
    () =>
      (summary?.monthlySeries ?? []).map((item) => ({
        label: item.month,
        courtDairy: item.courtDairy,
        volumeBook: item.volumeBook,
        justiceSchedule: item.justiceSchedule,
        total: item.courtDairy + item.volumeBook + item.justiceSchedule,
      })),
    [summary?.monthlySeries],
  );

  const mainChartData = useMemo(
    () =>
      chartTab === 'monthly'
        ? monthlyData
        : (summary?.yearlySeries ?? []).map((item) => ({
            label: item.year,
            courtDairy: item.courtDairy,
            volumeBook: item.volumeBook,
            justiceSchedule: item.justiceSchedule,
            total: item.courtDairy + item.volumeBook + item.justiceSchedule,
          })),
    [chartTab, monthlyData, summary?.yearlySeries],
  );

  const combinedResults = summary?.resultDistribution ?? [];
  const totalResultCount = combinedResults.reduce((acc, r) => acc + r.count, 0);

  const combinedSchedules = useMemo(
    () => [...todaySchedules, ...upcomingSchedules].slice(0, 6),
    [todaySchedules, upcomingSchedules],
  );

  const gridStroke = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tickColor = theme === 'dark' ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
    border: `1px solid ${gridStroke}`,
    borderRadius: '8px',
    color: theme === 'dark' ? '#f1f5f9' : '#0f172a',
    fontSize: '12px',
  };

  const sparkTooltipStyle = {
    backgroundColor: 'rgba(15, 23, 42, 0.92)',
    border: 'none',
    borderRadius: '6px',
    color: '#ffffff',
    fontSize: '11px',
    padding: '4px 8px',
  };

  const isEmptyDatabase = summary !== null && totalRecords === 0;

  const handleQuickExport = async () => {
    try {
      await apiDownload('/api/reports/court-dairy/export?format=csv', 'court-dairy-summary.csv');
      showToast('CourtDairy summary CSV downloaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to export report.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Subtle Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {settings.courtName} · Live court registry overview
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {hasPermission('court_dairy.create') && (
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0b4482] hover:bg-[#093566] text-white px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Entry</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty Database Notice */}
      {isEmptyDatabase && (
        <div className="rounded-lg border border-brand-200 dark:border-brand-900 bg-brand-50/70 dark:bg-brand-900/20 px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-brand-900 dark:text-brand-100">
              Database ready — start recording official court entries
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              All widgets and charts display real totals from the database and begin at zero.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="rounded-md bg-[#0b4482] hover:bg-[#093566] text-white px-3 py-1.5 text-xs font-medium whitespace-nowrap"
            >
              CourtDairy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="rounded-md border border-brand-300 dark:border-brand-700 bg-white dark:bg-slate-900 text-brand-800 dark:text-brand-100 px-3 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-brand-50 dark:hover:bg-slate-800"
            >
              VolumnBook
            </button>
            <button
              type="button"
              onClick={() => onNavigate('justice-schedule')}
              className="rounded-md border border-brand-300 dark:border-brand-700 bg-white dark:bg-slate-900 text-brand-800 dark:text-brand-100 px-3 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-brand-50 dark:hover:bg-slate-800"
            >
              JusticeSchedule
            </button>
          </div>
        </div>
      )}

      {/* Row 1: 4 Signature CoreUI Colored KPI Cards with Embedded Sparklines */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* Card 1: CourtDairy (Primary Indigo/Blue) */}
        <div className="rounded-lg bg-[#5856d6] dark:bg-[#4947b5] text-white shadow-sm overflow-hidden flex flex-col justify-between min-h-[164px]">
          <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-2xl font-semibold">
                  {loading && !summary ? '—' : totalCourtDairy.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-white/80 font-mono tabular-nums">
                  ({pct(totalCourtDairy, totalRecords)}%)
                </span>
              </div>
              <p className="text-sm font-medium text-white/95 mt-0.5">CourtDairy</p>
            </div>
            <WidgetMenu
              open={openMenuId === 'cd'}
              onToggle={() => setOpenMenuId((cur) => (cur === 'cd' ? null : 'cd'))}
              onClose={() => setOpenMenuId(null)}
              actions={[
                { label: 'Open CourtDairy', onClick: () => onNavigate('court-dairy') },
                { label: 'View Reports', onClick: () => onNavigate('reports') },
              ]}
            />
          </div>
          <div className="h-[72px] w-full px-2 pb-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyData} margin={{ top: 8, right: 6, left: 6, bottom: 4 }}>
                <Tooltip contentStyle={sparkTooltipStyle} labelStyle={{ color: '#cbd5e1' }} />
                <Line
                  type="monotone"
                  dataKey="courtDairy"
                  name="CourtDairy"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: '#5856d6', stroke: '#ffffff', strokeWidth: 1.5 }}
                  activeDot={{ r: 4, fill: '#ffffff' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 2: VolumnBook (Info Sky Blue) */}
        <div className="rounded-lg bg-[#3399ff] dark:bg-[#2277d1] text-white shadow-sm overflow-hidden flex flex-col justify-between min-h-[164px]">
          <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-2xl font-semibold">
                  {loading && !summary ? '—' : totalVolumeBook.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-white/85 font-mono tabular-nums">
                  ({pct(totalVolumeBook, totalRecords)}%)
                </span>
              </div>
              <p className="text-sm font-medium text-white/95 mt-0.5">VolumnBook</p>
            </div>
            <WidgetMenu
              open={openMenuId === 'vb'}
              onToggle={() => setOpenMenuId((cur) => (cur === 'vb' ? null : 'vb'))}
              onClose={() => setOpenMenuId(null)}
              actions={[
                { label: 'Open VolumnBook', onClick: () => onNavigate('volume-book') },
                { label: 'View Reports', onClick: () => onNavigate('reports') },
              ]}
            />
          </div>
          <div className="h-[72px] w-full px-2 pb-1">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyData} margin={{ top: 8, right: 6, left: 6, bottom: 4 }}>
                <Tooltip contentStyle={sparkTooltipStyle} labelStyle={{ color: '#cbd5e1' }} />
                <Line
                  type="linear"
                  dataKey="volumeBook"
                  name="VolumnBook"
                  stroke="rgba(255,255,255,0.9)"
                  strokeWidth={2}
                  dot={{ r: 2.5, fill: '#3399ff', stroke: '#ffffff', strokeWidth: 1.5 }}
                  activeDot={{ r: 4, fill: '#ffffff' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 3: JusticeSchedule (Warning Amber) */}
        <div className="rounded-lg bg-[#f9b115] dark:bg-[#c78b0c] text-white shadow-sm overflow-hidden flex flex-col justify-between min-h-[164px]">
          <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-2xl font-semibold">
                  {loading && !summary ? '—' : totalJusticeSchedules.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-white/90 font-mono tabular-nums">
                  ({todayCount} today · {upcomingCount} upcoming)
                </span>
              </div>
              <p className="text-sm font-medium text-white/95 mt-0.5">JusticeSchedule</p>
            </div>
            <WidgetMenu
              open={openMenuId === 'js'}
              onToggle={() => setOpenMenuId((cur) => (cur === 'js' ? null : 'js'))}
              onClose={() => setOpenMenuId(null)}
              actions={[
                { label: 'Open JusticeSchedule', onClick: () => onNavigate('justice-schedule') },
                { label: 'Schedule Reports', onClick: () => onNavigate('reports') },
              ]}
            />
          </div>
          <div className="h-[72px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                <Tooltip contentStyle={sparkTooltipStyle} labelStyle={{ color: '#cbd5e1' }} />
                <Area
                  type="monotone"
                  dataKey="justiceSchedule"
                  name="JusticeSchedule"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth={2}
                  fill="rgba(255,255,255,0.22)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Card 4: Pending Actions (Danger Crimson) */}
        <div className="rounded-lg bg-[#e55353] dark:bg-[#bf3d3d] text-white shadow-sm overflow-hidden flex flex-col justify-between min-h-[164px]">
          <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2">
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-mono tabular-nums text-2xl font-semibold">
                  {loading && !summary ? '—' : pendingTotal.toLocaleString()}
                </span>
                <span className="text-xs font-medium text-white/85 font-mono tabular-nums">
                  ({pendingDraftCount} draft · {pendingFinalCount} final)
                </span>
              </div>
              <p className="text-sm font-medium text-white/95 mt-0.5">Pending VolumnBook</p>
            </div>
            <WidgetMenu
              open={openMenuId === 'pending'}
              onToggle={() => setOpenMenuId((cur) => (cur === 'pending' ? null : 'pending'))}
              onClose={() => setOpenMenuId(null)}
              actions={[
                { label: 'Review VolumnBook', onClick: () => onNavigate('volume-book') },
                { label: 'Open Pending Reports', onClick: () => onNavigate('reports') },
              ]}
            />
          </div>
          <div className="h-[72px] w-full px-3 pb-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 8, right: 0, left: 0, bottom: 2 }}>
                <Tooltip contentStyle={sparkTooltipStyle} labelStyle={{ color: '#cbd5e1' }} cursor={{ fill: 'rgba(255,255,255,0.12)' }} />
                <Bar dataKey="total" name="Entries" fill="rgba(255,255,255,0.32)" radius={[2, 2, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Row 2: Main CoreUI Registry Activity Chart Card with 5-Column Progress Footer */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                Registry Activity
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {chartTab === 'monthly'
                  ? 'Last 12 months across CourtDairy, VolumnBook & JusticeSchedule'
                  : 'Annual record totals across all registry modules'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-md border border-slate-300 dark:border-slate-700 overflow-hidden text-xs font-medium">
                <button
                  type="button"
                  onClick={() => setChartTab('monthly')}
                  className={`px-3 py-1.5 transition-colors ${
                    chartTab === 'monthly'
                      ? 'bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Month
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('yearly')}
                  className={`px-3 py-1.5 border-l border-slate-300 dark:border-slate-700 transition-colors ${
                    chartTab === 'yearly'
                      ? 'bg-slate-700 dark:bg-slate-200 text-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  Year
                </button>
              </div>
              {hasPermission('reports.export') && (
                <button
                  type="button"
                  onClick={handleQuickExport}
                  title="Download CourtDairy CSV"
                  className="inline-flex items-center justify-center rounded-md bg-[#5856d6] hover:bg-[#4846b8] text-white p-2 transition-colors"
                  aria-label="Download CourtDairy CSV"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="h-[300px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={mainChartData} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="coreuiBlueFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3399ff" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#3399ff" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="coreuiGreenFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#1b9e3e" stopOpacity={0.18} />
                    <stop offset="95%" stopColor="#1b9e3e" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={{ stroke: gridStroke }}
                  tickLine={false}
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip contentStyle={tooltipStyle} />
                <Area
                  type="monotone"
                  dataKey="courtDairy"
                  name="CourtDairy"
                  stroke="#3399ff"
                  strokeWidth={2}
                  fill="url(#coreuiBlueFill)"
                />
                <Area
                  type="monotone"
                  dataKey="volumeBook"
                  name="VolumnBook"
                  stroke="#1b9e3e"
                  strokeWidth={2}
                  fill="url(#coreuiGreenFill)"
                />
                <Area
                  type="monotone"
                  dataKey="justiceSchedule"
                  name="JusticeSchedule"
                  stroke="#e55353"
                  strokeWidth={1.75}
                  strokeDasharray="5 4"
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* CoreUI 5-Column Progress Bar Footer */}
        <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-5 sm:px-6 py-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-5 text-center">
            {[
              {
                label: 'CourtDairy',
                value: `${totalCourtDairy.toLocaleString()} (${pct(totalCourtDairy, totalRecords)}%)`,
                percent: pct(totalCourtDairy, totalRecords),
                color: 'bg-[#1b9e3e]',
              },
              {
                label: 'VolumnBook',
                value: `${totalVolumeBook.toLocaleString()} (${pct(totalVolumeBook, totalRecords)}%)`,
                percent: pct(totalVolumeBook, totalRecords),
                color: 'bg-[#3399ff]',
              },
              {
                label: 'JusticeSchedule',
                value: `${totalJusticeSchedules.toLocaleString()} (${pct(totalJusticeSchedules, totalRecords)}%)`,
                percent: pct(totalJusticeSchedules, totalRecords),
                color: 'bg-[#f9b115]',
              },
              {
                label: 'Drafts Completed',
                value: `${draftCompletedCount.toLocaleString()} (${pct(draftCompletedCount, totalVolumeBook)}%)`,
                percent: pct(draftCompletedCount, totalVolumeBook),
                color: 'bg-[#5856d6]',
              },
              {
                label: 'Finals Completed',
                value: `${finalCompletedCount.toLocaleString()} (${pct(finalCompletedCount, totalVolumeBook)}%)`,
                percent: pct(finalCompletedCount, totalVolumeBook),
                color: 'bg-[#e55353]',
              },
            ].map((stat) => (
              <div key={stat.label} className="space-y-1.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</p>
                <p className="text-sm font-semibold font-mono tabular-nums text-slate-900 dark:text-white">
                  {stat.value}
                </p>
                <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${stat.color}`}
                    style={{ width: `${stat.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Row 3: CoreUI 3-Column Brand/Module Split Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('court-dairy')}
          className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-[#0b4482] transition-colors shadow-xs"
        >
          <div className="h-20 bg-[#0b4482] flex items-center justify-center text-white gap-2.5">
            <FileText className="w-7 h-7 opacity-95" />
            <span className="font-display text-lg font-semibold tracking-tight">CourtDairy</span>
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800 py-4 text-center">
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white">
                {totalCourtDairy.toLocaleString()}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                Total Entries
              </p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white">
                {recentlyAddedCount.toLocaleString()}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                Last 7 Days
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('volume-book')}
          className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-[#1b6bc2] transition-colors shadow-xs"
        >
          <div className="h-20 bg-[#1b6bc2] flex items-center justify-center text-white gap-2.5">
            <BookOpenCheck className="w-7 h-7 opacity-95" />
            <span className="font-display text-lg font-semibold tracking-tight">VolumnBook</span>
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800 py-4 text-center">
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white">
                {pendingDraftCount.toLocaleString()}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                Draft Pending
              </p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white">
                {pendingFinalCount.toLocaleString()}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                Final Pending
              </p>
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('justice-schedule')}
          className="text-left rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-[#0f766e] transition-colors shadow-xs"
        >
          <div className="h-20 bg-[#0f766e] flex items-center justify-center text-white gap-2.5">
            <CalendarClock className="w-7 h-7 opacity-95" />
            <span className="font-display text-lg font-semibold tracking-tight">JusticeSchedule</span>
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-800 py-4 text-center">
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white">
                {todayCount.toLocaleString()}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                Today
              </p>
            </div>
            <div>
              <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white">
                {upcomingCount.toLocaleString()}
              </p>
              <p className="text-[11px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mt-0.5">
                Upcoming
              </p>
            </div>
          </div>
        </button>
      </div>

      {/* Row 4: CoreUI "Traffic & Sales" style Summary + Breakdown + Records Table */}
      <section className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
            Case Breakdown &amp; Recent Activity
          </h2>
          {hasPermission('logs.view') && (
            <button
              type="button"
              onClick={() => onNavigate('activity-logs')}
              className="text-xs font-medium text-[#0b4482] dark:text-brand-200 hover:underline inline-flex items-center gap-1"
            >
              <span>Full Audit Log</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>

        {/* Two-column progress breakdown */}
        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-8 border-b border-slate-200 dark:border-slate-800">
          {/* Left: Top counters + Result distribution bars */}
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-md bg-slate-50 dark:bg-slate-800/40 px-4 py-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">Today&apos;s Schedules</p>
                <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                  {todayCount.toLocaleString()}
                </p>
              </div>
              <div className="rounded-md bg-slate-50 dark:bg-slate-800/40 px-4 py-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">Upcoming Schedules</p>
                <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                  {upcomingCount.toLocaleString()}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Result Distribution (CourtDairy &amp; VolumnBook)
              </p>
              {combinedResults.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  No case outcomes recorded yet. Progress bars will display once records are added.
                </p>
              ) : (
                combinedResults.slice(0, 6).map((item, idx) => {
                  const share = pct(item.count, totalResultCount);
                  const barColors = [
                    'bg-[#3399ff]',
                    'bg-[#1b9e3e]',
                    'bg-[#f9b115]',
                    'bg-[#5856d6]',
                    'bg-[#e55353]',
                    'bg-[#64748b]',
                  ];
                  return (
                    <div key={item.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 dark:text-slate-300 truncate pr-2">
                          {item.name}
                        </span>
                        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400 shrink-0">
                          {item.count} ({share}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${barColors[idx % barColors.length]}`}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Recent User Activities */}
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-md bg-slate-50 dark:bg-slate-800/40 px-4 py-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">Recently Added (7d)</p>
                <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                  {recentlyAddedCount.toLocaleString()}
                </p>
              </div>
              <div className="rounded-md bg-slate-50 dark:bg-slate-800/40 px-4 py-2.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">VolumnBook Completed</p>
                <p className="font-mono tabular-nums text-xl font-semibold text-slate-900 dark:text-white mt-0.5">
                  {finalCompletedCount.toLocaleString()}
                </p>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                <History className="w-3.5 h-3.5 text-slate-400" />
                <span>Recent User Activities</span>
              </div>
              {recentActivities.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  Activity events will appear here automatically as staff work in CMS-System.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[210px] overflow-y-auto pr-1">
                  {recentActivities.slice(0, 6).map((log) => (
                    <li key={log.id} className="py-2 flex items-start justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {log.userName}
                        </span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="text-[#0b4482] dark:text-brand-200 font-medium">
                          {log.moduleName}
                        </span>
                        <p className="text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-1">
                          {log.description}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-[11px] text-slate-400 whitespace-nowrap shrink-0">
                        {formatDateTimeDMY(log.createdAt, settings.timeFormat)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* CoreUI-style Tabbed Recent Records Table */}
        <div className="px-5 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTableTab('court-dairy')}
              className={`px-3 py-1 rounded transition-colors ${
                tableTab === 'court-dairy'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Recent CourtDairy
            </button>
            <button
              type="button"
              onClick={() => setTableTab('volume-book')}
              className={`px-3 py-1 rounded transition-colors ${
                tableTab === 'volume-book'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Recent VolumnBook
            </button>
            <button
              type="button"
              onClick={() => setTableTab('schedule')}
              className={`px-3 py-1 rounded transition-colors ${
                tableTab === 'schedule'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Today &amp; Upcoming Schedule
            </button>
          </div>
          <button
            type="button"
            onClick={() =>
              onNavigate(
                tableTab === 'court-dairy'
                  ? 'court-dairy'
                  : tableTab === 'volume-book'
                    ? 'volume-book'
                    : 'justice-schedule',
              )
            }
            className="text-xs font-medium text-[#0b4482] dark:text-brand-200 hover:underline inline-flex items-center gap-1"
          >
            <span>Open Module</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </div>

        <div className="overflow-x-auto mt-2">
          {tableTab === 'court-dairy' &&
            (recentCourtDairy.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No CourtDairy records yet. Added entries will appear here automatically.
              </p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-y border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Serial No</th>
                    <th className="px-4 py-2.5 font-semibold">Case Number</th>
                    <th className="px-4 py-2.5 font-semibold">Case Date</th>
                    <th className="px-4 py-2.5 font-semibold">Dairy Date</th>
                    <th className="px-4 py-2.5 font-semibold">Result</th>
                    <th className="px-5 py-2.5 font-semibold">Remarks</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {recentCourtDairy.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                      <td className="px-5 py-3 font-mono tabular-nums font-medium text-[#0b4482] dark:text-brand-200 whitespace-nowrap">
                        {r.serialNo}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {r.caseNumber}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDateDMY(r.caseDate)}
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {formatDateDMY(r.dairyDate)}
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        {r.result}
                      </td>
                      <td className="px-5 py-3 text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                        {r.remarks || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ))}

          {tableTab === 'volume-book' &&
            (recentVolumeBook.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No VolumnBook records yet. Added entries will appear here automatically.
              </p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-y border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Serial No</th>
                    <th className="px-4 py-2.5 font-semibold">Case No</th>
                    <th className="px-4 py-2.5 font-semibold">Justice Name</th>
                    <th className="px-4 py-2.5 font-semibold">Judgement</th>
                    <th className="px-4 py-2.5 font-semibold">Stage Progress</th>
                    <th className="px-5 py-2.5 font-semibold">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {recentVolumeBook.map((r) => {
                    const completedStages = [r.judgementDate, r.draftDate, r.finalDate, r.sentDate].filter(Boolean).length;
                    const progress = Math.round((completedStages / 4) * 100);
                    return (
                      <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3 font-mono tabular-nums font-medium text-[#0b4482] dark:text-brand-200 whitespace-nowrap">
                          {r.serialNo}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {r.caseNo}
                        </td>
                        <td className="px-4 py-3 text-slate-700 dark:text-slate-300 truncate max-w-[160px]">
                          {r.justiceName || '—'}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateDMY(r.judgementDate)}
                        </td>
                        <td className="px-4 py-3 min-w-[160px]">
                          <div className="flex items-center justify-between text-[11px] mb-1">
                            <span className="font-mono tabular-nums font-semibold">{progress}%</span>
                            <span className="text-slate-500">{completedStages}/4 dates</span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                progress === 100 ? 'bg-[#1b9e3e]' : progress >= 50 ? 'bg-[#3399ff]' : 'bg-[#f9b115]'
                              }`}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </td>
                        <td className="px-5 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                          {r.result || 'Pending'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}

          {tableTab === 'schedule' &&
            (combinedSchedules.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                No schedules recorded for today or upcoming dates.
              </p>
            ) : (
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-xs text-slate-500 dark:text-slate-400 border-y border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-5 py-2.5 font-semibold">Serial No</th>
                    <th className="px-4 py-2.5 font-semibold">Date</th>
                    <th className="px-4 py-2.5 font-semibold">Time</th>
                    <th className="px-4 py-2.5 font-semibold">Venue</th>
                    <th className="px-4 py-2.5 font-semibold">Description</th>
                    <th className="px-5 py-2.5 font-semibold">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {combinedSchedules.map((s) => {
                    const isToday = todaySchedules.some((t) => t.id === s.id);
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
                        <td className="px-5 py-3 font-mono tabular-nums font-medium text-[#0b4482] dark:text-brand-200 whitespace-nowrap">
                          {s.serialNo}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatDateDMY(s.scheduleDate)}
                        </td>
                        <td className="px-4 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {formatScheduleTime(s.scheduleTime, settings.timeFormat)}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                          {s.venue}
                        </td>
                        <td className="px-4 py-3 text-slate-600 dark:text-slate-300 truncate max-w-[240px]">
                          {s.description}
                        </td>
                        <td className="px-5 py-3 whitespace-nowrap">
                          {isToday ? (
                            <span className="inline-flex items-center gap-1 text-[#0b4482] dark:text-brand-200 font-medium">
                              <Clock className="w-3 h-3" />
                              Today
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[#1b9e3e] font-medium">
                              <CheckCircle2 className="w-3 h-3" />
                              Upcoming
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ))}
        </div>
      </section>
    </div>
  );
};
