import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../config/app_router.dart';
import '../providers/app_providers.dart';

class ChatbyetShell extends StatelessWidget {
  final Widget child;
  const ChatbyetShell({super.key, required this.child});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppProviders>();
    final isWide = MediaQuery.of(context).size.width >= 900;

    final navItems = const [
      (ChatbyetRoute.dashboard, Icons.dashboard_outlined, 'Dashboard'),
      (ChatbyetRoute.hostel, Icons.apartment_outlined, 'Hostel / Day Scholar'),
      (ChatbyetRoute.digitalId, Icons.badge_outlined, 'Digital ID Card'),
      (ChatbyetRoute.alumni, Icons.groups_outlined, 'Alumni Meet'),
      (ChatbyetRoute.timetable, Icons.calendar_view_week_outlined, 'Smart Timetable'),
    ];

    Widget sidebarContent = Container(
      width: 260,
      color: Theme.of(context).cardColor,
      padding: const EdgeInsets.symmetric(vertical: 20, horizontal: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: const Color(0xFF2563EB),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: const Icon(Icons.school, color: Colors.white),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'CHATBYET',
                      style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
                    ),
                    Text(
                      app.role.label,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          ...navItems.map((item) {
            final selected = app.route == item.$1;
            return Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: ListTile(
                selected: selected,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                leading: Icon(item.$2),
                title: Text(item.$3, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                onTap: () {
                  app.navigate(item.$1);
                  if (!isWide) Navigator.of(context).pop();
                },
              ),
            );
          }),
          const Spacer(),
          OutlinedButton.icon(
            onPressed: app.signOut,
            icon: const Icon(Icons.logout, size: 18),
            label: const Text('Sign Out'),
          ),
        ],
      ),
    );

    return Scaffold(
      appBar: AppBar(
        title: Text(AppRouter.titleFor(app.route)),
        actions: [
          IconButton(
            tooltip: 'Toggle Dark Mode',
            icon: Icon(app.darkMode ? Icons.light_mode : Icons.dark_mode),
            onPressed: app.toggleDarkMode,
          ),
          IconButton(
            tooltip: 'Notifications',
            icon: const Icon(Icons.notifications_outlined),
            onPressed: () {
              showDialog<void>(
                context: context,
                builder: (ctx) => AlertDialog(
                  title: const Text('Campus Notifications'),
                  content: SizedBox(
                    width: 340,
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: app.notifications
                          .take(5)
                          .map((n) => ListTile(dense: true, title: Text(n)))
                          .toList(),
                    ),
                  ),
                  actions: [
                    TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
                  ],
                ),
              );
            },
          ),
        ],
      ),
      drawer: isWide ? null : Drawer(child: sidebarContent),
      body: Row(
        children: [
          if (isWide) sidebarContent,
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: child,
            ),
          ),
        ],
      ),
    );
  }
}
