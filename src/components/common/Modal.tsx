import React, { useEffect, useId, useState } from 'react';
import { X } from 'lucide-react';

const openModalStack: symbol[] = [];
const EXIT_ANIMATION_MS = 180;

// Upgrade every modal size one comfortable step wider while staying responsive
const EXPANDED_SIZE_MAP: Record<string, string> = {
  'max-w-sm': 'max-w-md',
  'max-w-md': 'max-w-lg',
  'max-w-lg': 'max-w-2xl',
  'max-w-xl': 'max-w-3xl',
  'max-w-2xl': 'max-w-4xl',
  'max-w-3xl': 'max-w-5xl',
  'max-w-4xl': 'max-w-6xl',
  'max-w-5xl': 'max-w-7xl',
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-2xl',
  children,
  footer,
}) => {
  const titleId = useId();
  const [rendered, setRendered] = useState(open);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (open) {
      setRendered(true);
      setClosing(false);
      return;
    }
    if (!rendered) return;
    setClosing(true);
    const timer = window.setTimeout(() => {
      setRendered(false);
      setClosing(false);
    }, EXIT_ANIMATION_MS);
    return () => window.clearTimeout(timer);
  }, [open, rendered]);

  useEffect(() => {
    if (!open) return;
    const token = Symbol('modal');
    openModalStack.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openModalStack[openModalStack.length - 1] === token) {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      const idx = openModalStack.lastIndexOf(token);
      if (idx !== -1) openModalStack.splice(idx, 1);
    };
  }, [open, onClose]);

  if (!rendered) return null;

  const resolvedWidth = EXPANDED_SIZE_MAP[maxWidthClass] || maxWidthClass;

  return (
    <div
      className="no-print fixed inset-0 z-40 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      {/* Frosted Animated Backdrop */}
      <div
        className={`absolute inset-0 bg-[#0d1628]/55 backdrop-blur-md ${
          closing ? 'animate-modal-backdrop-out' : 'animate-modal-backdrop-in'
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Elevated Animated Modal Panel */}
      <div
        className={`relative z-10 flex flex-col w-full ${resolvedWidth} max-h-[92vh] rounded-3xl border border-slate-200/90 dark:border-slate-700/80 ring-1 ring-white/40 dark:ring-white/10 bg-white dark:bg-[#11192c] shadow-[0_32px_90px_-18px_rgba(11,17,32,0.48)] overflow-hidden ${
          closing ? 'animate-modal-panel-out' : 'animate-modal-panel-in'
        }`}
      >
        {/* Top Accent Gradient Bar */}
        <div
          className="h-1.5 w-full shrink-0 bg-gradient-to-r from-brand-700 via-brand-500 to-accent-cyan"
          aria-hidden="true"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800/90 bg-gradient-to-b from-slate-50/90 to-white dark:from-[#162138] dark:to-[#11192c] px-6 py-5 sm:px-8 sm:py-5.5 shrink-0">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-xl font-bold tracking-tight text-[#1e293b] dark:text-white truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-snug">
                {subtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="group rounded-xl p-2 text-slate-400 hover:bg-brand-50 hover:text-brand-600 dark:text-slate-400 dark:hover:bg-brand-500/20 dark:hover:text-brand-200 transition-all duration-200 cursor-pointer shrink-0"
            aria-label="Close dialog"
          >
            <X className="w-5 h-5 transition-transform duration-200 group-hover:rotate-90" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 sm:px-8 sm:py-7 animate-modal-body-in">
          {children}
        </div>

        {/* Footer */}
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800/90 bg-slate-50/85 dark:bg-[#0d1425]/85 px-6 py-4 sm:px-8 sm:py-4.5 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
