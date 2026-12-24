import 'package:flutter/material.dart';
import '../core/constants/app_constants.dart';
import '../core/theme/app_theme.dart';
import 'auth_screen.dart';

class WelcomeScreen extends StatelessWidget {
  const WelcomeScreen({super.key});

  void _go(BuildContext c, String role, {bool preferGoogleCloud = false}) => Navigator.push(
        c,
        MaterialPageRoute(
          builder: (_) => AuthScreen(role: role, preferGoogleCloud: preferGoogleCloud),
        ),
      );

  void _showComplianceDialog(BuildContext context, String title, String message) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          FilledButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(
          gradient: AppTheme.institutionalGradient,
        ),
        child: SafeArea(
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 520),
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Hero Header matching College Management System crest layout
                    Container(
                      padding: const EdgeInsets.fromLTRB(20, 18, 20, 22),
                      decoration: BoxDecoration(
                        gradient: const LinearGradient(
                          colors: [Color(0xFF0A2463), Color(0xFF1D62D8)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                        borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
                        border: Border.all(color: Colors.white.withValues(alpha: 0.18)),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Row(
                                children: [
                                  Container(
                                    padding: const EdgeInsets.all(6),
                                    decoration: BoxDecoration(
                                      color: Colors.white.withValues(alpha: 0.14),
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(color: Colors.white.withValues(alpha: 0.24)),
                                    ),
                                    child: const Icon(Icons.verified_user_rounded, color: Colors.white, size: 16),
                                  ),
                                  const SizedBox(width: 8),
                                  const Text(
                                    'Smart Byte',
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontWeight: FontWeight.w800,
                                      fontSize: 14,
                                    ),
                                  ),
                                ],
                              ),
                              const Row(
                                children: [
                                  Icon(Icons.shield_outlined, color: Colors.white, size: 16),
                                  SizedBox(width: 5),
                                  Text(
                                    'Secure & Trusted',
                                    style: TextStyle(
                                      color: Colors.white,
                                      fontSize: 11.5,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                          const SizedBox(height: 18),
                          Row(
                            children: [
                              Container(
                                width: 64,
                                height: 64,
                                decoration: BoxDecoration(
                                  color: Colors.white.withValues(alpha: 0.14),
                                  borderRadius: BorderRadius.circular(18),
                                  border: Border.all(color: const Color(0xFFFACC15).withValues(alpha: 0.55)),
                                ),
                                child: const Icon(Icons.school_rounded, color: Colors.white, size: 36),
                              ),
                              const SizedBox(width: 14),
                              const Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      'College Management System',
                                      style: TextStyle(
                                        color: Colors.white,
                                        fontSize: 21,
                                        fontWeight: FontWeight.w900,
                                        height: 1.15,
                                      ),
                                    ),
                                    SizedBox(height: 6),
                                    Text(
                                      'Learn  •  Grow  •  Achieve',
                                      style: TextStyle(
                                        color: Color(0xFFDBEAFE),
                                        fontSize: 12.5,
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),

                    // Arched White Welcome & Role Selector Card
                    Container(
                      padding: const EdgeInsets.fromLTRB(20, 24, 20, 22),
                      decoration: BoxDecoration(
                        color: Theme.of(context).colorScheme.surface,
                        borderRadius: const BorderRadius.vertical(bottom: Radius.circular(28)),
                        boxShadow: [
                          BoxShadow(
                            color: Colors.black.withValues(alpha: 0.2),
                            blurRadius: 24,
                            offset: const Offset(0, 10),
                          ),
                        ],
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Text(
                            AppConstants.welcomeHeadline,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 24,
                              fontWeight: FontWeight.w900,
                              color: Theme.of(context).colorScheme.onSurface,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Sign in to access your account',
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 13,
                              color: Theme.of(context).colorScheme.onSurfaceVariant,
                            ),
                          ),
                          const SizedBox(height: 18),
                          _RoleSelectTile(
                            title: 'Student',
                            subtitle: 'View attendance, fees, results & timetable',
                            icon: Icons.school_rounded,
                            highlighted: true,
                            onTap: () => _go(context, 'student'),
                          ),
                          const SizedBox(height: 11),
                          _RoleSelectTile(
                            title: 'Faculty / Staff',
                            subtitle: 'Manage students, attendance & performance',
                            icon: Icons.co_present_rounded,
                            highlighted: false,
                            onTap: () => _go(context, 'faculty'),
                          ),
                          const SizedBox(height: 11),
                          _RoleSelectTile(
                            title: 'College Admin',
                            subtitle: 'Mandatory MFA, accounts & campus governance',
                            icon: Icons.admin_panel_settings_rounded,
                            highlighted: false,
                            onTap: () => _go(context, 'admin'),
                          ),
                          const SizedBox(height: 16),
                          Row(
                            children: [
                              Expanded(child: Divider(color: Theme.of(context).colorScheme.outlineVariant)),
                              Padding(
                                padding: const EdgeInsets.symmetric(horizontal: 10),
                                child: Text(
                                  'OR',
                                  style: TextStyle(
                                    fontSize: 11,
                                    fontWeight: FontWeight.w800,
                                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                                  ),
                                ),
                              ),
                              Expanded(child: Divider(color: Theme.of(context).colorScheme.outlineVariant)),
                            ],
                          ),
                          const SizedBox(height: 12),
                          OutlinedButton.icon(
                            onPressed: () => _go(context, 'student', preferGoogleCloud: true),
                            style: OutlinedButton.styleFrom(
                              padding: const EdgeInsets.symmetric(vertical: 14, horizontal: 16),
                              side: BorderSide(color: Theme.of(context).colorScheme.outlineVariant),
                              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                            ),
                            icon: const Icon(Icons.g_mobiledata_rounded, size: 28, color: Color(0xFF4285F4)),
                            label: const Text(
                              'Continue with Google',
                              style: TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                            ),
                          ),
                          const SizedBox(height: 16),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 12),
                            decoration: BoxDecoration(
                              color: Theme.of(context).colorScheme.surfaceContainerHighest.withValues(alpha: 0.45),
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: Theme.of(context).colorScheme.outlineVariant,
                              ),
                            ),
                            child: const Row(
                              children: [
                                Expanded(
                                  child: _TrustBadge(
                                    icon: Icons.verified_user_rounded,
                                    color: Color(0xFF16A34A),
                                    title: 'OTP Verification',
                                    subtitle: 'Extra security',
                                  ),
                                ),
                                Expanded(
                                  child: _TrustBadge(
                                    icon: Icons.lock_rounded,
                                    color: AppTheme.navyPrimary,
                                    title: 'Secure Access',
                                    subtitle: 'Your data is safe',
                                  ),
                                ),
                                Expanded(
                                  child: _TrustBadge(
                                    icon: Icons.shield_rounded,
                                    color: Color(0xFF16A34A),
                                    title: 'Privacy First',
                                    subtitle: 'No data sharing',
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),

                    const SizedBox(height: 16),
                    Wrap(
                      alignment: WrapAlignment.center,
                      spacing: 14,
                      runSpacing: 6,
                      children: [
                        TextButton(
                          onPressed: () => _showComplianceDialog(
                            context,
                            'Privacy Policy',
                            AppConstants.privacySummary,
                          ),
                          child: const Text('Privacy Policy', style: TextStyle(color: Colors.white, fontSize: 12)),
                        ),
                        TextButton(
                          onPressed: () => _showComplianceDialog(
                            context,
                            'Terms & Conditions',
                            AppConstants.termsSummary,
                          ),
                          child: const Text('Terms & Conditions', style: TextStyle(color: Colors.white, fontSize: 12)),
                        ),
                        TextButton(
                          onPressed: () => _showComplianceDialog(
                            context,
                            'Contact Support',
                            'Campus Help Desk: ${AppConstants.supportEmail}',
                          ),
                          child: const Text('Contact Support', style: TextStyle(color: Colors.white, fontSize: 12)),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Text(
                      'Building a Better Future Together',
                      textAlign: TextAlign.center,
                      style: TextStyle(
                        color: Colors.white.withValues(alpha: 0.8),
                        fontSize: 12,
                        fontStyle: FontStyle.italic,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _RoleSelectTile extends StatelessWidget {
  const _RoleSelectTile({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.highlighted,
    required this.onTap,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final bool highlighted;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final bgGradient = highlighted
        ? const LinearGradient(
            colors: [Color(0xFF1C87FA), Color(0xFF0A3193)],
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
          )
        : null;

    return Material(
      color: highlighted ? Colors.transparent : Theme.of(context).colorScheme.surface,
      borderRadius: BorderRadius.circular(18),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            gradient: bgGradient,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(
              color: highlighted
                  ? const Color(0xFF1C87FA)
                  : Theme.of(context).colorScheme.outlineVariant,
            ),
          ),
          child: Row(
            children: [
              Container(
                height: 46,
                width: 46,
                decoration: BoxDecoration(
                  color: highlighted
                      ? Colors.white.withValues(alpha: 0.18)
                      : AppTheme.royalBlue.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(
                  icon,
                  color: highlighted ? Colors.white : AppTheme.navyPrimary,
                  size: 25,
                ),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: TextStyle(
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                        color: highlighted ? Colors.white : Theme.of(context).colorScheme.onSurface,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: TextStyle(
                        fontSize: 11.5,
                        color: highlighted
                            ? const Color(0xFFDBEAFE)
                            : Theme.of(context).colorScheme.onSurfaceVariant,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(
                Icons.arrow_forward_ios_rounded,
                color: highlighted ? Colors.white : AppTheme.royalBlue,
                size: 16,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _TrustBadge extends StatelessWidget {
  const _TrustBadge({
    required this.icon,
    required this.color,
    required this.title,
    required this.subtitle,
  });

  final IconData icon;
  final Color color;
  final String title;
  final String subtitle;

  @override
  Widget build(BuildContext context) {
    return Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, color: color, size: 18),
        const SizedBox(height: 4),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700),
        ),
        Text(
          subtitle,
          textAlign: TextAlign.center,
          style: TextStyle(
            fontSize: 9.5,
            color: Theme.of(context).colorScheme.onSurfaceVariant,
          ),
        ),
      ],
    );
  }
}
