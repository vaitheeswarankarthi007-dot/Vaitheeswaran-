import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { formatRupee } from '../lib/exportClient';
import {
  addStudentArrear,
  addStudentPayment,
  getStudentFullRecord,
  issueStudentCertificate,
  saveStudentMark,
  setStudentFees,
  toggleStudentArrear,
  type AppUserProfile,
  type StudentRecord,
} from '../lib/firestoreStore';

interface StudentRecordEditorProps {
  staff: AppUserProfile;
  student: StudentRecord;
  onBack: () => void;
}

export function StudentRecordEditor({ staff, student, onBack }: StudentRecordEditorProps) {
  const [subTab, setSubTab] = useState<'attendance' | 'fees' | 'arrears' | 'marks' | 'certificates'>('attendance');
  const [record, setRecord] = useState<Awaited<ReturnType<typeof getStudentFullRecord>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [feeTotal, setFeeTotal] = useState('');
  const [feeDue, setFeeDue] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [payNote, setPayNote] = useState('');

  const [arrearCode, setArrearCode] = useState('');
  const [arrearSubject, setArrearSubject] = useState('');
  const [arrearSem, setArrearSem] = useState(String(student.semester || 1));

  const [markCode, setMarkCode] = useState('');
  const [markSubject, setMarkSubject] = useState('');
  const [markAssessment, setMarkAssessment] = useState('Internal 1');
  const [markScore, setMarkScore] = useState('');
  const [markMax, setMarkMax] = useState('50');

  const [certTitle, setCertTitle] = useState('Bonafide Certificate');
  const [certCategory, setCertCategory] = useState('Bonafide');

  async function loadRecord() {
    setError(null);
    try {
      const data = await getStudentFullRecord(student.registerNumber, student.collegeKey || staff.collegeKey || 'campus');
      setRecord(data);
      setFeeTotal(String(data.fees.total ?? 0));
      setFeeDue(data.fees.dueDate ?? '');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load student record.');
    }
  }

  useEffect(() => {
    setArrearSem(String(student.semester || 1));
    setError(null);
    setNotice(null);
    loadRecord();
  }, [student.registerNumber, student.semester]);

  async function handleSetFees(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await setStudentFees(staff, student, Number(feeTotal), feeDue);
      setNotice('Fee structure saved to Firestore.');
      await loadRecord();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save fee total.');
    }
  }

  async function handleAddPayment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await addStudentPayment(staff, student.registerNumber, Number(payAmount), payNote);
      setPayAmount('');
      setPayNote('');
      setNotice('Offline fee payment recorded.');
      await loadRecord();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to record payment.');
    }
  }

  async function handleAddArrear(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await addStudentArrear(staff, student.registerNumber, arrearCode, arrearSubject, Number(arrearSem));
      setArrearCode('');
      setArrearSubject('');
      setNotice('Arrear saved.');
      await loadRecord();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to add arrear.');
    }
  }

  async function handleToggleArrear(arrearId: string, currentStatus: 'pending' | 'cleared') {
    setError(null);
    setNotice(null);
    try {
      await toggleStudentArrear(
        staff,
        student.registerNumber,
        arrearId,
        currentStatus === 'cleared' ? 'pending' : 'cleared'
      );
      setNotice('Arrear status updated.');
      await loadRecord();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update arrear.');
    }
  }

  async function handleAddMark(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await saveStudentMark(staff, student.registerNumber, {
        code: markCode,
        subjectName: markSubject,
        assessment: markAssessment,
        marks: Number(markScore),
        maxMarks: Number(markMax),
        semester: student.semester,
        studentUid: student.linkedUid,
      });
      setMarkScore('');
      setNotice('Mark saved to student record & student notified.');
      await loadRecord();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save mark.');
    }
  }

  async function handleIssueCertificate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await issueStudentCertificate(staff, student.registerNumber, certTitle, certCategory);
      setNotice('Certificate issued.');
      await loadRecord();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to issue certificate.');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All Students</span>
          </button>
          <div>
            <h2 className="text-base font-bold text-slate-900">{student.name}</h2>
            <p className="text-xs text-slate-500">
              <span className="font-mono">{student.registerNumber}</span> · {student.department} · Semester{' '}
              {student.semester}
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
          {notice}
        </div>
      )}

      <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
        {(
          [
            ['attendance', 'Attendance'],
            ['fees', 'Fees'],
            ['arrears', 'Arrears'],
            ['marks', 'Marks'],
            ['certificates', 'Certificates'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              subTab === id
                ? 'bg-gradient-to-r from-[#5B3CE6] to-[#7448E8] text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {!record ? (
        <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-500">Loading record...</div>
      ) : null}

      {record && subTab === 'attendance' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <div className="text-xs text-slate-500">Attendance %</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-900">
                {record.attendance.pct.toFixed(1)}%
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Present</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-700">
                {record.attendance.present}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Absent</div>
              <div className="text-xl font-bold font-mono tabular-nums text-red-700">{record.attendance.absent}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Leave</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-700">{record.attendance.leave}</div>
            </div>
            <div>
              <div className="text-xs text-slate-500">OD / Half-Day</div>
              <div className="text-xl font-bold font-mono tabular-nums text-slate-800">
                {record.attendance.od} / {record.attendance.halfDay}
              </div>
            </div>
          </div>
          <div className="border-t border-slate-100 pt-3">
            <h3 className="text-xs font-semibold text-slate-700 mb-2">Recent dates</h3>
            {record.attendance.recent.length === 0 ? (
              <p className="text-xs text-slate-500">No attendance marked yet.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {record.attendance.recent.slice(0, 16).map((r) => (
                  <div key={r.date} className="flex items-center justify-between px-2.5 py-1.5 bg-slate-50 rounded-md">
                    <span className="font-mono tabular-nums text-slate-600">{r.date}</span>
                    <span className="font-semibold text-slate-900">{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {record && subTab === 'fees' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-3 gap-3 text-sm">
              <div>
                <div className="text-xs text-slate-500">Total</div>
                <div className="font-bold font-mono tabular-nums text-slate-900">
                  {formatRupee(record.fees.total)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Paid</div>
                <div className="font-bold font-mono tabular-nums text-emerald-700">
                  {formatRupee(record.fees.paid)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Pending</div>
                <div className="font-bold font-mono tabular-nums text-red-700">
                  {formatRupee(record.fees.pending)}
                </div>
              </div>
            </div>

            <form onSubmit={handleSetFees} className="pt-3 border-t border-slate-100 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Set fee total & due date</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Total (Rs.)</label>
                  <input
                    type="number"
                    value={feeTotal}
                    onChange={(e) => setFeeTotal(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Due date</label>
                  <input
                    type="date"
                    value={feeDue}
                    onChange={(e) => setFeeDue(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer"
              >
                Save Fee Total
              </button>
            </form>

            <form onSubmit={handleAddPayment} className="pt-3 border-t border-slate-100 space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Record offline/counter payment</h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Amount (Rs.)</label>
                  <input
                    type="number"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-600 mb-1">Receipt / Note</label>
                  <input
                    type="text"
                    value={payNote}
                    onChange={(e) => setPayNote(e.target.value)}
                    placeholder="Challan # or Term"
                    className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg cursor-pointer"
              >
                Record Payment
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900">Recorded payments</h3>
            <div className="mt-3 divide-y divide-slate-100">
              {record.fees.payments.length === 0 ? (
                <p className="text-sm text-slate-500">No payments yet.</p>
              ) : (
                record.fees.payments.map((p) => (
                  <div key={p.id} className="py-2.5 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-mono font-medium text-slate-900">{formatRupee(p.amount)}</div>
                      <div className="text-xs text-slate-500">{p.note || '-'}</div>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-500">{p.paidOn}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {record && subTab === 'arrears' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <form onSubmit={handleAddArrear} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject Code</label>
              <input
                type="text"
                value={arrearCode}
                onChange={(e) => setArrearCode(e.target.value)}
                placeholder="e.g. CS3301"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Subject Name</label>
              <input
                type="text"
                value={arrearSubject}
                onChange={(e) => setArrearSubject(e.target.value)}
                placeholder="Subject title"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Semester</label>
              <input
                type="number"
                min={1}
                max={12}
                value={arrearSem}
                onChange={(e) => setArrearSem(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer"
            >
              Add Arrear
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {record.arrears.length === 0 ? (
              <p className="text-sm text-slate-500 py-3">No arrears recorded.</p>
            ) : (
              record.arrears.map((a) => (
                <div key={a.id} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      {a.code} · {a.name}
                    </div>
                    <div className="text-xs text-slate-500">Semester {a.semester}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleArrear(a.id, a.status)}
                    className={`px-3 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                      a.status === 'cleared'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        : 'bg-red-50 text-red-800 border-red-200'
                    }`}
                  >
                    {a.status === 'cleared' ? 'Cleared (Click to mark Pending)' : 'Pending (Click to mark Cleared)'}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {record && subTab === 'marks' && (
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {['Internal 1', 'Internal 2', 'Model Exam', 'Semester'].map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => setMarkAssessment(tag)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  markAssessment === tag
                    ? 'bg-indigo-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tag}
              </button>
            ))}
          </div>
          <form onSubmit={handleAddMark} className="grid grid-cols-1 sm:grid-cols-6 gap-3 items-end">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Subject Code</label>
              <input
                type="text"
                value={markCode}
                onChange={(e) => setMarkCode(e.target.value)}
                placeholder="Code"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Subject Name</label>
              <input
                type="text"
                value={markSubject}
                onChange={(e) => setMarkSubject(e.target.value)}
                placeholder="Subject name"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Assessment</label>
              <input
                type="text"
                value={markAssessment}
                onChange={(e) => setMarkAssessment(e.target.value)}
                placeholder="Internal 1"
                className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Marks</label>
              <input
                type="number"
                value={markScore}
                onChange={(e) => setMarkScore(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Max Marks</label>
              <input
                type="number"
                value={markMax}
                onChange={(e) => setMarkMax(e.target.value)}
                className="w-full px-3 py-1.5 text-sm font-mono border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer"
            >
              Save Mark
            </button>
          </form>

          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Subject</th>
                <th className="py-2 pr-4 font-medium">Assessment</th>
                <th className="py-2 pr-4 text-right font-medium">Score</th>
                <th className="py-2 text-right font-medium">Grade</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {record.marks.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-xs text-slate-500">
                    No marks saved yet.
                  </td>
                </tr>
              ) : (
                record.marks.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900">
                      {m.code} · {m.name}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">{m.assessment}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold">
                      {m.marks} / {m.maxMarks}
                    </td>
                    <td className="py-2.5 text-right font-mono font-semibold text-indigo-900">{m.grade}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {record && subTab === 'certificates' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900">Issue student certificate</h3>
            <form onSubmit={handleIssueCertificate} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">Certificate Title</label>
                <input
                  type="text"
                  value={certTitle}
                  onChange={(e) => setCertTitle(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">Category</label>
                <select
                  value={certCategory}
                  onChange={(e) => setCertCategory(e.target.value)}
                  className="w-full px-3 py-1.5 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Bonafide">Bonafide</option>
                  <option value="Conduct">Conduct</option>
                  <option value="Fee Structure">Fee Structure</option>
                  <option value="Course Completion">Course Completion</option>
                </select>
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-indigo-900 hover:bg-indigo-800 rounded-lg cursor-pointer"
              >
                Issue Certificate
              </button>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900">Issued certificates</h3>
            <div className="mt-3 divide-y divide-slate-100">
              {record.certificates.length === 0 ? (
                <p className="text-xs text-slate-500">No certificates issued yet.</p>
              ) : (
                record.certificates.map((c) => (
                  <div key={c.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">{c.title}</div>
                      <div className="text-slate-500">
                        {c.category} · <span className="font-mono">{c.referenceCode}</span>
                      </div>
                    </div>
                    <span className="font-mono text-slate-500">{c.issuedOn}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
