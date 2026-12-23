import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  BookOpenCheck,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  Pencil,
  Plus,
  Printer,
  Search,
  Trash2,
} from 'lucide-react';
import { ApiError, apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateDMY, formatDateTimeDMY } from '../../shared/dates';
import type { PaginatedResponse, VolumeBookRecord } from '../../shared/types';
import { ActionMessage, type ActionMessageState } from '../../components/common/ActionMessage';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DateField } from '../../components/common/DateField';
import { EmptyState } from '../../components/common/EmptyState';
import { PrintRecordSheet, triggerPrintRecord, triggerPrintTable } from '../../components/common/PrintDocument';

interface FormState {
  caseNo: string;
  result: string;
  judgementDate: string;
  draftDate: string;
  finalDate: string;
  sentDate: string;
  justiceName: string;
  remarks: string;
}

const emptyForm = (): FormState => ({
  caseNo: '',
  result: '',
  judgementDate: '',
  draftDate: '',
  finalDate: '',
  sentDate: '',
  justiceName: '',
  remarks: '',
});

export const VolumnBookPage: React.FC = () => {
  const { settings, hasPermission } = useAuth();
  const { showToast } = useToast();

  const canCreate = hasPermission('volume_book.create');
  const canEdit = hasPermission('volume_book.edit');
  const canDelete = hasPermission('volume_book.delete');

  const [records, setRecords] = useState<VolumeBookRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [facets, setFacets] = useState<{ justices: string[]; results: string[] }>({
    justices: [],
    results: [],
  });
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusTab, setStatusTab] = useState<'all' | 'draft_pending' | 'final_pending' | 'sent' | 'complete'>('all');
  const [justiceFilter, setJusticeFilter] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [judgementFrom, setJudgementFrom] = useState('');
  const [judgementTo, setJudgementTo] = useState('');
  const [draftFrom, setDraftFrom] = useState('');
  const [finalFrom, setFinalFrom] = useState('');
  const [sentFrom, setSentFrom] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<VolumeBookRecord | null>(null);
  const [entries, setEntries] = useState<FormState[]>([emptyForm()]);
  const [saving, setSaving] = useState(false);
  const [dupPrompt, setDupPrompt] = useState<string | null>(null);
  const [viewing, setViewing] = useState<VolumeBookRecord | null>(null);
  const [deleting, setDeleting] = useState<VolumeBookRecord | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [printMode, setPrintMode] = useState<'table' | 'record'>('table');
  const [statusMessage, setStatusMessage] = useState<ActionMessageState | null>(null);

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
        sortBy,
        sortDir,
      });
      if (debouncedSearch) qs.set('search', debouncedSearch);
      if (statusTab !== 'all') qs.set('status', statusTab);
      if (justiceFilter) qs.set('justiceName', justiceFilter);
      if (resultFilter) qs.set('result', resultFilter);
      if (judgementFrom) qs.set('judgementFrom', judgementFrom);
      if (judgementTo) qs.set('judgementTo', judgementTo);
      if (draftFrom) qs.set('draftFrom', draftFrom);
      if (finalFrom) qs.set('finalFrom', finalFrom);
      if (sentFrom) qs.set('sentFrom', sentFrom);

      const data = await apiFetch<
        PaginatedResponse<VolumeBookRecord> & { facets: { justices: string[]; results: string[] } }
      >(`/api/volume-book?${qs.toString()}`);
      setRecords(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      if (data.page !== page) setPage(data.page);
      setFacets(data.facets || { justices: [], results: [] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load VolumnBook records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, debouncedSearch, statusTab, justiceFilter, resultFilter, judgementFrom, judgementTo, draftFrom, finalFrom, sentFrom, showToast]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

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
    setDupPrompt(null);
    setEntries([emptyForm()]);
    setFormOpen(true);
  };

  const openEdit = (rec: VolumeBookRecord) => {
    setEditing(rec);
    setDupPrompt(null);
    setEntries([
      {
        caseNo: rec.caseNo,
        result: rec.result,
        judgementDate: rec.judgementDate,
        draftDate: rec.draftDate,
        finalDate: rec.finalDate,
        sentDate: rec.sentDate,
        justiceName: rec.justiceName,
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
        await apiFetch(`/api/volume-book/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify({ ...entries[0], allowDuplicate }),
        });
        notify(`VolumnBook record ${editing.serialNo} updated successfully.`, 'success');
      } else {
        const created = await apiFetch<VolumeBookRecord>('/api/volume-book', {
          method: 'POST',
          body: JSON.stringify({ ...entries[0], allowDuplicate }),
        });
        notify(`VolumnBook record ${created.serialNo} added successfully.`, 'success');
      }
      setDupPrompt(null);
      setFormOpen(false);
      fetchRecords();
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
      await apiFetch(`/api/volume-book/${deleting.id}`, { method: 'DELETE' });
      notify(`VolumnBook record ${deletedSerial} deleted successfully.`, 'success');
      setDeleting(null);
      fetchRecords();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  };

  const clearFilters = () => {
    setSearch('');
    setDebouncedSearch('');
    setStatusTab('all');
    setJusticeFilter('');
    setResultFilter('');
    setJudgementFrom('');
    setJudgementTo('');
    setDraftFrom('');
    setFinalFrom('');
    setSentFrom('');
    setPage(1);
  };

  const handlePrintTable = () => {
    triggerPrintTable({
      courtName: settings.courtName,
      divisionName: settings.divisionName,
      title: 'VolumnBook Registry Table',
      headers: [
        'Serial No',
        'Case No',
        'Result',
        'Judgement Date',
        'Draft Date',
        'Final Date',
        'Dispatch Date',
        'Justice Name',
        'Remarks',
      ],
      rows: records.map((r) => [
        r.serialNo,
        r.caseNo,
        r.result || '—',
        formatDateDMY(r.judgementDate),
        formatDateDMY(r.draftDate),
        formatDateDMY(r.finalDate),
        formatDateDMY(r.sentDate),
        r.justiceName || '—',
        r.remarks || '—',
      ]),
      totalCount: total,
      timeFormat: settings.timeFormat,
      printSettings: settings,
      prepareDom: () => setPrintMode('table'),
    });
  };

  const handlePrintRecord = (rec: VolumeBookRecord) => {
    triggerPrintRecord({
      courtName: settings.courtName,
      divisionName: settings.divisionName,
      title: 'VolumnBook Official Record Sheet',
      serialNo: rec.serialNo,
      timeFormat: settings.timeFormat,
      printSettings: settings,
      fields: [
        { label: 'Serial No', value: rec.serialNo },
        { label: 'Case No', value: rec.caseNo },
        { label: 'Result', value: rec.result },
        { label: 'Justice Name', value: rec.justiceName },
        { label: 'Judgement Date', value: formatDateDMY(rec.judgementDate) },
        { label: 'Draft Date', value: formatDateDMY(rec.draftDate) },
        { label: 'Final Date', value: formatDateDMY(rec.finalDate) },
        { label: 'Dispatch Date', value: formatDateDMY(rec.sentDate) },
        { label: 'Remarks', value: rec.remarks },
      ],
      prepareDom: () => {
        setViewing(rec);
        setPrintMode('record');
      },
    });
  };

  const activeFilterCount = [
    justiceFilter,
    resultFilter,
    judgementFrom,
    judgementTo,
    draftFrom,
    finalFrom,
    sentFrom,
  ].filter(Boolean).length;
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
              { id: 'all', label: 'All Records' },
              { id: 'draft_pending', label: 'Draft Pending' },
              { id: 'final_pending', label: 'Final Pending' },
              { id: 'sent', label: 'Dispatch' },
              { id: 'complete', label: 'Complete' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusTab(tab.id as typeof statusTab);
                  setPage(1);
                }}
                className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusTab === tab.id
                    ? 'bg-white dark:bg-[#11192c] text-[#2a3547] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#2a3547] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintTable}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Volume</span>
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

        {/* Search & Filter Toggle Row */}
        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-200/70 dark:border-slate-800/80">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Case No, Serial No, Justice Name, Result, dates..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] pl-9 pr-3 py-2 text-sm text-[#2a3547] dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              showFilters || activeFilterCount > 0
                ? 'border-brand-200 dark:border-brand-700/70 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-200'
                : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>{activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters'}</span>
          </button>
          {(activeFilterCount > 0 || search || statusTab !== 'all') && (
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs font-medium text-brand-600 dark:text-brand-200 hover:underline whitespace-nowrap cursor-pointer"
            >
              Reset
            </button>
          )}
        </div>

        {/* Expandable Inline Filter Drawer */}
        {showFilters && (
          <div className="pt-3.5 border-t border-slate-200/80 dark:border-slate-800/80 space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Justice Name</label>
                <select
                  value={justiceFilter}
                  onChange={(e) => {
                    setJusticeFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
                >
                  <option value="">All Justices</option>
                  {facets.justices.map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Result</label>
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
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Judgement From</label>
                <input
                  type="date"
                  value={judgementFrom}
                  onChange={(e) => {
                    setJudgementFrom(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Judgement To</label>
                <input
                  type="date"
                  value={judgementTo}
                  onChange={(e) => {
                    setJudgementTo(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Draft From</label>
                <input
                  type="date"
                  value={draftFrom}
                  onChange={(e) => {
                    setDraftFrom(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Final From</label>
                <input
                  type="date"
                  value={finalFrom}
                  onChange={(e) => {
                    setFinalFrom(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">Sent From</label>
                <input
                  type="date"
                  value={sentFrom}
                  onChange={(e) => {
                    setSentFrom(e.target.value);
                    setPage(1);
                  }}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] focus:bg-white dark:focus:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>{activeFilterCount > 0 ? `${activeFilterCount} filter(s) active` : 'No advanced filters applied'}</span>
              <button type="button" onClick={clearFilters} className="font-medium text-brand-600 dark:text-brand-200 hover:underline cursor-pointer">
                Clear all filters
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Data Table Card */}
      <div className="no-print rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white/95 dark:bg-[#11192c]/95 backdrop-blur-[2px] shadow-[0_2px_12px_-4px_rgba(42,53,71,0.06)] overflow-hidden">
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
          <span>Incomplete stage dates allowed for progressive updates</span>
        </div>

        {loading ? (
          <div className="p-5 space-y-2.5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="h-10 rounded-lg bg-slate-100/90 dark:bg-slate-800/70 animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <EmptyState
            icon={BookOpenCheck}
            title="No VolumnBook records found"
            description={
              debouncedSearch || statusTab !== 'all' || activeFilterCount > 0
                ? 'No VolumnBook entries match the current filter criteria.'
                : 'Track judgements from pronouncement through draft, finalization, and dispatch.'
            }
            actionLabel={canCreate ? 'Add First VolumnBook Record' : undefined}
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
                        {rec.caseNo}
                      </h3>
                    </div>
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      {rec.result || '—'}
                    </span>
                  </div>
                  {rec.justiceName && (
                    <p className="text-xs text-slate-600 dark:text-slate-300">{rec.justiceName}</p>
                  )}
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-0.5">
                    <div>
                      <span className="text-slate-400">Judgement: </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDateDMY(rec.judgementDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Draft: </span>
                      <span className="font-mono tabular-nums">
                        {rec.draftDate ? (
                          <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(rec.draftDate)}</span>
                        ) : (
                          <span className="font-sans font-medium text-amber-700 dark:text-amber-400">Pending</span>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Final: </span>
                      <span className="font-mono tabular-nums">
                        {rec.finalDate ? (
                          <span className="text-slate-600 dark:text-slate-300">{formatDateDMY(rec.finalDate)}</span>
                        ) : (
                          <span className="font-sans font-medium text-amber-700 dark:text-amber-400">Pending</span>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Sent: </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {formatDateDMY(rec.sentDate)}
                      </span>
                    </div>
                  </div>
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
                      { key: 'caseNo', label: 'Case No' },
                      { key: 'result', label: 'Result' },
                      { key: 'judgementDate', label: 'Judgement Date' },
                      { key: 'draftDate', label: 'Draft Date' },
                      { key: 'finalDate', label: 'Final Date' },
                      { key: 'sentDate', label: 'Dispatch Date' },
                      { key: 'justiceName', label: 'Justice Name' },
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
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-medium text-slate-900 dark:text-white whitespace-nowrap align-top">
                        {rec.caseNo}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                        {rec.result || '—'}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                        {formatDateDMY(rec.judgementDate)}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 whitespace-nowrap align-top">
                        {rec.draftDate ? (
                          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{formatDateDMY(rec.draftDate)}</span>
                        ) : (
                          <span className="font-medium text-amber-700 dark:text-amber-400">Pending</span>
                        )}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 whitespace-nowrap align-top">
                        {rec.finalDate ? (
                          <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{formatDateDMY(rec.finalDate)}</span>
                        ) : (
                          <span className="font-medium text-amber-700 dark:text-amber-400">Pending</span>
                        )}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 font-mono tabular-nums text-slate-800 dark:text-slate-200 whitespace-nowrap align-top">
                        {formatDateDMY(rec.sentDate)}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 align-top max-w-[180px]">
                        {rec.justiceName || '—'}
                      </td>
                      <td className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-700 dark:text-slate-300 align-top max-w-[160px]">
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
        title={editing ? `Edit VolumnBook (${editing.serialNo})` : 'Add VolumnBook Record'}
        subtitle="Dates may be left blank and updated progressively as judgement processing advances"
        maxWidthClass="max-w-4xl"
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
              form="volume-book-form"
              disabled={saving}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Record' : 'Save Record'}
            </button>
          </>
        }
      >
        <form
          id="volume-book-form"
          onSubmit={(e) => {
            e.preventDefault();
            submitForm(false);
          }}
          className="space-y-5 font-sans text-sm"
        >
          <datalist id="vb-result-options">
            {Array.from(new Set(['Allowed', 'Dismissed', 'Disposed', 'Rule Absolute', 'Rule Discharged', 'Remanded', ...facets.results])).map((opt) => (
              <option key={opt} value={opt} />
            ))}
          </datalist>
          <datalist id="vb-justice-options">
            {facets.justices.map((j) => (
              <option key={j} value={j} />
            ))}
          </datalist>

          {entries.map((entry, idx) => (
            <div key={idx} className="space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor={`vb-case-no-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Case No <span className="text-red-600">*</span>
                  </label>
                  <input
                    id={`vb-case-no-${idx}`}
                    type="text"
                    required
                    value={entry.caseNo}
                    onChange={(e) => updateEntry(idx, { caseNo: e.target.value })}
                    placeholder="e.g. Civil Appeal 412/2026"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`vb-result-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Result
                  </label>
                  <input
                    id={`vb-result-${idx}`}
                    type="text"
                    list="vb-result-options"
                    value={entry.result}
                    onChange={(e) => updateEntry(idx, { result: e.target.value })}
                    placeholder="e.g. Allowed, Dismissed"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor={`vb-justice-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Justice Name
                  </label>
                  <input
                    id={`vb-justice-${idx}`}
                    type="text"
                    list="vb-justice-options"
                    value={entry.justiceName}
                    onChange={(e) => updateEntry(idx, { justiceName: e.target.value })}
                    placeholder="e.g. Justice A. K. Rahman"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-slate-950/40 p-4 space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Workflow dates: Judgement Date → Draft Date → Final Date → Dispatch Date
                  {settings.enforceVolumeDateSequence ? ' (sequence enforced by Settings)' : ' (optional sequence enforcement available in Settings)'}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <DateField
                    id={`vb-judgement-date-${idx}`}
                    label="Judgement Date"
                    value={entry.judgementDate}
                    onChange={(v) => updateEntry(idx, { judgementDate: v })}
                  />
                  <DateField
                    id={`vb-draft-date-${idx}`}
                    label="Draft Date"
                    value={entry.draftDate}
                    onChange={(v) => updateEntry(idx, { draftDate: v })}
                  />
                  <DateField
                    id={`vb-final-date-${idx}`}
                    label="Final Date"
                    value={entry.finalDate}
                    onChange={(v) => updateEntry(idx, { finalDate: v })}
                  />
                  <DateField
                    id={`vb-sent-date-${idx}`}
                    label="Dispatch Date"
                    value={entry.sentDate}
                    onChange={(v) => updateEntry(idx, { sentDate: v })}
                  />
                </div>
              </div>

              <div>
                <label htmlFor={`vb-remarks-${idx}`} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                  Remarks
                </label>
                <textarea
                  id={`vb-remarks-${idx}`}
                  rows={2}
                  value={entry.remarks}
                  onChange={(e) => updateEntry(idx, { remarks: e.target.value })}
                  placeholder="Dispatch reference, volume shelf number, or additional remarks"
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
        title={`VolumnBook Detail — ${viewing?.serialNo ?? ''}`}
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
                  {viewing.caseNo}
                </h3>
                {viewing.justiceName && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {viewing.justiceName}
                  </p>
                )}
              </div>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                {viewing.result || '—'}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-3 border-b border-slate-100 dark:border-slate-800/80">
              {[
                { label: 'Judgement Date', val: viewing.judgementDate },
                { label: 'Draft Date', val: viewing.draftDate },
                { label: 'Final Date', val: viewing.finalDate },
                { label: 'Dispatch Date', val: viewing.sentDate },
              ].map((stage) => (
                <div key={stage.label}>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{stage.label}</p>
                  <p className="mt-1 text-sm tabular-nums">
                    {stage.val ? (
                      <span className="font-mono text-[#2a3547] dark:text-slate-100">{formatDateDMY(stage.val)}</span>
                    ) : (
                      <span className="font-medium text-amber-700 dark:text-amber-400">Pending</span>
                    )}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Remarks</p>
              <p className="mt-1 whitespace-pre-wrap text-slate-700 dark:text-slate-300 leading-relaxed">
                {viewing.remarks || '—'}
              </p>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(dupPrompt)}
        title="Possible Duplicate Record"
        message={dupPrompt || ''}
        confirmLabel="Save Anyway"
        onConfirm={() => submitForm(true)}
        onCancel={() => setDupPrompt(null)}
        busy={saving}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete VolumnBook Record"
        message={`Permanently delete ${deleting?.serialNo} (Case ${deleting?.caseNo})? This action will be recorded in Activity Logs.`}
        confirmLabel="Delete Record"
        danger
        busy={deleteBusy}
        onConfirm={confirmDelete}
        onCancel={() => setDeleting(null)}
      />

      {printMode === 'record' && viewing && (
        <PrintRecordSheet
          courtName={settings.courtName}
          divisionName={settings.divisionName}
          title="VolumnBook Official Record Sheet"
          serialNo={viewing.serialNo}
          timeFormat={settings.timeFormat}
          printSettings={settings}
          fields={[
            { label: 'Serial No', value: viewing.serialNo },
            { label: 'Case No', value: viewing.caseNo },
            { label: 'Result', value: viewing.result },
            { label: 'Justice Name', value: viewing.justiceName },
            { label: 'Judgement Date', value: formatDateDMY(viewing.judgementDate) },
            { label: 'Draft Date', value: formatDateDMY(viewing.draftDate) },
            { label: 'Final Date', value: formatDateDMY(viewing.finalDate) },
            { label: 'Dispatch Date', value: formatDateDMY(viewing.sentDate) },
            { label: 'Remarks', value: viewing.remarks },
          ]}
        />
      )}

      {printMode === 'table' && (
        <div className="print-only print-container">
          <div className="text-center border-b-2 border-[#0b4482] pb-3 mb-4">
            <h1 className="text-xl font-bold text-[#0b4482]">{settings.courtName}</h1>
            <p className="text-xs text-slate-600">{settings.divisionName}</p>
            <p className="text-sm font-semibold mt-2">VolumnBook Registry Table</p>
            <p className="text-sm text-slate-500 mt-0.5 font-sans tabular-nums">
              Generated: {formatDateTimeDMY(new Date().toISOString(), settings.timeFormat)} · Showing {records.length} of {total} record(s)
            </p>
          </div>
          <table className="print-table">
            <thead>
              <tr>
                <th>Serial No</th>
                <th>Case No</th>
                <th>Result</th>
                <th>Judgement Date</th>
                <th>Draft Date</th>
                <th>Final Date</th>
                <th>Dispatch Date</th>
                <th>Justice Name</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.id}>
                  <td>{r.serialNo}</td>
                  <td>{r.caseNo}</td>
                  <td>{r.result || '—'}</td>
                  <td>{formatDateDMY(r.judgementDate)}</td>
                  <td>{formatDateDMY(r.draftDate)}</td>
                  <td>{formatDateDMY(r.finalDate)}</td>
                  <td>{formatDateDMY(r.sentDate)}</td>
                  <td>{r.justiceName || '—'}</td>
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
