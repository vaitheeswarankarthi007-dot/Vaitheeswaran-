import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  CalendarRange,
  CheckCircle2,
  Database,
  DatabaseBackup,
  FileSpreadsheet,
  IdCard,
  LayoutDashboard,
  Lock,
  PieChart,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserCheck,
  UserCog,
  Users,
  Wallet,
} from 'lucide-react';
import { apiFetch, formatRupee, getAuthToken, type Session } from '../lib/api';
import { PortalShell, type NavItem } from './PortalShell';
import {
  DatabaseSecurityInspector,
  PortalSettingsPanel,
  RoleCurvedBanner,
  useUiLanguage,
  type DatabaseInfoPayload,
} from './PortalVisuals';
import { ChatbyetHub } from './ChatbyetHub';
import { SecuritySettingsPanel } from './SecuritySettingsPanel';

interface LocalAdminPortalProps {
  session: Session;
  onLogout: () => void;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'chatbyet', label: 'CHATBYET Suite', shortLabel: 'CHATBYET', icon: <IdCard className="w-4 h-4" /> },
  { id: 'departments', label: 'Depts & College', shortLabel: 'Depts', icon: <Building2 className="w-4 h-4" /> },
  { id: 'courses', label: 'Courses & Subjects', shortLabel: 'Courses', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'faculty', label: 'Faculty & Students', shortLabel: 'People', icon: <UserCheck className="w-4 h-4" /> },
  { id: 'accounts', label: 'User Accounts', shortLabel: 'Accounts', icon: <UserCog className="w-4 h-4" /> },
  { id: 'database', label: 'Database & Security', shortLabel: 'Database', icon: <Database className="w-4 h-4" /> },
  { id: 'security_monitor', label: 'Security & Audit', shortLabel: 'Monitor', icon: <ShieldAlert className="w-4 h-4" /> },
  { id: 'policy', label: 'Policies & Backup', shortLabel: 'Backup', icon: <CalendarRange className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
  { id: 'security', label: 'My Security', shortLabel: 'Security', icon: <ShieldCheck className="w-4 h-4" /> },
];

