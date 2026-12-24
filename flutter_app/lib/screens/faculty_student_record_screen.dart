import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'student_shell.dart' show AttendanceView;
import 'widgets.dart';

class StudentRecordScreen extends StatelessWidget {
  const StudentRecordScreen({super.key, required this.session, required this.student});
  final Session session;
  final Rec student;

  @override
  Widget build(BuildContext context) {
    final id = student['id'] as int;
    return DefaultTabController(
      length: 5,
      child: Scaffold(
        appBar: AppBar(
          title: Text('${student['name']}'),
          bottom: const TabBar(
            isScrollable: true,
            tabs: [
              Tab(text: 'Attendance'),
              Tab(text: 'Fees'),
              Tab(text: 'Arrears'),
              Tab(text: 'Marks'),
              Tab(text: 'Certificates'),
            ],
          ),
        ),
        body: TabBarView(children: [
          AttendanceView(future: Repo.i.studentAttendanceFor(session, id)),
          _FeesTab(session, id),
          _ArrearsTab(session, id),
          _MarksTab(session, id),
          _CertificatesIssueTab(session, id),
        ]),
      ),
    );
  }
}

class _FeesTab extends StatefulWidget {
  const _FeesTab(this.s, this.id);
  final Session s;
  final int id;

  @override
  State<_FeesTab> createState() => _FeesTabState();
}

class _FeesTabState extends State<_FeesTab> {
  late Future<Rec> f = Repo.i.feesFor(widget.s, widget.id);
  void reload() => setState(() => f = Repo.i.feesFor(widget.s, widget.id));

  @override
  Widget build(BuildContext context) => Async<Rec>(
        future: f,
        builder: (d) {
          final pays = (d['payments'] as List).cast<Rec>();
          return ListView(padding: const EdgeInsets.all(16), children: [
            Wrap(spacing: 10, runSpacing: 10, children: [
              StatTile('Total', rupee(d['total'])),
              StatTile('Paid', rupee(d['paid']), color: Colors.green),
              StatTile('Pending', rupee(d['pending']), color: Colors.red),
            ]),
            const SizedBox(height: 8),
            Text('Due date: ${d['due'] ?? '-'}'),
            const SizedBox(height: 8),
            Wrap(spacing: 8, children: [
              OutlinedButton(
                onPressed: () async {
                  final v = await formDialog(
                    context,
                    'Set total & due date',
                    ['Total fees (Rs.)', 'Due date (YYYY-MM-DD)'],
                    numeric: {0},
                    initial: ['${d['total']}', '${d['due'] ?? ''}'],
                  );
                  if (v == null || !context.mounted) return;
                  if (await runAction(context, () => Repo.i.setFees(widget.s, widget.id, v[0], v[1]))) reload();
                },
                child: const Text('Set total / due date'),
              ),
              FilledButton(
                onPressed: () async {
                  final v = await formDialog(context, 'Record payment', ['Amount (Rs.)', 'Note'], numeric: {0});
                  if (v == null || !context.mounted) return;
                  if (await runAction(context, () => Repo.i.addPayment(widget.s, widget.id, v[0], v[1]), ok: 'Payment recorded')) {
                    reload();
                  }
                },
                child: const Text('Add payment'),
              ),
            ]),
            const SizedBox(height: 12),
            SectionCard(
              title: 'Payments',
              child: pays.isEmpty
                  ? const Text('None yet.')
                  : Column(children: [
                      for (final p in pays)
                        ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text(rupee(p['amount'])),
                          subtitle: Text('${p['note'] ?? ''}'),
                          trailing: Text('${p['paid_on']}'),
                        ),
                    ]),
            ),
          ]);
        },
      );
}

class _ArrearsTab extends StatefulWidget {
  const _ArrearsTab(this.s, this.id);
  final Session s;
  final int id;

  @override
  State<_ArrearsTab> createState() => _ArrearsTabState();
}

class _ArrearsTabState extends State<_ArrearsTab> {
  late Future<List<Rec>> f = Repo.i.arrearsFor(widget.s, widget.id);
  void reload() => setState(() => f = Repo.i.arrearsFor(widget.s, widget.id));

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: f,
        builder: (list) => ListView(padding: const EdgeInsets.all(16), children: [
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Add arrear'),
              onPressed: () async {
                final v = await formDialog(context, 'Add arrear', ['Subject code (e.g. CS3301)']);
                if (v == null || !context.mounted) return;
                if (await runAction(context, () => Repo.i.addArrear(widget.s, widget.id, v[0]), ok: 'Arrear added')) {
                  reload();
                }
              },
            ),
          ),
          const SizedBox(height: 8),
          if (list.isEmpty) const EmptyNote('No arrears recorded.'),
          for (final a in list)
            Card(
              child: SwitchListTile(
                title: Text('${a['code']} - ${a['name']}'),
                subtitle: Text('Semester ${a['semester']} • ${a['status']}'),
                value: a['status'] == 'cleared',
                onChanged: (v) async {
                  if (await runAction(
                    context,
                    () => Repo.i.setArrearStatus(widget.s, a['id'] as int, v ? 'cleared' : 'pending'),
                    ok: 'Updated',
                  )) reload();
                },
              ),
            ),
        ]),
      );
}

class _MarksTab extends StatefulWidget {
  const _MarksTab(this.s, this.id);
  final Session s;
  final int id;

  @override
  State<_MarksTab> createState() => _MarksTabState();
}

class _MarksTabState extends State<_MarksTab> {
  late Future<List<Rec>> f = Repo.i.marksFor(widget.s, widget.id);
  void reload() => setState(() => f = Repo.i.marksFor(widget.s, widget.id));

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: f,
        builder: (list) => ListView(padding: const EdgeInsets.all(16), children: [
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Add / update mark'),
              onPressed: () async {
                final v = await formDialog(
                  context,
                  'Add / update mark',
                  ['Subject code', 'Assessment (e.g. Internal 1)', 'Marks', 'Maximum marks'],
                  numeric: {2, 3},
                  initial: ['', 'Internal 1', '', '50'],
                );
                if (v == null || !context.mounted) return;
                if (await runAction(context, () => Repo.i.addMark(widget.s, widget.id, v[0], v[1], v[2], v[3]))) {
                  reload();
                }
              },
            ),
          ),
          const SizedBox(height: 8),
          if (list.isEmpty) const EmptyNote('No marks recorded.'),
          for (final m in list)
            Card(
              child: ListTile(
                title: Text('${m['code']} - ${m['name']}'),
                subtitle: Text('${m['assessment']}'),
                trailing: Text('${m['marks']} / ${m['max_marks']}', style: const TextStyle(fontWeight: FontWeight.bold)),
              ),
            ),
        ]),
      );
}

class _CertificatesIssueTab extends StatelessWidget {
  const _CertificatesIssueTab(this.s, this.id);
  final Session s;
  final int id;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.all(16),
        child: Align(
          alignment: Alignment.topLeft,
          child: FilledButton.icon(
            icon: const Icon(Icons.verified),
            label: const Text('Issue Bonafide / Conduct Certificate'),
            onPressed: () async {
              final v = await formDialog(
                context,
                'Issue certificate',
                ['Title (e.g. Bonafide Certificate)', 'Category (Bonafide / Conduct / Transfer)'],
                initial: ['Bonafide Certificate', 'Bonafide'],
              );
              if (v == null || !context.mounted) return;
              await runAction(context, () => Repo.i.issueCertificate(s, id, v[0], v[1]), ok: 'Certificate issued');
            },
          ),
        ),
      );
}
