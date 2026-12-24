import 'package:flutter/material.dart';
import '../data/otp_service.dart';
import '../data/repository.dart';
import 'brand_widgets.dart';
export 'brand_widgets.dart';

void snack(BuildContext c, String m) =>
    ScaffoldMessenger.of(c).showSnackBar(SnackBar(content: Text(m)));

String rupee(Object? n) => 'Rs.$n';

Future<bool> runAction(BuildContext c, Future<String?> Function() f, {String ok = 'Saved'}) async {
  try {
    final err = await f();
    if (c.mounted) snack(c, err ?? ok);
    return err == null;
  } on AccessDenied catch (e) {
    if (c.mounted) snack(c, e.toString());
    return false;
  } catch (e) {
    if (c.mounted) snack(c, 'Error: $e');
    return false;
  }
}

class Async<T> extends StatelessWidget {
  const Async({super.key, required this.future, required this.builder});
  final Future<T> future;
  final Widget Function(T) builder;

  @override
  Widget build(BuildContext context) => FutureBuilder<T>(
        future: future,
        builder: (c, snap) {
          if (snap.hasError) return Center(child: Text('Error: ${snap.error}'));
          if (!snap.hasData) return const Center(child: CircularProgressIndicator());
          return builder(snap.data as T);
        },
      );
}

class GradientHeroCard extends StatelessWidget {
  const GradientHeroCard({
    super.key,
    required this.title,
    required this.subtitle,
    this.avatarText,
    this.trailing,
    this.gradient,
  });

  final String title;
  final String subtitle;
  final String? avatarText;
  final Widget? trailing;
  final LinearGradient? gradient;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          gradient: gradient ?? BrandColors.gradient,
          borderRadius: BorderRadius.circular(26),
          boxShadow: const [BoxShadow(color: Color(0x282D4FC5), blurRadius: 20, offset: Offset(0, 10))],
        ),
        child: Row(children: [
          if (avatarText != null) ...[
            CircleAvatar(
              radius: 26,
              backgroundColor: Colors.white,
              child: Text(
                avatarText!.isEmpty ? '?' : avatarText![0].toUpperCase(),
                style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: BrandColors.royalBlue),
              ),
            ),
            const SizedBox(width: 14),
          ],
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w800)),
              const SizedBox(height: 4),
              Text(subtitle, style: const TextStyle(color: Color(0xFFE0E7FF), fontSize: 12.5)),
            ]),
          ),
          if (trailing != null) trailing!,
        ]),
      );
}

class QuickModuleTile extends StatelessWidget {
  const QuickModuleTile({
    super.key,
    required this.label,
    required this.icon,
    required this.color,
    required this.onTap,
    this.badge,
  });

  final String label;
  final IconData icon;
  final Color color;
  final String? badge;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(20),
          side: const BorderSide(color: BrandColors.border),
        ),
        child: InkWell(
          borderRadius: BorderRadius.circular(20),
          onTap: onTap,
          child: Padding(
            padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
              Container(
                width: 44,
                height: 44,
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    colors: [color, color.withValues(alpha: 0.78)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(14),
                  boxShadow: [
                    BoxShadow(color: color.withValues(alpha: 0.25), blurRadius: 8, offset: const Offset(0, 4)),
                  ],
                ),
                child: Icon(icon, color: Colors.white, size: 22),
              ),
              const SizedBox(height: 8),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: BrandColors.ink),
              ),
              if (badge != null) ...[
                const SizedBox(height: 2),
                Text(badge!, style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: color)),
              ],
            ]),
          ),
        ),
      );
}

class QuickSheetAction {
  const QuickSheetAction({
    required this.label,
    required this.icon,
    required this.onTap,
    this.color = BrandColors.royalBlue,
  });

  final String label;
  final IconData icon;
  final VoidCallback onTap;
  final Color color;
}

class ResponsiveShell extends StatelessWidget {
  const ResponsiveShell({
    super.key,
    required this.title,
    required this.index,
    required this.destinations,
    required this.onSelected,
    required this.body,
    this.actions,
    this.quickActions,
  });

  final String title;
  final int index;
  final List<NavigationDestination> destinations;
  final ValueChanged<int> onSelected;
  final Widget body;
  final List<Widget>? actions;
  final List<QuickSheetAction>? quickActions;

