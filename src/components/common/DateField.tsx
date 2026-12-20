import React, { useEffect, useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDMY, isIsoDate, parseAnyDateToIso } from '../../shared/dates';

interface DateFieldProps {
  id: string;
  label: string;
  value: string; // ISO YYYY-MM-DD
  onChange: (value: string) => void;
  required?: boolean;
  helperText?: string;
  error?: string;
  disabled?: boolean;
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

export const DateField: React.FC<DateFieldProps> = ({
  id,
  label,
  value,
  onChange,
  required,
  helperText,
  error,
  disabled,
}) => {
  const [display, setDisplay] = useState(() => (value ? formatDateDMY(value) : ''));
  const [formatError, setFormatError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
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

  const handleTextChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;

    const isoPaste = raw.trim().match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
    if (isoPaste) {
      const iso = `${isoPaste[1]}-${isoPaste[2]}-${isoPaste[3]}`;
      if (isIsoDate(iso)) {
        setDisplay(formatDateDMY(iso));
        setFormatError('');
        lastEmittedRef.current = iso;
        onChange(iso);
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

  const handlePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const iso = e.target.value;
    lastEmittedRef.current = iso;
    setDisplay(iso ? formatDateDMY(iso) : '');
    setFormatError('');
    onChange(iso);
  };

  const shownError = error || formatError;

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
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          placeholder="DD-MM-YYYY"
          value={display}
          onChange={handleTextChange}
          onBlur={handleBlur}
          required={required}
          disabled={disabled}
          className={`w-full rounded-md border bg-white dark:bg-slate-950 pl-3 pr-10 py-2 font-sans text-sm text-[#2a3547] dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-600 transition-colors focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:opacity-60 tabular-nums ${
            shownError
              ? 'border-red-400 dark:border-red-700'
              : 'border-slate-200 dark:border-slate-700'
          }`}
        />
        <div
          className={`absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-md text-slate-400 transition-colors hover:text-brand-600 dark:hover:text-brand-200 ${
            disabled ? 'opacity-50 pointer-events-none' : ''
          }`}
          title={`Pick ${label} from calendar`}
        >
          <Calendar className="w-4 h-4 pointer-events-none" />
          <input
            type="date"
            tabIndex={-1}
            aria-label={`Pick ${label} from calendar`}
            value={value}
            onChange={handlePickerChange}
            disabled={disabled}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:inset-0 [&::-webkit-calendar-picker-indicator]:h-full [&::-webkit-calendar-picker-indicator]:w-full [&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-calendar-picker-indicator]:opacity-0"
          />
        </div>
      </div>
      {shownError ? (
        <p className="text-sm text-red-600 dark:text-red-400">{shownError}</p>
      ) : helperText ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{helperText}</p>
      ) : null}
    </div>
  );
};
