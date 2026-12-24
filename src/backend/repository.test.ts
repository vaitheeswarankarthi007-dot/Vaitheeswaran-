import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from './database';
import { seedDatabaseIfEmpty } from './seed';
import {
  AccessDenied,
  CollegeRepository,
  computeAttendanceStats,
  ValidationError,
} from './repository';
import { verifyPassword } from './security';

function setupRepo() {
  const db = openDatabase(':memory:');
  seedDatabaseIfEmpty(db);
  return { db, repo: new CollegeRepository(db) };
}

test('passwords are never stored in plain text and verify via salted scrypt', () => {
  const { db, repo } = setupRepo();
  const row = db.prepare(`SELECT password_hash, salt FROM users WHERE mobile = '9111111101'`).get() as {
    password_hash: string;
    salt: string;
  };
  assert.notEqual(row.password_hash, 'student123');
  assert.ok(row.password_hash.length >= 64);
  assert.ok(verifyPassword(row.salt, 'student123', row.password_hash));

  const session = repo.login('9111111101', 'student123', 'student');
  assert.ok(session);
  assert.equal(session.role, 'student');
  assert.equal(repo.login('9111111101', 'wrongpass', 'student'), null);

  const regSession = repo.login('21cs001', 'student123', 'student');
  assert.ok(regSession);
  assert.equal(regSession.userId, session.userId);

  const staffSession = repo.login('f001', 'faculty123', 'faculty');
  assert.ok(staffSession);
  assert.equal(staffSession.role, 'faculty');
});

test('student A can never read student B private data or call staff endpoints', () => {
  const { db, repo } = setupRepo();
  const studentA = repo.login('9111111101', 'student123', 'student')!;
  const studentB = db.prepare(`SELECT id FROM students WHERE register_number = '21CS003'`).get() as { id: number };

  assert.throws(() => repo.feesFor(studentA, studentB.id), AccessDenied);
  assert.throws(() => repo.marksFor(studentA, studentB.id), AccessDenied);
  assert.throws(() => repo.studentAttendanceFor(studentA, studentB.id), AccessDenied);
  assert.throws(() => repo.students(studentA), AccessDenied);

  // Student profile directory exposes NAMES ONLY (strings, no mobile/register_number)
  const profile = repo.myProfile(studentA);
  assert.ok(Array.isArray(profile.classmates));
  assert.ok(profile.classmates.length >= 4);
  assert.equal(typeof profile.classmates[0], 'string');
  assert.ok(!profile.classmates.some((c) => c.includes('9111111')));
});

test('faculty can only read and edit students in their own department and college', () => {
  const { db, repo } = setupRepo();
  const cseFaculty = repo.login('9000000001', 'faculty123', 'faculty')!;
  const mathStudent = db.prepare(`SELECT id FROM students WHERE register_number = '21MA001'`).get() as { id: number };
  const otherCollegeStudent = db.prepare(`SELECT id FROM students WHERE register_number = '22MT001'`).get() as {
    id: number;
  };

  assert.throws(() => repo.feesFor(cseFaculty, mathStudent.id), AccessDenied);
  assert.throws(() => repo.addMark(cseFaculty, mathStudent.id, 'MA3501', 'Internal 1', 40, 50), AccessDenied);
  assert.throws(() => repo.saveAttendance(cseFaculty, '2026-01-05', { [mathStudent.id]: 'P' }), AccessDenied);
  assert.throws(() => repo.feesFor(cseFaculty, otherCollegeStudent.id), AccessDenied);

  const visibleStudents = repo.students(cseFaculty) as Array<{ register_number: string }>;
  assert.ok(visibleStudents.every((s) => s.register_number.startsWith('21CS')));
});

