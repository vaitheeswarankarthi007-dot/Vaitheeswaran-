import React, { useEffect, useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  TEMPLATE_CATALOG,
  buildTemplateMatrix,
  type TemplateDataset,
} from '../lib/collegeRules';
import {
  downloadCsv,
  downloadDocx,
  downloadPdf,
  downloadXlsx,
} from '../lib/exportClient';
import {
  buildStaffTemplateDataset,
  type AppUserProfile,
  type StudentRecord,
} from '../lib/firestoreStore';

interface TemplatesTabProps {
  students: StudentRecord[];
  staffList: AppUserProfile[];
  exams: Array<{
    examType: string;
    date: string;
    session: string;
    code: string;
    name: string;
    semester: number;
    room?: string;
  }>;
  collegeKey: string;
  showDepartmentFilter?: boolean;
}

export function TemplatesTab({
  students,
  staffList,
  exams,
  collegeKey,
  showDepartmentFilter = false,
}: TemplatesTabProps) {
  const [templateKey, setTemplateKey] = useState(TEMPLATE_CATALOG[0].key);
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [semester, setSemester] = useState('');
  const [selectedFields, setSelectedFields] = useState<string[]>(TEMPLATE_CATALOG[0].fields);
  const [dataset, setDataset] = useState<TemplateDataset | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeMeta = useMemo(
    () => TEMPLATE_CATALOG.find((t) => t.key === templateKey) ?? TEMPLATE_CATALOG[0],
    [templateKey]
  );

  const departments = useMemo(
    () =>
      Array.from(new Set(students.map((s) => s.department).filter(Boolean))).sort((a, b) =>
        a.localeCompare(b)
      ),
    [students]
  );

  useEffect(() => {
    setSelectedFields(activeMeta.fields);
  }, [activeMeta]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    buildStaffTemplateDataset(students, staffList, exams, collegeKey)
      .then((res) => {
        if (!cancelled) setDataset(res);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to assemble report dataset.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [students, staffList, exams, collegeKey]);

  const preview = useMemo(() => {
    if (!dataset) return null;
    const filteredDataset: TemplateDataset = departmentFilter
      ? {
          ...dataset,
          students: dataset.students.filter((st) => st.department === departmentFilter),
        }
      : dataset;
    return buildTemplateMatrix(templateKey, filteredDataset, {
      semester: semester ? Number(semester) : undefined,
      selectedFields,
    });
  }, [dataset, departmentFilter, templateKey, semester, selectedFields]);

  function toggleField(field: string) {
    setSelectedFields((prev) =>
      prev.includes(field)
        ? prev.length > 1
          ? prev.filter((f) => f !== field)
          : prev
        : [...prev, field]
    );
  }

  async function handleExport(format: 'xlsx' | 'docx' | 'pdf' | 'csv') {
    if (!preview) return;
    setError(null);
    const matrix = [preview.headers, ...preview.rows];
    const filename = `smart_byte_${templateKey}.${format}`;
    try {
      if (format === 'xlsx') {
        downloadXlsx(filename, preview.title, matrix);
      } else if (format === 'csv') {
        downloadCsv(filename, matrix);
      } else if (format === 'pdf') {
        downloadPdf(filename, preview.title, matrix);
      } else {
        await downloadDocx(filename, preview.title, matrix);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
  }

  return (
    <div className="space-y-5">
      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1 no-print">
          <h2 className="text-xs font-semibold text-slate-500 px-2 pb-2">12 Report Templates</h2>
          {TEMPLATE_CATALOG.map((info) => (
            <button
              key={info.key}
              type="button"
              onClick={() => setTemplateKey(info.key)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                templateKey === info.key
                  ? 'bg-gradient-to-r from-[#5B3CE6] to-[#7448E8] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {info.title}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 no-print">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900">{activeMeta.title}</h3>
              <div className="flex flex-wrap items-center gap-2">
                {(['xlsx', 'docx', 'pdf', 'csv'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={!preview}
                    onClick={() => handleExport(fmt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 border border-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>.{fmt.toUpperCase()}</span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {showDepartmentFilter && (
                <div>
                  <label htmlFor="tpl-dept" className="block text-xs text-slate-600 mb-1">
                    Filter Department
                  </label>
                  <select
                    id="tpl-dept"
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor="tpl-sem" className="block text-xs text-slate-600 mb-1">
                  Filter Semester
                </label>
                <select
                  id="tpl-sem"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="">All Semesters</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                    <option key={n} value={n}>
                      Semester {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 mb-2">Included Fields</div>
              <div className="flex flex-wrap gap-3">
                {activeMeta.fields.map((f) => (
                  <label key={f} className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedFields.includes(f)}
                      onChange={() => toggleField(f)}
                    />
                    <span>{f}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 overflow-x-auto">
            {loading && !preview ? (
              <div className="text-sm text-slate-500">Loading report preview from Firestore...</div>
            ) : preview ? (
              <>
                <div className="flex items-center justify-between mb-3">
                  <h4 className="text-sm font-semibold text-slate-900">Preview: {preview.title}</h4>
                  <span className="text-xs font-mono tabular-nums text-slate-500">{preview.rows.length} rows</span>
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-600 bg-slate-50">
                    <tr>
                      {preview.headers.map((h) => (
                        <th key={h} className="py-2 px-3 font-medium whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {preview.rows.length === 0 ? (
                      <tr>
                        <td colSpan={Math.max(1, preview.headers.length)} className="py-6 text-center text-slate-500">
                          No matching records yet. Add students or adjust your filters.
                        </td>
                      </tr>
                    ) : (
                      preview.rows.slice(0, 60).map((row, idx) => (
                        <tr key={idx} className="hover:bg-slate-50">
                          {row.map((cell, ci) => (
                            <td key={ci} className="py-2 px-3 text-slate-800 whitespace-nowrap font-mono tabular-nums">
                              {cell}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </>
            ) : (
              <div className="text-sm text-slate-500">Select a template to preview.</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
