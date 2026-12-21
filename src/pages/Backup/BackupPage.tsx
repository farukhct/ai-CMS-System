import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarClock,
  Clock,
  DatabaseBackup,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDrive,
  Link2,
  Play,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { apiDownload, apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTimeDMY, formatScheduleTime } from '../../shared/dates';
import type { AutoBackupConfig, AutoBackupFrequency, BackupMeta } from '../../shared/types';
import {
  clearStoredDirectoryHandle,
  computeNextLocalRun,
  getDirectoryPermissionState,
  isDirectoryPickerSupported,
  isInEmbeddedFrame,
  loadLocalBackupConfig,
  pickLocalBackupFolder,
  reconnectLocalBackupFolder,
  runLocalBackupNow,
  saveLocalBackupConfig,
  subscribeLocalBackup,
  type LocalAutoBackupConfig,
  type LocalBackupMode,
  type LocalPermissionState,
} from '../../utils/localAutoBackup';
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
    csvColumns: 'Case No, Result, Judgement Date, Draft Date, Final Date, Dispatch Date, Justice Name, Remarks',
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

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const CUSTOM_LOCATION_OPTION = '__custom__';

interface AutoBackupResponse extends AutoBackupConfig {
  displayLocation?: string;
}

const DEFAULT_AUTO_FORM = {
  enabled: false,
  frequency: 'daily' as AutoBackupFrequency,
  time: '02:00',
  dayOfWeek: 0,
  location: '',
  retentionCount: 14,
};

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

  // Auto backup state
  const [autoMeta, setAutoMeta] = useState<AutoBackupResponse | null>(null);
  const [availableLocations, setAvailableLocations] = useState<string[]>(['', 'daily', 'weekly', 'archive']);
  const [autoForm, setAutoForm] = useState(DEFAULT_AUTO_FORM);
  const [locationMode, setLocationMode] = useState<'preset' | 'custom'>('preset');
  const [customLocation, setCustomLocation] = useState('');
  const [savingAuto, setSavingAuto] = useState(false);
  const [runningAuto, setRunningAuto] = useState(false);

  // Local drive auto backup state (browser File System Access API + auto-download fallback)
  const pickerSupported = isDirectoryPickerSupported();
  const inEmbeddedFrame = isInEmbeddedFrame();
  const [localMeta, setLocalMeta] = useState<LocalAutoBackupConfig>(() => loadLocalBackupConfig());
  const [localForm, setLocalForm] = useState(() => {
    const initial = loadLocalBackupConfig();
    return {
      enabled: initial.enabled,
      mode: initial.mode,
      frequency: initial.frequency,
      time: initial.time,
      dayOfWeek: initial.dayOfWeek,
      retentionCount: initial.retentionCount,
    };
  });
  const [localPerm, setLocalPerm] = useState<LocalPermissionState>('missing');
  const [localBusy, setLocalBusy] = useState(false);

  const refreshLocalStatus = useCallback(async () => {
    const cfg = loadLocalBackupConfig();
    setLocalMeta(cfg);
    const perm = await getDirectoryPermissionState();
    setLocalPerm(perm);
  }, []);

  useEffect(() => {
    refreshLocalStatus();
    return subscribeLocalBackup(() => {
      refreshLocalStatus();
    });
  }, [refreshLocalStatus]);

  const handleChooseLocalFolder = async () => {
    setLocalBusy(true);
    try {
      const result = await pickLocalBackupFolder();
      if (result.status === 'selected') {
        setLocalForm((f) => ({ ...f, mode: 'folder' }));
        await refreshLocalStatus();
        showToast(`Local folder connected: "${result.folderName}".`, 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not select local folder.', 'error');
    } finally {
      setLocalBusy(false);
    }
  };

  const handleReconnectLocalFolder = async () => {
    setLocalBusy(true);
    try {
      const state = await reconnectLocalBackupFolder();
      await refreshLocalStatus();
      if (state === 'granted') {
        showToast('Local folder permission restored.', 'success');
      } else if (state === 'missing') {
        showToast('No saved folder found. Please choose a local folder again.', 'warning');
      } else {
        showToast('Folder access was not granted.', 'warning');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reconnect folder.', 'error');
    } finally {
      setLocalBusy(false);
    }
  };

  const handleClearLocalFolder = async () => {
    await clearStoredDirectoryHandle();
    await refreshLocalStatus();
    showToast('Local folder link removed.', 'info');
  };

  const handleSaveLocalConfig = (e: React.FormEvent) => {
    e.preventDefault();
    const current = loadLocalBackupConfig();
    const nextRunAt = computeNextLocalRun({
      enabled: localForm.enabled,
      frequency: localForm.frequency,
      time: localForm.time,
      dayOfWeek: localForm.dayOfWeek,
    });
    const updated = saveLocalBackupConfig({
      ...current,
      enabled: localForm.enabled,
      mode: localForm.mode,
      frequency: localForm.frequency,
      time: localForm.time,
      dayOfWeek: localForm.dayOfWeek,
      retentionCount: Math.max(1, Math.min(100, Number(localForm.retentionCount) || 14)),
      nextRunAt,
    });
    setLocalMeta(updated);
    if (updated.enabled && updated.mode === 'folder' && localPerm !== 'granted') {
      showToast(
        localPerm === 'missing'
          ? 'Schedule saved. Click "Choose Folder" to pick where backups save on your local drive.'
          : 'Schedule saved. Click "Reconnect Folder" to allow direct saves in this tab.',
        'warning',
      );
      return;
    }
    showToast(
      updated.enabled
        ? `Local drive auto backup scheduled (${updated.frequency}${updated.frequency === 'hourly' ? '' : ` at ${formatScheduleTime(updated.time, settings.timeFormat)}`}).`
        : 'Local drive auto backup schedule saved (currently paused).',
      'success',
    );
  };

  const handleRunLocalNow = async () => {
    setLocalBusy(true);
    try {
      const res = await runLocalBackupNow('manual');
      await refreshLocalStatus();
      showToast(
        res.mode === 'folder' && res.folderName
          ? `Saved to "${res.folderName}": ${res.filename}${res.pruned ? ` (${res.pruned} old file(s) removed)` : ''}`
          : `Downloaded to your computer: ${res.filename}`,
        'success',
      );
    } catch (err) {
      await refreshLocalStatus();
      showToast(err instanceof Error ? err.message : 'Local backup failed.', 'error');
    } finally {
      setLocalBusy(false);
    }
  };

  // Table-level import & reset state
  const [resetTarget, setResetTarget] = useState<'all' | ManagedTableSlug | null>(null);
  const [importTable, setImportTable] = useState<TableConfig | null>(null);
  const [importFormat, setImportFormat] = useState<'json' | 'csv'>('json');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [importFileName, setImportFileName] = useState('');
  const [importContent, setImportContent] = useState('');
  const [importBusy, setImportBusy] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const applyAutoConfig = useCallback((cfg: AutoBackupResponse, locs: string[]) => {
    setAutoMeta(cfg);
    setAvailableLocations(locs);
    setAutoForm({
      enabled: cfg.enabled,
      frequency: cfg.frequency,
      time: cfg.time,
      dayOfWeek: cfg.dayOfWeek,
      location: cfg.location || '',
      retentionCount: cfg.retentionCount,
    });
    if (cfg.location && !locs.includes(cfg.location)) {
      setLocationMode('custom');
      setCustomLocation(cfg.location);
    } else {
      setLocationMode('preset');
      setCustomLocation('');
    }
  }, []);

  const loadBackups = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{
        backups: BackupMeta[];
        storage: { engine: string; sizeBytes: number; backupCount: number };
        autoBackup?: AutoBackupResponse;
        locations?: string[];
        counts: { courtDairy: number; volumeBook: number; justiceSchedule: number; users: number; activityLogs: number };
      }>('/api/backups');
      setBackups(data.backups);
      setStorage(data.storage);
      setCounts(data.counts);
      if (data.autoBackup) {
        applyAutoConfig(data.autoBackup, data.locations || ['', 'daily', 'weekly', 'archive']);
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load backup history.', 'error');
    } finally {
      setLoading(false);
    }
  }, [applyAutoConfig, showToast]);

  useEffect(() => {
    loadBackups();
  }, [loadBackups]);

  const effectiveLocation = locationMode === 'custom' ? customLocation.trim() : autoForm.location;
  const previewPath = effectiveLocation ? `data/backups/${effectiveLocation}` : 'data/backups';

  const handleSaveAutoConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAuto(true);
    try {
      const res = await apiFetch<{ autoBackup: AutoBackupResponse; locations: string[] }>(
        '/api/backups/auto-config',
        {
          method: 'PUT',
          body: JSON.stringify({
            enabled: autoForm.enabled,
            frequency: autoForm.frequency,
            time: autoForm.time,
            dayOfWeek: autoForm.dayOfWeek,
            location: effectiveLocation,
            retentionCount: Math.max(1, Math.min(100, Number(autoForm.retentionCount) || 14)),
          }),
        },
      );
      applyAutoConfig(res.autoBackup, res.locations);
      showToast(
        res.autoBackup.enabled
          ? `Auto backup saved (${res.autoBackup.frequency} at ${formatScheduleTime(res.autoBackup.time, settings.timeFormat)} → ${res.autoBackup.displayLocation || 'data/backups'}).`
          : 'Auto backup schedule saved (currently paused).',
        'success',
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save auto backup schedule.', 'error');
    } finally {
      setSavingAuto(false);
    }
  };

  const handleRunAutoNow = async () => {
    setRunningAuto(true);
    try {
      const res = await apiFetch<{ meta: BackupMeta; pruned: number; autoBackup: AutoBackupResponse }>(
        '/api/backups/auto-run',
        { method: 'POST' },
      );
      showToast(
        `Auto backup created: ${res.meta.filename}${res.pruned ? ` (${res.pruned} old backup(s) pruned)` : ''}`,
        'success',
      );
      loadBackups();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Auto backup run failed.', 'error');
    } finally {
      setRunningAuto(false);
    }
  };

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

      {/* Auto Backup Schedule & Storage Location */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-200 flex items-center justify-center shrink-0 mt-0.5">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Auto Backup &amp; Schedule
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automatically save snapshots on a schedule inside your selected backup storage folder. You can also download any snapshot to your computer anytime.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {autoForm.enabled ? 'Enabled' : 'Disabled'}
            </span>
            <input
              type="checkbox"
              checked={autoForm.enabled}
              onChange={(e) => setAutoForm((f) => ({ ...f, enabled: e.target.checked }))}
              className="sr-only peer"
            />
            <span className="relative w-10 h-5.5 rounded-full bg-slate-300 dark:bg-slate-700 peer-checked:bg-brand-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4.5 after:h-4.5 after:rounded-full after:bg-white after:shadow-xs after:transition-transform peer-checked:after:translate-x-[18px]" />
          </label>
        </div>

        <form onSubmit={handleSaveAutoConfig} className="p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label htmlFor="ab-frequency" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Frequency
              </label>
              <select
                id="ab-frequency"
                value={autoForm.frequency}
                onChange={(e) => setAutoForm((f) => ({ ...f, frequency: e.target.value as AutoBackupFrequency }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              >
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="ab-time" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {autoForm.frequency === 'hourly' ? 'Minute of Hour' : 'Backup Time'}
                </label>
                {autoForm.frequency !== 'hourly' && autoForm.time && (
                  <span className="text-[11px] font-mono tabular-nums text-brand-600 dark:text-brand-300">
                    {formatScheduleTime(autoForm.time, settings.timeFormat)}
                  </span>
                )}
              </div>
              <input
                id="ab-time"
                type="time"
                required
                value={autoForm.time}
                onChange={(e) => setAutoForm((f) => ({ ...f, time: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            {autoForm.frequency === 'weekly' && (
              <div>
                <label htmlFor="ab-day" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Day of Week
                </label>
                <select
                  id="ab-day"
                  value={autoForm.dayOfWeek}
                  onChange={(e) => setAutoForm((f) => ({ ...f, dayOfWeek: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
                >
                  {WEEKDAYS.map((day, idx) => (
                    <option key={day} value={idx}>{day}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label htmlFor="ab-retention" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Keep Latest Auto Backups
              </label>
              <input
                id="ab-retention"
                type="number"
                min={1}
                max={100}
                required
                value={autoForm.retentionCount}
                onChange={(e) => setAutoForm((f) => ({ ...f, retentionCount: Number(e.target.value) }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            <div className={autoForm.frequency === 'weekly' ? 'sm:col-span-2 lg:col-span-4' : ''}>
              <label htmlFor="ab-location" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Selected Backup Location
              </label>
              <select
                id="ab-location"
                value={locationMode === 'custom' ? CUSTOM_LOCATION_OPTION : autoForm.location}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === CUSTOM_LOCATION_OPTION) {
                    setLocationMode('custom');
                    if (!customLocation) setCustomLocation(autoForm.location || 'custom-backups');
                  } else {
                    setLocationMode('preset');
                    setAutoForm((f) => ({ ...f, location: val }));
                  }
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              >
                {availableLocations.map((loc) => (
                  <option key={loc || 'default'} value={loc}>
                    {loc ? `data/backups/${loc}` : 'Default (data/backups)'}
                  </option>
                ))}
                <option value={CUSTOM_LOCATION_OPTION}>Custom folder...</option>
              </select>
            </div>
          </div>

          {locationMode === 'custom' && (
            <div className="max-w-md">
              <label htmlFor="ab-custom-loc" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Custom Subfolder Name
              </label>
              <div className="flex items-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20 overflow-hidden">
                <span className="px-3 py-2 text-xs font-mono text-slate-500 bg-slate-50 dark:bg-slate-800/60 border-r border-slate-200 dark:border-slate-700/80 whitespace-nowrap">
                  data/backups/
                </span>
                <input
                  id="ab-custom-loc"
                  type="text"
                  value={customLocation}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder="e.g. registry/2026"
                  maxLength={80}
                  className="flex-1 min-w-0 bg-transparent px-3 py-2 text-sm font-mono focus:outline-none"
                />
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                Letters, numbers, hyphens, and underscores only (up to 3 nested subfolders).
              </p>
            </div>
          )}

          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
                <span className="font-mono">{previewPath}</span>
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="tabular-nums">
                Next run:{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {autoMeta?.enabled && autoMeta.nextRunAt
                    ? formatDateTimeDMY(autoMeta.nextRunAt, settings.timeFormat)
                    : 'Not scheduled'}
                </strong>
              </span>
              {autoMeta?.lastRunAt && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="tabular-nums">
                    Last run: {formatDateTimeDMY(autoMeta.lastRunAt, settings.timeFormat)}{' '}
                    <span className={autoMeta.lastRunStatus === 'error' ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                      ({autoMeta.lastRunStatus === 'error' ? 'Failed' : 'OK'})
                    </span>
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={runningAuto}
                onClick={handleRunAutoNow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{runningAuto ? 'Running...' : 'Run Now'}</span>
              </button>
              <button
                type="submit"
                disabled={savingAuto}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingAuto ? 'Saving...' : 'Save Schedule'}</span>
              </button>
            </div>
          </div>

          {autoMeta?.lastRunStatus === 'error' && autoMeta.lastRunError && (
            <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              Last auto backup error: {autoMeta.lastRunError}
            </p>
          )}
        </form>
      </section>

      {/* Auto Backup to Local Drive */}
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-brand-50 dark:bg-brand-900/30 text-brand-600 dark:text-brand-200 flex items-center justify-center shrink-0 mt-0.5">
              <HardDrive className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Auto Backup to Local Drive
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Automatically save a copy of your database directly to a folder on your computer (or your browser Downloads folder) while this app is open.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 cursor-pointer select-none shrink-0">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              {localForm.enabled ? 'Enabled' : 'Disabled'}
            </span>
            <input
              type="checkbox"
              checked={localForm.enabled}
              onChange={(e) => setLocalForm((f) => ({ ...f, enabled: e.target.checked }))}
              className="sr-only peer"
            />
            <span className="relative w-10 h-5.5 rounded-full bg-slate-300 dark:bg-slate-700 peer-checked:bg-brand-600 transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:w-4.5 after:h-4.5 after:rounded-full after:bg-white after:shadow-xs after:transition-transform peer-checked:after:translate-x-[18px]" />
          </label>
        </div>

        <form onSubmit={handleSaveLocalConfig} className="p-5 space-y-4">
          {inEmbeddedFrame && (
            <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                Browsers block direct local-drive folder pickers inside an embedded preview frame. Open the app in a new tab to pick a folder on your drive, or use <strong>Browser Downloads Folder</strong> mode here.
              </span>
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline hover:no-underline whitespace-nowrap"
              >
                <span>Open in New Tab</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          )}

          {!pickerSupported && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/50 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
              Your current browser does not support direct local folder saving (available in Chrome, Edge, Brave, and Opera). Switch to <strong>Browser Downloads Folder</strong> mode to automatically save backups on your computer.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="lb-mode" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Save Method
              </label>
              <select
                id="lb-mode"
                value={localForm.mode}
                onChange={(e) => setLocalForm((f) => ({ ...f, mode: e.target.value as LocalBackupMode }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              >
                <option value="folder" disabled={!pickerSupported}>
                  Local Drive Folder (direct save{!pickerSupported ? ' — Chromium only' : ''})
                </option>
                <option value="download">
                  Browser Downloads Folder (automatic download)
                </option>
              </select>
            </div>

            <div>
              <label htmlFor="lb-frequency" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Frequency
              </label>
              <select
                id="lb-frequency"
                value={localForm.frequency}
                onChange={(e) => setLocalForm((f) => ({ ...f, frequency: e.target.value as AutoBackupFrequency }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
              >
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
                <option value="weekly">Weekly</option>
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="lb-time" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {localForm.frequency === 'hourly' ? 'Minute of Hour' : 'Backup Time'}
                </label>
                {localForm.frequency !== 'hourly' && localForm.time && (
                  <span className="text-[11px] font-mono tabular-nums text-brand-600 dark:text-brand-300">
                    {formatScheduleTime(localForm.time, settings.timeFormat)}
                  </span>
                )}
              </div>
              <input
                id="lb-time"
                type="time"
                required
                value={localForm.time}
                onChange={(e) => setLocalForm((f) => ({ ...f, time: e.target.value }))}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>

            {localForm.frequency === 'weekly' && (
              <div>
                <label htmlFor="lb-day" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Day of Week
                </label>
                <select
                  id="lb-day"
                  value={localForm.dayOfWeek}
                  onChange={(e) => setLocalForm((f) => ({ ...f, dayOfWeek: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
                >
                  {WEEKDAYS.map((day, idx) => (
                    <option key={day} value={idx}>{day}</option>
                  ))}
                </select>
              </div>
            )}

            {localForm.mode === 'folder' && (
              <div>
                <label htmlFor="lb-retention" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Keep Latest Files
                </label>
                <input
                  id="lb-retention"
                  type="number"
                  min={1}
                  max={100}
                  required
                  value={localForm.retentionCount}
                  onChange={(e) => setLocalForm((f) => ({ ...f, retentionCount: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono tabular-nums"
                />
              </div>
            )}

            {localForm.mode === 'folder' && (
              <div className={localForm.frequency === 'weekly' ? 'sm:col-span-2' : 'sm:col-span-2 lg:col-span-3'}>
                <span className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Selected Local Drive Folder
                </span>
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-slate-50/70 dark:bg-[#0b1120] px-3 py-2">
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <FolderOpen className="w-4 h-4 text-slate-400 shrink-0" />
                    {localMeta.folderName ? (
                      <span className="font-mono font-medium text-slate-800 dark:text-slate-100 truncate">
                        {localMeta.folderName}
                      </span>
                    ) : (
                      <span className="text-slate-500 dark:text-slate-400">No folder selected yet</span>
                    )}
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        localPerm === 'granted'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : localPerm === 'prompt'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {localPerm === 'granted'
                        ? '· Connected'
                        : localPerm === 'prompt'
                        ? '· Needs reconnect'
                        : localPerm === 'denied'
                        ? '· Permission denied'
                        : ''}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {localPerm === 'prompt' && localMeta.folderName && (
                      <button
                        type="button"
                        disabled={localBusy}
                        onClick={handleReconnectLocalFolder}
                        className="inline-flex items-center gap-1 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/50 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 cursor-pointer disabled:opacity-50"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        <span>Reconnect</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={localBusy || !pickerSupported}
                      onClick={handleChooseLocalFolder}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-50"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>{localMeta.folderName ? 'Change Folder' : 'Choose Folder'}</span>
                    </button>
                    {localMeta.folderName && (
                      <button
                        type="button"
                        disabled={localBusy}
                        onClick={handleClearLocalFolder}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:text-red-700 hover:bg-red-50 dark:hover:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                        title="Remove saved folder"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <span className="tabular-nums">
                Next run:{' '}
                <strong className="font-semibold text-slate-900 dark:text-white">
                  {localMeta.enabled && localMeta.nextRunAt
                    ? formatDateTimeDMY(localMeta.nextRunAt, settings.timeFormat)
                    : 'Not scheduled'}
                </strong>
              </span>
              {localMeta.lastRunAt && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="tabular-nums">
                    Last run: {formatDateTimeDMY(localMeta.lastRunAt, settings.timeFormat)}{' '}
                    <span
                      className={
                        localMeta.lastRunStatus === 'error'
                          ? 'text-red-600 dark:text-red-400 font-semibold'
                          : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                      }
                    >
                      ({localMeta.lastRunStatus === 'error' ? 'Failed' : 'OK'})
                    </span>
                  </span>
                </>
              )}
              {localMeta.lastFilename && localMeta.lastRunStatus === 'ok' && (
                <>
                  <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[260px]">
                    {localMeta.lastFilename}
                  </span>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={localBusy}
                onClick={handleRunLocalNow}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] hover:bg-slate-50 dark:hover:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{localBusy ? 'Saving...' : 'Save to Local Drive Now'}</span>
              </button>
              <button
                type="submit"
                disabled={localBusy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-4 py-2 text-xs font-semibold disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save Local Schedule</span>
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Note: After reopening the browser in a new session, Chrome/Edge may ask you to click <strong>Reconnect</strong> once before allowing automatic writes to your local folder again. Backups run automatically whenever an authorized user has the app open.
          </p>

          {localMeta.lastRunStatus === 'error' && localMeta.lastRunError && (
            <p className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg px-3 py-2">
              Last local backup error: {localMeta.lastRunError}
            </p>
          )}
        </form>
      </section>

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
                  <th className="px-4 py-3 font-semibold">Location</th>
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
                    <td className="px-4 py-3 font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {b.location ? `data/backups/${b.location}` : 'data/backups'}
                    </td>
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