  void _openQuickSheet(BuildContext context) {
    final items = quickActions ?? const [];
    if (items.isEmpty) return;
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => Container(
        decoration: const BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
        ),
        padding: EdgeInsets.fromLTRB(20, 12, 20, MediaQuery.paddingOf(ctx).bottom + 20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Center(
              child: Container(
                width: 40,
                height: 5,
                decoration: BoxDecoration(
                  color: const Color(0xFFCBD5E1),
                  borderRadius: BorderRadius.circular(99),
                ),
              ),
            ),
            const SizedBox(height: 14),
            Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Quick Access', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: BrandColors.ink)),
                      Text('One-tap thumb shortcuts & campus modules', style: TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                    ],
                  ),
                ),
                IconButton(
                  tooltip: 'Close',
                  icon: const Icon(Icons.close_rounded),
                  onPressed: () => Navigator.pop(ctx),
                ),
              ],
            ),
            const SizedBox(height: 12),
            GridView.count(
              crossAxisCount: 2,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 2.55,
              children: [
                for (final item in items)
                  Material(
                    color: const Color(0xFFF8FAFC),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                      side: const BorderSide(color: BrandColors.border),
                    ),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(16),
                      onTap: () {
                        Navigator.pop(ctx);
                        item.onTap();
                      },
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        child: Row(
                          children: [
                            Container(
                              width: 34,
                              height: 34,
                              decoration: BoxDecoration(
                                color: item.color.withValues(alpha: 0.14),
                                borderRadius: BorderRadius.circular(10),
                              ),
                              child: Icon(item.icon, size: 18, color: item.color),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                item.label,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: BrandColors.ink),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final wide = MediaQuery.sizeOf(context).width >= 720;
    final hasQuick = quickActions != null && quickActions!.isNotEmpty;
    final mobileDestinations = hasQuick
        ? [
            ...destinations,
            const NavigationDestination(
              icon: Icon(Icons.apps_rounded),
              selectedIcon: Icon(Icons.apps_rounded),
              label: 'More',
            ),
          ]
        : destinations;

    return Scaffold(
      appBar: AppBar(
        toolbarHeight: wide ? 56 : 50,
        title: Text(title, style: const TextStyle(fontWeight: FontWeight.bold, fontSize: 17)),
        actions: [
          ...?actions,
          if (hasQuick && wide)
            IconButton(
              tooltip: 'Quick Access',
              icon: const Icon(Icons.apps_rounded),
              onPressed: () => _openQuickSheet(context),
            ),
        ],
      ),
      body: wide
          ? Row(children: [
              NavigationRail(
                backgroundColor: Colors.white,
                selectedIndex: index,
                onDestinationSelected: onSelected,
                labelType: NavigationRailLabelType.all,
                destinations: [
                  for (final d in destinations)
                    NavigationRailDestination(
                      icon: d.icon,
                      selectedIcon: d.selectedIcon ?? d.icon,
                      label: Text(d.label),
                    ),
                ],
              ),
              const VerticalDivider(width: 1),
              Expanded(child: body),
            ])
          : body,
      bottomNavigationBar: wide
          ? null
          : NavigationBarTheme(
              data: NavigationBarThemeData(
                height: 64,
                labelTextStyle: WidgetStateProperty.all(
                  const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
                ),
              ),
              child: NavigationBar(
                backgroundColor: Colors.white,
                selectedIndex: index,
                onDestinationSelected: (i) {
                  if (hasQuick && i == destinations.length) {
                    _openQuickSheet(context);
                  } else {
                    onSelected(i);
                  }
                },
                destinations: mobileDestinations,
              ),
            ),
    );
  }
}

class SectionCard extends StatelessWidget {
  const SectionCard({super.key, required this.title, required this.child});
  final String title;
  final Widget child;

  @override
  Widget build(BuildContext context) => Card(
        margin: const EdgeInsets.only(bottom: 12),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text(title, style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.bold)),
            const SizedBox(height: 10),
            child,
          ]),
        ),
      );
}

class StatTile extends StatelessWidget {
  const StatTile(this.label, this.value, {super.key, this.color});
  final String label;
  final String value;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final c = color ?? BrandColors.royalBlue;
    return Container(
      width: 108,
      padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 8),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: BrandColors.border),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(children: [
        Text(value, style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold, color: c)),
        const SizedBox(height: 2),
        Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11.5, color: Color(0xFF475569))),
      ]),
    );
  }
}

class EmptyNote extends StatelessWidget {
  const EmptyNote(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) =>
      Padding(padding: const EdgeInsets.all(24), child: Center(child: Text(text, textAlign: TextAlign.center)));
}

Future<List<String>?> formDialog(
  BuildContext context,
  String title,
  List<String> labels, {
  Set<int> numeric = const {},
  Set<int> obscure = const {},
  List<String>? initial,
  String? note,
}) {
  final ctrls = [
    for (var i = 0; i < labels.length; i++)
      TextEditingController(text: initial != null && i < initial.length ? initial[i] : '')
  ];
  return showDialog<List<String>>(
    context: context,
    builder: (ctx) => AlertDialog(
      title: Text(title),
      content: SingleChildScrollView(
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          if (note != null) Padding(padding: const EdgeInsets.only(bottom: 8), child: Text(note)),
          for (var i = 0; i < labels.length; i++)
            Padding(
              padding: const EdgeInsets.only(top: 8),
              child: TextField(
                controller: ctrls[i],
                obscureText: obscure.contains(i),
                keyboardType: numeric.contains(i) ? TextInputType.number : TextInputType.text,
                decoration: InputDecoration(labelText: labels[i]),
              ),
            ),
        ]),
      ),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
        FilledButton(
          onPressed: () => Navigator.pop(ctx, ctrls.map((c) => c.text.trim()).toList()),
          child: const Text('Save'),
        ),
      ],
    ),
  );
}

Future<bool> verifyOtpDialog(BuildContext context, String mobile) async {
  final svc = OtpService();
  final challenge = await svc.sendOtp(mobile);
  if (!context.mounted) return false;
  final ctrl = TextEditingController();
  final ok = await showDialog<bool>(
    context: context,
    barrierDismissible: false,
    builder: (ctx) => AlertDialog(
      title: const Text('Verify mobile number'),
      content: Column(mainAxisSize: MainAxisSize.min, children: [
        Text(
          challenge.demoCode != null
              ? 'OTP sent to $mobile (Demo code: ${challenge.demoCode})'
              : 'Enter the 6-digit OTP sent to $mobile',
        ),
        const SizedBox(height: 8),
        TextField(
          controller: ctrl,
          keyboardType: TextInputType.number,
          maxLength: 6,
          decoration: const InputDecoration(labelText: 'Enter OTP'),
        ),
      ]),
      actions: [
        TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
        FilledButton(
          onPressed: () async {
            final verified = await svc.verify(challenge, ctrl.text);
            if (ctx.mounted) Navigator.pop(ctx, verified);
          },
          child: const Text('Verify'),
        ),
      ],
    ),
  );
  return ok ?? false;
}
