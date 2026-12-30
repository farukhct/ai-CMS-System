import 'dotenv/config';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import helmet from 'helmet';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { ZodError } from 'zod';
import {
  addActivityLog,
  ALL_PERMISSIONS,
  buildBackupEnvelope,
  computeNextAutoBackupRun,
  createBackupSnapshot,
  deleteBackupFile,
  formatDisplayBackupLocation,
  formatSerial,
  getStateSnapshot,
  getStorageInfo,
  getUserNameMap,
  listBackupLocations,
  listBackups,
  pruneAutoBackups,
  resolveBackupDir,
  resolveBackupPath,
  restoreFromState,
  runTransaction,
  sanitizeBackupLocation,
  toPublicUser,
  validateBackupPayload,
} from './server/store.ts';
import {
  generateTempResetToken,
  getClientIp,
  hashPassword,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type SessionPayload,
} from './server/security.ts';
import {
  generateCsvBuffer,
  generateDocxBuffer,
  generateExcelBuffer,
  generatePdfBuffer,
  type ReportPayload,
} from './server/reports.ts';
import {
  autoBackupConfigSchema,
  changePasswordSchema,
  courtDairySchema,
  createUserSchema,
  forgotPasswordSchema,
  justiceScheduleSchema,
  loginSchema,
  settingsSchema,
  setupAdminSchema,
  updateRolePermissionsSchema,
  updateUserSchema,
  volumeBookSchema,
} from './server/validators.ts';
import {
  addDaysIso,
  formatDateDMY,
  formatScheduleTime,
  getMonthLabel,
  getTodayIso,
  parseAnyDateToIso,
} from './src/shared/dates.ts';
import { buildCsv, parseCsv } from './src/shared/csv.ts';
import type {
  CourtDairyRecord,
  DashboardSummary,
  JusticeScheduleRecord,
  PermissionName,
  UserPublic,
  VolumeBookRecord,
} from './src/shared/types.ts';

interface AuthedRequest extends Request {
  authUser?: UserPublic;
  sessionPayload?: SessionPayload;
}

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false, // Preview runs inside an iframe
  }),
);

// Strict same-origin CORS reflection (never wildcard * on authenticated routes)
const allowedAppOrigin = (() => {
  const raw = process.env.APP_URL?.trim();
  if (!raw) return null;
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
})();

app.use((req, res, next) => {
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      try {
        const originUrl = new URL(origin);
        if (allowedAppOrigin && originUrl.origin === allowedAppOrigin) {
          return callback(null, true);
        }
        const rawHost = (req.headers['x-forwarded-host'] || req.headers.host || '')
          .toString()
          .split(',')[0]
          .trim()
          .toLowerCase();
        if (rawHost && originUrl.host.toLowerCase() === rawHost) {
          return callback(null, true);
        }
        if (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1') {
          return callback(null, true);
        }
      } catch {
        // reject malformed origin
      }
      return callback(null, false);
    },
    credentials: false,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  })(req, res, next);
});

app.use(express.json({ limit: '10mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again.' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please try again later.' },
});

app.use('/api', apiLimiter);

// Helpers
function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Your session has expired or is invalid. Please sign in again.' });
    return;
  }
  const state = getStateSnapshot();
  const user = state.users.find((u) => u.id === payload.sub);
  if (!user || !user.isActive) {
    res.status(401).json({ error: 'Account is inactive or no longer exists.' });
    return;
  }
  const tokenIssuedMs = typeof payload.iatMs === 'number' ? payload.iatMs : payload.iat * 1000;
  if (typeof user.passwordChangedAt === 'number' && tokenIssuedMs < user.passwordChangedAt) {
    res.status(401).json({ error: 'Your password was changed. Please sign in again.' });
    return;
  }
  req.authUser = toPublicUser(user, state.roles);
  req.sessionPayload = payload;
  next();
}

function requirePermission(...permissions: PermissionName[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    const user = req.authUser;
    if (!user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const allowed = permissions.every((p) => user.permissions.includes(p));
    if (!allowed) {
      res.status(403).json({ error: 'You do not have permission to perform this action.' });
      return;
    }
    next();
  };
}

function formatZodError(err: ZodError): string {
  return err.issues.map((i) => i.message).join(' ');
}

function paginate<T>(items: T[], rawPage: unknown, rawPageSize: unknown) {
  const total = items.length;
  const pageSize = Math.max(1, Math.min(200, Number(rawPageSize) || 15));
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(totalPages, Number(rawPage) || 1));
  const start = (page - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    total,
    page,
    pageSize,
    totalPages,
  };
}

function matchesText(haystack: Array<string | null | undefined>, needle: string): boolean {
  if (!needle) return true;
  const q = needle.toLowerCase();
  return haystack.some((v) => (v ?? '').toLowerCase().includes(q));
}

function sortRecords<T extends Record<string, unknown>>(
  rows: T[],
  sortBy: string,
  sortDir: string,
  allowedKeys: string[],
  fallbackKey: string,
): T[] {
  const key = allowedKeys.includes(sortBy) ? sortBy : fallbackKey;
  const factor = sortDir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    if (typeof av === 'number' && typeof bv === 'number') {
      return (av - bv) * factor;
    }
    return String(av ?? '').localeCompare(String(bv ?? ''), undefined, { numeric: true }) * factor;
  });
}

function decorateAuthors<T extends { createdBy: number | null; updatedBy: number | null }>(
  records: T[],
  nameMap: Map<number, string>,
): Array<T & { createdByName: string; updatedByName: string }> {
  return records.map((r) => ({
    ...r,
    createdByName: r.createdBy ? nameMap.get(r.createdBy) ?? 'Former User' : 'System',
    updatedByName: r.updatedBy ? nameMap.get(r.updatedBy) ?? 'Former User' : 'System',
  }));
}

function parsePositiveId(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

// ---------- Health ----------
app.get('/api/health', (_req, res) => {
  const state = getStateSnapshot();
  const storage = getStorageInfo();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    storage,
    counts: {
      courtDairy: state.courtDairy.length,
      volumeBook: state.volumeBook.length,
      justiceSchedule: state.justiceSchedule.length,
      users: state.users.length,
      activityLogs: state.activityLogs.length,
    },
  });
});

// ---------- Authentication ----------
app.get('/api/auth/setup-status', (_req, res) => {
  const state = getStateSnapshot();
  const hasEnvAdmin = Boolean(process.env.CMS_ADMIN_PASSWORD?.trim());
  res.json({
    needsSetup: state.users.length === 0 && !hasEnvAdmin,
    courtName: state.settings.courtName,
    divisionName: state.settings.divisionName,
  });
});

