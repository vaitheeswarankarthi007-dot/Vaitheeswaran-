export const ADMIN_BOOTSTRAP_EMAIL = 'vaitheeswarankarthi007@gmail.com';

export type AttendanceStatus = 'P' | 'A' | 'L' | 'OD' | 'HD';
export type ImportDuplicateMode = 'insert_only' | 'update_existing' | 'skip_duplicates';

export interface AttendancePolicyConfig {
  leaveCountsAsPresent: boolean;
  odCountsAsPresent: boolean;
  halfDayWeight: number;
}

export const DEFAULT_ATTENDANCE_POLICY: AttendancePolicyConfig = {
  leaveCountsAsPresent: false,
  odCountsAsPresent: true,
  halfDayWeight: 0.5,
};

export interface AttendanceEntry {
  date: string;
  status: AttendanceStatus | string;
}

export interface AttendanceStats {
  total: number;
  present: number;
  absent: number;
  leave: number;
  od: number;
  halfDay: number;
  pct: number;
  today: string | null;
  recent: AttendanceEntry[];
}

export interface ThreeFieldInput {
  advisorName: string;
  departmentName: string;
  hodName: string;
}

export interface ImportRowPreview {
  rowNumber: number;
  registerNumber: string;
  name: string;
  semester: number;
  academicYear: string;
  section: string;
  mobile: string;
  email: string;
  status: 'new' | 'duplicate' | 'error';
  errors: string[];
}

export interface ImportPreviewSummary {
  totalRows: number;
  validNewCount: number;
  duplicateCount: number;
  errorCount: number;
  rows: ImportRowPreview[];
}

export interface TemplateMetaItem {
  key: string;
  title: string;
  fields: string[];
}

export const TEMPLATE_CATALOG: TemplateMetaItem[] = [
  { key: 'students', title: 'Student Information', fields: ['Register No', 'Name', 'Department', 'Semester', 'Section', 'Academic Year', 'Mobile'] },
  { key: 'attendance_daily', title: 'Daily Attendance', fields: ['Register No', 'Name', 'Department', 'Date', 'Status'] },
  { key: 'attendance_pct', title: 'Attendance Percentage', fields: ['Register No', 'Name', 'Working Days', 'Present', 'Absent', 'Leave', 'OD', 'Percentage'] },
  { key: 'fees', title: 'Fees Details', fields: ['Register No', 'Name', 'Academic Year', 'Total', 'Paid', 'Pending', 'Due Date'] },
  { key: 'arrears', title: 'Arrear Details', fields: ['Register No', 'Name', 'Subject Code', 'Subject Name', 'Semester', 'Status'] },
  { key: 'marks', title: 'Internal Marks', fields: ['Register No', 'Name', 'Subject Code', 'Subject Name', 'Assessment', 'Marks', 'Max Marks', 'Grade'] },
  { key: 'semester_results', title: 'Semester Results', fields: ['Register No', 'Name', 'Subject Code', 'Subject Name', 'Marks', 'Max Marks', 'Grade', 'Result'] },
  { key: 'exam_timetable', title: 'Exam Timetable', fields: ['Type', 'Date', 'Session', 'Subject Code', 'Subject Name', 'Semester', 'Room'] },
  { key: 'student_list', title: 'Student List', fields: ['Register No', 'Name', 'Department', 'Semester', 'Section', 'Verified Account'] },
  { key: 'staff_details', title: 'Staff Details', fields: ['Staff ID', 'Faculty Name', 'Department', 'HOD Name', 'Class Advisor', 'College'] },
  { key: 'department_details', title: 'Department Details', fields: ['College', 'Department', 'HOD Name', 'Class Advisor', 'Student Count'] },
  { key: 'custom', title: 'Custom Report', fields: ['Register No', 'Name', 'Department', 'Semester', 'Attendance %', 'Pending Fees', 'Pending Arrears'] },
];

export function normalizeText(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

export function normalizeRegisterNumber(value: string): string {
  return value.trim().replace(/\s+/g, '').toUpperCase();
}

export function toSlugKey(value: string): string {
  const cleaned = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 120) || 'campus';
}

export function toDocId(value: string): string {
  const cleaned = value
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 120) || 'doc';
}

