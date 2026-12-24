import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileText,
  GraduationCap,
  Headphones,
  Lock,
  Moon,
  Presentation,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import {
  loginWithPassword,
  useThemeMode,
  verifyMfaChallenge,
  type Session,
} from '../lib/api';
import type { PortalRole } from '../lib/firestoreStore';
import {
  APP_ZIP_DOWNLOAD_PATH,
  APP_ZIP_FILENAME,
  AndroidInstallControl,
} from './AndroidInstallControl';
import { AlumniPublicModal } from './AlumniPublicModal';
import {
  ForgotPasswordModal,
  RegisterCardForm,
  UtilityInfoModal,
} from './AuthModals';

interface WelcomeScreenProps {
  onPasswordLogin: (token: string, session: Session) => void;
  onContinueWithGoogle: (role: PortalRole, prefillUserId?: string) => Promise<void> | void;
  onOpenRoleSetup: (role: PortalRole, prefillUserId?: string) => void;
}

const ROLE_OPTIONS: Array<{
  role: PortalRole;
  topLabel: string;
  bottomLabel: string;
  label: string;
  idLabel: string;
  idPlaceholder: string;
  icon: typeof GraduationCap;
}> = [
  {
    role: 'student',
    topLabel: 'Student',
    bottomLabel: 'Login',
    label: 'Student',
    idLabel: 'Register Number / Mobile',
    idPlaceholder: 'Register Number / Mobile (e.g. 21CS001)',
    icon: GraduationCap,
  },
  {
    role: 'faculty',
    topLabel: 'Faculty',
    bottomLabel: 'Login',
    label: 'Faculty',
    idLabel: 'Faculty ID / Mobile',
    idPlaceholder: 'Faculty ID / Mobile (e.g. F001)',
    icon: Presentation,
  },
  {
    role: 'admin',
    topLabel: 'Admin',
    bottomLabel: 'Login',
    label: 'Admin',
    idLabel: 'Admin ID / Mobile',
    idPlaceholder: 'Admin ID / Mobile (e.g. ADMIN001)',
    icon: Settings,
  },
];

function InstitutionalCrest() {
  return (
    <svg
      viewBox="0 0 180 155"
      className="w-28 h-24 sm:w-36 sm:h-28 drop-shadow-md shrink-0"
      aria-hidden="true"
    >
      {/* Left & Right Gold Laurel Branches */}
      <g fill="#EAB308" stroke="#CA8A04" strokeWidth="0.6">
        <path d="M44 106 C28 90 26 58 40 34 C34 54 38 82 52 100 Z" />
        <ellipse cx="30" cy="78" rx="6" ry="3.2" transform="rotate(-35 30 78)" />
        <ellipse cx="28" cy="63" rx="6" ry="3.2" transform="rotate(-22 28 63)" />
        <ellipse cx="32" cy="48" rx="6" ry="3.2" transform="rotate(-10 32 48)" />
        <ellipse cx="38" cy="34" rx="5.5" ry="3" transform="rotate(8 38 34)" />
        <ellipse cx="36" cy="92" rx="6" ry="3.2" transform="rotate(-48 36 92)" />

        <path d="M136 106 C152 90 154 58 140 34 C146 54 142 82 128 100 Z" />
        <ellipse cx="150" cy="78" rx="6" ry="3.2" transform="rotate(35 150 78)" />
        <ellipse cx="152" cy="63" rx="6" ry="3.2" transform="rotate(22 152 63)" />
        <ellipse cx="148" cy="48" rx="6" ry="3.2" transform="rotate(10 148 48)" />
        <ellipse cx="142" cy="34" rx="5.5" ry="3" transform="rotate(-8 142 34)" />
        <ellipse cx="144" cy="92" rx="6" ry="3.2" transform="rotate(48 144 92)" />
      </g>

      {/* Graduation Cap */}
      <polygon points="90,10 132,27 90,44 48,27" fill="#0B2358" stroke="#FFFFFF" strokeWidth="1.8" />
      <path d="M64 34 V50 C64 56 116 56 116 50 V34 L90 45 Z" fill="#102E6B" stroke="#FFFFFF" strokeWidth="1.4" />
      <line x1="126" y1="29" x2="126" y2="51" stroke="#FACC15" strokeWidth="2.2" />
      <circle cx="126" cy="53" r="3" fill="#FACC15" />

      {/* Open Academic Book */}
      <path
        d="M52 62 C68 57 82 61 90 68 C98 61 112 57 128 62 V96 C112 91 98 95 90 102 C82 95 68 91 52 96 Z"
        fill="#1D4ED8"
        stroke="#FFFFFF"
        strokeWidth="2.2"
      />
      <line x1="90" y1="68" x2="90" y2="102" stroke="#FFFFFF" strokeWidth="2" />
      <path d="M60 72 H80 M60 79 H80 M60 86 H76" stroke="#DBEAFE" strokeWidth="2" strokeLinecap="round" />
      <path d="M100 72 H120 M100 79 H120 M104 86 H120" stroke="#DBEAFE" strokeWidth="2" strokeLinecap="round" />

      {/* Ribbon Banner */}
      <path d="M18 111 L40 105 L40 123 L18 127 L25 118 Z" fill="#071B46" stroke="#93C5FD" strokeWidth="1" />
      <path d="M162 111 L140 105 L140 123 L162 127 L155 118 Z" fill="#071B46" stroke="#93C5FD" strokeWidth="1" />
      <path
        d="M32 103 C66 95 114 95 148 103 L145 122 C112 114 68 114 35 122 Z"
        fill="#0B2358"
        stroke="#E2E8F0"
        strokeWidth="1.3"
      />
      <text
        x="90"
        y="113.5"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="5.2"
        fontWeight="700"
        letterSpacing="0.25"
      >
        KNOWLEDGE · DISCIPLINE · SUCCESS
      </text>
    </svg>
  );
}

