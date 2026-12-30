import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  History,
  Layers,
  Plus,
  RefreshCw,
  Scale,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiDownload, apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import {
  formatDateDMY,
  formatDateTimeDMY,
  formatScheduleTime,
  getTodayIso,
} from '../../shared/dates';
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

type SeriesKey = 'courtDairy' | 'volumeBook' | 'justiceSchedule';

interface ChartTooltipEntry {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: ChartTooltipEntry[];
  showTotal?: boolean;
}

const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;

// DropX Admin (Tailwind CSS v4 SaaS) refined semantic palette
const DROPX = {
  indigo: '#4f46e5',
  sky: '#0ea5e9',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#f43f5e',
  violet: '#7c3aed',
  teal: '#14b8a6',
};

const SERIES_META: Array<{
  key: SeriesKey;
  label: string;
  shortLabel: string;
  color: string;
}> = [
  { key: 'courtDairy', label: 'Court Diary', shortLabel: 'CD', color: DROPX.indigo },
  { key: 'volumeBook', label: 'Volume Book', shortLabel: 'VB', color: DROPX.sky },
  { key: 'justiceSchedule', label: 'Justice Schedule', shortLabel: 'JS', color: DROPX.emerald },
];

const OUTCOME_COLORS = [
  DROPX.indigo,
  DROPX.sky,
  DROPX.emerald,
  DROPX.amber,
  DROPX.rose,
  DROPX.violet,
];

const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

// DropX Admin modern flat-bordered SaaS card tokens
const DX_CARD =
  'rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-[0_1px_3px_rgba(0,0,0,0.3)] transition-all duration-150';

const DX_SUBCARD =
  'rounded-lg border border-slate-200/75 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/45';

const DX_BTN_SECONDARY =
  'inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 shadow-[0_1px_1px_rgba(15,23,42,0.03)]';

const DX_SEGMENT_WRAP =
  'inline-flex items-center rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-100/90 dark:bg-slate-800/70 p-0.5 shrink-0';

function getGreetingPrefix(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

function getDateTileParts(iso: string): { month: string; day: string } {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return { month: '—', day: '—' };
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return { month: MONTH_SHORT[monthIdx], day: m[3] };
}

const AnimatedNumber: React.FC<{ value: number; duration?: number }> = ({
  value,
  duration = 600,
}) => {
  const [display, setDisplay] = useState(value);
  const prevRef = useRef(0);

  useEffect(() => {
    const startVal = prevRef.current;
    const endVal = value;
    prevRef.current = endVal;

    if (
      startVal === endVal ||
      typeof window === 'undefined' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      setDisplay(endVal);
      return;
    }

    let frameId = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(startVal + (endVal - startVal) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(step);
      }
    };

    frameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frameId);
  }, [value, duration]);

  return <>{display.toLocaleString()}</>;
};

const RegistryTooltip: React.FC<CustomTooltipProps> = ({
  active,
  label,
  payload,
  showTotal = true,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const numericTotal = payload.reduce((acc, item) => acc + Number(item.value ?? 0), 0);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.16)] text-xs min-w-[148px]">
      {label && (
        <p className="font-semibold text-slate-900 dark:text-slate-100 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.dataKey ?? entry.name ?? idx}`}
            className="flex items-center justify-between gap-4"
          >
            <span className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || DROPX.indigo }}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {Number(entry.value ?? 0).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
      {showTotal && payload.length > 1 && (
        <div className="flex items-center justify-between gap-4 pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 font-semibold text-slate-900 dark:text-white">
          <span>Total</span>
          <span className="tabular-nums">{numericTotal.toLocaleString()}</span>
        </div>
      )}
    </div>
  );
};

