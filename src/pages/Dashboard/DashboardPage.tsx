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
  TrendingUp,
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
  { key: 'courtDairy', label: 'CourtDairy', shortLabel: 'CD', color: '#5D87FF' },
  { key: 'volumeBook', label: 'VolumnBook', shortLabel: 'VB', color: '#49BEFF' },
  { key: 'justiceSchedule', label: 'JusticeSchedule', shortLabel: 'JS', color: '#13DEB9' },
];

const OUTCOME_COLORS = ['#5D87FF', '#49BEFF', '#13DEB9', '#FFAE1F', '#FA896B', '#64748B'];
const TIMELINE_COLORS = ['#5D87FF', '#49BEFF', '#13DEB9', '#FFAE1F', '#FA896B'];

const RegistryTooltip: React.FC<CustomTooltipProps> = ({
  active,
  label,
  payload,
  showTotal = true,
}) => {
  if (!active || !payload || payload.length === 0) return null;

  const numericTotal = payload.reduce((acc, item) => acc + Number(item.value ?? 0), 0);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0f172a] px-3.5 py-2.5 shadow-[0_12px_30px_-8px_rgba(15,23,42,0.22)] text-xs min-w-[155px]">
      {label && (
        <p className="font-semibold text-[#2a3547] dark:text-slate-100 pb-1.5 mb-1.5 border-b border-slate-100 dark:border-slate-800">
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
                style={{ backgroundColor: entry.color || '#5D87FF' }}
              />
              <span className="truncate">{entry.name}</span>
            </span>
            <span className="font-semibold tabular-nums text-[#2a3547] dark:text-white">
              {Number(entry.value ?? 0).toLocaleString()}
            </span>
          </div>
        ))}
      </div>
      {showTotal && payload.length > 1 && (
        <div className="flex items-center justify-between gap-4 pt-1.5 mt-1.5 border-t border-slate-100 dark:border-slate-800 font-semibold text-[#2a3547] dark:text-white">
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

  const gridStroke = theme === 'dark' ? '#1e293b' : '#eef2f6';
  const tickColor = theme === 'dark' ? '#94a3b8' : '#64748b';
  const cursorFill = theme === 'dark' ? 'rgba(93,135,255,0.08)' : 'rgba(93,135,255,0.06)';
  const isEmptyDatabase = summary !== null && totalRecords === 0;
  const isInitialLoad = loading && !summary;

  const toggleSeries = (key: SeriesKey) => {
    setVisibleSeries((prev) => {
      const activeCount = Object.values(prev).filter(Boolean).length;
      if (prev[key] && activeCount <= 1) {
        return prev; // Keep at least one series visible
      }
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

  const moduleCards = [
    {
      id: 'court-dairy' as AppPage,
      label: 'CourtDairy',
      value: totalCourtDairy,
      sub: totalRecords > 0 ? `${pct(totalCourtDairy, totalRecords)}% of total registry` : 'Case diary entries',
      progress: totalRecords > 0 ? pct(totalCourtDairy, totalRecords) : 0,
      barColor: '#5D87FF',
      icon: FileText,
      cardClass:
        'bg-[#ecf2ff] dark:bg-[#5d87ff]/10 border-[#dbe6ff] dark:border-[#5d87ff]/25 hover:border-[#b8cdff] dark:hover:border-[#5d87ff]/45',
      iconWrap: 'bg-[#5d87ff] text-white',
      valueClass: 'text-[#294bb8] dark:text-[#b8cdff]',
      trackClass: 'bg-[#dbe6ff] dark:bg-[#5d87ff]/20',
    },
    {
      id: 'volume-book' as AppPage,
      label: 'VolumnBook',
      value: totalVolumeBook,
      sub: `${draftCompletedCount} drafted · ${pendingDraftCount} pending`,
      progress: draftCompletionPct,
      barColor: '#0EA5E9',
      icon: BookOpenCheck,
      cardClass:
        'bg-[#e8f7ff] dark:bg-[#49beff]/10 border-[#d4efff] dark:border-[#49beff]/25 hover:border-[#a7e1ff] dark:hover:border-[#49beff]/45',
      iconWrap: 'bg-[#49beff] text-white',
      valueClass: 'text-[#0b6fa4] dark:text-[#98dcff]',
      trackClass: 'bg-[#cdeaff] dark:bg-[#49beff]/20',
    },
    {
      id: 'justice-schedule' as AppPage,
      label: 'JusticeSchedule',
      value: totalJusticeSchedules,
      sub: `${todayCount} today · ${upcomingCount} upcoming`,
      progress: totalJusticeSchedules > 0 ? pct(todayCount + upcomingCount, totalJusticeSchedules) : 0,
      barColor: '#13DEB9',
      icon: CalendarClock,
      cardClass:
        'bg-[#e6fffa] dark:bg-[#13deb9]/10 border-[#c8f7ee] dark:border-[#13deb9]/25 hover:border-[#99eedd] dark:hover:border-[#13deb9]/45',
      iconWrap: 'bg-[#13deb9] text-[#054539]',
      valueClass: 'text-[#0a7b67] dark:text-[#6ef2d6]',
      trackClass: 'bg-[#c5f3e9] dark:bg-[#13deb9]/20',
    },
    {
      id: 'volume-book' as AppPage,
      label: 'Pending Stages',
      value: pendingTotal,
      sub: `${pendingDraftCount} draft · ${pendingFinalCount} final`,
      progress: totalVolumeBook > 0 ? Math.min(100, pct(pendingTotal, totalVolumeBook * 2)) : 0,
      barColor: '#F59E0B',
      icon: AlertCircle,
      cardClass:
        'bg-[#fef5e5] dark:bg-[#ffae1f]/10 border-[#fbe8c3] dark:border-[#ffae1f]/25 hover:border-[#f8d493] dark:hover:border-[#ffae1f]/45',
      iconWrap: 'bg-[#ffae1f] text-[#4f2e02]',
      valueClass: 'text-[#9a5b08] dark:text-[#fcd34d]',
      trackClass: 'bg-[#f8e1b6] dark:bg-[#ffae1f]/20',
    },
  ];

  const firstName = user?.fullName?.split(' ')[0];

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Executive Welcome Hero Strip */}
      <section className="rounded-2xl border border-brand-100/90 dark:border-slate-800 bg-gradient-to-br from-[#eef4ff] via-white to-[#f0faf8] dark:from-[#13203b] dark:via-[#11192c] dark:to-[#0f222c] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-brand-700 dark:text-brand-200 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>{settings.courtName}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
              <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(todayIso)}</span>
            </p>
            <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-[#2a3547] dark:text-white leading-tight mt-1.5 [text-wrap:balance]">
              Welcome back{firstName ? `, ${firstName}` : ''}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1 max-w-xl">
              {settings.divisionName} · Live summary across daily court diary, judgement volumes, and justice hearings.
            </p>

            {/* Quick Inline Live Snapshot Stats */}
            <div className="grid grid-cols-3 gap-4 sm:flex sm:flex-wrap sm:items-center sm:gap-8 mt-4 pt-4 border-t border-brand-100/80 dark:border-slate-800/80 max-w-lg">
              <div>
                <p className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#2a3547] dark:text-white leading-none">
                  {isInitialLoad ? '—' : totalRecords.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Total records</p>
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold tabular-nums text-[#0a7b67] dark:text-[#6ef2d6] leading-none">
                  {isInitialLoad ? '—' : todayCount.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Today&apos;s hearings</p>
              </div>
              <div>
                <p className="font-display text-lg sm:text-xl font-bold tabular-nums text-brand-700 dark:text-brand-200 leading-none">
                  {isInitialLoad ? '—' : recentlyAddedCount.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Added (7 days)</p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={loadDashboard}
              disabled={loading}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192c] px-4 py-2.5 text-xs font-medium text-[#2a3547] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {hasPermission('reports.view') && (
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-brand-200 dark:border-brand-500/35 bg-white dark:bg-brand-500/10 px-4 py-2.5 text-xs font-medium text-brand-700 dark:text-brand-200 hover:bg-brand-50 dark:hover:bg-brand-500/20 transition-colors whitespace-nowrap cursor-pointer"
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Reports</span>
              </button>
            )}
            {hasPermission('court_dairy.create') && (
              <button
                type="button"
                onClick={() => onNavigate('court-dairy')}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2.5 text-xs font-semibold shadow-[0_6px_16px_-4px_rgba(69,112,234,0.45)] transition-colors whitespace-nowrap cursor-pointer"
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
        <div className="rounded-xl border border-brand-200/80 dark:border-brand-500/30 bg-brand-50/70 dark:bg-[#162036] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-brand-100 dark:bg-brand-500/20 text-brand-600 dark:text-brand-200 flex items-center justify-center shrink-0 mt-0.5">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#2a3547] dark:text-white">
                Ready for your first official court entry
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                All charts and counts read directly from your registry database and start at zero.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-3.5 py-2 text-xs font-medium whitespace-nowrap cursor-pointer"
            >
              CourtDairy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="rounded-lg border border-brand-200 dark:border-slate-700 bg-white dark:bg-[#11192c] text-brand-700 dark:text-brand-200 px-3.5 py-2 text-xs font-medium whitespace-nowrap hover:bg-brand-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              VolumnBook
            </button>
            <button
              type="button"
              onClick={() => onNavigate('justice-schedule')}
              className="rounded-lg border border-brand-200 dark:border-slate-700 bg-white dark:bg-[#11192c] text-brand-700 dark:text-brand-200 px-3.5 py-2 text-xs font-medium whitespace-nowrap hover:bg-brand-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              JusticeSchedule
            </button>
          </div>
        </div>
      )}

      {/* Row 1: 4 Signature Soft-Tinted KPI Tiles with Live Progress Bars */}
      <div className="grid grid-cols-1 min-[460px]:grid-cols-2 xl:grid-cols-4 gap-3.5 sm:gap-5">
        {moduleCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.id)}
              className={`group rounded-2xl border p-4 sm:p-5 text-left transition-all duration-150 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer ${card.cardClass}`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconWrap}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400 opacity-60 sm:opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
                </div>
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 mt-3.5">
                  {card.label}
                </p>
                {isInitialLoad ? (
                  <div className="h-8 w-20 rounded-md bg-white/60 dark:bg-slate-800/70 animate-pulse mt-1.5" />
                ) : (
                  <p className={`font-display text-2xl sm:text-3xl font-bold tabular-nums tracking-tight mt-1 leading-none ${card.valueClass}`}>
                    {card.value.toLocaleString()}
                  </p>
                )}
              </div>

              <div className="mt-3.5 space-y-1.5">
                <div className={`h-1.5 w-full rounded-full overflow-hidden ${card.trackClass}`}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${isInitialLoad ? 0 : Math.max(card.value > 0 ? 6 : 0, Math.min(100, card.progress))}%`,
                      backgroundColor: card.barColor,
                    }}
                  />
                </div>
                <p className="text-xs text-slate-600/90 dark:text-slate-400 truncate tabular-nums">
                  {card.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Row 2: 8/4 Responsive Analytics Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Main Chart Card */}
        <section className="xl:col-span-8 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                Registry Activity Trend
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Click any module below to toggle its series on the chart
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Bar / Area switch */}
              <div className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setChartKind('bar')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartKind === 'bar'
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                  }`}
                >
                  Bars
                </button>
                <button
                  type="button"
                  onClick={() => setChartKind('area')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartKind === 'area'
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                  }`}
                >
                  Trend
                </button>
              </div>
              {/* Monthly / Yearly switch */}
              <div className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setChartTab('monthly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartTab === 'monthly'
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('yearly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    chartTab === 'yearly'
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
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
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {/* Interactive Series Toggle Row */}
          <div className="flex flex-wrap items-center gap-2 mt-4">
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
                      ? 'border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-800/70 text-[#2a3547] dark:text-white'
                      : 'border-dashed border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-70 hover:opacity-100'
                  }`}
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 transition-opacity"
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
          <div className="mt-5 flex-1 min-h-[250px] sm:min-h-[290px] w-full min-w-0 relative">
            {isInitialLoad ? (
              <div className="h-[260px] sm:h-[290px] w-full rounded-xl bg-slate-50 dark:bg-slate-800/40 animate-pulse" />
            ) : !hasChartActivity && mainChartData.length === 0 ? (
              <div className="h-[260px] sm:h-[290px] w-full rounded-xl border border-dashed border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-center px-4">
                <BarChart3 className="w-8 h-8 text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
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
                      <XAxis
                        dataKey="label"
                        tick={{ fill: tickColor, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: tickColor, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<RegistryTooltip />} cursor={{ fill: cursorFill }} />
                      {visibleSeries.courtDairy && (
                        <Bar
                          dataKey="courtDairy"
                          name="CourtDairy"
                          fill="#5D87FF"
                          radius={[5, 5, 0, 0]}
                          maxBarSize={20}
                        />
                      )}
                      {visibleSeries.volumeBook && (
                        <Bar
                          dataKey="volumeBook"
                          name="VolumnBook"
                          fill="#49BEFF"
                          radius={[5, 5, 0, 0]}
                          maxBarSize={20}
                        />
                      )}
                      {visibleSeries.justiceSchedule && (
                        <Bar
                          dataKey="justiceSchedule"
                          name="JusticeSchedule"
                          fill="#13DEB9"
                          radius={[5, 5, 0, 0]}
                          maxBarSize={20}
                        />
                      )}
                    </BarChart>
                  ) : (
                    <AreaChart
                      data={mainChartData}
                      margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="fillCD" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#5D87FF" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="#5D87FF" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="fillVB" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#49BEFF" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#49BEFF" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="fillJS" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#13DEB9" stopOpacity={0.24} />
                          <stop offset="95%" stopColor="#13DEB9" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                      <XAxis
                        dataKey="label"
                        tick={{ fill: tickColor, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: tickColor, fontSize: 12 }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip content={<RegistryTooltip />} />
                      {visibleSeries.courtDairy && (
                        <Area
                          type="monotone"
                          dataKey="courtDairy"
                          name="CourtDairy"
                          stroke="#5D87FF"
                          strokeWidth={2}
                          fill="url(#fillCD)"
                        />
                      )}
                      {visibleSeries.volumeBook && (
                        <Area
                          type="monotone"
                          dataKey="volumeBook"
                          name="VolumnBook"
                          stroke="#49BEFF"
                          strokeWidth={2}
                          fill="url(#fillVB)"
                        />
                      )}
                      {visibleSeries.justiceSchedule && (
                        <Area
                          type="monotone"
                          dataKey="justiceSchedule"
                          name="JusticeSchedule"
                          stroke="#13DEB9"
                          strokeWidth={2}
                          fill="url(#fillJS)"
                        />
                      )}
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-slate-500 dark:text-slate-400">
              Showing {chartTab === 'monthly' ? 'monthly' : 'yearly'} live volume ·{' '}
              <span className="tabular-nums font-medium text-[#2a3547] dark:text-slate-200">
                {totalRecords.toLocaleString()} total records
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 font-medium text-brand-600 dark:text-brand-200 hover:text-brand-700 whitespace-nowrap cursor-pointer"
            >
              <span>View full reports</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Right Column: Donut Breakdown + Sparkline Trend */}
        <div className="xl:col-span-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-1 gap-5">
          {/* Donut Breakdown Card */}
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                Registry Mix
              </h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">3 modules</span>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-between gap-5 mt-4">
              <div className="relative w-[144px] h-[144px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={44}
                      outerRadius={66}
                      strokeWidth={0}
                      paddingAngle={totalRecords > 0 ? 2 : 0}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    {totalRecords > 0 && <Tooltip content={<RegistryTooltip showTotal={false} />} />}
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-xl font-bold tabular-nums text-[#2a3547] dark:text-white leading-none">
                    {isInitialLoad ? '—' : totalRecords.toLocaleString()}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Total
                  </span>
                </div>
              </div>

              <div className="w-full sm:flex-1 space-y-2.5 min-w-0">
                {SERIES_META.map((s) => {
                  const val = seriesTotals[s.key];
                  const share = pct(val, totalRecords);
                  return (
                    <div key={s.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300 truncate">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="truncate">{s.label}</span>
                        </span>
                        <span className="font-semibold tabular-nums text-[#2a3547] dark:text-white whitespace-nowrap">
                          {share}%
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${share}%`, backgroundColor: s.color }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Sparkline Card */}
          <section className="rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] overflow-hidden flex flex-col justify-between">
            <div className="p-5 sm:p-6 pb-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                    Recent Entries
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Logged within last 7 days
                  </p>
                </div>
                <div className="w-10 h-10 rounded-xl bg-[#e8f7ff] dark:bg-[#49beff]/15 text-[#0b6fa4] dark:text-[#7ed0ff] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display text-3xl font-bold tabular-nums text-[#2a3547] dark:text-white leading-none">
                  {isInitialLoad ? '—' : recentlyAddedCount.toLocaleString()}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {totalResultCount.toLocaleString()} classified result(s)
                </span>
              </div>
            </div>
            <div className="h-[88px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyData} margin={{ top: 8, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="taSparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#49BEFF" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#49BEFF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Tooltip content={<RegistryTooltip showTotal={false} />} />
                  <Area
                    type="monotone"
                    dataKey="total"
                    name="Entries"
                    stroke="#49BEFF"
                    strokeWidth={2}
                    fill="url(#taSparkFill)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Row 3: Case Outcomes + VolumnBook Stage Progress (Real Data Insights) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Case Result Distribution */}
        <section className="lg:col-span-7 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                Case Result Distribution
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Top recorded outcomes across CourtDairy and VolumnBook
              </p>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {totalResultCount.toLocaleString()} total
            </span>
          </div>

          {isInitialLoad ? (
            <div className="mt-5 space-y-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-6 rounded bg-slate-100 dark:bg-slate-800/60 animate-pulse" />
              ))}
            </div>
          ) : combinedResults.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
              <Layers className="w-7 h-7 text-slate-300 dark:text-slate-600 mb-2" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No case results have been classified yet.
              </p>
            </div>
          ) : (
            <div className="mt-5 space-y-3.5 flex-1 flex flex-col justify-center">
              {combinedResults.map((item, idx) => {
                const share = pct(item.count, totalResultCount);
                const barColor = OUTCOME_COLORS[idx % OUTCOME_COLORS.length];
                return (
                  <div key={item.name} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-3 text-xs">
                      <span className="font-medium text-[#2a3547] dark:text-slate-200 truncate">
                        {item.name}
                      </span>
                      <span className="tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                        <span className="font-semibold text-[#2a3547] dark:text-white">
                          {item.count.toLocaleString()}
                        </span>{' '}
                        · {share}%
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.max(item.count > 0 ? 4 : 0, share)}%`,
                          backgroundColor: barColor,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* VolumnBook Stage Completion Pipeline */}
        <section className="lg:col-span-5 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                  VolumnBook Workflow
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Draft and finalization progress
                </p>
              </div>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                {totalVolumeBook.toLocaleString()} total
              </span>
            </div>

            <div className="mt-5 space-y-5">
              {/* Draft Stage */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#2a3547] dark:text-slate-100">
                    Draft Stage
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#0b6fa4] dark:text-[#7ed0ff]">
                      {draftCompletionPct}%
                    </span>{' '}
                    complete
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#49BEFF] transition-all duration-300"
                    style={{ width: `${draftCompletionPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{draftCompletedCount.toLocaleString()} drafted</span>
                  <span>{pendingDraftCount.toLocaleString()} pending</span>
                </div>
              </div>

              {/* Final Stage */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#2a3547] dark:text-slate-100">
                    Final Stage
                  </span>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-[#0a7b67] dark:text-[#6ef2d6]">
                      {finalCompletionPct}%
                    </span>{' '}
                    complete
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#13DEB9] transition-all duration-300"
                    style={{ width: `${finalCompletionPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  <span>{finalCompletedCount.toLocaleString()} finalized</span>
                  <span>{pendingFinalCount.toLocaleString()} pending</span>
                </div>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('volume-book')}
            className="mt-6 pt-3.5 border-t border-slate-100 dark:border-slate-800 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-brand-600 dark:text-brand-200 hover:text-brand-700 transition-colors cursor-pointer"
          >
            <span>Manage VolumnBook stages</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      </div>

      {/* Row 4: 4/8 Asymmetric Operations Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Timeline Card */}
        <section className="xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
            <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
              {timelineTab === 'schedules' ? 'Upcoming Hearings' : 'Recent Activity'}
            </h2>
            <div className="inline-flex items-center gap-0.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 shrink-0">
              <button
                type="button"
                onClick={() => setTimelineTab('schedules')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  timelineTab === 'schedules'
                    ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                }`}
              >
                Schedules
              </button>
              <button
                type="button"
                onClick={() => setTimelineTab('activity')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  timelineTab === 'activity'
                    ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                }`}
              >
                Activity
              </button>
            </div>
          </div>

          <div className="flex-1 xl:max-h-[380px] xl:overflow-y-auto pr-1">
            {isInitialLoad ? (
              <div className="space-y-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                ))}
              </div>
            ) : timelineTab === 'schedules' ? (
              combinedSchedules.length === 0 ? (
                <div className="py-10 text-center">
                  <CalendarClock className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No upcoming schedules found.
                  </p>
                </div>
              ) : (
                <ul className="space-y-4">
                  {combinedSchedules.map((sch, idx) => {
                    const color = TIMELINE_COLORS[idx % TIMELINE_COLORS.length];
                    const isToday = sch.scheduleDate === todayIso;
                    return (
                      <li key={sch.id} className="flex gap-3 text-xs">
                        <div className="w-[74px] shrink-0 text-right tabular-nums text-slate-500 dark:text-slate-400 pt-0.5 leading-snug">
                          <div>{formatScheduleTime(sch.scheduleTime, settings.timeFormat)}</div>
                          <div className="text-[11px] text-slate-400">{formatDateDMY(sch.scheduleDate)}</div>
                        </div>
                        <div className="flex flex-col items-center shrink-0 pt-1">
                          <span
                            className="w-2.5 h-2.5 rounded-full border-2 bg-white dark:bg-[#11192c]"
                            style={{ borderColor: color }}
                          />
                          {idx < combinedSchedules.length - 1 && (
                            <span className="w-px flex-1 bg-slate-200 dark:bg-slate-700 mt-1 min-h-[24px]" />
                          )}
                        </div>
                        <div className="min-w-0 pb-1 flex-1">
                          <p className="font-semibold text-[#2a3547] dark:text-white truncate">
                            {sch.venue}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {sch.description}
                          </p>
                          {isToday && (
                            <p className="text-[11px] font-medium text-brand-600 dark:text-brand-200 mt-0.5 inline-flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Today
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : recentActivities.length === 0 ? (
              <div className="py-10 text-center">
                <History className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  No activity logs recorded yet.
                </p>
              </div>
            ) : (
              <ul className="space-y-4">
                {recentActivities.slice(0, 6).map((act, idx) => {
                  const color = TIMELINE_COLORS[idx % TIMELINE_COLORS.length];
                  const formatted = formatDateTimeDMY(act.createdAt, settings.timeFormat).split(' ');
                  return (
                    <li key={act.id} className="flex gap-3 text-xs">
                      <div className="w-[74px] shrink-0 text-right tabular-nums text-slate-400 pt-0.5 leading-snug">
                        <div>{formatted.slice(1).join(' ')}</div>
                        <div className="text-[11px]">{formatted[0] || ''}</div>
                      </div>
                      <div className="flex flex-col items-center shrink-0 pt-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full border-2 bg-white dark:bg-[#11192c]"
                          style={{ borderColor: color }}
                        />
                        {idx < Math.min(recentActivities.length, 6) - 1 && (
                          <span className="w-px flex-1 bg-slate-200 dark:bg-slate-700 mt-1 min-h-[24px]" />
                        )}
                      </div>
                      <div className="min-w-0 pb-1 flex-1">
                        <p className="font-semibold text-[#2a3547] dark:text-white truncate">
                          {act.action} · {act.moduleName}
                        </p>
                        <p className="text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {act.description}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate(timelineTab === 'schedules' ? 'justice-schedule' : 'activity-logs')}
            className="mt-5 pt-3.5 border-t border-slate-100 dark:border-slate-800 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-brand-600 dark:text-brand-200 hover:text-brand-700 transition-colors cursor-pointer"
          >
            <span>{timelineTab === 'schedules' ? 'Open JusticeSchedule' : 'View Activity Logs'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Recent Registry Records Card — Desktop Table + Mobile Stacked List */}
        <section className="xl:col-span-8 rounded-2xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] overflow-hidden flex flex-col min-w-0">
          <div className="p-5 sm:p-6 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                Recent Registry Records
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Latest live entries across all three modules
              </p>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 self-start sm:self-auto">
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
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    tableTab === tab.id
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1">
            {isInitialLoad ? (
              <div className="px-5 pb-6 space-y-2.5">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800/50 animate-pulse" />
                ))}
              </div>
            ) : (
              <>
                {/* CourtDairy */}
                {tableTab === 'court-dairy' &&
                  (recentCourtDairy.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No CourtDairy records logged yet.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                        {recentCourtDairy.slice(0, 6).map((r) => (
                          <li key={r.id} className="px-5 py-3.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold tabular-nums text-brand-600 dark:text-brand-200">
                                {r.serialNo}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDateDMY(r.dairyDate)}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-[#2a3547] dark:text-white truncate">
                              {r.caseNumber}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Case {formatDateDMY(r.caseDate)} · {r.result}
                            </p>
                          </li>
                        ))}
                      </ul>
                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="border-y border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/30">
                            <tr>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Case Number</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Case Date</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Dairy Date</th>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Result</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {recentCourtDairy.slice(0, 6).map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                <td className="px-5 py-3 tabular-nums font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">
                                  {r.serialNo}
                                </td>
                                <td className="px-4 py-3 font-medium text-[#2a3547] dark:text-white whitespace-nowrap">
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

                {/* VolumnBook */}
                {tableTab === 'volume-book' &&
                  (recentVolumeBook.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No VolumnBook records logged yet.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                        {recentVolumeBook.slice(0, 6).map((r) => (
                          <li key={r.id} className="px-5 py-3.5 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold tabular-nums text-brand-600 dark:text-brand-200">
                                {r.serialNo}
                              </span>
                              <span className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[160px]">
                                {r.justiceName || 'No justice assigned'}
                              </span>
                            </div>
                            <p className="text-sm font-medium text-[#2a3547] dark:text-white truncate">
                              {r.caseNo}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                              Draft:{' '}
                              <span className={r.draftDate ? '' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                                {r.draftDate ? formatDateDMY(r.draftDate) : 'Pending'}
                              </span>{' '}
                              · Final:{' '}
                              <span className={r.finalDate ? '' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                                {r.finalDate ? formatDateDMY(r.finalDate) : 'Pending'}
                              </span>
                            </p>
                          </li>
                        ))}
                      </ul>
                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="border-y border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/30">
                            <tr>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Case No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Justice Name</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Draft Date</th>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Final Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {recentVolumeBook.slice(0, 6).map((r) => (
                              <tr key={r.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                <td className="px-5 py-3 tabular-nums font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">
                                  {r.serialNo}
                                </td>
                                <td className="px-4 py-3 font-medium text-[#2a3547] dark:text-white whitespace-nowrap">
                                  {r.caseNo}
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                                  {r.justiceName || '—'}
                                </td>
                                <td className="px-4 py-3 tabular-nums whitespace-nowrap">
                                  {r.draftDate ? (
                                    <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(r.draftDate)}</span>
                                  ) : (
                                    <span className="text-amber-700 dark:text-amber-400 font-medium">Pending</span>
                                  )}
                                </td>
                                <td className="px-5 py-3 tabular-nums whitespace-nowrap">
                                  {r.finalDate ? (
                                    <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(r.finalDate)}</span>
                                  ) : (
                                    <span className="text-amber-700 dark:text-amber-400 font-medium">Pending</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  ))}

                {/* JusticeSchedule */}
                {tableTab === 'schedule' &&
                  (combinedSchedules.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                      No upcoming JusticeSchedule entries yet.
                    </div>
                  ) : (
                    <>
                      {/* Mobile Cards */}
                      <ul className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800">
                        {combinedSchedules.map((s) => {
                          const isToday = s.scheduleDate === todayIso;
                          return (
                            <li key={s.id} className="px-5 py-3.5 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-semibold tabular-nums text-brand-600 dark:text-brand-200">
                                  {s.serialNo}
                                </span>
                                {isToday ? (
                                  <span className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-200 font-medium text-xs">
                                    <Clock className="w-3 h-3" />
                                    Today
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[#0a7b67] dark:text-[#5eead4] font-medium text-xs">
                                    <CheckCircle2 className="w-3 h-3" />
                                    Upcoming
                                  </span>
                                )}
                              </div>
                              <p className="text-sm font-medium text-[#2a3547] dark:text-white truncate">
                                {s.venue}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDateDMY(s.scheduleDate)} · {formatScheduleTime(s.scheduleTime, settings.timeFormat)}
                              </p>
                            </li>
                          );
                        })}
                      </ul>
                      {/* Desktop Table */}
                      <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-sm text-left">
                          <thead className="border-y border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 bg-slate-50/50 dark:bg-slate-800/30">
                            <tr>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Serial No</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Date</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Time</th>
                              <th className="px-4 py-3 font-semibold whitespace-nowrap">Venue</th>
                              <th className="px-5 py-3 font-semibold whitespace-nowrap">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {combinedSchedules.map((s) => {
                              const isToday = s.scheduleDate === todayIso;
                              return (
                                <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                  <td className="px-5 py-3 tabular-nums font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">
                                    {s.serialNo}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {formatDateDMY(s.scheduleDate)}
                                  </td>
                                  <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                    {formatScheduleTime(s.scheduleTime, settings.timeFormat)}
                                  </td>
                                  <td className="px-4 py-3 font-medium text-[#2a3547] dark:text-white whitespace-nowrap">
                                    {s.venue}
                                  </td>
                                  <td className="px-5 py-3 whitespace-nowrap">
                                    {isToday ? (
                                      <span className="inline-flex items-center gap-1 text-brand-600 dark:text-brand-200 font-medium text-xs">
                                        <Clock className="w-3.5 h-3.5" />
                                        Today
                                      </span>
                                    ) : (
                                      <span className="inline-flex items-center gap-1 text-[#0a7b67] dark:text-[#5eead4] font-medium text-xs">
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

          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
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
              className="inline-flex items-center gap-1 font-medium text-brand-600 dark:text-brand-200 hover:text-brand-700 whitespace-nowrap cursor-pointer"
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
