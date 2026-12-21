import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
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

const SERIES_META: Array<{
  key: SeriesKey;
  label: string;
  shortLabel: string;
  color: string;
}> = [
  { key: 'courtDairy', label: 'CourtDairy', shortLabel: 'CD', color: '#2C7BE5' },
  { key: 'volumeBook', label: 'VolumnBook', shortLabel: 'VB', color: '#27BCFD' },
  { key: 'justiceSchedule', label: 'JusticeSchedule', shortLabel: 'JS', color: '#00D27A' },
];

const OUTCOME_COLORS = ['#2C7BE5', '#27BCFD', '#00D27A', '#F5803E', '#6B5EAE', '#748194'];
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const FALCON_CARD =
  'rounded-xl border border-slate-200/80 dark:border-slate-800/90 bg-white dark:bg-[#121e2d] shadow-[0_7px_14px_0_rgba(65,69,88,0.06),0_3px_6px_0_rgba(0,0,0,0.04)] dark:shadow-[0_7px_18px_0_rgba(0,0,0,0.35)]';

const FALCON_CARD_HEADER =
  'px-5 py-3.5 bg-[#f9fafd] dark:bg-[#162231] border-b border-slate-200/75 dark:border-slate-800/90';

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

const CornerArcPattern: React.FC<{ color: string }> = ({ color }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 180 120"
    className="pointer-events-none absolute right-0 top-0 h-full w-40 opacity-[0.11] dark:opacity-[0.14]"
    preserveAspectRatio="xMaxYMin slice"
  >
    <circle cx="155" cy="20" r="68" fill={color} />
    <circle cx="170" cy="86" r="46" fill={color} fillOpacity="0.55" />
    <circle cx="110" cy="14" r="24" fill={color} fillOpacity="0.35" />
  </svg>
);

