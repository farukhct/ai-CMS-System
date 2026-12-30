import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ActivityLogRecord,
  AppSettings,
  AutoBackupConfig,
  BackupMeta,
  CourtDairyRecord,
  JusticeScheduleRecord,
  PermissionName,
  RoleName,
  RoleRecord,
  UserPublic,
  VolumeBookRecord,
} from '../src/shared/types.ts';
import { hashPassword, safeFilename } from './security.ts';

export interface StoredUser {
  id: number;
  fullName: string;
  username: string;
  email: string;
  passwordHash: string;
  roleId: number;
  isActive: boolean;
  lastLogin: string | null;
  resetCodeHash?: string | null;
  resetCodeExpiresAt?: string | null;
  passwordChangedAt?: number;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseState {
  version: number;
  sequences: {
    user: number;
    role: number;
    courtDairy: number;
    volumeBook: number;
    justiceSchedule: number;
    activityLog: number;
    serialCourtDairy: number;
    serialVolumeBook: number;
    serialJusticeSchedule: number;
  };
  settings: AppSettings;
  autoBackup: AutoBackupConfig;
  roles: RoleRecord[];
  users: StoredUser[];
  courtDairy: CourtDairyRecord[];
  volumeBook: VolumeBookRecord[];
  justiceSchedule: JusticeScheduleRecord[];
  activityLogs: ActivityLogRecord[];
}

export const ALL_PERMISSIONS: PermissionName[] = [
  'dashboard.view',
  'court_dairy.view',
  'court_dairy.create',
  'court_dairy.edit',
  'court_dairy.delete',
  'volume_book.view',
  'volume_book.create',
  'volume_book.edit',
  'volume_book.delete',
  'justice_schedule.view',
  'justice_schedule.create',
  'justice_schedule.edit',
  'justice_schedule.delete',
  'reports.view',
  'reports.export',
  'users.manage',
  'logs.view',
  'settings.manage',
  'backup.manage',
];

function createDefaultRoles(): RoleRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 1,
      roleName: 'Super Admin',
      description: 'Full unrestricted system administration, records, users, audit logs, settings, and backups.',
      permissions: [...ALL_PERMISSIONS],
      createdAt: now,
    },
    {
      id: 2,
      roleName: 'Administrator',
      description: 'Manage court records, generate reports, view logs, and administer staff accounts.',
      permissions: [
        'dashboard.view',
        'court_dairy.view',
        'court_dairy.create',
        'court_dairy.edit',
        'court_dairy.delete',
        'volume_book.view',
        'volume_book.create',
        'volume_book.edit',
        'volume_book.delete',
        'justice_schedule.view',
        'justice_schedule.create',
        'justice_schedule.edit',
        'justice_schedule.delete',
        'reports.view',
        'reports.export',
        'users.manage',
        'logs.view',
      ],
      createdAt: now,
    },
    {
      id: 3,
      roleName: 'Editor',
      description: 'Create, view, and update records across CourtDairy, VolumnBook, and JusticeSchedule.',
      permissions: [
        'dashboard.view',
        'court_dairy.view',
        'court_dairy.create',
        'court_dairy.edit',
        'volume_book.view',
        'volume_book.create',
        'volume_book.edit',
        'justice_schedule.view',
        'justice_schedule.create',
        'justice_schedule.edit',
        'reports.view',
        'reports.export',
      ],
      createdAt: now,
    },
    {
      id: 4,
      roleName: 'Viewer',
      description: 'Read-only access to dashboard statistics, court registries, and printable reports.',
      permissions: [
        'dashboard.view',
        'court_dairy.view',
        'volume_book.view',
        'justice_schedule.view',
        'reports.view',
      ],
      createdAt: now,
    },
  ];
}

