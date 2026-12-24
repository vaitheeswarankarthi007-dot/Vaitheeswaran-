enum UserRole {
  student,
  faculty,
  admin;

  static UserRole fromString(String value) {
    switch (value.toLowerCase()) {
      case 'faculty':
      case 'staff':
        return UserRole.faculty;
      case 'admin':
        return UserRole.admin;
      default:
        return UserRole.student;
    }
  }

  String get key => name;

  String get displayLabel {
    switch (this) {
      case UserRole.student:
        return 'Student';
      case UserRole.faculty:
        return 'Faculty';
      case UserRole.admin:
        return 'College Admin';
    }
  }
}

class AppUser {
  final int id;
  final String uid;
  final UserRole role;
  final String displayName;
  final String identifier;
  final String email;
  final int collegeId;
  final String collegeName;
  final String departmentName;
  final String accountStatus; // active | locked | disabled
  final bool mfaEnabled;

  const AppUser({
    required this.id,
    this.uid = '',
    required this.role,
    required this.displayName,
    this.identifier = '',
    this.email = '',
    required this.collegeId,
    this.collegeName = '',
    this.departmentName = '',
    this.accountStatus = 'active',
    this.mfaEnabled = false,
  });

  bool get isLocked => accountStatus == 'locked';
  bool get isDisabled => accountStatus == 'disabled';

  factory AppUser.fromMap(Map<String, dynamic> map) => AppUser(
        id: (map['id'] as num?)?.toInt() ?? 0,
        uid: (map['uid'] as String?) ?? '',
        role: UserRole.fromString((map['role'] as String?) ?? 'student'),
        displayName: (map['display_name'] ?? map['name'] ?? '') as String,
        identifier: (map['identifier'] ?? map['mobile'] ?? '') as String,
        email: (map['email'] as String?) ?? '',
        collegeId: (map['college_id'] as num?)?.toInt() ?? 0,
        collegeName: (map['college_name'] as String?) ?? '',
        departmentName: (map['department_name'] as String?) ?? '',
        accountStatus: (map['status'] as String?) ?? 'active',
        mfaEnabled: map['mfa_enabled'] == 1 || map['mfa_enabled'] == true,
      );
}