test('admin manages only their own college and module permissions enforce least privilege', () => {
  const { db, repo } = setupRepo();
  const admin1 = repo.login('9000000000', 'admin123', 'admin')!;
  const admin2 = repo.login('9888888888', 'admin123', 'admin')!;
  const cseFaculty = repo.login('9000000001', 'faculty123', 'faculty')!;
  const cseStudent = db.prepare(`SELECT id FROM students WHERE register_number = '21CS001'`).get() as { id: number };
  const c2Dept = db.prepare(`SELECT id FROM departments WHERE college_id = ?`).get(admin2.collegeId) as { id: number };

  // Admin 2 cannot access College 1 student or College 1 department
  assert.throws(() => repo.feesFor(admin2, cseStudent.id), AccessDenied);
  assert.throws(() => repo.setHod(admin1, c2Dept.id, 'Intruder'), AccessDenied);

  // Admin 1 revokes 'fees' module from faculty F001
  const f1Id = cseFaculty.refId!;
  repo.setFacultyPermissions(admin1, f1Id, ['students', 'attendance', 'templates']);
  assert.throws(() => repo.setFees(cseFaculty, cseStudent.id, 90000, '2026-06-01'), AccessDenied);

  // Restore permission and verify audit log captures both
  repo.setFacultyPermissions(admin1, f1Id, ['students', 'attendance', 'fees', 'templates']);
  repo.setFees(cseFaculty, cseStudent.id, 90000, '2026-06-01');
  const logs = repo.auditLog(admin1) as Array<{ action: string }>;
  assert.ok(logs.some((l) => l.action === 'faculty.permissions'));
  assert.ok(logs.some((l) => l.action === 'fees.set'));
});

test('bulk import validates rows, detects duplicates, requires confirmation, and never overwrites silently', () => {
  const { db, repo } = setupRepo();
  const cseFaculty = repo.login('9000000001', 'faculty123', 'faculty')!;

  const upload = [
    { register_number: '21CS099', name: 'Nila Baskaran', semester: '5', academic_year: '2025-26', mobile: '9111111199' },
    { register_number: '21CS001', name: 'Overwritten Name', semester: '5', academic_year: '2025-26', mobile: '9111111101' },
    { register_number: '', name: 'Bad Row', semester: '99', academic_year: '2025-26', mobile: '123' },
  ];

  const preview = repo.previewStudentImport(cseFaculty, upload);
  assert.equal(preview.validNewCount, 1);
  assert.equal(preview.duplicateCount, 1);
  assert.equal(preview.errorCount, 1);

  // Without explicit confirmation, commit must fail
  assert.throws(
    () =>
      repo.commitStudentImport(cseFaculty, {
        rawRows: upload,
        duplicateMode: 'skip_duplicates',
        confirmed: false,
      }),
    ValidationError
  );

  // With skip_duplicates + confirmation, inserts 21CS099 and leaves 21CS001 untouched
  const res = repo.commitStudentImport(cseFaculty, {
    rawRows: upload,
    duplicateMode: 'skip_duplicates',
    confirmed: true,
  });
  assert.equal(res.inserted, 1);
  assert.equal(res.updated, 0);
  assert.equal(res.skipped, 2);

  const st1 = db.prepare(`SELECT name FROM students WHERE register_number = '21CS001'`).get() as { name: string };
  assert.equal(st1.name, 'Priya Raman');
});

test('attendance percentage respects configurable college policy (Leave / OD / Half-day)', () => {
  const records = [
    { date: '2026-01-01', status: 'P' },
    { date: '2026-01-02', status: 'L' },
    { date: '2026-01-03', status: 'OD' },
    { date: '2026-01-04', status: 'HD' },
  ];

  // Strict policy: Leave=0, OD=0, Half-Day=0.5 => (1 + 0.5)/4 = 37.5%
  const strict = computeAttendanceStats(records, {
    leaveCountsAsPresent: false,
    odCountsAsPresent: false,
    halfDayWeight: 0.5,
  });
  assert.equal(strict.pct, 37.5);

  // Flexible policy: Leave=1, OD=1, Half-Day=0.5 => (1 + 1 + 1 + 0.5)/4 = 87.5%
  const flexible = computeAttendanceStats(records, {
    leaveCountsAsPresent: true,
    odCountsAsPresent: true,
    halfDayWeight: 0.5,
  });
  assert.equal(flexible.pct, 87.5);
});

