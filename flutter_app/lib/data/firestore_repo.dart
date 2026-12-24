import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'firebase_config_ref.dart';
import 'repository.dart';
import 'sqlite_repo.dart';

/// Cloud Firestore + Firebase Auth implementation of [CollegeRepo].
/// Uses the provisioned named Cloud Firestore database (`kFirestoreDatabaseId`)
/// and pairs 1:1 with `/firestore.rules` (zero composite indexes, dynamic staff setup,
/// and atomic 3-field student verification).
class FirestoreRepo implements CollegeRepo {
  FirebaseFirestore get _fs => smartByteFirestore();
  FirebaseAuth get _auth => FirebaseAuth.instance;

  void _requireStudent(Session s) {
    if (s.role != 'student' || s.studentDocId.isEmpty) throw AccessDenied();
  }

  void _requireStaff(Session s) {
    if (s.role != 'faculty' && s.role != 'admin') throw AccessDenied();
  }

  void _requireAdmin(Session s) {
    if (s.role != 'admin') throw AccessDenied('Only College Admin can do this.');
  }

  String _staffUid(Session s) => s.uid.isNotEmpty ? s.uid : (_auth.currentUser?.uid ?? '');

  Future<void> _audit(Session s, String action, String? type, String? targetId, String detail) async {
    final uid = _staffUid(s);
    if (uid.isEmpty || s.collegeKey.isEmpty) return;
    await _fs.collection('audit_logs').add({
      'createdBy': uid,
      'collegeKey': s.collegeKey,
      'actorName': s.name,
      'action': action,
      if (type != null) 'targetType': type,
      if (targetId != null) 'targetId': targetId,
      'detail': detail.length > 300 ? detail.substring(0, 300) : detail,
      'createdAt': FieldValue.serverTimestamp(),
    });
  }

  Future<String> _resolveStudentDocId(Session s, int studentId) async {
    final list = await students(s);
    final match = list.where((r) => r['id'] == studentId);
    if (match.isEmpty) throw AccessDenied('Student is outside your assigned college / department.');
    return '${match.first['register_number']}';
  }

  Session _sessionFromUserDoc(String uid, String email, Map<String, dynamic> d) {
    final role = '${d['role'] ?? 'staff'}' == 'student'
        ? 'student'
        : ('${d['role'] ?? 'staff'}' == 'admin' ? 'admin' : 'faculty');
    final stuId = '${d['studentId'] ?? ''}';
    return Session(
      userId: uid.hashCode,
      role: role,
      collegeId: '${d['collegeKey'] ?? ''}'.hashCode,
      departmentId: '${d['departmentLower'] ?? ''}'.isEmpty ? null : '${d['departmentLower']}'.hashCode,
      refId: stuId.isEmpty ? null : stuId.hashCode,
      name: '${d['name'] ?? 'User'}',
      uid: uid,
      email: email,
      staffId: '${d['staffId'] ?? ''}',
      collegeName: '${d['collegeName'] ?? ''}',
      collegeKey: '${d['collegeKey'] ?? ''}',
      department: '${d['department'] ?? ''}',
      departmentLower: '${d['departmentLower'] ?? ''}',
      hodName: '${d['hodName'] ?? ''}',
      advisorName: '${d['advisorName'] ?? ''}',
      studentDocId: stuId,
      setupComplete: d['setupComplete'] == true,
    );
  }

  @override
  Future<void> signOut() async => _auth.signOut();

  @override
  Future<Session?> login(String mobile, String password, String role) async {
    final email = mobile.contains('@') ? mobile.trim() : '${mobile.trim()}@smartbyte.local';
    final cred = await _auth.signInWithEmailAndPassword(email: email, password: password);
    final user = cred.user;
    if (user == null) return null;
    final snap = await _fs.collection('users').doc(user.uid).get();
    if (!snap.exists) return null;
    final session = _sessionFromUserDoc(user.uid, user.email ?? email, snap.data()!);
    if (session.role != role) return null;
    return session;
  }

