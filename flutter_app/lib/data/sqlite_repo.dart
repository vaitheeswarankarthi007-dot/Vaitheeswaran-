import 'package:sqflite/sqflite.dart';
import 'database.dart';
import 'export_service.dart';
import 'firebase_config_ref.dart';
import 'repository.dart';
import 'security.dart';

Rec computeAttendanceStats(List<Rec> recs, AttendancePolicy policy) {
  final present = recs.where((r) => r['status'] == 'P').length;
  final absent = recs.where((r) => r['status'] == 'A').length;
  final leave = recs.where((r) => r['status'] == 'L').length;
  final od = recs.where((r) => r['status'] == 'OD').length;
  final halfDay = recs.where((r) => r['status'] == 'HD').length;
  final total = recs.length;
  final counted = present +
      (policy.leaveCountsAsPresent ? leave : 0) +
      (policy.odCountsAsPresent ? od : 0) +
      halfDay * policy.halfDayWeight;
  final today = ymd(DateTime.now());
  final todayRec = recs.where((r) => r['date'] == today).toList();
  return {
    'total': total,
    'present': present,
    'absent': absent,
    'leave': leave,
    'od': od,
    'halfDay': halfDay,
    'pct': total == 0 ? 0.0 : counted * 100.0 / total,
    'today': todayRec.isEmpty ? null : todayRec.first['status'],
    'recent': recs.take(30).toList(),
  };
}

class SqliteRepo implements CollegeRepo {
  Future<Database> get _db => AppDb.instance;

  void _requireStaff(Session s) {
    if (s.role != 'faculty' && s.role != 'admin') throw AccessDenied();
  }

  void _requireAdmin(Session s) {
    if (s.role != 'admin') throw AccessDenied('Only the College Admin can do this.');
  }

  void _requireStudent(Session s) {
    if (s.role != 'student' || s.refId == null) throw AccessDenied();
  }

  Future<void> _requireModule(Session s, String moduleKey) async {
    _requireStaff(s);
    if (s.role == 'admin') return;
    if (s.refId == null) throw AccessDenied('Faculty profile missing.');
    final rows = await (await _db).query(
      'faculty_permissions',
      where: 'faculty_id = ? AND module_key = ? AND allowed = 1',
      whereArgs: [s.refId, moduleKey],
    );
    if (rows.isEmpty) throw AccessDenied('Module "$moduleKey" is not granted to your account.');
  }

  Future<Rec> _scopedStudent(Session s, int studentId) async {
    _requireStaff(s);
    final db = await _db;
    final where = StringBuffer('id = ? AND college_id = ?');
    final args = <Object?>[studentId, s.collegeId];
    if (s.role == 'faculty') {
      where.write(' AND department_id = ?');
      args.add(s.departmentId);
      if (s.assignedSectionId != null) {
        where.write(' AND (section_id IS NULL OR section_id = ?)');
        args.add(s.assignedSectionId);
      }
    }
    final r = await db.query('students', where: where.toString(), whereArgs: args);
    if (r.isEmpty) throw AccessDenied('Student is outside your assigned college / department / class.');
    return r.first;
  }

  Future<void> _audit(DatabaseExecutor db, Session s, String action, String? type, int? id, String detail) =>
      db.insert('audit_logs', {
        'college_id': s.collegeId,
        'actor_user_id': s.userId,
        'action': action,
        'target_type': type,
        'target_id': id,
        'detail': detail,
        'ts': DateTime.now().toIso8601String(),
      });

  @override
  Future<Session?> login(String mobile, String password, String role) async {
    final db = await _db;
    final cleanId = mobile.trim();
    final upperId = cleanId.toUpperCase();
    var rows = await db.query(
      'users',
      where: 'mobile = ? AND role = ? AND status = ?',
      whereArgs: [cleanId, role, 'active'],
    );
    if (rows.isEmpty && role == 'student') {
      rows = await db.rawQuery(
        '''SELECT u.* FROM users u
           JOIN students s ON s.id = u.ref_id
           WHERE UPPER(s.register_number) = ? AND u.role = 'student' AND u.status = 'active' ''',
        [upperId],
      );
    }
    if (rows.isEmpty && role == 'faculty') {
      rows = await db.rawQuery(
        '''SELECT u.* FROM users u
           JOIN faculty f ON f.id = u.ref_id
           WHERE UPPER(f.staff_id) = ? AND u.role = 'faculty' AND u.status = 'active' ''',
        [upperId],
      );
    }
    if (rows.isEmpty) return null;
    final u = rows.first;
    if (!verifyPassword(u['salt'] as String, password, u['password_hash'] as String)) return null;
    int? sectionId;
    Rec? facRow;
    Rec? deptRow;
    Rec? colRow;
    if (role == 'faculty' && u['ref_id'] != null) {
      final f = await db.query('faculty', where: 'id = ?', whereArgs: [u['ref_id']]);
      if (f.isNotEmpty) {
        facRow = f.first;
        sectionId = facRow['assigned_section_id'] as int?;
      }
    }
    final cols = await db.query('colleges', where: 'id = ?', whereArgs: [u['college_id']]);
    if (cols.isNotEmpty) colRow = cols.first;
    if (u['department_id'] != null) {
      final depts = await db.query('departments', where: 'id = ?', whereArgs: [u['department_id']]);
      if (depts.isNotEmpty) deptRow = depts.first;
    }
    return Session(
      userId: u['id'] as int,
      role: role,
      collegeId: u['college_id'] as int,
      departmentId: u['department_id'] as int?,
      refId: u['ref_id'] as int?,
      assignedSectionId: sectionId,
      name: u['display_name'] as String,
      staffId: '${facRow?['staff_id'] ?? ''}',
      collegeName: '${colRow?['name'] ?? ''}',
      collegeKey: toSlugKey('${colRow?['name'] ?? ''}'),
      department: '${deptRow?['name'] ?? ''}',
      departmentLower: normalizeText('${deptRow?['name'] ?? ''}'),
      hodName: '${deptRow?['hod_name'] ?? ''}',
      advisorName: facRow?['is_advisor'] == 1 ? '${facRow?['name'] ?? ''}' : '',
      setupComplete: colRow != null && deptRow != null && ('${deptRow['hod_name'] ?? ''}').trim().isNotEmpty,
    );
  }

  @override
  Future<void> signOut() async {}

  @override
  Future<Session?> signInStaffWithEmail(
    String email,
    String password, {
    bool createAccount = false,
    String? name,
    String? staffId,
  }) async {
    final db = await _db;
    final cleanEmail = normalizeText(email);
    if (cleanEmail.isEmpty || password.length < 6) return null;
    final existing = await db.query('users', where: 'LOWER(mobile) = ? AND role = ?', whereArgs: [cleanEmail, 'faculty']);
    if (!createAccount) {
      if (existing.isEmpty) return null;
      final u = existing.first;
      if (!verifyPassword(u['salt'] as String, password, u['password_hash'] as String)) return null;
      return login(u['mobile'] as String, password, 'faculty');
    }
    if (existing.isNotEmpty) throw StateError('This staff email is already registered locally.');
    final salt = newSalt();
    final now = DateTime.now().toIso8601String();
    final colId = await db.insert('colleges', {'name': 'Pending Setup', 'status': 'active', 'created_at': now});
    final uid = await db.insert('users', {
      'role': 'faculty',
      'college_id': colId,
      'department_id': null,
      'mobile': cleanEmail,
      'display_name': (name ?? '').trim().isEmpty ? 'Faculty' : name!.trim(),
      'password_hash': hashPassword(salt, password),
      'salt': salt,
      'status': 'active',
      'ref_id': null,
    });
    return Session(
      userId: uid,
      role: 'faculty',
      collegeId: colId,
      departmentId: null,
      refId: null,
      name: (name ?? '').trim().isEmpty ? 'Faculty' : name!.trim(),
      email: cleanEmail,
      staffId: (staffId ?? '').trim().toUpperCase(),
      setupComplete: false,
    );
  }

