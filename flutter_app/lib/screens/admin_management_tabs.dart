import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'student_shell.dart' show AnnouncementList;
import 'widgets.dart';

class AdminDepartmentsTab extends StatefulWidget {
  const AdminDepartmentsTab({super.key, required this.session});
  final Session session;

  @override
  State<AdminDepartmentsTab> createState() => _AdminDepartmentsTabState();
}

class _AdminDepartmentsTabState extends State<AdminDepartmentsTab> {
  late Future<List<Rec>> f = Repo.i.departments(widget.session.collegeId);
  void reload() => setState(() => f = Repo.i.departments(widget.session.collegeId));

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: f,
        builder: (list) => ListView(padding: const EdgeInsets.all(16), children: [
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Add department'),
              onPressed: () async {
                final v = await formDialog(context, 'Add department', ['Department name', 'Code (e.g. ECE)', 'HOD name']);
                if (v == null || !context.mounted) return;
                if (await runAction(context, () => Repo.i.addDepartment(widget.session, v[0], v[1], v[2]), ok: 'Department added')) {
                  reload();
                }
              },
            ),
          ),
          const SizedBox(height: 8),
          for (final d in list)
            Card(
              child: ListTile(
                leading: CircleAvatar(child: Text('${d['code']}'.substring(0, 1))),
                title: Text('${d['name']} (${d['code']})'),
                subtitle: Text('HOD: ${d['hod_name'] ?? 'Not assigned'}'),
                trailing: IconButton(
                  icon: const Icon(Icons.edit),
                  tooltip: 'Assign HOD',
                  onPressed: () async {
                    final v = await formDialog(context, 'Assign HOD', ['HOD name'], initial: ['${d['hod_name'] ?? ''}']);
                    if (v == null || !context.mounted) return;
                    if (await runAction(context, () => Repo.i.setHod(widget.session, d['id'] as int, v[0]), ok: 'HOD updated')) {
                      reload();
                    }
                  },
                ),
              ),
            ),
        ]),
      );
}

class AdminFacultyTab extends StatefulWidget {
  const AdminFacultyTab({super.key, required this.session});
  final Session session;

  @override
  State<AdminFacultyTab> createState() => _AdminFacultyTabState();
}

class _AdminFacultyTabState extends State<AdminFacultyTab> {
  late Future<List<Rec>> f = Repo.i.facultyList(widget.session);
  void reload() => setState(() => f = Repo.i.facultyList(widget.session));

  Future<void> _editPermissions(Rec faculty) async {
    final selected = kAllFacultyModules.toSet();
    final saved = await showDialog<List<String>>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModal) => AlertDialog(
          title: Text('Module Permissions: ${faculty['name']}'),
          content: SizedBox(
            width: 360,
            height: 360,
            child: ListView(children: [
              for (final mod in kAllFacultyModules)
                CheckboxListTile(
                  dense: true,
                  title: Text(mod),
                  value: selected.contains(mod),
                  onChanged: (on) => setModal(() => on == true ? selected.add(mod) : selected.remove(mod)),
                ),
            ]),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
            FilledButton(onPressed: () => Navigator.pop(ctx, selected.toList()), child: const Text('Save')),
          ],
        ),
      ),
    );
    if (saved == null || !mounted) return;
    await runAction(
      context,
      () => Repo.i.setFacultyPermissions(widget.session, faculty['id'] as int, saved),
      ok: 'Permissions updated',
    );
  }

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: f,
        builder: (list) => ListView(padding: const EdgeInsets.all(16), children: [
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(
              icon: const Icon(Icons.person_add),
              label: const Text('Add faculty'),
              onPressed: () async {
                final v = await formDialog(
                  context,
                  'Add faculty',
                  ['Staff ID', 'Name', 'Mobile (10 digits)', 'Department code', 'Class advisor? (yes/no)'],
                  numeric: {2},
                );
                if (v == null || !context.mounted) return;
                if (await runAction(
                  context,
                  () => Repo.i.addFaculty(widget.session, v[0], v[1], v[2], v[3], v[4].toLowerCase().startsWith('y')),
                  ok: 'Faculty added. They can now register.',
                )) reload();
              },
            ),
          ),
          const SizedBox(height: 8),
          for (final r in list)
            Card(
              child: ListTile(
                leading: const CircleAvatar(child: Icon(Icons.badge)),
                title: Text('${r['name']}'),
                subtitle: Text('${r['staff_id']} • ${r['dept_code']} • ${r['mobile']}${r['is_advisor'] == 1 ? ' • Advisor' : ''}'),
                trailing: Wrap(spacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  Text(r['user_id'] == null ? 'Pending' : 'Active', style: const TextStyle(fontSize: 12)),
                  IconButton(
                    icon: const Icon(Icons.security),
                    tooltip: 'Module Permissions',
                    onPressed: () => _editPermissions(r),
                  ),
                ]),
              ),
            ),
        ]),
      );
}

