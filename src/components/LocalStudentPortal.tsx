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
  HardDriveDownload,
  Home,
  IdCard,
  LifeBuoy,
  MapPin,
  PieChart,
  Search,
  Send,
  Settings,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';
import {
  apiFetch,
  downloadCsvRows,
  formatRupee,
  getCampusDirectoryApi,
  submitStudentAssignmentApi,
  type CampusDirectoryResponse,
  type Session,
} from '../lib/api';
import {
  downloadMaterialOffline,
  isItemDownloaded,
  listOfflineDownloads,
  subscribeOfflineDownloads,
} from '../lib/downloadManager';
import { CampusBannerIllustration } from './BrandVisuals';
import { CampusInfoHub, TodayScheduleCard } from './CampusInfoHub';
import { ChatbyetHub } from './ChatbyetHub';
import { DownloadManagerPanel } from './DownloadManagerPanel';
import { GlobalSearchModal, type SearchJumpTarget } from './GlobalSearchModal';
import { HelpSupportPanel } from './HelpSupportPanel';
import { PortalShell, type NavItem } from './PortalShell';
import {
  AttendanceDonutRing,
  FeeParticularsCard,
  MonthlyAttendanceBarChart,
  NotificationsPanel,
  PortalSettingsPanel,
  PrintButton,
  RoleCurvedBanner,
  useUiLanguage,
  type UnifiedNotificationItem,
} from './PortalVisuals';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';

interface LocalStudentPortalProps {
  session: Session;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
  { id: 'fees', label: 'Attendance & Fees', shortLabel: 'Attend', icon: <CreditCard className="w-4 h-4" /> },
  { id: 'notifications', label: 'Notifications', shortLabel: 'Alerts', icon: <Bell className="w-4 h-4" /> },
  { id: 'exams', label: 'Exams & Results', shortLabel: 'Exams', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'campus', label: 'Campus Hub', shortLabel: 'Campus', icon: <Building2 className="w-4 h-4" /> },
  { id: 'chatbyet', label: 'CHATBYET Suite', shortLabel: 'CHATBYET', icon: <IdCard className="w-4 h-4" /> },
  { id: 'downloads', label: 'Downloads', shortLabel: 'Files', icon: <HardDriveDownload className="w-4 h-4" /> },
  { id: 'support', label: 'Help & Support', shortLabel: 'Help', icon: <LifeBuoy className="w-4 h-4" /> },
  { id: 'profile', label: 'Profile', icon: <User className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'security', label: 'Security', icon: <ShieldCheck className="w-4 h-4" /> },
];