test('pre-provisioned student registration and OTP forgot-password flow work end-to-end', () => {
  const { repo } = setupRepo();
  // Karthik Kumar (21CS002) is pre-provisioned in CSE, unregistered
  const otp = repo.requestOtp('9111111102', 'register');
  assert.ok(otp.demoOtp);

  // Wrong register number or name must fail even with valid OTP
  assert.throws(
    () =>
      repo.registerStudent({
        name: 'Wrong Person',
        regNo: '21CS002',
        collegeId: 1,
        departmentId: 1,
        mobile: '9111111102',
        password: 'password123',
        otpChallengeId: otp.challengeId,
        otpCode: otp.demoOtp!,
      }),
    ValidationError
  );

  // Correct details succeed
  repo.registerStudent({
    name: 'Karthik Kumar',
    regNo: '21CS002',
    collegeId: 1,
    departmentId: 1,
    mobile: '9111111102',
    password: 'password123',
    otpChallengeId: otp.challengeId,
    otpCode: otp.demoOtp!,
  });

  const loggedIn = repo.login('9111111102', 'password123', 'student');
  assert.ok(loggedIn);
  assert.equal(loggedIn.name, 'Karthik Kumar');

  // Forgot password reset via OTP
  const resetOtp = repo.requestOtp('9111111102', 'reset_password');
  repo.resetPasswordWithOtp({
    mobile: '9111111102',
    newPassword: 'newpassword99',
    otpChallengeId: resetOtp.challengeId,
    otpCode: resetOtp.demoOtp!,
  });
  assert.equal(repo.login('9111111102', 'password123', 'student'), null);
  assert.ok(repo.login('9111111102', 'newpassword99', 'student'));

  // Student can also log in by Register Number and load studentHome welcome data
  const byReg = repo.login('21cs002', 'newpassword99', 'student');
  assert.ok(byReg);
  const stHome = repo.studentHome(byReg);
  assert.equal(stHome.college, 'Demo Arts & Science College');
  assert.equal(stHome.department, 'Computer Science');
  assert.equal(stHome.advisor, 'Prof. A. Lakshmi');
  assert.equal(stHome.hod, 'Dr. R. Meenakshi');

  // Pre-provisioned faculty F002 registers with OTP and enters facultyHome via Staff ID
  const facOtp = repo.requestOtp('9000000002', 'register');
  repo.registerFaculty({
    name: 'Prof. M. Arun',
    staffId: 'F002',
    collegeId: 1,
    departmentId: 2,
    mobile: '9000000002',
    password: 'faculty2pass',
    otpChallengeId: facOtp.challengeId,
    otpCode: facOtp.demoOtp!,
  });
  const facSession = repo.login('f002', 'faculty2pass', 'faculty');
  assert.ok(facSession);
  const fHome = repo.facultyHome(facSession);
  assert.equal(fHome.department, 'Mathematics');
  assert.equal(fHome.hod, 'Dr. S. Karthikeyan');
});

