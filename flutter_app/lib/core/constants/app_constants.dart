class AppConstants {
  AppConstants._();

  static const String appTitle = 'COLLEGE MANAGEMENT SYSTEM';
  static const String brandName = 'Smart Byte';
  static const String welcomeHeadline = 'Welcome Back!';
  static const String rolePrompt = 'Select Your Account:';

  static const String firestoreDatabaseId =
      'ai-studio-collegemanagemen-71e65573-ab3d-49ed-983f-31f346c1ed4d';

  // Security rules & limits
  static const int otpExpirySeconds = 300;
  static const int maxLoginAttempts = 5;
  static const int lockoutMinutes = 15;
  static const int sessionTtlHours = 24;
  static const int minPasswordLength = 8;

  // Routes
  static const String routeWelcome = '/';
  static const String routeLogin = '/login';
  static const String routeStudent = '/student';
  static const String routeFaculty = '/faculty';
  static const String routeAdmin = '/admin';
  static const String routeSecurity = '/security';

  // Support & Compliance copy
  static const String supportEmail = 'support@smartbyte-campus.edu';
  static const String supportPhone = '+91 44 2815 0108';
  static const String appVersion = '2.1.0';
  static const String privacySummary =
      'Smart Byte encrypts credentials with salted hashing, enforces mandatory Admin MFA, tracks active sessions for remote revocation, and restricts student data visibility by verified role.';
  static const String termsSummary =
      'Access is granted solely to authorized students, faculty, and college administrators. Suspicious sign-in attempts trigger automated lockouts and security alerts.';
}