const RegistryTooltip: React.FC<CustomTooltipProps> = ({
  active,
  label,
  payload,
  showTotal = true,
}) => {
  if (!active || !payload || payload.length === 0) return null;
  const numericTotal = payload.reduce((acc, item) => acc + Number(item.value ?? 0), 0);

  return (
    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] px-3 py-2 shadow-[0_10px_28px_-6px_rgba(15,23,42,0.24)] text-xs min-w-[150px]">
      {label && (
        <p className="font-semibold text-[#344050] dark:text-slate-100 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
          {label}
        </p>
      )}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.dataKey ?? entry.name ?? idx}`}
            className="flex items-center justify-between gap-4"
          >
            <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: entry.color || '#2C7BE5' }}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-semibold tabular-nums text-[#344050] dark:text-white">
              {Number(entry.value ?? 0).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
      {showTotal && payload.length > 1 && (
        <div className="flex items-center justify-between gap-4 pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 font-semibold text-[#344050] dark:text-white">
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
  const [chartKind, setChartKind] = useState<'bar' | 'area'>('bar');
  const [visibleSeries, setVisibleSeries] = useState<Record<SeriesKey, boolean>>({
    courtDairy: true,
    volumeBook: true,
    justiceSchedule: true,
  });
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
  const pendingTotal = pendingDraftCount + pendingFinalCount;
  const totalRecords = totalCourtDairy + totalVolumeBook + totalJusticeSchedules;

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

  const miniBarData = useMemo(() => monthlyData.slice(-7), [monthlyData]);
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

  const gridStroke = theme === 'dark' ? '#1e2c3f' : '#edf2f9';
  const tickColor = theme === 'dark' ? '#9da9bb' : '#748194';
  const cursorFill = theme === 'dark' ? 'rgba(44,123,229,0.10)' : 'rgba(44,123,229,0.06)';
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

  const statWidgets = [
    {
      id: 'court-dairy' as AppPage,
      label: 'CourtDairy',
      value: totalCourtDairy,
      meta: totalRecords > 0 ? `${pct(totalCourtDairy, totalRecords)}% of registry` : 'Daily diary entries',
      linkLabel: 'See all entries',
      accent: '#2C7BE5',
      valueClass: 'text-[#2C7BE5] dark:text-[#6ea8fe]',
      iconBg: 'bg-[#2C7BE5]/10 text-[#2C7BE5] dark:bg-[#2C7BE5]/20 dark:text-[#86b7fe]',
      icon: FileText,
    },
    {
      id: 'volume-book' as AppPage,
      label: 'VolumnBook',
      value: totalVolumeBook,
      meta: `${draftCompletedCount} drafted · ${pendingDraftCount} pending`,
      linkLabel: 'Open ledger',
      accent: '#27BCFD',
      valueClass: 'text-[#0b84b8] dark:text-[#75d4ff]',
      iconBg: 'bg-[#27BCFD]/12 text-[#0b84b8] dark:bg-[#27BCFD]/20 dark:text-[#75d4ff]',
      icon: BookOpenCheck,
    },
    {
      id: 'justice-schedule' as AppPage,
      label: 'JusticeSchedule',
      value: totalJusticeSchedules,
      meta: `${todayCount} today · ${upcomingCount} upcoming`,
      linkLabel: 'View calendar',
      accent: '#00D27A',
      valueClass: 'text-[#00864e] dark:text-[#4ce8a2]',
      iconBg: 'bg-[#00D27A]/12 text-[#00864e] dark:bg-[#00D27A]/20 dark:text-[#4ce8a2]',
      icon: CalendarClock,
    },
    {
      id: 'volume-book' as AppPage,
      label: 'Pending Stages',
      value: pendingTotal,
      meta: `${pendingDraftCount} draft · ${pendingFinalCount} final`,
      linkLabel: 'Review stages',
      accent: '#F5803E',
      valueClass: 'text-[#c45112] dark:text-[#f8a675]',
      iconBg: 'bg-[#F5803E]/12 text-[#c45112] dark:bg-[#F5803E]/20 dark:text-[#f8a675]',
      icon: AlertCircle,
    },
  ];

  const firstName = user?.fullName?.split(' ')[0];
  const greeting = getGreetingPrefix();

  return (
    <div className="space-y-5">
      {/* Falcon-Style Greeting Header Card */}
      <section className={`${FALCON_CARD} relative overflow-hidden p-5 sm:p-6`}>
        <CornerArcPattern color="#2C7BE5" />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-[#2C7BE5] dark:text-[#6ea8fe] font-semibold">{settings.courtName}</span>
              <span aria-hidden="true">·</span>
              <span>{settings.divisionName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatDateDMY(todayIso)}</span>
            </p>
            <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#344050] dark:text-white leading-tight mt-1 [text-wrap:balance]">
              {greeting}{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-2xl tabular-nums">
              Live registry overview: {isInitialLoad ? 'loading...' : `${totalRecords.toLocaleString()} total records`}, {isInitialLoad ? '—' : `${todayCount} hearing(s) today`}, and {isInitialLoad ? '—' : `${recentlyAddedCount} entry(ies) added in the last 7 days`}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] px-3.5 py-2 text-xs font-medium text-[#344050] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {hasPermission('reports.view') && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] px-3.5 py-2 text-xs font-medium text-[#344050] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Reports</span>
              </button>
            )}
            {hasPermission('court_dairy.create') && (
              <button
                type="button"
                onClick={() => onNavigate('court-dairy')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#2C7BE5] hover:bg-[#1f68cc] text-white px-4 py-2 text-xs font-semibold shadow-[0_4px_12px_-2px_rgba(44,123,229,0.4)] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Record</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Empty Database Prompt */}
      {isEmptyDatabase && (
        <div className={`${FALCON_CARD} px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#2C7BE5]/10 text-[#2C7BE5] dark:bg-[#2C7BE5]/20 dark:text-[#86b7fe] flex items-center justify-center shrink-0 mt-0.5">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#344050] dark:text-white">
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
              className="rounded-lg bg-[#2C7BE5] hover:bg-[#1f68cc] text-white px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              CourtDairy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] text-[#344050] dark:text-slate-200 px-3.5 py-2 text-xs font-medium whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              VolumnBook
            </button>
            <button
              type="button"
              onClick={() => onNavigate('justice-schedule')}
              className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] text-[#344050] dark:text-slate-200 px-3.5 py-2 text-xs font-medium whitespace-nowrap hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              JusticeSchedule
            </button>
          </div>
        </div>
      )}

      {/* Row 1: 4 Falcon Signature KPI Stat Widgets (Subtle corner graphic + bold figure + link) */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5">
        {statWidgets.map((w) => {
          const Icon = w.icon;
          return (
            <button
              key={w.label}
              type="button"
              onClick={() => onNavigate(w.id)}
              className={`${FALCON_CARD} group relative overflow-hidden p-5 text-left transition-transform duration-150 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer`}
            >
              <CornerArcPattern color={w.accent} />
              <div className="relative">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                    {w.label}
                  </p>
                  <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${w.iconBg}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                {isInitialLoad ? (
                  <div className="h-9 w-24 rounded-md bg-slate-100 dark:bg-slate-800 animate-pulse mt-2.5" />
                ) : (
                  <p className={`font-display text-3xl font-bold tabular-nums tracking-tight mt-2 leading-none ${w.valueClass}`}>
                    {w.value.toLocaleString()}
                  </p>
                )}
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 truncate tabular-nums">
                  {w.meta}
                </p>
              </div>
              <div className="relative mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] group-hover:underline">
                <span>{w.linkLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Row 2: 4 Falcon Signature Mini-Chart & Progress Widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 sm:gap-5 items-stretch">
        {/* Widget A: Monthly Volume Mini Bar Chart */}
        <section className={`${FALCON_CARD} p-5 flex flex-col justify-between min-w-0`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                Monthly Volume
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {latestMonthLabel}
              </p>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {totalRecords > 0 ? `${pct(latestMonthCount, totalRecords)}% share` : '—'}
            </span>
          </div>

          <div className="flex items-end justify-between gap-3 mt-4">
            <div className="min-w-0">
              <p className="font-display text-2xl sm:text-[28px] font-bold tabular-nums text-[#344050] dark:text-white leading-none">
                {isInitialLoad ? '—' : latestMonthCount.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                of {totalRecords.toLocaleString()} total
              </p>
            </div>
            <div className="w-28 sm:w-32 h-[64px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={miniBarData} margin={{ top: 4, right: 0, left: 0, bottom: 0 }}>
                  <Tooltip content={<RegistryTooltip showTotal={false} />} cursor={{ fill: cursorFill }} />
                  <Bar
                    dataKey="total"
                    name="Records"
                    fill="#2C7BE5"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={11}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </section>

        {/* Widget B: Recent Entries Area Sparkline */}
        <section className={`${FALCON_CARD} overflow-hidden flex flex-col justify-between min-w-0`}>
          <div className="p-5 pb-1 flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                Recent Entries
              </p>
              <p className="font-display text-2xl sm:text-[28px] font-bold tabular-nums text-[#344050] dark:text-white leading-none mt-2">
                {isInitialLoad ? '—' : recentlyAddedCount.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5 tabular-nums">
                Last 7 days · {totalResultCount.toLocaleString()} classified
              </p>
            </div>
          </div>
          <div className="h-[66px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="falconMiniArea" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#27BCFD" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#27BCFD" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <Tooltip content={<RegistryTooltip showTotal={false} />} />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Entries"
                  stroke="#27BCFD"
                  strokeWidth={2}
                  fill="url(#falconMiniArea)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Widget C: Registry Share Mini Donut */}
        <section className={`${FALCON_CARD} p-5 flex flex-col justify-between min-w-0`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                Registry Mix
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                3 active modules
              </p>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#344050] dark:text-white">
              {totalRecords.toLocaleString()}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 mt-3">
            <div className="space-y-1.5 min-w-0 flex-1 text-xs">
              {SERIES_META.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 truncate">
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="truncate">{s.shortLabel}</span>
                  </span>
                  <span className="font-semibold tabular-nums text-[#344050] dark:text-white">
                    {pct(seriesTotals[s.key], totalRecords)}%
                  </span>
                </div>
              ))}
            </div>
            <div className="relative w-[84px] h-[84px] shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={donutData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={27}
                    outerRadius={39}
                    strokeWidth={0}
                    paddingAngle={totalRecords > 0 ? 2 : 0}
                    isAnimationActive={false}
                  >
                    {donutData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  {totalRecords > 0 && <Tooltip content={<RegistryTooltip showTotal={false} />} />}
                </PieChart>
              </ResponsiveContainer>
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="font-mono text-[11px] font-semibold tabular-nums text-[#344050] dark:text-white">
                  {totalRecords > 0 ? '100%' : '0%'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Widget D: VolumnBook Workflow Dual Progress */}
        <section className={`${FALCON_CARD} p-5 flex flex-col justify-between min-w-0`}>
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                VolumnBook Workflow
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                {totalVolumeBook.toLocaleString()} judgement volume(s)
              </p>
            </div>
          </div>

          <div className="space-y-3 mt-4">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Draft Stage</span>
                <span className="font-semibold tabular-nums text-[#0b84b8] dark:text-[#75d4ff]">
                  {draftCompletionPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#27BCFD] transition-all duration-300"
                  style={{ width: `${draftCompletionPct}%` }}
                />
              </div>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Final Stage</span>
                <span className="font-semibold tabular-nums text-[#00864e] dark:text-[#4ce8a2]">
                  {finalCompletionPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#00D27A] transition-all duration-300"
                  style={{ width: `${finalCompletionPct}%` }}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: 8/4 Falcon Analytics Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Main Registry Chart Card */}
        <section className={`${FALCON_CARD} xl:col-span-8 overflow-hidden flex flex-col min-w-0`}>
          <div className={`${FALCON_CARD_HEADER} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-semibold text-[#344050] dark:text-white">
                Registry Activity Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Toggle modules below to compare activity across time
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setChartKind('bar')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartKind === 'bar'
                      ? 'bg-white dark:bg-[#0b1727] text-[#344050] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#344050] dark:hover:text-white'
                  }`}
                >
                  Bars
                </button>
                <button
                  type="button"
                  onClick={() => setChartKind('area')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartKind === 'area'
                      ? 'bg-white dark:bg-[#0b1727] text-[#344050] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#344050] dark:hover:text-white'
                  }`}
                >
                  Trend
                </button>
              </div>
              <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setChartTab('monthly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartTab === 'monthly'
                      ? 'bg-white dark:bg-[#0b1727] text-[#344050] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#344050] dark:hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('yearly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartTab === 'yearly'
                      ? 'bg-white dark:bg-[#0b1727] text-[#344050] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#344050] dark:hover:text-white'
                  }`}
                >
                  Yearly
                </button>
              </div>
              {hasPermission('reports.export') && (
                <button
                  type="button"
                  onClick={handleQuickExport}
                  title="Download CourtDairy summary CSV"
                  aria-label="Download CourtDairy summary CSV"
                  className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] text-slate-500 hover:text-[#2C7BE5] hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="p-5 flex-1 flex flex-col min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {SERIES_META.map((s) => {
                const active = visibleSeries[s.key];
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => toggleSeries(s.key)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-slate-200 dark:border-slate-700 bg-[#f9fafd] dark:bg-[#162231] text-[#344050] dark:text-white'
                        : 'border-dashed border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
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

            <div className="mt-5 flex-1 min-h-[250px] sm:min-h-[290px] w-full min-w-0">
              {isInitialLoad ? (
                <div className="h-[260px] sm:h-[290px] w-full rounded-lg bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
              ) : !hasChartActivity && mainChartData.length === 0 ? (
                <div className="h-[260px] sm:h-[290px] w-full rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center px-4">
                  <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                  <p className="text-sm font-medium text-[#344050] dark:text-slate-200">
                    No chart data yet
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-xs">
                    Add records to CourtDairy, VolumnBook, or JusticeSchedule to populate trends.
                  </p>
                </div>
              ) : (
                <div className="h-[260px] sm:h-[290px] w-full">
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
                          <Bar dataKey="courtDairy" name="CourtDairy" fill="#2C7BE5" radius={[4, 4, 0, 0]} maxBarSize={20} />
                        )}
                        {visibleSeries.volumeBook && (
                          <Bar dataKey="volumeBook" name="VolumnBook" fill="#27BCFD" radius={[4, 4, 0, 0]} maxBarSize={20} />
                        )}
                        {visibleSeries.justiceSchedule && (
                          <Bar dataKey="justiceSchedule" name="JusticeSchedule" fill="#00D27A" radius={[4, 4, 0, 0]} maxBarSize={20} />
                        )}
                      </BarChart>
                    ) : (
                      <AreaChart data={mainChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <defs>
                          <linearGradient id="falconFillCD" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2C7BE5" stopOpacity={0.28} />
                            <stop offset="95%" stopColor="#2C7BE5" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="falconFillVB" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#27BCFD" stopOpacity={0.25} />
                            <stop offset="95%" stopColor="#27BCFD" stopOpacity={0} />
                          </linearGradient>
                          <linearGradient id="falconFillJS" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#00D27A" stopOpacity={0.24} />
                            <stop offset="95%" stopColor="#00D27A" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fill: tickColor, fontSize: 12 }} axisLine={false} tickLine={false} />
                        <Tooltip content={<RegistryTooltip />} />
                        {visibleSeries.courtDairy && (
                          <Area type="monotone" dataKey="courtDairy" name="CourtDairy" stroke="#2C7BE5" strokeWidth={2} fill="url(#falconFillCD)" />
                        )}
                        {visibleSeries.volumeBook && (
                          <Area type="monotone" dataKey="volumeBook" name="VolumnBook" stroke="#27BCFD" strokeWidth={2} fill="url(#falconFillVB)" />
                        )}
                        {visibleSeries.justiceSchedule && (
                          <Area type="monotone" dataKey="justiceSchedule" name="JusticeSchedule" stroke="#00D27A" strokeWidth={2} fill="url(#falconFillJS)" />
                        )}
                      </AreaChart>
                    )}
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </div>

          <div className="px-5 py-3 bg-[#f9fafd] dark:bg-[#162231] border-t border-slate-200/75 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              {chartTab === 'monthly' ? 'Monthly' : 'Yearly'} live view · {totalRecords.toLocaleString()} total records
            </span>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>View full reports</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Case Result Distribution Widget */}
        <section className={`${FALCON_CARD} xl:col-span-4 overflow-hidden flex flex-col min-w-0`}>
          <div className={`${FALCON_CARD_HEADER} flex items-center justify-between gap-2`}>
            <div>
              <h2 className="font-display text-sm font-semibold text-[#344050] dark:text-white">
                Case Result Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Top recorded outcomes
              </p>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {totalResultCount.toLocaleString()} total
            </span>
          </div>

          <div className="p-5 flex-1 flex flex-col">
            {isInitialLoad ? (
              <div className="space-y-3.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-7 rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
                ))}
              </div>
            ) : combinedResults.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                <Layers className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No case results have been classified yet.
                </p>
              </div>
            ) : (
              <div className="space-y-4 flex-1 flex flex-col justify-center">
                {combinedResults.map((item, idx) => {
                  const share = pct(item.count, totalResultCount);
                  const barColor = OUTCOME_COLORS[idx % OUTCOME_COLORS.length];
                  return (
                    <div key={item.name} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="font-semibold text-[#344050] dark:text-slate-200 truncate">
                          {item.name}
                        </span>
                        <span className="tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                          <span className="font-semibold text-[#344050] dark:text-white">
                            {item.count.toLocaleString()}
                          </span>{' '}
                          · {share}%
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${Math.max(item.count > 0 ? 5 : 0, share)}%`,
                            backgroundColor: barColor,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="px-5 py-3 bg-[#f9fafd] dark:bg-[#162231] border-t border-slate-200/75 dark:border-slate-800/90 flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              CourtDairy &amp; VolumnBook
            </span>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="inline-flex items-center gap-1 font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>Manage stages</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>
      </div>

      {/* Row 4: 4/8 Falcon Events & Live Records Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Upcoming Hearings (Falcon Calendar Date-Tile Style) & Activity Feed */}
        <section className={`${FALCON_CARD} xl:col-span-4 overflow-hidden flex flex-col min-w-0`}>
          <div className={`${FALCON_CARD_HEADER} flex flex-wrap items-center justify-between gap-2`}>
            <h2 className="font-display text-sm font-semibold text-[#344050] dark:text-white">
              {timelineTab === 'schedules' ? 'Upcoming Schedule' : 'Recent Activity'}
            </h2>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setTimelineTab('schedules')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  timelineTab === 'schedules'
                    ? 'bg-white dark:bg-[#0b1727] text-[#344050] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#344050] dark:hover:text-white'
                }`}
              >
                Schedules
              </button>
              <button
                type="button"
                onClick={() => setTimelineTab('activity')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  timelineTab === 'activity'
                    ? 'bg-white dark:bg-[#0b1727] text-[#344050] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#344050] dark:hover:text-white'
                }`}
              >
                Activity
              </button>
            </div>
          </div>

          <div className="flex-1 divide-y divide-slate-100 dark:divide-slate-800/90 xl:max-h-[390px] xl:overflow-y-auto">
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
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No upcoming schedules found.
                  </p>
                </div>
              ) : (
                combinedSchedules.map((sch) => {
                  const tile = getDateTileParts(sch.scheduleDate);
                  const isToday = sch.scheduleDate === todayIso;
                  return (
                    <div key={sch.id} className="px-5 py-3.5 flex items-start gap-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                      {/* Falcon-style mini calendar tile */}
                      <div className="w-11 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden text-center bg-white dark:bg-[#0b1727]">
                        <div className={`text-[10px] font-bold tracking-wide py-0.5 ${isToday ? 'bg-[#e63757] text-white' : 'bg-[#2C7BE5] text-white'}`}>
                          {tile.month}
                        </div>
                        <div className="text-sm font-bold tabular-nums text-[#344050] dark:text-white py-1 leading-none">
                          {tile.day}
                        </div>
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[#344050] dark:text-white truncate">
                          {sch.venue}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {sch.description}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums flex items-center gap-1.5">
                          <span>{formatScheduleTime(sch.scheduleTime, settings.timeFormat)}</span>
                          <span aria-hidden="true">·</span>
                          <span className={isToday ? 'text-[#e63757] dark:text-[#fb7185] font-semibold' : ''}>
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
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No activity logs recorded yet.
                </p>
              </div>
            ) : (
              recentActivities.slice(0, 6).map((act) => {
                const ts = formatDateTimeDMY(act.createdAt, settings.timeFormat);
                return (
                  <div key={act.id} className="px-5 py-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/35 transition-colors">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#344050] dark:text-white truncate">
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
            className="px-5 py-3 bg-[#f9fafd] dark:bg-[#162231] border-t border-slate-200/75 dark:border-slate-800/90 inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] hover:underline transition-colors cursor-pointer"
          >
            <span>{timelineTab === 'schedules' ? 'Open JusticeSchedule' : 'View Activity Logs'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Recent Registry Records Table Card */}
        <section className={`${FALCON_CARD} xl:col-span-8 overflow-hidden flex flex-col min-w-0`}>
          <div className={`${FALCON_CARD_HEADER} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div>
              <h2 className="font-display text-sm font-semibold text-[#344050] dark:text-white">
                Recent Registry Records
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Latest live entries across all three modules
              </p>
            </div>
            <div className="inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 self-start sm:self-auto">
              {(
                [
                  { id: 'court-dairy', label: 'CourtDairy' },
                  { id: 'volume-book', label: 'VolumnBook' },
                  { id: 'schedule', label: 'JusticeSchedule' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTableTab(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    tableTab === tab.id
                      ? 'bg-white dark:bg-[#0b1727] text-[#344050] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#344050] dark:hover:text-white'
                  }`}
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
                              <span className="text-xs font-semibold tabular-nums text-[#2C7BE5] dark:text-[#6ea8fe]">
                                {r.serialNo}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDateDMY(r.dairyDate)}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-[#344050] dark:text-white truncate">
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
                          <thead className="border-b border-slate-200/80 dark:border-slate-800 bg-[#edf2f9]/65 dark:bg-[#1a293a] text-[#344050] dark:text-slate-200">
                            <tr>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Case Number</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Case Date</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Dairy Date</th>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Result</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {recentCourtDairy.slice(0, 6).map((r) => (
                              <tr key={r.id} className="hover:bg-[#f9fafd] dark:hover:bg-slate-800/40 transition-colors">
                                <td className="px-5 py-3 tabular-nums font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] whitespace-nowrap">
                                  {r.serialNo}
                                </td>
                                <td className="px-4 py-3 font-medium text-[#344050] dark:text-white whitespace-nowrap">
                                  {r.caseNumber}
                                </td>
                                <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {formatDateDMY(r.caseDate)}
                                </td>
                                <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                  {formatDateDMY(r.dairyDate)}
                                </td>
                                <td className="px-5 py-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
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
                              <span className="text-xs font-semibold tabular-nums text-[#2C7BE5] dark:text-[#6ea8fe]">
                                {r.serialNo}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                                {r.justiceName || 'No justice assigned'}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-[#344050] dark:text-white truncate">
                              {r.caseNo}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Draft:{' '}
                              <span className={r.draftDate ? '' : 'text-[#c45112] dark:text-[#f8a675] font-medium'}>
                                {r.draftDate ? formatDateDMY(r.draftDate) : 'Pending'}
                              </span>{' '}
                              · Final:{' '}
                              <span className={r.finalDate ? '' : 'text-[#c45112] dark:text-[#f8a675] font-medium'}>
                                {r.finalDate ? formatDateDMY(r.finalDate) : 'Pending'}
                              </span>
                            </p>
                          </li>
                        ))}
                      </ul>
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="border-b border-slate-200/80 dark:border-slate-800 bg-[#edf2f9]/65 dark:bg-[#1a293a] text-[#344050] dark:text-slate-200">
                            <tr>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Case No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Justice Name</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Draft Date</th>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Final Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {recentVolumeBook.slice(0, 6).map((r) => (
                              <tr key={r.id} className="hover:bg-[#f9fafd] dark:hover:bg-slate-800/40 transition-colors">
                                <td className="px-5 py-3 tabular-nums font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] whitespace-nowrap">
                                  {r.serialNo}
                                </td>
                                <td className="px-4 py-3 font-medium text-[#344050] dark:text-white whitespace-nowrap">
                                  {r.caseNo}
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                                  {r.justiceName || '—'}
                                </td>
                                <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                                  {r.draftDate ? (
                                    <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(r.draftDate)}</span>
                                  ) : (
                                    <span className="text-[#c45112] dark:text-[#f8a675] font-medium">Pending</span>
                                  )}
                                </td>
                                <td className="px-5 py-3 tabular-nums whitespace-nowrap">
                                  {r.finalDate ? (
                                    <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(r.finalDate)}</span>
                                  ) : (
                                    <span className="text-[#c45112] dark:text-[#f8a675] font-medium">Pending</span>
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
                                <span className="text-xs font-semibold tabular-nums text-[#2C7BE5] dark:text-[#6ea8fe]">
                                  {s.serialNo}
                                </span>
                                {isToday ? (
                                  <span className="inline-flex items-center gap-1 text-[#e63757] dark:text-[#fb7185] font-medium text-xs">
                                    <Clock className="w-3 h-3" />
                                    Today
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[#00864e] dark:text-[#4ce8a2] font-medium text-xs">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Upcoming
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-medium text-[#344050] dark:text-white truncate">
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
                          <thead className="border-b border-slate-200/80 dark:border-slate-800 bg-[#edf2f9]/65 dark:bg-[#1a293a] text-[#344050] dark:text-slate-200">
                            <tr>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Date</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Time</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Venue</th>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                            {combinedSchedules.map((s) => {
                              const isToday = s.scheduleDate === todayIso;
                              return (
                                <tr key={s.id} className="hover:bg-[#f9fafd] dark:hover:bg-slate-800/40 transition-colors">
                                  <td className="px-5 py-3 tabular-nums font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] whitespace-nowrap">
                                    {s.serialNo}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {formatDateDMY(s.scheduleDate)}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {formatScheduleTime(s.scheduleTime, settings.timeFormat)}
                                  </td>
                                  <td className="px-4 py-3 font-medium text-[#344050] dark:text-white whitespace-nowrap">
                                    {s.venue}
                                  </td>
                                  <td className="px-5 py-3 whitespace-nowrap">
                                    {isToday ? (
                                      <span className="inline-flex items-center gap-1 text-[#e63757] dark:text-[#fb7185] font-medium text-xs">
                                        <Clock className="w-3.5 h-3.5" />
                                        Today
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[#00864e] dark:text-[#4ce8a2] font-medium text-xs">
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

          <div className="px-5 py-3 bg-[#f9fafd] dark:bg-[#162231] border-t border-slate-200/75 dark:border-slate-800/90 flex flex-wrap items-center justify-between gap-2 text-xs">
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
              className="inline-flex items-center gap-1 font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] hover:underline whitespace-nowrap cursor-pointer"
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
