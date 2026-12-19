import React from 'react';
import { Calendar } from 'lucide-react';
import { formatDateDMY } from '../../shared/dates';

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
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700 dark:text-slate-200">
          {label}
          {required && <span className="text-red-600 ml-0.5">*</span>}
        </label>
        {value && (
          <span className="font-sans text-sm tabular-nums text-brand-700 dark:text-brand-200">
            {formatDateDMY(value)}
          </span>
        )}
      </div>
      <div className="relative">
        <input
          id={id}
          type="date"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          required={required}
          disabled={disabled}
          className={`w-full rounded-lg border bg-white dark:bg-slate-950 px-3 py-2 font-sans text-sm text-slate-900 dark:text-slate-100 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-600/20 disabled:opacity-60 tabular-nums ${
            error
              ? 'border-red-400 dark:border-red-700'
              : 'border-slate-300 dark:border-slate-700'
          }`}
        />
        {!value && (
          <Calendar className="pointer-events-none absolute right-9 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 hidden sm:block" />
        )}
      </div>
      {error ? (
        <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
      ) : helperText ? (
        <p className="text-sm text-slate-500 dark:text-slate-400">{helperText}</p>
      ) : (
        <p className="text-sm text-slate-400 dark:text-slate-500">Displayed as DD-MM-YYYY</p>
      )}
    </div>
  );
};
