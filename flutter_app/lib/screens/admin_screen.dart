import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'admin_management_tabs.dart';
import 'faculty_shell.dart' show StudentsTab;
import 'faculty_templates_screen.dart';
import 'settings_page.dart';
import 'widgets.dart';

class AdminScreen extends StatefulWidget {
  const AdminScreen({super.key, required this.session});
  final Session session;

  @override
  State<AdminScreen> createState() => _AdminScreenState();
}

class _AdminScreenState extends State<AdminScreen> {
  int index = 0;

  @override
  Widget build(BuildContext context) {
    final s = widget.session;
    void go(int i) => setState(() => index = i);
    final pages = <Widget>[
      _AdminHubTab(session: s, go: go),
      AdminDepartmentsTab(session: s),
      AdminFacultyTab(session: s),
      StudentsTab(session: s),
      AdminPolicyNewsTab(session: s),
      TemplatesTab(session: s),
      AdminAuditTab(session: s),
      SettingsPage(session: s),
    ];
    const titles = ['Smart Byte · Admin', 'Departments', 'Faculty', 'Students', 'Policy & News', 'Reports', 'Audit Log', 'Settings'];
    return ResponsiveShell(
      title: titles[index],
      index: index,
      onSelected: go,
      destinations: const [
        NavigationDestination(icon: Icon(Icons.grid_view_outlined), selectedIcon: Icon(Icons.grid_view), label: 'Hub'),
        NavigationDestination(icon: Icon(Icons.apartment_outlined), selectedIcon: Icon(Icons.apartment), label: 'Depts'),
        NavigationDestination(icon: Icon(Icons.badge_outlined), selectedIcon: Icon(Icons.badge), label: 'Faculty'),
        NavigationDestination(icon: Icon(Icons.groups_outlined), selectedIcon: Icon(Icons.groups), label: 'Students'),
        NavigationDestination(icon: Icon(Icons.campaign_outlined), selectedIcon: Icon(Icons.campaign), label: 'News'),
        NavigationDestination(icon: Icon(Icons.description_outlined), selectedIcon: Icon(Icons.description), label: 'Reports'),
        NavigationDestination(icon: Icon(Icons.history), selectedIcon: Icon(Icons.history), label: 'Audit'),
        NavigationDestination(icon: Icon(Icons.settings_outlined), selectedIcon: Icon(Icons.settings), label: 'Settings'),
      ],
      body: pages[index],
    );
  }
}

class _AdminHubTab extends StatelessWidget {
  const _AdminHubTab({required this.session, required this.go});
  final Session session;
  final ValueChanged<int> go;

  @override
  Widget build(BuildContext context) => Async<List<Object>>(
        future: Future.wait<Object>([
          Repo.i.students(session),
          Repo.i.departments(session.collegeId),
          Repo.i.facultyList(session),
        ]),
        builder: (d) {
          final studentCount = (d[0] as List).length;
          final deptCount = (d[1] as List).length;
          final facultyCount = (d[2] as List).length;
          return ListView(padding: const EdgeInsets.all(16), children: [
            GradientHeroCard(
              gradient: BrandColors.adminGradient,
              title: 'Hello Admin! 👋',
              subtitle: '${session.name} • Welcome to SMART BYTE Campus Governance',
              avatarText: session.name,
              trailing: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: Colors.white.withValues(alpha: 0.25)),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text('$studentCount', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)),
                    const Text('Students', style: TextStyle(color: Color(0xFFE0E7FF), fontSize: 10, fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            Row(children: [
              Expanded(child: StatTile('Total Students', '$studentCount', color: const Color(0xFF6D28D9))),
              const SizedBox(width: 10),
              Expanded(child: StatTile('Departments', '$deptCount', color: const Color(0xFF4F46E5))),
              const SizedBox(width: 10),
              Expanded(child: StatTile('Faculty', '$facultyCount', color: const Color(0xFF0284C7))),
            ]),
            const SizedBox(height: 16),
            GridView.count(
          crossAxisCount: 3,
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          mainAxisSpacing: 12,
          crossAxisSpacing: 12,
          childAspectRatio: 0.96,
          children: [
            QuickModuleTile(label: 'Departments', icon: Icons.apartment_rounded, color: BrandColors.royalBlue, onTap: () => go(1)),
            QuickModuleTile(label: 'Faculty', icon: Icons.badge_rounded, color: const Color(0xFFE11D48), onTap: () => go(2)),
            QuickModuleTile(label: 'Students', icon: Icons.groups_rounded, color: const Color(0xFF4F46E5), onTap: () => go(3)),
            QuickModuleTile(label: 'Policy', icon: Icons.calendar_month_rounded, color: const Color(0xFF10B981), onTap: () => go(4)),
            QuickModuleTile(label: 'Permissions', icon: Icons.lock_person_rounded, color: const Color(0xFFF59E0B), onTap: () => go(2)),
            QuickModuleTile(label: 'Reports', icon: Icons.assessment_rounded, color: BrandColors.violet, onTap: () => go(5)),
            QuickModuleTile(label: 'Templates', icon: Icons.description_rounded, color: const Color(0xFF2563EB), onTap: () => go(5)),
            QuickModuleTile(label: 'College News', icon: Icons.notifications_active_rounded, color: const Color(0xFFEF4444), onTap: () => go(4)),
            QuickModuleTile(label: 'Audit & Settings', icon: Icons.settings_rounded, color: const Color(0xFF0284C7), onTap: () => go(6)),
          ],
        ),
      ]);
        },
      );
}
