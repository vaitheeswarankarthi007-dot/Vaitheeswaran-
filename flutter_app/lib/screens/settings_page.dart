import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'security/security_settings_screen.dart';
import 'staff_setup_screen.dart';
import 'welcome_screen.dart';
import 'widgets.dart';

class SettingsPage extends StatelessWidget {
  const SettingsPage({super.key, required this.session});
  final Session session;

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(16), children: [
        Card(
          child: ListTile(
            leading: const CircleAvatar(child: Icon(Icons.person)),
            title: Text(session.name),
            subtitle: Text('${session.role.toUpperCase()}${session.department.isNotEmpty ? ' • ${session.department}' : ''}'),
          ),
        ),
        const SizedBox(height: 8),
        if (session.role == 'faculty')
          ListTile(
            leading: const Icon(Icons.apartment_outlined),
            title: const Text('Edit College, Department, HOD & Advisor'),
            subtitle: Text(session.collegeName.isNotEmpty ? '${session.collegeName} • HOD ${session.hodName}' : 'Set up department details'),
            onTap: () => Navigator.push(
              context,
              MaterialPageRoute(builder: (_) => StaffSetupScreen(session: session, isEditing: true)),
            ),
          ),
        ListTile(
          leading: const Icon(Icons.verified_user_outlined),
          title: const Text('Security & Privacy'),
          subtitle: const Text('MFA status, active device sessions, and theme mode'),
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(builder: (_) => SecuritySettingsScreen(session: session)),
          ),
        ),
        ListTile(
          leading: const Icon(Icons.lock_outline),
          title: const Text('Change password'),
          onTap: () async {
            final v = await formDialog(
              context,
              'Change password',
              ['Current password', 'New password (min 6)'],
              obscure: {0, 1},
            );
            if (v == null || !context.mounted) return;
            await runAction(context, () => Repo.i.changePassword(session, v[0], v[1]), ok: 'Password changed');
          },
        ),
        const ListTile(
          leading: Icon(Icons.info_outline),
          title: Text('About'),
          subtitle: Text('Smart Byte · College Management System v2.0 — Dynamic Cloud Firestore & SQLite'),
        ),
        const SizedBox(height: 12),
        OutlinedButton.icon(
          style: OutlinedButton.styleFrom(
            foregroundColor: const Color(0xFFDC2626),
            backgroundColor: const Color(0xFFFEF2F2),
            side: const BorderSide(color: Color(0xFFFECACA)),
            padding: const EdgeInsets.symmetric(vertical: 14),
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          ),
          icon: const Icon(Icons.logout_rounded),
          label: const Text('Logout', style: TextStyle(fontWeight: FontWeight.w800)),
          onPressed: () async {
            await Repo.i.signOut();
            if (!context.mounted) return;
            Navigator.pushAndRemoveUntil(
              context,
              MaterialPageRoute(builder: (_) => const WelcomeScreen()),
              (r) => false,
            );
          },
        ),
      ]);
}
