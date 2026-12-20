import React, { useCallback, useEffect, useState } from 'react';
import { History, Search } from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTimeDMY } from '../../shared/dates';
import type { ActivityLogRecord, PaginatedResponse } from '../../shared/types';
import { EmptyState } from '../../components/common/EmptyState';

export const ActivityLogsPage: React.FC = () => {
  const { settings } = useAuth();
  const { showToast } = useToast();

  const [items, setItems] = useState<ActivityLogRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [moduleName, setModuleName] = useState('');
  const [action, setAction] = useState('');
  const [facets, setFacets] = useState<{ modules: string[]; actions: string[] }>({
    modules: [],
    actions: [],
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebounced(search);
      setPage(1);
    }, 250);
    return () => clearTimeout(t);
  }, [search]);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: '25' });
      if (debounced) qs.set('search', debounced);
      if (moduleName) qs.set('moduleName', moduleName);
      if (action) qs.set('action', action);

      const data = await apiFetch<
        PaginatedResponse<ActivityLogRecord> & { facets: { modules: string[]; actions: string[] } }
      >(`/api/activity-logs?${qs.toString()}`);
      setItems(data.items);
      setTotal(data.total);
      setTotalPages(data.totalPages);
      if (data.page !== page) setPage(data.page);
      setFacets(data.facets || { modules: [], actions: [] });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load activity logs.', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, debounced, moduleName, action, showToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="relative md:col-span-6">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, action, record ID, description, IP..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] pl-9 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={moduleName}
          onChange={(e) => {
            setModuleName(e.target.value);
            setPage(1);
          }}
          className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
        >
          <option value="">All Modules</option>
          {facets.modules.map((m) => (
            <option key={m} value={m}>{m}</option>
          ))}
        </select>
        <select
          value={action}
          onChange={(e) => {
            setAction(e.target.value);
            setPage(1);
          }}
          className="md:col-span-3 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
        >
          <option value="">All Actions</option>
          {facets.actions.map((a) => (
            <option key={a} value={a}>{a}</option>
          ))}
        </select>
      </div>

      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200/80 dark:border-slate-800/80 text-xs font-mono tabular-nums text-slate-500">
          {total.toLocaleString()} audit event(s)
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading audit logs...</div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={History}
            title="No audit events match"
            description="Adjust filters to view recorded user actions and security events."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50/75 dark:bg-slate-800/45 text-slate-600 dark:text-slate-300 border-b border-slate-200/80 dark:border-slate-800/80">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Timestamp</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">User</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Action</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Module</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Record</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {items.map((log) => (
                  <tr key={log.id} className="hover:bg-brand-50/35 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                      {formatDateTimeDMY(log.createdAt, settings.timeFormat)}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-white whitespace-nowrap">{log.userName}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold text-brand-600 dark:text-brand-200 whitespace-nowrap">{log.action}</td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300 whitespace-nowrap">{log.moduleName}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-500 whitespace-nowrap">{log.recordId}</td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">{log.description}</td>
                    <td className="px-4 py-2.5 font-mono text-slate-400 whitespace-nowrap">{log.ipAddress}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