class AdminPolicyNewsTab extends StatefulWidget {
  const AdminPolicyNewsTab({super.key, required this.session});
  final Session session;

  @override
  State<AdminPolicyNewsTab> createState() => _AdminPolicyNewsTabState();
}

class _AdminPolicyNewsTabState extends State<AdminPolicyNewsTab> {
  AttendancePolicy policy = const AttendancePolicy();
  late Future<List<Rec>> newsFuture = Repo.i.announcements(widget.session);

  @override
  void initState() {
    super.initState();
    _loadPolicy();
  }

  Future<void> _loadPolicy() async {
    final p = await Repo.i.getAttendancePolicy(widget.session.collegeId);
    if (mounted) setState(() => policy = p);
  }

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(16), children: [
        SectionCard(
          title: 'Configurable Attendance Percentage Policy',
          child: Column(children: [
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Leave (L) counts as present'),
              value: policy.leaveCountsAsPresent,
              onChanged: (v) => setState(() => policy = AttendancePolicy(
                leaveCountsAsPresent: v,
                odCountsAsPresent: policy.odCountsAsPresent,
                halfDayWeight: policy.halfDayWeight,
              )),
            ),
            SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('On-Duty (OD) counts as present'),
              value: policy.odCountsAsPresent,
              onChanged: (v) => setState(() => policy = AttendancePolicy(
                leaveCountsAsPresent: policy.leaveCountsAsPresent,
                odCountsAsPresent: v,
                halfDayWeight: policy.halfDayWeight,
              )),
            ),
            FilledButton(
              onPressed: () => runAction(context, () => Repo.i.updateAttendancePolicy(widget.session, policy), ok: 'Policy saved'),
              child: const Text('Save Attendance Policy'),
            ),
          ]),
        ),
        Align(
          alignment: Alignment.centerLeft,
          child: FilledButton.icon(
            icon: const Icon(Icons.campaign),
            label: const Text('Publish college news'),
            onPressed: () async {
              final v = await formDialog(context, 'College-wide announcement', ['Title', 'Message']);
              if (v == null || !context.mounted) return;
              if (await runAction(context, () => Repo.i.publishAnnouncement(widget.session, v[0], v[1]), ok: 'Published')) {
                setState(() => newsFuture = Repo.i.announcements(widget.session));
              }
            },
          ),
        ),
        const SizedBox(height: 8),
        Async<List<Rec>>(future: newsFuture, builder: (list) => AnnouncementList(list)),
      ]);
}

class AdminAuditTab extends StatelessWidget {
  const AdminAuditTab({super.key, required this.session});
  final Session session;

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.auditLog(session),
        builder: (list) => list.isEmpty
            ? const EmptyNote('No activity yet.')
            : ListView(padding: const EdgeInsets.all(8), children: [
                for (final a in list)
                  ListTile(
                    dense: true,
                    title: Text('${a['action']} - ${a['detail'] ?? ''}'),
                    subtitle: Text('${a['actor']} • ${('${a['ts']}').replaceFirst('T', ' ').substring(0, 16)}'),
                  ),
              ]),
      );
}