export function LocalAdminPortal({ session, onLogout }: LocalAdminPortalProps) {
  const { language } = useUiLanguage();
  const [tab, setTab] = useState('overview');
  const [overview, setOverview] = useState<any>(null);
  const [dbInfo, setDbInfo] = useState<DatabaseInfoPayload | null>(null);
  const [students, setStudents] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [accounts, setAccounts] = useState<any[]>([]);
  const [securityDash, setSecurityDash] = useState<any>(null);
  const [accountRoleFilter, setAccountRoleFilter] = useState<'all' | 'student' | 'faculty' | 'admin'>('all');

  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptHod, setDeptHod] = useState('');

  const [courseDeptId, setCourseDeptId] = useState<number>(0);
  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [courseDegree, setCourseDegree] = useState('B.Sc');
  const [courseYears, setCourseYears] = useState('3');

  const [subDeptId, setSubDeptId] = useState<number>(0);
  const [subSem, setSubSem] = useState('5');
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subCredits, setSubCredits] = useState('4');

  const [facStaffId, setFacStaffId] = useState('');
  const [facName, setFacName] = useState('');
  const [facMobile, setFacMobile] = useState('');
  const [facDeptCode, setFacDeptCode] = useState('');

  const [leaveAsPresent, setLeaveAsPresent] = useState(false);
  const [odAsPresent, setOdAsPresent] = useState(true);
  const [halfDayWeight, setHalfDayWeight] = useState('0.5');

  const [allowStudentReg, setAllowStudentReg] = useState(true);
  const [sessionTimeout, setSessionTimeout] = useState('120');
  const [maxAttempts, setMaxAttempts] = useState('5');
  const [lockoutMins, setLockoutMins] = useState('15');
  const [reqStudentOtp, setReqStudentOtp] = useState(false);
  const [reqFacDeviceCheck, setReqFacDeviceCheck] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadAll() {
    setError(null);
    try {
      const [ov, stList, logs, accs, sec, db] = await Promise.all([
        apiFetch<any>('/api/admin/overview'),
        apiFetch<any[]>('/api/staff/students'),
        apiFetch<any[]>('/api/admin/audit'),
        apiFetch<any[]>('/api/admin/accounts'),
        apiFetch<any>('/api/admin/security'),
        apiFetch<DatabaseInfoPayload>('/api/admin/database-info'),
      ]);
      setOverview(ov);
      setStudents(stList);
      setAuditLogs(logs);
      setAccounts(accs);
      setSecurityDash(sec);
      setDbInfo(db);

      setLeaveAsPresent(Boolean(ov.attendancePolicy?.leaveCountsAsPresent));
      setOdAsPresent(Boolean(ov.attendancePolicy?.odCountsAsPresent));
      setHalfDayWeight(String(ov.attendancePolicy?.halfDayWeight ?? 0.5));

      const sp = ov.securityPolicy ?? sec?.policy;
      if (sp) {
        setAllowStudentReg(Boolean(sp.allowStudentRegistration));
        setSessionTimeout(String(sp.sessionTimeoutMinutes ?? 120));
        setMaxAttempts(String(sp.maxLoginAttempts ?? 5));
        setLockoutMins(String(sp.lockoutMinutes ?? 15));
        setReqStudentOtp(Boolean(sp.requireStudentOtp));
        setReqFacDeviceCheck(Boolean(sp.requireFacultyDeviceCheck));
      }

      if (!facDeptCode && ov.departments?.[0]?.code) {
        setFacDeptCode(ov.departments[0].code);
      }
      if (!courseDeptId && ov.departments?.[0]?.id) {
        setCourseDeptId(ov.departments[0].id);
      }
      if (!subDeptId && ov.departments?.[0]?.id) {
        setSubDeptId(ov.departments[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load admin overview.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.userId]);

  async function handleAddDepartment(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/departments', {
        method: 'POST',
        body: JSON.stringify({ name: deptName, code: deptCode, hod: deptHod }),
      });
      setDeptName('');
      setDeptCode('');
      setDeptHod('');
      setNotice('Department added.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add department.');
    }
  }

  async function handleAddCourse(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/courses', {
        method: 'POST',
        body: JSON.stringify({
          departmentId: courseDeptId,
          code: courseCode,
          name: courseName,
          degree: courseDegree,
          durationYears: Number(courseYears),
        }),
      });
      setCourseCode('');
      setCourseName('');
      setNotice('Course added cleanly.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add course.');
    }
  }

  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/subjects', {
        method: 'POST',
        body: JSON.stringify({
          departmentId: subDeptId,
          semester: Number(subSem),
          code: subCode,
          name: subName,
          credits: Number(subCredits),
        }),
      });
      setSubCode('');
      setSubName('');
      setNotice('Subject added to curriculum.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add subject.');
    }
  }

  async function handleAddFaculty(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/faculty', {
        method: 'POST',
        body: JSON.stringify({
          staffId: facStaffId,
          name: facName,
          mobile: facMobile,
          deptCode: facDeptCode,
          isAdvisor: true,
        }),
      });
      setFacStaffId('');
      setFacName('');
      setFacMobile('');
      setNotice('Faculty member pre-registered! They can activate via OTP on the login screen.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add faculty.');
    }
  }

  async function handleAccountStatus(userId: number, status: 'active' | 'locked' | 'disabled') {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Account updated to ${status.toUpperCase()}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update account status.');
    }
  }

  async function handleResolveEvent(eventId: number) {
    setError(null);
    try {
      await apiFetch(`/api/admin/security/events/${eventId}/resolve`, { method: 'POST' });
      setNotice('Security event marked resolved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not resolve security event.');
    }
  }

  async function handleAdminRevokeSession(sessionId: string) {
    setError(null);
    try {
      await apiFetch(`/api/admin/security/sessions/${encodeURIComponent(sessionId)}/revoke`, { method: 'POST' });
      setNotice('Remote device session revoked.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke session.');
    }
  }

  async function handleSavePolicy(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/attendance-policy', {
        method: 'PUT',
        body: JSON.stringify({
          leaveCountsAsPresent: leaveAsPresent,
          odCountsAsPresent: odAsPresent,
          halfDayWeight: Number(halfDayWeight),
        }),
      });
      setNotice('Attendance policy saved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save attendance policy.');
    }
  }

  async function handleSaveSecurityPolicy(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/admin/security-policy', {
        method: 'PUT',
        body: JSON.stringify({
          allowStudentRegistration: allowStudentReg,
          sessionTimeoutMinutes: Number(sessionTimeout),
          maxLoginAttempts: Number(maxAttempts),
          lockoutMinutes: Number(lockoutMins),
          requireStudentOtp: reqStudentOtp,
          requireFacultyDeviceCheck: reqFacDeviceCheck,
        }),
      });
      setNotice('College security policy saved.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save security policy.');
    }
  }

  async function handleDownloadBackup() {
    setError(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/backup', {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      if (!res.ok) throw new Error('Backup export failed.');
      const snapshot = await res.json();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `college-backup-${String(snapshot.exportedAt).slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('College JSON backup downloaded cleanly.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Backup download failed.');
    }
  }

  const filteredAccounts =
    accountRoleFilter === 'all' ? accounts : accounts.filter((a) => a.role === accountRoleFilter);
  const unresolvedAlerts = (securityDash?.events ?? []).filter((e: any) => !e.resolved).length;

  return (
    <PortalShell
      session={{
        name: session.name,
        role: 'admin',
        subtitle: overview?.college?.name || 'College Admin',
      }}
      portalLabel="College Admin Panel"
      navItems={NAV_ITEMS}
      activeTab={tab}
      onTabChange={setTab}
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
          Loading administrative workspace...
        </div>
      ) : null}

      {!loading && tab === 'overview' && overview && (
        <div className="space-y-6">
          <RoleCurvedBanner
            role="admin"
            greeting={language === 'ta' ? 'வணக்கம் நிர்வாகி!' : 'Hello Admin!'}
            name={session.name}
            subtitle={`Welcome to SMART BYTE · ${overview.college?.name || 'Institution'} (${overview.college?.code || 'SB'})`}
            unreadCount={unresolvedAlerts}
            onNotificationClick={() => setTab('security_monitor')}
          />

          {/* Purple Total Students Hero + 2x2 KPI Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <button
              type="button"
              onClick={() => setTab('faculty')}
              className="lg:col-span-5 sb-interactive-card rounded-[24px] bg-role-admin text-white p-6 text-left flex flex-col justify-between shadow-lg cursor-pointer"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wider text-indigo-100">Total Students</div>
                  <div className="font-display text-4xl font-extrabold text-white mt-1.5 tabular-nums">
                    {overview.studentCount}
                  </div>
                </div>
                <div className="w-12 h-12 rounded-2xl bg-white/18 border border-white/25 flex items-center justify-center shrink-0">
                  <Users className="w-6 h-6 text-white" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-5 pt-4 border-t border-white/20 flex items-center justify-between text-xs text-indigo-100">
                <span>
                  {overview.courses?.length ?? 0} Active Courses · Pending Fees {formatRupee(overview.feesPending ?? 0)}
                </span>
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
                    {overview.departments?.length ?? 0}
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
                    {overview.faculty?.length ?? 0}
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('policy')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shrink-0">
                  <PieChart className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Attendance</div>
                  <div className="font-display text-2xl font-extrabold text-[#172554] dark:text-white tabular-nums">
                    {overview.avgAttendancePct ?? 0}%
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('database')}
                className="sb-interactive-card sb-card p-4 text-left cursor-pointer flex items-center gap-3.5"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">Fees Collected</div>
                  <div className="font-display text-lg font-extrabold text-[#172554] dark:text-white tabular-nums truncate">
                    {formatRupee(overview.feesCollected ?? 0)}
                  </div>
                </div>
              </button>
            </div>
          </div>

          {/* Quick Actions Circular Buttons matching Mockup */}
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
                { label: 'Add Dept', icon: Building2, color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300', target: 'departments' },
                { label: 'Manage People', icon: UserCheck, color: 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300', target: 'faculty' },
                { label: 'User Accounts', icon: UserCog, color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300', target: 'accounts' },
                { label: 'Database Info', icon: Database, color: 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300', target: 'database' },
                { label: 'Audit Reports', icon: FileSpreadsheet, color: 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300', target: 'security_monitor' },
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="sb-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Active Departments</h3>
                <span className="text-xs font-mono text-[#5B6B88] dark:text-slate-400">
                  {dbInfo ? `${dbInfo.tableCount} DB tables` : ''}
                </span>
              </div>
              <div className="space-y-2">
                {(overview.departments ?? []).slice(0, 4).map((d: any) => (
                  <div
                    key={d.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-[#172554] dark:text-white">
                        {d.name} ({d.code})
                      </div>
                      <div className="text-[#5B6B88] dark:text-slate-400">HOD: {d.hod_name || 'Unassigned'}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="sb-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">Recent Audit Activity</h3>
                <button
                  type="button"
                  onClick={() => setTab('security_monitor')}
                  className="text-xs font-bold text-[#6D28D9] dark:text-violet-400 hover:underline cursor-pointer"
                >
                  Open Monitor
                </button>
              </div>
              <div className="space-y-2">
                {auditLogs.slice(0, 4).map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="text-[#172554] dark:text-slate-100 truncate">
                      <span className="font-bold font-mono">{log.action}</span> · {log.detail}
                    </div>
                    <span className="text-[#5B6B88] dark:text-slate-400 shrink-0">{log.actor}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {!loading && tab === 'departments' && overview && (
        <div className="space-y-6">
          <div className="bg-role-admin rounded-[24px] p-5 sm:p-6 text-white shadow-md">
            <h2 className="text-xl font-bold text-white">Departments &amp; Institutional Directory</h2>
            <p className="text-xs sm:text-sm text-indigo-100 mt-1">
              {overview.college?.name} ({overview.college?.code}) · {overview.departments?.length ?? 0} Departments ·{' '}
              {overview.courses?.length ?? 0} Courses · {overview.studentCount} Students
            </p>
          </div>

          <form onSubmit={handleAddDepartment} className="sb-card p-5 grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input value={deptName} onChange={(e) => setDeptName(e.target.value)} placeholder="Department Name" className="px-3 py-2 text-xs" />
            <input value={deptCode} onChange={(e) => setDeptCode(e.target.value)} placeholder="Code (e.g. ECE)" className="px-3 py-2 text-xs font-mono" />
            <input value={deptHod} onChange={(e) => setDeptHod(e.target.value)} placeholder="HOD Name" className="px-3 py-2 text-xs" />
            <button type="submit" className="px-4 py-2 rounded-xl bg-role-admin text-white text-xs font-bold cursor-pointer">
              Add Department
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(overview.departments ?? []).map((d: any) => (
              <div key={d.id} className="sb-card p-4 flex items-center justify-between text-xs">
                <div>
                  <div className="text-sm font-bold text-[#172554] dark:text-white">
                    {d.name} ({d.code})
                  </div>
                  <div className="text-[#5B6B88] dark:text-slate-400 mt-0.5">HOD: {d.hod_name || 'Unassigned'}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'courses' && overview && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleAddCourse} className="sb-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Create Course / Degree Program</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select value={courseDeptId} onChange={(e) => setCourseDeptId(Number(e.target.value))} className="px-3 py-2 text-xs">
                  {(overview.departments ?? []).map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
                <input value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="Course Code (e.g. MCA)" className="px-3 py-2 text-xs font-mono" />
                <input value={courseName} onChange={(e) => setCourseName(e.target.value)} placeholder="Course Title" className="px-3 py-2 text-xs sm:col-span-2" />
                <input value={courseDegree} onChange={(e) => setCourseDegree(e.target.value)} placeholder="Degree (e.g. B.Sc)" className="px-3 py-2 text-xs" />
                <input value={courseYears} onChange={(e) => setCourseYears(e.target.value)} placeholder="Duration Years" className="px-3 py-2 text-xs font-mono" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-role-admin text-white text-xs font-bold cursor-pointer">
                Add Course
              </button>
            </form>

            <form onSubmit={handleAddSubject} className="sb-card p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Create Subject</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select value={subDeptId} onChange={(e) => setSubDeptId(Number(e.target.value))} className="px-3 py-2 text-xs">
                  {(overview.departments ?? []).map((d: any) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.code})
                    </option>
                  ))}
                </select>
                <input value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="Subject Code (e.g. CS3601)" className="px-3 py-2 text-xs font-mono" />
                <input value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subject Name" className="px-3 py-2 text-xs sm:col-span-2" />
                <input value={subSem} onChange={(e) => setSubSem(e.target.value)} placeholder="Semester" className="px-3 py-2 text-xs font-mono" />
                <input value={subCredits} onChange={(e) => setSubCredits(e.target.value)} placeholder="Credits" className="px-3 py-2 text-xs font-mono" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-role-admin text-white text-xs font-bold cursor-pointer">
                Add Subject
              </button>
            </form>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <section className="sb-card p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                Courses ({overview.courses?.length ?? 0})
              </h3>
              {(overview.courses ?? []).map((c: any) => (
                <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-[#172554] dark:text-white">{c.code}</span> · {c.name}
                    <div className="text-[#5B6B88] dark:text-slate-400">{c.dept_name} · {c.degree}</div>
                  </div>
                  <span className="font-mono text-[#5B6B88] dark:text-slate-300">{c.duration_years} yrs</span>
                </div>
              ))}
            </section>

            <section className="sb-card p-5 space-y-2.5">
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                Curriculum Subjects ({overview.subjects?.length ?? 0})
              </h3>
              {(overview.subjects ?? []).map((s: any) => (
                <div key={s.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-[#172554] dark:text-white">{s.code}</span> · {s.name}
                  </div>
                  <span className="font-mono text-[#5B6B88] dark:text-slate-400">
                    Sem {s.semester} · {s.credits} Cr
                  </span>
                </div>
              ))}
            </section>
          </div>
        </div>
      )}

      {!loading && tab === 'faculty' && overview && (
        <div className="space-y-6">
          <form onSubmit={handleAddFaculty} className="sb-card p-5 grid grid-cols-1 sm:grid-cols-5 gap-3">
            <input value={facStaffId} onChange={(e) => setFacStaffId(e.target.value)} placeholder="Staff ID (e.g. F003)" className="px-3 py-2 text-xs font-mono" />
            <input value={facName} onChange={(e) => setFacName(e.target.value)} placeholder="Faculty Name" className="px-3 py-2 text-xs" />
            <input value={facMobile} onChange={(e) => setFacMobile(e.target.value)} placeholder="10-Digit Mobile" className="px-3 py-2 text-xs font-mono" />
            <select value={facDeptCode} onChange={(e) => setFacDeptCode(e.target.value)} className="px-3 py-2 text-xs">
              {(overview.departments ?? []).map((d: any) => (
                <option key={d.id} value={d.code}>
                  {d.name} ({d.code})
                </option>
              ))}
            </select>
            <button type="submit" className="px-4 py-2 rounded-xl bg-role-admin text-white text-xs font-bold cursor-pointer">
              Add Faculty
            </button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(overview.faculty ?? []).map((f: any) => (
              <div key={f.id} className="sb-card p-4 text-xs">
                <div className="text-sm font-bold text-[#172554] dark:text-white">
                  {f.name} ({f.staff_id})
                </div>
                <div className="text-[#5B6B88] dark:text-slate-400 mt-0.5">
                  {f.dept_name} · Mobile: {f.mobile} · {f.user_id ? 'Activated' : 'Pending Activation'}
                </div>
              </div>
            ))}
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-[#6D28D9]" aria-hidden="true" />
              <span>College Students ({students.length})</span>
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {students.map((s) => (
                <div key={s.id} className="sb-card p-4 text-xs flex items-center justify-between">
                  <div>
                    <div className="text-sm font-bold text-[#172554] dark:text-white">{s.name}</div>
                    <div className="text-[#5B6B88] dark:text-slate-400 font-mono">
                      {s.register_number} · {s.dept_name} · Sem {s.semester}
                    </div>
                  </div>
                  <span className={`font-bold ${s.user_id ? 'text-[#16A34A]' : 'text-[#F59E0B]'}`}>
                    {s.user_id ? 'Active' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {!loading && tab === 'accounts' && (
        <div className="sb-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-[#172554] dark:text-white">User Account Governance</h2>
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                Activate, lock, or disable accounts. Locking/disabling immediately revokes active device sessions.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(['all', 'student', 'faculty', 'admin'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setAccountRoleFilter(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                    accountRoleFilter === r
                      ? 'bg-white dark:bg-slate-900 text-[#172554] dark:text-white shadow-sm'
                      : 'text-[#5B6B88] dark:text-slate-300'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table>
              <thead>
                <tr>
                  <th className="text-left p-2">User</th>
                  <th className="text-left p-2">Role / Dept</th>
                  <th className="text-left p-2">Mobile</th>
                  <th className="text-left p-2">Status</th>
                  <th className="text-right p-2">Account Controls</th>
                </tr>
              </thead>
              <tbody>
                {filteredAccounts.map((acc) => (
                  <tr key={acc.id} className="text-xs">
                    <td className="p-2.5 text-[#172554] dark:text-slate-100">
                      <div className="font-bold">{acc.display_name}</div>
                      {acc.admin_code && <div className="font-mono text-[11px] text-[#5B6B88]">{acc.admin_code}</div>}
                    </td>
                    <td className="p-2.5 uppercase font-semibold text-[#5B6B88] dark:text-slate-300">
                      {acc.role} {acc.dept_code ? `· ${acc.dept_code}` : ''}
                    </td>
                    <td className="p-2.5 font-mono text-[#5B6B88] dark:text-slate-300">{acc.mobile}</td>
                    <td className="p-2.5 font-bold uppercase">
                      <span
                        className={
                          acc.status === 'active'
                            ? 'text-[#16A34A]'
                            : acc.status === 'locked'
                              ? 'text-[#F59E0B]'
                              : 'text-[#DC2626]'
                        }
                      >
                        {acc.status}
                      </span>
                    </td>
                    <td className="p-2.5 text-right">
                      {acc.id === session.userId ? (
                        <span className="text-[11px] text-[#5B6B88] dark:text-slate-400">Current Admin</span>
                      ) : (
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAccountStatus(acc.id, 'active')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-[#16A34A] font-semibold cursor-pointer"
                          >
                            <Unlock className="w-3 h-3" aria-hidden="true" />
                            <span>Activate</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAccountStatus(acc.id, 'locked')}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[#F59E0B] font-semibold cursor-pointer"
                          >
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>Lock</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleAccountStatus(acc.id, 'disabled')}
                            className="px-2 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#DC2626] font-semibold cursor-pointer"
                          >
                            Disable
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!loading && tab === 'database' && <DatabaseSecurityInspector dbInfo={dbInfo} />}

      {!loading && tab === 'security_monitor' && (
        <div className="space-y-6">
          <section className="sb-card p-5 space-y-3">
            <h2 className="text-base font-bold text-[#172554] dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
              <span>Security Alerts &amp; Suspicious Events</span>
            </h2>
            {(securityDash?.events ?? []).length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">No security alerts recorded.</p>
            ) : (
              <div className="space-y-2">
                {securityDash.events.map((ev: any) => (
                  <div key={ev.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-bold text-[#172554] dark:text-white">
                        {ev.event_type} · {ev.display_name || ev.role || 'Campus'}
                      </div>
                      <div className="text-[#5B6B88] dark:text-slate-300 mt-0.5">{ev.description ?? ev.detail}</div>
                    </div>
                    {ev.resolved ? (
                      <span className="text-[#16A34A] font-bold shrink-0">Resolved</span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleResolveEvent(ev.id)}
                        className="px-3 py-1 rounded-lg bg-role-admin text-white font-bold cursor-pointer shrink-0"
                      >
                        Mark Resolved
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="sb-card p-5 space-y-3">
            <h3 className="text-base font-bold text-[#172554] dark:text-white">
              Active Campus Sessions ({securityDash?.activeSessions?.length ?? 0})
            </h3>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th className="text-left p-2">User</th>
                    <th className="text-left p-2">Role</th>
                    <th className="text-left p-2">Device</th>
                    <th className="text-right p-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(securityDash?.activeSessions ?? []).map((s: any) => (
                    <tr key={s.session_id} className="text-xs">
                      <td className="p-2 font-semibold text-[#172554] dark:text-slate-100">{s.display_name}</td>
                      <td className="p-2 uppercase font-semibold text-[#5B6B88] dark:text-slate-300">{s.role}</td>
                      <td className="p-2 text-[#5B6B88] dark:text-slate-300">
                        {s.device_name} · {s.device_type}
                      </td>
                      <td className="p-2 text-right">
                        <button
                          type="button"
                          onClick={() => handleAdminRevokeSession(s.session_id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#DC2626] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Revoke</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="sb-card p-5 space-y-2.5">
            <h3 className="text-base font-bold text-[#172554] dark:text-white">Administrative Audit Log</h3>
            {auditLogs.map((log) => (
              <div key={log.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between gap-2">
                <div className="text-[#172554] dark:text-slate-100">
                  <span className="font-bold font-mono">{log.action}</span> · {log.detail}
                </div>
                <span className="text-[#5B6B88] dark:text-slate-400 shrink-0">{log.actor}</span>
              </div>
            ))}
          </section>
        </div>
      )}

      {!loading && tab === 'policy' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <form onSubmit={handleSavePolicy} className="sb-card p-5 space-y-4 text-xs">
            <h3 className="text-base font-bold text-[#172554] dark:text-white">Attendance Percentage Rules</h3>
            <label className="flex items-center gap-2.5 cursor-pointer text-[#172554] dark:text-slate-200">
              <input type="checkbox" checked={leaveAsPresent} onChange={(e) => setLeaveAsPresent(e.target.checked)} />
              <span>Count Approved Leave as Present</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-[#172554] dark:text-slate-200">
              <input type="checkbox" checked={odAsPresent} onChange={(e) => setOdAsPresent(e.target.checked)} />
              <span>Count On-Duty (OD) as Present</span>
            </label>
            <div>
              <label htmlFor="adm-hd" className="block text-[#5B6B88] dark:text-slate-400 mb-1">
                Half-Day Weight (0 to 1)
              </label>
              <input id="adm-hd" value={halfDayWeight} onChange={(e) => setHalfDayWeight(e.target.value)} className="w-full px-3 py-2 text-xs font-mono" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-role-admin text-white text-xs font-bold cursor-pointer">
              Save Attendance Rules
            </button>
          </form>

          <form onSubmit={handleSaveSecurityPolicy} className="sb-card p-5 space-y-3 text-xs">
            <h3 className="text-base font-bold text-[#172554] dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#6D28D9]" aria-hidden="true" />
              <span>Institutional Security Policy</span>
            </h3>
            <label className="flex items-center gap-2.5 cursor-pointer text-[#172554] dark:text-slate-200">
              <input type="checkbox" checked={allowStudentReg} onChange={(e) => setAllowStudentReg(e.target.checked)} />
              <span>Allow Approved Student Account Self-Activation</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-[#172554] dark:text-slate-200">
              <input type="checkbox" checked={reqStudentOtp} onChange={(e) => setReqStudentOtp(e.target.checked)} />
              <span>Require OTP on Unrecognized Student Devices</span>
            </label>
            <label className="flex items-center gap-2.5 cursor-pointer text-[#172554] dark:text-slate-200">
              <input type="checkbox" checked={reqFacDeviceCheck} onChange={(e) => setReqFacDeviceCheck(e.target.checked)} />
              <span>Require Device Verification for Faculty Sign-Ins</span>
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[#5B6B88] dark:text-slate-400 mb-1">Session (min)</label>
                <input value={sessionTimeout} onChange={(e) => setSessionTimeout(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono" />
              </div>
              <div>
                <label className="block text-[#5B6B88] dark:text-slate-400 mb-1">Max Fails</label>
                <input value={maxAttempts} onChange={(e) => setMaxAttempts(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono" />
              </div>
              <div>
                <label className="block text-[#5B6B88] dark:text-slate-400 mb-1">Lock (min)</label>
                <input value={lockoutMins} onChange={(e) => setLockoutMins(e.target.value)} className="w-full px-2.5 py-2 text-xs font-mono" />
              </div>
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-role-admin text-white text-xs font-bold cursor-pointer">
              Save Security Policy
            </button>
          </form>

          <section className="lg:col-span-2 sb-card p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-[#172554] dark:text-white flex items-center gap-2">
                <DatabaseBackup className="w-4 h-4 text-[#6D28D9]" aria-hidden="true" />
                <span>College Data Backup Management</span>
              </h3>
              <p className="text-xs text-[#5B6B88] dark:text-slate-400 mt-0.5">
                Export complete departments, courses, subjects, faculty, students, exams, timetables, and notices as JSON.
              </p>
            </div>
            <button
              type="button"
              onClick={handleDownloadBackup}
              className="px-4 py-2.5 rounded-xl bg-role-admin text-white text-xs font-bold cursor-pointer"
            >
              Download College Backup (.json)
            </button>
          </section>
        </div>
      )}

      {!loading && tab === 'chatbyet' && (
        <ChatbyetHub session={session} onDataMutated={loadAll} />
      )}

      {!loading && tab === 'settings' && (
        <PortalSettingsPanel
          name={session.name}
          subtitle={overview?.college?.name || 'College Admin'}
          roleLabel="College Admin"
          onOpenSecurity={() => setTab('security')}
          onLogout={onLogout}
        />
      )}

      {!loading && tab === 'security' && (
        <SecuritySettingsPanel role="admin" userName={session.name} onLogout={onLogout} />
      )}
    </PortalShell>
  );
}