  @override
  Future<Session> saveStaffSetup(
    Session s, {
    required String name,
    required String staffId,
    required String collegeName,
    required String department,
    required String hodName,
    required String advisorName,
  }) async {
    _requireStaff(s);
    final db = await _db;
    final cleanName = name.trim().isEmpty ? s.name : name.trim();
    final cleanStaffId = staffId.trim().isEmpty ? (s.staffId.isEmpty ? 'STAFF1' : s.staffId) : staffId.trim().toUpperCase();
    final cleanCollege = collegeName.trim();
    final cleanDept = department.trim();
    final cleanHod = hodName.trim();
    final cleanAdvisor = advisorName.trim();
    final deptCode = toSlugKey(cleanDept).toUpperCase().replaceAll('-', '').padRight(2, 'X');
    final shortCode = deptCode.length > 8 ? deptCode.substring(0, 8) : deptCode;

    final colRows = await db.query('colleges', where: 'LOWER(name) = ?', whereArgs: [cleanCollege.toLowerCase()]);
    final colId = colRows.isNotEmpty
        ? colRows.first['id'] as int
        : await db.insert('colleges', {'name': cleanCollege, 'status': 'active', 'created_at': DateTime.now().toIso8601String()});

    final deptRows = await db.query(
      'departments',
      where: 'college_id = ? AND LOWER(name) = ?',
      whereArgs: [colId, cleanDept.toLowerCase()],
    );
    late final int deptId;
    if (deptRows.isNotEmpty) {
      deptId = deptRows.first['id'] as int;
      await db.update('departments', {'hod_name': cleanHod}, where: 'id = ?', whereArgs: [deptId]);
    } else {
      deptId = await db.insert('departments', {
        'college_id': colId,
        'name': cleanDept,
        'code': shortCode,
        'hod_name': cleanHod,
      });
    }

    int facId;
    if (s.refId != null) {
      facId = s.refId!;
      await db.update(
        'faculty',
        {'college_id': colId, 'department_id': deptId, 'staff_id': cleanStaffId, 'name': cleanAdvisor.isNotEmpty ? cleanAdvisor : cleanName, 'is_advisor': 1},
        where: 'id = ?',
        whereArgs: [facId],
      );
    } else {
      facId = await db.insert('faculty', {
        'college_id': colId,
        'department_id': deptId,
        'staff_id': cleanStaffId,
        'name': cleanAdvisor.isNotEmpty ? cleanAdvisor : cleanName,
        'mobile': s.email.isNotEmpty ? s.email : '${s.userId}',
        'is_advisor': 1,
        'user_id': s.userId,
      });
      for (final mod in kAllFacultyModules) {
        await db.insert(
          'faculty_permissions',
          {'college_id': colId, 'faculty_id': facId, 'module_key': mod, 'allowed': 1},
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
      }
    }

    await db.update(
      'users',
      {'college_id': colId, 'department_id': deptId, 'display_name': cleanName, 'ref_id': facId},
      where: 'id = ?',
      whereArgs: [s.userId],
    );

    return s.copyWith(
      collegeId: colId,
      departmentId: deptId,
      refId: facId,
      name: cleanName,
      staffId: cleanStaffId,
      collegeName: cleanCollege,
      collegeKey: toSlugKey(cleanCollege),
      department: cleanDept,
      departmentLower: normalizeText(cleanDept),
      hodName: cleanHod,
      advisorName: cleanAdvisor.isNotEmpty ? cleanAdvisor : cleanName,
      setupComplete: true,
    );
  }

  @override
  Future<Session> verifyStudentThreeFields(
    Session s, {
    required String registerNumber,
    required String advisorName,
    required String department,
    required String hodName,
  }) async {
    final db = await _db;
    final cleanReg = normalizeRegisterNumber(registerNumber);
    final rows = await db.query('students', where: 'UPPER(register_number) = ?', whereArgs: [cleanReg]);
    if (rows.isEmpty) {
      throw StudentVerificationException('No staff-created student record found for Register Number "$cleanReg".');
    }
    final st = rows.first;
    final dept = (await db.query('departments', where: 'id = ?', whereArgs: [st['department_id']])).first;
    final col = (await db.query('colleges', where: 'id = ?', whereArgs: [st['college_id']])).first;
    String advisor = '';
    if (st['advisor_id'] != null) {
      final adv = await db.query('faculty', where: 'id = ?', whereArgs: [st['advisor_id']]);
      if (adv.isNotEmpty) advisor = '${adv.first['name']}';
    }
    if (normalizeText(advisor) != normalizeText(advisorName) ||
        normalizeText('${dept['name']}') != normalizeText(department) ||
        normalizeText('${dept['hod_name'] ?? ''}') != normalizeText(hodName)) {
      throw StudentVerificationException(
        'Class Advisor Name, Department Name, and HOD Name must match the staff-created student record.',
      );
    }
    return s.copyWith(
      role: 'student',
      collegeId: st['college_id'] as int,
      departmentId: st['department_id'] as int,
      refId: st['id'] as int,
      name: '${st['name']}',
      collegeName: '${col['name']}',
      collegeKey: toSlugKey('${col['name']}'),
      department: '${dept['name']}',
      departmentLower: normalizeText('${dept['name']}'),
      hodName: '${dept['hod_name'] ?? ''}',
      advisorName: advisor,
      studentDocId: cleanReg,
      setupComplete: true,
    );
  }

  @override
  Future<Session> signInStudentWithEmailAndVerify({
    required String email,
    required String password,
    required String registerNumber,
    required String advisorName,
    required String department,
    required String hodName,
    bool createAccount = false,
  }) async {
    final placeholder = Session(userId: 1, role: 'student', collegeId: 1, departmentId: 1, refId: null, name: email);
    return verifyStudentThreeFields(
      placeholder,
      registerNumber: registerNumber,
      advisorName: advisorName,
      department: department,
      hodName: hodName,
    );
  }

  @override
  Future<String?> registerStudent({
    required String name,
    required String regNo,
    required int collegeId,
    required int departmentId,
    required String mobile,
    required String password,
  }) async {
    final db = await _db;
    final rows = await db.query(
      'students',
      where: 'college_id = ? AND department_id = ? AND UPPER(register_number) = ? AND LOWER(name) = ?',
      whereArgs: [collegeId, departmentId, regNo.trim().toUpperCase(), name.trim().toLowerCase()],
    );
    if (rows.isEmpty) return 'No pre-registered student record matches these details.';
    final st = rows.first;
    if (st['user_id'] != null) return 'This student already has an account.';
    if ((await db.query('users', where: 'mobile = ?', whereArgs: [mobile.trim()])).isNotEmpty) {
      return 'This mobile number is already registered.';
    }
    final salt = newSalt();
    await db.transaction((txn) async {
      final uid = await txn.insert('users', {
        'role': 'student',
        'college_id': collegeId,
        'department_id': departmentId,
        'mobile': mobile.trim(),
        'display_name': st['name'],
        'password_hash': hashPassword(salt, password),
        'salt': salt,
        'status': 'active',
        'ref_id': st['id'],
      });
      await txn.update('students', {'user_id': uid, 'mobile': mobile.trim()}, where: 'id = ?', whereArgs: [st['id']]);
    });
    return null;
  }

  @override
  Future<String?> registerFaculty({
    required String name,
    required String staffId,
    required int collegeId,
    required int departmentId,
    required String mobile,
    required String password,
  }) async {
    final db = await _db;
    final rows = await db.query(
      'faculty',
      where: 'college_id = ? AND department_id = ? AND UPPER(staff_id) = ? AND mobile = ? AND LOWER(name) = ?',
      whereArgs: [collegeId, departmentId, staffId.trim().toUpperCase(), mobile.trim(), name.trim().toLowerCase()],
    );
    if (rows.isEmpty) return 'No approved faculty record matches these details.';
    final f = rows.first;
    if (f['user_id'] != null) return 'This faculty member already has an account.';
    if ((await db.query('users', where: 'mobile = ?', whereArgs: [mobile.trim()])).isNotEmpty) {
      return 'This mobile number is already registered.';
    }
    final salt = newSalt();
    await db.transaction((txn) async {
      final uid = await txn.insert('users', {
        'role': 'faculty',
        'college_id': collegeId,
        'department_id': departmentId,
        'mobile': mobile.trim(),
        'display_name': f['name'],
        'password_hash': hashPassword(salt, password),
        'salt': salt,
        'status': 'active',
        'ref_id': f['id'],
      });
      await txn.update('faculty', {'user_id': uid}, where: 'id = ?', whereArgs: [f['id']]);
    });
    return null;
  }

  @override
  Future<String?> resetPasswordWithOtp(String mobile, String newPassword) async {
    if (newPassword.length < 6) return 'New password must be at least 6 characters.';
    final db = await _db;
    final rows = await db.query('users', where: 'mobile = ? AND status = ?', whereArgs: [mobile.trim(), 'active']);
    if (rows.isEmpty) return 'No active user found for this mobile number.';
    final salt = newSalt();
    await db.update('users', {'salt': salt, 'password_hash': hashPassword(salt, newPassword)},
        where: 'id = ?', whereArgs: [rows.first['id']]);
    return null;
  }

  @override
  Future<String?> changePassword(Session s, String oldPw, String newPw) async {
    if (newPw.length < 6) return 'New password must be at least 6 characters.';
    final db = await _db;
    final u = (await db.query('users', where: 'id = ?', whereArgs: [s.userId])).first;
    if (!verifyPassword(u['salt'] as String, oldPw, u['password_hash'] as String)) {
      return 'Current password is incorrect.';
    }
    final salt = newSalt();
    await db.update('users', {'salt': salt, 'password_hash': hashPassword(salt, newPw)},
        where: 'id = ?', whereArgs: [s.userId]);
    return null;
  }

  @override
  Future<List<Rec>> colleges() async => (await _db).query('colleges', where: "status = 'active'", orderBy: 'name');

  @override
  Future<List<Rec>> departments(int collegeId) async =>
      (await _db).query('departments', where: 'college_id = ?', whereArgs: [collegeId], orderBy: 'name');

  @override
  Future<Rec> studentHome(Session s) async {
    _requireStudent(s);
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    final college = (await db.query('colleges', where: 'id = ?', whereArgs: [s.collegeId])).first;
    final dept = (await db.query('departments', where: 'id = ?', whereArgs: [st['department_id']])).first;
    String? advisor;
    if (st['advisor_id'] != null) {
      advisor = (await db.query('faculty', where: 'id = ?', whereArgs: [st['advisor_id']])).first['name'] as String;
    }
    return {
      'college': college['name'],
      'department': dept['name'],
      'hod': dept['hod_name'],
      'advisor': advisor,
      'semester': st['semester'],
      'studentCount': Sqflite.firstIntValue(await db.rawQuery('SELECT COUNT(*) FROM students WHERE college_id = ?', [s.collegeId])),
      'departmentCount': Sqflite.firstIntValue(await db.rawQuery('SELECT COUNT(*) FROM departments WHERE college_id = ?', [s.collegeId])),
      'facultyCount': Sqflite.firstIntValue(await db.rawQuery('SELECT COUNT(*) FROM faculty WHERE college_id = ?', [s.collegeId])),
    };
  }

  @override
  Future<Rec> myProfile(Session s) async {
    _requireStudent(s);
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    final home = await studentHome(s);
    final mates = await db.rawQuery(
      'SELECT name FROM students WHERE college_id = ? AND department_id = ? ORDER BY name',
      [s.collegeId, st['department_id']],
    );
    return {...st, ...home, 'classmates': mates.map((r) => r['name'] as String).toList()};
  }

  @override
  Future<List<Rec>> announcements(Session s) async {
    final db = await _db;
    final args = <Object?>[s.collegeId];
    var where = 'college_id = ? AND (department_id IS NULL';
    if (s.departmentId != null) {
      where += ' OR department_id = ?';
      args.add(s.departmentId);
    }
    return db.query('announcements', where: '$where)', whereArgs: args, orderBy: 'created_at DESC, id DESC');
  }

  @override
  Future<Rec> myAttendance(Session s) async {
    _requireStudent(s);
    return _attendance(s.refId!, s.collegeId);
  }

  @override
  Future<Rec> myFees(Session s) async {
    _requireStudent(s);
    return _fees(s.refId!);
  }

  @override
  Future<List<Rec>> myArrears(Session s) async {
    _requireStudent(s);
    return _arrears(s.refId!);
  }

  @override
  Future<List<Rec>> myMarks(Session s) async {
    _requireStudent(s);
    return _marks(s.refId!);
  }

  @override
  Future<List<Rec>> myExams(Session s) async {
    _requireStudent(s);
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    return db.rawQuery(
      '''SELECT e.id, e.semester, e.exam_type, e.date, e.session, COALESCE(e.room, 'Hall A') AS room, sb.code, sb.name
         FROM exams e JOIN subjects sb ON sb.id = e.subject_id
         WHERE e.college_id = ? AND e.department_id = ?
         ORDER BY e.semester, e.exam_type, e.date''',
      [s.collegeId, st['department_id']],
    );
  }

  @override
  Future<List<Rec>> myLeaves(Session s) async {
    _requireStudent(s);
    return (await _db).query('leave_requests', where: 'student_id = ?', whereArgs: [s.refId], orderBy: 'from_date DESC, id DESC');
  }

  @override
  Future<String?> applyLeave(Session s, String fromDate, String toDate, String reason) async {
    _requireStudent(s);
    if (fromDate.trim().isEmpty || toDate.trim().isEmpty || reason.trim().isEmpty) {
      return 'All leave fields are required.';
    }
    final fromParsed = DateTime.tryParse(fromDate.trim());
    final toParsed = DateTime.tryParse(toDate.trim());
    if (fromParsed == null || toParsed == null || toParsed.isBefore(fromParsed)) {
      return 'Enter valid YYYY-MM-DD dates (To Date >= From Date).';
    }
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    await db.transaction((txn) async {
      await txn.insert('leave_requests', {
        'student_id': s.refId,
        'from_date': fromDate.trim(),
        'to_date': toDate.trim(),
        'reason': reason.trim(),
        'status': 'pending',
      });
      await txn.insert('notifications', {
        'college_id': s.collegeId,
        'department_id': st['department_id'],
        'student_id': s.refId,
        'target_role': 'faculty',
        'notif_type': 'leave_request',
        'title': 'New Leave Request: ${st['name']}',
        'body': '${st['register_number']} (${fromDate.trim()} to ${toDate.trim()}): ${reason.trim()}',
        'is_read': 0,
        'created_at': DateTime.now().toIso8601String(),
      });
    });
    return null;
  }

  @override
  Future<List<Rec>> myTimetable(Session s) async {
    _requireStudent(s);
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    return db.rawQuery(
      '''SELECT t.day_of_week, t.period_number, t.time_slot, t.room, sb.code, sb.name
         FROM timetables t JOIN subjects sb ON sb.id = t.subject_id
         WHERE t.college_id = ? AND t.department_id = ? AND t.semester = ?
         ORDER BY t.period_number''',
      [s.collegeId, st['department_id'], st['semester']],
    );
  }

  @override
  Future<List<Rec>> myAssignments(Session s) async {
    _requireStudent(s);
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    return db.rawQuery(
      '''SELECT a.*, sb.code, sb.name AS subject_name,
                sub.id AS submission_id, sub.file_name AS submitted_file,
                sub.submission_text, sub.submitted_at,
                sub.status AS submission_status, sub.marks AS awarded_marks,
                sub.max_marks, sub.remarks AS eval_remarks
         FROM assignments a
         JOIN subjects sb ON sb.id = a.subject_id
         LEFT JOIN assignment_submissions sub
           ON sub.assignment_id = a.id AND sub.student_id = ?
         WHERE a.college_id = ? AND a.department_id = ?
         ORDER BY a.due_date''',
      [s.refId, s.collegeId, st['department_id']],
    );
  }

  @override
  Future<List<Rec>> myMaterials(Session s) async {
    _requireStudent(s);
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    return db.rawQuery(
      '''SELECT m.*, sb.code, sb.name AS subject_name FROM materials m
         JOIN subjects sb ON sb.id = m.subject_id
         WHERE m.college_id = ? AND m.department_id = ? ORDER BY m.created_at DESC''',
      [s.collegeId, st['department_id']],
    );
  }

  @override
  Future<List<Rec>> myCertificates(Session s) async {
    _requireStudent(s);
    return (await _db).query('certificates', where: 'college_id = ? AND student_id = ?', whereArgs: [s.collegeId, s.refId]);
  }

  @override
  Future<List<Rec>> myCalendar(Session s) async =>
      (await _db).query('calendar_events', where: 'college_id = ?', whereArgs: [s.collegeId], orderBy: 'event_date');

  @override
  Future<List<Rec>> myNotifications(Session s) async {
    if (s.role == 'student' && s.refId != null) {
      return (await _db).query(
        'notifications',
        where: "college_id = ? AND COALESCE(target_role, 'student') = 'student' AND (student_id = ? OR student_id IS NULL)",
        whereArgs: [s.collegeId, s.refId],
        orderBy: 'created_at DESC, id DESC',
      );
    }
    if (s.role == 'faculty' || s.role == 'admin') {
      return (await _db).query(
        'notifications',
        where: 'college_id = ? AND (department_id = ? OR department_id IS NULL)',
        whereArgs: [s.collegeId, s.departmentId ?? -1],
        orderBy: 'created_at DESC, id DESC',
      );
    }
    throw AccessDenied();
  }

  @override
  Future<List<Rec>> myExtraInfo(Session s) async =>
      (await _db).query('extra_information', where: 'college_id = ?', whereArgs: [s.collegeId], orderBy: 'updated_at DESC');

  Future<Rec> _attendance(int studentId, int collegeId) async {
    final db = await _db;
    final recs = await db.query('attendance', where: 'student_id = ?', whereArgs: [studentId], orderBy: 'date DESC');
    final policy = await getAttendancePolicy(collegeId);
    return computeAttendanceStats(recs, policy);
  }

  Future<Rec> _fees(int studentId) async {
    final db = await _db;
    final f = await db.query('fees', where: 'student_id = ?', whereArgs: [studentId]);
    final pays = await db.query('fee_payments', where: 'student_id = ?', whereArgs: [studentId], orderBy: 'paid_on DESC, id DESC');
    final paid = pays.fold<int>(0, (a, r) => a + (r['amount'] as int));
    final total = f.isEmpty ? 0 : f.first['total'] as int;
    return {'total': total, 'paid': paid, 'pending': total - paid, 'due': f.isEmpty ? null : f.first['due_date'], 'payments': pays};
  }

  Future<List<Rec>> _arrears(int studentId) async => (await _db).rawQuery(
        'SELECT a.id, a.status, sb.code, sb.name, sb.semester FROM arrears a JOIN subjects sb ON sb.id = a.subject_id WHERE a.student_id = ? ORDER BY sb.semester, sb.code',
        [studentId],
      );

  Future<List<Rec>> _marks(int studentId) async => (await _db).rawQuery(
        'SELECT m.id, m.assessment, m.marks, m.max_marks, sb.code, sb.name, sb.semester FROM marks m JOIN subjects sb ON sb.id = m.subject_id WHERE m.student_id = ? ORDER BY sb.semester, sb.code, m.assessment',
        [studentId],
      );

  @override
  Future<List<Rec>> students(Session s) async {
    _requireStaff(s);
    final db = await _db;
    if (s.role == 'faculty') {
      return db.rawQuery(
        '''SELECT st.*, d.code AS dept_code FROM students st
           JOIN departments d ON d.id = st.department_id
           WHERE st.college_id = ? AND st.department_id = ? ORDER BY st.register_number''',
        [s.collegeId, s.departmentId],
      );
    }
    return db.rawQuery(
      '''SELECT st.*, d.code AS dept_code FROM students st
         JOIN departments d ON d.id = st.department_id
         WHERE st.college_id = ? ORDER BY d.code, st.register_number''',
      [s.collegeId],
    );
  }

  @override
  Future<Rec> facultyHome(Session s) async {
    _requireStaff(s);
    final db = await _db;
    final dept = s.departmentId == null ? null : (await db.query('departments', where: 'id = ?', whereArgs: [s.departmentId])).first;
    final college = (await db.query('colleges', where: 'id = ?', whereArgs: [s.collegeId])).first;
    final fac = s.refId == null ? null : (await db.query('faculty', where: 'id = ?', whereArgs: [s.refId])).first;
    return {
      'college': college['name'],
      'department': dept?['name'] ?? 'All',
      'hod': dept?['hod_name'],
      'staffId': fac?['staff_id'],
      'isAdvisor': fac?['is_advisor'] == 1,
      'studentCount': (await students(s)).length,
    };
  }

  @override
  Future<String?> addStudent(
    Session s, {
    required String name,
    required String regNo,
    required String semester,
    required String academicYear,
    required String mobile,
    int? departmentId,
  }) async {
    await _requireModule(s, 'students');
    final db = await _db;
    final deptId = s.role == 'faculty' ? s.departmentId : departmentId;
    final sem = int.tryParse(semester);
    if (name.isEmpty || regNo.isEmpty || academicYear.isEmpty) return 'Name, register number and academic year are required.';
    if (sem == null || sem < 1 || sem > 12) return 'Semester must be between 1 and 12.';
    if (mobile.isNotEmpty && !RegExp(r'^\d{10}$').hasMatch(mobile)) return 'Mobile number must be 10 digits.';
    if (deptId == null) return 'Select a department.';
    final dept = await db.query('departments', where: 'id = ? AND college_id = ?', whereArgs: [deptId, s.collegeId]);
    if (dept.isEmpty) return 'Invalid department for this college.';
    final dup = await db.query('students', where: 'college_id = ? AND UPPER(register_number) = ?', whereArgs: [s.collegeId, regNo.toUpperCase()]);
    if (dup.isNotEmpty) return 'Register number $regNo already exists.';
    final adv = await db.query('faculty', where: 'department_id = ? AND is_advisor = 1', whereArgs: [deptId], limit: 1);
    await db.transaction((txn) async {
      final id = await txn.insert('students', {
        'college_id': s.collegeId,
        'department_id': deptId,
        'register_number': regNo,
        'name': name,
        'mobile': mobile.isEmpty ? null : mobile,
        'semester': sem,
        'academic_year': academicYear,
        'advisor_id': adv.isEmpty ? null : adv.first['id'],
      });
      await _audit(txn, s, 'student.add', 'student', id, regNo);
    });
    return null;
  }

  @override
  Future<ImportPreview> previewStudentImport(Session s, List<Map<String, String>> rawRows, {int? departmentId}) async {
    await _requireModule(s, 'bulk_import');
    final deptId = s.role == 'faculty' ? s.departmentId : departmentId;
    if (deptId == null) throw ArgumentError('Department required');
    final db = await _db;
    final seen = <String>{};
    final out = <ImportRowPreview>[];

    for (var i = 0; i < rawRows.length; i++) {
      final r = rawRows[i];
      final reg = (r['register_number'] ?? r['reg_no'] ?? '').trim();
      final name = (r['name'] ?? '').trim();
      final sem = int.tryParse(r['semester'] ?? '1') ?? 0;
      final ay = (r['academic_year'] ?? '').trim();
      final mob = (r['mobile'] ?? '').trim();
      final errs = <String>[];
      if (reg.isEmpty) errs.add('Missing register_number');
      if (name.isEmpty) errs.add('Missing name');
      if (ay.isEmpty) errs.add('Missing academic_year');
      if (sem < 1 || sem > 12) errs.add('Semester must be 1-12');
      if (mob.isNotEmpty && !RegExp(r'^\d{10}$').hasMatch(mob)) errs.add('Invalid 10-digit mobile');
      if (reg.isNotEmpty && !seen.add(reg.toUpperCase())) errs.add('Duplicate inside file');

      int? existingId;
      if (reg.isNotEmpty) {
        final ex = await db.query('students', where: 'college_id = ? AND UPPER(register_number) = ?', whereArgs: [s.collegeId, reg.toUpperCase()]);
        if (ex.isNotEmpty) {
          existingId = ex.first['id'] as int;
          if (s.role == 'faculty' && ex.first['department_id'] != s.departmentId) {
            errs.add('Belongs to another department');
          }
        }
      }
      final status = errs.isNotEmpty
          ? ImportRowStatus.error
          : (existingId != null ? ImportRowStatus.duplicate : ImportRowStatus.isNew);
      out.add(ImportRowPreview(
        rowNumber: i + 1,
        registerNumber: reg,
        name: name,
        semester: sem,
        academicYear: ay,
        mobile: mob,
        status: status,
        errors: errs,
        existingStudentId: existingId,
      ));
    }
    return ImportPreview(out);
  }

  @override
  Future<ImportCommitResult> commitStudentImport(
    Session s, {
    required List<Map<String, String>> rawRows,
    required ImportDuplicateMode mode,
    required bool confirmed,
    int? departmentId,
  }) async {
    await _requireModule(s, 'bulk_import');
    if (!confirmed) throw StateError('Explicit confirmation required before import.');
    final preview = await previewStudentImport(s, rawRows, departmentId: departmentId);
    final deptId = (s.role == 'faculty' ? s.departmentId : departmentId)!;
    final db = await _db;
    var inserted = 0, updated = 0, skipped = 0;
    final errs = <List<String>>[
      ['Row', 'Register No', 'Name', 'Status', 'Reason']
    ];

    await db.transaction((txn) async {
      for (final r in preview.rows) {
        if (r.status == ImportRowStatus.error) {
          skipped++;
          errs.add(['${r.rowNumber}', r.registerNumber, r.name, 'error', r.errors.join('; ')]);
          continue;
        }
        if (r.status == ImportRowStatus.duplicate) {
          if (mode == ImportDuplicateMode.updateExisting && r.existingStudentId != null) {
            await txn.update(
              'students',
              {'name': r.name, 'semester': r.semester, 'academic_year': r.academicYear, 'mobile': r.mobile.isEmpty ? null : r.mobile},
              where: 'id = ?',
              whereArgs: [r.existingStudentId],
            );
            updated++;
          } else {
            skipped++;
            errs.add(['${r.rowNumber}', r.registerNumber, r.name, 'skipped', 'Duplicate skipped']);
          }
          continue;
        }
        await txn.insert('students', {
          'college_id': s.collegeId,
          'department_id': deptId,
          'register_number': r.registerNumber,
          'name': r.name,
          'mobile': r.mobile.isEmpty ? null : r.mobile,
          'semester': r.semester,
          'academic_year': r.academicYear,
        });
        inserted++;
      }
      await _audit(txn, s, 'student.bulk_import', 'department', deptId, 'mode=${mode.name} +$inserted ~$updated -$skipped');
    });

    return ImportCommitResult(
      inserted: inserted,
      updated: updated,
      skipped: skipped,
      errorReportRows: errs.length > 1 ? errs : [],
    );
  }

  @override
  Future<Map<int, String>> attendanceOn(Session s, String date) async {
    final ids = (await students(s)).map((r) => r['id'] as int).toList();
    if (ids.isEmpty) return {};
    final rows = await (await _db).query(
      'attendance',
      where: 'date = ? AND student_id IN (${List.filled(ids.length, '?').join(',')})',
      whereArgs: [date, ...ids],
    );
    return {for (final r in rows) r['student_id'] as int: r['status'] as String};
  }

  @override
  Future<String?> saveAttendance(Session s, String date, Map<int, String> statuses) async {
    await _requireModule(s, 'attendance');
    if (DateTime.tryParse(date) == null) return 'Invalid date.';
    if (date.compareTo(ymd(DateTime.now())) > 0) return 'Cannot mark attendance for a future date.';
    final allowed = (await students(s)).map((r) => r['id'] as int).toSet();
    if (!statuses.keys.every(allowed.contains)) throw AccessDenied('Some students are outside your assigned class.');
    final db = await _db;
    final stamp = DateTime.now().toIso8601String();
    await db.transaction((txn) async {
      final b = txn.batch();
      statuses.forEach((id, st) => b.insert(
            'attendance',
            {'student_id': id, 'date': date, 'status': st, 'marked_by': s.userId, 'updated_at': stamp},
            conflictAlgorithm: ConflictAlgorithm.replace,
          ));
      await b.commit(noResult: true);
      await _audit(txn, s, 'attendance.save', 'class', null, '$date: ${statuses.length} records');
    });
    return null;
  }

  @override
  Future<Rec> studentAttendanceFor(Session s, int studentId) async {
    await _scopedStudent(s, studentId);
    return _attendance(studentId, s.collegeId);
  }

  @override
  Future<Rec> feesFor(Session s, int studentId) async {
    await _scopedStudent(s, studentId);
    return _fees(studentId);
  }

  @override
  Future<String?> setFees(Session s, int studentId, String total, String dueDate) async {
    await _requireModule(s, 'fees');
    final st = await _scopedStudent(s, studentId);
    final t = int.tryParse(total);
    if (t == null || t < 0) return 'Enter a valid total amount.';
    if (dueDate.isNotEmpty && DateTime.tryParse(dueDate) == null) return 'Due date must be YYYY-MM-DD.';
    final paid = (await _fees(studentId))['paid'] as int;
    if (t < paid) return 'Total cannot be less than the amount already paid (Rs.$paid).';
    final db = await _db;
    await db.transaction((txn) async {
      final existing = await txn.query('fees', where: 'student_id = ?', whereArgs: [studentId]);
      final values = {'total': t, 'due_date': dueDate.isEmpty ? null : dueDate, 'updated_by': s.userId};
      if (existing.isEmpty) {
        await txn.insert('fees', {...values, 'student_id': studentId, 'academic_year': st['academic_year']});
      } else {
        await txn.update('fees', values, where: 'student_id = ?', whereArgs: [studentId]);
      }
      await _audit(txn, s, 'fees.set', 'student', studentId, 'total=$t due=$dueDate');
    });
    return null;
  }

  @override
  Future<String?> addPayment(Session s, int studentId, String amount, String note) async {
    await _requireModule(s, 'fees');
    await _scopedStudent(s, studentId);
    final a = int.tryParse(amount);
    if (a == null || a <= 0) return 'Enter a valid amount.';
    final f = await _fees(studentId);
    if (a > (f['pending'] as int)) return 'Amount exceeds the pending balance (Rs.${f['pending']}).';
    final db = await _db;
    await db.transaction((txn) async {
      await txn.insert('fee_payments', {
        'student_id': studentId,
        'amount': a,
        'paid_on': ymd(DateTime.now()),
        'note': note,
        'recorded_by': s.userId,
      });
      await _audit(txn, s, 'fees.payment', 'student', studentId, 'Rs.$a');
    });
    return null;
  }

  Future<Rec?> _subjectByCode(Rec student, String code) async {
    final r = await (await _db).query(
      'subjects',
      where: 'college_id = ? AND department_id = ? AND UPPER(code) = ?',
      whereArgs: [student['college_id'], student['department_id'], code.trim().toUpperCase()],
    );
    return r.isEmpty ? null : r.first;
  }

  @override
  Future<List<Rec>> arrearsFor(Session s, int studentId) async {
    await _scopedStudent(s, studentId);
    return _arrears(studentId);
  }

  @override
  Future<String?> addArrear(Session s, int studentId, String subjectCode) async {
    await _requireModule(s, 'arrears');
    final st = await _scopedStudent(s, studentId);
    final sub = await _subjectByCode(st, subjectCode);
    if (sub == null) return 'Subject code "$subjectCode" not found in this department.';
    final db = await _db;
    final dup = await db.query('arrears', where: 'student_id = ? AND subject_id = ?', whereArgs: [studentId, sub['id']]);
    if (dup.isNotEmpty) return 'This arrear is already recorded.';
    await db.transaction((txn) async {
      await txn.insert('arrears', {'student_id': studentId, 'subject_id': sub['id'], 'status': 'pending', 'updated_by': s.userId});
      await _audit(txn, s, 'arrear.add', 'student', studentId, subjectCode);
    });
    return null;
  }

  @override
  Future<String?> setArrearStatus(Session s, int arrearId, String status) async {
    await _requireModule(s, 'arrears');
    final db = await _db;
    final a = await db.query('arrears', where: 'id = ?', whereArgs: [arrearId]);
    if (a.isEmpty) return 'Arrear not found.';
    await _scopedStudent(s, a.first['student_id'] as int);
    await db.transaction((txn) async {
      await txn.update('arrears', {'status': status, 'updated_by': s.userId}, where: 'id = ?', whereArgs: [arrearId]);
      await _audit(txn, s, 'arrear.status', 'arrear', arrearId, status);
    });
    return null;
  }

  @override
  Future<List<Rec>> marksFor(Session s, int studentId) async {
    await _scopedStudent(s, studentId);
    return _marks(studentId);
  }

  Future<Rec> _ensureSubject(DatabaseExecutor txn, int collegeId, int deptId, int semester, String code) async {
    final cleanCode = code.trim().toUpperCase();
    final rows = await txn.query(
      'subjects',
      where: 'college_id = ? AND department_id = ? AND UPPER(code) = ?',
      whereArgs: [collegeId, deptId, cleanCode],
    );
    if (rows.isNotEmpty) return rows.first;
    final id = await txn.insert('subjects', {
      'college_id': collegeId,
      'department_id': deptId,
      'semester': semester,
      'code': cleanCode,
      'name': cleanCode,
    });
    return {'id': id, 'college_id': collegeId, 'department_id': deptId, 'semester': semester, 'code': cleanCode, 'name': cleanCode};
  }

  Future<void> _notify(
    DatabaseExecutor txn, {
    required int collegeId,
    int? departmentId,
    int? studentId,
    String targetRole = 'student',
    String notifType = 'general',
    required String title,
    required String body,
  }) =>
      txn.insert('notifications', {
        'college_id': collegeId,
        'department_id': departmentId,
        'student_id': studentId,
        'target_role': targetRole,
        'notif_type': notifType,
        'title': title,
        'body': body,
        'is_read': 0,
        'created_at': DateTime.now().toIso8601String(),
      });

  @override
  Future<String?> addMark(Session s, int studentId, String subjectCode, String assessment, String marks, String max) async {
    await _requireModule(s, 'marks');
    final st = await _scopedStudent(s, studentId);
    final m = int.tryParse(marks), mx = int.tryParse(max);
    if (assessment.isEmpty) return 'Enter the assessment name.';
    if (m == null || mx == null || mx <= 0 || m < 0 || m > mx) return 'Marks must be between 0 and maximum.';
    final sub = await _subjectByCode(st, subjectCode);
    if (sub == null) return 'Subject code "$subjectCode" not found in this department.';
    final db = await _db;
    await db.transaction((txn) async {
      await txn.insert(
        'marks',
        {'student_id': studentId, 'subject_id': sub['id'], 'assessment': assessment, 'marks': m, 'max_marks': mx, 'updated_by': s.userId},
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: st['department_id'] as int?,
        studentId: studentId,
        targetRole: 'student',
        notifType: 'marks',
        title: 'Internal Marks Updated: ${sub['code']}',
        body: '$assessment score: $m / $mx updated by ${s.name}.',
      );
      await _audit(txn, s, 'marks.set', 'student', studentId, '$subjectCode $assessment=$m/$mx');
    });
    return null;
  }

  @override
  Future<String?> publishAnnouncement(
    Session s,
    String title,
    String body, {
    String category = 'Academic',
    String targetSection = 'All',
  }) async {
    await _requireModule(s, 'announcements');
    if (title.trim().isEmpty || body.trim().isEmpty) return 'Title and message are required.';
    final db = await _db;
    await db.transaction((txn) async {
      final id = await txn.insert('announcements', {
        'college_id': s.collegeId,
        'department_id': s.role == 'faculty' ? s.departmentId : null,
        'category': category.trim().isEmpty ? 'Academic' : category.trim(),
        'target_section': targetSection.trim().isEmpty ? 'All' : targetSection.trim(),
        'title': title.trim(),
        'body': body.trim(),
        'published_by': s.name,
        'created_at': DateTime.now().toIso8601String(),
      });
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: s.role == 'faculty' ? s.departmentId : null,
        targetRole: 'student',
        notifType: 'announcement',
        title: '[${category.trim()}] ${title.trim()}',
        body: body.trim(),
      );
      await _audit(txn, s, 'announcement.publish', 'announcement', id, title.trim());
    });
    return null;
  }

