import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CalendarDays,
  Check,
  ChevronDown,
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

type CalendarViewMode = 'month' | 'week' | 'day' | 'list';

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

const WEEKDAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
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
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const VIEW_OPTIONS: Array<{ id: CalendarViewMode; label: string }> = [
  { id: 'month', label: 'Month View' },
  { id: 'week', label: 'Week View' },
  { id: 'day', label: 'Day View' },
  { id: 'list', label: 'List View' },
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIsoDate(year: number, monthIndex: number, day: number): string {
  return `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
}

function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function addDaysIso(iso: string, delta: number): string {
  const d = parseIsoDate(iso);
  d.setDate(d.getDate() + delta);
  return toIsoDate(d.getFullYear(), d.getMonth(), d.getDate());
}

function getWeekDates(anchorIso: string): string[] {
  const d = parseIsoDate(anchorIso);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay());
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
    return toIsoDate(cur.getFullYear(), cur.getMonth(), cur.getDate());
  });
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
  return parseIsoDate(iso).toLocaleDateString('en-US', { weekday: 'long' });
}

function formatWeekTitle(weekDates: string[]): string {
  const start = parseIsoDate(weekDates[0]);
  const end = parseIsoDate(weekDates[6]);
  if (start.getFullYear() !== end.getFullYear()) {
    return `${MONTH_SHORT[start.getMonth()]} ${start.getDate()}, ${start.getFullYear()} – ${MONTH_SHORT[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
  }
  if (start.getMonth() !== end.getMonth()) {
    return `${MONTH_SHORT[start.getMonth()]} ${start.getDate()} – ${MONTH_SHORT[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
  }
  return `${MONTH_NAMES[start.getMonth()]} ${start.getDate()} – ${end.getDate()}, ${end.getFullYear()}`;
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

  const [view, setView] = useState<CalendarViewMode>('month');
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const viewMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (viewMenuRef.current && !viewMenuRef.current.contains(e.target as Node)) {
        setViewMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setViewMenuOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // Falcon-style soft subtle event bar tones (light + dark)
  const eventBarClass =
    accent === 'teal'
      ? 'bg-[#e6faf5] hover:bg-[#ccf5eb] text-[#05604f] border-l-[#0d9488] dark:bg-[#13deb9]/15 dark:hover:bg-[#13deb9]/25 dark:text-[#7ef5de] dark:border-l-[#13deb9]'
      : 'bg-[#ebf2ff] hover:bg-[#dbe6ff] text-[#2343a4] border-l-[#4570ea] dark:bg-[#5d87ff]/18 dark:hover:bg-[#5d87ff]/28 dark:text-[#c7d7ff] dark:border-l-[#5d87ff]';

  const dotClass = accent === 'teal' ? 'bg-[#0d9488] dark:bg-[#13deb9]' : 'bg-[#4570ea] dark:bg-[#5d87ff]';
  const accentTextClass =
    accent === 'teal' ? 'text-[#0b7a66] dark:text-[#7ef5de]' : 'text-brand-600 dark:text-brand-300';
  const todayCircleClass =
    accent === 'teal' ? 'bg-[#0d9488] text-white' : 'bg-brand-600 text-white';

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

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const groupedListDates = useMemo(() => {
    return Array.from(eventsByDate.keys()).sort((a, b) => a.localeCompare(b));
  }, [eventsByDate]);

  const selectedEvents = eventsByDate.get(selectedDate) ?? [];

  const handleNavigate = (delta: -1 | 1) => {
    if (view === 'month' || view === 'list') {
      const nextYm = shiftYearMonth(yearMonth, delta);
      onYearMonthChange(nextYm);
      const { year: ny, monthIndex: nm } = getMonthBounds(nextYm);
      onSelectedDateChange(toIsoDate(ny, nm, 1));
      return;
    }
    const step = view === 'week' ? delta * 7 : delta;
    const nextIso = addDaysIso(selectedDate, step);
    onSelectedDateChange(nextIso);
    const nextYm = nextIso.slice(0, 7);
    if (nextYm !== yearMonth) {
      onYearMonthChange(nextYm);
    }
  };

  const goToday = () => {
    const ym = todayIso.slice(0, 7);
    onYearMonthChange(ym);
    onSelectedDateChange(todayIso);
  };

  const openDayView = (iso: string) => {
    onSelectedDateChange(iso);
    const ym = iso.slice(0, 7);
    if (ym !== yearMonth) onYearMonthChange(ym);
    setView('day');
  };

  const periodTitle =
    view === 'week'
      ? formatWeekTitle(weekDates)
      : view === 'day'
        ? `${formatWeekdayLong(selectedDate)}, ${formatDateDMY(selectedDate)}`
        : `${MONTH_NAMES[monthIndex]} ${year}`;

  const currentViewLabel = VIEW_OPTIONS.find((v) => v.id === view)?.label ?? 'Month View';

  return (
    <section className="no-print rounded-xl border border-slate-200/85 dark:border-slate-800/90 bg-white/95 dark:bg-[#11192c]/95 backdrop-blur-[2px] shadow-[0_3px_14px_-4px_rgba(15,23,42,0.08)] overflow-hidden font-sans text-sm">
      {/* Falcon-style 3-Zone Calendar Header Toolbar */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200/85 dark:border-slate-800/85 bg-slate-50/50 dark:bg-slate-900/35">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Left Zone: Add Action + Today + Optional Date Field Controls */}
          <div className="flex flex-wrap items-center gap-2">
            {onAddForDate && (
              <button
                type="button"
                onClick={() => onAddForDate(selectedDate)}
                className="inline-flex items-center gap-1.5 rounded-md bg-brand-600 hover:bg-brand-700 text-white px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{addLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={goToday}
              className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Today
            </button>
            {headerControls}
          </div>

          {/* Center Zone: Prev / Period Title / Next */}
          <div className="flex items-center justify-between sm:justify-center gap-2 sm:gap-4 min-w-0">
            <button
              type="button"
              onClick={() => handleNavigate(-1)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
              aria-label={`Previous ${view === 'week' ? 'week' : view === 'day' ? 'day' : 'month'}`}
              title="Previous"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h2 className="font-display text-base sm:text-lg font-bold tracking-tight text-[#232e3c] dark:text-white text-center truncate">
              {periodTitle}
            </h2>
            <button
              type="button"
              onClick={() => handleNavigate(1)}
              className="inline-flex items-center justify-center w-8 h-8 rounded-md text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
              aria-label={`Next ${view === 'week' ? 'week' : view === 'day' ? 'day' : 'month'}`}
              title="Next"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Right Zone: Entry count + Falcon View Switcher Dropdown */}
          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
              {loading ? 'Loading...' : `${events.length.toLocaleString()} ${events.length === 1 ? 'entry' : 'entries'}`}
            </span>
            <div ref={viewMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setViewMenuOpen((o) => !o)}
                aria-haspopup="listbox"
                aria-expanded={viewMenuOpen}
                className="inline-flex items-center gap-2 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>{currentViewLabel}</span>
                <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${viewMenuOpen ? 'rotate-180' : ''}`} />
              </button>
              {viewMenuOpen && (
                <div
                  role="listbox"
                  className="absolute right-0 mt-1.5 w-40 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#162036] shadow-lg py-1 z-30"
                >
                  {VIEW_OPTIONS.map((opt) => {
                    const active = view === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onClick={() => {
                          setView(opt.id);
                          setViewMenuOpen(false);
                        }}
                        className={`w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-left transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-200'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{opt.label}</span>
                        {active && <Check className="w-3.5 h-3.5" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MONTH VIEW */}
      {view === 'month' && (
        <div>
          <div className="grid grid-cols-7 border-b border-slate-200/85 dark:border-slate-800/85 bg-slate-50/75 dark:bg-slate-800/40">
            {WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="py-2.5 px-2 text-center text-xs font-bold tracking-wide text-slate-600 dark:text-slate-300 border-r last:border-r-0 border-slate-200/60 dark:border-slate-800/60"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7">
            {calendarCells.map((cell, idx) => {
              const dayEvents = eventsByDate.get(cell.iso) ?? [];
              const isToday = cell.iso === todayIso;
              const isSelected = cell.iso === selectedDate;
              const visibleEvents = dayEvents.slice(0, 3);
              const overflowCount = dayEvents.length - visibleEvents.length;
              const isLastCol = (idx + 1) % 7 === 0;

              return (
                <div
                  key={cell.iso}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    onSelectedDateChange(cell.iso);
                    if (!cell.inMonth) onYearMonthChange(cell.iso.slice(0, 7));
                  }}
                  onDoubleClick={() => {
                    if (onAddForDate) onAddForDate(cell.iso);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectedDateChange(cell.iso);
                      if (!cell.inMonth) onYearMonthChange(cell.iso.slice(0, 7));
                    }
                  }}
                  className={`min-h-[72px] sm:min-h-[118px] p-1.5 sm:p-2 flex flex-col gap-1 border-b border-slate-200/80 dark:border-slate-800/80 ${
                    isLastCol ? '' : 'border-r'
                  } transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 ${
                    isSelected
                      ? 'bg-brand-50/45 dark:bg-brand-500/10'
                      : cell.inMonth
                        ? 'bg-white dark:bg-[#11192c] hover:bg-slate-50/90 dark:hover:bg-slate-800/35'
                        : 'bg-slate-50/70 dark:bg-[#0b1120]/55 text-slate-400 dark:text-slate-600'
                  }`}
                  aria-label={`${formatDateDMY(cell.iso)}${dayEvents.length ? `, ${dayEvents.length} entries` : ''}`}
                >
                  {/* Day number top-right (Falcon/FullCalendar convention) */}
                  <div className="flex items-center justify-between gap-1">
                    {dayEvents.length > 0 ? (
                      <span className={`sm:hidden inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums ${accentTextClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
                        {dayEvents.length}
                      </span>
                    ) : (
                      <span />
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDayView(cell.iso);
                      }}
                      title={`Open ${formatDateDMY(cell.iso)}`}
                      className={`inline-flex items-center justify-center min-w-[26px] h-[26px] px-1 rounded-full text-xs tabular-nums leading-none transition-colors cursor-pointer ${
                        isToday
                          ? `${todayCircleClass} font-bold shadow-xs`
                          : isSelected
                            ? `${accentTextClass} font-bold ring-1 ring-inset ring-brand-300 dark:ring-brand-500/60`
                            : cell.inMonth
                              ? 'text-[#344050] dark:text-slate-200 font-semibold hover:bg-slate-200/70 dark:hover:bg-slate-700'
                              : 'text-slate-400 dark:text-slate-600 font-medium hover:bg-slate-200/50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {cell.day}
                    </button>
                  </div>

                  {/* Desktop Falcon Event Bars */}
                  <div className="hidden sm:flex flex-col gap-1 min-w-0 mt-0.5">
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
                        className={`w-full text-left truncate rounded-[3px] border-l-[3px] px-2 py-0.5 text-[11px] font-medium leading-snug transition-colors cursor-pointer ${eventBarClass}`}
                      >
                        {ev.chipLabel || ev.title}
                      </button>
                    ))}
                    {overflowCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDayView(cell.iso);
                        }}
                        className={`px-1 text-left text-[11px] font-semibold tabular-nums hover:underline cursor-pointer ${accentTextClass}`}
                      >
                        +{overflowCount} more
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Slim Falcon Selected-Day Summary Footer */}
          <div className="px-4 sm:px-5 py-3 bg-slate-50/75 dark:bg-slate-900/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
              <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
              <span className="font-semibold text-[#232e3c] dark:text-white tabular-nums">
                {formatWeekdayLong(selectedDate)}, {formatDateDMY(selectedDate)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                {selectedEvents.length} {selectedEvents.length === 1 ? 'entry' : 'entries'}
              </span>
              {selectedEvents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setView('day')}
                  className={`font-semibold hover:underline cursor-pointer ml-1 ${accentTextClass}`}
                >
                  Open Day View
                </button>
              )}
            </div>
            {onAddForDate && (
              <button
                type="button"
                onClick={() => onAddForDate(selectedDate)}
                className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] hover:bg-slate-100 dark:hover:bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add on {formatDateDMY(selectedDate)}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {view === 'week' && (
        <div className="overflow-x-auto">
          <div className="grid grid-cols-7 min-w-[780px] divide-x divide-slate-200/80 dark:divide-slate-800/80">
            {weekDates.map((iso) => {
              const d = parseIsoDate(iso);
              const dayEvents = eventsByDate.get(iso) ?? [];
              const isToday = iso === todayIso;
              const isSelected = iso === selectedDate;
              return (
                <div
                  key={iso}
                  className={`flex flex-col min-h-[400px] ${
                    isToday
                      ? 'bg-brand-50/30 dark:bg-brand-500/8'
                      : isSelected
                        ? 'bg-slate-50/60 dark:bg-slate-800/20'
                        : 'bg-white dark:bg-[#11192c]'
                  }`}
                >
                  <div className="px-2.5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-50/75 dark:bg-slate-800/40 flex flex-col items-center gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                      {WEEKDAYS_SHORT[d.getDay()]}
                    </span>
                    <button
                      type="button"
                      onClick={() => openDayView(iso)}
                      className={`inline-flex items-center justify-center w-8 h-8 rounded-full text-sm tabular-nums transition-colors cursor-pointer ${
                        isToday
                          ? `${todayCircleClass} font-bold shadow-xs`
                          : 'text-[#232e3c] dark:text-slate-100 font-semibold hover:bg-slate-200/80 dark:hover:bg-slate-700'
                      }`}
                    >
                      {d.getDate()}
                    </button>
                  </div>

                  <div className="flex-1 p-2 space-y-2">
                    {loading ? (
                      <div className="h-14 rounded-md bg-slate-100 dark:bg-slate-800 animate-pulse" />
                    ) : dayEvents.length === 0 ? (
                      <div className="pt-8 text-center">
                        {onAddForDate && (
                          <button
                            type="button"
                            onClick={() => onAddForDate(iso)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-brand-600 dark:hover:text-brand-300 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add</span>
                          </button>
                        )}
                      </div>
                    ) : (
                      dayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectEvent(ev.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectEvent(ev.id);
                            }
                          }}
                          className={`rounded-[4px] border-l-[3px] p-2 text-left transition-colors cursor-pointer ${eventBarClass}`}
                        >
                          <p className="text-xs font-semibold leading-snug break-words">
                            {ev.title}
                          </p>
                          {ev.meta && (
                            <p className="text-[10.5px] opacity-80 mt-0.5 tabular-nums truncate">
                              {ev.meta}
                            </p>
                          )}
                          {ev.subtitle && (
                            <p className="text-[11px] opacity-85 mt-1 line-clamp-2 leading-snug">
                              {ev.subtitle}
                            </p>
                          )}
                          {onEditEvent && (
                            <div className="mt-1.5 flex justify-end">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onEditEvent(ev.id);
                                }}
                                className="p-1 rounded hover:bg-white/60 dark:hover:bg-slate-900/50 transition-colors cursor-pointer"
                                aria-label={`Edit ${ev.title}`}
                                title="Edit"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* DAY VIEW */}
      {view === 'day' && (
        <div className="p-4 sm:p-6">
          {loading ? (
            <div className="space-y-2.5">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : selectedEvents.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4">
              <div className="w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-brand-600 dark:text-brand-300 mb-3">
                <CalendarDays className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                {emptyDayText}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                {formatWeekdayLong(selectedDate)}, {formatDateDMY(selectedDate)}
              </p>
              {onAddForDate && (
                <button
                  type="button"
                  onClick={() => onAddForDate(selectedDate)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{addLabel}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-slate-200/85 dark:border-slate-800 divide-y divide-slate-200/80 dark:divide-slate-800 overflow-hidden">
              {selectedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 bg-white dark:bg-[#0b1120]/40 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span className={`w-2.5 h-2.5 rounded-full mt-1.5 shrink-0 ${dotClass}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#232e3c] dark:text-white break-words">
                        {ev.title}
                      </p>
                      {ev.subtitle && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                          {ev.subtitle}
                        </p>
                      )}
                      {ev.meta && (
                        <p className={`text-xs font-mono tabular-nums mt-1 ${accentTextClass}`}>
                          {ev.meta}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => onSelectEvent(ev.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>View</span>
                    </button>
                    {onEditEvent && (
                      <button
                        type="button"
                        onClick={() => onEditEvent(ev.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-brand-600 dark:text-brand-300 hover:bg-brand-50 dark:hover:bg-brand-500/15 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* LIST VIEW (Falcon grouped chronological agenda) */}
      {view === 'list' && (
        <div>
          {loading ? (
            <div className="p-5 space-y-2.5">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : groupedListDates.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center py-16 px-4">
              <div className="w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-500/15 flex items-center justify-center text-brand-600 dark:text-brand-300 mb-3">
                <CalendarDays className="w-5 h-5" />
              </div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                No entries recorded for {MONTH_NAMES[monthIndex]} {year}.
              </p>
              {onAddForDate && (
                <button
                  type="button"
                  onClick={() => onAddForDate(selectedDate)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-brand-600 hover:bg-brand-700 text-white px-4 py-2 text-xs font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{addLabel}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-slate-200/85 dark:divide-slate-800/85">
              {groupedListDates.map((iso) => {
                const dayEvents = eventsByDate.get(iso) ?? [];
                const isToday = iso === todayIso;
                return (
                  <div key={iso}>
                    <div
                      className={`px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 text-xs ${
                        isToday
                          ? 'bg-brand-50/75 dark:bg-brand-500/15 text-brand-700 dark:text-brand-200'
                          : 'bg-slate-50/85 dark:bg-slate-800/45 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => openDayView(iso)}
                        className="font-bold hover:underline cursor-pointer"
                      >
                        {formatWeekdayLong(iso)}{isToday ? ' (Today)' : ''}
                      </button>
                      <span className="font-mono tabular-nums font-semibold">
                        {formatDateDMY(iso)}
                      </span>
                    </div>
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {dayEvents.map((ev) => (
                        <li
                          key={ev.id}
                          className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/35 transition-colors"
                        >
                          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                            <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 sm:w-44 shrink-0 truncate">
                              {ev.meta || formatDateDMY(ev.date)}
                            </span>
                            <span className={`w-2.5 h-2.5 rounded-full mt-1 sm:mt-0 shrink-0 ${dotClass}`} />
                            <button
                              type="button"
                              onClick={() => onSelectEvent(ev.id)}
                              className="text-left min-w-0 flex-1 cursor-pointer group"
                            >
                              <p className="text-sm font-semibold text-[#232e3c] dark:text-white group-hover:text-brand-600 dark:group-hover:text-brand-300 truncate transition-colors">
                                {ev.title}
                              </p>
                              {ev.subtitle && (
                                <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                                  {ev.subtitle}
                                </p>
                              )}
                            </button>
                          </div>
                          <div className="inline-flex items-center gap-1 shrink-0 self-end sm:self-center">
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
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