app.post('/api/auth/setup', authLimiter, async (req, res, next) => {
  try {
    const parsed = setupAdminSchema.parse(req.body);
    const ip = getClientIp(req);

    const created = await runTransaction((state) => {
      if (process.env.CMS_ADMIN_PASSWORD?.trim()) {
        throw Object.assign(new Error('Initial Super Admin setup is managed by environment configuration.'), { status: 409 });
      }
      if (state.users.length > 0) {
        throw Object.assign(new Error('Initial Super Admin setup has already been completed.'), { status: 409 });
      }
      const now = new Date().toISOString();
      state.sequences.user += 1;
      const user = {
        id: state.sequences.user,
        fullName: parsed.fullName,
        username: parsed.username,
        email: parsed.email,
        passwordHash: hashPassword(parsed.password),
        roleId: 1, // Super Admin
        isActive: true,
        lastLogin: now,
        createdAt: now,
        updatedAt: now,
      };
      state.users.push(user);
      addActivityLog(state, {
        userId: user.id,
        userName: user.fullName,
        action: 'SETUP',
        moduleName: 'Authentication',
        recordId: String(user.id),
        description: `Initial Super Admin account created (${user.username}).`,
        ipAddress: ip,
      });
      return {
        user: toPublicUser(user, state.roles),
        ttlHours: state.settings.sessionTimeoutHours,
      };
    });

    const { token, exp } = signSessionToken(created.user.id, created.ttlHours);
    res.status(201).json({ token, exp, user: created.user });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/login', authLimiter, async (req, res, next) => {
  try {
    const parsed = loginSchema.parse(req.body);
    const identifier = parsed.identifier.toLowerCase();
    const ip = getClientIp(req);

    const result = await runTransaction((state) => {
      const user = state.users.find(
        (u) => u.username.toLowerCase() === identifier || u.email.toLowerCase() === identifier,
      );
      if (!user || !verifyPassword(parsed.password, user.passwordHash)) {
        addActivityLog(state, {
          userId: user?.id ?? null,
          userName: parsed.identifier,
          action: 'LOGIN_FAILED',
          moduleName: 'Authentication',
          recordId: user ? String(user.id) : 'unknown',
          description: `Failed sign-in attempt for "${parsed.identifier}".`,
          ipAddress: ip,
        });
        return { ok: false as const, status: 401, error: 'Invalid username/email or password.' };
      }
      if (!user.isActive) {
        return { ok: false as const, status: 403, error: 'This account has been deactivated. Contact an administrator.' };
      }
      user.lastLogin = new Date().toISOString();
      user.updatedAt = user.lastLogin;
      addActivityLog(state, {
        userId: user.id,
        userName: user.fullName,
        action: 'LOGIN',
        moduleName: 'Authentication',
        recordId: String(user.id),
        description: `${user.fullName} signed in.`,
        ipAddress: ip,
      });
      return {
        ok: true as const,
        user: toPublicUser(user, state.roles),
        ttlHours: state.settings.sessionTimeoutHours,
      };
    });

    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }

    const { token, exp } = signSessionToken(result.user.id, result.ttlHours);
    res.json({ token, exp, user: result.user });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/logout', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const ip = getClientIp(req);
    if (req.sessionPayload) revokeSessionToken(req.sessionPayload);
    await runTransaction((state) => {
      addActivityLog(state, {
        userId: req.authUser?.id ?? null,
        userName: req.authUser?.fullName ?? 'Unknown',
        action: 'LOGOUT',
        moduleName: 'Authentication',
        recordId: String(req.authUser?.id ?? ''),
        description: `${req.authUser?.fullName ?? 'User'} signed out.`,
        ipAddress: ip,
      });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
  const state = getStateSnapshot();
  res.json({
    user: req.authUser,
    settings: state.settings,
  });
});

app.post('/api/auth/change-password', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    const parsed = changePasswordSchema.parse(req.body);
    const ip = getClientIp(req);

    await runTransaction((state) => {
      const user = state.users.find((u) => u.id === req.authUser!.id);
      if (!user) throw Object.assign(new Error('User not found.'), { status: 404 });
      if (!verifyPassword(parsed.currentPassword, user.passwordHash)) {
        throw Object.assign(new Error('Current password is incorrect.'), { status: 400 });
      }
      user.passwordHash = hashPassword(parsed.newPassword);
      user.resetCodeHash = null;
      user.resetCodeExpiresAt = null;
      user.passwordChangedAt = Date.now();
      user.updatedAt = new Date().toISOString();
      addActivityLog(state, {
        userId: user.id,
        userName: user.fullName,
        action: 'PASSWORD_CHANGE',
        moduleName: 'Authentication',
        recordId: String(user.id),
        description: `${user.fullName} changed their account password.`,
        ipAddress: ip,
      });
    });
    res.json({ success: true, message: 'Password updated successfully. Please sign in again.' });
  } catch (err) {
    next(err);
  }
});

app.post('/api/auth/forgot-password', authLimiter, async (req, res, next) => {
  try {
    const parsed = forgotPasswordSchema.parse(req.body);
    const identifier = parsed.identifier.toLowerCase();
    const ip = getClientIp(req);

    await runTransaction((state) => {
      const user = state.users.find(
        (u) => u.username.toLowerCase() === identifier || u.email.toLowerCase() === identifier,
      );
      if (user) {
        const tempToken = generateTempResetToken();
        user.resetCodeHash = hashPassword(tempToken);
        user.resetCodeExpiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
        addActivityLog(state, {
          userId: user.id,
          userName: user.fullName,
          action: 'PASSWORD_RESET_REQUEST',
          moduleName: 'Authentication',
          recordId: String(user.id),
          description: `Password recovery requested for ${user.username}. An administrator can issue a new password in User Management.`,
          ipAddress: ip,
        });
      }
    });

    // Uniform message prevents account enumeration
    res.json({
      success: true,
      message:
        'If an active account matches that identifier, the recovery request has been logged for administrator verification in User Management.',
    });
  } catch (err) {
    next(err);
  }
});

// ---------- Dashboard ----------
app.get('/api/dashboard/summary', requireAuth, requirePermission('dashboard.view'), (_req, res) => {
  const state = getStateSnapshot();
  const today = getTodayIso();
  const tomorrow = addDaysIso(today, 1);
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

  const disposedKeywords = [
    'disposed',
    'decided',
    'allowed',
    'dismissed',
    'rejected',
    'settled',
    'withdrawn',
    'closed',
    'decreed',
    'convicted',
    'acquitted',
    'judgement',
    'judgment',
  ];
  const isDisposedResult = (result: string | undefined | null) => {
    const lower = String(result || '').trim().toLowerCase();
    return Boolean(lower) && disposedKeywords.some((kw) => lower.includes(kw));
  };

  const todaySchedules = state.justiceSchedule.filter((s) => s.scheduleDate === today).length;
  const upcomingSchedules = state.justiceSchedule.filter((s) => s.scheduleDate > today).length;
  const pendingDraftCount = state.volumeBook.filter((v) => !v.draftDate).length;
  const pendingFinalCount = state.volumeBook.filter((v) => !v.finalDate).length;

  // CourtDairy section stats
  const cdTodaysHearing = state.courtDairy.filter((r) => r.dairyDate === today).length;
  const cdTomorrowsHearing = state.courtDairy.filter((r) => r.dairyDate === tomorrow).length;
  const cdUpcomingHearing = state.courtDairy.filter((r) => Boolean(r.dairyDate) && r.dairyDate > tomorrow).length;
  const cdOverdueHearing = state.courtDairy.filter(
    (r) => Boolean(r.dairyDate) && r.dairyDate < today && !isDisposedResult(r.result),
  ).length;
  const cdDisposedDecided = state.courtDairy.filter((r) => isDisposedResult(r.result)).length;
  const cdPendingMatters = state.courtDairy.length - cdDisposedDecided;

  // VolumnBook section stats
  const vbTotalRecords = state.volumeBook.length;
  const vbTotalJudgement = state.volumeBook.filter((v) => Boolean(v.judgementDate)).length;
  const vbTotalDraft = state.volumeBook.filter((v) => Boolean(v.draftDate)).length;
  const vbTotalFinal = state.volumeBook.filter((v) => Boolean(v.finalDate)).length;
  const vbTotalDispatched = state.volumeBook.filter((v) => Boolean(v.sentDate)).length;
  const vbCompletedCase = state.volumeBook.filter(
    (v) => Boolean(v.judgementDate && v.draftDate && v.finalDate && v.sentDate),
  ).length;

  const recentlyAddedCount =
    state.courtDairy.filter((r) => r.createdAt >= sevenDaysAgo).length +
    state.volumeBook.filter((r) => r.createdAt >= sevenDaysAgo).length +
    state.justiceSchedule.filter((r) => r.createdAt >= sevenDaysAgo).length;

  // Last 12 months series (real DB counts)
  const monthlySeries: DashboardSummary['monthlySeries'] = [];
  const now = new Date();
  for (let i = 11; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const ym = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    monthlySeries.push({
      month: getMonthLabel(ym),
      courtDairy: state.courtDairy.filter((r) => (r.dairyDate || r.caseDate).startsWith(ym)).length,
      volumeBook: state.volumeBook.filter((r) => (r.judgementDate || r.draftDate || r.createdAt).startsWith(ym)).length,
      justiceSchedule: state.justiceSchedule.filter((r) => r.scheduleDate.startsWith(ym)).length,
    });
  }

  // Yearly series
  const yearSet = new Set<string>([String(now.getFullYear())]);
  state.courtDairy.forEach((r) => {
    const y = (r.dairyDate || r.caseDate).slice(0, 4);
    if (/^\d{4}$/.test(y)) yearSet.add(y);
  });
  state.volumeBook.forEach((r) => {
    const y = (r.judgementDate || r.draftDate || r.createdAt).slice(0, 4);
    if (/^\d{4}$/.test(y)) yearSet.add(y);
  });
  state.justiceSchedule.forEach((r) => {
    const y = r.scheduleDate.slice(0, 4);
    if (/^\d{4}$/.test(y)) yearSet.add(y);
  });

  const yearlySeries = Array.from(yearSet)
    .sort()
    .map((year) => ({
      year,
      courtDairy: state.courtDairy.filter((r) => (r.dairyDate || r.caseDate).startsWith(year)).length,
      volumeBook: state.volumeBook.filter((r) => (r.judgementDate || r.draftDate || r.createdAt).startsWith(year)).length,
      justiceSchedule: state.justiceSchedule.filter((r) => r.scheduleDate.startsWith(year)).length,
    }));

  // Result distribution across CourtDairy and VolumnBook
  const resultCounts = new Map<string, number>();
  [...state.courtDairy, ...state.volumeBook].forEach((r) => {
    const label = (r.result || '').trim() || 'Unspecified';
    resultCounts.set(label, (resultCounts.get(label) ?? 0) + 1);
  });
  const resultDistribution = Array.from(resultCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const summary: DashboardSummary = {
    totalCourtDairy: state.courtDairy.length,
    totalVolumeBook: state.volumeBook.length,
    totalJusticeSchedules: state.justiceSchedule.length,
    todaySchedules,
    upcomingSchedules,
    recentlyAddedCount,
    pendingDraftCount,
    pendingFinalCount,
    monthlySeries,
    yearlySeries,
    resultDistribution,
    courtDairyStats: {
      totalCases: state.courtDairy.length,
      todaysHearing: cdTodaysHearing,
      tomorrowsHearing: cdTomorrowsHearing,
      upcomingHearing: cdUpcomingHearing,
      overdueHearing: cdOverdueHearing,
      pendingMatters: cdPendingMatters,
      disposedDecided: cdDisposedDecided,
    },
    justiceScheduleStats: {
      totalSchedules: state.justiceSchedule.length,
      todaysSchedule: todaySchedules,
      upcomingSchedule: upcomingSchedules,
    },
    volumeBookStats: {
      totalRecords: vbTotalRecords,
      totalJudgement: vbTotalJudgement,
      totalDraft: vbTotalDraft,
      totalFinal: vbTotalFinal,
      totalDispatched: vbTotalDispatched,
      judgementGiven: vbTotalJudgement,
      awaitingDraft: pendingDraftCount,
      awaitingFinal: pendingFinalCount,
      awaitingDispatch: Math.max(0, vbTotalRecords - vbTotalDispatched),
      completedCase: vbCompletedCase,
    },
  };

  res.json(summary);
});

app.get('/api/dashboard/recent-records', requireAuth, requirePermission('dashboard.view'), (_req, res) => {
  const state = getStateSnapshot();
  const names = getUserNameMap(state);
  const recentCourtDairy = decorateAuthors(
    [...state.courtDairy].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
    names,
  );
  const recentVolumeBook = decorateAuthors(
    [...state.volumeBook].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 5),
    names,
  );
  const recentActivities = state.activityLogs.slice(0, 8);
  res.json({ recentCourtDairy, recentVolumeBook, recentActivities });
});

app.get('/api/dashboard/upcoming-schedules', requireAuth, requirePermission('dashboard.view'), (_req, res) => {
  const state = getStateSnapshot();
  const today = getTodayIso();
  const names = getUserNameMap(state);

  const todaySchedules = decorateAuthors(
    state.justiceSchedule
      .filter((s) => s.scheduleDate === today)
      .sort((a, b) => a.scheduleTime.localeCompare(b.scheduleTime)),
    names,
  );
  const upcomingSchedules = decorateAuthors(
    state.justiceSchedule
      .filter((s) => s.scheduleDate > today)
      .sort((a, b) => `${a.scheduleDate} ${a.scheduleTime}`.localeCompare(`${b.scheduleDate} ${b.scheduleTime}`))
      .slice(0, 6),
    names,
  );
  res.json({ todaySchedules, upcomingSchedules });
});

// ---------- Module A: CourtDairy ----------
function filterCourtDairy(records: CourtDairyRecord[], query: Record<string, unknown>): CourtDairyRecord[] {
  const search = String(query.search ?? '').trim();
  const scope = String(query.scope ?? 'all').trim(); // all | today | tomorrow | upcoming | past
  const scopeField: 'dairyDate' | 'caseDate' =
    String(query.scopeField ?? 'dairyDate').trim() === 'caseDate' ? 'caseDate' : 'dairyDate';
  const result = String(query.result ?? '').trim();
  const caseDateFrom = parseAnyDateToIso(String(query.caseDateFrom ?? ''));
  const caseDateTo = parseAnyDateToIso(String(query.caseDateTo ?? ''));
  const dairyDateFrom = parseAnyDateToIso(String(query.dairyDateFrom ?? ''));
  const dairyDateTo = parseAnyDateToIso(String(query.dairyDateTo ?? ''));
  const today = getTodayIso();
  const tomorrow = addDaysIso(today, 1);

  return records.filter((r) => {
    if (
      search &&
      !matchesText(
        [
          r.serialNo,
          r.caseNumber,
          r.result,
          r.caseDate,
          formatDateDMY(r.caseDate),
          r.dairyDate,
          formatDateDMY(r.dairyDate),
          r.description,
          r.remarks,
        ],
        search,
      )
    ) {
      return false;
    }
    const targetDate = r[scopeField];
    if (scope === 'today' && targetDate !== today) return false;
    if (scope === 'tomorrow' && targetDate !== tomorrow) return false;
    if (scope === 'upcoming' && (!targetDate || targetDate <= tomorrow)) return false;
    if (scope === 'past' && (!targetDate || targetDate >= today)) return false;
    if (result && r.result.toLowerCase() !== result.toLowerCase()) return false;
    if (caseDateFrom && r.caseDate < caseDateFrom) return false;
    if (caseDateTo && r.caseDate > caseDateTo) return false;
    if (dairyDateFrom && r.dairyDate < dairyDateFrom) return false;
    if (dairyDateTo && r.dairyDate > dairyDateTo) return false;
    return true;
  });
}

app.get('/api/court-dairy', requireAuth, requirePermission('court_dairy.view'), (req, res) => {
  const state = getStateSnapshot();
  const filtered = filterCourtDairy(state.courtDairy, req.query as Record<string, unknown>);
  const sorted = sortRecords(
    filtered as unknown as Array<Record<string, unknown>>,
    String(req.query.sortBy ?? 'createdAt'),
    String(req.query.sortDir ?? 'desc'),
    ['serialNo', 'caseDate', 'caseNumber', 'result', 'dairyDate', 'createdAt', 'updatedAt'],
    'createdAt',
  ) as unknown as CourtDairyRecord[];
  const names = getUserNameMap(state);
  const decorated = decorateAuthors(sorted, names);
  const results = Array.from(new Set(state.courtDairy.map((r) => r.result).filter(Boolean))).sort();
  const scopeField: 'dairyDate' | 'caseDate' =
    String(req.query.scopeField ?? 'dairyDate').trim() === 'caseDate' ? 'caseDate' : 'dairyDate';
  const today = getTodayIso();
  const tomorrow = addDaysIso(today, 1);
  const counts = {
    all: state.courtDairy.length,
    today: state.courtDairy.filter((r) => r[scopeField] === today).length,
    tomorrow: state.courtDairy.filter((r) => r[scopeField] === tomorrow).length,
    upcoming: state.courtDairy.filter((r) => Boolean(r[scopeField]) && r[scopeField] > tomorrow).length,
    past: state.courtDairy.filter((r) => Boolean(r[scopeField]) && r[scopeField] < today).length,
  };
  res.json({
    ...paginate(decorated, req.query.page, req.query.pageSize),
    facets: { results },
    counts,
  });
});

app.get('/api/court-dairy/:id', requireAuth, requirePermission('court_dairy.view'), (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }
  const state = getStateSnapshot();
  const found = state.courtDairy.find((r) => r.id === id);
  if (!found) {
    res.status(404).json({ error: 'CourtDairy record not found.' });
    return;
  }
  res.json(decorateAuthors([found], getUserNameMap(state))[0]);
});

app.post('/api/court-dairy', requireAuth, requirePermission('court_dairy.create'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = courtDairySchema.parse(req.body);
    const ip = getClientIp(req);

    const record = await runTransaction((state) => {
      if (!parsed.allowDuplicate) {
        const dup = state.courtDairy.find(
          (r) =>
            r.caseNumber.toLowerCase() === parsed.caseNumber.toLowerCase() &&
            r.caseDate === parsed.caseDate &&
            r.dairyDate === parsed.dairyDate,
        );
        if (dup) {
          throw Object.assign(
            new Error(`A CourtDairy record for case "${parsed.caseNumber}" on the same dates already exists (${dup.serialNo}). Confirm to save anyway.`),
            { status: 409, code: 'DUPLICATE_RECORD' },
          );
        }
      }
      const now = new Date().toISOString();
      state.sequences.courtDairy += 1;
      state.sequences.serialCourtDairy += 1;
      const item: CourtDairyRecord = {
        id: state.sequences.courtDairy,
        serialNo: formatSerial(state.settings.serialPrefixCourtDairy, state.sequences.serialCourtDairy, parsed.dairyDate),
        caseDate: parsed.caseDate,
        caseNumber: parsed.caseNumber,
        result: parsed.result,
        dairyDate: parsed.dairyDate,
        description: parsed.description,
        remarks: parsed.remarks,
        createdBy: req.authUser!.id,
        updatedBy: req.authUser!.id,
        createdAt: now,
        updatedAt: now,
      };
      state.courtDairy.push(item);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'CREATE',
        moduleName: 'CourtDairy',
        recordId: item.serialNo,
        description: `Added CourtDairy entry ${item.serialNo} for Case ${item.caseNumber}.`,
        ipAddress: ip,
      });
      return decorateAuthors([item], getUserNameMap(state))[0];
    });

    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
});

app.post('/api/court-dairy/bulk', requireAuth, requirePermission('court_dairy.create'), async (req: AuthedRequest, res, next) => {
  try {
    const rawRecords = Array.isArray(req.body?.records) ? req.body.records : null;
    const allowDuplicate = Boolean(req.body?.allowDuplicate);
    if (!rawRecords || rawRecords.length === 0) {
      res.status(400).json({ error: 'Provide at least one CourtDairy record to save.' });
      return;
    }
    if (rawRecords.length > 50) {
      res.status(400).json({ error: 'You can add up to 50 records at once.' });
      return;
    }

    const validated = rawRecords.map((row: unknown, idx: number) => {
      const safeRow = row && typeof row === 'object' && !Array.isArray(row) ? (row as Record<string, unknown>) : {};
      const check = courtDairySchema.safeParse({ ...safeRow, allowDuplicate });
      if (!check.success) {
        const msg = check.error.issues[0]?.message || 'Invalid input';
        throw Object.assign(new Error(`Record ${idx + 1}: ${msg}`), { status: 400 });
      }
      return check.data;
    });

    const ip = getClientIp(req);
    const created = await runTransaction((state) => {
      if (!allowDuplicate) {
        const seen = new Set<string>();
        for (let i = 0; i < validated.length; i += 1) {
          const parsed = validated[i];
          const key = `${parsed.caseNumber.toLowerCase()}|${parsed.caseDate}|${parsed.dairyDate}`;
          if (seen.has(key)) {
            throw Object.assign(
              new Error(`Record ${i + 1} duplicates another entry in this batch for case "${parsed.caseNumber}". Confirm to save anyway.`),
              { status: 409, code: 'DUPLICATE_RECORD' },
            );
          }
          seen.add(key);
          const dup = state.courtDairy.find(
            (r) =>
              r.caseNumber.toLowerCase() === parsed.caseNumber.toLowerCase() &&
              r.caseDate === parsed.caseDate &&
              r.dairyDate === parsed.dairyDate,
          );
          if (dup) {
            throw Object.assign(
              new Error(`Record ${i + 1}: Case "${parsed.caseNumber}" on the same dates already exists (${dup.serialNo}). Confirm to save anyway.`),
              { status: 409, code: 'DUPLICATE_RECORD' },
            );
          }
        }
      }

      const now = new Date().toISOString();
      const inserted: CourtDairyRecord[] = [];
      for (const parsed of validated) {
        state.sequences.courtDairy += 1;
        state.sequences.serialCourtDairy += 1;
        const item: CourtDairyRecord = {
          id: state.sequences.courtDairy,
          serialNo: formatSerial(state.settings.serialPrefixCourtDairy, state.sequences.serialCourtDairy, parsed.dairyDate),
          caseDate: parsed.caseDate,
          caseNumber: parsed.caseNumber,
          result: parsed.result,
          dairyDate: parsed.dairyDate,
          description: parsed.description,
          remarks: parsed.remarks,
          createdBy: req.authUser!.id,
          updatedBy: req.authUser!.id,
          createdAt: now,
          updatedAt: now,
        };
        state.courtDairy.push(item);
        inserted.push(item);
      }

      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'CREATE',
        moduleName: 'CourtDairy',
        recordId: inserted.length === 1 ? inserted[0].serialNo : `${inserted.length} records`,
        description: `Added ${inserted.length} CourtDairy entry(ies): ${inserted.map((r) => r.serialNo).join(', ')}.`,
        ipAddress: ip,
      });

      return decorateAuthors(inserted, getUserNameMap(state));
    });

    res.status(201).json({ count: created.length, created });
  } catch (err) {
    next(err);
  }
});

