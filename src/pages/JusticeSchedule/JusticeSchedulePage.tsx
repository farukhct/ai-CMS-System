import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  List,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import {
  formatDateDMY,
  formatDateTimeDMY,
  formatScheduleTime,
  getTodayIso,
} from '../../shared/dates';
import type { JusticeScheduleRecord, PaginatedResponse } from '../../shared/types';
import { ActionMessage, type ActionMessageState } from '../../components/common/ActionMessage';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DateField } from '../../components/common/DateField';
import { EmptyState } from '../../components/common/EmptyState';
import { PrintRecordSheet, triggerPrintRecord, triggerPrintTable } from '../../components/common/PrintDocument';
import {
  RegistryCalendar,
  getMonthBounds,
  type CalendarEventItem,
} from '../../components/common/RegistryCalendar';

interface FormState {
  scheduleDate: string;
  scheduleTime: string;
  venue: string;
  description: string;
  remarks: string;
}

const emptyForm = (): FormState => ({
  scheduleDate: getTodayIso(),
  scheduleTime: '10:30',
  venue: '',
  description: '',
  remarks: '',
});

export const JusticeSchedulePage: React.FC = () => {
  const { settings, hasPermission } = useAuth();
  const { showToast } = useToast();

  const canCreate = hasPermission('justice_schedule.create');
  const canEdit = hasPermission('justice_schedule.edit');
  const canDelete = hasPermission('justice_schedule.delete');

  const [records, setRecords] = useState<JusticeScheduleRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({ all: 0, today: 0, upcoming: 0, past: 0 });
  const [loading, setLoading] = useState(true);

  const [scope, setScope] = useState<'all' | 'today' | 'upcoming' | 'past'>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState('scheduleDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<JusticeScheduleRecord | null>(null);
  const [entries, setEntries] = useState<FormState[]>([emptyForm()]);
  const [saving, setSaving] = useState(false);
  const [viewing, setViewing] = useState<JusticeScheduleRecord | null>(null);
  const [deleting, setDeleting] = useState<JusticeScheduleRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [printMode, setPrintMode] = useState<'table' | 'record'>('table');
  const [statusMessage, setStatusMessage] = useState<ActionMessageState | null>(null);

  // Separate JusticeSchedule calendar state
  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table');
  const [calMonth, setCalMonth] = useState(() => getTodayIso().slice(0, 7));
  const [calSelectedDate, setCalSelectedDate] = useState(() => getTodayIso());
  const [calRecords, setCalRecords] = useState<JusticeScheduleRecord[]>([]);
  const [calLoading, setCalLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const fetchRecords = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '15',
        scope,
        sortBy,
        sortDir,
      });
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);

      const data = await apiFetch<
        PaginatedResponse<JusticeScheduleRecord> & { counts: { all: number; today: number; upcoming: number; past: number } }
      >(`/api/justice-schedule?${qs.toString()}`);
      setRecords(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      if (data.page !== page) setPage(data.page);
      setCounts(data.counts || { all: 0, today: 0, upcoming: 0, past: 0 });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load JusticeSchedule records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, scope, sortBy, sortDir, debouncedSearch, dateFrom, dateTo, showToast]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const fetchCalendarRecords = useCallback(async () => {
    if (viewMode !== 'calendar') return;
    setCalLoading(true);
    try {
      const { from, to } = getMonthBounds(calMonth);
      const collected: JusticeScheduleRecord[] = [];
      let currentPage = 1;
      let pages = 1;

      do {
        const qs = new URLSearchParams({
          page: String(currentPage),
          pageSize: '200',
          scope: 'all',
          dateFrom: from,
          dateTo: to,
          sortBy: 'scheduleTime',
          sortDir: 'asc',
        });
        if (debouncedSearch) qs.set('search', debouncedSearch);

        const data = await apiFetch<
          PaginatedResponse<JusticeScheduleRecord> & { counts: { all: number; today: number; upcoming: number; past: number } }
        >(`/api/justice-schedule?${qs.toString()}`);
        collected.push(...data.items);
        if (data.counts) setCounts(data.counts);
        pages = data.totalPages;
        currentPage += 1;
      } while (currentPage <= pages && currentPage <= 10);

      setCalRecords(collected);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load JusticeSchedule calendar.', 'error');
    } finally {
      setCalLoading(false);
    }
  }, [viewMode, calMonth, debouncedSearch, showToast]);

  useEffect(() => {
    fetchCalendarRecords();
  }, [fetchCalendarRecords]);

  const toggleSort = (col: string) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('asc');
    }
  };

  const notify = (text: string, type: ActionMessageState['type']) => {
    setStatusMessage({ type, text });
    showToast(text, type);
  };

  const openCreate = () => {
    setEditing(null);
    setEntries([emptyForm()]);
    setFormOpen(true);
  };

  const openCreateForDate = (iso: string) => {
    setEditing(null);
    setEntries([{ ...emptyForm(), scheduleDate: iso }]);
    setFormOpen(true);
  };

  const openEdit = (rec: JusticeScheduleRecord) => {
    setEditing(rec);
    setEntries([
      {
        scheduleDate: rec.scheduleDate,
        scheduleTime: rec.scheduleTime,
        venue: rec.venue,
        description: rec.description,
        remarks: rec.remarks,
      },
    ]);
    setFormOpen(true);
  };

  const updateEntry = (idx: number, patch: Partial<FormState>) => {
    setEntries((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/justice-schedule/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(entries[0]),
        });
        notify(`JusticeSchedule entry ${editing.serialNo} updated successfully.`, 'success');
      } else {
        const created = await apiFetch<JusticeScheduleRecord>('/api/justice-schedule', {
          method: 'POST',
          body: JSON.stringify(entries[0]),
        });
        notify(`JusticeSchedule entry ${created.serialNo} added successfully.`, 'success');
      }
      setFormOpen(false);
      fetchRecords();
      if (viewMode === 'calendar') fetchCalendarRecords();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const deletedSerial = deleting.serialNo;
      await apiFetch(`/api/justice-schedule/${deleting.id}`, { method: 'DELETE' });
      notify(`JusticeSchedule entry ${deletedSerial} deleted successfully.`, 'success');
      setDeleting(null);
      fetchRecords();
      if (viewMode === 'calendar') fetchCalendarRecords();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const handlePrintTable = () => {
    triggerPrintTable({
      courtName: settings.courtName,
      divisionName: settings.divisionName,
      title: 'JusticeSchedule Registry',
      headers: ['Serial No', 'Date', 'Time', 'Venue', 'Description', 'Remarks'],
      rows: records.map((r) => [
        r.serialNo,
        formatDateDMY(r.scheduleDate),
        formatScheduleTime(r.scheduleTime, settings.timeFormat),
        r.venue,
        r.description,
        r.remarks || '—',
      ]),
      totalCount: total,
      timeFormat: settings.timeFormat,
      printSettings: settings,
      prepareDom: () => setPrintMode('table'),
    });
  };

  const handlePrintRecord = (rec: JusticeScheduleRecord) => {
    triggerPrintRecord({
      courtName: settings.courtName,
      divisionName: settings.divisionName,
      title: 'JusticeSchedule Official Notice',
      serialNo: rec.serialNo,
      timeFormat: settings.timeFormat,
      printSettings: settings,
      fields: [
        { label: 'Serial No', value: rec.serialNo },
        { label: 'Date', value: formatDateDMY(rec.scheduleDate) },
        { label: 'Time', value: formatScheduleTime(rec.scheduleTime, settings.timeFormat) },
        { label: 'Venue', value: rec.venue },
        { label: 'Description', value: rec.description },
        { label: 'Remarks', value: rec.remarks },
      ],
      prepareDom: () => {
        setViewing(rec);
        setPrintMode('record');
      },
    });
  };

  const todayIso = getTodayIso();
  const pageStart = total === 0 ? 0 : (page - 1) * 15 + 1;
  const pageEnd = Math.min(total, page * 15);

  return (
    <div className="space-y-5 font-sans text-sm">
      <ActionMessage message={statusMessage} onDismiss={() => setStatusMessage(null)} />
      {/* Unified Toolbar Card */}
      <div className="no-print rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#11192c]/95 backdrop-blur-[2px] shadow-[0_2px_12px_-4px_rgba(42,53,71,0.06)] p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 self-start">
            {[
              { id: 'all', label: `All (${counts.all})` },
              { id: 'today', label: `Today (${counts.today})` },
              { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
              { id: 'past', label: `Past (${counts.past})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setScope(tab.id as typeof scope);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-sm font-medium rounded-md tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  scope === tab.id
                    ? 'bg-white dark:bg-[#11192c] text-[#2a3547] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#2a3547] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white dark:bg-[#11192c] text-[#2a3547] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#2a3547] dark:hover:text-white'
                }`}
              >
                <List className="w-4 h-4" />
                <span>Table</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  viewMode === 'calendar'
                    ? 'bg-white dark:bg-[#11192c] text-[#0b7a66] dark:text-[#7ef5de] shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#2a3547] dark:hover:text-white'
                }`}
              >
                <CalendarDays className="w-4 h-4" />
                <span>Calendar</span>
              </button>
            </div>
            <button
              type="button"
              onClick={handlePrintTable}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Schedule</span>
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.22)] transition-colors px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Schedule</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Date Range */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/80">
          <div className="relative md:col-span-6">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Serial No, Date, Venue, or Description..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] pl-9 pr-3 py-2 text-sm text-[#2a3547] dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors"
            />
          </div>
          <div className="md:col-span-3">
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Filter from date"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Filter to date"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
            />
            {(dateFrom || dateTo || search || scope !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setDebouncedSearch('');
                  setDateFrom('');
                  setDateTo('');
                  setScope('all');
                  setPage(1);
                }}
                className="text-xs font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* JusticeSchedule Calendar View */}
      {viewMode === 'calendar' && (
        <RegistryCalendar
          yearMonth={calMonth}
          onYearMonthChange={setCalMonth}
          selectedDate={calSelectedDate}
          onSelectedDateChange={setCalSelectedDate}
          loading={calLoading}
          accent="teal"
          emptyDayText="No hearings or schedules planned on this date."
          addLabel="Add Schedule"
          events={calRecords.map(
            (rec): CalendarEventItem => ({
              id: rec.id,
              date: rec.scheduleDate,
              title: rec.venue,
              chipLabel: `${formatScheduleTime(rec.scheduleTime, settings.timeFormat)} · ${rec.venue}`,
              subtitle: rec.description,
              meta: `${formatScheduleTime(rec.scheduleTime, settings.timeFormat)} · ${rec.serialNo}`,
            }),
          )}
          onSelectEvent={(id) => {
            const found = calRecords.find((r) => r.id === id);
            if (found) {
              setPrintMode('record');
              setViewing(found);
            }
          }}
          onEditEvent={
            canEdit
              ? (id) => {
                  const found = calRecords.find((r) => r.id === id);
                  if (found) openEdit(found);
                }
              : undefined
          }
          onAddForDate={canCreate ? openCreateForDate : undefined}
        />
      )}

      {/* Table Card */}
      <div className={`no-print rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#11192c]/95 backdrop-blur-[2px] shadow-[0_2px_12px_-4px_rgba(42,53,71,0.06)] overflow-hidden ${viewMode === 'calendar' ? 'hidden' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="font-semibold text-[#2a3547] dark:text-slate-200">
              {total.toLocaleString()} schedule{total === 1 ? '' : 's'}
            </span>
            {total > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Showing {pageStart}–{pageEnd}</span>
              </>
            )}
          </div>
          <span>Time displayed in {settings.timeFormat === '12h' ? '12-hour' : '24-hour'} format</span>
        </div>

        {loading ? (
          <div className="p-5 space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100/90 dark:bg-slate-800/70 animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <EmptyState
            icon={CalendarClock}
            title="No JusticeSchedule entries found"
            description={
              debouncedSearch || dateFrom || dateTo || scope !== 'all'
                ? 'No schedule entries match your selected scope or date filters.'
                : 'Add court hearings, chamber meetings, and official justice engagements.'
            }
            actionLabel={canCreate ? 'Add First Schedule' : undefined}
            onAction={canCreate ? openCreate : undefined}
          />
        ) : (
          <>
            {/* Mobile Stacked List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              {records.map((rec) => {
                const period =
                  rec.scheduleDate === todayIso
                    ? 'Today'
                    : rec.scheduleDate > todayIso
                      ? 'Upcoming'
                      : 'Past';
                return (
                  <div key={rec.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold tabular-nums text-brand-600 dark:text-brand-300">
                          {rec.serialNo}
                        </p>
                        <h3 className="text-sm font-semibold text-[#2a3547] dark:text-white mt-0.5 break-words">
                          {rec.venue}
                        </h3>
                      </div>
                      <span
                        className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                          period === 'Today'
                            ? 'text-brand-600 dark:text-brand-300'
                            : period === 'Upcoming'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {period}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      <span>{formatDateDMY(rec.scheduleDate)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatScheduleTime(rec.scheduleTime, settings.timeFormat)}</span>
                    </div>
                    {rec.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                        {rec.description}
                      </p>
                    )}
                    <div className="flex items-center justify-end gap-1 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setPrintMode('record');
                          setViewing(rec);
                        }}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white transition-colors"
                        aria-label={`View ${rec.serialNo}`}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintRecord(rec)}
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white transition-colors"
                        aria-label={`Print ${rec.serialNo}`}
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/15 dark:hover:text-brand-200 transition-colors"
                          aria-label={`Edit ${rec.serialNo}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleting(rec)}
                          className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400 transition-colors"
                          aria-label={`Delete ${rec.serialNo}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Data Table (Reports Format) */}
            <div className="hidden md:block overflow-x-auto px-5 py-4">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-brand-600 text-white">
                    {[
                      { key: 'serialNo', label: 'Serial No' },
                      { key: 'scheduleDate', label: 'Date' },
                      { key: 'scheduleTime', label: 'Time' },
                      { key: 'venue', label: 'Venue' },
                    ].map((col) => {
                      const active = sortBy === col.key;
                      return (
                        <th key={col.key} className="px-3 py-2.5 font-semibold whitespace-nowrap border border-brand-800">
                          <button
                            type="button"
                            onClick={() => toggleSort(col.key)}
                            className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              active
                                ? 'text-white underline decoration-white/60 underline-offset-4'
                                : 'text-white/95 hover:text-white'
                            }`}
                          >
                            <span>{col.label}</span>
                            {active ? (
                              sortDir === 'asc' ? (
                                <ArrowUp className="w-3.5 h-3.5 text-white" />
                              ) : (
                                <ArrowDown className="w-3.5 h-3.5 text-white" />
                              )
                            ) : (
                              <ArrowUpDown className="w-3 h-3 text-white/65" />
                            )}
                          </button>
                        </th>
                      );
                    })}
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap border border-brand-800">Description</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap border border-brand-800">Remarks</th>
                    <th className="px-3 py-2.5 font-semibold whitespace-nowrap border border-brand-800">Period</th>
                    <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap border border-brand-800">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((rec, idx) => {
                    const period =
                      rec.scheduleDate === todayIso
                        ? 'Today'
                        : rec.scheduleDate > todayIso
                          ? 'Upcoming'
                          : 'Past';
                    return (
                      <tr
                        key={rec.id}
                        className={`${
                          idx % 2 === 1 ? 'bg-slate-50 dark:bg-slate-800/40' : 'bg-white dark:bg-slate-900'
                        } hover:bg-brand-50/50 dark:hover:bg-slate-800/70 transition-colors`}
                      >
                        <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-mono tabular-nums font-semibold text-brand-700 dark:text-brand-300 whitespace-nowrap align-top">
                          {rec.serialNo}
                        </td>
                        <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                          {formatDateDMY(rec.scheduleDate)}
                        </td>
                        <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                          {formatScheduleTime(rec.scheduleTime, settings.timeFormat)}
                        </td>
                        <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-medium text-slate-900 dark:text-white whitespace-nowrap align-top">
                          {rec.venue}
                        </td>
                        <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 align-top max-w-[280px]">
                          {rec.description}
                        </td>
                        <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 align-top max-w-[180px]">
                          {rec.remarks || '—'}
                        </td>
                        <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-semibold whitespace-nowrap align-top">
                          <span
                            className={
                              period === 'Today'
                                ? 'text-brand-600 dark:text-brand-300'
                                : period === 'Upcoming'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-slate-500 dark:text-slate-400'
                            }
                          >
                            {period}
                          </span>
                        </td>
                        <td className="px-2 py-1.5 border border-slate-200/80 dark:border-slate-800/80 whitespace-nowrap text-right align-top">
                          <div className="inline-flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setPrintMode('record');
                                setViewing(rec);
                              }}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                              title="View details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handlePrintRecord(rec)}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                              title="Print schedule"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => openEdit(rec)}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-brand-100/70 hover:text-brand-700 dark:hover:bg-brand-500/20 dark:hover:text-brand-200 transition-colors cursor-pointer"
                                title="Edit schedule"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setDeleting(rec)}
                                className="p-1.5 rounded-md text-slate-500 hover:bg-red-100/70 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-400 transition-colors cursor-pointer"
                                title="Delete schedule"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Page <span className="font-semibold text-[#2a3547] dark:text-slate-200">{page}</span> of {totalPages}
              <span aria-hidden="true" className="mx-2">·</span>
              {total.toLocaleString()} total
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Previous</span>
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 py-1.5 font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add/Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Schedule (${editing.serialNo})` : 'Add JusticeSchedule Entry'}
        subtitle={
          editing
            ? 'Update schedule details and save changes'
            : 'Enter hearing date, time, venue, and description'
        }
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="justice-schedule-form"
              disabled={saving}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Schedule' : 'Save Schedule'}
            </button>
          </>
        }
      >
        <form id="justice-schedule-form" onSubmit={submitForm} className="space-y-5 font-sans text-sm">
          {entries.map((entry, idx) => (
            <div key={idx} className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DateField
                  id={`js-date-${idx}`}
                  label="Date"
                  value={entry.scheduleDate}
                  onChange={(v) => updateEntry(idx, { scheduleDate: v })}
                  required
                />
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor={`js-time-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Time <span className="text-red-600">*</span>
                    </label>
                    {entry.scheduleTime && (
                      <span className="text-sm tabular-nums text-brand-600 dark:text-brand-200">
                        {formatScheduleTime(entry.scheduleTime, settings.timeFormat)}
                      </span>
                    )}
                  </div>
                  <input
                    id={`js-time-${idx}`}
                    type="time"
                    required
                    value={entry.scheduleTime}
                    onChange={(e) => updateEntry(idx, { scheduleTime: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>
              <div>
                <label htmlFor={`js-venue-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Venue <span className="text-red-600">*</span>
                </label>
                <input
                  id={`js-venue-${idx}`}
                  type="text"
                  required
                  value={entry.venue}
                  onChange={(e) => updateEntry(idx, { venue: e.target.value })}
                  placeholder="e.g. Courtroom No. 4, Annex Building"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`js-description-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Description <span className="text-red-600">*</span>
                </label>
                <textarea
                  id={`js-description-${idx}`}
                  rows={2}
                  required
                  value={entry.description}
                  onChange={(e) => updateEntry(idx, { description: e.target.value })}
                  placeholder="Engagement title, hearing agenda, or official protocol details"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`js-remarks-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Remarks
                </label>
                <input
                  id={`js-remarks-${idx}`}
                  type="text"
                  value={entry.remarks}
                  onChange={(e) => updateEntry(idx, { remarks: e.target.value })}
                  placeholder="Optional coordination notes"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          ))}
        </form>
      </Modal>

      {/* View Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={`JusticeSchedule Detail — ${viewing?.serialNo ?? ''}`}
        footer={
          <>
            <button
              type="button"
              onClick={() => viewing && handlePrintRecord(viewing)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="w-4 h-4" />
              <span>Print A4 Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => setViewing(null)}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-4 py-2 text-sm font-medium"
            >
              Close
            </button>
          </>
        }
      >
        {viewing && (
          <div className="space-y-5 font-sans text-sm">
            <div className="pb-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-baseline justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-xs font-semibold text-brand-600 dark:text-brand-300 tabular-nums">
                  {viewing.serialNo}
                </p>
                <h3 className="font-display text-lg font-bold text-[#2a3547] dark:text-white mt-0.5 break-words">
                  {viewing.venue}
                </h3>
              </div>
              <span
                className={`text-xs font-semibold ${
                  viewing.scheduleDate === todayIso
                    ? 'text-brand-600 dark:text-brand-300'
                    : viewing.scheduleDate > todayIso
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {viewing.scheduleDate === todayIso ? 'Today' : viewing.scheduleDate > todayIso ? 'Upcoming' : 'Past'}
              </span>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Date</dt>
                <dd className="font-mono text-sm tabular-nums text-[#2a3547] dark:text-slate-100 mt-1">
                  {formatDateDMY(viewing.scheduleDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Time</dt>
                <dd className="font-mono text-sm tabular-nums text-[#2a3547] dark:text-slate-100 mt-1">
                  {formatScheduleTime(viewing.scheduleTime, settings.timeFormat)}
                </dd>
              </div>
              <div className="sm:col-span-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Description</dt>
                <dd className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
                  {viewing.description}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Remarks</dt>
                <dd className="mt-1 text-slate-700 dark:text-slate-300">
                  {viewing.remarks || '—'}
                </dd>
              </div>
            </dl>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete JusticeSchedule Entry"
        message={`Permanently delete ${deleting?.serialNo} (${deleting?.venue})? This action will be recorded in Activity Logs.`}
        confirmLabel="Delete Entry"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />

      {printMode === 'record' && viewing && (
        <PrintRecordSheet
          courtName={settings.courtName}
          divisionName={settings.divisionName}
          title="JusticeSchedule Official Notice"
          serialNo={viewing.serialNo}
          timeFormat={settings.timeFormat}
          printSettings={settings}
          fields={[
            { label: 'Serial No', value: viewing.serialNo },
            { label: 'Date', value: formatDateDMY(viewing.scheduleDate) },
            { label: 'Time', value: formatScheduleTime(viewing.scheduleTime, settings.timeFormat) },
            { label: 'Venue', value: viewing.venue },
            { label: 'Description', value: viewing.description },
            { label: 'Remarks', value: viewing.remarks },
          ]}
        />
      )}

      {printMode === 'table' && (
        <div className="print-only print-container">
          <div className="text-center border-b-2 border-[#0b4482] pb-3 mb-4">
            <h1 className="text-xl font-bold text-[#0b4482]">{settings.courtName}</h1>
            <p className="text-xs text-slate-600">{settings.divisionName}</p>
            <p className="text-sm font-semibold mt-2">JusticeSchedule Registry</p>
            <p className="text-sm text-slate-500 mt-0.5 font-sans tabular-nums">
              Generated: {formatDateTimeDMY(new Date().toISOString(), settings.timeFormat)} · Showing {records.length} of {total} record(s)
            </p>
          </div>
          <table className="print-table">
            <thead>
              <tr>
                <th>Serial No</th>
                <th>Date</th>
                <th>Time</th>
                <th>Venue</th>
                <th>Description</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td>{r.serialNo}</td>
                  <td>{formatDateDMY(r.scheduleDate)}</td>
                  <td>{formatScheduleTime(r.scheduleTime, settings.timeFormat)}</td>
                  <td>{r.venue}</td>
                  <td>{r.description}</td>
                  <td>{r.remarks || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
