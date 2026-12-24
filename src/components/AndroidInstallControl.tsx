import { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  RefreshCw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useInternetConnection, usePWAInstall } from '../hooks/usePWAInstall';

interface AndroidInstallControlProps {
  variant?: 'header' | 'sidebar' | 'top-bar';
}

const LOCAL_APK_CMD =
  'cd chatbyet && flutter pub get && flutter build apk --release';

export const APP_ZIP_DOWNLOAD_PATH = '/api/download/SMART_BYTE_COMPLETE_PROJECT_BACKUP.zip';
export const APP_ZIP_FILENAME = 'SMART_BYTE_COMPLETE_PROJECT_BACKUP.zip';

export function AndroidInstallControl({ variant = 'header' }: AndroidInstallControlProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  async function handlePrimaryClick() {
    if (isInstallable) {
      await install();
      return;
    }
    setOpen(true);
  }

  async function copyCommand() {
    try {
      await navigator.clipboard.writeText(LOCAL_APK_CMD);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted iframe
    }
  }

  if (isInstalled && variant !== 'sidebar') {
    return null;
  }

  const triggerClass =
    variant === 'top-bar'
      ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#102A43] dark:text-slate-100 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer whitespace-nowrap'
      : variant === 'sidebar'
        ? 'mt-2 w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-[#2563EB] dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 border border-blue-200 dark:border-blue-900 rounded-xl transition-colors cursor-pointer whitespace-nowrap'
        : 'sb-interactive-card inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white dark:bg-slate-900 text-[#102A43] dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-[#2563EB] shadow-sm cursor-pointer whitespace-nowrap';

  return (
    <>
      <button type="button" onClick={handlePrimaryClick} className={triggerClass}>
        <Smartphone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{isInstallable ? 'Install Android App' : 'Mobile & .ZIP'}</span>
      </button>

      {open &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="android-apk-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4"
          >
            <div className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden text-left">
              <div className="bg-brand-gradient px-4 py-3.5 sm:px-6 sm:py-5 text-white flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <h2 id="android-apk-title" className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                      Download App Package &amp; Mobile Setup
                    </h2>
                    <p className="text-[11px] sm:text-xs text-blue-100">
                      Complete source ZIP archive · Online-only campus portal
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="Close dialog"
                  onClick={() => setOpen(false)}
                  className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="p-4 sm:p-6 space-y-3.5 sm:space-y-4 overflow-y-auto">
                <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                      Complete App Source (.ZIP)
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                      Web + Server + Flutter
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    Download the complete Smart Byte &amp; CHATBYET codebase (frontend, Express API, database schemas, and cross-platform Flutter app) in a single ZIP package.
                  </p>
                  <a
                    href={APP_ZIP_DOWNLOAD_PATH}
                    download={APP_ZIP_FILENAME}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#083B96] text-white text-xs font-bold shadow-sm transition-colors"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Download Complete App (.ZIP)</span>
                  </a>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
                    Quick Browser Shortcut (Online Only)
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {isIOS
                      ? 'Tap the Share button in Safari and select "Add to Home Screen" for full-screen mobile access. Active internet is required.'
                      : 'Open your browser menu and select "Install app" or "Add to Home screen" for direct online access. Active internet connection is required.'}
                  </p>
                </div>

                <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#102A43] dark:text-slate-100">
                      Build Android / Windows / iOS
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Flutter SDK 3.4+
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#0F172A] text-slate-100 p-3 text-[11px] font-mono flex items-start justify-between gap-3">
                    <code className="break-all leading-relaxed">{LOCAL_APK_CMD}</code>
                    <button
                      type="button"
                      onClick={copyCommand}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-sans font-semibold cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export function OnlineOnlyGate() {
  const { isOnline, checking, checkConnection } = useInternetConnection();
  if (isOnline) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="online-gate-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/90 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 p-6 shadow-2xl text-center space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 flex items-center justify-center">
          <WifiOff className="w-7 h-7 text-amber-600 dark:text-amber-400" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h2 id="online-gate-title" className="text-lg font-extrabold text-[#102A43] dark:text-white">
            Internet Connection Required
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Smart Byte &amp; CHATBYET run online only. Connect to the internet to authenticate, sync live records, and continue using the campus platform.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void checkConnection();
          }}
          disabled={checking}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B57D0] hover:bg-[#083B96] text-white text-xs font-bold shadow-sm disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{checking ? 'Checking Connection...' : 'Check Connection & Retry'}</span>
        </button>
      </div>
    </div>
  );
}