app.put('/api/court-dairy/:id', requireAuth, requirePermission('court_dairy.edit'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const parsed = courtDairySchema.parse(req.body);
    const ip = getClientIp(req);

    const updated = await runTransaction((state) => {
      const idx = state.courtDairy.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('CourtDairy record not found.'), { status: 404 });

      if (!parsed.allowDuplicate) {
        const dup = state.courtDairy.find(
          (r) =>
            r.id !== id &&
            r.caseNumber.toLowerCase() === parsed.caseNumber.toLowerCase() &&
            r.caseDate === parsed.caseDate &&
            r.dairyDate === parsed.dairyDate,
        );
        if (dup) {
          throw Object.assign(
            new Error(`Another CourtDairy record (${dup.serialNo}) already matches this Case Number and dates.`),
            { status: 409, code: 'DUPLICATE_RECORD' },
          );
        }
      }

      const existing = state.courtDairy[idx];
      const nextItem: CourtDairyRecord = {
        ...existing,
        caseDate: parsed.caseDate,
        caseNumber: parsed.caseNumber,
        result: parsed.result,
        dairyDate: parsed.dairyDate,
        description: parsed.description,
        remarks: parsed.remarks,
        updatedBy: req.authUser!.id,
        updatedAt: new Date().toISOString(),
      };
      state.courtDairy[idx] = nextItem;
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'UPDATE',
        moduleName: 'CourtDairy',
        recordId: nextItem.serialNo,
        description: `Updated CourtDairy entry ${nextItem.serialNo} (Case ${nextItem.caseNumber}).`,
        ipAddress: ip,
      });
      return decorateAuthors([nextItem], getUserNameMap(state))[0];
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/court-dairy/:id', requireAuth, requirePermission('court_dairy.delete'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const ip = getClientIp(req);
    await runTransaction((state) => {
      const idx = state.courtDairy.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('CourtDairy record not found.'), { status: 404 });
      const [removed] = state.courtDairy.splice(idx, 1);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'DELETE',
        moduleName: 'CourtDairy',
        recordId: removed.serialNo,
        description: `Deleted CourtDairy entry ${removed.serialNo} (Case ${removed.caseNumber}).`,
        ipAddress: ip,
      });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

app.post('/api/court-dairy/import', requireAuth, requirePermission('court_dairy.create'), async (req: AuthedRequest, res, next) => {
  try {
    const csvText = String(req.body?.csv ?? '');
    if (!csvText.trim()) {
      res.status(400).json({ error: 'CSV content is empty.' });
      return;
    }
    const { rows } = parseCsv(csvText);
    if (rows.length === 0) {
      res.status(400).json({ error: 'No data rows found in CSV file.' });
      return;
    }
    if (rows.length > 500) {
      res.status(400).json({ error: 'Maximum 500 rows per import batch.' });
      return;
    }
    const ip = getClientIp(req);
    const result = await runTransaction((state) => {
      let imported = 0;
      const errors: string[] = [];
      rows.forEach((raw, idx) => {
        const lineNo = idx + 2;
        const candidate = {
          caseDate: raw['Case Date'] || raw['caseDate'] || raw['case_date'] || '',
          caseNumber: raw['Case Number'] || raw['caseNumber'] || raw['case_number'] || '',
          result: raw['Result'] || raw['result'] || '',
          dairyDate: raw['Dairy Date'] || raw['dairyDate'] || raw['dairy_date'] || '',
          description: raw['Description'] || raw['description'] || '',
          remarks: raw['Remarks'] || raw['remarks'] || '',
          allowDuplicate: true,
        };
        const check = courtDairySchema.safeParse(candidate);
        if (!check.success) {
          errors.push(`Row ${lineNo}: ${formatZodError(check.error)}`);
          return;
        }
        const now = new Date().toISOString();
        state.sequences.courtDairy += 1;
        state.sequences.serialCourtDairy += 1;
        state.courtDairy.push({
          id: state.sequences.courtDairy,
          serialNo: formatSerial(state.settings.serialPrefixCourtDairy, state.sequences.serialCourtDairy, check.data.dairyDate),
          caseDate: check.data.caseDate,
          caseNumber: check.data.caseNumber,
          result: check.data.result,
          dairyDate: check.data.dairyDate,
          description: check.data.description,
          remarks: check.data.remarks,
          createdBy: req.authUser!.id,
          updatedBy: req.authUser!.id,
          createdAt: now,
          updatedAt: now,
        });
        imported += 1;
      });
      if (imported > 0) {
        addActivityLog(state, {
          userId: req.authUser!.id,
          userName: req.authUser!.fullName,
          action: 'IMPORT',
          moduleName: 'CourtDairy',
          recordId: `batch-${imported}`,
          description: `Imported ${imported} CourtDairy record(s) via CSV (${errors.length} skipped).`,
          ipAddress: ip,
        });
      }
      return { imported, skipped: errors.length, errors };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ---------- Module B: VolumnBook ----------
function filterVolumeBook(records: VolumeBookRecord[], query: Record<string, unknown>): VolumeBookRecord[] {
  const search = String(query.search ?? '').trim();
  const justiceName = String(query.justiceName ?? '').trim();
  const result = String(query.result ?? '').trim();
  const status = String(query.status ?? '').trim(); // draft_pending | final_pending | sent | complete
  const judgementFrom = parseAnyDateToIso(String(query.judgementFrom ?? ''));
  const judgementTo = parseAnyDateToIso(String(query.judgementTo ?? ''));
  const draftFrom = parseAnyDateToIso(String(query.draftFrom ?? ''));
  const draftTo = parseAnyDateToIso(String(query.draftTo ?? ''));
  const finalFrom = parseAnyDateToIso(String(query.finalFrom ?? ''));
  const finalTo = parseAnyDateToIso(String(query.finalTo ?? ''));
  const sentFrom = parseAnyDateToIso(String(query.sentFrom ?? ''));
  const sentTo = parseAnyDateToIso(String(query.sentTo ?? ''));

  return records.filter((r) => {
    if (
      search &&
      !matchesText(
        [
          r.serialNo,
          r.caseNo,
          r.result,
          r.justiceName,
          r.remarks,
          r.judgementDate,
          formatDateDMY(r.judgementDate),
          r.draftDate,
          formatDateDMY(r.draftDate),
          r.finalDate,
          formatDateDMY(r.finalDate),
          r.sentDate,
          formatDateDMY(r.sentDate),
        ],
        search,
      )
    ) {
      return false;
    }
    if (justiceName && r.justiceName.toLowerCase() !== justiceName.toLowerCase()) return false;
    if (result && r.result.toLowerCase() !== result.toLowerCase()) return false;
    if (status === 'draft_pending' && Boolean(r.draftDate)) return false;
    if (status === 'final_pending' && Boolean(r.finalDate)) return false;
    if (status === 'sent' && !r.sentDate) return false;
    if (status === 'complete' && (!r.judgementDate || !r.draftDate || !r.finalDate || !r.sentDate)) return false;
    if (judgementFrom && (!r.judgementDate || r.judgementDate < judgementFrom)) return false;
    if (judgementTo && (!r.judgementDate || r.judgementDate > judgementTo)) return false;
    if (draftFrom && (!r.draftDate || r.draftDate < draftFrom)) return false;
    if (draftTo && (!r.draftDate || r.draftDate > draftTo)) return false;
    if (finalFrom && (!r.finalDate || r.finalDate < finalFrom)) return false;
    if (finalTo && (!r.finalDate || r.finalDate > finalTo)) return false;
    if (sentFrom && (!r.sentDate || r.sentDate < sentFrom)) return false;
    if (sentTo && (!r.sentDate || r.sentDate > sentTo)) return false;
    return true;
  });
}

function checkVolumeSequence(
  enforce: boolean,
  data: { judgementDate: string; draftDate: string; finalDate: string; sentDate: string },
): string | null {
  if (!enforce) return null;
  if (data.judgementDate && data.draftDate && data.draftDate < data.judgementDate) {
    return 'Draft Date cannot be earlier than Judgement Date.';
  }
  if (data.draftDate && data.finalDate && data.finalDate < data.draftDate) {
    return 'Final Date cannot be earlier than Draft Date.';
  }
  if (data.finalDate && data.sentDate && data.sentDate < data.finalDate) {
    return 'Dispatch Date cannot be earlier than Final Date.';
  }
  if (data.judgementDate && data.sentDate && data.sentDate < data.judgementDate) {
    return 'Dispatch Date cannot be earlier than Judgement Date.';
  }
  return null;
}

app.get('/api/volume-book', requireAuth, requirePermission('volume_book.view'), (req, res) => {
  const state = getStateSnapshot();
  const filtered = filterVolumeBook(state.volumeBook, req.query as Record<string, unknown>);
  const sorted = sortRecords(
    filtered as unknown as Array<Record<string, unknown>>,
    String(req.query.sortBy ?? 'createdAt'),
    String(req.query.sortDir ?? 'desc'),
    ['serialNo', 'caseNo', 'result', 'justiceName', 'judgementDate', 'draftDate', 'finalDate', 'sentDate', 'createdAt'],
    'createdAt',
  ) as unknown as VolumeBookRecord[];
  const names = getUserNameMap(state);
  const decorated = decorateAuthors(sorted, names);
  const justices = Array.from(new Set(state.volumeBook.map((r) => r.justiceName).filter(Boolean))).sort();
  const results = Array.from(new Set(state.volumeBook.map((r) => r.result).filter(Boolean))).sort();
  res.json({
    ...paginate(decorated, req.query.page, req.query.pageSize),
    facets: { justices, results },
  });
});

app.get('/api/volume-book/:id', requireAuth, requirePermission('volume_book.view'), (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }
  const state = getStateSnapshot();
  const found = state.volumeBook.find((r) => r.id === id);
  if (!found) {
    res.status(404).json({ error: 'VolumnBook record not found.' });
    return;
  }
  res.json(decorateAuthors([found], getUserNameMap(state))[0]);
});

app.post('/api/volume-book', requireAuth, requirePermission('volume_book.create'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = volumeBookSchema.parse(req.body);
    const ip = getClientIp(req);

    const record = await runTransaction((state) => {
      const seqError = checkVolumeSequence(state.settings.enforceVolumeDateSequence, parsed);
      if (seqError) throw Object.assign(new Error(seqError), { status: 400 });

      if (!parsed.allowDuplicate && parsed.judgementDate) {
        const dup = state.volumeBook.find(
          (r) => r.caseNo.toLowerCase() === parsed.caseNo.toLowerCase() && r.judgementDate === parsed.judgementDate,
        );
        if (dup) {
          throw Object.assign(
            new Error(`A VolumnBook record for case "${parsed.caseNo}" with the same Judgement Date already exists (${dup.serialNo}).`),
            { status: 409, code: 'DUPLICATE_RECORD' },
          );
        }
      }

      const now = new Date().toISOString();
      state.sequences.volumeBook += 1;
      state.sequences.serialVolumeBook += 1;
      const item: VolumeBookRecord = {
        id: state.sequences.volumeBook,
        serialNo: formatSerial(state.settings.serialPrefixVolumeBook, state.sequences.serialVolumeBook, parsed.judgementDate || undefined),
        caseNo: parsed.caseNo,
        result: parsed.result,
        judgementDate: parsed.judgementDate,
        draftDate: parsed.draftDate,
        finalDate: parsed.finalDate,
        sentDate: parsed.sentDate,
        remarks: parsed.remarks,
        justiceName: parsed.justiceName,
        createdBy: req.authUser!.id,
        updatedBy: req.authUser!.id,
        createdAt: now,
        updatedAt: now,
      };
      state.volumeBook.push(item);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'CREATE',
        moduleName: 'VolumnBook',
        recordId: item.serialNo,
        description: `Added VolumnBook entry ${item.serialNo} for Case ${item.caseNo}.`,
        ipAddress: ip,
      });
      return decorateAuthors([item], getUserNameMap(state))[0];
    });

    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
});

app.post('/api/volume-book/bulk', requireAuth, requirePermission('volume_book.create'), async (req: AuthedRequest, res, next) => {
  try {
    const rawRecords = Array.isArray(req.body?.records) ? req.body.records : null;
    const allowDuplicate = Boolean(req.body?.allowDuplicate);
    if (!rawRecords || rawRecords.length === 0) {
      res.status(400).json({ error: 'Provide at least one VolumnBook record to save.' });
      return;
    }
    if (rawRecords.length > 50) {
      res.status(400).json({ error: 'You can add up to 50 records at once.' });
      return;
    }

    const validated = rawRecords.map((row: unknown, idx: number) => {
      const safeRow = row && typeof row === 'object' && !Array.isArray(row) ? (row as Record<string, unknown>) : {};
      const check = volumeBookSchema.safeParse({ ...safeRow, allowDuplicate });
      if (!check.success) {
        const msg = check.error.issues[0]?.message || 'Invalid input';
        throw Object.assign(new Error(`Record ${idx + 1}: ${msg}`), { status: 400 });
      }
      return check.data;
    });

    const ip = getClientIp(req);
    const created = await runTransaction((state) => {
      const seen = new Set<string>();
      for (let i = 0; i < validated.length; i += 1) {
        const parsed = validated[i];
        const seqError = checkVolumeSequence(state.settings.enforceVolumeDateSequence, parsed);
        if (seqError) throw Object.assign(new Error(`Record ${i + 1}: ${seqError}`), { status: 400 });

        if (!allowDuplicate && parsed.judgementDate) {
          const key = `${parsed.caseNo.toLowerCase()}|${parsed.judgementDate}`;
          if (seen.has(key)) {
            throw Object.assign(
              new Error(`Record ${i + 1} duplicates another entry in this batch for case "${parsed.caseNo}". Confirm to save anyway.`),
              { status: 409, code: 'DUPLICATE_RECORD' },
            );
          }
          seen.add(key);
          const dup = state.volumeBook.find(
            (r) => r.caseNo.toLowerCase() === parsed.caseNo.toLowerCase() && r.judgementDate === parsed.judgementDate,
          );
          if (dup) {
            throw Object.assign(
              new Error(`Record ${i + 1}: Case "${parsed.caseNo}" with the same Judgement Date already exists (${dup.serialNo}).`),
              { status: 409, code: 'DUPLICATE_RECORD' },
            );
          }
        }
      }

      const now = new Date().toISOString();
      const inserted: VolumeBookRecord[] = [];
      for (const parsed of validated) {
        state.sequences.volumeBook += 1;
        state.sequences.serialVolumeBook += 1;
        const item: VolumeBookRecord = {
          id: state.sequences.volumeBook,
          serialNo: formatSerial(state.settings.serialPrefixVolumeBook, state.sequences.serialVolumeBook, parsed.judgementDate || undefined),
          caseNo: parsed.caseNo,
          result: parsed.result,
          judgementDate: parsed.judgementDate,
          draftDate: parsed.draftDate,
          finalDate: parsed.finalDate,
          sentDate: parsed.sentDate,
          remarks: parsed.remarks,
          justiceName: parsed.justiceName,
          createdBy: req.authUser!.id,
          updatedBy: req.authUser!.id,
          createdAt: now,
          updatedAt: now,
        };
        state.volumeBook.push(item);
        inserted.push(item);
      }

      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'CREATE',
        moduleName: 'VolumnBook',
        recordId: inserted.length === 1 ? inserted[0].serialNo : `${inserted.length} records`,
        description: `Added ${inserted.length} VolumnBook entry(ies): ${inserted.map((r) => r.serialNo).join(', ')}.`,
        ipAddress: ip,
      });

      return decorateAuthors(inserted, getUserNameMap(state));
    });

    res.status(201).json({ count: created.length, created });
  } catch (err) {
    next(err);
  }
});

