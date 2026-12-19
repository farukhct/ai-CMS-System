import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BookOpenCheck,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  DatabaseBackup,
  FileBarChart2,
  FileText,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Scale,
  Search,
  Settings,
  Sun,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import type { AppPage, PermissionName } from '../../shared/types';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiFetch } from '../../services/api';
import { formatDateTimeDMY } from '../../shared/dates';
import { Modal } from '../common/Modal';

const CMS_EMBLEM_IMG = '/src/assets/images/cms_emblem_seal_1797689712584.jpg';

interface NavItem {
  id: AppPage;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PermissionName;
  group: 'main' | 'admin';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, permission: 'dashboard.view', group: 'main' },
  { id: 'court-dairy', label: 'CourtDairy', icon: FileText, permission: 'court_dairy.view', group: 'main' },
  { id: 'volume-book', label: 'VolumnBook', icon: BookOpenCheck, permission: 'volume_book.view', group: 'main' },
  { id: 'justice-schedule', label: 'JusticeSchedule', icon: CalendarClock, permission: 'justice_schedule.view', group: 'main' },
  { id: 'reports', label: 'Reports', icon: FileBarChart2, permission: 'reports.view', group: 'main' },
  { id: 'users', label: 'User Management', icon: Users, permission: 'users.manage', group: 'admin' },
  { id: 'activity-logs', label: 'Activity Logs', icon: History, permission: 'logs.view', group: 'admin' },
  { id: 'settings', label: 'Settings', icon: Settings, permission: 'settings.manage', group: 'admin' },
  { id: 'backup', label: 'Database Backup', icon: DatabaseBackup, permission: 'backup.manage', group: 'admin' },
];

const PAGE_LABELS: Record<AppPage, { title: string; breadcrumb: string }> = {
  dashboard: { title: 'Dashboard', breadcrumb: 'Overview' },
  'court-dairy': { title: 'CourtDairy', breadcrumb: 'Court Registry / CourtDairy' },
  'volume-book': { title: 'VolumnBook', breadcrumb: 'Court Registry / VolumnBook' },
  'justice-schedule': { title: 'JusticeSchedule', breadcrumb: 'Court Registry / JusticeSchedule' },
  reports: { title: 'Reports', breadcrumb: 'Analytics & Printable Reports' },
  users: { title: 'User Management', breadcrumb: 'Administration / Users & Roles' },
  'activity-logs': { title: 'Activity Logs', breadcrumb: 'Administration / Audit Trail' },
  settings: { title: 'Settings', breadcrumb: 'Administration / Court Configuration' },
  backup: { title: 'Database Backup', breadcrumb: 'Administration / Backup & Restore' },
  search: { title: 'Global Search', breadcrumb: 'Search Across All Modules' },
};

