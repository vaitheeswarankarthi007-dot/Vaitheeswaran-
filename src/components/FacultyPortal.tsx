import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowRight,
  Award,
  Building2,
  CalendarDays,
  CheckCircle2,
  CheckSquare,
  Download,
  FileSpreadsheet,
  Home,
  Inbox,
  LifeBuoy,
  Plus,
  Search,
  Settings,
  Upload,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { downloadCsvRows } from '../lib/api';
import { todayYmd } from '../lib/collegeRules';
import {
  addStudentByStaff,
  getAttendanceForDate,
  getStudentFullRecord,
  listDepartmentLeavesForStaff,
  listStaffStudents,
  loadDepartmentContentForScope,
  publishAnnouncement,
  saveDailyAttendance,
  type AppUserProfile,
  type StudentRecord,
} from '../lib/firestoreStore';
import { BulkImportModal } from './BulkImportModal';
import { CampusInfoHub, TodayScheduleCard } from './CampusInfoHub';
import { FacultyAcademicsPanel } from './FacultyAcademicsPanel';
import { GlobalSearchModal, type SearchJumpTarget } from './GlobalSearchModal';
import { HelpSupportPanel } from './HelpSupportPanel';
import { PortalShell, type NavItem } from './PortalShell';
import { RoleCurvedBanner, useUiLanguage } from './PortalVisuals';
import { SettingsView } from './SettingsView';
import { StudentRecordEditor } from './StudentRecordEditor';
import { TemplatesTab } from './TemplatesTab';

interface FacultyPortalProps {
  firebaseUser: User;
  profile: AppUserProfile;
  onProfileUpdated: (next: AppUserProfile) => void;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Home', icon: <Home className="w-4 h-4" /> },
  { id: 'students', label: 'Students', icon: <Users className="w-4 h-4" /> },
  { id: 'attendance', label: 'Attendance', icon: <CheckSquare className="w-4 h-4" /> },
  { id: 'campus', label: 'Campus Hub', shortLabel: 'Campus', icon: <Building2 className="w-4 h-4" /> },
  { id: 'templates', label: 'Templates', icon: <FileSpreadsheet className="w-4 h-4" /> },
  { id: 'support', label: 'Help & Support', shortLabel: 'Help', icon: <LifeBuoy className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

export function FacultyPortal({
  firebaseUser,
  profile,
  onProfileUpdated,
  onLogout,
}: FacultyPortalProps) {
  const { language } = useUiLanguage();
  const [tab, setTab] = useState('home');
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [pendingLeavesCount, setPendingLeavesCount] = useState(0);
  const [content, setContent] = useState<Awaited<ReturnType<typeof loadDepartmentContentForScope>> | null>(null);

  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [search, setSearch] = useState('');
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);

  const [stName, setStName] = useState('');
  const [stReg, setStReg] = useState('');
  const [stSem, setStSem] = useState('');
  const [stYear, setStYear] = useState('');
  const [stSection, setStSection] = useState('A');
  const [stMobile, setStMobile] = useState('');
  const [stEmail, setStEmail] = useState('');

  const [attDate, setAttDate] = useState(todayYmd());
  const [attStatuses, setAttStatuses] = useState<Record<string, string>>({});

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annCategory, setAnnCategory] = useState('Academic');
  const [annSection, setAnnSection] = useState('All');

  const [searchOpen, setSearchOpen] = useState(false);
  const [acadJumpSub, setAcadJumpSub] = useState<'leaves' | 'exams' | 'timetable' | 'assignments' | 'materials' | 'calendar' | 'extra' | undefined>(undefined);
  const [attMode, setAttMode] = useState<'mark' | 'report'>('mark');
  const [attPeriod, setAttPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [cloudAttReport, setCloudAttReport] = useState<Array<{ registerNumber: string; name: string; semester: number; present: number; absent: number; leave: number; od: number; totalDays: number; pct: number }>>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    setError(null);
    try {
      const stList = await listStaffStudents(profile.uid);
      setStudents(stList);

      const [leaves, deptContent] = await Promise.all([
        listDepartmentLeavesForStaff(stList),
        loadDepartmentContentForScope({
          createdBy: profile.uid,
          departmentLower: profile.departmentLower || 'general',
          collegeKey: profile.collegeKey || 'campus',
        }),
      ]);
      setPendingLeavesCount(leaves.filter((l) => l.status === 'pending').length);
      setContent(deptContent);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load faculty workspace.');
    } finally {
      setLoading(false);
    }
  }