test('admin login enforces mandatory MFA + OTP verification, lockouts, and remote session revocation', () => {
  const { db, repo } = setupRepo();

  // Admin login via Admin ID triggers mandatory MFA challenge
  const step1 = repo.beginLogin({
    identifier: 'ADMIN001',
    password: 'admin123',
    role: 'admin',
    device: { deviceId: 'dev-admin-1', deviceName: 'Admin Mac', deviceType: 'Web' },
  });
  assert.equal(step1.status, 'mfa_required');
  assert.ok(step1.demoOtp);

  // Wrong OTP is rejected cleanly
  const badOtp = repo.completeMfaLogin({
    challengeId: step1.challengeId,
    otpCode: '000000',
    device: { deviceId: 'dev-admin-1', deviceName: 'Admin Mac', deviceType: 'Web' },
  });
  assert.equal(badOtp.status, 'error');
  assert.equal(badOtp.errorCode, 'OTP Incorrect');

  // Correct OTP authenticates and issues active device session
  const step2 = repo.completeMfaLogin({
    challengeId: step1.challengeId,
    otpCode: step1.demoOtp!,
    device: { deviceId: 'dev-admin-1', deviceName: 'Admin Mac', deviceType: 'Web', rememberDevice: true },
  });
  assert.equal(step2.status, 'authenticated');
  assert.ok(step2.session.sessionId);

  // Verify session is active
  assert.ok(repo.verifyActiveSession(step2.session));

  // Remote logout-all invalidates session & increments token_version
  repo.logoutAllDevices(step2.session);
  assert.equal(repo.verifyActiveSession(step2.session), null);

  // 5 consecutive wrong password attempts lock student account
  for (let i = 0; i < 4; i++) {
    const attempt = repo.beginLogin({ identifier: '21CS001', password: 'wrong', role: 'student' });
    assert.equal(attempt.status, 'error');
    assert.equal(attempt.errorCode, 'Incorrect Password');
  }
  const locked = repo.beginLogin({ identifier: '21CS001', password: 'wrong', role: 'student' });
  assert.equal(locked.status, 'error');
  assert.equal(locked.errorCode, 'Account Locked');

  // Even correct password is blocked while locked
  const blockedCorrect = repo.beginLogin({ identifier: '21CS001', password: 'student123', role: 'student' });
  assert.equal(blockedCorrect.status, 'error');
  assert.equal(blockedCorrect.errorCode, 'Account Locked');

  // Admin can unlock and add courses/subjects + export backup snapshot
  const adminSess = repo.login('ADMIN001', 'admin123', 'admin')!;
  const stuUser = db.prepare(`SELECT id FROM users WHERE mobile = '9111111101'`).get() as { id: number };
  repo.updateUserAccountStatus(adminSess, stuUser.id, 'active');
  const afterUnlock = repo.beginLogin({ identifier: '21CS001', password: 'student123', role: 'student' });
  assert.equal(afterUnlock.status, 'authenticated');

  repo.addCourse(adminSess, { departmentId: 1, code: 'MCA01', name: 'Master of Computer Applications', degree: 'MCA', durationYears: 2 });
  repo.addSubject(adminSess, { departmentId: 1, semester: 5, code: 'CS3599', name: 'Zero Trust Security', credits: 4 });
  const backup = repo.exportBackupSnapshot(adminSess);
  assert.ok(backup.courses.some((c: any) => c.code === 'MCA01'));
  assert.ok(backup.subjects.some((s: any) => s.code === 'CS3599'));
});

test('monthly attendance stats, fee particulars, admin campus KPIs, and database/security info', () => {
  const { repo } = setupRepo();
  const stuSess = repo.login('9111111101', 'student123', 'student')!;
  const facSess = repo.login('9000000001', 'faculty123', 'faculty')!;
  const adminSess = repo.login('ADMIN001', 'admin123', 'admin')!;

  const att = repo.myAttendance(stuSess);
  assert.ok(Array.isArray(att.monthly));

  const fees = repo.myFees(stuSess);
  assert.ok(fees.particulars);
  assert.equal(
    fees.particulars.tuitionFee + fees.particulars.developmentFee + fees.particulars.otherFee,
    fees.particulars.totalAmount
  );

  const overview = repo.adminOverview(adminSess);
  assert.equal(typeof overview.avgAttendancePct, 'number');
  assert.equal(typeof overview.feesCollected, 'number');
  assert.equal(typeof overview.feesPending, 'number');

  // Non-admin callers must be blocked from database schema & security metrics
  assert.throws(() => repo.adminDatabaseAndSecurityInfo(stuSess), AccessDenied);
  assert.throws(() => repo.adminDatabaseAndSecurityInfo(facSess), AccessDenied);

  const dbInfo = repo.adminDatabaseAndSecurityInfo(adminSess);
  assert.ok(dbInfo.tableCount >= 35);
  assert.equal(dbInfo.schemaVersion, 5);
  assert.ok(dbInfo.tables.some((t) => t.name === 'students' && t.rowCount > 0));
  assert.ok(dbInfo.securityControls.length >= 4);
});