export function todayYmd(): string {
  const d = new Date();
  const y = d.getFullYear().toString().padStart(4, '0');
  const m = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function verifyThreeFields(
  record: { advisorNameLower?: string; departmentLower?: string; hodNameLower?: string; advisorName?: string; department?: string; hodName?: string },
  input: ThreeFieldInput
): { ok: boolean; mismatchFields: string[] } {
  const expectedAdvisor = normalizeText(record.advisorNameLower || record.advisorName || '');
  const expectedDept = normalizeText(record.departmentLower || record.department || '');
  const expectedHod = normalizeText(record.hodNameLower || record.hodName || '');

  const mismatchFields: string[] = [];
  if (!expectedAdvisor || normalizeText(input.advisorName) !== expectedAdvisor) {
    mismatchFields.push('Class Advisor Name');
  }
  if (!expectedDept || normalizeText(input.departmentName) !== expectedDept) {
    mismatchFields.push('Department Name');
  }
  if (!expectedHod || normalizeText(input.hodName) !== expectedHod) {
    mismatchFields.push('HOD Name');
  }

  return {
    ok: mismatchFields.length === 0,
    mismatchFields,
  };
}

export function computeAttendanceStats(
  records: AttendanceEntry[],
  policy: AttendancePolicyConfig = DEFAULT_ATTENDANCE_POLICY,
  todayStr: string = todayYmd()
): AttendanceStats {
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
  let present = 0;
  let absent = 0;
  let leave = 0;
  let od = 0;
  let halfDay = 0;

  for (const r of sorted) {
    if (r.status === 'P') present += 1;
    else if (r.status === 'A') absent += 1;
    else if (r.status === 'L') leave += 1;
    else if (r.status === 'OD') od += 1;
    else if (r.status === 'HD') halfDay += 1;
  }

  const total = sorted.length;
  const effectivePresent =
    present +
    (policy.leaveCountsAsPresent ? leave : 0) +
    (policy.odCountsAsPresent ? od : 0) +
    halfDay * Math.max(0, Math.min(1, policy.halfDayWeight));

  const pct = total === 0 ? 0 : Math.min(100, (effectivePresent / total) * 100);
  const todayRec = sorted.find((r) => r.date === todayStr);

  return {
    total,
    present,
    absent,
    leave,
    od,
    halfDay,
    pct,
    today: todayRec ? String(todayRec.status) : null,
    recent: sorted.slice(0, 60),
  };
}

export function computeGrade(marks: number, maxMarks: number): string {
  if (maxMarks <= 0) return '-';
  const ratio = (marks / maxMarks) * 100;
  if (ratio >= 90) return 'O';
  if (ratio >= 80) return 'A+';
  if (ratio >= 70) return 'A';
  if (ratio >= 60) return 'B+';
  if (ratio >= 50) return 'B';
  return 'RA';
}

export function validateImportRows(
  rawRows: Array<Record<string, unknown>>,
  existingRegisterNumbers: Set<string>
): ImportPreviewSummary {
  const seenInBatch = new Set<string>();
  const rows: ImportRowPreview[] = [];
  let validNewCount = 0;
  let duplicateCount = 0;
  let errorCount = 0;

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 1;
    const regRaw = String(
      raw.register_number ?? raw.registerNumber ?? raw['Register No'] ?? raw['register_no'] ?? ''
    );
    const registerNumber = normalizeRegisterNumber(regRaw);
    const name = String(raw.name ?? raw['Name'] ?? raw['Student Name'] ?? '').trim();
    const semesterRaw = String(raw.semester ?? raw['Semester'] ?? '').trim();
    const semester = Number.parseInt(semesterRaw, 10);
    const academicYear = String(raw.academic_year ?? raw.academicYear ?? raw['Academic Year'] ?? '').trim();
    const section = String(raw.section ?? raw['Section'] ?? 'A').trim() || 'A';
    const mobile = String(raw.mobile ?? raw['Mobile'] ?? '').trim();
    const email = String(raw.email ?? raw['Email'] ?? '').trim();

    const errors: string[] = [];
    if (!registerNumber || !/^[A-Za-z0-9_-]{2,64}$/.test(registerNumber)) {
      errors.push('Valid Register No (2-64 alphanumeric/hyphen chars) is required');
    }
    if (!name) {
      errors.push('Student Name is required');
    }
    if (!Number.isInteger(semester) || semester < 1 || semester > 12) {
      errors.push('Semester must be an integer between 1 and 12');
    }
    if (!academicYear || academicYear.length < 4) {
      errors.push('Academic Year is required (e.g. 2025-26)');
    }
    if (mobile && !/^\d{10}$/.test(mobile)) {
      errors.push('Mobile must be 10 digits when provided');
    }
    if (registerNumber && seenInBatch.has(registerNumber)) {
      errors.push('Duplicate Register No within uploaded sheet');
    }
    if (registerNumber) {
      seenInBatch.add(registerNumber);
    }

    let status: 'new' | 'duplicate' | 'error' = 'new';
    if (errors.length > 0) {
      status = 'error';
      errorCount += 1;
    } else if (existingRegisterNumbers.has(registerNumber)) {
      status = 'duplicate';
      duplicateCount += 1;
    } else {
      validNewCount += 1;
    }

    rows.push({
      rowNumber,
      registerNumber,
      name,
      semester: Number.isInteger(semester) ? semester : 0,
      academicYear,
      section,
      mobile,
      email,
      status,
      errors,
    });
  });

  return {
    totalRows: rows.length,
    validNewCount,
    duplicateCount,
    errorCount,
    rows,
  };
}

