/**
 * Date and time helpers ensuring ISO YYYY-MM-DD storage and DD-MM-YYYY display
 * without local-timezone shifting issues.
 */

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/** Convert ISO YYYY-MM-DD to Bangladesh office DD-MM-YYYY */
export function formatDateDMY(iso: string | null | undefined): string {
  if (!iso) return '—';
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    const [y, m, d] = trimmed.slice(0, 10).split('-');
    return `${d}-${m}-${y}`;
  }
  return trimmed;
}

/** Convert DD-MM-YYYY or YYYY-MM-DD to ISO YYYY-MM-DD if valid */
export function parseAnyDateToIso(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  if (isIsoDate(trimmed)) return trimmed;
  const dmyMatch = trimmed.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  if (dmyMatch) {
    const candidate = `${dmyMatch[3]}-${dmyMatch[2]}-${dmyMatch[1]}`;
    if (isIsoDate(candidate)) return candidate;
  }
  return '';
}

export function formatDateTimeDMY(isoTimestamp: string | null | undefined, timeFormat: '12h' | '24h' = '12h'): string {
  if (!isoTimestamp) return '—';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = d.getHours();
  const min = String(d.getMinutes()).padStart(2, '0');
  const time =
    timeFormat === '12h'
      ? `${String(hh % 12 || 12).padStart(2, '0')}:${min} ${hh >= 12 ? 'PM' : 'AM'}`
      : `${String(hh).padStart(2, '0')}:${min}`;
  return `${dd}-${mm}-${yyyy} ${time}`;
}

export function formatScheduleTime(timeHHMM: string | null | undefined, mode: '12h' | '24h' = '12h'): string {
  if (!timeHHMM) return '—';
  const match = timeHHMM.trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return timeHHMM;
  const h = Number(match[1]);
  const m = match[2];
  if (h < 0 || h > 23) return timeHHMM;
  if (mode === '24h') {
    return `${String(h).padStart(2, '0')}:${m}`;
  }
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${m} ${suffix}`;
}

export function getTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

export function getMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split('-').map(Number);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (!m || m < 1 || m > 12) return yearMonth;
  return `${months[m - 1]} ${String(y).slice(-2)}`;
}
