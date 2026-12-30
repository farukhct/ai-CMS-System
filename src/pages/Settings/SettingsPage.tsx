import React, { useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Columns3,
  Printer,
  RotateCcw,
  Save,
} from 'lucide-react';
import { apiFetch } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import type {
  AppSettings,
  PrintBorderStyle,
  PrintFooterAlign,
  PrintHeaderColor,
  PrintHeaderStyle,
  PrintOrientation,
  PrintPaperSize,
  PrintTextAlign,
} from '../../shared/types';
import {
  PRINT_ACCENT_HEX,
  resolvePrintConfig,
  triggerPrintTable,
} from '../../components/common/PrintDocument';

const PRINT_DEFAULTS: Pick<
  AppSettings,
  | 'printPaperSize'
  | 'printOrientation'
  | 'printMarginMm'
  | 'printFontSizePt'
  | 'printHeaderStyle'
  | 'printHeaderColor'
  | 'printShowHeader'
  | 'printHeaderTitle'
  | 'printHeaderSubtitle'
  | 'printHeaderNote'
  | 'printHeaderAlign'
  | 'printHeaderTitleSizePt'
  | 'printHeaderUppercase'
  | 'printHeaderBorderStyle'
  | 'printHeaderBorderWidthPx'
  | 'printHeaderBgColor'
  | 'printHeaderTextColor'
  | 'printHeaderPaddingMm'
  | 'printHeaderShowLogo'
  | 'printHeaderShowDocTitle'
  | 'printHeaderShowMeta'
  | 'printShowAddress'
  | 'printShowTimestamp'
  | 'printShowSignatures'
  | 'printShowRowStriping'
  | 'printSignatureLeft'
  | 'printSignatureRight'
  | 'printShowFooter'
  | 'printFooterText'
  | 'printFooterLeft'
  | 'printFooterCenter'
  | 'printFooterRight'
  | 'printFooterAlign'
  | 'printFooterFontSizePt'
  | 'printFooterBorderStyle'
  | 'printFooterBorderWidthPx'
  | 'printFooterBgColor'
  | 'printFooterTextColor'
  | 'printFooterPaddingMm'
  | 'printFooterShowPageNumber'
  | 'printFooterRepeatOnPages'
> = {
  printPaperSize: 'A4',
  printOrientation: 'auto',
  printMarginMm: 12,
  printFontSizePt: 10,
  printHeaderStyle: 'official',
  printHeaderColor: 'navy',
  printShowHeader: true,
  printHeaderTitle: '',
  printHeaderSubtitle: '',
  printHeaderNote: '',
  printHeaderAlign: 'center',
  printHeaderTitleSizePt: 16,
  printHeaderUppercase: false,
  printHeaderBorderStyle: 'solid',
  printHeaderBorderWidthPx: 2,
  printHeaderBgColor: '',
  printHeaderTextColor: '',
  printHeaderPaddingMm: 4,
  printHeaderShowLogo: false,
  printHeaderShowDocTitle: true,
  printHeaderShowMeta: true,
  printShowAddress: true,
  printShowTimestamp: true,
  printShowSignatures: true,
  printShowRowStriping: true,
  printSignatureLeft: 'Prepared By',
  printSignatureRight: 'Verified / Registrar',
  printShowFooter: true,
  printFooterText: '',
  printFooterLeft: '',
  printFooterCenter: '',
  printFooterRight: '',
  printFooterAlign: 'split',
  printFooterFontSizePt: 8,
  printFooterBorderStyle: 'solid',
  printFooterBorderWidthPx: 1,
  printFooterBgColor: '',
  printFooterTextColor: '',
  printFooterPaddingMm: 2,
  printFooterShowPageNumber: true,
  printFooterRepeatOnPages: false,
};

const COLOR_OPTIONS: Array<{ id: PrintHeaderColor; label: string }> = [
  { id: 'navy', label: 'Navy' },
  { id: 'cobalt', label: 'Cobalt' },
  { id: 'slate', label: 'Slate' },
  { id: 'black', label: 'B&W' },
];

const BORDER_OPTIONS: Array<{ id: PrintBorderStyle; label: string }> = [
  { id: 'none', label: 'None' },
  { id: 'solid', label: 'Solid' },
  { id: 'double', label: 'Double' },
  { id: 'dashed', label: 'Dashed' },
];

const INPUT_CLS =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 transition-colors px-3 py-2 text-sm';

