import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../core/theme/app_theme.dart';
import '../../data/repository.dart';
import '../../providers/auth_provider.dart';
import '../../widgets/custom_button.dart';
import '../welcome_screen.dart';

class SecuritySettingsScreen extends ConsumerStatefulWidget {
  const SecuritySettingsScreen({super.key, required this.session});

  final Session session;

  @override
  ConsumerState<SecuritySettingsScreen> createState() => _SecuritySettingsScreenState();
}

class _SecuritySettingsScreenState extends ConsumerState<SecuritySettingsScreen> {
  final _currentCtrl = TextEditingController();
  final _newCtrl = TextEditingController();
  bool _biometricLock = false;
  bool _hideContactInfo = false;
  bool _busy = false;

  @override
  void dispose() {
    _currentCtrl.dispose();
    _newCtrl.dispose();
    super.dispose();
  }

  Future<void> _updatePassword() async {
    if (_currentCtrl.text.isEmpty || _newCtrl.text.length < 6) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Enter current password and a new password (min 6 chars).')),
      );
      return;
    }
    setState(() => _busy = true);
    final err = await Repo.i.changePassword(widget.session, _currentCtrl.text, _newCtrl.text);
    if (!mounted) return;
    setState(() => _busy = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(err ?? 'Password updated securely.')),
    );
    if (err == null) {
      _currentCtrl.clear();
      _newCtrl.clear();
    }
  }

  @override
  Widget build(BuildContext context) {
    final sessions = ref.read(sessionServiceProvider).activeSessions();
    final history = ref.read(authProvider.notifier).loginHistory;
    final themeMode = ref.watch(authProvider).themeMode;

    return Scaffold(
      appBar: AppBar(title: const Text('Security & Privacy')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Card(
            child: ListTile(
              leading: Icon(
                widget.session.role == 'admin' ? Icons.verified_user_rounded : Icons.security_rounded,
                color: AppTheme.royalBlue,
              ),
              title: Text(
                widget.session.role == 'admin'
                    ? 'Mandatory Multi-Factor Authentication (Enabled)'
                    : 'Role Account Security (${widget.session.role.toUpperCase()})',
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              subtitle: const Text(
                'Salted password hashes, brute-force lockout protection, and device tracking are active.',
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Change Password', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _currentCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'Current Password'),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: _newCtrl,
                    obscureText: true,
                    decoration: const InputDecoration(labelText: 'New Password (min 6 chars)'),
                  ),
                  const SizedBox(height: 12),
                  CustomButton(
                    label: 'Update Password',
                    busy: _busy,
                    onPressed: _updatePassword,
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Column(
              children: [
                SwitchListTile(
                  value: themeMode == ThemeMode.dark,
                  onChanged: (_) => ref.read(authProvider.notifier).toggleTheme(),
                  title: const Text('Dark Appearance'),
                  subtitle: const Text('Toggle crisp Light / Dark interface mode'),
                ),
                SwitchListTile(
                  value: _biometricLock,
                  onChanged: (v) => setState(() => _biometricLock = v),
                  title: const Text('Biometric Unlock'),
                  subtitle: const Text('Require device fingerprint or face authentication'),
                ),
                SwitchListTile(
                  value: _hideContactInfo,
                  onChanged: (v) => setState(() => _hideContactInfo = v),
                  title: const Text('Directory Contact Privacy'),
                  subtitle: const Text('Hide phone number in campus directory listings'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('Active Device Sessions (${sessions.length})',
                      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 8),
                  if (sessions.isEmpty)
                    const Text('Current session active on this device.')
                  else
                    for (final s in sessions)
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        leading: const Icon(Icons.devices_rounded),
                        title: Text(s.deviceName),
                        subtitle: Text('${s.platform.toUpperCase()} • ${s.isCurrent ? 'This device' : s.ipAddress}'),
                      ),
                  const SizedBox(height: 8),
                  CustomButton(
                    label: 'Logout All Devices',
                    outlined: true,
                    icon: Icons.logout_rounded,
                    onPressed: () async {
                      await ref.read(authProvider.notifier).signOut();
                      if (!context.mounted) return;
                      Navigator.pushAndRemoveUntil(
                        context,
                        MaterialPageRoute(builder: (_) => const WelcomeScreen()),
                        (_) => false,
                      );
                    },
                  ),
                ],
              ),
            ),
          ),
          if (history.isNotEmpty) ...[
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Recent Login History', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 8),
                    for (final item in history.take(10))
                      ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text('${item.identifier} (${item.outcome})'),
                        subtitle: Text('${item.deviceName} • ${item.timestamp}'),
                      ),
                  ],
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
