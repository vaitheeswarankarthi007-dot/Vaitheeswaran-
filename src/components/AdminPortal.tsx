import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarRange,
  CheckCircle2,
  Database,
  FileSpreadsheet,
  LayoutDashboard,
  Newspaper,
  PieChart,
  Settings,
  ShieldAlert,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  deleteStudentAdmin,
  getCollegePolicy,
  loadAdminDashboardData,
  publishAnnouncement,
  saveCollegePolicy,
  type AppUserProfile,
  type StudentRecord,
} from '../lib/firestoreStore';
import { PortalShell, type NavItem } from './PortalShell';
import { SettingsView } from './SettingsView';
import { TemplatesTab } from './TemplatesTab';
import { StudentRecordEditor } from './StudentRecordEditor';
import { CampusBannerIllustration } from './BrandVisuals';
import {
  DatabaseSecurityInspector,
  RoleCurvedBanner,
  useUiLanguage,
  type DatabaseInfoPayload,
} from './PortalVisuals';

interface AdminPortalProps {
  profile: AppUserProfile;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'departments', label: 'Departments & College', shortLabel: 'Depts', icon: <Building2 className="w-4 h-4" /> },
  { id: 'faculty', label: 'Staff Directory', shortLabel: 'Staff', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'students', label: 'Students', shortLabel: 'Students', icon: <Users className="w-4 h-4" /> },
  { id: 'academics', label: 'Attendance Policy', shortLabel: 'Policy', icon: <CalendarRange className="w-4 h-4" /> },
  { id: 'news', label: 'College News', shortLabel: 'News', icon: <Newspaper className="w-4 h-4" /> },
  { id: 'templates', label: 'Reports & Templates', shortLabel: 'Reports', icon: <FileSpreadsheet className="w-4 h-4" /> },
  { id: 'database', label: 'Database & Security', shortLabel: 'Database', icon: <Database className="w-4 h-4" /> },
  { id: 'audit', label: 'Audit & Security', shortLabel: 'Audit', icon: <ShieldAlert className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

export function AdminPortal({ profile, onLogout }: AdminPortalProps) {
  const { language } = useUiLanguage();
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState<Awaited<ReturnType<typeof loadAdminDashboardData>> | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const [selectedCollegeKey, setSelectedCollegeKey] = useState(profile.collegeKey || 'campus');
  const [leaveAsPresent, setLeaveAsPresent] = useState(false);
  const [odAsPresent, setOdAsPresent] = useState(true);
  const [halfDayWeight, setHalfDayWeight] = useState('0.5');

  const [newsTitle, setNewsTitle] = useState('');
  const [newsBody, setNewsBody] = useState('');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const staffUsers = useMemo(
    () => (data?.users ?? []).filter((u) => u.role === 'staff'),
    [data]
  );

  const colleges = useMemo(() => {
    const map = new Map<string, string>();
    for (const st of staffUsers) {
      if (st.collegeKey && st.collegeName) map.set(st.collegeKey, st.collegeName);
    }
    for (const s of data?.students ?? []) {
      if (s.collegeKey && s.collegeName) map.set(s.collegeKey, s.collegeName);
    }
    if (map.size === 0 && profile.collegeKey) {
      map.set(profile.collegeKey, profile.collegeName || 'Institution');
    }
    return Array.from(map.entries()).map(([key, name]) => ({ key, name }));
  }, [staffUsers, data, profile]);

  const departmentSummaries = useMemo(() => {
    const counts = new Map<string, number>();
    for (const st of data?.students ?? []) {
      const k = `${st.collegeKey}|${st.departmentLower}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    return staffUsers.map((staff) => ({
      uid: staff.uid,
      collegeName: staff.collegeName || '-',
      collegeKey: staff.collegeKey || 'campus',
      department: staff.department || '-',
      hodName: staff.hodName || '-',
      advisorName: staff.advisorName || '-',
      facultyName: staff.name,
      staffId: staff.staffId || '-',
      studentCount: counts.get(`${staff.collegeKey || 'campus'}|${staff.departmentLower || ''}`) ?? 0,
    }));
  }, [staffUsers, data]);

  const firestoreSchemaInfo = useMemo<DatabaseInfoPayload | null>(() => {
    if (!data) return null;
    return {
      engine: 'Cloud Firestore + SQLite Hybrid',
      schemaVersion: 3,
      tableCount: 7,
      firestoreProjectId: 'funky-drummer-kxjsq',
      firestoreDatabaseId: 'ai-studio-collegemanagemen-71e65573-ab3d-49ed-983f-31f346c1ed4d',
      tables: [
        { name: 'users', category: 'Identity & Security', description: 'Firebase Auth role-isolated user profiles', rowCount: data.users.length },
        { name: 'students', category: 'Core Campus', description: 'Student profiles, advisors & department mapping', rowCount: data.students.length },
        { name: 'exams', category: 'Academics & Operations', description: 'Published exam timetables per department', rowCount: data.exams.length },
        { name: 'announcements', category: 'Notices & Reports', description: 'College-wide and department news notices', rowCount: data.announcements.length },
        { name: 'audit_logs', category: 'Identity & Security', description: 'Immutable Cloud Firestore admin/staff action logs', rowCount: data.auditLogs.length },
        { name: 'college_policies', category: 'Core Campus', description: 'Attendance calculation policies per college key', rowCount: colleges.length },
        { name: 'attendance / fees', category: 'Academics & Operations', description: 'Student subcollections protected by security rules', rowCount: data.students.length },
      ],
      securityControls: [
        { name: 'Firebase Auth + Role Isolation', status: 'Active', detail: 'Every document enforces role, collegeKey, and UID ownership rules.' },
        { name: 'Firestore Security Rules', status: 'Active', detail: 'Student read-only isolation for attendance, marks, and fee particulars.' },
        { name: 'Audit Logging', status: 'Active', detail: 'All policy edits, deletes, and news broadcasts recorded with actor UID.' },
        { name: 'HTTPS / TLS Transport', status: 'Active', detail: 'All Firebase SDK & REST channels encrypted in transit.' },
      ],
    };
  }, [data, colleges.length]);

  async function loadAll() {
    setError(null);
    try {
      const res = await loadAdminDashboardData();
      setData(res);
      const firstCollegeKey =
        res.users.find((u) => u.role === 'staff' && u.collegeKey)?.collegeKey ||
        res.students[0]?.collegeKey ||
        profile.collegeKey ||
        'campus';
      setSelectedCollegeKey(firstCollegeKey);
      const policy = await getCollegePolicy(firstCollegeKey);
      setLeaveAsPresent(policy.leaveCountsAsPresent);
      setOdAsPresent(policy.odCountsAsPresent);
      setHalfDayWeight(String(policy.halfDayWeight));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [profile.uid]);

  useEffect(() => {
    if (!selectedCollegeKey) return;
    getCollegePolicy(selectedCollegeKey)
      .then((p) => {
        setLeaveAsPresent(p.leaveCountsAsPresent);
        setOdAsPresent(p.odCountsAsPresent);
        setHalfDayWeight(String(p.halfDayWeight));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : 'Unable to load attendance policy.');
      });
  }, [selectedCollegeKey]);

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await saveCollegePolicy(profile, selectedCollegeKey, {
        leaveCountsAsPresent: leaveAsPresent,
        odCountsAsPresent: odAsPresent,
        halfDayWeight: Number(halfDayWeight),
      });
      setNotice('Attendance percentage policy saved to Cloud Firestore.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save attendance policy.');
    }
  }

  async function handlePublishNews(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!newsTitle.trim() || !newsBody.trim()) {
      setError('Announcement title and message are required.');
      return;
    }
    try {
      await publishAnnouncement(profile, {
        title: newsTitle,
        body: newsBody,
        scope: 'college',
        collegeKey: selectedCollegeKey,
      });
      setNewsTitle('');
      setNewsBody('');
      setNotice('College-wide announcement published.');
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to publish college news.');
    }
  }

  async function handleDeleteStudent(regNo: string) {
    setError(null);
    setNotice(null);
    try {
      await deleteStudentAdmin(profile, regNo);
      setConfirmDeleteId(null);
      setNotice(`Removed student record ${regNo}.`);
      await loadAll();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to delete student.');
    }
  }

  const filteredStudents = (data?.students ?? []).filter((s) =>
    `${s.name} ${s.registerNumber} ${s.department} ${s.collegeName}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <PortalShell
      session={{
        name: profile.name,
        role: 'admin',
        subtitle: profile.collegeName || 'Cloud Firestore Admin',
      }}
      portalLabel="College Admin"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={(id) => {
        setTab(id);
        setSelectedStudent(null);
        setConfirmDeleteId(null);
        setError(null);
        setNotice(null);
      }}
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
          Loading Cloud Firestore administrative records...
        </div>
      ) : null}

      {!loading && tab === 'overview' && data && (
        <div className="space-y-6">
          <RoleCurvedBanner
            role="admin"
            greeting={language === 'ta' ? 'வணக்கம் நிர்வாகி!' : 'Hello Admin!'}
            name={profile.name}
            subtitle={`Welcome to SMART BYTE · ${colleges[0]?.name || 'Cloud Firestore Campus'}`}
            unreadCount={data.auditLogs.length}
            onNotificationClick={() => setTab('audit')}
          />

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <button
              type="button"
              onClick={() => setTab('students')}
              className="lg:col-span-5 sb-interactive-card rounded-[24px] bg-role-admin text-white p-6 text-left flex flex-col justify-between shadow-lg cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-100">Total Students</div>
                  <div className="font-display text-4xl font-extrabold text-white mt-1.5 tabular-nums">
                    {data.students.length}
                  </div>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6 text-white" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-white/20 flex items-center justify-between text-xs text-indigo-100">
                <span>{departmentSummaries.length} Departments · {data.exams.length} Scheduled Exams</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
              </div>
            </button>

            <div className="lg:col-span-7 grid grid-cols-2 gap-3.5">
              <button
                type="button"
                onClick={() => setTab('departments')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white flex items-center justify-center shrink-0">
                  <Building2 className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Departments</div>
                  <div className="font-display text-2xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                    {departmentSummaries.length}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('faculty')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0EA5E9] to-[#0284C7] text-white flex items-center justify-center shrink-0">
                  <UserCheck className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Faculty</div>
                  <div className="font-display text-2xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                    {staffUsers.length}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('academics')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0">
                  <PieChart className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Policy</div>
                  <div className="font-display text-base font-extrabold text-[#172554] dark:text-white">
                    {odAsPresent ? 'OD Counted' : 'Strict Mode'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('database')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Cloud Sync</div>
                  <div className="font-display text-base font-extrabold text-[#172554] dark:text-white">
                    Firestore Live
                  </div>
                </div>
              </button>
            </div>
          </div>

          <section className="sb-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Quick Actions</h3>
              <button
                type="button"
                onClick={() => setTab('database')}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
              >
                <span>Database &amp; Security</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {[
                { label: 'Departments', icon: Building2, color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300', target: 'departments' },
                { label: 'Staff List', icon: UserCheck, color: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300', target: 'faculty' },
                { label: 'Students', icon: Users, color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300', target: 'students' },
                { label: 'Reports', icon: FileSpreadsheet, color: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300', target: 'templates' },
                { label: 'Audit Logs', icon: ShieldAlert, color: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300', target: 'audit' },
                { label: 'Settings', icon: Settings, color: 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300', target: 'settings' },
              ].map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={() => setTab(act.target)}
                    className="p-3 rounded-2xl hover:bg-slate-50 dark:hover:bg-slate-800/70 flex flex-col items-center gap-2 text-center cursor-pointer transition-colors"
                  >
                    <span className={`w-12 h-12 rounded-full flex items-center justify-center ${act.color}`}>
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-bold text-[#172554] dark:text-slate-200">{act.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {!loading && tab === 'departments' && data && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <div className="lg:col-span-5 sb-card rounded-3xl overflow-hidden flex flex-col">
              <div className="bg-role-admin px-5 py-4 text-white">
                <div className="text-xs font-semibold text-indigo-100">Smart Byte · Admin Dashboard</div>
                <h2 className="text-lg font-bold text-white mt-0.5">
                  {colleges[0]?.name || 'Waiting for Staff Setup'}
                </h2>
              </div>
              <div className="bg-sky-50 dark:bg-slate-800/70 flex-1 flex flex-col justify-end">
                <CampusBannerIllustration className="w-full h-32" />
              </div>
            </div>

            <div className="lg:col-span-7 sb-card rounded-3xl p-5 flex flex-col justify-between">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-base font-semibold text-[#172554] dark:text-white">Staff-Created Colleges &amp; Departments</h3>
                  <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                    Departments, HODs, and class advisors appear as Staff save their workspace setup.
                  </p>
                </div>
                <span className="text-xs font-mono text-[#5B6B88] dark:text-slate-400">{departmentSummaries.length} active</span>
              </div>

              {departmentSummaries.length === 0 ? (
                <p className="text-sm text-[#5B6B88] dark:text-slate-400 py-4">
                  No staff departments configured yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {departmentSummaries.map((d) => (
                    <div key={d.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-[#172554] dark:text-white">
                          {d.department} · {d.collegeName}
                        </div>
                        <div className="text-xs text-[#5B6B88] dark:text-slate-400 mt-0.5">
                          HOD: {d.hodName} · Advisor: {d.advisorName} · Lead Staff: {d.facultyName} (
                          <span className="font-mono">{d.staffId}</span>)
                        </div>
                      </div>
                      <div className="text-xs font-mono font-semibold text-[#6D28D9] dark:text-violet-400">
                        {d.studentCount} students
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {!loading && tab === 'database' && <DatabaseSecurityInspector dbInfo={firestoreSchemaInfo} />}

      {!loading && tab === 'faculty' && (
        <div className="sb-card p-5">
          <h2 className="text-base font-semibold text-[#172554] dark:text-white mb-3">Staff Accounts</h2>
          {staffUsers.length === 0 ? (
            <p className="text-sm text-[#5B6B88] dark:text-slate-400">No staff accounts have signed in yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staffUsers.map((f) => (
                <div key={f.uid} className="py-3 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-[#172554] dark:text-white">{f.name}</div>
                    <div className="text-xs text-[#5B6B88] dark:text-slate-400 mt-0.5">
                      <span className="font-mono">{f.staffId || '-'}</span> · {f.department || 'Pending Setup'} ·{' '}
                      {f.collegeName || '-'} · HOD: {f.hodName || '-'} · Advisor: {f.advisorName || '-'}
                    </div>
                  </div>
                  <span
                    className={`text-xs font-semibold ${
                      f.setupComplete ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {f.setupComplete ? 'Setup Complete' : 'Pending Setup'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {!loading && tab === 'students' && !selectedStudent && data && (
        <div className="space-y-4">
          <div className="sb-card p-4">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search across register numbers, names, departments, or colleges..."
              className="w-full px-3 py-2 text-sm"
            />
          </div>

          <div className="sb-card overflow-x-auto">
            {filteredStudents.length === 0 ? (
              <p className="p-6 text-sm text-[#5B6B88] dark:text-slate-400">No students added by staff yet.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Register No</th>
                    <th className="py-2.5 px-4 font-medium">Name</th>
                    <th className="py-2.5 px-4 font-medium">Department</th>
                    <th className="py-2.5 px-4 font-medium">Sem</th>
                    <th className="py-2.5 px-4 font-medium">Verification</th>
                    <th className="py-2.5 px-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredStudents.map((st) => (
                    <tr key={st.registerNumber}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#172554] dark:text-slate-200">{st.registerNumber}</td>
                      <td className="py-2.5 px-4 font-medium text-[#172554] dark:text-white">{st.name}</td>
                      <td className="py-2.5 px-4 text-[#5B6B88] dark:text-slate-300">{st.department}</td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">{st.semester}</td>
                      <td className="py-2.5 px-4 text-xs text-[#5B6B88] dark:text-slate-400">
                        {st.accountLinked ? 'Linked' : 'Unclaimed'}
                      </td>
                      <td className="py-2.5 px-4 text-right space-x-3 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedStudent(st)}
                          className="text-xs font-bold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                        >
                          Manage
                        </button>
                        {confirmDeleteId === st.registerNumber ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteStudent(st.registerNumber)}
                            className="text-xs font-semibold text-red-700 dark:text-red-400 hover:underline cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            aria-label={`Remove ${st.registerNumber}`}
                            onClick={() => setConfirmDeleteId(st.registerNumber)}
                            className="inline-flex items-center text-xs text-slate-500 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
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

      {!loading && tab === 'academics' && (
        <form onSubmit={handleSavePolicy} className="max-w-xl sb-card p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#172554] dark:text-white">Configurable Attendance Percentage Policy</h2>
          <p className="text-xs text-[#5B6B88] dark:text-slate-400">
            Controls how Leave (L), On-Duty (OD), and Half-Day (HD) statuses calculate student attendance percentage.
          </p>
          {colleges.length > 1 && (
            <div>
              <label htmlFor="pol-college" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
                Target College
              </label>
              <select
                id="pol-college"
                value={selectedCollegeKey}
                onChange={(e) => setSelectedCollegeKey(e.target.value)}
                className="w-full px-3 py-1.5 text-sm"
              >
                {colleges.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-[#172554] dark:text-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={leaveAsPresent}
              onChange={(e) => setLeaveAsPresent(e.target.checked)}
            />
            <span>Count Leave (L) as Present</span>
          </label>
          <label className="flex items-center gap-2 text-sm text-[#172554] dark:text-slate-200 cursor-pointer">
            <input type="checkbox" checked={odAsPresent} onChange={(e) => setOdAsPresent(e.target.checked)} />
            <span>Count On-Duty (OD) as Present</span>
          </label>
          <div>
            <label htmlFor="pol-hd" className="block text-xs text-[#5B6B88] dark:text-slate-300 mb-1">
              Half-Day Weight (0.0 to 1.0)
            </label>
            <input
              id="pol-hd"
              type="number"
              step="0.25"
              min="0"
              max="1"
              value={halfDayWeight}
              onChange={(e) => setHalfDayWeight(e.target.value)}
              className="w-32 px-3 py-1.5 text-sm font-mono"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 text-xs font-bold text-white bg-role-admin rounded-xl cursor-pointer"
          >
            Save Attendance Policy
          </button>
        </form>
      )}

      {!loading && tab === 'news' && data && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handlePublishNews} className="sb-card p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#172554] dark:text-white">Publish College-Wide News</h2>
            {colleges.length > 1 && (
              <select
                value={selectedCollegeKey}
                onChange={(e) => setSelectedCollegeKey(e.target.value)}
                className="w-full px-3 py-2 text-xs"
              >
                {colleges.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
            <input
              type="text"
              placeholder="Announcement title"
              value={newsTitle}
              onChange={(e) => setNewsTitle(e.target.value)}
              className="w-full px-3 py-2 text-sm"
            />
            <textarea
              rows={4}
              placeholder="Message..."
              value={newsBody}
              onChange={(e) => setNewsBody(e.target.value)}
              className="w-full px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 text-xs font-bold text-white bg-role-admin rounded-xl cursor-pointer"
            >
              Publish Announcement
            </button>
          </form>
          <div className="lg:col-span-2 sb-card p-5 divide-y divide-slate-100 dark:divide-slate-800">
            {data.announcements.length === 0 ? (
              <p className="text-sm text-[#5B6B88] dark:text-slate-400">No announcements published yet.</p>
            ) : (
              data.announcements.map((a) => (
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
        </div>
      )}

      {!loading && tab === 'templates' && data && (
        <TemplatesTab
          students={data.students}
          staffList={staffUsers}
          exams={data.exams}
          collegeKey={selectedCollegeKey}
          showDepartmentFilter={true}
        />
      )}

      {!loading && tab === 'audit' && data && (
        <div className="sb-card p-5 overflow-x-auto">
          <h2 className="text-base font-semibold text-[#172554] dark:text-white mb-3">Audit &amp; Access-Control Log</h2>
          {data.auditLogs.length === 0 ? (
            <p className="text-sm text-[#5B6B88] dark:text-slate-400">No audited actions recorded yet.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead>
                <tr>
                  <th className="py-2 pr-4 font-medium">Timestamp</th>
                  <th className="py-2 pr-4 font-medium">Actor</th>
                  <th className="py-2 pr-4 font-medium">Action</th>
                  <th className="py-2 font-medium">Detail</th>
                </tr>
              </thead>
              <tbody>
                {data.auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-4 font-mono tabular-nums text-[#5B6B88] dark:text-slate-400 whitespace-nowrap">
                      {l.createdAt.replace('T', ' ').slice(0, 19)}
                    </td>
                    <td className="py-2 pr-4 font-medium text-[#172554] dark:text-white">{l.actorName}</td>
                    <td className="py-2 pr-4 font-mono text-[#6D28D9] dark:text-violet-400">{l.action}</td>
                    <td className="py-2 text-[#5B6B88] dark:text-slate-300">{l.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {!loading && tab === 'settings' && <SettingsView profile={profile} onLogout={onLogout} />}
    </PortalShell>
  );
}
