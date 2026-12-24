import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';

export function openDatabase(dbPath?: string): DatabaseSync {
  const resolved = dbPath ?? path.resolve(process.cwd(), 'data', 'college_mgmt.db');
  if (resolved !== ':memory:') {
    fs.mkdirSync(path.dirname(resolved), { recursive: true });
  }
  const db = new DatabaseSync(resolved);
  db.exec('PRAGMA foreign_keys = ON;');
  migrateDatabase(db);
  return db;
}

export function migrateDatabase(db: DatabaseSync): void {
  const row = db.prepare('PRAGMA user_version').get() as { user_version: number };
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion < 1) {
    createV1Schema(db);
    db.exec('PRAGMA user_version = 1;');
  }
  if (currentVersion < 2) {
    upgradeV1ToV2(db);
    db.exec('PRAGMA user_version = 2;');
  }
  if (currentVersion < 3) {
    upgradeV2ToV3(db);
    db.exec('PRAGMA user_version = 3;');
  }
  if (currentVersion < 4) {
    upgradeV3ToV4(db);
    db.exec('PRAGMA user_version = 4;');
  }
  if (currentVersion < 5) {
    upgradeV4ToV5(db);
    db.exec('PRAGMA user_version = 5;');
  }
}

function createV1Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS colleges(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL DEFAULT 'COL01',
      address TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS departments(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      hod_name TEXT,
      UNIQUE(college_id, code)
    );

    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL CHECK(role IN ('student','faculty','admin')),
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER REFERENCES departments(id),
      mobile TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      ref_id INTEGER
    );

    CREATE TABLE IF NOT EXISTS students(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      register_number TEXT NOT NULL,
      name TEXT NOT NULL,
      mobile TEXT,
      semester INTEGER NOT NULL,
      academic_year TEXT NOT NULL,
      advisor_id INTEGER,
      user_id INTEGER REFERENCES users(id),
      UNIQUE(college_id, register_number)
    );

    CREATE TABLE IF NOT EXISTS faculty(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      staff_id TEXT NOT NULL,
      name TEXT NOT NULL,
      mobile TEXT NOT NULL,
      is_advisor INTEGER NOT NULL DEFAULT 0,
      user_id INTEGER REFERENCES users(id),
      UNIQUE(college_id, staff_id)
    );

    CREATE TABLE IF NOT EXISTS subjects(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      credits INTEGER NOT NULL DEFAULT 4,
      UNIQUE(college_id, department_id, code)
    );

    CREATE TABLE IF NOT EXISTS attendance(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      date TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('P','A','L','OD','HD')),
      marked_by INTEGER NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(student_id, date)
    );

    CREATE TABLE IF NOT EXISTS fees(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
      academic_year TEXT NOT NULL,
      total INTEGER NOT NULL CHECK(total >= 0),
      due_date TEXT,
      updated_by INTEGER
    );

    CREATE TABLE IF NOT EXISTS fee_payments(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      amount INTEGER NOT NULL CHECK(amount > 0),
      paid_on TEXT NOT NULL,
      note TEXT,
      recorded_by INTEGER
    );

    CREATE TABLE IF NOT EXISTS arrears(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','cleared')),
      updated_by INTEGER,
      UNIQUE(student_id, subject_id)
    );

    CREATE TABLE IF NOT EXISTS marks(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      assessment TEXT NOT NULL,
      marks INTEGER NOT NULL,
      max_marks INTEGER NOT NULL,
      grade TEXT,
      updated_by INTEGER,
      UNIQUE(student_id, subject_id, assessment)
    );

    CREATE TABLE IF NOT EXISTS exams(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      exam_type TEXT NOT NULL,
      date TEXT NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      session TEXT NOT NULL,
      room TEXT DEFAULT 'Main Block'
    );

    CREATE TABLE IF NOT EXISTS announcements(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER REFERENCES departments(id),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      published_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS leave_requests(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
      reviewed_by INTEGER,
      review_note TEXT
    );

    CREATE TABLE IF NOT EXISTS audit_logs(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      actor_user_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id INTEGER,
      detail TEXT,
      ts TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_students_scope ON students(college_id, department_id);
    CREATE INDEX IF NOT EXISTS idx_attendance_student ON attendance(student_id, date);
  `);
}

function upgradeV1ToV2(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS class_sections(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      name TEXT NOT NULL,
      advisor_faculty_id INTEGER REFERENCES faculty(id),
      UNIQUE(college_id, department_id, semester, name)
    );

    ALTER TABLE students ADD COLUMN section_id INTEGER REFERENCES class_sections(id);
    ALTER TABLE students ADD COLUMN email TEXT;
    ALTER TABLE students ADD COLUMN photo_initials TEXT;
    ALTER TABLE faculty ADD COLUMN assigned_section_id INTEGER REFERENCES class_sections(id);

    CREATE TABLE IF NOT EXISTS academic_years(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      label TEXT NOT NULL,
      is_current INTEGER NOT NULL DEFAULT 0,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      UNIQUE(college_id, label)
    );

    CREATE TABLE IF NOT EXISTS semesters(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
      number INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','completed','upcoming')),
      UNIQUE(college_id, academic_year_id, number)
    );

    CREATE TABLE IF NOT EXISTS timetables(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      section_id INTEGER REFERENCES class_sections(id),
      day_of_week TEXT NOT NULL,
      period_number INTEGER NOT NULL,
      time_slot TEXT NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      faculty_id INTEGER REFERENCES faculty(id),
      room TEXT,
      UNIQUE(college_id, department_id, semester, section_id, day_of_week, period_number)
    );

    CREATE TABLE IF NOT EXISTS assignments(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      due_date TEXT NOT NULL,
      attachment_name TEXT,
      created_by INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS materials(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      subject_id INTEGER NOT NULL REFERENCES subjects(id),
      title TEXT NOT NULL,
      file_type TEXT NOT NULL CHECK(file_type IN ('PDF','Notes','PPT','Link')),
      file_name TEXT NOT NULL,
      content_summary TEXT,
      uploaded_by INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS certificates(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      issued_on TEXT NOT NULL,
      reference_code TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'issued' CHECK(status IN ('requested','issued')),
      issued_by INTEGER
    );

    CREATE TABLE IF NOT EXISTS extra_information(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER REFERENCES departments(id),
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      updated_by INTEGER,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS calendar_events(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER REFERENCES departments(id),
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK(event_type IN ('Holiday','Exam','Academic','Event')),
      description TEXT
    );

    CREATE TABLE IF NOT EXISTS templates(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      template_key TEXT NOT NULL,
      title TEXT NOT NULL,
      selected_fields TEXT NOT NULL,
      updated_by INTEGER,
      updated_at TEXT NOT NULL,
      UNIQUE(college_id, template_key)
    );

    CREATE TABLE IF NOT EXISTS faculty_permissions(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      faculty_id INTEGER NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
      module_key TEXT NOT NULL,
      allowed INTEGER NOT NULL DEFAULT 1,
      updated_by INTEGER,
      UNIQUE(faculty_id, module_key)
    );

    CREATE TABLE IF NOT EXISTS notifications(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER REFERENCES departments(id),
      student_id INTEGER REFERENCES students(id),
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      channel TEXT NOT NULL DEFAULT 'in_app',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS college_settings(
      college_id INTEGER PRIMARY KEY REFERENCES colleges(id) ON DELETE CASCADE,
      leave_counts_as_present INTEGER NOT NULL DEFAULT 0,
      od_counts_as_present INTEGER NOT NULL DEFAULT 1,
      half_day_weight REAL NOT NULL DEFAULT 0.5,
      current_academic_year TEXT NOT NULL DEFAULT '2025-26'
    );

    CREATE TABLE IF NOT EXISTS otp_challenges(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      mobile TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK(purpose IN ('register','reset_password','mfa_login')),
      otp_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      verified INTEGER NOT NULL DEFAULT 0
    );
  `);
}

