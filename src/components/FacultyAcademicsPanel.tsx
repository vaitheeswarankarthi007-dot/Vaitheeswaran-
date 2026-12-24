import React, { useEffect, useState } from 'react';
import { BellRing, Pencil, Trash2 } from 'lucide-react';
import {
  addAssignmentItem,
  addCalendarEventItem,
  addExamSchedule,
  addExtraInfoItem,
  addMaterialItem,
  deleteMaterialItem,
  evaluateAssignmentSubmission,
  getStudentFullRecord,
  listAssignmentSubmissionsForStaff,
  listDepartmentLeavesForStaff,
  loadDepartmentContentForScope,
  reviewStudentLeave,
  sendFeeRemindersFirestore,
  updateMaterialItem,
  upsertTimetableSlot,
  type AppUserProfile,
  type StudentRecord,
} from '../lib/firestoreStore';

interface FacultyAcademicsPanelProps {
  staff: AppUserProfile;
  students: StudentRecord[];
  onUpdated?: () => void;
  externalSubTab?: 'leaves' | 'exams' | 'timetable' | 'assignments' | 'materials' | 'calendar' | 'extra';
}

export function FacultyAcademicsPanel({ staff, students, onUpdated, externalSubTab }: FacultyAcademicsPanelProps) {
  const [sub, setSub] = useState<'leaves' | 'exams' | 'timetable' | 'assignments' | 'materials' | 'calendar' | 'extra'>('leaves');
  useEffect(() => {
    if (externalSubTab) setSub(externalSubTab);
  }, [externalSubTab]);
  const [leaves, setLeaves] = useState<Awaited<ReturnType<typeof listDepartmentLeavesForStaff>>>([]);
  const [content, setContent] = useState<Awaited<ReturnType<typeof loadDepartmentContentForScope>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [exSem, setExSem] = useState('1');
  const [exType, setExType] = useState<'Internal' | 'Semester'>('Internal');
  const [exDate, setExDate] = useState('');
  const [exCode, setExCode] = useState('');
  const [exName, setExName] = useState('');
  const [exSession, setExSession] = useState('FN 10:00 - 11:30');
  const [exRoom, setExRoom] = useState('');

  const [ttSem, setTtSem] = useState('1');
  const [ttDay, setTtDay] = useState('Monday');
  const [ttPeriod, setTtPeriod] = useState('1');
  const [ttSlot, setTtSlot] = useState('09:00 - 09:50');
  const [ttCode, setTtCode] = useState('');
  const [ttName, setTtName] = useState('');
  const [ttRoom, setTtRoom] = useState('');

  const [asSem, setAsSem] = useState('1');
  const [asTitle, setAsTitle] = useState('');
  const [asCode, setAsCode] = useState('');
  const [asSubject, setAsSubject] = useState('');
  const [asDue, setAsDue] = useState('');
  const [asDesc, setAsDesc] = useState('');
  const [asFile, setAsFile] = useState('');
  const [expandedAssignId, setExpandedAssignId] = useState<string | null>(null);
  const [assignSubs, setAssignSubs] = useState<Awaited<ReturnType<typeof listAssignmentSubmissionsForStaff>>>([]);
  const [evalMarks, setEvalMarks] = useState<Record<string, string>>({});
  const [evalMax, setEvalMax] = useState<Record<string, string>>({});
  const [evalRemarks, setEvalRemarks] = useState<Record<string, string>>({});

  const [matSem, setMatSem] = useState('1');
  const [matTitle, setMatTitle] = useState('');
  const [matCode, setMatCode] = useState('');
  const [matSubject, setMatSubject] = useState('');
  const [matCategory, setMatCategory] = useState<'Material' | 'Notes' | 'Question Paper'>('Material');
  const [matUnit, setMatUnit] = useState('Unit 1');
  const [matType, setMatType] = useState<'PDF' | 'Notes' | 'PPT' | 'Link'>('PDF');
  const [matFile, setMatFile] = useState('');
  const [matSum, setMatSum] = useState('');
  const [editingMatId, setEditingMatId] = useState<string | null>(null);

  const [calTitle, setCalTitle] = useState('');
  const [calDate, setCalDate] = useState('');
  const [calType, setCalType] = useState<'Holiday' | 'Exam' | 'Academic' | 'Event'>('Academic');
  const [calDesc, setCalDesc] = useState('');

  const [extCat, setExtCat] = useState('Department Guidelines');
  const [extTitle, setExtTitle] = useState('');
  const [extContent, setExtContent] = useState('');

  async function loadAll() {
    const [lv, deptContent] = await Promise.all([
      listDepartmentLeavesForStaff(students),
      loadDepartmentContentForScope({
        createdBy: staff.uid,
        departmentLower: staff.departmentLower || 'general',
        collegeKey: staff.collegeKey || 'campus',
      }),
    ]);
    setLeaves(lv);
    setContent(deptContent);
  }

  useEffect(() => {
    loadAll().catch((err) => setError(err instanceof Error ? err.message : 'Unable to load academic data.'));
  }, [staff.uid, staff.departmentLower, students.length]);

  async function handleReviewLeave(studentId: string, leaveId: string, status: 'approved' | 'rejected') {
    setError(null);
    setNotice(null);
    try {
      await reviewStudentLeave(
        staff,
        studentId,
        leaveId,
        status,
        status === 'approved' ? 'Approved by staff' : 'Declined by staff'
      );
      setNotice(`Leave request ${status}.`);
      await loadAll();
      onUpdated?.();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update leave.');
    }
  }

  async function submitExam(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!exDate || !exCode.trim()) {
      setError('Exam date and subject code are required.');
      return;
    }
    try {
      await addExamSchedule(staff, {
        semester: Number(exSem) || 1,
        examType: exType,
        date: exDate,
        code: exCode,
        name: exName || exCode,
        session: exSession,
        room: exRoom,
      });
      setExCode('');
      setExName('');
      setNotice('Exam slot added.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to add exam.');
    }
  }

  async function submitTimetable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!ttCode.trim()) {
      setError('Subject code is required.');
      return;
    }
    try {
      await upsertTimetableSlot(staff, {
        semester: Number(ttSem) || 1,
        dayOfWeek: ttDay,
        periodNumber: Number(ttPeriod) || 1,
        timeSlot: ttSlot,
        subjectCode: ttCode,
        subjectName: ttName || ttCode,
        room: ttRoom,
      });
      setTtCode('');
      setTtName('');
      setNotice('Class timetable slot saved.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to update timetable.');
    }
  }

  async function submitAssignment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!asTitle.trim() || !asCode.trim() || !asDue) {
      setError('Title, subject code, and due date are required.');
      return;
    }
    try {
      await addAssignmentItem(staff, {
        semester: Number(asSem) || 1,
        subjectCode: asCode,
        subjectName: asSubject || asCode,
        title: asTitle,
        description: asDesc,
        dueDate: asDue,
        attachmentName: asFile,
      });
      setAsTitle('');
      setAsCode('');
      setAsSubject('');
      setAsDesc('');
      setAsFile('');
      setNotice('Assignment published.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to publish assignment.');
    }
  }

  async function submitMaterial(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!matTitle.trim() || (!editingMatId && !matCode.trim()) || !matFile.trim()) {
      setError('Material title, subject code, and file name are required.');
      return;
    }
    try {
      if (editingMatId) {
        await updateMaterialItem(staff, editingMatId, {
          title: matTitle,
          category: matCategory,
          unitLabel: matUnit,
          fileName: matFile,
          summary: matSum,
        });
        setEditingMatId(null);
        setNotice('Study material updated.');
      } else {
        await addMaterialItem(staff, {
          semester: Number(matSem) || 1,
          subjectCode: matCode,
          subjectName: matSubject || matCode,
          title: matTitle,
          category: matCategory,
          unitLabel: matUnit,
          fileType: matType,
          fileName: matFile,
          summary: matSum,
        });
        setNotice(`${matCategory} uploaded & students notified.`);
      }
      setMatTitle('');
      setMatCode('');
      setMatSubject('');
      setMatFile('');
      setMatSum('');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save material.');
    }
  }

  async function handleDeleteMaterial(materialId: string) {
    setError(null);
    setNotice(null);
    try {
      await deleteMaterialItem(staff, materialId);
      setNotice('Material removed.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete material.');
    }
  }

  async function toggleAssignSubs(assignmentId: string) {
    if (expandedAssignId === assignmentId) {
      setExpandedAssignId(null);
      return;
    }
    setExpandedAssignId(assignmentId);
    try {
      const list = await listAssignmentSubmissionsForStaff(assignmentId);
      setAssignSubs(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load submissions.');
    }
  }

  async function handleEvaluateSub(assignmentId: string, subRow: (typeof assignSubs)[number]) {
    setError(null);
    setNotice(null);
    try {
      await evaluateAssignmentSubmission(staff, assignmentId, subRow.studentId, subRow.studentUid, {
        marks: Number(evalMarks[subRow.id] ?? 0),
        maxMarks: Number(evalMax[subRow.id] ?? 25) || 25,
        remarks: evalRemarks[subRow.id] ?? '',
      });
      setNotice(`Evaluated ${subRow.studentName} & sent notification.`);
      const list = await listAssignmentSubmissionsForStaff(assignmentId);
      setAssignSubs(list);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate submission.');
    }
  }

  async function handleSendPendingFeeReminders() {
    setError(null);
    setNotice(null);
    try {
      const pendingTargets: Array<{ student: StudentRecord; pending: number; dueDate?: string }> = [];
      for (const st of students.slice(0, 40)) {
        const rec = await getStudentFullRecord(st.registerNumber, st.collegeKey || staff.collegeKey || 'campus');
        if (rec.fees.pending > 0) {
          pendingTargets.push({ student: st, pending: rec.fees.pending, dueDate: rec.fees.dueDate });
        }
      }
      const sent = await sendFeeRemindersFirestore(staff, pendingTargets);
      setNotice(`Sent fee reminder notifications to ${sent} student(s).`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to send fee reminders.');
    }
  }

  async function submitCalendar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!calTitle.trim() || !calDate) {
      setError('Event title and date are required.');
      return;
    }
    try {
      await addCalendarEventItem(staff, {
        title: calTitle,
        eventDate: calDate,
        eventType: calType,
        description: calDesc,
      });
      setCalTitle('');
      setCalDesc('');
      setNotice('Calendar event added.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to add calendar event.');
    }
  }

  async function submitExtraInfo(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!extTitle.trim() || !extContent.trim()) {
      setError('Title and details are required.');
      return;
    }
    try {
      await addExtraInfoItem(staff, { category: extCat, title: extTitle, content: extContent });
      setExtTitle('');
      setExtContent('');
      setNotice('Extra information published.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save extra information.');
    }
  }

  return (
    <div className="sb-card p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-base font-semibold text-[#172554] dark:text-white">Department Academic Operations</h3>
        <div className="flex flex-wrap gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg">
          {(
            [
              ['leaves', `Staff Leave Box (${leaves.filter((l) => l.status === 'pending').length})`],
              ['exams', 'Exam Timetable'],
              ['timetable', 'Class Timetable'],
              ['assignments', 'Assignments'],
              ['materials', 'Materials & Papers'],
              ['calendar', 'Calendar'],
              ['extra', 'Extra Info'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setSub(id);
                setError(null);
                setNotice(null);
              }}
              className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap ${
                sub === id
                  ? 'bg-gradient-to-r from-[#5B3CE6] to-[#7448E8] text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="p-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">{notice}</div>
      )}

      {sub === 'leaves' && (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {leaves.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-3">No leave requests in your roster yet.</p>
          ) : (
            leaves.map((l) => (
              <div key={`${l.studentId}-${l.id}`} className="py-3 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-medium text-[#172554] dark:text-white">
                    {l.studentName} (<span className="font-mono">{l.registerNumber}</span>)
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {l.fromDate} to {l.toDate} · {l.reason}
                  </div>
                </div>
                {l.status === 'pending' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleReviewLeave(l.studentId, l.id, 'approved')}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-600 rounded-md cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReviewLeave(l.studentId, l.id, 'rejected')}
                      className="px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 hover:bg-red-100 dark:hover:bg-red-950 border border-red-200 dark:border-red-800 rounded-md cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                ) : (
                  <span className="text-xs font-semibold capitalize text-slate-600 dark:text-slate-300">{l.status}</span>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {sub === 'exams' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleSendPendingFeeReminders}
              className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Send Fee Due Reminders</span>
            </button>
          </div>
          <form onSubmit={submitExam} className="grid grid-cols-1 sm:grid-cols-7 gap-2.5 items-end">
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Sem</label>
              <input
                type="number"
                min={1}
                max={12}
                value={exSem}
                onChange={(e) => setExSem(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Type</label>
              <select
                value={exType}
                onChange={(e) => setExType(e.target.value as 'Internal' | 'Semester')}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              >
                <option value="Internal">Internal</option>
                <option value="Semester">Semester</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Date</label>
              <input
                type="date"
                value={exDate}
                onChange={(e) => setExDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Subject Code</label>
              <input
                type="text"
                placeholder="Code"
                value={exCode}
                onChange={(e) => setExCode(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Subject Name</label>
              <input
                type="text"
                placeholder="Subject name"
                value={exName}
                onChange={(e) => setExName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Session / Room</label>
              <input
                type="text"
                value={exSession}
                onChange={(e) => setExSession(e.target.value)}
                placeholder="FN 10:00"
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Room"
                value={exRoom}
                onChange={(e) => setExRoom(e.target.value)}
                className="w-1/2 px-2 py-1.5 text-xs rounded-lg"
              />
              <button type="submit" className="w-1/2 px-3 py-1.5 text-xs font-medium text-white bg-indigo-900 rounded-lg cursor-pointer">
                Add
              </button>
            </div>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(content?.exams ?? []).map((ex) => (
              <div key={ex.id} className="py-2 flex justify-between gap-2">
                <span className="font-medium text-[#172554] dark:text-white">
                  Sem {ex.semester} · {ex.examType} · {ex.code} {ex.name}
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-400">
                  {ex.date} · {ex.session} {ex.room ? `· ${ex.room}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'timetable' && (
        <div className="space-y-4">
          <form onSubmit={submitTimetable} className="grid grid-cols-1 sm:grid-cols-7 gap-2.5 items-end">
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Sem</label>
              <input
                type="number"
                min={1}
                max={12}
                value={ttSem}
                onChange={(e) => setTtSem(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Day</label>
              <select
                value={ttDay}
                onChange={(e) => setTtDay(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              >
                {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Period #</label>
              <input
                type="number"
                min={1}
                max={10}
                value={ttPeriod}
                onChange={(e) => setTtPeriod(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Time Slot</label>
              <input
                type="text"
                value={ttSlot}
                onChange={(e) => setTtSlot(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Subject Code</label>
              <input
                type="text"
                placeholder="Code"
                value={ttCode}
                onChange={(e) => setTtCode(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">Subject Name</label>
              <input
                type="text"
                placeholder="Subject name"
                value={ttName}
                onChange={(e) => setTtName(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Room"
                value={ttRoom}
                onChange={(e) => setTtRoom(e.target.value)}
                className="w-1/2 px-2 py-1.5 text-xs rounded-lg"
              />
              <button type="submit" className="w-1/2 px-2 py-1.5 text-xs font-medium text-white bg-indigo-900 rounded-lg cursor-pointer">
                Set
              </button>
            </div>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-56 overflow-y-auto">
            {(content?.timetable ?? []).map((t) => (
              <div key={t.id} className="py-2 flex justify-between text-[#172554] dark:text-slate-200">
                <span>
                  <strong>{t.dayOfWeek}</strong> P{t.periodNumber} ({t.timeSlot}) · Sem {t.semester}
                </span>
                <span>
                  {t.subjectCode} · {t.subjectName} {t.room ? `· ${t.room}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'assignments' && (
        <div className="space-y-4">
          <form onSubmit={submitAssignment} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Assignment title"
              value={asTitle}
              onChange={(e) => setAsTitle(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={12}
                placeholder="Sem"
                value={asSem}
                onChange={(e) => setAsSem(e.target.value)}
                className="w-20 px-2.5 py-1.5 text-xs rounded-lg"
              />
              <input
                type="text"
                placeholder="Subject code"
                value={asCode}
                onChange={(e) => setAsCode(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Subject name"
                value={asSubject}
                onChange={(e) => setAsSubject(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg"
              />
              <input
                type="date"
                value={asDue}
                onChange={(e) => setAsDue(e.target.value)}
                className="px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <input
              type="text"
              placeholder="Description"
              value={asDesc}
              onChange={(e) => setAsDesc(e.target.value)}
              className="sm:col-span-2 px-3 py-1.5 text-xs rounded-lg"
            />
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Attachment filename"
                value={asFile}
                onChange={(e) => setAsFile(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg"
              />
              <button type="submit" className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-900 rounded-lg cursor-pointer">
                Publish
              </button>
            </div>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(content?.assignments ?? []).map((a) => (
              <div key={a.id} className="py-2.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[#172554] dark:text-white">
                    <strong>{a.title}</strong> ({a.subjectCode} · Sem {a.semester})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-slate-600 dark:text-slate-400">Due {a.dueDate}</span>
                    <button
                      type="button"
                      onClick={() => toggleAssignSubs(a.id)}
                      className="px-2.5 py-1 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 font-semibold cursor-pointer"
                    >
                      {expandedAssignId === a.id ? 'Hide Submissions' : 'Evaluate Submissions'}
                    </button>
                  </div>
                </div>
                {expandedAssignId === a.id && (
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                    {assignSubs.length === 0 ? (
                      <p className="text-slate-500 dark:text-slate-400">No submissions received yet.</p>
                    ) : (
                      assignSubs.map((subRow) => (
                        <div key={subRow.id} className="p-2.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                          <div className="flex flex-wrap justify-between gap-2">
                            <span className="font-semibold text-[#172554] dark:text-white">
                              {subRow.studentName} ({subRow.registerNumber})
                            </span>
                            <span className="font-mono text-sky-700 dark:text-sky-400">
                              {subRow.fileName} · {subRow.status}
                              {subRow.marks != null ? ` (${subRow.marks}/${subRow.maxMarks ?? 25})` : ''}
                            </span>
                          </div>
                          {subRow.submissionText && <p className="text-slate-600 dark:text-slate-400">{subRow.submissionText}</p>}
                          <div className="flex flex-wrap gap-2 items-center">
                            <input
                              type="number"
                              placeholder="Marks"
                              value={evalMarks[subRow.id] ?? (subRow.marks != null ? String(subRow.marks) : '')}
                              onChange={(e) => setEvalMarks((p) => ({ ...p, [subRow.id]: e.target.value }))}
                              className="w-20 px-2 py-1 rounded text-xs"
                            />
                            <input
                              type="number"
                              placeholder="Max"
                              value={evalMax[subRow.id] ?? (subRow.maxMarks != null ? String(subRow.maxMarks) : '25')}
                              onChange={(e) => setEvalMax((p) => ({ ...p, [subRow.id]: e.target.value }))}
                              className="w-20 px-2 py-1 rounded text-xs"
                            />
                            <input
                              type="text"
                              placeholder="Remarks..."
                              value={evalRemarks[subRow.id] ?? subRow.remarks ?? ''}
                              onChange={(e) => setEvalRemarks((p) => ({ ...p, [subRow.id]: e.target.value }))}
                              className="flex-1 min-w-[140px] px-2 py-1 rounded text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleEvaluateSub(a.id, subRow)}
                              className="px-3 py-1 rounded bg-emerald-700 text-white font-semibold cursor-pointer"
                            >
                              Save Evaluation
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'materials' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {editingMatId ? 'Editing Selected Resource' : 'Upload Study Materials, Unit Notes & Question Papers'}
            </span>
            {editingMatId && (
              <button
                type="button"
                onClick={() => {
                  setEditingMatId(null);
                  setMatTitle('');
                  setMatFile('');
                  setMatSum('');
                }}
                className="text-xs font-semibold text-slate-600 dark:text-slate-300 underline cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <form onSubmit={submitMaterial} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              placeholder="Material title"
              value={matTitle}
              onChange={(e) => setMatTitle(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg"
            />
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={12}
                value={matSem}
                disabled={Boolean(editingMatId)}
                onChange={(e) => setMatSem(e.target.value)}
                className="w-16 px-2 py-1.5 text-xs rounded-lg"
              />
              <input
                type="text"
                placeholder="Subject code"
                value={matCode}
                disabled={Boolean(editingMatId)}
                onChange={(e) => setMatCode(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={matCategory}
                onChange={(e) => setMatCategory(e.target.value as 'Material' | 'Notes' | 'Question Paper')}
                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg"
              >
                <option value="Material">Study Material</option>
                <option value="Notes">Unit Notes</option>
                <option value="Question Paper">Question Paper</option>
              </select>
              <select
                value={matType}
                onChange={(e) => setMatType(e.target.value as 'PDF' | 'Notes' | 'PPT' | 'Link')}
                className="w-20 px-2 py-1.5 text-xs rounded-lg"
              >
                <option value="PDF">PDF</option>
                <option value="Notes">Notes</option>
                <option value="PPT">PPT</option>
                <option value="Link">Link</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Unit (e.g. Unit 1 / Nov 2024)"
                value={matUnit}
                onChange={(e) => setMatUnit(e.target.value)}
                className="w-1/2 px-2.5 py-1.5 text-xs rounded-lg"
              />
              <input
                type="text"
                placeholder="File name (e.g. Unit1.pdf)"
                value={matFile}
                onChange={(e) => setMatFile(e.target.value)}
                className="w-1/2 px-2.5 py-1.5 text-xs rounded-lg"
              />
            </div>
            <input
              type="text"
              placeholder="Subject name / topic summary"
              value={matSum}
              onChange={(e) => setMatSum(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg"
            />
            <button type="submit" className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-900 rounded-lg cursor-pointer">
              {editingMatId ? 'Update Material' : 'Upload Material'}
            </button>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(content?.materials ?? []).map((m) => (
              <div key={m.id} className="py-2 flex flex-wrap items-center justify-between gap-2 text-[#172554] dark:text-slate-200">
                <div>
                  <span className="px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 text-[10px] font-bold mr-1.5">
                    {m.category || m.fileType}
                  </span>
                  <strong>{m.title}</strong> ({m.subjectCode} · {m.unitLabel || 'General'})
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-slate-600 dark:text-slate-400">
                    {m.fileType} · {m.fileName}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMatId(m.id);
                      setMatTitle(m.title);
                      setMatCategory(m.category || 'Material');
                      setMatUnit(m.unitLabel || 'General');
                      setMatType((m.fileType as 'PDF' | 'Notes' | 'PPT' | 'Link') || 'PDF');
                      setMatFile(m.fileName);
                      setMatSum(m.summary || '');
                    }}
                    aria-label={`Edit ${m.title}`}
                    className="p-1 text-sky-700 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/60 rounded cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteMaterial(m.id)}
                    aria-label={`Delete ${m.title}`}
                    className="p-1 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 rounded cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'calendar' && (
        <div className="space-y-4">
          <form onSubmit={submitCalendar} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
            <input
              type="text"
              placeholder="Event title"
              value={calTitle}
              onChange={(e) => setCalTitle(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg"
            />
            <input
              type="date"
              value={calDate}
              onChange={(e) => setCalDate(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg"
            />
            <select
              value={calType}
              onChange={(e) => setCalType(e.target.value as 'Academic' | 'Exam' | 'Holiday' | 'Event')}
              className="px-3 py-1.5 text-xs rounded-lg"
            >
              <option value="Academic">Academic</option>
              <option value="Exam">Exam</option>
              <option value="Holiday">Holiday</option>
              <option value="Event">Event</option>
            </select>
            <button type="submit" className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-900 rounded-lg cursor-pointer">
              Add Event
            </button>
            <input
              type="text"
              placeholder="Event description"
              value={calDesc}
              onChange={(e) => setCalDesc(e.target.value)}
              className="sm:col-span-4 px-3 py-1.5 text-xs rounded-lg"
            />
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(content?.calendar ?? []).map((c) => (
              <div key={c.id} className="py-2 flex justify-between text-[#172554] dark:text-slate-200">
                <span>
                  <strong>{c.title}</strong> ({c.eventType})
                </span>
                <span className="font-mono text-slate-600 dark:text-slate-400">{c.eventDate}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'extra' && (
        <div className="space-y-4">
          <form onSubmit={submitExtraInfo} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <input
              type="text"
              placeholder="Category"
              value={extCat}
              onChange={(e) => setExtCat(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg"
            />
            <input
              type="text"
              placeholder="Title"
              value={extTitle}
              onChange={(e) => setExtTitle(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-lg"
            />
            <button type="submit" className="px-4 py-1.5 text-xs font-medium text-white bg-indigo-900 rounded-lg cursor-pointer">
              Publish Info
            </button>
            <textarea
              rows={2}
              placeholder="Details..."
              value={extContent}
              onChange={(e) => setExtContent(e.target.value)}
              className="sm:col-span-3 px-3 py-1.5 text-xs rounded-lg"
            />
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(content?.extraInfo ?? []).map((x) => (
              <div key={x.id} className="py-2 text-[#172554] dark:text-slate-200">
                <strong>{x.title}</strong> · <span className="text-slate-500 dark:text-slate-400">{x.category}</span>
                <p className="text-slate-600 dark:text-slate-400 mt-0.5">{x.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
