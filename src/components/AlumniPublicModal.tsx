import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, CheckCircle2, GraduationCap, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface AlumniPublicModalProps {
  onClose: () => void;
}

export function AlumniPublicModal({ onClose }: AlumniPublicModalProps) {
  const [tab, setTab] = useState<'events' | 'auth'>('events');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');
  const [events, setEvents] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);
  const [signedAlumni, setSignedAlumni] = useState<any | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [gradYear, setGradYear] = useState('2021');
  const [dept, setDept] = useState('Computer Science');
  const [company, setCompany] = useState('');
  const [password, setPassword] = useState('');

  async function refresh() {
    try {
      const res = await apiFetch<{ events: any[]; announcements: any[] }>('/api/chatbyet/alumni/public?collegeId=1');
      setEvents(res.events ?? []);
      setAnnouncements(res.announcements ?? []);
    } catch {
      // Ignore transient errors
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      if (authMode === 'register') {
        const res = await apiFetch<{ profile: any }>('/api/chatbyet/alumni/register', {
          method: 'POST',
          body: JSON.stringify({
            collegeId: 1,
            fullName,
            email,
            graduationYear: Number(gradYear),
            departmentName: dept,
            company,
            password: password || 'alumni123',
          }),
        });
        setSignedAlumni(res.profile);
        setNotice(`Registered & signed in as ${res.profile.fullName}. You can now RSVP to Alumni Meets.`);
        setTab('events');
      } else {
        const res = await apiFetch<{ profile: any }>('/api/chatbyet/alumni/login', {
          method: 'POST',
          body: JSON.stringify({ collegeId: 1, email, password }),
        });
        setSignedAlumni(res.profile);
        setNotice(`Welcome back, ${res.profile.fullName} (Batch ${res.profile.graduationYear}).`);
        setTab('events');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to authenticate alumni account.');
    }
  }

  async function handleRsvp(eventId: number) {
    setError(null);
    setNotice(null);
    if (!signedAlumni) {
      setTab('auth');
      setNotice('Please register or log in as an Alumni first to RSVP.');
      return;
    }
    try {
      await apiFetch(`/api/chatbyet/alumni/events/${eventId}/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          collegeId: 1,
          attendeeName: signedAlumni.fullName,
          attendeeEmail: signedAlumni.email,
          graduationYear: signedAlumni.graduationYear,
          departmentName: signedAlumni.departmentName,
          guests: 0,
        }),
      });
      setNotice(`RSVP confirmed for ${signedAlumni.fullName}.`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete RSVP.');
    }
  }

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="alumni-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl max-h-[88dvh] flex flex-col rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="bg-brand-gradient px-5 py-4 text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="alumni-modal-title" className="text-sm sm:text-base font-extrabold tracking-tight text-white">
                CHATBYET Alumni Meet &amp; Reunion Portal
              </h2>
              <p className="text-[11px] sm:text-xs text-blue-100">
                Register, sign in, and RSVP for upcoming campus reunions
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close Alumni dialog"
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTab('events')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  tab === 'events'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                Reunion Events &amp; Notices
              </button>
              <button
                type="button"
                onClick={() => setTab('auth')}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  tab === 'auth'
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {signedAlumni ? `Profile (${signedAlumni.fullName})` : 'Alumni Register / Login'}
              </button>
            </div>
            {signedAlumni && (
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                Signed in: Batch {signedAlumni.graduationYear}
              </span>
            )}
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{notice}</span>
            </div>
          )}

          {tab === 'events' ? (
            <div className="space-y-4">
              <div className="space-y-2.5">
                {events.map((ev) => (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[#102A43] dark:text-white flex items-center gap-1.5">
                        <CalendarDays className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                        <span>{ev.title}</span>
                      </div>
                      <div className="text-xs text-[#2563EB] dark:text-blue-400 font-semibold mt-0.5 tabular-nums">
                        {ev.eventDate} · {ev.eventTime} · {ev.venue}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{ev.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRsvp(ev.id)}
                      className="px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                    >
                      RSVP ({ev.attendeeCount})
                    </button>
                  </div>
                ))}
              </div>

              {announcements.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Reunion Announcements
                  </div>
                  {announcements.map((a) => (
                    <div key={a.id} className="rounded-xl bg-slate-50 dark:bg-slate-800/60 p-3 text-xs">
                      <div className="font-bold text-[#102A43] dark:text-white">{a.title}</div>
                      <p className="text-slate-600 dark:text-slate-300 mt-0.5">{a.body}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleAuth} className="space-y-3">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    authMode === 'register'
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  New Alumni Registration
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    authMode === 'login'
                      ? 'bg-[#2563EB] text-white border-[#2563EB]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  Alumni Login
                </button>
              </div>

              {authMode === 'register' && (
                <>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2.5 text-xs rounded-xl"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      required
                      value={gradYear}
                      onChange={(e) => setGradYear(e.target.value)}
                      placeholder="Graduation Year (e.g. 2021)"
                      className="px-3 py-2.5 text-xs rounded-xl"
                    />
                    <input
                      type="text"
                      required
                      value={dept}
                      onChange={(e) => setDept(e.target.value)}
                      placeholder="Department"
                      className="px-3 py-2.5 text-xs rounded-xl"
                    />
                  </div>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="Current Company / Organization (optional)"
                    className="w-full px-3 py-2.5 text-xs rounded-xl"
                  />
                </>
              )}

              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Alumni Email Address"
                className="w-full px-3 py-2.5 text-xs rounded-xl"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password (demo accounts use alumni123)"
                className="w-full px-3 py-2.5 text-xs rounded-xl"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-brand-gradient text-white text-xs font-bold cursor-pointer"
              >
                {authMode === 'register' ? 'Create Alumni Profile' : 'Sign In as Alumni'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
