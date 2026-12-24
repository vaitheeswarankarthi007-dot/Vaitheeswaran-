import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import 'config/app_config.dart';
import 'config/app_router.dart';
import 'config/app_theme.dart';
import 'providers/app_providers.dart';
import 'screens/alumni/alumni_screen.dart';
import 'screens/dashboard/dashboard_screen.dart';
import 'screens/digital_id/digital_id_screen.dart';
import 'screens/hostel/hostel_screen.dart';
import 'screens/login/login_screen.dart';
import 'screens/timetable/timetable_screen.dart';
import 'widgets/chatbyet_shell.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  // Replace YOUR_SUPABASE_PROJECT_URL and YOUR_SUPABASE_ANON_KEY in AppConfig or via --dart-define
  const supabaseUrl = AppConfig.supabaseUrl;
  const supabaseAnonKey = AppConfig.supabaseAnonKey;
  if (supabaseUrl.startsWith('https://') &&
      supabaseAnonKey != 'YOUR_SUPABASE_ANON_KEY') {
    await Supabase.initialize(
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
    );
  }

  runApp(
    ChangeNotifierProvider(
      create: (_) => AppProviders(),
      child: const ChatbyetApp(),
    ),
  );
}

class ChatbyetApp extends StatelessWidget {
  const ChatbyetApp({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppProviders>();

    return MaterialApp(
      title: AppConfig.appName,
      debugShowCheckedModeBanner: false,
      themeMode: app.darkMode ? ThemeMode.dark : ThemeMode.light,
      theme: AppTheme.lightTheme(),
      darkTheme: AppTheme.darkTheme(),
      home: app.isAuthenticated ? _buildShell(app.route) : const LoginScreen(),
    );
  }

  Widget _buildShell(ChatbyetRoute route) {
    Widget screen;
    switch (route) {
      case ChatbyetRoute.login:
      case ChatbyetRoute.dashboard:
        screen = const DashboardScreen();
        break;
      case ChatbyetRoute.hostel:
        screen = const HostelScreen();
        break;
      case ChatbyetRoute.digitalId:
        screen = const DigitalIdScreen();
        break;
      case ChatbyetRoute.alumni:
        screen = const AlumniScreen();
        break;
      case ChatbyetRoute.timetable:
        screen = const TimetableScreen();
        break;
    }
    return ChatbyetShell(child: screen);
  }
}
