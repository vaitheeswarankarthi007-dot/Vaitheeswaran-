import 'dart:io';
import 'package:path/path.dart' as p;
import 'package:sqflite/sqflite.dart';
import 'package:sqflite_common_ffi/sqflite_ffi.dart';
import 'seed.dart';

class AppDb {
  static Database? _db;

  static Future<Database> get instance async => _db ??= await _open();

  static void setTestDatabase(Database db) {
    _db = db;
  }

  static Future<Database> openInMemoryForTest() async {
    sqfliteFfiInit();
    final db = await databaseFactoryFfi.openDatabase(
      inMemoryDatabasePath,
      options: OpenDatabaseOptions(
        version: 3,
        onConfigure: (db) => db.execute('PRAGMA foreign_keys = ON'),
        onCreate: (db, version) async {
          await _createV1Schema(db);
          if (version >= 2) {
            await _upgradeV1ToV2(db);
          }
          if (version >= 3) {
            await _upgradeV2ToV3(db);
          }
          await seedDemoData(db);
        },
      ),
    );
    _db = db;
    return db;
  }

  static Future<Database> _open() async {
    if (Platform.isWindows || Platform.isLinux || Platform.isMacOS) {
      sqfliteFfiInit();
      databaseFactory = databaseFactoryFfi;
    }
    final path = p.join(await databaseFactory.getDatabasesPath(), 'college_mgmt.db');
    return databaseFactory.openDatabase(
      path,
      options: OpenDatabaseOptions(
        version: 3,
        onConfigure: (db) => db.execute('PRAGMA foreign_keys = ON'),
        onCreate: (db, version) async {
          await _createV1Schema(db);
          if (version >= 2) {
            await _upgradeV1ToV2(db);
          }
          if (version >= 3) {
            await _upgradeV2ToV3(db);
          }
          await seedDemoData(db);
        },
        onUpgrade: (db, oldVersion, newVersion) async {
          if (oldVersion < 2 && newVersion >= 2) {
            await _upgradeV1ToV2(db);
          }
          if (oldVersion < 3 && newVersion >= 3) {
            await _upgradeV2ToV3(db);
          }
        },
      ),
    );
  }