function createInitialState(): DatabaseState {
  return {
    version: 1,
    sequences: {
      user: 0,
      role: 4,
      courtDairy: 0,
      volumeBook: 0,
      justiceSchedule: 0,
      activityLog: 0,
      serialCourtDairy: 0,
      serialVolumeBook: 0,
      serialJusticeSchedule: 0,
    },
    settings: {
      courtName: 'Supreme Court Registry Office',
      divisionName: 'Court Administration Division',
      address: 'High Court Complex, Dhaka',
      timeFormat: '12h',
      dateFormat: 'DD-MM-YYYY',
      sessionTimeoutHours: 12,
      serialPrefixCourtDairy: 'CD',
      serialPrefixVolumeBook: 'VB',
      serialPrefixJusticeSchedule: 'JS',
      enforceVolumeDateSequence: false,
      printPaperSize: 'A4',
      printOrientation: 'auto',
      printMarginMm: 12,
      printFontSizePt: 10,
      printHeaderStyle: 'official',
      printHeaderColor: 'navy',
      printShowHeader: true,
      printHeaderTitle: '',
      printHeaderSubtitle: '',
      printHeaderNote: '',
      printHeaderAlign: 'center',
      printHeaderTitleSizePt: 16,
      printHeaderUppercase: false,
      printHeaderBorderStyle: 'solid',
      printHeaderBorderWidthPx: 2,
      printHeaderBgColor: '',
      printHeaderTextColor: '',
      printHeaderPaddingMm: 4,
      printHeaderShowLogo: false,
      printHeaderShowDocTitle: true,
      printHeaderShowMeta: true,
      printShowAddress: true,
      printShowTimestamp: true,
      printShowSignatures: true,
      printShowRowStriping: true,
      printSignatureLeft: 'Prepared By',
      printSignatureRight: 'Verified / Registrar',
      printShowFooter: true,
      printFooterText: '',
      printFooterLeft: '',
      printFooterCenter: '',
      printFooterRight: '',
      printFooterAlign: 'split',
      printFooterFontSizePt: 8,
      printFooterBorderStyle: 'solid',
      printFooterBorderWidthPx: 1,
      printFooterBgColor: '',
      printFooterTextColor: '',
      printFooterPaddingMm: 2,
      printFooterShowPageNumber: true,
      printFooterRepeatOnPages: false,
    },
    autoBackup: {
      enabled: false,
      frequency: 'daily',
      time: '02:00',
      dayOfWeek: 0,
      location: '',
      retentionCount: 14,
      lastRunAt: null,
      lastRunFile: null,
      lastRunStatus: null,
      lastRunError: null,
      nextRunAt: null,
    },
    roles: createDefaultRoles(),
    users: [],
    courtDairy: [],
    volumeBook: [],
    justiceSchedule: [],
    activityLogs: [],
  };
}

const DATA_DIR = path.resolve(process.env.CMS_DATA_DIR?.trim() || path.join(process.cwd(), 'data'));
const DB_FILE = path.join(DATA_DIR, 'cms-db.json');
const BACKUPS_DIR = path.join(DATA_DIR, 'backups');

