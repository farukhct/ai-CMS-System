import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpDown,
  CalendarClock,
  CalendarDays,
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
import { PrintRecordSheet } from '../../components/common/PrintDocument';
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
    setPrintMode('table');
    setTimeout(() => window.print(), 80);
  };

  const handlePrintRecord = (rec: JusticeScheduleRecord) => {
    setViewing(rec);
    setPrintMode('record');
    setTimeout(() => window.print(), 80);
  };

  const todayIso = getTodayIso();

  return (
    <div className="space-y-5 font-sans text-sm">
      <ActionMessage message={statusMessage} onDismiss={() => setStatusMessage(null)} />
      {/* Scope Segmented Tabs + Actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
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
              className={`px-3 py-1.5 text-sm font-medium rounded-md tabular-nums transition-colors whitespace-nowrap ${
                scope === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-white dark:bg-[#11192c] text-[#2a3547] dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-[#2a3547] dark:hover:text-white'
              }`}
            >
              <List className="w-4 h-4" />
              <span>Table</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === 'calendar'
                  ? 'bg-white dark:bg-[#11192c] text-[#0b7a66] dark:text-[#7ef5de] shadow-sm'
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Schedule</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-4 py-2 text-sm font-medium whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Schedule</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Date Range */}
      <div className="no-print grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="relative md:col-span-6">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Serial No, Date, Venue, or Description..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] pl-9 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors pr-3 py-2 text-sm"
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
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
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
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
          />
          {(dateFrom || dateTo || search) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setDebouncedSearch('');
                setDateFrom('');
                setDateTo('');
                setPage(1);
              }}
              className="text-sm font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap hover:underline"
            >
              Reset
            </button>
          )}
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

      {/* Table */}
      <div className={`no-print rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden ${viewMode === 'calendar' ? 'hidden' : ''}`}>
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 text-sm text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">{total.toLocaleString()} schedule(s) found</span>
          <span>Time displayed in {settings.timeFormat === '12h' ? '12-hour' : '24-hour'} format</span>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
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
          <div className="overflow-x-auto">
            <table className="w-full font-sans text-sm text-left">
              <thead className="bg-slate-50/75 dark:bg-slate-800/45 text-sm text-slate-600 dark:text-slate-300 border-b border-slate-200/80 dark:border-slate-800/80">
                <tr>
                  {[
                    { key: 'serialNo', label: 'Serial No' },
                    { key: 'scheduleDate', label: 'Date' },
                    { key: 'scheduleTime', label: 'Time' },
                    { key: 'venue', label: 'Venue' },
                  ].map((col) => (
                    <th key={col.key} className="px-4 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-brand-600 dark:hover:text-brand-200"
                      >
                        <span>{col.label}</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                  ))}
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Description</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Remarks</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Period</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((rec) => {
                  const period =
                    rec.scheduleDate === todayIso
                      ? 'Today'
                      : rec.scheduleDate > todayIso
                        ? 'Upcoming'
                        : 'Past';
                  return (
                    <tr key={rec.id} className="hover:bg-brand-50/35 dark:hover:bg-slate-800/40 transition-colors">
                      <td className="px-4 py-3 tabular-nums text-sm font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap">
                        {rec.serialNo}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-sm whitespace-nowrap">
                        {formatDateDMY(rec.scheduleDate)}
                      </td>
                      <td className="px-4 py-3 tabular-nums text-sm whitespace-nowrap">
                        {formatScheduleTime(rec.scheduleTime, settings.timeFormat)}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-900 dark:text-white whitespace-nowrap">
                        {rec.venue}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300 max-w-[260px] truncate">
                        {rec.description}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400 max-w-[160px] truncate">
                        {rec.remarks || '—'}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium whitespace-nowrap">
                        <span
                          className={
                            period === 'Today'
                              ? 'text-brand-600 dark:text-brand-200'
                              : period === 'Upcoming'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : 'text-slate-500 dark:text-slate-400'
                          }
                        >
                          {period}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setPrintMode('record');
                              setViewing(rec);
                            }}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                            title="View details"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintRecord(rec)}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                            title="Print schedule"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(rec)}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/15 dark:hover:text-brand-200"
                              title="Edit schedule"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleting(rec)}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                              title="Delete schedule"
                            >
                              <Trash2 className="w-4 h-4" />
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
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200/80 dark:border-slate-800/80 text-sm">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Next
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
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 font-sans text-sm">
            <div>
              <dt className="text-sm font-medium text-slate-500">Serial No</dt>
              <dd className="font-semibold text-brand-600 dark:text-brand-200 mt-0.5 tabular-nums">{viewing.serialNo}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Venue</dt>
              <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">{viewing.venue}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Date</dt>
              <dd className="tabular-nums mt-0.5">{formatDateDMY(viewing.scheduleDate)}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Time</dt>
              <dd className="tabular-nums mt-0.5">{formatScheduleTime(viewing.scheduleTime, settings.timeFormat)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-medium text-slate-500">Description</dt>
              <dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{viewing.description}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-medium text-slate-500">Remarks</dt>
              <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{viewing.remarks || '—'}</dd>
            </div>
          </dl>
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
