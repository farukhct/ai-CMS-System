import React, { useState } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import { Modal } from './Modal';
import { parseCsv } from '../../shared/csv';
import { apiFetch } from '../../services/api';
import { useToast } from '../../context/ToastContext';

interface CsvImportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  endpoint: string;
  expectedColumns: string[];
  sampleLine: string;
  onSuccess: () => void;
}

export const CsvImportModal: React.FC<CsvImportModalProps> = ({
  open,
  onClose,
  title,
  endpoint,
  expectedColumns,
  sampleLine,
  onSuccess,
}) => {
  const { showToast } = useToast();
  const [csvText, setCsvText] = useState('');
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [importErrors, setImportErrors] = useState<string[]>([]);

  const preview = csvText.trim() ? parseCsv(csvText) : { headers: [], rows: [] };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      showToast('CSV file must be smaller than 2 MB.', 'error');
      return;
    }
    setFileName(file.name);
    setImportErrors([]);
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ''));
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvText.trim()) {
      showToast('Please select a CSV file or paste CSV rows first.', 'warning');
      return;
    }
    setBusy(true);
    setImportErrors([]);
    try {
      const res = await apiFetch<{ imported: number; skipped: number; errors: string[] }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ csv: csvText }),
      });
      if (res.imported > 0) {
        showToast(`Imported ${res.imported} record(s)${res.skipped ? `, ${res.skipped} skipped` : ''}.`, 'success');
        onSuccess();
      } else {
        showToast('No records were imported. Please review the row errors below.', 'warning');
      }
      if (res.errors.length > 0) {
        setImportErrors(res.errors);
      } else {
        setCsvText('');
        setFileName('');
        onClose();
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Import failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle="Upload or paste RFC-4180 CSV data to preview and import records (max 500 rows per batch)"
      maxWidthClass="max-w-3xl"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-[#2a3547] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={handleImport}
            disabled={busy || preview.rows.length === 0}
            className="rounded-md bg-brand-500 hover:bg-brand-600 text-white px-4 py-2 text-sm font-semibold shadow-sm shadow-brand-500/20 disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {busy ? 'Importing...' : `Import ${preview.rows.length} Row(s)`}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-brand-50/40 dark:bg-slate-950/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
          <div className="flex items-center gap-2 font-semibold text-[#2a3547] dark:text-slate-100">
            <FileSpreadsheet className="w-4 h-4 text-brand-500 dark:text-brand-200" />
            <span>Accepted Column Headings</span>
          </div>
          <p className="font-mono text-[11px]">{expectedColumns.join(', ')}</p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Dates may be supplied in DD-MM-YYYY or YYYY-MM-DD format. Example row:{' '}
            <span className="font-mono">{sampleLine}</span>
          </p>
        </div>

        <label className="flex flex-col items-center justify-center rounded-xl border border-dashed border-brand-200 dark:border-slate-700 bg-white dark:bg-slate-950 py-6 px-4 cursor-pointer hover:border-brand-500 hover:bg-brand-50/30 dark:hover:bg-brand-500/5 transition-colors">
          <Upload className="w-5 h-5 text-brand-500 mb-1.5" />
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {fileName || 'Choose a CSV file from your computer'}
          </span>
          <span className="text-xs text-slate-500 mt-0.5">UTF-8 .csv up to 2 MB</span>
          <input type="file" accept=".csv,text/csv" onChange={handleFile} className="sr-only" />
        </label>

        {preview.rows.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Previewing first {Math.min(5, preview.rows.length)} of {preview.rows.length} row(s)
            </p>
            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                  <tr>
                    {preview.headers.map((h) => (
                      <th key={h} className="px-3 py-2 font-semibold whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {preview.rows.slice(0, 5).map((r, idx) => (
                    <tr key={idx}>
                      {preview.headers.map((h) => (
                        <td key={h} className="px-3 py-1.5 text-slate-600 dark:text-slate-300 max-w-[180px] truncate">
                          {r[h] || '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {importErrors.length > 0 && (
          <div className="rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-3 text-xs text-red-800 dark:text-red-200 max-h-36 overflow-y-auto space-y-1">
            <p className="font-semibold">Validation errors ({importErrors.length}):</p>
            {importErrors.map((msg, i) => (
              <p key={i} className="font-mono text-[11px]">{msg}</p>
            ))}
          </div>
        )}
      </div>
    </Modal>
  );
};