app.put('/api/volume-book/:id', requireAuth, requirePermission('volume_book.edit'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const parsed = volumeBookSchema.parse(req.body);
    const ip = getClientIp(req);

    const updated = await runTransaction((state) => {
      const idx = state.volumeBook.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('VolumnBook record not found.'), { status: 404 });

      const seqError = checkVolumeSequence(state.settings.enforceVolumeDateSequence, parsed);
      if (seqError) throw Object.assign(new Error(seqError), { status: 400 });

      if (!parsed.allowDuplicate && parsed.judgementDate) {
        const dup = state.volumeBook.find(
          (r) =>
            r.id !== id &&
            r.caseNo.toLowerCase() === parsed.caseNo.toLowerCase() &&
            r.judgementDate === parsed.judgementDate,
        );
        if (dup) {
          throw Object.assign(
            new Error(`A VolumnBook record for case "${parsed.caseNo}" with the same Judgement Date already exists (${dup.serialNo}).`),
            { status: 409, code: 'DUPLICATE_RECORD' },
          );
        }
      }

      const existing = state.volumeBook[idx];
      const nextItem: VolumeBookRecord = {
        ...existing,
        caseNo: parsed.caseNo,
        result: parsed.result,
        judgementDate: parsed.judgementDate,
        draftDate: parsed.draftDate,
        finalDate: parsed.finalDate,
        sentDate: parsed.sentDate,
        remarks: parsed.remarks,
        justiceName: parsed.justiceName,
        updatedBy: req.authUser!.id,
        updatedAt: new Date().toISOString(),
      };
      state.volumeBook[idx] = nextItem;
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'UPDATE',
        moduleName: 'VolumnBook',
        recordId: nextItem.serialNo,
        description: `Updated VolumnBook entry ${nextItem.serialNo} (Case ${nextItem.caseNo}).`,
        ipAddress: ip,
      });
      return decorateAuthors([nextItem], getUserNameMap(state))[0];
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/volume-book/:id', requireAuth, requirePermission('volume_book.delete'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const ip = getClientIp(req);
    await runTransaction((state) => {
      const idx = state.volumeBook.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('VolumnBook record not found.'), { status: 404 });
      const [removed] = state.volumeBook.splice(idx, 1);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'DELETE',
        moduleName: 'VolumnBook',
        recordId: removed.serialNo,
        description: `Deleted VolumnBook entry ${removed.serialNo} (Case ${removed.caseNo}).`,
        ipAddress: ip,
      });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

app.post('/api/volume-book/import', requireAuth, requirePermission('volume_book.create'), async (req: AuthedRequest, res, next) => {
  try {
    const csvText = String(req.body?.csv ?? '');
    if (!csvText.trim()) {
      res.status(400).json({ error: 'CSV content is empty.' });
      return;
    }
    const { rows } = parseCsv(csvText);
    if (rows.length === 0) {
      res.status(400).json({ error: 'No data rows found in CSV file.' });
      return;
    }
    if (rows.length > 500) {
      res.status(400).json({ error: 'Maximum 500 rows per import batch.' });
      return;
    }
    const ip = getClientIp(req);
    const result = await runTransaction((state) => {
      let imported = 0;
      const errors: string[] = [];
      rows.forEach((raw, idx) => {
        const lineNo = idx + 2;
        const candidate = {
          caseNo: raw['Case No'] || raw['Case Number'] || raw['caseNo'] || raw['case_no'] || '',
          result: raw['Result'] || raw['result'] || '',
          judgementDate: raw['Judgement Date'] || raw['judgementDate'] || raw['judgement_date'] || '',
          draftDate: raw['Draft Date'] || raw['draftDate'] || raw['draft_date'] || '',
          finalDate: raw['Final Date'] || raw['finalDate'] || raw['final_date'] || '',
          sentDate: raw['Dispatch Date'] || raw['Sent Date'] || raw['sentDate'] || raw['sent_date'] || '',
          remarks: raw['Remarks'] || raw['remarks'] || '',
          justiceName: raw['Justice Name'] || raw['justiceName'] || raw['justice_name'] || '',
          allowDuplicate: true,
        };
        const check = volumeBookSchema.safeParse(candidate);
        if (!check.success) {
          errors.push(`Row ${lineNo}: ${formatZodError(check.error)}`);
          return;
        }
        const seqError = checkVolumeSequence(state.settings.enforceVolumeDateSequence, check.data);
        if (seqError) {
          errors.push(`Row ${lineNo}: ${seqError}`);
          return;
        }
        const now = new Date().toISOString();
        state.sequences.volumeBook += 1;
        state.sequences.serialVolumeBook += 1;
        state.volumeBook.push({
          id: state.sequences.volumeBook,
          serialNo: formatSerial(state.settings.serialPrefixVolumeBook, state.sequences.serialVolumeBook, check.data.judgementDate || undefined),
          caseNo: check.data.caseNo,
          result: check.data.result,
          judgementDate: check.data.judgementDate,
          draftDate: check.data.draftDate,
          finalDate: check.data.finalDate,
          sentDate: check.data.sentDate,
          remarks: check.data.remarks,
          justiceName: check.data.justiceName,
          createdBy: req.authUser!.id,
          updatedBy: req.authUser!.id,
          createdAt: now,
          updatedAt: now,
        });
        imported += 1;
      });
      if (imported > 0) {
        addActivityLog(state, {
          userId: req.authUser!.id,
          userName: req.authUser!.fullName,
          action: 'IMPORT',
          moduleName: 'VolumnBook',
          recordId: `batch-${imported}`,
          description: `Imported ${imported} VolumnBook record(s) via CSV (${errors.length} skipped).`,
          ipAddress: ip,
        });
      }
      return { imported, skipped: errors.length, errors };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ---------- Module C: JusticeSchedule ----------
function filterJusticeSchedule(records: JusticeScheduleRecord[], query: Record<string, unknown>): JusticeScheduleRecord[] {
  const search = String(query.search ?? '').trim();
  const scope = String(query.scope ?? 'all').trim(); // all | today | upcoming | past
  const dateFrom = parseAnyDateToIso(String(query.dateFrom ?? ''));
  const dateTo = parseAnyDateToIso(String(query.dateTo ?? ''));
  const today = getTodayIso();

  return records.filter((r) => {
    if (
      search &&
      !matchesText(
        [
          r.serialNo,
          r.scheduleDate,
          formatDateDMY(r.scheduleDate),
          r.scheduleTime,
          r.venue,
          r.description,
          r.remarks,
        ],
        search,
      )
    ) {
      return false;
    }
    if (scope === 'today' && r.scheduleDate !== today) return false;
    if (scope === 'upcoming' && r.scheduleDate <= today) return false;
    if (scope === 'past' && r.scheduleDate >= today) return false;
    if (dateFrom && r.scheduleDate < dateFrom) return false;
    if (dateTo && r.scheduleDate > dateTo) return false;
    return true;
  });
}

app.get('/api/justice-schedule', requireAuth, requirePermission('justice_schedule.view'), (req, res) => {
  const state = getStateSnapshot();
  const filtered = filterJusticeSchedule(state.justiceSchedule, req.query as Record<string, unknown>);
  const sorted = sortRecords(
    filtered as unknown as Array<Record<string, unknown>>,
    String(req.query.sortBy ?? 'scheduleDate'),
    String(req.query.sortDir ?? 'desc'),
    ['serialNo', 'scheduleDate', 'scheduleTime', 'venue', 'createdAt'],
    'scheduleDate',
  ) as unknown as JusticeScheduleRecord[];
  const names = getUserNameMap(state);
  const decorated = decorateAuthors(sorted, names);
  const today = getTodayIso();
  const counts = {
    all: state.justiceSchedule.length,
    today: state.justiceSchedule.filter((s) => s.scheduleDate === today).length,
    upcoming: state.justiceSchedule.filter((s) => s.scheduleDate > today).length,
    past: state.justiceSchedule.filter((s) => s.scheduleDate < today).length,
  };
  res.json({
    ...paginate(decorated, req.query.page, req.query.pageSize),
    counts,
  });
});

app.get('/api/justice-schedule/:id', requireAuth, requirePermission('justice_schedule.view'), (req, res) => {
  const id = parsePositiveId(req.params.id);
  if (!id) {
    res.status(400).json({ error: 'Invalid record ID.' });
    return;
  }
  const state = getStateSnapshot();
  const found = state.justiceSchedule.find((r) => r.id === id);
  if (!found) {
    res.status(404).json({ error: 'JusticeSchedule record not found.' });
    return;
  }
  res.json(decorateAuthors([found], getUserNameMap(state))[0]);
});

app.post('/api/justice-schedule', requireAuth, requirePermission('justice_schedule.create'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = justiceScheduleSchema.parse(req.body);
    const ip = getClientIp(req);

    const record = await runTransaction((state) => {
      const now = new Date().toISOString();
      state.sequences.justiceSchedule += 1;
      state.sequences.serialJusticeSchedule += 1;
      const item: JusticeScheduleRecord = {
        id: state.sequences.justiceSchedule,
        serialNo: formatSerial(state.settings.serialPrefixJusticeSchedule, state.sequences.serialJusticeSchedule, parsed.scheduleDate),
        scheduleDate: parsed.scheduleDate,
        scheduleTime: parsed.scheduleTime,
        venue: parsed.venue,
        description: parsed.description,
        remarks: parsed.remarks,
        createdBy: req.authUser!.id,
        updatedBy: req.authUser!.id,
        createdAt: now,
        updatedAt: now,
      };
      state.justiceSchedule.push(item);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'CREATE',
        moduleName: 'JusticeSchedule',
        recordId: item.serialNo,
        description: `Scheduled ${item.serialNo} on ${formatDateDMY(item.scheduleDate)} at ${item.venue}.`,
        ipAddress: ip,
      });
      return decorateAuthors([item], getUserNameMap(state))[0];
    });

    res.status(201).json(record);
  } catch (err) {
    next(err);
  }
});

app.post('/api/justice-schedule/bulk', requireAuth, requirePermission('justice_schedule.create'), async (req: AuthedRequest, res, next) => {
  try {
    const rawRecords = Array.isArray(req.body?.records) ? req.body.records : null;
    if (!rawRecords || rawRecords.length === 0) {
      res.status(400).json({ error: 'Provide at least one JusticeSchedule entry to save.' });
      return;
    }
    if (rawRecords.length > 50) {
      res.status(400).json({ error: 'You can add up to 50 schedule entries at once.' });
      return;
    }

    const validated = rawRecords.map((row: unknown, idx: number) => {
      const check = justiceScheduleSchema.safeParse(row);
      if (!check.success) {
        const msg = check.error.issues[0]?.message || 'Invalid input';
        throw Object.assign(new Error(`Entry ${idx + 1}: ${msg}`), { status: 400 });
      }
      return check.data;
    });

    const ip = getClientIp(req);
    const created = await runTransaction((state) => {
      const now = new Date().toISOString();
      const inserted: JusticeScheduleRecord[] = [];
      for (const parsed of validated) {
        state.sequences.justiceSchedule += 1;
        state.sequences.serialJusticeSchedule += 1;
        const item: JusticeScheduleRecord = {
          id: state.sequences.justiceSchedule,
          serialNo: formatSerial(state.settings.serialPrefixJusticeSchedule, state.sequences.serialJusticeSchedule, parsed.scheduleDate),
          scheduleDate: parsed.scheduleDate,
          scheduleTime: parsed.scheduleTime,
          venue: parsed.venue,
          description: parsed.description,
          remarks: parsed.remarks,
          createdBy: req.authUser!.id,
          updatedBy: req.authUser!.id,
          createdAt: now,
          updatedAt: now,
        };
        state.justiceSchedule.push(item);
        inserted.push(item);
      }

      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'CREATE',
        moduleName: 'JusticeSchedule',
        recordId: inserted.length === 1 ? inserted[0].serialNo : `${inserted.length} entries`,
        description: `Scheduled ${inserted.length} JusticeSchedule entry(ies): ${inserted.map((r) => r.serialNo).join(', ')}.`,
        ipAddress: ip,
      });

      return decorateAuthors(inserted, getUserNameMap(state));
    });

    res.status(201).json({ count: created.length, created });
  } catch (err) {
    next(err);
  }
});

