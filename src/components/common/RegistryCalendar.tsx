import React, { useMemo } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Eye,
  Pencil,
  Plus,
} from 'lucide-react';
import { formatDateDMY, getTodayIso } from '../../shared/dates';

export interface CalendarEventItem {
  id: number | string;
  date: string; // ISO YYYY-MM-DD
  title: string;
  subtitle?: string;
  meta?: string;
  chipLabel?: string;
}

interface RegistryCalendarProps {
  /** Currently viewed month in YYYY-MM format */
  yearMonth: string;
  onYearMonthChange: (next: string) => void;
  /** Currently selected day in ISO YYYY-MM-DD format */
  selectedDate: string;
  onSelectedDateChange: (iso: string) => void;
  events: CalendarEventItem[];
  loading?: boolean;
  accent?: 'cobalt' | 'teal';
  emptyDayText?: string;
  addLabel?: string;
  headerControls?: React.ReactNode;
  onSelectEvent: (id: number | string) => void;
  onEditEvent?: (id: number | string) => void;
  onAddForDate?: (iso: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

export function getMonthBounds(yearMonth: string): { from: string; to: string; year: number; monthIndex: number } {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr) || new Date().getFullYear();
  const monthIndex = Math.max(0, Math.min(11, (Number(mStr) || 1) - 1));
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  return {
    year,
    monthIndex,
    from: toIsoDate(year, monthIndex, 1),
    to: toIsoDate(year, monthIndex, lastDay),
  };
}

export function shiftYearMonth(yearMonth: string, delta: number): string {
  const { year, monthIndex } = getMonthBounds(yearMonth);
  const d = new Date(year, monthIndex + delta, 1);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}`;
}

function formatWeekdayLong(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'long' });
}

export const RegistryCalendar: React.FC<RegistryCalendarProps> = ({
  yearMonth,
  onYearMonthChange,
  selectedDate,
  onSelectedDateChange,
  events,
  loading = false,
  accent = 'cobalt',
  emptyDayText = 'No entries recorded on this date.',
  addLabel = 'Add Entry',
  headerControls,
  onSelectEvent,
  onEditEvent,
  onAddForDate,
}) => {
  const todayIso = getTodayIso();
  const { year, monthIndex } = getMonthBounds(yearMonth);

  const chipClass =
    accent === 'teal'
      ? 'bg-[#e6fffa] hover:bg-[#ccf7ee] text-[#055748] border-[#b7f0e4] dark:bg-[#13deb9]/15 dark:hover:bg-[#13deb9]/25 dark:text-[#7ef5de] dark:border-[#13deb9]/25'
      : 'bg-[#ecf2ff] hover:bg-[#dbe6ff] text-[#294bb8] border-[#d2e0ff] dark:bg-[#5d87ff]/15 dark:hover:bg-[#5d87ff]/25 dark:text-[#b8cdff] dark:border-[#5d87ff]/25';

  const dotClass = accent === 'teal' ? 'bg-[#13deb9]' : 'bg-[#5d87ff]';
  const countBadgeClass =
    accent === 'teal'
      ? 'text-[#0b7a66] dark:text-[#7ef5de]'
      : 'text-brand-600 dark:text-brand-200';

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEventItem[]>();
    for (const ev of events) {
      if (!ev.date) continue;
      const list = map.get(ev.date);
      if (list) list.push(ev);
      else map.set(ev.date, [ev]);
    }
    return map;
  }, [events]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(year, monthIndex, 1).getDay();
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, monthIndex, 0).getDate();
    const cells: Array<{ iso: string; day: number; inMonth: boolean }> = [];

    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const day = daysInPrevMonth - i;
      const d = new Date(year, monthIndex - 1, day);
      cells.push({
        iso: toIsoDate(d.getFullYear(), d.getMonth(), day),
        day,
        inMonth: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        iso: toIsoDate(year, monthIndex, day),
        day,
        inMonth: true,
      });
    }

    const totalSlots = Math.ceil(cells.length / 7) * 7;
    const remaining = totalSlots - cells.length;
    for (let day = 1; day <= remaining; day += 1) {
      const d = new Date(year, monthIndex + 1, day);
      cells.push({
        iso: toIsoDate(d.getFullYear(), d.getMonth(), day),
        day,
        inMonth: false,
      });
    }

    return cells;
  }, [year, monthIndex]);

  const selectedEvents = eventsByDate.get(selectedDate) ?? [];

  const goToday = () => {
    const ym = todayIso.slice(0, 7);
    onYearMonthChange(ym);
    onSelectedDateChange(todayIso);
  };

  return (
    <div className="no-print grid grid-cols-1 xl:grid-cols-12 gap-5 font-sans text-sm">
      {/* Month Grid Panel */}
      <section className="xl:col-span-8 2xl:col-span-9 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden flex flex-col">
        {/* Calendar Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-tight text-[#2a3547] dark:text-white whitespace-nowrap">
              {MONTH_NAMES[monthIndex]} {year}
            </h2>
            <span className="text-sm text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {loading ? 'Loading...' : `${events.length.toLocaleString()} ${events.length === 1 ? 'entry' : 'entries'}`}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {headerControls}
            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] overflow-hidden">
              <button
                type="button"
                onClick={() => onYearMonthChange(shiftYearMonth(yearMonth, -1))}
                className="p-2 text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Previous month"
                title="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={goToday}
                className="px-3 py-1.5 text-sm font-medium text-[#2a3547] dark:text-slate-200 border-x border-slate-200 dark:border-slate-700/80 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => onYearMonthChange(shiftYearMonth(yearMonth, 1))}
                className="p-2 text-slate-600 dark:text-slate-300 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Next month"
                title="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Weekday Headers */}
        <div className="grid grid-cols-7 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/75 dark:bg-slate-800/45">
          {WEEKDAYS.map((wd) => (
            <div
              key={wd}
              className="py-2.5 px-2 text-center text-sm font-semibold text-slate-600 dark:text-slate-300"
            >
              {wd}
            </div>
          ))}
        </div>

        {/* Month Grid */}
        <div className="relative grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800/80">
          {calendarCells.map((cell) => {
            const dayEvents = eventsByDate.get(cell.iso) ?? [];
            const isToday = cell.iso === todayIso;
            const isSelected = cell.iso === selectedDate;
            const visibleEvents = dayEvents.slice(0, 3);
            const overflowCount = dayEvents.length - visibleEvents.length;

            return (
              <div
                key={cell.iso}
                role="button"
                tabIndex={0}
                onClick={() => {
                  onSelectedDateChange(cell.iso);
                  if (!cell.inMonth) {
                    onYearMonthChange(cell.iso.slice(0, 7));
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectedDateChange(cell.iso);
                    if (!cell.inMonth) {
                      onYearMonthChange(cell.iso.slice(0, 7));
                    }
                  }
                }}
                className={`min-h-[76px] sm:min-h-[108px] p-1.5 sm:p-2 flex flex-col gap-1 text-left transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                  isSelected
                    ? 'bg-brand-50/70 dark:bg-brand-500/12 ring-1 ring-inset ring-brand-400/70 dark:ring-brand-500/50'
                    : cell.inMonth
                      ? 'bg-white dark:bg-[#11192c] hover:bg-brand-50/30 dark:hover:bg-slate-800/40'
                      : 'bg-slate-50/60 dark:bg-[#0b1120]/60 text-slate-400 dark:text-slate-600'
                }`}
                aria-label={`${formatDateDMY(cell.iso)}${dayEvents.length ? `, ${dayEvents.length} entries` : ''}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1 rounded-full text-sm tabular-nums leading-none ${
                      isToday
                        ? 'bg-brand-600 text-white font-semibold'
                        : cell.inMonth
                          ? 'text-[#2a3547] dark:text-slate-200 font-medium'
                          : 'text-slate-400 dark:text-slate-600'
                    }`}
                  >
                    {cell.day}
                  </span>
                  {dayEvents.length > 0 && (
                    <span className={`sm:hidden inline-flex items-center gap-1 text-sm tabular-nums font-medium ${countBadgeClass}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                      {dayEvents.length}
                    </span>
                  )}
                </div>

                {/* Desktop event chips */}
                <div className="hidden sm:flex flex-col gap-1 min-w-0">
                  {visibleEvents.map((ev) => (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectedDateChange(cell.iso);
                        onSelectEvent(ev.id);
                      }}
                      title={`${ev.title}${ev.subtitle ? ` — ${ev.subtitle}` : ''}`}
                      className={`w-full text-left truncate rounded border px-1.5 py-0.5 text-sm leading-snug transition-colors cursor-pointer ${chipClass}`}
                    >
                      {ev.chipLabel || ev.title}
                    </button>
                  ))}
                  {overflowCount > 0 && (
                    <span className={`px-1 text-sm font-medium tabular-nums ${countBadgeClass}`}>
                      +{overflowCount} more
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Selected Day Agenda Panel */}
      <aside className="xl:col-span-4 2xl:col-span-3 rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/80 dark:border-slate-800/80 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-[#2a3547] dark:text-white tabular-nums">
              {formatDateDMY(selectedDate)}
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              {formatWeekdayLong(selectedDate)} ·{' '}
              <span className="tabular-nums">
                {selectedEvents.length} {selectedEvents.length === 1 ? 'entry' : 'entries'}
              </span>
            </p>
          </div>
          {onAddForDate && (
            <button
              type="button"
              onClick={() => onAddForDate(selectedDate)}
              className="inline-flex items-center gap-1 rounded-md bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 text-sm font-medium shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{addLabel}</span>
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 max-h-[540px]">
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : selectedEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-12 px-4">
              <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-brand-500 dark:text-brand-200 mb-3">
                <CalendarDays className="w-5 h-5" />
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {emptyDayText}
              </p>
              {onAddForDate && (
                <button
                  type="button"
                  onClick={() => onAddForDate(selectedDate)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-slate-700/80 px-3.5 py-2 text-sm font-medium text-[#2a3547] dark:text-slate-200 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add on {formatDateDMY(selectedDate)}</span>
                </button>
              )}
            </div>
          ) : (
            <ul className="space-y-2.5">
              {selectedEvents.map((ev) => (
                <li
                  key={ev.id}
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/40 dark:bg-[#0b1120]/50 p-3.5 hover:border-brand-200 dark:hover:border-brand-500/40 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#2a3547] dark:text-white truncate">
                        {ev.title}
                      </p>
                      {ev.subtitle && (
                        <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                          {ev.subtitle}
                        </p>
                      )}
                      {ev.meta && (
                        <p className={`text-sm mt-1 tabular-nums ${countBadgeClass}`}>
                          {ev.meta}
                        </p>
                      )}
                    </div>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectEvent(ev.id)}
                        className="p-1.5 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white transition-colors cursor-pointer"
                        title="View details"
                        aria-label={`View ${ev.title}`}
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {onEditEvent && (
                        <button
                          type="button"
                          onClick={() => onEditEvent(ev.id)}
                          className="p-1.5 rounded-md text-slate-500 hover:bg-brand-50 hover:text-brand-600 dark:hover:bg-brand-500/15 dark:hover:text-brand-200 transition-colors cursor-pointer"
                          title="Edit entry"
                          aria-label={`Edit ${ev.title}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
};
