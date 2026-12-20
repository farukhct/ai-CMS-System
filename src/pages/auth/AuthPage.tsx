import React, { useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Moon,
  Scale,
  Sun,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiFetch } from '../../services/api';

const AUTH_ILLUSTRATION_IMG = '/src/assets/images/court_face_01.jpg';
const CMS_EMBLEM_IMG = '/src/assets/images/cms_emblem_seal_1797689712584.jpg';
const REMEMBER_STORAGE_KEY = 'cms_remembered_identifier';

function readRememberedIdentifier(): { identifier: string; remembered: boolean } {
  try {
    const saved = window.localStorage.getItem(REMEMBER_STORAGE_KEY);
    if (saved) return { identifier: saved, remembered: true };
  } catch {
    // Ignore storage access issues in restricted contexts
  }
  return { identifier: '', remembered: false };
}

function saveRememberedIdentifier(value: string, remember: boolean): void {
  try {
    if (remember && value.trim()) {
      window.localStorage.setItem(REMEMBER_STORAGE_KEY, value.trim());
    } else {
      window.localStorage.removeItem(REMEMBER_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access issues in restricted contexts
  }
}

export const AuthPage: React.FC = () => {
  const { needsSetup, setupCourtName, setupDivisionName, login, setupAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const initialRemember = readRememberedIdentifier();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(initialRemember.remembered);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [illustrationFailed, setIllustrationFailed] = useState(false);
  const [sealFailed, setSealFailed] = useState(false);

  // Login / recovery fields
  const [identifier, setIdentifier] = useState(initialRemember.identifier);
  const [password, setPassword] = useState('');

  // First-run administrator registration fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setError('Enter your username or email and password.');
      return;
    }
    setBusy(true);
    try {
      await login(trimmed, password);
      saveRememberedIdentifier(trimmed, rememberDevice);
      showToast('Signed in to CMS-System.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (setupPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const normalizedUsername = username.trim().toLowerCase();
      await setupAdmin({
        fullName: fullName.trim(),
        username: normalizedUsername,
        email: email.trim().toLowerCase(),
        password: setupPassword,
      });
      saveRememberedIdentifier(normalizedUsername, true);
      showToast('Super Admin account created and signed in.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Setup failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    const trimmed = identifier.trim();
    if (!trimmed) {
      setError('Please enter your username or email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: trimmed }),
      });
      setInfoMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    'w-full rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20';

  const labelClass = 'block text-sm font-semibold text-slate-700 dark:text-slate-200 mb-1.5';

  const brandLockup = (
    <div className="flex items-center gap-3">
      <div className="w-10 h-10 rounded-lg bg-white dark:bg-[#11192c] border border-brand-100 dark:border-slate-800 p-1 flex items-center justify-center shrink-0 shadow-xs">
        {!sealFailed ? (
          <img
            src={CMS_EMBLEM_IMG}
            alt="CMS-System judicial seal"
            referrerPolicy="no-referrer"
            onError={() => setSealFailed(true)}
            className="w-full h-full rounded object-contain"
          />
        ) : (
          <Scale className="w-5 h-5 text-brand-500" />
        )}
      </div>
      <div className="min-w-0">
        <p className="font-display font-bold text-lg tracking-tight leading-none text-slate-900 dark:text-white whitespace-nowrap">
          CMS-System
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 whitespace-nowrap">
          Court Management System
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white dark:bg-[#0b1120]">
      {/* Left TailwindAdmin auth1 illustration & branding panel */}
      <aside className="hidden lg:flex lg:col-span-7 xl:col-span-8 flex-col justify-between relative overflow-hidden bg-[#ebf1ff] dark:bg-[#0b1120] p-10 xl:p-14">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_14%,rgba(93,135,255,0.16),transparent_42%),radial-gradient(circle_at_88%_82%,rgba(73,190,255,0.14),transparent_40%)] dark:bg-[radial-gradient(circle_at_15%_15%,rgba(93,135,255,0.18),transparent_42%),radial-gradient(circle_at_85%_85%,rgba(73,190,255,0.08),transparent_40%)]"
        />

        <div className="relative z-10 flex items-center justify-between">
          {brandLockup}
        </div>

        <div className="relative z-10 flex flex-col items-center justify-center my-8">
          <div className="w-full max-w-[560px]">
            {!illustrationFailed ? (
              <div className="overflow-hidden rounded-2xl dark:border dark:border-slate-800/80 dark:shadow-2xl dark:shadow-black/30">
                <img
                  src={AUTH_ILLUSTRATION_IMG}
                  alt="Court registry dashboard and legal ledger illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setIllustrationFailed(true)}
                  className="w-full h-auto aspect-[4/3] object-cover dark:brightness-90 dark:contrast-105"
                />
              </div>
            ) : (
              <div className="aspect-[4/3] w-full rounded-2xl bg-white/80 dark:bg-[#11192c]/80 border border-brand-100 dark:border-slate-800 flex flex-col items-center justify-center p-10 text-center">
                <div className="w-16 h-16 rounded-2xl bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center mb-5">
                  <Scale className="w-8 h-8 text-brand-500" />
                </div>
                <p className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                  Court Registry Workspace
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-xs">
                  Centralized CourtDairy, VolumnBook, and JusticeSchedule management.
                </p>
              </div>
            )}
          </div>

          <div className="mt-6 text-center max-w-md">
            <h2 className="font-display text-xl xl:text-2xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Structured court registry administration
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
              Manage CourtDairy, VolumnBook, and JusticeSchedule records with automated
              serial numbering, audit trails, and role-based access control.
            </p>
          </div>
        </div>

        <div className="relative z-10 pt-5 border-t border-brand-200/70 dark:border-slate-800 flex flex-col gap-1.5 text-xs text-slate-600 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-medium text-slate-700 dark:text-slate-300">
            <span>{setupCourtName}</span>
            <span aria-hidden="true">·</span>
            <span>{setupDivisionName}</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Develop by: Mohamamd Faruk Hossain, Contact: +8801726427751.
          </p>
        </div>
      </aside>

      {/* Right TailwindAdmin auth1 form panel */}
      <main className="lg:col-span-5 xl:col-span-4 flex flex-col justify-between min-h-screen bg-white dark:bg-[#11192c] lg:border-l border-slate-200/80 dark:border-slate-800/80 p-6 sm:p-10">
        {/* Top utility row */}
        <div className="flex items-center justify-between gap-4">
          <div className="lg:hidden">{brandLockup}</div>
          <p className="hidden lg:block text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {needsSetup ? 'Initial Setup' : mode === 'forgot' ? 'Account Recovery' : 'Staff Sign In'}
          </p>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Toggle color theme"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{theme === 'light' ? 'Dark' : 'Light'}</span>
          </button>
        </div>

        {/* Centered form container */}
        <div className="w-full max-w-[380px] mx-auto my-10 lg:my-0">
          {needsSetup ? (
            <>
              <div className="mb-6">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                  Welcome to CMS-System
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                  Create the primary Super Admin account
                </p>
              </div>

              <div className="relative flex items-center my-5">
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  First-run registration
                </span>
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSetupSubmit} className="space-y-4">
                <div>
                  <label htmlFor="setup-name" className={labelClass}>
                    Name
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Md. Faruk Ahmed"
                    autoComplete="name"
                    className={inputClass}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label htmlFor="setup-username" className={labelClass}>
                      Username
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      required
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="admin"
                      autoComplete="username"
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-email" className={labelClass}>
                      Email Address
                    </label>
                    <input
                      id="setup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="registrar@court.gov"
                      autoComplete="email"
                      className={inputClass}
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="setup-password" className={labelClass}>
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="setup-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                      autoComplete="new-password"
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label htmlFor="setup-confirm" className={labelClass}>
                    Confirm Password
                  </label>
                  <input
                    id="setup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    className={inputClass}
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-md bg-brand-500 hover:bg-brand-600 active:bg-brand-700 text-white py-2.5 px-4 text-sm font-semibold shadow-sm shadow-brand-500/20 transition-colors disabled:opacity-60 cursor-pointer mt-2"
                >
                  {busy ? 'Creating Account...' : 'Sign Up & Sign In'}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Initial registration locks automatically once the Super Admin account is created.
              </p>
            </>
          ) : mode === 'login' ? (
            <>
              <div className="mb-6">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                  Welcome to CMS-System
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                  Your Court Management Dashboard
                </p>
              </div>

              <div className="relative flex items-center my-5">
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Sign in with credentials
                </span>
                <div className="flex-1 border-t border-slate-200 dark:border-slate-800" />
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-identifier" className={labelClass}>
                    Username or Email
                  </label>
                  <input
                    id="login-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter username or email"
                    autoComplete="username"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label htmlFor="login-password" className={labelClass}>
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      autoComplete="current-password"
                      className={`${inputClass} pr-10`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-0.5">
                  <label className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberDevice}
                      onChange={(e) => setRememberDevice(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-brand-500 accent-brand-500 focus:ring-brand-500/30 cursor-pointer"
                    />
                    <span className="whitespace-nowrap">Remember this device</span>
                  </label>

                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoMessage('');
                      setMode('forgot');
                    }}
                    className="text-sm font-medium text-brand-500 hover:text-brand-600 dark:text-brand-200 dark:hover:text-white whitespace-nowrap cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-md bg-brand-500 hover:bg-brand-600 active:bg-brand-700 text-white py-2.5 px-4 text-sm font-semibold shadow-sm shadow-brand-500/20 transition-colors disabled:opacity-60 cursor-pointer mt-1"
                >
                  {busy ? 'Signing In...' : 'Sign In'}
                </button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
                New to CMS-System?{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  Request access from your administrator.
                </span>
              </p>
            </>
          ) : (
            <>
              <div className="mb-6">
                <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
                  Forgot your password?
                </h1>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  Enter the username or email associated with your account to submit a reset
                  request for administrator verification.
                </p>
              </div>

              {error && (
                <div
                  role="alert"
                  className="mb-4 flex items-start gap-2.5 rounded-md border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{error}</span>
                </div>
              )}

              {infoMessage && (
                <div
                  role="status"
                  className="mb-4 flex items-start gap-2.5 rounded-md border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-200"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{infoMessage}</span>
                </div>
              )}

              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label htmlFor="forgot-identifier" className={labelClass}>
                    Username or Email
                  </label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter username or email"
                    autoComplete="username"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-3 pt-1">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-md bg-brand-500 hover:bg-brand-600 active:bg-brand-700 text-white py-2.5 px-4 text-sm font-semibold shadow-sm shadow-brand-500/20 transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {busy ? 'Submitting...' : 'Submit Recovery Request'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setInfoMessage('');
                      setMode('login');
                    }}
                    className="w-full rounded-md bg-brand-50 hover:bg-brand-100 text-brand-600 dark:bg-brand-500/15 dark:hover:bg-brand-500/25 dark:text-brand-200 py-2.5 px-4 text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Back to Login
                  </button>
                </div>
              </form>
            </>
          )}
        </div>

        {/* Quiet bottom metadata */}
        <div className="space-y-1 text-xs text-slate-400 dark:text-slate-500">
          <p className="lg:hidden font-medium text-slate-600 dark:text-slate-300">
            {setupCourtName} · {setupDivisionName}
          </p>
          <p className="lg:hidden text-slate-500 dark:text-slate-400">
            Develop by: Mohamamd Faruk Hossain, Contact: +8801726427751.
          </p>
          <p>CMS-System · Secured with hashed credentials and role-based access control.</p>
        </div>
      </main>
    </div>
  );
};
