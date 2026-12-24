import 'dart:ui';
import 'package:flutter/material.dart';

class BrandColors {
  static const royalBlue = Color(0xFF315BDB);
  static const violet = Color(0xFF7547E8);
  static const cosmicPurple = Color(0xFF873BFF);
  static const cosmicBlue = Color(0xFF168CFF);
  static const ink = Color(0xFF172554);
  static const canvas = Color(0xFFF4F6FC);
  static const border = Color(0xFFE2E8F4);
  static const studentBlue = Color(0xFF2871E8);
  static const facultyPurple = Color(0xFF7448E8);
  static const adminOrange = Color(0xFFF08A35);
  static const gradient = LinearGradient(
    colors: [Color(0xFF2456D8), Color(0xFF7047E8)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  static const studentGradient = LinearGradient(
    colors: [Color(0xFF0284C7), Color(0xFF0EA5E9), Color(0xFF14B8A6)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  static const facultyGradient = LinearGradient(
    colors: [Color(0xFF059669), Color(0xFF0D9488), Color(0xFF06B6D4)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  static const adminGradient = LinearGradient(
    colors: [Color(0xFF6D28D9), Color(0xFF4F46E5), Color(0xFF3B82F6)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  static const cosmicBgGradient = LinearGradient(
    colors: [Color(0xFF080D27), Color(0xFF191044), Color(0xFF061B35)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );
  static const cosmicBtnGradient = LinearGradient(
    colors: [cosmicPurple, cosmicBlue],
    begin: Alignment.centerLeft,
    end: Alignment.centerRight,
  );
}

class GlowOrb extends StatelessWidget {
  const GlowOrb(this.size, this.color, {super.key});
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(color: color, shape: BoxShape.circle),
      );
}

class CosmicBlurOrb extends StatelessWidget {
  const CosmicBlurOrb(this.color, {super.key});
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        width: 280,
        height: 280,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          boxShadow: [
            BoxShadow(
              color: color.withValues(alpha: 0.48),
              blurRadius: 120,
              spreadRadius: 50,
            ),
          ],
        ),
      );
}

class CosmicGlassBackground extends StatelessWidget {
  const CosmicGlassBackground({super.key, required this.child});
  final Widget child;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        height: double.infinity,
        decoration: const BoxDecoration(gradient: BrandColors.cosmicBgGradient),
        child: Stack(children: [
          const Positioned(top: -100, left: -80, child: CosmicBlurOrb(BrandColors.cosmicPurple)),
          const Positioned(bottom: -100, right: -80, child: CosmicBlurOrb(BrandColors.cosmicBlue)),
          child,
        ]),
      );
}

class FrostedGlassCard extends StatelessWidget {
  const FrostedGlassCard({super.key, required this.child, this.padding = const EdgeInsets.all(26)});
  final Widget child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(30),
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: 25, sigmaY: 25),
          child: Container(
            padding: padding,
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.09),
              borderRadius: BorderRadius.circular(30),
              border: Border.all(color: Colors.white.withValues(alpha: 0.25), width: 1.3),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: 0.35),
                  blurRadius: 30,
                  spreadRadius: 5,
                ),
              ],
            ),
            child: child,
          ),
        ),
      );
}

InputDecoration darkGlassInput(String label, IconData icon, {Widget? suffix}) => InputDecoration(
      labelText: label,
      labelStyle: TextStyle(color: Colors.white.withValues(alpha: 0.72), fontSize: 13.5),
      floatingLabelStyle: const TextStyle(color: Colors.white, fontWeight: FontWeight.w600),
      filled: true,
      fillColor: Colors.white.withValues(alpha: 0.10),
      prefixIcon: Icon(icon, color: Colors.white.withValues(alpha: 0.85)),
      suffixIcon: suffix,
      errorStyle: const TextStyle(color: Color(0xFFFCA5A5), fontSize: 11.5),
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.20)),
      ),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: BorderSide(color: Colors.white.withValues(alpha: 0.20)),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: BrandColors.cosmicBlue, width: 1.5),
      ),
      errorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: Color(0xFFF87171)),
      ),
      focusedErrorBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(16),
        borderSide: const BorderSide(color: Color(0xFFF87171), width: 1.5),
      ),
    );

