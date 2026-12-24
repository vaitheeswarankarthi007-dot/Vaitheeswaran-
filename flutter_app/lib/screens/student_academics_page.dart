import 'package:flutter/material.dart';
import '../data/download_service.dart';
import '../data/repository.dart';
import 'download_manager_page.dart';
import 'widgets.dart';

class StudentAcademicsSheet extends StatelessWidget {
  const StudentAcademicsSheet({super.key, required this.session, this.initialTab = 0});
  final Session session;
  final int initialTab;

  @override
  Widget build(BuildContext context) => DefaultTabController(
        initialIndex: initialTab.clamp(0, 6),
        length: 7,
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Academic Hub'),
            bottom: const TabBar(
              isScrollable: true,
              tabs: [
                Tab(text: 'Timetable'),
                Tab(text: 'Assignments'),
                Tab(text: 'Materials'),
                Tab(text: 'Leaves'),
                Tab(text: 'Calendar'),
                Tab(text: 'Certificates'),
                Tab(text: 'Notice Board'),
              ],
            ),
          ),
          body: TabBarView(children: [
            _TimetableTab(session),
            _AssignmentsTab(session),
            _MaterialsTab(session),
            StudentLeavesTab(session: session),
            _CalendarTab(session),
            _CertificatesTab(session),
            _UpdatesInfoTab(session),
          ]),
        ),
      );
}

class _TimetableTab extends StatelessWidget {
  const _TimetableTab(this.s);
  final Session s;

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.myTimetable(s),
        builder: (list) => list.isEmpty
            ? const EmptyNote('No class timetable entries published.')
            : ListView(padding: const EdgeInsets.all(16), children: [
                for (final t in list)
                  Card(
                    child: ListTile(
                      leading: CircleAvatar(child: Text('${t['period_number']}')),
                      title: Text('${t['code']} - ${t['name']}'),
                      subtitle: Text('${t['day_of_week']} • ${t['time_slot']}'),
                      trailing: Text('${t['room'] ?? '-'}'),
                    ),
                  ),
              ]),
      );
}

class _AssignmentsTab extends StatefulWidget {
  const _AssignmentsTab(this.s);
  final Session s;

  @override
  State<_AssignmentsTab> createState() => _AssignmentsTabState();
}

class _AssignmentsTabState extends State<_AssignmentsTab> {
  late Future<List<Rec>> f = Repo.i.myAssignments(widget.s);
  void _reload() => setState(() => f = Repo.i.myAssignments(widget.s));

  Future<void> _submitDialog(Rec a) async {
    final v = await formDialog(
      context,
      'Submit: ${a['title']}',
      ['Submission file name (e.g. lab_report.pdf)', 'Notes / Summary / Link'],
      initial: ['${a['submitted_file'] ?? ''}', '${a['submission_text'] ?? ''}'],
    );
    if (v == null || !mounted) return;
    final ok = await runAction(
      context,
      () => Repo.i.submitAssignment(
        widget.s,
        a['id'] as int,
        v[0],
        v[1],
        assignmentDocId: a['docId'] as String?,
      ),
      ok: 'Assignment submitted',
    );
    if (ok) _reload();
  }

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: f,
        builder: (list) => list.isEmpty
            ? const EmptyNote('No active assignments.')
            : ListView(padding: const EdgeInsets.all(16), children: [
                for (final a in list)
                  Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text('${a['title']} (${a['code']})',
                                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                            ),
                            Text('Due ${a['due_date']}', style: const TextStyle(fontSize: 12, color: BrandColors.royalBlue, fontWeight: FontWeight.w600)),
                          ],
                        ),
                        const SizedBox(height: 6),
                        Text('${a['description'] ?? ''}'),
                        if ((a['attachment_name'] ?? '').toString().isNotEmpty)
                          Padding(
                            padding: const EdgeInsets.only(top: 4),
                            child: Text('Attachment: ${a['attachment_name']}', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                          ),
                        const SizedBox(height: 8),
                        if (a['submission_status'] != null)
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(10),
                            margin: const EdgeInsets.only(bottom: 8),
                            decoration: BoxDecoration(
                              color: a['submission_status'] == 'evaluated' ? const Color(0xFFECFDF5) : const Color(0xFFEFF6FF),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(
                                a['submission_status'] == 'evaluated'
                                    ? 'Evaluated: ${a['awarded_marks']} / ${a['max_marks']}'
                                    : 'Submitted: ${a['submitted_file'] ?? 'Uploaded'}',
                                style: TextStyle(
                                  fontWeight: FontWeight.w700,
                                  color: a['submission_status'] == 'evaluated' ? const Color(0xFF047857) : BrandColors.royalBlue,
                                ),
                              ),
                              if ((a['eval_remarks'] ?? '').toString().isNotEmpty)
                                Text('Remarks: ${a['eval_remarks']}', style: const TextStyle(fontSize: 12)),
                            ]),
                          ),
                        Align(
                          alignment: Alignment.centerRight,
                          child: FilledButton.tonalIcon(
                            icon: const Icon(Icons.upload_file, size: 18),
                            label: Text(a['submission_status'] == null ? 'Submit' : 'Update Submission'),
                            onPressed: () => _submitDialog(a),
                          ),
                        ),
                      ]),
                    ),
                  ),
              ]),
      );
}

