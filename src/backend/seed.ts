import { DatabaseSync } from 'node:sqlite';
import { hashPassword, newSalt } from './security';

export const ALL_FACULTY_MODULES = [
  'students',
  'bulk_import',
  'attendance',
  'fees',
  'arrears',
  'marks',
  'exams',
  'timetable',
  'assignments',
  'materials',
  'leaves',
  'calendar',
  'certificates',
  'announcements',
  'templates',
  'extra_info',
] as const;

export type FacultyModule = (typeof ALL_FACULTY_MODULES)[number];

function ymd(d: Date): string {
  const y = d.getFullYear().toString().padStart(4, '0');
  const m = (d.getMonth() + 1).toString().padStart(2, '0');
  const day = d.getDate().toString().padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function seedDatabaseIfEmpty(db: DatabaseSync): void {
  const existing = db.prepare('SELECT COUNT(*) AS cnt FROM colleges').get() as { cnt: number };
  if (existing.cnt > 0) {
    const firstCollege = db.prepare('SELECT id FROM colleges ORDER BY id ASC LIMIT 1').get() as { id: number } | undefined;
    if (firstCollege) {
      ensureCampusExtraInfoSeeded(db, firstCollege.id, null, new Date().toISOString());
    }
    return;
  }

  const now = new Date();
  const stamp = now.toISOString();

  const insertCollege = db.prepare(
    `INSERT INTO colleges(name, code, address, status, created_at) VALUES(?, ?, ?, 'active', ?)`
  );
  const collegeId = Number(
    insertCollege.run('Demo Arts & Science College', 'DASC', '14 College Road, Chennai', stamp).lastInsertRowid
  );
  const college2Id = Number(
    insertCollege.run('Metro Institute of Technology', 'MITC', '88 Tech Park Avenue', stamp).lastInsertRowid
  );

  db.prepare(`INSERT INTO college_settings(college_id) VALUES(?)`).run(collegeId);
  db.prepare(`INSERT INTO college_settings(college_id) VALUES(?)`).run(college2Id);

  const cse = Number(
    db
      .prepare(`INSERT INTO departments(college_id, name, code, hod_name) VALUES(?, 'Computer Science', 'CSE', 'Dr. R. Meenakshi')`)
      .run(collegeId).lastInsertRowid
  );
  const math = Number(
    db
      .prepare(`INSERT INTO departments(college_id, name, code, hod_name) VALUES(?, 'Mathematics', 'MATH', 'Dr. S. Karthikeyan')`)
      .run(collegeId).lastInsertRowid
  );
  const c2Cse = Number(
    db
      .prepare(`INSERT INTO departments(college_id, name, code, hod_name) VALUES(?, 'Computer Science', 'CSE', 'Dr. V. Balaji')`)
      .run(college2Id).lastInsertRowid
  );

  const cseSecA = Number(
    db
      .prepare(`INSERT INTO class_sections(college_id, department_id, semester, name) VALUES(?, ?, 5, 'A')`)
      .run(collegeId, cse).lastInsertRowid
  );
  const mathSecA = Number(
    db
      .prepare(`INSERT INTO class_sections(college_id, department_id, semester, name) VALUES(?, ?, 5, 'A')`)
      .run(collegeId, math).lastInsertRowid
  );

  const ayId = Number(
    db
      .prepare(
        `INSERT INTO academic_years(college_id, label, is_current, start_date, end_date) VALUES(?, '2025-26', 1, '2025-07-01', '2026-05-30')`
      )
      .run(collegeId).lastInsertRowid
  );
  db.prepare(`INSERT INTO semesters(college_id, academic_year_id, number, status) VALUES(?, ?, 5, 'active')`).run(
    collegeId,
    ayId
  );
  db.prepare(`INSERT INTO semesters(college_id, academic_year_id, number, status) VALUES(?, ?, 3, 'completed')`).run(
    collegeId,
    ayId
  );

  db.prepare(`INSERT INTO courses(college_id, department_id, code, name, degree, duration_years) VALUES(?, ?, 'BSCCS', 'B.Sc Computer Science', 'B.Sc', 3)`).run(
    collegeId,
    cse
  );
  db.prepare(`INSERT INTO courses(college_id, department_id, code, name, degree, duration_years) VALUES(?, ?, 'BCA', 'Bachelor of Computer Applications', 'BCA', 3)`).run(
    collegeId,
    cse
  );
  db.prepare(`INSERT INTO courses(college_id, department_id, code, name, degree, duration_years) VALUES(?, ?, 'BSCMA', 'B.Sc Mathematics', 'B.Sc', 3)`).run(
    collegeId,
    math
  );

  const createUser = (
    role: 'admin' | 'faculty' | 'student',
    cId: number,
    deptId: number | null,
    mobile: string,
    name: string,
    pw: string,
    refId: number | null,
    adminCode?: string
  ): number => {
    const salt = newSalt();
    return Number(
      db
        .prepare(
          `INSERT INTO users(role, college_id, department_id, mobile, display_name, password_hash, salt, status, ref_id, mfa_enabled, admin_code)
           VALUES(?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
        )
        .run(
          role,
          cId,
          deptId,
          mobile,
          name,
          hashPassword(salt, pw),
          salt,
          refId,
          role === 'admin' ? 1 : 0,
          adminCode ?? null
        ).lastInsertRowid
    );
  };

  createUser('admin', collegeId, null, '9000000000', 'College Administrator', 'admin123', null, 'ADMIN001');
  createUser('admin', college2Id, null, '9888888888', 'Metro Admin', 'admin123', null, 'ADMIN002');

  const f1 = Number(
    db
      .prepare(
        `INSERT INTO faculty(college_id, department_id, staff_id, name, mobile, is_advisor, assigned_section_id)
         VALUES(?, ?, 'F001', 'Prof. A. Lakshmi', '9000000001', 1, ?)`
      )
      .run(collegeId, cse, cseSecA).lastInsertRowid
  );
  const f2 = Number(
    db
      .prepare(
        `INSERT INTO faculty(college_id, department_id, staff_id, name, mobile, is_advisor, assigned_section_id)
         VALUES(?, ?, 'F002', 'Prof. M. Arun', '9000000002', 1, ?)`
      )
      .run(collegeId, math, mathSecA).lastInsertRowid
  );

  db.prepare(`UPDATE class_sections SET advisor_faculty_id = ? WHERE id = ?`).run(f1, cseSecA);
  db.prepare(`UPDATE class_sections SET advisor_faculty_id = ? WHERE id = ?`).run(f2, mathSecA);

  const fu = createUser('faculty', collegeId, cse, '9000000001', 'Prof. A. Lakshmi', 'faculty123', f1);
  db.prepare(`UPDATE faculty SET user_id = ? WHERE id = ?`).run(fu, f1);

  for (const mod of ALL_FACULTY_MODULES) {
    db.prepare(`INSERT INTO faculty_permissions(college_id, faculty_id, module_key, allowed) VALUES(?, ?, ?, 1)`).run(
      collegeId,
      f1,
      mod
    );
    db.prepare(`INSERT INTO faculty_permissions(college_id, faculty_id, module_key, allowed) VALUES(?, ?, ?, 1)`).run(
      collegeId,
      f2,
      mod
    );
  }

  // Subjects
  const subj = new Map<string, number>();
  const addSubject = (dept: number, sem: number, code: string, name: string, cId = collegeId) => {
    const id = Number(
      db
        .prepare(`INSERT INTO subjects(college_id, department_id, semester, code, name) VALUES(?, ?, ?, ?, ?)`)
        .run(cId, dept, sem, code, name).lastInsertRowid
    );
    subj.set(`${dept}-${code}`, id);
  };
  addSubject(cse, 5, 'CS3501', 'Compiler Design');
  addSubject(cse, 5, 'CS3551', 'Distributed Computing');
  addSubject(cse, 5, 'CS3591', 'Computer Networks');
  addSubject(cse, 5, 'CS3592', 'Cloud Computing');
  addSubject(cse, 3, 'CS3301', 'Data Structures');
  addSubject(cse, 3, 'CS3351', 'Digital Principles');
  addSubject(math, 5, 'MA3501', 'Linear Algebra');
  addSubject(math, 3, 'MA3301', 'Real Analysis');
  addSubject(c2Cse, 5, 'CS501', 'Operating Systems', college2Id);

  const names = ['Priya Raman', 'Karthik Kumar', 'Divya Lakshmi', 'Arjun Selvam', 'Meena Sundaram'];
  const studentIds: number[] = [];
  for (let i = 0; i < names.length; i++) {
    const sid = Number(
      db
        .prepare(
          `INSERT INTO students(college_id, department_id, register_number, name, mobile, semester, academic_year, advisor_id, section_id, email)
           VALUES(?, ?, ?, ?, ?, 5, '2025-26', ?, ?, ?)`
        )
        .run(
          collegeId,
          cse,
          `21CS00${i + 1}`,
          names[i],
          `911111110${i + 1}`,
          f1,
          cseSecA,
          `21cs00${i + 1}@demo.edu`
        ).lastInsertRowid
    );
    studentIds.push(sid);
  }

  const mathStudentId = Number(
    db
      .prepare(
        `INSERT INTO students(college_id, department_id, register_number, name, mobile, semester, academic_year, advisor_id, section_id, email)
         VALUES(?, ?, '21MA001', 'Ravi Chandran', '9222222201', 5, '2025-26', ?, ?, '21ma001@demo.edu')`
      )
      .run(collegeId, math, f2, mathSecA).lastInsertRowid
  );

  const c2StudentId = Number(
    db
      .prepare(
        `INSERT INTO students(college_id, department_id, register_number, name, mobile, semester, academic_year)
         VALUES(?, ?, '22MT001', 'Sneha Krishnan', '9333333301', 5, '2025-26')`
      )
      .run(college2Id, c2Cse).lastInsertRowid
  );

  const su = createUser('student', collegeId, cse, '9111111101', names[0], 'student123', studentIds[0]);
  db.prepare(`UPDATE students SET user_id = ? WHERE id = ?`).run(su, studentIds[0]);

  const su3 = createUser('student', collegeId, cse, '9111111103', names[2], 'student123', studentIds[2]);
  db.prepare(`UPDATE students SET user_id = ? WHERE id = ?`).run(su3, studentIds[2]);

  const suMath = createUser('student', collegeId, math, '9222222201', 'Ravi Chandran', 'student123', mathStudentId);
  db.prepare(`UPDATE students SET user_id = ? WHERE id = ?`).run(suMath, mathStudentId);

  void c2StudentId;

  // Attendance for last 20 weekdays
  const insAtt = db.prepare(
    `INSERT INTO attendance(student_id, date, status, marked_by, updated_at) VALUES(?, ?, ?, ?, ?)`
  );
  for (let d = 1; d <= 28; d++) {
    const day = new Date(now.getTime() - d * 86400000);
    const wd = day.getDay();
    if (wd === 0 || wd === 6) continue;
    for (let i = 0; i < studentIds.length; i++) {
      const mod = (d * 7 + i * 3) % 11 === 0 ? 'A' : (d * 5 + i) % 13 === 0 ? 'L' : (d + i) % 19 === 0 ? 'OD' : 'P';
      insAtt.run(studentIds[i], ymd(day), mod, fu, stamp);
    }
  }

  // Fees & payments
  const due = ymd(new Date(now.getTime() + 30 * 86400000));
  for (let i = 0; i < studentIds.length; i++) {
    db.prepare(`INSERT INTO fees(student_id, academic_year, total, due_date, updated_by) VALUES(?, '2025-26', 85000, ?, ?)`).run(
      studentIds[i],
      due,
      fu
    );
    db.prepare(
      `INSERT INTO fee_payments(student_id, amount, paid_on, note, recorded_by) VALUES(?, ?, ?, 'Term 1 Tuition', ?)`
    ).run(studentIds[i], 40000 + i * 5000, ymd(new Date(now.getTime() - (60 - i) * 86400000)), fu);
  }
  db.prepare(`INSERT INTO fees(student_id, academic_year, total, due_date, updated_by) VALUES(?, '2025-26', 78000, ?, ?)`).run(
    mathStudentId,
    due,
    fu
  );

  // Arrears
  db.prepare(`INSERT INTO arrears(student_id, subject_id, status, updated_by) VALUES(?, ?, 'cleared', ?)`).run(
    studentIds[0],
    subj.get(`${cse}-CS3301`)!,
    fu
  );
  db.prepare(`INSERT INTO arrears(student_id, subject_id, status, updated_by) VALUES(?, ?, 'pending', ?)`).run(
    studentIds[0],
    subj.get(`${cse}-CS3351`)!,
    fu
  );
  db.prepare(`INSERT INTO arrears(student_id, subject_id, status, updated_by) VALUES(?, ?, 'pending', ?)`).run(
    studentIds[1],
    subj.get(`${cse}-CS3301`)!,
    fu
  );

  // Marks (Internal 1 + Internal 2 + Semester)
  const cse5Codes = ['CS3501', 'CS3551', 'CS3591', 'CS3592'];
  for (let i = 0; i < studentIds.length; i++) {
    for (const code of cse5Codes) {
      const m1 = 38 + ((i * 3 + code.length) % 11);
      const m2 = 40 + ((i * 3 + code.length) % 9);
      db.prepare(
        `INSERT INTO marks(student_id, subject_id, assessment, marks, max_marks, grade, updated_by) VALUES(?, ?, 'Internal 1', ?, 50, ?, ?)`
      ).run(studentIds[i], subj.get(`${cse}-${code}`)!, m1, m1 >= 45 ? 'O' : 'A+', fu);
      db.prepare(
        `INSERT INTO marks(student_id, subject_id, assessment, marks, max_marks, grade, updated_by) VALUES(?, ?, 'Internal 2', ?, 50, ?, ?)`
      ).run(studentIds[i], subj.get(`${cse}-${code}`)!, m2, m2 >= 45 ? 'O' : 'A+', fu);
    }
    db.prepare(
      `INSERT INTO marks(student_id, subject_id, assessment, marks, max_marks, grade, updated_by) VALUES(?, ?, 'Semester Result', ?, 100, ?, ?)`
    ).run(studentIds[i], subj.get(`${cse}-CS3301`)!, 78 + i * 3, 'A+', fu);
  }

  // Exams
  cse5Codes.forEach((code, k) => {
    db.prepare(
      `INSERT INTO exams(college_id, department_id, semester, exam_type, date, subject_id, session, room)
       VALUES(?, ?, 5, 'Internal', ?, ?, 'FN 10:00 - 11:30', 'Hall A')`
    ).run(collegeId, cse, ymd(new Date(now.getTime() + (7 + k) * 86400000)), subj.get(`${cse}-${code}`)!);
    db.prepare(
      `INSERT INTO exams(college_id, department_id, semester, exam_type, date, subject_id, session, room)
       VALUES(?, ?, 5, 'Semester', ?, ?, 'FN 10:00 - 13:00', 'Main Auditorium')`
    ).run(collegeId, cse, ymd(new Date(now.getTime() + (40 + k * 2) * 86400000)), subj.get(`${cse}-${code}`)!);
  });

  // Class Timetable
  const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
  const slots = ['09:00 - 09:50', '10:00 - 10:50', '11:10 - 12:00', '13:30 - 14:20'];
  days.forEach((day, di) => {
    slots.forEach((slot, pi) => {
      const code = cse5Codes[(di + pi) % cse5Codes.length];
      db.prepare(
        `INSERT INTO timetables(college_id, department_id, semester, section_id, day_of_week, period_number, time_slot, subject_id, faculty_id, room)
         VALUES(?, ?, 5, ?, ?, ?, ?, ?, ?, ?)`
      ).run(collegeId, cse, cseSecA, day, pi + 1, slot, subj.get(`${cse}-${code}`)!, f1, `CSE-${201 + pi}`);
    });
  });

  // Assignments
  const assign1Id = Number(
    db.prepare(
      `INSERT INTO assignments(college_id, department_id, semester, subject_id, title, description, due_date, attachment_name, created_by, created_at)
       VALUES(?, ?, 5, ?, 'Lexical Analyzer Design', 'Implement a DFA-based lexical analyzer for arithmetic expressions and submit test cases.', ?, 'lexer_spec.pdf', ?, ?)`
    ).run(collegeId, cse, subj.get(`${cse}-CS3501`)!, ymd(new Date(now.getTime() + 5 * 86400000)), fu, stamp).lastInsertRowid
  );
  db.prepare(
    `INSERT INTO assignments(college_id, department_id, semester, subject_id, title, description, due_date, attachment_name, created_by, created_at)
     VALUES(?, ?, 5, ?, 'Raft Consensus Trace', 'Analyze leader election latency across 5 simulated nodes.', ?, 'raft_worksheet.docx', ?, ?)`
  ).run(collegeId, cse, subj.get(`${cse}-CS3551`)!, ymd(new Date(now.getTime() + 9 * 86400000)), fu, stamp);

  // Sample assignment submission from Divya Lakshmi (21CS003)
  db.prepare(
    `INSERT INTO assignment_submissions(college_id, assignment_id, student_id, file_name, submitted_at, max_marks, status)
     VALUES(?, ?, ?, '21CS003_Lexical_Analyzer.pdf', ?, 25, 'submitted')`
  ).run(collegeId, assign1Id, studentIds[2], stamp);

  // Study Materials & Question Papers
  db.prepare(
    `INSERT INTO materials(college_id, department_id, semester, subject_id, title, file_type, file_name, content_summary, category, unit_label, uploaded_by, created_at)
     VALUES(?, ?, 5, ?, 'Unit 1-3 Compiler Design Notes', 'PDF', 'CS3501_Compiler_Notes.pdf', 'Lexical analysis, LL(1) parsing, LR(0) tables, and syntax-directed translation.', 'Notes', 'Unit 1-3', ?, ?)`
  ).run(collegeId, cse, subj.get(`${cse}-CS3501`)!, fu, stamp);
  db.prepare(
    `INSERT INTO materials(college_id, department_id, semester, subject_id, title, file_type, file_name, content_summary, category, unit_label, uploaded_by, created_at)
     VALUES(?, ?, 5, ?, 'TCP Congestion Control Deck', 'PPT', 'CS3591_TCP_Deck.pptx', 'AIMD, slow start, fast retransmit, and BBR comparison slides.', 'Material', 'Unit 2', ?, ?)`
  ).run(collegeId, cse, subj.get(`${cse}-CS3591`)!, fu, stamp);
  db.prepare(
    `INSERT INTO materials(college_id, department_id, semester, subject_id, title, file_type, file_name, content_summary, category, unit_label, uploaded_by, created_at)
     VALUES(?, ?, 5, ?, 'CS3501 Nov/Dec 2024 Question Paper', 'PDF', 'CS3501_NovDec2024_QP.pdf', 'Previous university end-semester examination question paper with Part A & B.', 'Question Paper', 'Previous Year QP', ?, ?)`
  ).run(collegeId, cse, subj.get(`${cse}-CS3501`)!, fu, stamp);
  db.prepare(
    `INSERT INTO materials(college_id, department_id, semester, subject_id, title, file_type, file_name, content_summary, category, unit_label, uploaded_by, created_at)
     VALUES(?, ?, 5, ?, 'CS3551 April/May 2024 Question Paper', 'PDF', 'CS3551_AprMay2024_QP.pdf', 'Model & University previous year question paper covering consensus & replication.', 'Question Paper', 'Previous Year QP', ?, ?)`
  ).run(collegeId, cse, subj.get(`${cse}-CS3551`)!, fu, stamp);

  // Certificates
  db.prepare(
    `INSERT INTO certificates(college_id, student_id, title, category, issued_on, reference_code, status, issued_by)
     VALUES(?, ?, 'Bonafide Student Certificate', 'Bonafide', ?, 'DASC-2025-0104', 'issued', ?)`
  ).run(collegeId, studentIds[0], ymd(new Date(now.getTime() - 20 * 86400000)), fu);

  // Calendar events
  db.prepare(
    `INSERT INTO calendar_events(college_id, department_id, title, event_date, event_type, description)
     VALUES(?, NULL, 'Internal Assessment I Begins', ?, 'Exam', 'Morning session 10:00 AM across all departments.')`
  ).run(collegeId, ymd(new Date(now.getTime() + 7 * 86400000)));
  db.prepare(
    `INSERT INTO calendar_events(college_id, department_id, title, event_date, event_type, description)
     VALUES(?, NULL, 'Campus Founder Day Holiday', ?, 'Holiday', 'College declared holiday. Academic classes resume next working day.')`
  ).run(collegeId, ymd(new Date(now.getTime() + 10 * 86400000)));
  db.prepare(
    `INSERT INTO calendar_events(college_id, department_id, title, event_date, event_type, description)
     VALUES(?, ?, 'CSE Industry Symposium', ?, 'Event', 'Guest lectures on cloud architecture in Main Auditorium.')`
  ).run(collegeId, cse, ymd(new Date(now.getTime() + 14 * 86400000)));
  db.prepare(
    `INSERT INTO calendar_events(college_id, department_id, title, event_date, event_type, description)
     VALUES(?, NULL, 'Last Working Day - Odd Semester', ?, 'Academic', 'Final instructional working day and attendance freeze.')`
  ).run(collegeId, ymd(new Date(now.getTime() + 34 * 86400000)));

  // Extra Information
  ensureCampusExtraInfoSeeded(db, collegeId, fu, stamp);

  // Announcements & notifications & leave
  db.prepare(
    `INSERT INTO announcements(college_id, department_id, title, body, published_by, target_section, category, created_at)
     VALUES(?, NULL, 'Annual Day Celebration', 'Annual Day will be held in the main auditorium. All students are invited.', 'College Administrator', 'All', 'College', ?)`
  ).run(collegeId, stamp);
  db.prepare(
    `INSERT INTO announcements(college_id, department_id, title, body, published_by, target_section, category, created_at)
     VALUES(?, ?, 'CSE Lab Record Submission', 'Submit your completed lab records to the class advisor before the internal exams.', 'Prof. A. Lakshmi', 'Sem 5 - A', 'Department', ?)`
  ).run(collegeId, cse, stamp);

  db.prepare(
    `INSERT INTO notifications(college_id, department_id, student_id, title, body, channel, target_role, notif_type, created_at)
     VALUES(?, ?, ?, 'Internal Exam Schedule Published', 'Your Semester 5 Internal 1 timetable is now available in Examinations.', 'fcm_push', 'student', 'exam', ?)`
  ).run(collegeId, cse, studentIds[0], stamp);
  db.prepare(
    `INSERT INTO notifications(college_id, department_id, student_id, title, body, channel, target_role, notif_type, created_at)
     VALUES(?, ?, ?, 'Fees Due Reminder', 'Term tuition fee balance is due within 30 days. Check Fees Details for status.', 'fcm_push', 'student', 'fee_reminder', ?)`
  ).run(collegeId, cse, studentIds[0], stamp);

  db.prepare(
    `INSERT INTO leave_requests(student_id, from_date, to_date, reason, status, reviewed_by, review_note)
     VALUES(?, ?, ?, 'Medical consultation', 'approved', ?, 'Medical certificate verified')`
  ).run(
    studentIds[0],
    ymd(new Date(now.getTime() - 12 * 86400000)),
    ymd(new Date(now.getTime() - 11 * 86400000)),
    fu
  );
  db.prepare(
    `INSERT INTO leave_requests(student_id, from_date, to_date, reason, status)
     VALUES(?, ?, ?, 'Inter-college Hackathon OD', 'pending')`
  ).run(
    studentIds[1],
    ymd(new Date(now.getTime() + 3 * 86400000)),
    ymd(new Date(now.getTime() + 4 * 86400000))
  );
}

const EXPANDED_CAMPUS_INFO_SEEDS = [
  {
    category: 'Library & Labs',
    title: 'Central Library & Lab Timings',
    content: 'Main Library is open Mon-Sat 08:00 AM to 08:00 PM with 42,000+ volumes and IEEE digital archive. CSE GPU Lab remains open until 06:30 PM.',
  },
  {
    category: 'Transport & Hostel',
    title: 'College Bus Routes & Shuttle Pass',
    content: 'Morning routes R1-R14 depart city hubs at 07:15 AM; evening return shuttles leave Gate 2 at 04:45 PM. Track route pass renewals at Gate 2 Transport Desk.',
  },
  {
    category: 'Transport & Hostel',
    title: 'Residential Hostel & Dining Hours',
    content: 'Mess timings: Breakfast 07:30-08:45 AM, Lunch 12:30-01:45 PM, Dinner 07:30-09:00 PM. Quiet study halls remain open until 11:00 PM.',
  },
  {
    category: 'Placement & Career',
    title: 'Placement Cell & Internship Support',
    content: 'Weekly coding & aptitude sessions every Friday 02:30 PM. Final & pre-final year students can request internship NOC letters at Admin Wing 1st Floor.',
  },
  {
    category: 'Student Services',
    title: 'Scholarship, Medical & Grievance Cell',
    content: 'First-Graduate & Merit scholarships open Counter 3 (10 AM - 4 PM). Medical room & confidential campus helpline available at Ext. 108.',
  },
];

export function ensureCampusExtraInfoSeeded(
  db: DatabaseSync,
  collegeId: number,
  updatedBy: number | null,
  stamp: string
): void {
  const existingTitles = new Set(
    (
      db
        .prepare(`SELECT title FROM extra_information WHERE college_id = ?`)
        .all(collegeId) as Array<{ title: string }>
    ).map((r) => r.title.trim().toLowerCase())
  );

  const insertStmt = db.prepare(
    `INSERT INTO extra_information(college_id, department_id, category, title, content, updated_by, updated_at)
     VALUES(?, NULL, ?, ?, ?, ?, ?)`
  );

  for (const item of EXPANDED_CAMPUS_INFO_SEEDS) {
    if (!existingTitles.has(item.title.trim().toLowerCase())) {
      insertStmt.run(collegeId, item.category, item.title, item.content, updatedBy, stamp);
    }
  }
}
