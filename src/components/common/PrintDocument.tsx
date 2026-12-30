import React from 'react';
import { flushSync } from 'react-dom';
import { formatDateTimeDMY } from '../../shared/dates';
import type {
  AppSettings,
  PrintBorderStyle,
  PrintHeaderColor,
} from '../../shared/types';

export const PRINT_ACCENT_HEX: Record<PrintHeaderColor, string> = {
  navy: '#0b4482',
  cobalt: '#294bb8',
  slate: '#334155',
  black: '#0f172a',
};

const PRINT_LOGO_PATH = '/assets/aistudio/Logo_087b2dbc.jpg';

const PAPER_WIDTH_MM: Record<'A4' | 'Legal' | 'Letter', { portrait: string; landscape: string }> = {
  A4: { portrait: '210mm', landscape: '297mm' },
  Legal: { portrait: '216mm', landscape: '356mm' },
  Letter: { portrait: '216mm', landscape: '279mm' },
};

export function sanitizeHexColor(raw: string | undefined): string {
  const val = (raw ?? '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(val) ? val : '';
}

function resolveBorderCss(style: PrintBorderStyle, widthPx: number, color: string): string {
  if (style === 'none' || widthPx <= 0) return 'none';
  const clampedWidth = Math.min(4, Math.max(1, widthPx));
  // CSS double border needs at least 3px to render two distinct lines
  const effectiveWidth = style === 'double' ? Math.max(3, clampedWidth) : clampedWidth;
  return `${effectiveWidth}px ${style} ${color}`;
}

export function resolvePrintConfig(s?: Partial<AppSettings>) {
  const headerStyle = s?.printHeaderStyle ?? 'official';
  const headerColor = s?.printHeaderColor ?? 'navy';
  const accentHex = PRINT_ACCENT_HEX[headerColor];

  const defaultHeaderAlign = headerStyle === 'minimal' ? 'left' : 'center';
  const defaultBorderWidth = headerStyle === 'official' ? 2 : 1;

  const customHeaderText = sanitizeHexColor(s?.printHeaderTextColor);
  const customHeaderBg = sanitizeHexColor(s?.printHeaderBgColor);
  const customFooterText = sanitizeHexColor(s?.printFooterTextColor);
  const customFooterBg = sanitizeHexColor(s?.printFooterBgColor);

  return {
    address: s?.address ?? '',
    paperSize: s?.printPaperSize ?? 'A4',
    orientation: s?.printOrientation ?? 'auto',
    marginMm: Math.min(30, Math.max(5, Number(s?.printMarginMm ?? 12) || 12)),
    fontSizePt: Math.min(14, Math.max(8, Number(s?.printFontSizePt ?? 10) || 10)),
    headerStyle,
    headerColor,
    accentHex,
    // Header controls
    showHeader: s?.printShowHeader ?? true,
    headerTitle: (s?.printHeaderTitle ?? '').trim(),
    headerSubtitle: (s?.printHeaderSubtitle ?? '').trim(),
    headerNote: (s?.printHeaderNote ?? '').trim(),
    headerAlign: s?.printHeaderAlign ?? defaultHeaderAlign,
    headerTitleSizePt: Math.min(28, Math.max(10, Number(s?.printHeaderTitleSizePt ?? 16) || 16)),
    headerUppercase: s?.printHeaderUppercase ?? false,
    headerBorderStyle: s?.printHeaderBorderStyle ?? 'solid',
    headerBorderWidthPx: Math.min(4, Math.max(0, Number(s?.printHeaderBorderWidthPx ?? defaultBorderWidth))),
    headerBgColor: customHeaderBg,
    headerTextColor: customHeaderText || accentHex,
    headerPaddingMm: Math.min(20, Math.max(0, Number(s?.printHeaderPaddingMm ?? (headerStyle === 'compact' ? 2 : 4)))),
    headerShowLogo: s?.printHeaderShowLogo ?? false,
    headerShowDocTitle: s?.printHeaderShowDocTitle ?? true,
    headerShowMeta: s?.printHeaderShowMeta ?? true,
    showAddress: s?.printShowAddress ?? true,
    showTimestamp: s?.printShowTimestamp ?? true,
    showSignatures: s?.printShowSignatures ?? true,
    showRowStriping: s?.printShowRowStriping ?? true,
    signatureLeft: (s?.printSignatureLeft ?? 'Prepared By').trim() || 'Prepared By',
    signatureRight: (s?.printSignatureRight ?? 'Verified / Registrar').trim() || 'Verified / Registrar',
    // Footer controls
    showFooter: s?.printShowFooter ?? true,
    footerText: (s?.printFooterText ?? '').trim(),
    footerLeft: (s?.printFooterLeft ?? '').trim(),
    footerCenter: (s?.printFooterCenter ?? '').trim(),
    footerRight: (s?.printFooterRight ?? '').trim(),
    footerAlign: s?.printFooterAlign ?? 'split',
    footerFontSizePt: Math.min(12, Math.max(6, Number(s?.printFooterFontSizePt ?? 8) || 8)),
    footerBorderStyle: s?.printFooterBorderStyle ?? 'solid',
    footerBorderWidthPx: Math.min(4, Math.max(0, Number(s?.printFooterBorderWidthPx ?? 1))),
    footerBgColor: customFooterBg,
    footerTextColor: customFooterText || '#64748b',
    footerPaddingMm: Math.min(20, Math.max(0, Number(s?.printFooterPaddingMm ?? 2))),
    footerShowPageNumber: s?.printFooterShowPageNumber ?? true,
    footerRepeatOnPages: s?.printFooterRepeatOnPages ?? false,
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
  const generated = formatDateTimeDMY(new Date().toISOString(), timeFormat);
  const headerBorderColor = cfg.headerStyle === 'minimal' ? '#cbd5e1' : cfg.accentHex;
  const headerBorder = resolveBorderCss(cfg.headerBorderStyle, cfg.headerBorderWidthPx, headerBorderColor);
  const footerBorder = resolveBorderCss(cfg.footerBorderStyle, cfg.footerBorderWidthPx, '#cbd5e1');
  const alignClass =
    cfg.headerAlign === 'left'
      ? 'text-left'
      : cfg.headerAlign === 'right'
        ? 'text-right'
        : 'text-center';
  const leftFooter = cfg.footerLeft || cfg.footerText || `${courtName} — CMS-System`;
  const rightFooter = cfg.footerRight || (cfg.showTimestamp ? `Printed ${generated}` : '');
  const footerTextAlign =
    cfg.footerAlign === 'center'
      ? 'text-center'
      : cfg.footerAlign === 'right'
        ? 'text-right'
        : 'text-left';

  return (
    <div className="print-only print-container" style={{ fontSize: `${cfg.fontSizePt}pt` }}>
      {cfg.showHeader && (
        <div
          className={`mb-5 ${alignClass}`}
          style={{
            borderBottom: headerBorder,
            backgroundColor: cfg.headerBgColor || undefined,
            paddingBottom: `${cfg.headerPaddingMm}mm`,
            paddingTop: cfg.headerBgColor ? `${Math.max(2, cfg.headerPaddingMm)}mm` : undefined,
            paddingLeft: cfg.headerBgColor ? '4mm' : undefined,
            paddingRight: cfg.headerBgColor ? '4mm' : undefined,
          }}
        >
          {cfg.headerShowLogo && (
            <img
              src={PRINT_LOGO_PATH}
              alt="Court emblem"
              className={`h-11 w-11 object-contain mb-1.5 ${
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
          <h1
            className="font-bold leading-tight"
            style={{
              color: cfg.headerTextColor,
              fontSize: `${cfg.headerTitleSizePt}pt`,
              textTransform: cfg.headerUppercase ? 'uppercase' : 'none',
            }}
          >
            {cfg.headerTitle || courtName}
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">{cfg.headerSubtitle || divisionName}</p>
          {cfg.showAddress && cfg.address && (
            <p className="text-[11px] text-slate-500 mt-0.5">{cfg.address}</p>
          )}
          {cfg.headerNote && (
            <p className="text-[10.5px] text-slate-500 mt-0.5 italic">{cfg.headerNote}</p>
          )}
          {cfg.headerShowDocTitle && (
            <p className="text-sm font-semibold text-slate-900 mt-2">{title}</p>
          )}
          {cfg.headerShowMeta && (
            <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
              Serial No: {serialNo}
              {cfg.showTimestamp ? ` · Generated: ${generated}` : ''}
            </p>
          )}
        </div>
      )}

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

      {cfg.showFooter && (
        <div
          className={`mt-5 ${cfg.footerAlign === 'split' ? 'flex items-center justify-between gap-3' : `space-y-0.5 ${footerTextAlign}`}`}
          style={{
            borderTop: footerBorder,
            backgroundColor: cfg.footerBgColor || undefined,
            color: cfg.footerTextColor,
            fontSize: `${cfg.footerFontSizePt}pt`,
            paddingTop: `${cfg.footerPaddingMm}mm`,
            paddingBottom: `${cfg.footerBgColor ? Math.max(1, cfg.footerPaddingMm) : 0}mm`,
            paddingLeft: cfg.footerBgColor ? '4mm' : undefined,
            paddingRight: cfg.footerBgColor ? '4mm' : undefined,
          }}
        >
          <span>{leftFooter}</span>
          {cfg.footerCenter && <span>{cfg.footerCenter}</span>}
          {rightFooter && <span>{rightFooter}</span>}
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

function resolveAbsoluteLogoUrl(): string {
  try {
    return new URL(PRINT_LOGO_PATH, window.location.origin).href;
  } catch {
    return PRINT_LOGO_PATH;
  }
}

function buildFooterHtml(params: {
  courtName: string;
  generated: string;
  cfg: ReturnType<typeof resolvePrintConfig>;
}): string {
  const { cfg } = params;
  const sigHtml = cfg.showSignatures
    ? `<div class="sig-row"><div>${escapeHtml(cfg.signatureLeft)}</div><div>${escapeHtml(cfg.signatureRight)}</div></div>`
    : '';

  if (!cfg.showFooter) {
    return sigHtml;
  }

  const leftText = cfg.footerLeft || cfg.footerText || `${params.courtName} — CMS-System`;
  const centerText = cfg.footerCenter;
  const rightText = cfg.footerRight || (cfg.showTimestamp ? `Printed ${params.generated}` : '');

  const parts =
    cfg.footerAlign === 'split'
      ? [
          `<span>${escapeHtml(leftText)}</span>`,
          centerText ? `<span>${escapeHtml(centerText)}</span>` : '',
          `<span>${escapeHtml(rightText)}${cfg.footerShowPageNumber ? `${rightText ? ' · ' : ''}<span class="page-num"></span>` : ''}</span>`,
        ]
          .filter(Boolean)
          .join('')
      : [leftText, centerText, rightText]
          .filter(Boolean)
          .map((t) => `<span>${escapeHtml(t)}</span>`)
          .join(' · ') +
        (cfg.footerShowPageNumber ? ' <span class="page-num"></span>' : '');

  return `${sigHtml}<div class="doc-footer">${parts}</div>`;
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
  const accent = cfg.accentHex;
  const safeTitle = escapeHtml(params.title);
  const safeCourt = escapeHtml(cfg.headerTitle || params.courtName);
  const safeDivision = escapeHtml(cfg.headerSubtitle || params.divisionName);
  const safeAddress = escapeHtml(cfg.address);
  const safeHeaderNote = escapeHtml(cfg.headerNote);
  const safeMeta = escapeHtml(params.meta);
  const logoUrl = escapeHtml(resolveAbsoluteLogoUrl());

  const sheetWidth = params.isLandscape
    ? PAPER_WIDTH_MM[cfg.paperSize].landscape
    : PAPER_WIDTH_MM[cfg.paperSize].portrait;

  const headerBorderColor = cfg.headerStyle === 'minimal' ? '#cbd5e1' : accent;
  const headerBorder = resolveBorderCss(cfg.headerBorderStyle, cfg.headerBorderWidthPx, headerBorderColor);
  const footerBorder = resolveBorderCss(cfg.footerBorderStyle, cfg.footerBorderWidthPx, '#cbd5e1');

  const thBg = cfg.headerStyle === 'official' ? accent : '#f1f5f9';
  const thColor = cfg.headerStyle === 'official' ? '#ffffff' : '#0f172a';
  const thBorder = cfg.headerStyle === 'official' ? accent : '#cbd5e1';

  const footerDisplay = cfg.footerAlign === 'split' ? 'flex' : 'block';
  const footerTextAlign =
    cfg.footerAlign === 'center'
      ? 'center'
      : cfg.footerAlign === 'right'
        ? 'right'
        : 'left';

  const pageFooterCss = cfg.footerShowPageNumber
    ? `
      @bottom-right {
        content: "Page " counter(page) " of " counter(pages);
        font-family: "Public Sans", "Segoe UI", Arial, sans-serif;
        font-size: ${Math.max(7, cfg.footerFontSizePt)}pt;
        color: ${cfg.footerTextColor};
      }`
    : '';

  const headerBlockHtml = cfg.showHeader
    ? `<div class="doc-header">
        ${cfg.headerShowLogo ? `<img src="${logoUrl}" alt="Court emblem" class="doc-logo" onerror="this.style.display='none'" />` : ''}
        <h1>${safeCourt}</h1>
        <p class="division">${safeDivision}</p>
        ${cfg.showAddress && safeAddress ? `<p class="address">${safeAddress}</p>` : ''}
        ${safeHeaderNote ? `<p class="header-note">${safeHeaderNote}</p>` : ''}
        ${cfg.headerShowDocTitle ? `<p class="title">${safeTitle}</p>` : ''}
        ${cfg.headerShowMeta && safeMeta ? `<p class="meta">${safeMeta}</p>` : ''}
      </div>`
    : '';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    @page {
      size: ${cfg.paperSize} ${params.isLandscape ? 'landscape' : 'portrait'};
      margin: ${cfg.marginMm}mm;
      ${cfg.footerShowPageNumber && !cfg.footerRepeatOnPages ? pageFooterCss : ''}
    }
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
      text-align: ${cfg.headerAlign};
      border-bottom: ${headerBorder};
      background: ${cfg.headerBgColor || 'transparent'};
      padding-bottom: ${cfg.headerPaddingMm}mm;
      ${cfg.headerBgColor ? `padding-top: ${Math.max(2, cfg.headerPaddingMm)}mm; padding-left: 4mm; padding-right: 4mm;` : ''}
      margin-bottom: 12px;
    }
    .doc-logo {
      height: 44px;
      width: 44px;
      object-fit: contain;
      display: inline-block;
      margin-bottom: 6px;
    }
    .doc-header h1 {
      margin: 0;
      font-size: ${cfg.headerTitleSizePt}pt;
      font-weight: 700;
      color: ${cfg.headerTextColor};
      text-transform: ${cfg.headerUppercase ? 'uppercase' : 'none'};
      line-height: 1.25;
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
      display: ${footerDisplay};
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      text-align: ${footerTextAlign};
      border-top: ${footerBorder};
      background: ${cfg.footerBgColor || 'transparent'};
      padding-top: ${cfg.footerPaddingMm}mm;
      ${cfg.footerBgColor ? `padding-bottom: ${Math.max(1, cfg.footerPaddingMm)}mm; padding-left: 4mm; padding-right: 4mm;` : ''}
      font-size: ${cfg.footerFontSizePt}pt;
      color: ${cfg.footerTextColor};
    }
    .page-num:empty::after {
      content: "Page 1";
      opacity: 0.85;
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
      .page-num:empty::after {
        content: "";
      }
      ${
        cfg.footerRepeatOnPages && cfg.showFooter
          ? `.doc-footer {
              position: fixed;
              left: 0;
              right: 0;
              bottom: 0;
              background: ${cfg.footerBgColor || '#ffffff'};
            }
            .sheet {
              padding-bottom: ${Math.max(12, cfg.footerPaddingMm + 10)}mm;
            }`
          : ''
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
    ${headerBlockHtml}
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

  const html = wrapPrintDocument({
    title: opts.title,
    courtName: opts.courtName,
    divisionName: opts.divisionName,
    meta: metaParts.join(' · '),
    isLandscape,
    cfg,
    bodyHtml: `<table><thead><tr>${headerCells}</tr></thead><tbody>${bodyRows}</tbody></table>`,
    footerHtml: buildFooterHtml({ courtName: opts.courtName, generated, cfg }),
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

  const html = wrapPrintDocument({
    title: opts.title,
    courtName: opts.courtName,
    divisionName: opts.divisionName,
    meta: metaParts.join(' · '),
    isLandscape,
    cfg,
    bodyHtml: `<table><tbody>${rowsHtml}</tbody></table>`,
    footerHtml: buildFooterHtml({ courtName: opts.courtName, generated, cfg }),
  });
  openStandalonePrintTab(html);
}