export function LocalStudentPortal({ session, onLogout }: LocalStudentPortalProps) {
  const { language } = useUiLanguage();
  const [tab, setTab] = useState('home');
  const [feesTab, setFeesTab] = useState<'attendance' | 'fees' | 'leaves'>('attendance');
  const [examTab, setExamTab] = useState<
    'marks' | 'results' | 'arrears' | 'exams' | 'timetable' | 'assignments' | 'materials' | 'certificates' | 'calendar'
  >('marks');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [home, setHome] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [attendance, setAttendance] = useState<any>(null);
  const [subjectAttendance, setSubjectAttendance] = useState<any>(null);
  const [fees, setFees] = useState<any>(null);
  const [arrears, setArrears] = useState<any[]>([]);
  const [marks, setMarks] = useState<any[]>([]);
  const [resultsData, setResultsData] = useState<any>(null);
  const [exams, setExams] = useState<any[]>([]);
  const [timetable, setTimetable] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [leaves, setLeaves] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [calendar, setCalendar] = useState<any[]>([]);
  const [extraInfo, setExtraInfo] = useState<any[]>([]);
  const [directory, setDirectory] = useState<CampusDirectoryResponse | null>(null);

  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [toDate, setToDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveStatusMsg, setLeaveStatusMsg] = useState<string | null>(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [noticeScopeFilter, setNoticeScopeFilter] = useState<'all' | 'college' | 'department' | 'exams' | 'fees'>('all');
  const [examSemFilter, setExamSemFilter] = useState<string>('all');
  const [marksSemFilter, setMarksSemFilter] = useState<string>('all');
  const [materialCatFilter, setMaterialCatFilter] = useState<'all' | 'Material' | 'Notes' | 'Question Paper'>('all');

  const [assignSubmitFiles, setAssignSubmitFiles] = useState<Record<number, string>>({});
  const [assignSubmitNotes, setAssignSubmitNotes] = useState<Record<number, string>>({});
  const [assignMsg, setAssignMsg] = useState<string | null>(null);

  const [downloadedIds, setDownloadedIds] = useState<Set<string>>(
    () => new Set(listOfflineDownloads().map((d) => d.id))
  );
  const [dlTitle, setDlTitle] = useState<string | null>(null);
  const [dlProgress, setDlProgress] = useState<number | null>(null);

  async function loadAll() {
    setError(null);
    try {
      const [h, p, att, subAtt, f, arr, mk, resObj, ex, tt, asg, mat, cert, lvs, ann, notif, cal, ext, dir] =
        await Promise.all([
          apiFetch<any>('/api/student/home'),
          apiFetch<any>('/api/student/profile'),
          apiFetch<any>('/api/student/attendance'),
          apiFetch<any>('/api/student/subject-attendance'),
          apiFetch<any>('/api/student/fees'),
          apiFetch<any[]>('/api/student/arrears'),
          apiFetch<any[]>('/api/student/marks'),
          apiFetch<any>('/api/student/results'),
          apiFetch<any[]>('/api/student/exams'),
          apiFetch<any[]>('/api/student/timetable'),
          apiFetch<any[]>('/api/student/assignments'),
          apiFetch<any[]>('/api/student/materials'),
          apiFetch<any[]>('/api/student/certificates'),
          apiFetch<any[]>('/api/student/leaves'),
          apiFetch<any[]>('/api/announcements'),
          apiFetch<any[]>('/api/notifications'),
          apiFetch<any[]>('/api/calendar'),
          apiFetch<any[]>('/api/extra-info'),
          getCampusDirectoryApi().catch(() => null),
        ]);
      setHome(h);
      setProfile(p);
      setAttendance(att);
      setSubjectAttendance(subAtt);
      setFees(f);
      setArrears(arr);
      setMarks(mk);
      setResultsData(resObj);
      setExams(ex);
      setTimetable(tt);
      setAssignments(asg);
      setMaterials(mat);
      setCertificates(cert);
      setLeaves(lvs);
      setAnnouncements(ann);
      setNotifications(notif);
      setCalendar(cal);
      setExtraInfo(ext);
      setDirectory(dir);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.userId]);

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

  async function handleApplyLeave(e: React.FormEvent) {
    e.preventDefault();
    setLeaveStatusMsg(null);
    setError(null);
    try {
      await apiFetch('/api/student/leaves', {
        method: 'POST',
        body: JSON.stringify({ fromDate, toDate, reason: leaveReason }),
      });
      const today = new Date().toISOString().slice(0, 10);
      setFromDate(today);
      setToDate(today);
      setLeaveReason('');
      setLeaveStatusMsg('Leave sent to Staff Leave Box for review.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit leave request.');
    }
  }

  async function handleSubmitAssignment(assignmentId: number) {
    setAssignMsg(null);
    setError(null);
    const fileName = (assignSubmitFiles[assignmentId] || '').trim() || `Assignment_${assignmentId}_Submission.pdf`;
    const note = (assignSubmitNotes[assignmentId] || '').trim();
    try {
      await submitStudentAssignmentApi(assignmentId, {
        fileName,
        fileDataUrl: note ? `note:${note}` : undefined,
      });
      setAssignMsg(`Submitted "${fileName}" for faculty evaluation.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit assignment.');
    }
  }

  async function handleDownloadOffline(m: any) {
    const key = `local-mat-${m.id}`;
    setDlTitle(m.title);
    setDlProgress(10);
    await downloadMaterialOffline(
      {
        id: key,
        subjectCode: m.subject_code,
        subjectName: m.subject_name,
        semester: m.semester,
        title: m.title,
        category: m.category,
        unitLabel: m.unit_label,
        fileType: m.file_type,
        fileName: m.file_name,
        summary: m.content_summary,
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
        setExamTab(target.subTab as any);
      }
    }
  }

  async function handleMarkRead(id: number) {
    try {
      await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: 1 } : n)));
    } catch {
      // Ignore transient error
    }
  }

  function handleDownloadAttendanceReport() {
    if (!attendance) return;
    const rows: string[][] = [
      ['Student Name', session.name],
      ['Register Number', profile?.registerNumber || '-'],
      ['Department', home?.department || '-'],
      ['Overall Attendance %', `${Number(attendance.pct).toFixed(1)}%`],
      ['Present Days', String(attendance.present)],
      ['Absent Days', String(attendance.absent)],
      ['Leave / On Duty', `${attendance.leave} / ${attendance.od}`],
      ['Total Working Days', String(attendance.total)],
      [],
      ['Subject Code', 'Subject Name', 'Attended', 'Conducted', 'Percentage', 'Eligibility'],
      ...(subjectAttendance?.subjects ?? []).map((s: any) => [
        s.code,
        s.name,
        String(s.attended),
        String(s.conducted),
        `${s.pct}%`,
        s.status,
      ]),
    ];
    downloadCsvRows(`attendance-report-${profile?.registerNumber || 'student'}.csv`, rows);
  }

  function handleDownloadFeeReceipt() {
    if (!fees) return;
    const p = fees.particulars ?? {
      tuitionFee: Math.round((fees.total || 0) * 0.6),
      developmentFee: Math.round((fees.total || 0) * 0.2),
      otherFee: Math.max(0, (fees.total || 0) - Math.round((fees.total || 0) * 0.6) - Math.round((fees.total || 0) * 0.2)),
      totalAmount: fees.total || 0,
    };
    const rows: string[][] = [
      ['SMART BYTE COLLEGE - OFFICIAL FEE RECEIPT SUMMARY'],
      ['Student Name', session.name],
      ['Register Number', profile?.registerNumber || '-'],
      ['Department', home?.department || '-'],
      ['Academic Year', home?.academicYear || '-'],
      [],
      ['Fee Particular', 'Amount (INR)'],
      ['Tuition Fee', String(p.tuitionFee)],
      ['Development Fee', String(p.developmentFee)],
      ['Library, Lab & Others', String(p.otherFee)],
      ['Total Fee', String(fees.total)],
      ['Paid Amount', String(fees.paid)],
      ['Pending Balance', String(fees.pending)],
      [],
      ['Payment Date', 'Description', 'Amount (INR)'],
      ...(fees.payments ?? []).map((pay: any) => [pay.paid_on, pay.note || 'Fee Payment', String(pay.amount)]),
    ];
    downloadCsvRows(`fee-receipt-${profile?.registerNumber || 'student'}.csv`, rows);
  }

  const unifiedNotifications = useMemo<UnifiedNotificationItem[]>(() => {
    const personal: UnifiedNotificationItem[] = notifications.map((n) => ({
      id: n.id,
      title: n.title,
      body: n.body,
      createdAt: String(n.created_at ?? '').slice(0, 16),
      category: /fee|exam|arrear|due|alert|leave/i.test(`${n.title} ${n.body} ${n.notif_type ?? ''}`) ? 'important' : 'updates',
      kindLabel:
        n.notif_type === 'fee_reminder' || /fee/i.test(n.title)
          ? 'Fee Reminder'
          : n.notif_type === 'exam' || /exam/i.test(n.title)
            ? 'Exam Alert'
            : n.notif_type === 'question_paper'
              ? 'Question Paper'
              : n.notif_type === 'material'
                ? 'Study Material'
                : 'Personal Notice',
      isRead: Boolean(n.is_read),
      canMarkRead: true,
    }));
    const news: UnifiedNotificationItem[] = announcements.map((a) => ({
      id: `ann-${a.id}`,
      title: a.title,
      body: a.body,
      createdAt: String(a.created_at ?? '').slice(0, 10) || 'Recent',
      category: /exam|fee|schedule|urgent|last date/i.test(`${a.title} ${a.body}`) ? 'important' : 'updates',
      kindLabel: a.category
        ? `${a.category} Notice`
        : a.scope === 'college'
          ? 'College Notice'
          : 'Department Notice',
    }));
    const calItems: UnifiedNotificationItem[] = calendar.map((c) => ({
      id: `cal-${c.id}`,
      title: c.title,
      body: c.description || 'Academic calendar event scheduled.',
      createdAt: String(c.event_date ?? ''),
      category: /exam|test/i.test(`${c.title} ${c.event_type}`) ? 'important' : 'updates',
      kindLabel: c.event_type || 'Academic Calendar',
    }));
    return [...personal, ...news, ...calItems];
  }, [notifications, announcements, calendar]);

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
    const filtered = marksSemFilter === 'all' ? marks : marks.filter((m) => String(m.semester) === marksSemFilter);
    const map = new Map<string, { code: string; name: string; semester: number; items: any[]; total: number; maxTotal: number }>();
    for (const m of filtered) {
      const key = `${m.code}-${m.semester ?? ''}`;
      const bucket: { code: string; name: string; semester: number; items: any[]; total: number; maxTotal: number } = map.get(key) ?? {
        code: m.code,
        name: m.name,
        semester: Number(m.semester ?? home?.semester ?? 5),
        items: [],
        total: 0,
        maxTotal: 0,
      };
      bucket.items.push(m);
      bucket.total += Number(m.marks ?? 0);
      bucket.maxTotal += Number(m.max_marks ?? 0);
      map.set(key, bucket);
    }
    return { filtered, groups: Array.from(map.values()) };
  }, [marks, marksSemFilter, home?.semester]);

  const pendingArrears = arrears.filter((a) => a.status === 'pending').length;
  const unreadNotifs = notifications.filter((n) => !n.is_read).length;
  const attPct = attendance ? Number(attendance.pct) : 0;
  const marksAvg = useMemo(() => {
    if (marks.length === 0) return null;
    const valid = marks.filter((m) => Number(m.max_marks) > 0);
    if (valid.length === 0) return null;
    const sum = valid.reduce((acc, m) => acc + (Number(m.marks) / Number(m.max_marks)) * 100, 0);
    return `${Math.round(sum / valid.length)}%`;
  }, [marks]);

  return (
    <PortalShell
      session={{
        name: session.name,
        role: 'student',
        subtitle: `${profile?.registerNumber || ''} · ${home?.department || 'Student'}`,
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
          id: 'qa-search',
          label: 'Search Campus',
          icon: <Search className="w-4 h-4" />,
          onClick: () => setSearchOpen(true),
        },
        {
          id: 'qa-campus',
          label: 'Campus & GPA Hub',
          icon: <Building2 className="w-4 h-4" />,
          onClick: () => setTab('campus'),
        },
        {
          id: 'qa-leave',
          label: 'Leave Box',
          icon: <Send className="w-4 h-4" />,
          onClick: () => {
            setTab('fees');
            setFeesTab('leaves');
          },
        },
        {
          id: 'qa-support',
          label: 'Help & Support',
          icon: <LifeBuoy className="w-4 h-4" />,
          onClick: () => setTab('support'),
        },
      ]}
    >
      {error && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="sb-card p-8 text-sm text-[#5B6B88] dark:text-slate-400">
          Loading student workspace...
        </div>
      ) : null}

      {!loading && tab === 'home' && home && (
        <div className="space-y-6">
          <RoleCurvedBanner
            role="student"
            greeting={language === 'ta' ? 'வணக்கம் மாணவர்!' : 'Hello Student!'}
            name={session.name}
            subtitle={`${home.department} · Semester ${home.semester} · Section ${home.section}`}
            unreadCount={announcements.length + unreadNotifs}
            onNotificationClick={() => setTab('notifications')}
          />

          {/* Smart Byte Hero Attendance Donut + 2x2 Action Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <button
              type="button"
              onClick={() => {
                setTab('fees');
                setFeesTab('attendance');
              }}
              className="lg:col-span-5 sb-interactive-card sb-card p-5 text-left flex items-center justify-between gap-4 cursor-pointer bg-gradient-to-br from-[#F0F9FF] via-white to-[#ECFEFF] dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/40"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                  {language === 'ta' ? 'வருகைப் பதிவு' : 'Attendance'}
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
                  setFeesTab('fees');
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
                  setExamTab('marks');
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
                  setExamTab('arrears');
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
                  setExamTab('timetable');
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
                  <h3 className="text-sm sm:text-base font-bold text-[#172554] dark:text-white">{home.college}</h3>
                </div>
                <CampusBannerIllustration className="w-full h-24 sm:h-28" />
              </div>
              <div className="lg:col-span-7 p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Class Advisor</div>
                  <div className="text-sm font-semibold text-[#172554] dark:text-slate-100 mt-0.5">{home.advisor}</div>
                </div>
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Head of Dept</div>
                  <div className="text-sm font-semibold text-[#172554] dark:text-slate-100 mt-0.5">{home.hod}</div>
                </div>
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Academic Year</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#172554] dark:text-slate-100 mt-0.5">
                    {home.academicYear}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#5B6B88] dark:text-slate-400">Current GPA / CGPA</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-[#0284C7] dark:text-sky-400 mt-0.5">
                    {resultsData ? `${resultsData.gpa} / ${resultsData.cgpa}` : '--'}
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
              setExamTab('timetable');
            }}
          />

          {fees && fees.pending > 0 && (
            <div className="sb-card p-4 bg-gradient-to-r from-amber-50 to-orange-50 dark:from-amber-950/40 dark:to-orange-950/30 border border-amber-200 dark:border-amber-800/70 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-amber-800 dark:text-amber-300">
                    Fees Reminder
                  </div>
                  <div className="text-sm font-bold text-[#172554] dark:text-white">
                    Pending: {formatRupee(fees.pending)}
                    {(fees.due ?? fees.due_date) ? ` · Due by ${fees.due ?? fees.due_date}` : ''}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTab('fees');
                  setFeesTab('fees');
                }}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
              >
                View Fee Details
              </button>
            </div>
          )}

          {/* Students Leave Box -> sends directly to Staff Leave Box */}
          <section className="sb-card p-5 space-y-3 border border-sky-200/80 dark:border-sky-800/60">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Send className="w-4 h-4 text-[#0284C7] dark:text-sky-400" aria-hidden="true" />
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                  Students Leave Box — Inform Staff
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTab('fees');
                  setFeesTab('leaves');
                }}
                className="text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
              >
                History ({leaves.length})
              </button>
            </div>
            {leaveStatusMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                {leaveStatusMsg}
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {['Medical Leave', 'Family Function', 'On Duty (Event)', 'Personal Work'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLeaveReason(preset)}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-sky-100 dark:hover:bg-sky-900/40 text-[11px] font-semibold text-[#172554] dark:text-slate-200 cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
            <form onSubmit={handleApplyLeave} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">From Date</label>
                <input
                  type="date"
                  value={fromDate}
                  onChange={(e) => setFromDate(e.target.value)}
                  required
                  className="w-full px-2.5 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">To Date</label>
                <input
                  type="date"
                  value={toDate}
                  onChange={(e) => setToDate(e.target.value)}
                  required
                  className="w-full px-2.5 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">Reason for Staff</label>
                <input
                  type="text"
                  value={leaveReason}
                  onChange={(e) => setLeaveReason(e.target.value)}
                  placeholder="Enter leave reason..."
                  required
                  className="w-full px-2.5 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full px-3 py-2 rounded-xl bg-role-student text-white text-xs font-bold cursor-pointer"
                >
                  Send to Staff
                </button>
              </div>
            </form>
          </section>

          <section id="local-student-announcements" className="sb-card p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                {language === 'ta' ? 'கல்லூரி செய்திகள்' : 'College News & Department Updates'}
              </h3>
              <button
                type="button"
                onClick={() => setTab('notifications')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
              >
                <span>View All</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {announcements.length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">No announcements published yet.</p>
            ) : (
              <div className="space-y-2.5">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/50 text-[10px] font-bold uppercase text-[#0284C7] dark:text-sky-300">
                          {a.category || (a.scope === 'college' ? 'College' : 'Department')}
                        </span>
                        <span className="text-sm font-semibold text-[#172554] dark:text-slate-100">{a.title}</span>
                      </div>
                      <span className="text-[11px] text-[#5B6B88] dark:text-slate-400">{a.published_by}</span>
                    </div>
                    <p className="mt-1 text-xs text-[#5B6B88] dark:text-slate-300 leading-relaxed">{a.body}</p>
                  </div>
                ))}
              </div>
            )}
          </section>

          {extraInfo.length > 0 && (
            <section className="sb-card p-5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Campus Facilities &amp; Information</h3>
                <button
                  type="button"
                  onClick={() => setTab('campus')}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0284C7] dark:text-sky-400 hover:underline cursor-pointer"
                >
                  <span>Open Campus Hub &amp; GPA Tool</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {extraInfo.slice(0, 3).map((info) => (
                  <div key={info.id} className="py-3 first:pt-1 last:pb-0">
                    <div className="text-[11px] font-bold text-[#0284C7] dark:text-sky-400 uppercase tracking-wider">
                      {info.category}
                    </div>
                    <div className="text-sm font-semibold text-[#172554] dark:text-slate-100 mt-0.5">{info.title}</div>
                    <p className="text-xs text-[#5B6B88] dark:text-slate-300 mt-1">{info.content}</p>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {!loading && tab === 'campus' && home && (
        <CampusInfoHub
          mode="student"
          collegeName={home.college}
          collegeCode={home.collegeCode}
          departmentName={home.department}
          advisorName={home.advisor}
          hodName={home.hod}
          semester={home.semester}
          directory={directory}
          extraInfo={extraInfo}
          marks={marks}
          priorGpa={resultsData?.cgpa}
        />
      )}

      {!loading && tab === 'notifications' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#172554] dark:text-white">
                Notice Board &amp; Notifications
              </h2>
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                College announcements, department notices, examination alerts &amp; fee reminders
              </p>
            </div>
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
          <NotificationsPanel
            items={filteredNoticeBoardItems}
            onMarkRead={(id) => {
              if (typeof id === 'number') {
                void handleMarkRead(id);
              }
            }}
          />
        </div>
      )}

      {!loading && tab === 'profile' && profile && (
        <div className="space-y-6">
          <div className="bg-role-student rounded-[26px] p-6 text-white shadow-md">
            <h2 className="font-display text-2xl font-extrabold text-white">{profile.name}</h2>
            <p className="text-xs text-sky-100 font-mono mt-1">Register No: {profile.registerNumber}</p>
            <p className="text-xs text-sky-100 mt-0.5">
              {profile.college} · {profile.department}
            </p>
          </div>

          <div className="sb-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Semester</div>
              <div className="font-semibold text-[#172554] dark:text-white mt-0.5">Semester {profile.semester}</div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Academic Year</div>
              <div className="font-semibold text-[#172554] dark:text-white mt-0.5">{profile.academicYear}</div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Mobile</div>
              <div className="font-mono text-[#172554] dark:text-white mt-0.5">{profile.mobile || '-'}</div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Class Advisor</div>
              <div className="font-semibold text-[#172554] dark:text-white mt-0.5">{profile.advisor}</div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">HOD</div>
              <div className="font-semibold text-[#172554] dark:text-white mt-0.5">{profile.hod}</div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Email</div>
              <div className="text-[#172554] dark:text-white mt-0.5 break-all">{profile.email || '-'}</div>
            </div>
          </div>

          <section className="sb-card p-5">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white mb-3">
              Department Roster ({profile.classmates?.length ?? 0})
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
              {(profile.classmates ?? []).map((mate: string, i: number) => (
                <div
                  key={`${mate}-${i}`}
                  className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs font-medium text-[#172554] dark:text-slate-200 truncate"
                >
                  {mate}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {!loading && tab === 'fees' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['attendance', 'Attendance Details'],
                  ['fees', 'Fees Payment'],
                  ['leaves', 'Leave Requests'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFeesTab(k)}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    feesTab === k
                      ? 'bg-role-student text-white shadow-xs'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <PrintButton onClick={() => window.print()} />
          </div>

          {feesTab === 'attendance' && attendance && (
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
                    Leave: {attendance.leave} · On Duty: {attendance.od}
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
                      Calculated from verified daily attendance entries
                    </p>
                  </div>
                  <MonthlyAttendanceBarChart data={attendance.monthly ?? []} />
                </div>
              </div>

              {subjectAttendance?.subjects && (
                <div className="sb-card p-5 space-y-3">
                  <h3 className="text-base font-bold text-[#172554] dark:text-white">Subject-wise Attendance</h3>
                  <div className="overflow-x-auto">
                    <table>
                      <thead>
                        <tr>
                          <th className="text-left p-2">Subject</th>
                          <th className="text-right p-2">Attended / Total</th>
                          <th className="text-right p-2">Percentage</th>
                          <th className="text-right p-2">Eligibility</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subjectAttendance.subjects.map((sub: any) => (
                          <tr key={sub.code} className="text-xs">
                            <td className="p-2.5 text-[#172554] dark:text-slate-100">
                              <span className="font-mono font-bold">{sub.code}</span> · {sub.name}
                            </td>
                            <td className="p-2.5 text-right font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">
                              {sub.attended} / {sub.conducted}
                            </td>
                            <td className="p-2.5 text-right font-mono font-bold tabular-nums text-[#172554] dark:text-white">
                              {sub.pct}%
                            </td>
                            <td className="p-2.5 text-right font-bold">
                              <span className={sub.pct >= 75 ? 'text-[#16A34A]' : 'text-[#DC2626]'}>
                                {sub.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {feesTab === 'fees' && fees && (
            <div className="space-y-5">
              <FeeParticularsCard
                total={fees.total}
                paid={fees.paid}
                pending={fees.pending}
                due={fees.due ?? fees.due_date ?? null}
                academicYear={home?.academicYear}
                particulars={fees.particulars}
                onDownloadReceipt={handleDownloadFeeReceipt}
              />

              <div className="sb-card p-5 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#5B6B88] dark:text-slate-400">
                  Payment History
                </h4>
                {(fees.payments ?? []).length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">No payments recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {(fees.payments ?? []).map((p: any) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#172554] dark:text-slate-100">{p.note || 'Fee Payment'}</div>
                          <div className="text-[#5B6B88] dark:text-slate-400 font-mono">{p.paid_on}</div>
                        </div>
                        <div className="font-bold text-[#16A34A] tabular-nums">{formatRupee(p.amount)}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {feesTab === 'leaves' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <form onSubmit={handleApplyLeave} className="lg:col-span-5 sb-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Apply for Leave / OD</h3>
                {leaveStatusMsg && (
                  <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{leaveStatusMsg}</span>
                  </div>
                )}
                <div>
                  <label htmlFor="lv-from" className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">
                    From Date
                  </label>
                  <input id="lv-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-full px-3 py-2 text-xs" />
                </div>
                <div>
                  <label htmlFor="lv-to" className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">
                    To Date
                  </label>
                  <input id="lv-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-full px-3 py-2 text-xs" />
                </div>
                <div>
                  <label htmlFor="lv-reason" className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">
                    Reason
                  </label>
                  <textarea
                    id="lv-reason"
                    rows={3}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Reason for leave..."
                    className="w-full px-3 py-2 text-xs"
                  />
                </div>
                <button type="submit" className="w-full py-2.5 rounded-xl bg-role-student text-white text-xs font-bold cursor-pointer">
                  Submit Leave Request
                </button>
              </form>

              <div className="lg:col-span-7 sb-card p-5 space-y-3">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Leave History</h3>
                {leaves.length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">No leave applications yet.</p>
                ) : (
                  <div className="space-y-2">
                    {leaves.map((lv) => (
                      <div key={lv.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs">
                        <div>
                          <div className="font-semibold text-[#172554] dark:text-slate-100">{lv.reason}</div>
                          <div className="text-[#5B6B88] dark:text-slate-400 font-mono">
                            {lv.from_date} to {lv.to_date}
                          </div>
                        </div>
                        <span className="font-bold uppercase text-[#0284C7] dark:text-sky-400">
                          {lv.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'exams' && (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['marks', 'Marks'],
                ['results', 'Semester Results & GPA'],
                ['arrears', 'Arrears'],
                ['exams', 'Exam Schedule'],
                ['timetable', 'Class Timetable'],
                ['assignments', 'Assignments'],
                ['materials', 'Study Materials'],
                ['certificates', 'Certificates'],
                ['calendar', 'Calendar'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setExamTab(k)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                  examTab === k
                    ? 'bg-role-student text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="sb-card p-5">
            {examTab === 'marks' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                      Subject-wise Internal Marks &amp; Semester Performance
                    </h3>
                    <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                      Test-wise breakdown and cumulative total per subject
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
                              {it.assessment}: {it.marks}/{it.max_marks} ({it.grade || '-'})
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {marksSummaryBySubject.filtered.length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">No marks uploaded for this selection yet.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table>
                      <thead>
                        <tr>
                          <th className="text-left p-2">Subject</th>
                          <th className="text-left p-2">Sem</th>
                          <th className="text-left p-2">Test / Assessment</th>
                          <th className="text-right p-2">Score</th>
                          <th className="text-right p-2">Grade</th>
                        </tr>
                      </thead>
                      <tbody>
                        {marksSummaryBySubject.filtered.map((m) => (
                          <tr key={m.id}>
                            <td className="p-2 text-xs text-[#172554] dark:text-slate-100">
                              <span className="font-mono font-bold">{m.code}</span> · {m.name}
                            </td>
                            <td className="p-2 text-xs font-mono text-[#5B6B88] dark:text-slate-400">
                              {m.semester ?? home?.semester ?? '-'}
                            </td>
                            <td className="p-2 text-xs text-[#5B6B88] dark:text-slate-300">{m.assessment}</td>
                            <td className="p-2 text-xs text-right font-mono tabular-nums text-[#172554] dark:text-slate-100">
                              {m.marks}/{m.max_marks}
                            </td>
                            <td className="p-2 text-xs text-right font-bold text-[#0284C7] dark:text-sky-400">{m.grade || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {examTab === 'results' && resultsData && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                    <div className="text-xs text-[#5B6B88] dark:text-slate-400">Semester GPA</div>
                    <div className="text-xl font-extrabold font-mono tabular-nums text-[#0284C7] dark:text-sky-400 mt-0.5">
                      {resultsData.gpa}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                    <div className="text-xs text-[#5B6B88] dark:text-slate-400">Cumulative CGPA</div>
                    <div className="text-xl font-extrabold font-mono tabular-nums text-[#16A34A] mt-0.5">
                      {resultsData.cgpa}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                    <div className="text-xs text-[#5B6B88] dark:text-slate-400">Standing Arrears</div>
                    <div className="text-xl font-extrabold font-mono tabular-nums text-[#172554] dark:text-white mt-0.5">
                      {resultsData.pendingArrears}
                    </div>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table>
                    <thead>
                      <tr>
                        <th className="text-left p-2">Subject</th>
                        <th className="text-left p-2">Assessment</th>
                        <th className="text-right p-2">Marks</th>
                        <th className="text-right p-2">Grade</th>
                        <th className="text-right p-2">Result</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(resultsData.results ?? []).map((r: any) => (
                        <tr key={r.id} className="text-xs">
                          <td className="p-2 text-[#172554] dark:text-slate-100">
                            <span className="font-mono font-bold">{r.code}</span> · {r.name}
                          </td>
                          <td className="p-2 text-[#5B6B88] dark:text-slate-300">{r.assessment}</td>
                          <td className="p-2 text-right font-mono tabular-nums">{r.marks}/{r.max_marks}</td>
                          <td className="p-2 text-right font-bold">{r.grade}</td>
                          <td className={`p-2 text-right font-bold ${r.result === 'PASS' ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
                            {r.result}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {examTab === 'arrears' && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white mb-2">Arrear Records</h3>
                {arrears.length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">No arrears on record.</p>
                ) : (
                  arrears.map((a) => (
                    <div key={a.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                      <div className="text-[#172554] dark:text-slate-100">
                        <span className="font-mono font-bold">{a.code}</span> · {a.name} (Sem {a.semester})
                      </div>
                      <span className={`font-bold uppercase ${a.status === 'cleared' ? 'text-[#16A34A]' : 'text-[#F59E0B]'}`}>
                        {a.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {examTab === 'exams' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                    Exam Schedule &amp; Examination Rooms
                  </h3>
                  <select
                    aria-label="Filter exam schedule by semester"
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
                {exams
                  .filter((ex) => examSemFilter === 'all' || String(ex.semester) === examSemFilter)
                  .map((ex) => (
                    <div
                      key={ex.id}
                      className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#172554] dark:text-slate-100">
                            {ex.code} · {ex.name}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-bold text-[10px]">
                            Sem {ex.semester}
                          </span>
                        </div>
                        <div className="text-[#5B6B88] dark:text-slate-400 flex flex-wrap items-center gap-2">
                          <span>{ex.exam_type} · {ex.session}</span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold">
                            <MapPin className="w-3 h-3" aria-hidden="true" />
                            <span>Room: {ex.room || 'Hall A'}</span>
                          </span>
                        </div>
                      </div>
                      <div className="font-mono font-bold text-[#172554] dark:text-white">{ex.date}</div>
                    </div>
                  ))}
              </div>
            )}

            {examTab === 'timetable' && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white mb-2">Weekly Class Timetable</h3>
                {timetable.map((t) => (
                  <div key={t.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
                    <div className="text-[#172554] dark:text-slate-100">
                      <span className="font-bold">{t.day_of_week}</span> · P{t.period_number} ({t.time_slot})
                    </div>
                    <div className="text-[#5B6B88] dark:text-slate-300">
                      <span className="font-mono font-bold text-[#172554] dark:text-white">{t.subject_code}</span> · {t.subject_name} ({t.room})
                    </div>
                  </div>
                ))}
              </div>
            )}

            {examTab === 'assignments' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#172554] dark:text-white">Assignments &amp; Submissions</h3>
                  {assignMsg && (
                    <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">{assignMsg}</span>
                  )}
                </div>
                {assignments.map((a) => {
                  const status = String(a.submission_status || 'pending');
                  return (
                    <div
                      key={a.id}
                      className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-[#172554] dark:text-slate-100">
                            {a.subject_code} · {a.title}
                          </span>
                          <span className="ml-2 px-2 py-0.5 rounded-md bg-slate-200 dark:bg-slate-700 font-bold uppercase text-[10px]">
                            {status}
                          </span>
                        </div>
                        <span className="font-mono text-[#F59E0B] font-semibold">Due: {a.due_date}</span>
                      </div>
                      <p className="text-[#5B6B88] dark:text-slate-400">{a.description}</p>

                      {a.submitted_file_name && (
                        <div className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-[#0284C7] dark:text-sky-400">
                            Uploaded: {a.submitted_file_name}
                          </span>
                          {status === 'evaluated' && (
                            <span className="font-bold text-emerald-600 dark:text-emerald-400">
                              Score: {a.marks}/{a.max_marks} {a.remarks ? `· "${a.remarks}"` : ''}
                            </span>
                          )}
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-1">
                        <input
                          type="text"
                          value={assignSubmitFiles[a.id] ?? a.submitted_file_name ?? ''}
                          onChange={(e) => setAssignSubmitFiles((prev) => ({ ...prev, [a.id]: e.target.value }))}
                          placeholder={`${profile?.registerNumber || '21CS001'}_${a.subject_code}.pdf`}
                          className="sm:col-span-5 px-3 py-1.5 text-xs font-mono"
                        />
                        <input
                          type="text"
                          value={assignSubmitNotes[a.id] ?? ''}
                          onChange={(e) => setAssignSubmitNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                          placeholder="Submission note (optional)"
                          className="sm:col-span-4 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleSubmitAssignment(a.id)}
                          className="sm:col-span-3 py-1.5 px-3 rounded-lg bg-role-student text-white font-bold cursor-pointer"
                        >
                          {a.submitted_file_name ? 'Resubmit File' : 'Submit Assignment'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {examTab === 'materials' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span>Study Materials, Unit Notes &amp; Question Papers</span>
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

                {materials
                  .filter((m) => materialCatFilter === 'all' || (m.category || 'Material') === materialCatFilter)
                  .map((m) => {
                    const dlKey = `local-mat-${m.id}`;
                    const saved = downloadedIds.has(dlKey) || isItemDownloaded(dlKey);
                    return (
                      <div
                        key={m.id}
                        className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#172554] dark:text-slate-100">{m.title}</span>
                            <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 font-bold text-[10px]">
                              {m.category || 'Material'}
                            </span>
                            {m.unit_label && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-[10px] font-semibold">
                                {m.unit_label}
                              </span>
                            )}
                          </div>
                          <div className="text-[#5B6B88] dark:text-slate-400 mt-0.5">
                            <span className="font-mono font-semibold">{m.subject_code}</span> · {m.content_summary || m.file_name}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="font-mono font-bold text-[#0284C7] dark:text-sky-400">{m.file_type}</span>
                          {saved ? (
                            <button
                              type="button"
                              onClick={() => setTab('downloads')}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Open Offline</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleDownloadOffline(m)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-role-student text-white font-bold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Download</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}

            {examTab === 'certificates' && (
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white mb-2 flex items-center gap-1.5">
                  <Award className="w-4 h-4" aria-hidden="true" />
                  <span>Issued Certificates</span>
                </h3>
                {certificates.length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">No certificates issued yet.</p>
                ) : (
                  certificates.map((c) => (
                    <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between">
                      <div>
                        <div className="font-bold text-[#172554] dark:text-slate-100">{c.title}</div>
                        <div className="text-[#5B6B88] dark:text-slate-400">
                          {c.category} · Ref: {c.reference_code}
                        </div>
                      </div>
                      <span className="font-mono text-[#172554] dark:text-white">{c.issued_on}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {examTab === 'calendar' && (
              <div className="space-y-3">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-1.5">
                  <CalendarDays className="w-4 h-4" aria-hidden="true" />
                  <span>College Working Days, Holidays &amp; Academic Calendar</span>
                </h3>
                <div className="grid grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800">
                    <div className="text-[#5B6B88] dark:text-slate-400">Working / Academic</div>
                    <div className="text-lg font-extrabold text-[#0284C7] dark:text-sky-400">
                      {calendar.filter((c) => c.event_type === 'Academic').length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800">
                    <div className="text-[#5B6B88] dark:text-slate-400">Holidays</div>
                    <div className="text-lg font-extrabold text-rose-600 dark:text-rose-400">
                      {calendar.filter((c) => c.event_type === 'Holiday').length}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800">
                    <div className="text-[#5B6B88] dark:text-slate-400">Events &amp; Exams</div>
                    <div className="text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
                      {calendar.filter((c) => c.event_type === 'Event' || c.event_type === 'Exam').length}
                    </div>
                  </div>
                </div>
                {calendar.map((c) => (
                  <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-[#172554] dark:text-slate-100">{c.title}</span>
                        <span className="px-2 py-0.5 rounded-md bg-slate-200/80 dark:bg-slate-700 text-[10px] font-bold">
                          {c.event_type}
                        </span>
                      </div>
                      <div className="text-[#5B6B88] dark:text-slate-400 mt-0.5">{c.description}</div>
                    </div>
                    <span className="font-mono font-bold text-[#172554] dark:text-white shrink-0">{c.event_date}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!loading && tab === 'downloads' && (
        <DownloadManagerPanel
          activeDownloadTitle={dlTitle}
          activeProgress={dlProgress}
          onBrowseMaterials={() => {
            setTab('exams');
            setExamTab('materials');
          }}
        />
      )}

      {!loading && tab === 'chatbyet' && (
        <ChatbyetHub session={session} onDataMutated={loadAll} />
      )}

      {!loading && tab === 'support' && (
        <HelpSupportPanel mode="local" role="student" />
      )}

      {!loading && tab === 'settings' && (
        <PortalSettingsPanel
          name={session.name}
          subtitle={`${profile?.registerNumber || ''} · ${home?.department || 'Student'}`}
          roleLabel="Student"
          onOpenProfile={() => setTab('profile')}
          onOpenSecurity={() => setTab('security')}
          onLogout={onLogout}
        />
      )}

      {!loading && tab === 'security' && (
        <SecuritySettingsPanel role="student" userName={session.name} onLogout={onLogout} />
      )}

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        role="student"
        mode="local"
        onNavigate={handleSearchNavigate}
      />
    </PortalShell>
  );
}
