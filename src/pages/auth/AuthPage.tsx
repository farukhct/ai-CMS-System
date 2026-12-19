import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Lock, Moon, Scale, ShieldCheck, Sun, UserCheck } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../../context/ToastContext';
import { apiFetch } from '../../services/api';

const COURT_FACADE_IMG = '/src/assets/images/court_facade_auth_1797689713724.jpg';
const CMS_EMBLEM_IMG = '/src/assets/images/cms_emblem_seal_1797689712584.jpg';

export const AuthPage: React.FC = () => {
  const { needsSetup, setupCourtName, setupDivisionName, login, setupAdmin } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [imgFailed, setImgFailed] = useState(false);
  const [sealFailed, setSealFailed] = useState(false);

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  // First-run setup fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');
    if (!identifier.trim() || !password) {
      setError('Enter your username or email and password.');
      return;
    }
    setBusy(true);
    try {
      await login(identifier.trim(), password);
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
      await setupAdmin({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        email: email.trim().toLowerCase(),
        password: setupPassword,
      });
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
    if (!identifier.trim()) {
      setError('Please enter your username or email address.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim() }),
      });
      setInfoMessage(res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex flex-col lg:flex-row items-stretch">
      {/* Left institutional architectural panel */}
      <div className="relative lg:w-[48%] xl:w-[50%] min-h-[260px] lg:min-h-screen flex flex-col justify-between overflow-hidden bg-brand-900 text-white">
        {!imgFailed ? (
          <img
            src={COURT_FACADE_IMG}
            alt="Supreme courthouse architectural facade"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-brand-900 via-brand-800 to-slate-900" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-brand-900/65 to-brand-900/45" />

        <div className="relative z-10 p-8 lg:p-12 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-full bg-white p-0.5 flex items-center justify-center shrink-0 shadow-sm">
            {!sealFailed ? (
              <img
                src={CMS_EMBLEM_IMG}
                alt="CMS-System judicial seal"
                referrerPolicy="no-referrer"
                onError={() => setSealFailed(true)}
                className="w-full h-full rounded-full object-contain"
              />
            ) : (
              <Scale className="w-6 h-6 text-brand-700" />
            )}
          </div>
          <div>
            <p className="font-display font-bold text-lg tracking-tight leading-none text-white">
              CMS-System
            </p>
            <p className="text-xs text-slate-200 mt-1">Court Management System</p>
          </div>
        </div>

        <div className="relative z-10 p-8 lg:p-12 max-w-xl">
          <h2 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-white leading-tight [text-wrap:balance]">
            Structured court registry and office administration
          </h2>
          <p className="text-sm lg:text-base text-slate-200 mt-4 leading-relaxed">
            Unified record keeping for CourtDairy, VolumnBook, and JusticeSchedule with
            server-side serial numbering, DD-MM-YYYY formatting, audit trails, and role-based access control.
          </p>
          <div className="mt-8 pt-6 border-t border-white/20 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-200">
            <span>{setupCourtName}</span>
            <span aria-hidden="true">·</span>
            <span>{setupDivisionName}</span>
            <hr className="w-full border-white/20 my-1" />
            <p className="text-xs text-slate-100 dark:text-slate-500">Develop by: Mohamamd Faruk Hossain, Contact: +8801726427751.</p>
          </div>
        </div>
      </div>

      {/* Right clean authentication form */}
      <div className="flex-1 flex flex-col justify-between p-6 sm:p-10 lg:p-14 bg-white dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {needsSetup ? 'Initial System Setup' : 'Authorized Personnel Portal'}
          </p>
          <button
            type="button"
            onClick={toggleTheme}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            aria-label="Toggle color theme"
          >
            {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
            <span>{theme === 'light' ? 'Dark mode' : 'Light mode'}</span>
          </button>
        </div>

        <div className="w-full max-w-md mx-auto my-8 lg:my-0">
          {needsSetup ? (
            <>
              <div className="mb-7">
                <div className="inline-flex items-center gap-2 text-brand-700 dark:text-brand-200 text-xs font-semibold mb-2">
                  <ShieldCheck className="w-4 h-4" />
                  <span>First-Run Administrator Setup</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  Create Super Admin Account
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  No accounts exist yet. Register the primary Super Admin account to lock
                  initial setup and access the court management workspace.
                </p>
              </div>

              {error && (
                <div className="mb-5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <form onSubmit={handleSetupSubmit} className="space-y-4">
                <div>
                  <label htmlFor="setup-name" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Full Name
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Md. Faruk Ahmed"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="setup-username" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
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
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                      Official Email
                    </label>
                    <input
                      id="setup-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="registrar@court.gov"
                      autoComplete="email"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="setup-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Password (minimum 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      id="setup-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Create a strong password"
                      autoComplete="new-password"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="setup-confirm" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Confirm Password
                  </label>
                  <input
                    id="setup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 hover:bg-brand-800 text-white py-2.5 px-4 text-sm font-semibold transition-colors disabled:opacity-60 mt-2"
                >
                  <UserCheck className="w-4 h-4" />
                  <span>{busy ? 'Creating Account...' : 'Complete Setup & Sign In'}</span>
                </button>
              </form>
            </>
          ) : mode === 'login' ? (
            <>
              <div className="mb-7">
                <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  Sign in to CMS-System
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5">
                  Enter your assigned court office credentials to continue.
                </p>
              </div>

              {error && (
                <div className="mb-5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label htmlFor="login-identifier" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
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
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setInfoMessage('');
                        setMode('forgot');
                      }}
                      className="text-xs font-medium text-brand-700 dark:text-brand-200 hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter password"
                      autoComplete="current-password"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3.5 pr-10 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-brand-700 hover:bg-brand-800 text-white py-2.5 px-4 text-sm font-semibold transition-colors disabled:opacity-60 mt-2"
                >
                  <Lock className="w-4 h-4" />
                  <span>{busy ? 'Signing In...' : 'Sign In'}</span>
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="mb-7">
                <div className="inline-flex items-center gap-2 text-brand-700 dark:text-brand-200 text-xs font-semibold mb-2">
                  <KeyRound className="w-4 h-4" />
                  <span>Account Recovery</span>
                </div>
                <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  Request Password Reset
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
                  Submit your username or email. Your recovery request will be logged for
                  administrator verification inside User Management.
                </p>
              </div>

              {error && (
                <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              {infoMessage && (
                <div className="mb-4 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 px-3.5 py-2.5 text-sm text-emerald-800 dark:text-emerald-200">
                  {infoMessage}
                </div>
              )}

              <form onSubmit={handleForgotSubmit} className="space-y-4">
                <div>
                  <label htmlFor="forgot-identifier" className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                    Username or Email
                  </label>
                  <input
                    id="forgot-identifier"
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="Enter username or email"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-lg bg-brand-700 hover:bg-brand-800 text-white py-2.5 px-4 text-sm font-semibold transition-colors disabled:opacity-60"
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
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 py-2.5 px-4 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Back to Sign In
                </button>
              </form>
            </>
          )}
        </div>

        <p className="text-xs text-slate-400 dark:text-slate-500">
          CMS-System · Secured with hashed credentials and role-based access control.
        </p>                        
      </div>
    </div>
  );
};
