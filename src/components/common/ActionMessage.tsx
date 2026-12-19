import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export interface ActionMessageState {
  type: 'success' | 'error' | 'warning' | 'info';
  text: string;
}

interface ActionMessageProps {
  message: ActionMessageState | null;
  onDismiss: () => void;
}

export const ActionMessage: React.FC<ActionMessageProps> = ({ message, onDismiss }) => {
  if (!message) return null;

  const styles =
    message.type === 'success'
      ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
      : message.type === 'error'
        ? 'border-red-200 dark:border-red-800/80 bg-red-50 dark:bg-red-950/40 text-red-900 dark:text-red-200'
        : message.type === 'warning'
          ? 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
          : 'border-brand-200 dark:border-brand-800/80 bg-brand-50 dark:bg-brand-950/40 text-brand-900 dark:text-brand-100';

  const Icon =
    message.type === 'success'
      ? CheckCircle2
      : message.type === 'error' || message.type === 'warning'
        ? AlertCircle
        : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-sm transition-all ${styles}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className="w-4 h-4 shrink-0 mt-0.5" />
        <span className="leading-snug">{message.text}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="p-0.5 rounded opacity-65 hover:opacity-100 transition-opacity shrink-0"
        aria-label="Dismiss message"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};
