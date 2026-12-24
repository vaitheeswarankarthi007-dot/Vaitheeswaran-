import 'package:flutter_test/flutter_test.dart';
import 'package:sqflite/sqflite.dart';
import 'package:smart_byte/data/database.dart';
import 'package:smart_byte/data/repository.dart';
import 'package:smart_byte/data/security.dart';
import 'package:smart_byte/data/sqlite_repo.dart';

Future<void> _seedAccessTestFixture(Database db) async {
  final now = DateTime.now().toIso8601String();
  final colId = await db.insert('colleges', {'name': 'Test College', 'status': 'active', 'created_at': now});
  await db.insert('college_settings', {'college_id': colId});

  final cse = await db.insert('departments', {
    'college_id': colId,
    'name': 'Computer Science',
    'code': 'CSE',
    'hod_name': 'Dr. R. Meenakshi',
  });
  final math = await db.insert('departments', {
    'college_id': colId,
    'name': 'Mathematics',
    'code': 'MATH',
    'hod_name': 'Dr. S. Karthikeyan',
  });

  Future<int> insertUser(String role, int? dept, String mobile, String name, String pw, int? ref) {
    final salt = newSalt();
    return db.insert('users', {
      'role': role,
      'college_id': colId,
      'department_id': dept,
      'mobile': mobile,
      'display_name': name,
      'password_hash': hashPassword(salt, pw),
      'salt': salt,
      'status': 'active',
      'ref_id': ref,
    });
  }

  await insertUser('admin', null, '9000000000', 'Test Admin', 'admin123', null);

  final f1 = await db.insert('faculty', {
    'college_id': colId,
    'department_id': cse,
    'staff_id': 'F001',
    'name': 'Prof. A. Lakshmi',
    'mobile': '9000000001',
    'is_advisor': 1,
  });
  final fu = await insertUser('faculty', cse, '9000000001', 'Prof. A. Lakshmi', 'faculty123', f1);
  await db.update('faculty', {'user_id': fu}, where: 'id = ?', whereArgs: [f1]);

  for (final mod in kAllFacultyModules) {
    await db.insert('faculty_permissions', {'college_id': colId, 'faculty_id': f1, 'module_key': mod, 'allowed': 1});
  }

  final s1 = await db.insert('students', {
    'college_id': colId,
    'department_id': cse,
    'register_number': '21CS001',
    'name': 'Priya Raman',
    'mobile': '9111111101',
    'semester': 5,
    'academic_year': '2025-26',
    'advisor_id': f1,
  });
  await db.insert('students', {
    'college_id': colId,
    'department_id': cse,
    'register_number': '21CS002',
    'name': 'Karthik Kumar',
    'mobile': '9111111102',
    'semester': 5,
    'academic_year': '2025-26',
    'advisor_id': f1,
  });
  await db.insert('students', {
    'college_id': colId,
    'department_id': math,
    'register_number': '21MA001',
    'name': 'Ravi Chandran',
    'mobile': '9222222201',
    'semester': 5,
    'academic_year': '2025-26',
  });

  final su = await insertUser('student', cse, '9111111101', 'Priya Raman', 'student123', s1);
  await db.update('students', {'user_id': su}, where: 'id = ?', whereArgs: [s1]);
}

