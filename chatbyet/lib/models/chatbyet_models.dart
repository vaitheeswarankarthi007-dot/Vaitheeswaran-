enum UserRole {
  superAdmin,
  principal,
  hod,
  staff,
  student,
  alumni;

  String get dbValue {
    switch (this) {
      case UserRole.superAdmin:
        return 'super_admin';
      case UserRole.principal:
        return 'principal';
      case UserRole.hod:
        return 'hod';
      case UserRole.staff:
        return 'staff';
      case UserRole.student:
        return 'student';
      case UserRole.alumni:
        return 'alumni';
    }
  }

  String get label {
    switch (this) {
      case UserRole.superAdmin:
        return 'Super Admin';
      case UserRole.principal:
        return 'Principal';
      case UserRole.hod:
        return 'HOD';
      case UserRole.staff:
        return 'Staff';
      case UserRole.student:
        return 'Student';
      case UserRole.alumni:
        return 'Alumni';
    }
  }

  bool get isLeader =>
      this == UserRole.superAdmin ||
      this == UserRole.principal ||
      this == UserRole.hod ||
      this == UserRole.staff;
}

class HostelRecord {
  final String studentName;
  final String registerNumber;
  final String department;
  final String category; // 'Hostel' or 'Day Scholar'
  final String hostelName;
  final String blockName;
  final String roomNumber;
  final String busRoute;
  final String boardingStop;

  HostelRecord({
    required this.studentName,
    required this.registerNumber,
    required this.department,
    required this.category,
    this.hostelName = '',
    this.blockName = '',
    this.roomNumber = '',
    this.busRoute = '',
    this.boardingStop = '',
  });
}

class HostelLeaveItem {
  final String id;
  final String studentName;
  final String registerNumber;
  final String leaveType;
  final String fromDate;
  final String toDate;
  final String reason;
  final String status; // 'pending' | 'approved' | 'rejected'

  HostelLeaveItem({
    required this.id,
    required this.studentName,
    required this.registerNumber,
    required this.leaveType,
    required this.fromDate,
    required this.toDate,
    required this.reason,
    this.status = 'pending',
  });

  HostelLeaveItem copyWith({String? status}) => HostelLeaveItem(
        id: id,
        studentName: studentName,
        registerNumber: registerNumber,
        leaveType: leaveType,
        fromDate: fromDate,
        toDate: toDate,
        reason: reason,
        status: status ?? this.status,
      );
}

class DigitalIdRecord {
  final String studentName;
  final String registerNumber;
  final String department;
  final String yearLabel;
  final String sectionName;
  final String bloodGroup;
  final String qrToken;
  final String? photoPath;

  DigitalIdRecord({
    required this.studentName,
    required this.registerNumber,
    required this.department,
    required this.yearLabel,
    required this.sectionName,
    required this.bloodGroup,
    required this.qrToken,
    this.photoPath,
  });

  static String buildQrToken(String registerNumber) {
    final clean = registerNumber.trim().toUpperCase();
    return 'CHATBYET-ID|SB01|$clean|2025-26|VERIFIED';
  }
}

class AlumniProfileItem {
  final String fullName;
  final String email;
  final int graduationYear;
  final String department;
  final String company;
  final String designation;

  AlumniProfileItem({
    required this.fullName,
    required this.email,
    required this.graduationYear,
    required this.department,
    required this.company,
    required this.designation,
  });
}

class AlumniEventItem {
  final String id;
  final String title;
  final String date;
  final String time;
  final String venue;
  final String batchFocus;
  final String description;
  int rsvpCount;

  AlumniEventItem({
    required this.id,
    required this.title,
    required this.date,
    required this.time,
    required this.venue,
    required this.batchFocus,
    required this.description,
    this.rsvpCount = 0,
  });
}

class TimetableSlotItem {
  final String dayOfWeek;
  final int periodNumber;
  final String timeSlot;
  final String subjectCode;
  final String subjectName;
  final String facultyName;
  final String roomName;
  final String roomType; // 'Classroom' | 'Laboratory'
  final String sectionLabel;

  TimetableSlotItem({
    required this.dayOfWeek,
    required this.periodNumber,
    required this.timeSlot,
    required this.subjectCode,
    required this.subjectName,
    required this.facultyName,
    required this.roomName,
    required this.roomType,
    this.sectionLabel = 'Sem 5 - A',
  });
}
