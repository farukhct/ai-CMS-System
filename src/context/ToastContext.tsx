import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastOptions {
  /** Override toast severity when passing an options object as the second argument. */
  type?: ToastType;
  /** Auto-dismiss delay in milliseconds. Pass 0 (or negative) for a sticky toast. */
  duration?: number;
  /** Custom deduplication key. Defaults to `${type}:${message}` when allowDuplicate is false. */
  id?: string;
  /** Allow identical active messages to stack instead of deduplicating. */
  allowDuplicate?: boolean;
}

export type ToastHelperOptions = Omit<ToastOptions, 'type'>;

interface ToastItem {
  id: string;
  dedupeKey: string | null;
  type: ToastType;
  message: string;
  count: number;
  duration: number;
}

interface TimerEntry {
  timeoutId: ReturnType<typeof setTimeout> | null;
  remaining: number;
  startedAt: number;
  paused: boolean;
}

interface ToastHelpers {
  success: (message: string, options?: ToastHelperOptions) => string;
  error: (message: string, options?: ToastHelperOptions) => string;
  warning: (message: string, options?: ToastHelperOptions) => string;
  info: (message: string, options?: ToastHelperOptions) => string;
}

interface ToastContextValue {
  showToast: (
    message: string,
    typeOrOptions?: ToastType | ToastOptions,
    options?: ToastHelperOptions,
  ) => string;
  dismissToast: (id: string) => void;
  clearToasts: () => void;
  toast: ToastHelpers;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_STYLES: Record<ToastType, string> = {
  success:
    'bg-white dark:bg-[#162036] border-emerald-200 dark:border-emerald-500/40 text-emerald-900 dark:text-emerald-200 shadow-[0_12px_32px_-12px_rgba(11,17,32,0.28)]',
  error:
    'bg-white dark:bg-[#162036] border-red-200 dark:border-red-500/40 text-red-900 dark:text-red-200 shadow-[0_12px_32px_-12px_rgba(11,17,32,0.28)]',
  warning:
    'bg-white dark:bg-[#162036] border-amber-200 dark:border-amber-500/40 text-amber-900 dark:text-amber-200 shadow-[0_12px_32px_-12px_rgba(11,17,32,0.28)]',
  info:
    'bg-white dark:bg-[#162036] border-brand-100 dark:border-brand-500/40 text-[#2a3547] dark:text-slate-100 shadow-[0_12px_32px_-12px_rgba(11,17,32,0.28)]',
};

const TOAST_BADGE_STYLES: Record<ToastType, string> = {
  success: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200',
  error: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-200',
  warning: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200',
  info: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
};

const TOAST_ICONS: Record<ToastType, React.ComponentType<{ className?: string }>> = {
  success: CheckCircle2,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
};

interface ToastProviderProps {
  children: React.ReactNode;
  maxToasts?: number;
}

export const ToastProvider: React.FC<ToastProviderProps> = ({
  children,
  maxToasts = 5,
}) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const toastsRef = useRef<ToastItem[]>([]);
  const seqRef = useRef(0);
  const timersRef = useRef<Map<string, TimerEntry>>(new Map());
  const mountedRef = useRef(true);

