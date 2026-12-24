import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  HelpCircle,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import type { PortalRole } from '../lib/firestoreStore';

interface CollegeItem {
  id: number;
  name: string;
  code: string;
}

interface DepartmentItem {
  id: number;
  name: string;
  code: string;
}

interface RegisterCardFormProps {
  role: 'student' | 'faculty';
  onRoleChange: (role: PortalRole) => void;
  onBackToLogin: (prefillId: string, notice: string) => void;
}

export function RegisterCardForm({ role, onRoleChange, onBackToLogin }: RegisterCardFormProps) {
  const [name, setName] = useState('');
  const [idNo, setIdNo] = useState('');
  const [colleges, setColleges] = useState<CollegeItem[]>([]);
  const [departments, setDepartments] = useState<DepartmentItem[]>([]);
  const [collegeId, setCollegeId] = useState<number>(0);
  const [departmentId, setDepartmentId] = useState<number>(0);
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);

  const [otpChallengeId, setOtpChallengeId] = useState<number | null>(null);
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/colleges')
      .then((r) => r.json())
      .then((list: CollegeItem[]) => {
        if (!active || !Array.isArray(list)) return;
        setColleges(list);
        if (list.length > 0) {
          setCollegeId(list[0].id);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!collegeId) {
      setDepartments([]);
      setDepartmentId(0);
      return;
    }
    let active = true;
    fetch(`/api/colleges/${collegeId}/departments`)
      .then((r) => r.json())
      .then((list: DepartmentItem[]) => {
        if (!active || !Array.isArray(list)) return;
        setDepartments(list);
        setDepartmentId(list.length > 0 ? list[0].id : 0);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [collegeId]);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError(`Enter your ${role === 'student' ? 'student' : 'faculty'} name.`);
      return;
    }
    if (!idNo.trim()) {
      setError(role === 'student' ? 'Enter your register number.' : 'Enter your Faculty ID.');
      return;
    }
    if (!collegeId || !departmentId) {
      setError('Select your college and department.');
      return;
    }
    if (!/^\d{10}$/.test(mobile.trim())) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: mobile.trim(), purpose: 'register' }),
      });
      const data = (await res.json()) as { challengeId?: number; demoOtp?: string; error?: string };
      if (!res.ok || !data.challengeId) {
        setError(data.error || 'Could not send verification OTP.');
        return;
      }
      setOtpChallengeId(data.challengeId);
      setDemoOtpHint(data.demoOtp ?? null);
    } catch {
      setError('Internet Connection Error. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCompleteRegistration(e: React.FormEvent) {
    e.preventDefault();
    if (!otpChallengeId) return;
    setError(null);
    if (!otpCode.trim()) {
      setError('Enter the 6-digit OTP.');
      return;
    }

    setBusy(true);
    try {
      const endpoint = role === 'student' ? '/api/auth/register/student' : '/api/auth/register/faculty';
      const body =
        role === 'student'
          ? {
              name: name.trim(),
              regNo: idNo.trim(),
              collegeId,
              departmentId,
              mobile: mobile.trim(),
              password,
              otpChallengeId,
              otpCode: otpCode.trim(),
            }
          : {
              name: name.trim(),
              staffId: idNo.trim(),
              collegeId,
              departmentId,
              mobile: mobile.trim(),
              password,
              otpChallengeId,
              otpCode: otpCode.trim(),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Registration failed. Verify your details match your approved college record.');
        return;
      }

      onBackToLogin(
        idNo.trim(),
        'Account activated! Sign in with your password to access your portal.'
      );
    } catch {
      setError('Internet Connection Error. Unable to reach server.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 space-y-3.5">
      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
        {(['student', 'faculty'] as const).map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              onRoleChange(r);
              setOtpChallengeId(null);
              setError(null);
            }}
            className={`py-2 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
              role === r
                ? 'bg-[#102A43] dark:bg-[#2563EB] text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-[#172B4D] dark:hover:text-white'
            }`}
          >
            {r === 'student' ? 'Student Activation' : 'Faculty Activation'}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 leading-relaxed"
        >
          {error}
        </div>
      )}

      {!otpChallengeId ? (
        <form onSubmit={handleRequestOtp} className="space-y-3">
          <div>
            <label htmlFor="reg-name" className="sr-only">
              Full Name
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="reg-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={role === 'student' ? 'Student Full Name' : 'Faculty Full Name'}
                className="w-full pl-10 pr-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div>
            <label htmlFor="reg-idno" className="sr-only">
              {role === 'student' ? 'Register Number' : 'Faculty ID'}
            </label>
            <input
              id="reg-idno"
              type="text"
              value={idNo}
              onChange={(e) => setIdNo(e.target.value)}
              placeholder={role === 'student' ? 'Register Number (e.g. 21CS002)' : 'Faculty ID (e.g. F002)'}
              className="w-full px-3.5 py-2.5 text-sm font-mono"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="reg-college" className="sr-only">
                College
              </label>
              <select
                id="reg-college"
                value={collegeId}
                onChange={(e) => setCollegeId(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm"
              >
                <option value={0}>Select College</option>
                {colleges.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="reg-dept" className="sr-only">
                Department
              </label>
              <select
                id="reg-dept"
                value={departmentId}
                onChange={(e) => setDepartmentId(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm"
              >
                <option value={0}>Select Department</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="reg-mobile" className="sr-only">
              Mobile Number
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="reg-mobile"
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="Registered 10-Digit Mobile"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="relative">
              <label htmlFor="reg-pw" className="sr-only">
                Password
              </label>
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
              <input
                id="reg-pw"
                type={showPw ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (min 6)"
                className="w-full pl-10 pr-10 py-2.5 text-sm"
              />
              <button
                type="button"
                onClick={() => setShowPw((v) => !v)}
                aria-label={showPw ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showPw ? <EyeOff className="w-4 h-4" aria-hidden="true" /> : <Eye className="w-4 h-4" aria-hidden="true" />}
              </button>
            </div>
            <div>
              <label htmlFor="reg-pw2" className="sr-only">
                Confirm Password
              </label>
              <input
                id="reg-pw2"
                type={showPw ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm Password"
                className="w-full px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="sb-interactive-card w-full min-h-[46px] rounded-xl bg-brand-gradient text-white text-sm font-bold flex items-center justify-center gap-2 shadow-md shadow-blue-900/20 disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <span>{busy ? 'Sending OTP...' : 'Send Verification OTP'}</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </form>
      ) : (
        <form onSubmit={handleCompleteRegistration} className="space-y-3">
          {demoOtpHint && (
            <div className="rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-3.5 py-2.5 text-xs text-[#102A43] dark:text-blue-200">
              <div className="flex items-center gap-1.5 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" aria-hidden="true" />
                <span>Verification OTP for {mobile}</span>
              </div>
              <div className="mt-1 font-mono text-sm font-bold tracking-widest tabular-nums">{demoOtpHint}</div>
            </div>
          )}

          <div>
            <label htmlFor="reg-otp" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
              Enter 6-Digit Verification OTP
            </label>
            <input
              id="reg-otp"
              type="text"
              maxLength={6}
              value={otpCode}
              onChange={(e) => setOtpCode(e.target.value)}
              placeholder="6-digit OTP code"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
            />
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setOtpChallengeId(null);
                setError(null);
              }}
              className="px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer whitespace-nowrap"
            >
              Edit Details
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 min-h-[46px] rounded-xl bg-brand-gradient text-white text-sm font-bold disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              {busy ? 'Activating...' : 'Verify OTP & Activate Account'}
            </button>
          </div>
        </form>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed text-center">
        Accounts are provisioned by authorized Faculty or College Admin. Activation requires an approved college record.
      </p>

      <button
        type="button"
        onClick={() => onBackToLogin('', '')}
        className="w-full py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#172B4D] dark:text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
        <span>Back to Sign In</span>
      </button>
    </div>
  );
}

interface ForgotPasswordModalProps {
  initialMobile: string;
  onClose: () => void;
  onPasswordResetDone: () => void;
}

export function ForgotPasswordModal({ initialMobile, onClose, onPasswordResetDone }: ForgotPasswordModalProps) {
  const [resetMobile, setResetMobile] = useState(initialMobile);
  const [otpChallengeId, setOtpChallengeId] = useState<number | null>(null);
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSuccess, setResetSuccess] = useState<string | null>(null);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setResetError(null);
    setResetSuccess(null);
    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mobile: resetMobile.trim(), purpose: 'reset_password' }),
      });
      const data = (await res.json()) as { challengeId?: number; demoOtp?: string; error?: string };
      if (!res.ok || !data.challengeId) {
        setResetError(data.error || 'Could not request OTP for this mobile number.');
        return;
      }
      setOtpChallengeId(data.challengeId);
      setDemoOtpHint(data.demoOtp ?? null);
    } catch {
      setResetError('Internet Connection Error while requesting OTP.');
    } finally {
      setResetBusy(false);
    }
  }

  async function handleResetPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!otpChallengeId) return;
    setResetError(null);
    setResetBusy(true);
    try {
      const res = await fetch('/api/auth/password/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mobile: resetMobile.trim(),
          otpChallengeId,
          otpCode: otpCode.trim(),
          newPassword,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setResetError(data.error || 'OTP Incorrect or Expired.');
        return;
      }
      setResetSuccess('Password updated cleanly. You can now sign in with your new password.');
      onPasswordResetDone();
    } catch {
      setResetError('Unable to reset password.');
    } finally {
      setResetBusy(false);
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-pw-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="bg-brand-gradient px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              <KeyRound className="w-4 h-4 text-white" aria-hidden="true" />
            </div>
            <div>
              <h2 id="forgot-pw-title" className="text-base font-bold text-white">
                Reset Password via OTP
              </h2>
              <p className="text-[11px] text-blue-100">Verify your registered 10-digit mobile number</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close password reset dialog"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {resetError && (
            <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {resetError}
            </div>
          )}

          {resetSuccess && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
              {resetSuccess}
            </div>
          )}

          {!otpChallengeId ? (
            <form onSubmit={handleRequestOtp} className="space-y-3.5">
              <div>
                <label htmlFor="reset-mobile" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Registered Mobile Number
                </label>
                <input
                  id="reset-mobile"
                  type="tel"
                  value={resetMobile}
                  onChange={(e) => setResetMobile(e.target.value)}
                  placeholder="10-digit mobile number"
                  className="w-full px-3.5 py-2.5 text-sm font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={resetBusy}
                className="w-full min-h-[44px] rounded-xl bg-brand-gradient text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {resetBusy ? 'Sending OTP...' : 'Send OTP'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              {demoOtpHint && (
                <div className="rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-3 py-2 text-xs text-[#102A43] dark:text-blue-200">
                  Preview OTP for <span className="font-mono font-bold">{resetMobile}</span>:{' '}
                  <span className="font-mono font-bold tracking-widest tabular-nums">{demoOtpHint}</span>
                </div>
              )}
              <div>
                <label htmlFor="reset-otp" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  6-Digit OTP Code
                </label>
                <input
                  id="reset-otp"
                  type="text"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="reset-newpw" className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  New Password (min 6 chars)
                </label>
                <input
                  id="reset-newpw"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Enter new password"
                  className="w-full px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOtpChallengeId(null);
                    setResetError(null);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Change Mobile
                </button>
                <button
                  type="submit"
                  disabled={resetBusy}
                  className="flex-1 min-h-[44px] rounded-xl bg-brand-gradient text-white text-sm font-bold disabled:opacity-60 cursor-pointer"
                >
                  {resetBusy ? 'Resetting...' : 'Verify OTP & Reset'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

interface UtilityInfoModalProps {
  mode: 'support' | 'privacy' | 'terms';
  onClose: () => void;
}

export function UtilityInfoModal({ mode, onClose }: UtilityInfoModalProps) {
  const title =
    mode === 'support' ? 'Contact College IT Support' : mode === 'privacy' ? 'Privacy Policy' : 'Terms & Conditions';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="utility-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="bg-brand-gradient px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center">
              {mode === 'support' ? (
                <HelpCircle className="w-4 h-4 text-white" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-white" aria-hidden="true" />
              )}
            </div>
            <h2 id="utility-modal-title" className="text-base font-bold text-white">
              {title}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {mode === 'support' && (
            <>
              <p>
                Need help activating your Student, Faculty, or Admin account or recovering from a device security lock?
              </p>
              <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                <div className="flex items-center gap-2 text-[#172B4D] dark:text-slate-100 font-semibold">
                  <Mail className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                  <span>campus-support@smartbyte.edu</span>
                </div>
                <div className="flex items-center gap-2 text-[#172B4D] dark:text-slate-100 font-semibold font-mono">
                  <Phone className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                  <span>+91 44 2257 8000 (Mon–Sat, 9 AM – 5 PM)</span>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Faculty and Admin accounts locked due to repeated failed attempts can be unlocked by your College Administrator.
              </p>
            </>
          )}

          {mode === 'privacy' && (
            <>
              <p>
                <strong>Data Scoped by Role:</strong> Academic records, attendance logs, fee receipts, and exam results are isolated per institution and accessible only to authorized roles.
              </p>
              <p>
                <strong>Session & Credential Protection:</strong> Passwords use salted cryptographic hashes and OTP challenges expire within 5 minutes. Session tokens are never stored in unencrypted browser storage.
              </p>
              <p>
                <strong>Device Audit:</strong> Sign-in timestamps, device labels, and security events are retained strictly for unauthorized access detection and compliance auditing.
              </p>
            </>
          )}

          {mode === 'terms' && (
            <>
              <p>
                <strong>Authorized Access Only:</strong> Student, Faculty, and Admin portals are restricted to enrolled students and verified staff of the institution.
              </p>
              <p>
                <strong>Account Responsibility:</strong> Never share passwords, one-time verification codes (OTP), or active device sessions. Suspicious logins trigger automatic alerts and temporary lockouts.
              </p>
              <p>
                <strong>Institutional Governance:</strong> Your College Administration controls academic calendars, attendance policies, account status, and data retention exports.
              </p>
            </>
          )}

          <div className="pt-2 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-[#102A43] dark:bg-[#2563EB] text-white text-xs font-bold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
