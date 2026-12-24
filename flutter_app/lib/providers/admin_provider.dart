import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../data/repository.dart';
import 'auth_provider.dart';

final adminFacultyListProvider = FutureProvider.autoDispose<List<Rec>>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'admin') return const <Rec>[];
  return Repo.i.facultyList(session);
});

final adminAuditLogProvider = FutureProvider.autoDispose<List<Rec>>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'admin') return const <Rec>[];
  return Repo.i.auditLog(session);
});

final adminPolicyProvider = FutureProvider.autoDispose<AttendancePolicy?>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'admin') return null;
  return Repo.i.getAttendancePolicy(session.collegeId);
});
