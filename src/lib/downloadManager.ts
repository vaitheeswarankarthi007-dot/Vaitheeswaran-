export type DownloadCategory = 'Material' | 'Notes' | 'Question Paper';

export interface OfflineDownloadItem {
  id: string;
  subjectCode: string;
  subjectName: string;
  semester: number;
  title: string;
  category: DownloadCategory;
  unitLabel: string;
  fileType: string;
  fileName: string;
  summary: string;
  contentBody: string;
  sizeLabel: string;
  downloadedAt: string;
}

const STORAGE_KEY = 'sb_downloads_v1';
const CHANGE_EVENT = 'sb-downloads-change';

export function listOfflineDownloads(): OfflineDownloadItem[] {
  try {
    if (typeof window === 'undefined') return [];
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveOfflineDownloads(items: OfflineDownloadItem[]) {
  try {
    if (typeof window === 'undefined') return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  } catch {
    // Ignore storage quota issues
  }
}

export function subscribeOfflineDownloads(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CHANGE_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGE_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

export function isItemDownloaded(id: string): boolean {
  return listOfflineDownloads().some((item) => item.id === id);
}

export function removeOfflineDownload(id: string): OfflineDownloadItem[] {
  const next = listOfflineDownloads().filter((item) => item.id !== id);
  saveOfflineDownloads(next);
  return next;
}

function buildOfflineDocumentBody(input: {
  subjectCode: string;
  subjectName: string;
  semester: number;
  title: string;
  category: DownloadCategory;
  unitLabel: string;
  fileName: string;
  summary: string;
}): string {
  const lines = [
    `SMART BYTE ACADEMIC ARCHIVE — OFFLINE STUDY COPY`,
    `============================================================`,
    `Subject     : ${input.subjectCode} - ${input.subjectName}`,
    `Semester    : Semester ${input.semester}`,
    `Category    : ${input.category}`,
    `Unit / Tag  : ${input.unitLabel}`,
    `Title       : ${input.title}`,
    `Filename    : ${input.fileName}`,
    ``,
    `OVERVIEW & STUDY NOTES`,
    `------------------------------------------------------------`,
    input.summary || `${input.title} academic resource prepared for ${input.subjectCode} (${input.subjectName}).`,
    ``,
  ];

  if (input.category === 'Question Paper') {
    lines.push(
      `MODEL QUESTION PAPER STRUCTURE`,
      `------------------------------------------------------------`,
      `Part A (10 x 2 = 20 Marks): Core concepts, definitions & short derivations from ${input.subjectCode}.`,
      `Part B (5 x 13 = 65 Marks): Analytical & problem-solving questions across Units I - V.`,
      `Part C (1 x 15 = 15 Marks): Comprehensive case study / design question.`,
      ``,
      `Exam Instructions: Answer all questions cleanly with diagrams & complexity derivations where applicable.`
    );
  } else {
    lines.push(
      `KEY SYLLABUS TOPICS COVERED`,
      `------------------------------------------------------------`,
      `1. Core definitions, architecture, and foundational principles (${input.unitLabel}).`,
      `2. Worked examples, step-by-step derivations, and lab verification notes.`,
      `3. Frequently examined university questions and quick revision summary.`,
      ``,
      `Saved in SMART BYTE Offline Download Manager for zero-network study access.`
    );
  }
  return lines.join('\n');
}

function buildMinimalPdfBlob(title: string, lines: string[]): Blob {
  const sanitize = (text: string) =>
    text
      .replace(/[^\x20-\x7E]/g, ' ')
      .replace(/\\/g, '\\\\')
      .replace(/\(/g, '\\(')
      .replace(/\)/g, '\\)');

  const textOps: string[] = ['BT', '/F1 12 Tf', '50 760 Td', `(${sanitize(title)}) Tj`, '/F1 9 Tf'];
  for (const line of lines.slice(0, 42)) {
    textOps.push(`0 -15 Td (${sanitize(line.slice(0, 95))}) Tj`);
  }
  textOps.push('ET');
  const stream = textOps.join('\n');

  const objects: string[] = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(pdf.length);
    pdf += obj;
  }
  const xrefPos = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export function exportOfflinePdfFile(item: OfflineDownloadItem): void {
  const safeName = item.fileName.toLowerCase().endsWith('.pdf') ? item.fileName : `${item.fileName}.pdf`;
  const blob = buildMinimalPdfBlob(`${item.subjectCode} - ${item.title}`, item.contentBody.split('\n'));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function downloadMaterialOffline(
  input: {
    id: string;
    subjectCode: string;
    subjectName: string;
    semester?: number;
    title: string;
    category?: string;
    unitLabel?: string;
    fileType?: string;
    fileName: string;
    summary?: string;
  },
  onProgress?: (pct: number) => void
): Promise<OfflineDownloadItem> {
  const rawCat = String(input.category || '').trim();
  const category: DownloadCategory =
    rawCat === 'Question Paper' ? 'Question Paper' : rawCat === 'Notes' || input.fileType === 'Notes' ? 'Notes' : 'Material';
  const unitLabel = input.unitLabel?.trim() || (category === 'Question Paper' ? 'University Exam' : 'General');
  const semester = Number(input.semester || 5);

  onProgress?.(18);
  await new Promise((r) => setTimeout(r, 120));
  onProgress?.(62);
  await new Promise((r) => setTimeout(r, 140));
  onProgress?.(100);

  const contentBody = buildOfflineDocumentBody({
    subjectCode: input.subjectCode,
    subjectName: input.subjectName,
    semester,
    title: input.title,
    category,
    unitLabel,
    fileName: input.fileName,
    summary: input.summary || '',
  });

  const kb = Math.max(120, Math.round(contentBody.length * 0.48 + (category === 'Question Paper' ? 210 : 340)));
  const item: OfflineDownloadItem = {
    id: input.id,
    subjectCode: input.subjectCode,
    subjectName: input.subjectName,
    semester,
    title: input.title,
    category,
    unitLabel,
    fileType: input.fileType || 'PDF',
    fileName: input.fileName,
    summary: input.summary || '',
    contentBody,
    sizeLabel: `${kb} KB`,
    downloadedAt: new Date().toISOString(),
  };

  const existing = listOfflineDownloads().filter((x) => x.id !== item.id);
  saveOfflineDownloads([item, ...existing]);
  return item;
}