  static Future<void> _createV1Schema(Database db) async {
    const statements = <String>[
      '''CREATE TABLE colleges(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        created_at TEXT NOT NULL)''',
      '''CREATE TABLE departments(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id),
        name TEXT NOT NULL,
        code TEXT NOT NULL,
        hod_name TEXT,
        UNIQUE(college_id, code))''',
      '''CREATE TABLE users(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        role TEXT NOT NULL CHECK(role IN ('student','faculty','admin')),
        college_id INTEGER NOT NULL REFERENCES colleges(id),
        department_id INTEGER REFERENCES departments(id),
        mobile TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        salt TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        ref_id INTEGER)''',
      '''CREATE TABLE students(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id),
        department_id INTEGER NOT NULL REFERENCES departments(id),
        register_number TEXT NOT NULL,
        name TEXT NOT NULL,
        mobile TEXT,
        semester INTEGER NOT NULL,
        academic_year TEXT NOT NULL,
        advisor_id INTEGER,
        user_id INTEGER REFERENCES users(id),
        UNIQUE(college_id, register_number))''',
      '''CREATE TABLE faculty(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id),
        department_id INTEGER NOT NULL REFERENCES departments(id),
        staff_id TEXT NOT NULL,
        name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        is_advisor INTEGER NOT NULL DEFAULT 0,
        user_id INTEGER REFERENCES users(id),
        UNIQUE(college_id, staff_id))''',
      '''CREATE TABLE subjects(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id),
        department_id INTEGER NOT NULL REFERENCES departments(id),
        semester INTEGER NOT NULL,
        code TEXT NOT NULL,
        name TEXT NOT NULL,
        UNIQUE(college_id, department_id, code))''',
      '''CREATE TABLE attendance(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        status TEXT NOT NULL CHECK(status IN ('P','A','L','OD','HD')),
        marked_by INTEGER NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(student_id, date))''',
      '''CREATE TABLE fees(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL UNIQUE REFERENCES students(id) ON DELETE CASCADE,
        academic_year TEXT NOT NULL,
        total INTEGER NOT NULL CHECK(total >= 0),
        due_date TEXT,
        updated_by INTEGER)''',
      '''CREATE TABLE fee_payments(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        amount INTEGER NOT NULL CHECK(amount > 0),
        paid_on TEXT NOT NULL,
        note TEXT,
        recorded_by INTEGER)''',
      '''CREATE TABLE arrears(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        subject_id INTEGER NOT NULL REFERENCES subjects(id),
        status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','cleared')),
        updated_by INTEGER,
        UNIQUE(student_id, subject_id))''',
      '''CREATE TABLE marks(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        subject_id INTEGER NOT NULL REFERENCES subjects(id),
        assessment TEXT NOT NULL,
        marks INTEGER NOT NULL,
        max_marks INTEGER NOT NULL,
        updated_by INTEGER,
        UNIQUE(student_id, subject_id, assessment))''',
      '''CREATE TABLE exams(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id),
        department_id INTEGER NOT NULL REFERENCES departments(id),
        semester INTEGER NOT NULL,
        exam_type TEXT NOT NULL,
        date TEXT NOT NULL,
        subject_id INTEGER NOT NULL REFERENCES subjects(id),
        session TEXT NOT NULL)''',
      '''CREATE TABLE announcements(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id),
        department_id INTEGER REFERENCES departments(id),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        published_by TEXT NOT NULL,
        created_at TEXT NOT NULL)''',
      '''CREATE TABLE leave_requests(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        from_date TEXT NOT NULL,
        to_date TEXT NOT NULL,
        reason TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        reviewed_by INTEGER)''',
      '''CREATE TABLE audit_logs(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        actor_user_id INTEGER NOT NULL,
        action TEXT NOT NULL,
        target_type TEXT,
        target_id INTEGER,
        detail TEXT,
        ts TEXT NOT NULL)''',
      'CREATE INDEX idx_students_scope ON students(college_id, department_id)',
      'CREATE INDEX idx_attendance_student ON attendance(student_id, date)',
    ];
    for (final s in statements) {
      await db.execute(s);
    }
  }

