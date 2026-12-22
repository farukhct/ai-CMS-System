import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  { key: 'courtDairy', label: 'Court Diary', shortLabel: 'CD', color: '#2C7BE5' },
  { key: 'volumeBook', label: 'Volume Book', shortLabel: 'VB', color: '#27BCFD' },
  { key: 'justiceSchedule', label: 'Justice Schedule', shortLabel: 'JS', color: '#00D27A' },
];

const OUTCOME_COLORS = ['#2C7BE5', '#27BCFD', '#00D27A', '#6B5EAE', '#F5803E', '#E63757'];
const MONTH_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

const FALCON_CARD =
  'rounded-lg border border-slate-200/80 dark:border-[#1f3047] bg-white dark:bg-[#121e2d] shadow-[0_7px_14px_0_rgba(65,69,88,0.08),0_3px_6px_0_rgba(0,0,0,0.05)] dark:shadow-[0_7px_18px_0_rgba(0,0,0,0.38)] transition-all duration-200';

const FALCON_CARD_HEADER =
  'px-5 py-3.5 bg-[#f9fafd] dark:bg-[#162231] border-b border-slate-200/75 dark:border-[#1f3047]';

const FALCON_CARD_FOOTER =
  'px-5 py-3 bg-[#f9fafd] dark:bg-[#162231] border-t border-slate-200/75 dark:border-[#1f3047]';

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
  duration = 650,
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

  const firstName = user?.fullName?.split(' ')[0];
  const greeting = getGreetingPrefix();

  return (
    <div className="space-y-5">
      {/* Falcon Support Desk Greeting & Quick-KPI Header Card */}
      <section className={`${FALCON_CARD} animate-dash-fade-up relative overflow-hidden`}>
        <div className="h-[3px] w-full bg-gradient-to-r from-[#2C7BE5] via-[#27BCFD] to-[#00D27A]" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-[#2C7BE5]/[0.06] dark:bg-[#2C7BE5]/[0.12] blur-xl"
        />
        <div className="relative p-5 sm:p-6 flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#5e6e82] dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="font-semibold text-[#2C7BE5] dark:text-[#6ea8fe]">{settings.courtName}</span>
              <span aria-hidden="true">·</span>
              <span>{settings.divisionName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{formatDateDMY(todayIso)}</span>
            </p>
            <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#344050] dark:text-white leading-tight mt-1">
              {greeting}{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="text-xs sm:text-sm text-[#5e6e82] dark:text-slate-400 mt-1 max-w-2xl">
              Live registry desk overview for hearings, justice schedules, and volume book workflow status.
            </p>
            <div className="flex flex-wrap items-center gap-2 mt-4">
              <button
                type="button"
                onClick={loadDashboard}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] hover:bg-[#f9fafd] dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-[#344050] dark:text-slate-200 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              {hasPermission('reports.view') && (
                <button
                  type="button"
                  onClick={() => onNavigate('reports')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] hover:bg-[#f9fafd] dark:hover:bg-slate-800 px-3 py-1.5 text-xs font-medium text-[#344050] dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5" />
                  <span>Reports</span>
                </button>
              )}
              {hasPermission('court_dairy.create') && (
                <button
                  type="button"
                  onClick={() => onNavigate('court-dairy')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-md bg-[#2C7BE5] hover:bg-[#1a68d1] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Record</span>
                </button>
              )}
            </div>
          </div>

          {/* Support Desk Quick Summary Strip */}
          <div className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-[#1f3047] rounded-lg border border-slate-200/80 dark:border-[#1f3047] bg-[#f9fafd] dark:bg-[#162231] shrink-0 xl:min-w-[390px]">
            <div className="px-3.5 sm:px-5 py-3.5 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-semibold text-[#5e6e82] dark:text-slate-400">
                <Layers className="w-3.5 h-3.5 text-[#2C7BE5] shrink-0" />
                <span className="truncate">Total Records</span>
              </div>
              <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#344050] dark:text-white mt-1 leading-none">
                {isInitialLoad ? '—' : <AnimatedNumber value={totalRecords} />}
              </p>
            </div>
            <div className="px-3.5 sm:px-5 py-3.5 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-semibold text-[#5e6e82] dark:text-slate-400">
                <Clock className="w-3.5 h-3.5 text-[#E63757] shrink-0" />
                <span className="truncate">Today&apos;s Desk</span>
              </div>
              <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#E63757] dark:text-[#fb7185] mt-1 leading-none">
                {isInitialLoad ? '—' : <AnimatedNumber value={cdStats.todaysHearing + jsStats.todaysSchedule} />}
              </p>
            </div>
            <div className="px-3.5 sm:px-5 py-3.5 text-center sm:text-left">
              <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-semibold text-[#5e6e82] dark:text-slate-400">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#00D27A] shrink-0" />
                <span className="truncate">Last 7 Days</span>
              </div>
              <p className="font-display text-xl sm:text-2xl font-bold tabular-nums text-[#00864e] dark:text-[#4ce8a2] mt-1 leading-none">
                {isInitialLoad ? '—' : <AnimatedNumber value={recentlyAddedCount} />}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Support Desk Primary Overview Cards: Court Diary, Justice Schedule, Volume Book */}
      <section aria-label="Registry Overview Cards" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 items-stretch">
        {/* Card 1: Court Diary */}
        <article
          style={{ animationDelay: '60ms' }}
          className={`${FALCON_CARD} animate-dash-fade-up overflow-hidden flex flex-col hover:border-[#2C7BE5]/45 hover:-translate-y-0.5`}
        >
          <div className="h-[3px] w-full bg-[#2C7BE5]" />
          <div className={`${FALCON_CARD_HEADER} flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#2C7BE5]/12 text-[#2C7BE5] dark:bg-[#2C7BE5]/20 dark:text-[#6ea8fe] flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#344050] dark:text-white leading-tight">
                  Court Diary
                </h2>
                <p className="text-[11px] text-[#5e6e82] dark:text-slate-400 truncate">
                  Hearings &amp; Case Disposal
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#748194] dark:text-slate-400">
                Total Cases
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-[#2C7BE5] dark:text-[#6ea8fe] leading-none mt-0.5">
                {isInitialLoad ? '—' : <AnimatedNumber value={cdStats.totalCases} />}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-px bg-slate-200/75 dark:bg-[#1f3047] flex-1">
            {[
              { label: "Today's hearing", value: cdStats.todaysHearing, color: '#27BCFD', textClass: 'text-[#0b84b8] dark:text-[#75d4ff]' },
              { label: "Tomorrow's hearing", value: cdStats.tomorrowsHearing, color: '#6B5EAE', textClass: 'text-[#6B5EAE] dark:text-[#a89fe6]' },
              { label: 'Upcoming hearing', value: cdStats.upcomingHearing, color: '#00D27A', textClass: 'text-[#00864e] dark:text-[#4ce8a2]' },
              { label: 'Overdue hearing', value: cdStats.overdueHearing, color: '#E63757', textClass: 'text-[#e63757] dark:text-[#fb7185]' },
              { label: 'Pending Matters', value: cdStats.pendingMatters, color: '#F5803E', textClass: 'text-[#c45112] dark:text-[#f8a675]' },
              { label: 'Disposed/Decided', value: cdStats.disposedDecided, color: '#0D9488', textClass: 'text-[#0a7b67] dark:text-[#5eead4]' },
            ].map((m, idx) => {
              const barPct = pct(m.value, cdStats.totalCases);
              return (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => onNavigate('court-dairy')}
                  className="bg-white dark:bg-[#121e2d] hover:bg-[#f9fafd] dark:hover:bg-[#162231] p-3.5 text-left transition-colors cursor-pointer flex flex-col justify-between"
                >
                  <p className="text-[11px] font-semibold text-[#5e6e82] dark:text-slate-300 leading-snug">
                    {m.label}
                  </p>
                  <p className={`font-display text-xl font-bold tabular-nums leading-tight mt-1 ${m.textClass}`}>
                    {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                  </p>
                  <div className="h-1 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-2">
                    <div
                      className="h-full rounded-full animate-dash-bar-grow"
                      style={{
                        width: `${isInitialLoad ? 0 : Math.max(m.value > 0 ? 6 : 0, Math.min(100, barPct))}%`,
                        backgroundColor: m.color,
                        animationDelay: `${160 + idx * 45}ms`,
                      }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className={`${FALCON_CARD_FOOTER} flex flex-col gap-2.5`}>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#5e6e82] dark:text-slate-400">Disposed/Decided rate</span>
                <span className="font-semibold tabular-nums text-[#344050] dark:text-white">
                  {isInitialLoad ? '—' : `${pct(cdStats.disposedDecided, cdStats.totalCases)}%`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#2C7BE5] animate-dash-bar-grow"
                  style={{
                    width: `${isInitialLoad ? 0 : Math.max(cdStats.disposedDecided > 0 ? 5 : 0, pct(cdStats.disposedDecided, cdStats.totalCases))}%`,
                    animationDelay: '260ms',
                  }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="group inline-flex items-center justify-between text-xs font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] hover:underline cursor-pointer"
            >
              <span>See Court Diary data</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </article>

        {/* Card 2: Justice Schedule */}
        <article
          style={{ animationDelay: '120ms' }}
          className={`${FALCON_CARD} animate-dash-fade-up overflow-hidden flex flex-col hover:border-[#00D27A]/50 hover:-translate-y-0.5`}
        >
          <div className="h-[3px] w-full bg-[#00D27A]" />
          <div className={`${FALCON_CARD_HEADER} flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#00D27A]/12 text-[#00864e] dark:bg-[#00D27A]/20 dark:text-[#4ce8a2] flex items-center justify-center shrink-0">
                <CalendarClock className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#344050] dark:text-white leading-tight">
                  Justice Schedule
                </h2>
                <p className="text-[11px] text-[#5e6e82] dark:text-slate-400 truncate">
                  Justice Schedule Dashboard
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#748194] dark:text-slate-400">
                Total Schedules
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-[#00864e] dark:text-[#4ce8a2] leading-none mt-0.5">
                {isInitialLoad ? '—' : <AnimatedNumber value={jsStats.totalSchedules} />}
              </p>
            </div>
          </div>

          <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3.5">
            <div className="space-y-3">
              {[
                {
                  label: "Today's Schedule",
                  value: jsStats.todaysSchedule,
                  hint: 'Scheduled for today',
                  share: pct(jsStats.todaysSchedule, jsStats.totalSchedules),
                  icon: Clock,
                  color: '#E63757',
                  iconBg: 'bg-[#E63757]/10 text-[#E63757] dark:bg-[#E63757]/20 dark:text-[#fda4af]',
                  valClass: 'text-[#e63757] dark:text-[#fb7185]',
                  delay: '220ms',
                },
                {
                  label: 'Upcoming Schedule',
                  value: jsStats.upcomingSchedule,
                  hint: 'Scheduled after today',
                  share: pct(jsStats.upcomingSchedule, jsStats.totalSchedules),
                  icon: CheckCircle2,
                  color: '#00D27A',
                  iconBg: 'bg-[#00D27A]/12 text-[#00864e] dark:bg-[#00D27A]/20 dark:text-[#4ce8a2]',
                  valClass: 'text-[#00864e] dark:text-[#4ce8a2]',
                  delay: '300ms',
                },
              ].map((m) => {
                const RowIcon = m.icon;
                return (
                  <button
                    key={m.label}
                    type="button"
                    onClick={() => onNavigate('justice-schedule')}
                    className="w-full rounded-lg border border-slate-200/75 dark:border-[#1f3047] bg-[#f9fafd] dark:bg-[#162231] hover:border-slate-300 dark:hover:border-slate-600 p-3.5 text-left transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${m.iconBg}`}>
                          <RowIcon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#344050] dark:text-slate-100 truncate">
                            {m.label}
                          </p>
                          <p className="text-[11px] text-[#748194] dark:text-slate-400 truncate">
                            {m.hint}
                          </p>
                        </div>
                      </div>
                      <p className={`font-display text-2xl font-bold tabular-nums leading-none shrink-0 ${m.valClass}`}>
                        {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                      </p>
                    </div>
                    <div className="mt-2.5 space-y-1">
                      <div className="flex items-center justify-between text-[11px] text-[#748194] dark:text-slate-400">
                        <span>Share of schedules</span>
                        <span className="tabular-nums font-semibold text-[#344050] dark:text-slate-200">
                          {isInitialLoad ? '—' : `${m.share}%`}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full animate-dash-bar-grow"
                          style={{
                            width: `${isInitialLoad ? 0 : Math.max(m.value > 0 ? 6 : 0, m.share)}%`,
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

            <div className="rounded-lg border border-dashed border-slate-200 dark:border-[#1f3047] px-3.5 py-2.5 flex items-center justify-between text-xs">
              <span className="text-[#5e6e82] dark:text-slate-400">Total active sittings</span>
              <span className="font-semibold tabular-nums text-[#344050] dark:text-white">
                {isInitialLoad ? '—' : (jsStats.todaysSchedule + jsStats.upcomingSchedule).toLocaleString()}
              </span>
            </div>
          </div>

          <div className={`${FALCON_CARD_FOOTER} flex flex-col gap-2.5`}>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#5e6e82] dark:text-slate-400">Upcoming share</span>
                <span className="font-semibold tabular-nums text-[#344050] dark:text-white">
                  {isInitialLoad ? '—' : `${pct(jsStats.upcomingSchedule, jsStats.totalSchedules)}%`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#00D27A] animate-dash-bar-grow"
                  style={{
                    width: `${isInitialLoad ? 0 : Math.max(jsStats.upcomingSchedule > 0 ? 5 : 0, pct(jsStats.upcomingSchedule, jsStats.totalSchedules))}%`,
                    animationDelay: '320ms',
                  }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('justice-schedule')}
              className="group inline-flex items-center justify-between text-xs font-semibold text-[#00864e] dark:text-[#4ce8a2] hover:underline cursor-pointer"
            >
              <span>See Justice Schedule data</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </article>

        {/* Card 3: Volume Book */}
        <article
          style={{ animationDelay: '180ms' }}
          className={`${FALCON_CARD} animate-dash-fade-up md:col-span-2 xl:col-span-1 overflow-hidden flex flex-col hover:border-[#27BCFD]/55 hover:-translate-y-0.5`}
        >
          <div className="h-[3px] w-full bg-[#27BCFD]" />
          <div className={`${FALCON_CARD_HEADER} flex items-center justify-between gap-3`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[#27BCFD]/12 text-[#0b84b8] dark:bg-[#27BCFD]/20 dark:text-[#75d4ff] flex items-center justify-center shrink-0">
                <BookOpenCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-[#344050] dark:text-white leading-tight">
                  Volume Book
                </h2>
                <p className="text-[11px] text-[#5e6e82] dark:text-slate-400 truncate">
                  Workflow Pending Status
                </p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[#748194] dark:text-slate-400">
                Total Records
              </p>
              <p className="font-display text-2xl font-bold tabular-nums text-[#0b84b8] dark:text-[#75d4ff] leading-none mt-0.5">
                {isInitialLoad ? '—' : <AnimatedNumber value={vbStats.totalRecords} />}
              </p>
            </div>
          </div>

          {/* Totals Group */}
          <div className="grid grid-cols-2 gap-px bg-slate-200/75 dark:bg-[#1f3047]">
            {[
              { label: 'Total Judgement', value: vbStats.totalJudgement, textClass: 'text-[#6B5EAE] dark:text-[#a89fe6]' },
              { label: 'Total Draft', value: vbStats.totalDraft, textClass: 'text-[#0b84b8] dark:text-[#75d4ff]' },
              { label: 'Total Final', value: vbStats.totalFinal, textClass: 'text-[#0a7b67] dark:text-[#5eead4]' },
              { label: 'Total Dispatched', value: vbStats.totalDispatched, textClass: 'text-[#00864e] dark:text-[#4ce8a2]' },
            ].map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => onNavigate('volume-book')}
                className="bg-white dark:bg-[#121e2d] hover:bg-[#f9fafd] dark:hover:bg-[#162231] px-3.5 py-2.5 text-left transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-medium text-[#5e6e82] dark:text-slate-400 leading-snug">
                  {m.label}
                </p>
                <p className={`font-display text-lg font-bold tabular-nums leading-tight mt-0.5 ${m.textClass}`}>
                  {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                </p>
              </button>
            ))}
          </div>

          {/* Workflow Pending Status Divider */}
          <div className="px-4 py-1.5 bg-[#f9fafd] dark:bg-[#162231] border-y border-slate-200/75 dark:border-[#1f3047] flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#5e6e82] dark:text-slate-400">
              Workflow Pending Status
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-[#00864e] dark:text-[#4ce8a2]">
              {vbStats.completedCase.toLocaleString()} done
            </span>
          </div>

          {/* Workflow Group */}
          <div className="grid grid-cols-2 gap-px bg-slate-200/75 dark:bg-[#1f3047] flex-1">
            {[
              { label: 'Judgment Given', value: vbStats.judgementGiven, textClass: 'text-[#2C7BE5] dark:text-[#6ea8fe]' },
              { label: 'Awaiting Draft', value: vbStats.awaitingDraft, textClass: 'text-[#c45112] dark:text-[#f8a675]' },
              { label: 'Awaiting Final', value: vbStats.awaitingFinal, textClass: 'text-[#b45309] dark:text-[#fcd34d]' },
              { label: 'Awaiting Dispatch', value: vbStats.awaitingDispatch, textClass: 'text-[#e63757] dark:text-[#fb7185]' },
            ].map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => onNavigate('volume-book')}
                className="bg-white dark:bg-[#121e2d] hover:bg-[#f9fafd] dark:hover:bg-[#162231] px-3.5 py-2.5 text-left transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-medium text-[#5e6e82] dark:text-slate-400 leading-snug">
                  {m.label}
                </p>
                <p className={`font-display text-lg font-bold tabular-nums leading-tight mt-0.5 ${m.textClass}`}>
                  {isInitialLoad ? '—' : <AnimatedNumber value={m.value} />}
                </p>
              </button>
            ))}
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="col-span-2 bg-[#00D27A]/[0.06] dark:bg-[#00D27A]/10 hover:bg-[#00D27A]/12 dark:hover:bg-[#00D27A]/18 px-4 py-2.5 flex items-center justify-between gap-2 transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00864e] dark:text-[#4ce8a2]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Completed Case</span>
              </span>
              <span className="font-display text-lg font-bold tabular-nums text-[#00864e] dark:text-[#4ce8a2] leading-none">
                {isInitialLoad ? '—' : <AnimatedNumber value={vbStats.completedCase} />}
              </span>
            </button>
          </div>

          <div className={`${FALCON_CARD_FOOTER} flex flex-col gap-2.5`}>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-medium text-[#5e6e82] dark:text-slate-400">Completion rate</span>
                <span className="font-semibold tabular-nums text-[#344050] dark:text-white">
                  {isInitialLoad ? '—' : `${pct(vbStats.completedCase, vbStats.totalRecords)}%`}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200/75 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#27BCFD] animate-dash-bar-grow"
                  style={{
                    width: `${isInitialLoad ? 0 : Math.max(vbStats.completedCase > 0 ? 5 : 0, pct(vbStats.completedCase, vbStats.totalRecords))}%`,
                    animationDelay: '360ms',
                  }}
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="group inline-flex items-center justify-between text-xs font-semibold text-[#0b84b8] dark:text-[#75d4ff] hover:underline cursor-pointer"
            >
              <span>See Volume Book data</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
            </button>
          </div>
        </article>
      </section>

      {/* Empty Database Prompt */}
      {isEmptyDatabase && (
        <div
          className={`${FALCON_CARD} animate-dash-fade-up px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}
          style={{ animationDelay: '50ms' }}
        >
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-full bg-[#2C7BE5]/12 text-[#2C7BE5] dark:bg-[#2C7BE5]/20 dark:text-[#6ea8fe] flex items-center justify-center shrink-0 mt-0.5">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#344050] dark:text-white">
                Ready for your first official court entry
              </h2>
              <p className="text-xs text-[#5e6e82] dark:text-slate-400 mt-0.5">
                All widgets and charts pull directly from your live database and start at zero.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="rounded-md bg-[#2C7BE5] hover:bg-[#1a68d1] text-white px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors"
            >
              Court Diary
            </button>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] text-[#344050] dark:text-slate-200 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-[#f9fafd] dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              Volume Book
            </button>
            <button
              type="button"
              onClick={() => onNavigate('justice-schedule')}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1727] text-[#344050] dark:text-slate-200 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-[#f9fafd] dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              Justice Schedule
            </button>
          </div>
        </div>
      )}

      {/* Row 2: 4 Falcon Support Desk Compact Sparkline Widgets */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-stretch">
        {/* Widget A: Monthly Volume Mini Bar Chart */}
        <section
          className={`${FALCON_CARD} animate-dash-fade-up overflow-hidden flex flex-col justify-between min-w-0 hover:-translate-y-0.5`}
          style={{ animationDelay: '220ms' }}
        >
          <div className="h-[3px] w-full bg-[#2C7BE5]" />
          <div className="p-5 flex-1 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                  Monthly Volume
                </p>
                <p className="text-[11px] text-[#748194] dark:text-slate-400 mt-0.5 tabular-nums">
                  {latestMonthLabel}
                </p>
              </div>
              <span className="text-[11px] font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] tabular-nums whitespace-nowrap">
                {totalRecords > 0 ? `${pct(latestMonthCount, totalRecords)}% share` : '—'}
              </span>
            </div>

            <div className="flex items-end justify-between gap-3 mt-4">
              <div className="min-w-0">
                <p className="font-display text-2xl sm:text-[28px] font-bold tabular-nums text-[#344050] dark:text-white leading-none">
                  {isInitialLoad ? '—' : <AnimatedNumber value={latestMonthCount} />}
                </p>
                <p className="text-[11px] text-[#748194] dark:text-slate-400 mt-1.5 tabular-nums">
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
                      radius={[3, 3, 0, 0]}
                      maxBarSize={11}
                      animationDuration={800}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </section>

        {/* Widget B: Recent Entries Area Sparkline */}
        <section
          className={`${FALCON_CARD} animate-dash-fade-up overflow-hidden flex flex-col justify-between min-w-0 hover:-translate-y-0.5`}
          style={{ animationDelay: '260ms' }}
        >
          <div className="h-[3px] w-full bg-[#27BCFD]" />
          <div className="p-5 pb-1 flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                Recent Entries
              </p>
              <p className="font-display text-2xl sm:text-[28px] font-bold tabular-nums text-[#344050] dark:text-white leading-none mt-2">
                {isInitialLoad ? '—' : <AnimatedNumber value={recentlyAddedCount} />}
              </p>
              <p className="text-[11px] text-[#748194] dark:text-slate-400 mt-1.5 tabular-nums">
                Last 7 days · {totalResultCount.toLocaleString()} classified
              </p>
            </div>
          </div>
          <div className="h-[64px] w-full">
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
                  animationDuration={900}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Widget C: Registry Share Mini Donut */}
        <section
          className={`${FALCON_CARD} animate-dash-fade-up overflow-hidden flex flex-col justify-between min-w-0 hover:-translate-y-0.5`}
          style={{ animationDelay: '300ms' }}
        >
          <div className="h-[3px] w-full bg-[#6B5EAE]" />
          <div className="p-5 flex-1 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                  Registry Mix
                </p>
                <p className="text-[11px] text-[#748194] dark:text-slate-400 mt-0.5">
                  3 active modules
                </p>
              </div>
              <span className="font-mono text-xs font-bold tabular-nums text-[#344050] dark:text-white">
                <AnimatedNumber value={totalRecords} />
              </span>
            </div>

            <div className="flex items-center justify-between gap-3 mt-3">
              <div className="space-y-1.5 min-w-0 flex-1 text-xs">
                {SERIES_META.map((s) => (
                  <div key={s.key} className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[#5e6e82] dark:text-slate-300 truncate">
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
                      animationDuration={850}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    {totalRecords > 0 && <Tooltip content={<RegistryTooltip showTotal={false} />} />}
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <span className="font-mono text-[11px] font-bold tabular-nums text-[#344050] dark:text-white">
                    {totalRecords > 0 ? '100%' : '0%'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Widget D: Volume Book Workflow Dual Progress */}
        <section
          className={`${FALCON_CARD} animate-dash-fade-up overflow-hidden flex flex-col justify-between min-w-0 hover:-translate-y-0.5`}
          style={{ animationDelay: '340ms' }}
        >
          <div className="h-[3px] w-full bg-[#00D27A]" />
          <div className="p-5 flex-1 flex flex-col justify-between">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-[#344050] dark:text-slate-200">
                  Volume Book Workflow
                </p>
                <p className="text-[11px] text-[#748194] dark:text-slate-400 mt-0.5 tabular-nums">
                  {totalVolumeBook.toLocaleString()} judgement volume(s)
                </p>
              </div>
            </div>

            <div className="space-y-3 mt-4">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5e6e82] dark:text-slate-300 font-medium">Draft Stage</span>
                  <span className="font-bold tabular-nums text-[#0b84b8] dark:text-[#75d4ff]">
                    <AnimatedNumber value={draftCompletionPct} />%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#27BCFD] animate-dash-bar-grow"
                    style={{ width: `${draftCompletionPct}%`, animationDelay: '400ms' }}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#5e6e82] dark:text-slate-300 font-medium">Final Stage</span>
                  <span className="font-bold tabular-nums text-[#00864e] dark:text-[#4ce8a2]">
                    <AnimatedNumber value={finalCompletionPct} />%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#00D27A] animate-dash-bar-grow"
                    style={{ width: `${finalCompletionPct}%`, animationDelay: '480ms' }}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: 8/4 Falcon Support Desk Analytics Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Main Registry Chart Card */}
        <section
          className={`${FALCON_CARD} animate-dash-fade-up xl:col-span-8 overflow-hidden flex flex-col min-w-0`}
          style={{ animationDelay: '360ms' }}
        >
          <div className={`${FALCON_CARD_HEADER} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div className="min-w-0">
              <h2 className="font-display text-sm font-bold text-[#344050] dark:text-white">
                Registry Activity Trend
              </h2>
              <p className="text-xs text-[#5e6e82] dark:text-slate-400 mt-0.5">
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
                          <Bar dataKey="courtDairy" name="Court Diary" fill="#2C7BE5" radius={[3, 3, 0, 0]} maxBarSize={20} animationDuration={750} />
                        )}
                        {visibleSeries.volumeBook && (
                          <Bar dataKey="volumeBook" name="Volume Book" fill="#27BCFD" radius={[3, 3, 0, 0]} maxBarSize={20} animationDuration={850} />
                        )}
                        {visibleSeries.justiceSchedule && (
                          <Bar dataKey="justiceSchedule" name="Justice Schedule" fill="#00D27A" radius={[3, 3, 0, 0]} maxBarSize={20} animationDuration={950} />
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
                            <stop offset="5%" stopColor="#27BCFD" stopOpacity={0.26} />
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
                          <Area type="monotone" dataKey="courtDairy" name="Court Diary" stroke="#2C7BE5" strokeWidth={2} fill="url(#falconFillCD)" animationDuration={800} />
                        )}
                        {visibleSeries.volumeBook && (
                          <Area type="monotone" dataKey="volumeBook" name="Volume Book" stroke="#27BCFD" strokeWidth={2} fill="url(#falconFillVB)" animationDuration={900} />
                        )}
                        {visibleSeries.justiceSchedule && (
                          <Area type="monotone" dataKey="justiceSchedule" name="Justice Schedule" stroke="#00D27A" strokeWidth={2} fill="url(#falconFillJS)" animationDuration={1000} />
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
        <section
          className={`${FALCON_CARD} animate-dash-fade-up xl:col-span-4 overflow-hidden flex flex-col min-w-0`}
          style={{ animationDelay: '400ms' }}
        >
          <div className={`${FALCON_CARD_HEADER} flex items-center justify-between gap-2`}>
            <div>
              <h2 className="font-display text-sm font-bold text-[#344050] dark:text-white">
                Case Result Distribution
              </h2>
              <p className="text-xs text-[#5e6e82] dark:text-slate-400 mt-0.5">
                Top recorded outcomes
              </p>
            </div>
            <span className="text-xs font-semibold text-[#2C7BE5] dark:text-[#6ea8fe] tabular-nums whitespace-nowrap">
              <AnimatedNumber value={totalResultCount} /> total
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
                    <div key={item.name} className="group space-y-1.5">
                      <div className="flex items-center justify-between gap-3 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#344050] dark:text-slate-200 truncate">
                          <span
                            className="w-2 h-2 rounded-full shrink-0 transition-transform group-hover:scale-125"
                            style={{ backgroundColor: barColor }}
                          />
                          <span className="truncate">{item.name}</span>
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
                          className="h-full rounded-full animate-dash-bar-grow"
                          style={{
                            width: `${Math.max(item.count > 0 ? 5 : 0, share)}%`,
                            backgroundColor: barColor,
                            animationDelay: `${480 + idx * 65}ms`,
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

      {/* Row 4: 4/8 Falcon Support Desk Queue & Records Table Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Upcoming Schedule (Falcon Calendar Date-Tile Style) & Activity Feed */}
        <section
          className={`${FALCON_CARD} animate-dash-fade-up xl:col-span-4 overflow-hidden flex flex-col min-w-0`}
          style={{ animationDelay: '440ms' }}
        >
          <div className={`${FALCON_CARD_HEADER} flex flex-wrap items-center justify-between gap-2`}>
            <h2 className="font-display text-sm font-bold text-[#344050] dark:text-white">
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
                    <div key={sch.id} className="group px-5 py-3.5 flex items-start gap-3.5 hover:bg-[#f9fafd] dark:hover:bg-[#162231] transition-colors">
                      {/* Falcon mini calendar tile */}
                      <div className="w-11 shrink-0 rounded-md border border-slate-200 dark:border-slate-700 overflow-hidden text-center bg-white dark:bg-[#0b1727]">
                        <div className={`text-[10px] font-bold tracking-wide py-0.5 text-white ${isToday ? 'bg-[#E63757]' : 'bg-[#2C7BE5]'}`}>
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
        <section
          className={`${FALCON_CARD} animate-dash-fade-up xl:col-span-8 overflow-hidden flex flex-col min-w-0`}
          style={{ animationDelay: '480ms' }}
        >
          <div className={`${FALCON_CARD_HEADER} flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
            <div>
              <h2 className="font-display text-sm font-bold text-[#344050] dark:text-white">
                Recent Registry Records
              </h2>
              <p className="text-xs text-[#5e6e82] dark:text-slate-400 mt-0.5">
                Latest live entries across all three modules
              </p>
            </div>
            <div className="inline-flex flex-wrap items-center gap-0.5 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800 self-start sm:self-auto">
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