app.put('/api/justice-schedule/:id', requireAuth, requirePermission('justice_schedule.edit'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const parsed = justiceScheduleSchema.parse(req.body);
    const ip = getClientIp(req);

    const updated = await runTransaction((state) => {
      const idx = state.justiceSchedule.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('JusticeSchedule record not found.'), { status: 404 });
      const existing = state.justiceSchedule[idx];
      const nextItem: JusticeScheduleRecord = {
        ...existing,
        scheduleDate: parsed.scheduleDate,
        scheduleTime: parsed.scheduleTime,
        venue: parsed.venue,
        description: parsed.description,
        remarks: parsed.remarks,
        updatedBy: req.authUser!.id,
        updatedAt: new Date().toISOString(),
      };
      state.justiceSchedule[idx] = nextItem;
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'UPDATE',
        moduleName: 'JusticeSchedule',
        recordId: nextItem.serialNo,
        description: `Updated JusticeSchedule ${nextItem.serialNo} (${formatDateDMY(nextItem.scheduleDate)}).`,
        ipAddress: ip,
      });
      return decorateAuthors([nextItem], getUserNameMap(state))[0];
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/justice-schedule/:id', requireAuth, requirePermission('justice_schedule.delete'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid record ID.' });
      return;
    }
    const ip = getClientIp(req);
    await runTransaction((state) => {
      const idx = state.justiceSchedule.findIndex((r) => r.id === id);
      if (idx === -1) throw Object.assign(new Error('JusticeSchedule record not found.'), { status: 404 });
      const [removed] = state.justiceSchedule.splice(idx, 1);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'DELETE',
        moduleName: 'JusticeSchedule',
        recordId: removed.serialNo,
        description: `Deleted JusticeSchedule ${removed.serialNo} (${formatDateDMY(removed.scheduleDate)}).`,
        ipAddress: ip,
      });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

app.post('/api/justice-schedule/import', requireAuth, requirePermission('justice_schedule.create'), async (req: AuthedRequest, res, next) => {
  try {
    const csvText = String(req.body?.csv ?? '');
    if (!csvText.trim()) {
      res.status(400).json({ error: 'CSV content is empty.' });
      return;
    }
    const { rows } = parseCsv(csvText);
    if (rows.length === 0) {
      res.status(400).json({ error: 'No data rows found in CSV file.' });
      return;
    }
    if (rows.length > 500) {
      res.status(400).json({ error: 'Maximum 500 rows per import batch.' });
      return;
    }
    const ip = getClientIp(req);
    const result = await runTransaction((state) => {
      let imported = 0;
      const errors: string[] = [];
      rows.forEach((raw, idx) => {
        const lineNo = idx + 2;
        const candidate = {
          scheduleDate: raw['Date'] || raw['scheduleDate'] || raw['schedule_date'] || '',
          scheduleTime: raw['Time'] || raw['scheduleTime'] || raw['schedule_time'] || '10:00',
          venue: raw['Venue'] || raw['venue'] || '',
          description: raw['Description'] || raw['description'] || '',
          remarks: raw['Remarks'] || raw['remarks'] || '',
        };
        const check = justiceScheduleSchema.safeParse(candidate);
        if (!check.success) {
          errors.push(`Row ${lineNo}: ${formatZodError(check.error)}`);
          return;
        }
        const now = new Date().toISOString();
        state.sequences.justiceSchedule += 1;
        state.sequences.serialJusticeSchedule += 1;
        state.justiceSchedule.push({
          id: state.sequences.justiceSchedule,
          serialNo: formatSerial(state.settings.serialPrefixJusticeSchedule, state.sequences.serialJusticeSchedule, check.data.scheduleDate),
          scheduleDate: check.data.scheduleDate,
          scheduleTime: check.data.scheduleTime,
          venue: check.data.venue,
          description: check.data.description,
          remarks: check.data.remarks,
          createdBy: req.authUser!.id,
          updatedBy: req.authUser!.id,
          createdAt: now,
          updatedAt: now,
        });
        imported += 1;
      });
      if (imported > 0) {
        addActivityLog(state, {
          userId: req.authUser!.id,
          userName: req.authUser!.fullName,
          action: 'IMPORT',
          moduleName: 'JusticeSchedule',
          recordId: `batch-${imported}`,
          description: `Imported ${imported} JusticeSchedule record(s) via CSV (${errors.length} skipped).`,
          ipAddress: ip,
        });
      }
      return { imported, skipped: errors.length, errors };
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

// ---------- Global Advanced Search ----------
app.get('/api/search', requireAuth, (req: AuthedRequest, res) => {
  const state = getStateSnapshot();
  const perms = new Set(req.authUser?.permissions ?? []);
  const q = String(req.query.q ?? '').trim();
  const moduleFilter = String(req.query.module ?? 'all').trim();
  const dateFrom = parseAnyDateToIso(String(req.query.dateFrom ?? ''));
  const dateTo = parseAnyDateToIso(String(req.query.dateTo ?? ''));
  const exact = String(req.query.exact ?? 'false') === 'true';
  const resultFilter = String(req.query.result ?? '').trim().toLowerCase();
  const justiceFilter = String(req.query.justice ?? '').trim().toLowerCase();

  const matchField = (val: string | undefined | null) => {
    if (!q) return true;
    const text = (val ?? '').toLowerCase();
    const target = q.toLowerCase();
    return exact ? text === target : text.includes(target);
  };

  const inRange = (d: string) => {
    if (!d) return false;
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  interface SearchHit {
    module: 'CourtDairy' | 'VolumnBook' | 'JusticeSchedule';
    id: number;
    serialNo: string;
    primaryTitle: string;
    subtitle: string;
    dateLabel: string;
    resultLabel: string;
    remarks: string;
  }

  const hits: SearchHit[] = [];

  if ((moduleFilter === 'all' || moduleFilter === 'court_dairy') && perms.has('court_dairy.view')) {
    for (const r of state.courtDairy) {
      if (resultFilter && r.result.toLowerCase() !== resultFilter) continue;
      if (justiceFilter) continue;
      if ((dateFrom || dateTo) && !inRange(r.dairyDate) && !inRange(r.caseDate)) continue;
      const fields = [
        r.serialNo,
        r.caseNumber,
        r.result,
        r.caseDate,
        formatDateDMY(r.caseDate),
        r.dairyDate,
        formatDateDMY(r.dairyDate),
        r.description,
        r.remarks,
      ];
      if (!fields.some(matchField)) continue;
      hits.push({
        module: 'CourtDairy',
        id: r.id,
        serialNo: r.serialNo,
        primaryTitle: r.caseNumber,
        subtitle: r.description || 'CourtDairy record',
        dateLabel: `Case ${formatDateDMY(r.caseDate)} · Dairy ${formatDateDMY(r.dairyDate)}`,
        resultLabel: r.result,
        remarks: r.remarks,
      });
    }
  }

  if ((moduleFilter === 'all' || moduleFilter === 'volume_book') && perms.has('volume_book.view')) {
    for (const r of state.volumeBook) {
      if (resultFilter && r.result.toLowerCase() !== resultFilter) continue;
      if (justiceFilter && !r.justiceName.toLowerCase().includes(justiceFilter)) continue;
      const anyDate = r.judgementDate || r.draftDate || r.finalDate || r.sentDate;
      if (dateFrom && (!anyDate || anyDate < dateFrom)) continue;
      if (dateTo && (!anyDate || anyDate > dateTo)) continue;
      const fields = [
        r.serialNo,
        r.caseNo,
        r.result,
        r.justiceName,
        r.remarks,
        r.judgementDate,
        formatDateDMY(r.judgementDate),
        r.draftDate,
        formatDateDMY(r.draftDate),
        r.finalDate,
        formatDateDMY(r.finalDate),
        r.sentDate,
        formatDateDMY(r.sentDate),
      ];
      if (!fields.some(matchField)) continue;
      hits.push({
        module: 'VolumnBook',
        id: r.id,
        serialNo: r.serialNo,
        primaryTitle: r.caseNo,
        subtitle: r.justiceName ? `Justice: ${r.justiceName}` : 'Justice not assigned',
        dateLabel: r.judgementDate ? `Judgement ${formatDateDMY(r.judgementDate)}` : 'Date pending',
        resultLabel: r.result || 'Pending',
        remarks: r.remarks,
      });
    }
  }

  if ((moduleFilter === 'all' || moduleFilter === 'justice_schedule') && perms.has('justice_schedule.view')) {
    for (const r of state.justiceSchedule) {
      if (resultFilter || justiceFilter) continue;
      if (dateFrom && r.scheduleDate < dateFrom) continue;
      if (dateTo && r.scheduleDate > dateTo) continue;
      const fields = [
        r.serialNo,
        r.scheduleDate,
        formatDateDMY(r.scheduleDate),
        r.scheduleTime,
        r.venue,
        r.description,
        r.remarks,
      ];
      if (!fields.some(matchField)) continue;
      hits.push({
        module: 'JusticeSchedule',
        id: r.id,
        serialNo: r.serialNo,
        primaryTitle: r.venue,
        subtitle: r.description,
        dateLabel: `${formatDateDMY(r.scheduleDate)} · ${formatScheduleTime(r.scheduleTime, state.settings.timeFormat)}`,
        resultLabel: 'Scheduled',
        remarks: r.remarks,
      });
    }
  }

  res.json(paginate(hits, req.query.page, req.query.pageSize));
});

// ---------- Reports & Exports ----------
function buildReportPayload(moduleSlug: string, query: Record<string, unknown>): ReportPayload {
  const state = getStateSnapshot();
  const reportType = String(query.reportType ?? 'custom').trim();
  const dateFrom = parseAnyDateToIso(String(query.dateFrom ?? ''));
  const dateTo = parseAnyDateToIso(String(query.dateTo ?? ''));
  const resultFilter = String(query.result ?? '').trim();
  const justiceFilter = String(query.justiceName ?? '').trim();
  const caseFilter = String(query.caseNo ?? '').trim().toLowerCase();
  const today = getTodayIso();
  const monthPrefix = String(query.month ?? today.slice(0, 7)).slice(0, 7);
  const yearPrefix = String(query.year ?? today.slice(0, 4)).slice(0, 4);

  const generatedAt = new Date().toISOString();

  if (moduleSlug === 'court-dairy') {
    let rows = [...state.courtDairy];
    let title = 'CourtDairy Report';
    let subtitle = 'Complete Registry';

    if (reportType === 'daily') {
      const target = dateFrom || today;
      rows = rows.filter((r) => r.dairyDate === target || r.caseDate === target);
      subtitle = `Daily Report (${formatDateDMY(target)})`;
    } else if (reportType === 'monthly') {
      rows = rows.filter((r) => r.dairyDate.startsWith(monthPrefix) || r.caseDate.startsWith(monthPrefix));
      subtitle = `Monthly Report (${monthPrefix})`;
    } else if (reportType === 'yearly') {
      rows = rows.filter((r) => r.dairyDate.startsWith(yearPrefix) || r.caseDate.startsWith(yearPrefix));
      subtitle = `Yearly Report (${yearPrefix})`;
    } else if (reportType === 'case-wise' && caseFilter) {
      rows = rows.filter((r) => r.caseNumber.toLowerCase().includes(caseFilter));
      subtitle = `Case-wise Report (${query.caseNo})`;
    } else if (reportType === 'result-wise' && resultFilter) {
      rows = rows.filter((r) => r.result.toLowerCase() === resultFilter.toLowerCase());
      subtitle = `Result-wise Report (${resultFilter})`;
    } else {
      const inRange = (d: string) => {
        if (!d) return false;
        if (dateFrom && d < dateFrom) return false;
        if (dateTo && d > dateTo) return false;
        return true;
      };
      if (dateFrom || dateTo) rows = rows.filter((r) => inRange(r.dairyDate) || inRange(r.caseDate));
      if (resultFilter) rows = rows.filter((r) => r.result.toLowerCase() === resultFilter.toLowerCase());
      if (caseFilter) rows = rows.filter((r) => r.caseNumber.toLowerCase().includes(caseFilter));
      if (dateFrom || dateTo) subtitle = `Date Range: ${dateFrom ? formatDateDMY(dateFrom) : 'Start'} to ${dateTo ? formatDateDMY(dateTo) : 'Present'}`;
    }

    rows.sort((a, b) => a.dairyDate.localeCompare(b.dairyDate) || a.serialNo.localeCompare(b.serialNo));

    return {
      courtName: state.settings.courtName,
      divisionName: state.settings.divisionName,
      title,
      subtitle,
      generatedAt,
      headers: ['Serial No', 'Case Date', 'Case Number', 'Result', 'Dairy Date', 'Description', 'Remarks'],
      rows: rows.map((r) => [
        r.serialNo,
        formatDateDMY(r.caseDate),
        r.caseNumber,
        r.result,
        formatDateDMY(r.dairyDate),
        r.description || '—',
        r.remarks || '—',
      ]),
    };
  }

  if (moduleSlug === 'volume-book') {
    let rows = [...state.volumeBook];
    let title = 'VolumnBook Report';
    let subtitle = 'Complete Registry';

    if (reportType === 'daily') {
      const target = dateFrom || today;
      rows = rows.filter((r) => [r.judgementDate, r.draftDate, r.finalDate, r.sentDate].includes(target));
      subtitle = `Daily Report (${formatDateDMY(target)})`;
    } else if (reportType === 'monthly') {
      rows = rows.filter((r) =>
        [r.judgementDate, r.draftDate, r.finalDate, r.sentDate].some((d) => d && d.startsWith(monthPrefix)),
      );
      subtitle = `Monthly Report (${monthPrefix})`;
    } else if (reportType === 'yearly') {
      rows = rows.filter((r) =>
        [r.judgementDate, r.draftDate, r.finalDate, r.sentDate].some((d) => d && d.startsWith(yearPrefix)),
      );
      subtitle = `Yearly Report (${yearPrefix})`;
    } else if (reportType === 'justice-wise') {
      if (justiceFilter) rows = rows.filter((r) => r.justiceName.toLowerCase() === justiceFilter.toLowerCase());
      subtitle = justiceFilter ? `Justice-wise Report (${justiceFilter})` : 'Justice-wise Report (All Justices)';
    } else if (reportType === 'case-wise' && caseFilter) {
      rows = rows.filter((r) => r.caseNo.toLowerCase().includes(caseFilter));
      subtitle = `Case-wise Report (${query.caseNo})`;
    } else if (reportType === 'draft-pending') {
      rows = rows.filter((r) => !r.draftDate);
      subtitle = 'Pending Draft Report';
    } else if (reportType === 'final-pending') {
      rows = rows.filter((r) => !r.finalDate);
      subtitle = 'Pending Final Report';
    } else if (reportType === 'sent') {
      rows = rows.filter((r) => Boolean(r.sentDate));
      subtitle = 'Sent Records Report';
    } else {
      if (dateFrom) {
        rows = rows.filter((r) => {
          const anyDate = r.judgementDate || r.draftDate || r.finalDate || r.sentDate;
          return Boolean(anyDate) && anyDate >= dateFrom;
        });
      }
      if (dateTo) {
        rows = rows.filter((r) => {
          const anyDate = r.judgementDate || r.draftDate || r.finalDate || r.sentDate;
          return Boolean(anyDate) && anyDate <= dateTo;
        });
      }
      if (justiceFilter) rows = rows.filter((r) => r.justiceName.toLowerCase() === justiceFilter.toLowerCase());
      if (resultFilter) rows = rows.filter((r) => r.result.toLowerCase() === resultFilter.toLowerCase());
      if (caseFilter) rows = rows.filter((r) => r.caseNo.toLowerCase().includes(caseFilter));
      if (dateFrom || dateTo) subtitle = `Date Range: ${dateFrom ? formatDateDMY(dateFrom) : 'Start'} to ${dateTo ? formatDateDMY(dateTo) : 'Present'}`;
    }

    rows.sort((a, b) => a.serialNo.localeCompare(b.serialNo));

    return {
      courtName: state.settings.courtName,
      divisionName: state.settings.divisionName,
      title,
      subtitle,
      generatedAt,
      headers: ['Serial No', 'Case No', 'Result', 'Judgement Date', 'Draft Date', 'Final Date', 'Dispatch Date', 'Justice Name', 'Remarks'],
      rows: rows.map((r) => [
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
    };
  }

  if (moduleSlug === 'justice-schedule') {
    let rows = [...state.justiceSchedule];
    let title = 'JusticeSchedule Report';
    let subtitle = 'Complete Schedule';

    if (reportType === 'daily') {
      const target = dateFrom || today;
      rows = rows.filter((r) => r.scheduleDate === target);
      subtitle = `Daily Schedule (${formatDateDMY(target)})`;
    } else if (reportType === 'weekly') {
      const start = dateFrom || today;
      const end = addDaysIso(start, 6);
      rows = rows.filter((r) => r.scheduleDate >= start && r.scheduleDate <= end);
      subtitle = `Weekly Schedule (${formatDateDMY(start)} to ${formatDateDMY(end)})`;
    } else if (reportType === 'monthly') {
      rows = rows.filter((r) => r.scheduleDate.startsWith(monthPrefix));
      subtitle = `Monthly Schedule (${monthPrefix})`;
    } else {
      if (dateFrom) rows = rows.filter((r) => r.scheduleDate >= dateFrom);
      if (dateTo) rows = rows.filter((r) => r.scheduleDate <= dateTo);
      if (dateFrom || dateTo) subtitle = `Date Range: ${dateFrom ? formatDateDMY(dateFrom) : 'Start'} to ${dateTo ? formatDateDMY(dateTo) : 'Present'}`;
    }

    rows.sort((a, b) => `${a.scheduleDate} ${a.scheduleTime}`.localeCompare(`${b.scheduleDate} ${b.scheduleTime}`));

    return {
      courtName: state.settings.courtName,
      divisionName: state.settings.divisionName,
      title,
      subtitle,
      generatedAt,
      headers: ['Serial No', 'Date', 'Time', 'Venue', 'Description', 'Remarks'],
      rows: rows.map((r) => [
        r.serialNo,
        formatDateDMY(r.scheduleDate),
        formatScheduleTime(r.scheduleTime, state.settings.timeFormat),
        r.venue,
        r.description,
        r.remarks || '—',
      ]),
    };
  }

  throw Object.assign(new Error('Invalid report module.'), { status: 400 });
}

app.get('/api/reports/:module', requireAuth, requirePermission('reports.view'), (req, res, next) => {
  try {
    const report = buildReportPayload(req.params.module, req.query as Record<string, unknown>);
    const state = getStateSnapshot();
    res.json({
      ...report,
      facets: {
        justices: Array.from(new Set(state.volumeBook.map((r) => r.justiceName).filter(Boolean))).sort(),
        results: Array.from(
          new Set([...state.courtDairy.map((r) => r.result), ...state.volumeBook.map((r) => r.result)].filter(Boolean)),
        ).sort(),
      },
    });
  } catch (err) {
    next(err);
  }
});

app.get('/api/reports/:module/export', requireAuth, requirePermission('reports.export'), async (req: AuthedRequest, res, next) => {
  try {
    const moduleSlug = req.params.module;
    const format = String(req.query.format ?? 'pdf').toLowerCase();
    const report = buildReportPayload(moduleSlug, req.query as Record<string, unknown>);
    const stamp = getTodayIso();
    const baseName = `cms-${moduleSlug}-${stamp}`;

    const ip = getClientIp(req);
    await runTransaction((state) => {
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'EXPORT',
        moduleName: 'Reports',
        recordId: moduleSlug,
        description: `Exported ${report.title} (${report.subtitle}) as ${format.toUpperCase()} (${report.rows.length} rows).`,
        ipAddress: ip,
      });
    });

    if (format === 'csv') {
      const buf = generateCsvBuffer(report);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.csv"`);
      res.send(buf);
      return;
    }
    if (format === 'xlsx') {
      const buf = await generateExcelBuffer(report);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.xlsx"`);
      res.send(buf);
      return;
    }
    if (format === 'docx') {
      const buf = await generateDocxBuffer(report);
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.docx"`);
      res.send(buf);
      return;
    }
    if (format === 'pdf') {
      const buf = await generatePdfBuffer(report);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${baseName}.pdf"`);
      res.send(buf);
      return;
    }

    res.status(400).json({ error: 'Unsupported export format. Use pdf, xlsx, docx, or csv.' });
  } catch (err) {
    next(err);
  }
});

// ---------- Roles & Users ----------
app.get('/api/roles', requireAuth, (_req, res) => {
  const state = getStateSnapshot();
  res.json({ roles: state.roles, allPermissions: ALL_PERMISSIONS });
});

app.put('/api/roles/:id', requireAuth, requirePermission('users.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid role ID.' });
      return;
    }
    const parsed = updateRolePermissionsSchema.parse(req.body);
    const validPerms = parsed.permissions.filter((p): p is PermissionName =>
      ALL_PERMISSIONS.includes(p as PermissionName),
    );
    if (validPerms.length === 0) {
      res.status(400).json({ error: 'At least one valid permission must be selected for a role.' });
      return;
    }
    const ip = getClientIp(req);

    const updatedRole = await runTransaction((state) => {
      const role = state.roles.find((r) => r.id === id);
      if (!role) throw Object.assign(new Error('Role not found.'), { status: 404 });
      if (role.roleName === 'Super Admin') {
        throw Object.assign(new Error('Super Admin permissions cannot be restricted.'), { status: 400 });
      }
      if (parsed.description) role.description = parsed.description;
      role.permissions = Array.from(new Set(validPerms));
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'UPDATE',
        moduleName: 'Roles',
        recordId: String(role.id),
        description: `Updated permissions for role "${role.roleName}".`,
        ipAddress: ip,
      });
      return role;
    });

    res.json(updatedRole);
  } catch (err) {
    next(err);
  }
});

