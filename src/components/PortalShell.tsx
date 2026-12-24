import React, { useState } from 'react';
import { GraduationCap, LogOut, Moon, MoreHorizontal, Sun, X } from 'lucide-react';
import { useThemeMode } from '../lib/api';
import { AndroidInstallControl } from './AndroidInstallControl';

export interface PortalSession {
  name: string;
  role: 'student' | 'faculty' | 'staff' | 'admin';
  subtitle?: string;
}

export interface NavItem {
  id: string;
  label: string;
  shortLabel?: string;
  icon: React.ReactNode;
}

export interface QuickAccessAction {
  id: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}

interface PortalShellProps {
  session: PortalSession;
  portalLabel: string;
  navItems: NavItem[];
  activeTab: string;
  onTabChange: (id: string) => void;
  onLogout: () => void;
  headerExtra?: React.ReactNode;
  quickActions?: QuickAccessAction[];
  children: React.ReactNode;
}

function getRoleTheme(role: PortalSession['role']) {
  if (role === 'admin') {
    return {
      headerClass: 'bg-role-admin',
      badgeClass: 'bg-gradient-to-br from-[#6D28D9] to-[#4F46E5]',
      activeNavClass: 'bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-sm',
      mobileActiveClass: 'bg-[#6D28D9] text-white font-semibold shadow-sm',
      accentText: 'text-[#6D28D9] dark:text-violet-400',
    };
  }
  if (role === 'faculty' || role === 'staff') {
    return {
      headerClass: 'bg-role-faculty',
      badgeClass: 'bg-gradient-to-br from-[#059669] to-[#06B6D4]',
      activeNavClass: 'bg-gradient-to-r from-[#059669] to-[#0D9488] text-white shadow-sm',
      mobileActiveClass: 'bg-[#0D9488] text-white font-semibold shadow-sm',
      accentText: 'text-[#0D9488] dark:text-teal-400',
    };
  }
  return {
    headerClass: 'bg-role-student',
    badgeClass: 'bg-gradient-to-br from-[#0284C7] to-[#14B8A6]',
    activeNavClass: 'bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] text-white shadow-sm',
    mobileActiveClass: 'bg-[#0284C7] text-white font-semibold shadow-sm',
    accentText: 'text-[#0284C7] dark:text-sky-400',
  };
}