void main() {
  setUp(() async {
    await AppDb.openInMemoryForTest();
    Repo.i = SqliteRepo();
  });

  test('startup starts clean with zero pre-filled campus data', () async {
    final db = await AppDb.instance;
    expect(await db.query('colleges'), isEmpty);
    expect(await db.query('departments'), isEmpty);
    expect(await db.query('students'), isEmpty);
    expect(await db.query('users'), isEmpty);
  });

  test('staff dynamic setup and student 3-field verification work end-to-end', () async {
    final staff = await Repo.i.signInStaffWithEmail(
      'staff@example.com',
      'Pass1234',
      createAccount: true,
      name: 'Dr. Meena',
      staffId: 'STF101',
    );
    expect(staff, isNotNull);
    expect(staff!.setupComplete, isFalse);

    final ready = await Repo.i.saveStaffSetup(
      staff,
      name: 'Dr. Meena',
      staffId: 'STF101',
      collegeName: 'Dynamic Engineering College',
      department: 'Computer Science',
      hodName: 'Dr. Prakash',
      advisorName: 'Prof. Kavitha',
    );
    expect(ready.setupComplete, isTrue);

    await Repo.i.addStudent(
      ready,
      name: 'Arun Kumar',
      regNo: '24CS101',
      semester: '3',
      academicYear: '2025-26',
      mobile: '9876543210',
    );

    // Wrong HOD or Advisor is rejected
    await expectLater(
      Repo.i.verifyStudentThreeFields(
        ready,
        registerNumber: '24CS101',
        advisorName: 'Wrong Advisor',
        department: 'Computer Science',
        hodName: 'Dr. Prakash',
      ),
      throwsA(isA<StudentVerificationException>()),
    );

    // Exact 3-field match grants scoped student session
    final verified = await Repo.i.verifyStudentThreeFields(
      ready,
      registerNumber: '24CS101',
      advisorName: 'prof. kavitha',
      department: 'computer science',
      hodName: 'dr. prakash',
    );
    expect(verified.role, 'student');
    expect(verified.studentDocId, '24CS101');
  });

  test('student directory exposes names only and blocks cross-student access', () async {
    final db = await AppDb.instance;
    await _seedAccessTestFixture(db);

    final stu = await Repo.i.login('9111111101', 'student123', 'student');
    expect(stu, isNotNull);

    final profile = await Repo.i.myProfile(stu!);
    final mates = profile['classmates'] as List;
    expect(mates, contains('Karthik Kumar'));
    expect(mates.every((m) => m is String), isTrue);

    final other = (await db.query('students', where: 'register_number = ?', whereArgs: ['21CS002'])).first['id'] as int;
    await expectLater(Repo.i.feesFor(stu, other), throwsA(isA<AccessDenied>()));
    await expectLater(Repo.i.students(stu), throwsA(isA<AccessDenied>()));
  });

  test('faculty cannot view or modify students in another department or college', () async {
    final db = await AppDb.instance;
    await _seedAccessTestFixture(db);

    final fac = await Repo.i.login('9000000001', 'faculty123', 'faculty');
    expect(fac, isNotNull);

    final cseStudents = await Repo.i.students(fac!);
    expect(cseStudents.every((r) => r['dept_code'] == 'CSE'), isTrue);

    final mathStudentId =
        (await db.query('students', where: 'register_number = ?', whereArgs: ['21MA001'])).first['id'] as int;
    await expectLater(Repo.i.feesFor(fac, mathStudentId), throwsA(isA<AccessDenied>()));
    await expectLater(Repo.i.addMark(fac, mathStudentId, 'MA3301', 'Internal 1', '40', '50'), throwsA(isA<AccessDenied>()));
  });

  test('admin module permissions block revoked faculty modules in data layer', () async {
    final db = await AppDb.instance;
    await _seedAccessTestFixture(db);

    final admin = await Repo.i.login('9000000000', 'admin123', 'admin');
    final fac = await Repo.i.login('9000000001', 'faculty123', 'faculty');
    expect(admin, isNotNull);
    expect(fac, isNotNull);

    await Repo.i.setFacultyPermissions(admin!, fac!.refId!, ['students', 'attendance']);
    final stId = (await db.query('students', where: 'register_number = ?', whereArgs: ['21CS001'])).first['id'] as int;

    await expectLater(Repo.i.setFees(fac, stId, '90000', ''), throwsA(isA<AccessDenied>()));
  });

  test('import validation detects errors & duplicates and requires explicit confirmation', () async {
    final db = await AppDb.instance;
    await _seedAccessTestFixture(db);

    final fac = await Repo.i.login('9000000001', 'faculty123', 'faculty');
    expect(fac, isNotNull);

    final rows = <Map<String, String>>[
      {'register_number': '21CS001', 'name': 'Priya Raman', 'semester': '5', 'academic_year': '2025-26', 'mobile': '9111111101'},
      {'register_number': '21CS088', 'name': 'Nithya Raj', 'semester': '5', 'academic_year': '2025-26', 'mobile': '9111111188'},
      {'register_number': '', 'name': 'Bad Row', 'semester': '99', 'academic_year': '2025-26', 'mobile': '123'},
    ];

    final preview = await Repo.i.previewStudentImport(fac!, rows);
    expect(preview.totalRows, 3);
    expect(preview.validNewCount, 1);
    expect(preview.duplicateCount, 1);
    expect(preview.errorCount, 1);

    await expectLater(
      Repo.i.commitStudentImport(fac, rawRows: rows, mode: ImportDuplicateMode.skipDuplicates, confirmed: false),
      throwsStateError,
    );

    final committed = await Repo.i.commitStudentImport(
      fac,
      rawRows: rows,
      mode: ImportDuplicateMode.skipDuplicates,
      confirmed: true,
    );
    expect(committed.inserted, 1);
    expect(committed.skipped, 2);
  });

  test('configurable attendance policy computes percentages accurately', () {
    final recs = <Rec>[
      {'date': '2026-01-01', 'status': 'P'},
      {'date': '2026-01-02', 'status': 'A'},
      {'date': '2026-01-03', 'status': 'L'},
      {'date': '2026-01-04', 'status': 'OD'},
      {'date': '2026-01-05', 'status': 'HD'},
    ];

    final strictStats = computeAttendanceStats(
      recs,
      const AttendancePolicy(leaveCountsAsPresent: false, odCountsAsPresent: true, halfDayWeight: 0.5),
    );
    expect(strictStats['pct'], 50.0);

    final lenientStats = computeAttendanceStats(
      recs,
      const AttendancePolicy(leaveCountsAsPresent: true, odCountsAsPresent: true, halfDayWeight: 0.5),
    );
    expect(lenientStats['pct'], 70.0);
  });

  test('leave box notifies staff, auto-marks attendance L on approval, and search enforces RBAC', () async {
    final db = await AppDb.instance;
    await _seedAccessTestFixture(db);

    final stu = await Repo.i.login('9111111101', 'student123', 'student');
    final fac = await Repo.i.login('9000000001', 'faculty123', 'faculty');
    expect(stu, isNotNull);
    expect(fac, isNotNull);

    // Student submits leave -> appears in Staff Leave Box & notifies faculty only
    final err = await Repo.i.applyLeave(stu!, '2026-04-10', '2026-04-11', 'Medical Leave');
    expect(err, isNull);

    final staffLeaves = await Repo.i.leaveRequestsForStaff(fac!);
    expect(staffLeaves.length, 1);
    expect(staffLeaves.first['status'], 'pending');

    final stuNotifsBefore = await Repo.i.myNotifications(stu);
    expect(stuNotifsBefore.any((n) => '${n['notif_type']}' == 'leave_request'), isFalse);

    // Faculty approves leave -> marks L attendance for both days & notifies student
    final reviewErr = await Repo.i.reviewLeave(fac, staffLeaves.first['id'] as int, 'approved');
    expect(reviewErr, isNull);

    final att = await Repo.i.myAttendance(stu);
    expect(att['leave'], 2);

    final stuNotifsAfter = await Repo.i.myNotifications(stu);
    expect(stuNotifsAfter.any((n) => '${n['notif_type']}' == 'leave_status'), isTrue);

    // Global search enforces RBAC: student never sees classmate records; faculty sees matching students
    final stuSearch = await Repo.i.globalSearch(stu, 'Karthik');
    expect((stuSearch['students'] as List), isEmpty);

    final facSearch = await Repo.i.globalSearch(fac, 'Karthik');
    expect((facSearch['students'] as List).length, 1);

    // Support ticket creation works
    final supErr = await Repo.i.createSupportIssue(stu, 'App Bug', 'Test ticket', 'Sample description');
    expect(supErr, isNull);
    final tickets = await Repo.i.mySupportIssues(stu);
    expect(tickets.length, 1);
  });
}