  async function loadAttendance(dateStr: string, studentList: StudentRecord[]) {
    if (studentList.length === 0) {
      setAttStatuses({});
      return;
    }
    const existing = await getAttendanceForDate(
      studentList.map((s) => s.registerNumber),
      dateStr
    );
    const next: Record<string, string> = {};
    for (const st of studentList) {
      next[st.registerNumber] = existing[st.registerNumber] ?? 'P';
    }
    setAttStatuses(next);
  }

  useEffect(() => {
    loadAll();
  }, [profile.uid, profile.departmentLower, profile.collegeKey]);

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
    if (tab !== 'attendance' || attMode !== 'report' || students.length === 0) return;
    const daysBack = attPeriod === 'daily' ? 0 : attPeriod === 'weekly' ? 6 : 29;
    const endDate = new Date(`${attDate}T00:00:00`);
    const startDate = new Date(endDate.getTime() - daysBack * 86400000);
    const fromYmd = startDate.toISOString().slice(0, 10);
    Promise.all(
      students.slice(0, 50).map(async (st) => {
        const rec = await getStudentFullRecord(st.registerNumber, st.collegeKey || profile.collegeKey || 'campus');
        const entries = rec.attendance.recent.filter((e) => e.date >= fromYmd && e.date <= attDate);
        const present = entries.filter((e) => e.status === 'P').length;
        const absent = entries.filter((e) => e.status === 'A').length;
        const leave = entries.filter((e) => e.status === 'L').length;
        const od = entries.filter((e) => e.status === 'OD').length;
        const hd = entries.filter((e) => e.status === 'HD').length;
        const totalDays = entries.length;
        const pct = totalDays > 0 ? Math.round(((present + od + hd * 0.5) / totalDays) * 100) : 0;
        return { registerNumber: st.registerNumber, name: st.name, semester: st.semester, present, absent, leave, od, totalDays, pct };
      })
    )
      .then(setCloudAttReport)
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to generate attendance report.');
      });
  }, [tab, attMode, attPeriod, attDate, students, profile.collegeKey]);

  useEffect(() => {
    loadAttendance(attDate, students).catch((err: unknown) => {
      setError(err instanceof Error ? err.message : 'Unable to load attendance.');
    });
  }, [attDate, students]);

  async function handleAddStudent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await addStudentByStaff(profile, {
        name: stName,
        registerNumber: stReg,
        semester: Number(stSem),
        academicYear: stYear,
        section: stSection,
        mobile: stMobile,
        email: stEmail,
      });
      setStName('');
      setStReg('');
      setStSem('');
      setStYear('');
      setStMobile('');
      setStEmail('');
      setShowAddStudent(false);
      setNotice('Student added to Cloud Firestore. They can now verify access using Class Advisor, Department, and HOD names.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to add student.');
    }
  }

  async function handleSaveAttendance() {
    setError(null);
    setNotice(null);
    try {
      await saveDailyAttendance(profile, attDate, attStatuses);
      setNotice(`Attendance saved to Firestore for ${attDate}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save attendance.');
    }
  }

  async function handlePublishAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!annTitle.trim() || !annBody.trim()) {
      setError('Announcement title and message are required.');
      return;
    }
    try {
      await publishAnnouncement(profile, {
        title: annTitle,
        body: annBody,
        scope: 'department',
        category: annCategory,
        targetSection: annSection,
      });
      setAnnTitle('');
      setAnnBody('');
      setNotice('Department announcement published.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to publish announcement.');
    }
  }

  function handleSearchNavigate(target: SearchJumpTarget) {
    if (target.type === 'student') {
      const match = students.find(
        (s) => s.registerNumber === target.registerNumber || s.registerNumber === String(target.studentId)
      );
      setTab('students');
      if (match) setSelectedStudent(match);
      return;
    }
    if (target.subTab) {
      setTab('home');
      setAcadJumpSub(target.subTab as any);
      setTimeout(() => document.getElementById('faculty-academics')?.scrollIntoView({ behavior: 'smooth' }), 80);
    } else {
      setTab('home');
    }
  }

  const filteredStudents = students.filter((s) =>
    `${s.name} ${s.registerNumber}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <PortalShell
      session={{
        name: profile.name,
        role: 'faculty',
        subtitle: `${profile.department || 'Department'} · ${profile.collegeName || 'Campus'}`,
      }}
      portalLabel="Faculty Portal"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={(id) => {
        setTab(id);
        setSelectedStudent(null);
        setError(null);
        setNotice(null);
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
          id: 'cfqa-search',
          label: 'Search Students',
          icon: <Search className="w-4 h-4" />,
          onClick: () => setSearchOpen(true),
        },
        {
          id: 'cfqa-att',
          label: 'Mark Attendance',
          icon: <CheckSquare className="w-4 h-4" />,
          onClick: () => {
            setTab('attendance');
            setAttMode('mark');
          },
        },
        {
          id: 'cfqa-leaves',
          label: 'Staff Leave Box',
          icon: <Inbox className="w-4 h-4" />,
          onClick: () => {
            setTab('home');
            setAcadJumpSub('leaves');
            setTimeout(() => document.getElementById('faculty-academics')?.scrollIntoView({ behavior: 'smooth' }), 80);
          },
        },
        {
          id: 'cfqa-campus',
          label: 'Campus Hub',
          icon: <Building2 className="w-4 h-4" />,
          onClick: () => setTab('campus'),
        },
      ]}
      onLogout={onLogout}
    >
      {error && (
        <div role="alert" className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="sb-card p-8 text-sm text-[#5B6B88] dark:text-slate-400">
          Loading department workspace...
        </div>
      ) : null}

      {!loading && tab === 'home' && (
        <div className="space-y-6">
          <RoleCurvedBanner
            role="faculty"
            greeting={language === 'ta' ? 'வணக்கம் ஆசிரியர்!' : 'Welcome Faculty!'}
            name={profile.name}
            subtitle={`${profile.department} · Staff ID ${profile.staffId || '-'} · HOD: ${profile.hodName}`}
            unreadCount={pendingLeavesCount}
            onNotificationClick={() => document.getElementById('faculty-academics')?.scrollIntoView({ behavior: 'smooth' })}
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

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <button
              type="button"
              onClick={() => document.getElementById('faculty-academics')?.scrollIntoView({ behavior: 'smooth' })}
              className="lg:col-span-5 sb-interactive-card sb-card p-5 text-left flex items-center justify-between gap-4 cursor-pointer bg-gradient-to-br from-[#ECFDF5] via-white to-[#ECFEFF] dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/40"
            >
              <div className="space-y-1.5">
                <div className="text-xs font-bold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                  My Classes
                </div>
                <div className="font-display text-3xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                  {content?.timetable?.length ?? 0}
                </div>
                <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-300">
                  Timetable Slots · {pendingLeavesCount} Pending Leaves
                </div>
                <div className="pt-1 inline-flex items-center gap-1 text-xs font-bold text-[#059669] dark:text-emerald-400">
                  <span>Manage Academics</span>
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
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">My Students</div>
                  <div className="font-display text-xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                    {students.length}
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
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Attendance</div>
                  <div className="font-display text-base font-extrabold text-[#172554] dark:text-white">
                    Mark Daily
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
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Marks &amp; Fees</div>
                  <div className="font-display text-base font-extrabold text-[#172554] dark:text-white flex items-center gap-1">
                    <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Open Roster</span>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('templates')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Templates</div>
                  <div className="font-display text-base font-extrabold text-[#172554] dark:text-white">
                    Export Sheets
                  </div>
                </div>
              </button>
            </div>
          </div>

          <TodayScheduleCard
            slots={content?.timetable ?? []}
            title="Department Class Schedule"
            accent="faculty"
            onOpenFullTimetable={() => {
              setTab('home');
              setAcadJumpSub('timetable');
              setTimeout(() => document.getElementById('faculty-academics')?.scrollIntoView({ behavior: 'smooth' }), 80);
            }}
          />

          <div id="faculty-academics">
            <FacultyAcademicsPanel
              staff={profile}
              students={students}
              externalSubTab={acadJumpSub}
              onUpdated={() => loadAll()}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <section className="sb-card p-5">
              <h3 className="text-sm font-semibold text-[#172554] dark:text-white">Publish class / department announcement</h3>
              <form onSubmit={handlePublishAnnouncement} className="mt-3 space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={annCategory}
                    onChange={(e) => setAnnCategory(e.target.value)}
                    className="px-2.5 py-2 text-xs"
                  >
                    <option value="Academic">Academic</option>
                    <option value="Department">Department</option>
                    <option value="Examination">Examination</option>
                    <option value="Event">Event</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Section (e.g. All / A)"
                    value={annSection}
                    onChange={(e) => setAnnSection(e.target.value)}
                    className="px-2.5 py-2 text-xs"
                  />
                </div>
                <input
                  type="text"
                  placeholder="Title"
                  value={annTitle}
                  onChange={(e) => setAnnTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm"
                />
                <textarea
                  rows={3}
                  placeholder="Announcement message..."
                  value={annBody}
                  onChange={(e) => setAnnBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 px-4 text-xs font-bold text-white bg-role-faculty rounded-xl cursor-pointer"
                >
                  Publish &amp; Notify
                </button>
              </form>
            </section>

            <section className="lg:col-span-2 sb-card p-5">
              <h3 className="text-sm font-semibold text-[#172554] dark:text-white">Recent announcements</h3>
              <div className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
                {(content?.announcements ?? []).length === 0 ? (
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400 py-4">No announcements posted yet.</p>
                ) : (
                  (content?.announcements ?? []).map((a) => (
                    <div key={a.id} className="py-3">
                      <div className="flex justify-between gap-2">
                        <span className="text-sm font-semibold text-[#172554] dark:text-white">{a.title}</span>
                        <span className="text-xs font-mono text-[#5B6B88] dark:text-slate-400">{a.createdAt.slice(0, 10)}</span>
                      </div>
                      <p className="text-xs text-[#5B6B88] dark:text-slate-300 mt-1">{a.body}</p>
                    </div>
                  ))
                )}
              </div>
            </section>
          </div>
        </div>
      )}

      {!loading && tab === 'campus' && (
        <CampusInfoHub
          mode="faculty"
          collegeName={profile.collegeName || 'SMART BYTE Campus'}
          departmentName={profile.department}
          advisorName={profile.advisorName}
          hodName={profile.hodName}
          extraInfo={content?.extraInfo ?? []}
        />
      )}

      {!loading && tab === 'students' && !selectedStudent && (
        <div className="space-y-4">
          <div className="sb-card p-4 flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name or register number..."
              className="flex-1 min-w-[220px] px-3 py-2 text-sm"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowImportModal(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#172554] dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bulk Import</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAddStudent((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-role-faculty rounded-xl shadow-sm cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Add Student</span>
              </button>
            </div>
          </div>

          {showAddStudent && (
            <form
              onSubmit={handleAddStudent}
              className="sb-card p-5 space-y-3"
            >
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">
                New student records automatically inherit College (<strong>{profile.collegeName}</strong>), Department (
                <strong>{profile.department}</strong>), HOD (<strong>{profile.hodName}</strong>), and Class Advisor (
                <strong>{profile.advisorName}</strong>).
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="st-name" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    id="st-name"
                    type="text"
                    required
                    value={stName}
                    onChange={(e) => setStName(e.target.value)}
                    placeholder="Student full name"
                    className="w-full px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="st-reg" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                    Register Number
                  </label>
                  <input
                    id="st-reg"
                    type="text"
                    required
                    value={stReg}
                    onChange={(e) => setStReg(e.target.value)}
                    placeholder="e.g. 21CS001"
                    className="w-full px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div>
                  <label htmlFor="st-sem" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                    Semester
                  </label>
                  <input
                    id="st-sem"
                    type="number"
                    required
                    min={1}
                    max={12}
                    value={stSem}
                    onChange={(e) => setStSem(e.target.value)}
                    placeholder="1-12"
                    className="w-full px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="st-yr" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                    Academic Year
                  </label>
                  <input
                    id="st-yr"
                    type="text"
                    required
                    value={stYear}
                    onChange={(e) => setStYear(e.target.value)}
                    placeholder="e.g. 2025-26"
                    className="w-full px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="st-sec" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                    Section
                  </label>
                  <input
                    id="st-sec"
                    type="text"
                    value={stSection}
                    onChange={(e) => setStSection(e.target.value)}
                    placeholder="A"
                    className="w-full px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="st-mob" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                    Mobile (optional)
                  </label>
                  <input
                    id="st-mob"
                    type="tel"
                    value={stMobile}
                    onChange={(e) => setStMobile(e.target.value)}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-1.5 text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="st-email" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                    Email (optional)
                  </label>
                  <input
                    id="st-email"
                    type="email"
                    value={stEmail}
                    onChange={(e) => setStEmail(e.target.value)}
                    placeholder="student@example.edu"
                    className="w-full px-3 py-1.5 text-sm"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    className="w-full px-4 py-2 text-xs font-bold text-white bg-role-faculty rounded-xl cursor-pointer"
                  >
                    Save Student
                  </button>
                </div>
              </div>
            </form>
          )}

          <div className="sb-card overflow-x-auto">
            {filteredStudents.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5B6B88] dark:text-slate-400">
                No students in your department yet. Click <strong>Add Student</strong> or <strong>Bulk Import</strong> to create your first student record.
              </div>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Register No</th>
                    <th className="py-2.5 px-4 font-medium">Name</th>
                    <th className="py-2.5 px-4 font-medium">Department</th>
                    <th className="py-2.5 px-4 font-medium">Sem</th>
                    <th className="py-2.5 px-4 font-medium">Account</th>
                    <th className="py-2.5 px-4 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((s) => (
                    <tr key={s.registerNumber}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#172554] dark:text-slate-200">{s.registerNumber}</td>
                      <td className="py-2.5 px-4 font-medium text-[#172554] dark:text-white">{s.name}</td>
                      <td className="py-2.5 px-4 text-[#5B6B88] dark:text-slate-300">{s.department}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">{s.semester}</td>
                      <td className="py-2.5 px-4 text-xs text-[#5B6B88] dark:text-slate-400">
                        {s.accountLinked ? 'Verified & Linked' : 'Pending Verification'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(s)}
                          className="text-xs font-bold text-[#059669] dark:text-emerald-400 hover:underline cursor-pointer"
                        >
                          Open Record
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {!loading && tab === 'students' && selectedStudent && (
        <StudentRecordEditor
          staff={profile}
          student={selectedStudent}
          onBack={() => setSelectedStudent(null)}
        />
      )}

      {!loading && tab === 'attendance' && (
        <div className="space-y-4">
          <div className="inline-flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setAttMode('mark')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                attMode === 'mark' ? 'bg-role-faculty text-white' : 'text-[#5B6B88] dark:text-slate-300'
              }`}
            >
              Mark Daily
            </button>
            <button
              type="button"
              onClick={() => setAttMode('report')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                attMode === 'report' ? 'bg-role-faculty text-white' : 'text-[#5B6B88] dark:text-slate-300'
              }`}
            >
              Attendance Reports (Daily / Weekly / Monthly)
            </button>
          </div>

          {attMode === 'mark' ? (
            <div className="sb-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-3">
                  <label htmlFor="att-date" className="text-xs font-medium text-[#5B6B88] dark:text-slate-300">
                    Attendance Date
                  </label>
                  <input
                    id="att-date"
                    type="date"
                    max={todayYmd()}
                    value={attDate}
                    onChange={(e) => setAttDate(e.target.value)}
                    className="px-3 py-1.5 text-sm font-mono"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={students.length === 0}
                    onClick={() => {
                      const allP: Record<string, string> = {};
                      students.forEach((s) => {
                        allP[s.registerNumber] = 'P';
                      });
                      setAttStatuses(allP);
                    }}
                    className="px-3 py-1.5 text-xs font-medium text-[#172554] dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    Mark All Present
                  </button>
                  <button
                    type="button"
                    disabled={students.length === 0}
                    onClick={handleSaveAttendance}
                    className="px-4 py-1.5 text-xs font-bold text-white bg-role-faculty disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    Submit Attendance
                  </button>
                </div>
              </div>

              {students.length === 0 ? (
                <p className="text-sm text-[#5B6B88] dark:text-slate-400 py-4">Add students first before marking daily attendance.</p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {students.map((st) => {
                    const cur = attStatuses[st.registerNumber] ?? 'P';
                    return (
                      <div key={st.registerNumber} className="py-3 flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="text-sm font-medium text-[#172554] dark:text-white">{st.name}</div>
                          <div className="text-xs font-mono text-[#5B6B88] dark:text-slate-400">{st.registerNumber}</div>
                        </div>
                        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                          {(['P', 'A', 'L', 'OD', 'HD'] as const).map((code) => (
                            <button
                              key={code}
                              type="button"
                              onClick={() =>
                                setAttStatuses((prev) => ({ ...prev, [st.registerNumber]: code }))
                              }
                              className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                                cur === code
                                  ? code === 'P'
                                    ? 'bg-emerald-700 text-white'
                                    : code === 'A'
                                      ? 'bg-red-700 text-white'
                                      : 'bg-amber-600 text-white'
                                  : 'text-[#5B6B88] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white'
                              }`}
                            >
                              {code}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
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
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold capitalize cursor-pointer ${
                        attPeriod === p
                          ? 'bg-role-faculty text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-[#172554] dark:text-slate-200'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                  <input type="date" max={todayYmd()} value={attDate} onChange={(e) => setAttDate(e.target.value)} className="px-2.5 py-1.5 text-xs" />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsvRows(`cloud-attendance-${attPeriod}-${attDate}.csv`, [
                      ['Register No', 'Name', 'Sem', 'Present', 'Absent', 'Leave', 'OD', 'Total Days', 'Attendance %'],
                      ...cloudAttReport.map((r) => [
                        r.registerNumber,
                        r.name,
                        String(r.semester),
                        String(r.present),
                        String(r.absent),
                        String(r.leave),
                        String(r.od),
                        String(r.totalDays),
                        `${r.pct}%`,
                      ]),
                    ])
                  }
                  className="px-3 py-1.5 rounded-xl bg-role-faculty text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr>
                      <th className="text-left p-2">Student</th>
                      <th className="text-right p-2">Present</th>
                      <th className="text-right p-2">Absent</th>
                      <th className="text-right p-2">Leave</th>
                      <th className="text-right p-2">OD</th>
                      <th className="text-right p-2">%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cloudAttReport.map((r) => (
                      <tr key={r.registerNumber}>
                        <td className="p-2 text-[#172554] dark:text-white">
                          <span className="font-semibold">{r.name}</span>{' '}
                          <span className="font-mono text-[#5B6B88]">({r.registerNumber})</span>
                        </td>
                        <td className="p-2 text-right font-mono">{r.present}</td>
                        <td className="p-2 text-right font-mono">{r.absent}</td>
                        <td className="p-2 text-right font-mono">{r.leave}</td>
                        <td className="p-2 text-right font-mono">{r.od}</td>
                        <td className="p-2 text-right font-mono font-bold">{r.pct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'templates' && (
        <TemplatesTab
          students={students}
          staffList={[profile]}
          exams={content?.exams ?? []}
          collegeKey={profile.collegeKey || 'campus'}
        />
      )}

      {!loading && tab === 'support' && (
        <HelpSupportPanel
          mode="cloud"
          userId={profile.uid}
          role="faculty"
          collegeKey={profile.collegeKey || 'campus'}
        />
      )}

      {!loading && tab === 'settings' && (
        <SettingsView
          profile={profile}
          firebaseUser={firebaseUser}
          onProfileUpdated={onProfileUpdated}
          onLogout={onLogout}
        />
      )}

      {showImportModal && (
        <BulkImportModal
          staff={profile}
          existingRegisterNumbers={new Set(students.map((s) => s.registerNumber))}
          onClose={() => setShowImportModal(false)}
          onImported={() => loadAll()}
        />
      )}

      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        role="faculty"
        mode="cloud"
        cloudDataset={{
          students,
          materials: content?.materials ?? [],
          assignments: content?.assignments ?? [],
          exams: content?.exams ?? [],
          timetable: content?.timetable ?? [],
          announcements: content?.announcements ?? [],
        }}
        onNavigate={handleSearchNavigate}
      />
    </PortalShell>
  );
}
