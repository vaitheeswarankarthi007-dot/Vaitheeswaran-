import React, { useState } from 'react';
import { FileSpreadsheet, Upload, X } from 'lucide-react';
import {
  validateImportRows,
  type ImportDuplicateMode,
  type ImportPreviewSummary,
} from '../lib/collegeRules';
import { downloadCsv, downloadXlsx, parseUploadedSpreadsheet } from '../lib/exportClient';
import { commitBulkStudentsImport, type AppUserProfile } from '../lib/firestoreStore';

interface BulkImportModalProps {
  staff: AppUserProfile;
  existingRegisterNumbers: Set<string>;
  onClose: () => void;
  onImported: () => void;
}

export function BulkImportModal({
  staff,
  existingRegisterNumbers,
  onClose,
  onImported,
}: BulkImportModalProps) {
  const [preview, setPreview] = useState<ImportPreviewSummary | null>(null);
  const [duplicateMode, setDuplicateMode] = useState<ImportDuplicateMode>('skip_duplicates');
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<{
    inserted: number;
    updated: number;
    skipped: number;
    errorReportRows: string[][];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setResult(null);
    setConfirmed(false);
    setBusy(true);
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseUploadedSpreadsheet(buffer);
      if (parsed.length === 0) {
        setError('No data rows found in the uploaded sheet.');
        setPreview(null);
      } else {
        setPreview(validateImportRows(parsed, existingRegisterNumbers));
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to read spreadsheet.');
    } finally {
      e.target.value = '';
      setBusy(false);
    }
  }

  function handleDownloadBlankTemplate() {
    downloadXlsx('smart_byte_student_import_template.xlsx', 'Students', [
      ['register_number', 'name', 'semester', 'academic_year', 'section', 'mobile', 'email'],
    ]);
  }

  async function handleCommit() {
    if (!preview) return;
    setError(null);
    setBusy(true);
    try {
      const res = await commitBulkStudentsImport(staff, preview.rows, duplicateMode);
      setResult(res);
      onImported();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Bulk import failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 id="bulk-import-title" className="text-base font-bold text-slate-900">Bulk Student Import</h2>
            <p className="text-xs text-slate-500">
              Upload Excel (.xlsx/.csv) &rarr; Validate &amp; preview &rarr; Choose duplicate policy &rarr; Confirm import
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {error && (
            <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50 border border-slate-200 rounded-xl">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer">
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>Upload .xlsx / .csv</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileUpload} className="sr-only" />
              </label>
              <button
                type="button"
                onClick={handleDownloadBlankTemplate}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                <span>Download Blank Template (.xlsx)</span>
              </button>
            </div>
            <div className="text-xs text-slate-500">
              Inherits: <strong>{staff.department}</strong> · HOD: <strong>{staff.hodName}</strong>
            </div>
          </div>

          {preview && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div className="text-xs text-slate-500">Total Rows</div>
                  <div className="font-bold font-mono tabular-nums text-slate-900">{preview.totalRows}</div>
                </div>
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <div className="text-xs text-emerald-700">Valid New</div>
                  <div className="font-bold font-mono tabular-nums text-emerald-800">{preview.validNewCount}</div>
                </div>
                <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                  <div className="text-xs text-amber-700">Duplicates</div>
                  <div className="font-bold font-mono tabular-nums text-amber-800">{preview.duplicateCount}</div>
                </div>
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                  <div className="text-xs text-red-700">Validation Errors</div>
                  <div className="font-bold font-mono tabular-nums text-red-800">{preview.errorCount}</div>
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3 font-medium">Row</th>
                      <th className="py-2 px-3 font-medium">Register No</th>
                      <th className="py-2 px-3 font-medium">Name</th>
                      <th className="py-2 px-3 font-medium">Sem</th>
                      <th className="py-2 px-3 font-medium">Status</th>
                      <th className="py-2 px-3 font-medium">Validation Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.map((r) => (
                      <tr key={r.rowNumber}>
                        <td className="py-2 px-3 font-mono tabular-nums">{r.rowNumber}</td>
                        <td className="py-2 px-3 font-mono">{r.registerNumber || '-'}</td>
                        <td className="py-2 px-3">{r.name || '-'}</td>
                        <td className="py-2 px-3 font-mono tabular-nums">{r.semester}</td>
                        <td
                          className={`py-2 px-3 font-semibold capitalize ${
                            r.status === 'new'
                              ? 'text-emerald-700'
                              : r.status === 'duplicate'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }`}
                        >
                          {r.status}
                        </td>
                        <td className="py-2 px-3 text-slate-600">
                          {r.errors.length > 0
                            ? r.errors.join('; ')
                            : r.status === 'duplicate'
                              ? 'Matches existing Register No in roster'
                              : 'Ready to insert'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                <div className="text-xs font-semibold text-slate-900">Duplicate handling (never silent overwrite)</div>
                <div className="flex flex-wrap gap-4 text-xs">
                  {(
                    [
                      ['skip_duplicates', 'Skip duplicates'],
                      ['insert_only', 'Insert new rows only'],
                      ['update_existing', 'Update existing matched records'],
                    ] as const
                  ).map(([val, label]) => (
                    <label key={val} className="inline-flex items-center gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="dupMode"
                        checked={duplicateMode === val}
                        onChange={() => setDuplicateMode(val)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>

                <label className="flex items-center gap-2 text-xs text-slate-800 pt-2 cursor-pointer">
                  <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
                  <span>I have reviewed the preview and explicitly confirm applying this batch import.</span>
                </label>

                <button
                  type="button"
                  disabled={busy || !confirmed}
                  onClick={handleCommit}
                  className="px-4 py-2 text-xs font-medium text-white bg-indigo-900 hover:bg-indigo-800 disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {busy ? 'Importing...' : 'Confirm & Execute Import'}
                </button>
              </div>
            </div>
          )}

          {result && (
            <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-emerald-900">
                Import complete &amp; audited: <strong className="font-mono">{result.inserted}</strong> inserted,{' '}
                <strong className="font-mono">{result.updated}</strong> updated,{' '}
                <strong className="font-mono">{result.skipped}</strong> skipped.
              </div>
              {result.errorReportRows.length > 0 && (
                <button
                  type="button"
                  onClick={() => downloadCsv('import_error_report.csv', result.errorReportRows)}
                  className="px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-lg cursor-pointer"
                >
                  Download Error Report (.csv)
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