export interface TemplateDataset {
  students: Array<{
    registerNumber: string;
    name: string;
    department: string;
    semester: number;
    section: string;
    academicYear: string;
    mobile?: string;
    accountLinked?: boolean;
    hodName?: string;
    advisorName?: string;
    collegeName?: string;
    facultyName?: string;
  }>;
  attendanceByStudent: Record<string, AttendanceStats>;
  feesByStudent: Record<string, { academicYear: string; total: number; paid: number; pending: number; dueDate?: string }>;
  arrearsByStudent: Record<string, Array<{ code: string; name: string; semester: number; status: string }>>;
  marksByStudent: Record<string, Array<{ code: string; name: string; assessment: string; marks: number; maxMarks: number; grade?: string }>>;
  exams: Array<{ examType: string; date: string; session: string; code: string; name: string; semester: number; room?: string }>;
  staffList: Array<{ staffId?: string; name: string; department?: string; hodName?: string; advisorName?: string; collegeName?: string }>;
}

export function buildTemplateMatrix(
  templateKey: string,
  dataset: TemplateDataset,
  filters: { semester?: number; selectedFields?: string[]; date?: string }
): { title: string; headers: string[]; rows: string[][] } {
  const def = TEMPLATE_CATALOG.find((t) => t.key === templateKey) ?? TEMPLATE_CATALOG[0];
  const activeFields =
    filters.selectedFields && filters.selectedFields.length > 0
      ? def.fields.filter((f) => filters.selectedFields!.includes(f))
      : def.fields;

  const filteredStudents = dataset.students.filter((st) =>
    filters.semester ? st.semester === filters.semester : true
  );

  const objectRows: Array<Record<string, string>> = [];

  switch (def.key) {
    case 'students':
    case 'student_list':
      for (const st of filteredStudents) {
        objectRows.push({
          'Register No': st.registerNumber,
          Name: st.name,
          Department: st.department,
          Semester: String(st.semester),
          Section: st.section,
          'Academic Year': st.academicYear,
          Mobile: st.mobile || '-',
          'Verified Account': st.accountLinked ? 'Linked' : 'Pending',
        });
      }
      break;
    case 'attendance_daily':
      for (const st of filteredStudents) {
        const stats = dataset.attendanceByStudent[st.registerNumber];
        objectRows.push({
          'Register No': st.registerNumber,
          Name: st.name,
          Department: st.department,
          Date: filters.date ?? todayYmd(),
          Status: stats?.today ?? 'Not marked',
        });
      }
      break;
    case 'attendance_pct':
      for (const st of filteredStudents) {
        const stats = dataset.attendanceByStudent[st.registerNumber] ?? computeAttendanceStats([]);
        objectRows.push({
          'Register No': st.registerNumber,
          Name: st.name,
          'Working Days': String(stats.total),
          Present: String(stats.present),
          Absent: String(stats.absent),
          Leave: String(stats.leave),
          OD: String(stats.od),
          Percentage: `${stats.pct.toFixed(1)}%`,
        });
      }
      break;
    case 'fees':
      for (const st of filteredStudents) {
        const f = dataset.feesByStudent[st.registerNumber] ?? {
          academicYear: st.academicYear,
          total: 0,
          paid: 0,
          pending: 0,
          dueDate: '-',
        };
        objectRows.push({
          'Register No': st.registerNumber,
          Name: st.name,
          'Academic Year': f.academicYear,
          Total: String(f.total),
          Paid: String(f.paid),
          Pending: String(f.pending),
          'Due Date': f.dueDate || '-',
        });
      }
      break;
    case 'arrears':
      for (const st of filteredStudents) {
        const list = dataset.arrearsByStudent[st.registerNumber] ?? [];
        for (const a of list) {
          objectRows.push({
            'Register No': st.registerNumber,
            Name: st.name,
            'Subject Code': a.code,
            'Subject Name': a.name,
            Semester: String(a.semester),
            Status: a.status,
          });
        }
      }
      break;
    case 'marks':
    case 'semester_results':
      for (const st of filteredStudents) {
        const list = dataset.marksByStudent[st.registerNumber] ?? [];
        for (const m of list) {
          const grade = m.grade ?? computeGrade(m.marks, m.maxMarks);
          objectRows.push({
            'Register No': st.registerNumber,
            Name: st.name,
            'Subject Code': m.code,
            'Subject Name': m.name,
            Assessment: m.assessment,
            Marks: String(m.marks),
            'Max Marks': String(m.maxMarks),
            Grade: grade,
            Result: grade === 'RA' ? 'Reappear' : 'Pass',
          });
        }
      }
      break;
    case 'exam_timetable':
      for (const ex of dataset.exams.filter((e) => (filters.semester ? e.semester === filters.semester : true))) {
        objectRows.push({
          Type: ex.examType,
          Date: ex.date,
          Session: ex.session,
          'Subject Code': ex.code,
          'Subject Name': ex.name,
          Semester: String(ex.semester),
          Room: ex.room || '-',
        });
      }
      break;
    case 'staff_details':
      for (const s of dataset.staffList) {
        objectRows.push({
          'Staff ID': s.staffId || '-',
          'Faculty Name': s.name,
          Department: s.department || '-',
          'HOD Name': s.hodName || '-',
          'Class Advisor': s.advisorName || '-',
          College: s.collegeName || '-',
        });
      }
      break;
    case 'department_details': {
      const grouped = new Map<string, { college: string; department: string; hod: string; advisor: string; count: number }>();
      for (const st of filteredStudents) {
        const key = `${st.collegeName ?? ''}|${st.department}`;
        const prev = grouped.get(key);
        if (prev) {
          prev.count += 1;
        } else {
          grouped.set(key, {
            college: st.collegeName ?? '-',
            department: st.department,
            hod: st.hodName ?? '-',
            advisor: st.advisorName ?? '-',
            count: 1,
          });
        }
      }
      for (const item of grouped.values()) {
        objectRows.push({
          College: item.college,
          Department: item.department,
          'HOD Name': item.hod,
          'Class Advisor': item.advisor,
          'Student Count': String(item.count),
        });
      }
      break;
    }
    case 'custom':
    default:
      for (const st of filteredStudents) {
        const att = dataset.attendanceByStudent[st.registerNumber] ?? computeAttendanceStats([]);
        const f = dataset.feesByStudent[st.registerNumber] ?? { pending: 0 };
        const arr = (dataset.arrearsByStudent[st.registerNumber] ?? []).filter((a) => a.status === 'pending').length;
        objectRows.push({
          'Register No': st.registerNumber,
          Name: st.name,
          Department: st.department,
          Semester: String(st.semester),
          'Attendance %': `${att.pct.toFixed(1)}%`,
          'Pending Fees': String(f.pending),
          'Pending Arrears': String(arr),
        });
      }
      break;
  }

  return {
    title: def.title,
    headers: activeFields,
    rows: objectRows.map((row) => activeFields.map((h) => row[h] ?? '-')),
  };
}

