import * as XLSX from 'xlsx';
import { Document, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';

export function triggerBlobDownload(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadCsv(filename: string, rows: string[][]): void {
  const csv = rows
    .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
    .join('\n');
  triggerBlobDownload(filename, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
}

export function downloadXlsx(filename: string, sheetName: string, rows: string[][]): void {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  triggerBlobDownload(
    filename,
    new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
  );
}

export async function downloadDocx(filename: string, title: string, rows: string[][]): Promise<void> {
  const header = rows[0] ?? [];
  const body = rows.slice(1);
  const tableRows = [
    new TableRow({
      tableHeader: true,
      children: header.map(
        (h) =>
          new TableCell({
            width: { size: Math.floor(100 / Math.max(1, header.length)), type: WidthType.PERCENTAGE },
            children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, size: 20 })] })],
          })
      ),
    }),
    ...body.map(
      (r) =>
        new TableRow({
          children: r.map(
            (cell) =>
              new TableCell({
                children: [new Paragraph({ children: [new TextRun({ text: String(cell ?? ''), size: 18 })] })],
              })
          ),
        })
    ),
  ];

  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ children: [new TextRun({ text: title, bold: true, size: 28 })] }),
          new Paragraph({
            children: [new TextRun({ text: `Generated ${new Date().toISOString().slice(0, 10)}`, size: 18 })],
          }),
          new Paragraph({ text: '' }),
          new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: tableRows }),
        ],
      },
    ],
  });

  const blob = await Packer.toBlob(doc);
  triggerBlobDownload(filename, blob);
}

function pdfEscape(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)').replace(/[^\x20-\x7E]/g, '?');
}

export function downloadPdf(filename: string, title: string, rows: string[][]): void {
  const encoder = new TextEncoder();
  const lines: string[] = [title, `Generated: ${new Date().toISOString().slice(0, 10)}`, ''];
  for (const r of rows.slice(0, 48)) {
    lines.push(r.join(' | ').slice(0, 96));
  }
  if (rows.length > 48) {
    lines.push(`... (${rows.length - 48} more rows)`);
  }

  let contentStream = 'BT\n/F1 13 Tf\n42 750 Td\n';
  lines.forEach((line, idx) => {
    if (idx === 1) contentStream += '/F1 9 Tf\n';
    if (idx === 2) contentStream += '/F1 8.5 Tf\n';
    contentStream += `(${pdfEscape(line)}) Tj\n0 -14 Td\n`;
  });
  contentStream += 'ET';

  const streamLen = encoder.encode(contentStream).length;
  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${streamLen} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(encoder.encode(pdf).length);
    pdf += obj;
  }
  const xrefPos = encoder.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  triggerBlobDownload(filename, new Blob([encoder.encode(pdf)], { type: 'application/pdf' }));
}

export function parseUploadedSpreadsheet(buffer: ArrayBuffer): Array<Record<string, string>> {
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.SheetNames[0];
  if (!firstSheet) return [];
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets[firstSheet], { defval: '' });
  return raw.map((row) => {
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      clean[k.trim().toLowerCase().replace(/\s+/g, '_')] = String(v ?? '').trim();
    }
    return clean;
  });
}

export function formatRupee(n: number | string | null | undefined): string {
  const num = Number(n ?? 0);
  return `Rs. ${num.toLocaleString('en-IN')}`;
}
