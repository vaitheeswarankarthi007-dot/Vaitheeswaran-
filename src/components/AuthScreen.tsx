import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  ChevronDown,
  GraduationCap,
  IdCard,
  LogOut,
  ShieldCheck,
  UserCheck,
  UserCircle2,
} from 'lucide-react';
import {
  checkIsAdminUser,
  ensureAdminUserProfile,
  saveStaffSetup,
  signInWithGooglePopup,
  signOutFirebase,
  verifyStudentAccess,
  type AppUserProfile,
  type PortalRole,
  type StudentRecord,
} from '../lib/firestoreStore';

interface AuthScreenProps {
  role: PortalRole;
  initialUserId?: string;
  firebaseUser: User | null;
  userProfile: AppUserProfile | null;
  onBack: () => void;
  onFacultyReady: (profile: AppUserProfile) => void;
  onStudentVerified: (profile: AppUserProfile, student: StudentRecord) => void;
  onAdminReady: (profile: AppUserProfile) => void;
}

const ROLE_META: Record<
  PortalRole,
  {
    title: string;
    accentText: string;
    iconBox: string;
    btnClass: string;
    icon: typeof GraduationCap;
    helpText: string;
  }
> = {
  student: {
    title: 'Student',
    accentText: 'text-[#2871E8]',
    iconBox: 'bg-[#2871E8]/12 text-[#2871E8]',
    btnClass: 'bg-gradient-to-r from-[#2871E8] to-[#315BDB] hover:brightness-105 shadow-md shadow-blue-600/25',
    icon: GraduationCap,
    helpText:
      'Ask your Class Advisor or Department Staff to add your Register Number first, then enter the exact Class Advisor, Department, and HOD names.',
  },
  faculty: {
    title: 'Faculty / Staff',
    accentText: 'text-[#7448E8]',
    iconBox: 'bg-[#7448E8]/12 text-[#7448E8]',
    btnClass: 'bg-gradient-to-r from-[#5B3CE6] to-[#7448E8] hover:brightness-105 shadow-md shadow-violet-600/25',
    icon: BadgeCheck,
    helpText:
      'Sign in with Google, enter your College, Department, HOD, and Class Advisor names, and then start adding your department students.',
  },
  admin: {
    title: 'College Admin',
    accentText: 'text-[#F08A35]',
    iconBox: 'bg-[#F08A35]/15 text-[#E16B1C]',
    btnClass: 'bg-gradient-to-r from-[#172554] via-[#315BDB] to-[#7448E8] hover:brightness-105 shadow-md shadow-blue-900/25',
    icon: ShieldCheck,
    helpText:
      'Use the authorized College Administrator Google account registered in Firestore admin configuration.',
  },
};

