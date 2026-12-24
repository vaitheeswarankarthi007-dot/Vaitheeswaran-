import 'package:sqflite/sqflite.dart';

/// Zero pre-filled campus data on first launch.
///
/// Smart Byte starts completely clean: no hardcoded colleges, departments,
/// HODs, class advisors, faculty accounts, or student records are seeded.
/// Authorized Staff create institutional details and student records after sign-in.
Future<void> seedDemoData(Database db) async {
  // Intentionally empty: all campus and student data is entered dynamically by staff.
}
