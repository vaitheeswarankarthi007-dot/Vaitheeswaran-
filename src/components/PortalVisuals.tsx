import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Database,
  Download,
  Globe,
  HelpCircle,
  Info,
  Lock,
  LogOut,
  Moon,
  Printer,
  ShieldCheck,
  Sun,
  User,
  X,
} from 'lucide-react';
import { formatRupee, useThemeMode } from '../lib/api';

export type UiLanguage = 'en' | 'ta';

const LANG_KEY = 'sb_ui_lang';

const LANG_EVENT = 'sb-lang-change';

export function useUiLanguage() {
  const [language, setLanguageState] = useState<UiLanguage>(() => {
    try {
      if (typeof window === 'undefined') return 'en';
      return window.localStorage.getItem(LANG_KEY) === 'ta' ? 'ta' : 'en';
    } catch {
      return 'en';
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onLangEvent = (ev: Event) => {
      const next = (ev as CustomEvent<UiLanguage>).detail;
      if (next === 'en' || next === 'ta') {
        setLanguageState((curr) => (curr === next ? curr : next));
      }
    };
    window.addEventListener(LANG_EVENT, onLangEvent);
    return () => window.removeEventListener(LANG_EVENT, onLangEvent);
  }, []);

  const setLanguage = (next: UiLanguage | ((prev: UiLanguage) => UiLanguage)) => {
    const resolved = typeof next === 'function' ? next(language) : next;
    setLanguageState(resolved);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(LANG_KEY, resolved);
        window.dispatchEvent(new CustomEvent<UiLanguage>(LANG_EVENT, { detail: resolved }));
      }
    } catch {
      // Ignore storage failures
    }
  };

  return {
    language,
    setLanguage,
    toggleLanguage: () => setLanguage(language === 'en' ? 'ta' : 'en'),
  };
}