function upgradeV2ToV3(db: DatabaseSync): void {
  db.exec(`
    ALTER TABLE users ADD COLUMN mfa_enabled INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN biometric_enabled INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE users ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN locked_until INTEGER;
    ALTER TABLE users ADD COLUMN privacy_hide_contact INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE users ADD COLUMN security_alerts_enabled INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE users ADD COLUMN admin_code TEXT;

    ALTER TABLE college_settings ADD COLUMN allow_student_registration INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE college_settings ADD COLUMN session_timeout_minutes INTEGER NOT NULL DEFAULT 720;
    ALTER TABLE college_settings ADD COLUMN max_login_attempts INTEGER NOT NULL DEFAULT 5;
    ALTER TABLE college_settings ADD COLUMN lockout_minutes INTEGER NOT NULL DEFAULT 15;
    ALTER TABLE college_settings ADD COLUMN require_student_otp INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE college_settings ADD COLUMN require_faculty_device_check INTEGER NOT NULL DEFAULT 0;
    ALTER TABLE college_settings ADD COLUMN last_backup_at TEXT;

    CREATE TABLE IF NOT EXISTS courses(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      degree TEXT NOT NULL DEFAULT 'B.Sc',
      duration_years INTEGER NOT NULL DEFAULT 3,
      UNIQUE(college_id, code)
    );

    CREATE TABLE IF NOT EXISTS device_sessions(
      session_id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('student','faculty','admin')),
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      device_type TEXT NOT NULL,
      app_version TEXT NOT NULL DEFAULT '2.0.0',
      is_trusted INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','revoked','expired')),
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      last_active_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS trusted_devices(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      device_id TEXT NOT NULL,
      device_name TEXT NOT NULL,
      device_type TEXT NOT NULL,
      verified_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'trusted' CHECK(status IN ('trusted','revoked')),
      UNIQUE(user_id, device_id)
    );

    CREATE TABLE IF NOT EXISTS login_attempts(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      identifier TEXT NOT NULL,
      role TEXT NOT NULL,
      failed_count INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER,
      last_attempt_at INTEGER NOT NULL,
      UNIQUE(identifier, role)
    );

    CREATE TABLE IF NOT EXISTS login_history(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      identifier TEXT NOT NULL,
      role TEXT NOT NULL,
      login_date TEXT NOT NULL,
      login_time TEXT NOT NULL,
      device_type TEXT NOT NULL,
      device_name TEXT NOT NULL,
      app_version TEXT NOT NULL DEFAULT '2.0.0',
      auth_result TEXT NOT NULL,
      session_id TEXT,
      security_event TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS security_events(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      role TEXT,
      event_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info' CHECK(severity IN ('info','warning','critical')),
      description TEXT NOT NULL,
      device_type TEXT,
      resolved INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS mfa_challenges(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      device_id TEXT NOT NULL,
      otp_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      consumed INTEGER NOT NULL DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_device_sessions_user ON device_sessions(user_id, status);
    CREATE INDEX IF NOT EXISTS idx_login_history_user ON login_history(user_id, id DESC);
    CREATE INDEX IF NOT EXISTS idx_security_events_college ON security_events(college_id, id DESC);

    UPDATE users
    SET mfa_enabled = 1,
        admin_code = CASE WHEN college_id = 1 THEN 'ADMIN001' ELSE 'ADMIN00' || college_id END
    WHERE role = 'admin' AND admin_code IS NULL;

    INSERT OR IGNORE INTO courses(college_id, department_id, code, name, degree, duration_years)
    SELECT d.college_id, d.id, d.code || '101', d.name || ' Honours', 'B.Sc', 3
    FROM departments d;
  `);
}