  const createId = useCallback((): string => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    seqRef.current += 1;
    return `toast-${seqRef.current}`;
  }, []);

  const clearTimer = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (entry?.timeoutId !== null && entry?.timeoutId !== undefined) {
      clearTimeout(entry.timeoutId);
    }
    timersRef.current.delete(id);
  }, []);

  const commitToasts = useCallback((next: ToastItem[]) => {
    toastsRef.current = next;
    if (mountedRef.current) {
      setToasts(next);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      const next = toastsRef.current.filter((t) => t.id !== id);
      if (next.length !== toastsRef.current.length) {
        commitToasts(next);
      }
    },
    [clearTimer, commitToasts],
  );

  const scheduleTimer = useCallback(
    (id: string, durationMs: number) => {
      clearTimer(id);
      if (durationMs <= 0) return;

      const entry: TimerEntry = {
        timeoutId: null,
        remaining: durationMs,
        startedAt: Date.now(),
        paused: false,
      };
      entry.timeoutId = setTimeout(() => dismissToast(id), durationMs);
      timersRef.current.set(id, entry);
    },
    [clearTimer, dismissToast],
  );

  const pauseTimer = useCallback((id: string) => {
    const entry = timersRef.current.get(id);
    if (!entry || entry.paused) return;
    if (entry.timeoutId !== null) {
      clearTimeout(entry.timeoutId);
      entry.timeoutId = null;
    }
    const elapsed = Date.now() - entry.startedAt;
    entry.remaining = Math.max(0, entry.remaining - elapsed);
    entry.paused = true;
  }, []);

  const resumeTimer = useCallback(
    (id: string) => {
      const entry = timersRef.current.get(id);
      if (!entry || !entry.paused) return;
      entry.paused = false;
      if (entry.remaining <= 0) {
        dismissToast(id);
        return;
      }
      entry.startedAt = Date.now();
      entry.timeoutId = setTimeout(() => dismissToast(id), entry.remaining);
    },
    [dismissToast],
  );

  const clearToasts = useCallback(() => {
    timersRef.current.forEach((entry) => {
      if (entry.timeoutId !== null) {
        clearTimeout(entry.timeoutId);
      }
    });
    timersRef.current.clear();
    commitToasts([]);
  }, [commitToasts]);

  const showToast = useCallback(
    (
      message: string,
      typeOrOptions?: ToastType | ToastOptions,
      extraOptions?: ToastHelperOptions,
    ): string => {
      const baseOptions: ToastOptions =
        typeof typeOrOptions === 'string'
          ? { type: typeOrOptions, ...extraOptions }
          : (typeOrOptions ?? extraOptions ?? {});

      const type: ToastType = baseOptions.type ?? 'info';
      const duration = baseOptions.duration ?? (type === 'error' ? 6500 : 4500);
      const dedupeKey = baseOptions.allowDuplicate
        ? null
        : (baseOptions.id ?? `${type}:${message}`);

      if (dedupeKey !== null) {
        const existing = toastsRef.current.find((t) => t.dedupeKey === dedupeKey);
        if (existing) {
          const updated: ToastItem = {
            ...existing,
            message,
            type,
            duration,
            count: existing.count + 1,
          };
          const next = toastsRef.current.map((t) => (t.id === existing.id ? updated : t));
          commitToasts(next);
          scheduleTimer(existing.id, duration);
          return existing.id;
        }
      }

      const id = createId();
      const limit = Math.max(1, maxToasts);
      const next = [...toastsRef.current, { id, dedupeKey, type, message, count: 1, duration }];

      if (next.length > limit) {
        const overflow = next.length - limit;
        next.slice(0, overflow).forEach((item) => clearTimer(item.id));
        commitToasts(next.slice(overflow));
      } else {
        commitToasts(next);
      }

      scheduleTimer(id, duration);
      return id;
    },
    [clearTimer, commitToasts, createId, maxToasts, scheduleTimer],
  );

  const toast = useMemo<ToastHelpers>(
    () => ({
      success: (message, options) => showToast(message, 'success', options),
      error: (message, options) => showToast(message, 'error', options),
      warning: (message, options) => showToast(message, 'warning', options),
      info: (message, options) => showToast(message, 'info', options),
    }),
    [showToast],
  );

  const contextValue = useMemo<ToastContextValue>(
    () => ({ showToast, dismissToast, clearToasts, toast }),
    [showToast, dismissToast, clearToasts, toast],
  );

  useEffect(() => {
    mountedRef.current = true;
    const timers = timersRef.current;
    return () => {
      mountedRef.current = false;
      timers.forEach((entry) => {
        if (entry.timeoutId !== null) {
          clearTimeout(entry.timeoutId);
        }
      });
      timers.clear();
    };
  }, []);

  const alertToasts = toasts.filter((t) => t.type === 'error');
  const liveToasts = toasts.filter((t) => t.type !== 'error');

  const renderToast = (t: ToastItem) => {
    const Icon = TOAST_ICONS[t.type];
    return (
      <div
        key={t.id}
        onMouseEnter={() => pauseTimer(t.id)}
        onMouseLeave={() => resumeTimer(t.id)}
        onFocus={() => pauseTimer(t.id)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            resumeTimer(t.id);
          }
        }}
        className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-3 shadow-lg text-sm transition-all ${TOAST_STYLES[t.type]}`}
      >
        <Icon className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="flex-1 min-w-0 flex items-start gap-2">
          <span className="flex-1 leading-snug break-words">{t.message}</span>
          {t.count > 1 && (
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums leading-none mt-0.5 ${TOAST_BADGE_STYLES[t.type]}`}
              aria-label={`Repeated ${t.count} times`}
            >
              ×{t.count}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => dismissToast(t.id)}
          className="opacity-60 hover:opacity-100 transition-opacity p-0.5 rounded focus:outline-none focus-visible:ring-2 focus-visible:ring-current"
          aria-label="Dismiss notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  };

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <div className="no-print fixed top-5 right-5 z-[80] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-4 sm:px-0">
        {alertToasts.length > 0 && (
          <div
            className="flex flex-col gap-2"
            role="alert"
            aria-live="assertive"
            aria-atomic="false"
          >
            {alertToasts.map(renderToast)}
          </div>
        )}
        {liveToasts.length > 0 && (
          <div
            className="flex flex-col gap-2"
            role="status"
            aria-live="polite"
            aria-atomic="false"
          >
            {liveToasts.map(renderToast)}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
