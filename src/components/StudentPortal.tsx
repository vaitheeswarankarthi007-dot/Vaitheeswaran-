import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Bell,
  BookOpen,
  Building2,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  Download,
  FileText,
  GraduationCap,
  HardDriveDownload,
  Home,
  LifeBuoy,
  MapPin,
  Phone,
  Search,
  Send,
  Settings,
  User,
  UserCheck,
  Wallet,
} from 'lucide-react';
import { downloadCsvRows } from '../lib/api';
import {
  downloadMaterialOffline,
  isItemDownloaded,
  listOfflineDownloads,
  subscribeOfflineDownloads,
} from '../lib/downloadManager';
import { formatRupee } from '../lib/exportClient';
import {
  getStudentFullRecord,
  listClassmatesNames,
  loadDepartmentContentForScope,
  loadNotificationsForStudent,
  submitStudentAssignment,
  submitStudentLeave,
  type AppUserProfile,
  type StudentRecord,
} from '../lib/firestoreStore';
import { DownloadManagerPanel } from './DownloadManagerPanel';
import { CampusInfoHub, TodayScheduleCard } from './CampusInfoHub';
import { GlobalSearchModal, type SearchJumpTarget } from './GlobalSearchModal';
import { HelpSupportPanel } from './HelpSupportPanel';
import { PortalShell, type NavItem } from './PortalShell';
import { SettingsView } from './SettingsView';
import { CampusBannerIllustration } from './BrandVisuals';
import {
  AttendanceDonutRing,
  FeeParticularsCard,
  MonthlyAttendanceBarChart,
  NotificationsPanel,
  PrintButton,
  RoleCurvedBanner,
  useUiLanguage,
  type UnifiedNotificationItem,
} from './PortalVisuals';

