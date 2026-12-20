import React, { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import type { AppPage, PaginatedResponse } from '../../shared/types';
import { EmptyState } from '../../components/common/EmptyState';

interface SearchHit {
  module: 'CourtDairy' | 'VolumnBook' | 'JusticeSchedule';
  id: number;
  serialNo: string;
  primaryTitle: string;
  subtitle: string;
  dateLabel: string;
  resultLabel: string;
  remarks: string;
}

interface GlobalSearchPageProps {
  query: string;
  onQueryChange: (q: string) => void;
  onNavigate: (page: AppPage) => void;
}

export const GlobalSearchPage: React.FC<GlobalSearchPageProps> = ({
  query,
  onQueryChange,
  onNavigate,
}) => {
  const { showToast } = useToast();
  const [debounced, setDebounced] = useState(query);
  const [moduleFilter, setModuleFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [justiceFilter, setJusticeFilter] = useState('');
  const [exact, setExact] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(query);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: '20',
        module: moduleFilter,
        exact: exact ? 'true' : 'false',
      });
      if (debounced) qs.set('q', debounced);
      if (dateFrom) qs.set('dateFrom', dateFrom);
      if (dateTo) qs.set('dateTo', dateTo);
      if (resultFilter) qs.set('result', resultFilter);
      if (justiceFilter) qs.set('justice', justiceFilter);

      const data = await apiFetch<PaginatedResponse<SearchHit>>(`/api/search?${qs.toString()}`);
      setHits(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      if (data.page !== page) setPage(data.page);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Search failed.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, moduleFilter, exact, debounced, dateFrom, dateTo, resultFilter, justiceFilter, showToast]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  const clearAll = () => {
    onQueryChange('');
    setModuleFilter('all');
    setDateFrom('');
    setDateTo('');
    setResultFilter('');
    setJusticeFilter('');
    setExact(false);
    setPage(1);
  };

  const moduleToPage = (m: SearchHit['module']): AppPage =>
    m === 'CourtDairy' ? 'court-dairy' : m === 'VolumnBook' ? 'volume-book' : 'justice-schedule';

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="Search Serial No, Case No, Justice Name, Venue, Description, Remarks, or DD-MM-YYYY date..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] pl-9 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors pr-3 py-2.5 text-sm"
            />
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap select-none">
            <input
              type="checkbox"
              checked={exact}
              onChange={(e) => {
                setExact(e.target.checked);
                setPage(1);
              }}
              className="rounded border-slate-300 text-brand-600 accent-brand-600 focus:ring-brand-500/30"
            />
            <span>Exact match</span>
          </label>
          <button
            type="button"
            onClick={clearAll}
            className="text-xs font-medium text-brand-600 dark:text-brand-200 hover:underline whitespace-nowrap"
          >
            Clear filters
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <select
            value={moduleFilter}
            onChange={(e) => {
              setModuleFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
          >
            <option value="all">All Modules</option>
            <option value="court_dairy">CourtDairy</option>
            <option value="volume_book">VolumnBook</option>
            <option value="justice_schedule">JusticeSchedule</option>
          </select>
          <input
            type="text"
            value={resultFilter}
            onChange={(e) => {
              setResultFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by Result"
            className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={justiceFilter}
            onChange={(e) => {
              setJusticeFilter(e.target.value);
              setPage(1);
            }}
            placeholder="Filter by Justice Name"
            className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
          />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setDateFrom(e.target.value);
              setPage(1);
            }}
            aria-label="Date from"
            className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setDateTo(e.target.value);
              setPage(1);
            }}
            aria-label="Date to"
            className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono"
          />
        </div>
      </div>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
          {total.toLocaleString()} matching record(s) across selected modules
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Searching registry...</div>
        ) : hits.length === 0 ? (
          <EmptyState
            icon={Search}
            title="No matching records found"
            description="Try broader keywords, switch off exact match, or clear date filters."
          />
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {hits.map((hit) => (
              <li key={`${hit.module}-${hit.id}`} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-brand-50/35 dark:hover:bg-slate-800/40">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-brand-600 dark:text-brand-200">{hit.module}</span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">{hit.serialNo}</span>
                    <span className="text-slate-300 dark:text-slate-700">·</span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{hit.dateLabel}</span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {hit.primaryTitle}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-1">
                    {hit.subtitle} {hit.remarks ? `· Remarks: ${hit.remarks}` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">{hit.resultLabel}</span>
                  <button
                    type="button"
                    onClick={() => onNavigate(moduleToPage(hit.module))}
                    className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 dark:text-brand-200 hover:underline whitespace-nowrap"
                  >
                    <span>Open Module</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
            <span className="font-mono tabular-nums text-slate-500">Page {page} of {totalPages}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 py-1.5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 dark:border-slate-700/80 px-3 py-1.5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
