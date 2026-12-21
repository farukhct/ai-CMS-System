import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
} from 'lucide-react';
import { formatDateDMY, getTodayIso, isIsoDate, parseAnyDateToIso } from '../../shared/dates';

interface DateFieldProps {
  id: string;
  label: string;
  value: string; // ISO YYYY-MM-DD
  onChange: (value: string) => void;
  required?: boolean;
  helperText?: string;
  error?: string;
  disabled?: boolean;
  locale?: string;
  placeholder?: string;
}

type PickerView = 'days' | 'months' | 'years';

interface DayCell {
  iso: string;
  day: number;
  inCurrentMonth: boolean;
}

function toIso(year: number, monthIndex: number, day: number): string {
  const dt = new Date(year, monthIndex, day);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseIsoParts(iso: string): { year: number; month: number; day: number } | null {
  if (!isIsoDate(iso)) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return { year: y, month: m - 1, day: d };
}

function normalizeDmyCandidate(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const candidate = `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    return isIsoDate(candidate) ? formatDateDMY(candidate) : '';
  }
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const dd = dmyMatch[1].padStart(2, '0');
    const mm = dmyMatch[2].padStart(2, '0');
    const yyyy = dmyMatch[3];
    const candidate = `${yyyy}-${mm}-${dd}`;
    return isIsoDate(candidate) ? `${dd}-${mm}-${yyyy}` : '';
  }
  return '';
}

function buildMonthGrid(year: number, month: number): DayCell[] {
  const firstDayOfWeek = new Date(year, month, 1).getDay();
  const startDay = 1 - firstDayOfWeek;
  const cells: DayCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const dt = new Date(year, month, startDay + i);
    cells.push({
      iso: toIso(dt.getFullYear(), dt.getMonth(), dt.getDate()),
      day: dt.getDate(),
      inCurrentMonth: dt.getFullYear() === year && dt.getMonth() === month,
    });
  }
  return cells;
}

const POPOVER_WIDTH = 288;
const POPOVER_HEIGHT_EST = 336;

export const DateField: React.FC<DateFieldProps> = ({
  id,
  label,
  value,
  onChange,
  required,
  helperText,
  error,
  disabled,
  locale = 'en-US',
  placeholder = 'DD-MM-YYYY',
}) => {
  const [display, setDisplay] = useState(() => (value ? formatDateDMY(value) : ''));
  const [formatError, setFormatError] = useState('');
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<PickerView>('days');
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 0, left: 0 });

  const todayIso = useMemo(() => getTodayIso(), []);
  const initialViewDate = useMemo(() => {
    const parsed = parseIsoParts(value) || parseIsoParts(todayIso);
    return parsed ? { year: parsed.year, month: parsed.month } : { year: 2026, month: 0 };
  }, [value, todayIso]);

  const [viewYear, setViewYear] = useState(initialViewDate.year);
  const [viewMonth, setViewMonth] = useState(initialViewDate.month);

  const inputRef = useRef<HTMLInputElement>(null);
  const anchorRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const lastEmittedRef = useRef<string>(value);

  useEffect(() => {
    if (value === lastEmittedRef.current) return;
    lastEmittedRef.current = value;
    setDisplay(value ? formatDateDMY(value) : '');
    setFormatError('');
  }, [value]);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    const trimmed = display.trim();
    if (trimmed && !normalizeDmyCandidate(trimmed)) {
      el.setCustomValidity('Enter a valid date in DD-MM-YYYY format.');
    } else {
      el.setCustomValidity('');
    }
  }, [display]);

  const weekdayLabels = useMemo(() => {
    try {
      const fmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
      // Jan 4, 2026 is a Sunday
      return Array.from({ length: 7 }, (_, i) => fmt.format(new Date(2026, 0, 4 + i)).slice(0, 2));
    } catch {
      return ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
    }
  }, [locale]);

  const monthNames = useMemo(() => {
    try {
      const fmt = new Intl.DateTimeFormat(locale, { month: 'long' });
      return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2026, i, 1)));
    } catch {
      return [
        'January', 'February', 'March', 'April', 'May', 'June',
        'July', 'August', 'September', 'October', 'November', 'December',
      ];
    }
  }, [locale]);

  const shortMonthNames = useMemo(() => {
    try {
      const fmt = new Intl.DateTimeFormat(locale, { month: 'short' });
      return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2026, i, 1)));
    } catch {
      return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    }
  }, [locale]);

  const dayCells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const decadeStart = Math.floor(viewYear / 12) * 12;
  const yearGrid = useMemo(() => Array.from({ length: 12 }, (_, i) => decadeStart + i), [decadeStart]);

  const updatePosition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < POPOVER_HEIGHT_EST && rect.top > POPOVER_HEIGHT_EST;
    const top = openUp
      ? Math.max(8, rect.top - POPOVER_HEIGHT_EST - 6)
      : Math.min(window.innerHeight - POPOVER_HEIGHT_EST - 8, rect.bottom + 6);
    const maxLeft = Math.max(8, window.innerWidth - POPOVER_WIDTH - 8);
    const left = Math.min(maxLeft, Math.max(8, rect.left));
    setCoords({ top, left });
  }, []);

  const openPopover = useCallback(() => {
    if (disabled) return;
    const parsed = parseIsoParts(value) || parseIsoParts(todayIso);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
    setView('days');
    updatePosition();
    setOpen(true);
  }, [disabled, todayIso, updatePosition, value]);

  const togglePopover = () => {
    if (open) {
      setOpen(false);
    } else {
      openPopover();
    }
  };

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target)) return;
      if (popoverRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };

    const handleViewportChange = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('scroll', handleViewportChange, true);

    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('scroll', handleViewportChange, true);
    };
  }, [open, updatePosition]);

  const emitIso = (iso: string) => {
    lastEmittedRef.current = iso;
    setDisplay(iso ? formatDateDMY(iso) : '');
    setFormatError('');
    onChange(iso);
  };

  const handleSelectDay = (iso: string) => {
    emitIso(iso);
    setOpen(false);
  };

  const handleClear = () => {
    emitIso('');
    setOpen(false);
  };

  const handleToday = () => {
    emitIso(todayIso);
    setOpen(false);
  };

  const handlePrevMajor = () => {
    if (view === 'years') setViewYear((y) => y - 12);
    else setViewYear((y) => y - 1);
  };

  const handleNextMajor = () => {
    if (view === 'years') setViewYear((y) => y + 12);
    else setViewYear((y) => y + 1);
  };

  const handlePrevMinor = () => {
    if (view === 'months') {
      setViewYear((y) => y - 1);
      return;
    }
    if (view === 'years') {
      setViewYear((y) => y - 12);
      return;
    }
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMinor = () => {
    if (view === 'months') {
      setViewYear((y) => y + 1);
      return;
    }
    if (view === 'years') {
      setViewYear((y) => y + 12);
      return;
    }
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    const isoPaste = raw.trim().match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (isoPaste) {
      const iso = `${isoPaste[1]}-${isoPaste[2].padStart(2, '0')}-${isoPaste[3].padStart(2, '0')}`;
      if (isIsoDate(iso)) {
        emitIso(iso);
        const parts = parseIsoParts(iso);
        if (parts) {
          setViewYear(parts.year);
          setViewMonth(parts.month);
        }
        return;
      }
    }

    const isDeleting = raw.length < display.length;
    let cleaned = raw.replace(/\//g, '-').replace(/[^\d-]/g, '');

    if (!isDeleting && /^\d+$/.test(cleaned)) {
      const digits = cleaned.slice(0, 8);
      if (digits.length > 4) {
        cleaned = `${digits.slice(0, 2)}-${digits.slice(2, 4)}-${digits.slice(4)}`;
      } else if (digits.length === 4) {
        cleaned = `${digits.slice(0, 2)}-${digits.slice(2, 4)}-`;
      } else if (digits.length > 2) {
        cleaned = `${digits.slice(0, 2)}-${digits.slice(2)}`;
      } else if (digits.length === 2) {
        cleaned = `${digits}-`;
      }
    } else if (!isDeleting && /^\d{2}-\d{2}$/.test(cleaned)) {
      cleaned = `${cleaned}-`;
    }

    cleaned = cleaned.slice(0, 10);
    setDisplay(cleaned);

    if (!cleaned) {
      setFormatError('');
      lastEmittedRef.current = '';
      onChange('');
      return;
    }

    const iso = parseAnyDateToIso(cleaned);
    if (iso) {
      setFormatError('');
      lastEmittedRef.current = iso;
      onChange(iso);
      const parts = parseIsoParts(iso);
      if (parts) {
        setViewYear(parts.year);
        setViewMonth(parts.month);
      }
    } else if (cleaned.length === 10) {
      setFormatError('Enter a valid date (DD-MM-YYYY)');
    } else {
      setFormatError('');
    }
  };

  const handleBlur = () => {
    const trimmed = display.trim();
    if (!trimmed) {
      setFormatError('');
      if (lastEmittedRef.current !== '') {
        lastEmittedRef.current = '';
        onChange('');
      }
      return;
    }
    const normalized = normalizeDmyCandidate(trimmed);
    if (normalized) {
      setDisplay(normalized);
      setFormatError('');
      const iso = parseAnyDateToIso(normalized);
      if (iso && iso !== lastEmittedRef.current) {
        lastEmittedRef.current = iso;
        onChange(iso);
      }
    } else {
      setFormatError('Enter a valid date (DD-MM-YYYY)');
    }
  };

  const shownError = error || formatError;
  const selectedParts = parseIsoParts(value);

  const popoverContent = open ? (
    <div
      ref={popoverRef}
      role="dialog"
      aria-label={`Choose ${label}`}
      style={{ top: coords.top, left: coords.left, width: POPOVER_WIDTH }}
      className="fixed z-[80] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#11192c] shadow-[0_14px_38px_-10px_rgba(15,23,42,0.28)] select-none overflow-hidden"
    >
      {/* CoreUI-inspired Calendar Header */}
      <div className="flex items-center justify-between gap-1 px-2.5 py-2.5 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60">
        <div className="flex items-center">
          <button
            type="button"
            onClick={handlePrevMajor}
            aria-label={view === 'years' ? 'Previous 12 years' : 'Previous year'}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handlePrevMinor}
            aria-label={view === 'days' ? 'Previous month' : view === 'months' ? 'Previous year' : 'Previous 12 years'}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1 min-w-0">
          {view === 'years' ? (
            <span className="px-2 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 tabular-nums">
              {decadeStart} – {decadeStart + 11}
            </span>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setView(view === 'months' ? 'days' : 'months')}
                className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer truncate ${
                  view === 'months'
                    ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/20 dark:text-brand-200'
                    : 'text-slate-800 hover:bg-slate-200/70 dark:text-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {monthNames[viewMonth]}
              </button>
              <button
                type="button"
                onClick={() => setView('years')}
                className="px-2 py-1 rounded-md text-xs font-semibold tabular-nums text-slate-800 hover:bg-slate-200/70 dark:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {viewYear}
              </button>
            </>
          )}
        </div>

        <div className="flex items-center">
          <button
            type="button"
            onClick={handleNextMinor}
            aria-label={view === 'days' ? 'Next month' : view === 'months' ? 'Next year' : 'Next 12 years'}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleNextMajor}
            aria-label={view === 'years' ? 'Next 12 years' : 'Next year'}
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-2.5">
        {view === 'days' && (
          <>
            <div className="grid grid-cols-7 mb-1">
              {weekdayLabels.map((wd, idx) => (
                <div
                  key={`${wd}-${idx}`}
                  className="text-center text-[11px] font-semibold text-slate-400 dark:text-slate-500 py-1"
                >
                  {wd}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-0.5">
              {dayCells.map((cell) => {
                const isSelected = cell.iso === value;
                const isToday = cell.iso === todayIso;
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectDay(cell.iso)}
                    className={`h-8 w-full rounded-md text-xs tabular-nums transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-brand-600 text-white font-semibold shadow-[0_2px_8px_rgba(69,112,234,0.35)]'
                        : isToday
                        ? 'bg-brand-50 text-brand-700 font-semibold ring-1 ring-inset ring-brand-300 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/40 hover:bg-brand-100 dark:hover:bg-brand-500/25'
                        : cell.inCurrentMonth
                        ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium'
                        : 'text-slate-400/70 dark:text-slate-600 hover:bg-slate-100/70 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    {cell.day}
                  </button>
                );
              })}
            </div>
          </>
        )}

        {view === 'months' && (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {shortMonthNames.map((mName, idx) => {
              const isSelectedMonth =
                selectedParts?.year === viewYear && selectedParts?.month === idx;
              const isCurrent = viewMonth === idx;
              return (
                <button
                  key={mName}
                  type="button"
                  onClick={() => {
                    setViewMonth(idx);
                    setView('days');
                  }}
                  className={`py-2.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    isSelectedMonth
                      ? 'bg-brand-600 text-white font-semibold'
                      : isCurrent
                      ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-300 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/40'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {mName}
                </button>
              );
            })}
          </div>
        )}

        {view === 'years' && (
          <div className="grid grid-cols-3 gap-1.5 py-1">
            {yearGrid.map((yr) => {
              const isSelectedYear = selectedParts?.year === yr;
              const isCurrent = viewYear === yr;
              return (
                <button
                  key={yr}
                  type="button"
                  onClick={() => {
                    setViewYear(yr);
                    setView('months');
                  }}
                  className={`py-2.5 rounded-lg text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                    isSelectedYear
                      ? 'bg-brand-600 text-white font-semibold'
                      : isCurrent
                      ? 'bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-300 dark:bg-brand-500/15 dark:text-brand-200 dark:ring-brand-500/40'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {yr}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Footer Quick Actions */}
      <div className="flex items-center justify-between px-3 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50">
        <button
          type="button"
          onClick={handleToday}
          className="px-2.5 py-1 rounded-md text-xs font-semibold text-brand-600 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-500/15 transition-colors cursor-pointer"
        >
          Today
        </button>
        <button
          type="button"
          onClick={handleClear}
          disabled={!value && !display}
          className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 transition-colors cursor-pointer"
        >
          Clear
        </button>
      </div>
    </div>
  ) : null;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-semibold text-[#2a3547] dark:text-slate-200">
          {label}
          {required && <span className="text-[#e8564a] ml-0.5">*</span>}
        </label>
        <span className="font-sans text-xs font-medium text-slate-400 dark:text-slate-500">
          DD-MM-YYYY
        </span>
      </div>

      <div
        ref={anchorRef}
        className={`flex items-stretch rounded-md border bg-white dark:bg-slate-950 transition-colors ${
          open
            ? 'border-brand-500 ring-2 ring-brand-500/20'
            : shownError
            ? 'border-red-400 dark:border-red-700'
            : 'border-slate-200 dark:border-slate-700 focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20'
        } ${disabled ? 'opacity-60' : ''}`}
      >
        <button
          type="button"
          onClick={togglePopover}
          disabled={disabled}
          aria-label={`Open ${label} calendar`}
          title={`Pick ${label}`}
          className="flex items-center justify-center px-2.5 border-r border-slate-200 dark:border-slate-700 text-slate-500 hover:text-brand-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-brand-200 dark:hover:bg-slate-900 rounded-l-[5px] transition-colors cursor-pointer disabled:cursor-not-allowed"
        >
          <Calendar className="w-4 h-4" />
        </button>

        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          placeholder={placeholder}
          value={display}
          onChange={handleTextChange}
          onBlur={handleBlur}
          required={required}
          disabled={disabled}
          className="flex-1 min-w-0 bg-transparent px-3 py-2 font-sans text-sm text-[#2a3547] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 focus:outline-none tabular-nums"
        />

        {(display || value) && !disabled && (
          <button
            type="button"
            onClick={handleClear}
            aria-label={`Clear ${label}`}
            title="Clear date"
            className="flex items-center justify-center px-2.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {shownError ? (
        <p className="text-sm text-red-600 dark:text-red-400">{shownError}</p>
      ) : helperText ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{helperText}</p>
      ) : null}

      {typeof document !== 'undefined' && popoverContent
        ? createPortal(popoverContent, document.body)
        : null}
    </div>
  );
};