app.get('/api/users', requireAuth, requirePermission('users.manage'), (_req, res) => {
  const state = getStateSnapshot();
  const users = state.users.map((u) => toPublicUser(u, state.roles));
  res.json({ users, roles: state.roles });
});

app.post('/api/users', requireAuth, requirePermission('users.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = createUserSchema.parse(req.body);
    const ip = getClientIp(req);

    const created = await runTransaction((state) => {
      if (state.users.some((u) => u.username.toLowerCase() === parsed.username)) {
        throw Object.assign(new Error('Username is already taken.'), { status: 409 });
      }
      if (state.users.some((u) => u.email.toLowerCase() === parsed.email)) {
        throw Object.assign(new Error('Email address is already registered.'), { status: 409 });
      }
      if (!state.roles.some((r) => r.id === parsed.roleId)) {
        throw Object.assign(new Error('Selected role does not exist.'), { status: 400 });
      }
      // Only Super Admin can create another Super Admin
      if (parsed.roleId === 1 && req.authUser!.roleName !== 'Super Admin') {
        throw Object.assign(new Error('Only a Super Admin can assign the Super Admin role.'), { status: 403 });
      }

      const now = new Date().toISOString();
      state.sequences.user += 1;
      const newUser = {
        id: state.sequences.user,
        fullName: parsed.fullName,
        username: parsed.username,
        email: parsed.email,
        passwordHash: hashPassword(parsed.password),
        roleId: parsed.roleId,
        isActive: parsed.isActive,
        lastLogin: null,
        createdAt: now,
        updatedAt: now,
      };
      state.users.push(newUser);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'CREATE',
        moduleName: 'User Management',
        recordId: String(newUser.id),
        description: `Created user account "${newUser.username}" (${state.roles.find((r) => r.id === newUser.roleId)?.roleName}).`,
        ipAddress: ip,
      });
      return toPublicUser(newUser, state.roles);
    });

    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

app.put('/api/users/:id', requireAuth, requirePermission('users.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    const parsed = updateUserSchema.parse(req.body);
    const ip = getClientIp(req);

    const updated = await runTransaction((state) => {
      const user = state.users.find((u) => u.id === id);
      if (!user) throw Object.assign(new Error('User not found.'), { status: 404 });

      if (user.roleId === 1 && req.authUser!.roleName !== 'Super Admin') {
        throw Object.assign(new Error('Only a Super Admin can modify a Super Admin account.'), { status: 403 });
      }
      if (parsed.roleId !== undefined && parsed.roleId === 1 && req.authUser!.roleName !== 'Super Admin') {
        throw Object.assign(new Error('Only a Super Admin can assign the Super Admin role.'), { status: 403 });
      }
      if (id === req.authUser!.id && parsed.isActive === false) {
        throw Object.assign(new Error('You cannot deactivate your own account.'), { status: 400 });
      }
      if (user.roleId === 1 && (parsed.isActive === false || (parsed.roleId && parsed.roleId !== 1))) {
        const activeSupers = state.users.filter((u) => u.roleId === 1 && u.isActive);
        if (activeSupers.length <= 1) {
          throw Object.assign(new Error('At least one active Super Admin account must remain.'), { status: 400 });
        }
      }
      if (parsed.email && state.users.some((u) => u.id !== id && u.email.toLowerCase() === parsed.email!.toLowerCase())) {
        throw Object.assign(new Error('Email address is already in use.'), { status: 409 });
      }

      if (parsed.fullName !== undefined) user.fullName = parsed.fullName;
      if (parsed.email !== undefined) user.email = parsed.email;
      if (parsed.roleId !== undefined) user.roleId = parsed.roleId;
      if (parsed.isActive !== undefined) user.isActive = parsed.isActive;
      if (parsed.resetPassword) {
        user.passwordHash = hashPassword(parsed.resetPassword);
        user.resetCodeHash = null;
        user.resetCodeExpiresAt = null;
        user.passwordChangedAt = Date.now();
      }
      user.updatedAt = new Date().toISOString();

      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'UPDATE',
        moduleName: 'User Management',
        recordId: String(user.id),
        description: `Updated user account "${user.username}"${parsed.resetPassword ? ' (password reset)' : ''}.`,
        ipAddress: ip,
      });
      return toPublicUser(user, state.roles);
    });

    res.json(updated);
  } catch (err) {
    next(err);
  }
});

app.delete('/api/users/:id', requireAuth, requirePermission('users.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    if (id === req.authUser!.id) {
      res.status(400).json({ error: 'You cannot delete your own account.' });
      return;
    }
    const ip = getClientIp(req);
    await runTransaction((state) => {
      const idx = state.users.findIndex((u) => u.id === id);
      if (idx === -1) throw Object.assign(new Error('User not found.'), { status: 404 });
      const target = state.users[idx];
      if (target.roleId === 1 && req.authUser!.roleName !== 'Super Admin') {
        throw Object.assign(new Error('Only a Super Admin can delete a Super Admin account.'), { status: 403 });
      }
      if (target.roleId === 1) {
        const supers = state.users.filter((u) => u.roleId === 1);
        if (supers.length <= 1) {
          throw Object.assign(new Error('Cannot delete the only Super Admin account.'), { status: 400 });
        }
      }
      state.users.splice(idx, 1);
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'DELETE',
        moduleName: 'User Management',
        recordId: String(target.id),
        description: `Deleted user account "${target.username}".`,
        ipAddress: ip,
      });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// ---------- Activity Logs ----------
app.get('/api/activity-logs', requireAuth, requirePermission('logs.view'), (req, res) => {
  const state = getStateSnapshot();
  const search = String(req.query.search ?? '').trim();
  const moduleName = String(req.query.moduleName ?? '').trim();
  const action = String(req.query.action ?? '').trim();

  const filtered = state.activityLogs.filter((l) => {
    if (moduleName && l.moduleName.toLowerCase() !== moduleName.toLowerCase()) return false;
    if (action && l.action.toLowerCase() !== action.toLowerCase()) return false;
    if (search && !matchesText([l.userName, l.action, l.moduleName, l.recordId, l.description, l.ipAddress], search)) {
      return false;
    }
    return true;
  });

  const modules = Array.from(new Set(state.activityLogs.map((l) => l.moduleName))).sort();
  const actions = Array.from(new Set(state.activityLogs.map((l) => l.action))).sort();

  res.json({
    ...paginate(filtered, req.query.page, req.query.pageSize || 25),
    facets: { modules, actions },
  });
});

app.delete('/api/activity-logs/:id', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.roleName !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can remove activity logs.' });
      return;
    }
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid activity log ID.' });
      return;
    }
    await runTransaction((state) => {
      const idx = state.activityLogs.findIndex((l) => l.id === id);
      if (idx === -1) {
        throw Object.assign(new Error('Activity log entry not found.'), { status: 404 });
      }
      state.activityLogs.splice(idx, 1);
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/activity-logs', requireAuth, async (req: AuthedRequest, res, next) => {
  try {
    if (req.authUser!.roleName !== 'Super Admin') {
      res.status(403).json({ error: 'Only a Super Admin can remove activity logs.' });
      return;
    }
    const removed = await runTransaction((state) => {
      const count = state.activityLogs.length;
      state.activityLogs = [];
      return count;
    });
    res.json({ success: true, removed });
  } catch (err) {
    next(err);
  }
});

// ---------- Settings ----------
app.get('/api/settings', requireAuth, (_req, res) => {
  const state = getStateSnapshot();
  res.json(state.settings);
});

