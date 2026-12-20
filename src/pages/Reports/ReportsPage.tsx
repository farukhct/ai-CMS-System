import React, { useCallback, useEffect, useState } from 'react';
import {
  FileBarChart2,
  FileDown,
  FileSpreadsheet,
  FileText,
  Printer,
} from 'lucide-react';
import { apiDownload, apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { formatDateTimeDMY, getTodayIso } from '../../shared/dates';

type ReportModule = 'court-dairy' | 'volume-book' | 'justice-schedule';

const REPORT_TYPES: Record<ReportModule, Array<{ value: string; label: string }>> = {
  'court-dairy': [
    { value: 'custom', label: 'Date Range / Custom' },
    { value: 'daily', label: 'Daily Report' },
    { value: 'monthly', label: 'Monthly Report' },
    { value: 'yearly', label: 'Yearly Report' },
    { value: 'case-wise', label: 'Case-wise Report' },
    { value: 'result-wise', label: 'Result-wise Report' },
  ],
  'volume-book': [
    { value: 'custom', label: 'Date Range / Custom' },
    { value: 'daily', label: 'Daily Report' },
    { value: 'monthly', label: 'Monthly Report' },
    { value: 'yearly', label: 'Yearly Report' },
    { value: 'justice-wise', label: 'Justice-wise Report' },
    { value: 'case-wise', label: 'Case-wise Report' },
    { value: 'draft-pending', label: 'Draft Pending Report' },
    { value: 'final-pending', label: 'Final Pending Report' },
    { value: 'sent', label: 'Sent Report' },
  ],
  'justice-schedule': [
    { value: 'custom', label: 'Date Range Schedule' },
    { value: 'daily', label: 'Daily Schedule' },
    { value: 'weekly', label: 'Weekly Schedule' },
    { value: 'monthly', label: 'Monthly Schedule' },
  ],
};

interface ReportResponse {
  courtName: string;
  divisionName: string;
  title: string;
  subtitle: string;
  generatedAt: string;
  headers: string[];
  rows: string[][];
  facets: { justices: string[]; results: string[] };
}

export const ReportsPage: React.FC = () => {
  const { settings, hasPermission } = useAuth();
  const { showToast } = useToast();
  const canExport = hasPermission('reports.export');

  const today = getTodayIso();
  const [moduleSlug, setModuleSlug] = useState<ReportModule>('court-dairy');
  const [reportType, setReportType] = useState('custom');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [year, setYear] = useState(today.slice(0, 4));
  const [justiceName, setJusticeName] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const [caseNo, setCaseNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState<string | null>(null);
  const [report, setReport] = useState<ReportResponse | null>(null);

  const buildQuery = useCallback(() => {
    const qs = new URLSearchParams({ reportType });
    if (dateFrom) qs.set('dateFrom', dateFrom);
    if (dateTo) qs.set('dateTo', dateTo);
    if (month) qs.set('month', month);
    if (year) qs.set('year', year);
    if (justiceName) qs.set('justiceName', justiceName);
    if (resultFilter) qs.set('result', resultFilter);
    if (caseNo) qs.set('caseNo', caseNo);
    return qs;
  }, [reportType, dateFrom, dateTo, month, year, justiceName, resultFilter, caseNo]);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const qs = buildQuery();
      const data = await apiFetch<ReportResponse>(`/api/reports/${moduleSlug}?${qs.toString()}`);
      setReport(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to generate report.', 'error');
    } finally {
      setLoading(false);
    }
  }, [moduleSlug, buildQuery, showToast]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleModuleChange = (next: ReportModule) => {
    setModuleSlug(next);
    setReportType('custom');
    setJusticeName('');
    setResultFilter('');
    setCaseNo('');
  };

  const handleExport = async (format: 'pdf' | 'xlsx' | 'docx' | 'csv') => {
    setExporting(format);
    try {
      const qs = buildQuery();
      qs.set('format', format);
      await apiDownload(
        `/api/reports/${moduleSlug}/export?${qs.toString()}`,
        `cms-${moduleSlug}.${format}`,
      );
      showToast(`Exported ${format.toUpperCase()} report.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Module Selector + Exports */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800">
          {[
            { id: 'court-dairy', label: 'CourtDairy Reports' },
            { id: 'volume-book', label: 'VolumnBook Reports' },
            { id: 'justice-schedule', label: 'JusticeSchedule Reports' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => handleModuleChange(tab.id as ReportModule)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                moduleSlug === tab.id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print A4</span>
          </button>
          {canExport && (
            <>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport('pdf')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-3 py-2 text-xs font-medium disabled:opacity-50 whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>{exporting === 'pdf' ? 'Building...' : 'PDF'}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport('xlsx')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{exporting === 'xlsx' ? 'Building...' : 'Excel (.xlsx)'}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport('docx')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>{exporting === 'docx' ? 'Building...' : 'Word (.docx)'}</span>
              </button>
              <button
                type="button"
                disabled={Boolean(exporting)}
                onClick={() => handleExport('csv')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#11192c] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
              >
                <FileBarChart2 className="w-3.5 h-3.5" />
                <span>CSV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Report Criteria Panel */}
      <div className="no-print rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
            >
              {REPORT_TYPES[moduleSlug].map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>

          {(reportType === 'custom' || reportType === 'daily' || reportType === 'weekly') && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                {reportType === 'daily' ? 'Target Date' : reportType === 'weekly' ? 'Week Start Date' : 'Date From'}
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono"
              />
            </div>
          )}

          {reportType === 'custom' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Date To
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono"
              />
            </div>
          )}

          {reportType === 'monthly' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Month
              </label>
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono"
              />
            </div>
          )}

          {reportType === 'yearly' && (
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                Year
              </label>
              <input
                type="number"
                min={2000}
                max={2100}
                value={year}
                onChange={(e) => setYear(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono"
              />
            </div>
          )}

          {(moduleSlug === 'court-dairy' || moduleSlug === 'volume-book') &&
            (reportType === 'case-wise' || reportType === 'custom') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Case Number
                </label>
                <input
                  type="text"
                  value={caseNo}
                  onChange={(e) => setCaseNo(e.target.value)}
                  placeholder="Optional filter"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
                />
              </div>
            )}

          {(moduleSlug === 'court-dairy' || moduleSlug === 'volume-book') &&
            (reportType === 'result-wise' || reportType === 'custom') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Result
                </label>
                <select
                  value={resultFilter}
                  onChange={(e) => setResultFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
                >
                  <option value="">All Results</option>
                  {report?.facets.results.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>
            )}

          {moduleSlug === 'volume-book' &&
            (reportType === 'justice-wise' || reportType === 'custom') && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Justice Name
                </label>
                <select
                  value={justiceName}
                  onChange={(e) => setJusticeName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
                >
                  <option value="">All Justices</option>
                  {report?.facets.justices.map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
              </div>
            )}
        </div>
      </div>

      {/* Live Preview & Printable A4 Document */}
      <div className="print-container rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-6">
        <div className="text-center border-b border-slate-200/80 dark:border-slate-800/80 pb-4 mb-5">
          <h2 className="font-display text-lg font-bold text-brand-800 dark:text-brand-200">
            {report?.courtName || settings.courtName}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {report?.divisionName || settings.divisionName}
          </p>
          <p className="text-base font-semibold text-slate-900 dark:text-white mt-2">
            {report?.title || 'Official Report Preview'}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 font-mono mt-0.5 tabular-nums">
            {report?.subtitle} · Generated {report ? formatDateTimeDMY(report.generatedAt, settings.timeFormat) : '—'} ·{' '}
            {report?.rows.length ?? 0} record(s)
          </p>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-500">Generating report preview...</div>
        ) : !report || report.rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            No database records match the selected report criteria.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="print-table w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-brand-600 text-white">
                  {report.headers.map((h) => (
                    <th key={h} className="px-3 py-2.5 font-semibold whitespace-nowrap border border-brand-800">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {report.rows.map((row, idx) => (
                  <tr
                    key={idx}
                    className={idx % 2 === 1 ? 'bg-slate-50 dark:bg-slate-800/40' : 'bg-white dark:bg-slate-900'}
                  >
                    {row.map((val, cIdx) => (
                      <td
                        key={cIdx}
                        className="px-3 py-2 border border-slate-200/80 dark:border-slate-800/80 text-slate-800 dark:text-slate-200 align-top"
                      >
                        {val}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