test('leave box alerts staff, isolates from other students, approves to attendance L, and notifies submitting student', () => {
  const { db, repo } = setupRepo();
  const stu1 = repo.login('21CS001', 'student123', 'student')!;
  const stu3 = repo.login('21CS003', 'student123', 'student')!;
  const fac = repo.login('F001', 'faculty123', 'faculty')!;

  const today = new Date().toISOString().slice(0, 10);
  const leaveId = repo.applyLeave(stu1, today, today, 'High fever rest');

  // Faculty sees the pending leave & staff alert notification
  const staffLeaves = repo.leaveRequestsForStaff(fac) as Array<any>;
  assert.ok(staffLeaves.some((l) => l.id === leaveId && l.status === 'pending' && l.reason === 'High fever rest'));
  const facNotifs = repo.myNotifications(fac) as Array<any>;
  assert.ok(facNotifs.some((n) => n.notif_type === 'leave_request' && n.body.includes('High fever rest')));

  // Other student (stu3) NEVER sees stu1's leave alert notification
  const stu3Notifs = repo.myNotifications(stu3) as Array<any>;
  assert.ok(!stu3Notifs.some((n) => n.notif_type === 'leave_request'));

  // Faculty approves leave -> marks attendance 'L' on that date & notifies stu1 only
  repo.reviewLeave(fac, leaveId, 'approved', 'Approved for recovery');
  const att = db.prepare(`SELECT status FROM attendance WHERE student_id = ? AND date = ?`).get(stu1.refId!, today) as
    | { status: string }
    | undefined;
  assert.equal(att?.status, 'L');

  const stu1Notifs = repo.myNotifications(stu1) as Array<any>;
  assert.ok(stu1Notifs.some((n) => n.notif_type === 'leave_status' && n.title.includes('Approved')));
  const stu3NotifsAfter = repo.myNotifications(stu3) as Array<any>;
  assert.ok(!stu3NotifsAfter.some((n) => n.notif_type === 'leave_status' && n.body.includes(today)));
});

test('global search enforces student privacy RBAC while faculty can lookup students', () => {
  const { repo } = setupRepo();
  const stu = repo.login('21CS001', 'student123', 'student')!;
  const fac = repo.login('F001', 'faculty123', 'faculty')!;

  // Student search finds Question Papers and Timetable but NEVER classmate profiles
  const stuSearchQp = repo.globalSearch(stu, 'NovDec2024');
  assert.ok(stuSearchQp.questionPapers.length >= 1);
  const stuSearchPeer = repo.globalSearch(stu, '21CS003');
  assert.equal(stuSearchPeer.students.length, 0);

  // Faculty search finds student 21CS003 cleanly
  const facSearchPeer = repo.globalSearch(fac, '21CS003');
  assert.equal(facSearchPeer.students.length, 1);
  assert.equal(facSearchPeer.students[0].name, 'Divya Lakshmi');
});

