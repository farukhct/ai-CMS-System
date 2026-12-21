import { apiFetchBlob } from '../services/api';
import type { AutoBackupFrequency } from '../shared/types';

// Minimal File System Access API types so strict tsc passes without extra @types packages
interface FsWritableStream {
  write(data: Blob | string): Promise<void>;
  close(): Promise<void>;
}

interface FsFileHandle {
  kind: 'file';
  name: string;
  createWritable(): Promise<FsWritableStream>;
}

export interface FsDirectoryHandle {
  kind: 'directory';
  name: string;
  getFileHandle(name: string, options?: { create?: boolean }): Promise<FsFileHandle>;
  removeEntry(name: string): Promise<void>;
  values(): AsyncIterable<{ kind: 'file' | 'directory'; name: string }>;
  queryPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
  requestPermission(descriptor: { mode: 'read' | 'readwrite' }): Promise<'granted' | 'denied' | 'prompt'>;
}

export type LocalBackupMode = 'folder' | 'download';
export type LocalPermissionState = 'granted' | 'prompt' | 'denied' | 'missing';

export interface LocalAutoBackupConfig {
  enabled: boolean;
  mode: LocalBackupMode;
  frequency: AutoBackupFrequency;
  time: string; // HH:MM
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  retentionCount: number; // 1 - 100
  folderName: string;
  lastRunAt: string | null;
  lastRunStatus: 'ok' | 'error' | null;
  lastRunError: string | null;
  lastFilename: string | null;
  nextRunAt: string | null;
}

const CONFIG_STORAGE_KEY = 'cms-local-auto-backup-v1';
const IDB_NAME = 'cms-local-backup-db';
const IDB_STORE = 'handles';
const IDB_KEY = 'backupDir';
const LOCAL_FILE_PREFIX = 'cms-local-backup-';

const listeners = new Set<() => void>();
let runInFlight = false;

export const DEFAULT_LOCAL_BACKUP_CONFIG: LocalAutoBackupConfig = {
  enabled: false,
  mode: isDirectoryPickerSupported() && !isInEmbeddedFrame() ? 'folder' : 'download',
  frequency: 'daily',
  time: '17:00',
  dayOfWeek: 0,
  retentionCount: 14,
  folderName: '',
  lastRunAt: null,
  lastRunStatus: null,
  lastRunError: null,
  lastFilename: null,
  nextRunAt: null,
};

export function isDirectoryPickerSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
  );
}

export function isInEmbeddedFrame(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function subscribeLocalBackup(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notifyListeners() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener errors
    }
  });
}

export function computeNextLocalRun(
  cfg: Pick<LocalAutoBackupConfig, 'enabled' | 'frequency' | 'time' | 'dayOfWeek'>,
  from: Date = new Date(),
): string | null {
  if (!cfg.enabled) return null;
  const parts = (cfg.time || '17:00').split(':');
  const hour = Math.max(0, Math.min(23, Number(parts[0]) || 0));
  const minute = Math.max(0, Math.min(59, Number(parts[1]) || 0));

  const next = new Date(from.getTime());
  next.setSeconds(0, 0);

  if (cfg.frequency === 'hourly') {
    next.setMinutes(minute);
    if (next.getTime() <= from.getTime()) {
      next.setHours(next.getHours() + 1);
    }
    return next.toISOString();
  }

  next.setHours(hour, minute, 0, 0);

  if (cfg.frequency === 'weekly') {
    const targetDay = Math.max(0, Math.min(6, Number(cfg.dayOfWeek) || 0));
    let daysAhead = (targetDay - next.getDay() + 7) % 7;
    if (daysAhead === 0 && next.getTime() <= from.getTime()) {
      daysAhead = 7;
    }
    next.setDate(next.getDate() + daysAhead);
    return next.toISOString();
  }

  // daily
  if (next.getTime() <= from.getTime()) {
    next.setDate(next.getDate() + 1);
  }
  return next.toISOString();
}