export function WelcomeScreen({
  onPasswordLogin,
  onContinueWithGoogle,
  onOpenRoleSetup,
}: WelcomeScreenProps) {
  const { theme, toggleTheme } = useThemeMode();
  const [selectedRole, setSelectedRole] = useState<PortalRole>('student');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberDevice, setRememberDevice] = useState(true);

  const [mfaChallenge, setMfaChallenge] = useState<{
    challengeId: number;
    maskedMobile: string;
    requiresDeviceVerification: boolean;
    role: PortalRole;
    demoOtp?: string;
  } | null>(null);
  const [mfaOtp, setMfaOtp] = useState('');
  const [deviceVerifiedCheck, setDeviceVerifiedCheck] = useState(true);

  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [alumniOpen, setAlumniOpen] = useState(false);
  const [utilityModal, setUtilityModal] = useState<'support' | 'privacy' | 'terms' | null>(null);

  const activeTab = ROLE_OPTIONS.find((t) => t.role === selectedRole) ?? ROLE_OPTIONS[0];

  async function handleLoginSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanId = userId.trim();
    if (!cleanId) {
      setError(
        selectedRole === 'student'
          ? 'Enter your Register Number or registered mobile.'
          : selectedRole === 'faculty'
            ? 'Enter your Faculty ID or registered mobile.'
            : 'Enter your Admin ID or registered mobile.'
      );
      return;
    }
    if (!password) {
      setError('Enter your password.');
      return;
    }

    setBusy(true);
    try {
      const result = await loginWithPassword({
        userId: cleanId,
        password,
        role: selectedRole,
        rememberDevice,
      });

      if (result.status === 'mfa_required') {
        setMfaChallenge({
          challengeId: result.challengeId,
          maskedMobile: result.maskedMobile,
          requiresDeviceVerification: result.requiresDeviceVerification,
          role: result.role,
          demoOtp: result.demoOtp,
        });
        setMfaOtp('');
        setDeviceVerifiedCheck(true);
        return;
      }

      onPasswordLogin(result.token, result.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleMfaSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mfaChallenge) return;
    setError(null);

    if (!mfaOtp.trim()) {
      setError('Enter the 6-digit verification OTP.');
      return;
    }
    if (mfaChallenge.requiresDeviceVerification && !deviceVerifiedCheck) {
      setError('Device verification failed. Confirm this authorized device to proceed.');
      return;
    }

    setBusy(true);
    try {
      const verified = await verifyMfaChallenge({
        challengeId: mfaChallenge.challengeId,
        otpCode: mfaOtp.trim(),
        rememberDevice: rememberDevice || deviceVerifiedCheck,
      });
      onPasswordLogin(verified.token, verified.session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'OTP incorrect. Please verify and try again.');
    } finally {
      setBusy(false);
    }
  }

  async function handleGoogleClick() {
    setError(null);
    setGoogleBusy(true);
    try {
      await onContinueWithGoogle(selectedRole, userId.trim() || undefined);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Google Sign-In failed.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setGoogleBusy(false);
    }
  }

  return (
    <div
      className="min-h-screen flex flex-col relative overflow-x-hidden"
      style={{
        background:
          theme === 'dark'
            ? 'linear-gradient(155deg, #050C20 0%, #0B2152 48%, #040B1B 100%)'
            : 'linear-gradient(155deg, #071A4B 0%, #0E3C97 48%, #05163B 100%)',
      }}
    >
      {/* Subtle sweeping royal-blue ambient wave curves */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-0 w-full h-full opacity-45"
        aria-hidden="true"
      >
        <path
          d="M-80 280 C280 120 720 340 1520 120 L1520 0 L-80 0 Z"
          fill="rgba(37, 99, 235, 0.25)"
        />
        <path
          d="M-80 760 C340 620 960 880 1520 680 L1520 900 L-80 900 Z"
          fill="rgba(29, 78, 216, 0.28)"
        />
      </svg>

      {/* Main Centered Institutional Shell */}
      <main className="relative z-10 flex-1 w-full max-w-[900px] mx-auto px-3 sm:px-6 py-2.5 sm:py-4 flex flex-col justify-center">
        <div className="sb-fade-up rounded-[28px] overflow-hidden shadow-2xl border border-white/15 bg-white dark:bg-slate-900">
          {/* Top Campus Hero Wave */}
          <div className="relative min-h-[205px] sm:min-h-[218px] overflow-hidden bg-gradient-to-br from-[#0A2563] via-[#1552B5] to-[#3B82F6] text-white">
            {/* Sunlit modern campus building visual on the right side (cropped cleanly above/right of text) */}
            <div
              className="absolute inset-y-0 right-0 w-[68%] sm:w-[56%] overflow-hidden pointer-events-none select-none opacity-45 sm:opacity-95"
              style={{
                maskImage:
                  'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 22%, black 52%), linear-gradient(to bottom, black 68%, transparent 100%)',
                maskComposite: 'intersect',
                WebkitMaskImage:
                  'linear-gradient(to right, transparent 0%, rgba(0,0,0,0.45) 22%, black 52%)',
              }}
              aria-hidden="true"
            >
              <img
                src="/assets/aistudio/file_00000000b7bc8211821680c97aeae6f7_86967006.png"
                alt=""
                className="absolute right-0 -top-[34%] sm:-top-[40%] w-[195%] max-w-none h-auto"
              />
              <div
                className="absolute inset-x-0 bottom-0 h-14"
                style={{
                  background: 'linear-gradient(to bottom, transparent, rgba(16,56,138,0.88))',
                }}
              />
            </div>
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(92deg, rgba(7,27,78,0.92) 0%, rgba(15,52,130,0.72) 45%, rgba(25,84,184,0.12) 100%)',
              }}
              aria-hidden="true"
            />

            {/* Top Utility Bar inside Hero */}
            <div className="relative z-10 px-5 sm:px-8 pt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-white/95">
                <div className="w-7 h-7 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center">
                  <ShieldCheck className="w-4 h-4 text-white" aria-hidden="true" />
                </div>
                <span className="leading-tight">
                  Secure &amp; Trusted
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-sm cursor-pointer whitespace-nowrap"
                >
                  {theme === 'dark' ? (
                    <>
                      <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                      <span className="hidden sm:inline">Light</span>
                    </>
                  ) : (
                    <>
                      <Moon className="w-3.5 h-3.5 text-white" aria-hidden="true" />
                      <span className="hidden sm:inline">Dark</span>
                    </>
                  )}
                </button>
                <a
                  href={APP_ZIP_DOWNLOAD_PATH}
                  download={APP_ZIP_FILENAME}
                  aria-label="Download complete app ZIP"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Download .ZIP</span>
                </a>
                <AndroidInstallControl variant="top-bar" />
              </div>
            </div>

            {/* Crest + Institutional Title */}
            <div className="relative z-10 px-5 sm:px-8 pt-2 pb-12 sm:pb-14 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
              <InstitutionalCrest />
              <div className="space-y-0.5 drop-shadow-sm">
                <h1 className="font-display text-2xl sm:text-[32px] font-extrabold leading-tight tracking-tight text-white">
                  College Management System
                </h1>
                <p className="text-sm sm:text-base font-medium text-blue-100 tracking-wide">
                  Learn &nbsp;·&nbsp; Grow &nbsp;·&nbsp; Achieve
                </p>
              </div>
            </div>

            {/* Soft Curved Arch Transition into White Login Sheet */}
            <svg
              viewBox="0 0 1440 96"
              preserveAspectRatio="none"
              className="absolute bottom-0 inset-x-0 w-full h-9 sm:h-11 pointer-events-none"
              aria-hidden="true"
            >
              <path
                d="M0,96 L0,76 C420,-6 1020,-6 1440,76 L1440,96 Z"
                className="fill-white dark:fill-slate-900"
              />
            </svg>
          </div>

          {/* Arched White / Dark Authentication Body */}
          <div className="relative bg-white dark:bg-slate-900 px-5 sm:px-9 pt-0.5 pb-5">
            <div className="max-w-[540px] mx-auto">
              <div className="text-center">
                <h2 className="font-display text-2xl sm:text-[28px] font-extrabold text-[#0B224D] dark:text-white">
                  {mfaChallenge
                    ? 'Verify Identity & Device'
                    : authMode === 'register'
                      ? 'Activate Account'
                      : 'Welcome Back!'}
                </h2>
                <p className="mt-1 text-sm text-[#1E3A5F] dark:text-slate-300">
                  {mfaChallenge
                    ? 'Complete multi-factor verification to authorize this session.'
                    : authMode === 'register'
                      ? 'Activate your approved Student or Faculty record via OTP.'
                      : 'Sign in to access your account'}
                </p>
              </div>

              {mfaChallenge ? (
                <form onSubmit={handleMfaSubmit} className="mt-5 space-y-4">
                  <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                    <ShieldAlert className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
                    <div className="space-y-1">
                      <div className="font-bold">
                        {mfaChallenge.role === 'admin'
                          ? 'Mandatory Admin Multi-Factor & Device Check'
                          : 'OTP & Device Verification Required'}
                      </div>
                      <div>
                        A 6-digit security OTP was dispatched to{' '}
                        <span className="font-mono font-bold">{mfaChallenge.maskedMobile}</span>.
                      </div>
                      {mfaChallenge.demoOtp && (
                        <div className="pt-1 font-mono text-sm font-extrabold tracking-widest text-[#102A43] dark:text-white tabular-nums">
                          Preview OTP: {mfaChallenge.demoOtp}
                        </div>
                      )}
                    </div>
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300"
                    >
                      {error}
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="mfa-otp-input"
                      className="block text-xs font-semibold text-[#172B4D] dark:text-slate-200 mb-1.5"
                    >
                      6-Digit MFA Verification Code
                    </label>
                    <input
                      id="mfa-otp-input"
                      type="text"
                      maxLength={6}
                      value={mfaOtp}
                      onChange={(e) => setMfaOtp(e.target.value)}
                      placeholder="Enter 6-digit OTP"
                      className="w-full px-4 py-3 text-sm font-mono tracking-widest tabular-nums"
                    />
                  </div>

                  {mfaChallenge.requiresDeviceVerification && (
                    <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-[#172B4D] dark:text-slate-200 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={deviceVerifiedCheck}
                        onChange={(e) => setDeviceVerifiedCheck(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>Verify and authorize this browser device for secure college access</span>
                    </label>
                  )}

                  <div className="flex gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        setMfaChallenge(null);
                        setError(null);
                      }}
                      className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Back</span>
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="flex-1 min-h-[48px] rounded-full bg-gradient-to-r from-[#0C87FA] via-[#0B57D0] to-[#082A8C] text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer shadow-md shadow-blue-900/20"
                    >
                      <span>{busy ? 'Verifying...' : 'Verify & Enter Portal'}</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </form>
              ) : authMode === 'login' ? (
                <>
                  {/* 3 Role Selection Cards (Student Login | Faculty Login | Admin Login) */}
                  <div
                    role="tablist"
                    aria-label="Select Your Account"
                    className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3"
                  >
                    {ROLE_OPTIONS.map((item) => {
                      const Icon = item.icon;
                      const active = selectedRole === item.role;
                      return (
                        <button
                          key={item.role}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => {
                            setSelectedRole(item.role);
                            setError(null);
                            setNotice(null);
                          }}
                          className={`relative min-h-[60px] px-2.5 sm:px-4 py-2.5 rounded-2xl border flex items-center justify-center sm:justify-start gap-2 sm:gap-3 text-left cursor-pointer ${
                            active
                              ? 'bg-gradient-to-br from-[#1C87FA] via-[#135BD7] to-[#0A3193] text-white border-[#1C87FA] shadow-lg shadow-blue-900/20'
                              : 'bg-white dark:bg-slate-800/80 text-[#0B224D] dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-[#2563EB] shadow-xs'
                          }`}
                        >
                          {active && (
                            <span
                              className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-white text-[#0B57D0] border border-blue-200 shadow-sm flex items-center justify-center"
                              aria-hidden="true"
                            >
                              <Check className="w-3 h-3 stroke-[3]" />
                            </span>
                          )}
                          <Icon
                            className={`w-5 h-5 sm:w-6 sm:h-6 shrink-0 ${
                              active ? 'text-white' : 'text-[#0B224D] dark:text-blue-400'
                            }`}
                            aria-hidden="true"
                          />
                          <span className="leading-tight">
                            <span className="block text-xs sm:text-sm font-bold">{item.topLabel}</span>
                            <span
                              className={`block text-[11px] sm:text-xs font-medium ${
                                active ? 'text-blue-100' : 'text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {item.bottomLabel}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {error && (
                    <div
                      role="alert"
                      className="mt-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300 leading-relaxed"
                    >
                      {error}
                    </div>
                  )}

                  {notice && (
                    <div className="mt-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{notice}</span>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="mt-4 space-y-3">
                    <div>
                      <label htmlFor="sb-login-id" className="sr-only">
                        {activeTab.idLabel}
                      </label>
                      <div className="relative">
                        <User
                          className="w-4.5 h-4.5 text-[#1E3A5F] dark:text-slate-400 absolute left-4 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          id="sb-login-id"
                          type="text"
                          value={userId}
                          onChange={(e) => setUserId(e.target.value)}
                          placeholder={activeTab.idPlaceholder}
                          autoComplete="username"
                          className="w-full pl-11 pr-4 py-3 text-sm rounded-2xl"
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="sb-login-password" className="sr-only">
                        Password
                      </label>
                      <div className="relative">
                        <Lock
                          className="w-4.5 h-4.5 text-[#1E3A5F] dark:text-slate-400 absolute left-4 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          id="sb-login-password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Password"
                          autoComplete="current-password"
                          className="w-full pl-11 pr-11 py-3 text-sm rounded-2xl"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((v) => !v)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#475569] dark:text-slate-400 hover:text-[#0B224D] dark:hover:text-slate-200 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4.5 h-4.5" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4.5 h-4.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs sm:text-sm">
                      <label className="inline-flex items-center gap-2 text-[#172B4D] dark:text-slate-200 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={rememberDevice}
                          onChange={(e) => setRememberDevice(e.target.checked)}
                          className="w-4 h-4 rounded"
                        />
                        <span>Remember Me</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => setForgotOpen(true)}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#0B57D0] dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Forgot Password?</span>
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="sb-interactive-card w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#0E8BFF] via-[#0B57D0] to-[#082A8C] text-white text-base font-bold flex items-center justify-center gap-3 shadow-lg shadow-blue-900/25 disabled:opacity-60 cursor-pointer"
                    >
                      <span className="w-6 h-6 rounded-full bg-white text-[#0B57D0] flex items-center justify-center">
                        <ArrowRight className="w-3.5 h-3.5 stroke-[2.6]" aria-hidden="true" />
                      </span>
                      <span>{busy ? 'Authenticating...' : 'Login'}</span>
                    </button>

                    {selectedRole === 'admin' && (
                      <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                        Admin sign-in requires Mandatory MFA OTP &amp; Device Verification on step 2.
                      </p>
                    )}
                  </form>

                  {/* OR Divider */}
                  <div className="my-3 flex items-center gap-3">
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                    <span className="px-3 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-[11px] font-bold text-[#1E3A5F] dark:text-slate-300">
                      OR
                    </span>
                    <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                  </div>

                  {/* Continue with Google Button */}
                  <button
                    type="button"
                    disabled={googleBusy}
                    onClick={handleGoogleClick}
                    className="sb-interactive-card w-full min-h-[48px] px-4 py-2 rounded-full bg-white hover:bg-slate-50 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-600 text-[#172554] dark:text-white flex items-center justify-center gap-3 shadow-xs cursor-pointer disabled:opacity-60"
                  >
                    <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                      />
                    </svg>
                    <span className="text-left leading-tight">
                      <span className="block text-sm font-bold">
                        {googleBusy ? 'Connecting to Google...' : 'Continue with Google'}
                      </span>
                      <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-300">
                        Sign in to {activeTab.label} Cloud Portal
                      </span>
                    </span>
                  </button>

                  {/* Secondary Account Actions */}
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs">
                    {selectedRole !== 'admin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setNotice(null);
                          setAuthMode('register');
                        }}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#0B224D] dark:text-slate-200 hover:text-[#2563EB] dark:hover:text-blue-400 cursor-pointer"
                      >
                        <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>New here? Activate</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setAlumniOpen(true)}
                      className="inline-flex items-center gap-1 font-semibold text-[#0D9488] dark:text-teal-400 hover:underline cursor-pointer"
                    >
                      <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Alumni Meet Portal</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenRoleSetup(selectedRole, userId.trim() || undefined)}
                      className="inline-flex items-center gap-1 font-medium text-slate-500 dark:text-slate-400 hover:text-[#2563EB] dark:hover:text-blue-400 cursor-pointer"
                    >
                      <span>Firebase Cloud Sync</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </>
              ) : (
                <RegisterCardForm
                  role={selectedRole === 'faculty' ? 'faculty' : 'student'}
                  onRoleChange={(r) => setSelectedRole(r)}
                  onBackToLogin={(prefillId, successMsg) => {
                    if (prefillId) setUserId(prefillId);
                    setPassword('');
                    setError(null);
                    setNotice(successMsg || null);
                    setAuthMode('login');
                  }}
                />
              )}
            </div>

            {/* 3-Column Security Trust Strip */}
            <div className="mt-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 dark:divide-slate-700">
              <div className="px-4 py-2.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5 text-[#16A34A]" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#0B224D] dark:text-white">OTP Verification</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Extra layer of security</div>
                </div>
              </div>

              <div className="px-4 py-2.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-950/70 flex items-center justify-center shrink-0">
                  <Lock className="w-4.5 h-4.5 text-[#0B224D] dark:text-blue-300" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#0B224D] dark:text-white">Secure Access</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Your data is safe</div>
                </div>
              </div>

              <div className="px-4 py-2.5 flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/70 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-4.5 h-4.5 text-[#16A34A]" aria-hidden="true" />
                </div>
                <div>
                  <div className="text-xs font-bold text-[#0B224D] dark:text-white">Privacy First</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">We never share your data</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Navy Wave Footer */}
        <footer className="mt-3.5 px-4 text-center text-white space-y-2">
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-blue-100">
            <button
              type="button"
              onClick={() => setUtilityModal('privacy')}
              className="inline-flex items-center gap-1.5 hover:text-white hover:underline cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Privacy Policy</span>
            </button>
            <span className="text-blue-300/60" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => setUtilityModal('terms')}
              className="inline-flex items-center gap-1.5 hover:text-white hover:underline cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Terms &amp; Conditions</span>
            </button>
            <span className="text-blue-300/60" aria-hidden="true">|</span>
            <button
              type="button"
              onClick={() => setUtilityModal('support')}
              className="inline-flex items-center gap-1.5 hover:text-white hover:underline cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Contact Support</span>
            </button>
          </div>

          <div className="flex items-center justify-center gap-3 max-w-md mx-auto">
            <div className="h-px flex-1 bg-white/20" />
            <p className="text-xs italic text-blue-100/90 tracking-wide">
              Building a Better Future Together
            </p>
            <div className="h-px flex-1 bg-white/20" />
          </div>
        </footer>
      </main>

      {forgotOpen && (
        <ForgotPasswordModal
          initialMobile={/^\d{10}$/.test(userId.trim()) ? userId.trim() : ''}
          onClose={() => setForgotOpen(false)}
          onPasswordResetDone={() => setPassword('')}
        />
      )}

      {utilityModal && (
        <UtilityInfoModal
          mode={utilityModal}
          onClose={() => setUtilityModal(null)}
        />
      )}

      {alumniOpen && <AlumniPublicModal onClose={() => setAlumniOpen(false)} />}
    </div>
  );
}