class _MaterialsTab extends StatefulWidget {
  const _MaterialsTab(this.s);
  final Session s;

  @override
  State<_MaterialsTab> createState() => _MaterialsTabState();
}

class _MaterialsTabState extends State<_MaterialsTab> {
  String _categoryFilter = 'All';
  String? _downloadingKey;
  double _progress = 0.0;

  static const _categories = ['All', 'Material', 'Unit Notes', 'Question Paper'];

  Future<void> _download(Rec m) async {
    final key = '${m['id']}_${m['title']}';
    setState(() {
      _downloadingKey = key;
      _progress = 0.05;
    });
    try {
      await DownloadService.downloadMaterial(
        m,
        onProgress: (p) {
          if (mounted) setState(() => _progress = p);
        },
      );
      if (mounted) {
        snack(context, 'Saved "${m['title']}" to Download Manager');
      }
    } catch (e) {
      if (mounted) snack(context, 'Download failed: $e');
    } finally {
      if (mounted) {
        setState(() {
          _downloadingKey = null;
          _progress = 0.0;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.myMaterials(widget.s),
        builder: (list) {
          final filtered = _categoryFilter == 'All'
              ? list
              : list.where((m) => '${m['category'] ?? 'Material'}'.toLowerCase() == _categoryFilter.toLowerCase()).toList();
          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Expanded(
                    child: SingleChildScrollView(
                      scrollDirection: Axis.horizontal,
                      child: Row(
                        children: [
                          for (final c in _categories)
                            Padding(
                              padding: const EdgeInsets.only(right: 6),
                              child: ChoiceChip(
                                label: Text(c),
                                selected: _categoryFilter == c,
                                onSelected: (_) => setState(() => _categoryFilter = c),
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Open Download Manager',
                    icon: const Icon(Icons.download_for_offline_outlined, color: BrandColors.royalBlue),
                    onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const DownloadManagerPage())),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              if (filtered.isEmpty)
                const EmptyNote('No study materials or question papers in this category yet.')
              else
                for (final m in filtered) ...[
                  Card(
                    margin: const EdgeInsets.only(bottom: 8),
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        ListTile(
                          contentPadding: EdgeInsets.zero,
                          leading: Icon(
                            '${m['category'] ?? ''}'.toLowerCase().contains('question')
                                ? Icons.quiz_outlined
                                : Icons.menu_book_outlined,
                            color: BrandColors.royalBlue,
                          ),
                          title: Text('${m['title']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                          subtitle: Text(
                            '${m['code']} • ${m['category'] ?? 'Material'} • ${m['unit_label'] ?? 'General'} • ${m['file_type']} (${m['file_name']})',
                          ),
                          trailing: FilledButton.tonalIcon(
                            icon: const Icon(Icons.download_rounded, size: 18),
                            label: const Text('Save'),
                            onPressed: _downloadingKey != null ? null : () => _download(m),
                          ),
                        ),
                        if (_downloadingKey == '${m['id']}_${m['title']}') ...[
                          const SizedBox(height: 6),
                          LinearProgressIndicator(value: _progress),
                          const SizedBox(height: 2),
                          Text('Downloading ${(100 * _progress).round()}%...', style: const TextStyle(fontSize: 11, color: BrandColors.royalBlue)),
                        ],
                      ]),
                    ),
                  ),
                ],
            ],
          );
        },
      );
}

class StudentLeavesTab extends StatefulWidget {
  const StudentLeavesTab({super.key, required this.session});
  final Session session;

  @override
  State<StudentLeavesTab> createState() => _StudentLeavesTabState();
}

class _StudentLeavesTabState extends State<StudentLeavesTab> {
  late Future<List<Rec>> f = Repo.i.myLeaves(widget.session);
  void reload() => setState(() => f = Repo.i.myLeaves(widget.session));

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: f,
        builder: (list) => ListView(padding: const EdgeInsets.all(16), children: [
          Align(
            alignment: Alignment.centerLeft,
            child: FilledButton.icon(
              icon: const Icon(Icons.add),
              label: const Text('Apply for leave'),
              onPressed: () async {
                final v = await formDialog(
                  context,
                  'Apply for leave',
                  ['From date (YYYY-MM-DD)', 'To date (YYYY-MM-DD)', 'Reason'],
                  initial: [ymd(DateTime.now()), ymd(DateTime.now()), ''],
                );
                if (v == null || !context.mounted) return;
                if (await runAction(context, () => Repo.i.applyLeave(widget.session, v[0], v[1], v[2]), ok: 'Leave sent to Staff Leave Box')) {
                  reload();
                }
              },
            ),
          ),
          const SizedBox(height: 10),
          if (list.isEmpty) const EmptyNote('No leave requests submitted.'),
          for (final r in list)
            Card(
              child: ListTile(
                title: Text('${r['from_date']} to ${r['to_date']}'),
                subtitle: Text('${r['reason']}'),
                trailing: Text(
                  '${r['status']}'.toUpperCase(),
                  style: TextStyle(
                    fontWeight: FontWeight.bold,
                    color: r['status'] == 'approved'
                        ? Colors.green
                        : (r['status'] == 'rejected' ? Colors.red : Colors.orange),
                  ),
                ),
              ),
            ),
        ]),
      );
}

class _CalendarTab extends StatelessWidget {
  const _CalendarTab(this.s);
  final Session s;

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.myCalendar(s),
        builder: (list) {
          final holidays = list.where((c) => '${c['event_type']}'.toLowerCase().contains('holiday')).length;
          final working = list.where((c) => '${c['event_type']}'.toLowerCase().contains('working')).length;
          final events = list.length - holidays - working;
          return ListView(padding: const EdgeInsets.all(16), children: [
            Wrap(spacing: 10, runSpacing: 10, children: [
              StatTile('Working Days', '$working', color: Colors.green),
              StatTile('Holidays', '$holidays', color: Colors.red),
              StatTile('Events / Dates', '$events', color: BrandColors.royalBlue),
            ]),
            const SizedBox(height: 12),
            if (list.isEmpty)
              const EmptyNote('No college calendar events published yet.')
            else
              for (final c in list)
                Card(
                  child: ListTile(
                    leading: Icon(
                      '${c['event_type']}'.toLowerCase().contains('holiday')
                          ? Icons.beach_access_rounded
                          : Icons.event_note_rounded,
                      color: '${c['event_type']}'.toLowerCase().contains('holiday') ? Colors.red : BrandColors.royalBlue,
                    ),
                    title: Text('${c['title']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                    subtitle: Text('${c['event_type']} • ${c['description'] ?? ''}'),
                    trailing: Text('${c['event_date']}'),
                  ),
                ),
          ]);
        },
      );
}

class _CertificatesTab extends StatelessWidget {
  const _CertificatesTab(this.s);
  final Session s;

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.myCertificates(s),
        builder: (list) => list.isEmpty
            ? const EmptyNote('No certificates issued yet.')
            : ListView(padding: const EdgeInsets.all(16), children: [
                for (final c in list)
                  Card(
                    child: ListTile(
                      leading: const Icon(Icons.verified_outlined),
                      title: Text('${c['title']}'),
                      subtitle: Text('${c['category']} • Ref ${c['reference_code']}'),
                      trailing: Text('${c['issued_on']}'),
                    ),
                  ),
              ]),
      );
}

class _UpdatesInfoTab extends StatefulWidget {
  const _UpdatesInfoTab(this.s);
  final Session s;