interface StudentPortalProps {
  profile: AppUserProfile;
  student: StudentRecord;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
  { id: 'fees', label: 'Attendance & Fees', shortLabel: 'Attend', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'notifications', label: 'Notifications', shortLabel: 'Alerts', icon: <Bell className="w-4 h-4" /> },
  { id: 'exams', label: 'Examinations', shortLabel: 'Exams', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'campus', label: 'Campus Hub', shortLabel: 'Campus', icon: <Building2 className="w-4 h-4" /> },
  { id: 'downloads', label: 'Downloads', shortLabel: 'Files', icon: <HardDriveDownload className="w-4 h-4" /> },
  { id: 'support', label: 'Help & Support', shortLabel: 'Help', icon: <LifeBuoy className="w-4 h-4" /> },
  { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function StudentPortal({ profile, student, onLogout }: StudentPortalProps) {
  const { language } = useUiLanguage();
  const [tab, setTab] = useState('home');
  const [subTabFees, setSubTabFees] = useState<'attendance' | 'fees' | 'leaves'>('attendance');
  const [subTabExams, setSubTabExams] = useState<
    | 'arrears'
    | 'timetable'
    | 'marks'
    | 'class_timetable'
    | 'assignments'
    | 'materials'
    | 'calendar'
    | 'certificates'
    | 'extra'
  >('marks');

  const [record, setRecord] = useState<Awaited<ReturnType<typeof getStudentFullRecord>> | null>(null);
  const [classmates, setClassmates] = useState<string[]>([]);
  const [deptContent, setDeptContent] = useState<Awaited<ReturnType<typeof loadDepartmentContentForScope>> | null>(
    null
  );
  const [firestoreNotifs, setFirestoreNotifs] = useState<Awaited<ReturnType<typeof loadNotificationsForStudent>>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveMsg, setLeaveMsg] = useState<string | null>(null);
  const [leaveErr, setLeaveErr] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [noticeScopeFilter, setNoticeScopeFilter] = useState<'all' | 'college' | 'department' | 'exams' | 'fees'>('all');
  const [examSemFilter, setExamSemFilter] = useState<string>('all');
  const [marksSemFilter, setMarksSemFilter] = useState<string>('all');
  const [materialCatFilter, setMaterialCatFilter] = useState<'all' | 'Material' | 'Notes' | 'Question Paper'>('all');

  const [assignSubmitFiles, setAssignSubmitFiles] = useState<Record<string, string>>({});
  const [assignSubmitNotes, setAssignSubmitNotes] = useState<Record<string, string>>({});
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

  const [downloadedIds, setDownloadedIds] = useState<Set<string>>(
    () => new Set(listOfflineDownloads().map((d) => d.id))
  );
  const [dlTitle, setDlTitle] = useState<string | null>(null);
  const [dlProgress, setDlProgress] = useState<number | null>(null);

  async function loadAll() {
    setLoadError(null);
    try {
      const [rec, mates, content, fNotifs] = await Promise.all([
        getStudentFullRecord(student.registerNumber, student.collegeKey),
        listClassmatesNames(student),
        loadDepartmentContentForScope({
          createdBy: student.createdBy,
          departmentLower: student.departmentLower,
          collegeKey: student.collegeKey,
          studentId: student.registerNumber,
        }),
        loadNotificationsForStudent(student, profile.uid),
      ]);
      setRecord(rec);
      setClassmates(mates);
      setDeptContent(content);
      setFirestoreNotifs(fNotifs);
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load student workspace.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [student.registerNumber]);

  useEffect(() => {
    return subscribeOfflineDownloads(() => {
      setDownloadedIds(new Set(listOfflineDownloads().map((d) => d.id)));
    });
  }, []);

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

  async function handleSubmitLeave(e: React.FormEvent) {
    e.preventDefault();
    setLeaveMsg(null);
    setLeaveErr(null);
    try {
      await submitStudentLeave(student, profile.uid, {
        fromDate,
        toDate,
        reason: leaveReason,
      });
      const today = new Date().toISOString().slice(0, 10);
      setFromDate(today);
      setToDate(today);
      setLeaveReason('');
      setLeaveMsg('Leave sent to Staff Leave Box for approval.');
      await loadAll();
    } catch (err: unknown) {
      setLeaveErr(err instanceof Error ? err.message : 'Unable to submit leave.');
    }
  }

  async function handleSubmitAssignment(assignmentId: string) {
    setAssignMsg(null);
    setLoadError(null);
    const fileName = (assignSubmitFiles[assignmentId] || '').trim() || `${student.registerNumber}_Submission.pdf`;
    const submissionText = (assignSubmitNotes[assignmentId] || '').trim();
    try {
      await submitStudentAssignment(student, profile.uid, assignmentId, { fileName, submissionText });
      setAssignMsg(`Submitted "${fileName}" for faculty evaluation.`);
      await loadAll();
    } catch (err: unknown) {
      setLoadError(err instanceof Error ? err.message : 'Unable to submit assignment.');
    }
  }

  async function handleDownloadOffline(m: any) {
    const key = `cloud-mat-${m.id}`;
    setDlTitle(m.title);
    setDlProgress(10);
    await downloadMaterialOffline(
      {
        id: key,
        subjectCode: m.subjectCode,
        subjectName: m.subjectName,
        semester: m.semester,
        title: m.title,
        category: m.category,
        unitLabel: m.unitLabel,
        fileType: m.fileType,
        fileName: m.fileName,
        summary: m.summary,
      },
      (pct) => setDlProgress(pct)
    );
    setTimeout(() => {
      setDlTitle(null);
      setDlProgress(null);
    }, 500);
  }

  function handleSearchNavigate(target: SearchJumpTarget) {
    if (target.type === 'tab') {
      setTab(target.tab);
      if (target.tab === 'exams' && target.subTab) {
        const mapped =
          target.subTab === 'exams'
            ? 'timetable'
            : target.subTab === 'timetable'
              ? 'class_timetable'
              : target.subTab;
        setSubTabExams(mapped as any);
      }
    }
  }

  const attendance = record?.attendance;
  const fees = record?.fees;
  const arrears = record?.arrears ?? [];
  const marks = record?.marks ?? [];
  const certificates = record?.certificates ?? [];
  const leaves = record?.leaves ?? [];
  const exams = deptContent?.exams ?? [];
  const timetable = deptContent?.timetable ?? [];
  const assignments = deptContent?.assignments ?? [];
  const materials = deptContent?.materials ?? [];
  const announcements = deptContent?.announcements ?? [];
  const calendar = deptContent?.calendar ?? [];
  const extraInfo = deptContent?.extraInfo ?? [];

  const monthlyAttendance = useMemo(() => {
    const recent = attendance?.recent ?? [];
    if (recent.length === 0) return [];
    const buckets = new Map<string, { present: number; total: number }>();
    for (const r of recent) {
      const ym = String(r.date).slice(0, 7);
      if (!/^\d{4}-\d{2}$/.test(ym)) continue;
      const b = buckets.get(ym) ?? { present: 0, total: 0 };
      b.total += 1;
      if (r.status === 'P' || r.status === 'OD') b.present += 1;
      else if (r.status === 'HD') b.present += 0.5;
      buckets.set(ym, b);
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([ym, v]) => {
        const mIdx = Math.max(0, Math.min(11, Number(ym.slice(5, 7)) - 1));
        return {
          month: MONTH_LABELS[mIdx],
          pct: v.total > 0 ? Math.round((v.present / v.total) * 100) : 0,
          present: Math.round(v.present),
          total: v.total,
        };
      });
  }, [attendance]);

  const unifiedNotifications = useMemo<UnifiedNotificationItem[]>(() => {
    const pushNotifs: UnifiedNotificationItem[] = firestoreNotifs.map((n) => ({
      id: `notif-${n.id}`,
      title: n.title,
      body: n.body,
      createdAt: String(n.createdAt ?? '').slice(0, 16) || 'Recent',
      category: /fee|exam|arrear|due|alert|leave/i.test(`${n.title} ${n.body} ${n.notifType}`) ? 'important' : 'updates',
      kindLabel:
        n.notifType === 'fee_reminder'
          ? 'Fee Reminder'
          : n.notifType === 'exam'
            ? 'Exam Alert'
            : n.notifType === 'question_paper'
              ? 'Question Paper'
              : n.notifType === 'material'
                ? 'Study Material'
                : 'Campus Alert',
    }));
    const news: UnifiedNotificationItem[] = announcements.map((a) => ({
      id: `ann-${a.id}`,
      title: a.title,
      body: a.body,
      createdAt: String(a.createdAt ?? '').slice(0, 10) || 'Recent',
      category: /exam|fee|schedule|urgent|last date/i.test(`${a.title} ${a.body}`) ? 'important' : 'updates',
      kindLabel: a.category ? `${a.category} Notice` : a.scope === 'college' ? 'College Notice' : 'Department Notice',
    }));
    const calItems: UnifiedNotificationItem[] = calendar.map((c) => ({
      id: `cal-${c.id}`,
      title: c.title,
      body: c.description || 'Academic calendar schedule.',
      createdAt: c.eventDate,
      category: /exam|test/i.test(`${c.title} ${c.eventType}`) ? 'important' : 'updates',
      kindLabel: c.eventType || 'Calendar',
    }));
    const asgItems: UnifiedNotificationItem[] = assignments.map((asg) => ({
      id: `asg-${asg.id}`,
      title: `Assignment: ${asg.title}`,
      body: asg.description || `${asg.subjectCode} · Due ${asg.dueDate}`,
      createdAt: `Due ${asg.dueDate}`,
      category: 'important',
      kindLabel: 'Assignment Due',
    }));
    return [...pushNotifs, ...news, ...asgItems, ...calItems];
  }, [firestoreNotifs, announcements, calendar, assignments]);

  const filteredNoticeBoardItems = useMemo(() => {
    if (noticeScopeFilter === 'all') return unifiedNotifications;
    return unifiedNotifications.filter((item) => {
      const text = `${item.kindLabel} ${item.title} ${item.body}`.toLowerCase();
      if (noticeScopeFilter === 'college') return text.includes('college');
      if (noticeScopeFilter === 'department') return text.includes('department');
      if (noticeScopeFilter === 'exams') return text.includes('exam') || text.includes('question paper');
      if (noticeScopeFilter === 'fees') return text.includes('fee');
      return true;
    });
  }, [unifiedNotifications, noticeScopeFilter]);

  const marksSummaryBySubject = useMemo(() => {
    const filtered = marksSemFilter === 'all' ? marks : marks.filter((m) => String(m.semester ?? student.semester) === marksSemFilter);
    const map = new Map<string, { code: string; name: string; semester: number; items: any[]; total: number; maxTotal: number }>();
    for (const m of filtered) {
      const sem = Number(m.semester ?? student.semester);
      const key = `${m.code}-${sem}`;
      const bucket: { code: string; name: string; semester: number; items: any[]; total: number; maxTotal: number } = map.get(key) ?? { code: m.code, name: m.name, semester: sem, items: [], total: 0, maxTotal: 0 };
      bucket.items.push(m);
      bucket.total += Number(m.marks ?? 0);
      bucket.maxTotal += Number(m.maxMarks ?? 0);
      map.set(key, bucket);
    }
    return { filtered, groups: Array.from(map.values()) };
  }, [marks, marksSemFilter, student.semester]);

  function handleDownloadAttendanceReport() {
    if (!attendance) return;
    const rows: string[][] = [
      ['Student Name', student.name],
      ['Register Number', student.registerNumber],
      ['Department', student.department],
      ['Overall Attendance %', `${attendance.pct.toFixed(1)}%`],
      ['Present', String(attendance.present)],
      ['Absent', String(attendance.absent)],
      ['Leave / OD', `${attendance.leave} / ${attendance.od}`],
      ['Total Working Days', String(attendance.total)],
      [],
      ['Date', 'Status'],
      ...attendance.recent.map((r) => [r.date, r.status]),
    ];
    downloadCsvRows(`attendance-${student.registerNumber}.csv`, rows);
  }

  function handleDownloadFeeReceipt() {
    if (!fees) return;
    const tuition = Math.round(fees.total * 0.6);
    const dev = Math.round(fees.total * 0.2);
    const others = Math.max(0, fees.total - tuition - dev);
    const rows: string[][] = [
      ['SMART BYTE CLOUD - FEE RECEIPT SUMMARY'],
      ['Student Name', student.name],
      ['Register Number', student.registerNumber],
      ['College', student.collegeName],
      ['Academic Year', student.academicYear],
      [],
      ['Particular', 'Amount (INR)'],
      ['Tuition Fee', String(tuition)],
      ['Development Fee', String(dev)],
      ['Library, Lab & Others', String(others)],
      ['Total Fee', String(fees.total)],
      ['Paid', String(fees.paid)],
      ['Pending Balance', String(fees.pending)],
      [],
      ['Paid On', 'Note', 'Amount'],
      ...fees.payments.map((p) => [p.paidOn, p.note || 'Fee Payment', String(p.amount)]),
    ];
    downloadCsvRows(`fee-receipt-${student.registerNumber}.csv`, rows);
  }

  const attPct = attendance ? Number(attendance.pct) : 0;
  const pendingArrears = arrears.filter((a) => a.status === 'pending').length;
  const marksAvg = useMemo(() => {
    if (marks.length === 0) return null;
    const valid = marks.filter((m) => m.maxMarks > 0);
    if (valid.length === 0) return null;
    const sum = valid.reduce((acc, m) => acc + (m.marks / m.maxMarks) * 100, 0);
    return `${Math.round(sum / valid.length)}%`;
  }, [marks]);

  return (
    <PortalShell
      session={{
        name: student.name,
        role: 'student',
        subtitle: `${student.registerNumber} · ${student.department}`,
      }}
      portalLabel="Student Portal"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
      onLogout={onLogout}
      headerExtra={
        <button
          type="button"
          onClick={() => setSearchOpen(true)}
          aria-label="Global Search"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
        >
          <Search className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Search</span>
        </button>
      }
      quickActions={[
        {
          id: 'cqa-search',
          label: 'Search Campus',
          icon: <Search className="w-4 h-4" />,
          onClick: () => setSearchOpen(true),
        },
        {
          id: 'cqa-campus',
          label: 'Campus & GPA Hub',
          icon: <Building2 className="w-4 h-4" />,
          onClick: () => setTab('campus'),
        },
        {
          id: 'cqa-leave',
          label: 'Leave Box',
          icon: <Send className="w-4 h-4" />,
          onClick: () => {
            setTab('fees');
            setSubTabFees('leaves');
          },
        },
        {
          id: 'cqa-support',
          label: 'Help & Support',
          icon: <LifeBuoy className="w-4 h-4" />,
          onClick: () => setTab('support'),
        },
      ]}
    >
      {loadError && (
        <div role="alert" className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300">
          {loadError}
        </div>
      )}

      {loading ? (
        <div className="sb-card p-8 text-sm text-[#5B6B88] dark:text-slate-400">
          Loading verified student workspace...
        </div>
      ) : null}

      {!loading && tab === 'home' && (
        <div className="space-y-6">
          <RoleCurvedBanner
            role="student"
            greeting={language === 'ta' ? 'வணக்கம் மாணவர்!' : 'Hello Student!'}
            name={student.name}
            subtitle={`${student.department} · Semester ${student.semester} · Section ${student.section}`}
            unreadCount={announcements.length + assignments.length}
            onNotificationClick={() => setTab('notifications')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <button
              type="button"
              onClick={() => {
                setTab('fees');
                setSubTabFees('attendance');
              }}
              className="lg:col-span-5 sb-interactive-card sb-card p-5 text-left flex items-center justify-between gap-4 cursor-pointer bg-gradient-to-br from-[#F0F9FF] via-white to-[#ECFEFF] dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/40"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                  Attendance
                </div>
                <div className="font-display text-3xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                  {attendance ? `${Math.round(attPct)}%` : '--'}
                </div>
                <div
                  className={`text-xs font-bold ${
                    attPct >= 85
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : attPct >= 75
                        ? 'text-sky-600 dark:text-sky-400'
                        : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {attPct >= 85 ? 'Excellent!' : attPct >= 75 ? 'On Track' : 'Below 75% Alert'}
                </div>
                <div className="pt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] dark:text-sky-400">
                  <span>View Attendance Details</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              </div>
              <AttendanceDonutRing percentage={attPct} size={96} strokeWidth={10} compact />
            </button>

            <div className="lg:col-span-7 grid grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => {
                  setTab('fees');
                  setSubTabFees('fees');
                }}
                className="sb-interactive-card sb-card p-3 sm:p-4 text-left cursor-pointer flex items-center gap-2.5 sm:gap-3.5"
              >
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#0EA5E9] text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-semibold text-[#5B6B88] dark:text-slate-400">My Fees</div>
                  <div className="font-display text-[15px] sm:text-lg font-extrabold text-[#172554] dark:text-white tabular-nums whitespace-nowrap">
                    {fees ? (fees.pending <= 0 ? 'Paid' : formatRupee(fees.pending)) : '--'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab('exams');
                  setSubTabExams('marks');
                }}
                className="sb-interactive-card sb-card p-3 sm:p-4 text-left cursor-pointer flex items-center gap-2.5 sm:gap-3.5"
              >
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-[#6D28D9] to-[#4F46E5] text-white flex items-center justify-center shrink-0">
                  <Award className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Marks</div>
                  <div className="font-display text-[15px] sm:text-lg font-extrabold text-[#172554] dark:text-white tabular-nums truncate">
                    {marksAvg ?? `${marks.length} records`}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab('exams');
                  setSubTabExams('arrears');
                }}
                className="sb-interactive-card sb-card p-3 sm:p-4 text-left cursor-pointer flex items-center gap-2.5 sm:gap-3.5"
              >
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Arrears</div>
                  <div className="font-display text-[15px] sm:text-lg font-extrabold text-[#172554] dark:text-white tabular-nums">
                    {pendingArrears}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab('exams');
                  setSubTabExams('class_timetable');
                }}
                className="sb-interactive-card sb-card p-3 sm:p-4 text-left cursor-pointer flex items-center gap-2.5 sm:gap-3.5"
              >
                <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-xl sm:rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0">
                  <CalendarDays className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] sm:text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Timetable View</div>
                  <div className="font-display text-[15px] sm:text-lg font-extrabold text-[#172554] dark:text-white tabular-nums whitespace-nowrap">
                    {timetable.length} slots
                  </div>
                </div>
              </button>
            </div>
          </div>

          <div className="sb-card overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-center">
              <div className="lg:col-span-5 bg-sky-50/70 dark:bg-slate-800/70 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-700">
                <div className="px-5 pt-4 pb-1 text-center">
                  <h3 className="text-sm sm:text-base font-bold text-[#172554] dark:text-white">{student.collegeName}</h3>
                </div>
                <CampusBannerIllustration className="w-full h-24 sm:h-28" />
              </div>
              <div className="lg:col-span-7 p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Class Advisor</div>
                  <div className="text-sm font-semibold text-[#172554] dark:text-slate-100 mt-0.5">{student.advisorName}</div>
                </div>
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Head of Dept</div>
                  <div className="text-sm font-semibold text-[#172554] dark:text-slate-100 mt-0.5">{student.hodName}</div>
                </div>
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Academic Year</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#172554] dark:text-slate-100 mt-0.5">
                    {student.academicYear}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Dept Roster</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#0284C7] dark:text-sky-400 mt-0.5">
                    {classmates.length} students
                  </div>
                </div>
              </div>
            </div>
          </div>

          <TodayScheduleCard
            slots={timetable}
            accent="student"
            onOpenFullTimetable={() => {
              setTab('exams');
              setSubTabExams('class_timetable');
            }}
          />

          {fees && fees.pending > 0 && (
            <div className="sb-card p-4 border-amber-300 dark:border-amber-700 bg-amber-50/80 dark:bg-amber-950/30 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Fees Reminder · Payment Pending
                  </div>
                  <div className="text-xs text-[#172554] dark:text-slate-200 mt-0.5">
                    Pending balance <strong className="font-mono">{formatRupee(fees.pending)}</strong>
                    {fees.dueDate ? ` · Due on ${fees.dueDate}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTab('fees');
                  setSubTabFees('fees');
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                View Fee Status
              </button>
            </div>
          )}

          {/* Student Leave Box — Direct Quick Submit to Staff Leave Box */}
          <section className="sb-card p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                  Students Leave Box — Inform Staff
                </h3>
                <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                  Submit a leave or on-duty request directly to your department Staff Leave Box
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTab('fees');
                  setSubTabFees('leaves');
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
              >
                <span>View Leave History ({leaves.length})</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {leaveErr && (
              <div role="alert" className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
                {leaveErr}
              </div>
            )}
            {leaveMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{leaveMsg}</span>
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {['Medical / Fever leave', 'Family function leave', 'Symposium / On-Duty'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLeaveReason(preset)}
                  className="px-2.5 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-[#0284C7] dark:text-sky-300 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmitLeave} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label htmlFor="cloud-lv-from" className="block text-[11px] text-[#5B6B88] dark:text-slate-400 mb-1">
                  From Date
                </label>
                <input
                  id="cloud-lv-from"
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label htmlFor="cloud-lv-to" className="block text-[11px] text-[#5B6B88] dark:text-slate-400 mb-1">
                  To Date
                </label>
                <input
                  id="cloud-lv-to"
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  className="w-full px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <label htmlFor="cloud-lv-reason" className="block text-[11px] text-[#5B6B88] dark:text-slate-400 mb-1">
                  Leave Reason
                </label>
                <input
                  id="cloud-lv-reason"
                  type="text"
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Enter reason for staff..."
                  className="w-full px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full py-2 px-3 rounded-xl bg-role-student text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Send</span>
                </button>
              </div>
            </form>
          </section>

          <section id="student-announcements" className="sb-card p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Notice Board &amp; Department Updates</h3>
              <button
                type="button"
                onClick={() => setTab('notifications')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {announcements.length === 0 ? (
                <p className="text-sm text-[#5B6B88] dark:text-slate-400 py-4">
                  No announcements yet. Staff updates for {student.department} will appear here.
                </p>
              ) : (
                announcements.map((a) => (
                  <article key={a.id} className="py-3.5 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-baseline justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <h4 className="text-sm font-semibold text-[#172554] dark:text-white">{a.title}</h4>
                        {a.category && (
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-bold text-[10px]">
                            {a.category}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-mono tabular-nums text-[#5B6B88] dark:text-slate-400 shrink-0">
                        {a.createdAt.slice(0, 10)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-[#5B6B88] dark:text-slate-300 leading-relaxed">{a.body}</p>
                    <div className="mt-1.5 text-xs text-[#5B6B88] dark:text-slate-400">
                      {a.publishedBy} · {a.scope === 'college' ? 'College-wide' : 'Department'}
                      {a.targetSection ? ` · ${a.targetSection}` : ''}
                    </div>
                  </article>
                ))
              )}
            </div>
          </section>

          <div className="sb-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                Campus Information &amp; Academic Tools
              </div>
              <div className="text-sm font-semibold text-[#172554] dark:text-white mt-0.5">
                Library timings, hostel/bus routes, grade scale &amp; SGPA What-If calculator
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTab('campus')}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-role-student text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Open Campus Hub</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {!loading && tab === 'campus' && (
        <CampusInfoHub
          mode="student"
          collegeName={student.collegeName}
          departmentName={student.department}
          advisorName={student.advisorName}
          hodName={student.hodName}
          semester={student.semester}
          extraInfo={extraInfo}
          marks={marks}
        />
      )}

      {!loading && tab === 'notifications' && (
        <div className="space-y-5">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#172554] dark:text-white">
              Notice Board &amp; Notifications
            </h2>
            <p className="text-xs text-[#5B6B88] dark:text-slate-400">
              College announcements, department notices, examination updates &amp; fee deadline reminders
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['all', 'All Notices'],
                ['college', 'College Notices'],
                ['department', 'Department Notices'],
                ['exams', 'Examinations'],
                ['fees', 'Fee Reminders'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setNoticeScopeFilter(k)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  noticeScopeFilter === k
                    ? 'bg-role-student text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <NotificationsPanel items={filteredNoticeBoardItems} />
        </div>
      )}

      {!loading && tab === 'profile' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 sb-card rounded-3xl overflow-hidden">
            <div className="bg-role-student px-6 pt-7 pb-12 text-center text-white">
              <h2 className="text-sm font-semibold text-sky-100">My Profile</h2>
            </div>
            <div className="px-6 pb-6 -mt-10 flex flex-col items-center text-center">
              <div className="sb-solid-light-pill w-20 h-20 rounded-full border-4 border-white dark:border-slate-900 shadow-md flex items-center justify-center text-2xl font-bold">
                {String(student.name).slice(0, 1).toUpperCase()}
              </div>
              <h3 className="mt-3 text-xl font-bold text-[#172554] dark:text-white">{student.name}</h3>
              <p className="text-xs font-mono tabular-nums text-[#5B6B88] dark:text-slate-400 mt-0.5">
                Reg No: {student.registerNumber} · {student.department}
              </p>

              <dl className="mt-6 w-full divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-left">
                {[
                  {
                    icon: GraduationCap,
                    tile: 'bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400',
                    label: 'Semester',
                    value: `Sem ${student.semester} · Section ${student.section}`,
                  },
                  {
                    icon: Building2,
                    tile: 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400',
                    label: 'Department',
                    value: student.department,
                  },
                  {
                    icon: CalendarDays,
                    tile: 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400',
                    label: 'Batch / Academic Year',
                    value: student.academicYear,
                  },
                  {
                    icon: UserCheck,
                    tile: 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400',
                    label: 'Class Advisor',
                    value: student.advisorName,
                  },
                  {
                    icon: User,
                    tile: 'bg-cyan-50 dark:bg-cyan-950/60 text-cyan-600 dark:text-cyan-400',
                    label: 'Head of Department',
                    value: student.hodName,
                  },
                  {
                    icon: Building2,
                    tile: 'bg-violet-50 dark:bg-violet-950/60 text-violet-600 dark:text-violet-400',
                    label: 'College',
                    value: student.collegeName,
                  },
                  {
                    icon: Phone,
                    tile: 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400',
                    label: 'Mobile',
                    value: student.mobile || '-',
                  },
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <div key={row.label} className="px-4 py-3 flex items-center justify-between gap-4">
                      <dt className="flex items-center gap-3 text-xs font-medium text-[#5B6B88] dark:text-slate-300">
                        <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${row.tile}`}>
                          <Icon className="w-4 h-4" aria-hidden="true" />
                        </span>
                        <span>{row.label}</span>
                      </dt>
                      <dd className="text-sm font-semibold text-[#172554] dark:text-white text-right">{row.value}</dd>
                    </div>
                  );
                })}
              </dl>
            </div>
          </section>

          <section className="sb-card rounded-3xl p-6">
            <h3 className="text-base font-bold text-[#172554] dark:text-white">Department students ({classmates.length})</h3>
            <p className="mt-1 text-xs text-[#5B6B88] dark:text-slate-400">Names-only directory for student privacy.</p>
            <ul className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
              {classmates.map((mateName, i) => (
                <li key={i} className="py-2.5 flex items-center gap-3 text-sm text-[#172554] dark:text-slate-200">
                  <span className="w-7 h-7 rounded-full bg-slate-100 dark:bg-slate-800 text-[#172554] dark:text-slate-200 text-xs font-semibold flex items-center justify-center shrink-0">
                    {mateName.slice(0, 1).toUpperCase()}
                  </span>
                  <span>{mateName}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {!loading && tab === 'fees' && attendance && fees && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1.5 sb-card rounded-2xl">
              {(
                [
                  ['attendance', 'Attendance Details'],
                  ['fees', 'Fees Payment'],
                  ['leaves', 'Leave Requests'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSubTabFees(id)}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                    subTabFees === id
                      ? 'bg-role-student text-white shadow-sm'
                      : 'text-[#5B6B88] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <PrintButton onClick={() => window.print()} />
          </div>

          {subTabFees === 'attendance' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                <div className="lg:col-span-5 sb-card p-6 flex flex-col items-center text-center gap-4">
                  <AttendanceDonutRing percentage={attPct} size={156} strokeWidth={14} sublabel="Overall" />
                  <div className="w-full grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                    <div>
                      <div className="text-[#5B6B88] dark:text-slate-400">Present</div>
                      <div className="font-display text-lg font-extrabold text-emerald-600 dark:text-emerald-400 tabular-nums">
                        {attendance.present}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5B6B88] dark:text-slate-400">Absent</div>
                      <div className="font-display text-lg font-extrabold text-rose-600 dark:text-rose-400 tabular-nums">
                        {attendance.absent}
                      </div>
                    </div>
                    <div>
                      <div className="text-[#5B6B88] dark:text-slate-400">Total</div>
                      <div className="font-display text-lg font-extrabold text-[#172554] dark:text-white tabular-nums">
                        {attendance.total}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-[#5B6B88] dark:text-slate-400 tabular-nums">
                    Leave: {attendance.leave} · On Duty: {attendance.od} · Today: {attendance.today ?? 'Not marked'}
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadAttendanceReport}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm hover:opacity-95 cursor-pointer"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                    <span>Download Report</span>
                  </button>
                </div>

                <div className="lg:col-span-7 sb-card p-5 flex flex-col justify-between">
                  <div>
                    <h3 className="text-base font-bold text-[#172554] dark:text-white">Monthly Attendance Trend</h3>
                    <p className="text-xs text-[#5B6B88] dark:text-slate-400 mt-0.5">
                      Calculated from Cloud Firestore daily attendance records
                    </p>
                  </div>
                  <MonthlyAttendanceBarChart data={monthlyAttendance} />
                </div>
              </div>

              <section className="sb-card p-5">
                <h3 className="text-sm font-semibold text-[#172554] dark:text-white">Recent attendance log</h3>
                <div className="mt-3 overflow-x-auto">
                  {attendance.recent.length === 0 ? (
                    <p className="text-sm text-[#5B6B88] dark:text-slate-400">No attendance marked yet.</p>
                  ) : (
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr>
                          <th className="py-2 pr-4 font-medium">Date</th>
                          <th className="py-2 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {attendance.recent.map((r) => (
                          <tr key={r.date}>
                            <td className="py-2 pr-4 font-mono tabular-nums text-[#172554] dark:text-slate-200">{r.date}</td>
                            <td className="py-2 text-[#5B6B88] dark:text-slate-300">
                              {r.status === 'P'
                                ? 'Present'
                                : r.status === 'A'
                                  ? 'Absent'
                                  : r.status === 'L'
                                    ? 'Leave'
                                    : r.status === 'OD'
                                      ? 'On Duty'
                                      : 'Half Day'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </section>
            </div>
          )}

          {subTabFees === 'fees' && (
            <div className="space-y-5">
              <FeeParticularsCard
                total={fees.total}
                paid={fees.paid}
                pending={fees.pending}
                due={fees.dueDate ?? null}
                academicYear={student.academicYear}
                onDownloadReceipt={handleDownloadFeeReceipt}
              />

              <section className="sb-card p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#172554] dark:text-white">Payment history</h3>
                  <span className="text-xs text-[#5B6B88] dark:text-slate-400">
                    Due date: <span className="font-mono text-[#172554] dark:text-white">{fees.dueDate ?? '-'}</span>
                  </span>
                </div>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr>
                        <th className="py-2 pr-4 font-medium">Paid On</th>
                        <th className="py-2 pr-4 font-medium">Note</th>
                        <th className="py-2 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {fees.payments.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-4 text-[#5B6B88] dark:text-slate-400">
                            No payments recorded yet.
                          </td>
                        </tr>
                      ) : (
                        fees.payments.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2.5 pr-4 font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">{p.paidOn}</td>
                            <td className="py-2.5 pr-4 text-[#5B6B88] dark:text-slate-300">{p.note || '-'}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums font-medium text-[#172554] dark:text-white">
                              {formatRupee(p.amount)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {subTabFees === 'leaves' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <section className="sb-card p-5">
                <h3 className="text-base font-semibold text-[#172554] dark:text-white">Apply for leave</h3>
                {leaveErr && (
                  <div role="alert" className="mt-3 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300">
                    {leaveErr}
                  </div>
                )}
                {leaveMsg && (
                  <div className="mt-3 p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300">
                    {leaveMsg}
                  </div>
                )}
                <form onSubmit={handleSubmitLeave} className="mt-4 space-y-3">
                  <div>
                    <label htmlFor="lv-from" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                      From date
                    </label>
                    <input
                      id="lv-from"
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="lv-to" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                      To date
                    </label>
                    <input
                      id="lv-to"
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="lv-reason" className="block text-xs font-medium text-[#5B6B88] dark:text-slate-300 mb-1">
                      Reason
                    </label>
                    <textarea
                      id="lv-reason"
                      rows={3}
                      value={leaveReason}
                      onChange={(e) => setLeaveReason(e.target.value)}
                      placeholder="Medical, family event, or on-duty..."
                      className="w-full px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 text-sm font-bold text-white bg-role-student rounded-xl cursor-pointer"
                  >
                    Submit Leave Application
                  </button>
                </form>
              </section>

              <section className="lg:col-span-2 sb-card p-5">
                <h3 className="text-base font-semibold text-[#172554] dark:text-white">Leave history</h3>
                <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                  {leaves.length === 0 ? (
                    <p className="text-sm text-[#5B6B88] dark:text-slate-400">No leave requests submitted.</p>
                  ) : (
                    leaves.map((l) => (
                      <div key={l.id} className="py-3 flex items-start justify-between gap-4">
                        <div>
                          <div className="text-sm font-medium text-[#172554] dark:text-white">{l.reason}</div>
                          <div className="text-xs font-mono tabular-nums text-[#5B6B88] dark:text-slate-400 mt-0.5">
                            {l.fromDate} to {l.toDate}
                          </div>
                          {l.reviewNote && <div className="text-xs text-[#5B6B88] dark:text-slate-400 mt-1">Note: {l.reviewNote}</div>}
                        </div>
                        <span
                          className={`text-xs font-semibold capitalize shrink-0 ${
                            l.status === 'approved'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : l.status === 'rejected'
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {l.status}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'exams' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-1.5 p-1.5 sb-card rounded-2xl">
            {(
              [
                ['marks', 'Marks & Results'],
                ['arrears', 'Arrears'],
                ['timetable', 'Exam Timetable'],
                ['class_timetable', 'Class Timetable'],
                ['assignments', 'Assignments'],
                ['materials', 'Study Materials'],
                ['calendar', 'Calendar'],
                ['certificates', 'Certificates'],
                ['extra', 'Extra Info'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTabExams(id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  subTabExams === id
                    ? 'bg-role-student text-white shadow-sm'
                    : 'text-[#5B6B88] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {subTabExams === 'arrears' && (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-4">
                <div className="sb-card p-4">
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Total Arrears</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-[#172554] dark:text-white mt-1">{arrears.length}</div>
                </div>
                <div className="sb-card p-4">
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Cleared</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                    {arrears.filter((a) => a.status === 'cleared').length}
                  </div>
                </div>
                <div className="sb-card p-4">
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Pending</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-red-700 dark:text-red-400 mt-1">
                    {arrears.filter((a) => a.status === 'pending').length}
                  </div>
                </div>
              </div>
              <div className="sb-card divide-y divide-slate-100 dark:divide-slate-800">
                {arrears.length === 0 ? (
                  <p className="p-6 text-sm text-[#5B6B88] dark:text-slate-400">No arrears recorded.</p>
                ) : (
                  arrears.map((a) => (
                    <div key={a.id} className="p-4 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-sm font-medium text-[#172554] dark:text-white">
                          {a.code} · {a.name}
                        </div>
                        <div className="text-xs text-[#5B6B88] dark:text-slate-400 mt-0.5">Semester {a.semester}</div>
                      </div>
                      <span
                        className={`text-xs font-semibold capitalize ${
                          a.status === 'cleared' ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                        }`}
                      >
                        {a.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {subTabExams === 'timetable' && (
            <div className="sb-card p-5 space-y-4 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Exam Schedule &amp; Room Details</h3>
                <select
                  aria-label="Filter exam timetable by semester"
                  value={examSemFilter}
                  onChange={(e) => setExamSemFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs"
                >
                  <option value="all">All Semesters</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={String(s)}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>
              {exams.filter((ex) => examSemFilter === 'all' || String(ex.semester) === examSemFilter).length === 0 ? (
                <p className="text-sm text-[#5B6B88] dark:text-slate-400">No exam timetable published for this semester.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th className="py-2 pr-4 font-medium">Sem</th>
                      <th className="py-2 pr-4 font-medium">Type</th>
                      <th className="py-2 pr-4 font-medium">Date</th>
                      <th className="py-2 pr-4 font-medium">Session</th>
                      <th className="py-2 pr-4 font-medium">Subject</th>
                      <th className="py-2 font-medium">Room</th>
                    </tr>
                  </thead>
                  <tbody>
                    {exams
                      .filter((ex) => examSemFilter === 'all' || String(ex.semester) === examSemFilter)
                      .map((ex) => (
                        <tr key={ex.id}>
                          <td className="py-2.5 pr-4 font-mono text-xs text-[#0284C7] dark:text-sky-400">Sem {ex.semester}</td>
                          <td className="py-2.5 pr-4 font-medium text-[#172554] dark:text-white">{ex.examType}</td>
                          <td className="py-2.5 pr-4 font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">{ex.date}</td>
                          <td className="py-2.5 pr-4 text-[#5B6B88] dark:text-slate-300">{ex.session}</td>
                          <td className="py-2.5 pr-4 text-[#172554] dark:text-white">
                            {ex.code} · {ex.name}
                          </td>
                          <td className="py-2.5">
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                              <MapPin className="w-3 h-3" aria-hidden="true" />
                              <span>{ex.room || 'Hall A'}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {subTabExams === 'marks' && (
            <div className="sb-card p-5 space-y-4 overflow-x-auto">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                    Internal Marks &amp; Semester Performance
                  </h3>
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                    Test-wise marks breakdown and subject totals
                  </p>
                </div>
                <select
                  aria-label="Filter marks by semester"
                  value={marksSemFilter}
                  onChange={(e) => setMarksSemFilter(e.target.value)}
                  className="px-3 py-1.5 text-xs"
                >
                  <option value="all">All Semesters</option>
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((s) => (
                    <option key={s} value={String(s)}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>

              {marksSummaryBySubject.groups.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {marksSummaryBySubject.groups.map((grp) => (
                    <div
                      key={`${grp.code}-${grp.semester}`}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#172554] dark:text-white">
                          <span className="font-mono">{grp.code}</span> · {grp.name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-mono font-bold">
                          Total: {grp.total}/{grp.maxTotal}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {grp.items.map((it: any) => (
                          <span
                            key={it.id}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-[#172554] dark:text-slate-200"
                          >
                            {it.assessment}: {it.marks}/{it.maxMarks} ({it.grade})
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {marksSummaryBySubject.filtered.length === 0 ? (
                <p className="text-sm text-[#5B6B88] dark:text-slate-400">No marks recorded for this selection yet.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th className="py-2 pr-4 font-medium">Subject</th>
                      <th className="py-2 pr-4 font-medium">Assessment</th>
                      <th className="py-2 pr-4 text-right font-medium">Marks</th>
                      <th className="py-2 text-right font-medium">Grade</th>
                    </tr>
                  </thead>
                  <tbody>
                    {marksSummaryBySubject.filtered.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-4 font-medium text-[#172554] dark:text-white">
                          {m.code} · {m.name}
                        </td>
                        <td className="py-2.5 pr-4 text-[#5B6B88] dark:text-slate-300">{m.assessment}</td>
                        <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold text-[#172554] dark:text-white">
                          {m.marks} / {m.maxMarks}
                        </td>
                        <td className="py-2.5 text-right font-mono font-semibold text-[#0284C7] dark:text-sky-400">{m.grade}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {subTabExams === 'class_timetable' && (
            <div className="sb-card p-5 overflow-x-auto">
              {timetable.length === 0 ? (
                <p className="text-sm text-[#5B6B88] dark:text-slate-400">No class timetable slots published yet.</p>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th className="py-2 pr-4 font-medium">Day</th>
                      <th className="py-2 pr-4 font-medium">Period</th>
                      <th className="py-2 pr-4 font-medium">Time</th>
                      <th className="py-2 pr-4 font-medium">Subject</th>
                      <th className="py-2 pr-4 font-medium">Faculty</th>
                      <th className="py-2 font-medium">Room</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timetable.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2 pr-4 font-medium text-[#172554] dark:text-white">{t.dayOfWeek}</td>
                        <td className="py-2 pr-4 font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">P{t.periodNumber}</td>
                        <td className="py-2 pr-4 font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">{t.timeSlot}</td>
                        <td className="py-2 pr-4 text-[#172554] dark:text-white">
                          {t.subjectCode} · {t.subjectName}
                        </td>
                        <td className="py-2 pr-4 text-[#5B6B88] dark:text-slate-300">{t.facultyName ?? '-'}</td>
                        <td className="py-2 text-[#5B6B88] dark:text-slate-300">{t.room || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {subTabExams === 'assignments' && (
            <div className="space-y-4">
              {assignMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                  {assignMsg}
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {assignments.length === 0 ? (
                  <div className="md:col-span-2 sb-card p-6 text-sm text-[#5B6B88] dark:text-slate-400">
                    No assignments posted yet.
                  </div>
                ) : (
                  assignments.map((a) => {
                    const status = a.submission?.status ?? 'pending';
                    return (
                      <div key={a.id} className="sb-card p-5 space-y-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-semibold text-[#172554] dark:text-white">{a.title}</h4>
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase">
                              {status}
                            </span>
                          </div>
                          <span className="text-xs font-mono tabular-nums text-amber-700 dark:text-amber-400">
                            Due {a.dueDate}
                          </span>
                        </div>
                        <div className="text-xs text-[#5B6B88] dark:text-slate-400">
                          {a.subjectCode} · {a.subjectName}
                        </div>
                        {a.description && <p className="text-sm text-[#5B6B88] dark:text-slate-300">{a.description}</p>}
                        {a.attachmentName && (
                          <div className="text-xs font-mono text-[#0284C7] dark:text-sky-400">
                            Attachment: {a.attachmentName}
                          </div>
                        )}
                        {a.submission && (
                          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1">
                            <div className="font-mono text-[#0284C7] dark:text-sky-400">
                              Submitted: {a.submission.fileName}
                            </div>
                            {status === 'evaluated' && (
                              <div className="font-bold text-emerald-700 dark:text-emerald-400">
                                Marks: {a.submission.marks}/{a.submission.maxMarks}
                                {a.submission.remarks ? ` · ${a.submission.remarks}` : ''}
                              </div>
                            )}
                          </div>
                        )}
                        <div className="pt-1 space-y-2">
                          <input
                            type="text"
                            value={assignSubmitFiles[a.id] ?? a.submission?.fileName ?? ''}
                            onChange={(e) => setAssignSubmitFiles((p) => ({ ...p, [a.id]: e.target.value }))}
                            placeholder={`${student.registerNumber}_${a.subjectCode}.pdf`}
                            className="w-full px-3 py-1.5 text-xs font-mono"
                          />
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={assignSubmitNotes[a.id] ?? ''}
                              onChange={(e) => setAssignSubmitNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                              placeholder="Submission note (optional)"
                              className="flex-1 px-3 py-1.5 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleSubmitAssignment(a.id)}
                              className="px-3 py-1.5 rounded-lg bg-role-student text-white text-xs font-bold cursor-pointer"
                            >
                              {a.submission ? 'Resubmit' : 'Submit'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {subTabExams === 'materials' && (
            <div className="sb-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                  Study Materials, Unit Notes &amp; Question Papers
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'Material', 'Notes', 'Question Paper'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setMaterialCatFilter(cat)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        materialCatFilter === cat
                          ? 'bg-role-student text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-[#172554] dark:text-slate-200'
                      }`}
                    >
                      {cat === 'all' ? 'All' : cat === 'Notes' ? 'Unit Notes' : cat}
                    </button>
                  ))}
                </div>
              </div>

              {dlTitle && dlProgress != null && (
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 space-y-1.5">
                  <div className="flex justify-between text-xs font-bold text-[#0284C7] dark:text-sky-300">
                    <span>Downloading {dlTitle}...</span>
                    <span>{dlProgress}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-sky-200 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className="h-full bg-[#0284C7] transition-all" style={{ width: `${dlProgress}%` }} />
                  </div>
                </div>
              )}

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {materials.filter((m) => materialCatFilter === 'all' || m.category === materialCatFilter).length === 0 ? (
                  <p className="py-4 text-sm text-[#5B6B88] dark:text-slate-400">No study materials in this category yet.</p>
                ) : (
                  materials
                    .filter((m) => materialCatFilter === 'all' || m.category === materialCatFilter)
                    .map((m) => {
                      const dlKey = `cloud-mat-${m.id}`;
                      const saved = downloadedIds.has(dlKey) || isItemDownloaded(dlKey);
                      return (
                        <div key={m.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#172554] dark:text-white">
                              <BookOpen className="w-4 h-4 text-[#0284C7] dark:text-sky-400 shrink-0" aria-hidden="true" />
                              <span>{m.title}</span>
                              <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 text-[10px] font-bold">
                                {m.category}
                              </span>
                              {m.unitLabel && (
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold">
                                  {m.unitLabel}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#5B6B88] dark:text-slate-400 mt-1">
                              {m.subjectCode} · {m.subjectName} · {m.fileType} · {m.fileName}
                            </div>
                            {m.summary && <p className="mt-1 text-xs text-[#5B6B88] dark:text-slate-300">{m.summary}</p>}
                          </div>
                          {saved ? (
                            <button
                              type="button"
                              onClick={() => setTab('downloads')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Open Offline</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDownloadOffline(m)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-role-student text-white text-xs font-bold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Download</span>
                            </button>
                          )}
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          )}

          {subTabExams === 'calendar' && (
            <div className="sb-card p-5 space-y-4">
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800">
                  <div className="text-[#5B6B88] dark:text-slate-400">Working / Academic</div>
                  <div className="text-lg font-extrabold text-[#0284C7] dark:text-sky-400">
                    {calendar.filter((c) => c.eventType === 'Academic').length}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                  <div className="text-[#5B6B88] dark:text-slate-400">Holidays</div>
                  <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                    {calendar.filter((c) => c.eventType === 'Holiday').length}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                  <div className="text-[#5B6B88] dark:text-slate-400">Events &amp; Exams</div>
                  <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                    {calendar.filter((c) => c.eventType === 'Event' || c.eventType === 'Exam').length}
                  </div>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {calendar.length === 0 ? (
                  <p className="py-4 text-sm text-[#5B6B88] dark:text-slate-400">No academic calendar events published yet.</p>
                ) : (
                  calendar.map((c) => (
                    <div key={c.id} className="py-3 flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <Calendar className="w-4 h-4 text-[#0284C7] dark:text-sky-400 mt-0.5 shrink-0" aria-hidden="true" />
                        <div>
                          <div className="text-sm font-semibold text-[#172554] dark:text-white">{c.title}</div>
                          {c.description && <p className="text-xs text-[#5B6B88] dark:text-slate-300 mt-0.5">{c.description}</p>}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-mono tabular-nums font-medium text-[#172554] dark:text-white">{c.eventDate}</div>
                        <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">{c.eventType}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {subTabExams === 'certificates' && (
            <div className="sb-card divide-y divide-slate-100 dark:divide-slate-800">
              {certificates.length === 0 ? (
                <p className="p-6 text-sm text-[#5B6B88] dark:text-slate-400">No certificates issued yet.</p>
              ) : (
                certificates.map((cert) => (
                  <div key={cert.id} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-semibold text-[#172554] dark:text-white">{cert.title}</div>
                        <div className="text-xs text-[#5B6B88] dark:text-slate-400">
                          {cert.category} · Ref <span className="font-mono">{cert.referenceCode}</span>
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">{cert.issuedOn}</span>
                  </div>
                ))
              )}
            </div>
          )}

          {subTabExams === 'extra' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {extraInfo.length === 0 ? (
                <div className="md:col-span-2 sb-card p-6 text-sm text-[#5B6B88] dark:text-slate-400">
                  No extra department notes posted yet.
                </div>
              ) : (
                extraInfo.map((item) => (
                  <div key={item.id} className="sb-card p-5">
                    <div className="flex items-center gap-2 text-xs text-[#5B6B88] dark:text-slate-400">
                      <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{item.category}</span>
                    </div>
                    <h4 className="mt-1 text-sm font-semibold text-[#172554] dark:text-white">{item.title}</h4>
                    <p className="mt-1.5 text-sm text-[#5B6B88] dark:text-slate-300">{item.content}</p>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'downloads' && (
        <DownloadManagerPanel
          activeDownloadTitle={dlTitle}
          activeProgress={dlProgress}
          onBrowseMaterials={() => {
            setTab('exams');
            setSubTabExams('materials');
          }}
        />
      )}

      {!loading && tab === 'support' && (
        <HelpSupportPanel
          mode="cloud"
          userId={profile.uid}
          role="student"
          collegeKey={student.collegeKey}
        />
      )}

      {!loading && tab === 'settings' && (
        <SettingsView
          profile={profile}
          onOpenProfile={() => setTab('profile')}
          onLogout={onLogout}
        />
      )}

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        role="student"
        mode="cloud"
        cloudDataset={{
          materials,
          assignments,
          exams,
          timetable,
          announcements,
          notifications: firestoreNotifs,
        }}
        onNavigate={handleSearchNavigate}
      />
    </PortalShell>
  );
}
