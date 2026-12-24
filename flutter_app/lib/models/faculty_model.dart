class FacultyModel {
  final int id;
  final String staffId;
  final String name;
  final String department;
  final String mobile;
  final bool isAdvisor;
  final List<String> allowedModules;

  const FacultyModel({
    required this.id,
    required this.staffId,
    required this.name,
    required this.department,
    required this.mobile,
    required this.isAdvisor,
    this.allowedModules = const [],
  });

  factory FacultyModel.fromMap(Map<String, dynamic> map) => FacultyModel(
        id: (map['id'] as num?)?.toInt() ?? 0,
        staffId: (map['staff_id'] ?? map['staffId'] ?? '') as String,
        name: (map['name'] as String?) ?? '',
        department: (map['department'] ?? map['department_name'] ?? '') as String,
        mobile: (map['mobile'] as String?) ?? '',
        isAdvisor: map['is_advisor'] == 1 || map['is_advisor'] == true,
        allowedModules: List<String>.from((map['allowed_modules'] as List?) ?? const []),
      );
}

class StudentPerformanceModel {
  final int studentId;
  final String registerNumber;
  final String name;
  final double attendancePct;
  final double averageScorePct;
  final int openArrears;
  final String riskStatus; // On Track | Needs Attention

  const StudentPerformanceModel({
    required this.studentId,
    required this.registerNumber,
    required this.name,
    required this.attendancePct,
    required this.averageScorePct,
    required this.openArrears,
    required this.riskStatus,
  });

  factory StudentPerformanceModel.fromMap(Map<String, dynamic> map) => StudentPerformanceModel(
        studentId: (map['student_id'] ?? map['id'] ?? 0 as num).toInt(),
        registerNumber: (map['register_number'] ?? map['registerNumber'] ?? '') as String,
        name: (map['name'] as String?) ?? '',
        attendancePct: ((map['attendance_pct'] ?? 0) as num).toDouble(),
        averageScorePct: ((map['avg_score_pct'] ?? 0) as num).toDouble(),
        openArrears: ((map['open_arrears'] ?? 0) as num).toInt(),
        riskStatus: (map['risk_status'] as String?) ?? 'On Track',
      );
}