function ensureDirs(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDirs();
  const tmpPath = `${filePath}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);
}

let cachedState: DatabaseState | null = null;
let writeChain: Promise<void> = Promise.resolve();

function loadStateSync(): DatabaseState {
  ensureDirs();
  if (cachedState) return cachedState;

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<DatabaseState>;
      const base = createInitialState();
      cachedState = {
        version: parsed.version ?? 1,
        sequences: { ...base.sequences, ...(parsed.sequences ?? {}) },
        settings: { ...base.settings, ...(parsed.settings ?? {}) },
        autoBackup: { ...base.autoBackup, ...(parsed.autoBackup ?? {}) },
        roles: Array.isArray(parsed.roles) && parsed.roles.length > 0 ? parsed.roles : base.roles,
        users: Array.isArray(parsed.users) ? parsed.users : [],
        courtDairy: Array.isArray(parsed.courtDairy) ? parsed.courtDairy : [],
        volumeBook: Array.isArray(parsed.volumeBook) ? parsed.volumeBook : [],
        justiceSchedule: Array.isArray(parsed.justiceSchedule) ? parsed.justiceSchedule : [],
        activityLogs: Array.isArray(parsed.activityLogs) ? parsed.activityLogs : [],
      };
    } catch (err) {
      console.error('Failed to read existing database file, backing up and reinitializing:', err);
      const corruptBackup = path.join(BACKUPS_DIR, `corrupt-${Date.now()}.json`);
      fs.copyFileSync(DB_FILE, corruptBackup);
      cachedState = createInitialState();
      atomicWriteJson(DB_FILE, cachedState);
    }
  } else {
    cachedState = createInitialState();
    atomicWriteJson(DB_FILE, cachedState);
  }

  // Optional env-configured Super Admin bootstrap if explicitly provided in .env
  const envPass = process.env.CMS_ADMIN_PASSWORD?.trim();
  if (envPass && envPass.length >= 8 && cachedState.users.length === 0) {
    const now = new Date().toISOString();
    const envEmail = (process.env.CMS_ADMIN_EMAIL?.trim() || 'admin@cms-system.local').toLowerCase();
    const envUsername = (process.env.CMS_ADMIN_USERNAME?.trim() || 'admin').toLowerCase();
    cachedState.sequences.user += 1;
    cachedState.users.push({
      id: cachedState.sequences.user,
      fullName: 'System Administrator',
      username: envUsername,
      email: envEmail,
      passwordHash: hashPassword(envPass),
      roleId: 1,
      isActive: true,
      lastLogin: null,
      createdAt: now,
      updatedAt: now,
    });
    atomicWriteJson(DB_FILE, cachedState);
  }

  return cachedState;
}

export function getStateSnapshot(): DatabaseState {
  return loadStateSync();
}

export async function runTransaction<T>(fn: (state: DatabaseState) => T | Promise<T>): Promise<T> {
  let result!: T;
  let capturedError: unknown;
  let hasError = false;

  const next = writeChain.then(async () => {
    const state = loadStateSync();
    const backupClone = JSON.stringify(state);
    try {
      result = await fn(state);
      atomicWriteJson(DB_FILE, state);
    } catch (err) {
      cachedState = JSON.parse(backupClone) as DatabaseState;
      capturedError = err;
      hasError = true;
    }
  });

  writeChain = next.catch(() => {});
  await next;

  if (hasError) throw capturedError;
  return result;
}

export function formatSerial(prefix: string, sequence: number, year?: string): string {
  const yr = year && /^\d{4}/.test(year) ? year.slice(0, 4) : String(new Date().getFullYear());
  const cleanPrefix = (prefix || 'REC').trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || 'REC';
  return `${cleanPrefix}-${yr}-${String(sequence).padStart(4, '0')}`;
}

export function toPublicUser(user: StoredUser, roles: RoleRecord[]): UserPublic {
  const fallbackRole: RoleRecord =
    roles.find((r) => r.roleName === 'Viewer') || {
      id: 0,
      roleName: 'Viewer',
      description: 'Fallback read-only role',
      permissions: [],
      createdAt: user.createdAt,
    };
  const role = roles.find((r) => r.id === user.roleId) || fallbackRole;
  return {
    id: user.id,
    fullName: user.fullName,
    username: user.username,
    email: user.email,
    roleId: role.id,
    roleName: role.roleName as RoleName,
    permissions: [...role.permissions],
    isActive: user.isActive,
    lastLogin: user.lastLogin,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export function addActivityLog(
  state: DatabaseState,
  entry: {
    userId: number | null;
    userName: string;
    action: string;
    moduleName: string;
    recordId: string;
    description: string;
    ipAddress: string;
  },
): ActivityLogRecord {
  state.sequences.activityLog += 1;
  const log: ActivityLogRecord = {
    id: state.sequences.activityLog,
    userId: entry.userId,
    userName: entry.userName,
    action: entry.action,
    moduleName: entry.moduleName,
    recordId: entry.recordId,
    description: entry.description,
    ipAddress: entry.ipAddress,
    createdAt: new Date().toISOString(),
  };
  state.activityLogs.unshift(log);
  // Keep latest 5000 audit entries bounded so file size stays fast
  if (state.activityLogs.length > 5000) {
    state.activityLogs.length = 5000;
  }
  return log;
}

export function getUserNameMap(state: DatabaseState): Map<number, string> {
  const map = new Map<number, string>();
  for (const u of state.users) {
    map.set(u.id, u.fullName);
  }
  return map;
}

export function getStorageInfo() {
  ensureDirs();
  const exists = fs.existsSync(DB_FILE);
  const sizeBytes = exists ? fs.statSync(DB_FILE).size : 0;
  return {
    engine: 'Persistent Server Store (Transactional JSON)',
    sizeBytes,
    backupCount: listBackups().length,
  };
}

const BACKUP_SUBDIR_PREFIX = 'b64_';
const BACKUP_SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{0,30}$/;

export function sanitizeBackupLocation(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (trimmed.includes('\0') || trimmed.includes('..') || trimmed.includes('\\') || trimmed.startsWith('/') || trimmed.includes(':')) {
    throw Object.assign(new Error('Invalid backup location folder.'), { status: 400 });
  }
  const segments = trimmed.split('/').filter(Boolean);
  if (segments.length > 3) {
    throw Object.assign(new Error('Backup location may have at most 3 subfolder levels.'), { status: 400 });
  }
  for (const seg of segments) {
    if (!BACKUP_SEGMENT_RE.test(seg)) {
      throw Object.assign(
        new Error('Folder names may only contain letters, numbers, hyphens, and underscores.'),
        { status: 400 },
      );
    }
  }
  return segments.join('/');
}

export function formatDisplayBackupLocation(location?: string): string {
  const safe = sanitizeBackupLocation(location);
  return safe ? `data/backups/${safe}` : 'data/backups';
}

export function resolveBackupDir(location = '', ensure = false): { dir: string; location: string; displayPath: string } {
  ensureDirs();
  const safeLoc = sanitizeBackupLocation(location);
  const resolved = safeLoc ? path.resolve(BACKUPS_DIR, ...safeLoc.split('/')) : BACKUPS_DIR;
  if (resolved !== BACKUPS_DIR && !resolved.startsWith(BACKUPS_DIR + path.sep)) {
    throw Object.assign(new Error('Backup location is outside the allowed storage folder.'), { status: 400 });
  }
  if (ensure) {
    fs.mkdirSync(resolved, { recursive: true });
  }
  return {
    dir: resolved,
    location: safeLoc,
    displayPath: safeLoc ? `data/backups/${safeLoc}` : 'data/backups',
  };
}

function encodeBackupId(relPath: string): string {
  const normalized = relPath.split(path.sep).join('/');
  if (!normalized.includes('/')) {
    return normalized;
  }
  return `${BACKUP_SUBDIR_PREFIX}${Buffer.from(normalized, 'utf8').toString('base64url')}`;
}

export function resolveBackupPath(backupId: string): string {
  ensureDirs();
  let relPath: string;
  if (backupId.startsWith(BACKUP_SUBDIR_PREFIX)) {
    try {
      relPath = Buffer.from(backupId.slice(BACKUP_SUBDIR_PREFIX.length), 'base64url').toString('utf8');
    } catch {
      throw Object.assign(new Error('Invalid backup identifier'), { status: 400 });
    }
    if (!relPath || relPath.includes('\0') || relPath.includes('..') || relPath.includes('\\') || relPath.startsWith('/')) {
      throw Object.assign(new Error('Invalid backup path'), { status: 400 });
    }
    const parts = relPath.split('/').filter(Boolean);
    if (parts.length < 1 || parts.length > 4) {
      throw Object.assign(new Error('Invalid backup path'), { status: 400 });
    }
    const dirParts = parts.slice(0, -1);
    const filePart = safeFilename(parts[parts.length - 1]);
    if (!filePart.endsWith('.json') || !dirParts.every((p) => BACKUP_SEGMENT_RE.test(p))) {
      throw Object.assign(new Error('Invalid backup path'), { status: 400 });
    }
    const resolved = path.resolve(BACKUPS_DIR, ...dirParts, filePart);
    if (!resolved.startsWith(BACKUPS_DIR + path.sep)) {
      throw Object.assign(new Error('Invalid backup path'), { status: 400 });
    }
    if (fs.existsSync(resolved) && fs.lstatSync(resolved).isSymbolicLink()) {
      throw Object.assign(new Error('Invalid backup file'), { status: 400 });
    }
    return resolved;
  }

  const clean = safeFilename(path.basename(backupId));
  if (!clean.endsWith('.json')) {
    throw Object.assign(new Error('Invalid backup identifier'), { status: 400 });
  }
  const resolved = path.resolve(BACKUPS_DIR, clean);
  if (!resolved.startsWith(BACKUPS_DIR + path.sep)) {
    throw Object.assign(new Error('Invalid backup path'), { status: 400 });
  }
  if (fs.existsSync(resolved) && fs.lstatSync(resolved).isSymbolicLink()) {
    throw Object.assign(new Error('Invalid backup file'), { status: 400 });
  }
  return resolved;
}

export function computeNextAutoBackupRun(
  config: Pick<AutoBackupConfig, 'enabled' | 'frequency' | 'time' | 'dayOfWeek'>,
  from: Date = new Date(),
): string | null {
  if (!config.enabled) return null;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(config.time || '02:00');
  const hour = match ? Number(match[1]) : 2;
  const minute = match ? Number(match[2]) : 0;

  if (config.frequency === 'hourly') {
    const next = new Date(from.getTime());
    next.setSeconds(0, 0);
    next.setMinutes(minute);
    if (next.getTime() <= from.getTime()) {
      next.setHours(next.getHours() + 1);
    }
    return next.toISOString();
  }

  if (config.frequency === 'daily') {
    const next = new Date(from.getTime());
    next.setSeconds(0, 0);
    next.setHours(hour, minute, 0, 0);
    if (next.getTime() <= from.getTime()) {
      next.setDate(next.getDate() + 1);
    }
    return next.toISOString();
  }

  // weekly
  const targetDay = Math.max(0, Math.min(6, Number(config.dayOfWeek) || 0));
  const next = new Date(from.getTime());
  next.setSeconds(0, 0);
  next.setHours(hour, minute, 0, 0);
  let diff = (targetDay - next.getDay() + 7) % 7;
  if (diff === 0 && next.getTime() <= from.getTime()) {
    diff = 7;
  }
  next.setDate(next.getDate() + diff);
  return next.toISOString();
}

export function buildBackupEnvelope(createdBy: string, location = '') {
  const state = loadStateSync();
  const safeLoc = location ? sanitizeBackupLocation(location) : '';
  const createdAt = new Date().toISOString();
  const envelope = {
    meta: {
      app: 'CMS-System',
      version: state.version,
      createdAt,
      createdBy,
      location: safeLoc,
      counts: {
        courtDairy: state.courtDairy.length,
        volumeBook: state.volumeBook.length,
        justiceSchedule: state.justiceSchedule.length,
        users: state.users.length,
        activityLogs: state.activityLogs.length,
      },
    },
    data: state,
  };
  return envelope;
}

export function createBackupSnapshot(createdBy: string, label = 'manual', location = ''): BackupMeta {
  const { dir, location: safeLoc } = resolveBackupDir(location, true);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeLabel = safeFilename(label.toLowerCase()).slice(0, 24) || 'manual';
  const filename = `cms-backup-${safeLabel}-${stamp}.json`;
  const filePath = path.resolve(dir, filename);
  if (!filePath.startsWith(BACKUPS_DIR + path.sep)) {
    throw Object.assign(new Error('Invalid backup path'), { status: 400 });
  }

  const envelope = buildBackupEnvelope(createdBy, safeLoc);
  atomicWriteJson(filePath, envelope);
  const stat = fs.statSync(filePath);
  const relPath = safeLoc ? `${safeLoc}/${filename}` : filename;
  return {
    id: encodeBackupId(relPath),
    filename,
    location: safeLoc,
    createdAt: envelope.meta.createdAt,
    createdBy,
    sizeBytes: stat.size,
    counts: envelope.meta.counts,
  };
}

export function pruneAutoBackups(location: string, retentionCount: number): number {
  const keep = Math.max(1, Math.min(100, Math.floor(retentionCount)));
  const { dir } = resolveBackupDir(location, false);
  if (!fs.existsSync(dir)) return 0;

  const autoFiles = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith('cms-backup-auto-') && f.endsWith('.json'))
    .map((f) => {
      const full = path.resolve(dir, f);
      return { full, mtime: fs.statSync(full).mtimeMs };
    })
    .filter((item) => item.full.startsWith(BACKUPS_DIR + path.sep) && !fs.lstatSync(item.full).isSymbolicLink())
    .sort((a, b) => b.mtime - a.mtime);

  let removed = 0;
  for (const extra of autoFiles.slice(keep)) {
    try {
      fs.unlinkSync(extra.full);
      removed += 1;
    } catch {
      // ignore individual unlink error
    }
  }
  return removed;
}

export function listBackupLocations(): string[] {
  ensureDirs();
  const found = new Set<string>(['', 'daily', 'weekly', 'archive']);
  const walk = (dir: string, rel: string, depth: number) => {
    if (depth > 3) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (!BACKUP_SEGMENT_RE.test(entry.name)) continue;
      const nextRel = rel ? `${rel}/${entry.name}` : entry.name;
      found.add(nextRel);
      walk(path.join(dir, entry.name), nextRel, depth + 1);
    }
  };
  walk(BACKUPS_DIR, '', 1);
  const current = cachedState?.autoBackup?.location;
  if (current) {
    try {
      found.add(sanitizeBackupLocation(current));
    } catch {
      // ignore invalid
    }
  }
  return Array.from(found).sort((a, b) => a.localeCompare(b));
}

export function listBackups(): BackupMeta[] {
  ensureDirs();
  const items: BackupMeta[] = [];

  const scan = (dir: string, relDir: string, depth: number) => {
    if (depth > 3) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.resolve(dir, entry.name);
      if (!fullPath.startsWith(BACKUPS_DIR + path.sep)) continue;

      if (entry.isDirectory()) {
        if (BACKUP_SEGMENT_RE.test(entry.name)) {
          const nextRel = relDir ? `${relDir}/${entry.name}` : entry.name;
          scan(fullPath, nextRel, depth + 1);
        }
        continue;
      }

      if (!entry.isFile() || !entry.name.endsWith('.json') || !entry.name.startsWith('cms-backup-')) {
        continue;
      }

      try {
        const stat = fs.statSync(fullPath);
        const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
        const meta = parsed?.meta;
        const relPath = relDir ? `${relDir}/${entry.name}` : entry.name;
        items.push({
          id: encodeBackupId(relPath),
          filename: entry.name,
          location: relDir,
          createdAt: meta?.createdAt || stat.mtime.toISOString(),
          createdBy: meta?.createdBy || 'System',
          sizeBytes: stat.size,
          counts: meta?.counts || {
            courtDairy: parsed?.data?.courtDairy?.length ?? 0,
            volumeBook: parsed?.data?.volumeBook?.length ?? 0,
            justiceSchedule: parsed?.data?.justiceSchedule?.length ?? 0,
            users: parsed?.data?.users?.length ?? 0,
            activityLogs: parsed?.data?.activityLogs?.length ?? 0,
          },
        });
      } catch {
        // Skip unreadable file
      }
    }
  };

  scan(BACKUPS_DIR, '', 0);
  return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function validateBackupPayload(payload: unknown): DatabaseState {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Backup file must be a valid JSON object.');
  }
  const maybeEnvelope = payload as { data?: unknown };
  const candidate = (maybeEnvelope.data && typeof maybeEnvelope.data === 'object'
    ? maybeEnvelope.data
    : payload) as Partial<DatabaseState>;

  if (
    !Array.isArray(candidate.courtDairy) ||
    !Array.isArray(candidate.volumeBook) ||
    !Array.isArray(candidate.justiceSchedule) ||
    !Array.isArray(candidate.users) ||
    !Array.isArray(candidate.roles)
  ) {
    throw new Error('Backup file is missing required CMS-System tables (users, roles, courtDairy, volumeBook, justiceSchedule).');
  }

  if (candidate.users.length === 0) {
    throw new Error('Backup file must include at least one user account.');
  }

  for (const role of candidate.roles) {
    if (
      !role ||
      typeof role !== 'object' ||
      typeof (role as RoleRecord).id !== 'number' ||
      !Number.isFinite((role as RoleRecord).id) ||
      typeof (role as RoleRecord).roleName !== 'string' ||
      !Array.isArray((role as RoleRecord).permissions)
    ) {
      throw new Error('Backup file contains an invalid role record.');
    }
  }

  for (const user of candidate.users) {
    if (
      !user ||
      typeof user !== 'object' ||
      typeof (user as StoredUser).id !== 'number' ||
      !Number.isFinite((user as StoredUser).id) ||
      typeof (user as StoredUser).username !== 'string' ||
      !(user as StoredUser).username.trim() ||
      typeof (user as StoredUser).email !== 'string' ||
      typeof (user as StoredUser).passwordHash !== 'string' ||
      !(user as StoredUser).passwordHash.startsWith('scrypt$') ||
      typeof (user as StoredUser).roleId !== 'number'
    ) {
      throw new Error('Backup file contains an invalid user record.');
    }
  }

  const hasActiveSuperAdmin = (candidate.users as StoredUser[]).some(
    (u) => u.roleId === 1 && u.isActive !== false,
  );
  if (!hasActiveSuperAdmin) {
    throw new Error('Backup file must include at least one active Super Admin account.');
  }

  const maxId = (items: unknown[]): number =>
    items.reduce<number>((max, item) => {
      const id = item && typeof item === 'object' ? (item as { id?: unknown }).id : undefined;
      return typeof id === 'number' && Number.isFinite(id) && id > max ? Math.floor(id) : max;
    }, 0);

  const safeSeq = (val: unknown, fallback: number, min: number): number => {
    const num = typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : fallback;
    return Math.max(num, min);
  };

  const base = createInitialState();
  const rawSeq = (candidate.sequences && typeof candidate.sequences === 'object'
    ? candidate.sequences
    : {}) as Partial<DatabaseState['sequences']>;
  const logs = Array.isArray(candidate.activityLogs) ? (candidate.activityLogs as ActivityLogRecord[]) : [];

  return {
    version: typeof candidate.version === 'number' ? candidate.version : 1,
    sequences: {
      user: safeSeq(rawSeq.user, base.sequences.user, maxId(candidate.users)),
      role: safeSeq(rawSeq.role, base.sequences.role, maxId(candidate.roles)),
      courtDairy: safeSeq(rawSeq.courtDairy, base.sequences.courtDairy, maxId(candidate.courtDairy)),
      volumeBook: safeSeq(rawSeq.volumeBook, base.sequences.volumeBook, maxId(candidate.volumeBook)),
      justiceSchedule: safeSeq(rawSeq.justiceSchedule, base.sequences.justiceSchedule, maxId(candidate.justiceSchedule)),
      activityLog: safeSeq(rawSeq.activityLog, base.sequences.activityLog, maxId(logs)),
      serialCourtDairy: safeSeq(rawSeq.serialCourtDairy, base.sequences.serialCourtDairy, candidate.courtDairy.length),
      serialVolumeBook: safeSeq(rawSeq.serialVolumeBook, base.sequences.serialVolumeBook, candidate.volumeBook.length),
      serialJusticeSchedule: safeSeq(rawSeq.serialJusticeSchedule, base.sequences.serialJusticeSchedule, candidate.justiceSchedule.length),
    },
    settings: { ...base.settings, ...(candidate.settings ?? {}) },
    autoBackup: { ...base.autoBackup, ...(candidate.autoBackup ?? {}) },
    roles: candidate.roles as RoleRecord[],
    users: candidate.users as StoredUser[],
    courtDairy: candidate.courtDairy as CourtDairyRecord[],
    volumeBook: candidate.volumeBook as VolumeBookRecord[],
    justiceSchedule: candidate.justiceSchedule as JusticeScheduleRecord[],
    activityLogs: logs,
  };
}

export async function restoreFromState(newState: DatabaseState, actorName: string, ipAddress: string): Promise<void> {
  // Always take a safety snapshot prior to restore
  createBackupSnapshot(actorName, 'pre-restore');
  await runTransaction((state) => {
    state.version = newState.version;
    state.sequences = { ...newState.sequences };
    state.settings = { ...newState.settings };
    // Preserve active auto-backup schedule config if restoring an older snapshot without it
    if (newState.autoBackup) {
      state.autoBackup = { ...newState.autoBackup };
    }
    state.roles = [...newState.roles];
    state.users = [...newState.users];
    state.courtDairy = [...newState.courtDairy];
    state.volumeBook = [...newState.volumeBook];
    state.justiceSchedule = [...newState.justiceSchedule];
    state.activityLogs = [...newState.activityLogs];
    addActivityLog(state, {
      userId: null,
      userName: actorName,
      action: 'RESTORE',
      moduleName: 'Database Backup',
      recordId: 'system',
      description: `Database restored (${newState.courtDairy.length} CourtDairy, ${newState.volumeBook.length} VolumnBook, ${newState.justiceSchedule.length} JusticeSchedule).`,
      ipAddress,
    });
  });
}

export function deleteBackupFile(backupId: string): void {
  const fullPath = resolveBackupPath(backupId);
  if (!fs.existsSync(fullPath)) {
    throw new Error('Backup file not found.');
  }
  fs.unlinkSync(fullPath);
}