export function loadLocalBackupConfig(): LocalAutoBackupConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_BACKUP_CONFIG };
    const parsed = JSON.parse(raw) as Partial<LocalAutoBackupConfig>;
    const freq: AutoBackupFrequency =
      parsed.frequency === 'hourly' || parsed.frequency === 'daily' || parsed.frequency === 'weekly'
        ? parsed.frequency
        : 'daily';
    const mode: LocalBackupMode = parsed.mode === 'folder' || parsed.mode === 'download'
      ? parsed.mode
      : DEFAULT_LOCAL_BACKUP_CONFIG.mode;
    const cfg: LocalAutoBackupConfig = {
      enabled: Boolean(parsed.enabled),
      mode,
      frequency: freq,
      time: typeof parsed.time === 'string' && /^\d{2}:\d{2}$/.test(parsed.time) ? parsed.time : '17:00',
      dayOfWeek: Number.isInteger(parsed.dayOfWeek) && (parsed.dayOfWeek as number) >= 0 && (parsed.dayOfWeek as number) <= 6
        ? (parsed.dayOfWeek as number)
        : 0,
      retentionCount: Math.max(1, Math.min(100, Math.floor(Number(parsed.retentionCount) || 14))),
      folderName: typeof parsed.folderName === 'string' ? parsed.folderName : '',
      lastRunAt: typeof parsed.lastRunAt === 'string' ? parsed.lastRunAt : null,
      lastRunStatus: parsed.lastRunStatus === 'ok' || parsed.lastRunStatus === 'error' ? parsed.lastRunStatus : null,
      lastRunError: typeof parsed.lastRunError === 'string' ? parsed.lastRunError : null,
      lastFilename: typeof parsed.lastFilename === 'string' ? parsed.lastFilename : null,
      nextRunAt: typeof parsed.nextRunAt === 'string' ? parsed.nextRunAt : null,
    };
    return cfg;
  } catch {
    return { ...DEFAULT_LOCAL_BACKUP_CONFIG };
  }
}

export function saveLocalBackupConfig(cfg: LocalAutoBackupConfig): LocalAutoBackupConfig {
  const sanitized: LocalAutoBackupConfig = {
    ...cfg,
    retentionCount: Math.max(1, Math.min(100, Math.floor(Number(cfg.retentionCount) || 14))),
    dayOfWeek: Math.max(0, Math.min(6, Math.floor(Number(cfg.dayOfWeek) || 0))),
  };
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // ignore storage quota errors
  }
  notifyListeners();
  return sanitized;
}

function openHandleDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open browser handle store.'));
  });
}

export async function getStoredDirectoryHandle(): Promise<FsDirectoryHandle | null> {
  try {
    const db = await openHandleDb();
    return await new Promise<FsDirectoryHandle | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as FsDirectoryHandle) || null);
      req.onerror = () => reject(req.error);
      tx.oncomplete = () => db.close();
    });
  } catch {
    return null;
  }
}

async function storeDirectoryHandle(handle: FsDirectoryHandle): Promise<void> {
  const db = await openHandleDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to store folder permission.'));
    };
  });
}

export async function clearStoredDirectoryHandle(): Promise<void> {
  try {
    const db = await openHandleDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // ignore
  }
  const current = loadLocalBackupConfig();
  saveLocalBackupConfig({ ...current, folderName: '' });
}

export async function getDirectoryPermissionState(
  handle?: FsDirectoryHandle | null,
): Promise<LocalPermissionState> {
  const target = handle === undefined ? await getStoredDirectoryHandle() : handle;
  if (!target) return 'missing';
  try {
    return await target.queryPermission({ mode: 'readwrite' });
  } catch {
    return 'prompt';
  }
}

export async function pickLocalBackupFolder(): Promise<
  | { status: 'selected'; handle: FsDirectoryHandle; folderName: string }
  | { status: 'cancelled' }
> {
  if (!isDirectoryPickerSupported()) {
    throw new Error(
      'Direct local folder selection requires Chrome, Edge, Brave, or Opera. You can switch to "Browser Downloads Folder" mode instead.',
    );
  }
  const picker = (window as unknown as {
    showDirectoryPicker: (opts?: { id?: string; mode?: 'read' | 'readwrite'; startIn?: string }) => Promise<FsDirectoryHandle>;
  }).showDirectoryPicker;

  try {
    const handle = await picker({ id: 'cms-local-backup', mode: 'readwrite' });
    await storeDirectoryHandle(handle);
    const current = loadLocalBackupConfig();
    saveLocalBackupConfig({
      ...current,
      mode: 'folder',
      folderName: handle.name,
      lastRunError: null,
    });
    return { status: 'selected', handle, folderName: handle.name };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { status: 'cancelled' };
    }
    if (err instanceof DOMException && err.name === 'SecurityError') {
      throw new Error(
        'The preview frame blocks direct local folder access. Open this app in a new browser tab to pick a local drive folder, or use "Browser Downloads Folder" mode.',
      );
    }
    throw err instanceof Error ? err : new Error('Could not open the folder picker.');
  }
}