export function AuthScreen({
  role,
  initialUserId = '',
  firebaseUser,
  userProfile,
  onBack,
  onFacultyReady,
  onStudentVerified,
  onAdminReady,
}: AuthScreenProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rememberDevice, setRememberDevice] = useState(true);
  const [showHelp, setShowHelp] = useState(false);

  // Staff setup fields (zero hardcoded college/department/HOD defaults)
  const [staffName, setStaffName] = useState(firebaseUser?.displayName ?? '');
  const [staffId, setStaffId] = useState(
    userProfile?.staffId ?? (role === 'faculty' ? initialUserId : '')
  );
  const [collegeName, setCollegeName] = useState(userProfile?.collegeName ?? '');
  const [departmentName, setDepartmentName] = useState(userProfile?.department ?? '');
  const [hodName, setHodName] = useState(userProfile?.hodName ?? '');
  const [advisorName, setAdvisorName] = useState(userProfile?.advisorName ?? '');

  // Student 3-field verification inputs
  const [regNo, setRegNo] = useState(
    userProfile?.studentId ?? (role === 'student' ? initialUserId : '')
  );
  const [verifyAdvisor, setVerifyAdvisor] = useState('');
  const [verifyDept, setVerifyDept] = useState('');
  const [verifyHod, setVerifyHod] = useState('');

  // Admin state
  const [adminChecked, setAdminChecked] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [adminCollege, setAdminCollege] = useState(userProfile?.collegeName ?? '');

  const meta = ROLE_META[role];
  const RoleIcon = meta.icon;

  useEffect(() => {
    if (!firebaseUser) {
      setStaffName('');
      setStaffId(role === 'faculty' ? initialUserId : '');
      setCollegeName('');
      setDepartmentName('');
      setHodName('');
      setAdvisorName('');
      setRegNo(role === 'student' ? initialUserId : '');
      setAdminCollege('');
      return;
    }
    setStaffName((prev) => prev || firebaseUser.displayName || '');
    if (userProfile) {
      setStaffId((prev) => prev || userProfile.staffId || '');
      setCollegeName((prev) => prev || userProfile.collegeName || '');
      setDepartmentName((prev) => prev || userProfile.department || '');
      setHodName((prev) => prev || userProfile.hodName || '');
      setAdvisorName((prev) => prev || userProfile.advisorName || '');
      setAdminCollege((prev) => prev || userProfile.collegeName || '');
      if (userProfile.studentId) {
        setRegNo(userProfile.studentId);
      }
    }
  }, [firebaseUser, userProfile, role, initialUserId]);

  useEffect(() => {
    let cancelled = false;
    async function checkAdmin() {
      if (!firebaseUser || role !== 'admin') {
        setAdminChecked(false);
        setIsAuthorizedAdmin(false);
        return;
      }
      const ok = await checkIsAdminUser(firebaseUser);
      if (cancelled) return;
      setIsAuthorizedAdmin(ok);
      setAdminChecked(true);
      if (ok && userProfile?.role === 'admin') {
        onAdminReady(userProfile);
      }
    }
    checkAdmin().catch(() => {
      if (!cancelled) {
        setIsAuthorizedAdmin(false);
        setAdminChecked(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser, role, userProfile]);

  async function handleGoogleSignIn() {
    setError(null);
    setBusy(true);
    try {
      await signInWithGooglePopup();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSwitchAccount() {
    setError(null);
    setBusy(true);
    try {
      await signOutFirebase();
    } finally {
      setBusy(false);
    }
  }

  async function handleStaffSetupSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    if (
      !staffName.trim() ||
      !staffId.trim() ||
      !collegeName.trim() ||
      !departmentName.trim() ||
      !hodName.trim() ||
      !advisorName.trim()
    ) {
      setError('Complete Faculty Name, Staff ID, College, Department, HOD Name, and Class Advisor Name.');
      return;
    }
    setBusy(true);
    try {
      const updated = await saveStaffSetup(firebaseUser, {
        name: staffName,
        staffId,
        collegeName,
        department: departmentName,
        hodName,
        advisorName,
      });
      onFacultyReady(updated);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save department setup.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStudentVerifySubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    setBusy(true);
    try {
      const { profile, student } = await verifyStudentAccess(firebaseUser, {
        registerNumber: regNo,
        advisorName: verifyAdvisor,
        departmentName: verifyDept,
        hodName: verifyHod,
      });
      onStudentVerified(profile, student);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAdminContinue(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    setError(null);
    if (!adminCollege.trim()) {
      setError('Enter the College / Institution Name you oversee.');
      return;
    }
    setBusy(true);
    try {
      const profile = await ensureAdminUserProfile(firebaseUser, adminCollege);
      onAdminReady(profile);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to enter Admin portal.');
    } finally {
      setBusy(false);
    }
  }

  const profileRoleConflict =
    firebaseUser &&
    userProfile &&
    ((role === 'faculty' && userProfile.role !== 'staff') ||
      (role === 'student' && userProfile.role !== 'student') ||
      (role === 'admin' && userProfile.role !== 'admin'));

  const inputCls = 'w-full pl-10 pr-3.5 py-2.5 text-sm';

  return (
    <div className="min-h-screen bg-sb-login flex flex-col justify-center items-center px-4 py-8 sm:py-12">
      <div className="sb-fade-up w-full max-w-md space-y-5">
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-bold text-[#102A43] dark:text-white hover:text-[#2563EB] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>SMART BYTE</span>
          </button>
          <span className="text-xs font-bold text-[#2563EB] dark:text-blue-400">{meta.title}</span>
        </div>

        <div className="sb-card p-4 flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-brand-gradient flex items-center justify-center shrink-0 text-white shadow-sm">
            <RoleIcon className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="flex-1 min-w-0">
            <h1 className="text-lg font-extrabold text-[#172B4D] dark:text-white truncate">{meta.title}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
              {!firebaseUser
                ? 'Firebase Cloud Sync Authentication'
                : role === 'faculty'
                  ? 'Department & HOD Setup'
                  : role === 'student'
                    ? 'Verify Class Advisor, Dept & HOD'
                    : 'College Admin Workspace'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowHelp((v) => !v)}
            aria-expanded={showHelp}
            className="text-xs font-semibold text-[#2563EB] dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <span>Guide</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showHelp ? 'rotate-180' : ''}`} />
          </button>
        </div>

        {showHelp && (
          <div className="rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 px-4 py-3 text-xs text-[#102A43] dark:text-blue-200 leading-relaxed">
            {meta.helpText}
          </div>
        )}

        <div className="sb-card p-6 sm:p-7 space-y-5">
          <div>
            <h2 className="text-2xl font-extrabold text-[#172B4D] dark:text-white">
              {!firebaseUser
                ? 'Welcome Back!'
                : role === 'faculty'
                  ? 'Set up your department'
                  : role === 'student'
                    ? 'Verify student access'
                    : 'Admin confirmation'}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {!firebaseUser
                ? 'Authenticate with your institutional Google account to enter Smart Byte Cloud Sync.'
                : role === 'faculty'
                  ? 'Enter your college, department, HOD, and class advisor details before adding students.'
                  : role === 'student'
                    ? 'Enter your Register Number plus Class Advisor, Department, and HOD names set by staff.'
                    : 'Confirm the college or institution workspace to manage.'}
            </p>
          </div>

          {error && (
            <div role="alert" className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {!firebaseUser && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={rememberDevice}
                    onChange={(e) => setRememberDevice(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  <span>Remember me on this browser</span>
                </label>
                <button
                  type="button"
                  onClick={onBack}
                  className="font-semibold text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
                >
                  Switch role
                </button>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleSignIn}
                className={`sb-interactive-card w-full min-h-[48px] flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl text-white text-sm font-bold disabled:opacity-60 cursor-pointer ${meta.btnClass}`}
              >
                <span>{busy ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {firebaseUser && (
            <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#172B4D] dark:text-white truncate">
                  {firebaseUser.displayName || firebaseUser.email}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{firebaseUser.email}</div>
              </div>
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#172B4D] dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] rounded-xl shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Switch</span>
              </button>
            </div>
          )}

          {profileRoleConflict && userProfile && (
            <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 space-y-2">
              <p className="font-bold">
                This Google account is registered as &ldquo;{userProfile.role}&rdquo;.
              </p>
              <p>Go back to choose the matching role or click Switch above to use another Google account.</p>
            </div>
          )}

          {firebaseUser && !profileRoleConflict && role === 'faculty' && (
            <form onSubmit={handleStaffSetupSubmit} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stf-name" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                    FACULTY NAME
                  </label>
                  <div className="relative">
                    <UserCircle2 className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                    <input
                      id="stf-name"
                      type="text"
                      value={staffName}
                      onChange={(e) => setStaffName(e.target.value)}
                      placeholder="Your name"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="stf-id" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                    STAFF ID
                  </label>
                  <div className="relative">
                    <IdCard className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                    <input
                      id="stf-id"
                      type="text"
                      value={staffId}
                      onChange={(e) => setStaffId(e.target.value)}
                      placeholder="e.g. FAC01"
                      className={`${inputCls} font-mono`}
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="stf-college" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                  COLLEGE NAME
                </label>
                <div className="relative">
                  <Building2 className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                  <input
                    id="stf-college"
                    type="text"
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="Enter college name"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stf-dept" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                  DEPARTMENT NAME
                </label>
                <div className="relative">
                  <GraduationCap className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                  <input
                    id="stf-dept"
                    type="text"
                    value={departmentName}
                    onChange={(e) => setDepartmentName(e.target.value)}
                    placeholder="e.g. Computer Science"
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="stf-hod" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                    HOD NAME
                  </label>
                  <div className="relative">
                    <UserCheck className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                    <input
                      id="stf-hod"
                      type="text"
                      value={hodName}
                      onChange={(e) => setHodName(e.target.value)}
                      placeholder="Head of Dept"
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="stf-advisor" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                    CLASS ADVISOR
                  </label>
                  <div className="relative">
                    <BadgeCheck className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                    <input
                      id="stf-advisor"
                      type="text"
                      value={advisorName}
                      onChange={(e) => setAdvisorName(e.target.value)}
                      placeholder="Advisor name"
                      className={inputCls}
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className={`sb-interactive-card w-full min-h-[52px] flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-white text-sm font-bold disabled:opacity-60 cursor-pointer ${meta.btnClass}`}
              >
                <span>{busy ? 'Saving department setup...' : 'Save Department & Continue'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}

          {firebaseUser && !profileRoleConflict && role === 'student' && (
            <form onSubmit={handleStudentVerifySubmit} className="space-y-3.5">
              <div>
                <label htmlFor="stu-reg" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                  REGISTER NUMBER
                </label>
                <div className="relative">
                  <IdCard className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                  <input
                    id="stu-reg"
                    type="text"
                    value={regNo}
                    disabled={Boolean(userProfile?.studentId)}
                    onChange={(e) => setRegNo(e.target.value)}
                    placeholder="Register Number created by staff"
                    className={`${inputCls} font-mono disabled:opacity-65`}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stu-adv" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                  CLASS ADVISOR NAME
                </label>
                <div className="relative">
                  <UserCheck className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                  <input
                    id="stu-adv"
                    type="text"
                    value={verifyAdvisor}
                    onChange={(e) => setVerifyAdvisor(e.target.value)}
                    placeholder="Exact Class Advisor name"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stu-dept" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                  DEPARTMENT NAME
                </label>
                <div className="relative">
                  <GraduationCap className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                  <input
                    id="stu-dept"
                    type="text"
                    value={verifyDept}
                    onChange={(e) => setVerifyDept(e.target.value)}
                    placeholder="Exact Department name"
                    className={inputCls}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="stu-hod" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                  HOD NAME
                </label>
                <div className="relative">
                  <BadgeCheck className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                  <input
                    id="stu-hod"
                    type="text"
                    value={verifyHod}
                    onChange={(e) => setVerifyHod(e.target.value)}
                    placeholder="Exact HOD name"
                    className={inputCls}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className={`sb-interactive-card w-full min-h-[52px] flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-white text-sm font-bold disabled:opacity-60 cursor-pointer ${meta.btnClass}`}
              >
                <span>{busy ? 'Verifying against Firestore...' : 'Verify & Open Student Portal'}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </form>
          )}

          {firebaseUser && !profileRoleConflict && role === 'admin' && (
            <>
              {!adminChecked ? (
                <div className="text-xs text-[#64748B] py-4 text-center">Checking admin authorization...</div>
              ) : !isAuthorizedAdmin ? (
                <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
                  <p className="font-bold">Not authorized as College Admin</p>
                  <p>
                    Signed-in account <span className="font-mono">{firebaseUser.email}</span> is not listed in College
                    Admin access. Switch to your authorized Admin Google account.
                  </p>
                </div>
              ) : (
                <form onSubmit={handleAdminContinue} className="space-y-4">
                  <div>
                    <label htmlFor="adm-col" className="block text-[11px] font-bold tracking-wider text-[#71809B] mb-1.5">
                      COLLEGE / INSTITUTION NAME
                    </label>
                    <div className="relative">
                      <Building2 className="w-4 h-4 text-[#7182A5] absolute left-3.5 top-3" aria-hidden="true" />
                      <input
                        id="adm-col"
                        type="text"
                        value={adminCollege}
                        onChange={(e) => setAdminCollege(e.target.value)}
                        placeholder="Enter college name"
                        className={inputCls}
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className={`sb-interactive-card w-full min-h-[52px] flex items-center justify-center gap-2 px-5 py-3 rounded-2xl text-white text-sm font-bold disabled:opacity-60 cursor-pointer ${meta.btnClass}`}
                  >
                    <span>{busy ? 'Opening Admin Portal...' : 'Open Admin Dashboard'}</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </form>
              )}
            </>
          )}

          <p className="text-center text-[11px] text-[#8A96AA] pt-1">
            Your college controls the information shown in your account.
          </p>
        </div>
      </div>
    </div>
  );
}
