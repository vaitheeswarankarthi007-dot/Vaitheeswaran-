import 'import_validator.dart';
import 'session.dart';
import 'sqlite_repo.dart';

export 'import_validator.dart';
export 'session.dart';

/// Abstract repository contract implemented by both [SqliteRepo] (on-device SQLite)
/// and [FirestoreRepo] (Cloud Firestore + Firebase Auth + Firebase Storage).
abstract class CollegeRepo {
  Future<Session?> login(String mobile, String password, String role);
  Future<Session?> signInStaffWithEmail(
    String email,
    String password, {
    bool createAccount = false,
    String? name,
    String? staffId,
  });
  Future<Session> saveStaffSetup(
    Session s, {
    required String name,
    required String staffId,
    required String collegeName,
    required String department,
    required String hodName,
    required String advisorName,
  });
  Future<Session> signInStudentWithEmailAndVerify({
    required String email,
    required String password,
    required String registerNumber,
    required String advisorName,
    required String department,
    required String hodName,
    bool createAccount = false,
  });
  Future<Session> verifyStudentThreeFields(
    Session s, {
    required String registerNumber,
    required String advisorName,
    required String department,
    required String hodName,
  });
  Future<void> signOut();

  Future<String?> registerStudent({
    required String name,
    required String regNo,
    required int collegeId,
    required int departmentId,
    required String mobile,
    required String password,
  });
  Future<String?> registerFaculty({
    required String name,
    required String staffId,
    required int collegeId,
    required int departmentId,
    required String mobile,
    required String password,
  });
  Future<String?> resetPasswordWithOtp(String mobile, String newPassword);
  Future<String?> changePassword(Session s, String oldPw, String newPw);

  Future<List<Rec>> colleges();
  Future<List<Rec>> departments(int collegeId);

  // Student-scoped (always reads s.refId / s.studentDocId, never UI-supplied studentId)
  Future<Rec> studentHome(Session s);
  Future<Rec> myProfile(Session s);
  Future<List<Rec>> announcements(Session s);
  Future<Rec> myAttendance(Session s);
  Future<Rec> myFees(Session s);
  Future<List<Rec>> myArrears(Session s);
  Future<List<Rec>> myMarks(Session s);
  Future<List<Rec>> myExams(Session s);
  Future<List<Rec>> myLeaves(Session s);
  Future<String?> applyLeave(Session s, String fromDate, String toDate, String reason);
  Future<List<Rec>> myTimetable(Session s);
  Future<List<Rec>> myAssignments(Session s);
  Future<List<Rec>> myMaterials(Session s);
  Future<List<Rec>> myCertificates(Session s);
  Future<List<Rec>> myCalendar(Session s);
  Future<List<Rec>> myNotifications(Session s);
  Future<List<Rec>> myExtraInfo(Session s);

  // Faculty & Staff (college/department/module-scoped)
  Future<List<Rec>> students(Session s);
  Future<Rec> facultyHome(Session s);
  Future<String?> addStudent(
    Session s, {
    required String name,
    required String regNo,
    required String semester,
    required String academicYear,
    required String mobile,
    int? departmentId,
  });
  Future<ImportPreview> previewStudentImport(Session s, List<Map<String, String>> rawRows, {int? departmentId});
  Future<ImportCommitResult> commitStudentImport(
    Session s, {
    required List<Map<String, String>> rawRows,
    required ImportDuplicateMode mode,
    required bool confirmed,
    int? departmentId,
  });

  Future<Map<int, String>> attendanceOn(Session s, String date);
  Future<String?> saveAttendance(Session s, String date, Map<int, String> statuses);
  Future<Rec> studentAttendanceFor(Session s, int studentId);
  Future<Rec> feesFor(Session s, int studentId);
  Future<String?> setFees(Session s, int studentId, String total, String dueDate);
  Future<String?> addPayment(Session s, int studentId, String amount, String note);
  Future<List<Rec>> arrearsFor(Session s, int studentId);
  Future<String?> addArrear(Session s, int studentId, String subjectCode);
  Future<String?> setArrearStatus(Session s, int arrearId, String status);
  Future<List<Rec>> marksFor(Session s, int studentId);
  Future<String?> addMark(Session s, int studentId, String subjectCode, String assessment, String marks, String max);
  Future<String?> publishAnnouncement(
    Session s,
    String title,
    String body, {
    String category = 'Academic',
    String targetSection = 'All',
  });

  Future<List<Rec>> leaveRequestsForStaff(Session s);
  Future<String?> reviewLeave(
    Session s,
    int leaveId,
    String status, {
    String? studentDocId,
    String? leaveDocId,
  });
  Future<String?> addAssignment(Session s, String subjectCode, String title, String desc, String dueDate, String attachment);
  Future<String?> submitAssignment(
    Session s,
    int assignmentId,
    String fileName,
    String submissionText, {
    String? assignmentDocId,
  });
  Future<List<Rec>> assignmentSubmissionsForStaff(Session s, int assignmentId, {String? assignmentDocId});
  Future<String?> evaluateSubmission(
    Session s,
    int assignmentId,
    String studentKey,
    int marks,
    int maxMarks,
    String remarks, {
    String? assignmentDocId,
    int? submissionId,
  });
  Future<String?> addMaterial(
    Session s,
    String subjectCode,
    String title,
    String fileType,
    String fileName, {
    String category = 'Material',
    String unitLabel = 'General',
    String summary = '',
  });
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
  });
  Future<String?> deleteMaterial(Session s, int materialId, {String? docId});
  Future<String?> addExam(
    Session s,
    String examType,
    String date,
    String subjectCode,
    String sessionSlot, {
    int? semester,
    String room = 'Hall A',
  });
  Future<String?> issueCertificate(Session s, int studentId, String title, String category);

  Future<List<Rec>> facultyAssignments(Session s);
  Future<List<Rec>> facultyMaterials(Session s);
  Future<List<Rec>> facultyExams(Session s);
  Future<List<Rec>> attendanceReport(Session s, String period, String anchorDate);
  Future<String?> sendFeeReminders(Session s);
  Future<Rec> globalSearch(Session s, String query);
  Future<String?> createSupportIssue(Session s, String category, String subject, String description);
  Future<List<Rec>> mySupportIssues(Session s);

  // 12 Reports / Templates
  Future<List<List<String>>> report(
    Session s,
    String key, {
    int? departmentId,
    int? semester,
    List<String>? fields,
  });

  // Admin (college-scoped)
  Future<List<Rec>> facultyList(Session s);
  Future<String?> addDepartment(Session s, String name, String code, String hod);
  Future<String?> setHod(Session s, int departmentId, String hod);
  Future<String?> addFaculty(Session s, String staffId, String name, String mobile, String deptCode, bool advisor);
  Future<String?> setFacultyPermissions(Session s, int facultyId, List<String> allowedModules);
  Future<AttendancePolicy> getAttendancePolicy(int collegeId);
  Future<String?> updateAttendancePolicy(Session s, AttendancePolicy policy);
  Future<List<Rec>> auditLog(Session s);
}

/// Single gateway to the database used by all UI screens and tests.
/// Switch to `FirestoreRepo()` after running `flutterfire configure` + `Firebase.initializeApp(...)`.
class Repo {
  static CollegeRepo i = SqliteRepo();
}