app.put('/api/settings', requireAuth, requirePermission('settings.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = settingsSchema.parse(req.body);
    const ip = getClientIp(req);
    const nextSettings = await runTransaction((state) => {
      state.settings = {
        ...state.settings,
        courtName: parsed.courtName,
        divisionName: parsed.divisionName,
        address: parsed.address,
        timeFormat: parsed.timeFormat,
        dateFormat: 'DD-MM-YYYY',
        sessionTimeoutHours: parsed.sessionTimeoutHours,
        serialPrefixCourtDairy: parsed.serialPrefixCourtDairy.toUpperCase(),
        serialPrefixVolumeBook: parsed.serialPrefixVolumeBook.toUpperCase(),
        serialPrefixJusticeSchedule: parsed.serialPrefixJusticeSchedule.toUpperCase(),
        enforceVolumeDateSequence: parsed.enforceVolumeDateSequence,
        printPaperSize: parsed.printPaperSize ?? state.settings.printPaperSize ?? 'A4',
        printOrientation: parsed.printOrientation ?? state.settings.printOrientation ?? 'auto',
        printMarginMm: parsed.printMarginMm ?? state.settings.printMarginMm ?? 12,
        printFontSizePt: parsed.printFontSizePt ?? state.settings.printFontSizePt ?? 10,
        printHeaderStyle: parsed.printHeaderStyle ?? state.settings.printHeaderStyle ?? 'official',
        printHeaderColor: parsed.printHeaderColor ?? state.settings.printHeaderColor ?? 'navy',
        printShowHeader: parsed.printShowHeader ?? state.settings.printShowHeader ?? true,
        printHeaderTitle: parsed.printHeaderTitle ?? state.settings.printHeaderTitle ?? '',
        printHeaderSubtitle: parsed.printHeaderSubtitle ?? state.settings.printHeaderSubtitle ?? '',
        printHeaderNote: parsed.printHeaderNote ?? state.settings.printHeaderNote ?? '',
        printHeaderAlign: parsed.printHeaderAlign ?? state.settings.printHeaderAlign ?? 'center',
        printHeaderTitleSizePt: parsed.printHeaderTitleSizePt ?? state.settings.printHeaderTitleSizePt ?? 16,
        printHeaderUppercase: parsed.printHeaderUppercase ?? state.settings.printHeaderUppercase ?? false,
        printHeaderBorderStyle: parsed.printHeaderBorderStyle ?? state.settings.printHeaderBorderStyle ?? 'solid',
        printHeaderBorderWidthPx: parsed.printHeaderBorderWidthPx ?? state.settings.printHeaderBorderWidthPx ?? 2,
        printHeaderBgColor: parsed.printHeaderBgColor ?? state.settings.printHeaderBgColor ?? '',
        printHeaderTextColor: parsed.printHeaderTextColor ?? state.settings.printHeaderTextColor ?? '',
        printHeaderPaddingMm: parsed.printHeaderPaddingMm ?? state.settings.printHeaderPaddingMm ?? 4,
        printHeaderShowLogo: parsed.printHeaderShowLogo ?? state.settings.printHeaderShowLogo ?? false,
        printHeaderShowDocTitle: parsed.printHeaderShowDocTitle ?? state.settings.printHeaderShowDocTitle ?? true,
        printHeaderShowMeta: parsed.printHeaderShowMeta ?? state.settings.printHeaderShowMeta ?? true,
        printShowAddress: parsed.printShowAddress ?? state.settings.printShowAddress ?? true,
        printShowTimestamp: parsed.printShowTimestamp ?? state.settings.printShowTimestamp ?? true,
        printShowSignatures: parsed.printShowSignatures ?? state.settings.printShowSignatures ?? true,
        printShowRowStriping: parsed.printShowRowStriping ?? state.settings.printShowRowStriping ?? true,
        printSignatureLeft: parsed.printSignatureLeft ?? state.settings.printSignatureLeft ?? 'Prepared By',
        printSignatureRight: parsed.printSignatureRight ?? state.settings.printSignatureRight ?? 'Verified / Registrar',
        printShowFooter: parsed.printShowFooter ?? state.settings.printShowFooter ?? true,
        printFooterText: parsed.printFooterText ?? state.settings.printFooterText ?? '',
        printFooterLeft: parsed.printFooterLeft ?? state.settings.printFooterLeft ?? '',
        printFooterCenter: parsed.printFooterCenter ?? state.settings.printFooterCenter ?? '',
        printFooterRight: parsed.printFooterRight ?? state.settings.printFooterRight ?? '',
        printFooterAlign: parsed.printFooterAlign ?? state.settings.printFooterAlign ?? 'split',
        printFooterFontSizePt: parsed.printFooterFontSizePt ?? state.settings.printFooterFontSizePt ?? 8,
        printFooterBorderStyle: parsed.printFooterBorderStyle ?? state.settings.printFooterBorderStyle ?? 'solid',
        printFooterBorderWidthPx: parsed.printFooterBorderWidthPx ?? state.settings.printFooterBorderWidthPx ?? 1,
        printFooterBgColor: parsed.printFooterBgColor ?? state.settings.printFooterBgColor ?? '',
        printFooterTextColor: parsed.printFooterTextColor ?? state.settings.printFooterTextColor ?? '',
        printFooterPaddingMm: parsed.printFooterPaddingMm ?? state.settings.printFooterPaddingMm ?? 2,
        printFooterShowPageNumber: parsed.printFooterShowPageNumber ?? state.settings.printFooterShowPageNumber ?? true,
        printFooterRepeatOnPages: parsed.printFooterRepeatOnPages ?? state.settings.printFooterRepeatOnPages ?? false,
      };
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'UPDATE',
        moduleName: 'Settings',
        recordId: 'global',
        description: 'Updated court office and system preferences.',
        ipAddress: ip,
      });
      return state.settings;
    });
    res.json(nextSettings);
  } catch (err) {
    next(err);
  }
});

// ---------- Database Backup & Restore ----------
let autoBackupInFlight = false;

async function executeScheduledAutoBackup(actorName: string, ipAddress: string, actorId: number | null) {
  if (autoBackupInFlight) {
    throw Object.assign(new Error('An auto backup is already running.'), { status: 409 });
  }
  autoBackupInFlight = true;
  try {
    const state = getStateSnapshot();
    const cfg = state.autoBackup;
    const safeLoc = sanitizeBackupLocation(cfg.location);
    const meta = createBackupSnapshot(actorName, 'auto', safeLoc);
    const pruned = pruneAutoBackups(safeLoc, cfg.retentionCount);
    const now = new Date();
    const nextRunAt = computeNextAutoBackupRun(cfg, now);

    const updated = await runTransaction((txState) => {
      txState.autoBackup.lastRunAt = meta.createdAt;
      txState.autoBackup.lastRunFile = meta.filename;
      txState.autoBackup.lastRunStatus = 'success';
      txState.autoBackup.lastRunError = null;
      txState.autoBackup.nextRunAt = nextRunAt;
      addActivityLog(txState, {
        userId: actorId,
        userName: actorName,
        action: 'AUTO_BACKUP',
        moduleName: 'Database Backup',
        recordId: meta.id,
        description: `Auto backup saved to ${formatDisplayBackupLocation(safeLoc)} (${meta.filename})${pruned > 0 ? `, pruned ${pruned} old auto backup(s)` : ''}.`,
        ipAddress,
      });
      return { ...txState.autoBackup };
    });

    return { meta, pruned, autoBackup: updated };
  } catch (err) {
    const safeMsg = err instanceof Error ? err.message : 'Auto backup failed.';
    const now = new Date();
    try {
      await runTransaction((txState) => {
        txState.autoBackup.lastRunAt = now.toISOString();
        txState.autoBackup.lastRunStatus = 'error';
        txState.autoBackup.lastRunError = safeMsg.slice(0, 240);
        txState.autoBackup.nextRunAt = computeNextAutoBackupRun(txState.autoBackup, now);
        addActivityLog(txState, {
          userId: actorId,
          userName: actorName,
          action: 'AUTO_BACKUP_ERROR',
          moduleName: 'Database Backup',
          recordId: 'auto-backup',
          description: `Auto backup failed: ${safeMsg.slice(0, 240)}`,
          ipAddress,
        });
      });
    } catch {
      // ignore secondary log failure
    }
    throw err;
  } finally {
    autoBackupInFlight = false;
  }
}

function startAutoBackupScheduler() {
  const tick = async () => {
    if (autoBackupInFlight) return;
    try {
      const state = getStateSnapshot();
      const cfg = state.autoBackup;
      if (!cfg.enabled) return;
      const now = new Date();
      if (!cfg.nextRunAt) {
        const nextRunAt = computeNextAutoBackupRun(cfg, now);
        await runTransaction((txState) => {
          txState.autoBackup.nextRunAt = nextRunAt;
        });
        return;
      }
      const dueAt = Date.parse(cfg.nextRunAt);
      if (Number.isFinite(dueAt) && now.getTime() >= dueAt) {
        await executeScheduledAutoBackup('Auto Backup', 'server', null);
      }
    } catch (err) {
      console.error('Scheduled auto backup failed:', err instanceof Error ? err.message : err);
    }
  };

  const timer = setInterval(() => {
    void tick();
  }, 30000);
  if (typeof timer.unref === 'function') timer.unref();
}

app.get('/api/backups', requireAuth, requirePermission('backup.manage'), (_req, res) => {
  const state = getStateSnapshot();
  res.json({
    backups: listBackups(),
    storage: getStorageInfo(),
    autoBackup: {
      ...state.autoBackup,
      displayLocation: formatDisplayBackupLocation(state.autoBackup.location),
    },
    locations: listBackupLocations(),
    counts: {
      courtDairy: state.courtDairy.length,
      volumeBook: state.volumeBook.length,
      justiceSchedule: state.justiceSchedule.length,
      users: state.users.length,
      activityLogs: state.activityLogs.length,
    },
  });
});

app.get('/api/backups/auto-config', requireAuth, requirePermission('backup.manage'), (_req, res) => {
  const state = getStateSnapshot();
  res.json({
    autoBackup: {
      ...state.autoBackup,
      displayLocation: formatDisplayBackupLocation(state.autoBackup.location),
    },
    locations: listBackupLocations(),
  });
});

app.put('/api/backups/auto-config', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const parsed = autoBackupConfigSchema.parse(req.body);
    const { location: safeLoc, displayPath } = resolveBackupDir(parsed.location, true);
    const nextRunAt = computeNextAutoBackupRun(
      {
        enabled: parsed.enabled,
        frequency: parsed.frequency,
        time: parsed.time,
        dayOfWeek: parsed.dayOfWeek,
      },
      new Date(),
    );
    const ip = getClientIp(req);

    const saved = await runTransaction((state) => {
      state.autoBackup = {
        ...state.autoBackup,
        enabled: parsed.enabled,
        frequency: parsed.frequency,
        time: parsed.time,
        dayOfWeek: parsed.dayOfWeek,
        location: safeLoc,
        retentionCount: parsed.retentionCount,
        nextRunAt,
      };
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'SETTINGS',
        moduleName: 'Database Backup',
        recordId: 'auto-backup',
        description: parsed.enabled
          ? `Updated Auto Backup: ${parsed.frequency} at ${parsed.time} → ${displayPath} (keep last ${parsed.retentionCount}).`
          : `Disabled Auto Backup schedule (saved location: ${displayPath}).`,
        ipAddress: ip,
      });
      return { ...state.autoBackup };
    });

    res.json({
      autoBackup: {
        ...saved,
        displayLocation: displayPath,
      },
      locations: listBackupLocations(),
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/backups/auto-run', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const result = await executeScheduledAutoBackup(
      req.authUser!.fullName,
      getClientIp(req),
      req.authUser!.id,
    );
    res.status(201).json({
      meta: result.meta,
      pruned: result.pruned,
      autoBackup: {
        ...result.autoBackup,
        displayLocation: formatDisplayBackupLocation(result.autoBackup.location),
      },
    });
  } catch (err) {
    next(err);
  }
});

app.post('/api/backups', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const label = String(req.body?.label ?? 'manual');
    const rawLocation = typeof req.body?.location === 'string' ? req.body.location : getStateSnapshot().autoBackup.location;
    const safeLoc = sanitizeBackupLocation(rawLocation);
    const ip = getClientIp(req);
    const meta = createBackupSnapshot(req.authUser!.fullName, label, safeLoc);
    await runTransaction((state) => {
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'BACKUP',
        moduleName: 'Database Backup',
        recordId: meta.id,
        description: `Created database backup snapshot ${meta.filename} in ${formatDisplayBackupLocation(safeLoc)}.`,
        ipAddress: ip,
      });
    });
    res.status(201).json(meta);
  } catch (err) {
    next(err);
  }
});

app.get('/api/backups/export-live', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const trigger = req.query.trigger === 'auto' ? 'auto' : 'manual';
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;
    const filename = `cms-local-backup-${stamp}.json`;
    const envelope = buildBackupEnvelope(req.authUser!.fullName, '');
    const payload = JSON.stringify(envelope, null, 2);

    await runTransaction((state) => {
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: trigger === 'auto' ? 'AUTO_BACKUP' : 'BACKUP',
        moduleName: 'Database Backup',
        recordId: filename,
        description:
          trigger === 'auto'
            ? `Saved automatic backup ${filename} to user's local drive.`
            : `Saved database backup ${filename} to user's local drive.`,
        ipAddress: getClientIp(req),
      });
    });

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(payload);
  } catch (err) {
    next(err);
  }
});

app.get('/api/backups/:id/download', requireAuth, requirePermission('backup.manage'), (req, res, next) => {
  try {
    const fullPath = resolveBackupPath(req.params.id);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Backup file not found.' });
      return;
    }
    res.download(fullPath, path.basename(fullPath));
  } catch (err) {
    next(err);
  }
});

app.post('/api/backups/:id/restore', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const fullPath = resolveBackupPath(req.params.id);
    if (!fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Backup file not found.' });
      return;
    }
    const raw = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
    const validated = validateBackupPayload(raw);
    await restoreFromState(validated, req.authUser!.fullName, getClientIp(req));
    res.json({ success: true, message: 'Database restored successfully. A pre-restore safety snapshot was saved.' });
  } catch (err) {
    next(err);
  }
});

app.post('/api/backups/upload-restore', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const payload = req.body?.backup;
    const validated = validateBackupPayload(payload);
    await restoreFromState(validated, req.authUser!.fullName, getClientIp(req));
    res.json({ success: true, message: 'Database restored from uploaded snapshot. A pre-restore safety snapshot was saved.' });
  } catch (err) {
    next(err);
  }
});

app.delete('/api/backups/:id', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    deleteBackupFile(req.params.id);
    const ip = getClientIp(req);
    await runTransaction((state) => {
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'DELETE',
        moduleName: 'Database Backup',
        recordId: req.params.id,
        description: `Deleted backup snapshot ${req.params.id}.`,
        ipAddress: ip,
      });
    });
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// Table-level export, import, and reset for CourtDairy, VolumnBook, and Justice Schedule
type ManagedTableSlug = 'court-dairy' | 'volume-book' | 'justice-schedule';

const TABLE_LABELS: Record<ManagedTableSlug, string> = {
  'court-dairy': 'CourtDairy',
  'volume-book': 'VolumnBook',
  'justice-schedule': 'Justice Schedule',
};

