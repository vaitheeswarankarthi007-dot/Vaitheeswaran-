import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  BellRing,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Clock,
  Download,
  FileSpreadsheet,
  Home,
  IdCard,
  Inbox,
  LifeBuoy,
  Pencil,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  apiDownload,
  apiFetch,
  deleteStaffMaterialApi,
  downloadCsvRows,
  evaluateStaffSubmissionApi,
  formatRupee,
  getCampusDirectoryApi,
  getStaffAttendanceReportApi,
  getStaffSubmissionsApi,
  triggerStaffFeeRemindersApi,
  updateStaffMaterialApi,
  type AttendanceReportResponse,
  type CampusDirectoryResponse,
  type Session,
} from '../lib/api';
import { todayYmd } from '../lib/collegeRules';
import { CampusInfoHub, TodayScheduleCard } from './CampusInfoHub';
import { ChatbyetHub } from './ChatbyetHub';
import { GlobalSearchModal, type SearchJumpTarget } from './GlobalSearchModal';
import { HelpSupportPanel } from './HelpSupportPanel';
import { PortalShell, type NavItem } from './PortalShell';
import { PortalSettingsPanel, RoleCurvedBanner, useUiLanguage } from './PortalVisuals';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';

interface LocalFacultyPortalProps {
  session: Session;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home & Classes', shortLabel: 'Home', icon: <Home className="w-4 h-4" /> },
  { id: 'students', label: 'Students', icon: <Users className="w-4 h-4" /> },
  { id: 'attendance', label: 'Attendance', icon: <CheckSquare className="w-4 h-4" /> },
  { id: 'performance', label: 'Performance & Logs', shortLabel: 'Perf', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'academics', label: 'Academics', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'campus', label: 'Campus Hub', shortLabel: 'Campus', icon: <Building2 className="w-4 h-4" /> },
  { id: 'chatbyet', label: 'CHATBYET Suite', shortLabel: 'CHATBYET', icon: <IdCard className="w-4 h-4" /> },
  { id: 'templates', label: 'Templates', icon: <FileSpreadsheet className="w-4 h-4" /> },
  { id: 'support', label: 'Help & Support', shortLabel: 'Help', icon: <LifeBuoy className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'security', label: 'Security', icon: <ShieldCheck className="w-4 h-4" /> },
];