interface AppShellProps {
  activePage: AppPage;
  onNavigate: (page: AppPage) => void;
  globalSearchQuery: string;
  onGlobalSearchChange: (q: string) => void;
  onGlobalSearchSubmit: (q: string) => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activePage,
  onNavigate,
  globalSearchQuery,
  onGlobalSearchChange,
  onGlobalSearchSubmit,
  children,
}) => {
  const { user, settings, logout, hasPermission } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('cms-sidebar-collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [sealFailed, setSealFailed] = useState(false);
  const [nowText, setNowText] = useState(() =>
    formatDateTimeDMY(new Date().toISOString(), settings.timeFormat),
  );

  // Notifications & Profile popovers
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifData, setNotifData] = useState<{
    todaySchedules: number;
    pendingDraftCount: number;
    pendingFinalCount: number;
  }>({ todaySchedules: 0, pendingDraftCount: 0, pendingFinalCount: 0 });
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Change password modal
  const [pwOpen, setPwOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem('cms-sidebar-collapsed', collapsed ? '1' : '0');
    } catch {
      // ignore
    }
  }, [collapsed]);

  useEffect(() => {
    const updateClock = () =>
      setNowText(formatDateTimeDMY(new Date().toISOString(), settings.timeFormat));
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, [settings.timeFormat]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(e.target as Node)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const loadNotifications = async () => {
    try {
      const data = await apiFetch<{
        todaySchedules: number;
        pendingDraftCount: number;
        pendingFinalCount: number;
      }>('/api/dashboard/summary');
      setNotifData({
        todaySchedules: data.todaySchedules,
        pendingDraftCount: data.pendingDraftCount,
        pendingFinalCount: data.pendingFinalCount,
      });
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadNotifications();
  }, [activePage]);

  const totalAlerts =
    notifData.todaySchedules + notifData.pendingDraftCount + notifData.pendingFinalCount;

  const visibleMain = NAV_ITEMS.filter(
    (item) => item.group === 'main' && (!item.permission || hasPermission(item.permission)),
  );
  const visibleAdmin = NAV_ITEMS.filter(
    (item) => item.group === 'admin' && (!item.permission || hasPermission(item.permission)),
  );

  const pageMeta = PAGE_LABELS[activePage];

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      showToast('New password must be at least 8 characters.', 'error');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      showToast('New passwords do not match.', 'error');
      return;
    }
    setPwBusy(true);
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      showToast('Password updated successfully.', 'success');
      setPwOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to change password.', 'error');
    } finally {
      setPwBusy(false);
    }
  };

  const renderSidebarContent = (isMobileDrawer = false) => {
    const showLabels = isMobileDrawer || !collapsed;
    return (
      <div className="flex flex-col h-full">
        {/* Brand Header */}
        <div className={`flex items-center h-[70px] px-5 shrink-0 ${showLabels ? 'justify-between' : 'justify-center px-3'}`}>
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              setMobileOpen(false);
            }}
            className="flex items-center gap-3 min-w-0 text-left group"
          >
            <div className="w-9 h-9 rounded-xl bg-brand-50 dark:bg-brand-500/15 border border-brand-100 dark:border-brand-500/20 p-0.5 flex items-center justify-center shrink-0">
              {!sealFailed ? (
                <img
                  src={CMS_EMBLEM_IMG}
                  alt="CMS-System seal"
                  referrerPolicy="no-referrer"
                  onError={() => setSealFailed(true)}
                  className="w-full h-full rounded-[10px] object-contain"
                />
              ) : (
                <Scale className="w-5 h-5 text-brand-600 dark:text-brand-200" />
              )}
            </div>
            {showLabels && (
              <span className="font-display font-bold text-[19px] tracking-tight text-[#2a3547] dark:text-white leading-none truncate">
                CMS-System
              </span>
            )}
          </button>
          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 overflow-y-auto px-4 py-3 space-y-6" aria-label="Primary navigation">
          <div>
            {showLabels && (
              <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500">
                Main Registry
              </p>
            )}
            <ul className="space-y-1">
              {visibleMain.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileOpen(false);
                      }}
                      title={!showLabels ? item.label : undefined}
                      className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                        active
                          ? 'bg-brand-600 text-white shadow-[0_4px_12px_rgba(69,112,234,0.28)]'
                          : 'text-[#2a3547] dark:text-slate-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-500/10 dark:hover:text-brand-100'
                      } ${!showLabels ? 'justify-center px-2.5' : ''}`}
                    >
                      <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`} />
                      {showLabels && <span className="truncate">{item.label}</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {visibleAdmin.length > 0 && (
            <div>
              {showLabels && (
                <p className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500">
                  Administration
                </p>
              )}
              <ul className="space-y-1">
                {visibleAdmin.map((item) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onNavigate(item.id);
                          setMobileOpen(false);
                        }}
                        title={!showLabels ? item.label : undefined}
                        className={`w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                          active
                            ? 'bg-brand-600 text-white shadow-[0_4px_12px_rgba(69,112,234,0.28)]'
                            : 'text-[#2a3547] dark:text-slate-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-brand-500/10 dark:hover:text-brand-100'
                        } ${!showLabels ? 'justify-center px-2.5' : ''}`}
                      >
                        <Icon className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-white' : 'text-slate-500 dark:text-slate-400'}`} />
                        {showLabels && <span className="truncate">{item.label}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </nav>

        {/* Bottom User Card (TailwindAdmin Signature) */}
        <div className="p-4 shrink-0">
          {showLabels ? (
            <div className="rounded-xl bg-brand-50/90 dark:bg-slate-800/80 p-3 flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-full bg-brand-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user?.fullName || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#2a3547] dark:text-white truncate">
                    {user?.fullName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {user?.roleName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="p-2 rounded-lg text-brand-700 dark:text-brand-200 hover:bg-white dark:hover:bg-slate-700 transition-colors shrink-0"
                title="Logout"
                aria-label="Logout"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => logout()}
              className="w-full flex items-center justify-center rounded-lg p-2.5 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
              title="Logout"
              aria-label="Logout"
            >
              <LogOut className="w-[18px] h-[18px]" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex bg-[#f6f8fb] dark:bg-[#0b1120] text-[#2a3547] dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside
        className={`no-print hidden lg:flex flex-col shrink-0 sticky top-0 h-screen bg-white dark:bg-[#11192c] border-r border-slate-200/80 dark:border-slate-800/80 transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[260px]'
        }`}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/45 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 w-[264px] max-w-[85vw] bg-white dark:bg-[#11192c] h-full shadow-2xl border-r border-slate-200 dark:border-slate-800">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="no-print sticky top-0 z-30 h-[70px] bg-white/95 dark:bg-[#11192c]/95 backdrop-blur-sm border-b border-slate-200/80 dark:border-slate-800/80 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-full text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800 transition-colors"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className="hidden lg:inline-flex p-2 -ml-1 rounded-full text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800 transition-colors"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <PanelLeftOpen className="w-[18px] h-[18px]" /> : <PanelLeftClose className="w-[18px] h-[18px]" />}
            </button>

            {/* Quick Global Search Bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onGlobalSearchSubmit(globalSearchQuery);
              }}
              className="hidden md:flex items-center w-[280px] lg:w-[340px] ml-1"
            >
              <div className="relative w-full">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={globalSearchQuery}
                  onChange={(e) => onGlobalSearchChange(e.target.value)}
                  placeholder="Search cases, serial no, justice..."
                  aria-label="Global search"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-[#f6f8fb] dark:bg-slate-900/70 pl-9 pr-3 py-2 text-sm text-[#2a3547] dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-900 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors"
                />
              </div>
            </form>
          </div>

          {/* Right Header Utilities */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <span className="hidden xl:inline text-xs tabular-nums text-slate-500 dark:text-slate-400 pr-3 mr-1 border-r border-slate-200 dark:border-slate-800 whitespace-nowrap">
              {nowText}
            </span>

            <button
              type="button"
              onClick={() => onNavigate('search')}
              className="md:hidden p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800"
              aria-label="Global search"
            >
              <Search className="w-[18px] h-[18px]" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800 transition-colors"
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme === 'light' ? 'Dark mode' : 'Light mode'}
            >
              {theme === 'light' ? <Moon className="w-[18px] h-[18px]" /> : <Sun className="w-[18px] h-[18px]" />}
            </button>

            {/* Notifications */}
            <div ref={notifRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((v) => !v);
                  loadNotifications();
                }}
                className="relative p-2 rounded-full text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-700 dark:hover:bg-slate-800 transition-colors"
                aria-label="Registry reminders"
              >
                <Bell className="w-[18px] h-[18px]" />
                {totalAlerts > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-brand-600 text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {totalAlerts > 99 ? '99+' : totalAlerts}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162036] shadow-xl p-3 space-y-1.5 z-50">
                  <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-semibold text-[#2a3547] dark:text-white">
                      Registry Reminders
                    </p>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                      {totalAlerts} total
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate('justice-schedule');
                    }}
                    className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-brand-50/70 dark:hover:bg-slate-800 text-xs flex items-center justify-between transition-colors"
                  >
                    <span className="text-slate-600 dark:text-slate-300">Today&apos;s Schedules</span>
                    <span className="font-semibold tabular-nums text-brand-700 dark:text-brand-200">
                      {notifData.todaySchedules}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate('volume-book');
                    }}
                    className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-brand-50/70 dark:hover:bg-slate-800 text-xs flex items-center justify-between transition-colors"
                  >
                    <span className="text-slate-600 dark:text-slate-300">VolumnBook Draft Pending</span>
                    <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      {notifData.pendingDraftCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen(false);
                      onNavigate('volume-book');
                    }}
                    className="w-full text-left rounded-lg px-2.5 py-2 hover:bg-brand-50/70 dark:hover:bg-slate-800 text-xs flex items-center justify-between transition-colors"
                  >
                    <span className="text-slate-600 dark:text-slate-300">VolumnBook Final Pending</span>
                    <span className="font-semibold tabular-nums text-amber-700 dark:text-amber-300">
                      {notifData.pendingFinalCount}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2 rounded-full pl-1 pr-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                aria-label="Account menu"
              >
                <div className="w-8 h-8 rounded-full bg-brand-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user?.fullName || 'U').charAt(0).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left leading-none max-w-[130px]">
                  <p className="text-xs font-semibold text-[#2a3547] dark:text-white truncate">
                    {user?.fullName}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {user?.roleName}
                  </p>
                </div>
                <ChevronDown className="hidden sm:block w-3.5 h-3.5 text-slate-400 shrink-0" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162036] shadow-xl py-2 z-50">
                  <div className="px-4 py-2.5 border-b border-slate-100 dark:border-slate-800">
                    <p className="text-sm font-semibold text-[#2a3547] dark:text-white truncate">
                      {user?.fullName}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      {user?.email}
                    </p>
                    <p className="text-xs text-brand-700 dark:text-brand-200 font-medium mt-1">
                      {user?.roleName}
                    </p>
                  </div>
                  <div className="py-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        setPwOpen(true);
                      }}
                      className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#2a3547] dark:text-slate-200 hover:bg-brand-50/70 dark:hover:bg-slate-800 transition-colors"
                    >
                      <KeyRound className="w-4 h-4 text-slate-400" />
                      <span>Change Password</span>
                    </button>
                    {hasPermission('settings.manage') && (
                      <button
                        type="button"
                        onClick={() => {
                          setProfileOpen(false);
                          onNavigate('settings');
                        }}
                        className="w-full flex items-center gap-2.5 px-4 py-2 text-sm text-[#2a3547] dark:text-slate-200 hover:bg-brand-50/70 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Settings className="w-4 h-4 text-slate-400" />
                        <span>Settings</span>
                      </button>
                    )}
                  </div>
                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800 px-3 pb-1">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center justify-center gap-2 rounded-lg border border-brand-200 dark:border-slate-700 px-3 py-2 text-sm font-medium text-brand-700 dark:text-brand-200 hover:bg-brand-600 hover:text-white hover:border-brand-600 transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Logout</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-7 max-w-[1440px] w-full mx-auto">
          {activePage !== 'dashboard' && (
            <div className="no-print mb-5 rounded-xl bg-brand-50/80 dark:bg-[#162036] border border-brand-100/80 dark:border-slate-800 px-5 py-4 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h1 className="font-display text-lg font-semibold text-[#2a3547] dark:text-white leading-tight">
                  {pageMeta.title}
                </h1>
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-1">
                  <span>CMS-System</span>
                  <ChevronRight className="w-3 h-3" />
                  <span>{pageMeta.breadcrumb}</span>
                </div>
              </div>
            </div>
          )}
          {children}
        </main>

        <footer className="no-print border-t border-slate-200/80 dark:border-slate-800/80 px-6 py-3.5 text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
          <span>
            {settings.courtName} · {settings.divisionName}
          </span>
          <span className="flex items-center gap-1.5">
            <UserIcon className="w-3.5 h-3.5" />
            <span>Signed in as {user?.username}</span>
          </span>
        </footer>
      </div>

      {/* Change Password Modal */}
      <Modal
        open={pwOpen}
        onClose={() => setPwOpen(false)}
        title="Change Account Password"
        subtitle="Minimum 8 characters required"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPwOpen(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="cms-change-password-form"
              disabled={pwBusy}
              className="rounded-lg bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-sm font-medium disabled:opacity-60"
            >
              {pwBusy ? 'Updating...' : 'Update Password'}
            </button>
          </>
        }
      >
        <form id="cms-change-password-form" onSubmit={handlePasswordChange} className="space-y-4">
          <div>
            <label htmlFor="pw-current" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Current Password
            </label>
            <input
              id="pw-current"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="pw-new" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              New Password
            </label>
            <input
              id="pw-new"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
          <div>
            <label htmlFor="pw-confirm" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
              Confirm New Password
            </label>
            <input
              id="pw-confirm"
              type="password"
              required
              minLength={8}
              value={confirmNewPassword}
              onChange={(e) => setConfirmNewPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
