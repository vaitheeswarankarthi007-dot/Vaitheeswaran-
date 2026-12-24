import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../data/repository.dart';
import 'auth_provider.dart';

final facultyDashboardProvider = FutureProvider.autoDispose<Rec?>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'faculty') return null;
  return Repo.i.facultyHome(session);
});

final facultyStudentsProvider = FutureProvider.autoDispose<List<Rec>>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'faculty') return const <Rec>[];
  return Repo.i.students(session);
});

final facultyLeaveRequestsProvider = FutureProvider.autoDispose<List<Rec>>((ref) async {
  final session = ref.watch(authProvider).session;
  if (session == null || session.role != 'faculty') return const <Rec>[];
  return Repo.i.leaveRequestsForStaff(session);
});
