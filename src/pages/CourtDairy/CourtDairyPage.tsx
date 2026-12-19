import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpDown,
  Copy,
  Eye,
  FileText,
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
import { formatDateDMY, formatDateTimeDMY, getTodayIso } from '../../shared/dates';
import type { CourtDairyRecord, PaginatedResponse } from '../../shared/types';
import { ActionMessage, type ActionMessageState } from '../../components/common/ActionMessage';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DateField } from '../../components/common/DateField';
import { EmptyState } from '../../components/common/EmptyState';
import { PrintRecordSheet } from '../../components/common/PrintDocument';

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
  const [facets, setFacets] = useState<{ results: string[] }>({ results: [] });
  const [loading, setLoading] = useState(true);

  // Filters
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
      if (resultFilter) qs.set('result', resultFilter);
      if (caseDateFrom) qs.set('caseDateFrom', caseDateFrom);
      if (caseDateTo) qs.set('caseDateTo', caseDateTo);
      if (dairyDateFrom) qs.set('dairyDateFrom', dairyDateFrom);
      if (dairyDateTo) qs.set('dairyDateTo', dairyDateTo);

      const data = await apiFetch<PaginatedResponse<CourtDairyRecord> & { facets: { results: string[] } }>(
        `/api/court-dairy?${qs.toString()}`,
      );
      setRecords(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      setFacets(data.facets || { results: [] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load CourtDairy records.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, sortBy, sortDir, debouncedSearch, resultFilter, caseDateFrom, caseDateTo, dairyDateFrom, dairyDateTo, showToast]);

  useEffect(() => {
    fetchRecords();
  }, [fetchRecords]);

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
    setEntries([emptyForm()]);
    setFormOpen(true);
  };

  const openEdit = (rec: CourtDairyRecord) => {
    setEditing(rec);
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

  const addEntryRow = () => {
    if (entries.length >= 50) {
      showToast('Maximum 50 records can be added in one batch.', 'warning');
      return;
    }
    setEntries((prev) => [...prev, emptyForm()]);
  };

  const duplicateEntryRow = (idx: number) => {
    if (entries.length >= 50) {
      showToast('Maximum 50 records can be added in one batch.', 'warning');
      return;
    }
    setEntries((prev) => {
      const next = [...prev];
      next.splice(idx + 1, 0, { ...prev[idx] });
      return next;
    });
  };

  const removeEntryRow = (idx: number) => {
    setEntries((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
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
      } else if (entries.length === 1) {
        const created = await apiFetch<CourtDairyRecord>('/api/court-dairy', {
          method: 'POST',
          body: JSON.stringify({ ...entries[0], allowDuplicate }),
        });
        notify(`CourtDairy record ${created.serialNo} added successfully.`, 'success');
      } else {
        const res = await apiFetch<{ count: number; created: CourtDairyRecord[] }>('/api/court-dairy/bulk', {
          method: 'POST',
          body: JSON.stringify({ records: entries, allowDuplicate }),
        });
        const serials = res.created.map((r) => r.serialNo).join(', ');
        notify(`Added ${res.count} CourtDairy records successfully (${serials}).`, 'success');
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
      await apiFetch(`/api/court-dairy/${deleting.id}`, { method: 'DELETE' });
      notify(`CourtDairy record ${deletedSerial} deleted successfully.`, 'success');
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
    setResultFilter('');
    setCaseDateFrom('');
    setCaseDateTo('');
    setDairyDateFrom('');
    setDairyDateTo('');
    setPage(1);
  };

  const handlePrintTable = () => {
    setPrintMode('table');
    setTimeout(() => window.print(), 80);
  };

  const handlePrintRecord = (rec: CourtDairyRecord) => {
    setViewing(rec);
    setPrintMode('record');
    setTimeout(() => window.print(), 80);
  };

  return (
    <div className="space-y-5 font-sans text-sm">
      <ActionMessage message={statusMessage} onDismiss={() => setStatusMessage(null)} />
      {/* Toolbar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Serial No, Case Number, Result, Description..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
            />
          </div>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
              showFilters
                ? 'border-brand-600 bg-brand-50 text-brand-800 dark:bg-brand-900/30 dark:text-brand-100'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Filter className="w-4 h-4" />
            <span>Filters</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrintTable}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="w-4 h-4" />
            <span>Print Table</span>
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 hover:bg-brand-800 text-white px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Add Record</span>
            </button>
          )}
        </div>
      </div>

      {/* Expandable Filter Panel */}
      {showFilters && (
        <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">
                Result
              </label>
              <select
                value={resultFilter}
                onChange={(e) => {
                  setResultFilter(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">All Results</option>
                {facets.results.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">
                Case Date From
              </label>
              <input
                type="date"
                value={caseDateFrom}
                onChange={(e) => {
                  setCaseDateFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">
                Case Date To
              </label>
              <input
                type="date"
                value={caseDateTo}
                onChange={(e) => {
                  setCaseDateTo(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">
                Dairy Date From
              </label>
              <input
                type="date"
                value={dairyDateFrom}
                onChange={(e) => {
                  setDairyDateFrom(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-600 dark:text-slate-300 mb-1">
                Dairy Date To
              </label>
              <input
                type="date"
                value={dairyDateTo}
                onChange={(e) => {
                  setDairyDateTo(e.target.value);
                  setPage(1);
                }}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={clearFilters}
              className="text-sm font-medium text-brand-700 dark:text-brand-200 hover:underline"
            >
              Clear all filters
            </button>
          </div>
        </div>
      )}

      {/* Data Table Card */}
      <div className="no-print rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3 border-b border-slate-200 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            {total.toLocaleString()} record(s) found
          </span>
          <span>Dates formatted DD-MM-YYYY</span>
        </div>

        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-9 rounded bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : records.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No CourtDairy records found"
            description={
              debouncedSearch || resultFilter || caseDateFrom || dairyDateFrom
                ? 'No entries match your active search or date filters.'
                : 'Start recording daily court cases. Serial numbers are generated automatically on the server.'
            }
            actionLabel={canCreate ? 'Add First CourtDairy Record' : undefined}
            onAction={canCreate ? openCreate : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full font-sans text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-800/70 text-sm text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  {[
                    { key: 'serialNo', label: 'Serial No' },
                    { key: 'caseDate', label: 'Case Date' },
                    { key: 'caseNumber', label: 'Case Number' },
                    { key: 'result', label: 'Result' },
                    { key: 'dairyDate', label: 'Dairy Date' },
                  ].map((col) => (
                    <th key={col.key} className="px-4 py-3 font-semibold whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => toggleSort(col.key)}
                        className="inline-flex items-center gap-1 hover:text-brand-700 dark:hover:text-brand-200"
                      >
                        <span>{col.label}</span>
                        <ArrowUpDown className="w-3 h-3 opacity-60" />
                      </button>
                    </th>
                  ))}
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Description</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Remarks</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3 tabular-nums text-sm font-medium text-brand-700 dark:text-brand-200 whitespace-nowrap">
                      {rec.serialNo}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatDateDMY(rec.caseDate)}
                    </td>
                    <td className="px-4 py-3 text-sm font-medium text-slate-900 dark:text-white whitespace-nowrap">
                      {rec.caseNumber}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {rec.result}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-sm text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatDateDMY(rec.dairyDate)}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600 dark:text-slate-300 max-w-[240px] truncate">
                      {rec.description || '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-500 dark:text-slate-400 max-w-[160px] truncate">
                      {rec.remarks || '—'}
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
                          title="Print record"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(rec)}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-900/40 dark:hover:text-brand-200"
                            title="Edit record"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => setDeleting(rec)}
                            className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                            title="Delete record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200 dark:border-slate-800 text-sm">
            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-medium disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={
          editing
            ? `Edit CourtDairy (${editing.serialNo})`
            : entries.length > 1
              ? `Add ${entries.length} CourtDairy Records`
              : 'Add CourtDairy Record'
        }
        subtitle={
          editing
            ? 'Update record details and save changes'
            : 'Serial numbers are generated automatically by the server. Use "Add Another Record" to enter multiple cases at once.'
        }
        maxWidthClass="max-w-3xl"
        footer={
          <>
            {!editing && (
              <button
                type="button"
                onClick={addEntryRow}
                disabled={saving || entries.length >= 50}
                className="mr-auto inline-flex items-center gap-1.5 rounded-lg border border-brand-200 dark:border-brand-700 bg-brand-50 dark:bg-brand-500/10 px-3.5 py-2 text-sm font-medium text-brand-700 dark:text-brand-200 hover:bg-brand-100 dark:hover:bg-brand-500/20 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Add Another Record</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="court-dairy-form"
              disabled={saving}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              {saving
                ? 'Saving...'
                : editing
                  ? 'Update Record'
                  : entries.length > 1
                    ? `Save All (${entries.length})`
                    : 'Save Record'}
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
            <div
              key={idx}
              className={
                !editing && entries.length > 1
                  ? 'rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-900/60 p-4 space-y-4'
                  : 'space-y-4'
              }
            >
              {!editing && (entries.length > 1 || true) && (
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Record {idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => duplicateEntryRow(idx)}
                      disabled={entries.length >= 50}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-brand-700 dark:text-brand-200 hover:bg-brand-50 dark:hover:bg-brand-500/15 disabled:opacity-40"
                      title="Duplicate this row"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Duplicate</span>
                    </button>
                    {entries.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeEntryRow(idx)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-sm text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
                        title="Remove this row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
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
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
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
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm"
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Printer className="w-4 h-4" />
              <span>Print A4 Sheet</span>
            </button>
            <button
              type="button"
              onClick={() => setViewing(null)}
              className="rounded-lg bg-brand-700 hover:bg-brand-800 text-white px-4 py-2 text-sm font-medium"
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
              <dd className="font-semibold text-brand-700 dark:text-brand-200 mt-0.5 tabular-nums">{viewing.serialNo}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Case Number</dt>
              <dd className="font-semibold text-slate-900 dark:text-white mt-0.5">{viewing.caseNumber}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Case Date</dt>
              <dd className="tabular-nums mt-0.5">{formatDateDMY(viewing.caseDate)}</dd>
            </div>
            <div>
              <dt className="text-sm font-medium text-slate-500">Dairy Date</dt>
              <dd className="tabular-nums mt-0.5">{formatDateDMY(viewing.dairyDate)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-medium text-slate-500">Result</dt>
              <dd className="mt-0.5 font-medium">{viewing.result}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-medium text-slate-500">Description</dt>
              <dd className="mt-0.5 whitespace-pre-wrap text-slate-700 dark:text-slate-300">{viewing.description || '—'}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-sm font-medium text-slate-500">Remarks</dt>
              <dd className="mt-0.5 text-slate-700 dark:text-slate-300">{viewing.remarks || '—'}</dd>
            </div>
            <div className="sm:col-span-2 pt-3 border-t border-slate-200 dark:border-slate-800 text-sm text-slate-500 flex flex-wrap gap-x-4 gap-y-1">
              <span>Created by {viewing.createdByName || 'System'} · {formatDateTimeDMY(viewing.createdAt, settings.timeFormat)}</span>
              <span>Updated · {formatDateTimeDMY(viewing.updatedAt, settings.timeFormat)}</span>
            </div>
          </dl>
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