const previewBorderCss = (style: PrintBorderStyle, widthPx: number, color: string) => {
  if (style === 'none' || widthPx <= 0) return 'none';
  const eff = style === 'double' ? Math.max(3, widthPx) : widthPx;
  return `${eff}px ${style} ${color}`;
};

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
        ['CD-2026-0002', 'W.P. 1325/2026', 'Disposed of', '24-12-2026', 'Verify margins, header & footer'],
      ],
      totalCount: 2,
      timeFormat: form.timeFormat,
      printSettings: form,
      forceStandalone: true,
    });
  };

  const cfg = resolvePrintConfig(form);
  const accentHex = cfg.accentHex;
  const headerBorderColor = form.printHeaderStyle === 'minimal' ? '#cbd5e1' : accentHex;
  const headerBorderPreview = previewBorderCss(cfg.headerBorderStyle, cfg.headerBorderWidthPx, headerBorderColor);
  const footerBorderPreview = previewBorderCss(cfg.footerBorderStyle, cfg.footerBorderWidthPx, '#cbd5e1');
  const previewLeftFooter = cfg.footerLeft || cfg.footerText || `${form.courtName || 'Court'} — CMS-System`;
  const previewRightFooter = cfg.footerRight || (cfg.showTimestamp ? 'Printed 29-12-2026' : '');

  return (
    <form onSubmit={handleSave} className="max-w-4xl space-y-6">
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
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Division / Section</label>
            <input
              type="text"
              required
              value={form.divisionName}
              onChange={(e) => setForm((f) => ({ ...f, divisionName: e.target.value }))}
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium mb-1">Address</label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            className={INPUT_CLS}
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
              className={INPUT_CLS}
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
              className={`${INPUT_CLS} font-mono tabular-nums`}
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
              className={`${INPUT_CLS} font-mono`}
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
              className={`${INPUT_CLS} font-mono`}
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
              className={`${INPUT_CLS} font-mono`}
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

      <section className="rounded-xl border border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#11192c] shadow-[0_2px_10px_-4px_rgba(42,53,71,0.05)] p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">Print Setup</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Full control over page geometry, print header, print footer, signatures, and live preview across CourtDairy, VolumnBook, and JusticeSchedule.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setForm((f) => ({ ...f, ...PRINT_DEFAULTS }))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Defaults</span>
            </button>
            <button
              type="button"
              onClick={handleTestPrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 dark:border-brand-700/70 bg-brand-50 dark:bg-brand-500/15 px-3 py-1.5 text-xs font-semibold text-brand-700 dark:text-brand-200 hover:bg-brand-100 dark:hover:bg-brand-500/25 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Test Print</span>
            </button>
          </div>
        </div>

        {/* Page Layout Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Paper Size</label>
            <select
              value={form.printPaperSize}
              onChange={(e) => setForm((f) => ({ ...f, printPaperSize: e.target.value as PrintPaperSize }))}
              className={INPUT_CLS}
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
              className={INPUT_CLS}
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
              className={`${INPUT_CLS} font-mono tabular-nums`}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Body Font Size (pt)</label>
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
              className={`${INPUT_CLS} font-mono tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">Template Style</label>
            <select
              value={form.printHeaderStyle}
              onChange={(e) => setForm((f) => ({ ...f, printHeaderStyle: e.target.value as PrintHeaderStyle }))}
              className={INPUT_CLS}
            >
              <option value="official">Official (Shaded Table Header)</option>
              <option value="compact">Compact (Tighter Spacing)</option>
              <option value="minimal">Minimal (Ink-saving)</option>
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

        {/* FULL PRINT HEADER CONTROLS */}
        <div className="space-y-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b1120]/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Print Header Setup</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Control visibility, custom text, alignment, font size, colors, divider line, logo, and metadata shown at the top of printed sheets.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={form.printShowHeader}
                onChange={(e) => setForm((f) => ({ ...f, printShowHeader: e.target.checked }))}
                className="rounded border-slate-300 text-brand-600"
              />
              <span>Show Print Header</span>
            </label>
          </div>

          <div className={`space-y-4 transition-opacity ${form.printShowHeader ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Custom Header Title</label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.printHeaderTitle}
                  onChange={(e) => setForm((f) => ({ ...f, printHeaderTitle: e.target.value }))}
                  placeholder={form.courtName || 'Court / Office Name'}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Custom Header Subtitle</label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.printHeaderSubtitle}
                  onChange={(e) => setForm((f) => ({ ...f, printHeaderSubtitle: e.target.value }))}
                  placeholder={form.divisionName || 'Division / Section'}
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Header Note / Contact / Memo Line (optional)</label>
              <input
                type="text"
                maxLength={200}
                value={form.printHeaderNote}
                onChange={(e) => setForm((f) => ({ ...f, printHeaderNote: e.target.value }))}
                placeholder="e.g. Phone, email, memo number, or official notice line"
                className={INPUT_CLS}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Header Alignment</label>
                <div className="grid grid-cols-3 gap-1 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] p-0.5">
                  {(
                    [
                      { id: 'left', label: 'Left', icon: AlignLeft },
                      { id: 'center', label: 'Center', icon: AlignCenter },
                      { id: 'right', label: 'Right', icon: AlignRight },
                    ] as Array<{ id: PrintTextAlign; label: string; icon: React.ComponentType<{ className?: string }> }>
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = form.printHeaderAlign === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        onClick={() => setForm((f) => ({ ...f, printHeaderAlign: opt.id }))}
                        className={`flex items-center justify-center rounded-md py-1.5 text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Title Size (pt)</label>
                <input
                  type="number"
                  min={10}
                  max={28}
                  value={form.printHeaderTitleSizePt}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      printHeaderTitleSizePt: Math.min(28, Math.max(10, Number(e.target.value) || 16)),
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Bottom Border</label>
                <select
                  value={form.printHeaderBorderStyle}
                  onChange={(e) => setForm((f) => ({ ...f, printHeaderBorderStyle: e.target.value as PrintBorderStyle }))}
                  className={INPUT_CLS}
                >
                  {BORDER_OPTIONS.map((b) => (
                    <option key={b.id} value={b.id}>{b.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Border Width (px)</label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={form.printHeaderBorderWidthPx}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      printHeaderBorderWidthPx: Math.min(4, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Header Text Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.printHeaderTextColor || accentHex}
                    onChange={(e) => setForm((f) => ({ ...f, printHeaderTextColor: e.target.value }))}
                    className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] p-0.5 cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Use accent"
                    value={form.printHeaderTextColor}
                    onChange={(e) => setForm((f) => ({ ...f, printHeaderTextColor: e.target.value }))}
                    className={`${INPUT_CLS} font-mono text-xs`}
                  />
                  {form.printHeaderTextColor && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, printHeaderTextColor: '' }))}
                      className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Header Background</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.printHeaderBgColor || '#ffffff'}
                    onChange={(e) => setForm((f) => ({ ...f, printHeaderBgColor: e.target.value }))}
                    className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] p-0.5 cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Transparent"
                    value={form.printHeaderBgColor}
                    onChange={(e) => setForm((f) => ({ ...f, printHeaderBgColor: e.target.value }))}
                    className={`${INPUT_CLS} font-mono text-xs`}
                  />
                  {form.printHeaderBgColor && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, printHeaderBgColor: '' }))}
                      className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Header Padding (mm)</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={form.printHeaderPaddingMm}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      printHeaderPaddingMm: Math.min(20, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-slate-700 dark:text-slate-300 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printHeaderShowLogo}
                  onChange={(e) => setForm((f) => ({ ...f, printHeaderShowLogo: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Show court emblem / logo</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printHeaderUppercase}
                  onChange={(e) => setForm((f) => ({ ...f, printHeaderUppercase: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Uppercase header title</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printShowAddress}
                  onChange={(e) => setForm((f) => ({ ...f, printShowAddress: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Show office address</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printHeaderShowDocTitle}
                  onChange={(e) => setForm((f) => ({ ...f, printHeaderShowDocTitle: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Show report / sheet title</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printHeaderShowMeta}
                  onChange={(e) => setForm((f) => ({ ...f, printHeaderShowMeta: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Show record count / serial line</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printShowRowStriping}
                  onChange={(e) => setForm((f) => ({ ...f, printShowRowStriping: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Alternate table row shading</span>
              </label>
            </div>
          </div>
        </div>

        {/* FULL PRINT FOOTER CONTROLS */}
        <div className="space-y-4 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0b1120]/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Print Footer Setup</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Control left, center, and right footer text, alignment, typography, divider line, colors, page numbers, repeating pages, and signature labels.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={form.printShowFooter}
                onChange={(e) => setForm((f) => ({ ...f, printShowFooter: e.target.checked }))}
                className="rounded border-slate-300 text-brand-600"
              />
              <span>Show Print Footer</span>
            </label>
          </div>

          <div className={`space-y-4 transition-opacity ${form.printShowFooter ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Left Footer Text</label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.printFooterLeft}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, printFooterLeft: e.target.value, printFooterText: e.target.value }))
                  }
                  placeholder={form.printFooterText || `${form.courtName || 'Court'} — CMS-System`}
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Center Footer Text</label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.printFooterCenter}
                  onChange={(e) => setForm((f) => ({ ...f, printFooterCenter: e.target.value }))}
                  placeholder="Optional notice / confidentiality"
                  className={INPUT_CLS}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Right Footer Text</label>
                <input
                  type="text"
                  maxLength={160}
                  value={form.printFooterRight}
                  onChange={(e) => setForm((f) => ({ ...f, printFooterRight: e.target.value }))}
                  placeholder="Defaults to Printed timestamp"
                  className={INPUT_CLS}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Footer Layout</label>
                <div className="grid grid-cols-4 gap-1 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-[#0b1120] p-0.5">
                  {(
                    [
                      { id: 'split', label: '3-Column Split', icon: Columns3 },
                      { id: 'left', label: 'Left', icon: AlignLeft },
                      { id: 'center', label: 'Center', icon: AlignCenter },
                      { id: 'right', label: 'Right', icon: AlignRight },
                    ] as Array<{ id: PrintFooterAlign; label: string; icon: React.ComponentType<{ className?: string }> }>
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = form.printFooterAlign === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        title={opt.label}
                        onClick={() => setForm((f) => ({ ...f, printFooterAlign: opt.id }))}
                        className={`flex items-center justify-center rounded-md py-1.5 text-xs transition-colors cursor-pointer ${
                          active
                            ? 'bg-brand-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Footer Font Size (pt)</label>
                <input
                  type="number"
                  min={6}
                  max={12}
                  value={form.printFooterFontSizePt}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      printFooterFontSizePt: Math.min(12, Math.max(6, Number(e.target.value) || 8)),
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Top Border</label>
                <select
                  value={form.printFooterBorderStyle}
                  onChange={(e) => setForm((f) => ({ ...f, printFooterBorderStyle: e.target.value as PrintBorderStyle }))}
                  className={INPUT_CLS}
                >
                  {BORDER_OPTIONS.map((b) => (
                    <option key={b.id} value={b.id}>{b.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Border Width (px)</label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={form.printFooterBorderWidthPx}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      printFooterBorderWidthPx: Math.min(4, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Footer Text Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.printFooterTextColor || '#64748b'}
                    onChange={(e) => setForm((f) => ({ ...f, printFooterTextColor: e.target.value }))}
                    className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] p-0.5 cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Muted slate"
                    value={form.printFooterTextColor}
                    onChange={(e) => setForm((f) => ({ ...f, printFooterTextColor: e.target.value }))}
                    className={`${INPUT_CLS} font-mono text-xs`}
                  />
                  {form.printFooterTextColor && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, printFooterTextColor: '' }))}
                      className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Footer Background</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={form.printFooterBgColor || '#ffffff'}
                    onChange={(e) => setForm((f) => ({ ...f, printFooterBgColor: e.target.value }))}
                    className="h-9 w-11 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0b1120] p-0.5 cursor-pointer shrink-0"
                  />
                  <input
                    type="text"
                    maxLength={7}
                    placeholder="Transparent"
                    value={form.printFooterBgColor}
                    onChange={(e) => setForm((f) => ({ ...f, printFooterBgColor: e.target.value }))}
                    className={`${INPUT_CLS} font-mono text-xs`}
                  />
                  {form.printFooterBgColor && (
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, printFooterBgColor: '' }))}
                      className="text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-white whitespace-nowrap cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Footer Padding (mm)</label>
                <input
                  type="number"
                  min={0}
                  max={20}
                  value={form.printFooterPaddingMm}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      printFooterPaddingMm: Math.min(20, Math.max(0, Number(e.target.value) || 0)),
                    }))
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs text-slate-700 dark:text-slate-300 pt-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printShowTimestamp}
                  onChange={(e) => setForm((f) => ({ ...f, printShowTimestamp: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Show generated / printed timestamp</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printFooterShowPageNumber}
                  onChange={(e) => setForm((f) => ({ ...f, printFooterShowPageNumber: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Show page numbers (Page X of Y)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.printFooterRepeatOnPages}
                  onChange={(e) => setForm((f) => ({ ...f, printFooterRepeatOnPages: e.target.checked }))}
                  className="rounded border-slate-300 text-brand-600"
                />
                <span>Repeat footer on every printed page</span>
              </label>
            </div>
          </div>

          {/* Signature Block Controls */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 space-y-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={form.printShowSignatures}
                onChange={(e) => setForm((f) => ({ ...f, printShowSignatures: e.target.checked }))}
                className="rounded border-slate-300 text-brand-600"
              />
              <span>Show Signature Lines Above Footer</span>
            </label>
            {form.printShowSignatures && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Left Signature Label</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.printSignatureLeft}
                    onChange={(e) => setForm((f) => ({ ...f, printSignatureLeft: e.target.value }))}
                    placeholder="Prepared By"
                    className={INPUT_CLS}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">Right Signature Label</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={form.printSignatureRight}
                    onChange={(e) => setForm((f) => ({ ...f, printSignatureRight: e.target.value }))}
                    placeholder="Verified / Registrar"
                    className={INPUT_CLS}
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Live Print Preview */}
        <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-[#0b1120] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 mb-2.5">
            <span className="font-medium uppercase tracking-wide">Live Print Preview</span>
            <span className="font-mono tabular-nums">
              {form.printPaperSize} · {form.printOrientation} · {form.printMarginMm}mm · {form.printFontSizePt}pt
            </span>
          </div>
          <div className="mx-auto max-w-xl rounded border border-slate-200 bg-white text-slate-900 shadow-xs p-4">
            {form.printShowHeader && (
              <div
                className={`mb-3 ${
                  cfg.headerAlign === 'left'
                    ? 'text-left'
                    : cfg.headerAlign === 'right'
                      ? 'text-right'
                      : 'text-center'
                }`}
                style={{
                  borderBottom: headerBorderPreview,
                  backgroundColor: cfg.headerBgColor || undefined,
                  paddingBottom: `${Math.min(16, cfg.headerPaddingMm * 2)}px`,
                  paddingTop: cfg.headerBgColor ? `${Math.max(6, cfg.headerPaddingMm * 1.5)}px` : undefined,
                  paddingLeft: cfg.headerBgColor ? '10px' : undefined,
                  paddingRight: cfg.headerBgColor ? '10px' : undefined,
                }}
              >
                {cfg.headerShowLogo && (
                  <img
                    src="/assets/aistudio/Logo_087b2dbc.jpg"
                    alt="Logo"
                    className={`h-8 w-8 object-contain mb-1 ${
                      cfg.headerAlign === 'center'
                        ? 'mx-auto'
                        : cfg.headerAlign === 'right'
                          ? 'ml-auto'
                          : ''
                    }`}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                )}
                <div
                  className="font-bold leading-tight"
                  style={{
                    color: cfg.headerTextColor,
                    fontSize: `${Math.max(10, Math.round(cfg.headerTitleSizePt * 0.85))}px`,
                    textTransform: cfg.headerUppercase ? 'uppercase' : 'none',
                  }}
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
                {cfg.headerShowDocTitle && (
                  <div className="text-[10px] font-semibold text-slate-900 mt-1">
                    Sample Registry Report
                  </div>
                )}
                {cfg.headerShowMeta && (
                  <div className="text-[8.5px] font-mono text-slate-400 mt-0.5">
                    {form.printShowTimestamp ? 'Generated: 29-12-2026 09:30 PM · ' : ''}
                    Showing 2 of 2 record(s)
                  </div>
                )}
              </div>
            )}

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

            {form.printShowFooter && (
              <div
                className={`mt-3 ${
                  cfg.footerAlign === 'split'
                    ? 'flex items-center justify-between gap-2'
                    : cfg.footerAlign === 'center'
                      ? 'text-center'
                      : cfg.footerAlign === 'right'
                        ? 'text-right'
                        : 'text-left'
                }`}
                style={{
                  borderTop: footerBorderPreview,
                  backgroundColor: cfg.footerBgColor || undefined,
                  color: cfg.footerTextColor,
                  fontSize: `${Math.max(7, cfg.footerFontSizePt)}px`,
                  paddingTop: `${Math.min(12, Math.max(2, cfg.footerPaddingMm * 2))}px`,
                  paddingBottom: cfg.footerBgColor ? `${Math.min(12, Math.max(3, cfg.footerPaddingMm * 1.5))}px` : undefined,
                  paddingLeft: cfg.footerBgColor ? '8px' : undefined,
                  paddingRight: cfg.footerBgColor ? '8px' : undefined,
                }}
              >
                {cfg.footerAlign === 'split' ? (
                  <>
                    <span>{previewLeftFooter}</span>
                    {cfg.footerCenter && <span>{cfg.footerCenter}</span>}
                    <span>
                      {previewRightFooter}
                      {cfg.footerShowPageNumber ? `${previewRightFooter ? ' · ' : ''}Page 1 of 1` : ''}
                    </span>
                  </>
                ) : (
                  <span>
                    {[previewLeftFooter, cfg.footerCenter, previewRightFooter].filter(Boolean).join(' · ')}
                    {cfg.footerShowPageNumber ? ' · Page 1 of 1' : ''}
                  </span>
                )}
              </div>
            )}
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
