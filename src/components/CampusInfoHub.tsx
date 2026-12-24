import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Building2,
  Calculator,
  CalendarClock,
  GraduationCap,
  MapPin,
  Plus,
  Scale,
  Trash2,
  Users,
} from 'lucide-react';
import type { CampusDirectoryResponse } from '../lib/api';
import {
  computeGrade,
  computeSgpaProjection,
  DEFAULT_ACADEMIC_RULES,
  DEFAULT_CAMPUS_GUIDE_ITEMS,
  getDefaultSchoolWeekday,
  getScheduleForDay,
  GRADE_POINT_SCALE,
  WEEKDAYS_ORDER,
  type SgpaCourseInput,
} from '../lib/collegeRules';

interface TodayScheduleCardProps {
  slots: any[];
  title?: string;
  accent?: 'student' | 'faculty';
  onOpenFullTimetable?: () => void;
}

export function TodayScheduleCard({
  slots,
  title = "Today's Class Schedule",
  accent = 'student',
  onOpenFullTimetable,
}: TodayScheduleCardProps) {
  const [selectedDay, setSelectedDay] = useState<string>(() => getDefaultSchoolWeekday());

  const daySlots = useMemo(() => getScheduleForDay(slots, selectedDay), [slots, selectedDay]);
  const accentBtn =
    accent === 'faculty'
      ? 'bg-[#059669] text-white border-[#059669]'
      : 'bg-[#0284C7] text-white border-[#0284C7]';
  const accentLink =
    accent === 'faculty'
      ? 'text-[#059669] dark:text-emerald-400'
      : 'text-[#0284C7] dark:text-sky-400';

  return (
    <section className="sb-card p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <CalendarClock className={`w-4 h-4 shrink-0 ${accentLink}`} aria-hidden="true" />
          <h3 className="text-sm font-bold text-[#172554] dark:text-white truncate">{title}</h3>
        </div>
        {onOpenFullTimetable && (
          <button
            type="button"
            onClick={onOpenFullTimetable}
            className={`inline-flex items-center gap-1 text-xs font-bold hover:underline cursor-pointer ${accentLink}`}
          >
            <span>Full Timetable</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5" role="tablist" aria-label="Weekday schedule filter">
        {WEEKDAYS_ORDER.map((day) => {
          const active = day === selectedDay;
          return (
            <button
              key={day}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedDay(day)}
              className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? accentBtn
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-[#5B6B88] dark:text-slate-300'
              }`}
            >
              {day.slice(0, 3)}
            </button>
          );
        })}
      </div>

      {daySlots.length === 0 ? (
        <p className="text-xs text-[#5B6B88] dark:text-slate-400 py-2">
          No classes scheduled for {selectedDay}. Check Academic Calendar for holidays or special events.
        </p>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {daySlots.map((slot, idx) => {
            const period = slot.period_number ?? slot.periodNumber ?? idx + 1;
            const timeSlot = slot.time_slot ?? slot.timeSlot ?? 'Scheduled';
            const subCode = slot.subject_code ?? slot.subjectCode ?? '';
            const subName = slot.subject_name ?? slot.subjectName ?? 'Class Session';
            const room = slot.room ?? 'Room TBD';
            const subMeta = slot.faculty_name ?? slot.facultyName ?? (slot.semester ? `Sem ${slot.semester}` : '');

            return (
              <div
                key={slot.id ?? `${selectedDay}-${period}-${idx}`}
                className="py-2.5 flex items-center justify-between gap-3 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 font-mono font-bold text-[#172554] dark:text-slate-200 flex items-center justify-center shrink-0 tabular-nums">
                    P{period}
                  </span>
                  <div className="min-w-0">
                    <div className="font-bold text-[#172554] dark:text-white truncate">
                      {subCode ? `${subCode} · ` : ''}
                      {subName}
                    </div>
                    <div className="text-[11px] text-[#5B6B88] dark:text-slate-400 truncate mt-0.5">
                      <span className="font-mono tabular-nums">{timeSlot}</span>
                      {' · '}
                      <span>{room}</span>
                      {subMeta ? ` · ${subMeta}` : ''}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

interface CampusInfoHubProps {
  mode: 'student' | 'faculty';
  collegeName?: string;
  collegeCode?: string;
  departmentName?: string;
  advisorName?: string;
  hodName?: string;
  semester?: number;
  directory?: CampusDirectoryResponse | null;
  extraInfo?: any[];
  subjects?: Array<{ code: string; name: string; credits?: number; semester?: number }>;
  marks?: any[];
  priorGpa?: number;
}

const EMPTY_SUBJECTS: Array<{ code: string; name: string; credits?: number; semester?: number }> = [];
const EMPTY_MARKS: any[] = [];
const EMPTY_EXTRA_INFO: any[] = [];

const GUIDE_CATEGORIES = [
  'All',
  'Library & Labs',
  'Transport & Hostel',
  'Placement & Career',
  'Student Services',
] as const;

export function CampusInfoHub({
  mode,
  collegeName = 'SMART BYTE Campus',
  collegeCode,
  departmentName,
  advisorName,
  hodName,
  semester = 5,
  directory,
  extraInfo = EMPTY_EXTRA_INFO,
  subjects = EMPTY_SUBJECTS,
  marks = EMPTY_MARKS,
  priorGpa,
}: CampusInfoHubProps) {
  const [subTab, setSubTab] = useState<'facilities' | 'directory' | 'gpa' | 'rules'>('facilities');
  const [catFilter, setCatFilter] = useState<string>('All');

  const accentSolid = mode === 'faculty' ? 'bg-role-faculty text-white' : 'bg-role-student text-white';
  const accentText = mode === 'faculty' ? 'text-[#059669] dark:text-emerald-400' : 'text-[#0284C7] dark:text-sky-400';

  const mergedFacilities = useMemo(() => {
    const items: Array<{
      id: string;
      category: string;
      title: string;
      content: string;
      meta?: string;
      source: 'live' | 'guide';
    }> = [];
    const seenTitles = new Set<string>();

    for (const row of extraInfo) {
      const title = String(row.title ?? '').trim();
      if (!title) continue;
      seenTitles.add(title.toLowerCase());
      items.push({
        id: `live-${row.id ?? title}`,
        category: String(row.category ?? 'Student Services'),
        title,
        content: String(row.content ?? ''),
        meta: row.updated_at ? `Updated ${String(row.updated_at).slice(0, 10)}` : 'Campus Notice',
        source: 'live',
      });
    }

    const liveTextBlob = items.map((i) => `${i.category} ${i.title}`.toLowerCase()).join(' | ');
    for (const g of DEFAULT_CAMPUS_GUIDE_ITEMS) {
      if (seenTitles.has(g.title.toLowerCase())) continue;
      const keyToken = g.title.toLowerCase().split(' ')[0];
      if (
        (g.id === 'guide-bus' && liveTextBlob.includes('bus routes')) ||
        (g.id === 'guide-hostel' && liveTextBlob.includes('hostel')) ||
        (g.id === 'guide-placement' && liveTextBlob.includes('placement cell')) ||
        (g.id === 'guide-scholarship' && liveTextBlob.includes('scholarship')) ||
        (g.id === 'guide-library' && liveTextBlob.includes('central library') && keyToken === 'central')
      ) {
        continue;
      }
      items.push({
        id: g.id,
        category: g.category,
        title: g.title,
        content: g.content,
        meta: `${g.timingOrCode} · ${g.locationOrContact}`,
        source: 'guide',
      });
    }

    if (catFilter === 'All') return items;
    return items.filter((it) => it.category.toLowerCase().includes(catFilter.split(' ')[0].toLowerCase()));
  }, [extraInfo, catFilter]);

  const subjectPoolSource = directory?.subjects && directory.subjects.length > 0 ? directory.subjects : subjects;
  const seedSignature = useMemo(() => {
    const filtered = subjectPoolSource.filter((s) => (s.semester ? Number(s.semester) === Number(semester) : true));
    const pool = (filtered.length > 0 ? filtered : subjectPoolSource).slice(0, 8);
    return JSON.stringify({
      semester,
      pool: pool.map((s) => [s.code, s.name, s.credits ?? 4]),
      marksLen: marks.length,
    });
  }, [subjectPoolSource, marks.length, semester]);

  const initialCourses = useMemo<SgpaCourseInput[]>(() => {
    const filtered = subjectPoolSource.filter((s) => (s.semester ? Number(s.semester) === Number(semester) : true));
    const fallbackPool = filtered.length > 0 ? filtered : subjectPoolSource;

    if (fallbackPool.length > 0) {
      return fallbackPool.slice(0, 8).map((sub) => {
        const subMarks = marks.filter((m) => String(m.code ?? '').toUpperCase() === sub.code.toUpperCase());
        let defaultGrade = 'A+';
        if (subMarks.length > 0) {
          const total = subMarks.reduce((acc, m) => acc + Number(m.marks ?? 0), 0);
          const max = subMarks.reduce((acc, m) => acc + Number(m.max_marks ?? m.maxMarks ?? 0), 0);
          const computed = computeGrade(total, max);
          if (computed !== '-') defaultGrade = computed;
        }
        return {
          code: sub.code,
          name: sub.name,
          credits: Number(sub.credits ?? 4),
          grade: defaultGrade,
        };
      });
    }

    return [
      { code: 'CS3501', name: 'Compiler Design', credits: 4, grade: 'A+' },
      { code: 'CS3551', name: 'Distributed Computing', credits: 4, grade: 'A+' },
      { code: 'CS3591', name: 'Computer Networks', credits: 3, grade: 'O' },
      { code: 'CS3592', name: 'Cloud Computing', credits: 3, grade: 'A' },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seedSignature]);

  const [plannerCourses, setPlannerCourses] = useState<SgpaCourseInput[]>(initialCourses);
  const [priorCgpaInput, setPriorCgpaInput] = useState<string>(priorGpa ? String(priorGpa) : '8.20');
  const [priorCreditsInput, setPriorCreditsInput] = useState<string>('64');
  const [newCourseCode, setNewCourseCode] = useState('');
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseCredits, setNewCourseCredits] = useState('3');

  useEffect(() => {
    setPlannerCourses(initialCourses);
  }, [seedSignature, initialCourses]);

  useEffect(() => {
    if (priorGpa && Number.isFinite(priorGpa)) {
      setPriorCgpaInput(String(priorGpa));
    }
  }, [priorGpa]);

  const projection = useMemo(
    () =>
      computeSgpaProjection(
        plannerCourses,
        Number.parseFloat(priorCgpaInput) || undefined,
        Number.parseFloat(priorCreditsInput) || undefined
      ),
    [plannerCourses, priorCgpaInput, priorCreditsInput]
  );

  function handleAddPlannerCourse(e: React.FormEvent) {
    e.preventDefault();
    if (!newCourseCode.trim() && !newCourseName.trim()) return;
    setPlannerCourses((prev) => [
      ...prev,
      {
        code: newCourseCode.trim().toUpperCase() || `ELEC${prev.length + 1}`,
        name: newCourseName.trim() || 'Department Elective',
        credits: Math.max(1, Math.min(8, Number(newCourseCredits) || 3)),
        grade: 'A+',
      },
    ]);
    setNewCourseCode('');
    setNewCourseName('');
    setNewCourseCredits('3');
  }

  const attendancePolicy = directory?.attendancePolicy ?? {
    leaveCountsAsPresent: false,
    odCountsAsPresent: true,
    halfDayWeight: 0.5,
  };

  return (
    <div className="space-y-5">
      <div className="sb-card p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className={`text-xs font-bold uppercase tracking-wider ${accentText}`}>
            Campus Information &amp; Services Hub
          </div>
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#172554] dark:text-white leading-snug mt-0.5">
            {directory?.college?.name ?? collegeName}
            {(directory?.college?.code ?? collegeCode) ? ` (${directory?.college?.code ?? collegeCode})` : ''}
          </h2>
          <p className="text-xs text-[#5B6B88] dark:text-slate-400 mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {directory?.college?.address && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{directory.college.address}</span>
              </span>
            )}
            {departmentName && <span>· {departmentName}</span>}
            {hodName && <span>· HOD: {hodName}</span>}
            {advisorName && <span>· Advisor: {advisorName}</span>}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 text-center shrink-0 w-full sm:w-auto">
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
            <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Depts</div>
            <div className="font-display text-base font-extrabold text-[#172554] dark:text-white tabular-nums">
              {directory?.departments?.length || 1}
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
            <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Courses</div>
            <div className="font-display text-base font-extrabold text-[#172554] dark:text-white tabular-nums">
              {directory?.courses?.length || 1}
            </div>
          </div>
          <div className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/70">
            <div className="text-[11px] text-[#5B6B88] dark:text-slate-400">Faculty</div>
            <div className="font-display text-base font-extrabold text-[#172554] dark:text-white tabular-nums">
              {directory?.facultyDirectory?.length || 1}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:flex gap-2" role="tablist" aria-label="Campus Hub sections">
        {(
          [
            ['facilities', 'Directory & Facilities', <Building2 className="w-3.5 h-3.5 shrink-0" key="f" />],
            ['directory', 'Faculty & Dept', <Users className="w-3.5 h-3.5 shrink-0" key="d" />],
            ['gpa', 'GPA & Credits', <Calculator className="w-3.5 h-3.5 shrink-0" key="g" />],
            ['rules', 'Academic Rules', <Scale className="w-3.5 h-3.5 shrink-0" key="r" />],
          ] as const
        ).map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={subTab === id}
            onClick={() => setSubTab(id)}
            className={`min-h-[44px] px-3 sm:px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center sm:justify-start gap-2 cursor-pointer ${
              subTab === id
                ? accentSolid
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#172554] dark:text-slate-200'
            }`}
          >
            {icon}
            <span className="truncate">{label}</span>
          </button>
        ))}
      </div>

      {subTab === 'facilities' && (
        <div className="space-y-4">
          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {GUIDE_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCatFilter(cat)}
                className={`min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  catFilter === cat
                    ? accentSolid
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#5B6B88] dark:text-slate-300'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="sb-card divide-y divide-slate-100 dark:divide-slate-800">
            {mergedFacilities.map((item) => (
              <div key={item.id} className="p-4 sm:p-5 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${accentText}`}>
                    {item.category}
                  </span>
                  {item.meta && (
                    <span className="text-[11px] text-[#5B6B88] dark:text-slate-400 font-medium">{item.meta}</span>
                  )}
                </div>
                <h3 className="text-sm font-bold text-[#172554] dark:text-white">{item.title}</h3>
                <p className="text-xs text-[#5B6B88] dark:text-slate-300 leading-relaxed">{item.content}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {subTab === 'directory' && (
        <div className="space-y-5">
          <section className="sb-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <GraduationCap className={`w-4 h-4 ${accentText}`} aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Departments &amp; Heads</h3>
            </div>
            {(directory?.departments ?? []).length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                Active Department: {departmentName || 'General'} · HOD: {hodName || 'Assigned by College Admin'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {directory!.departments.map((d) => (
                  <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono font-bold text-[#172554] dark:text-white">{d.code}</span>
                      {' · '}
                      <span className="font-semibold text-[#172554] dark:text-slate-100">{d.name}</span>
                    </div>
                    <div className="text-[#5B6B88] dark:text-slate-400">
                      HOD: <span className="font-semibold text-[#172554] dark:text-slate-200">{d.hodName || 'Not assigned'}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="sb-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <BookOpen className={`w-4 h-4 ${accentText}`} aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Academic Programs</h3>
            </div>
            {(directory?.courses ?? []).length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                Undergraduate &amp; Postgraduate degree programs managed under institutional curriculum.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {directory!.courses.map((c) => (
                  <div key={c.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-mono font-bold text-[#172554] dark:text-white">{c.code}</span>
                      {' · '}
                      <span className="font-semibold text-[#172554] dark:text-slate-100">{c.name}</span>
                    </div>
                    <div className="text-[#5B6B88] dark:text-slate-400">
                      {c.degree} · {c.durationYears} Years · {c.departmentName}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="sb-card p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Users className={`w-4 h-4 ${accentText}`} aria-hidden="true" />
              <h3 className="text-sm font-bold text-[#172554] dark:text-white">Faculty &amp; Class Advisors</h3>
            </div>
            {(directory?.facultyDirectory ?? []).length === 0 ? (
              <p className="text-xs text-[#5B6B88] dark:text-slate-400">
                Class Advisor: {advisorName || 'Assigned Faculty Advisor'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {directory!.facultyDirectory.map((f) => (
                  <div key={f.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[#172554] dark:text-white">{f.name}</span>
                      {' · '}
                      <span className="font-mono text-[#5B6B88] dark:text-slate-400">{f.staffId}</span>
                    </div>
                    <div className="text-[#5B6B88] dark:text-slate-400">
                      {f.departmentName}
                      {f.isAdvisor ? ' · Class Advisor' : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {subTab === 'gpa' && (
        <div className="space-y-5">
          <div className="sb-card p-5 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Projected SGPA</div>
              <div className={`font-display text-2xl font-extrabold tabular-nums mt-0.5 ${accentText}`}>
                {projection.sgpa.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Projected CGPA</div>
              <div className="font-display text-2xl font-extrabold text-[#172554] dark:text-white tabular-nums mt-0.5">
                {projection.projectedCgpa.toFixed(2)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Earned Credits</div>
              <div className="font-display text-2xl font-extrabold text-[#16A34A] dark:text-emerald-400 tabular-nums mt-0.5">
                {projection.earnedCredits}/{projection.totalCredits}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#5B6B88] dark:text-slate-400">Reappear (RA)</div>
              <div className="font-display text-2xl font-extrabold text-[#172554] dark:text-white tabular-nums mt-0.5">
                {projection.arrearCount}
              </div>
            </div>
          </div>

          <section className="sb-card p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">
                  Prior CGPA (Before This Semester)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  value={priorCgpaInput}
                  onChange={(e) => setPriorCgpaInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">
                  Completed Credits So Far
                </label>
                <input
                  type="number"
                  min="0"
                  max="300"
                  value={priorCreditsInput}
                  onChange={(e) => setPriorCreditsInput(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {plannerCourses.map((course, idx) => (
                <div key={`${course.code}-${idx}`} className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#172554] dark:text-white truncate">
                      <span className="font-mono">{course.code}</span> · {course.name}
                    </div>
                    <div className="text-[11px] text-[#5B6B88] dark:text-slate-400 font-mono tabular-nums mt-0.5">
                      {course.credits} Credits
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      aria-label={`Target grade for ${course.code}`}
                      value={course.grade}
                      onChange={(e) =>
                        setPlannerCourses((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, grade: e.target.value } : item))
                        )
                      }
                      className="min-h-[40px] px-2.5 py-1.5 text-xs font-bold font-mono"
                    >
                      {GRADE_POINT_SCALE.map((gs) => (
                        <option key={gs.grade} value={gs.grade}>
                          {gs.grade} ({gs.points})
                        </option>
                      ))}
                    </select>
                    {plannerCourses.length > 1 && (
                      <button
                        type="button"
                        aria-label={`Remove ${course.code}`}
                        onClick={() => setPlannerCourses((prev) => prev.filter((_, i) => i !== idx))}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleAddPlannerCourse}
              className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
            >
              <div className="sm:col-span-3">
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">
                  Code
                </label>
                <input
                  value={newCourseCode}
                  onChange={(e) => setNewCourseCode(e.target.value)}
                  placeholder="CS3599"
                  className="w-full min-h-[44px] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">
                  Elective / Subject Name
                </label>
                <input
                  value={newCourseName}
                  onChange={(e) => setNewCourseName(e.target.value)}
                  placeholder="Open Elective"
                  className="w-full min-h-[44px] px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-[#5B6B88] dark:text-slate-400 mb-1">
                  Credits
                </label>
                <input
                  type="number"
                  min="1"
                  max="8"
                  value={newCourseCredits}
                  onChange={(e) => setNewCourseCredits(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-xs font-mono"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${accentSolid}`}
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add</span>
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {subTab === 'rules' && (
        <div className="space-y-5">
          <section className="sb-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Institutional Attendance Policy</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                <div className="text-[#5B6B88] dark:text-slate-400">Exam Eligibility</div>
                <div className="font-display text-base font-extrabold text-[#172554] dark:text-white mt-0.5">
                  75.0% Minimum
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                <div className="text-[#5B6B88] dark:text-slate-400">Approved Leave / OD</div>
                <div className="font-semibold text-[#172554] dark:text-white mt-0.5">
                  Leave: {attendancePolicy.leaveCountsAsPresent ? 'Present' : 'Excluded'} · OD:{' '}
                  {attendancePolicy.odCountsAsPresent ? 'Present' : 'Excluded'}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70">
                <div className="text-[#5B6B88] dark:text-slate-400">Half-Day Weightage</div>
                <div className="font-mono font-bold text-[#172554] dark:text-white mt-0.5 tabular-nums">
                  {attendancePolicy.halfDayWeight}x Session
                </div>
              </div>
            </div>
            <ul className="space-y-2 pt-2 divide-y divide-slate-100 dark:divide-slate-800">
              {DEFAULT_ACADEMIC_RULES.map((rule, i) => (
                <li key={i} className="pt-2 text-xs text-[#5B6B88] dark:text-slate-300 leading-relaxed">
                  {rule}
                </li>
              ))}
            </ul>
          </section>

          <section className="sb-card p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#172554] dark:text-white">Grade Point &amp; Result Scale</h3>
            <div className="overflow-x-auto">
              <table>
                <thead>
                  <tr>
                    <th className="text-left p-2">Grade</th>
                    <th className="text-left p-2">Standing</th>
                    <th className="text-right p-2">Min Score</th>
                    <th className="text-right p-2">Grade Point</th>
                  </tr>
                </thead>
                <tbody>
                  {GRADE_POINT_SCALE.map((gs) => (
                    <tr key={gs.grade} className="text-xs">
                      <td className="p-2.5 font-mono font-bold text-[#172554] dark:text-white">{gs.grade}</td>
                      <td className="p-2.5 text-[#5B6B88] dark:text-slate-300">{gs.label}</td>
                      <td className="p-2.5 text-right font-mono tabular-nums text-[#5B6B88] dark:text-slate-300">
                        {gs.grade === 'RA' ? '< 50%' : `${gs.minScorePct}%+`}
                      </td>
                      <td className="p-2.5 text-right font-mono font-bold tabular-nums text-[#172554] dark:text-white">
                        {gs.points}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
