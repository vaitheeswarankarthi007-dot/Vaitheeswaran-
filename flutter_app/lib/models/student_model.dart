class StudentModel {
  final int id;
  final String registerNumber;
  final String name;
  final String department;
  final int semester;
  final String academicYear;
  final String advisorName;
  final String hodName;
  final double attendancePercentage;
  final double cgpa;

  const StudentModel({
    required this.id,
    required this.registerNumber,
    required this.name,
    required this.department,
    required this.semester,
    required this.academicYear,
    this.advisorName = '',
    this.hodName = '',
    this.attendancePercentage = 0,
    this.cgpa = 0,
  });

  factory StudentModel.fromMap(Map<String, dynamic> map) => StudentModel(
        id: (map['id'] as num?)?.toInt() ?? 0,
        registerNumber: (map['register_number'] ?? map['registerNumber'] ?? '') as String,
        name: (map['name'] as String?) ?? '',
        department: (map['department'] ?? map['department_name'] ?? '') as String,
        semester: (map['semester'] as num?)?.toInt() ?? 1,
        academicYear: (map['academic_year'] ?? map['academicYear'] ?? '') as String,
        advisorName: (map['advisor_name'] ?? map['advisorName'] ?? '') as String,
        hodName: (map['hod_name'] ?? map['hodName'] ?? '') as String,
        attendancePercentage: ((map['attendance_percentage'] ?? map['attendancePct']) as num? ?? 0).toDouble(),
        cgpa: ((map['cgpa']) as num? ?? 0).toDouble(),
      );
}

class SubjectAttendanceModel {
  final String subjectCode;
  final String subjectName;
  final int attendedUnits;
  final int totalUnits;
  final double percentage;

  const SubjectAttendanceModel({
    required this.subjectCode,
    required this.subjectName,
    required this.attendedUnits,
    required this.totalUnits,
    required this.percentage,
  });

  factory SubjectAttendanceModel.fromMap(Map<String, dynamic> map) => SubjectAttendanceModel(
        subjectCode: (map['subject_code'] ?? map['subjectCode'] ?? '') as String,
        subjectName: (map['subject_name'] ?? map['subjectName'] ?? '') as String,
        attendedUnits: ((map['attended_units'] ?? map['attended']) as num? ?? 0).toInt(),
        totalUnits: ((map['total_units'] ?? map['total']) as num? ?? 0).toInt(),
        percentage: ((map['percentage'] ?? 0) as num).toDouble(),
      );
}

class SemesterResultModel {
  final int semester;
  final double sgpa;
  final String status;
  final int credits;

  const SemesterResultModel({
    required this.semester,
    required this.sgpa,
    required this.status,
    required this.credits,
  });

  factory SemesterResultModel.fromMap(Map<String, dynamic> map) => SemesterResultModel(
        semester: (map['semester'] as num?)?.toInt() ?? 1,
        sgpa: ((map['sgpa'] ?? 0) as num).toDouble(),
        status: (map['status'] as String?) ?? 'Pass',
        credits: (map['credits'] as num?)?.toInt() ?? 0,
      );
}