export interface GradeScaleEntry {
  grade: 'O' | 'A+' | 'A' | 'B+' | 'B' | 'RA';
  points: number;
  minScorePct: number;
  label: string;
}

export const GRADE_POINT_SCALE: GradeScaleEntry[] = [
  { grade: 'O', points: 10, minScorePct: 90, label: 'Outstanding' },
  { grade: 'A+', points: 9, minScorePct: 80, label: 'Excellent' },
  { grade: 'A', points: 8, minScorePct: 70, label: 'Very Good' },
  { grade: 'B+', points: 7, minScorePct: 60, label: 'Good' },
  { grade: 'B', points: 6, minScorePct: 50, label: 'Above Average' },
  { grade: 'RA', points: 0, minScorePct: 0, label: 'Reappear' },
];

export const GRADE_POINTS_MAP: Record<string, number> = {
  O: 10,
  'A+': 9,
  A: 8,
  'B+': 7,
  B: 6,
  RA: 0,
};

export interface SgpaCourseInput {
  code: string;
  name: string;
  credits: number;
  grade: string;
}

export interface SgpaProjectionResult {
  totalCredits: number;
  earnedCredits: number;
  totalPoints: number;
  sgpa: number;
  projectedCgpa: number;
  passCount: number;
  arrearCount: number;
}