class RoleSegmentedBar extends StatelessWidget {
  const RoleSegmentedBar({super.key, required this.selected, required this.disabled, required this.onChanged});
  final String selected;
  final bool disabled;
  final ValueChanged<String> onChanged;

  @override
  Widget build(BuildContext context) {
    Widget item(String value, String label) {
      final active = selected == value;
      return Expanded(
        child: GestureDetector(
          onTap: disabled ? null : () => onChanged(value),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 220),
            padding: const EdgeInsets.symmetric(vertical: 11),
            decoration: BoxDecoration(
              gradient: active ? BrandColors.cosmicBtnGradient : null,
              borderRadius: BorderRadius.circular(13),
            ),
            alignment: Alignment.center,
            child: Text(
              label,
              style: TextStyle(
                color: active ? Colors.white : Colors.white.withValues(alpha: 0.72),
                fontWeight: FontWeight.w600,
                fontSize: 13.5,
              ),
            ),
          ),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
      ),
      child: Row(children: [item('student', 'Student'), item('faculty', 'Faculty'), item('admin', 'Admin')]),
    );
  }
}

class CosmicGradientButton extends StatelessWidget {
  const CosmicGradientButton({super.key, required this.label, required this.busy, required this.onTap});
  final String label;
  final bool busy;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => GestureDetector(
        onTap: busy ? null : onTap,
        child: Container(
          width: double.infinity,
          height: 52,
          decoration: BoxDecoration(
            gradient: BrandColors.cosmicBtnGradient,
            borderRadius: BorderRadius.circular(18),
            boxShadow: [BoxShadow(color: BrandColors.cosmicPurple.withValues(alpha: 0.45), blurRadius: 20, offset: const Offset(0, 8))],
          ),
          alignment: Alignment.center,
          child: busy
              ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white))
              : Text(label, style: const TextStyle(color: Colors.white, fontSize: 15, fontWeight: FontWeight.bold, letterSpacing: 0.8)),
        ),
      );
}

class BrandPill extends StatelessWidget {
  const BrandPill({super.key, required this.text});
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: const Color(0xFFEAF0FF),
          borderRadius: BorderRadius.circular(30),
        ),
        child: Text(
          text,
          style: const TextStyle(
            fontSize: 9,
            letterSpacing: 0.8,
            fontWeight: FontWeight.w900,
            color: BrandColors.royalBlue,
          ),
        ),
      );
}

class GlassTag extends StatelessWidget {
  const GlassTag({super.key, required this.icon, required this.text});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.15),
          borderRadius: BorderRadius.circular(30),
          border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
        ),
        child: Row(mainAxisSize: MainAxisSize.min, children: [
          Icon(icon, size: 13, color: Colors.white),
          const SizedBox(width: 5),
          Text(
            text,
            style: const TextStyle(color: Colors.white, fontSize: 10, fontWeight: FontWeight.w700),
          ),
        ]),
      );
}

class AuthRoleCard extends StatelessWidget {
  const AuthRoleCard({
    super.key,
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.color,
  });

  final String title;
  final String subtitle;
  final IconData icon;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(22),
          border: Border.all(color: BrandColors.border),
        ),
        child: Row(children: [
          Container(
            height: 50,
            width: 50,
            decoration: BoxDecoration(color: color.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(16)),
            child: Icon(icon, color: color, size: 27),
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: BrandColors.ink)),
              const SizedBox(height: 3),
              Text(subtitle, style: const TextStyle(fontSize: 12, color: Color(0xFF7B879D))),
            ]),
          ),
          const BrandPill(text: 'SECURE'),
        ]),
      );
}
