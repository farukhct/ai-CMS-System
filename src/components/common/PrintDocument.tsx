import React from 'react';
import { flushSync } from 'react-dom';
import { formatDateTimeDMY } from '../../shared/dates';
import type { AppSettings, PrintHeaderColor } from '../../shared/types';

export const PRINT_ACCENT_HEX: Record<PrintHeaderColor, string> = {
  navy: '#0b4482',
  cobalt: '#294bb8',
  slate: '#334155',
  black: '#0f172a',
};

const PAPER_WIDTH_MM: Record<'A4' | 'Legal' | 'Letter', { portrait: string; landscape: string }> = {
  A4: { portrait: '210mm', landscape: '297mm' },
  Legal: { portrait: '216mm', landscape: '356mm' },
  Letter: { portrait: '216mm', landscape: '279mm' },
};

function resolvePrintConfig(s?: Partial<AppSettings>) {
  return {
    address: s?.address ?? '',
    paperSize: s?.printPaperSize ?? 'A4',
    orientation: s?.printOrientation ?? 'auto',
    marginMm: Math.min(30, Math.max(5, Number(s?.printMarginMm ?? 12) || 12)),
    fontSizePt: Math.min(14, Math.max(8, Number(s?.printFontSizePt ?? 10) || 10)),
    headerStyle: s?.printHeaderStyle ?? 'official',
    headerColor: s?.printHeaderColor ?? 'navy',
    headerTitle: (s?.printHeaderTitle ?? '').trim(),
    headerSubtitle: (s?.printHeaderSubtitle ?? '').trim(),
    headerNote: (s?.printHeaderNote ?? '').trim(),
    showAddress: s?.printShowAddress ?? true,
    showTimestamp: s?.printShowTimestamp ?? true,
    showSignatures: s?.printShowSignatures ?? true,
    showRowStriping: s?.printShowRowStriping ?? true,
    signatureLeft: (s?.printSignatureLeft ?? 'Prepared By').trim() || 'Prepared By',
    signatureRight: (s?.printSignatureRight ?? 'Verified / Registrar').trim() || 'Verified / Registrar',
    footerText: (s?.printFooterText ?? '').trim(),
  };
}

interface PrintRecordProps {
  courtName: string;
  divisionName: string;
  title: string;
  serialNo: string;
  fields: Array<{ label: string; value: string }>;
  timeFormat: '12h' | '24h';
  printSettings?: Partial<AppSettings>;
}