test('material edit/delete, assignment submit & evaluation, attendance report, fee reminders, and support issues work end-to-end', () => {
  const { repo } = setupRepo();
  const stu = repo.login('21CS001', 'student123', 'student')!;
  const fac = repo.login('F001', 'faculty123', 'faculty')!;

  // Material create -> edit -> delete
  repo.addMaterial(fac, {
    semester: 5,
    subjectCode: 'CS3501',
    title: 'Unit 4 Parsing Notes',
    fileType: 'PDF',
    fileName: 'CS3501_Unit4.pdf',
    summary: 'LR(1) and LALR parsers',
    category: 'Notes',
    unitLabel: 'Unit 4',
  });
  let mats = repo.materialsForStaff(fac) as Array<any>;
  const created = mats.find((m) => m.file_name === 'CS3501_Unit4.pdf');
  assert.ok(created);

  repo.updateMaterial(fac, created.id, {
    title: 'Unit 4-5 Parsing Notes',
    fileType: 'PDF',
    fileName: 'CS3501_Unit4_5.pdf',
    summary: 'Updated LR(1) & Code Gen',
    category: 'Notes',
    unitLabel: 'Unit 4-5',
  });
  mats = repo.materialsForStaff(fac) as Array<any>;
  assert.ok(mats.some((m) => m.id === created.id && m.title === 'Unit 4-5 Parsing Notes'));

  repo.deleteMaterial(fac, created.id);
  mats = repo.materialsForStaff(fac) as Array<any>;
  assert.ok(!mats.some((m) => m.id === created.id));

  // Student submits assignment -> Faculty evaluates -> Student sees marks & notification
  const myAsgs = repo.myAssignments(stu) as Array<any>;
  assert.ok(myAsgs.length >= 1);
  repo.submitAssignment(stu, myAsgs[0].id, '21CS001_Lexer_Final.pdf');
  const subs = repo.assignmentSubmissionsForStaff(fac, myAsgs[0].id) as Array<any>;
  const subRow = subs.find((r) => r.register_number === '21CS001');
  assert.ok(subRow);
  repo.evaluateAssignmentSubmission(fac, subRow.id, 23, 25, 'Clean DFA tables');

  const updatedAsgs = repo.myAssignments(stu) as Array<any>;
  const evaluated = updatedAsgs.find((a) => a.id === myAsgs[0].id);
  assert.equal(evaluated.submission_status, 'evaluated');
  assert.equal(evaluated.marks, 23);

  // Attendance report daily/weekly/monthly
  const report = repo.facultyAttendanceReport(fac, 'monthly');
  assert.equal(report.period, 'monthly');
  assert.ok(report.students.length >= 5);

  // Fee reminders & Help Support issue
  const rem = repo.triggerFeeReminders(fac);
  assert.ok(rem.notifiedCount >= 1);

  const issue = repo.createSupportIssue(stu, {
    category: 'Timetable & Marks',
    subject: 'Verify CS3501 Room',
    description: 'Room number update inquiry',
    contactPhone: '9111111101',
  });
  assert.ok(issue.id > 0);
  const myIssues = repo.listSupportIssues(stu) as Array<any>;
  assert.ok(myIssues.some((i) => i.id === issue.id && i.subject === 'Verify CS3501 Room'));
});

test('campusDirectory exposes college directory without PII and expanded extra_information seeds safely', () => {
  const { repo } = setupRepo();
  const stu = repo.login('21CS001', 'student123', 'student')!;
  const otherCollegeStu = repo.login('22MT001', 'student123', 'student');
  void otherCollegeStu;

  const dir = repo.campusDirectory(stu);
  assert.equal(dir.college.code, 'DASC');
  assert.ok(dir.departments.some((d) => d.code === 'CSE' && d.hodName === 'Dr. R. Meenakshi'));
  assert.ok(dir.courses.some((c) => c.code === 'BSCCS'));
  assert.ok(dir.facultyDirectory.some((f) => f.staffId === 'F001' && f.isAdvisor));
  assert.ok(dir.subjects.some((s) => s.code === 'CS3501'));
  // Ensure no mobile/password/salt leaks in facultyDirectory
  const serialized = JSON.stringify(dir.facultyDirectory);
  assert.ok(!serialized.includes('9000000001'));
  assert.ok(!serialized.includes('password'));

  const extra = repo.extraInfo(stu) as Array<{ title: string; category: string }>;
  assert.ok(extra.length >= 5);
  assert.ok(extra.some((e) => e.category === 'Transport & Hostel'));
  assert.ok(extra.some((e) => e.category === 'Placement & Career'));
});

