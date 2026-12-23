import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Filter,
  List,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { ApiError, apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateDMY, formatDateTimeDMY, getTodayIso } from '../../shared/dates';
import type { CourtDairyRecord, PaginatedResponse } from '../../shared/types';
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
  caseDate: string;
  caseNumber: string;
  result: string;
  dairyDate: string;
  description: string;
  remarks: string;
}

const emptyForm = (): FormState => ({
  caseDate: getTodayIso(),
  caseNumber: '',
  result: '',
  dairyDate: getTodayIso(),
  description: '',
  remarks: '',
});

export const CourtDairyPage: React.FC = () => {
  const { settings, hasPermission } = useAuth();
  const { showToast } = useToast();

  const canCreate = hasPermission('court_dairy.create');
  const canEdit = hasPermission('court_dairy.edit');
  const canDelete = hasPermission('court_dairy.delete');

  const [records, setRecords] = useState<CourtDairyRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [counts, setCounts] = useState({ all: 0, today: 0, tomorrow: 0, upcoming: 0, past: 0 });
  const [facets, setFacets] = useState<{ results: string[] }>({ results: [] });
  const [loading, setLoading] = useState(true);

  // Filters
  const [scope, setScope] = useState<'all' | 'today' | 'tomorrow' | 'upcoming' | 'past'>('all');
  const [scopeField, setScopeField] = useState<'dairyDate' | 'caseDate'>('dairyDate');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [caseDateFrom, setCaseDateFrom] = useState('');
  const [caseDateTo, setCaseDateTo] = useState('');
  const [dairyDateFrom, setDairyDateFrom] = useState('');
  const [dairyDateTo, setDairyDateTo] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CourtDairyRecord | null>(null);
  const [entries, setEntries] = useState<FormState[]>([emptyForm()]);
  const [saving, setSaving] = useState(false);
  const [dupPrompt, setDupPrompt] = useState<string | null>(null);
  const [viewing, setViewing] = useState<CourtDairyRecord | null>(null);
  const [deleting, setDeleting] = useState<CourtDairyRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [printMode, setPrintMode] = useState<'table' | 'record'>('table');
  const [statusMessage, setStatusMessage] = useState<ActionMessageState | null>(null);

  // Separate CourtDairy calendar state
  const [viewMode, setViewMode] = useState<'table' | 'calendar'>('table');
  const [calMonth, setCalMonth] = useState(() => getTodayIso().slice(0, 7));
  const [calSelectedDate, setCalSelectedDate] = useState(() => getTodayIso());
  const [calDateField, setCalDateField] = useState<'caseDate' | 'dairyDate'>('caseDate');
  const [calRecords, setCalRecords] = useState<CourtDairyRecord[]>([]);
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
        scopeField,
        sortBy,
        sortDir,
      });
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (resultFilter) qs.set('result', resultFilter);
      if (caseDateFrom) qs.set('caseDateFrom', caseDateFrom);
      if (caseDateTo) qs.set('caseDateTo', caseDateTo);
      if (dairyDateFrom) qs.set('dairyDateFrom', dairyDateFrom);
      if (dairyDateTo) qs.set('dairyDateTo', dairyDateTo);

      const data = await apiFetch<
        PaginatedResponse<CourtDairyRecord> & {
          facets: { results: string[] };
          counts?: { all: number; today: number; tomorrow: number; upcoming: number; past: number };
        }
      >(
        `/api/court-dairy?${qs.toString()}`,
      );
      setRecords(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      if (data.page !== page) setPage(data.page);
      setFacets(data.facets || { results: [] });
      if (data.counts) setCounts(data.counts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load CourtDairy records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, scope, scopeField, sortBy, sortDir, debouncedSearch, resultFilter, caseDateFrom, caseDateTo, dairyDateFrom, dairyDateTo, showToast]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

  const fetchCalendarRecords = useCallback(async () => {
    if (viewMode !== 'calendar') return;
    setCalLoading(true);
    try {
      const { from, to } = getMonthBounds(calMonth);
      const collected: CourtDairyRecord[] = [];
      let currentPage = 1;
      let pages = 1;

      do {
        const qs = new URLSearchParams({
          page: String(currentPage),
          pageSize: '200',
          scopeField,
          sortBy: calDateField,
          sortDir: 'asc',
        });
        if (calDateField === 'caseDate') {
          qs.set('caseDateFrom', from);
          qs.set('caseDateTo', to);
        } else {
          qs.set('dairyDateFrom', from);
          qs.set('dairyDateTo', to);
        }
        if (debouncedSearch) qs.set('search', debouncedSearch);
        if (resultFilter) qs.set('result', resultFilter);

        const data = await apiFetch<
          PaginatedResponse<CourtDairyRecord> & {
            counts?: { all: number; today: number; tomorrow: number; upcoming: number; past: number };
          }
        >(
          `/api/court-dairy?${qs.toString()}`,
        );
        collected.push(...data.items);
        if (data.counts) setCounts(data.counts);
        pages = data.totalPages;
        currentPage += 1;
      } while (currentPage <= pages && currentPage <= 10);

      setCalRecords(collected);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load CourtDairy calendar.', 'error');
    } finally {
      setCalLoading(false);
    }
  }, [viewMode, calMonth, calDateField, scopeField, debouncedSearch, resultFilter, showToast]);

  useEffect(() => {
    fetchCalendarRecords();
  }, [fetchCalendarRecords]);

  const toggleSort = (col: string) => {
    if (sortBy === col) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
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
    setDupPrompt(null);
    setEntries([emptyForm()]);
    setFormOpen(true);
  };

  const openCreateForDate = (iso: string) => {
    setEditing(null);
    setDupPrompt(null);
    setEntries([
      {
        ...emptyForm(),
        caseDate: calDateField === 'caseDate' ? iso : getTodayIso(),
        dairyDate: iso,
      },
    ]);
    setFormOpen(true);
  };

  const openEdit = (rec: CourtDairyRecord) => {
    setEditing(rec);
    setDupPrompt(null);
    setEntries([
      {
        caseDate: rec.caseDate,
        caseNumber: rec.caseNumber,
        result: rec.result,
        dairyDate: rec.dairyDate,
        description: rec.description,
        remarks: rec.remarks,
      },
    ]);
    setFormOpen(true);
  };

  const updateEntry = (idx: number, patch: Partial<FormState>) => {
    setEntries((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const submitForm = async (allowDuplicate = false) => {
    setSaving(true);
    try {
      if (editing) {
        await apiFetch(`/api/court-dairy/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...entries[0], allowDuplicate }),
        });
        notify(`CourtDairy record ${editing.serialNo} updated successfully.`, 'success');
      } else {
        const created = await apiFetch<CourtDairyRecord>('/api/court-dairy', {
          method: 'POST',
          body: JSON.stringify({ ...entries[0], allowDuplicate }),
        });
        notify(`CourtDairy record ${created.serialNo} added successfully.`, 'success');
      }
      setDupPrompt(null);
      setFormOpen(false);
      fetchRecords();
      if (viewMode === 'calendar') fetchCalendarRecords();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DUPLICATE_RECORD') {
        setDupPrompt(err.message);
      } else {
        showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      const deletedSerial = deleting.serialNo;
      await apiFetch(`/api/court-dairy/${deleting.id}`, { method: 'DELETE' });
      notify(`CourtDairy record ${deletedSerial} deleted successfully.`, 'success');
      setDeleting(null);
      fetchRecords();
      if (viewMode === 'calendar') fetchCalendarRecords();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setScope('all');
    setResultFilter('');
    setCaseDateFrom('');
    setCaseDateTo('');
    setDairyDateFrom('');
    setDairyDateTo('');
    setPage(1);
  };

  const handlePrintTable = () => {
    triggerPrintTable({
      courtName: settings.courtName,
      divisionName: settings.divisionName,
      title: 'CourtDairy Registry Table',
      headers: ['Serial No', 'Case Date', 'Case Number', 'Result', 'Dairy Date', 'Description', 'Remarks'],
      rows: records.map((r) => [
        r.serialNo,
        formatDateDMY(r.caseDate),
        r.caseNumber,
        r.result,
        formatDateDMY(r.dairyDate),
        r.description || '—',
        r.remarks || '—',
      ]),
      totalCount: total,
      timeFormat: settings.timeFormat,
      printSettings: settings,
      prepareDom: () => setPrintMode('table'),
    });
  };

  const handlePrintRecord = (rec: CourtDairyRecord) => {
    triggerPrintRecord({
      courtName: settings.courtName,
      divisionName: settings.divisionName,
      title: 'CourtDairy Official Record Sheet',
      serialNo: rec.serialNo,
      timeFormat: settings.timeFormat,
      printSettings: settings,
      fields: [
        { label: 'Serial No', value: rec.serialNo },
        { label: 'Case Date', value: formatDateDMY(rec.caseDate) },
        { label: 'Case Number', value: rec.caseNumber },
        { label: 'Result', value: rec.result },
        { label: 'Dairy Date', value: formatDateDMY(rec.dairyDate) },
        { label: 'Description', value: rec.description },
        { label: 'Remarks', value: rec.remarks },
      ],
      prepareDom: () => {
        setViewing(rec);
        setPrintMode('record');
      },
    });
  };

  const advancedFilterCount = [
    resultFilter,
    caseDateFrom,
    caseDateTo,
  ].filter(Boolean).length;
  const hasActiveToolbarFilters = Boolean(
    dairyDateFrom || dairyDateTo || resultFilter || caseDateFrom || caseDateTo || search || scope !== 'all',
  );
  const pageStart = total === 0 ? 0 : (page - 1) * 15 + 1;
  const pageEnd = Math.min(total, page * 15);

  return (
    <div className="space-y-5 font-sans text-sm">
      <ActionMessage message={statusMessage} onDismiss={() => setStatusMessage(null)} />
      {/* Unified Toolbar Card */}
      <div className="no-print rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#11192c]/95 backdrop-blur-[2px] shadow-[0_2px_12px_-4px_rgba(42,53,71,0.06)] p-4 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 self-start">
            <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
              {[
                { id: 'all', label: `All (${counts.all})` },
                { id: 'today', label: `Today (${counts.today})` },
                { id: 'tomorrow', label: `Tomorrow (${counts.tomorrow})` },
                { id: 'upcoming', label: `Upcoming (${counts.upcoming})` },
                { id: 'past', label: `Past (${counts.past})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  title={
                    tab.id === 'all'
                      ? 'Show all Court Diary records'
                      : `Filter by ${scopeField === 'caseDate' ? 'Case Date' : 'Dairy Date'}`
                  }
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
            <select
              value={scopeField}
              onChange={(e) => {
                setScopeField(e.target.value as 'dairyDate' | 'caseDate');
                setPage(1);
              }}
              aria-label="Date field for scope tabs"
              title="Choose which date field the All, Today, Tomorrow, Upcoming, and Past tabs use"
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors cursor-pointer"
            >
              <option value="dairyDate">By Dairy Date</option>
              <option value="caseDate">By Case Date</option>
            </select>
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
                    ? 'bg-white dark:bg-[#11192c] text-brand-600 dark:text-brand-200 shadow-xs'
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
              <span>Print Dairy</span>
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.22)] transition-colors px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Record</span>
              </button>
            )}
          </div>
        </div>

        {/* Search & Date Range */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 border-t border-slate-200/70 dark:border-slate-800/80">
          <div className="md:col-span-6 flex items-center gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Serial No, Case Number, Result, Description..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] pl-9 pr-3 py-2 text-sm text-[#2a3547] dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowFilters((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                showFilters || advancedFilterCount > 0
                  ? 'border-brand-200 dark:border-brand-700/70 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-200'
                  : 'border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="Toggle Result and Case Date filters"
            >
              <Filter className="w-4 h-4" />
              <span>{advancedFilterCount > 0 ? `Filters (${advancedFilterCount})` : 'Filters'}</span>
            </button>
          </div>
          <div className="md:col-span-3">
            <input
              type="date"
              value={dairyDateFrom}
              onChange={(e) => {
                setDairyDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label="Filter from date"
              title="Dairy Date From"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="md:col-span-3 flex items-center gap-2">
            <input
              type="date"
              value={dairyDateTo}
              onChange={(e) => {
                setDairyDateTo(e.target.value);
                setPage(1);
              }}
              aria-label="Filter to date"
              title="Dairy Date To"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
            />
            {hasActiveToolbarFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-brand-600 dark:text-brand-200 whitespace-nowrap hover:underline cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Expandable Inline Filter Drawer */}
        {showFilters && (
          <div className="pt-3.5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Result
                </label>
                <select
                  value={resultFilter}
                  onChange={(e) => {
                    setResultFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
                >
                  <option value="">All Results</option>
                  {facets.results.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Case Date From
                </label>
                <input
                  type="date"
                  value={caseDateFrom}
                  onChange={(e) => {
                    setCaseDateFrom(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Case Date To
                </label>
                <input
                  type="date"
                  value={caseDateTo}
                  onChange={(e) => {
                    setCaseDateTo(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{advancedFilterCount > 0 ? `${advancedFilterCount} advanced filter(s) active` : 'No advanced filters applied'}</span>
              <button
                type="button"
                onClick={clearFilters}
                className="font-medium text-brand-600 dark:text-brand-200 hover:underline cursor-pointer"
              >
                Clear all filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* CourtDairy Calendar View */}
      {viewMode === 'calendar' && (
        <RegistryCalendar
          yearMonth={calMonth}
          onYearMonthChange={setCalMonth}
          selectedDate={calSelectedDate}
          onSelectedDateChange={setCalSelectedDate}
          loading={calLoading}
          accent="cobalt"
          emptyDayText={`No CourtDairy entries for this ${calDateField === 'caseDate' ? 'Case Date' : 'Dairy Date'}.`}
          addLabel="Add Record"
          headerControls={
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setCalDateField('caseDate')}
                className={`px-2.5 py-1 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  calDateField === 'caseDate'
                    ? 'bg-white dark:bg-[#11192c] text-brand-600 dark:text-brand-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Case Date
              </button>
              <button
                type="button"
                onClick={() => setCalDateField('dairyDate')}
                className={`px-2.5 py-1 text-sm font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  calDateField === 'dairyDate'
                    ? 'bg-white dark:bg-[#11192c] text-brand-600 dark:text-brand-200 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Dairy Date
              </button>
            </div>
          }
          events={calRecords.map(
            (rec): CalendarEventItem => ({
              id: rec.id,
              date: calDateField === 'caseDate' ? rec.caseDate : rec.dairyDate,
              title: rec.caseNumber,
              chipLabel: rec.caseNumber,
              subtitle: rec.result ? `${rec.result}${rec.description ? ` · ${rec.description}` : ''}` : rec.description,
              meta: `${rec.serialNo} · ${calDateField === 'caseDate' ? 'Dairy' : 'Case'} ${formatDateDMY(
                calDateField === 'caseDate' ? rec.dairyDate : rec.caseDate,
              )}`,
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

      {/* Data Table Card */}
      <div className={`no-print rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#11192c]/95 backdrop-blur-[2px] shadow-[0_2px_12px_-4px_rgba(42,53,71,0.06)] overflow-hidden ${viewMode === 'calendar' ? 'hidden' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="font-semibold text-[#2a3547] dark:text-slate-200">
              {total.toLocaleString()} record{total === 1 ? '' : 's'}
            </span>
            {total > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>Showing {pageStart}–{pageEnd}</span>
              </>
            )}
          </div>
          <span>Dates formatted DD-MM-YYYY</span>
        </div>

        {loading ? (
          <div className="p-5 space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100/90 dark:bg-slate-800/70 animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No CourtDairy records found"
            description={
              hasActiveToolbarFilters
                ? scope !== 'all' && !debouncedSearch && advancedFilterCount === 0 && !dairyDateFrom && !dairyDateTo
                  ? `No entries match "${scope}" by ${scopeField === 'caseDate' ? 'Case Date' : 'Dairy Date'}.`
                  : 'No entries match your active search or date filters.'
                : 'Start recording daily court cases. Serial numbers are generated automatically on the server.'
            }
            actionLabel={canCreate ? 'Add First CourtDairy Record' : undefined}
            onAction={canCreate ? openCreate : undefined}
          />
        ) : (
          <>
            {/* Mobile Stacked List */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              {records.map((rec) => (
                <div key={rec.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-semibold tabular-nums text-brand-600 dark:text-brand-300">
                        {rec.serialNo}
                      </p>
                      <h3 className="text-sm font-semibold text-[#2a3547] dark:text-white mt-0.5 break-words">
                        {rec.caseNumber}
                      </h3>
                    </div>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      {rec.result}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    <span>Case {formatDateDMY(rec.caseDate)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Dairy {formatDateDMY(rec.dairyDate)}</span>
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
              ))}
            </div>

            {/* Desktop Data Table (Reports Format) */}
            <div className="hidden md:block overflow-x-auto px-5 py-4">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="bg-brand-600 text-white">
                    {[
                      { key: 'serialNo', label: 'Serial No' },
                      { key: 'caseDate', label: 'Case Date' },
                      { key: 'caseNumber', label: 'Case Number' },
                      { key: 'result', label: 'Result' },
                      { key: 'dairyDate', label: 'Dairy Date' },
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
                    <th className="px-3 py-2.5 font-semibold text-right whitespace-nowrap border border-brand-800">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((rec, idx) => (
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
                        {formatDateDMY(rec.caseDate)}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-medium text-slate-900 dark:text-white whitespace-nowrap align-top">
                        {rec.caseNumber}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                        {rec.result}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                        {formatDateDMY(rec.dairyDate)}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 align-top max-w-[280px]">
                        {rec.description || '—'}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 align-top max-w-[180px]">
                        {rec.remarks || '—'}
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
                            title="Print record"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(rec)}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-brand-100/70 hover:text-brand-700 dark:hover:bg-brand-500/20 dark:hover:text-brand-200 transition-colors cursor-pointer"
                              title="Edit record"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleting(rec)}
                              className="p-1.5 rounded-md text-slate-500 hover:bg-red-100/70 hover:text-red-700 dark:hover:bg-red-950/50 dark:hover:text-red-400 transition-colors cursor-pointer"
                              title="Delete record"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* Pagination */}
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

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setDupPrompt(null);
        }}
        title={editing ? `Edit CourtDairy (${editing.serialNo})` : 'Add CourtDairy Record'}
        subtitle={
          editing
            ? 'Update record details and save changes'
            : 'Serial numbers are generated automatically by the server'
        }
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="court-dairy-form"
              disabled={saving}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Record' : 'Save Record'}
            </button>
          </>
        }
      >
        <form
          id="court-dairy-form"
          onSubmit={(e) => {
            e.preventDefault();
            submitForm(false);
          }}
          className="space-y-5 font-sans text-sm"
        >
          <datalist id="cd-result-options">
            {Array.from(new Set(['Disposed', 'Allowed', 'Dismissed', 'Adjourned', 'Heard', 'Rule Issued', 'Pending', ...facets.results])).map((opt) => (
              <option key={opt} value={opt} />
            ))}
          </datalist>

          {entries.map((entry, idx) => (
            <div key={idx} className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <DateField
                  id={`cd-case-date-${idx}`}
                  label="Case Date"
                  value={entry.caseDate}
                  onChange={(v) => updateEntry(idx, { caseDate: v })}
                  required
                />
                <DateField
                  id={`cd-dairy-date-${idx}`}
                  label="Dairy Date"
                  value={entry.dairyDate}
                  onChange={(v) => updateEntry(idx, { dairyDate: v })}
                  required
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`cd-case-no-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Case Number <span className="text-red-600">*</span>
                  </label>
                  <input
                    id={`cd-case-no-${idx}`}
                    type="text"
                    required
                    value={entry.caseNumber}
                    onChange={(e) => updateEntry(idx, { caseNumber: e.target.value })}
                    placeholder="e.g. Writ Petition No. 1204/2026"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`cd-result-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Result <span className="text-red-600">*</span>
                  </label>
                  <input
                    id={`cd-result-${idx}`}
                    type="text"
                    required
                    list="cd-result-options"
                    value={entry.result}
                    onChange={(e) => updateEntry(idx, { result: e.target.value })}
                    placeholder="e.g. Heard, Disposed, Adjourned"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                  />
                </div>
              </div>
              <div>
                <label htmlFor={`cd-description-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Description
                </label>
                <textarea
                  id={`cd-description-${idx}`}
                  rows={2}
                  value={entry.description}
                  onChange={(e) => updateEntry(idx, { description: e.target.value })}
                  placeholder="Summary of proceeding or order details"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor={`cd-remarks-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Remarks
                </label>
                <input
                  id={`cd-remarks-${idx}`}
                  type="text"
                  value={entry.remarks}
                  onChange={(e) => updateEntry(idx, { remarks: e.target.value })}
                  placeholder="Optional internal registry remarks"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                />
              </div>
            </div>
          ))}
        </form>
      </Modal>

      {/* View Detail Modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={`CourtDairy Detail — ${viewing?.serialNo ?? ''}`}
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
                  {viewing.caseNumber}
                </h3>
              </div>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {viewing.result}
              </span>
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Case Date</dt>
                <dd className="font-mono text-sm tabular-nums text-[#2a3547] dark:text-slate-100 mt-1">
                  {formatDateDMY(viewing.caseDate)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Dairy Date</dt>
                <dd className="font-mono text-sm tabular-nums text-[#2a3547] dark:text-slate-100 mt-1">
                  {formatDateDMY(viewing.dairyDate)}
                </dd>
              </div>
              <div className="sm:col-span-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Description</dt>
                <dd className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
                  {viewing.description || '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500 dark:text-slate-400">Remarks</dt>
                <dd className="mt-1 text-slate-700 dark:text-slate-300">
                  {viewing.remarks || '—'}
                </dd>
              </div>
              <div className="sm:col-span-2 pt-3 border-t border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                <span>Created by {viewing.createdByName || 'System'} · {formatDateTimeDMY(viewing.createdAt, settings.timeFormat)}</span>
                <span>Updated · {formatDateTimeDMY(viewing.updatedAt, settings.timeFormat)}</span>
              </div>
            </dl>
          </div>
        )}
      </Modal>

      {/* Duplicate Warning */}
      <ConfirmDialog
        open={Boolean(dupPrompt)}
        title="Possible Duplicate Record"
        message={dupPrompt || ''}
        confirmLabel="Save Anyway"
        onConfirm={() => submitForm(true)}
        onCancel={() => setDupPrompt(null)}
        busy={saving}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete CourtDairy Record"
        message={`Permanently delete ${deleting?.serialNo} (Case ${deleting?.caseNumber})? This action will be recorded in Activity Logs.`}
        confirmLabel="Delete Record"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />

      {/* Printable Areas */}
      {printMode === 'record' && viewing && (
        <PrintRecordSheet
          courtName={settings.courtName}
          divisionName={settings.divisionName}
          title="CourtDairy Official Record Sheet"
          serialNo={viewing.serialNo}
          timeFormat={settings.timeFormat}
          printSettings={settings}
          fields={[
            { label: 'Serial No', value: viewing.serialNo },
            { label: 'Case Date', value: formatDateDMY(viewing.caseDate) },
            { label: 'Case Number', value: viewing.caseNumber },
            { label: 'Result', value: viewing.result },
            { label: 'Dairy Date', value: formatDateDMY(viewing.dairyDate) },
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
            <p className="text-sm font-semibold mt-2">CourtDairy Registry Table</p>
            <p className="text-sm text-slate-500 mt-0.5 font-sans tabular-nums">
              Generated: {formatDateTimeDMY(new Date().toISOString(), settings.timeFormat)} · Showing {records.length} of {total} record(s)
            </p>
          </div>
          <table className="print-table">
            <thead>
              <tr>
                <th>Serial No</th>
                <th>Case Date</th>
                <th>Case Number</th>
                <th>Result</th>
                <th>Dairy Date</th>
                <th>Description</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td>{r.serialNo}</td>
                  <td>{formatDateDMY(r.caseDate)}</td>
                  <td>{r.caseNumber}</td>
                  <td>{r.result}</td>
                  <td>{formatDateDMY(r.dairyDate)}</td>
                  <td>{r.description || '—'}</td>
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