export const PrintRecordSheet: React.FC<PrintRecordProps> = ({
  courtName,
  divisionName,
  title,
  serialNo,
  fields,
  timeFormat,
  printSettings,
}) => {
  const cfg = resolvePrintConfig(printSettings);
  const accent = PRINT_ACCENT_HEX[cfg.headerColor];

  return (
    <div className="print-only print-container" style={{ fontSize: `${cfg.fontSizePt}pt` }}>
      <div
        className={`pb-3 mb-5 ${cfg.headerStyle === 'minimal' ? 'text-left' : 'text-center'}`}
        style={{
          borderBottom:
            cfg.headerStyle === 'minimal'
              ? `1px solid #cbd5e1`
              : `${cfg.headerStyle === 'official' ? '2px' : '1px'} solid ${accent}`,
        }}
      >
        <h1 className={cfg.headerStyle === 'compact' ? 'text-lg font-bold' : 'text-xl font-bold'} style={{ color: accent }}>
          {cfg.headerTitle || courtName}
        </h1>
        <p className="text-xs text-slate-600 mt-0.5">{cfg.headerSubtitle || divisionName}</p>
        {cfg.showAddress && cfg.address && (
          <p className="text-[11px] text-slate-500 mt-0.5">{cfg.address}</p>
        )}
        {cfg.headerNote && (
          <p className="text-[10.5px] text-slate-500 mt-0.5 italic">{cfg.headerNote}</p>
        )}
        <p className="text-sm font-semibold text-slate-900 mt-2">{title}</p>
        <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
          Serial No: {serialNo}
          {cfg.showTimestamp ? ` · Generated: ${formatDateTimeDMY(new Date().toISOString(), timeFormat)}` : ''}
        </p>
      </div>
      <table className="print-table">
        <tbody>
          {fields.map((f) => (
            <tr key={f.label}>
              <th style={{ width: '32%' }}>{f.label}</th>
              <td>{f.value || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {cfg.showSignatures && (
        <div className="mt-12 flex items-center justify-between text-[10px] text-slate-600">
          <div className="border-t border-slate-400 pt-1 px-8">{cfg.signatureLeft}</div>
          <div className="border-t border-slate-400 pt-1 px-8">{cfg.signatureRight}</div>
        </div>
      )}
    </div>
  );
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function isInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function tryNativePrintSync(prepareDom: () => void): boolean {
  // Ensure React flushes printMode/viewing changes before window.print() runs synchronously.
  flushSync(prepareDom);

  let printStarted = false;
  const onBeforePrint = () => {
    printStarted = true;
  };
  window.addEventListener('beforeprint', onBeforePrint);
  try {
    window.print();
  } catch {
    // Blocked in restricted iframe; fall through to standalone printable tab.
  } finally {
    window.removeEventListener('beforeprint', onBeforePrint);
  }
  return printStarted;
}

function openStandalonePrintTab(html: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.target = '_blank';
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
}

function wrapPrintDocument(params: {
  title: string;
  courtName: string;
  divisionName: string;
  meta: string;
  isLandscape: boolean;
  cfg: ReturnType<typeof resolvePrintConfig>;
  bodyHtml: string;
  footerHtml?: string;
}): string {
  const { cfg } = params;
  const accent = PRINT_ACCENT_HEX[cfg.headerColor];
  const safeTitle = escapeHtml(params.title);
  const safeCourt = escapeHtml(cfg.headerTitle || params.courtName);
  const safeDivision = escapeHtml(cfg.headerSubtitle || params.divisionName);
  const safeAddress = escapeHtml(cfg.address);
  const safeHeaderNote = escapeHtml(cfg.headerNote);
  const safeMeta = escapeHtml(params.meta);
  const sheetWidth = params.isLandscape
    ? PAPER_WIDTH_MM[cfg.paperSize].landscape
    : PAPER_WIDTH_MM[cfg.paperSize].portrait;
  const headerBorder =
    cfg.headerStyle === 'minimal'
      ? '1px solid #cbd5e1'
      : `${cfg.headerStyle === 'official' ? '2px' : '1px'} solid ${accent}`;
  const headerAlign = cfg.headerStyle === 'minimal' ? 'left' : 'center';
  const headerPadding = cfg.headerStyle === 'compact' ? '6px' : '10px';
  const h1Size = cfg.headerStyle === 'compact' ? '14px' : '16px';
  const thBg = cfg.headerStyle === 'official' ? accent : '#f1f5f9';
  const thColor = cfg.headerStyle === 'official' ? '#ffffff' : '#0f172a';
  const thBorder = cfg.headerStyle === 'official' ? accent : '#cbd5e1';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    @page { size: ${cfg.paperSize} ${params.isLandscape ? 'landscape' : 'portrait'}; margin: ${cfg.marginMm}mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #f1f5f9;
      color: #0f172a;
      font-family: "Public Sans", "Segoe UI", Arial, sans-serif;
      font-size: ${cfg.fontSizePt}pt;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      position: sticky;
      top: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 20px;
      background: #ffffff;
      border-bottom: 1px solid #cbd5e1;
      font-size: 12px;
    }
    .toolbar button {
      appearance: none;
      border: 0;
      border-radius: 6px;
      background: ${accent};
      color: #ffffff;
      font-size: 12px;
      font-weight: 600;
      padding: 8px 16px;
      cursor: pointer;
    }
    .toolbar button:hover { opacity: 0.92; }
    .sheet {
      max-width: ${sheetWidth};
      margin: 18px auto;
      padding: ${cfg.marginMm}mm;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.08);
    }
    .doc-header {
      text-align: ${headerAlign};
      border-bottom: ${headerBorder};
      padding-bottom: ${headerPadding};
      margin-bottom: 12px;
    }
    .doc-header h1 {
      margin: 0;
      font-size: ${h1Size};
      font-weight: 700;
      color: ${accent};
    }
    .doc-header .division {
      margin: 2px 0 0;
      font-size: 0.95em;
      color: #475569;
    }
    .doc-header .address {
      margin: 1px 0 0;
      font-size: 0.85em;
      color: #64748b;
    }
    .doc-header .header-note {
      margin: 2px 0 0;
      font-size: 0.82em;
      color: #64748b;
      font-style: italic;
    }
    .doc-header .title {
      margin: 7px 0 0;
      font-size: 1.15em;
      font-weight: 600;
      color: #0f172a;
    }
    .doc-header .meta {
      margin: 3px 0 0;
      font-size: 0.82em;
      color: #64748b;
      font-family: "IBM Plex Mono", ui-monospace, Consolas, monospace;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      table-layout: auto;
    }
    thead { display: table-header-group; }
    tr { break-inside: avoid; page-break-inside: avoid; }
    th {
      background: ${thBg};
      color: ${thColor};
      border: 1px solid ${thBorder};
      padding: 6px 8px;
      text-align: left;
      font-weight: 600;
      font-size: 0.92em;
      vertical-align: middle;
    }
    td {
      border: 1px solid #cbd5e1;
      padding: 5px 8px;
      text-align: left;
      vertical-align: top;
      color: #0f172a;
      word-break: break-word;
    }
    ${cfg.showRowStriping ? 'tr.alt td { background: #f8fafc; }' : ''}
    td.empty {
      text-align: center;
      color: #64748b;
      padding: 20px;
      font-style: italic;
    }
    .sig-row {
      margin-top: 44px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 0.92em;
      color: #475569;
    }
    .sig-row div {
      border-top: 1px solid #94a3b8;
      padding: 4px 28px 0;
    }
    .doc-footer {
      margin-top: 14px;
      display: flex;
      justify-content: space-between;
      gap: 12px;
      font-size: 0.8em;
      color: #64748b;
    }
    @media print {
      html, body { background: #ffffff; }
      .toolbar { display: none !important; }
      .sheet {
        max-width: none;
        margin: 0;
        padding: 0;
        border: 0;
        box-shadow: none;
      }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span><strong>${safeTitle}</strong> — ${cfg.paperSize} ${params.isLandscape ? 'Landscape' : 'Portrait'} Print View</span>
    <button type="button" onclick="window.print()">Print ${cfg.paperSize}</button>
  </div>
  <div class="sheet">
    <div class="doc-header">
      <h1>${safeCourt}</h1>
      <p class="division">${safeDivision}</p>
      ${cfg.showAddress && safeAddress ? `<p class="address">${safeAddress}</p>` : ''}
      ${safeHeaderNote ? `<p class="header-note">${safeHeaderNote}</p>` : ''}
      <p class="title">${safeTitle}</p>
      <p class="meta">${safeMeta}</p>
    </div>
    ${params.bodyHtml}
    ${params.footerHtml || ''}
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 250);
    });
  </script>
</body>
</html>`;
}

export interface PrintableTableOptions {
  courtName: string;
  divisionName: string;
  title: string;
  headers: string[];
  rows: string[][];
  totalCount: number;
  timeFormat: '12h' | '24h';
  printSettings?: Partial<AppSettings>;
  prepareDom?: () => void;
  forceStandalone?: boolean;
}

export function triggerPrintTable(opts: PrintableTableOptions): void {
  const inIframe = isInIframe();
  const printStarted =
    !opts.forceStandalone && opts.prepareDom ? tryNativePrintSync(opts.prepareDom) : false;
  if (!opts.forceStandalone && (!inIframe || printStarted)) return;

  const cfg = resolvePrintConfig(opts.printSettings);
  const generated = formatDateTimeDMY(new Date().toISOString(), opts.timeFormat);
  const isLandscape =
    cfg.orientation === 'auto' ? opts.headers.length > 6 : cfg.orientation === 'landscape';
  const headerCells = opts.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
  const bodyRows =
    opts.rows.length > 0
      ? opts.rows
          .map(
            (row, idx) =>
              `<tr class="${idx % 2 === 1 ? 'alt' : ''}">${row
                .map((cell) => `<td>${escapeHtml(cell || '—')}</td>`)
                .join('')}</tr>`,
          )
          .join('')
      : `<tr><td colspan="${Math.max(1, opts.headers.length)}" class="empty">No records to display.</td></tr>`;

  const metaParts: string[] = [];
  if (cfg.showTimestamp) metaParts.push(`Generated: ${generated}`);
  metaParts.push(`Showing ${opts.rows.length} of ${opts.totalCount} record(s)`);

  const footerLabel = cfg.footerText || `${opts.courtName} — CMS-System`;
  const sigHtml = cfg.showSignatures
    ? `<div class="sig-row"><div>${escapeHtml(cfg.signatureLeft)}</div><div>${escapeHtml(cfg.signatureRight)}</div></div>`
    : '';
  const footHtml = `<div class="doc-footer"><span>${escapeHtml(footerLabel)}</span><span>${cfg.showTimestamp ? `Printed ${escapeHtml(generated)}` : ''}</span></div>`;

  const html = wrapPrintDocument({
    title: opts.title,
    courtName: opts.courtName,
    divisionName: opts.divisionName,
    meta: metaParts.join(' · '),
    isLandscape,
    cfg,
    bodyHtml: `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`,
    footerHtml: `${sigHtml}${footHtml}`,
  });
  openStandalonePrintTab(html);
}

export interface PrintableRecordOptions {
  courtName: string;
  divisionName: string;
  title: string;
  serialNo: string;
  fields: Array<{ label: string; value: string }>;
  timeFormat: '12h' | '24h';
  printSettings?: Partial<AppSettings>;
  prepareDom: () => void;
}

export function triggerPrintRecord(opts: PrintableRecordOptions): void {
  const inIframe = isInIframe();
  const printStarted = tryNativePrintSync(opts.prepareDom);
  if (!inIframe || printStarted) return;

  const cfg = resolvePrintConfig(opts.printSettings);
  const generated = formatDateTimeDMY(new Date().toISOString(), opts.timeFormat);
  const isLandscape = cfg.orientation === 'landscape';
  const rowsHtml = opts.fields
    .map(
      (f) =>
        `<tr><th style="width: 32%">${escapeHtml(f.label)}</th><td>${escapeHtml(f.value || '—')}</td></tr>`,
    )
    .join('');

  const metaParts = [`Serial No: ${opts.serialNo}`];
  if (cfg.showTimestamp) metaParts.push(`Generated: ${generated}`);
  const footerLabel = cfg.footerText || `${opts.courtName} — CMS-System`;

  const html = wrapPrintDocument({
    title: opts.title,
    courtName: opts.courtName,
    divisionName: opts.divisionName,
    meta: metaParts.join(' · '),
    isLandscape,
    cfg,
    bodyHtml: `<table><tbody>${rowsHtml}</tbody></table>`,
    footerHtml: `${
      cfg.showSignatures
        ? `<div class="sig-row"><div>${escapeHtml(cfg.signatureLeft)}</div><div>${escapeHtml(cfg.signatureRight)}</div></div>`
        : ''
    }<div class="doc-footer"><span>${escapeHtml(footerLabel)}</span><span>${cfg.showTimestamp ? `Printed ${escapeHtml(generated)}` : ''}</span></div>`,
  });
  openStandalonePrintTab(html);
}


