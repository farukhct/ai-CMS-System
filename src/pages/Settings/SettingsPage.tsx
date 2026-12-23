import React, { useState } from 'react';
import { Printer, RotateCcw, Save } from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  AppSettings,
  PrintHeaderColor,
  PrintHeaderStyle,
  PrintOrientation,
  PrintPaperSize,
} from '../../shared/types';
import { PRINT_ACCENT_HEX, triggerPrintTable } from '../../components/common/PrintDocument';

const PRINT_DEFAULTS: Pick<
  AppSettings,
  | 'printPaperSize'
  | 'printOrientation'
  | 'printMarginMm'
  | 'printFontSizePt'
  | 'printHeaderStyle'
  | 'printHeaderColor'
  | 'printHeaderTitle'
  | 'printHeaderSubtitle'
  | 'printHeaderNote'
  | 'printShowAddress'
  | 'printShowTimestamp'
  | 'printShowSignatures'
  | 'printShowRowStriping'
  | 'printSignatureLeft'
  | 'printSignatureRight'
  | 'printFooterText'
> = {
  printPaperSize: 'A4',
  printOrientation: 'auto',
  printMarginMm: 12,
  printFontSizePt: 10,
  printHeaderStyle: 'official',
  printHeaderColor: 'navy',
  printHeaderTitle: '',
  printHeaderSubtitle: '',
  printHeaderNote: '',
  printShowAddress: true,
  printShowTimestamp: true,
  printShowSignatures: true,
  printShowRowStriping: true,
  printSignatureLeft: 'Prepared By',
  printSignatureRight: 'Verified / Registrar',
  printFooterText: '',
};

const COLOR_OPTIONS: Array<{ id: PrintHeaderColor; label: string }> = [
  { id: 'navy', label: 'Navy' },
  { id: 'cobalt', label: 'Cobalt' },
  { id: 'slate', label: 'Slate' },
  { id: 'black', label: 'B&W' },
];