export const DashboardPage: React.FC<DashboardPageProps> = ({ onNavigate }) => {
  const { user, settings, hasPermission } = useAuth();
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
  const [chartKind, setChartKind] = useState<'bar' | 'area'>('area');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    courtDairy: true,
    volumeBook: true,
    justiceSchedule: true,
  });
  const [insightTab, setInsightTab] = useState<'mix' | 'outcomes'>('outcomes');
  const [timelineTab, setTimelineTab] = useState<'schedules' | 'activity'>('schedules');
  const [tableTab, setTableTab] = useState<'court-dairy' | 'volume-book' | 'schedule'>('court-dairy');

  const todayIso = getTodayIso();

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
  const totalRecords = totalCourtDairy + totalVolumeBook + totalJusticeSchedules;

  const cdStats = summary?.courtDairyStats ?? {
    totalCases: totalCourtDairy,
    todaysHearing: 0,
    tomorrowsHearing: 0,
    upcomingHearing: 0,
    overdueHearing: 0,
    pendingMatters: totalCourtDairy,
    disposedDecided: 0,
  };

  const jsStats = summary?.justiceScheduleStats ?? {
    totalSchedules: totalJusticeSchedules,
    todaysSchedule: todayCount,
    upcomingSchedule: upcomingCount,
  };

  const vbStats = summary?.volumeBookStats ?? {
    totalRecords: totalVolumeBook,
    totalJudgement: 0,
    totalDraft: Math.max(0, totalVolumeBook - pendingDraftCount),
    totalFinal: Math.max(0, totalVolumeBook - pendingFinalCount),
    totalDispatched: 0,
    judgementGiven: 0,
    awaitingDraft: pendingDraftCount,
    awaitingFinal: pendingFinalCount,
    awaitingDispatch: totalVolumeBook,
    completedCase: 0,
  };

  const draftCompletedCount = Math.max(0, totalVolumeBook - pendingDraftCount);
  const finalCompletedCount = Math.max(0, totalVolumeBook - pendingFinalCount);
  const draftCompletionPct = pct(draftCompletedCount, totalVolumeBook);
  const finalCompletionPct = pct(finalCompletedCount, totalVolumeBook);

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

  const sparkData = useMemo(() => monthlyData.slice(-7), [monthlyData]);
  const latestMonthCount = monthlyData.length > 0 ? monthlyData[monthlyData.length - 1].total : 0;
  const latestMonthLabel = monthlyData.length > 0 ? monthlyData[monthlyData.length - 1].label : 'This month';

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

  const hasChartActivity = useMemo(
    () =>
      mainChartData.some(
        (pt) =>
          (visibleSeries.courtDairy && pt.courtDairy > 0) ||
          (visibleSeries.volumeBook && pt.volumeBook > 0) ||
          (visibleSeries.justiceSchedule && pt.justiceSchedule > 0),
      ),
    [mainChartData, visibleSeries],
  );

  const seriesTotals: Record<SeriesKey, number> = {
    courtDairy: totalCourtDairy,
    volumeBook: totalVolumeBook,
    justiceSchedule: totalJusticeSchedules,
  };

  const donutData = useMemo(() => {
    if (totalRecords === 0) {
      return [{ name: 'No records', value: 1, color: theme === 'dark' ? '#1e293b' : '#e2e8f0' }];
    }
    return SERIES_META.map((s) => ({
      name: s.label,
      value: seriesTotals[s.key],
      color: s.color,
    }));
  }, [totalCourtDairy, totalVolumeBook, totalJusticeSchedules, totalRecords, theme]);

  const combinedResults = useMemo(
    () =>
      [...(summary?.resultDistribution ?? [])]
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
    [summary?.resultDistribution],
  );
  const totalResultCount = (summary?.resultDistribution ?? []).reduce((acc, r) => acc + r.count, 0);

  const combinedSchedules = useMemo(
    () => [...todaySchedules, ...upcomingSchedules].slice(0, 6),
    [todaySchedules, upcomingSchedules],
  );

  const gridStroke = theme === 'dark' ? '#1e293b' : '#e2e8f0';
  const tickColor = theme === 'dark' ? '#94a3b8' : '#64748b';
  const cursorFill = theme === 'dark' ? 'rgba(79,70,229,0.12)' : 'rgba(79,70,229,0.05)';
  const isEmptyDatabase = summary !== null && totalRecords === 0;
  const isInitialLoad = loading && !summary;

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const activeCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && activeCount <= 1) return prev;
      return { ...prev, [key]: !prev[key] };
    });
  };

  const handleQuickExport = async () => {
    try {
      await apiDownload('/api/reports/court-dairy/export?format=csv', 'court-dairy-summary.csv');
      showToast('CourtDairy summary CSV downloaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to export report.', 'error');
    }
  };

  const firstName = user?.fullName?.split(' ')[0];
  const greeting = getGreetingPrefix();
  const todaysDeskTotal = cdStats.todaysHearing + jsStats.todaysSchedule;

  const courtDiaryRows = [
    { label: "Today's hearing", value: cdStats.todaysHearing, color: DROPX.sky },
    { label: "Tomorrow's hearing", value: cdStats.tomorrowsHearing, color: DROPX.violet },
    { label: 'Upcoming hearing', value: cdStats.upcomingHearing, color: DROPX.emerald },
    { label: 'Overdue hearing', value: cdStats.overdueHearing, color: DROPX.rose },
    { label: 'Pending Matters', value: cdStats.pendingMatters, color: DROPX.amber },
    { label: 'Disposed/Decided', value: cdStats.disposedDecided, color: DROPX.teal },
  ];

  const volumeTotalRows = [
    { label: 'Total Judgement', value: vbStats.totalJudgement, color: DROPX.violet },
    { label: 'Total Draft', value: vbStats.totalDraft, color: DROPX.sky },
    { label: 'Total Final', value: vbStats.totalFinal, color: DROPX.teal },
    { label: 'Total Dispatched', value: vbStats.totalDispatched, color: DROPX.emerald },
  ];

  const volumeWorkflowRows = [
    { label: 'Judgment Given', value: vbStats.judgementGiven, color: DROPX.indigo },
    { label: 'Awaiting Draft', value: vbStats.awaitingDraft, color: DROPX.amber },
    { label: 'Awaiting Final', value: vbStats.awaitingFinal, color: '#f97316' },
    { label: 'Awaiting Dispatch', value: vbStats.awaitingDispatch, color: DROPX.rose },
    { label: 'Completed Case', value: vbStats.completedCase, color: DROPX.emerald },
  ];

  const segBtnClass = (active: boolean) =>
    `px-2.5 py-1 text-xs font-medium rounded-md transition-all whitespace-nowrap cursor-pointer ${
      active
        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
        : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
    }`;

  return (
    <div className="space-y-6">
      {/* DropX Admin Minimal Clean Page Header (floats cleanly on canvas) */}
      <header className="animate-dash-fade-up flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-1">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-medium text-indigo-600 dark:text-indigo-400">{settings.courtName}</span>
            <span aria-hidden="true">/</span>
            <span>{settings.divisionName}</span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{formatDateDMY(todayIso)}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-white mt-1 leading-tight">
            {greeting}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Live overview of hearings, justice schedules, and volume book workflows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={loadDashboard}
            disabled={loading}
            className={DX_BTN_SECONDARY}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {hasPermission('reports.view') && (
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className={DX_BTN_SECONDARY}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>Reports</span>
            </button>
          )}
          {hasPermission('court_dairy.create') && (
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-500 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Record</span>
            </button>
          )}
        </div>
      </header>

      {/* Row 1: 4 DropX Admin Clean SaaS KPI Cards with Subtle Sparklines */}
      <section aria-label="Key Registry Metrics" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 items-stretch">
        {/* KPI 1: Total Records */}
        <article
          style={{ animationDelay: '40ms' }}
          onClick={() => onNavigate(hasPermission('reports.view') ? 'reports' : 'court-dairy')}
          className={`${DX_CARD} animate-dash-fade-up p-5 flex flex-col justify-between gap-4 hover:border-indigo-300 dark:hover:border-indigo-700/70 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Total Records</p>
              <p className="font-display text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums text-slate-900 dark:text-white leading-none mt-2">
                {isInitialLoad ? '—' : <AnimatedNumber value={totalRecords} />}
              </p>
            </div>
            <span className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 tabular-nums truncate">
                {totalRecords > 0 ? `${pct(latestMonthCount, totalRecords)}%` : '0%'} in {latestMonthLabel}
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums mt-0.5 truncate">
                +{recentlyAddedCount.toLocaleString()} last 7 days
              </p>
            </div>
            <div className="w-24 h-10 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sparkData} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dxSparkIndigo" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={DROPX.indigo} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={DROPX.indigo} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Tooltip content={<RegistryTooltip showTotal={false} />} />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name="Total"
                    stroke={DROPX.indigo}
                    strokeWidth={1.75}
                    fill="url(#dxSparkIndigo)"
                    animationDuration={700}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </article>

        {/* KPI 2: Court Diary */}
        <article
          style={{ animationDelay: '90ms' }}
          onClick={() => onNavigate('court-dairy')}
          className={`${DX_CARD} animate-dash-fade-up p-5 flex flex-col justify-between gap-4 hover:border-sky-300 dark:hover:border-sky-700/70 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Court Diary</p>
              <p className="font-display text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums text-slate-900 dark:text-white leading-none mt-2">
                {isInitialLoad ? '—' : <AnimatedNumber value={cdStats.totalCases} />}
              </p>
            </div>
            <span className="w-9 h-9 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-sky-600 dark:text-sky-400 tabular-nums truncate">
                {pct(cdStats.totalCases, totalRecords)}% of registry
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums mt-0.5 truncate">
                {cdStats.pendingMatters.toLocaleString()} pending matters
              </p>
            </div>
            <div className="w-24 h-10 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={sparkData} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
                  <Tooltip content={<RegistryTooltip showTotal={false} />} />
                  <Line
                    type="monotone"
                    dataKey="courtDairy"
                    name="Court Diary"
                    stroke={DROPX.sky}
                    strokeWidth={1.75}
                    dot={false}
                    animationDuration={750}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </article>

        {/* KPI 3: Volume Book */}
        <article
          style={{ animationDelay: '140ms' }}
          onClick={() => onNavigate('volume-book')}
          className={`${DX_CARD} animate-dash-fade-up p-5 flex flex-col justify-between gap-4 hover:border-emerald-300 dark:hover:border-emerald-700/70 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Volume Book</p>
              <p className="font-display text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums text-slate-900 dark:text-white leading-none mt-2">
                {isInitialLoad ? '—' : <AnimatedNumber value={vbStats.totalRecords} />}
              </p>
            </div>
            <span className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <BookOpenCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400 tabular-nums truncate">
                {finalCompletionPct}% finalized
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums mt-0.5 truncate">
                {vbStats.completedCase.toLocaleString()} completed
              </p>
            </div>
            <div className="w-24 h-10 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={sparkData} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                  <Tooltip content={<RegistryTooltip showTotal={false} />} cursor={{ fill: 'rgba(16,185,129,0.08)' }} />
                  <Bar
                    dataKey="volumeBook"
                    name="Volume Book"
                    fill={DROPX.emerald}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={10}
                    animationDuration={800}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </article>

        {/* KPI 4: Today's Desk */}
        <article
          style={{ animationDelay: '190ms' }}
          onClick={() => onNavigate('justice-schedule')}
          className={`${DX_CARD} animate-dash-fade-up p-5 flex flex-col justify-between gap-4 hover:border-rose-300 dark:hover:border-rose-700/70 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] cursor-pointer`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">Today&apos;s Desk</p>
              <p className="font-display text-2xl sm:text-[28px] font-bold tracking-tight tabular-nums text-slate-900 dark:text-white leading-none mt-2">
                {isInitialLoad ? '—' : <AnimatedNumber value={todaysDeskTotal} />}
              </p>
            </div>
            <span className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400 tabular-nums truncate">
                {cdStats.todaysHearing} hearings · {jsStats.todaysSchedule} schedules
              </p>
              <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums mt-0.5 truncate">
                {cdStats.overdueHearing.toLocaleString()} overdue
              </p>
            </div>
            <div className="w-24 h-10 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={sparkData} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="dxSparkRose" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={DROPX.rose} stopOpacity={0.22} />
                      <stop offset="95%" stopColor={DROPX.rose} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Tooltip content={<RegistryTooltip showTotal={false} />} />
                  <Area
                    type="monotone"
                    dataKey="justiceSchedule"
                    name="Schedules"
                    stroke={DROPX.rose}
                    strokeWidth={1.75}
                    fill="url(#dxSparkRose)"
                    animationDuration={850}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </article>
      </section>

      {/* Empty Database Notice */}
      {isEmptyDatabase && (
        <div
          className={`${DX_CARD} animate-dash-fade-up px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
          style={{ animationDelay: '50ms' }}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Ready for your first official court entry
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All widgets and charts pull directly from your live database and start at zero.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
            >
              Court Diary
            </button>
            <button type="button" onClick={() => onNavigate('volume-book')} className={DX_BTN_SECONDARY}>
              Volume Book
            </button>
            <button type="button" onClick={() => onNavigate('justice-schedule')} className={DX_BTN_SECONDARY}>
              Justice Schedule
            </button>
          </div>
        </div>
      )}

      {/* Row 2: 8/4 DropX Admin Asymmetric Bento Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Main Registry Activity Chart */}
        <section
          className={`${DX_CARD} animate-dash-fade-up xl:col-span-8 flex flex-col overflow-hidden min-w-0`}
          style={{ animationDelay: '220ms' }}
        >
          <div className="p-5 flex-1 flex flex-col min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white leading-tight">
                  Registry Activity
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {chartTab === 'monthly' ? 'Monthly trend' : 'Yearly summary'} · Latest period: {latestMonthLabel}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className={DX_SEGMENT_WRAP} role="group" aria-label="Chart type">
                  <button type="button" onClick={() => setChartKind('area')} className={segBtnClass(chartKind === 'area')}>
                    Trend
                  </button>
                  <button type="button" onClick={() => setChartKind('bar')} className={segBtnClass(chartKind === 'bar')}>
                    Bars
                  </button>
                </div>
                <div className={DX_SEGMENT_WRAP} role="group" aria-label="Timeframe">
                  <button type="button" onClick={() => setChartTab('monthly')} className={segBtnClass(chartTab === 'monthly')}>
                    Monthly
                  </button>
                  <button type="button" onClick={() => setChartTab('yearly')} className={segBtnClass(chartTab === 'yearly')}>
                    Yearly
                  </button>
                </div>
                {hasPermission('reports.export') && (
                  <button
                    type="button"
                    onClick={handleQuickExport}
                    title="Download CourtDairy summary CSV"
                    aria-label="Download CourtDairy summary CSV"
                    className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-indigo-600 p-1.5 transition-colors shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Module Series Toggles */}
            <div className="flex flex-wrap items-center gap-2 mt-4">
              {SERIES_META.map((s) => {
                const active = visibleSeries[s.key];
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => toggleSeries(s.key)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-800 dark:text-slate-100'
                        : 'border-dashed border-slate-200 dark:border-slate-800 text-slate-400 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.color, opacity: active ? 1 : 0.35 }}
                    />
                    <span>{s.label}</span>
                    <span className="tabular-nums font-semibold">
                      {seriesTotals[s.key].toLocaleString()}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Chart Viewport */}
            <div className="mt-5 flex-1 min-h-[260px] sm:min-h-[300px] w-full min-w-0">
              {isInitialLoad ? (
                <div className="h-[270px] sm:h-[300px] w-full rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
              ) : !hasChartActivity && mainChartData.length === 0 ? (
                <div className="h-[270px] sm:h-[300px] w-full rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center px-4">
                  <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200">No chart data yet</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs">
                    Add records to CourtDairy, VolumnBook, or JusticeSchedule to populate trends.
                  </p>
                </div>
              ) : (
                <div className="h-[270px] sm:h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    {chartKind === 'bar' ? (
                      <BarChart
                        data={mainChartData}
                        margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                        barGap={4}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                        <Tooltip content={<RegistryTooltip />} cursor={{ fill: cursorFill }} />
                        {visibleSeries.courtDairy && (
                          <Bar dataKey="courtDairy" name="Court Diary" fill={DROPX.indigo} radius={[4, 4, 0, 0]} maxBarSize={20} animationDuration={700} />
                        )}
                        {visibleSeries.volumeBook && (
                          <Bar dataKey="volumeBook" name="Volume Book" fill={DROPX.sky} radius={[4, 4, 0, 0]} maxBarSize={20} animationDuration={800} />
                        )}
                        {visibleSeries.justiceSchedule && (
                          <Bar dataKey="justiceSchedule" name="Justice Schedule" fill={DROPX.emerald} radius={[4, 4, 0, 0]} maxBarSize={20} animationDuration={900} />
                        )}
                      </BarChart>
                    ) : (
                      <AreaChart data={mainChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="dxFillCD" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={DROPX.indigo} stopOpacity={0.2} />
                            <stop offset="95%" stopColor={DROPX.indigo} stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="dxFillVB" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={DROPX.sky} stopOpacity={0.2} />
                            <stop offset="95%" stopColor={DROPX.sky} stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="dxFillJS" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor={DROPX.emerald} stopOpacity={0.2} />
                            <stop offset="95%" stopColor={DROPX.emerald} stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                        <Tooltip content={<RegistryTooltip />} />
                        {visibleSeries.courtDairy && (
                          <Area type="monotone" dataKey="courtDairy" name="Court Diary" stroke={DROPX.indigo} strokeWidth={2} fill="url(#dxFillCD)" animationDuration={750} />
                        )}
                        {visibleSeries.volumeBook && (
                          <Area type="monotone" dataKey="volumeBook" name="Volume Book" stroke={DROPX.sky} strokeWidth={2} fill="url(#dxFillVB)" animationDuration={850} />
                        )}
                        {visibleSeries.justiceSchedule && (
                          <Area type="monotone" dataKey="justiceSchedule" name="Justice Schedule" stroke={DROPX.emerald} strokeWidth={2} fill="url(#dxFillJS)" animationDuration={950} />
                        )}
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {totalRecords.toLocaleString()} total records · Draft {draftCompletionPct}% · Final {finalCompletionPct}%
            </span>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>View full reports</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Right Side Panel: Switchable Outcomes / Registry Mix Donut */}
        <section
          className={`${DX_CARD} animate-dash-fade-up xl:col-span-4 flex flex-col overflow-hidden min-w-0`}
          style={{ animationDelay: '260ms' }}
        >
          <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white leading-tight truncate">
                {insightTab === 'outcomes' ? 'Case Results' : 'Registry Mix'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {insightTab === 'outcomes'
                  ? `${totalResultCount.toLocaleString()} classified outcomes`
                  : `${totalRecords.toLocaleString()} total records`}
              </p>
            </div>
            <div className={DX_SEGMENT_WRAP}>
              <button type="button" onClick={() => setInsightTab('outcomes')} className={segBtnClass(insightTab === 'outcomes')}>
                Results
              </button>
              <button type="button" onClick={() => setInsightTab('mix')} className={segBtnClass(insightTab === 'mix')}>
                Mix
              </button>
            </div>
          </div>

          <div className="px-5 pb-5 pt-2 flex-1 flex flex-col justify-center">
            {isInitialLoad ? (
              <div className="space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-7 rounded-md bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                ))}
              </div>
            ) : insightTab === 'mix' ? (
              <div className="flex flex-col items-center gap-5">
                <div className="relative w-[176px] h-[176px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={donutData}
                        dataKey="value"
                        nameKey="name"
                        innerRadius={56}
                        outerRadius={80}
                        strokeWidth={0}
                        paddingAngle={totalRecords > 0 ? 3 : 0}
                        animationDuration={800}
                      >
                        {donutData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      {totalRecords > 0 && <Tooltip content={<RegistryTooltip showTotal={false} />} />}
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white leading-none">
                      <AnimatedNumber value={totalRecords} />
                    </span>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">Records</span>
                  </div>
                </div>
                <div className="w-full space-y-2.5 text-xs">
                  {SERIES_META.map((s) => (
                    <div key={s.key} className={`${DX_SUBCARD} px-3.5 py-2.5 flex items-center justify-between gap-2`}>
                      <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 truncate">
                        <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: s.color }} />
                        <span className="truncate">{s.label}</span>
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        <strong className="font-semibold text-slate-900 dark:text-white">
                          {seriesTotals[s.key].toLocaleString()}
                        </strong>{' '}
                        · {pct(seriesTotals[s.key], totalRecords)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : combinedResults.length === 0 ? (
              <div className="py-12 text-center">
                <Layers className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No case results have been classified yet.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {combinedResults.map((item, idx) => {
                  const share = pct(item.count, totalResultCount);
                  const barColor = OUTCOME_COLORS[idx % OUTCOME_COLORS.length];
                  return (
                    <div key={item.name} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200 truncate">
                          <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: barColor }} />
                          <span className="truncate">{item.name}</span>
                        </span>
                        <span className="tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                          <strong className="font-semibold text-slate-900 dark:text-white">
                            {item.count.toLocaleString()}
                          </strong>{' '}
                          ({share}%)
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full animate-dash-bar-grow"
                          style={{
                            width: `${Math.max(item.count > 0 ? 5 : 0, share)}%`,
                            backgroundColor: barColor,
                            animationDelay: `${360 + idx * 55}ms`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">CourtDairy &amp; VolumnBook</span>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>Manage stages</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Row 3: 3 Balanced DropX Admin Registry Overview Cards (Court Diary, Justice Schedule, Volume Book) */}
      <section aria-label="Registry Overview Cards" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
        {/* Card 1: Court Diary */}
        <article
          style={{ animationDelay: '280ms' }}
          className={`${DX_CARD} animate-dash-fade-up flex flex-col overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                  Court Diary
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Hearings &amp; Case Disposal
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Total Cases
              </p>
              <p className="font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white leading-none mt-0.5">
                {isInitialLoad ? '—' : <AnimatedNumber value={cdStats.totalCases} />}
              </p>
            </div>
          </div>

          <div className="p-4 flex-1 space-y-2">
            {courtDiaryRows.map((m, idx) => {
              const share = pct(m.value, cdStats.totalCases);
              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => onNavigate('court-dairy')}
                  className="w-full rounded-lg px-2.5 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                      {m.label}
                    </span>
                    <span className="tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0 flex items-center gap-1.5">
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                      </strong>
                      <span>({share}%)</span>
                      <ArrowUpRight className="w-3 h-3 opacity-0 group-hover:opacity-100 text-indigo-500 transition-opacity" />
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1.5">
                    <div
                      className="h-full rounded-full animate-dash-bar-grow"
                      style={{
                        width: `${isInitialLoad ? 0 : Math.max(m.value > 0 ? 5 : 0, share)}%`,
                        backgroundColor: m.color,
                        animationDelay: `${300 + idx * 45}ms`,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Disposed: {pct(cdStats.disposedDecided, cdStats.totalCases)}%
            </span>
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="group inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>See Court Diary data</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </article>

        {/* Card 2: Justice Schedule */}
        <article
          style={{ animationDelay: '330ms' }}
          className={`${DX_CARD} animate-dash-fade-up flex flex-col overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CalendarClock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                  Justice Schedule
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Justice Schedule Dashboard
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Total Schedules
              </p>
              <p className="font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white leading-none mt-0.5">
                {isInitialLoad ? '—' : <AnimatedNumber value={jsStats.totalSchedules} />}
              </p>
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              {[
                {
                  label: "Today's Schedule",
                  value: jsStats.todaysSchedule,
                  hint: 'Scheduled for today',
                  icon: Clock,
                  color: DROPX.rose,
                  iconBox: 'bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400',
                  delay: '350ms',
                },
                {
                  label: 'Upcoming Schedule',
                  value: jsStats.upcomingSchedule,
                  hint: 'Scheduled after today',
                  icon: CheckCircle2,
                  color: DROPX.emerald,
                  iconBox: 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
                  delay: '420ms',
                },
              ].map((m) => {
                const RowIcon = m.icon;
                const share = pct(m.value, jsStats.totalSchedules);
                return (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => onNavigate('justice-schedule')}
                    className={`${DX_SUBCARD} w-full p-4 text-left hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-100/70 dark:hover:bg-slate-800/70 transition-colors cursor-pointer`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${m.iconBox}`}>
                          <RowIcon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {m.label}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {m.hint}
                          </p>
                        </div>
                      </div>
                      <span className="font-display text-2xl font-bold tabular-nums text-slate-900 dark:text-white leading-none shrink-0">
                        {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                      </span>
                    </div>
                    <div className="mt-3 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                        <span>Share of schedules</span>
                        <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {isInitialLoad ? '—' : `${share}%`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/80 dark:bg-slate-700/60 overflow-hidden">
                        <div
                          className="h-full rounded-full animate-dash-bar-grow"
                          style={{
                            width: `${isInitialLoad ? 0 : Math.max(m.value > 0 ? 5 : 0, share)}%`,
                            backgroundColor: m.color,
                            animationDelay: m.delay,
                          }}
                        />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="rounded-lg border border-dashed border-slate-200 dark:border-slate-700 px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Total active sittings</span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
                {isInitialLoad ? '—' : (jsStats.todaysSchedule + jsStats.upcomingSchedule).toLocaleString()}
              </span>
            </div>
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Upcoming: {pct(jsStats.upcomingSchedule, jsStats.totalSchedules)}%
            </span>
            <button
              type="button"
              onClick={() => onNavigate('justice-schedule')}
              className="group inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>See Justice Schedule data</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </article>

        {/* Card 3: Volume Book */}
        <article
          style={{ animationDelay: '380ms' }}
          className={`${DX_CARD} animate-dash-fade-up md:col-span-2 xl:col-span-1 flex flex-col overflow-hidden`}
        >
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-sky-50 dark:bg-sky-500/15 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white leading-tight">
                  Volume Book
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  Workflow Pending Status
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400 dark:text-slate-500">
                Total Records
              </p>
              <p className="font-display text-xl font-bold tabular-nums text-slate-900 dark:text-white leading-none mt-0.5">
                {isInitialLoad ? '—' : <AnimatedNumber value={vbStats.totalRecords} />}
              </p>
            </div>
          </div>

          <div className="p-4 flex-1 flex flex-col justify-between gap-3.5">
            <div className="grid grid-cols-2 gap-2">
              {volumeTotalRows.map((m) => (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => onNavigate('volume-book')}
                  className={`${DX_SUBCARD} px-3 py-2 text-left hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer`}
                >
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                    {m.label}
                  </p>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="font-display text-base font-bold tabular-nums text-slate-900 dark:text-white">
                      {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                    </span>
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: m.color }} />
                  </div>
                </button>
              ))}
            </div>

            <div className="border-y border-slate-100 dark:border-slate-800 py-1.5 flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <span>Workflow Pending Status</span>
              <span className="text-emerald-600 dark:text-emerald-400 tabular-nums">
                {vbStats.completedCase.toLocaleString()} done
              </span>
            </div>

            <div className="space-y-2">
              {volumeWorkflowRows.map((m, idx) => {
                const share = pct(m.value, vbStats.totalRecords);
                return (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => onNavigate('volume-book')}
                    className="w-full rounded-md px-2 py-1 text-left hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                        {m.label}
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        <strong className="font-semibold text-slate-900 dark:text-white">
                          {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                        </strong>{' '}
                        ({share}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1">
                      <div
                        className="h-full rounded-full animate-dash-bar-grow"
                        style={{
                          width: `${isInitialLoad ? 0 : Math.max(m.value > 0 ? 5 : 0, share)}%`,
                          backgroundColor: m.color,
                          animationDelay: `${380 + idx * 40}ms`,
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Completion: {pct(vbStats.completedCase, vbStats.totalRecords)}%
            </span>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="group inline-flex items-center gap-1 font-semibold text-sky-600 dark:text-sky-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>See Volume Book data</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </article>
      </section>

      {/* Row 4: 4/8 Upcoming Schedule / Activity & Recent Registry Records Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Upcoming Schedule & Activity Feed */}
        <section
          className={`${DX_CARD} animate-dash-fade-up xl:col-span-4 flex flex-col overflow-hidden min-w-0`}
          style={{ animationDelay: '420ms' }}
        >
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {timelineTab === 'schedules' ? 'Upcoming Schedule' : 'Recent Activity'}
            </h2>
            <div className={DX_SEGMENT_WRAP}>
              <button type="button" onClick={() => setTimelineTab('schedules')} className={segBtnClass(timelineTab === 'schedules')}>
                Schedules
              </button>
              <button type="button" onClick={() => setTimelineTab('activity')} className={segBtnClass(timelineTab === 'activity')}>
                Activity
              </button>
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800 xl:max-h-[390px] xl:overflow-y-auto">
            {isInitialLoad ? (
              <div className="p-5 space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                ))}
              </div>
            ) : timelineTab === 'schedules' ? (
              combinedSchedules.length === 0 ? (
                <div className="py-12 text-center px-5">
                  <CalendarClock className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">No upcoming schedules found.</p>
                </div>
              ) : (
                combinedSchedules.map((sch) => {
                  const tile = getDateTileParts(sch.scheduleDate);
                  const isToday = sch.scheduleDate === todayIso;
                  return (
                    <div key={sch.id} className="px-5 py-3.5 flex items-start gap-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                      <div
                        className={`w-11 shrink-0 rounded-lg border overflow-hidden text-center ${
                          isToday
                            ? 'border-rose-200 dark:border-rose-800/60 bg-rose-50 dark:bg-rose-500/10 text-rose-700 dark:text-rose-300'
                            : 'border-indigo-200 dark:border-indigo-800/60 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                        }`}
                      >
                        <div className="text-[10px] font-semibold tracking-wide pt-1 leading-none opacity-80">
                          {tile.month}
                        </div>
                        <div className="text-sm font-bold tabular-nums py-1 leading-none">
                          {tile.day}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {sch.venue}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {sch.description}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums flex items-center gap-1.5">
                          <span>{formatScheduleTime(sch.scheduleTime, settings.timeFormat)}</span>
                          <span aria-hidden="true">·</span>
                          <span className={isToday ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''}>
                            {isToday ? 'Today' : formatDateDMY(sch.scheduleDate)}
                          </span>
                        </p>
                      </div>
                    </div>
                  );
                })
              )
            ) : recentActivities.length === 0 ? (
              <div className="py-12 text-center px-5">
                <History className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs text-slate-500 dark:text-slate-400">No activity logs recorded yet.</p>
              </div>
            ) : (
              recentActivities.slice(0, 6).map((act) => {
                const ts = formatDateTimeDMY(act.createdAt, settings.timeFormat);
                return (
                  <div key={act.id} className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-slate-900 dark:text-white truncate">
                        {act.action} · {act.moduleName}
                      </span>
                      <span className="text-[11px] text-slate-400 tabular-nums whitespace-nowrap shrink-0">
                        {ts}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-1">
                      {act.description}
                    </p>
                  </div>
                );
              })
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate(timelineTab === 'schedules' ? 'justice-schedule' : 'activity-logs')}
            className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline transition-colors cursor-pointer"
          >
            <span>{timelineTab === 'schedules' ? 'Open JusticeSchedule' : 'View Activity Logs'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Recent Registry Records Table */}
        <section
          className={`${DX_CARD} animate-dash-fade-up xl:col-span-8 flex flex-col overflow-hidden min-w-0`}
          style={{ animationDelay: '460ms' }}
        >
          <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Recent Registry Records
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Latest live entries across all three court registry modules
              </p>
            </div>
            <div className={`${DX_SEGMENT_WRAP} self-start sm:self-auto`}>
              {(
                [
                  { id: 'court-dairy', label: 'Court Diary' },
                  { id: 'volume-book', label: 'Volume Book' },
                  { id: 'schedule', label: 'Justice Schedule' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTableTab(tab.id)}
                  className={segBtnClass(tableTab === tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1">
            {isInitialLoad ? (
              <div className="p-5 space-y-2.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                ))}
              </div>
            ) : (
              <>
                {tableTab === 'court-dairy' &&
                  (recentCourtDairy.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No CourtDairy records logged yet.
                    </div>
                  ) : (
                    <>
                      <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                        {recentCourtDairy.slice(0, 6).map((r) => (
                          <li key={r.id} className="px-5 py-3.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">
                                {r.serialNo}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDateDMY(r.dairyDate)}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {r.caseNumber}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Case {formatDateDMY(r.caseDate)} · {r.result}
                            </p>
                          </li>
                        ))}
                      </ul>
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                            <tr>
                              <th className="px-5 py-3 font-medium whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Case Number</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Case Date</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Dairy Date</th>
                              <th className="px-5 py-3 font-medium whitespace-nowrap">Result</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {recentCourtDairy.slice(0, 6).map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                <td className="px-5 py-3 tabular-nums font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
                                  {r.serialNo}
                                </td>
                                <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                                  {r.caseNumber}
                                </td>
                                <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {formatDateDMY(r.caseDate)}
                                </td>
                                <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {formatDateDMY(r.dairyDate)}
                                </td>
                                <td className="px-5 py-3 text-slate-700 dark:text-slate-200 whitespace-nowrap">
                                  {r.result}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ))}

                {tableTab === 'volume-book' &&
                  (recentVolumeBook.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No VolumnBook records logged yet.
                    </div>
                  ) : (
                    <>
                      <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                        {recentVolumeBook.slice(0, 6).map((r) => (
                          <li key={r.id} className="px-5 py-3.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold tabular-nums text-sky-600 dark:text-sky-400">
                                {r.serialNo}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                                {r.justiceName || 'No justice assigned'}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                              {r.caseNo}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Draft:{' '}
                              <span className={r.draftDate ? '' : 'text-amber-600 dark:text-amber-400 font-medium'}>
                                {r.draftDate ? formatDateDMY(r.draftDate) : 'Pending'}
                              </span>{' '}
                              · Final:{' '}
                              <span className={r.finalDate ? '' : 'text-amber-600 dark:text-amber-400 font-medium'}>
                                {r.finalDate ? formatDateDMY(r.finalDate) : 'Pending'}
                              </span>
                            </p>
                          </li>
                        ))}
                      </ul>
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                            <tr>
                              <th className="px-5 py-3 font-medium whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Case No</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Justice Name</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Draft Date</th>
                              <th className="px-5 py-3 font-medium whitespace-nowrap">Final Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {recentVolumeBook.slice(0, 6).map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                <td className="px-5 py-3 tabular-nums font-semibold text-sky-600 dark:text-sky-400 whitespace-nowrap">
                                  {r.serialNo}
                                </td>
                                <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                                  {r.caseNo}
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                                  {r.justiceName || '—'}
                                </td>
                                <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                                  {r.draftDate ? (
                                    <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(r.draftDate)}</span>
                                  ) : (
                                    <span className="text-amber-600 dark:text-amber-400 font-medium">Pending</span>
                                  )}
                                </td>
                                <td className="px-5 py-3 tabular-nums whitespace-nowrap">
                                  {r.finalDate ? (
                                    <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(r.finalDate)}</span>
                                  ) : (
                                    <span className="text-amber-600 dark:text-amber-400 font-medium">Pending</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ))}

                {tableTab === 'schedule' &&
                  (combinedSchedules.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No upcoming JusticeSchedule entries yet.
                    </div>
                  ) : (
                    <>
                      <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                        {combinedSchedules.map((s) => {
                          const isToday = s.scheduleDate === todayIso;
                          return (
                            <li key={s.id} className="px-5 py-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                                  {s.serialNo}
                                </span>
                                {isToday ? (
                                  <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium text-xs">
                                    <Clock className="w-3 h-3" />
                                    Today
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium text-xs">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Upcoming
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                                {s.venue}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDateDMY(s.scheduleDate)} · {formatScheduleTime(s.scheduleTime, settings.timeFormat)}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 text-slate-500 dark:text-slate-400">
                            <tr>
                              <th className="px-5 py-3 font-medium whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Date</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Time</th>
                              <th className="px-4 py-3 font-medium whitespace-nowrap">Venue</th>
                              <th className="px-5 py-3 font-medium whitespace-nowrap">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {combinedSchedules.map((s) => {
                              const isToday = s.scheduleDate === todayIso;
                              return (
                                <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                  <td className="px-5 py-3 tabular-nums font-semibold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                                    {s.serialNo}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {formatDateDMY(s.scheduleDate)}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {formatScheduleTime(s.scheduleTime, settings.timeFormat)}
                                  </td>
                                  <td className="px-4 py-3 font-medium text-slate-900 dark:text-white whitespace-nowrap">
                                    {s.venue}
                                  </td>
                                  <td className="px-5 py-3 whitespace-nowrap">
                                    {isToday ? (
                                      <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-medium text-xs">
                                        <Clock className="w-3.5 h-3.5" />
                                        Today
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium text-xs">
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                        Upcoming
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ))}
              </>
            )}
          </div>

          <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Showing latest entries from live database
            </span>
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
              className="inline-flex items-center gap-1 font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>Open module</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