export async function reconnectLocalBackupFolder(): Promise<LocalPermissionState> {
  const handle = await getStoredDirectoryHandle();
  if (!handle) return 'missing';
  const result = await handle.requestPermission({ mode: 'readwrite' });
  if (result === 'granted') {
    const current = loadLocalBackupConfig();
    if (current.lastRunStatus === 'error') {
      saveLocalBackupConfig({ ...current, lastRunError: null });
    } else {
      notifyListeners();
    }
  } else {
    notifyListeners();
  }
  return result;
}

function buildLocalFilename(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
  return `${LOCAL_FILE_PREFIX}${datePart}-${timePart}.json`;
}

async function pruneOldLocalFiles(handle: FsDirectoryHandle, keepCount: number): Promise<number> {
  const keep = Math.max(1, Math.min(100, Math.floor(keepCount)));
  const matchingNames: string[] = [];
  for await (const entry of handle.values()) {
    if (entry.kind === 'file' && entry.name.startsWith(LOCAL_FILE_PREFIX) && entry.name.endsWith('.json')) {
      matchingNames.push(entry.name);
    }
  }
  // ISO timestamp filenames sort chronologically ascending
  matchingNames.sort();
  if (matchingNames.length <= keep) return 0;
  const toDelete = matchingNames.slice(0, matchingNames.length - keep);
  let removed = 0;
  for (const name of toDelete) {
    try {
      await handle.removeEntry(name);
      removed += 1;
    } catch {
      // ignore individual removal failures
    }
  }
  return removed;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

export interface LocalBackupRunResult {
  filename: string;
  pruned: number;
  mode: LocalBackupMode;
  folderName?: string;
}

export async function runLocalBackupNow(
  trigger: 'manual' | 'auto' = 'manual',
): Promise<LocalBackupRunResult> {
  if (runInFlight) {
    throw new Error('A local drive backup is already running.');
  }
  runInFlight = true;
  const cfg = loadLocalBackupConfig();
  const now = new Date();

  try {
    let targetHandle: FsDirectoryHandle | null = null;
    if (cfg.mode === 'folder') {
      targetHandle = await getStoredDirectoryHandle();
      if (!targetHandle) {
        throw new Error('No local drive folder is selected yet. Click "Choose Local Folder" first.');
      }
      let perm = await targetHandle.queryPermission({ mode: 'readwrite' });
      if (perm !== 'granted' && trigger === 'manual') {
        perm = await targetHandle.requestPermission({ mode: 'readwrite' });
      }
      if (perm !== 'granted') {
        throw new Error(
          'Folder access needs to be reconnected in this browser tab. Click "Reconnect Folder" to resume saving directly to your local drive.',
        );
      }
    }

    const fallbackName = buildLocalFilename();
    const { blob, filename: serverFilename } = await apiFetchBlob(
      `/api/backups/export-live?trigger=${trigger}`,
      fallbackName,
    );
    const finalName =
      serverFilename && serverFilename.startsWith(LOCAL_FILE_PREFIX) && serverFilename.endsWith('.json')
        ? serverFilename
        : fallbackName;

    let pruned = 0;
    if (cfg.mode === 'folder' && targetHandle) {
      const fileHandle = await targetHandle.getFileHandle(finalName, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      pruned = await pruneOldLocalFiles(targetHandle, cfg.retentionCount);
    } else {
      triggerBrowserDownload(blob, finalName);
    }

    const nextRunAt = computeNextLocalRun(cfg, now);
    saveLocalBackupConfig({
      ...cfg,
      lastRunAt: now.toISOString(),
      lastRunStatus: 'ok',
      lastRunError: null,
      lastFilename: finalName,
      nextRunAt,
    });

    return {
      filename: finalName,
      pruned,
      mode: cfg.mode,
      folderName: targetHandle?.name || cfg.folderName || undefined,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Local drive backup failed.';
    const nextRunAt = cfg.enabled ? computeNextLocalRun(cfg, now) : cfg.nextRunAt;
    saveLocalBackupConfig({
      ...cfg,
      lastRunAt: now.toISOString(),
      lastRunStatus: 'error',
      lastRunError: message,
      nextRunAt,
    });
    throw err instanceof Error ? err : new Error(message);
  } finally {
    runInFlight = false;
  }
}
