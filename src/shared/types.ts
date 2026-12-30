export type RoleName = 'Super Admin' | 'Administrator' | 'Editor' | 'Viewer';

export type PermissionName =
  | 'dashboard.view'
  | 'court_dairy.view'
  | 'court_dairy.create'
  | 'court_dairy.edit'
  | 'court_dairy.delete'
  | 'volume_book.view'
  | 'volume_book.create'
  | 'volume_book.edit'
  | 'volume_book.delete'
  | 'justice_schedule.view'
  | 'justice_schedule.create'
  | 'justice_schedule.edit'
  | 'justice_schedule.delete'
  | 'reports.view'
  | 'reports.export'
  | 'users.manage'
  | 'logs.view'
  | 'settings.manage'
  | 'backup.manage';

export type ModuleKey = 'court_dairy' | 'volume_book' | 'justice_schedule';

export interface RoleRecord {
  id: number;
  roleName: RoleName;
  description: string;
  permissions: PermissionName[];
  createdAt: string;
}

export interface UserPublic {
  id: number;
  fullName: string;
  username: string;
  email: string;
  roleId: number;
  roleName: RoleName;
  permissions: PermissionName[];
  isActive: boolean;
  lastLogin: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CourtDairyRecord {
  id: number;
  serialNo: string;
  caseDate: string; // YYYY-MM-DD
  caseNumber: string;
  result: string;
  dairyDate: string; // YYYY-MM-DD
  description: string;
  remarks: string;
  createdBy: number | null;
  updatedBy: number | null;
  createdByName?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface VolumeBookRecord {
  id: number;
  serialNo: string;
  caseNo: string;
  result: string;
  judgementDate: string; // YYYY-MM-DD or ''
  draftDate: string; // YYYY-MM-DD or ''
  finalDate: string; // YYYY-MM-DD or ''
  sentDate: string; // YYYY-MM-DD or ''
  remarks: string;
  justiceName: string;
  createdBy: number | null;
  updatedBy: number | null;
  createdByName?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface JusticeScheduleRecord {
  id: number;
  serialNo: string;
  scheduleDate: string; // YYYY-MM-DD
  scheduleTime: string; // HH:MM (24-hour stored)
  venue: string;
  description: string;
  remarks: string;
  createdBy: number | null;
  updatedBy: number | null;
  createdByName?: string;
  updatedByName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLogRecord {
  id: number;
  userId: number | null;
  userName: string;
  action: string;
  moduleName: string;
  recordId: string;
  description: string;
  ipAddress: string;
  createdAt: string;
}

export type PrintPaperSize = 'A4' | 'Legal' | 'Letter';
export type PrintOrientation = 'auto' | 'portrait' | 'landscape';
export type PrintHeaderStyle = 'official' | 'compact' | 'minimal';
export type PrintHeaderColor = 'navy' | 'cobalt' | 'slate' | 'black';
export type PrintTextAlign = 'left' | 'center' | 'right';
export type PrintFooterAlign = 'split' | 'left' | 'center' | 'right';
export type PrintBorderStyle = 'none' | 'solid' | 'double' | 'dashed';

export interface AppSettings {
  courtName: string;
  divisionName: string;
  address: string;
  timeFormat: '12h' | '24h';
  dateFormat: 'DD-MM-YYYY';
  sessionTimeoutHours: number;
  serialPrefixCourtDairy: string;
  serialPrefixVolumeBook: string;
  serialPrefixJusticeSchedule: string;
  enforceVolumeDateSequence: boolean;
  // Print Setup
  printPaperSize: PrintPaperSize;
  printOrientation: PrintOrientation;
  printMarginMm: number;
  printFontSizePt: number;
  printHeaderStyle: PrintHeaderStyle;
  printHeaderColor: PrintHeaderColor;
  // Print Header full controls
  printShowHeader: boolean;
  printHeaderTitle: string;
  printHeaderSubtitle: string;
  printHeaderNote: string;
  printHeaderAlign: PrintTextAlign;
  printHeaderTitleSizePt: number;
  printHeaderUppercase: boolean;
  printHeaderBorderStyle: PrintBorderStyle;
  printHeaderBorderWidthPx: number;
  printHeaderBgColor: string;
  printHeaderTextColor: string;
  printHeaderPaddingMm: number;
  printHeaderShowLogo: boolean;
  printHeaderShowDocTitle: boolean;
  printHeaderShowMeta: boolean;
  printShowAddress: boolean;
  printShowTimestamp: boolean;
  printShowSignatures: boolean;
  printShowRowStriping: boolean;
  printSignatureLeft: string;
  printSignatureRight: string;
  // Print Footer full controls
  printShowFooter: boolean;
  printFooterText: string;
  printFooterLeft: string;
  printFooterCenter: string;
  printFooterRight: string;
  printFooterAlign: PrintFooterAlign;
  printFooterFontSizePt: number;
  printFooterBorderStyle: PrintBorderStyle;
  printFooterBorderWidthPx: number;
  printFooterBgColor: string;
  printFooterTextColor: string;
  printFooterPaddingMm: number;
  printFooterShowPageNumber: boolean;
  printFooterRepeatOnPages: boolean;
}

export type AutoBackupFrequency = 'hourly' | 'daily' | 'weekly';

export interface AutoBackupConfig {
  enabled: boolean;
  frequency: AutoBackupFrequency;
  time: string; // HH:MM 24-hour
  dayOfWeek: number; // 0 (Sun) - 6 (Sat)
  location: string; // '' = default (data/backups) or safe relative subfolder
  retentionCount: number; // 1..100 auto backups retained
  lastRunAt: string | null;
  lastRunFile: string | null;
  lastRunStatus: 'success' | 'error' | null;
  lastRunError: string | null;
  nextRunAt: string | null;
}

export interface BackupMeta {
  id: string;
  filename: string;
  location?: string; // '' = default root, or relative subfolder inside data/backups
  createdAt: string;
  createdBy: string;
  sizeBytes: number;
  counts: {
    courtDairy: number;
    volumeBook: number;
    justiceSchedule: number;
    users: number;
    activityLogs: number;
  };
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DashboardSummary {
  totalCourtDairy: number;
  totalVolumeBook: number;
  totalJusticeSchedules: number;
  todaySchedules: number;
  upcomingSchedules: number;
  recentlyAddedCount: number;
  pendingDraftCount: number;
  pendingFinalCount: number;
  monthlySeries: Array<{
    month: string;
    courtDairy: number;
    volumeBook: number;
    justiceSchedule: number;
  }>;
  yearlySeries: Array<{
    year: string;
    courtDairy: number;
    volumeBook: number;
    justiceSchedule: number;
  }>;
  resultDistribution: Array<{
    name: string;
    count: number;
  }>;
  courtDairyStats?: {
    totalCases: number;
    todaysHearing: number;
    tomorrowsHearing: number;
    upcomingHearing: number;
    overdueHearing: number;
    pendingMatters: number;
    disposedDecided: number;
  };
  justiceScheduleStats?: {
    totalSchedules: number;
    todaysSchedule: number;
    upcomingSchedule: number;
  };
  volumeBookStats?: {
    totalRecords: number;
    totalJudgement: number;
    totalDraft: number;
    totalFinal: number;
    totalDispatched: number;
    judgementGiven: number;
    awaitingDraft: number;
    awaitingFinal: number;
    awaitingDispatch: number;
    completedCase: number;
  };
}

export type AppPage =
  | 'dashboard'
  | 'court-dairy'
  | 'volume-book'
  | 'justice-schedule'
  | 'reports'
  | 'users'
  | 'activity-logs'
  | 'settings'
  | 'backup'
  | 'search';