  @override
  State<_UpdatesInfoTab> createState() => _UpdatesInfoTabState();
}

class _UpdatesInfoTabState extends State<_UpdatesInfoTab> {
  String _filter = 'All';
  static const _filters = ['All', 'Academic', 'College', 'Department', 'Exams', 'Fee Alerts'];

  @override
  Widget build(BuildContext context) => Async<List<Object>>(
        future: Future.wait<Object>([Repo.i.announcements(widget.s), Repo.i.myNotifications(widget.s), Repo.i.myExtraInfo(widget.s)]),
        builder: (d) {
          final news = d[0] as List<Rec>;
          final notifs = d[1] as List<Rec>;
          final extra = d[2] as List<Rec>;

          final filteredNews = _filter == 'All'
              ? news
              : news.where((n) {
                  final cat = '${n['category'] ?? ''}'.toLowerCase();
                  final title = '${n['title'] ?? ''}'.toLowerCase();
                  final target = n['department_id'] == null ? 'college' : 'department';
                  final f = _filter.toLowerCase();
                  if (f == 'college') return cat.contains('college') || target == 'college';
                  if (f == 'department') return cat.contains('department') || target == 'department';
                  if (f == 'exams') return cat.contains('exam') || title.contains('exam');
                  if (f == 'fee alerts') return cat.contains('fee') || title.contains('fee');
                  return cat.contains(f);
                }).toList();

          final filteredNotifs = _filter == 'Fee Alerts'
              ? notifs.where((n) => '${n['notif_type'] ?? ''}'.contains('fee') || '${n['title'] ?? ''}'.toLowerCase().contains('fee')).toList()
              : (_filter == 'Exams'
                  ? notifs.where((n) => '${n['notif_type'] ?? ''}'.contains('exam') || '${n['title'] ?? ''}'.toLowerCase().contains('exam')).toList()
                  : notifs);

          return ListView(padding: const EdgeInsets.all(16), children: [
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final f in _filters)
                    Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: ChoiceChip(
                        label: Text(f),
                        selected: _filter == f,
                        onSelected: (_) => setState(() => _filter = f),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            SectionCard(
              title: 'Notice Board (${filteredNews.length})',
              child: filteredNews.isEmpty
                  ? const Text('No notices in this category.')
                  : Column(children: [
                      for (final n in filteredNews)
                        ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text('${n['title']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                          subtitle: Text('${n['body']} • ${n['category'] ?? 'Academic'}'),
                        ),
                    ]),
            ),
            SectionCard(
              title: 'Notifications (${filteredNotifs.length})',
              child: filteredNotifs.isEmpty
                  ? const Text('No notifications.')
                  : Column(children: [
                      for (final n in filteredNotifs)
                        ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text('${n['title']}'),
                          subtitle: Text('${n['body']}'),
                        ),
                    ]),
            ),
            SectionCard(
              title: 'Extra Information',
              child: extra.isEmpty
                  ? const Text('No extra information posted.')
                  : Column(children: [
                      for (final e in extra)
                        ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text('${e['title']} (${e['category']})'),
                          subtitle: Text('${e['content']}'),
                        ),
                    ]),
            ),
          ]);
        },
      );
}

