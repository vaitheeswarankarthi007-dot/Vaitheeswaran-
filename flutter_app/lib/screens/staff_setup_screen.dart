import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'faculty_shell.dart';
import 'widgets.dart';

/// Dynamic post-login setup (and Settings editor) for Staff:
/// captures Faculty Name, Staff ID, College Name, Department Name, HOD Name, and Class Advisor Name.
class StaffSetupScreen extends StatefulWidget {
  const StaffSetupScreen({super.key, required this.session, this.isEditing = false});
  final Session session;
  final bool isEditing;

  @override
  State<StaffSetupScreen> createState() => _StaffSetupScreenState();
}

class _StaffSetupScreenState extends State<StaffSetupScreen> {
  final _form = GlobalKey<FormState>();
  late final TextEditingController name = TextEditingController(text: widget.session.name);
  late final TextEditingController staffId = TextEditingController(text: widget.session.staffId);
  late final TextEditingController college = TextEditingController(text: widget.session.collegeName);
  late final TextEditingController department = TextEditingController(text: widget.session.department);
  late final TextEditingController hod = TextEditingController(text: widget.session.hodName);
  late final TextEditingController advisor = TextEditingController(text: widget.session.advisorName);
  bool busy = false;

  @override
  void dispose() {
    name.dispose();
    staffId.dispose();
    college.dispose();
    department.dispose();
    hod.dispose();
    advisor.dispose();
    super.dispose();
  }

  String? _req(String? v) => (v == null || v.trim().isEmpty) ? 'Required' : null;

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    setState(() => busy = true);
    try {
      final updated = await Repo.i.saveStaffSetup(
        widget.session,
        name: name.text,
        staffId: staffId.text,
        collegeName: college.text,
        department: department.text,
        hodName: hod.text,
        advisorName: advisor.text,
      );
      if (!mounted) return;
      snack(context, 'Department setup saved.');
      if (widget.isEditing) {
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (_) => FacultyShell(session: updated)),
          (r) => false,
        );
      } else {
        Navigator.pushAndRemoveUntil(
          context,
          MaterialPageRoute(builder: (_) => FacultyShell(session: updated)),
          (r) => false,
        );
      }
    } catch (e) {
      if (mounted) snack(context, 'Could not save setup: $e');
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(widget.isEditing ? 'Edit Department Details' : 'Set Up Your Department')),
        body: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: Form(
              key: _form,
              child: ListView(padding: const EdgeInsets.all(20), children: [
                const Text(
                  'Enter your institutional details dynamically. Nothing is pre-filled — students verify their Class Advisor, Department, and HOD against these values.',
                  style: TextStyle(fontSize: 13, color: Color(0xFF475569)),
                ),
                const SizedBox(height: 16),
                TextFormField(controller: name, decoration: const InputDecoration(labelText: 'Faculty Name'), validator: _req),
                const SizedBox(height: 12),
                TextFormField(controller: staffId, decoration: const InputDecoration(labelText: 'Staff ID'), validator: _req),
                const SizedBox(height: 12),
                TextFormField(controller: college, decoration: const InputDecoration(labelText: 'College Name'), validator: _req),
                const SizedBox(height: 12),
                TextFormField(controller: department, decoration: const InputDecoration(labelText: 'Department Name'), validator: _req),
                const SizedBox(height: 12),
                TextFormField(controller: hod, decoration: const InputDecoration(labelText: 'HOD Name'), validator: _req),
                const SizedBox(height: 12),
                TextFormField(controller: advisor, decoration: const InputDecoration(labelText: 'Class Advisor / Representative Name'), validator: _req),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: busy ? null : _save,
                  child: busy
                      ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Text('Save & Continue to Staff Dashboard'),
                ),
              ]),
            ),
          ),
        ),
      );
}