function isManagedTable(slug: string): slug is ManagedTableSlug {
  return slug === 'court-dairy' || slug === 'volume-book' || slug === 'justice-schedule';
}

app.get('/api/backups/tables/:table/export', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const table = req.params.table;
    if (!isManagedTable(table)) {
      res.status(400).json({ error: 'Invalid table name. Use court-dairy, volume-book, or justice-schedule.' });
      return;
    }
    const format = String(req.query.format ?? 'json').toLowerCase() === 'csv' ? 'csv' : 'json';
    const state = getStateSnapshot();
    const stamp = getTodayIso();
    const ip = getClientIp(req);

    const rows =
      table === 'court-dairy'
        ? state.courtDairy
        : table === 'volume-book'
          ? state.volumeBook
          : state.justiceSchedule;

    await runTransaction((draft) => {
      addActivityLog(draft, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'EXPORT',
        moduleName: 'Database Backup',
        recordId: table,
        description: `Exported ${TABLE_LABELS[table]} table (${rows.length} row(s)) as ${format.toUpperCase()}.`,
        ipAddress: ip,
      });
    });

    if (format === 'json') {
      const payload = {
        app: 'CMS-System',
        table,
        exportedAt: new Date().toISOString(),
        exportedBy: req.authUser!.fullName,
        count: rows.length,
        records: rows,
      };
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="cms-${table}-${stamp}.json"`);
      res.send(JSON.stringify(payload, null, 2));
      return;
    }

    let csvText = '';
    if (table === 'court-dairy') {
      csvText = buildCsv(
        ['Serial No', 'Case Date', 'Case Number', 'Result', 'Dairy Date', 'Description', 'Remarks'],
        state.courtDairy.map((r) => [
          r.serialNo,
          formatDateDMY(r.caseDate),
          r.caseNumber,
          r.result,
          formatDateDMY(r.dairyDate),
          r.description,
          r.remarks,
        ]),
      );
    } else if (table === 'volume-book') {
      csvText = buildCsv(
        ['Serial No', 'Case No', 'Result', 'Judgement Date', 'Draft Date', 'Final Date', 'Dispatch Date', 'Justice Name', 'Remarks'],
        state.volumeBook.map((r) => [
          r.serialNo,
          r.caseNo,
          r.result,
          r.judgementDate ? formatDateDMY(r.judgementDate) : '',
          r.draftDate ? formatDateDMY(r.draftDate) : '',
          r.finalDate ? formatDateDMY(r.finalDate) : '',
          r.sentDate ? formatDateDMY(r.sentDate) : '',
          r.justiceName,
          r.remarks,
        ]),
      );
    } else {
      csvText = buildCsv(
        ['Serial No', 'Date', 'Time', 'Venue', 'Description', 'Remarks'],
        state.justiceSchedule.map((r) => [
          r.serialNo,
          formatDateDMY(r.scheduleDate),
          r.scheduleTime,
          r.venue,
          r.description,
          r.remarks,
        ]),
      );
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="cms-${table}-${stamp}.csv"`);
    res.send(Buffer.from('\uFEFF' + csvText, 'utf8'));
  } catch (err) {
    next(err);
  }
});

app.post('/api/backups/tables/:table/import', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const table = req.params.table;
    if (!isManagedTable(table)) {
      res.status(400).json({ error: 'Invalid table name.' });
      return;
    }
    const format = String(req.body?.format ?? 'json').toLowerCase() === 'csv' ? 'csv' : 'json';
    const mode = String(req.body?.mode ?? 'append') === 'replace' ? 'replace' : 'append';
    const content = String(req.body?.content ?? '');
    if (!content.trim()) {
      res.status(400).json({ error: 'Uploaded file content is empty.' });
      return;
    }

    let rawRecords: Array<Record<string, unknown>> = [];
    if (format === 'json') {
      let parsedJson: unknown;
      try {
        parsedJson = JSON.parse(content);
      } catch {
        res.status(400).json({ error: 'Invalid JSON file format.' });
        return;
      }
      if (Array.isArray(parsedJson)) {
        rawRecords = parsedJson as Array<Record<string, unknown>>;
      } else if (
        parsedJson &&
        typeof parsedJson === 'object' &&
        Array.isArray((parsedJson as { records?: unknown }).records)
      ) {
        rawRecords = (parsedJson as { records: Array<Record<string, unknown>> }).records;
      } else {
        res.status(400).json({ error: 'JSON file must contain an array of records or a "records" array.' });
        return;
      }
    } else {
      const parsed = parseCsv(content);
      rawRecords = parsed.rows;
    }

    if (rawRecords.length === 0) {
      res.status(400).json({ error: 'No records found in the uploaded file.' });
      return;
    }
    if (rawRecords.length > 5000) {
      res.status(400).json({ error: 'Maximum 5,000 records per table import.' });
      return;
    }

    // Always capture a safety backup before replacing a table
    if (mode === 'replace') {
      createBackupSnapshot(req.authUser!.fullName, `pre-import-${table}`);
    }

    const ip = getClientIp(req);
    const result = await runTransaction((state) => {
      const errors: string[] = [];
      const validCourtDairy: ReturnType<typeof courtDairySchema.parse>[] = [];
      const validVolumeBook: ReturnType<typeof volumeBookSchema.parse>[] = [];
      const validJusticeSchedule: ReturnType<typeof justiceScheduleSchema.parse>[] = [];

      // Validate all rows BEFORE clearing any existing data on replace
      rawRecords.forEach((raw, idx) => {
        const lineNo = format === 'csv' ? idx + 2 : idx + 1;
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
          errors.push(`Row ${lineNo}: Expected an object record.`);
          return;
        }
        const pick = (...keys: string[]): string => {
          for (const k of keys) {
            const v = raw[k];
            if (v !== undefined && v !== null && String(v).trim() !== '') {
              return String(v).trim();
            }
          }
          return '';
        };

        if (table === 'court-dairy') {
          const check = courtDairySchema.safeParse({
            caseDate: pick('caseDate', 'Case Date', 'case_date'),
            caseNumber: pick('caseNumber', 'Case Number', 'case_number'),
            result: pick('result', 'Result'),
            dairyDate: pick('dairyDate', 'Dairy Date', 'dairy_date'),
            description: pick('description', 'Description'),
            remarks: pick('remarks', 'Remarks'),
            allowDuplicate: true,
          });
          if (!check.success) {
            errors.push(`Row ${lineNo}: ${formatZodError(check.error)}`);
            return;
          }
          validCourtDairy.push(check.data);
        } else if (table === 'volume-book') {
          const check = volumeBookSchema.safeParse({
            caseNo: pick('caseNo', 'Case No', 'Case Number', 'case_no'),
            result: pick('result', 'Result'),
            judgementDate: pick('judgementDate', 'Judgement Date', 'judgement_date'),
            draftDate: pick('draftDate', 'Draft Date', 'draft_date'),
            finalDate: pick('finalDate', 'Final Date', 'final_date'),
            sentDate: pick('sentDate', 'Dispatch Date', 'Sent Date', 'sent_date'),
            justiceName: pick('justiceName', 'Justice Name', 'justice_name'),
            remarks: pick('remarks', 'Remarks'),
            allowDuplicate: true,
          });
          if (!check.success) {
            errors.push(`Row ${lineNo}: ${formatZodError(check.error)}`);
            return;
          }
          const seqError = checkVolumeSequence(state.settings.enforceVolumeDateSequence, check.data);
          if (seqError) {
            errors.push(`Row ${lineNo}: ${seqError}`);
            return;
          }
          validVolumeBook.push(check.data);
        } else {
          const check = justiceScheduleSchema.safeParse({
            scheduleDate: pick('scheduleDate', 'Date', 'schedule_date'),
            scheduleTime: pick('scheduleTime', 'Time', 'schedule_time') || '10:00',
            venue: pick('venue', 'Venue'),
            description: pick('description', 'Description'),
            remarks: pick('remarks', 'Remarks'),
          });
          if (!check.success) {
            errors.push(`Row ${lineNo}: ${formatZodError(check.error)}`);
            return;
          }
          validJusticeSchedule.push(check.data);
        }
      });

      const imported =
        table === 'court-dairy'
          ? validCourtDairy.length
          : table === 'volume-book'
            ? validVolumeBook.length
            : validJusticeSchedule.length;

      if (mode === 'replace' && imported === 0) {
        throw Object.assign(
          new Error(`No valid rows found to replace ${TABLE_LABELS[table]}. Existing records were kept intact.`),
          { status: 400 },
        );
      }

      if (mode === 'replace') {
        if (table === 'court-dairy') {
          state.courtDairy = [];
          state.sequences.serialCourtDairy = 0;
        } else if (table === 'volume-book') {
          state.volumeBook = [];
          state.sequences.serialVolumeBook = 0;
        } else {
          state.justiceSchedule = [];
          state.sequences.serialJusticeSchedule = 0;
        }
      }

      const now = new Date().toISOString();
      if (table === 'court-dairy') {
        for (const data of validCourtDairy) {
          state.sequences.courtDairy += 1;
          state.sequences.serialCourtDairy += 1;
          state.courtDairy.push({
            id: state.sequences.courtDairy,
            serialNo: formatSerial(state.settings.serialPrefixCourtDairy, state.sequences.serialCourtDairy, data.dairyDate),
            caseDate: data.caseDate,
            caseNumber: data.caseNumber,
            result: data.result,
            dairyDate: data.dairyDate,
            description: data.description,
            remarks: data.remarks,
            createdBy: req.authUser!.id,
            updatedBy: req.authUser!.id,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else if (table === 'volume-book') {
        for (const data of validVolumeBook) {
          state.sequences.volumeBook += 1;
          state.sequences.serialVolumeBook += 1;
          state.volumeBook.push({
            id: state.sequences.volumeBook,
            serialNo: formatSerial(
              state.settings.serialPrefixVolumeBook,
              state.sequences.serialVolumeBook,
              data.judgementDate || undefined,
            ),
            caseNo: data.caseNo,
            result: data.result,
            judgementDate: data.judgementDate,
            draftDate: data.draftDate,
            finalDate: data.finalDate,
            sentDate: data.sentDate,
            remarks: data.remarks,
            justiceName: data.justiceName,
            createdBy: req.authUser!.id,
            updatedBy: req.authUser!.id,
            createdAt: now,
            updatedAt: now,
          });
        }
      } else {
        for (const data of validJusticeSchedule) {
          state.sequences.justiceSchedule += 1;
          state.sequences.serialJusticeSchedule += 1;
          state.justiceSchedule.push({
            id: state.sequences.justiceSchedule,
            serialNo: formatSerial(state.settings.serialPrefixJusticeSchedule, state.sequences.serialJusticeSchedule, data.scheduleDate),
            scheduleDate: data.scheduleDate,
            scheduleTime: data.scheduleTime,
            venue: data.venue,
            description: data.description,
            remarks: data.remarks,
            createdBy: req.authUser!.id,
            updatedBy: req.authUser!.id,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'IMPORT',
        moduleName: 'Database Backup',
        recordId: table,
        description: `Imported ${imported} row(s) into ${TABLE_LABELS[table]} (${mode}, ${format.toUpperCase()}, ${errors.length} skipped).`,
        ipAddress: ip,
      });

      return { imported, skipped: errors.length, errors };
    });

    res.json(result);
  } catch (err) {
    next(err);
  }
});

app.post('/api/backups/tables/:table/reset', requireAuth, requirePermission('backup.manage'), async (req: AuthedRequest, res, next) => {
  try {
    const target = req.params.table;
    if (target !== 'all' && !isManagedTable(target)) {
      res.status(400).json({ error: 'Invalid table name. Use court-dairy, volume-book, justice-schedule, or all.' });
      return;
    }

    // Automatic pre-reset safety backup snapshot
    const snapshot = createBackupSnapshot(req.authUser!.fullName, `pre-reset-${target}`);
    const ip = getClientIp(req);

    const cleared = await runTransaction((state) => {
      const removed = {
        courtDairy: 0,
        volumeBook: 0,
        justiceSchedule: 0,
      };
      if (target === 'all' || target === 'court-dairy') {
        removed.courtDairy = state.courtDairy.length;
        state.courtDairy = [];
        state.sequences.serialCourtDairy = 0;
      }
      if (target === 'all' || target === 'volume-book') {
        removed.volumeBook = state.volumeBook.length;
        state.volumeBook = [];
        state.sequences.serialVolumeBook = 0;
      }
      if (target === 'all' || target === 'justice-schedule') {
        removed.justiceSchedule = state.justiceSchedule.length;
        state.justiceSchedule = [];
        state.sequences.serialJusticeSchedule = 0;
      }
      addActivityLog(state, {
        userId: req.authUser!.id,
        userName: req.authUser!.fullName,
        action: 'RESET',
        moduleName: 'Database Backup',
        recordId: target,
        description:
          target === 'all'
            ? `Reset all registry tables (${removed.courtDairy} CourtDairy, ${removed.volumeBook} VolumnBook, ${removed.justiceSchedule} Justice Schedule). Safety snapshot: ${snapshot.filename}.`
            : `Reset ${TABLE_LABELS[target]} table (${
                target === 'court-dairy'
                  ? removed.courtDairy
                  : target === 'volume-book'
                    ? removed.volumeBook
                    : removed.justiceSchedule
              } row(s) cleared). Safety snapshot: ${snapshot.filename}.`,
        ipAddress: ip,
      });
      return removed;
    });

    res.json({
      success: true,
      cleared,
      safetySnapshot: snapshot.filename,
      message:
        target === 'all'
          ? 'All three registry tables have been reset. A pre-reset safety snapshot was saved.'
          : `${TABLE_LABELS[target]} table has been reset. A pre-reset safety snapshot was saved.`,
    });
  } catch (err) {
    next(err);
  }
});

// Unknown API routes return clean JSON 404
app.use('/api/*', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Centralized Error Handler (safe messages, never leak stacks)
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ZodError) {
    res.status(400).json({ error: formatZodError(err) });
    return;
  }
  const typed = err as { status?: number; code?: string; message?: string };
  const status = typed?.status && typed.status >= 400 && typed.status < 600 ? typed.status : 500;
  if (status >= 500) {
    console.error('Server error:', err);
  }
  res.status(status).json({
    error: status >= 500 ? 'An unexpected server error occurred.' : typed?.message || 'Request failed.',
    code: typed?.code,
  });
});

// ---------- Vite / Static Serving ----------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';
  const port = Number(process.env.PORT) || 3000;

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`CMS-System listening on http://0.0.0.0:${port}`);
    startAutoBackupScheduler();
  });
}

startServer().catch((err) => {
  console.error('Failed to start CMS-System server:', err);
  process.exit(1);
});