class StudentExamsPage extends StatelessWidget {
  const StudentExamsPage({super.key, required this.session});
  final Session session;

  @override
  Widget build(BuildContext context) => DefaultTabController(
        length: 3,
        child: Column(children: [
          const TabBar(tabs: [Tab(text: 'Arrears'), Tab(text: 'Exam Schedule'), Tab(text: 'Internal Marks')]),
          Expanded(
            child: TabBarView(children: [_ArrearsView(session), _ExamTimetableView(session), _MarksView(session)]),
          ),
        ]),
      );
}

class _ArrearsView extends StatelessWidget {
  const _ArrearsView(this.s);
  final Session s;

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.myArrears(s),
        builder: (list) {
          final cleared = list.where((r) => r['status'] == 'cleared').length;
          return ListView(padding: const EdgeInsets.all(16), children: [
            Wrap(spacing: 10, runSpacing: 10, children: [
              StatTile('Total', '${list.length}'),
              StatTile('Cleared', '$cleared', color: Colors.green),
              StatTile('Pending', '${list.length - cleared}', color: Colors.red),
            ]),
            const SizedBox(height: 12),
            if (list.isEmpty) const EmptyNote('No arrears. Great work!'),
            for (final a in list)
              Card(
                child: ListTile(
                  title: Text('${a['code']} - ${a['name']}'),
                  subtitle: Text('Semester ${a['semester']}'),
                  trailing: Text(
                    '${a['status']}'.toUpperCase(),
                    style: TextStyle(fontWeight: FontWeight.bold, color: a['status'] == 'cleared' ? Colors.green : Colors.red),
                  ),
                ),
              ),
          ]);
        },
      );
}

