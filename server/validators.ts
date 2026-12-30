import { z } from 'zod';
import { isIsoDate, parseAnyDateToIso } from '../src/shared/dates.ts';

const isoDateRequired = z
  .string()
  .trim()
  .transform((v) => parseAnyDateToIso(v))
  .refine((v) => v !== '' && isIsoDate(v), {
    message: 'Please enter a valid date (DD-MM-YYYY or YYYY-MM-DD).',
  });

const isoDateOptional = z
  .string()
  .optional()
  .default('')
  .transform((v) => {
    const trimmed = (v || '').trim();
    if (!trimmed) return '';
    return parseAnyDateToIso(trimmed) || '__INVALID__';
  })
  .refine((v) => v === '' || (v !== '__INVALID__' && isIsoDate(v)), {
    message: 'Please enter a valid date (DD-MM-YYYY or YYYY-MM-DD).',
  });

const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:MM 24-hour format.');

export const setupAdminSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, 'Username must be at least 3 characters.')
    .max(40)
    .regex(/^[a-z0-9._-]+$/, 'Username may contain letters, numbers, dots, underscores, and hyphens.'),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(150),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
});

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required.').max(150),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required.'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters.').max(128),
});

export const forgotPasswordSchema = z.object({
  identifier: z.string().trim().min(1, 'Username or email is required.').max(150),
});

export const courtDairySchema = z.object({
  caseDate: isoDateRequired,
  caseNumber: z.string().trim().min(1, 'Case Number is required.').max(120),
  result: z.string().trim().min(1, 'Result is required.').max(120),
  dairyDate: isoDateRequired,
  description: z.string().trim().max(4000).optional().default(''),
  remarks: z.string().trim().max(2000).optional().default(''),
  allowDuplicate: z.boolean().optional().default(false),
});

export const volumeBookSchema = z.object({
  caseNo: z.string().trim().min(1, 'Case No is required.').max(120),
  result: z.string().trim().max(120).optional().default(''),
  judgementDate: isoDateOptional,
  draftDate: isoDateOptional,
  finalDate: isoDateOptional,
  sentDate: isoDateOptional,
  remarks: z.string().trim().max(2000).optional().default(''),
  justiceName: z.string().trim().max(160).optional().default(''),
  allowDuplicate: z.boolean().optional().default(false),
});

export const justiceScheduleSchema = z.object({
  scheduleDate: isoDateRequired,
  scheduleTime: timeSchema,
  venue: z.string().trim().min(1, 'Venue is required.').max(200),
  description: z.string().trim().min(1, 'Description is required.').max(4000),
  remarks: z.string().trim().max(2000).optional().default(''),
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(40)
    .regex(/^[a-z0-9._-]+$/, 'Username may contain letters, numbers, dots, underscores, and hyphens.'),
  email: z.string().trim().toLowerCase().email().max(150),
  password: z.string().min(8).max(128),
  roleId: z.number().int().min(1).max(4),
  isActive: z.boolean().optional().default(true),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().toLowerCase().email().max(150).optional(),
  roleId: z.number().int().min(1).max(4).optional(),
  isActive: z.boolean().optional(),
  resetPassword: z.string().min(8).max(128).optional(),
});