export function LocalFacultyPortal({ session, onLogout }: LocalFacultyPortalProps) {
  const { language } = useUiLanguage();
  const [tab, setTab] = useState('home');
  const [home, setHome] = useState<any>(null);
  const [overview, setOverview] = useState<any>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [performanceRows, setPerformanceRows] = useState<any[]>([]);
  const [activityRows, setActivityRows] = useState<any[]>([]);
  const [perfFilter, setPerfFilter] = useState<'all' | 'attention'>('all');
  const [selectedStudent, setSelectedStudent] = useState<any | null>(null);
  const [studentRecord, setStudentRecord] = useState<any | null>(null);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [templatesMeta, setTemplatesMeta] = useState<Record<string, { title: string; fields: string[] }>>({});
  const [selectedTpl, setSelectedTpl] = useState('students');
  const [previewData, setPreviewData] = useState<{ title: string; headers: string[]; rows: string[][] } | null>(null);

  const [showAddStudent, setShowAddStudent] = useState(false);
  const [stName, setStName] = useState('');
  const [stReg, setStReg] = useState('');
  const [stSem, setStSem] = useState('5');
  const [stYear, setStYear] = useState('2025-26');
  const [stMobile, setStMobile] = useState('');

  const [attDate, setAttDate] = useState(todayYmd());
  const [attMap, setAttMap] = useState<Record<number, string>>({});

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState('Academic');
  const [annSection, setAnnSection] = useState('All');

  const [searchOpen, setSearchOpen] = useState(false);
  const [attMode, setAttMode] = useState<'mark' | 'report'>('mark');
  const [attPeriod, setAttPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [attReport, setAttReport] = useState<AttendanceReportResponse | null>(null);

  const [acadSub, setAcadSub] = useState<
    'leaves' | 'exams' | 'timetable' | 'assignments' | 'materials' | 'calendar' | 'announcements'
  >('leaves');
  const [examsList, setExamsList] = useState<any[]>([]);
  const [timetableList, setTimetableList] = useState<any[]>([]);
  const [assignmentsList, setAssignmentsList] = useState<any[]>([]);
  const [materialsList, setMaterialsList] = useState<any[]>([]);
  const [calendarList, setCalendarList] = useState<any[]>([]);

  const [exSem, setExSem] = useState('5');
  const [exType, setExType] = useState<'Internal' | 'Semester'>('Internal');
  const [exDate, setExDate] = useState('');
  const [exCode, setExCode] = useState('CS3501');
  const [exSession, setExSession] = useState('FN 10:00 - 11:30');
  const [exRoom, setExRoom] = useState('Hall A-201');

  const [ttSem, setTtSem] = useState('5');
  const [ttDay, setTtDay] = useState('Monday');
  const [ttPeriod, setTtPeriod] = useState('1');
  const [ttSlot, setTtSlot] = useState('09:00 - 09:50');
  const [ttCode, setTtCode] = useState('CS3501');
  const [ttRoom, setTtRoom] = useState('Room 302');

  const [asSem, setAsSem] = useState('5');
  const [asCode, setAsCode] = useState('CS3501');
  const [asTitle, setAsTitle] = useState('');
  const [asDue, setAsDue] = useState('');
  const [asDesc, setAsDesc] = useState('');
  const [asAttach, setAsAttach] = useState('');
  const [expandedAssignId, setExpandedAssignId] = useState<number | null>(null);
  const [assignSubmissions, setAssignSubmissions] = useState<Array<Record<string, any>>>([]);
  const [evalMarks, setEvalMarks] = useState<Record<number, string>>({});
  const [evalMax, setEvalMax] = useState<Record<number, string>>({});
  const [evalRemarks, setEvalRemarks] = useState<Record<number, string>>({});

  const [matSem, setMatSem] = useState('5');
  const [matCode, setMatCode] = useState('CS3501');
  const [matTitle, setMatTitle] = useState('');
  const [matCat, setMatCat] = useState<'Material' | 'Notes' | 'Question Paper'>('Material');
  const [matUnit, setMatUnit] = useState('Unit 1');
  const [matType, setMatType] = useState<'PDF' | 'Notes' | 'PPT' | 'Link'>('PDF');
  const [matFile, setMatFile] = useState('');
  const [matSummary, setMatSummary] = useState('');
  const [editingMatId, setEditingMatId] = useState<number | null>(null);

  const [calTitle, setCalTitle] = useState('');
  const [calDate, setCalDate] = useState('');
  const [calType, setCalType] = useState<'Academic' | 'Exam' | 'Holiday' | 'Event'>('Academic');
  const [calDesc, setCalDesc] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [directory, setDirectory] = useState<CampusDirectoryResponse | null>(null);
  const [extraInfo, setExtraInfo] = useState<any[]>([]);

  async function loadAll() {
    setError(null);
    try {
      const [h, ov, stList, perf, act, lvList, tpl, exList, ttList, asList, matList, calItems, dir, ext] = await Promise.all([
        apiFetch<any>('/api/staff/home'),
        apiFetch<any>('/api/faculty/overview'),
        apiFetch<any[]>('/api/staff/students'),
        apiFetch<any[]>('/api/faculty/performance'),
        apiFetch<any[]>('/api/faculty/activity'),
        apiFetch<any[]>('/api/staff/leaves'),
        apiFetch<Record<string, { title: string; fields: string[] }>>('/api/staff/templates/meta'),
        apiFetch<any[]>('/api/staff/exams'),
        apiFetch<any[]>('/api/staff/timetable'),
        apiFetch<any[]>('/api/staff/assignments'),
        apiFetch<any[]>('/api/staff/materials'),
        apiFetch<any[]>('/api/calendar'),
        getCampusDirectoryApi().catch(() => null),
        apiFetch<any[]>('/api/extra-info').catch(() => []),
      ]);
      setHome(h);
      setOverview(ov);
      setStudents(stList);
      setPerformanceRows(perf);
      setActivityRows(act);
      setLeaves(lvList);
      setTemplatesMeta(tpl);
      setExamsList(exList);
      setTimetableList(ttList);
      setAssignmentsList(asList);
      setMaterialsList(matList);
      setCalendarList(calItems);
      setDirectory(dir);
      setExtraInfo(ext);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty portal.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.userId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (tab !== 'attendance' || attMode !== 'report') return;
    getStaffAttendanceReportApi(attPeriod, attDate)
      .then(setAttReport)
      .catch(() => {});
  }, [tab, attMode, attPeriod, attDate]);

  useEffect(() => {
    if (students.length === 0) return;
    apiFetch<Record<string, string>>(`/api/staff/attendance?date=${encodeURIComponent(attDate)}`)
      .then((existing) => {
        const next: Record<number, string> = {};
        for (const s of students) {
          next[s.id] = existing[String(s.id)] ?? 'P';
        }
        setAttMap(next);
      })
      .catch(() => {});
  }, [attDate, students]);

  async function openStudentRecord(st: any) {
    setSelectedStudent(st);
    setError(null);
    try {
      const rec = await apiFetch<any>(`/api/staff/students/${st.id}/record`);
      setStudentRecord(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student record.');
    }
  }

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/staff/students', {
        method: 'POST',
        body: JSON.stringify({
          name: stName,
          regNo: stReg,
          semester: Number(stSem),
          academicYear: stYear,
          mobile: stMobile || undefined,
        }),
      });
      setStName('');
      setStReg('');
      setStMobile('');
      setShowAddStudent(false);
      setNotice('Student pre-registered! They can activate their account on the login page.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add student.');
    }
  }

  async function handleSaveAttendance() {
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/staff/attendance', {
        method: 'POST',
        body: JSON.stringify({ date: attDate, statuses: attMap }),
      });
      setNotice(`Attendance saved for ${attDate}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save attendance.');
    }
  }

  const [feeTotal, setFeeTotal] = useState('');
  const [feeDue, setFeeDue] = useState('');
  const [payAmount, setPayAmount] = useState('');
  const [markCode, setMarkCode] = useState('CS3501');
  const [markAssessment, setMarkAssessment] = useState('Internal 2');
  const [markScore, setMarkScore] = useState('');
  const [markMax, setMarkMax] = useState('50');

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/staff/announcements', {
        method: 'POST',
        body: JSON.stringify({
          title: annTitle,
          body: annBody,
          category: annCategory,
          targetSection: annSection,
        }),
      });
      setAnnTitle('');
      setAnnBody('');
      setNotice('Announcement published and students notified.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish announcement.');
    }
  }

  async function handleSendFeeReminders() {
    setError(null);
    setNotice(null);
    try {
      const res = await triggerStaffFeeRemindersApi();
      setNotice(`Sent fee due reminders to ${res.notifiedCount} student(s) with pending fees.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send fee reminders.');
    }
  }

  async function handleReviewLeave(leaveId: number, status: 'approved' | 'rejected') {
    setError(null);
    try {
      await apiFetch(`/api/staff/leaves/${leaveId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note: `Reviewed by ${session.name}` }),
      });
      setNotice(
        status === 'approved'
          ? 'Leave approved, attendance marked as L, and student notified.'
          : 'Leave rejected and student notified.'
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review leave.');
    }
  }

  async function handleAddExam(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/staff/exams', {
        method: 'POST',
        body: JSON.stringify({
          semester: Number(exSem) || 5,
          examType: exType,
          date: exDate,
          subjectCode: exCode,
          sessionSlot: exSession,
          room: exRoom,
        }),
      });
      setNotice('Exam scheduled and students notified.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule exam.');
    }
  }

  async function handleUpsertTimetable(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/staff/timetable', {
        method: 'POST',
        body: JSON.stringify({
          semester: Number(ttSem) || 5,
          dayOfWeek: ttDay,
          periodNumber: Number(ttPeriod) || 1,
          timeSlot: ttSlot,
          subjectCode: ttCode,
          room: ttRoom,
        }),
      });
      setNotice('Timetable slot saved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save timetable slot.');
    }
  }

  async function handleAddAssignment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/staff/assignments', {
        method: 'POST',
        body: JSON.stringify({
          semester: Number(asSem) || 5,
          subjectCode: asCode,
          title: asTitle,
          description: asDesc,
          dueDate: asDue,
          attachmentName: asAttach || undefined,
        }),
      });
      setAsTitle('');
      setAsDesc('');
      setAsAttach('');
      setNotice('Assignment published and students notified.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add assignment.');
    }
  }

  async function toggleSubmissionsDrawer(assignmentId: number) {
    if (expandedAssignId === assignmentId) {
      setExpandedAssignId(null);
      return;
    }
    setExpandedAssignId(assignmentId);
    try {
      const list = await getStaffSubmissionsApi(assignmentId);
      setAssignSubmissions(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load submissions.');
    }
  }

  async function handleEvaluateSubmission(submissionId: number, assignmentId: number) {
    setError(null);
    setNotice(null);
    try {
      const marks = Number(evalMarks[submissionId] ?? 0);
      const maxMarks = Number(evalMax[submissionId] ?? 25) || 25;
      const remarks = evalRemarks[submissionId] ?? '';
      await evaluateStaffSubmissionApi(submissionId, { marks, maxMarks, remarks });
      setNotice('Submission evaluated and student notified.');
      const list = await getStaffSubmissionsApi(assignmentId);
      setAssignSubmissions(list);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to evaluate submission.');
    }
  }

  async function handleSaveMaterial(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      if (editingMatId !== null) {
        await updateStaffMaterialApi(editingMatId, {
          title: matTitle,
          fileType: matType,
          fileName: matFile,
          summary: matSummary,
          category: matCat,
          unitLabel: matUnit,
        });
        setEditingMatId(null);
        setNotice('Study material updated.');
      } else {
        await apiFetch('/api/staff/materials', {
          method: 'POST',
          body: JSON.stringify({
            semester: Number(matSem) || 5,
            subjectCode: matCode,
            title: matTitle,
            fileType: matType,
            fileName: matFile,
            summary: matSummary,
            category: matCat,
            unitLabel: matUnit,
          }),
        });
        setNotice(`${matCat} uploaded and students notified.`);
      }
      setMatTitle('');
      setMatFile('');
      setMatSummary('');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save material.');
    }
  }

  async function handleDeleteMaterial(materialId: number) {
    setError(null);
    setNotice(null);
    try {
      await deleteStaffMaterialApi(materialId);
      setNotice('Study material deleted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete material.');
    }
  }

  async function handleAddCalendar(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/staff/calendar', {
        method: 'POST',
        body: JSON.stringify({
          title: calTitle,
          eventDate: calDate,
          eventType: calType,
          description: calDesc,
        }),
      });
      setCalTitle('');
      setCalDesc('');
      setNotice('Calendar event added.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add calendar event.');
    }
  }

  function handleSearchNavigate(target: SearchJumpTarget) {
    if (target.type === 'student') {
      const matched = students.find(
        (s) => String(s.id) === String(target.studentId) || s.register_number === target.registerNumber
      );
      setTab('students');
      if (matched) {
        void openStudentRecord(matched);
      }
      return;
    }
    setTab(target.tab);
    if (target.tab === 'academics' && target.subTab) {
      const allowed = new Set(['leaves', 'exams', 'timetable', 'assignments', 'materials', 'calendar', 'announcements']);
      if (allowed.has(target.subTab)) {
        setAcadSub(target.subTab as any);
      }
    }
  }

  async function handlePreviewTemplate(key: string) {
    setSelectedTpl(key);
    setError(null);
    try {
      const rep = await apiFetch<{ title: string; headers: string[]; rows: string[][] }>('/api/staff/templates/preview', {
        method: 'POST',
        body: JSON.stringify({ templateKey: key }),
      });
      setPreviewData(rep);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Preview failed.');
    }
  }

  const filteredPerf =
    perfFilter === 'attention' ? performanceRows.filter((p) => p.riskLevel === 'Attention') : performanceRows;

  const avgClassAttendance = useMemo(() => {
    if (performanceRows.length === 0) return 0;
    const sum = performanceRows.reduce((acc, r) => acc + Number(r.attendancePct ?? 0), 0);
    return Math.round(sum / performanceRows.length);
  }, [performanceRows]);

  const pendingLeaves = useMemo(() => leaves.filter((l) => l.status === 'pending'), [leaves]);

  return (
    <PortalShell
      session={{
        name: session.name,
        role: 'faculty',
        subtitle: `${home?.department || 'Department'} · ${home?.college || 'Campus'}`,
      }}
      portalLabel="Faculty Portal"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={(id) => {
        setTab(id);
        setSelectedStudent(null);
      }}
      headerExtra={
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Global Search"
          className="flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span>
        </button>
      }
      quickActions={[
        {
          id: 'fqa-search',
          label: 'Search Students',
          icon: <Search className="w-4 h-4" />,
          onClick: () => setSearchOpen(true),
        },
        {
          id: 'fqa-att',
          label: 'Mark Attendance',
          icon: <CheckSquare className="w-4 h-4" />,
          onClick: () => {
            setTab('attendance');
            setAttMode('mark');
          },
        },
        {
          id: 'fqa-leaves',
          label: 'Staff Leave Box',
          icon: <Inbox className="w-4 h-4" />,
          onClick: () => {
            setTab('academics');
            setAcadSub('leaves');
          },
        },
        {
          id: 'fqa-campus',
          label: 'Campus Hub',
          icon: <Building2 className="w-4 h-4" />,
          onClick: () => setTab('campus'),
        },
      ]}
      onLogout={onLogout}
    >
      {error && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="sb-card p-8 text-sm text-[#5B6B88] dark:text-slate-400">
          Loading faculty workspace...
        </div>
      ) : null}

      {!loading && tab === 'home' && home && (
        <div className="space-y-6">
          <RoleCurvedBanner
            role="faculty"
            greeting={language === 'ta' ? 'வணக்கம் ஆசிரியர்!' : 'Welcome Faculty!'}
            name={session.name}
            subtitle={`${home.department} · Staff ID ${home.staffId} · HOD: ${home.hod}`}
            unreadCount={home.pendingLeaves ?? 0}
            onNotificationClick={() => setTab('academics')}
            rightSlot={
              <button
                type="button"
                onClick={() => {
                  setTab('students');
                  setShowAddStudent(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-white/18 hover:bg-white/28 border border-white/25 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <UserPlus className="w-4 h-4" aria-hidden="true" />
                <span>Add Student</span>
              </button>
            }
          />

          {/* Smart Byte Faculty Hero: My Classes Card + 2x2 Quick Action Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <button
              type="button"
              onClick={() => setTab('academics')}
              className="lg:col-span-5 sb-interactive-card sb-card p-5 text-left flex items-center justify-between gap-4 cursor-pointer bg-gradient-to-br from-[#ECFDF5] via-white to-[#ECFEFF] dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                  My Classes
                </div>
                <div className="font-display text-3xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                  {overview?.sections?.length || 1}
                </div>
                <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-300">
                  This Week · {overview?.subjects?.length ?? 0} Subjects · {home.pendingLeaves ?? 0} Leave Alerts
                </div>
                <div className="pt-1 inline-flex items-center gap-1 text-xs font-bold text-[#059669] dark:text-emerald-400">
                  <span>Review Leaves &amp; Circulars</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </div>
              <div className="w-14 h-14 rounded-2xl bg-role-faculty text-white flex items-center justify-center shrink-0 shadow-md">
                <CalendarDays className="w-7 h-7" aria-hidden="true" />
              </div>
            </button>

            <div className="lg:col-span-7 grid grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setTab('students')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#059669] to-[#0D9488] text-white flex items-center justify-center shrink-0">
                  <Users className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">My Students</div>
                  <div className="font-display text-xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                    {home.studentCount}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('attendance')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#2563EB] text-white flex items-center justify-center shrink-0">
                  <CheckSquare className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Attendance</div>
                  <div className="font-display text-xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                    {avgClassAttendance}%
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('students')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] text-white flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Marks Entry</div>
                  <div className="font-display text-base font-extrabold text-[#172554] dark:text-white truncate">
                    {overview?.subjects?.length ?? 0} Subjects
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('performance')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0">
                  <BarChart3 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Analytics</div>
                  <div className="font-display text-base font-extrabold text-[#172554] dark:text-white truncate">
                    {performanceRows.filter((p) => p.riskLevel === 'Attention').length} Alerts
                  </div>
                </div>
              </button>
            </div>
          </div>

          <TodayScheduleCard
            slots={timetableList}
            title="Department Class Schedule"
            accent="faculty"
            onOpenFullTimetable={() => {
              setTab('academics');
              setAcadSub('timetable');
            }}
          />

          {/* Staff Leave Box & Quick Fee Reminders directly on Home */}
          <section className="sb-card p-5 space-y-3 border border-emerald-200/80 dark:border-emerald-800/60">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Inbox className="w-4 h-4 text-[#059669] dark:text-emerald-400" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                  Staff Leave Box ({pendingLeaves.length} Pending)
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSendFeeReminders}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send Fee Due Reminders</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('academics');
                    setAcadSub('leaves');
                  }}
                  className="text-xs font-bold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  All Requests ({leaves.length})
                </button>
              </div>
            </div>
            {leaves.length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                No leave requests received in Staff Leave Box yet.
              </p>
            ) : (
              <div className="space-y-2">
                {leaves.slice(0, 4).map((lv) => (
                  <div
                    key={lv.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-[#172554] dark:text-slate-100">
                        {lv.student_name} <span className="font-mono text-[#5B6B88]">({lv.register_number})</span>
                      </div>
                      <div className="text-[#5B6B88] dark:text-slate-400 mt-0.5">
                        {lv.from_date} to {lv.to_date} · {lv.reason}
                      </div>
                    </div>
                    {lv.status === 'pending' ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleReviewLeave(lv.id, 'approved')}
                          className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white font-bold cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReviewLeave(lv.id, 'rejected')}
                          className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white font-bold cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`font-bold uppercase ${
                          lv.status === 'approved' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                        }`}
                      >
                        {lv.status}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Recent Activities Timeline */}
          <section className="sb-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Recent Activities</h3>
              <button
                type="button"
                onClick={() => setTab('performance')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {activityRows.length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                Daily attendance submissions, marks updates, and student reviews will appear here.
              </p>
            ) : (
              <div className="space-y-2">
                {activityRows.slice(0, 4).map((act) => (
                  <div
                    key={act.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-[#172554] dark:text-white truncate">
                          {act.action}
                        </div>
                        <div className="text-[#5B6B88] dark:text-slate-400 truncate">
                          {act.detail || act.target_type}
                        </div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5B6B88] dark:text-slate-400 shrink-0">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>{String(act.ts).slice(0, 16)}</span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {overview && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="sb-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Assigned Class Sections</h3>
                {(overview.sections ?? []).length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">No class sections assigned.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.sections.map((sec: any) => (
                      <div key={sec.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                        <div>
                          <div className="font-bold text-[#172554] dark:text-slate-100">
                            {sec.dept_code} · Semester {sec.semester} · Section {sec.name}
                          </div>
                          <div className="text-[#5B6B88] dark:text-slate-400">Advisor: {sec.advisor_name || 'Unassigned'}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="sb-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Department Subjects</h3>
                {(overview.subjects ?? []).length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">No subjects configured.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.subjects.map((sub: any) => (
                      <div key={sub.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                        <div>
                          <span className="font-mono font-bold text-[#172554] dark:text-slate-100">{sub.code}</span> ·{' '}
                          <span className="text-[#5B6B88] dark:text-slate-300">{sub.name}</span>
                        </div>
                        <span className="text-[#5B6B88] dark:text-slate-400 font-mono">
                          Sem {sub.semester} · {sub.credits} Cr
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'campus' && home && (
        <CampusInfoHub
          mode="faculty"
          collegeName={home.college}
          collegeCode={home.collegeCode}
          departmentName={home.department}
          hodName={home.hod}
          directory={directory}
          extraInfo={extraInfo}
          subjects={overview?.subjects ?? []}
        />
      )}

      {!loading && tab === 'students' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#172554] dark:text-white">Students ({students.length})</h2>
            <button
              type="button"
              onClick={() => setShowAddStudent((v) => !v)}
              className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>{showAddStudent ? 'Close Form' : 'Add Student'}</span>
            </button>
          </div>

          {showAddStudent && (
            <form onSubmit={handleAddStudent} className="sb-card p-5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input value={stName} onChange={(e) => setStName(e.target.value)} placeholder="Student Name" className="px-3 py-2 text-xs" />
              <input value={stReg} onChange={(e) => setStReg(e.target.value)} placeholder="Register Number" className="px-3 py-2 text-xs font-mono" />
              <input value={stSem} onChange={(e) => setStSem(e.target.value)} placeholder="Semester (e.g. 5)" className="px-3 py-2 text-xs" />
              <input value={stYear} onChange={(e) => setStYear(e.target.value)} placeholder="Academic Year (2025-26)" className="px-3 py-2 text-xs" />
              <input value={stMobile} onChange={(e) => setStMobile(e.target.value)} placeholder="10-Digit Mobile (optional)" className="px-3 py-2 text-xs font-mono" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                Save Student Record
              </button>
            </form>
          )}

          {selectedStudent && studentRecord && (
            <div className="sb-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-[#172554] dark:text-white">{selectedStudent.name}</h3>
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400 font-mono">
                    {selectedStudent.register_number} · Sem {selectedStudent.semester}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedStudent(null)}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-[#172554] dark:text-slate-200 cursor-pointer"
                >
                  Close
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="font-bold text-[#172554] dark:text-white">Fees (Pending: {formatRupee(studentRecord.fees.pending)})</div>
                  <div className="flex gap-1.5">
                    <input value={feeTotal} onChange={(e) => setFeeTotal(e.target.value)} placeholder="Total Rs" className="w-full px-2 py-1.5 text-xs" />
                    <input value={feeDue} onChange={(e) => setFeeDue(e.target.value)} type="date" className="w-full px-2 py-1.5 text-xs" />
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        setNotice(null);
                        const trimmed = feeTotal.trim();
                        const parsed = Number(trimmed);
                        if (!trimmed || !Number.isInteger(parsed) || parsed < 0) {
                          setError('Enter a valid non-negative integer fee total.');
                          return;
                        }
                        try {
                          await apiFetch(`/api/staff/students/${selectedStudent.id}/fees`, {
                            method: 'POST',
                            body: JSON.stringify({ total: parsed, dueDate: feeDue }),
                          });
                          setNotice('Student fee structure updated.');
                          await openStudentRecord(selectedStudent);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to update student fees.');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#059669] text-white font-bold cursor-pointer"
                    >
                      Set
                    </button>
                  </div>
                  <div className="flex gap-1.5">
                    <input value={payAmount} onChange={(e) => setPayAmount(e.target.value)} placeholder="Payment Rs" className="w-full px-2 py-1.5 text-xs" />
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        setNotice(null);
                        const trimmed = payAmount.trim();
                        const parsed = Number(trimmed);
                        if (!trimmed || !Number.isInteger(parsed) || parsed <= 0) {
                          setError('Enter a valid positive payment amount.');
                          return;
                        }
                        try {
                          await apiFetch(`/api/staff/students/${selectedStudent.id}/payments`, {
                            method: 'POST',
                            body: JSON.stringify({ amount: parsed, note: 'Office Payment' }),
                          });
                          setPayAmount('');
                          setNotice('Payment recorded cleanly.');
                          await openStudentRecord(selectedStudent);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to record payment.');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#16A34A] text-white font-bold cursor-pointer"
                    >
                      Pay
                    </button>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                  <div className="font-bold text-[#172554] dark:text-white">Enter / Update Internal Mark</div>
                  <input value={markCode} onChange={(e) => setMarkCode(e.target.value)} placeholder="Subject Code (e.g. CS3501)" className="w-full px-2 py-1.5 text-xs" />
                  <div className="flex flex-wrap gap-1">
                    {['Internal 1', 'Internal 2', 'Model Exam', 'Semester'].map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setMarkAssessment(tag)}
                        className={`px-2 py-0.5 rounded text-[11px] font-bold cursor-pointer ${
                          markAssessment === tag
                            ? 'bg-role-faculty text-white'
                            : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#5B6B88]'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                  <input value={markAssessment} onChange={(e) => setMarkAssessment(e.target.value)} placeholder="Assessment" className="w-full px-2 py-1.5 text-xs" />
                  <div className="flex gap-1.5">
                    <input value={markScore} onChange={(e) => setMarkScore(e.target.value)} placeholder="Marks" className="w-full px-2 py-1.5 text-xs" />
                    <input value={markMax} onChange={(e) => setMarkMax(e.target.value)} placeholder="Max" className="w-full px-2 py-1.5 text-xs" />
                    <button
                      type="button"
                      onClick={async () => {
                        setError(null);
                        setNotice(null);
                        const scoreStr = markScore.trim();
                        const maxStr = markMax.trim();
                        const parsedScore = Number(scoreStr);
                        const parsedMax = Number(maxStr);
                        if (!markCode.trim() || !markAssessment.trim()) {
                          setError('Enter both subject code and assessment name.');
                          return;
                        }
                        if (!scoreStr || !maxStr || !Number.isInteger(parsedScore) || !Number.isInteger(parsedMax)) {
                          setError('Enter valid whole numbers for marks and max marks.');
                          return;
                        }
                        try {
                          await apiFetch(`/api/staff/students/${selectedStudent.id}/marks`, {
                            method: 'POST',
                            body: JSON.stringify({
                              subjectCode: markCode,
                              assessment: markAssessment,
                              marks: parsedScore,
                              maxMarks: parsedMax,
                            }),
                          });
                          setMarkScore('');
                          setNotice(`Saved ${markCode} (${markAssessment}) marks and notified student.`);
                          await openStudentRecord(selectedStudent);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Unable to save marks.');
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#059669] text-white font-bold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                  {(studentRecord.marks ?? []).length > 0 && (
                    <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1 max-h-28 overflow-y-auto">
                      {studentRecord.marks.map((mk: any, idx: number) => (
                        <div key={mk.id ?? idx} className="flex justify-between text-[11px] text-[#5B6B88] dark:text-slate-300">
                          <span>{mk.code} · {mk.assessment}</span>
                          <span className="font-mono font-bold">{mk.marks}/{mk.max_marks ?? mk.maxMarks}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1">
                  <div className="font-bold text-[#172554] dark:text-white">Attendance</div>
                  <div className="text-[#5B6B88] dark:text-slate-300 font-mono">
                    {Number(studentRecord.attendance.pct).toFixed(1)}% ({studentRecord.attendance.present}/{studentRecord.attendance.total})
                  </div>
                  <div className="font-bold text-[#172554] dark:text-white mt-2">Arrears ({studentRecord.arrears.length})</div>
                  {studentRecord.arrears.map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between text-[#5B6B88] dark:text-slate-300">
                      <span>{a.code} ({a.status})</span>
                      {a.status === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            setError(null);
                            setNotice(null);
                            try {
                              await apiFetch(`/api/staff/arrears/${a.id}`, {
                                method: 'PATCH',
                                body: JSON.stringify({ status: 'cleared' }),
                              });
                              setNotice(`Cleared arrear ${a.code}.`);
                              await openStudentRecord(selectedStudent);
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'Unable to update arrear status.');
                            }
                          }}
                          className="text-[#16A34A] font-bold cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {students.map((st) => (
              <div key={st.id} className="sb-card p-4 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-[#172554] dark:text-white">{st.name}</div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400 font-mono">
                    {st.register_number} · Sem {st.semester} · {st.user_id ? 'Activated' : 'Pending Activation'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => openStudentRecord(st)}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 text-xs font-bold text-[#059669] dark:text-emerald-300 cursor-pointer"
                >
                  Manage
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'attendance' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={() => setAttMode('mark')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  attMode === 'mark'
                    ? 'bg-role-faculty text-white'
                    : 'text-[#5B6B88] dark:text-slate-300'
                }`}
              >
                Mark Daily Attendance
              </button>
              <button
                type="button"
                onClick={() => setAttMode('report')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  attMode === 'report'
                    ? 'bg-role-faculty text-white'
                    : 'text-[#5B6B88] dark:text-slate-300'
                }`}
              >
                Attendance Reports (Daily / Weekly / Monthly)
              </button>
            </div>
          </div>

          {attMode === 'mark' ? (
            <div className="sb-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <label htmlFor="att-date" className="text-xs font-bold text-[#5B6B88] dark:text-slate-300">
                    Date
                  </label>
                  <input id="att-date" type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="px-3 py-2 text-xs" />
                </div>
                <button type="button" onClick={handleSaveAttendance} className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                  Save Attendance
                </button>
              </div>
              <div className="space-y-2">
                {students.map((st) => (
                  <div key={st.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[#172554] dark:text-white">{st.name}</span>{' '}
                      <span className="font-mono text-[#5B6B88] dark:text-slate-400">({st.register_number})</span>
                    </div>
                    <div className="flex gap-1.5">
                      {['P', 'A', 'L', 'OD', 'HD'].map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setAttMap((m) => ({ ...m, [st.id]: code }))}
                          className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                            (attMap[st.id] ?? 'P') === code
                              ? 'bg-role-faculty text-white'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200'
                          }`}
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="sb-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {(['daily', 'weekly', 'monthly'] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setAttPeriod(p)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        attPeriod === p
                          ? 'bg-role-faculty text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-[#172554] dark:text-slate-200'
                      }`}
                    >
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </button>
                  ))}
                  <input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} className="px-2.5 py-1.5 text-xs" />
                </div>
                {attReport && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsvRows(`attendance-report-${attPeriod}-${attDate}.csv`, [
                        ['Register No', 'Name', 'Semester', 'Present', 'Absent', 'Leave', 'OD', 'Total Days', 'Attendance %', 'Latest'],
                        ...attReport.students.map((s) => [
                          s.registerNumber,
                          s.name,
                          String(s.semester),
                          String(s.present),
                          String(s.absent),
                          String(s.leave),
                          String(s.od),
                          String(s.totalDays),
                          `${s.pct}%`,
                          s.latestStatus,
                        ]),
                      ])
                    }
                    className="px-3.5 py-1.5 rounded-xl bg-role-faculty text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>

              {attReport && (
                <>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">
                    Range: <span className="font-mono font-bold">{attReport.fromDate}</span> to{' '}
                    <span className="font-mono font-bold">{attReport.toDate}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
                    <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40">
                      <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Avg %</div>
                      <div className="text-lg font-extrabold font-mono text-[#059669] dark:text-emerald-400">
                        {attReport.summary.avgPct}%
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Present</div>
                      <div className="text-lg font-extrabold font-mono text-[#172554] dark:text-white">
                        {attReport.summary.totalPresent}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Absent</div>
                      <div className="text-lg font-extrabold font-mono text-[#DC2626]">
                        {attReport.summary.totalAbsent}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Leave</div>
                      <div className="text-lg font-extrabold font-mono text-amber-600">
                        {attReport.summary.totalLeave}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                      <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">OD</div>
                      <div className="text-lg font-extrabold font-mono text-[#0284C7]">
                        {attReport.summary.totalOd}
                      </div>
                    </div>
                  </div>
                  <div className="overflow-x-auto">
                    <table>
                      <thead>
                        <tr>
                          <th className="text-left p-2">Student</th>
                          <th className="text-right p-2">P</th>
                          <th className="text-right p-2">A</th>
                          <th className="text-right p-2">L</th>
                          <th className="text-right p-2">OD</th>
                          <th className="text-right p-2">%</th>
                          <th className="text-right p-2">Latest</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attReport.students.map((st) => (
                          <tr key={st.id ?? st.registerNumber} className="text-xs">
                            <td className="p-2 text-[#172554] dark:text-white">
                              <span className="font-semibold">{st.name}</span>{' '}
                              <span className="font-mono text-[#5B6B88]">({st.registerNumber})</span>
                            </td>
                            <td className="p-2 text-right font-mono">{st.present}</td>
                            <td className="p-2 text-right font-mono">{st.absent}</td>
                            <td className="p-2 text-right font-mono">{st.leave}</td>
                            <td className="p-2 text-right font-mono">{st.od}</td>
                            <td className="p-2 text-right font-mono font-bold">{st.pct}%</td>
                            <td className="p-2 text-right font-mono font-bold">{st.latestStatus}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'performance' && (
        <div className="space-y-6">
          <section className="sb-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-[#172554] dark:text-white">Student Performance Analytics</h2>
                <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                  Track attendance thresholds, marks averages, pending arrears, and fee status.
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => setPerfFilter('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    perfFilter === 'all'
                      ? 'bg-white dark:bg-slate-900 text-[#172554] dark:text-white shadow-sm'
                      : 'text-[#5B6B88] dark:text-slate-300'
                  }`}
                >
                  All ({performanceRows.length})
                </button>
                <button
                  type="button"
                  onClick={() => setPerfFilter('attention')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    perfFilter === 'attention'
                      ? 'bg-white dark:bg-slate-900 text-[#DC2626] shadow-sm'
                      : 'text-[#5B6B88] dark:text-slate-300'
                  }`}
                >
                  Needs Attention ({performanceRows.filter((p) => p.riskLevel === 'Attention').length})
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th className="text-left p-2">Student</th>
                    <th className="text-right p-2">Sem</th>
                    <th className="text-right p-2">Attendance</th>
                    <th className="text-right p-2">Marks Avg</th>
                    <th className="text-right p-2">Arrears</th>
                    <th className="text-right p-2">Pending Fee</th>
                    <th className="text-right p-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPerf.map((p) => (
                    <tr key={p.id} className="text-xs">
                      <td className="p-2.5 text-[#172554] dark:text-slate-100">
                        <span className="font-semibold">{p.name}</span>{' '}
                        <span className="font-mono text-[#5B6B88] dark:text-slate-400">({p.registerNumber})</span>
                      </td>
                      <td className="p-2.5 text-right font-mono tabular-nums">{p.semester}</td>
                      <td className="p-2.5 text-right font-mono font-bold tabular-nums">{p.attendancePct}%</td>
                      <td className="p-2.5 text-right font-mono tabular-nums">{p.marksAvgPct}%</td>
                      <td className="p-2.5 text-right font-mono tabular-nums">{p.pendingArrears}</td>
                      <td className="p-2.5 text-right font-mono tabular-nums">{formatRupee(p.pendingFees)}</td>
                      <td className="p-2.5 text-right font-bold">
                        <span className={p.riskLevel === 'Attention' ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
                          {p.riskLevel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sb-card p-5 space-y-3">
            <h3 className="text-base font-bold text-[#172554] dark:text-white">Faculty Activity History</h3>
            {activityRows.length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">No logged actions yet.</p>
            ) : (
              <div className="space-y-2">
                {activityRows.map((act) => (
                  <div key={act.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs">
                    <div className="text-[#172554] dark:text-slate-100">
                      <span className="font-bold font-mono">{act.action}</span> · {act.detail || act.target_type}
                    </div>
                    <span className="font-mono text-[#5B6B88] dark:text-slate-400 shrink-0">{act.ts}</span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {!loading && tab === 'academics' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
            {(
              [
                ['leaves', `Staff Leave Box (${pendingLeaves.length})`],
                ['exams', 'Exams & Fees'],
                ['timetable', 'Timetable'],
                ['assignments', 'Assignments & Eval'],
                ['materials', 'Materials & Papers'],
                ['calendar', 'College Calendar'],
                ['announcements', 'Class Announcements'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setAcadSub(id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                  acadSub === id
                    ? 'bg-role-faculty text-white shadow-sm'
                    : 'text-[#5B6B88] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {acadSub === 'leaves' && (
            <div className="sb-card p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                  Staff Leave Box ({leaves.length})
                </h3>
                <span className="text-[11px] text-[#5B6B88] dark:text-slate-400">
                  Approving automatically marks attendance as Leave (L) &amp; notifies student.
                </span>
              </div>
              {leaves.length === 0 ? (
                <p className="text-xs text-[#5B6B88] dark:text-slate-400">No student leave requests yet.</p>
              ) : (
                leaves.map((lv) => (
                  <div key={lv.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="font-bold text-[#172554] dark:text-slate-100">
                        {lv.student_name} ({lv.register_number})
                      </div>
                      <div className="text-[#5B6B88] dark:text-slate-400">
                        {lv.from_date} - {lv.to_date}: {lv.reason}
                      </div>
                    </div>
                    {lv.status === 'pending' ? (
                      <div className="flex gap-1.5">
                        <button type="button" onClick={() => handleReviewLeave(lv.id, 'approved')} className="px-3 py-1.5 rounded-lg bg-[#16A34A] text-white font-bold cursor-pointer">
                          Approve
                        </button>
                        <button type="button" onClick={() => handleReviewLeave(lv.id, 'rejected')} className="px-3 py-1.5 rounded-lg bg-[#DC2626] text-white font-bold cursor-pointer">
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="font-bold uppercase text-[#059669] dark:text-emerald-400">{lv.status}</span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {acadSub === 'exams' && (
            <div className="sb-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Schedule Exam &amp; Fee Alerts</h3>
                <button
                  type="button"
                  onClick={handleSendFeeReminders}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Notify Pending Fees</span>
                </button>
              </div>
              <form onSubmit={handleAddExam} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5 items-end">
                <input type="number" min={1} max={8} value={exSem} onChange={(e) => setExSem(e.target.value)} placeholder="Sem" className="px-2.5 py-1.5 text-xs" />
                <select value={exType} onChange={(e) => setExType(e.target.value as any)} className="px-2.5 py-1.5 text-xs">
                  <option value="Internal">Internal</option>
                  <option value="Semester">Semester</option>
                </select>
                <input type="date" value={exDate} onChange={(e) => setExDate(e.target.value)} required className="px-2.5 py-1.5 text-xs" />
                <input value={exCode} onChange={(e) => setExCode(e.target.value)} placeholder="Subject Code" required className="px-2.5 py-1.5 text-xs" />
                <input value={exSession} onChange={(e) => setExSession(e.target.value)} placeholder="Session / Time" className="px-2.5 py-1.5 text-xs" />
                <div className="flex gap-1.5">
                  <input value={exRoom} onChange={(e) => setExRoom(e.target.value)} placeholder="Room" className="w-full px-2.5 py-1.5 text-xs" />
                  <button type="submit" className="px-3 py-1.5 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                    Add
                  </button>
                </div>
              </form>
              <div className="space-y-2">
                {examsList.map((ex) => (
                  <div key={ex.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap justify-between text-xs gap-2">
                    <span className="font-bold text-[#172554] dark:text-white">
                      Sem {ex.semester} · {ex.exam_type} · {ex.code} {ex.name}
                    </span>
                    <span className="font-mono text-[#5B6B88] dark:text-slate-300">
                      {ex.date} · {ex.session} · {ex.room}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {acadSub === 'timetable' && (
            <div className="sb-card p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Manage Class Timetable</h3>
              <form onSubmit={handleUpsertTimetable} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
                <input type="number" min={1} max={8} value={ttSem} onChange={(e) => setTtSem(e.target.value)} placeholder="Sem" className="px-2.5 py-1.5 text-xs" />
                <select value={ttDay} onChange={(e) => setTtDay(e.target.value)} className="px-2.5 py-1.5 text-xs">
                  {['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
                <input type="number" min={1} max={10} value={ttPeriod} onChange={(e) => setTtPeriod(e.target.value)} placeholder="Period #" className="px-2.5 py-1.5 text-xs" />
                <input value={ttSlot} onChange={(e) => setTtSlot(e.target.value)} placeholder="Time Slot" className="px-2.5 py-1.5 text-xs" />
                <input value={ttCode} onChange={(e) => setTtCode(e.target.value)} placeholder="Subject Code" required className="px-2.5 py-1.5 text-xs" />
                <div className="flex gap-1.5">
                  <input value={ttRoom} onChange={(e) => setTtRoom(e.target.value)} placeholder="Room" className="w-full px-2.5 py-1.5 text-xs" />
                  <button type="submit" className="px-3 py-1.5 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                    Set
                  </button>
                </div>
              </form>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {timetableList.map((t) => (
                  <div key={t.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex justify-between text-xs">
                    <span className="font-semibold text-[#172554] dark:text-white">
                      {t.day_of_week} P{t.period_number} ({t.time_slot}) · Sem {t.semester}
                    </span>
                    <span className="font-mono text-[#5B6B88] dark:text-slate-300">
                      {t.subject_code} · {t.room}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {acadSub === 'assignments' && (
            <div className="sb-card p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Publish &amp; Evaluate Assignments</h3>
              <form onSubmit={handleAddAssignment} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input value={asTitle} onChange={(e) => setAsTitle(e.target.value)} placeholder="Assignment Title" required className="px-3 py-2 text-xs" />
                <div className="flex gap-2">
                  <input type="number" min={1} max={8} value={asSem} onChange={(e) => setAsSem(e.target.value)} placeholder="Sem" className="w-20 px-2.5 py-2 text-xs" />
                  <input value={asCode} onChange={(e) => setAsCode(e.target.value)} placeholder="Subject Code" required className="flex-1 px-2.5 py-2 text-xs" />
                </div>
                <input type="date" value={asDue} onChange={(e) => setAsDue(e.target.value)} required className="px-3 py-2 text-xs" />
                <input value={asDesc} onChange={(e) => setAsDesc(e.target.value)} placeholder="Instructions..." className="sm:col-span-2 px-3 py-2 text-xs" />
                <div className="flex gap-2">
                  <input value={asAttach} onChange={(e) => setAsAttach(e.target.value)} placeholder="Attachment (optional)" className="flex-1 px-2.5 py-2 text-xs" />
                  <button type="submit" className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                    Publish
                  </button>
                </div>
              </form>
              <div className="space-y-3">
                {assignmentsList.map((a) => (
                  <div key={a.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-[#172554] dark:text-white">{a.title}</span>{' '}
                        <span className="font-mono text-[#5B6B88]">({a.subject_code} · Due {a.due_date})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSubmissionsDrawer(a.id)}
                        className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 font-bold text-[#059669] dark:text-emerald-300 cursor-pointer"
                      >
                        {expandedAssignId === a.id
                          ? 'Hide Submissions'
                          : `Submissions (${a.submission_count ?? 0})`}
                      </button>
                    </div>
                    {expandedAssignId === a.id && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-2">
                        {assignSubmissions.length === 0 ? (
                          <p className="text-[#5B6B88] dark:text-slate-400">No student submissions yet.</p>
                        ) : (
                          assignSubmissions.map((sub: any) => (
                            <div key={sub.id} className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                              <div className="flex flex-wrap justify-between gap-2">
                                <span className="font-bold text-[#172554] dark:text-white">
                                  {sub.student_name} ({sub.register_number})
                                </span>
                                <span className="font-mono text-[#0284C7] dark:text-sky-400">
                                  File: {sub.file_name} · {sub.status}
                                  {sub.marks != null ? ` (${sub.marks}/${sub.max_marks ?? 25})` : ''}
                                </span>
                              </div>
                              <div className="flex flex-wrap gap-2 items-center">
                                <input
                                  type="number"
                                  placeholder="Marks"
                                  value={evalMarks[sub.id] ?? (sub.marks != null ? String(sub.marks) : '')}
                                  onChange={(e) => setEvalMarks((p) => ({ ...p, [sub.id]: e.target.value }))}
                                  className="w-20 px-2 py-1 text-xs"
                                />
                                <input
                                  type="number"
                                  placeholder="Max (25)"
                                  value={evalMax[sub.id] ?? (sub.max_marks != null ? String(sub.max_marks) : '25')}
                                  onChange={(e) => setEvalMax((p) => ({ ...p, [sub.id]: e.target.value }))}
                                  className="w-20 px-2 py-1 text-xs"
                                />
                                <input
                                  type="text"
                                  placeholder="Feedback remarks..."
                                  value={evalRemarks[sub.id] ?? sub.remarks ?? ''}
                                  onChange={(e) => setEvalRemarks((p) => ({ ...p, [sub.id]: e.target.value }))}
                                  className="flex-1 min-w-[160px] px-2 py-1 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleEvaluateSubmission(sub.id, a.id)}
                                  className="px-3 py-1 rounded-lg bg-role-faculty text-white font-bold cursor-pointer"
                                >
                                  Save Grade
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

          {acadSub === 'materials' && (
            <div className="sb-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                  {editingMatId !== null ? 'Edit Study Material' : 'Upload PDF Materials, Unit Notes & Question Papers'}
                </h3>
                {editingMatId !== null && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingMatId(null);
                      setMatTitle('');
                      setMatFile('');
                      setMatSummary('');
                    }}
                    className="text-xs font-bold text-[#5B6B88] underline cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
              <form onSubmit={handleSaveMaterial} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input value={matTitle} onChange={(e) => setMatTitle(e.target.value)} placeholder="Title" required className="px-3 py-2 text-xs" />
                <div className="flex gap-2">
                  <input type="number" min={1} max={8} value={matSem} onChange={(e) => setMatSem(e.target.value)} placeholder="Sem" disabled={editingMatId !== null} className="w-16 px-2 py-2 text-xs" />
                  <input value={matCode} onChange={(e) => setMatCode(e.target.value)} placeholder="Subject Code" disabled={editingMatId !== null} required className="flex-1 px-2.5 py-2 text-xs" />
                </div>
                <div className="flex gap-2">
                  <select value={matCat} onChange={(e) => setMatCat(e.target.value as any)} className="flex-1 px-2.5 py-2 text-xs">
                    <option value="Material">Study Material</option>
                    <option value="Notes">Unit Notes</option>
                    <option value="Question Paper">Question Paper</option>
                  </select>
                  <select value={matType} onChange={(e) => setMatType(e.target.value as any)} className="w-24 px-2 py-2 text-xs">
                    <option value="PDF">PDF</option>
                    <option value="Notes">Notes</option>
                    <option value="PPT">PPT</option>
                    <option value="Link">Link</option>
                  </select>
                </div>
                <input value={matUnit} onChange={(e) => setMatUnit(e.target.value)} placeholder="Unit Label (e.g. Unit 1 / Nov 2024)" className="px-3 py-2 text-xs" />
                <input value={matFile} onChange={(e) => setMatFile(e.target.value)} placeholder="File name (e.g. CS3501_Unit1.pdf)" required className="px-3 py-2 text-xs" />
                <button type="submit" className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                  {editingMatId !== null ? 'Update Material' : 'Upload & Notify'}
                </button>
                <input value={matSummary} onChange={(e) => setMatSummary(e.target.value)} placeholder="Notes / Topic summary..." className="sm:col-span-3 px-3 py-2 text-xs" />
              </form>
              <div className="space-y-2">
                {materialsList.map((m) => (
                  <div key={m.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-900/50 text-[10px] font-bold text-[#059669] dark:text-emerald-300 mr-2">
                        {m.category || m.file_type}
                      </span>
                      <span className="font-bold text-[#172554] dark:text-white">{m.title}</span>{' '}
                      <span className="font-mono text-[#5B6B88]">
                        ({m.subject_code} · {m.unit_label || 'General'} · {m.file_name})
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMatId(m.id);
                          setMatTitle(m.title);
                          setMatCat((m.category as any) || 'Material');
                          setMatUnit(m.unit_label || 'General');
                          setMatType((m.file_type as any) || 'PDF');
                          setMatFile(m.file_name);
                          setMatSummary(m.content_summary || '');
                        }}
                        aria-label={`Edit ${m.title}`}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#0284C7] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteMaterial(m.id)}
                        aria-label={`Delete ${m.title}`}
                        className="p-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {acadSub === 'calendar' && (
            <div className="sb-card p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Academic Calendar Events</h3>
              <form onSubmit={handleAddCalendar} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                <input value={calTitle} onChange={(e) => setCalTitle(e.target.value)} placeholder="Event / Holiday Title" required className="px-3 py-2 text-xs" />
                <input type="date" value={calDate} onChange={(e) => setCalDate(e.target.value)} required className="px-3 py-2 text-xs" />
                <select value={calType} onChange={(e) => setCalType(e.target.value as any)} className="px-3 py-2 text-xs">
                  <option value="Academic">Academic / Working Day</option>
                  <option value="Holiday">Holiday</option>
                  <option value="Exam">Exam</option>
                  <option value="Event">College Event</option>
                </select>
                <button type="submit" className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                  Add Event
                </button>
                <input value={calDesc} onChange={(e) => setCalDesc(e.target.value)} placeholder="Details..." className="sm:col-span-4 px-3 py-2 text-xs" />
              </form>
              <div className="space-y-2">
                {calendarList.map((c) => (
                  <div key={c.id} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex justify-between text-xs">
                    <span className="font-semibold text-[#172554] dark:text-white">
                      {c.title} ({c.event_type})
                    </span>
                    <span className="font-mono text-[#5B6B88]">{c.event_date}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {acadSub === 'announcements' && (
            <form onSubmit={handlePublishAnnouncement} className="sb-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Publish Class / Department Announcement</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select value={annCategory} onChange={(e) => setAnnCategory(e.target.value)} className="px-3 py-2 text-xs">
                  <option value="Academic">Academic Update</option>
                  <option value="Department">Department Notice</option>
                  <option value="Examination">Examination Update</option>
                  <option value="Event">Event Circular</option>
                </select>
                <input
                  value={annSection}
                  onChange={(e) => setAnnSection(e.target.value)}
                  placeholder="Target Class / Section (e.g. Sem 5 - Sec A or All)"
                  className="px-3 py-2 text-xs"
                />
              </div>
              <input value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} placeholder="Announcement Title" required className="w-full px-3 py-2 text-xs" />
              <textarea value={annBody} onChange={(e) => setAnnBody(e.target.value)} rows={3} placeholder="Message for students..." required className="w-full px-3 py-2 text-xs" />
              <button type="submit" className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold cursor-pointer">
                Publish &amp; Notify Students
              </button>
            </form>
          )}
        </div>
      )}

      {!loading && tab === 'templates' && (
        <div className="sb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <select
              value={selectedTpl}
              onChange={(e) => handlePreviewTemplate(e.target.value)}
              className="px-3 py-2 text-xs"
            >
              {Object.entries(templatesMeta).map(([k, meta]) => (
                <option key={k} value={k}>
                  {meta.title}
                </option>
              ))}
            </select>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handlePreviewTemplate(selectedTpl)}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#172554] dark:text-white cursor-pointer"
              >
                Preview
              </button>
              {(['xlsx', 'docx', 'pdf', 'csv'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={async () => {
                    setError(null);
                    try {
                      await apiDownload(
                        '/api/staff/templates/export',
                        { templateKey: selectedTpl, format: fmt },
                        `${selectedTpl}.${fmt}`
                      );
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'Unable to export report.');
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold flex items-center gap-1 cursor-pointer uppercase"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{fmt}</span>
                </button>
              ))}
            </div>
          </div>

          {previewData && (
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    {previewData.headers.map((h) => (
                      <th key={h} className="text-left p-2">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewData.rows.map((row, idx) => (
                    <tr key={idx}>
                      {row.map((cell, ci) => (
                        <td key={ci} className="p-2 text-xs text-[#172554] dark:text-slate-200">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'chatbyet' && (
        <ChatbyetHub session={session} onDataMutated={loadAll} />
      )}

      {!loading && tab === 'support' && <HelpSupportPanel mode="local" role="faculty" />}

      {!loading && tab === 'settings' && (
        <PortalSettingsPanel
          name={session.name}
          subtitle={`${home?.department || 'Department'} · ${home?.college || 'Campus'}`}
          roleLabel="Faculty"
          onOpenSecurity={() => setTab('security')}
          onLogout={onLogout}
        />
      )}

      {!loading && tab === 'security' && (
        <SecuritySettingsPanel role="faculty" userName={session.name} onLogout={onLogout} />
      )}

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        role="faculty"
        mode="local"
        onNavigate={handleSearchNavigate}
      />
    </PortalShell>
  );
}
