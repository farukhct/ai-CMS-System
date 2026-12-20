import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { buildCsv } from '../src/shared/csv.ts';
import { formatDateTimeDMY } from '../src/shared/dates.ts';

export interface ReportPayload {
  courtName: string;
  divisionName: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<string>>;
  generatedAt: string;
}

export function generateCsvBuffer(report: ReportPayload): Buffer {
  const csv = buildCsv(report.headers, report.rows);
  return Buffer.from('\uFEFF' + csv, 'utf8');
}

export async function generateExcelBuffer(report: ReportPayload): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'CMS-System';
  workbook.created = new Date();

  const sheetName = report.title.replace(/[\\/*?:[\]]/g, '').slice(0, 30) || 'Report';
  const sheet = workbook.addWorksheet(sheetName, {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1 },
  });

  const colCount = Math.max(1, report.headers.length);

  sheet.mergeCells(1, 1, 1, colCount);
  const titleCell = sheet.getCell(1, 1);
  titleCell.value = report.courtName;
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF0B4482' } };
  titleCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(1).height = 24;

  sheet.mergeCells(2, 1, 2, colCount);
  const subCell = sheet.getCell(2, 1);
  subCell.value = `${report.title} — ${report.subtitle}`;
  subCell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF334155' } };
  subCell.alignment = { horizontal: 'center', vertical: 'middle' };
  sheet.getRow(2).height = 20;

  sheet.mergeCells(3, 1, 3, colCount);
  const metaCell = sheet.getCell(3, 1);
  metaCell.value = `Generated: ${formatDateTimeDMY(report.generatedAt)} · Total Records: ${report.rows.length}`;
  metaCell.font = { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF64748B' } };
  metaCell.alignment = { horizontal: 'center', vertical: 'middle' };

  sheet.addRow([]);

  const headerRow = sheet.addRow(report.headers);
  headerRow.height = 22;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0B4482' } };
    cell.alignment = { horizontal: 'left', vertical: 'middle', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF093566' } },
      bottom: { style: 'thin', color: { argb: 'FF093566' } },
      left: { style: 'thin', color: { argb: 'FF093566' } },
      right: { style: 'thin', color: { argb: 'FF093566' } },
    };
  });

  report.rows.forEach((dataRow, idx) => {
    const r = sheet.addRow(dataRow);
    const fillHex = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
    r.eachCell({ includeEmpty: true }, (cell) => {
      cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF0F172A' } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillHex } };
      cell.alignment = { horizontal: 'left', vertical: 'top', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };
    });
  });

  sheet.columns.forEach((col, i) => {
    const headerLen = report.headers[i]?.length ?? 12;
    const maxDataLen = report.rows.reduce((max, row) => Math.max(max, (row[i] ?? '').length), 0);
    col.width = Math.min(44, Math.max(14, Math.max(headerLen, maxDataLen) + 3));
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

export async function generateDocxBuffer(report: ReportPayload): Promise<Buffer> {
  const thinBorder = {
    top: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    left: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
    right: { style: BorderStyle.SINGLE, size: 4, color: 'CBD5E1' },
  };

  const tableRows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: report.headers.map(
        (h) =>
          new TableCell({
            shading: { fill: '0B4482' },
            borders: thinBorder,
            children: [
              new Paragraph({
                children: [new TextRun({ text: h, bold: true, color: 'FFFFFF', size: 17 })],
              }),
            ],
          }),
      ),
    }),
    ...report.rows.map(
      (r, idx) =>
        new TableRow({
          children: r.map(
            (val) =>
              new TableCell({
                shading: idx % 2 === 1 ? { fill: 'F8FAFC' } : undefined,
                borders: thinBorder,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text: val || '—', size: 16, color: '0F172A' })],
                  }),
                ],
              }),
          ),
        }),
    ),
  ];

  const doc = new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: report.headers.length > 6 ? 'landscape' : 'portrait',
            },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  new TextRun({
                    text: `${report.courtName} — CMS-System`,
                    size: 16,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: `Generated ${formatDateTimeDMY(report.generatedAt)}   |   Page `, size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }),
                  new TextRun({ text: ' of ', size: 16, color: '64748B' }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '64748B' }),
                ],
              }),
            ],
          }),
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [new TextRun({ text: report.courtName, bold: true, size: 30, color: '0B4482' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 40 },
            children: [new TextRun({ text: report.divisionName, size: 20, color: '475569' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 40 },
            children: [new TextRun({ text: report.title, bold: true, size: 24, color: '0F172A' })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 180 },
            children: [
              new TextRun({
                text: `${report.subtitle}  ·  Generated ${formatDateTimeDMY(report.generatedAt)}  ·  ${report.rows.length} Record(s)`,
                size: 17,
                color: '64748B',
              }),
            ],
          }),
          report.rows.length > 0
            ? new Table({
                width: { size: 100, type: WidthType.PERCENTAGE },
                rows: tableRows,
              })
            : new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [new TextRun({ text: 'No records matched the selected report criteria.', italics: true, color: '64748B' })],
              }),
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

export function generatePdfBuffer(report: ReportPayload): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const isLandscape = report.headers.length > 6;
    const doc = new PDFDocument({
      size: 'A4',
      layout: isLandscape ? 'landscape' : 'portrait',
      margins: { top: 44, bottom: 48, left: 36, right: 36 },
      bufferPages: true,
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
    const startX = doc.page.margins.left;

    const drawHeader = () => {
      doc
        .font('Helvetica-Bold')
        .fontSize(15)
        .fillColor('#0B4482')
        .text(report.courtName, startX, 34, { width: pageWidth, align: 'center' });
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#475569')
        .text(report.divisionName, startX, doc.y + 2, { width: pageWidth, align: 'center' });
      doc
        .font('Helvetica-Bold')
        .fontSize(11)
        .fillColor('#0F172A')
        .text(report.title, startX, doc.y + 6, { width: pageWidth, align: 'center' });
      doc
        .font('Helvetica')
        .fontSize(8.5)
        .fillColor('#64748B')
        .text(
          `${report.subtitle}  |  Generated: ${formatDateTimeDMY(report.generatedAt)}  |  Records: ${report.rows.length}`,
          startX,
          doc.y + 2,
          { width: pageWidth, align: 'center' },
        );
      doc.moveDown(0.8);
      doc
        .moveTo(startX, doc.y)
        .lineTo(startX + pageWidth, doc.y)
        .strokeColor('#0B4482')
        .lineWidth(1)
        .stroke();
      doc.moveDown(0.6);
    };

    const colCount = Math.max(1, report.headers.length);
    const colWidth = pageWidth / colCount;

    const drawTableHeader = (y: number) => {
      doc.save();
      doc.rect(startX, y, pageWidth, 22).fill('#0B4482');
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#FFFFFF');
      report.headers.forEach((h, i) => {
        doc.text(h, startX + i * colWidth + 4, y + 7, {
          width: colWidth - 8,
          height: 14,
          ellipsis: true,
        });
      });
      doc.restore();
      return y + 22;
    };

    drawHeader();

    if (report.rows.length === 0) {
      doc
        .font('Helvetica-Oblique')
        .fontSize(10)
        .fillColor('#64748B')
        .text('No records matched the selected report criteria.', startX, doc.y + 24, {
          width: pageWidth,
          align: 'center',
        });
    } else {
      let y = drawTableHeader(doc.y);
      const bottomLimit = doc.page.height - doc.page.margins.bottom - 18;

      report.rows.forEach((row, rIdx) => {
        doc.font('Helvetica').fontSize(7.5);
        let maxHeight = 18;
        row.forEach((cell) => {
          const h = doc.heightOfString(cell || '—', { width: colWidth - 8 }) + 8;
          if (h > maxHeight) maxHeight = h;
        });
        maxHeight = Math.min(maxHeight, 90);

        if (y + maxHeight > bottomLimit) {
          doc.addPage();
          y = drawTableHeader(doc.page.margins.top);
        }

        if (rIdx % 2 === 1) {
          doc.save().rect(startX, y, pageWidth, maxHeight).fill('#F8FAFC').restore();
        }
        doc
          .save()
          .rect(startX, y, pageWidth, maxHeight)
          .strokeColor('#CBD5E1')
          .lineWidth(0.5)
          .stroke()
          .restore();

        doc.font('Helvetica').fontSize(7.5).fillColor('#0F172A');
        row.forEach((cell, i) => {
          doc.text(cell || '—', startX + i * colWidth + 4, y + 4, {
            width: colWidth - 8,
            height: maxHeight - 6,
            ellipsis: true,
          });
        });

        y += maxHeight;
      });
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const footerY = doc.page.height - 28;
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor('#64748B')
        .text(
          `CMS-System  ·  Page ${i + 1} of ${range.count}`,
          startX,
          footerY,
          { width: pageWidth, align: 'center', lineBreak: false },
        );
    }

    doc.end();
  });
}