export function computeSgpaProjection(
  courses: SgpaCourseInput[],
  priorCgpa?: number,
  priorCredits?: number
): SgpaProjectionResult {
  let totalCredits = 0;
  let earnedCredits = 0;
  let totalPoints = 0;
  let passCount = 0;
  let arrearCount = 0;

  for (const c of courses) {
    const credits = Number(c.credits);
    if (!Number.isFinite(credits) || credits <= 0) continue;
    const normalizedGrade = String(c.grade ?? '').trim().toUpperCase();
    const gp = GRADE_POINTS_MAP[normalizedGrade] ?? 0;
    totalCredits += credits;
    totalPoints += credits * gp;
    if (normalizedGrade === 'RA' || gp === 0) {
      arrearCount += 1;
    } else {
      passCount += 1;
      earnedCredits += credits;
    }
  }

  const sgpa = totalCredits > 0 ? Number((totalPoints / totalCredits).toFixed(2)) : 0;
  const hasPrior =
    priorCgpa != null &&
    priorCredits != null &&
    Number.isFinite(priorCgpa) &&
    Number.isFinite(priorCredits) &&
    priorCredits > 0 &&
    totalCredits > 0;

  const projectedCgpa = hasPrior
    ? Number((((priorCgpa as number) * (priorCredits as number) + totalPoints) / ((priorCredits as number) + totalCredits)).toFixed(2))
    : sgpa;

  return {
    totalCredits,
    earnedCredits,
    totalPoints,
    sgpa,
    projectedCgpa,
    passCount,
    arrearCount,
  };
}

export const WEEKDAYS_ORDER = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export function getDefaultSchoolWeekday(date: Date = new Date()): string {
  const day = date.getDay();
  if (day === 0) return 'Monday';
  return WEEKDAYS_ORDER[day - 1] ?? 'Monday';
}

export interface TimetableSlotLike {
  day_of_week?: string;
  dayOfWeek?: string;
  period_number?: number;
  periodNumber?: number;
}

export function groupTimetableByDay<T extends TimetableSlotLike>(slots: T[]): Record<string, T[]> {
  const grouped: Record<string, T[]> = {};
  for (const d of WEEKDAYS_ORDER) grouped[d] = [];

  for (const slot of slots) {
    const rawDay = String(slot.day_of_week ?? slot.dayOfWeek ?? '').trim();
    const matched = WEEKDAYS_ORDER.find((d) => d.toLowerCase() === rawDay.toLowerCase()) ?? 'Monday';
    grouped[matched].push(slot);
  }

  for (const d of WEEKDAYS_ORDER) {
    grouped[d].sort(
      (a, b) => Number(a.period_number ?? a.periodNumber ?? 0) - Number(b.period_number ?? b.periodNumber ?? 0)
    );
  }
  return grouped;
}

