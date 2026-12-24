import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../../data/session.dart';
import '../../screens/admin_screen.dart';
import '../../screens/auth_screen.dart';
import '../../screens/faculty_shell.dart';
import '../../screens/security/security_settings_screen.dart';
import '../../screens/student_shell.dart';
import '../../screens/welcome_screen.dart';
import '../constants/app_constants.dart';

GoRouter buildAppRouter({Session? activeSession}) {
  return GoRouter(
    initialLocation: AppConstants.routeWelcome,
    routes: [
      GoRoute(
        path: AppConstants.routeWelcome,
        builder: (context, state) => const WelcomeScreen(),
      ),
      GoRoute(
        path: '${AppConstants.routeLogin}/:role',
        builder: (context, state) {
          final role = state.pathParameters['role'] ?? 'student';
          return AuthScreen(role: role);
        },
      ),
      GoRoute(
        path: AppConstants.routeStudent,
        builder: (context, state) {
          final session = state.extra as Session? ?? activeSession;
          if (session == null) return const WelcomeScreen();
          return StudentShell(session: session);
        },
      ),
      GoRoute(
        path: AppConstants.routeFaculty,
        builder: (context, state) {
          final session = state.extra as Session? ?? activeSession;
          if (session == null) return const WelcomeScreen();
          return FacultyShell(session: session);
        },
      ),
      GoRoute(
        path: AppConstants.routeAdmin,
        builder: (context, state) {
          final session = state.extra as Session? ?? activeSession;
          if (session == null) return const WelcomeScreen();
          return AdminScreen(session: session);
        },
      ),
      GoRoute(
        path: AppConstants.routeSecurity,
        builder: (context, state) {
          final session = state.extra as Session? ?? activeSession;
          if (session == null) return const WelcomeScreen();
          return SecuritySettingsScreen(session: session);
        },
      ),
    ],
    errorBuilder: (context, state) => Scaffold(
      body: Center(
        child: TextButton(
          onPressed: () => context.go(AppConstants.routeWelcome),
          child: const Text('Return to Welcome Screen'),
        ),
      ),
    ),
  );
}
