import React, { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  ClipboardList,
  FileText,
  GraduationCap,
  Megaphone,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { searchGlobalApi, type GlobalSearchResults } from '../lib/api';

export type SearchJumpTarget =
  | { type: 'tab'; tab: string; subTab?: string }
  | { type: 'student'; studentId: number | string; registerNumber?: string };

interface GlobalSearchModalProps {
  open: boolean;
  onClose: () => void;
  role: 'student' | 'faculty';
  mode: 'local' | 'cloud';
  cloudDataset?: {
    subjects?: Array<{ code: string; name: string; semester?: number }>;
    materials?: Array<Record<string, any>>;
    assignments?: Array<Record<string, any>>;
    exams?: Array<Record<string, any>>;
    timetable?: Array<Record<string, any>>;
    announcements?: Array<Record<string, any>>;
    notifications?: Array<Record<string, any>>;
    students?: Array<Record<string, any>>;
  };
  onNavigate: (target: SearchJumpTarget) => void;
}

const SUGGESTION_CHIPS_STUDENT = ['CS3501', 'Question Paper', 'Internal', 'Timetable', 'Fee'];
const SUGGESTION_CHIPS_FACULTY = ['21CS001', 'Question Paper', 'Internal', 'Assignment', 'Timetable'];

export function GlobalSearchModal({
  open,
  onClose,
  role,
  mode,
  cloudDataset,
  onNavigate,
}: GlobalSearchModalProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<GlobalSearchResults>({
    query: '',
    subjects: [],
    materials: [],
    questionPapers: [],
    assignments: [],
    exams: [],
    timetable: [],
    announcements: [],
    notifications: [],
    students: [],
  });

  useEffect(() => {
    if (!open) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setResults({
        query: '',
        subjects: [],
        materials: [],
        questionPapers: [],
        assignments: [],
        exams: [],
        timetable: [],
        announcements: [],
        notifications: [],
        students: [],
      });
      return;
    }

    if (mode === 'local') {
      let cancelled = false;
      setLoading(true);
      const timer = setTimeout(() => {
        searchGlobalApi(trimmed)
          .then((res) => {
            if (!cancelled) setResults(res);
          })
          .catch(() => {})
          .finally(() => {
            if (!cancelled) setLoading(false);
          });
      }, 160);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }

    // Cloud Firestore local dataset search (strict RBAC: classmates never exposed to students)
    const q = trimmed.toLowerCase();
    const match = (...vals: unknown[]) => vals.some((v) => v != null && String(v).toLowerCase().includes(q));
    const ds = cloudDataset ?? {};
    const allMats = ds.materials ?? [];
    const matchedMats = allMats.filter((m) =>
      match(m.title, m.fileName, m.summary, m.subjectCode, m.subjectName, m.unitLabel, m.category)
    );
    const derivedSubjects = new Map<string, { code: string; name: string; semester?: number }>();
    for (const s of ds.subjects ?? []) derivedSubjects.set(s.code, s);
    for (const m of allMats) {
      if (m.subjectCode && !derivedSubjects.has(m.subjectCode)) {
        derivedSubjects.set(m.subjectCode, { code: m.subjectCode, name: m.subjectName || m.subjectCode, semester: m.semester });
      }
    }
    for (const ex of ds.exams ?? []) {
      if (ex.code && !derivedSubjects.has(ex.code)) {
        derivedSubjects.set(ex.code, { code: ex.code, name: ex.name || ex.code, semester: ex.semester });
      }
    }

    setResults({
      query: trimmed,
      subjects: Array.from(derivedSubjects.values()).filter((s) => match(s.code, s.name, `sem ${s.semester}`)),
      materials: matchedMats.filter((m) => m.category !== 'Question Paper'),
      questionPapers: matchedMats.filter((m) => m.category === 'Question Paper'),
      assignments: (ds.assignments ?? []).filter((a) => match(a.title, a.description, a.subjectCode, a.subjectName)),
      exams: (ds.exams ?? []).filter((e) => match(e.code, e.name, e.examType, e.room, e.date, e.session)),
      timetable: (ds.timetable ?? []).filter((t) => match(t.subjectCode, t.subjectName, t.dayOfWeek, t.facultyName, t.room)),
      announcements: (ds.announcements ?? []).filter((a) => match(a.title, a.body, a.category, a.targetSection, a.publishedBy)),
      notifications: (ds.notifications ?? []).filter((n) => match(n.title, n.body, n.notifType)),
      students:
        role === 'faculty'
          ? (ds.students ?? []).filter((st) => match(st.name, st.registerNumber, st.department, st.semester))
          : [],
    });
  }, [open, query, mode, role, cloudDataset]);

  if (!open) return null;

  const totalMatches =
    results.students.length +
    results.subjects.length +
    results.materials.length +
    results.questionPapers.length +
    results.assignments.length +
    results.exams.length +
    results.timetable.length +
    results.announcements.length +
    results.notifications.length;

  const chips = role === 'faculty' ? SUGGESTION_CHIPS_FACULTY : SUGGESTION_CHIPS_STUDENT;

  function jump(target: SearchJumpTarget) {
    onNavigate(target);
    onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Search"
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-start justify-center p-4 sm:pt-16"
    >
      <div className="sb-card max-w-2xl w-full overflow-hidden shadow-2xl">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3">
          <Search className="w-5 h-5 text-[#0284C7] dark:text-sky-400 shrink-0" aria-hidden="true" />
          <input
            autoFocus
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              role === 'faculty'
                ? 'Search students, register no, subjects, materials, question papers, exams...'
                : 'Search subjects, study materials, question papers, exams, notice board...'
            }
            className="flex-1 bg-transparent border-0 text-sm text-[#172554] dark:text-white focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mr-1">Try:</span>
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setQuery(c)}
              className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-[#172554] dark:text-slate-200 hover:border-sky-400 cursor-pointer"
            >
              {c}
            </button>
          ))}
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-4 space-y-4">
          {!query.trim() ? (
            <p className="text-xs text-[#5B6B88] dark:text-slate-400 text-center py-6">
              Type a keyword to search across {role === 'faculty' ? 'department students and ' : ''}all academic modules.
            </p>
          ) : loading ? (
            <p className="text-xs text-[#5B6B88] dark:text-slate-400 text-center py-6">Searching campus records...</p>
          ) : totalMatches === 0 ? (
            <p className="text-xs text-[#5B6B88] dark:text-slate-400 text-center py-6">
              No matching records found for &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <>
              {role === 'faculty' && results.students.length > 0 && (
                <SearchGroup title="Students" icon={<UserCheck className="w-3.5 h-3.5" />}>
                  {results.students.map((st: any) => (
                    <button
                      key={st.id ?? st.registerNumber}
                      type="button"
                      onClick={() =>
                        jump({
                          type: 'student',
                          studentId: st.id ?? st.registerNumber,
                          registerNumber: st.register_number ?? st.registerNumber,
                        })
                      }
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-bold text-[#172554] dark:text-white">{st.name}</span>
                      <span className="font-mono text-[#059669] dark:text-emerald-400">
                        {st.register_number ?? st.registerNumber} · Sem {st.semester}
                      </span>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.subjects.length > 0 && (
                <SearchGroup title="Subjects" icon={<GraduationCap className="w-3.5 h-3.5" />}>
                  {results.subjects.map((sb: any, i) => (
                    <button
                      key={`${sb.code}-${i}`}
                      type="button"
                      onClick={() => jump({ type: 'tab', tab: role === 'student' ? 'exams' : 'academics', subTab: 'marks' })}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#172554] dark:text-white">
                        <span className="font-mono font-bold">{sb.code}</span> · {sb.name}
                      </span>
                      <span className="font-mono text-[#5B6B88] dark:text-slate-400">Sem {sb.semester}</span>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.questionPapers.length > 0 && (
                <SearchGroup title="Question Papers" icon={<FileText className="w-3.5 h-3.5" />}>
                  {results.questionPapers.map((qp: any) => (
                    <button
                      key={qp.id}
                      type="button"
                      onClick={() => jump({ type: 'tab', tab: role === 'student' ? 'exams' : 'academics', subTab: 'materials' })}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#172554] dark:text-white">
                        {qp.title} ({qp.subject_code ?? qp.subjectCode})
                      </span>
                      <span className="font-mono text-[#0284C7] dark:text-sky-400">{qp.file_name ?? qp.fileName}</span>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.materials.length > 0 && (
                <SearchGroup title="Study Materials & Notes" icon={<BookOpen className="w-3.5 h-3.5" />}>
                  {results.materials.map((m: any) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => jump({ type: 'tab', tab: role === 'student' ? 'exams' : 'academics', subTab: 'materials' })}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#172554] dark:text-white">
                        {m.title} ({m.subject_code ?? m.subjectCode})
                      </span>
                      <span className="font-mono text-[#5B6B88] dark:text-slate-400">
                        {m.unit_label ?? m.unitLabel ?? m.file_type ?? m.fileType}
                      </span>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.assignments.length > 0 && (
                <SearchGroup title="Assignments" icon={<ClipboardList className="w-3.5 h-3.5" />}>
                  {results.assignments.map((a: any) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => jump({ type: 'tab', tab: role === 'student' ? 'exams' : 'academics', subTab: 'assignments' })}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#172554] dark:text-white">
                        {a.title} ({a.subject_code ?? a.subjectCode})
                      </span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">Due {a.due_date ?? a.dueDate}</span>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.exams.length > 0 && (
                <SearchGroup title="Exam Schedules" icon={<CalendarDays className="w-3.5 h-3.5" />}>
                  {results.exams.map((ex: any) => (
                    <button
                      key={ex.id}
                      type="button"
                      onClick={() =>
                        jump({ type: 'tab', tab: role === 'student' ? 'exams' : 'academics', subTab: 'exams' })
                      }
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#172554] dark:text-white">
                        {ex.code} · {ex.name} ({ex.room || 'Hall A'})
                      </span>
                      <span className="font-mono text-[#0284C7] dark:text-sky-400">{ex.date}</span>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.timetable.length > 0 && (
                <SearchGroup title="Class Timetable" icon={<CalendarDays className="w-3.5 h-3.5" />}>
                  {results.timetable.map((t: any) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        jump({ type: 'tab', tab: role === 'student' ? 'exams' : 'academics', subTab: 'timetable' })
                      }
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <span className="font-semibold text-[#172554] dark:text-white">
                        {t.day_of_week ?? t.dayOfWeek} P{t.period_number ?? t.periodNumber} · {t.subject_code ?? t.subjectCode}
                      </span>
                      <span className="font-mono text-[#5B6B88] dark:text-slate-400">{t.room}</span>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.announcements.length > 0 && (
                <SearchGroup title="Notice Board" icon={<Megaphone className="w-3.5 h-3.5" />}>
                  {results.announcements.map((an: any) => (
                    <button
                      key={an.id}
                      type="button"
                      onClick={() => jump({ type: 'tab', tab: role === 'student' ? 'notifications' : 'home' })}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs cursor-pointer"
                    >
                      <div className="font-semibold text-[#172554] dark:text-white">{an.title}</div>
                      <div className="text-[#5B6B88] dark:text-slate-400 truncate">{an.body}</div>
                    </button>
                  ))}
                </SearchGroup>
              )}

              {results.notifications.length > 0 && (
                <SearchGroup title="Notifications" icon={<Bell className="w-3.5 h-3.5" />}>
                  {results.notifications.map((n: any) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => jump({ type: 'tab', tab: role === 'student' ? 'notifications' : 'home' })}
                      className="w-full text-left p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 hover:bg-sky-50 dark:hover:bg-sky-950/40 text-xs cursor-pointer"
                    >
                      <div className="font-semibold text-[#172554] dark:text-white">{n.title}</div>
                      <div className="text-[#5B6B88] dark:text-slate-400 truncate">{n.body}</div>
                    </button>
                  ))}
                </SearchGroup>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function SearchGroup({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5B6B88] dark:text-slate-400">
        {icon}
        <span>{title}</span>
      </div>
      <div className="space-y-1.5">{children}</div>
    </div>
  );
}