export const settingsSchema = z.object({
  courtName: z.string().trim().min(2).max(160),
  divisionName: z.string().trim().min(2).max(160),
  address: z.string().trim().max(240),
  timeFormat: z.enum(['12h', '24h']),
  sessionTimeoutHours: z.number().int().min(1).max(168),
  serialPrefixCourtDairy: z.string().trim().min(1).max(8).regex(/^[A-Za-z0-9]+$/),
  serialPrefixVolumeBook: z.string().trim().min(1).max(8).regex(/^[A-Za-z0-9]+$/),
  serialPrefixJusticeSchedule: z.string().trim().min(1).max(8).regex(/^[A-Za-z0-9]+$/),
  enforceVolumeDateSequence: z.boolean(),
  printPaperSize: z.enum(['A4', 'Legal', 'Letter']).optional(),
  printOrientation: z.enum(['auto', 'portrait', 'landscape']).optional(),
  printMarginMm: z.number().int().min(5).max(30).optional(),
  printFontSizePt: z.number().int().min(8).max(14).optional(),
  printHeaderStyle: z.enum(['official', 'compact', 'minimal']).optional(),
  printHeaderColor: z.enum(['navy', 'cobalt', 'slate', 'black']).optional(),
  printShowHeader: z.boolean().optional(),
  printHeaderTitle: z.string().trim().max(160).optional(),
  printHeaderSubtitle: z.string().trim().max(160).optional(),
  printHeaderNote: z.string().trim().max(200).optional(),
  printHeaderAlign: z.enum(['left', 'center', 'right']).optional(),
  printHeaderTitleSizePt: z.number().int().min(10).max(28).optional(),
  printHeaderUppercase: z.boolean().optional(),
  printHeaderBorderStyle: z.enum(['none', 'solid', 'double', 'dashed']).optional(),
  printHeaderBorderWidthPx: z.number().int().min(0).max(4).optional(),
  printHeaderBgColor: z.string().trim().regex(/^($|#[0-9a-fA-F]{6})$/).optional(),
  printHeaderTextColor: z.string().trim().regex(/^($|#[0-9a-fA-F]{6})$/).optional(),
  printHeaderPaddingMm: z.number().int().min(0).max(20).optional(),
  printHeaderShowLogo: z.boolean().optional(),
  printHeaderShowDocTitle: z.boolean().optional(),
  printHeaderShowMeta: z.boolean().optional(),
  printShowAddress: z.boolean().optional(),
  printShowTimestamp: z.boolean().optional(),
  printShowSignatures: z.boolean().optional(),
  printShowRowStriping: z.boolean().optional(),
  printSignatureLeft: z.string().trim().max(60).optional(),
  printSignatureRight: z.string().trim().max(60).optional(),
  printShowFooter: z.boolean().optional(),
  printFooterText: z.string().trim().max(160).optional(),
  printFooterLeft: z.string().trim().max(160).optional(),
  printFooterCenter: z.string().trim().max(160).optional(),
  printFooterRight: z.string().trim().max(160).optional(),
  printFooterAlign: z.enum(['split', 'left', 'center', 'right']).optional(),
  printFooterFontSizePt: z.number().int().min(6).max(12).optional(),
  printFooterBorderStyle: z.enum(['none', 'solid', 'double', 'dashed']).optional(),
  printFooterBorderWidthPx: z.number().int().min(0).max(4).optional(),
  printFooterBgColor: z.string().trim().regex(/^($|#[0-9a-fA-F]{6})$/).optional(),
  printFooterTextColor: z.string().trim().regex(/^($|#[0-9a-fA-F]{6})$/).optional(),
  printFooterPaddingMm: z.number().int().min(0).max(20).optional(),
  printFooterShowPageNumber: z.boolean().optional(),
  printFooterRepeatOnPages: z.boolean().optional(),
});

export const updateRolePermissionsSchema = z.object({
  description: z.string().trim().min(2).max(300).optional(),
  permissions: z.array(z.string().trim().min(1)).min(1),
});

export const autoBackupConfigSchema = z.object({
  enabled: z.boolean(),
  frequency: z.enum(['hourly', 'daily', 'weekly']),
  time: timeSchema,
  dayOfWeek: z.number().int().min(0).max(6),
  location: z
    .string()
    .trim()
    .max(80, 'Location folder path must be 80 characters or fewer.')
    .refine((val) => {
      if (!val) return true;
      if (val.includes('..') || val.includes('\\') || val.startsWith('/') || val.includes(':')) {
        return false;
      }
      const segments = val.split('/').filter(Boolean);
      if (segments.length > 3) return false;
      return segments.every((seg) => /^[A-Za-z0-9][A-Za-z0-9_-]{0,30}$/.test(seg));
    }, 'Location must be a safe folder name (letters, numbers, hyphens, underscores; up to 3 subfolders).'),
  retentionCount: z.number().int().min(1).max(100),
});
