import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'widgets.dart';

class FacultyAcademicsScreen extends StatefulWidget {
  const FacultyAcademicsScreen({super.key, required this.session, this.initialTab = 0});
  final Session session;
  final int initialTab;

  @override
  State<FacultyAcademicsScreen> createState() => _FacultyAcademicsScreenState();
}

class _FacultyAcademicsScreenState extends State<FacultyAcademicsScreen> {
  late Future<List<Rec>> leavesFuture = Repo.i.leaveRequestsForStaff(widget.session);
  late Future<List<Rec>> assignmentsFuture = Repo.i.facultyAssignments(widget.session);
  late Future<List<Rec>> materialsFuture = Repo.i.facultyMaterials(widget.session);
  late Future<List<Rec>> examsFuture = Repo.i.facultyExams(widget.session);

  void reloadLeaves() => setState(() => leavesFuture = Repo.i.leaveRequestsForStaff(widget.session));
  void reloadAssignments() => setState(() => assignmentsFuture = Repo.i.facultyAssignments(widget.session));
  void reloadMaterials() => setState(() => materialsFuture = Repo.i.facultyMaterials(widget.session));
  void reloadExams() => setState(() => examsFuture = Repo.i.facultyExams(widget.session));

  Future<void> _openEvaluations(Rec asg) async {
    final assignmentId = asg['id'] as int;
    final docId = asg['docId'] as String?;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.75,
          builder: (_, scrollCtrl) => Column(
            children: [
              ListTile(
                title: Text('Submissions: ${asg['title']}', style: const TextStyle(fontWeight: FontWeight.bold)),
                subtitle: Text('${asg['code']} • Due ${asg['due_date']}'),
                trailing: IconButton(icon: const Icon(Icons.close), onPressed: () => Navigator.pop(ctx)),
              ),
              const Divider(height: 1),
              Expanded(
                child: Async<List<Rec>>(
                  future: Repo.i.assignmentSubmissionsForStaff(widget.session, assignmentId, assignmentDocId: docId),
                  builder: (subs) => subs.isEmpty
                      ? const EmptyNote('No student submissions yet.')
                      : ListView(
                          controller: scrollCtrl,
                          padding: const EdgeInsets.all(16),
                          children: [
                            for (final sub in subs)
                              Card(
                                child: ListTile(
                                  title: Text('${sub['student_name']} (${sub['register_number']})'),
                                  subtitle: Text('File: ${sub['file_name']}\n${sub['submission_text'] ?? ''}'),
                                  isThreeLine: true,
                                  trailing: FilledButton.tonal(
                                    onPressed: () async {
                                      final v = await formDialog(
                                        ctx,
                                        'Evaluate ${sub['student_name']}',
                                        ['Marks', 'Max Marks', 'Remarks'],
                                        numeric: {0, 1},
                                        initial: ['${sub['marks'] ?? ''}', '${sub['max_marks'] ?? 25}', '${sub['remarks'] ?? ''}'],
                                      );
                                      if (v == null || !ctx.mounted) return;
                                      final ok = await runAction(
                                        ctx,
                                        () => Repo.i.evaluateSubmission(
                                          widget.session,
                                          assignmentId,
                                          '${sub['register_number']}',
                                          int.tryParse(v[0]) ?? 0,
                                          int.tryParse(v[1]) ?? 25,
                                          v[2],
                                          assignmentDocId: docId,
                                          submissionId: sub['id'] as int?,
                                        ),
                                        ok: 'Evaluation saved & student notified',
                                      );
                                      if (ok) setSheetState(() {});
                                    },
                                    child: Text(sub['status'] == 'evaluated' ? '${sub['marks']}/${sub['max_marks']}' : 'Grade'),
                                  ),
                                ),
                              ),
                          ],
                        ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) => DefaultTabController(
        initialIndex: widget.initialTab.clamp(0, 3),
        length: 4,
        child: Scaffold(
          appBar: AppBar(
            title: const Text('Faculty Academic Tools'),
            bottom: const TabBar(
              isScrollable: true,
              tabs: [
                Tab(text: 'Staff Leave Box'),
                Tab(text: 'Assignments & Eval'),
                Tab(text: 'Materials & QPs'),
                Tab(text: 'Exam Schedule'),
              ],
            ),
          ),
          body: TabBarView(children: [
            Async<List<Rec>>(
              future: leavesFuture,
              builder: (list) => list.isEmpty
                  ? const EmptyNote('No student leave requests.')
                  : ListView(padding: const EdgeInsets.all(16), children: [
                      for (final r in list)
                        Card(
                          child: ListTile(
                            title: Text('${r['student_name']} (${r['register_number']})'),
                            subtitle: Text('${r['from_date']} to ${r['to_date']} • ${r['reason']}'),
                            trailing: r['status'] == 'pending'
                                ? Wrap(spacing: 4, children: [
                                    IconButton(
                                      icon: const Icon(Icons.check_circle, color: Colors.green),
                                      onPressed: () async {
                                        if (await runAction(
                                          context,
                                          () => Repo.i.reviewLeave(
                                            widget.session,
                                            r['id'] as int,
                                            'approved',
                                            studentDocId: r['student_doc_id'] as String?,
                                            leaveDocId: r['leave_doc_id'] as String?,
                                          ),
                                          ok: 'Approved & attendance marked L',
                                        )) {
                                          reloadLeaves();
                                        }
                                      },
                                    ),
                                    IconButton(
                                      icon: const Icon(Icons.cancel, color: Colors.red),
                                      onPressed: () async {
                                        if (await runAction(
                                          context,
                                          () => Repo.i.reviewLeave(
                                            widget.session,
                                            r['id'] as int,
                                            'rejected',
                                            studentDocId: r['student_doc_id'] as String?,
                                            leaveDocId: r['leave_doc_id'] as String?,
                                          ),
                                          ok: 'Rejected & student notified',
                                        )) {
                                          reloadLeaves();
                                        }
                                      },
                                    ),
                                  ])
                                : Text(
                                    '${r['status']}'.toUpperCase(),
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      color: r['status'] == 'approved' ? Colors.green : Colors.red,
                                    ),
                                  ),
                          ),
                        ),
                    ]),
            ),
            ListView(padding: const EdgeInsets.all(16), children: [
              FilledButton.icon(
                icon: const Icon(Icons.assignment_add),
                label: const Text('Post Assignment'),
                onPressed: () async {
                  final v = await formDialog(
                    context,
                    'New Assignment',
                    ['Subject code (e.g. CS3501)', 'Title', 'Description', 'Due date (YYYY-MM-DD)', 'Attachment filename'],
                    initial: ['CS3501', '', '', ymd(DateTime.now().add(const Duration(days: 7))), ''],
                  );
                  if (v == null || !context.mounted) return;
                  if (await runAction(context, () => Repo.i.addAssignment(widget.session, v[0], v[1], v[2], v[3], v[4]), ok: 'Assignment posted')) {
                    reloadAssignments();
                  }
                },
              ),
              const SizedBox(height: 12),
              Async<List<Rec>>(
                future: assignmentsFuture,
                builder: (list) => list.isEmpty
                    ? const EmptyNote('No assignments posted yet.')
                    : Column(children: [
                        for (final a in list)
                          Card(
                            child: ListTile(
                              title: Text('${a['title']} (${a['code']})'),
                              subtitle: Text('Due ${a['due_date']} • ${a['description'] ?? ''}'),
                              trailing: FilledButton.tonal(
                                onPressed: () => _openEvaluations(a),
                                child: const Text('Evaluate'),
                              ),
                            ),
                          ),
                      ]),
              ),
            ]),
            ListView(padding: const EdgeInsets.all(16), children: [
              FilledButton.icon(
                icon: const Icon(Icons.upload_file),
                label: const Text('Upload Study Material / Question Paper'),
                onPressed: () async {
                  final v = await formDialog(
                    context,
                    'Upload Material / Question Paper',
                    ['Subject code', 'Title', 'Category (Material / Unit Notes / Question Paper)', 'Unit / Paper Label', 'File type (PDF / PPT)', 'Filename', 'Notes / Summary'],
                    initial: ['CS3501', '', 'Material', 'Unit 1', 'PDF', 'notes.pdf', ''],
                  );
                  if (v == null || !context.mounted) return;
                  if (await runAction(
                    context,
                    () => Repo.i.addMaterial(
                      widget.session,
                      v[0],
                      v[1],
                      v[4],
                      v[5],
                      category: v[2],
                      unitLabel: v[3],
                      summary: v[6],
                    ),
                    ok: 'Material uploaded',
                  )) {
                    reloadMaterials();
                  }
                },
              ),
              const SizedBox(height: 12),
              Async<List<Rec>>(
                future: materialsFuture,
                builder: (list) => list.isEmpty
                    ? const EmptyNote('No materials uploaded yet.')
                    : Column(children: [
                        for (final m in list)
                          Card(
                            child: ListTile(
                              title: Text('${m['title']}'),
                              subtitle: Text('${m['code']} • ${m['category'] ?? 'Material'} • ${m['unit_label'] ?? 'General'} • ${m['file_name']}'),
                              trailing: Wrap(spacing: 2, children: [
                                IconButton(
                                  tooltip: 'Edit',
                                  icon: const Icon(Icons.edit_outlined, color: BrandColors.royalBlue),
                                  onPressed: () async {
                                    final v = await formDialog(
                                      context,
                                      'Edit Material',
                                      ['Title', 'Category (Material / Unit Notes / Question Paper)', 'Unit / Label', 'File type', 'Filename', 'Summary'],
                                      initial: [
                                        '${m['title']}',
                                        '${m['category'] ?? 'Material'}',
                                        '${m['unit_label'] ?? 'General'}',
                                        '${m['file_type'] ?? 'PDF'}',
                                        '${m['file_name'] ?? ''}',
                                        '${m['summary'] ?? ''}',
                                      ],
                                    );
                                    if (v == null || !context.mounted) return;
                                    if (await runAction(
                                      context,
                                      () => Repo.i.updateMaterial(
                                        widget.session,
                                        m['id'] as int,
                                        v[0],
                                        v[3],
                                        v[4],
                                        category: v[1],
                                        unitLabel: v[2],
                                        summary: v[5],
                                        docId: m['docId'] as String?,
                                      ),
                                      ok: 'Material updated',
                                    )) {
                                      reloadMaterials();
                                    }
                                  },
                                ),
                                IconButton(
                                  tooltip: 'Delete',
                                  icon: const Icon(Icons.delete_outline, color: Colors.red),
                                  onPressed: () async {
                                    if (await runAction(
                                      context,
                                      () => Repo.i.deleteMaterial(widget.session, m['id'] as int, docId: m['docId'] as String?),
                                      ok: 'Material deleted',
                                    )) {
                                      reloadMaterials();
                                    }
                                  },
                                ),
                              ]),
                            ),
                          ),
                      ]),
              ),
            ]),
            ListView(padding: const EdgeInsets.all(16), children: [
              FilledButton.icon(
                icon: const Icon(Icons.event),
                label: const Text('Add Exam Timetable Entry'),
                onPressed: () async {
                  final v = await formDialog(
                    context,
                    'Schedule Exam',
                    ['Exam Type (Internal / Semester)', 'Date (YYYY-MM-DD)', 'Subject code', 'Session', 'Semester (1-8)', 'Room / Hall'],
                    numeric: {4},
                    initial: ['Internal', ymd(DateTime.now().add(const Duration(days: 5))), 'CS3501', 'FN 10:00 - 11:30', '5', 'Hall A'],
                  );
                  if (v == null || !context.mounted) return;
                  if (await runAction(
                    context,
                    () => Repo.i.addExam(
                      widget.session,
                      v[0],
                      v[1],
                      v[2],
                      v[3],
                      semester: int.tryParse(v[4]),
                      room: v[5],
                    ),
                    ok: 'Exam added',
                  )) {
                    reloadExams();
                  }
                },
              ),
              const SizedBox(height: 12),
              Async<List<Rec>>(
                future: examsFuture,
                builder: (list) => list.isEmpty
                    ? const EmptyNote('No exams scheduled yet.')
                    : Column(children: [
                        for (final e in list)
                          Card(
                            child: ListTile(
                              title: Text('${e['code']} - ${e['exam_type']} (Sem ${e['semester'] ?? 1})'),
                              subtitle: Text('${e['session']} • Room: ${e['room'] ?? 'Hall A'}'),
                              trailing: Text('${e['date']}', style: const TextStyle(fontWeight: FontWeight.w600)),
                            ),
                          ),
                      ]),
              ),
            ]),
          ]),
        ),
      );
}
