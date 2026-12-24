class CourseModel {
  final int id;
  final String code;
  final String name;
  final String departmentName;
  final int durationSemesters;

  const CourseModel({
    required this.id,
    required this.code,
    required this.name,
    required this.departmentName,
    required this.durationSemesters,
  });

  factory CourseModel.fromMap(Map<String, dynamic> map) => CourseModel(
        id: (map['id'] as num?)?.toInt() ?? 0,
        code: (map['code'] as String?) ?? '',
        name: (map['name'] as String?) ?? '',
        departmentName: (map['department_name'] ?? '') as String,
        durationSemesters: (map['duration_semesters'] as num?)?.toInt() ?? 8,
      );
}

class SubjectModel {
  final int id;
  final String code;
  final String title;
  final int semester;
  final int credits;
  final String departmentName;

  const SubjectModel({
    required this.id,
    required this.code,
    required this.title,
    required this.semester,
    required this.credits,
    required this.departmentName,
  });

  factory SubjectModel.fromMap(Map<String, dynamic> map) => SubjectModel(
        id: (map['id'] as num?)?.toInt() ?? 0,
        code: (map['code'] as String?) ?? '',
        title: (map['title'] as String?) ?? '',
        semester: (map['semester'] as num?)?.toInt() ?? 1,
        credits: (map['credits'] as num?)?.toInt() ?? 4,
        departmentName: (map['department_name'] ?? '') as String,
      );
}

class InstitutionalPolicyModel {
  final double minAttendancePct;
  final bool enforceAdminMfa;
  final int maxLoginAttempts;
  final int lockoutMinutes;

  const InstitutionalPolicyModel({
    this.minAttendancePct = 75.0,
    this.enforceAdminMfa = true,
    this.maxLoginAttempts = 5,
    this.lockoutMinutes = 15,
  });
}