export function getScheduleForDay<T extends TimetableSlotLike>(slots: T[], dayName: string): T[] {
  const grouped = groupTimetableByDay(slots);
  const matched = WEEKDAYS_ORDER.find((d) => d.toLowerCase() === dayName.trim().toLowerCase());
  return matched ? grouped[matched] : [];
}

export interface CampusGuideItem {
  id: string;
  category: 'Library & Labs' | 'Transport & Hostel' | 'Placement & Career' | 'Student Services' | 'Academic Rules';
  title: string;
  timingOrCode: string;
  content: string;
  locationOrContact: string;
}

export const DEFAULT_CAMPUS_GUIDE_ITEMS: CampusGuideItem[] = [
  {
    id: 'guide-library',
    category: 'Library & Labs',
    title: 'Central Library & Digital Knowledge Hub',
    timingOrCode: 'Mon - Sat · 08:00 AM - 08:00 PM',
    content: 'Access 42,000+ textbooks, IEEE/ACM journals, previous year university question banks, and quiet study bays.',
    locationOrContact: 'Academic Block Ground Floor · library@campus.edu',
  },
  {
    id: 'guide-labs',
    category: 'Library & Labs',
    title: 'Advanced Computing & GPU Innovation Lab',
    timingOrCode: 'Mon - Fri · 08:30 AM - 06:30 PM',
    content: 'Equipped with dual-boot Linux workstations, cloud sandbox terminals, and project review stations for final-year labs.',
    locationOrContact: 'CS Block 2nd Floor · Room CSE-204',
  },
  {
    id: 'guide-transport',
    category: 'Transport & Hostel',
    title: 'Campus Shuttle & City Bus Routes (R1 - R14)',
    timingOrCode: 'Morning Pickup 07:15 AM · Return 04:45 PM',
    content: 'Express college buses cover Central Station, Velachery, Tambaram, Guindy, and Anna Nagar corridors with GPS pass support.',
    locationOrContact: 'Transport Desk · Gate 2',
  },
  {
    id: 'guide-hostel',
    category: 'Transport & Hostel',
    title: 'Residential Hostels & Dining Hall Hours',
    timingOrCode: 'Breakfast 07:30 · Lunch 12:30 · Dinner 07:30 PM',
    content: 'High-speed Wi-Fi enabled hostels, 24x7 purified drinking water, study hall access till 11:00 PM, and warden night-roll.',
    locationOrContact: 'North & South Campus Hostels',
  },
  {
    id: 'guide-placement',
    category: 'Placement & Career',
    title: 'Training, Internship & Placement Cell',
    timingOrCode: 'Mon - Fri · 09:30 AM - 05:00 PM',
    content: 'Weekly aptitude bootcamps, mock technical interviews, resume clinics, and internship NOC verification for Semesters 5-8.',
    locationOrContact: 'Admin Wing 1st Floor · placement@campus.edu',
  },
  {
    id: 'guide-scholarship',
    category: 'Student Services',
    title: 'Scholarship, Bonafide & Exam Fee Desk',
    timingOrCode: 'Mon - Fri · 10:00 AM - 04:00 PM',
    content: 'Single-window processing for First-Graduate, Merit-cum-Means scholarships, bonafide requests, and semester exam registration.',
    locationOrContact: 'Administrative Counter 3',
  },
  {
    id: 'guide-medical',
    category: 'Student Services',
    title: 'Medical Centre, Counseling & Anti-Ragging Cell',
    timingOrCode: 'Working Hours + 24x7 Campus Helpline',
    content: 'On-campus nursing care, first-aid room, confidential student counseling, and zero-tolerance grievance redressal committee.',
    locationOrContact: 'Ground Block East · Helpline Ext. 108',
  },
];

export const DEFAULT_ACADEMIC_RULES: string[] = [
  'Minimum 75% overall attendance (inclusive of approved On-Duty weightage) is mandatory to appear for end-semester university examinations.',
  'Students with 65% to 74% attendance due to verified medical reasons must submit supporting certificates via Students Leave Box within 3 working days.',
  'Continuous Internal Assessment comprises Internal 1, Internal 2, and Assignment/Lab evaluations; passing both internal & end-semester components clears the course.',
  'Any pending arrears must be registered before the examination fee deadline announced on the Notice Board.',
];