export function RoleCurvedBanner({
  role,
  greeting,
  name,
  subtitle,
  unreadCount = 0,
  onNotificationClick,
  rightSlot,
}: {
  role: 'student' | 'faculty' | 'admin';
  greeting: string;
  name: string;
  subtitle: string;
  unreadCount?: number;
  onNotificationClick?: () => void;
  rightSlot?: React.ReactNode;
}) {
  const gradientClass =
    role === 'admin'
      ? 'bg-role-admin'
      : role === 'faculty'
        ? 'bg-role-faculty'
        : 'bg-role-student';

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'SB';

  return (
    <section
      className={`relative overflow-hidden rounded-[26px] ${gradientClass} text-white px-5 py-6 sm:px-7 sm:py-7 shadow-lg`}
    >
      {/* Curved wave & orb accent matching Smart Byte mobile/web mockups */}
      <svg
        viewBox="0 0 800 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
        aria-hidden="true"
      >
        <path
          d="M0,165 C190,115 390,210 620,130 C710,98 765,70 800,45 L800,220 L0,220 Z"
          fill="rgba(255,255,255,0.22)"
        />
        <circle cx="715" cy="40" r="88" fill="rgba(255,255,255,0.14)" />
      </svg>

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-white/85 tracking-wide">
            {subtitle}
          </div>
          <h2 className="font-display text-2xl sm:text-[28px] font-extrabold leading-tight mt-0.5 text-white">
            {greeting}
          </h2>
          <div className="text-sm font-medium text-white/95 mt-1 truncate">
            {name}
          </div>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
          {rightSlot}
          {onNotificationClick && (
            <button
              type="button"
              onClick={onNotificationClick}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative w-11 h-11 rounded-2xl bg-white/18 hover:bg-white/28 border border-white/25 flex items-center justify-center text-white cursor-pointer"
            >
              <Bell className="w-5 h-5" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-amber-400 text-[#172554] text-[10px] font-extrabold flex items-center justify-center tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
          )}
          <div
            className="w-11 h-11 rounded-2xl bg-white/20 border border-white/35 flex items-center justify-center font-display font-extrabold text-sm text-white shrink-0"
            aria-hidden="true"
          >
            {initials}
          </div>
        </div>
      </div>
    </section>
  );
}

export function AttendanceDonutRing({
  percentage,
  size = 136,
  strokeWidth = 13,
  sublabel = 'Overall',
  compact = false,
}: {
  percentage: number;
  size?: number;
  strokeWidth?: number;
  sublabel?: string;
  compact?: boolean;
}) {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percentage) ? percentage : 0));
  const r = (size - strokeWidth) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  const gradId = compact ? 'sbDonutCompact' : 'sbDonutLarge';

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Attendance ${clamped.toFixed(compact ? 0 : 1)}%`}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <defs>
          <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="55%" stopColor="#0EA5E9" />
            <stop offset="100%" stopColor="#6366F1" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          className="stroke-slate-200 dark:stroke-slate-700/80"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gradId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span
          className={`font-display font-extrabold text-[#172554] dark:text-white tabular-nums leading-none ${
            compact ? 'text-lg' : 'text-3xl'
          }`}
        >
          {Math.round(clamped)}%
        </span>
        {!compact && (
          <span className="text-xs font-medium text-[#5B6B88] dark:text-slate-400 mt-1">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}

export function MonthlyAttendanceBarChart({
  data,
}: {
  data: Array<{ month: string; pct: number; present?: number; total?: number }>;
}) {
  const safeData =
    data.length > 0
      ? data
      : [
          { month: 'Jan', pct: 0 },
          { month: 'Feb', pct: 0 },
          { month: 'Mar', pct: 0 },
          { month: 'Apr', pct: 0 },
          { month: 'May', pct: 0 },
        ];

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-5 sm:grid-cols-6 gap-2.5 items-end h-36 pt-4 px-2">
        {safeData.slice(-6).map((item, idx) => {
          const h = Math.max(8, Math.min(100, item.pct));
          return (
            <div key={`${item.month}-${idx}`} className="flex flex-col items-center gap-1.5 h-full justify-end">
              <span className="text-[11px] font-bold text-[#172554] dark:text-slate-200 tabular-nums">
                {Math.round(item.pct)}%
              </span>
              <div className="w-full max-w-[34px] h-24 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-end overflow-hidden p-0.5">
                <div
                  className="w-full rounded-lg transition-all duration-300"
                  style={{
                    height: `${h}%`,
                    background: 'linear-gradient(180deg, #7C3AED 0%, #4F46E5 55%, #06B6D4 100%)',
                  }}
                />
              </div>
              <span className="text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400">
                {item.month}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function FeeParticularsCard({
  total,
  paid,
  pending,
  due,
  academicYear,
  particulars,
  onDownloadReceipt,
  actionLabel = 'Download Fee Receipt',
}: {
  total: number;
  paid: number;
  pending: number;
  due: string | null;
  academicYear?: string;
  particulars?: {
    tuitionFee: number;
    developmentFee: number;
    otherFee: number;
    totalAmount: number;
  };
  onDownloadReceipt: () => void;
  actionLabel?: string;
}) {
  const p = particulars ?? {
    tuitionFee: Math.round(total * 0.6),
    developmentFee: Math.round(total * 0.2),
    otherFee: Math.max(0, total - Math.round(total * 0.6) - Math.round(total * 0.2)),
    totalAmount: total,
  };
  const isPaid = pending <= 0 && total > 0;

  return (
    <div className="space-y-4">
      {/* Total Fee Gradient Banner Card */}
      <div className="rounded-[22px] bg-gradient-to-br from-[#EEF4FF] via-[#F5F3FF] to-[#ECFEFF] dark:from-slate-800 dark:via-slate-800/90 dark:to-indigo-950/60 border border-indigo-200/70 dark:border-slate-700 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs font-semibold text-[#5B6B88] dark:text-slate-400">
            Total Fee {academicYear ? `· ${academicYear}` : ''}
          </div>
          <div className="font-display text-3xl font-extrabold text-[#172554] dark:text-white mt-1 tabular-nums">
            {formatRupee(total)}
          </div>
          <div className="mt-1.5 text-xs text-[#5B6B88] dark:text-slate-400 tabular-nums">
            Paid: <span className="font-bold text-emerald-700 dark:text-emerald-400">{formatRupee(paid)}</span>
            {' · '}
            Pending: <span className="font-bold text-amber-700 dark:text-amber-400">{formatRupee(pending)}</span>
            {due ? ` · Due ${due}` : ''}
          </div>
        </div>
        <div
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold ${
            isPaid
              ? 'bg-emerald-600 text-white'
              : pending > 0
                ? 'bg-amber-500 text-[#172554]'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
          <span>{isPaid ? 'Paid' : total === 0 ? 'Not Assigned' : 'Balance Due'}</span>
        </div>
      </div>

      {/* Itemized Fee Particulars */}
      <div className="sb-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#172554] dark:text-white">Fee Particulars</h3>
          <span className="text-xs text-[#5B6B88] dark:text-slate-400">Institutional Breakdown</span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-[#5B6B88] dark:text-slate-300">Tuition Fee</span>
            <span className="font-semibold text-[#172554] dark:text-white tabular-nums">
              {formatRupee(p.tuitionFee)}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-[#5B6B88] dark:text-slate-300">Development Fee</span>
            <span className="font-semibold text-[#172554] dark:text-white tabular-nums">
              {formatRupee(p.developmentFee)}
            </span>
          </div>
          <div className="py-2.5 flex items-center justify-between">
            <span className="text-[#5B6B88] dark:text-slate-300">Library, Lab &amp; Others</span>
            <span className="font-semibold text-[#172554] dark:text-white tabular-nums">
              {formatRupee(p.otherFee)}
            </span>
          </div>
          <div className="pt-3 flex items-center justify-between font-bold text-base">
            <span className="text-[#172554] dark:text-white">Total Amount</span>
            <span className="text-[#4F46E5] dark:text-blue-400 tabular-nums">
              {formatRupee(p.totalAmount)}
            </span>
          </div>
        </div>

        <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-[11px] text-[#5B6B88] dark:text-slate-400">
            Online settlements are verified by College Accounts; export your official receipt summary below.
          </p>
          <button
            type="button"
            onClick={onDownloadReceipt}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#6D28D9] via-[#4F46E5] to-[#0EA5E9] text-white text-xs font-bold shadow-sm hover:opacity-95 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>{actionLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export interface UnifiedNotificationItem {
  id: string | number;
  title: string;
  body: string;
  createdAt: string;
  category: 'important' | 'updates';
  kindLabel: string;
  isRead?: boolean;
  canMarkRead?: boolean;
}

export function NotificationsPanel({
  items,
  onMarkRead,
}: {
  items: UnifiedNotificationItem[];
  onMarkRead?: (id: string | number) => void;
}) {
  const [filter, setFilter] = useState<'all' | 'important' | 'updates'>('all');

  const filtered = items.filter((item) => {
    if (filter === 'all') return true;
    return item.category === filter;
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="tablist" aria-label="Filter notifications" className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 gap-1">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'important', label: 'Important' },
              { id: 'updates', label: 'Updates' },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#4F46E5] to-[#2563EB] text-white shadow-xs'
                    : 'text-[#5B6B88] dark:text-slate-300 hover:text-[#172554] dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-[#5B6B88] dark:text-slate-400 tabular-nums">
          {filtered.length} {filtered.length === 1 ? 'item' : 'items'}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="sb-card p-8 text-center text-sm text-[#5B6B88] dark:text-slate-400">
          No notifications in this category yet.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((n) => {
            const iconBox =
              n.kindLabel.toLowerCase().includes('fee')
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                : n.kindLabel.toLowerCase().includes('exam')
                  ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                  : n.kindLabel.toLowerCase().includes('material') || n.kindLabel.toLowerCase().includes('library')
                    ? 'bg-sky-100 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                    : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300';

            return (
              <div
                key={n.id}
                className={`sb-card p-4 flex items-start justify-between gap-3 ${
                  n.isRead ? 'opacity-80' : ''
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconBox}`}>
                    {n.kindLabel.toLowerCase().includes('fee') ? (
                      <CreditCard className="w-5 h-5" aria-hidden="true" />
                    ) : n.kindLabel.toLowerCase().includes('exam') ? (
                      <Calendar className="w-5 h-5" aria-hidden="true" />
                    ) : (
                      <BookOpen className="w-5 h-5" aria-hidden="true" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#172554] dark:text-white">
                      {n.title}
                    </div>
                    <p className="text-xs text-[#5B6B88] dark:text-slate-300 mt-1 leading-relaxed">
                      {n.body}
                    </p>
                    <div className="text-[11px] text-[#5B6B88] dark:text-slate-400 mt-1.5">
                      <span>{n.kindLabel}</span>
                      <span aria-hidden="true"> · </span>
                      <span className="tabular-nums">{n.createdAt}</span>
                      {n.isRead !== undefined && (
                        <>
                          <span aria-hidden="true"> · </span>
                          <span className={n.isRead ? 'text-slate-400' : 'font-bold text-[#2563EB] dark:text-blue-400'}>
                            {n.isRead ? 'Read' : 'Unread'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                {n.canMarkRead && !n.isRead && onMarkRead && (
                  <button
                    type="button"
                    onClick={() => onMarkRead(n.id)}
                    className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-xs font-semibold text-[#172554] dark:text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Mark read
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function PortalSettingsPanel({
  name,
  subtitle,
  roleLabel,
  onOpenSecurity,
  onOpenProfile,
  onLogout,
  extraSection,
}: {
  name: string;
  subtitle: string;
  roleLabel: string;
  onOpenSecurity?: () => void;
  onOpenProfile?: () => void;
  onLogout: () => void;
  extraSection?: React.ReactNode;
}) {
  const { theme, toggleTheme } = useThemeMode();
  const { language, toggleLanguage } = useUiLanguage();
  const [pushAlerts, setPushAlerts] = useState(true);
  const [modal, setModal] = useState<'help' | 'about' | null>(null);

  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || 'SB';

  return (
    <div className="max-w-3xl space-y-5">
      {/* Profile Header Card matching Smart Byte Settings */}
      <div className="sb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#4F46E5] to-[#06B6D4] text-white font-display font-extrabold text-lg flex items-center justify-center shrink-0">
            {initials}
          </div>
          <div className="min-w-0">
            <h3 className="font-display text-lg font-extrabold text-[#172554] dark:text-white truncate">
              {name}
            </h3>
            <p className="text-xs text-[#5B6B88] dark:text-slate-400 truncate mt-0.5">
              {subtitle} · {roleLabel}
            </p>
          </div>
        </div>
        {onOpenProfile && (
          <button
            type="button"
            onClick={onOpenProfile}
            className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-[#172554] dark:text-white cursor-pointer whitespace-nowrap"
          >
            View Profile
          </button>
        )}
      </div>

      {/* Menu Controls */}
      <div className="sb-card divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
        {onOpenProfile && (
          <button
            type="button"
            onClick={onOpenProfile}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm font-semibold text-[#172554] dark:text-white">
              <User className="w-4.5 h-4.5 text-[#4F46E5] dark:text-blue-400" aria-hidden="true" />
              <span>{language === 'ta' ? 'சுயவிவர அமைப்புகள் (Profile Settings)' : 'Profile Settings'}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </button>
        )}

        <div className="px-5 py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Bell className="w-4.5 h-4.5 text-[#4F46E5] dark:text-blue-400" aria-hidden="true" />
            <div>
              <div className="text-sm font-semibold text-[#172554] dark:text-white">
                {language === 'ta' ? 'அறிவிப்புகள் (Notifications)' : 'Notifications'}
              </div>
              <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">
                Academic alerts, fee reminders &amp; exam circulars
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={pushAlerts}
            aria-label="Toggle notifications"
            onClick={() => setPushAlerts((v) => !v)}
            className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer ${
              pushAlerts ? 'bg-[#0EA5E9]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                pushAlerts ? 'translate-x-5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#172554] dark:text-white">
            {theme === 'dark' ? (
              <Moon className="w-4.5 h-4.5 text-amber-400" aria-hidden="true" />
            ) : (
              <Sun className="w-4.5 h-4.5 text-[#4F46E5]" aria-hidden="true" />
            )}
            <span>Theme Mode</span>
          </span>
          <span className="text-xs font-bold text-[#4F46E5] dark:text-blue-400">
            {theme === 'dark' ? 'Dark' : 'Light'}
          </span>
        </button>

        <button
          type="button"
          onClick={toggleLanguage}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#172554] dark:text-white">
            <Globe className="w-4.5 h-4.5 text-[#0D9488] dark:text-teal-400" aria-hidden="true" />
            <span>Language</span>
          </span>
          <span className="text-xs font-bold text-[#0D9488] dark:text-teal-400">
            {language === 'ta' ? 'தமிழ் / EN' : 'English'}
          </span>
        </button>

        {onOpenSecurity && (
          <button
            type="button"
            onClick={onOpenSecurity}
            className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
          >
            <span className="flex items-center gap-3 text-sm font-semibold text-[#172554] dark:text-white">
              <Lock className="w-4.5 h-4.5 text-[#4F46E5] dark:text-blue-400" aria-hidden="true" />
              <span>Privacy &amp; Security</span>
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={() => setModal('help')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#172554] dark:text-white">
            <HelpCircle className="w-4.5 h-4.5 text-[#4F46E5] dark:text-blue-400" aria-hidden="true" />
            <span>Help &amp; Support</span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => setModal('about')}
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
        >
          <span className="flex items-center gap-3 text-sm font-semibold text-[#172554] dark:text-white">
            <Info className="w-4.5 h-4.5 text-[#4F46E5] dark:text-blue-400" aria-hidden="true" />
            <span>About App</span>
          </span>
          <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
        </button>
      </div>

      {extraSection}

      <button
        type="button"
        onClick={onLogout}
        className="w-full min-h-[48px] rounded-2xl border-2 border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 hover:bg-red-100 dark:hover:bg-red-950/60 text-red-700 dark:text-red-300 text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
      >
        <LogOut className="w-4 h-4" aria-hidden="true" />
        <span>Logout</span>
      </button>

      {modal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="sb-card max-w-md w-full p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="font-display text-base font-extrabold text-[#172554] dark:text-white">
                {modal === 'help' ? 'Help & Campus Support' : 'About SMART BYTE'}
              </h4>
              <button
                type="button"
                onClick={() => setModal(null)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {modal === 'help' ? (
              <div className="text-xs text-[#5B6B88] dark:text-slate-300 space-y-2 leading-relaxed">
                <p>
                  For account unlocks, fee receipt corrections, or register number mismatches, contact your Class Advisor or the Institutional Admin Desk.
                </p>
                <p className="font-semibold text-[#172554] dark:text-white">
                  Campus IT Support · Mon–Sat 09:00–17:00 · admin@smartbyte.edu
                </p>
              </div>
            ) : (
              <div className="text-xs text-[#5B6B88] dark:text-slate-300 space-y-2 leading-relaxed">
                <p>
                  SMART BYTE College Management System unifies Student, Faculty, and College Admin workflows across SQLite local institutional storage and Cloud Firestore sync.
                </p>
                <p className="font-semibold text-[#172554] dark:text-white">
                  Edition 2.0 · Role-Isolated RBAC &amp; Encrypted Sessions
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export interface DatabaseInfoPayload {
  engine: string;
  schemaVersion: number;
  tableCount: number;
  firestoreProjectId: string;
  firestoreDatabaseId: string;
  tables: Array<{
    name: string;
    category: string;
    description: string;
    rowCount: number;
  }>;
  securityControls: Array<{
    name: string;
    status: string;
    detail: string;
  }>;
}

export function DatabaseSecurityInspector({
  dbInfo,
}: {
  dbInfo: DatabaseInfoPayload | null;
}) {
  const [catFilter, setCatFilter] = useState<string>('All');
  if (!dbInfo) {
    return (
      <div className="sb-card p-6 text-sm text-[#5B6B88] dark:text-slate-400">
        Loading database &amp; security architecture metrics...
      </div>
    );
  }

  const categories = ['All', 'Core Campus', 'Identity & Security', 'Academics & Operations', 'Notices & Reports'];
  const visibleTables = dbInfo.tables.filter((t) => catFilter === 'All' || t.category === catFilter);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="sb-card p-4">
          <div className="text-xs text-[#5B6B88] dark:text-slate-400">Local Relational Engine</div>
          <div className="text-base font-extrabold text-[#172554] dark:text-white mt-1 flex items-center gap-2">
            <Database className="w-4.5 h-4.5 text-[#4F46E5]" aria-hidden="true" />
            <span>SQLite v{dbInfo.schemaVersion}</span>
          </div>
          <div className="text-xs text-[#5B6B88] dark:text-slate-400 mt-1 tabular-nums">
            {dbInfo.tableCount} verified schema tables
          </div>
        </div>

        <div className="sb-card p-4">
          <div className="text-xs text-[#5B6B88] dark:text-slate-400">Cloud Sync Project</div>
          <div className="text-base font-extrabold text-[#172554] dark:text-white mt-1 font-mono">
            {dbInfo.firestoreProjectId}
          </div>
          <div className="text-[11px] text-[#5B6B88] dark:text-slate-400 mt-1 truncate">
            DB: {dbInfo.firestoreDatabaseId}
          </div>
        </div>

        <div className="sb-card p-4">
          <div className="text-xs text-[#5B6B88] dark:text-slate-400">Security Controls</div>
          <div className="text-base font-extrabold text-emerald-700 dark:text-emerald-400 mt-1 flex items-center gap-2">
            <ShieldCheck className="w-4.5 h-4.5" aria-hidden="true" />
            <span>{dbInfo.securityControls.length} Layers Active</span>
          </div>
          <div className="text-xs text-[#5B6B88] dark:text-slate-400 mt-1">
            Zero-trust server RBAC enforced
          </div>
        </div>
      </div>

      {/* Security Safeguards Matrix */}
      <div className="sb-card p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#172554] dark:text-white">Active Security Safeguards</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {dbInfo.securityControls.map((ctrl) => (
            <div
              key={ctrl.name}
              className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#172554] dark:text-white">{ctrl.name}</span>
                <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">{ctrl.status}</span>
              </div>
              <p className="text-[11px] text-[#5B6B88] dark:text-slate-300 mt-1 leading-relaxed">{ctrl.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Database Tables Directory */}
      <div className="sb-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Relational Database Tables</h3>
            <p className="text-xs text-[#5B6B88] dark:text-slate-400">Live table row counts (sensitive hashes &amp; OTP fields excluded)</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  catFilter === cat
                    ? 'bg-[#4F46E5] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-[#5B6B88] dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr>
                <th className="py-2 pr-3">Table</th>
                <th className="py-2 pr-3">Domain</th>
                <th className="py-2 pr-3">Purpose</th>
                <th className="py-2 text-right">Rows</th>
              </tr>
            </thead>
            <tbody>
              {visibleTables.map((t) => (
                <tr key={t.name}>
                  <td className="py-2.5 pr-3 font-mono font-bold text-[#172554] dark:text-white">{t.name}</td>
                  <td className="py-2.5 pr-3 text-[#5B6B88] dark:text-slate-300">{t.category}</td>
                  <td className="py-2.5 pr-3 text-[#5B6B88] dark:text-slate-400">{t.description}</td>
                  <td className="py-2.5 text-right font-mono font-bold text-[#4F46E5] dark:text-blue-400 tabular-nums">
                    {t.rowCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function PrintButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-[#172554] dark:text-slate-200 cursor-pointer whitespace-nowrap"
    >
      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
      <span>Print</span>
    </button>
  );
}