test('upsertTimetableSlot handles NULL section_id without duplicate rows and validates semester/period', () => {
  const { db, repo } = setupRepo();
  const fac = repo.login('F001', 'faculty123', 'faculty')!;

  // Semester 7 has no class_sections row so section_id is NULL
  repo.upsertTimetableSlot(fac, {
    semester: 7,
    dayOfWeek: 'Friday',
    periodNumber: 2,
    timeSlot: '10:00 - 10:50',
    subjectCode: 'CS3501',
    room: 'Room 301',
  });
  repo.upsertTimetableSlot(fac, {
    semester: 7,
    dayOfWeek: 'Friday',
    periodNumber: 2,
    timeSlot: '10:15 - 11:05',
    subjectCode: 'CS3551',
    room: 'Lab 2',
  });

  const rows = db
    .prepare(
      `SELECT t.time_slot, t.room, sb.code AS subject_code
       FROM timetables t JOIN subjects sb ON sb.id = t.subject_id
       WHERE t.semester = 7 AND t.day_of_week = 'Friday' AND t.period_number = 2`
    )
    .all() as Array<{ time_slot: string; room: string; subject_code: string }>;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].subject_code, 'CS3551');
  assert.equal(rows[0].time_slot, '10:15 - 11:05');
  assert.equal(rows[0].room, 'Lab 2');

  assert.throws(
    () =>
      repo.upsertTimetableSlot(fac, {
        semester: 0,
        dayOfWeek: 'Monday',
        periodNumber: 1,
        timeSlot: '09:00 - 09:50',
        subjectCode: 'CS3501',
        room: 'Room 101',
      }),
    ValidationError
  );
  assert.throws(
    () =>
      repo.addExam(fac, {
        semester: 15,
        examType: 'Internal',
        date: '2026-04-01',
        subjectCode: 'CS3501',
        sessionSlot: 'FN',
        room: 'Hall A',
      }),
    ValidationError
  );
});

test('activating one locked student only clears login_attempts for that student', () => {
  const { db, repo } = setupRepo();

  for (let i = 0; i < 5; i++) {
    repo.beginLogin({ identifier: '21CS001', password: 'wrong', role: 'student' });
  }
  for (let i = 0; i < 3; i++) {
    repo.beginLogin({ identifier: '21CS003', password: 'wrong', role: 'student' });
  }

  const adminSess = repo.login('ADMIN001', 'admin123', 'admin')!;
  const stu1User = db.prepare(`SELECT id FROM users WHERE mobile = '9111111101'`).get() as { id: number };
  repo.updateUserAccountStatus(adminSess, stu1User.id, 'active');

  const stu1Attempts = db
    .prepare(`SELECT failed_count FROM login_attempts WHERE identifier = '21CS001' AND role = 'student'`)
    .get() as { failed_count: number } | undefined;
  const stu3Attempts = db
    .prepare(`SELECT failed_count FROM login_attempts WHERE identifier = '21CS003' AND role = 'student'`)
    .get() as { failed_count: number } | undefined;

  assert.equal(stu1Attempts, undefined);
  assert.equal(stu3Attempts?.failed_count, 3);
});

