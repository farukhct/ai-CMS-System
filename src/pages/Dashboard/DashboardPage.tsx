import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpenCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  History,
  Plus,
  RefreshCw,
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
  const [timelineTab, setTimelineTab] = useState<'schedules' | 'activity'>('schedules');
  const [tableTab, setTableTab] = useState<'court-dairy' | 'volume-book' | 'schedule'>('court-dairy');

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

  const donutData = useMemo(() => {
    if (totalRecords === 0) {
      return [{ name: 'No records', value: 1, color: theme === 'dark' ? '#1e293b' : '#e2e8f0' }];
    }
    return [
      { name: 'CourtDairy', value: totalCourtDairy, color: '#5D87FF' },
      { name: 'VolumnBook', value: totalVolumeBook, color: '#49BEFF' },
      { name: 'JusticeSchedule', value: totalJusticeSchedules, color: '#13DEB9' },
    ];
  }, [totalCourtDairy, totalVolumeBook, totalJusticeSchedules, totalRecords, theme]);

  const combinedResults = summary?.resultDistribution ?? [];
  const totalResultCount = combinedResults.reduce((acc, r) => acc + r.count, 0);

  const combinedSchedules = useMemo(
    () => [...todaySchedules, ...upcomingSchedules].slice(0, 6),
    [todaySchedules, upcomingSchedules],
  );

  const gridStroke = theme === 'dark' ? '#1e293b' : '#eef2f6';
  const tickColor = theme === 'dark' ? '#94a3b8' : '#64748b';
  const tooltipStyle = {
    backgroundColor: theme === 'dark' ? '#0f172a' : '#ffffff',
    border: `1px solid ${theme === 'dark' ? '#334155' : '#e2e8f0'}`,
    borderRadius: '10px',
    color: theme === 'dark' ? '#f1f5f9' : '#2a3547',
    fontSize: '12px',
    boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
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

  const moduleCards = [
    {
      id: 'court-dairy' as AppPage,
      label: 'CourtDairy',
      value: totalCourtDairy,
      sub: 'Case diary entries',
      icon: FileText,
      cardClass: 'bg-[#ecf2ff] dark:bg-[#5d87ff]/12 border-[#dbe6ff] dark:border-[#5d87ff]/20',
      iconWrap: 'bg-[#5d87ff] text-white',
      valueClass: 'text-[#294bb8] dark:text-[#b8cdff]',
    },
    {
      id: 'volume-book' as AppPage,
      label: 'VolumnBook',
      value: totalVolumeBook,
      sub: `${draftCompletedCount} drafted · ${pendingDraftCount} pending`,
      icon: BookOpenCheck,
      cardClass: 'bg-[#e8f7ff] dark:bg-[#49beff]/12 border-[#d4efff] dark:border-[#49beff]/20',
      iconWrap: 'bg-[#49beff] text-white',
      valueClass: 'text-[#0b6fa4] dark:text-[#98dcff]',
    },
    {
      id: 'justice-schedule' as AppPage,
      label: 'JusticeSchedule',
      value: totalJusticeSchedules,
      sub: `${todayCount} today · ${upcomingCount} upcoming`,
      icon: CalendarClock,
      cardClass: 'bg-[#e6fffa] dark:bg-[#13deb9]/12 border-[#c8f7ee] dark:border-[#13deb9]/20',
      iconWrap: 'bg-[#13deb9] text-[#054539]',
      valueClass: 'text-[#0a7b67] dark:text-[#6ef2d6]',
    },
    {
      id: 'volume-book' as AppPage,
      label: 'Pending Stages',
      value: pendingTotal,
      sub: `${pendingDraftCount} draft · ${pendingFinalCount} final`,
      icon: AlertCircle,
      cardClass: 'bg-[#fef5e5] dark:bg-[#ffae1f]/12 border-[#fbe8c3] dark:border-[#ffae1f]/20',
      iconWrap: 'bg-[#ffae1f] text-[#4f2e02]',
      valueClass: 'text-[#9a5b08] dark:text-[#fcd34d]',
    },
  ];

  const timelineNodes = ['#5D87FF', '#49BEFF', '#13DEB9', '#FFAE1F', '#FA896B'];

  return (
    <div className="space-y-6">
      {/* Clean Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[#2a3547] dark:text-white leading-tight">
            Welcome back{user?.fullName ? `, ${user.fullName.split(' ')[0]}` : ''}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {settings.courtName} · {settings.divisionName}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadDashboard}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192c] px-3.5 py-2 text-xs font-medium text-[#2a3547] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          {hasPermission('court_dairy.create') && (
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-xs font-medium shadow-[0_4px_12px_rgba(69,112,234,0.22)] transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Record</span>
            </button>
          )}
        </div>
      </div>

      {/* Empty Database Prompt */}
      {isEmptyDatabase && (
        <div className="rounded-xl border border-brand-200/80 dark:border-brand-500/30 bg-brand-50/70 dark:bg-[#162036] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-[#2a3547] dark:text-white">
              Ready for your first official court entry
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              All widgets and charts display live counts from your database and start at zero.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('court-dairy')}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-3.5 py-1.5 text-xs font-medium whitespace-nowrap"
            >
              CourtDairy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('volume-book')}
              className="rounded-lg border border-brand-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-200 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-brand-50 dark:hover:bg-slate-800"
            >
              VolumnBook
            </button>
            <button
              type="button"
              onClick={() => onNavigate('justice-schedule')}
              className="rounded-lg border border-brand-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-brand-700 dark:text-brand-200 px-3.5 py-1.5 text-xs font-medium whitespace-nowrap hover:bg-brand-50 dark:hover:bg-slate-800"
            >
              JusticeSchedule
            </button>
          </div>
        </div>
      )}

      {/* Row 1: 4 Signature Soft-Tinted KPI Tiles */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {moduleCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.id)}
              className={`group rounded-xl border p-5 text-left transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_8px_24px_rgba(15,23,42,0.06)] ${card.cardClass}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${card.iconWrap}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
              </div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300 mt-4">
                {card.label}
              </p>
              <p className={`font-display text-3xl font-bold tabular-nums tracking-tight mt-1 leading-none ${card.valueClass}`}>
                {loading && !summary ? '—' : card.value.toLocaleString()}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 truncate">
                {card.sub}
              </p>
            </button>
          );
        })}
      </div>

      {/* Row 2: 8/4 Asymmetric Analytics Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Main Rounded Bar Chart Card */}
        <section className="xl:col-span-8 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex flex-col">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                Registry Updates
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Overview of entries recorded across all three modules
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
                <button
                  type="button"
                  onClick={() => setChartTab('monthly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    chartTab === 'monthly'
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setChartTab('yearly')}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    chartTab === 'yearly'
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-sm'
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
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 hover:bg-brand-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Download className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mt-5 flex-1 items-center">
            <div className="lg:col-span-8 h-[270px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={mainChartData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }} barGap={4}>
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
                  <Tooltip contentStyle={tooltipStyle} cursor={{ fill: theme === 'dark' ? 'rgba(93,135,255,0.08)' : 'rgba(93,135,255,0.06)' }} />
                  <Bar dataKey="courtDairy" name="CourtDairy" fill="#5D87FF" radius={[5, 5, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="volumeBook" name="VolumnBook" fill="#49BEFF" radius={[5, 5, 0, 0]} maxBarSize={18} />
                  <Bar dataKey="justiceSchedule" name="JusticeSchedule" fill="#13DEB9" radius={[5, 5, 0, 0]} maxBarSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="lg:col-span-4 flex flex-col justify-between space-y-5 lg:border-l lg:border-slate-100 lg:dark:border-slate-800 lg:pl-6">
              <div>
                <p className="font-display text-2xl font-bold tabular-nums text-[#2a3547] dark:text-white leading-tight">
                  {totalRecords.toLocaleString()}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Total live registry records
                </p>
              </div>

              <div className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#5D87FF] shrink-0" />
                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate">CourtDairy</span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-[#2a3547] dark:text-white">
                    {totalCourtDairy.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#49BEFF] shrink-0" />
                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate">VolumnBook</span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-[#2a3547] dark:text-white">
                    {totalVolumeBook.toLocaleString()}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#13DEB9] shrink-0" />
                    <span className="text-xs text-slate-600 dark:text-slate-300 truncate">JusticeSchedule</span>
                  </div>
                  <span className="text-sm font-semibold tabular-nums text-[#2a3547] dark:text-white">
                    {totalJusticeSchedules.toLocaleString()}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="w-full rounded-lg bg-brand-600 hover:bg-brand-700 text-white py-2.5 px-4 text-xs font-medium transition-colors whitespace-nowrap"
              >
                View Full Reports
              </button>
            </div>
          </div>
        </section>

        {/* Right Column: Donut Split + Sparkline Trend */}
        <div className="xl:col-span-4 flex flex-col gap-5">
          {/* Donut Breakdown Card */}
          <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex-1 flex flex-col justify-between">
            <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
              Registry Breakdown
            </h2>
            <div className="flex items-center justify-between gap-4 mt-3">
              <div className="space-y-2.5 min-w-0">
                <div>
                  <p className="font-display text-2xl font-bold tabular-nums text-[#2a3547] dark:text-white leading-none">
                    {totalRecords.toLocaleString()}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Across 3 modules
                  </p>
                </div>
                <div className="space-y-1.5 pt-1 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#5D87FF]" />
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                      CD {pct(totalCourtDairy, totalRecords)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#49BEFF]" />
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                      VB {pct(totalVolumeBook, totalRecords)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[#13DEB9]" />
                    <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                      JS {pct(totalJusticeSchedules, totalRecords)}%
                    </span>
                  </div>
                </div>
              </div>
              <div className="w-[128px] h-[128px] shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={38}
                      outerRadius={56}
                      strokeWidth={0}
                      paddingAngle={totalRecords > 0 ? 2 : 0}
                    >
                      {donutData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    {totalRecords > 0 && <Tooltip contentStyle={tooltipStyle} />}
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* Sparkline Card (TailwindAdmin "Monthly Earnings" style) */}
          <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] overflow-hidden flex flex-col justify-between">
            <div className="p-5 sm:p-6 pb-2">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                    Recent Entries
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Logged within last 30 days
                  </p>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#e8f7ff] dark:bg-[#49beff]/15 text-[#0b6fa4] dark:text-[#7ed0ff] flex items-center justify-center shrink-0">
                  <TrendingUp className="w-4 h-4" />
                </div>
              </div>
              <div className="mt-3 flex items-baseline gap-2.5 flex-wrap">
                <span className="font-display text-2xl font-bold tabular-nums text-[#2a3547] dark:text-white">
                  {recentlyAddedCount.toLocaleString()}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {totalResultCount} classified result(s)
                </span>
              </div>
            </div>
            <div className="h-[72px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlyData} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="taSparkFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#49BEFF" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#49BEFF" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <Tooltip contentStyle={tooltipStyle} />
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

      {/* Row 3: 4/8 Asymmetric Operations Split */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Timeline Card (TailwindAdmin "Recent Transactions") */}
        <section className="xl:col-span-4 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-2 mb-5">
            <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
              {timelineTab === 'schedules' ? 'Upcoming Schedules' : 'Recent Activity'}
            </h2>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setTimelineTab('schedules')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  timelineTab === 'schedules'
                    ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Schedules
              </button>
              <button
                type="button"
                onClick={() => setTimelineTab('activity')}
                className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors ${
                  timelineTab === 'activity'
                    ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Activity
              </button>
            </div>
          </div>

          <div className="flex-1">
            {timelineTab === 'schedules' ? (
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
                    const color = timelineNodes[idx % timelineNodes.length];
                    const isToday = sch.scheduleDate === new Date().toISOString().slice(0, 10);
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
                        <div className="min-w-0 pb-1">
                          <p className="font-medium text-[#2a3547] dark:text-white truncate">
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
                  const color = timelineNodes[idx % timelineNodes.length];
                  return (
                    <li key={act.id} className="flex gap-3 text-xs">
                      <div className="w-[74px] shrink-0 text-right tabular-nums text-slate-400 pt-0.5 leading-snug">
                        {formatDateTimeDMY(act.createdAt, settings.timeFormat).split(' ').slice(1).join(' ')}
                        <div className="text-[11px]">
                          {formatDateTimeDMY(act.createdAt, settings.timeFormat).split(' ')[0] || ''}
                        </div>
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
                      <div className="min-w-0 pb-1">
                        <p className="font-medium text-[#2a3547] dark:text-white truncate">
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
            className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-800 inline-flex items-center justify-center gap-1.5 text-xs font-medium text-brand-600 dark:text-brand-200 hover:text-brand-700 transition-colors"
          >
            <span>{timelineTab === 'schedules' ? 'Open JusticeSchedule' : 'View Activity Logs'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>

        {/* Recent Registry Records Table Card (TailwindAdmin "Top Projects") */}
        <section className="xl:col-span-8 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] overflow-hidden flex flex-col">
          <div className="p-5 sm:p-6 pb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#2a3547] dark:text-white">
                Recent Registry Records
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Latest live entries across CourtDairy, VolumnBook, and JusticeSchedule
              </p>
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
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
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    tableTab === tab.id
                      ? 'bg-white dark:bg-slate-900 text-[#2a3547] dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400 hover:text-[#2a3547] dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto flex-1">
            {tableTab === 'court-dairy' &&
              (recentCourtDairy.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  No CourtDairy records logged yet.
                </div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="border-y border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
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
                        <td className="px-5 py-3.5 tabular-nums font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">
                          {r.serialNo}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-[#2a3547] dark:text-white whitespace-nowrap">
                          {r.caseNumber}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateDMY(r.caseDate)}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {formatDateDMY(r.dairyDate)}
                        </td>
                        <td className="px-5 py-3.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                          {r.result}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ))}

            {tableTab === 'volume-book' &&
              (recentVolumeBook.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  No VolumnBook records logged yet.
                </div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="border-y border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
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
                        <td className="px-5 py-3.5 tabular-nums font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">
                          {r.serialNo}
                        </td>
                        <td className="px-4 py-3.5 font-medium text-[#2a3547] dark:text-white whitespace-nowrap">
                          {r.caseNo}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 truncate max-w-[180px]">
                          {r.justiceName || '—'}
                        </td>
                        <td className="px-4 py-3.5 tabular-nums whitespace-nowrap">
                          {r.draftDate ? (
                            <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(r.draftDate)}</span>
                          ) : (
                            <span className="text-amber-700 dark:text-amber-400 font-medium">Pending</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 tabular-nums whitespace-nowrap">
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
              ))}

            {tableTab === 'schedule' &&
              (combinedSchedules.length === 0 ? (
                <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
                  No upcoming JusticeSchedule entries yet.
                </div>
              ) : (
                <table className="w-full text-sm text-left">
                  <thead className="border-y border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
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
                      const isToday = s.scheduleDate === new Date().toISOString().slice(0, 10);
                      return (
                        <tr key={s.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="px-5 py-3.5 tabular-nums font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">
                            {s.serialNo}
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatDateDMY(s.scheduleDate)}
                          </td>
                          <td className="px-4 py-3.5 tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {formatScheduleTime(s.scheduleTime, settings.timeFormat)}
                          </td>
                          <td className="px-4 py-3.5 font-medium text-[#2a3547] dark:text-white whitespace-nowrap">
                            {s.venue}
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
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
              ))}
          </div>

          <div className="px-5 py-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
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
              className="inline-flex items-center gap-1 font-medium text-brand-600 dark:text-brand-200 hover:text-brand-700 whitespace-nowrap"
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
