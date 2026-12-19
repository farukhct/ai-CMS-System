import React, { useState } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthPage } from './pages/auth/AuthPage';
import { AppShell } from './components/layout/AppShell';
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { CourtDairyPage } from './pages/CourtDairy/CourtDairyPage';
import { VolumnBookPage } from './pages/VolumnBook/VolumnBookPage';
import { JusticeSchedulePage } from './pages/JusticeSchedule/JusticeSchedulePage';
import { ReportsPage } from './pages/Reports/ReportsPage';
import { UsersPage } from './pages/Users/UsersPage';
import { ActivityLogsPage } from './pages/ActivityLogs/ActivityLogsPage';
import { SettingsPage } from './pages/Settings/SettingsPage';
import { BackupPage } from './pages/Backup/BackupPage';
import { GlobalSearchPage } from './pages/Search/GlobalSearchPage';
import type { AppPage } from './shared/types';

const WorkspaceRouter: React.FC = () => {
  const { user, loading, hasPermission } = useAuth();
  const [activePage, setActivePage] = useState<AppPage>('dashboard');
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-300">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-brand-700 border-t-transparent animate-spin mx-auto" />
          <p className="text-sm font-medium">Loading CMS-System...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setActivePage} />;
      case 'court-dairy':
        return hasPermission('court_dairy.view') ? <CourtDairyPage /> : <AccessDenied />;
      case 'volume-book':
        return hasPermission('volume_book.view') ? <VolumnBookPage /> : <AccessDenied />;
      case 'justice-schedule':
        return hasPermission('justice_schedule.view') ? <JusticeSchedulePage /> : <AccessDenied />;
      case 'reports':
        return hasPermission('reports.view') ? <ReportsPage /> : <AccessDenied />;
      case 'users':
        return hasPermission('users.manage') ? <UsersPage /> : <AccessDenied />;
      case 'activity-logs':
        return hasPermission('logs.view') ? <ActivityLogsPage /> : <AccessDenied />;
      case 'settings':
        return hasPermission('settings.manage') ? <SettingsPage /> : <AccessDenied />;
      case 'backup':
        return hasPermission('backup.manage') ? <BackupPage /> : <AccessDenied />;
      case 'search':
        return (
          <GlobalSearchPage
            query={globalSearchQuery}
            onQueryChange={setGlobalSearchQuery}
            onNavigate={setActivePage}
          />
        );
      default:
        return <DashboardPage onNavigate={setActivePage} />;
    }
  };

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      globalSearchQuery={globalSearchQuery}
      onGlobalSearchChange={(q) => {
        setGlobalSearchQuery(q);
        if (q.trim() && activePage !== 'search') {
          setActivePage('search');
        }
      }}
      onGlobalSearchSubmit={(q) => {
        setGlobalSearchQuery(q);
        setActivePage('search');
      }}
    >
      {renderPage()}
    </AppShell>
  );
};

const AccessDenied: React.FC = () => (
  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
    <h2 className="text-lg font-semibold text-slate-900 dark:text-white">Access Restricted</h2>
    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
      Your assigned role does not grant permission to view this section.
    </p>
  </div>
);

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <WorkspaceRouter />
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