function addColumnIfMissing(db: DatabaseSync, table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info("${table}")`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE "${table}" ADD COLUMN ${column} ${definition};`);
  }
}

function upgradeV3ToV4(db: DatabaseSync): void {
  addColumnIfMissing(db, 'materials', 'category', `TEXT NOT NULL DEFAULT 'Material'`);
  addColumnIfMissing(db, 'materials', 'unit_label', `TEXT NOT NULL DEFAULT 'General'`);
  addColumnIfMissing(db, 'announcements', 'target_section', `TEXT NOT NULL DEFAULT 'All'`);
  addColumnIfMissing(db, 'announcements', 'category', `TEXT NOT NULL DEFAULT 'General'`);
  addColumnIfMissing(db, 'notifications', 'target_role', `TEXT NOT NULL DEFAULT 'all'`);
  addColumnIfMissing(db, 'notifications', 'notif_type', `TEXT NOT NULL DEFAULT 'general'`);

  db.exec(`
    CREATE TABLE IF NOT EXISTS assignment_submissions(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      file_data_url TEXT,
      submitted_at TEXT NOT NULL,
      marks INTEGER,
      max_marks INTEGER NOT NULL DEFAULT 25,
      status TEXT NOT NULL DEFAULT 'submitted' CHECK(status IN ('submitted','evaluated')),
      remarks TEXT,
      evaluated_by INTEGER,
      evaluated_at TEXT,
      UNIQUE(assignment_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS support_issues(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('student','faculty','admin')),
      user_name TEXT NOT NULL,
      category TEXT NOT NULL,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      contact_phone TEXT,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_review','resolved')),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_submissions_assignment ON assignment_submissions(assignment_id, student_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_role ON notifications(college_id, target_role, id DESC);
  `);

  // Idempotent backfill for already-seeded campus #1 DBs
  const hasDemoCollege = db.prepare(`SELECT id FROM colleges WHERE id = 1`).get();
  if (hasDemoCollege) {
    const now = new Date();
    const stamp = now.toISOString();
    const ymd = (d: Date) =>
      `${d.getFullYear().toString().padStart(4, '0')}-${(d.getMonth() + 1).toString().padStart(2, '0')}-${d
        .getDate()
        .toString()
        .padStart(2, '0')}`;

    db.exec(`
      UPDATE materials
      SET unit_label = 'Unit 1-3', category = 'Notes'
      WHERE college_id = 1 AND file_name = 'CS3501_Compiler_Notes.pdf' AND unit_label = 'General';
    `);

    const qpCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM materials WHERE college_id = 1 AND category = 'Question Paper'`).get() as {
        c: number;
      }
    ).c;
    if (qpCount === 0) {
      const cseDept = db.prepare(`SELECT id FROM departments WHERE college_id = 1 AND code = 'CSE'`).get() as
        | { id: number }
        | undefined;
      const sub3501 = db.prepare(`SELECT id FROM subjects WHERE college_id = 1 AND code = 'CS3501'`).get() as
        | { id: number }
        | undefined;
      const sub3551 = db.prepare(`SELECT id FROM subjects WHERE college_id = 1 AND code = 'CS3551'`).get() as
        | { id: number }
        | undefined;
      const facUser = db.prepare(`SELECT id FROM users WHERE college_id = 1 AND role = 'faculty' LIMIT 1`).get() as
        | { id: number }
        | undefined;

      if (cseDept && sub3501 && facUser) {
        db.prepare(
          `INSERT INTO materials(college_id, department_id, semester, subject_id, title, file_type, file_name, content_summary, category, unit_label, uploaded_by, created_at)
           VALUES(1, ?, 5, ?, 'CS3501 Nov/Dec 2024 Question Paper', 'PDF', 'CS3501_NovDec2024_QP.pdf', 'Previous university end-semester examination question paper with Part A & B.', 'Question Paper', 'Previous Year QP', ?, ?)`
        ).run(cseDept.id, sub3501.id, facUser.id, stamp);
      }
      if (cseDept && sub3551 && facUser) {
        db.prepare(
          `INSERT INTO materials(college_id, department_id, semester, subject_id, title, file_type, file_name, content_summary, category, unit_label, uploaded_by, created_at)
           VALUES(1, ?, 5, ?, 'CS3551 April/May 2024 Question Paper', 'PDF', 'CS3551_AprMay2024_QP.pdf', 'Model & University previous year question paper covering consensus & replication.', 'Question Paper', 'Previous Year QP', ?, ?)`
        ).run(cseDept.id, sub3551.id, facUser.id, stamp);
      }
    }

    const int2Count = (
      db
        .prepare(
          `SELECT COUNT(*) AS c FROM marks m JOIN students st ON st.id = m.student_id WHERE st.college_id = 1 AND m.assessment = 'Internal 2'`
        )
        .get() as { c: number }
    ).c;
    if (int2Count === 0) {
      const stuRows = db.prepare(`SELECT id FROM students WHERE college_id = 1 AND department_id = 1`).all() as Array<{
        id: number;
      }>;
      const subRows = db
        .prepare(`SELECT id, code FROM subjects WHERE college_id = 1 AND department_id = 1 AND semester = 5`)
        .all() as Array<{ id: number; code: string }>;
      const facUser = db.prepare(`SELECT id FROM users WHERE college_id = 1 AND role = 'faculty' LIMIT 1`).get() as
        | { id: number }
        | undefined;
      stuRows.forEach((st, idx) => {
        subRows.forEach((sb) => {
          const m = 40 + ((idx * 3 + sb.code.length) % 9);
          const grade = m >= 45 ? 'O' : 'A+';
          db.prepare(
            `INSERT OR IGNORE INTO marks(student_id, subject_id, assessment, marks, max_marks, grade, updated_by) VALUES(?, ?, 'Internal 2', ?, 50, ?, ?)`
          ).run(st.id, sb.id, m, grade, facUser?.id ?? 1);
        });
      });
    }

    const holidayCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM calendar_events WHERE college_id = 1 AND event_type = 'Holiday'`).get() as {
        c: number;
      }
    ).c;
    if (holidayCount === 0) {
      db.prepare(
        `INSERT INTO calendar_events(college_id, department_id, title, event_date, event_type, description)
         VALUES(1, NULL, 'Campus Founder Day Holiday', ?, 'Holiday', 'College declared holiday. Academic classes resume next working day.')`
      ).run(ymd(new Date(now.getTime() + 10 * 86400000)));
      db.prepare(
        `INSERT INTO calendar_events(college_id, department_id, title, event_date, event_type, description)
         VALUES(1, NULL, 'Last Working Day - Odd Semester', ?, 'Academic', 'Final instructional working day and attendance freeze.')`
      ).run(ymd(new Date(now.getTime() + 34 * 86400000)));
    }

    const feeNotifCount = (
      db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE college_id = 1 AND notif_type = 'fee_reminder'`).get() as {
        c: number;
      }
    ).c;
    if (feeNotifCount === 0) {
      const stu1 = db.prepare(`SELECT id, department_id FROM students WHERE college_id = 1 AND register_number = '21CS001'`).get() as
        | { id: number; department_id: number }
        | undefined;
      if (stu1) {
        db.prepare(
          `INSERT INTO notifications(college_id, department_id, student_id, title, body, channel, target_role, notif_type, created_at)
           VALUES(1, ?, ?, 'Fees Due Reminder', 'Term tuition fee balance is due within 30 days. Check Fees Details for status.', 'fcm_push', 'student', 'fee_reminder', ?)`
        ).run(stu1.department_id, stu1.id, stamp);
      }
    }
  }
}

function upgradeV4ToV5(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS hostel_profiles(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'Hostel' CHECK(category IN ('Hostel','Day Scholar')),
      hostel_name TEXT NOT NULL DEFAULT '',
      block_name TEXT NOT NULL DEFAULT '',
      room_number TEXT NOT NULL DEFAULT '',
      bus_route TEXT NOT NULL DEFAULT '',
      boarding_point TEXT NOT NULL DEFAULT '',
      guardian_phone TEXT NOT NULL DEFAULT '',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS hostel_leaves(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      leave_type TEXT NOT NULL DEFAULT 'Weekend Outpass' CHECK(leave_type IN ('Weekend Outpass','Medical Leave','Home Visit','Emergency')),
      from_date TEXT NOT NULL,
      to_date TEXT NOT NULL,
      reason TEXT NOT NULL,
      destination TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
      reviewed_by_name TEXT,
      review_note TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS digital_id_cards(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      student_id INTEGER NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
      year_label TEXT NOT NULL DEFAULT 'III Year',
      section_name TEXT NOT NULL DEFAULT 'A',
      blood_group TEXT NOT NULL DEFAULT 'O+',
      photo_data_url TEXT NOT NULL DEFAULT '',
      qr_token TEXT NOT NULL,
      verified_count INTEGER NOT NULL DEFAULT 0,
      last_verified_at TEXT,
      issued_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alumni_profiles(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL DEFAULT '',
      graduation_year INTEGER NOT NULL,
      department_name TEXT NOT NULL,
      company TEXT NOT NULL DEFAULT '',
      designation TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      bio TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(college_id, email)
    );

    CREATE TABLE IF NOT EXISTS alumni_events(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      event_date TEXT NOT NULL,
      event_time TEXT NOT NULL,
      venue TEXT NOT NULL,
      batch_focus TEXT NOT NULL DEFAULT 'All Batches',
      description TEXT NOT NULL,
      created_by_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alumni_event_registrations(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      event_id INTEGER NOT NULL REFERENCES alumni_events(id) ON DELETE CASCADE,
      attendee_name TEXT NOT NULL,
      attendee_email TEXT NOT NULL,
      graduation_year INTEGER NOT NULL,
      department_name TEXT NOT NULL,
      guests INTEGER NOT NULL DEFAULT 0,
      registered_at TEXT NOT NULL,
      UNIQUE(event_id, attendee_email)
    );

    CREATE TABLE IF NOT EXISTS alumni_announcements(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      author_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS alumni_gallery(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      year_label TEXT NOT NULL,
      caption TEXT NOT NULL,
      palette_key TEXT NOT NULL DEFAULT 'navy',
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS smart_timetable_slots(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
      department_id INTEGER REFERENCES departments(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL DEFAULT 5,
      section_name TEXT NOT NULL DEFAULT 'A',
      day_of_week TEXT NOT NULL CHECK(day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday')),
      period_number INTEGER NOT NULL CHECK(period_number BETWEEN 1 AND 8),
      time_slot TEXT NOT NULL,
      subject_code TEXT NOT NULL,
      subject_name TEXT NOT NULL,
      faculty_name TEXT NOT NULL,
      room_name TEXT NOT NULL,
      room_type TEXT NOT NULL DEFAULT 'Classroom' CHECK(room_type IN ('Classroom','Laboratory')),
      updated_by TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(college_id, semester, section_name, day_of_week, period_number)
    );

    CREATE INDEX IF NOT EXISTS idx_hostel_college ON hostel_profiles(college_id, category);
    CREATE INDEX IF NOT EXISTS idx_hostel_leaves_college ON hostel_leaves(college_id, status);
    CREATE INDEX IF NOT EXISTS idx_smart_tt_college ON smart_timetable_slots(college_id, day_of_week, period_number);
  `);

  const hasDemoCollege = db.prepare(`SELECT id, code FROM colleges WHERE id = 1`).get() as
    | { id: number; code: string }
    | undefined;
  if (!hasDemoCollege) return;

  const stamp = new Date().toISOString();
  const futureDate = (days: number) => {
    const d = new Date(Date.now() + days * 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  const students = db
    .prepare(
      `SELECT st.id, st.register_number, st.name, st.semester, st.academic_year, st.mobile
       FROM students st
       WHERE st.college_id = 1
       ORDER BY st.id`
    )
    .all() as Array<{
    id: number;
    register_number: string;
    name: string;
    semester: number;
    academic_year: string;
    mobile: string | null;
  }>;

  const busRoutes = [
    { route: 'Route 04 · Anna Nagar Express', stop: 'Thirumangalam Signal' },
    { route: 'Route 11 · Tambaram Shuttle', stop: 'Chromepet Bus Stop' },
    { route: 'Route 18 · Velachery Ring', stop: 'Vijayanagar Terminus' },
  ];

  students.forEach((st, idx) => {
    const isDayScholar = idx % 2 === 1;
    const hostelName = isDayScholar ? '' : idx % 4 === 0 ? 'Kaveri Men/Women Hostel' : 'Bharathi Scholars Hostel';
    const blockName = isDayScholar ? '' : idx % 4 === 0 ? 'Block A' : 'Block B';
    const roomNo = isDayScholar ? '' : `${201 + idx}`;
    const bus = busRoutes[idx % busRoutes.length];

    db.prepare(
      `INSERT OR IGNORE INTO hostel_profiles(college_id, student_id, category, hostel_name, block_name, room_number, bus_route, boarding_point, guardian_phone, updated_at)
       VALUES(1, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      st.id,
      isDayScholar ? 'Day Scholar' : 'Hostel',
      hostelName,
      blockName,
      roomNo,
      isDayScholar ? bus.route : '',
      isDayScholar ? bus.stop : '',
      st.mobile ?? '9876543210',
      stamp
    );

    const collegeCode = (hasDemoCollege.code || 'SB01').toUpperCase();
    const cleanReg = st.register_number.toUpperCase();
    const cleanYear = (st.academic_year || '2025-26').replace(/[^0-9-]/g, '');
    let hash = 0x811c9dc5;
    const rawKey = `CHATBYET::${collegeCode}::${cleanReg}::${cleanYear}`;
    for (let i = 0; i < rawKey.length; i++) {
      hash ^= rawKey.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    const sig = (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
    const qrToken = `CHATBYET-ID|${collegeCode}|${cleanReg}|${cleanYear}|${sig}`;
    const yearLabel = st.semester >= 7 ? 'IV Year' : st.semester >= 5 ? 'III Year' : st.semester >= 3 ? 'II Year' : 'I Year';

    db.prepare(
      `INSERT OR IGNORE INTO digital_id_cards(college_id, student_id, year_label, section_name, blood_group, photo_data_url, qr_token, verified_count, issued_at)
       VALUES(1, ?, ?, 'A', ?, '', ?, 1, ?)`
    ).run(st.id, yearLabel, ['O+', 'A+', 'B+', 'AB+'][idx % 4], qrToken, stamp);
  });

  const leaveCount = (db.prepare(`SELECT COUNT(*) AS c FROM hostel_leaves WHERE college_id = 1`).get() as { c: number }).c;
  if (leaveCount === 0 && students.length > 0) {
    db.prepare(
      `INSERT INTO hostel_leaves(college_id, student_id, leave_type, from_date, to_date, reason, destination, status, reviewed_by_name, review_note, created_at)
       VALUES(1, ?, 'Weekend Outpass', ?, ?, 'Family milestone function at hometown', 'Coimbatore', 'pending', NULL, NULL, ?)`
    ).run(students[0].id, futureDate(2), futureDate(4), stamp);

    if (students.length > 2) {
      db.prepare(
        `INSERT INTO hostel_leaves(college_id, student_id, leave_type, from_date, to_date, reason, destination, status, reviewed_by_name, review_note, created_at)
         VALUES(1, ?, 'Home Visit', ?, ?, 'Sister graduation ceremony', 'Madurai', 'approved', 'Chief Warden · Dr. R. Meenakshi', 'Outpass approved with parent confirmation.', ?)`
      ).run(students[2].id, futureDate(6), futureDate(8), stamp);
    }
  }

  const alumniCount = (db.prepare(`SELECT COUNT(*) AS c FROM alumni_profiles WHERE college_id = 1`).get() as { c: number }).c;
  if (alumniCount === 0) {
    db.prepare(
      `INSERT INTO alumni_profiles(college_id, full_name, email, phone, graduation_year, department_name, company, designation, city, bio, password_hash, salt, created_at)
       VALUES
       (1, 'Aravind Sundaram', 'aravind.2019@alumni.chatbyet.edu', '9840123456', 2019, 'Computer Science', 'Zoho Corp', 'Senior Systems Architect', 'Chennai', 'Mentoring final year CSE students on distributed systems & cloud deployments.', 'demo', 'demo', ?),
       (1, 'Nandhini Venkatesh', 'nandhini.2021@alumni.chatbyet.edu', '9840654321', 2021, 'Computer Science', 'Freshworks', 'Lead Product Engineer', 'Bengaluru', 'Speaker for Annual Tech Alumni Homecoming and campus placement mock panels.', 'demo', 'demo', ?),
       (1, 'Vikramaditya Rao', 'vikram.2018@alumni.chatbyet.edu', '9840998877', 2018, 'Mathematics', 'Infosys AI Labs', 'Principal Data Scientist', 'Hyderabad', 'Leading applied mathematics & ML fellowships for graduating seniors.', 'demo', 'demo', ?)`
    ).run(stamp, stamp, stamp);
  }

  const eventCount = (db.prepare(`SELECT COUNT(*) AS c FROM alumni_events WHERE college_id = 1`).get() as { c: number }).c;
  if (eventCount === 0) {
    const e1 = Number(
      db.prepare(
        `INSERT INTO alumni_events(college_id, title, event_date, event_time, venue, batch_focus, description, created_by_name, created_at)
         VALUES(1, 'CHATBYET Silver & Golden Alumni Homecoming', ?, '10:00 AM', 'Main Auditorium & Innovation Courtyard', '2015 – 2024 Batches', 'Keynote panels, department lab tours, networking lunch, and Digital ID alumni pass issuance.', 'Principal · Dr. R. Meenakshi', ?)`
      ).run(futureDate(18), stamp).lastInsertRowid
    );
    db.prepare(
      `INSERT INTO alumni_events(college_id, title, event_date, event_time, venue, batch_focus, description, created_by_name, created_at)
       VALUES(1, 'Industry Mentorship & Startup Pitch Roundtable', ?, '02:30 PM', 'CSE Seminar Hall 2', 'CSE & IT Alumni', 'Interactive startup pitch clinic and placement portfolio review with senior alumni mentors.', 'HOD · Prof. A. Lakshmi', ?)`
    ).run(futureDate(27), stamp);

    db.prepare(
      `INSERT OR IGNORE INTO alumni_event_registrations(event_id, attendee_name, attendee_email, graduation_year, department_name, guests, registered_at)
       VALUES(?, 'Aravind Sundaram', 'aravind.2019@alumni.chatbyet.edu', 2019, 'Computer Science', 1, ?)`
    ).run(e1, stamp);
  }

  const annCount = (db.prepare(`SELECT COUNT(*) AS c FROM alumni_announcements WHERE college_id = 1`).get() as { c: number }).c;
  if (annCount === 0) {
    db.prepare(
      `INSERT INTO alumni_announcements(college_id, title, body, author_name, created_at)
       VALUES
       (1, 'Annual Alumni Homecoming Registration Open', 'All 2015–2024 graduates can RSVP in the Alumni Meet module to receive a verified QR Digital Reunion Pass.', 'Alumni Relations Cell', ?),
       (1, 'Call for Alumni Mentors — Odd Semester', 'Share internship openings or 1:1 mock interviews with III & IV Year students through the alumni directory.', 'Placement & Alumni Office', ?)`
    ).run(stamp, stamp);
  }

  const galleryCount = (db.prepare(`SELECT COUNT(*) AS c FROM alumni_gallery WHERE college_id = 1`).get() as { c: number }).c;
  if (galleryCount === 0) {
    db.prepare(
      `INSERT INTO alumni_gallery(college_id, title, year_label, caption, palette_key, uploaded_by, created_at)
       VALUES
       (1, 'Convocation Lawn Reunion', 'Batch 2019', 'Graduates reuniting outside the Central Academic Block after the morning keynote.', 'navy', 'Aravind Sundaram', ?),
       (1, 'Hackathon Jury Showcase', 'Batch 2021', 'Alumni founders judging the 24-hour Smart Campus Innovation Sprint.', 'teal', 'Nandhini Venkatesh', ?),
       (1, 'Golden Jubilee Cultural Gala', 'Batch 2018', 'Evening felicitation and cultural showcase at the Main Auditorium.', 'indigo', 'Vikramaditya Rao', ?)`
    ).run(stamp, stamp, stamp);
  }

  const ttCount = (db.prepare(`SELECT COUNT(*) AS c FROM smart_timetable_slots WHERE college_id = 1`).get() as { c: number }).c;
  if (ttCount === 0) {
    const deptRow = db.prepare(`SELECT id FROM departments WHERE college_id = 1 LIMIT 1`).get() as { id: number } | undefined;
    const deptId = deptRow?.id ?? null;
    const slots: Array<[string, number, string, string, string, string, string, 'Classroom' | 'Laboratory']> = [
      ['Monday', 1, '09:00 - 09:50', 'CS3501', 'Compiler Design', 'Prof. A. Lakshmi', 'LH-201', 'Classroom'],
      ['Monday', 2, '10:00 - 10:50', 'CS3551', 'Distributed Computing', 'Dr. R. Meenakshi', 'LH-201', 'Classroom'],
      ['Monday', 3, '11:05 - 11:55', 'CS3591', 'Computer Networks', 'Prof. M. Arun', 'LH-204', 'Classroom'],
      ['Monday', 4, '01:30 - 03:10', 'CS3511', 'Compiler & Networks Lab', 'Prof. A. Lakshmi', 'Systems Lab 1', 'Laboratory'],
      ['Tuesday', 1, '09:00 - 09:50', 'CS3592', 'Cloud Computing Architecture', 'Dr. S. Karthikeyan', 'LH-202', 'Classroom'],
      ['Tuesday', 2, '10:00 - 10:50', 'CS3501', 'Compiler Design', 'Prof. A. Lakshmi', 'LH-202', 'Classroom'],
      ['Tuesday', 3, '11:05 - 11:55', 'MA3501', 'Discrete Mathematics', 'Dr. S. Karthikeyan', 'LH-105', 'Classroom'],
      ['Wednesday', 1, '09:00 - 09:50', 'CS3551', 'Distributed Computing', 'Dr. R. Meenakshi', 'LH-201', 'Classroom'],
      ['Wednesday', 2, '10:00 - 11:40', 'CS3593', 'Cloud & Distributed Systems Lab', 'Dr. S. Karthikeyan', 'Cloud Computing Lab', 'Laboratory'],
      ['Thursday', 1, '09:00 - 09:50', 'CS3591', 'Computer Networks', 'Prof. M. Arun', 'LH-204', 'Classroom'],
      ['Thursday', 2, '10:00 - 10:50', 'CS3501', 'Compiler Design', 'Prof. A. Lakshmi', 'LH-201', 'Classroom'],
      ['Thursday', 3, '01:30 - 02:20', 'CS3592', 'Cloud Computing Architecture', 'Dr. S. Karthikeyan', 'LH-202', 'Classroom'],
      ['Friday', 1, '09:00 - 09:50', 'CS3551', 'Distributed Computing', 'Dr. R. Meenakshi', 'LH-201', 'Classroom'],
      ['Friday', 2, '10:00 - 10:50', 'CS3591', 'Computer Networks', 'Prof. M. Arun', 'LH-204', 'Classroom'],
      ['Friday', 3, '11:05 - 12:45', 'CS3599', 'Full-Stack Project Studio', 'Prof. A. Lakshmi', 'Innovation Lab', 'Laboratory'],
      ['Saturday', 1, '09:30 - 10:20', 'CS3590', 'Placement & Competitive Coding', 'Prof. A. Lakshmi', 'Seminar Hall A', 'Classroom'],
      ['Saturday', 2, '10:30 - 12:10', 'CS3594', 'Open Source & Mobile Dev Lab', 'Dr. S. Karthikeyan', 'AI & Mobile Lab', 'Laboratory'],
    ];

    const stmt = db.prepare(
      `INSERT OR IGNORE INTO smart_timetable_slots(
         college_id, department_id, semester, section_name, day_of_week, period_number,
         time_slot, subject_code, subject_name, faculty_name, room_name, room_type, updated_by, updated_at
       ) VALUES(1, ?, 5, 'A', ?, ?, ?, ?, ?, ?, ?, ?, 'HOD · Computer Science', ?)`
    );
    for (const row of slots) {
      stmt.run(deptId, row[0], row[1], row[2], row[3], row[4], row[5], row[6], row[7], stamp);
    }
  }
}


