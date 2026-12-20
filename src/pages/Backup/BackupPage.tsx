import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarClock,
  DatabaseBackup,
  Download,
  FileSpreadsheet,
  FileText,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiDownload, apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTimeDMY } from '../../shared/dates';
import type { BackupMeta } from '../../shared/types';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Modal } from '../../components/common/Modal';

type ManagedTableSlug = 'court-dairy' | 'volume-book' | 'justice-schedule';

interface TableConfig {
  slug: ManagedTableSlug;
  label: string;
  countKey: 'courtDairy' | 'volumeBook' | 'justiceSchedule';
  icon: React.ComponentType<{ className?: string }>;
  csvColumns: string;
}

const TABLES: TableConfig[] = [
  {
    slug: 'court-dairy',
    label: 'CourtDairy',
    countKey: 'courtDairy',
    icon: FileText,
    csvColumns: 'Case Date, Case Number, Result, Dairy Date, Description, Remarks',
  },
  {
    slug: 'volume-book',
    label: 'VolumnBook',
    countKey: 'volumeBook',
    icon: BookOpenCheck,
    csvColumns: 'Case No, Result, Judgement Date, Draft Date, Final Date, Sent Date, Justice Name, Remarks',
  },
  {
    slug: 'justice-schedule',
    label: 'Justice Schedule',
    countKey: 'justiceSchedule',
    icon: CalendarClock,
    csvColumns: 'Date, Time, Venue, Description, Remarks',
  },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const BackupPage: React.FC = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();

  const [backups, setBackups] = useState<BackupMeta[]>([]);
  const [storage, setStorage] = useState<{ engine: string; sizeBytes: number; backupCount: number } | null>(null);
  const [counts, setCounts] = useState({ courtDairy: 0, volumeBook: 0, justiceSchedule: 0, users: 0, activityLogs: 0 });
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [restoring, setRestoring] = useState<BackupMeta | null>(null);
  const [deleting, setDeleting] = useState<BackupMeta | null>(null);
  const [uploadPayload, setUploadPayload] = useState<{ filename: string; data: unknown } | null>(null);
  const [busy, setBusy] = useState(false);

  // Table-level import & reset state
  const [resetTarget, setResetTarget] = useState<'all' | ManagedTableSlug | null>(null);
  const [importTable, setImportTable] = useState<TableConfig | null>(null);
  const [importFormat, setImportFormat] = useState<'json' | 'csv'>('json');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [importFileName, setImportFileName] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const loadBackups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{
        backups: BackupMeta[];
        storage: { engine: string; sizeBytes: number; backupCount: number };
        counts: { courtDairy: number; volumeBook: number; justiceSchedule: number; users: number; activityLogs: number };
      }>('/api/backups');
      setBackups(data.backups);
      setStorage(data.storage);
      setCounts(data.counts);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load backup history.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const handleCreate = async () => {
    setCreating(true);
    try {
      const meta = await apiFetch<BackupMeta>('/api/backups', {
        method: 'POST',
        body: JSON.stringify({ label: 'manual' }),
      });
      showToast(`Backup created: ${meta.filename}`, 'success');
      loadBackups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backup failed.', 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleRestore = async () => {
    if (!restoring) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(`/api/backups/${encodeURIComponent(restoring.id)}/restore`, {
        method: 'POST',
      });
      showToast(res.message, 'success');
      setRestoring(null);
      loadBackups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Restore failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiFetch(`/api/backups/${encodeURIComponent(deleting.id)}`, { method: 'DELETE' });
      showToast('Backup snapshot deleted.', 'success');
      setDeleting(null);
      loadBackups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('Backup file exceeds the 10 MB upload limit.', 'error');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || ''));
        setUploadPayload({ filename: file.name, data: parsed });
      } catch {
        showToast('Invalid JSON backup file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const confirmUploadRestore = async () => {
    if (!uploadPayload) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/backups/upload-restore', {
        method: 'POST',
        body: JSON.stringify({ backup: uploadPayload.data }),
      });
      showToast(res.message, 'success');
      setUploadPayload(null);
      loadBackups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Upload restore failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTableExport = async (slug: ManagedTableSlug, format: 'json' | 'csv') => {
    try {
      await apiDownload(
        `/api/backups/tables/${slug}/export?format=${format}`,
        `cms-${slug}.${format}`,
      );
      showToast(`Exported ${slug} as ${format.toUpperCase()}.`, 'success');
      loadBackups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Table export failed.', 'error');
    }
  };

  const openTableImport = (cfg: TableConfig) => {
    setImportTable(cfg);
    setImportFormat('json');
    setImportMode('append');
    setImportFileName('');
    setImportContent('');
    setImportErrors([]);
  };

  const handleTableImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      showToast('Import file must be smaller than 5 MB.', 'error');
      return;
    }
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.csv')) setImportFormat('csv');
    else setImportFormat('json');
    setImportFileName(file.name);
    setImportErrors([]);
    const reader = new FileReader();
    reader.onload = () => setImportContent(String(reader.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const submitTableImport = async () => {
    if (!importTable || !importContent.trim()) {
      showToast('Please select a JSON or CSV file to import.', 'warning');
      return;
    }
    setImportBusy(true);
    setImportErrors([]);
    try {
      const res = await apiFetch<{ imported: number; skipped: number; errors: string[] }>(
        `/api/backups/tables/${importTable.slug}/import`,
        {
          method: 'POST',
          body: JSON.stringify({
            format: importFormat,
            mode: importMode,
            content: importContent,
          }),
        },
      );
      if (res.imported > 0) {
        showToast(
          `Imported ${res.imported} row(s) into ${importTable.label}${res.skipped ? ` (${res.skipped} skipped)` : ''}.`,
          'success',
        );
      } else {
        showToast('No records imported. Please check validation errors below.', 'warning');
      }
      loadBackups();
      if (res.errors.length > 0) {
        setImportErrors(res.errors);
      } else {
        setImportTable(null);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Table import failed.', 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const confirmReset = async () => {
    if (!resetTarget) return;
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/backups/tables/${resetTarget}/reset`,
        { method: 'POST' },
      );
      showToast(res.message, 'success');
      setResetTarget(null);
      loadBackups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Table reset failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const totalRegistryRows = counts.courtDairy + counts.volumeBook + counts.justiceSchedule;

  const resetLabel =
    resetTarget === 'all'
      ? 'All Tables (CourtDairy, VolumnBook, Justice Schedule)'
      : TABLES.find((t) => t.slug === resetTarget)?.label ?? '';

  return (
    <div className="space-y-5">
      {/* Storage Overview */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-4">
          <p className="text-xs font-medium text-slate-500">Live Records</p>
          <p className="font-mono tabular-nums text-2xl font-semibold mt-1">
            {totalRegistryRows.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {counts.courtDairy} CD · {counts.volumeBook} VB · {counts.justiceSchedule} JS
          </p>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-4">
          <p className="text-xs font-medium text-slate-500">Database Size</p>
          <p className="font-mono tabular-nums text-2xl font-semibold mt-1">
            {storage ? formatBytes(storage.sizeBytes) : '—'}
          </p>
          <p className="text-[11px] text-slate-500 mt-1 truncate">{storage?.engine || 'Transactional Store'}</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-4">
          <p className="text-xs font-medium text-slate-500">Saved Snapshots</p>
          <p className="font-mono tabular-nums text-2xl font-semibold mt-1">{backups.length}</p>
          <p className="text-[11px] text-slate-500 mt-1">Pre-restore safety backups included</p>
        </div>
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-4 flex flex-col justify-center gap-2">
          <button
            type="button"
            onClick={handleCreate}
            disabled={creating}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors py-2 px-3 text-xs font-medium disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creating ? 'Creating Snapshot...' : 'Create Backup Now'}</span>
          </button>
          <label className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors py-1.5 px-3 text-xs font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
            <Upload className="w-3.5 h-3.5" />
            <span>Restore from File</span>
            <input type="file" accept=".json,application/json" onChange={handleFileSelect} className="sr-only" />
          </label>
        </div>
      </div>

      {/* Table-Level Export / Import / Reset */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Individual Table Export, Import &amp; Reset
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Export or import individual tables in JSON or CSV. Resetting saves an automatic safety snapshot first and keeps user accounts, roles, settings, and logs intact.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetTarget('all')}
            disabled={busy || totalRegistryRows === 0}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-950/70 disabled:opacity-45 whitespace-nowrap"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Reset All Tables</span>
          </button>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {TABLES.map((tbl) => {
            const Icon = tbl.icon;
            const rowCount = counts[tbl.countKey];
            return (
              <div
                key={tbl.slug}
                className="px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-200 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{tbl.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                      {rowCount.toLocaleString()} record(s)
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleTableExport(tbl.slug, 'json')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTableExport(tbl.slug, 'csv')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openTableImport(tbl)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setResetTarget(tbl.slug)}
                    disabled={busy || rowCount === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 dark:border-red-900/80 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40 whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Backup History */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 dark:border-slate-800/80 text-sm font-semibold">
          Backup Snapshot History
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading backup snapshots...</div>
        ) : backups.length === 0 ? (
          <EmptyState
            icon={DatabaseBackup}
            title="No backups created yet"
            description="Create a snapshot before bulk imports or major updates so you can restore safely anytime."
            actionLabel="Create First Backup"
            onAction={handleCreate}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/75 dark:bg-slate-800/45 text-slate-600 dark:text-slate-300 border-b border-slate-200/80 dark:border-slate-800/80">
                <tr>
                  <th className="px-4 py-3 font-semibold">Snapshot File</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold">Created By</th>
                  <th className="px-4 py-3 font-semibold">Records</th>
                  <th className="px-4 py-3 font-semibold">Size</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {backups.map((b) => (
                  <tr key={b.id} className="hover:bg-brand-50/35 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-slate-800 dark:text-slate-200 whitespace-nowrap">{b.filename}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTimeDMY(b.createdAt, settings.timeFormat)}
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">{b.createdBy}</td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {b.counts.courtDairy} CD · {b.counts.volumeBook} VB · {b.counts.justiceSchedule} JS
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatBytes(b.sizeBytes)}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            apiDownload(`/api/backups/${encodeURIComponent(b.id)}/download`, b.filename).catch(
                              (err) => showToast(err instanceof Error ? err.message : 'Download failed.', 'error'),
                            );
                          }}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                          title="Download JSON snapshot"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRestoring(b)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/15 dark:hover:text-brand-200"
                          title="Restore this backup"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleting(b)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-red-50 hover:text-red-700 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                          title="Delete backup"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Table Import Modal */}
      <Modal
        open={Boolean(importTable)}
        onClose={() => setImportTable(null)}
        title={`Import ${importTable?.label ?? ''} Table`}
        subtitle="Upload an exported JSON or CSV file to append or replace table records"
        maxWidthClass="max-w-xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setImportTable(null)}
              className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={importBusy || !importContent.trim()}
              onClick={submitTableImport}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-4 py-2 text-sm font-medium disabled:opacity-50"
            >
              {importBusy ? 'Importing...' : importMode === 'replace' ? 'Backup & Replace' : 'Import Records'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                File Format
              </label>
              <select
                value={importFormat}
                onChange={(e) => setImportFormat(e.target.value as 'json' | 'csv')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              >
                <option value="json">JSON (.json)</option>
                <option value="csv">CSV (.csv)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Import Mode
              </label>
              <select
                value={importMode}
                onChange={(e) => setImportMode(e.target.value as 'append' | 'replace')}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              >
                <option value="append">Append to existing rows</option>
                <option value="replace">Replace entire table (auto-backups first)</option>
              </select>
            </div>
          </div>

          {importFormat === 'csv' && importTable && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/60 border border-slate-200/80 dark:border-slate-800/80 rounded-lg p-2.5">
              Expected CSV columns: <span className="font-mono">{importTable.csvColumns}</span>
            </p>
          )}

          <label className="flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 dark:border-slate-700/80 bg-slate-50/60 dark:bg-slate-950 py-6 px-4 cursor-pointer hover:border-brand-500 transition-colors">
            <Upload className="w-5 h-5 text-slate-500 mb-1.5" />
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {importFileName || 'Select a .json or .csv file'}
            </span>
            <span className="text-xs text-slate-500 mt-0.5">Maximum file size 5 MB (up to 5,000 rows)</span>
            <input
              type="file"
              accept=".json,.csv,application/json,text/csv"
              onChange={handleTableImportFile}
              className="sr-only"
            />
          </label>

          {importErrors.length > 0 && (
            <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-200 max-h-36 overflow-y-auto space-y-1">
              <p className="font-semibold">Skipped rows ({importErrors.length}):</p>
              {importErrors.map((err, i) => (
                <p key={i} className="font-mono text-[11px]">{err}</p>
              ))}
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(resetTarget)}
        title={resetTarget === 'all' ? 'Reset All Registry Tables' : `Reset ${resetLabel}`}
        message={`Clear all records in ${resetLabel} and reset serial counters back to 0? A pre-reset safety snapshot will automatically be saved before clearing. Users, roles, settings, and activity logs will remain untouched.`}
        confirmLabel={resetTarget === 'all' ? 'Reset All Tables' : 'Reset Table'}
        danger
        busy={busy}
        onConfirm={confirmReset}
        onCancel={() => setResetTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(restoring)}
        title="Restore Database Snapshot"
        message={`Restore database to "${restoring?.filename}"? A safety snapshot of the current live database will automatically be created before restoring.`}
        confirmLabel="Restore Database"
        danger
        busy={busy}
        onConfirm={handleRestore}
        onCancel={() => setRestoring(null)}
      />

      <ConfirmDialog
        open={Boolean(uploadPayload)}
        title="Restore From Uploaded File"
        message={`Replace the live database with "${uploadPayload?.filename}"? A safety snapshot of the current state will automatically be created first.`}
        confirmLabel="Verify & Restore"
        danger
        busy={busy}
        onConfirm={confirmUploadRestore}
        onCancel={() => setUploadPayload(null)}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete Backup Snapshot"
        message={`Permanently delete snapshot "${deleting?.filename}"?`}
        confirmLabel="Delete Snapshot"
        danger
        busy={busy}
        onConfirm={handleDelete}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
};