export function PortalShell({
  session,
  portalLabel,
  navItems,
  activeTab,
  onTabChange,
  onLogout,
  headerExtra,
  quickActions,
  children,
}: PortalShellProps) {
  const { theme, toggleTheme } = useThemeMode();
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);
  const currentTitle = navItems.find((n) => n.id === activeTab)?.label ?? portalLabel;
  const roleTheme = getRoleTheme(session.role);

  const hasOverflowTabs = navItems.length > 5;
  const showMoreButton = hasOverflowTabs || Boolean(quickActions && quickActions.length > 0);
  const primaryMobileTabs = showMoreButton ? navItems.slice(0, 4) : navItems;
  const extraMobileTabs = showMoreButton ? navItems.slice(4) : [];
  const activeInExtra = extraMobileTabs.some((t) => t.id === activeTab);

  return (
    <div className="min-h-screen bg-sb-ambient flex flex-col md:flex-row">
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 no-print">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm ${roleTheme.badgeClass}`}>
            <GraduationCap className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <span className="font-display font-extrabold text-sm tracking-wide text-[#172B4D] dark:text-white block truncate">
              SMART BYTE
            </span>
            <span className={`text-[11px] font-semibold block truncate ${roleTheme.accentText}`}>{portalLabel}</span>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const active = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium cursor-pointer whitespace-nowrap ${
                  active
                    ? `${roleTheme.activeNavClass} font-semibold`
                    : 'text-[#526079] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-[#172B4D] dark:hover:text-white'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
            <div className="text-xs font-bold text-[#172B4D] dark:text-white truncate">{session.name}</div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{session.subtitle || portalLabel}</div>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#172B4D] dark:text-slate-200 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] rounded-xl cursor-pointer whitespace-nowrap"
          >
            {theme === 'dark' ? (
              <>
                <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                <span>Switch to Light Theme</span>
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5 text-[#102A43]" aria-hidden="true" />
                <span>Switch to Dark Theme</span>
              </>
            )}
          </button>
          <AndroidInstallControl variant="sidebar" />
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#172B4D] dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-red-400 hover:text-red-600 dark:hover:text-red-400 rounded-xl cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>

      <div className="flex-1 min-w-0 md:pl-64 flex flex-col min-h-screen">
        <header className={`${roleTheme.headerClass} text-white px-3.5 sm:px-6 h-12 md:h-14 flex items-center justify-between gap-2 sticky top-0 z-20 no-print shadow-sm`}>
          <div className="flex items-center gap-2 min-w-0">
            <span className="hidden sm:inline text-xs font-bold tracking-wide text-blue-100 whitespace-nowrap">SMART BYTE</span>
            <span className="hidden sm:inline text-blue-200/70" aria-hidden="true">·</span>
            <h1 className="text-sm sm:text-base font-bold text-white truncate">{currentTitle}</h1>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {headerExtra}
            <span className="text-xs font-medium text-blue-100 hidden sm:inline whitespace-nowrap">{session.name}</span>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="md:hidden inline-flex items-center justify-center w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign out"
              className="md:hidden inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-white/15 hover:bg-white/25 rounded-xl cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-3.5 sm:p-6 pb-24 md:pb-8 max-w-6xl w-full mx-auto">{children}</main>
      </div>

      {showMoreButton && mobileMoreOpen && (
        <>
          <div
            onClick={() => setMobileMoreOpen(false)}
            className="md:hidden fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[2px] no-print"
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Quick Access and More Modules"
            className="md:hidden fixed bottom-0 inset-x-0 z-50 rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-700 shadow-2xl px-4 pt-2.5 pb-6 max-h-[82vh] overflow-y-auto sb-sheet-up no-print space-y-4"
          >
            <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto" aria-hidden="true" />

            <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#172B4D] dark:text-white truncate">{session.name}</div>
                <div className="text-[11px] text-[#5B6B88] dark:text-slate-400 truncate">
                  {session.subtitle || portalLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMoreOpen(false)}
                aria-label="Close quick drawer"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {quickActions && quickActions.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B88] dark:text-slate-400">
                  Quick Access
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {quickActions.map((qa) => (
                    <button
                      key={qa.id}
                      type="button"
                      onClick={() => {
                        setMobileMoreOpen(false);
                        qa.onClick();
                      }}
                      className="min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-sky-50/80 dark:bg-slate-800/90 border border-sky-200/80 dark:border-slate-700 text-xs font-bold text-[#172554] dark:text-slate-100 cursor-pointer text-left"
                    >
                      <span className={`shrink-0 ${roleTheme.accentText}`}>{qa.icon}</span>
                      <span className="truncate">{qa.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {(() => {
              const qaLabels = new Set((quickActions ?? []).map((q) => q.label.toLowerCase()));
              const filteredExtra = extraMobileTabs.filter(
                (item) =>
                  !qaLabels.has(item.label.toLowerCase()) &&
                  !(item.id === 'campus' && qaLabels.has('campus & gpa hub')) &&
                  !(item.id === 'support' && qaLabels.has('help & support'))
              );
              return filteredExtra.length > 0 ? (
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5B6B88] dark:text-slate-400">
                    All Portals &amp; Tools
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {filteredExtra.map((item) => {
                      const active = item.id === activeTab;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            onTabChange(item.id);
                            setMobileMoreOpen(false);
                          }}
                          className={`min-h-[48px] flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer ${
                            active
                              ? roleTheme.mobileActiveClass
                              : 'bg-slate-50 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[#172B4D] dark:text-slate-200'
                          }`}
                        >
                          <span className="shrink-0">{item.icon}</span>
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null;
            })()}

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                }}
                className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold text-[#172B4D] dark:text-slate-200 cursor-pointer"
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
                    <span>Light Theme</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4" aria-hidden="true" />
                    <span>Dark Theme</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  onLogout();
                }}
                className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs font-bold text-rose-700 dark:text-rose-300 cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>

            <AndroidInstallControl variant="sidebar" />
          </div>
        </>
      )}

      <nav
        aria-label="Mobile bottom navigation"
        className="md:hidden fixed bottom-0 inset-x-0 h-[60px] bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-t border-slate-200 dark:border-slate-800 px-1.5 py-1 z-30 no-print grid grid-cols-5 gap-1 items-center"
      >
        {primaryMobileTabs.map((item) => {
          const active = item.id === activeTab;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setMobileMoreOpen(false);
                onTabChange(item.id);
              }}
              aria-label={item.label}
              className={`flex flex-col items-center justify-center min-h-[44px] py-1 min-w-0 px-1 rounded-xl text-[10px] font-medium cursor-pointer ${
                active ? roleTheme.mobileActiveClass : 'text-[#526079] dark:text-slate-300 hover:text-[#172B4D] dark:hover:text-white'
              }`}
            >
              {item.icon}
              <span className="mt-0.5 truncate max-w-full">{item.shortLabel ?? item.label}</span>
            </button>
          );
        })}
        {showMoreButton && (
          <button
            type="button"
            onClick={() => setMobileMoreOpen((v) => !v)}
            aria-label="More navigation modules"
            aria-expanded={mobileMoreOpen}
            className={`flex flex-col items-center justify-center min-h-[44px] py-1 min-w-0 px-1 rounded-xl text-[10px] font-medium cursor-pointer ${
              activeInExtra || mobileMoreOpen
                ? roleTheme.mobileActiveClass
                : 'text-[#526079] dark:text-slate-300 hover:text-[#172B4D] dark:hover:text-white'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span className="mt-0.5 truncate max-w-full">More</span>
          </button>
        )}
      </nav>
    </div>
  );
}
