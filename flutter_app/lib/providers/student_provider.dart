import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../data/repository.dart';
import 'auth_provider.dart';

final studentDashboardProvider = FutureProvider.autoDispose<Rec?>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'student') return null;
  return Repo.i.studentHome(session);
});

final studentAttendanceProvider = FutureProvider.autoDispose<Rec?>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'student') return null;
  return Repo.i.myAttendance(session);
});

final studentResultsProvider = FutureProvider.autoDispose<List<Rec>>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'student') return const <Rec>[];
  return Repo.i.myMarks(session);
});