  @override
  Future<List<Rec>> leaveRequestsForStaff(Session s) async {
    _requireStaff(s);
    final db = await _db;
    if (s.role == 'faculty') {
      return db.rawQuery(
        '''SELECT lr.*, st.name AS student_name, st.register_number FROM leave_requests lr
           JOIN students st ON st.id = lr.student_id WHERE st.college_id = ? AND st.department_id = ? ORDER BY lr.id DESC''',
        [s.collegeId, s.departmentId],
      );
    }
    return db.rawQuery(
      '''SELECT lr.*, st.name AS student_name, st.register_number FROM leave_requests lr
         JOIN students st ON st.id = lr.student_id WHERE st.college_id = ? ORDER BY lr.id DESC''',
      [s.collegeId],
    );
  }

  @override
  Future<String?> reviewLeave(
    Session s,
    int leaveId,
    String status, {
    String? studentDocId,
    String? leaveDocId,
  }) async {
    await _requireModule(s, 'leaves');
    final db = await _db;
    final rows = await db.query('leave_requests', where: 'id = ?', whereArgs: [leaveId]);
    if (rows.isEmpty) return 'Leave request not found.';
    final leave = rows.first;
    final studentId = leave['student_id'] as int;
    final st = await _scopedStudent(s, studentId);
    final fromStr = '${leave['from_date']}';
    final toStr = '${leave['to_date']}';
    await db.transaction((txn) async {
      await txn.update('leave_requests', {'status': status, 'reviewed_by': s.userId}, where: 'id = ?', whereArgs: [leaveId]);
      if (status == 'approved') {
        final start = DateTime.tryParse(fromStr);
        final end = DateTime.tryParse(toStr);
        if (start != null && end != null && !end.isBefore(start)) {
          final days = end.difference(start).inDays.clamp(0, 60);
          final stamp = DateTime.now().toIso8601String();
          for (var i = 0; i <= days; i++) {
            final d = ymd(start.add(Duration(days: i)));
            await txn.insert(
              'attendance',
              {'student_id': studentId, 'date': d, 'status': 'L', 'marked_by': s.userId, 'updated_at': stamp},
              conflictAlgorithm: ConflictAlgorithm.replace,
            );
          }
        }
      }
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: st['department_id'] as int?,
        studentId: studentId,
        targetRole: 'student',
        notifType: 'leave_status',
        title: 'Leave Request ${status == 'approved' ? 'Approved' : 'Rejected'}',
        body: 'Your leave ($fromStr to $toStr) was $status by ${s.name}.',
      );
      await _audit(txn, s, 'leave.review', 'leave', leaveId, '$status for ${st['register_number']}');
    });
    return null;
  }

  @override
  Future<String?> addAssignment(Session s, String subjectCode, String title, String desc, String dueDate, String attachment) async {
    await _requireModule(s, 'assignments');
    if (title.trim().isEmpty || dueDate.trim().isEmpty) return 'Title and due date required.';
    final db = await _db;
    final deptId = s.departmentId;
    if (deptId == null) return 'Department required.';
    await db.transaction((txn) async {
      final sub = await _ensureSubject(txn, s.collegeId, deptId, 1, subjectCode);
      await txn.insert('assignments', {
        'college_id': s.collegeId,
        'department_id': deptId,
        'semester': sub['semester'],
        'subject_id': sub['id'],
        'title': title.trim(),
        'description': desc.trim(),
        'due_date': dueDate.trim(),
        'attachment_name': attachment.trim().isEmpty ? null : attachment.trim(),
        'created_by': s.userId,
        'created_at': DateTime.now().toIso8601String(),
      });
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: deptId,
        targetRole: 'student',
        notifType: 'assignment',
        title: 'New Assignment: ${sub['code']}',
        body: '${title.trim()} (Due: ${dueDate.trim()})',
      );
    });
    return null;
  }

  @override
  Future<String?> submitAssignment(
    Session s,
    int assignmentId,
    String fileName,
    String submissionText, {
    String? assignmentDocId,
  }) async {
    _requireStudent(s);
    if (fileName.trim().isEmpty && submissionText.trim().isEmpty) {
      return 'Provide a submission file name or answer note.';
    }
    final db = await _db;
    final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
    final asg = await db.query('assignments', where: 'id = ? AND college_id = ?', whereArgs: [assignmentId, s.collegeId]);
    if (asg.isEmpty) return 'Assignment not found.';
    await db.transaction((txn) async {
      await txn.insert(
        'assignment_submissions',
        {
          'assignment_id': assignmentId,
          'student_id': s.refId,
          'file_name': fileName.trim().isEmpty ? 'submission.txt' : fileName.trim(),
          'submission_text': submissionText.trim(),
          'submitted_at': DateTime.now().toIso8601String(),
          'status': 'submitted',
        },
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: st['department_id'] as int?,
        studentId: s.refId,
        targetRole: 'faculty',
        notifType: 'assignment_submission',
        title: 'Assignment Submitted: ${asg.first['title']}',
        body: '${st['name']} (${st['register_number']}) submitted ${fileName.trim()}.',
      );
    });
    return null;
  }

  @override
  Future<List<Rec>> assignmentSubmissionsForStaff(Session s, int assignmentId, {String? assignmentDocId}) async {
    await _requireModule(s, 'assignments');
    return (await _db).rawQuery(
      '''SELECT sub.*, st.name AS student_name, st.register_number
         FROM assignment_submissions sub
         JOIN students st ON st.id = sub.student_id
         WHERE sub.assignment_id = ? AND st.college_id = ?
         ORDER BY sub.submitted_at DESC''',
      [assignmentId, s.collegeId],
    );
  }

  @override
  Future<String?> evaluateSubmission(
    Session s,
    int assignmentId,
    String studentKey,
    int marks,
    int maxMarks,
    String remarks, {
    String? assignmentDocId,
    int? submissionId,
  }) async {
    await _requireModule(s, 'assignments');
    if (maxMarks <= 0 || marks < 0 || marks > maxMarks) {
      return 'Marks must be between 0 and $maxMarks.';
    }
    final db = await _db;
    final subRows = submissionId != null
        ? await db.query('assignment_submissions', where: 'id = ?', whereArgs: [submissionId])
        : await db.rawQuery(
            '''SELECT sub.* FROM assignment_submissions sub
               JOIN students st ON st.id = sub.student_id
               WHERE sub.assignment_id = ? AND (st.register_number = ? OR CAST(st.id AS TEXT) = ?)''',
            [assignmentId, studentKey, studentKey],
          );
    if (subRows.isEmpty) return 'Submission not found.';
    final row = subRows.first;
    final studentId = row['student_id'] as int;
    final st = await _scopedStudent(s, studentId);
    await db.transaction((txn) async {
      await txn.update(
        'assignment_submissions',
        {
          'marks': marks,
          'max_marks': maxMarks,
          'remarks': remarks.trim(),
          'status': 'evaluated',
          'evaluated_at': DateTime.now().toIso8601String(),
        },
        where: 'id = ?',
        whereArgs: [row['id']],
      );
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: st['department_id'] as int?,
        studentId: studentId,
        targetRole: 'student',
        notifType: 'assignment_evaluated',
        title: 'Assignment Evaluated ($marks/$maxMarks)',
        body: remarks.trim().isNotEmpty ? 'Remarks: ${remarks.trim()}' : 'Your assignment submission has been graded.',
      );
    });
    return null;
  }

  @override
  Future<String?> addMaterial(
    Session s,
    String subjectCode,
    String title,
    String fileType,
    String fileName, {
    String category = 'Material',
    String unitLabel = 'General',
    String summary = '',
  }) async {
    await _requireModule(s, 'materials');
    if (title.trim().isEmpty || fileName.trim().isEmpty) return 'Title and filename required.';
    final db = await _db;
    final deptId = s.departmentId;
    if (deptId == null) return 'Department required.';
    await db.transaction((txn) async {
      final sub = await _ensureSubject(txn, s.collegeId, deptId, 1, subjectCode);
      await txn.insert('materials', {
        'college_id': s.collegeId,
        'department_id': deptId,
        'semester': sub['semester'],
        'subject_id': sub['id'],
        'title': title.trim(),
        'category': category.trim().isEmpty ? 'Material' : category.trim(),
        'unit_label': unitLabel.trim().isEmpty ? 'General' : unitLabel.trim(),
        'file_type': fileType.trim(),
        'file_name': fileName.trim(),
        'summary': summary.trim(),
        'uploaded_by': s.userId,
        'created_at': DateTime.now().toIso8601String(),
      });
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: deptId,
        targetRole: 'student',
        notifType: category.toLowerCase().contains('question') ? 'question_paper' : 'material',
        title: 'New ${category.trim()}: ${sub['code']}',
        body: '${title.trim()} (${unitLabel.trim()}) uploaded by ${s.name}.',
      );
    });
    return null;
  }

  @override
  Future<String?> updateMaterial(
    Session s,
    int materialId,
    String title,
    String fileType,
    String fileName, {
    String category = 'Material',
    String unitLabel = 'General',
    String summary = '',
    String? docId,
  }) async {
    await _requireModule(s, 'materials');
    if (title.trim().isEmpty || fileName.trim().isEmpty) return 'Title and filename required.';
    final n = await (await _db).update(
      'materials',
      {
        'title': title.trim(),
        'file_type': fileType.trim(),
        'file_name': fileName.trim(),
        'category': category.trim(),
        'unit_label': unitLabel.trim(),
        'summary': summary.trim(),
      },
      where: 'id = ? AND college_id = ?',
      whereArgs: [materialId, s.collegeId],
    );
    return n == 0 ? 'Material not found.' : null;
  }

  @override
  Future<String?> deleteMaterial(Session s, int materialId, {String? docId}) async {
    await _requireModule(s, 'materials');
    final n = await (await _db).delete('materials', where: 'id = ? AND college_id = ?', whereArgs: [materialId, s.collegeId]);
    return n == 0 ? 'Material not found.' : null;
  }

  @override
  Future<String?> addExam(
    Session s,
    String examType,
    String date,
    String subjectCode,
    String sessionSlot, {
    int? semester,
    String room = 'Hall A',
  }) async {
    await _requireModule(s, 'exams');
    if (date.trim().isEmpty || subjectCode.trim().isEmpty) return 'Date and subject code required.';
    final db = await _db;
    final deptId = s.departmentId;
    if (deptId == null) return 'Department required.';
    await db.transaction((txn) async {
      final sub = await _ensureSubject(txn, s.collegeId, deptId, semester ?? 1, subjectCode);
      await txn.insert('exams', {
        'college_id': s.collegeId,
        'department_id': deptId,
        'semester': semester ?? sub['semester'],
        'exam_type': examType.trim(),
        'date': date.trim(),
        'subject_id': sub['id'],
        'session': sessionSlot.trim(),
        'room': room.trim().isEmpty ? 'Hall A' : room.trim(),
      });
      await _notify(
        txn,
        collegeId: s.collegeId,
        departmentId: deptId,
        targetRole: 'student',
        notifType: 'exam',
        title: 'Exam Scheduled: ${sub['code']}',
        body: '${examType.trim()} on ${date.trim()} (${sessionSlot.trim()}) • ${room.trim()}',
      );
    });
    return null;
  }

  @override
  Future<List<Rec>> attendanceReport(Session s, String period, String anchorDate) async {
    _requireStaff(s);
    final anchor = DateTime.tryParse(anchorDate) ?? DateTime.now();
    late final DateTime start;
    late final DateTime end;
    if (period == 'weekly') {
      start = anchor.subtract(Duration(days: anchor.weekday - 1));
      end = start.add(const Duration(days: 6));
    } else if (period == 'monthly') {
      start = DateTime(anchor.year, anchor.month, 1);
      end = DateTime(anchor.year, anchor.month + 1, 0);
    } else {
      start = anchor;
      end = anchor;
    }
    final startStr = ymd(start);
    final endStr = ymd(end);
    final policy = await getAttendancePolicy(s.collegeId);
    final list = await students(s);
    final db = await _db;
    final out = <Rec>[];
    for (final st in list) {
      final sid = st['id'] as int;
      final recs = await db.query(
        'attendance',
        where: 'student_id = ? AND date >= ? AND date <= ?',
        whereArgs: [sid, startStr, endStr],
        orderBy: 'date DESC',
      );
      final stats = computeAttendanceStats(recs, policy);
      out.add({
        'student_id': sid,
        'register_number': st['register_number'],
        'name': st['name'],
        'semester': st['semester'],
        'start_date': startStr,
        'end_date': endStr,
        'total': stats['total'],
        'present': stats['present'],
        'absent': stats['absent'],
        'leave': stats['leave'],
        'od': stats['od'],
        'halfDay': stats['halfDay'],
        'pct': stats['pct'],
      });
    }
    return out;
  }

  @override
  Future<String?> sendFeeReminders(Session s) async {
    await _requireModule(s, 'fees');
    final list = await students(s);
    final db = await _db;
    var sent = 0;
    await db.transaction((txn) async {
      for (final st in list) {
        final sid = st['id'] as int;
        final f = await _fees(sid);
        final pending = (f['pending'] as int?) ?? 0;
        if (pending > 0) {
          sent++;
          await _notify(
            txn,
            collegeId: s.collegeId,
            departmentId: st['department_id'] as int?,
            studentId: sid,
            targetRole: 'student',
            notifType: 'fee_reminder',
            title: 'Fee Due Reminder: Rs.$pending',
            body: 'Pending fee Rs.$pending${f['due'] != null ? ' (Due: ${f['due']})' : ''}. Please settle on time.',
          );
        }
      }
    });
    return sent == 0 ? 'No students currently have pending fees.' : null;
  }

  @override
  Future<Rec> globalSearch(Session s, String query) async {
    final q = query.trim().toLowerCase();
    if (q.isEmpty) {
      return {
        'subjects': <Rec>[],
        'materials': <Rec>[],
        'assignments': <Rec>[],
        'notifications': <Rec>[],
        'timetable': <Rec>[],
        'exams': <Rec>[],
        'notices': <Rec>[],
        'calendar': <Rec>[],
        'students': <Rec>[],
      };
    }
    bool match(Rec r, List<String> keys) =>
        keys.any((k) => '${r[k] ?? ''}'.toLowerCase().contains(q));

    final db = await _db;
    if (s.role == 'student' && s.refId != null) {
      final st = (await db.query('students', where: 'id = ?', whereArgs: [s.refId])).first;
      final subs = await db.query('subjects', where: 'college_id = ? AND department_id = ?', whereArgs: [s.collegeId, st['department_id']]);
      final mats = await myMaterials(s);
      final asgs = await myAssignments(s);
      final notifs = await myNotifications(s);
      final tt = await myTimetable(s);
      final ex = await myExams(s);
      final news = await announcements(s);
      final cal = await myCalendar(s);
      return {
        'subjects': subs.where((r) => match(r, ['code', 'name'])).toList(),
        'materials': mats.where((r) => match(r, ['title', 'code', 'subject_name', 'category', 'unit_label', 'file_name'])).toList(),
        'assignments': asgs.where((r) => match(r, ['title', 'code', 'subject_name', 'description'])).toList(),
        'notifications': notifs.where((r) => match(r, ['title', 'body'])).toList(),
        'timetable': tt.where((r) => match(r, ['day_of_week', 'code', 'name', 'room', 'time_slot'])).toList(),
        'exams': ex.where((r) => match(r, ['code', 'name', 'exam_type', 'date', 'room'])).toList(),
        'notices': news.where((r) => match(r, ['title', 'body', 'category'])).toList(),
        'calendar': cal.where((r) => match(r, ['title', 'event_type', 'description', 'event_date'])).toList(),
        'students': <Rec>[], // Strict RBAC isolation: never expose classmate records in search
      };
    }

    _requireStaff(s);
    final subs = s.departmentId != null
        ? await db.query('subjects', where: 'college_id = ? AND department_id = ?', whereArgs: [s.collegeId, s.departmentId])
        : await db.query('subjects', where: 'college_id = ?', whereArgs: [s.collegeId]);
    final mats = await db.rawQuery(
      '''SELECT m.*, sb.code, sb.name AS subject_name FROM materials m
         JOIN subjects sb ON sb.id = m.subject_id WHERE m.college_id = ? ORDER BY m.created_at DESC''',
      [s.collegeId],
    );
    final asgs = await db.rawQuery(
      '''SELECT a.*, sb.code, sb.name AS subject_name FROM assignments a
         JOIN subjects sb ON sb.id = a.subject_id WHERE a.college_id = ? ORDER BY a.due_date''',
      [s.collegeId],
    );
    final ex = await db.rawQuery(
      '''SELECT e.*, COALESCE(e.room, 'Hall A') AS room, sb.code, sb.name FROM exams e
         JOIN subjects sb ON sb.id = e.subject_id WHERE e.college_id = ? ORDER BY e.date''',
      [s.collegeId],
    );
    final news = await announcements(s);
    final notifs = await myNotifications(s);
    final cal = await myCalendar(s);
    final stList = await students(s);
    return {
      'subjects': subs.where((r) => match(r, ['code', 'name'])).toList(),
      'materials': mats.where((r) => match(r, ['title', 'code', 'subject_name', 'category', 'unit_label', 'file_name'])).toList(),
      'assignments': asgs.where((r) => match(r, ['title', 'code', 'subject_name', 'description'])).toList(),
      'notifications': notifs.where((r) => match(r, ['title', 'body'])).toList(),
      'timetable': <Rec>[],
      'exams': ex.where((r) => match(r, ['code', 'name', 'exam_type', 'date', 'room'])).toList(),
      'notices': news.where((r) => match(r, ['title', 'body', 'category'])).toList(),
      'calendar': cal.where((r) => match(r, ['title', 'event_type', 'description', 'event_date'])).toList(),
      'students': stList.where((r) => match(r, ['name', 'register_number', 'dept_code'])).toList(),
    };
  }

  @override
  Future<String?> createSupportIssue(Session s, String category, String subject, String description) async {
    if (subject.trim().isEmpty || description.trim().isEmpty) {
      return 'Subject and description are required.';
    }
    await (await _db).insert('support_issues', {
      'user_id': s.userId,
      'role': s.role,
      'category': category.trim().isEmpty ? 'App Bug' : category.trim(),
      'subject': subject.trim(),
      'description': description.trim(),
      'status': 'open',
      'created_at': DateTime.now().toIso8601String(),
    });
    return null;
  }

  @override
  Future<List<Rec>> mySupportIssues(Session s) async => (await _db).query(
        'support_issues',
        where: 'user_id = ?',
        whereArgs: [s.userId],
        orderBy: 'id DESC',
      );

  @override
  Future<List<Rec>> facultyAssignments(Session s) async {
    _requireStaff(s);
    final db = await _db;
    return db.rawQuery(
      '''SELECT a.*, sb.code, sb.name AS subject_name
         FROM assignments a JOIN subjects sb ON sb.id = a.subject_id
         WHERE a.college_id = ? ${s.role == 'faculty' ? 'AND a.department_id = ?' : ''}
         ORDER BY a.due_date DESC, a.id DESC''',
      s.role == 'faculty' ? [s.collegeId, s.departmentId] : [s.collegeId],
    );
  }

  @override
  Future<List<Rec>> facultyMaterials(Session s) async {
    _requireStaff(s);
    final db = await _db;
    return db.rawQuery(
      '''SELECT m.*, sb.code, sb.name AS subject_name
         FROM materials m JOIN subjects sb ON sb.id = m.subject_id
         WHERE m.college_id = ? ${s.role == 'faculty' ? 'AND m.department_id = ?' : ''}
         ORDER BY m.id DESC''',
      s.role == 'faculty' ? [s.collegeId, s.departmentId] : [s.collegeId],
    );
  }

  @override
  Future<List<Rec>> facultyExams(Session s) async {
    _requireStaff(s);
    final db = await _db;
    return db.rawQuery(
      '''SELECT e.*, COALESCE(e.room, 'Hall A') AS room, sb.code, sb.name
         FROM exams e JOIN subjects sb ON sb.id = e.subject_id
         WHERE e.college_id = ? ${s.role == 'faculty' ? 'AND e.department_id = ?' : ''}
         ORDER BY e.date, e.id DESC''',
      s.role == 'faculty' ? [s.collegeId, s.departmentId] : [s.collegeId],
    );
  }

  @override
  Future<String?> issueCertificate(Session s, int studentId, String title, String category) async {
    await _requireModule(s, 'certificates');
    await _scopedStudent(s, studentId);
    await (await _db).insert('certificates', {
      'college_id': s.collegeId,
      'student_id': studentId,
      'title': title,
      'category': category,
      'issued_on': ymd(DateTime.now()),
      'reference_code': 'CERT-${DateTime.now().millisecondsSinceEpoch % 100000}',
      'issued_by': s.userId,
    });
    return null;
  }

  @override
  Future<List<List<String>>> report(Session s, String key, {int? departmentId, int? semester, List<String>? fields}) async {
    await _requireModule(s, 'templates');
    var list = await students(s);
    if (departmentId != null) list = list.where((r) => r['department_id'] == departmentId).toList();
    if (semester != null) list = list.where((r) => r['semester'] == semester).toList();

    final meta = kReportTemplates.firstWhere((t) => t.key == key);
    final out = <List<String>>[meta.fields];
    switch (key) {
      case 'students':
      case 'student_list':
        for (final r in list) {
          out.add(key == 'students'
              ? ['${r['register_number']}', '${r['name']}', '${r['dept_code']}', '${r['semester']}', '${r['academic_year']}', '${r['mobile'] ?? ''}']
              : ['${r['register_number']}', '${r['name']}', '${r['dept_code']}', '${r['semester']}', r['user_id'] == null ? 'Pending' : 'Active']);
        }
      case 'attendance_daily':
        final today = await attendanceOn(s, ymd(DateTime.now()));
        for (final r in list) {
          out.add(['${r['register_number']}', '${r['name']}', '${r['dept_code']}', ymd(DateTime.now()), today[r['id']] ?? 'Not marked']);
        }
      case 'attendance_pct':
        for (final r in list) {
          final a = await _attendance(r['id'] as int, s.collegeId);
          out.add(['${r['register_number']}', '${r['name']}', '${a['total']}', '${a['present']}', '${a['absent']}', '${a['leave']}', '${a['od']}', '${a['halfDay']}', '${(a['pct'] as double).toStringAsFixed(1)}%']);
        }
      case 'fees':
        for (final r in list) {
          final f = await _fees(r['id'] as int);
          out.add(['${r['register_number']}', '${r['name']}', '${f['total']}', '${f['paid']}', '${f['pending']}', '${f['due'] ?? ''}']);
        }
      case 'arrears':
        for (final r in list) {
          for (final a in await _arrears(r['id'] as int)) {
            out.add(['${r['register_number']}', '${r['name']}', '${a['code']}', '${a['name']}', '${a['semester']}', '${a['status']}']);
          }
        }
      case 'marks':
      case 'semester_results':
        for (final r in list) {
          for (final m in await _marks(r['id'] as int)) {
            if (key == 'semester_results' && !'${m['assessment']}'.toLowerCase().contains('semester')) continue;
            out.add(key == 'marks'
                ? ['${r['register_number']}', '${r['name']}', '${m['code']} ${m['name']}', '${m['assessment']}', '${m['marks']}', '${m['max_marks']}']
                : ['${r['register_number']}', '${r['name']}', '${m['code']}', '${m['name']}', '${m['marks']}', '${m['max_marks']}', (m['marks'] as int) >= ((m['max_marks'] as int) * 0.5) ? 'PASS' : 'RA']);
          }
        }
      case 'exam_timetable':
        final db = await _db;
        final ex = await db.rawQuery(
          'SELECT d.code AS dept_code, e.semester, e.exam_type, e.date, e.session, sb.code, sb.name FROM exams e JOIN subjects sb ON sb.id = e.subject_id JOIN departments d ON d.id = e.department_id WHERE e.college_id = ? ORDER BY e.date',
          [s.collegeId],
        );
        for (final e in ex) {
          out.add(['${e['dept_code']}', '${e['semester']}', '${e['exam_type']}', '${e['date']}', '${e['session']}', '${e['code']} ${e['name']}']);
        }
      case 'staff_details':
        final db = await _db;
        final fac = await db.rawQuery(
          'SELECT f.*, d.code AS dept_code FROM faculty f JOIN departments d ON d.id = f.department_id WHERE f.college_id = ? ORDER BY f.staff_id',
          [s.collegeId],
        );
        for (final f in fac) {
          out.add(['${f['staff_id']}', '${f['name']}', '${f['dept_code']}', '${f['mobile']}', f['is_advisor'] == 1 ? 'Yes' : 'No', f['user_id'] == null ? 'Pending' : 'Active']);
        }
      case 'department_details':
        for (final d in await departments(s.collegeId)) {
          out.add(['${d['code']}', '${d['name']}', '${d['hod_name'] ?? 'Unassigned'}', '-', '-']);
        }
      case 'custom_report':
        for (final r in list) {
          final a = await _attendance(r['id'] as int, s.collegeId);
          final f = await _fees(r['id'] as int);
          final arr = (await _arrears(r['id'] as int)).where((x) => x['status'] == 'pending').length;
          out.add(['${r['register_number']}', '${r['name']}', '${r['dept_code']}', '${r['semester']}', '${(a['pct'] as double).toStringAsFixed(1)}%', '${f['pending']}', '$arr']);
        }
    }
    if (fields != null && fields.isNotEmpty) {
      final idx = fields.map((f) => meta.fields.indexOf(f)).where((i) => i >= 0).toList();
      if (idx.isNotEmpty) {
        return [for (final row in out) [for (final i in idx) row[i]]];
      }
    }
    return out;
  }

  @override
  Future<List<Rec>> facultyList(Session s) async {
    _requireAdmin(s);
    return (await _db).rawQuery(
      '''SELECT f.*, d.code AS dept_code FROM faculty f
         JOIN departments d ON d.id = f.department_id WHERE f.college_id = ? ORDER BY d.code, f.staff_id''',
      [s.collegeId],
    );
  }

  @override
  Future<String?> addDepartment(Session s, String name, String code, String hod) async {
    _requireAdmin(s);
    if (name.isEmpty || code.isEmpty) return 'Department name and code are required.';
    final db = await _db;
    final dup = await db.query('departments', where: 'college_id = ? AND UPPER(code) = ?', whereArgs: [s.collegeId, code.toUpperCase()]);
    if (dup.isNotEmpty) return 'Department code already exists.';
    await db.transaction((txn) async {
      final id = await txn.insert('departments', {'college_id': s.collegeId, 'name': name, 'code': code.toUpperCase(), 'hod_name': hod.isEmpty ? null : hod});
      await _audit(txn, s, 'department.add', 'department', id, code);
    });
    return null;
  }

  @override
  Future<String?> setHod(Session s, int departmentId, String hod) async {
    _requireAdmin(s);
    final n = await (await _db).update('departments', {'hod_name': hod}, where: 'id = ? AND college_id = ?', whereArgs: [departmentId, s.collegeId]);
    return n == 0 ? 'Department not found.' : null;
  }

  @override
  Future<String?> addFaculty(Session s, String staffId, String name, String mobile, String deptCode, bool advisor) async {
    _requireAdmin(s);
    if (staffId.isEmpty || name.isEmpty) return 'Staff ID and name are required.';
    if (!RegExp(r'^\d{10}$').hasMatch(mobile)) return 'Mobile number must be 10 digits.';
    final db = await _db;
    final dept = await db.query('departments', where: 'college_id = ? AND UPPER(code) = ?', whereArgs: [s.collegeId, deptCode.toUpperCase()]);
    if (dept.isEmpty) return 'Department code "$deptCode" not found.';
    final dup = await db.query('faculty', where: 'college_id = ? AND staff_id = ?', whereArgs: [s.collegeId, staffId]);
    if (dup.isNotEmpty) return 'Staff ID already exists.';
    await db.transaction((txn) async {
      final id = await txn.insert('faculty', {
        'college_id': s.collegeId,
        'department_id': dept.first['id'],
        'staff_id': staffId,
        'name': name,
        'mobile': mobile,
        'is_advisor': advisor ? 1 : 0,
      });
      for (final mod in kAllFacultyModules) {
        await txn.insert('faculty_permissions', {'college_id': s.collegeId, 'faculty_id': id, 'module_key': mod, 'allowed': 1});
      }
      await _audit(txn, s, 'faculty.add', 'faculty', id, staffId);
    });
    return null;
  }

  @override
  Future<String?> setFacultyPermissions(Session s, int facultyId, List<String> allowedModules) async {
    _requireAdmin(s);
    final db = await _db;
    final fac = await db.query('faculty', where: 'id = ? AND college_id = ?', whereArgs: [facultyId, s.collegeId]);
    if (fac.isEmpty) throw AccessDenied('Faculty member is outside your college.');
    final set = allowedModules.toSet();
    await db.transaction((txn) async {
      for (final mod in kAllFacultyModules) {
        await txn.insert(
          'faculty_permissions',
          {'college_id': s.collegeId, 'faculty_id': facultyId, 'module_key': mod, 'allowed': set.contains(mod) ? 1 : 0},
          conflictAlgorithm: ConflictAlgorithm.replace,
        );
      }
      await _audit(txn, s, 'faculty.permissions', 'faculty', facultyId, '${allowedModules.length} modules');
    });
    return null;
  }

  @override
  Future<AttendancePolicy> getAttendancePolicy(int collegeId) async {
    final rows = await (await _db).query('college_settings', where: 'college_id = ?', whereArgs: [collegeId]);
    return AttendancePolicy.fromRow(rows.isEmpty ? null : rows.first);
  }

  @override
  Future<String?> updateAttendancePolicy(Session s, AttendancePolicy policy) async {
    _requireAdmin(s);
    final db = await _db;
    await db.transaction((txn) async {
      await txn.insert(
        'college_settings',
        {
          'college_id': s.collegeId,
          'leave_counts_as_present': policy.leaveCountsAsPresent ? 1 : 0,
          'od_counts_as_present': policy.odCountsAsPresent ? 1 : 0,
          'half_day_weight': policy.halfDayWeight,
        },
        conflictAlgorithm: ConflictAlgorithm.replace,
      );
      await _audit(txn, s, 'policy.attendance', 'college', s.collegeId, 'leave=${policy.leaveCountsAsPresent}');
    });
    return null;
  }

  @override
  Future<List<Rec>> auditLog(Session s) async {
    _requireAdmin(s);
    return (await _db).rawQuery(
      '''SELECT a.*, u.display_name AS actor FROM audit_logs a
         JOIN users u ON u.id = a.actor_user_id
         WHERE u.college_id = ? ORDER BY a.id DESC LIMIT 100''',
      [s.collegeId],
    );
  }
}
