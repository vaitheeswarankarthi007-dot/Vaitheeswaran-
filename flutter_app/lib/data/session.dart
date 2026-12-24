typedef Rec = Map<String, Object?>;

String ymd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

class AccessDenied implements Exception {
  final String message;
  AccessDenied([this.message = 'Access denied']);

  @override
  String toString() => message;
}

class StudentVerificationException implements Exception {
  final String message;
  StudentVerificationException(this.message);

  @override
  String toString() => message;
}

class AttendancePolicy {
  final bool leaveCountsAsPresent;
  final bool odCountsAsPresent;
  final double halfDayWeight;

  const AttendancePolicy({
    this.leaveCountsAsPresent = false,
    this.odCountsAsPresent = true,
    this.halfDayWeight = 0.5,
  });

  factory AttendancePolicy.fromRow(Rec? row) {
    if (row == null) return const AttendancePolicy();
    return AttendancePolicy(
      leaveCountsAsPresent: row['leave_counts_as_present'] == 1 || row['leaveCountsAsPresent'] == true,
      odCountsAsPresent: row['od_counts_as_present'] == 1 || row['odCountsAsPresent'] == true,
      halfDayWeight: ((row['half_day_weight'] ?? row['halfDayWeight']) as num? ?? 0.5).toDouble(),
    );
  }
}

/// The signed-in user. Every repository call receives this and enforces
/// college / department / class / module scope from it (never from UI-supplied IDs).
class Session {
  final int userId;
  final String role; // student | faculty | admin
  final int collegeId;
  final int? departmentId;
  final int? refId; // students.id or faculty.id (null for admin)
  final int? assignedSectionId;
  final String name;
  final String uid;
  final String email;
  final String staffId;
  final String collegeName;
  final String collegeKey;
  final String department;
  final String departmentLower;
  final String hodName;
  final String advisorName;
  final String studentDocId;
  final bool setupComplete;

  const Session({
    required this.userId,
    required this.role,
    required this.collegeId,
    required this.departmentId,
    required this.refId,
    this.assignedSectionId,
    required this.name,
    this.uid = '',
    this.email = '',
    this.staffId = '',
    this.collegeName = '',
    this.collegeKey = '',
    this.department = '',
    this.departmentLower = '',
    this.hodName = '',
    this.advisorName = '',
    this.studentDocId = '',
    this.setupComplete = true,
  });

  Session copyWith({
    int? userId,
    String? role,
    int? collegeId,
    int? departmentId,
    int? refId,
    int? assignedSectionId,
    String? name,
    String? uid,
    String? email,
    String? staffId,
    String? collegeName,
    String? collegeKey,
    String? department,
    String? departmentLower,
    String? hodName,
    String? advisorName,
    String? studentDocId,
    bool? setupComplete,
  }) {
    return Session(
      userId: userId ?? this.userId,
      role: role ?? this.role,
      collegeId: collegeId ?? this.collegeId,
      departmentId: departmentId ?? this.departmentId,
      refId: refId ?? this.refId,
      assignedSectionId: assignedSectionId ?? this.assignedSectionId,
      name: name ?? this.name,
      uid: uid ?? this.uid,
      email: email ?? this.email,
      staffId: staffId ?? this.staffId,
      collegeName: collegeName ?? this.collegeName,
      collegeKey: collegeKey ?? this.collegeKey,
      department: department ?? this.department,
      departmentLower: departmentLower ?? this.departmentLower,
      hodName: hodName ?? this.hodName,
      advisorName: advisorName ?? this.advisorName,
      studentDocId: studentDocId ?? this.studentDocId,
      setupComplete: setupComplete ?? this.setupComplete,
    );
  }
}

const List<String> kAllFacultyModules = <String>[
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
];