  static Future<void> _upgradeV1ToV2(Database db) async {
    const migrations = <String>[
      '''CREATE TABLE IF NOT EXISTS class_sections(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
        semester INTEGER NOT NULL,
        name TEXT NOT NULL,
        advisor_faculty_id INTEGER REFERENCES faculty(id),
        UNIQUE(college_id, department_id, semester, name))''',
      'ALTER TABLE students ADD COLUMN section_id INTEGER REFERENCES class_sections(id)',
      'ALTER TABLE students ADD COLUMN photo_path TEXT',
      'ALTER TABLE faculty ADD COLUMN assigned_section_id INTEGER REFERENCES class_sections(id)',
      'ALTER TABLE audit_logs ADD COLUMN college_id INTEGER',
      '''CREATE TABLE IF NOT EXISTS timetables(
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
        UNIQUE(college_id, department_id, semester, section_id, day_of_week, period_number))''',
      '''CREATE TABLE IF NOT EXISTS assignments(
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
        created_at TEXT NOT NULL)''',
      '''CREATE TABLE IF NOT EXISTS materials(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        department_id INTEGER NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
        semester INTEGER NOT NULL,
        subject_id INTEGER NOT NULL REFERENCES subjects(id),
        title TEXT NOT NULL,
        file_type TEXT NOT NULL,
        file_name TEXT NOT NULL,
        summary TEXT,
        uploaded_by INTEGER NOT NULL,
        created_at TEXT NOT NULL)''',
      '''CREATE TABLE IF NOT EXISTS certificates(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        issued_on TEXT NOT NULL,
        reference_code TEXT NOT NULL,
        issued_by INTEGER)''',
      '''CREATE TABLE IF NOT EXISTS extra_information(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        department_id INTEGER REFERENCES departments(id),
        category TEXT NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        updated_by INTEGER,
        updated_at TEXT NOT NULL)''',
      '''CREATE TABLE IF NOT EXISTS calendar_events(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        department_id INTEGER REFERENCES departments(id),
        title TEXT NOT NULL,
        event_date TEXT NOT NULL,
        event_type TEXT NOT NULL,
        description TEXT)''',
      '''CREATE TABLE IF NOT EXISTS templates(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        template_key TEXT NOT NULL,
        title TEXT NOT NULL,
        selected_fields TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(college_id, template_key))''',
      '''CREATE TABLE IF NOT EXISTS faculty_permissions(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        faculty_id INTEGER NOT NULL REFERENCES faculty(id) ON DELETE CASCADE,
        module_key TEXT NOT NULL,
        allowed INTEGER NOT NULL DEFAULT 1,
        UNIQUE(faculty_id, module_key))''',
      '''CREATE TABLE IF NOT EXISTS notifications(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        department_id INTEGER REFERENCES departments(id),
        student_id INTEGER REFERENCES students(id),
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        is_read INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL)''',
      '''CREATE TABLE IF NOT EXISTS college_settings(
        college_id INTEGER PRIMARY KEY REFERENCES colleges(id) ON DELETE CASCADE,
        leave_counts_as_present INTEGER NOT NULL DEFAULT 0,
        od_counts_as_present INTEGER NOT NULL DEFAULT 1,
        half_day_weight REAL NOT NULL DEFAULT 0.5,
        current_academic_year TEXT NOT NULL DEFAULT '')''',
      '''CREATE TABLE IF NOT EXISTS academic_years(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        label TEXT NOT NULL,
        is_current INTEGER NOT NULL DEFAULT 0,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        UNIQUE(college_id, label))''',
      '''CREATE TABLE IF NOT EXISTS semesters(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        college_id INTEGER NOT NULL REFERENCES colleges(id) ON DELETE CASCADE,
        academic_year_id INTEGER NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
        number INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        UNIQUE(college_id, academic_year_id, number))''',
    ];
    for (final s in migrations) {
      await db.execute(s);
    }
  }

  static Future<void> _upgradeV2ToV3(Database db) async {
    const alters = <String>[
      "ALTER TABLE exams ADD COLUMN room TEXT DEFAULT 'Hall A'",
      "ALTER TABLE materials ADD COLUMN category TEXT NOT NULL DEFAULT 'Material'",
      "ALTER TABLE materials ADD COLUMN unit_label TEXT DEFAULT 'General'",
      "ALTER TABLE announcements ADD COLUMN category TEXT NOT NULL DEFAULT 'Academic'",
      "ALTER TABLE announcements ADD COLUMN target_section TEXT DEFAULT 'All'",
      "ALTER TABLE notifications ADD COLUMN target_role TEXT DEFAULT 'student'",
      "ALTER TABLE notifications ADD COLUMN notif_type TEXT DEFAULT 'general'",
    ];
    for (final sql in alters) {
      try {
        await db.execute(sql);
      } catch (_) {
        // Ignore if column already exists on upgraded databases.
      }
    }
    const tables = <String>[
      '''CREATE TABLE IF NOT EXISTS assignment_submissions(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        assignment_id INTEGER NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
        student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
        file_name TEXT NOT NULL,
        submission_text TEXT,
        submitted_at TEXT NOT NULL,
        marks INTEGER,
        max_marks INTEGER DEFAULT 25,
        status TEXT NOT NULL DEFAULT 'submitted',
        remarks TEXT,
        evaluated_at TEXT,
        UNIQUE(assignment_id, student_id))''',
      '''CREATE TABLE IF NOT EXISTS support_issues(
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        role TEXT NOT NULL,
        category TEXT NOT NULL,
        subject TEXT NOT NULL,
        description TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL)''',
    ];
    for (final s in tables) {
      await db.execute(s);
    }
  }
}