  @override
  Future<Session?> signInStaffWithEmail(
    String email,
    String password, {
    bool createAccount = false,
    String? name,
    String? staffId,
  }) async {
    final cleanEmail = email.trim();
    final UserCredential cred = createAccount
        ? await _auth.createUserWithEmailAndPassword(email: cleanEmail, password: password)
        : await _auth.signInWithEmailAndPassword(email: cleanEmail, password: password);
    final user = cred.user;
    if (user == null) return null;
    if (createAccount && (name ?? '').trim().isNotEmpty) {
      await user.updateDisplayName(name!.trim());
    }
    final snap = await _fs.collection('users').doc(user.uid).get();
    if (snap.exists) {
      return _sessionFromUserDoc(user.uid, user.email ?? cleanEmail, snap.data()!);
    }
    final cleanName = (name ?? '').trim().isNotEmpty ? name!.trim() : (user.displayName ?? 'Faculty');
    final cleanStaffId = (staffId ?? '').trim().toUpperCase();
    await _fs.collection('users').doc(user.uid).set({
      'uid': user.uid,
      'role': 'staff',
      'name': cleanName,
      'email': user.email ?? cleanEmail,
      if (cleanStaffId.isNotEmpty) 'staffId': cleanStaffId,
      'setupComplete': false,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    return Session(
      userId: user.uid.hashCode,
      role: 'faculty',
      collegeId: 0,
      departmentId: null,
      refId: null,
      name: cleanName,
      uid: user.uid,
      email: user.email ?? cleanEmail,
      staffId: cleanStaffId,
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
    final uid = _staffUid(s);
    final cleanName = name.trim();
    final cleanStaffId = staffId.trim().toUpperCase();
    final cleanCollege = collegeName.trim();
    final collegeKey = toSlugKey(cleanCollege);
    final cleanDept = department.trim();
    final deptLower = normalizeText(cleanDept);
    final cleanHod = hodName.trim();
    final hodLower = normalizeText(cleanHod);
    final cleanAdvisor = advisorName.trim();
    final advisorLower = normalizeText(cleanAdvisor);

    final userRef = _fs.collection('users').doc(uid);
    final existing = await userRef.get();
    final payload = <String, dynamic>{
      'name': cleanName,
      'staffId': cleanStaffId,
      'collegeName': cleanCollege,
      'collegeKey': collegeKey,
      'department': cleanDept,
      'departmentLower': deptLower,
      'hodName': cleanHod,
      'hodNameLower': hodLower,
      'advisorName': cleanAdvisor,
      'advisorNameLower': advisorLower,
      'setupComplete': true,
      'updatedAt': FieldValue.serverTimestamp(),
    };
    if (existing.exists) {
      await userRef.update(payload);
      final stSnap = await _fs.collection('students').where('createdBy', isEqualTo: uid).limit(100).get();
      if (stSnap.docs.isNotEmpty) {
        final batch = _fs.batch();
        for (final doc in stSnap.docs) {
          batch.update(doc.reference, {
            'collegeName': cleanCollege,
            'collegeKey': collegeKey,
            'department': cleanDept,
            'departmentLower': deptLower,
            'hodName': cleanHod,
            'hodNameLower': hodLower,
            'facultyName': cleanName,
            'advisorName': cleanAdvisor,
            'advisorNameLower': advisorLower,
            'updatedAt': FieldValue.serverTimestamp(),
          });
          batch.update(_fs.collection('department_directory').doc(doc.id), {
            'studentId': doc.id,
            'name': '${doc.data()['name'] ?? ''}',
            'createdBy': uid,
            'collegeKey': collegeKey,
            'departmentLower': deptLower,
            'updatedAt': FieldValue.serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } else {
      await userRef.set({
        'uid': uid,
        'role': 'staff',
        'email': _auth.currentUser?.email ?? s.email,
        'createdAt': FieldValue.serverTimestamp(),
        ...payload,
      });
    }

    return s.copyWith(
      role: 'faculty',
      uid: uid,
      collegeId: collegeKey.hashCode,
      departmentId: deptLower.hashCode,
      name: cleanName,
      staffId: cleanStaffId,
      collegeName: cleanCollege,
      collegeKey: collegeKey,
      department: cleanDept,
      departmentLower: deptLower,
      hodName: cleanHod,
      advisorName: cleanAdvisor,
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
    final user = _auth.currentUser;
    final uid = user?.uid ?? s.uid;
    if (uid.isEmpty) {
      throw StudentVerificationException('Sign in first to verify your student record.');
    }
    final reg = normalizeRegisterNumber(registerNumber);
    final advLower = normalizeText(advisorName);
    final deptLower = normalizeText(department);
    final hodLower = normalizeText(hodName);
    if (reg.isEmpty || advLower.isEmpty || deptLower.isEmpty || hodLower.isEmpty) {
      throw StudentVerificationException('Register Number, Class Advisor, Department, and HOD are all required.');
    }

    final stRef = _fs.collection('students').doc(reg);
    final stSnap = await stRef.get();
    if (!stSnap.exists) {
      throw StudentVerificationException('No student record found for Register Number "$reg". Contact your staff.');
    }
    final st = stSnap.data()!;
    if (st['advisorNameLower'] != advLower || st['departmentLower'] != deptLower || st['hodNameLower'] != hodLower) {
      throw StudentVerificationException(
        'Class Advisor Name, Department Name, and HOD Name do not match the staff-entered record.',
      );
    }

    final linkedUid = st['linkedUid'] as String?;
    if (st['accountLinked'] == true && linkedUid != null && linkedUid != uid) {
      throw StudentVerificationException('This Register Number is already linked to another account.');
    }

    final userRef = _fs.collection('users').doc(uid);
    final userSnap = await userRef.get();
    final batch = _fs.batch();

    if (st['accountLinked'] != true) {
      batch.update(stRef, {
        'accountLinked': true,
        'linkedUid': uid,
        'verifyAdvisorLower': advLower,
        'verifyDepartmentLower': deptLower,
        'verifyHodLower': hodLower,
        'updatedAt': FieldValue.serverTimestamp(),
      });
    } else {
      batch.update(stRef, {
        'verifyAdvisorLower': advLower,
        'verifyDepartmentLower': deptLower,
        'verifyHodLower': hodLower,
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }

    if (!userSnap.exists) {
      batch.set(userRef, {
        'uid': uid,
        'role': 'student',
        'name': '${st['name'] ?? 'Student'}',
        'email': user?.email ?? s.email,
        'studentId': reg,
        'collegeName': '${st['collegeName'] ?? ''}',
        'collegeKey': '${st['collegeKey'] ?? ''}',
        'department': '${st['department'] ?? ''}',
        'departmentLower': '${st['departmentLower'] ?? ''}',
        'hodName': '${st['hodName'] ?? ''}',
        'hodNameLower': '${st['hodNameLower'] ?? ''}',
        'advisorName': '${st['advisorName'] ?? ''}',
        'advisorNameLower': '${st['advisorNameLower'] ?? ''}',
        'setupComplete': true,
        'createdAt': FieldValue.serverTimestamp(),
        'updatedAt': FieldValue.serverTimestamp(),
      });
    }

    await batch.commit();
    return Session(
      userId: uid.hashCode,
      role: 'student',
      collegeId: '${st['collegeKey'] ?? ''}'.hashCode,
      departmentId: '${st['departmentLower'] ?? ''}'.hashCode,
      refId: reg.hashCode,
      name: '${st['name'] ?? 'Student'}',
      uid: uid,
      email: user?.email ?? s.email,
      collegeName: '${st['collegeName'] ?? ''}',
      collegeKey: '${st['collegeKey'] ?? ''}',
      department: '${st['department'] ?? ''}',
      departmentLower: '${st['departmentLower'] ?? ''}',
      hodName: '${st['hodName'] ?? ''}',
      advisorName: '${st['advisorName'] ?? ''}',
      studentDocId: reg,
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
    final cleanEmail = email.trim();
    final cred = createAccount
        ? await _auth.createUserWithEmailAndPassword(email: cleanEmail, password: password)
        : await _auth.signInWithEmailAndPassword(email: cleanEmail, password: password);
    final user = cred.user!;
    final tempSession = Session(
      userId: user.uid.hashCode,
      role: 'student',
      collegeId: 0,
      departmentId: null,
      refId: null,
      name: user.displayName ?? cleanEmail,
      uid: user.uid,
      email: user.email ?? cleanEmail,
    );
    return verifyStudentThreeFields(
      tempSession,
      registerNumber: registerNumber,
      advisorName: advisorName,
      department: department,
      hodName: hodName,
    );
  }

  @override
  Future<List<Rec>> colleges() async => [];

  @override
  Future<List<Rec>> departments(int collegeId) async => [];

  @override
  Future<Rec> studentHome(Session s) async {
    _requireStudent(s);
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data() ?? {};
    final mates = await _fs
        .collection('department_directory')
        .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
        .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
        .limit(200)
        .get();
    return {
      'college': '${st['collegeName'] ?? s.collegeName}',
      'department': '${st['department'] ?? s.department}',
      'hod': '${st['hodName'] ?? s.hodName}',
      'advisor': '${st['advisorName'] ?? s.advisorName}',
      'semester': st['semester'] ?? 1,
      'studentCount': mates.docs.length,
      'departmentCount': 1,
      'facultyCount': 1,
    };
  }

  @override
  Future<Rec> myProfile(Session s) async {
    _requireStudent(s);
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data() ?? {};
    final home = await studentHome(s);
    final mates = await _fs
        .collection('department_directory')
        .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
        .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
        .limit(200)
        .get();
    final names = mates.docs.map((d) => '${d.data()['name'] ?? ''}').where((n) => n.isNotEmpty).toList()..sort();
    return {
      'register_number': '${st['registerNumber'] ?? s.studentDocId}',
      'name': '${st['name'] ?? s.name}',
      'academic_year': '${st['academicYear'] ?? ''}',
      'mobile': '${st['mobile'] ?? ''}',
      ...home,
      'classmates': names,
    };
  }

  @override
  Future<List<Rec>> announcements(Session s) async {
    final List<QueryDocumentSnapshot<Map<String, dynamic>>> docs = [];
    if (s.role == 'student' && s.studentDocId.isNotEmpty) {
      final st = (await _fs.collection('students').doc(s.studentDocId).get()).data();
      if (st != null) {
        final deptQ = await _fs
            .collection('announcements')
            .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
            .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
            .limit(50)
            .get();
        final colQ = await _fs
            .collection('announcements')
            .where('collegeKey', isEqualTo: '${st['collegeKey'] ?? ''}')
            .where('scope', isEqualTo: 'college')
            .limit(50)
            .get();
        docs..addAll(deptQ.docs)..addAll(colQ.docs);
      }
    } else if (s.role == 'faculty' && _staffUid(s).isNotEmpty) {
      final deptQ = await _fs.collection('announcements').where('createdBy', isEqualTo: _staffUid(s)).limit(50).get();
      docs.addAll(deptQ.docs);
      if (s.collegeKey.isNotEmpty) {
        final colQ = await _fs
            .collection('announcements')
            .where('collegeKey', isEqualTo: s.collegeKey)
            .where('scope', isEqualTo: 'college')
            .limit(50)
            .get();
        docs.addAll(colQ.docs);
      }
    } else if (s.role == 'admin') {
      final q = await _fs.collection('announcements').limit(80).get();
      docs.addAll(q.docs);
    }

    final seen = <String>{};
    final out = <Rec>[];
    for (final doc in docs) {
      if (!seen.add(doc.id)) continue;
      final d = doc.data();
      final ts = d['createdAt'];
      final iso = ts is Timestamp ? ts.toDate().toIso8601String() : DateTime.now().toIso8601String();
      out.add({
        'id': doc.id.hashCode,
        'docId': doc.id,
        'department_id': d['scope'] == 'college' ? null : 1,
        'category': '${d['category'] ?? 'Academic'}',
        'target_section': '${d['targetSection'] ?? 'All'}',
        'title': '${d['title'] ?? ''}',
        'body': '${d['body'] ?? ''}',
        'published_by': '${d['publishedBy'] ?? ''}',
        'created_at': iso,
      });
    }
    out.sort((a, b) => '${b['created_at']}'.compareTo('${a['created_at']}'));
    return out;
  }

  @override
  Future<Rec> myAttendance(Session s) async {
    _requireStudent(s);
    final q = await _fs.collection('students').doc(s.studentDocId).collection('attendance').limit(180).get();
    final rows = q.docs.map((d) => <String, Object?>{'date': '${d.data()['date'] ?? d.id}', 'status': '${d.data()['status'] ?? 'P'}'}).toList()
      ..sort((a, b) => '${b['date']}'.compareTo('${a['date']}'));
    final policy = await getAttendancePolicy(s.collegeId, collegeKey: s.collegeKey);
    return computeAttendanceStats(rows, policy);
  }

  @override
  Future<Rec> myFees(Session s) async {
    _requireStudent(s);
    final stRef = _fs.collection('students').doc(s.studentDocId);
    final f = (await stRef.collection('fees').doc('summary').get()).data();
    final p = await stRef.collection('payments').limit(60).get();
    final pays = p.docs.map((d) => <String, Object?>{'amount': d.data()['amount'] ?? 0, 'paid_on': d.data()['paidOn'] ?? '', 'note': d.data()['note'] ?? ''}).toList()
      ..sort((a, b) => '${b['paid_on']}'.compareTo('${a['paid_on']}'));
    final paid = pays.fold<int>(0, (acc, r) => acc + ((r['amount'] as num?)?.toInt() ?? 0));
    final total = (f?['total'] as num?)?.toInt() ?? 0;
    return {'total': total, 'paid': paid, 'pending': total - paid, 'due': f?['dueDate'], 'payments': pays};
  }

  @override
  Future<List<Rec>> myArrears(Session s) async {
    _requireStudent(s);
    final q = await _fs.collection('students').doc(s.studentDocId).collection('arrears').limit(60).get();
    return q.docs.map((d) => <String, Object?>{'id': d.id.hashCode, ...d.data()}).toList();
  }

  @override
  Future<List<Rec>> myMarks(Session s) async {
    _requireStudent(s);
    final q = await _fs.collection('students').doc(s.studentDocId).collection('marks').limit(80).get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'semester': d.data()['semester'] ?? 1,
              'max_marks': d.data()['maxMarks'] ?? 100,
              ...d.data(),
            })
        .toList();
  }

  @override
  Future<List<Rec>> myExams(Session s) async {
    _requireStudent(s);
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data() ?? {};
    final q = await _fs
        .collection('exams')
        .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
        .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
        .limit(80)
        .get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'docId': d.id,
              'semester': d.data()['semester'] ?? 1,
              'room': d.data()['room'] ?? 'Hall A',
              'exam_type': d.data()['examType'] ?? '',
              ...d.data(),
            })
        .toList()
      ..sort((a, b) => '${a['date']}'.compareTo('${b['date']}'));
  }

  @override
  Future<List<Rec>> myLeaves(Session s) async {
    _requireStudent(s);
    final q = await _fs.collection('students').doc(s.studentDocId).collection('leaves').limit(50).get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'leave_doc_id': d.id,
              'student_doc_id': s.studentDocId,
              'from_date': d.data()['fromDate'] ?? '',
              'to_date': d.data()['toDate'] ?? '',
              ...d.data(),
            })
        .toList()
      ..sort((a, b) => '${b['from_date']}'.compareTo('${a['from_date']}'));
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
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data();
    if (st == null) return 'Student record not found.';
    await _fs.collection('students').doc(s.studentDocId).collection('leaves').add({
      'studentId': s.studentDocId,
      'studentUid': _staffUid(s),
      'studentName': s.name,
      'registerNumber': s.studentDocId,
      'createdBy': '${st['createdBy'] ?? ''}',
      'collegeKey': '${st['collegeKey'] ?? ''}',
      'departmentLower': '${st['departmentLower'] ?? ''}',
      'fromDate': fromDate.trim(),
      'toDate': toDate.trim(),
      'reason': reason.trim(),
      'status': 'pending',
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': '${st['createdBy'] ?? ''}',
      'collegeKey': '${st['collegeKey'] ?? ''}',
      'departmentLower': '${st['departmentLower'] ?? ''}',
      'studentId': s.studentDocId,
      'targetRole': 'faculty',
      'notifType': 'leave_request',
      'title': 'New Leave Request: ${s.name}',
      'body': '${s.studentDocId} (${fromDate.trim()} to ${toDate.trim()}): ${reason.trim()}',
      'createdAt': FieldValue.serverTimestamp(),
    });
    return null;
  }

  @override
  Future<List<Rec>> myTimetable(Session s) async {
    _requireStudent(s);
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data() ?? {};
    final q = await _fs
        .collection('timetables')
        .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
        .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
        .limit(100)
        .get();
    return q.docs
        .map((d) => <String, Object?>{
              'day_of_week': d.data()['dayOfWeek'] ?? '',
              'period_number': d.data()['periodNumber'] ?? 1,
              'time_slot': d.data()['timeSlot'] ?? '',
              'code': d.data()['subjectCode'] ?? '',
              'name': d.data()['subjectName'] ?? '',
              'room': d.data()['room'] ?? '',
            })
        .toList();
  }

  @override
  Future<List<Rec>> myAssignments(Session s) async {
    _requireStudent(s);
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data() ?? {};
    final q = await _fs
        .collection('assignments')
        .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
        .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
        .limit(80)
        .get();
    final out = <Rec>[];
    for (final d in q.docs) {
      final subSnap = await d.reference.collection('submissions').doc(s.studentDocId).get();
      final subData = subSnap.data();
      out.add(<String, Object?>{
        'id': d.id.hashCode,
        'docId': d.id,
        'code': d.data()['subjectCode'] ?? '',
        'subject_name': d.data()['subjectName'] ?? '',
        'due_date': d.data()['dueDate'] ?? '',
        'attachment_name': d.data()['attachmentName'] ?? '',
        'submitted_file': subData?['fileName'],
        'submission_text': subData?['submissionText'],
        'submission_status': subData?['status'],
        'awarded_marks': subData?['marks'],
        'max_marks': subData?['maxMarks'],
        'eval_remarks': subData?['remarks'],
        ...d.data(),
      });
    }
    return out;
  }

  @override
  Future<List<Rec>> myMaterials(Session s) async {
    _requireStudent(s);
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data() ?? {};
    final q = await _fs
        .collection('materials')
        .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
        .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
        .limit(80)
        .get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'docId': d.id,
              'code': d.data()['subjectCode'] ?? '',
              'subject_name': d.data()['subjectName'] ?? '',
              'file_type': d.data()['fileType'] ?? '',
              'file_name': d.data()['fileName'] ?? '',
              'category': d.data()['category'] ?? 'Material',
              'unit_label': d.data()['unitLabel'] ?? 'General',
              'summary': d.data()['summary'] ?? '',
              ...d.data(),
            })
        .toList();
  }

  @override
  Future<List<Rec>> myCertificates(Session s) async {
    _requireStudent(s);
    final q = await _fs.collection('students').doc(s.studentDocId).collection('certificates').limit(60).get();
    return q.docs
        .map((d) => <String, Object?>{'issued_on': d.data()['issuedOn'] ?? '', 'reference_code': d.data()['referenceCode'] ?? '', ...d.data()})
        .toList();
  }

  @override
  Future<List<Rec>> myCalendar(Session s) async {
    if (s.studentDocId.isEmpty && s.role != 'faculty') return [];
    final createdBy = s.role == 'student'
        ? '${(await _fs.collection('students').doc(s.studentDocId).get()).data()?['createdBy'] ?? ''}'
        : _staffUid(s);
    final deptLower = s.role == 'student'
        ? '${(await _fs.collection('students').doc(s.studentDocId).get()).data()?['departmentLower'] ?? ''}'
        : s.departmentLower;
    final q = await _fs.collection('calendar_events').where('createdBy', isEqualTo: createdBy).where('departmentLower', isEqualTo: deptLower).limit(80).get();
    return q.docs.map((d) => <String, Object?>{'event_date': d.data()['eventDate'] ?? '', 'event_type': d.data()['eventType'] ?? '', ...d.data()}).toList();
  }

  @override
  Future<List<Rec>> myNotifications(Session s) async {
    final out = <Rec>[];
    if (s.role == 'student' && s.studentDocId.isNotEmpty) {
      final st = (await _fs.collection('students').doc(s.studentDocId).get()).data();
      if (st != null) {
        final q = await _fs
            .collection('notifications')
            .where('createdBy', isEqualTo: '${st['createdBy'] ?? ''}')
            .where('departmentLower', isEqualTo: '${st['departmentLower'] ?? ''}')
            .limit(80)
            .get();
        for (final d in q.docs) {
          final data = d.data();
          final role = '${data['targetRole'] ?? 'student'}';
          final targetStu = data['studentId'] as String?;
          if (role != 'student') continue;
          if (targetStu != null && targetStu.isNotEmpty && targetStu != s.studentDocId) continue;
          final ts = data['createdAt'];
          final iso = ts is Timestamp ? ts.toDate().toIso8601String() : DateTime.now().toIso8601String();
          out.add({
            'id': d.id.hashCode,
            'title': '${data['title'] ?? ''}',
            'body': '${data['body'] ?? ''}',
            'notif_type': '${data['notifType'] ?? 'general'}',
            'created_at': iso,
          });
        }
      }
    } else if (s.role == 'faculty' && _staffUid(s).isNotEmpty) {
      final q = await _fs.collection('notifications').where('createdBy', isEqualTo: _staffUid(s)).limit(80).get();
      for (final d in q.docs) {
        final data = d.data();
        final ts = data['createdAt'];
        final iso = ts is Timestamp ? ts.toDate().toIso8601String() : DateTime.now().toIso8601String();
        out.add({
          'id': d.id.hashCode,
          'title': '${data['title'] ?? ''}',
          'body': '${data['body'] ?? ''}',
          'notif_type': '${data['notifType'] ?? 'general'}',
          'created_at': iso,
        });
      }
    }
    final news = await announcements(s);
    for (final a in news) {
      out.add({
        'id': a['id'],
        'title': '[Notice] ${a['title']}',
        'body': a['body'],
        'notif_type': 'announcement',
        'created_at': a['created_at'],
      });
    }
    out.sort((a, b) => '${b['created_at']}'.compareTo('${a['created_at']}'));
    return out;
  }

  @override
  Future<List<Rec>> myExtraInfo(Session s) async {
    if (s.studentDocId.isEmpty && s.role != 'faculty') return [];
    final createdBy = s.role == 'student'
        ? '${(await _fs.collection('students').doc(s.studentDocId).get()).data()?['createdBy'] ?? ''}'
        : _staffUid(s);
    final deptLower = s.role == 'student'
        ? '${(await _fs.collection('students').doc(s.studentDocId).get()).data()?['departmentLower'] ?? ''}'
        : s.departmentLower;
    final q = await _fs.collection('extra_info').where('createdBy', isEqualTo: createdBy).where('departmentLower', isEqualTo: deptLower).limit(60).get();
    return q.docs.map((d) => <String, Object?>{...d.data()}).toList();
  }

  @override
  Future<List<Rec>> students(Session s) async {
    _requireStaff(s);
    final q = s.role == 'admin'
        ? await _fs.collection('students').limit(200).get()
        : await _fs.collection('students').where('createdBy', isEqualTo: _staffUid(s)).limit(200).get();
    final out = q.docs.map((doc) {
      final d = doc.data();
      final reg = '${d['registerNumber'] ?? doc.id}';
      return <String, Object?>{
        'id': reg.hashCode,
        'register_number': reg,
        'name': '${d['name'] ?? ''}',
        'dept_code': '${d['department'] ?? ''}',
        'semester': d['semester'] ?? 1,
        'academic_year': '${d['academicYear'] ?? ''}',
        'mobile': '${d['mobile'] ?? ''}',
        'user_id': d['accountLinked'] == true ? 1 : null,
        'college_name': '${d['collegeName'] ?? ''}',
        'hod_name': '${d['hodName'] ?? ''}',
        'advisor_name': '${d['advisorName'] ?? ''}',
      };
    }).toList();
    out.sort((a, b) => '${a['register_number']}'.compareTo('${b['register_number']}'));
    return out;
  }

  @override
  Future<Rec> facultyHome(Session s) async {
    _requireStaff(s);
    return {
      'college': s.collegeName,
      'department': s.department,
      'hod': s.hodName,
      'advisor': s.advisorName,
      'staffId': s.staffId,
      'isAdvisor': s.advisorName.isNotEmpty,
      'studentCount': (await students(s)).length,
    };
  }

  @override
  Future<AttendancePolicy> getAttendancePolicy(int collegeId, {String collegeKey = ''}) async {
    if (collegeKey.isEmpty) return const AttendancePolicy();
    final snap = await _fs.collection('college_settings').doc(collegeKey).get();
    return AttendancePolicy.fromRow(snap.data());
  }

  @override
  Future<String?> updateAttendancePolicy(Session s, AttendancePolicy policy) async {
    _requireAdmin(s);
    if (s.collegeKey.isEmpty) return 'College key is missing.';
    await _fs.collection('college_settings').doc(s.collegeKey).set({
      'collegeKey': s.collegeKey,
      'leaveCountsAsPresent': policy.leaveCountsAsPresent,
      'odCountsAsPresent': policy.odCountsAsPresent,
      'halfDayWeight': policy.halfDayWeight,
      'updatedBy': _staffUid(s),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await _audit(s, 'policy.attendance', 'college', s.collegeKey, 'Updated attendance policy');
    return null;
  }

  @override
  Future<List<Rec>> auditLog(Session s) async {
    _requireAdmin(s);
    final q = await _fs.collection('audit_logs').limit(100).get();
    final out = q.docs.map((doc) {
      final d = doc.data();
      final ts = d['createdAt'];
      final iso = ts is Timestamp ? ts.toDate().toIso8601String() : DateTime.now().toIso8601String();
      return <String, Object?>{'action': '${d['action'] ?? ''}', 'detail': '${d['detail'] ?? ''}', 'actor': '${d['actorName'] ?? ''}', 'ts': iso};
    }).toList();
    out.sort((a, b) => '${b['ts']}'.compareTo('${a['ts']}'));
    return out;
  }

  @override
  Future<String?> publishAnnouncement(
    Session s,
    String title,
    String body, {
    String category = 'Academic',
    String targetSection = 'All',
  }) async {
    _requireStaff(s);
    if (title.trim().isEmpty || body.trim().isEmpty) return 'Title and message are required.';
    await _fs.collection('announcements').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.role == 'admin' ? 'all' : s.departmentLower,
      'scope': s.role == 'admin' ? 'college' : 'department',
      'category': category.trim().isEmpty ? 'Academic' : category.trim(),
      'targetSection': targetSection.trim().isEmpty ? 'All' : targetSection.trim(),
      'title': title.trim(),
      'body': body.trim(),
      'publishedBy': s.name,
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'targetRole': 'student',
      'notifType': 'announcement',
      'title': '[${category.trim()}] ${title.trim()}',
      'body': body.trim(),
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _audit(s, 'announcement.publish', 'announcement', null, title.trim());
    return null;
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
    _requireStaff(s);
    final uid = _staffUid(s);
    final reg = normalizeRegisterNumber(regNo);
    final sem = int.tryParse(semester.trim());
    if (name.trim().isEmpty || reg.isEmpty || academicYear.trim().isEmpty || sem == null) {
      return 'Name, register number, valid semester, and academic year are required.';
    }
    final ref = _fs.collection('students').doc(reg);
    if ((await ref.get()).exists) return 'Register number $reg already exists.';
    final batch = _fs.batch();
    batch.set(ref, {
      'registerNumber': reg,
      'name': name.trim(),
      'mobile': mobile.trim(),
      'semester': sem,
      'academicYear': academicYear.trim(),
      'section': 'A',
      'collegeName': s.collegeName,
      'collegeKey': s.collegeKey,
      'department': s.department,
      'departmentLower': s.departmentLower,
      'hodName': s.hodName,
      'hodNameLower': normalizeText(s.hodName),
      'facultyName': s.name,
      'advisorName': s.advisorName.isNotEmpty ? s.advisorName : s.name,
      'advisorNameLower': normalizeText(s.advisorName.isNotEmpty ? s.advisorName : s.name),
      'createdBy': uid,
      'accountLinked': false,
      'linkedUid': null,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    batch.set(_fs.collection('department_directory').doc(reg), {
      'studentId': reg,
      'name': name.trim(),
      'createdBy': uid,
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await batch.commit();
    await _audit(s, 'student.add', 'student', reg, '${name.trim()} ($reg)');
    return null;
  }

  @override
  Future<String?> registerStudent({required String name, required String regNo, required int collegeId, required int departmentId, required String mobile, required String password}) async =>
      'Use Email sign-in with Class Advisor, Department, and HOD verification.';

  @override
  Future<String?> registerFaculty({required String name, required String staffId, required int collegeId, required int departmentId, required String mobile, required String password}) async =>
      'Use Staff Email registration followed by College / Department / HOD setup.';

  @override
  Future<String?> resetPasswordWithOtp(String mobile, String newPassword) async {
    await _auth.currentUser?.updatePassword(newPassword);
    return null;
  }

  @override
  Future<String?> changePassword(Session s, String oldPw, String newPw) async {
    await _auth.currentUser?.updatePassword(newPw);
    return null;
  }

  @override
  Future<ImportPreview> previewStudentImport(Session s, List<Map<String, String>> rawRows, {int? departmentId}) async {
    _requireStaff(s);
    final existing = (await students(s)).map((r) => '${r['register_number']}').toSet();
    final seen = <String>{};
    final out = <ImportRowPreview>[];
    for (var i = 0; i < rawRows.length; i++) {
      final r = rawRows[i];
      final reg = normalizeRegisterNumber(r['register_number'] ?? r['reg_no'] ?? '');
      final name = (r['name'] ?? '').trim();
      final sem = int.tryParse(r['semester'] ?? '1') ?? 0;
      final ay = (r['academic_year'] ?? '').trim();
      final mob = (r['mobile'] ?? '').trim();
      final errs = <String>[];
      if (reg.isEmpty) errs.add('Missing register_number');
      if (name.isEmpty) errs.add('Missing name');
      if (ay.isEmpty) errs.add('Missing academic_year');
      if (sem < 1 || sem > 12) errs.add('Semester must be 1-12');
      if (reg.isNotEmpty && !seen.add(reg)) errs.add('Duplicate inside file');
      final isDup = existing.contains(reg);
      out.add(ImportRowPreview(
        rowNumber: i + 1,
        registerNumber: reg,
        name: name,
        semester: sem,
        academicYear: ay,
        mobile: mob,
        status: errs.isNotEmpty ? ImportRowStatus.error : (isDup ? ImportRowStatus.duplicate : ImportRowStatus.isNew),
        errors: errs,
        existingStudentId: isDup ? reg.hashCode : null,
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
    _requireStaff(s);
    if (!confirmed) throw StateError('Explicit confirmation required before import.');
    final preview = await previewStudentImport(s, rawRows, departmentId: departmentId);
    var inserted = 0, updated = 0, skipped = 0;
    final errs = <List<String>>[
      ['Row', 'Register No', 'Name', 'Status', 'Reason']
    ];
    for (final r in preview.rows) {
      if (r.status == ImportRowStatus.error) {
        skipped++;
        errs.add(['${r.rowNumber}', r.registerNumber, r.name, 'error', r.errors.join('; ')]);
        continue;
      }
      if (r.status == ImportRowStatus.duplicate) {
        if (mode == ImportDuplicateMode.updateExisting) {
          await _fs.collection('students').doc(r.registerNumber).update({
            'name': r.name,
            'semester': r.semester,
            'academicYear': r.academicYear,
            'mobile': r.mobile,
            'updatedAt': FieldValue.serverTimestamp(),
          });
          updated++;
        } else {
          skipped++;
        }
        continue;
      }
      await addStudent(s, name: r.name, regNo: r.registerNumber, semester: '${r.semester}', academicYear: r.academicYear, mobile: r.mobile);
      inserted++;
    }
    return ImportCommitResult(inserted: inserted, updated: updated, skipped: skipped, errorReportRows: errs.length > 1 ? errs : []);
  }

  @override
  Future<Map<int, String>> attendanceOn(Session s, String date) async {
    final list = await students(s);
    final out = <int, String>{};
    for (final st in list) {
      final snap = await _fs.collection('students').doc('${st['register_number']}').collection('attendance').doc(date).get();
      if (snap.exists) out[st['id'] as int] = '${snap.data()?['status'] ?? 'P'}';
    }
    return out;
  }

  @override
  Future<String?> saveAttendance(Session s, String date, Map<int, String> statuses) async {
    _requireStaff(s);
    final uid = _staffUid(s);
    final list = await students(s);
    final idToReg = {for (final r in list) r['id'] as int: '${r['register_number']}'};
    final batch = _fs.batch();
    statuses.forEach((id, st) {
      final reg = idToReg[id];
      if (reg != null) {
        batch.set(_fs.collection('students').doc(reg).collection('attendance').doc(date), {
          'studentId': reg,
          'createdBy': uid,
          'date': date,
          'status': st,
          'updatedAt': FieldValue.serverTimestamp(),
        });
      }
    });
    await batch.commit();
    await _audit(s, 'attendance.save', 'class', null, '$date: ${statuses.length} records');
    return null;
  }

  @override
  Future<Rec> studentAttendanceFor(Session s, int studentId) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final q = await _fs.collection('students').doc(reg).collection('attendance').limit(180).get();
    final rows = q.docs.map((d) => <String, Object?>{'date': '${d.data()['date'] ?? d.id}', 'status': '${d.data()['status'] ?? 'P'}'}).toList()
      ..sort((a, b) => '${b['date']}'.compareTo('${a['date']}'));
    return computeAttendanceStats(rows, await getAttendancePolicy(s.collegeId, collegeKey: s.collegeKey));
  }

  @override
  Future<Rec> feesFor(Session s, int studentId) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final stRef = _fs.collection('students').doc(reg);
    final f = (await stRef.collection('fees').doc('summary').get()).data();
    final p = await stRef.collection('payments').limit(60).get();
    final pays = p.docs.map((d) => <String, Object?>{'amount': d.data()['amount'] ?? 0, 'paid_on': d.data()['paidOn'] ?? '', 'note': d.data()['note'] ?? ''}).toList();
    final paid = pays.fold<int>(0, (acc, r) => acc + ((r['amount'] as num?)?.toInt() ?? 0));
    final total = (f?['total'] as num?)?.toInt() ?? 0;
    return {'total': total, 'paid': paid, 'pending': total - paid, 'due': f?['dueDate'], 'payments': pays};
  }

  @override
  Future<String?> setFees(Session s, int studentId, String total, String dueDate) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final t = int.tryParse(total.trim());
    if (t == null || t < 0) return 'Enter a valid fee total.';
    await _fs.collection('students').doc(reg).collection('fees').doc('summary').set({
      'studentId': reg,
      'createdBy': _staffUid(s),
      'academicYear': 'Current',
      'total': t,
      if (dueDate.trim().isNotEmpty) 'dueDate': dueDate.trim(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await _audit(s, 'fees.set', 'student', reg, 'total=$t');
    return null;
  }

  @override
  Future<String?> addPayment(Session s, int studentId, String amount, String note) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final a = int.tryParse(amount.trim());
    if (a == null || a <= 0) return 'Enter a valid amount.';
    await _fs.collection('students').doc(reg).collection('payments').add({
      'studentId': reg,
      'createdBy': _staffUid(s),
      'amount': a,
      'paidOn': ymd(DateTime.now()),
      if (note.trim().isNotEmpty) 'note': note.trim(),
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _audit(s, 'fees.payment', 'student', reg, 'Rs.$a');
    return null;
  }

  @override
  Future<List<Rec>> arrearsFor(Session s, int studentId) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final q = await _fs.collection('students').doc(reg).collection('arrears').limit(60).get();
    return q.docs.map((d) => <String, Object?>{'id': d.id.hashCode, 'docId': d.id, ...d.data()}).toList();
  }

  @override
  Future<String?> addArrear(Session s, int studentId, String subjectCode) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final code = subjectCode.trim().toUpperCase();
    await _fs.collection('students').doc(reg).collection('arrears').doc(toSafeDocId(code)).set({
      'studentId': reg,
      'createdBy': _staffUid(s),
      'code': code,
      'name': code,
      'semester': 1,
      'status': 'pending',
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await _audit(s, 'arrear.add', 'student', reg, code);
    return null;
  }

  @override
  Future<String?> setArrearStatus(Session s, int arrearId, String status) async {
    await _audit(s, 'arrear.status', 'arrear', '$arrearId', status);
    return null;
  }

  @override
  Future<List<Rec>> marksFor(Session s, int studentId) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final q = await _fs.collection('students').doc(reg).collection('marks').limit(80).get();
    return q.docs.map((d) => <String, Object?>{'id': d.id.hashCode, 'max_marks': d.data()['maxMarks'] ?? 100, ...d.data()}).toList();
  }

  @override
  Future<String?> addMark(Session s, int studentId, String subjectCode, String assessment, String marks, String max) async {
    final reg = await _resolveStudentDocId(s, studentId);
    final code = subjectCode.trim().toUpperCase();
    final m = int.tryParse(marks.trim()), mx = int.tryParse(max.trim());
    if (m == null || mx == null || mx <= 0 || m < 0 || m > mx) return 'Marks must be between 0 and maximum.';
    final docId = toSafeDocId('${code}_$assessment');
    await _fs.collection('students').doc(reg).collection('marks').doc(docId).set({
      'studentId': reg,
      'createdBy': _staffUid(s),
      'code': code,
      'name': code,
      'semester': 1,
      'assessment': assessment.trim(),
      'marks': m,
      'maxMarks': mx,
      'updatedAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'studentId': reg,
      'targetRole': 'student',
      'notifType': 'marks',
      'title': 'Internal Marks Updated: $code',
      'body': '${assessment.trim()} score: $m / $mx updated by ${s.name}.',
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _audit(s, 'marks.set', 'student', reg, '$code $assessment=$m/$mx');
    return null;
  }

  @override
  Future<List<Rec>> leaveRequestsForStaff(Session s) async {
    _requireStaff(s);
    final list = await students(s);
    final out = <Rec>[];
    for (final st in list.take(100)) {
      final reg = '${st['register_number']}';
      final q = await _fs.collection('students').doc(reg).collection('leaves').limit(30).get();
      for (final d in q.docs) {
        final data = d.data();
        out.add({
          'id': d.id.hashCode,
          'leave_doc_id': d.id,
          'student_doc_id': reg,
          'student_name': '${data['studentName'] ?? st['name']}',
          'register_number': reg,
          'from_date': '${data['fromDate'] ?? ''}',
          'to_date': '${data['toDate'] ?? ''}',
          'reason': '${data['reason'] ?? ''}',
          'status': '${data['status'] ?? 'pending'}',
        });
      }
    }
    out.sort((a, b) {
      final ap = a['status'] == 'pending' ? 0 : 1;
      final bp = b['status'] == 'pending' ? 0 : 1;
      if (ap != bp) return ap.compareTo(bp);
      return '${b['from_date']}'.compareTo('${a['from_date']}');
    });
    return out;
  }

  @override
  Future<String?> reviewLeave(
    Session s,
    int leaveId,
    String status, {
    String? studentDocId,
    String? leaveDocId,
  }) async {
    _requireStaff(s);
    String? reg = studentDocId;
    String? docId = leaveDocId;
    String fromDate = '';
    String toDate = '';
    if (reg == null || docId == null) {
      final all = await leaveRequestsForStaff(s);
      final match = all.where((r) => r['id'] == leaveId);
      if (match.isEmpty) return 'Leave request not found.';
      reg = '${match.first['student_doc_id']}';
      docId = '${match.first['leave_doc_id']}';
      fromDate = '${match.first['from_date']}';
      toDate = '${match.first['to_date']}';
    }
    final leaveRef = _fs.collection('students').doc(reg).collection('leaves').doc(docId);
    final snap = await leaveRef.get();
    if (!snap.exists) return 'Leave request not found.';
    final data = snap.data()!;
    fromDate = '${data['fromDate'] ?? fromDate}';
    toDate = '${data['toDate'] ?? toDate}';
    await leaveRef.update({
      'status': status,
      'reviewedBy': _staffUid(s),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    if (status == 'approved') {
      final start = DateTime.tryParse(fromDate);
      final end = DateTime.tryParse(toDate);
      if (start != null && end != null && !end.isBefore(start)) {
        final days = end.difference(start).inDays.clamp(0, 60);
        final batch = _fs.batch();
        for (var i = 0; i <= days; i++) {
          final d = ymd(start.add(Duration(days: i)));
          batch.set(_fs.collection('students').doc(reg).collection('attendance').doc(d), {
            'studentId': reg,
            'createdBy': _staffUid(s),
            'date': d,
            'status': 'L',
            'updatedAt': FieldValue.serverTimestamp(),
          });
        }
        await batch.commit();
      }
    }
    await _fs.collection('notifications').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'studentId': reg,
      'targetRole': 'student',
      'notifType': 'leave_status',
      'title': 'Leave Request ${status == 'approved' ? 'Approved' : 'Rejected'}',
      'body': 'Your leave ($fromDate to $toDate) was $status by ${s.name}.',
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _audit(s, 'leave.review', 'leave', reg, '$status ($fromDate..$toDate)');
    return null;
  }

  @override
  Future<String?> addAssignment(Session s, String subjectCode, String title, String desc, String dueDate, String attachment) async {
    _requireStaff(s);
    if (title.trim().isEmpty || dueDate.trim().isEmpty) return 'Title and due date required.';
    await _fs.collection('assignments').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'semester': 1,
      'subjectCode': subjectCode.trim().toUpperCase(),
      'subjectName': subjectCode.trim().toUpperCase(),
      'title': title.trim(),
      if (desc.trim().isNotEmpty) 'description': desc.trim(),
      'dueDate': dueDate.trim(),
      if (attachment.trim().isNotEmpty) 'attachmentName': attachment.trim(),
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'targetRole': 'student',
      'notifType': 'assignment',
      'title': 'New Assignment: ${subjectCode.trim().toUpperCase()}',
      'body': '${title.trim()} (Due: ${dueDate.trim()})',
      'createdAt': FieldValue.serverTimestamp(),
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
    String? targetDoc = assignmentDocId;
    final st = (await _fs.collection('students').doc(s.studentDocId).get()).data() ?? {};
    if (targetDoc == null) {
      final list = await myAssignments(s);
      final match = list.where((a) => a['id'] == assignmentId);
      if (match.isEmpty) return 'Assignment not found.';
      targetDoc = '${match.first['docId']}';
    }
    await _fs.collection('assignments').doc(targetDoc).collection('submissions').doc(s.studentDocId).set({
      'studentId': s.studentDocId,
      'studentName': s.name,
      'fileName': fileName.trim().isEmpty ? 'submission.txt' : fileName.trim(),
      'submissionText': submissionText.trim(),
      'status': 'submitted',
      'submittedAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': '${st['createdBy'] ?? ''}',
      'collegeKey': '${st['collegeKey'] ?? ''}',
      'departmentLower': '${st['departmentLower'] ?? ''}',
      'studentId': s.studentDocId,
      'targetRole': 'faculty',
      'notifType': 'assignment_submission',
      'title': 'Assignment Submitted by ${s.name}',
      'body': '${s.studentDocId} submitted ${fileName.trim()}.',
      'createdAt': FieldValue.serverTimestamp(),
    });
    return null;
  }

  @override
  Future<List<Rec>> assignmentSubmissionsForStaff(Session s, int assignmentId, {String? assignmentDocId}) async {
    _requireStaff(s);
    if (assignmentDocId == null || assignmentDocId.isEmpty) return [];
    final q = await _fs.collection('assignments').doc(assignmentDocId).collection('submissions').limit(100).get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'student_name': d.data()['studentName'] ?? d.id,
              'register_number': d.data()['studentId'] ?? d.id,
              'file_name': d.data()['fileName'] ?? '',
              'submission_text': d.data()['submissionText'] ?? '',
              'marks': d.data()['marks'],
              'max_marks': d.data()['maxMarks'] ?? 25,
              'remarks': d.data()['remarks'] ?? '',
              'status': d.data()['status'] ?? 'submitted',
            })
        .toList();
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
    _requireStaff(s);
    if (assignmentDocId == null || assignmentDocId.isEmpty) return 'Assignment reference missing.';
    if (maxMarks <= 0 || marks < 0 || marks > maxMarks) return 'Marks must be between 0 and $maxMarks.';
    await _fs.collection('assignments').doc(assignmentDocId).collection('submissions').doc(studentKey).update({
      'marks': marks,
      'maxMarks': maxMarks,
      'remarks': remarks.trim(),
      'status': 'evaluated',
      'evaluatedAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'studentId': studentKey,
      'targetRole': 'student',
      'notifType': 'assignment_evaluated',
      'title': 'Assignment Evaluated ($marks/$maxMarks)',
      'body': remarks.trim().isNotEmpty ? 'Remarks: ${remarks.trim()}' : 'Your submission has been evaluated.',
      'createdAt': FieldValue.serverTimestamp(),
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
    _requireStaff(s);
    if (title.trim().isEmpty || fileName.trim().isEmpty) return 'Title and filename required.';
    await _fs.collection('materials').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'semester': 1,
      'subjectCode': subjectCode.trim().toUpperCase(),
      'subjectName': subjectCode.trim().toUpperCase(),
      'title': title.trim(),
      'category': category.trim().isEmpty ? 'Material' : category.trim(),
      'unitLabel': unitLabel.trim().isEmpty ? 'General' : unitLabel.trim(),
      'fileType': fileType.trim(),
      'fileName': fileName.trim(),
      'summary': summary.trim(),
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'targetRole': 'student',
      'notifType': category.toLowerCase().contains('question') ? 'question_paper' : 'material',
      'title': 'New ${category.trim()}: ${subjectCode.trim().toUpperCase()}',
      'body': '${title.trim()} (${unitLabel.trim()}) uploaded by ${s.name}.',
      'createdAt': FieldValue.serverTimestamp(),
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
    _requireStaff(s);
    if (docId == null || docId.isEmpty) return 'Material reference missing.';
    await _fs.collection('materials').doc(docId).update({
      'title': title.trim(),
      'fileType': fileType.trim(),
      'fileName': fileName.trim(),
      'category': category.trim(),
      'unitLabel': unitLabel.trim(),
      'summary': summary.trim(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
    return null;
  }

  @override
  Future<String?> deleteMaterial(Session s, int materialId, {String? docId}) async {
    _requireStaff(s);
    if (docId == null || docId.isEmpty) return 'Material reference missing.';
    await _fs.collection('materials').doc(docId).delete();
    return null;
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
    _requireStaff(s);
    await _fs.collection('exams').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'semester': semester ?? 1,
      'examType': examType,
      'date': date.trim(),
      'session': sessionSlot.trim(),
      'room': room.trim().isEmpty ? 'Hall A' : room.trim(),
      'code': subjectCode.trim().toUpperCase(),
      'name': subjectCode.trim().toUpperCase(),
      'createdAt': FieldValue.serverTimestamp(),
    });
    await _fs.collection('notifications').add({
      'createdBy': _staffUid(s),
      'collegeKey': s.collegeKey,
      'departmentLower': s.departmentLower,
      'targetRole': 'student',
      'notifType': 'exam',
      'title': 'Exam Scheduled: ${subjectCode.trim().toUpperCase()}',
      'body': '$examType on ${date.trim()} (${sessionSlot.trim()}) • ${room.trim()}',
      'createdAt': FieldValue.serverTimestamp(),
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
    final policy = await getAttendancePolicy(s.collegeId, collegeKey: s.collegeKey);
    final list = await students(s);
    final out = <Rec>[];
    for (final st in list) {
      final reg = '${st['register_number']}';
      final q = await _fs.collection('students').doc(reg).collection('attendance').limit(180).get();
      final recs = q.docs
          .map((d) => <String, Object?>{'date': '${d.data()['date'] ?? d.id}', 'status': '${d.data()['status'] ?? 'P'}'})
          .where((r) => '${r['date']}'.compareTo(startStr) >= 0 && '${r['date']}'.compareTo(endStr) <= 0)
          .toList();
      final stats = computeAttendanceStats(recs, policy);
      out.add({
        'student_id': st['id'],
        'register_number': reg,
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
    _requireStaff(s);
    final list = await students(s);
    var sent = 0;
    for (final st in list) {
      final reg = '${st['register_number']}';
      final f = await feesFor(s, st['id'] as int);
      final pending = (f['pending'] as int?) ?? 0;
      if (pending > 0) {
        sent++;
        await _fs.collection('notifications').add({
          'createdBy': _staffUid(s),
          'collegeKey': s.collegeKey,
          'departmentLower': s.departmentLower,
          'studentId': reg,
          'targetRole': 'student',
          'notifType': 'fee_reminder',
          'title': 'Fee Due Reminder: Rs.$pending',
          'body': 'Pending fee Rs.$pending${f['due'] != null ? ' (Due: ${f['due']})' : ''}.',
          'createdAt': FieldValue.serverTimestamp(),
        });
      }
    }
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
    bool match(Rec r, List<String> keys) => keys.any((k) => '${r[k] ?? ''}'.toLowerCase().contains(q));
    if (s.role == 'student') {
      final mats = await myMaterials(s);
      final asgs = await myAssignments(s);
      final notifs = await myNotifications(s);
      final tt = await myTimetable(s);
      final ex = await myExams(s);
      final news = await announcements(s);
      final cal = await myCalendar(s);
      return {
        'subjects': <Rec>[],
        'materials': mats.where((r) => match(r, ['title', 'code', 'subject_name', 'category', 'unit_label', 'file_name'])).toList(),
        'assignments': asgs.where((r) => match(r, ['title', 'code', 'subject_name', 'description'])).toList(),
        'notifications': notifs.where((r) => match(r, ['title', 'body'])).toList(),
        'timetable': tt.where((r) => match(r, ['day_of_week', 'code', 'name', 'room', 'time_slot'])).toList(),
        'exams': ex.where((r) => match(r, ['code', 'name', 'exam_type', 'date', 'room'])).toList(),
        'notices': news.where((r) => match(r, ['title', 'body', 'category'])).toList(),
        'calendar': cal.where((r) => match(r, ['title', 'event_type', 'description', 'event_date'])).toList(),
        'students': <Rec>[], // Strict RBAC isolation
      };
    }
    _requireStaff(s);
    final stList = await students(s);
    final news = await announcements(s);
    final notifs = await myNotifications(s);
    final cal = await myCalendar(s);
    final matQ = await _fs.collection('materials').where('createdBy', isEqualTo: _staffUid(s)).limit(80).get();
    final mats = matQ.docs.map((d) => <String, Object?>{'id': d.id.hashCode, 'docId': d.id, 'code': d.data()['subjectCode'] ?? '', 'file_type': d.data()['fileType'] ?? '', 'file_name': d.data()['fileName'] ?? '', 'category': d.data()['category'] ?? 'Material', 'unit_label': d.data()['unitLabel'] ?? 'General', ...d.data()}).toList();
    final asgQ = await _fs.collection('assignments').where('createdBy', isEqualTo: _staffUid(s)).limit(80).get();
    final asgs = asgQ.docs.map((d) => <String, Object?>{'id': d.id.hashCode, 'docId': d.id, 'code': d.data()['subjectCode'] ?? '', 'due_date': d.data()['dueDate'] ?? '', ...d.data()}).toList();
    final exQ = await _fs.collection('exams').where('createdBy', isEqualTo: _staffUid(s)).limit(80).get();
    final ex = exQ.docs.map((d) => <String, Object?>{'id': d.id.hashCode, 'docId': d.id, 'exam_type': d.data()['examType'] ?? '', 'room': d.data()['room'] ?? 'Hall A', ...d.data()}).toList();
    return {
      'subjects': <Rec>[],
      'materials': mats.where((r) => match(r, ['title', 'code', 'category', 'unit_label', 'file_name'])).toList(),
      'assignments': asgs.where((r) => match(r, ['title', 'code', 'description'])).toList(),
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
    if (subject.trim().isEmpty || description.trim().isEmpty) return 'Subject and description are required.';
    await _fs.collection('support_issues').add({
      'uid': _staffUid(s),
      'role': s.role,
      'collegeKey': s.collegeKey,
      'category': category.trim().isEmpty ? 'App Bug' : category.trim(),
      'subject': subject.trim(),
      'description': description.trim(),
      'status': 'open',
      'createdAt': FieldValue.serverTimestamp(),
    });
    return null;
  }

  @override
  Future<List<Rec>> mySupportIssues(Session s) async {
    final uid = _staffUid(s);
    if (uid.isEmpty) return [];
    final q = await _fs.collection('support_issues').where('uid', isEqualTo: uid).limit(40).get();
    return q.docs.map((d) {
      final data = d.data();
      final ts = data['createdAt'];
      return <String, Object?>{
        'id': d.id.hashCode,
        'category': data['category'] ?? 'App Bug',
        'subject': data['subject'] ?? '',
        'description': data['description'] ?? '',
        'status': data['status'] ?? 'open',
        'created_at': ts is Timestamp ? ts.toDate().toIso8601String() : DateTime.now().toIso8601String(),
      };
    }).toList();
  }

  @override
  Future<List<Rec>> facultyAssignments(Session s) async {
    _requireStaff(s);
    final q = await _fs.collection('assignments').where('createdBy', isEqualTo: _staffUid(s)).limit(80).get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'docId': d.id,
              'code': d.data()['subjectCode'] ?? '',
              'subject_name': d.data()['subjectName'] ?? '',
              'due_date': d.data()['dueDate'] ?? '',
              'attachment_name': d.data()['attachmentName'] ?? '',
              ...d.data(),
            })
        .toList();
  }

  @override
  Future<List<Rec>> facultyMaterials(Session s) async {
    _requireStaff(s);
    final q = await _fs.collection('materials').where('createdBy', isEqualTo: _staffUid(s)).limit(80).get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'docId': d.id,
              'code': d.data()['subjectCode'] ?? '',
              'subject_name': d.data()['subjectName'] ?? '',
              'file_type': d.data()['fileType'] ?? '',
              'file_name': d.data()['fileName'] ?? '',
              'category': d.data()['category'] ?? 'Material',
              'unit_label': d.data()['unitLabel'] ?? 'General',
              'summary': d.data()['summary'] ?? '',
              ...d.data(),
            })
        .toList();
  }

  @override
  Future<List<Rec>> facultyExams(Session s) async {
    _requireStaff(s);
    final q = await _fs.collection('exams').where('createdBy', isEqualTo: _staffUid(s)).limit(80).get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'docId': d.id,
              'semester': d.data()['semester'] ?? 1,
              'room': d.data()['room'] ?? 'Hall A',
              'exam_type': d.data()['examType'] ?? '',
              ...d.data(),
            })
        .toList()
      ..sort((a, b) => '${a['date']}'.compareTo('${b['date']}'));
  }

  @override
  Future<String?> issueCertificate(Session s, int studentId, String title, String category) async {
    final reg = await _resolveStudentDocId(s, studentId);
    await _fs.collection('students').doc(reg).collection('certificates').add({
      'studentId': reg,
      'createdBy': _staffUid(s),
      'title': title.trim(),
      'category': category.trim(),
      'referenceCode': 'CERT-${DateTime.now().millisecondsSinceEpoch % 100000}',
      'issuedOn': ymd(DateTime.now()),
      'createdAt': FieldValue.serverTimestamp(),
    });
    return null;
  }

  @override
  Future<List<List<String>>> report(Session s, String key, {int? departmentId, int? semester, List<String>? fields}) async {
    _requireStaff(s);
    final list = await students(s);
    final out = <List<String>>[
      ['Register No', 'Name', 'Department', 'Semester', 'Academic Year', 'College', 'HOD', 'Class Advisor']
    ];
    for (final r in list) {
      out.add([
        '${r['register_number']}',
        '${r['name']}',
        '${r['dept_code']}',
        '${r['semester']}',
        '${r['academic_year']}',
        '${r['college_name']}',
        '${r['hod_name']}',
        '${r['advisor_name']}',
      ]);
    }
    return out;
  }

  @override
  Future<List<Rec>> facultyList(Session s) async {
    _requireAdmin(s);
    final q = await _fs.collection('users').where('role', isEqualTo: 'staff').limit(100).get();
    return q.docs
        .map((d) => <String, Object?>{
              'id': d.id.hashCode,
              'staff_id': d.data()['staffId'] ?? '',
              'name': d.data()['name'] ?? '',
              'dept_code': d.data()['department'] ?? '',
              'mobile': d.data()['email'] ?? '',
              'is_advisor': '${d.data()['advisorName'] ?? ''}'.isNotEmpty ? 1 : 0,
              'user_id': d.data()['setupComplete'] == true ? 1 : null,
            })
        .toList();
  }

  @override
  Future<String?> addDepartment(Session s, String name, String code, String hod) async => null;

  @override
  Future<String?> setHod(Session s, int departmentId, String hod) async => null;

  @override
  Future<String?> addFaculty(Session s, String staffId, String name, String mobile, String deptCode, bool advisor) async => null;

  @override
  Future<String?> setFacultyPermissions(Session s, int facultyId, List<String> allowedModules) async => null;
}