class _ExamTimetableView extends StatefulWidget {
  const _ExamTimetableView(this.s);
  final Session s;

  @override
  State<_ExamTimetableView> createState() => _ExamTimetableViewState();
}

class _ExamTimetableViewState extends State<_ExamTimetableView> {
  String _semFilter = 'All';

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.myExams(widget.s),
        builder: (list) {
          if (list.isEmpty) return const EmptyNote('No exam timetable published.');
          final sems = ['All', ...{for (final e in list) 'Sem ${e['semester'] ?? 1}'}];
          final filtered = _semFilter == 'All'
              ? list
              : list.where((e) => 'Sem ${e['semester'] ?? 1}' == _semFilter).toList();
          final types = filtered.map((e) => '${e['exam_type']}').toSet();

          return ListView(padding: const EdgeInsets.all(16), children: [
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final s in sems)
                    Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: ChoiceChip(
                        label: Text(s),
                        selected: _semFilter == s,
                        onSelected: (_) => setState(() => _semFilter = s),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            for (final t in types)
              SectionCard(
                title: '$t exams',
                child: Column(children: [
                  for (final e in filtered.where((e) => e['exam_type'] == t))
                    ListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      title: Text('${e['code']} - ${e['name']} (Sem ${e['semester'] ?? 1})'),
                      subtitle: Text('${e['session']} • Room: ${e['room'] ?? 'Hall A'}'),
                      trailing: Text('${e['date']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                    ),
                ]),
              ),
          ]);
        },
      );
}

class _MarksView extends StatefulWidget {
  const _MarksView(this.s);
  final Session s;

  @override
  State<_MarksView> createState() => _MarksViewState();
}

class _MarksViewState extends State<_MarksView> {
  String _semFilter = 'All';

  @override
  Widget build(BuildContext context) => Async<List<Rec>>(
        future: Repo.i.myMarks(widget.s),
        builder: (list) {
          if (list.isEmpty) return const EmptyNote('No internal marks published yet.');
          final sems = ['All', ...{for (final m in list) 'Sem ${m['semester'] ?? 1}'}];
          final filtered = _semFilter == 'All'
              ? list
              : list.where((m) => 'Sem ${m['semester'] ?? 1}' == _semFilter).toList();

          var totalObtained = 0;
          var totalMax = 0;
          final bySubject = <String, List<Rec>>{};
          for (final m in filtered) {
            totalObtained += (m['marks'] as num?)?.toInt() ?? 0;
            totalMax += (m['max_marks'] as num?)?.toInt() ?? 0;
            final key = '${m['code']} - ${m['name']}';
            bySubject.putIfAbsent(key, () => []).add(m);
          }
          final avgPct = totalMax == 0 ? 0.0 : (totalObtained * 100.0 / totalMax);

          return ListView(padding: const EdgeInsets.all(16), children: [
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final s in sems)
                    Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: ChoiceChip(
                        label: Text(s),
                        selected: _semFilter == s,
                        onSelected: (_) => setState(() => _semFilter = s),
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            Wrap(spacing: 10, runSpacing: 10, children: [
              StatTile('Subjects', '${bySubject.length}'),
              StatTile('Total Score', '$totalObtained/$totalMax', color: BrandColors.royalBlue),
              StatTile('Semester %', '${avgPct.toStringAsFixed(1)}%', color: avgPct >= 50 ? Colors.green : Colors.red),
            ]),
            const SizedBox(height: 12),
            for (final entry in bySubject.entries) ...[
              Builder(builder: (_) {
                final subObt = entry.value.fold<int>(0, (s, r) => s + ((r['marks'] as num?)?.toInt() ?? 0));
                final subMax = entry.value.fold<int>(0, (s, r) => s + ((r['max_marks'] as num?)?.toInt() ?? 0));
                return SectionCard(
                  title: '${entry.key} · Total $subObt/$subMax',
                  child: Column(
                    children: [
                      for (final m in entry.value)
                        ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text('${m['assessment']}'),
                          trailing: Text('${m['marks']} / ${m['max_marks']}',
                              style: const TextStyle(fontWeight: FontWeight.bold, color: BrandColors.ink)),
                        ),
                    ],
                  ),
                );
              }),
            ],
          ]);
        },
      );
}