export const SettingsPage: React.FC = () => {
  const { settings, updateSettingsLocal } = useAuth();
  const { showToast } = useToast();

  const [form, setForm] = useState<AppSettings>({ ...PRINT_DEFAULTS, ...settings });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiFetch<AppSettings>('/api/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      updateSettingsLocal(updated);
      setForm({ ...PRINT_DEFAULTS, ...updated });
      showToast('Court office and print setup settings saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTestPrint = () => {
    triggerPrintTable({
      courtName: form.courtName,
      divisionName: form.divisionName,
      title: 'Print Setup Test Sheet',
      headers: ['Serial No', 'Case No', 'Result', 'Date', 'Remarks'],
      rows: [
        ['CD-2026-0001', 'W.P. 1250/2026', 'Absolute', '23-12-2026', 'Sample printed entry'],
        ['CD-2026-0002', 'W.P. 1325/2026', 'Disposed of', '24-12-2026', 'Verify margins & headers'],
      ],
      totalCount: 2,
      timeFormat: form.timeFormat,
      printSettings: form,
      forceStandalone: true,
    });
  };

  const accentHex = PRINT_ACCENT_HEX[form.printHeaderColor];

  return (
    <form onSubmit={handleSave} className="max-w-3xl space-y-6">
      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Court Office Profile</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Printed on official A4 sheets, PDF, Excel, and Word reports.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Court / Office Name</label>
            <input
              type="text"
              required
              value={form.courtName}
              onChange={(e) => setForm((f) => ({ ...f, courtName: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Division / Section</label>
            <input
              type="text"
              required
              value={form.divisionName}
              onChange={(e) => setForm((f) => ({ ...f, divisionName: e.target.value }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Address</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
          />
        </div>
      </section>

      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Display &amp; Serial Prefixes</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Dates are stored in ISO YYYY-MM-DD and displayed in Bangladesh office format DD-MM-YYYY.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Time Format</label>
            <select
              value={form.timeFormat}
              onChange={(e) => setForm((f) => ({ ...f, timeFormat: e.target.value as '12h' | '24h' }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            >
              <option value="12h">12-hour (e.g. 10:30 AM)</option>
              <option value="24h">24-hour (e.g. 14:30)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Session Expiration (hours)</label>
            <input
              type="number"
              min={1}
              max={168}
              value={form.sessionTimeoutHours}
              onChange={(e) => setForm((f) => ({ ...f, sessionTimeoutHours: Number(e.target.value) || 12 }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">CourtDairy Prefix</label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.serialPrefixCourtDairy}
              onChange={(e) => setForm((f) => ({ ...f, serialPrefixCourtDairy: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">VolumnBook Prefix</label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.serialPrefixVolumeBook}
              onChange={(e) => setForm((f) => ({ ...f, serialPrefixVolumeBook: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">JusticeSchedule Prefix</label>
            <input
              type="text"
              required
              maxLength={8}
              value={form.serialPrefixJusticeSchedule}
              onChange={(e) => setForm((f) => ({ ...f, serialPrefixJusticeSchedule: e.target.value.toUpperCase() }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm font-mono"
            />
          </div>
        </div>

        <label className="flex items-start gap-2.5 pt-2 text-sm text-slate-700 dark:text-slate-300">
          <input
            type="checkbox"
            checked={form.enforceVolumeDateSequence}
            onChange={(e) => setForm((f) => ({ ...f, enforceVolumeDateSequence: e.target.checked }))}
            className="mt-0.5 rounded border-slate-300 text-brand-600"
          />
          <span>
            Enforce chronological VolumnBook dates (Judgement Date ≤ Draft Date ≤ Final Date ≤ Dispatch Date)
          </span>
        </label>
      </section>

      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Print Setup</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Customize paper size, orientation, margins, headers, signatures, and footer text for CourtDairy, VolumnBook, and JusticeSchedule printouts.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, ...PRINT_DEFAULTS }))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={handleTestPrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 dark:border-brand-700/70 bg-brand-50 dark:bg-brand-500/15 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-200 hover:bg-brand-100 dark:hover:bg-brand-500/25 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Test Print</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Paper Size</label>
            <select
              value={form.printPaperSize}
              onChange={(e) => setForm((f) => ({ ...f, printPaperSize: e.target.value as PrintPaperSize }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
            >
              <option value="A4">A4 (210 × 297 mm)</option>
              <option value="Legal">Legal (8.5 × 14 in)</option>
              <option value="Letter">Letter (8.5 × 11 in)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Orientation</label>
            <select
              value={form.printOrientation}
              onChange={(e) => setForm((f) => ({ ...f, printOrientation: e.target.value as PrintOrientation }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
            >
              <option value="auto">Auto (Wide → Landscape)</option>
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Margin (mm)</label>
            <input
              type="number"
              min={5}
              max={30}
              value={form.printMarginMm}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  printMarginMm: Math.min(30, Math.max(5, Number(e.target.value) || 12)),
                }))
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Font Size (pt)</label>
            <input
              type="number"
              min={8}
              max={14}
              value={form.printFontSizePt}
              onChange={(e) =>
                setForm((f) => ({
                  ...f,
                  printFontSizePt: Math.min(14, Math.max(8, Number(e.target.value) || 10)),
                }))
              }
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Header Style</label>
            <select
              value={form.printHeaderStyle}
              onChange={(e) => setForm((f) => ({ ...f, printHeaderStyle: e.target.value as PrintHeaderStyle }))}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm"
            >
              <option value="official">Official (Centered + Shaded Table Header)</option>
              <option value="compact">Compact (Tighter Header Spacing)</option>
              <option value="minimal">Minimal (Left-aligned, Ink-saving)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Print Accent Color</label>
            <div className="grid grid-cols-4 gap-2">
              {COLOR_OPTIONS.map((opt) => {
                const active = form.printHeaderColor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, printHeaderColor: opt.id }))}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition-colors cursor-pointer ${
                      active
                        ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/15 text-slate-900 dark:text-white ring-1 ring-brand-500/30'
                        : 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: PRINT_ACCENT_HEX[opt.id] }}
                    />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-slate-200/80 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#0b1120]/60 p-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-100">Custom Print Header</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Optional overrides for the heading shown at the top of printed sheets. Leave blank to use the Court Office Profile above.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Custom Header Title</label>
              <input
                type="text"
                maxLength={160}
                value={form.printHeaderTitle}
                onChange={(e) => setForm((f) => ({ ...f, printHeaderTitle: e.target.value }))}
                placeholder={form.courtName || 'Court / Office Name'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Custom Header Subtitle</label>
              <input
                type="text"
                maxLength={160}
                value={form.printHeaderSubtitle}
                onChange={(e) => setForm((f) => ({ ...f, printHeaderSubtitle: e.target.value }))}
                placeholder={form.divisionName || 'Division / Section'}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Custom Header Note / Contact Line (optional)</label>
            <input
              type="text"
              maxLength={200}
              value={form.printHeaderNote}
              onChange={(e) => setForm((f) => ({ ...f, printHeaderNote: e.target.value }))}
              placeholder="e.g. Phone, email, memo number, or official notice line"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Left Signature Label</label>
            <input
              type="text"
              maxLength={60}
              value={form.printSignatureLeft}
              onChange={(e) => setForm((f) => ({ ...f, printSignatureLeft: e.target.value }))}
              placeholder="Prepared By"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Right Signature Label</label>
            <input
              type="text"
              maxLength={60}
              value={form.printSignatureRight}
              onChange={(e) => setForm((f) => ({ ...f, printSignatureRight: e.target.value }))}
              placeholder="Verified / Registrar"
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Custom Footer Note (optional)</label>
          <input
            type="text"
            maxLength={160}
            value={form.printFooterText}
            onChange={(e) => setForm((f) => ({ ...f, printFooterText: e.target.value }))}
            placeholder={`${form.courtName} — CMS-System`}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3.5 py-2 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 text-sm text-slate-700 dark:text-slate-300">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.printShowAddress}
              onChange={(e) => setForm((f) => ({ ...f, printShowAddress: e.target.checked }))}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Show court office address</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.printShowTimestamp}
              onChange={(e) => setForm((f) => ({ ...f, printShowTimestamp: e.target.checked }))}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Show generated / printed timestamp</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.printShowSignatures}
              onChange={(e) => setForm((f) => ({ ...f, printShowSignatures: e.target.checked }))}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Show signature lines</span>
          </label>
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.printShowRowStriping}
              onChange={(e) => setForm((f) => ({ ...f, printShowRowStriping: e.target.checked }))}
              className="rounded border-slate-300 text-brand-600"
            />
            <span>Alternate table row shading</span>
          </label>
        </div>

        {/* Live Mini Print Preview */}
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-[#0b1120] p-4">
          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
            <span className="font-medium uppercase tracking-wide">Live Print Preview</span>
            <span className="font-mono tabular-nums">
              {form.printPaperSize} · {form.printOrientation} · {form.printMarginMm}mm · {form.printFontSizePt}pt
            </span>
          </div>
          <div className="mx-auto max-w-lg rounded border border-slate-200 bg-white text-slate-900 shadow-xs p-4">
            <div
              className={`${form.printHeaderStyle === 'minimal' ? 'text-left' : 'text-center'} ${
                form.printHeaderStyle === 'compact' ? 'pb-1.5 mb-2' : 'pb-2 mb-3'
              }`}
              style={{
                borderBottom:
                  form.printHeaderStyle === 'minimal'
                    ? '1px solid #cbd5e1'
                    : `${form.printHeaderStyle === 'official' ? '2px' : '1px'} solid ${accentHex}`,
              }}
            >
              <div
                className={form.printHeaderStyle === 'compact' ? 'text-xs font-bold' : 'text-sm font-bold'}
                style={{ color: accentHex }}
              >
                {form.printHeaderTitle.trim() || form.courtName || 'Court Name'}
              </div>
              <div className="text-[10px] text-slate-600">
                {form.printHeaderSubtitle.trim() || form.divisionName || 'Division'}
              </div>
              {form.printShowAddress && form.address && (
                <div className="text-[9px] text-slate-500">{form.address}</div>
              )}
              {form.printHeaderNote.trim() && (
                <div className="text-[8.5px] italic text-slate-500">{form.printHeaderNote.trim()}</div>
              )}
              {form.printShowTimestamp && (
                <div className="text-[8.5px] font-mono text-slate-400 mt-0.5">
                  Generated: 23-12-2026 07:06 AM · Sample Preview
                </div>
              )}
            </div>
            <table className="w-full border-collapse text-[9.5px]">
              <thead>
                <tr>
                  {['Serial No', 'Case No', 'Result'].map((h) => (
                    <th
                      key={h}
                      className="border px-2 py-1 text-left font-semibold"
                      style={{
                        backgroundColor: form.printHeaderStyle === 'official' ? accentHex : '#f1f5f9',
                        color: form.printHeaderStyle === 'official' ? '#ffffff' : '#0f172a',
                        borderColor: form.printHeaderStyle === 'official' ? accentHex : '#cbd5e1',
                      }}
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2 py-1">CD-2026-0001</td>
                  <td className="border border-slate-300 px-2 py-1">W.P. 1250/2026</td>
                  <td className="border border-slate-300 px-2 py-1">Absolute</td>
                </tr>
                <tr className={form.printShowRowStriping ? 'bg-slate-50' : ''}>
                  <td className="border border-slate-300 px-2 py-1">CD-2026-0002</td>
                  <td className="border border-slate-300 px-2 py-1">W.P. 1325/2026</td>
                  <td className="border border-slate-300 px-2 py-1">Disposed of</td>
                </tr>
              </tbody>
            </table>
            {form.printShowSignatures && (
              <div className="mt-5 flex items-center justify-between text-[8.5px] text-slate-500">
                <span className="border-t border-slate-400 pt-0.5 px-3">
                  {form.printSignatureLeft || 'Prepared By'}
                </span>
                <span className="border-t border-slate-400 pt-0.5 px-3">
                  {form.printSignatureRight || 'Verified / Registrar'}
                </span>
              </div>
            )}
            <div className="mt-2.5 flex items-center justify-between text-[8px] text-slate-400">
              <span>{form.printFooterText.trim() || `${form.courtName || 'Court'} — CMS-System`}</span>
              <span>{form.printShowTimestamp ? 'Printed 23-12-2026' : ''}</span>
            </div>
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-brand-600 hover:bg-brand-700 text-white shadow-[0_4px_12px_rgba(69,112,234,0.2)] transition-colors px-5 py-2.5 text-sm font-medium disabled:opacity-60 cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving...' : 'Save Settings'}</span>
        </button>
      </div>
    </form>
  );
};