test('CHATBYET Hostel/Day Scholar profile, leave approval, Digital ID QR verification, Alumni Meet, and Smart Timetable work end-to-end', () => {
  const { db, repo } = setupRepo();
  const stu = repo.login('21CS001', 'student123', 'student')!;
  const fac = repo.login('F001', 'faculty123', 'faculty')!;

  // 1. Hostel / Day Scholar category management + leave request + faculty approval
  repo.saveChatbyetHostelProfile(stu, {
    category: 'Day Scholar',
    busRoute: 'Route 14 · Guindy Express',
    boardingPoint: 'Guindy Metro Gate',
    guardianPhone: '9876543210',
  });
  const hostelBefore = repo.chatbyetHostelData(stu);
  assert.equal(hostelBefore.profiles.length, 1);
  assert.equal((hostelBefore.profiles[0] as { category: string }).category, 'Day Scholar');

  repo.submitChatbyetHostelLeave(stu, {
    leaveType: 'Medical Leave',
    fromDate: '2026-06-10',
    toDate: '2026-06-12',
    reason: 'Dental checkup at hometown',
    destination: 'Salem',
  });
  const pendingLeaves = (repo.chatbyetHostelData(fac).leaves as Array<{ id: number; status: string; reason: string }>).filter(
    (l) => l.status === 'pending'
  );
  assert.ok(pendingLeaves.length >= 1);
  const newestLeave = pendingLeaves[0];
  repo.reviewChatbyetHostelLeave(fac, newestLeave.id, 'approved', 'Approved by warden desk');
  const reviewed = db.prepare(`SELECT status FROM hostel_leaves WHERE id = ?`).get(newestLeave.id) as { status: string };
  assert.equal(reviewed.status, 'approved');

  // 2. Digital ID Card upsert + live QR verification
  const idUpdate = repo.upsertChatbyetDigitalId(stu, {
    yearLabel: 'III Year',
    sectionName: 'B',
    bloodGroup: 'A+',
  });
  assert.ok(idUpdate.qrToken.startsWith('CHATBYET-ID|'));
  const verified = repo.verifyChatbyetDigitalId(fac, idUpdate.qrToken);
  assert.equal(verified.valid, true);
  assert.equal(verified.student?.registerNumber, '21CS001');

  const forged = repo.verifyChatbyetDigitalId(fac, 'CHATBYET-ID|SB01|21CS001|2025-26|BADSIG99');
  assert.equal(forged.valid, false);

  // 3. Alumni Meet registration, login, event creation, and RSVP
  const alumni = repo.registerChatbyetAlumni({
    collegeId: 1,
    fullName: 'Deepika Natarajan',
    email: 'deepika.2020@alumni.edu',
    graduationYear: 2020,
    departmentName: 'Computer Science',
    company: 'Atlassian',
    designation: 'Staff Engineer',
    city: 'Bengaluru',
    password: 'passalumni99',
  });
  assert.equal(alumni.email, 'deepika.2020@alumni.edu');
  const loggedInAlumni = repo.loginChatbyetAlumni({
    collegeId: 1,
    email: 'deepika.2020@alumni.edu',
    password: 'passalumni99',
  });
  assert.equal(loggedInAlumni.fullName, 'Deepika Natarajan');

  repo.createChatbyetAlumniEvent(fac, {
    title: 'Autumn Tech Symposium Alumni Meet',
    eventDate: '2026-09-12',
    eventTime: '11:00 AM',
    venue: 'Auditorium Block C',
    batchFocus: '2018-2023',
    description: 'Annual department alumni mixer and career panel.',
  });
  const alumniState = repo.chatbyetAlumniData(1);
  const createdEvent = (alumniState.events as Array<{ id: number; title: string }>).find(
    (e) => e.title === 'Autumn Tech Symposium Alumni Meet'
  );
  assert.ok(createdEvent);
  repo.rsvpChatbyetAlumniEvent(1, createdEvent!.id, {
    attendeeName: 'Deepika Natarajan',
    attendeeEmail: 'deepika.2020@alumni.edu',
    graduationYear: 2020,
    departmentName: 'Computer Science',
    guests: 1,
  });

  // 4. Smart Timetable Saturday slot creation + update notification
  repo.upsertChatbyetSmartTimetableSlot(fac, {
    semester: 5,
    sectionName: 'A',
    dayOfWeek: 'Saturday',
    periodNumber: 3,
    timeSlot: '01:15 - 02:45',
    subjectCode: 'CS3598',
    subjectName: 'Cloud Security Lab',
    facultyName: 'Prof. A. Lakshmi',
    roomName: 'Cyber Lab 3',
    roomType: 'Laboratory',
  });
  const tt = repo.chatbyetSmartTimetable(stu);
  assert.ok(
    (tt.slots as Array<{ dayOfWeek: string; periodNumber: number; roomType: string }>).some(
      (s) => s.dayOfWeek === 'Saturday' && s.periodNumber === 3 && s.roomType === 'Laboratory'
    )
  );
  assert.ok(tt.updates.length >= 1);
});




