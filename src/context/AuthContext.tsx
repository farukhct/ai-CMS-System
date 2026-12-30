import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppSettings, PermissionName, UserPublic } from '../shared/types';
import { apiFetch, setSessionToken, setUnauthorizedHandler } from '../services/api';

interface AuthContextValue {
  user: UserPublic | null;
  settings: AppSettings;
  needsSetup: boolean;
  loading: boolean;
  setupCourtName: string;
  setupDivisionName: string;
  login: (identifier: string, password: string) => Promise<void>;
  setupAdmin: (payload: {
    fullName: string;
    username: string;
    email: string;
    password: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
  updateSettingsLocal: (next: AppSettings) => void;
  hasPermission: (perm: PermissionName) => boolean;
}

const DEFAULT_SETTINGS: AppSettings = {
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
};

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [loading, setLoading] = useState(true);
  const [setupCourtName, setSetupCourtName] = useState(DEFAULT_SETTINGS.courtName);
  const [setupDivisionName, setSetupDivisionName] = useState(DEFAULT_SETTINGS.divisionName);

  const checkStatus = useCallback(async () => {
    setLoading(true);
    try {
      const status = await apiFetch<{
        needsSetup: boolean;
        courtName: string;
        divisionName: string;
      }>('/api/auth/setup-status');
      setNeedsSetup(status.needsSetup);
      setSetupCourtName(status.courtName || DEFAULT_SETTINGS.courtName);
      setSetupDivisionName(status.divisionName || DEFAULT_SETTINGS.divisionName);
    } catch {
      // Keep default state on transient failure
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setUser(null);
      setSessionToken(null);
    });
    checkStatus();
    return () => setUnauthorizedHandler(null);
  }, [checkStatus]);

  const refreshSession = useCallback(async () => {
    const me = await apiFetch<{ user: UserPublic; settings: AppSettings }>('/api/auth/me');
    setUser(me.user);
    setSettings(me.settings);
  }, []);

  const login = useCallback(async (identifier: string, password: string) => {
    const res = await apiFetch<{ token: string; user: UserPublic }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password }),
    });
    setSessionToken(res.token);
    setUser(res.user);
    setNeedsSetup(false);
    const loadedSettings = await apiFetch<AppSettings>('/api/settings');
    setSettings(loadedSettings);
  }, []);

  const setupAdmin = useCallback(
    async (payload: { fullName: string; username: string; email: string; password: string }) => {
      const res = await apiFetch<{ token: string; user: UserPublic }>('/api/auth/setup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSessionToken(res.token);
      setUser(res.user);
      setNeedsSetup(false);
      const loadedSettings = await apiFetch<AppSettings>('/api/settings');
      setSettings(loadedSettings);
    },
    [],
  );

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    } finally {
      setSessionToken(null);
      setUser(null);
    }
  }, []);

  const hasPermission = useCallback(
    (perm: PermissionName) => {
      if (!user) return false;
      return user.permissions.includes(perm);
    },
    [user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        settings,
        needsSetup,
        loading,
        setupCourtName,
        setupDivisionName,
        login,
        setupAdmin,
        logout,
        refreshSession,
        updateSettingsLocal: setSettings,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
