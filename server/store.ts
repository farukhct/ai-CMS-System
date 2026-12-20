import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  ActivityLogRecord,
  AppSettings,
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

export function resolveBackupPath(backupId: string): string {
  const clean = safeFilename(path.basename(backupId));
  if (!clean.endsWith('.json')) {
    throw new Error('Invalid backup identifier');
  }
  const resolved = path.resolve(BACKUPS_DIR, clean);
  if (!resolved.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Invalid backup path');
  }
  return resolved;
}

export function createBackupSnapshot(createdBy: string, label = 'manual'): BackupMeta {
  ensureDirs();
  const state = loadStateSync();
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeLabel = safeFilename(label.toLowerCase()).slice(0, 24) || 'manual';
  const filename = `cms-backup-${safeLabel}-${stamp}.json`;
  const filePath = resolveBackupPath(filename);

  const envelope = {
    meta: {
      app: 'CMS-System',
      version: state.version,
      createdAt: new Date().toISOString(),
      createdBy,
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

  atomicWriteJson(filePath, envelope);
  const stat = fs.statSync(filePath);
  return {
    id: filename,
    filename,
    createdAt: envelope.meta.createdAt,
    createdBy,
    sizeBytes: stat.size,
    counts: envelope.meta.counts,
  };
}

export function listBackups(): BackupMeta[] {
  ensureDirs();
  const files = fs.readdirSync(BACKUPS_DIR).filter((f) => f.endsWith('.json') && f.startsWith('cms-backup-'));
  const items: BackupMeta[] = [];
  for (const filename of files) {
    try {
      const fullPath = resolveBackupPath(filename);
      const stat = fs.statSync(fullPath);
      const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
      const meta = parsed?.meta;
      items.push({
        id: filename,
        filename,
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
