import React, { useEffect, useState } from 'react';
import { CheckCircle2, HelpCircle, LifeBuoy, Mail, Phone, Send } from 'lucide-react';
import { createSupportIssueApi, listSupportIssuesApi } from '../lib/api';
import { createSupportIssueFirestore, listSupportIssuesFirestore } from '../lib/firestoreStore';

interface HelpSupportPanelProps {
  mode: 'local' | 'cloud';
  userId?: string;
  role: 'student' | 'faculty';
  collegeKey?: string;
}

export function HelpSupportPanel({ mode, userId, role, collegeKey = 'campus' }: HelpSupportPanelProps) {
  const [category, setCategory] = useState('Technical Issue');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [issues, setIssues] = useState<Array<Record<string, any>>>([]);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function loadIssues() {
    try {
      if (mode === 'local') {
        const list = await listSupportIssuesApi();
        setIssues(list);
      } else if (userId) {
        const list = await listSupportIssuesFirestore(userId);
        setIssues(list);
      }
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to load support tickets.');
    }
  }

  useEffect(() => {
    loadIssues();
  }, [mode, userId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setErr(null);
    if (!subject.trim() || !description.trim()) {
      setErr('Please enter both an issue subject and description.');
      return;
    }
    setSubmitting(true);
    try {
      if (mode === 'local') {
        await createSupportIssueApi({
          category,
          subject: subject.trim(),
          description: description.trim(),
          contactPhone: contactPhone.trim() || undefined,
        });
      } else if (userId) {
        await createSupportIssueFirestore({
          userId,
          role,
          collegeKey,
          category,
          subject: subject.trim(),
          description: description.trim(),
        });
      }
      setSubject('');
      setDescription('');
      setContactPhone('');
      setMsg('Issue ticket submitted to SMART BYTE Campus Helpdesk.');
      await loadIssues();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Unable to submit support issue.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="sb-card p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#0284C7] to-[#0EA5E9] text-white flex items-center justify-center shrink-0">
              <Phone className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#0284C7] dark:text-sky-400">
                Campus Helpline
              </div>
              <div className="font-display text-base font-extrabold text-[#172554] dark:text-white tabular-nums">
                +91 44 2815 0108
              </div>
              <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Mon – Sat · 09:00 AM to 05:30 PM</div>
            </div>
          </div>
          <a
            href="tel:+914428150108"
            className="px-4 py-2 rounded-xl bg-role-student text-white text-xs font-bold whitespace-nowrap"
          >
            Call Support
          </a>
        </div>

        <div className="sb-card p-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#059669] to-[#0D9488] text-white flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-[#059669] dark:text-emerald-400">
                Contact Support
              </div>
              <div className="font-display text-sm font-extrabold text-[#172554] dark:text-white break-all">
                support@smartbyte-campus.edu
              </div>
              <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Response within 1 working day</div>
            </div>
          </div>
          <a
            href="mailto:support@smartbyte-campus.edu?subject=SMART%20BYTE%20Portal%20Support"
            className="px-4 py-2 rounded-xl bg-role-faculty text-white text-xs font-bold whitespace-nowrap"
          >
            Contact Support
          </a>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleSubmit} className="lg:col-span-6 sb-card p-5 space-y-3.5">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-[#0284C7] dark:text-sky-400" aria-hidden="true" />
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Report Application Issue</h3>
          </div>
          {err && (
            <div role="alert" className="p-2.5 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-700 dark:text-red-300">
              {err}
            </div>
          )}
          {msg && (
            <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{msg}</span>
            </div>
          )}

          <div>
            <label htmlFor="sup-cat" className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">
              Issue Category
            </label>
            <select
              id="sup-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs"
            >
              <option value="Technical Issue">Technical Issue</option>
              <option value="Marks / Attendance Sync">Marks / Attendance Sync</option>
              <option value="Fees / Receipt Query">Fees / Receipt Query</option>
              <option value="Download / Study Material">Download / Study Material</option>
              <option value="Account Access">Account Access</option>
            </select>
          </div>

          <div>
            <label htmlFor="sup-subj" className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">
              Subject
            </label>
            <input
              id="sup-subj"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="w-full px-3 py-2 text-xs"
            />
          </div>

          {mode === 'local' && (
            <div>
              <label htmlFor="sup-phone" className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">
                Callback Phone (Optional)
              </label>
              <input
                id="sup-phone"
                type="tel"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="10-digit mobile number"
                className="w-full px-3 py-2 text-xs font-mono"
              />
            </div>
          )}

          <div>
            <label htmlFor="sup-desc" className="block text-xs text-[#5B6B88] dark:text-slate-400 mb-1">
              Description
            </label>
            <textarea
              id="sup-desc"
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the steps or screen where the issue occurred..."
              className="w-full px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 rounded-xl bg-role-student text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{submitting ? 'Submitting...' : 'Submit Issue Report'}</span>
          </button>
        </form>

        <div className="lg:col-span-6 sb-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#0284C7] dark:text-sky-400" aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">
                Submitted Issue Tickets ({issues.length})
              </h3>
            </div>
          </div>

          {issues.length === 0 ? (
            <p className="text-xs text-[#5B6B88] dark:text-slate-400 py-4">
              No support tickets submitted yet. Use the form to report any application or record discrepancy.
            </p>
          ) : (
            <div className="space-y-2.5">
              {issues.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#172554] dark:text-white">{item.subject}</span>
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-bold uppercase text-[10px]">
                      {item.status || 'open'}
                    </span>
                  </div>
                  <div className="text-[11px] font-semibold text-[#0284C7] dark:text-sky-400">
                    {item.category} · {String(item.created_at ?? item.createdAt ?? '').slice(0, 10)}
                  </div>
                  <p className="text-[#5B6B88] dark:text-slate-300 leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
