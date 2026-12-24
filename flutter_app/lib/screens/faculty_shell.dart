import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../data/export_service.dart';
import '../data/repository.dart';
import 'campus_info_page.dart';
import 'faculty_academics_screen.dart';
import 'faculty_import_screen.dart';
import 'faculty_student_record_screen.dart';
import 'faculty_templates_screen.dart';
import 'global_search_sheet.dart';
import 'help_support_page.dart';
import 'settings_page.dart';
import 'student_shell.dart' show AnnouncementList;
import 'widgets.dart';

class FacultyShell extends StatefulWidget {
  const FacultyShell({super.key, required this.session});
  final Session session;

  @override
  State<FacultyShell> createState() => _FacultyShellState();
}

class _FacultyShellState extends State<FacultyShell> {
  int index = 0;

  void _openSearch() {
    final s = widget.session;
    showGlobalSearchSheet(
      context,
      s,
      onSelect: (section, item) {
        if (section == 'students') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => StudentRecordScreen(session: s, student: item)));
        } else if (section == 'assignments') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => FacultyAcademicsScreen(session: s, initialTab: 1)));
        } else if (section == 'materials' || section == 'subjects') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => FacultyAcademicsScreen(session: s, initialTab: 2)));
        } else if (section == 'exams') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => FacultyAcademicsScreen(session: s, initialTab: 3)));
        }
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.session;
    void go(int i) => setState(() => index = i);
    final pages = <Widget>[
      _FacultyHome(s, go: go),
      StudentsTab(session: s),
      _AttendanceTab(s),
      TemplatesTab(session: s),
      SettingsPage(session: s),
    ];
    const titles = ['Smart Byte · Faculty', 'Students', 'Attendance', 'Templates', 'Settings'];
    return ResponsiveShell(
      title: titles[index],
      index: index,
      onSelected: go,
      actions: [
        IconButton(
          tooltip: 'Search students, materials & notices',
          icon: const Icon(Icons.search_rounded),
          onPressed: _openSearch,
        ),
      ],
      quickActions: [
        QuickSheetAction(
          label: 'Campus Hub',
          icon: Icons.apartment_rounded,
          color: const Color(0xFF059669),
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s))),
        ),
        QuickSheetAction(
          label: 'Academic Rules',
          icon: Icons.policy_rounded,
          color: BrandColors.royalBlue,
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s, initialTab: 2))),
        ),
        QuickSheetAction(
          label: 'Leave Box',
          icon: Icons.inbox_rounded,
          color: const Color(0xFFE11D48),
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => FacultyAcademicsScreen(session: s, initialTab: 0))),
        ),
        QuickSheetAction(
          label: 'Assignments',
          icon: Icons.assignment_turned_in_rounded,
          color: const Color(0xFF8B5CF6),
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => FacultyAcademicsScreen(session: s, initialTab: 1))),
        ),
        QuickSheetAction(
          label: 'Search App',
          icon: Icons.search_rounded,
          color: const Color(0xFF0EA5E9),
          onTap: _openSearch,
        ),
        QuickSheetAction(
          label: 'Support',
          icon: Icons.support_agent_rounded,
          color: const Color(0xFF0D9488),
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => HelpSupportPage(session: s))),
        ),
      ],
      destinations: const [
        NavigationDestination(icon: Icon(Icons.dashboard_outlined), selectedIcon: Icon(Icons.dashboard), label: 'Home'),
        NavigationDestination(icon: Icon(Icons.groups_outlined), selectedIcon: Icon(Icons.groups), label: 'Students'),
        NavigationDestination(icon: Icon(Icons.fact_check_outlined), selectedIcon: Icon(Icons.fact_check), label: 'Attendance'),
        NavigationDestination(icon: Icon(Icons.description_outlined), selectedIcon: Icon(Icons.description), label: 'Templates'),
        NavigationDestination(icon: Icon(Icons.settings_outlined), selectedIcon: Icon(Icons.settings), label: 'Settings'),
      ],
      body: pages[index],
    );
  }
}

class _FacultyHome extends StatefulWidget {
  const _FacultyHome(this.s, {required this.go});
  final Session s;
  final void Function(int) go;

  @override
  State<_FacultyHome> createState() => _FacultyHomeState();
}

class _FacultyHomeState extends State<_FacultyHome> {
  late Future<List<Object>> _future = _load();

  Future<List<Object>> _load() => Future.wait<Object>([
        Repo.i.facultyHome(widget.s),
        Repo.i.announcements(widget.s),
        Repo.i.leaveRequestsForStaff(widget.s),
        Repo.i.facultyExams(widget.s),
      ]);

  void _reload() => setState(() => _future = _load());

  Future<void> _reviewLeave(Rec r, String status) async {
    final ok = await runAction(
      context,
      () => Repo.i.reviewLeave(
        widget.s,
        r['id'] as int,
        status,
        studentDocId: r['student_doc_id'] as String?,
        leaveDocId: r['leave_doc_id'] as String?,
      ),
      ok: status == 'approved' ? 'Leave approved & attendance updated' : 'Leave rejected',
    );
    if (ok) _reload();
  }

  Future<void> _publishAnnouncement() async {
    final v = await formDialog(
      context,
      'Class Announcement',
      ['Title', 'Message', 'Category (Academic / Exam / Notice)', 'Target Section (All / A / B)'],
      initial: ['', '', 'Academic', 'All'],
    );
    if (v == null || !mounted) return;
    final ok = await runAction(
      context,
      () => Repo.i.publishAnnouncement(widget.s, v[0], v[1], category: v[2], targetSection: v[3]),
      ok: 'Announcement published',
    );
    if (ok) _reload();
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.s;
    return Async<List<Object>>(
      future: _future,
      builder: (d) {
        final h = d[0] as Rec;
        final news = d[1] as List<Rec>;
        final leaves = d[2] as List<Rec>;
        final exams = d[3] as List<Rec>;
        final pendingLeaves = leaves.where((l) => l['status'] == 'pending').toList();
        void openAcademics([int tab = 0]) async {
          await Navigator.push(context, MaterialPageRoute(builder: (_) => FacultyAcademicsScreen(session: s, initialTab: tab)));
          _reload();
        }

        return ListView(padding: const EdgeInsets.all(16), children: [
          GradientHeroCard(
            gradient: BrandColors.facultyGradient,
            title: 'Welcome Faculty! 👋',
            subtitle:
                '${s.name} • ${h['department']} • Staff ID ${h['staffId'] ?? '-'}${(h['advisor'] ?? '').toString().isNotEmpty ? ' • Advisor: ${h['advisor']}' : (h['isAdvisor'] == true ? ' • Class Advisor' : '')}',
            avatarText: s.name,
          ),
          const SizedBox(height: 12),
          Row(children: [
            Expanded(child: StatTile('My Students', '${h['studentCount']}', color: const Color(0xFF059669))),
            const SizedBox(width: 10),
            Expanded(child: StatTile('Pending Leaves', '${pendingLeaves.length}', color: const Color(0xFFE11D48))),
            const SizedBox(width: 10),
            Expanded(child: StatTile('HOD', '${h['hod'] ?? '-'}', color: const Color(0xFFF97316))),
          ]),
          const SizedBox(height: 12),
          SectionCard(
            title: 'Staff Leave Box (${pendingLeaves.length} Pending)',
            child: pendingLeaves.isEmpty
                ? Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Expanded(child: Text('No pending student leave requests.')),
                      TextButton(onPressed: () => openAcademics(0), child: const Text('History')),
                    ],
                  )
                : Column(
                    children: [
                      for (final r in pendingLeaves.take(4))
                        ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text('${r['student_name']} (${r['register_number']})',
                              style: const TextStyle(fontWeight: FontWeight.w700)),
                          subtitle: Text('${r['from_date']} to ${r['to_date']} • ${r['reason']}'),
                          trailing: Wrap(spacing: 2, children: [
                            IconButton(
                              tooltip: 'Approve leave',
                              icon: const Icon(Icons.check_circle, color: Colors.green),
                              onPressed: () => _reviewLeave(r, 'approved'),
                            ),
                            IconButton(
                              tooltip: 'Reject leave',
                              icon: const Icon(Icons.cancel, color: Colors.red),
                              onPressed: () => _reviewLeave(r, 'rejected'),
                            ),
                          ]),
                        ),
                      if (pendingLeaves.length > 4)
                        Align(
                          alignment: Alignment.centerRight,
                          child: TextButton(onPressed: () => openAcademics(0), child: const Text('View all requests')),
                        ),
                    ],
                  ),
          ),
          Card(
            margin: const EdgeInsets.only(bottom: 12),
            child: ListTile(
              leading: Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(color: const Color(0xFFECFDF5), borderRadius: BorderRadius.circular(12)),
                child: const Icon(Icons.apartment_rounded, color: Color(0xFF059669)),
              ),
              title: const Text('Campus Hub, Directory & Grade Rules', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
              subtitle: Text(
                exams.isEmpty
                    ? 'Campus facilities, contacts, GPA scale & academic policy'
                    : '${exams.length} upcoming dept exams · ${exams.first['code']} on ${exams.first['date']}',
              ),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s, homeData: h))),
            ),
          ),
          GridView.count(
            crossAxisCount: 4,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            mainAxisSpacing: 10,
            crossAxisSpacing: 10,
            childAspectRatio: 0.90,
            children: [
              QuickModuleTile(label: 'Students', icon: Icons.person_add_rounded, color: BrandColors.royalBlue, onTap: () => widget.go(1)),
              QuickModuleTile(label: 'Attendance', icon: Icons.fact_check_rounded, color: const Color(0xFF0EA5E9), onTap: () => widget.go(2)),
              QuickModuleTile(label: 'Leave Box', badge: pendingLeaves.isNotEmpty ? '${pendingLeaves.length}' : null, icon: Icons.inbox_rounded, color: const Color(0xFFE11D48), onTap: () => openAcademics(0)),
              QuickModuleTile(label: 'Assignments', icon: Icons.assignment_turned_in_rounded, color: const Color(0xFF8B5CF6), onTap: () => openAcademics(1)),
              QuickModuleTile(label: 'Materials', icon: Icons.menu_book_rounded, color: const Color(0xFF6366F1), onTap: () => openAcademics(2)),
              QuickModuleTile(label: 'Exams', icon: Icons.event_note_rounded, color: const Color(0xFF10B981), onTap: () => openAcademics(3)),
              QuickModuleTile(label: 'Campus Hub', icon: Icons.apartment_rounded, color: const Color(0xFF059669), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s, homeData: h)))),
              QuickModuleTile(label: 'Templates', icon: Icons.description_rounded, color: const Color(0xFFF97316), onTap: () => widget.go(3)),
            ],
          ),
          const SizedBox(height: 14),
          SectionCard(
            title: 'Quick actions',
            child: Column(
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(color: const Color(0xFFE0F2FE), borderRadius: BorderRadius.circular(12)),
                    child: const Icon(Icons.campaign_rounded, color: BrandColors.royalBlue),
                  ),
                  title: const Text('Publish Class Announcement', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                  trailing: const Icon(Icons.arrow_forward_rounded),
                  onTap: _publishAnnouncement,
                ),
                const Divider(height: 1),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(color: const Color(0xFFFEF3C7), borderRadius: BorderRadius.circular(12)),
                    child: const Icon(Icons.notifications_active_rounded, color: Color(0xFFD97706)),
                  ),
                  title: const Text('Send Fee Due Reminders', style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14)),
                  trailing: const Icon(Icons.send_rounded, size: 18),
                  onTap: () => runAction(context, () => Repo.i.sendFeeReminders(s), ok: 'Fee reminders sent to students with pending balances'),
                ),
              ],
            ),
          ),
          SectionCard(title: 'Announcements', child: AnnouncementList(news)),
        ]);
      },
    );
  }
}

class StudentsTab extends StatefulWidget {
  const StudentsTab({super.key, required this.session});
  final Session session;

  @override
  State<StudentsTab> createState() => _StudentsTabState();
}

class _StudentsTabState extends State<StudentsTab> {
  late Future<List<Rec>> f;
  String q = '';

  @override
  void initState() {
    super.initState();
    f = Repo.i.students(widget.session);
  }

  void reload() => setState(() => f = Repo.i.students(widget.session));

  Future<void> _add() async {
    final s = widget.session;
    final isAdmin = s.role == 'admin';
    final v = await formDialog(
      context,
      'Add student',
      ['Name', 'Register number', 'Semester', 'Academic year', 'Mobile (optional)', if (isAdmin) 'Department code'],
      numeric: {2},
      initial: const ['', '', '', ''],
    );
    if (v == null || !mounted) return;
    int? deptId;
    if (isAdmin) {
      final depts = await Repo.i.departments(s.collegeId);
      final match = depts.where((d) => '${d['code']}'.toUpperCase() == v[5].toUpperCase());
      if (match.isEmpty) {
        if (mounted) snack(context, 'Department code "${v[5]}" not found.');
        return;
      }
      deptId = match.first['id'] as int;
    }
    if (!mounted) return;
    final ok = await runAction(
      context,
      () => Repo.i.addStudent(s, name: v[0], regNo: v[1], semester: v[2], academicYear: v[3], mobile: v[4], departmentId: deptId),
      ok: 'Student added',
    );
    if (ok) reload();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        floatingActionButton: FloatingActionButton.extended(onPressed: _add, icon: const Icon(Icons.person_add), label: const Text('Add')),
        body: Column(children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
            child: Row(children: [
              Expanded(
                child: TextField(
                  decoration: const InputDecoration(prefixIcon: Icon(Icons.search), hintText: 'Search name or register number'),
                  onChanged: (v) => setState(() => q = v.toLowerCase()),
                ),
              ),
              const SizedBox(width: 8),
              OutlinedButton.icon(
                icon: const Icon(Icons.upload_file),
                label: const Text('Import'),
                onPressed: () async {
                  await Navigator.push(context, MaterialPageRoute(builder: (_) => FacultyImportScreen(session: widget.session)));
                  reload();
                },
              ),
            ]),
          ),
          Expanded(
            child: Async<List<Rec>>(
              future: f,
              builder: (all) {
                final list = all.where((r) => '${r['name']} ${r['register_number']}'.toLowerCase().contains(q)).toList();
                if (list.isEmpty) return const EmptyNote('No students found.');
                return ListView.builder(
                  padding: const EdgeInsets.only(bottom: 88),
                  itemCount: list.length,
                  itemBuilder: (_, i) {
                    final r = list[i];
                    return Card(
                      margin: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
                      child: ListTile(
                        leading: CircleAvatar(child: Text('${r['name']}'.isEmpty ? '?' : '${r['name']}'[0])),
                        title: Text('${r['name']}'),
                        subtitle: Text('${r['register_number']} • ${r['dept_code']} • Sem ${r['semester']}${r['user_id'] == null ? ' • not registered' : ''}'),
                        trailing: const Icon(Icons.chevron_right),
                        onTap: () => Navigator.push(
                          context,
                          MaterialPageRoute(builder: (_) => StudentRecordScreen(session: widget.session, student: r)),
                        ),
                      ),
                    );
                  },
                );
              },
            ),
          ),
        ]),
      );
}

class _AttendanceTab extends StatefulWidget {
  const _AttendanceTab(this.s);
  final Session s;

  @override
  State<_AttendanceTab> createState() => _AttendanceTabState();
}

class _AttendanceTabState extends State<_AttendanceTab> {
  String mode = 'mark'; // mark | report
  String reportPeriod = 'daily'; // daily | weekly | monthly
  DateTime date = DateTime.now();
  List<Rec> students = [];
  List<Rec> reportRows = [];
  Map<int, String> status = {};
  bool loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => loading = true);
    if (mode == 'mark') {
      students = await Repo.i.students(widget.session);
      final existing = await Repo.i.attendanceOn(widget.session, ymd(date));
      status = {for (final r in students) r['id'] as int: existing[r['id']] ?? 'P'};
    } else {
      reportRows = await Repo.i.attendanceReport(widget.session, reportPeriod, ymd(date));
    }
    if (mounted) setState(() => loading = false);
  }

  Future<void> _exportCsv() async {
    final rows = <List<String>>[
      ['Register No', 'Name', 'Total Days', 'Present', 'Absent', 'Leave', 'OD', 'Percentage'],
      for (final r in reportRows)
        [
          '${r['register_number']}',
          '${r['name']}',
          '${r['total']}',
          '${r['present']}',
          '${r['absent']}',
          '${r['leave']}',
          '${r['od']}',
          '${((r['pct'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(1)}%',
        ],
    ];
    final csv = ExportService.toCsv(rows);
    await Clipboard.setData(ClipboardData(text: csv));
    if (mounted) snack(context, 'Attendance CSV copied to clipboard (${reportRows.length} rows)');
  }

  @override
  Widget build(BuildContext context) => Column(children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 10, 16, 4),
          child: SegmentedButton<String>(
            segments: const [
              ButtonSegment(value: 'mark', label: Text('Mark Daily')),
              ButtonSegment(value: 'report', label: Text('Attendance Report')),
            ],
            selected: {mode},
            onSelectionChanged: (v) {
              mode = v.first;
              _load();
            },
          ),
        ),
        ListTile(
          leading: const Icon(Icons.calendar_today),
          title: Text(ymd(date)),
          subtitle: Text(mode == 'mark' ? 'Tap to change date' : 'Period: ${reportPeriod.toUpperCase()}'),
          trailing: mode == 'mark'
              ? TextButton(onPressed: () => setState(() => status.updateAll((k, v) => 'P')), child: const Text('All present'))
              : TextButton.icon(icon: const Icon(Icons.download), label: const Text('Copy CSV'), onPressed: reportRows.isEmpty ? null : _exportCsv),
          onTap: () async {
            final d = await showDatePicker(context: context, initialDate: date, firstDate: DateTime(2020), lastDate: DateTime.now());
            if (d != null) {
              date = d;
              _load();
            }
          },
        ),
        if (mode == 'report')
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'daily', label: Text('Daily')),
                ButtonSegment(value: 'weekly', label: Text('Weekly')),
                ButtonSegment(value: 'monthly', label: Text('Monthly')),
              ],
              selected: {reportPeriod},
              onSelectionChanged: (v) {
                reportPeriod = v.first;
                _load();
              },
            ),
          ),
        const Divider(height: 1),
        Expanded(
          child: loading
              ? const Center(child: CircularProgressIndicator())
              : mode == 'report'
                  ? (reportRows.isEmpty
                      ? const EmptyNote('No student attendance records for this period.')
                      : ListView(
                          padding: const EdgeInsets.all(16),
                          children: [
                            for (final r in reportRows)
                              Card(
                                child: ListTile(
                                  title: Text('${r['name']} (${r['register_number']})'),
                                  subtitle: Text('P: ${r['present']} • A: ${r['absent']} • L: ${r['leave']} • OD: ${r['od']} (${r['total']} days)'),
                                  trailing: Text(
                                    '${((r['pct'] as num?)?.toDouble() ?? 0.0).toStringAsFixed(1)}%',
                                    style: TextStyle(
                                      fontWeight: FontWeight.bold,
                                      color: ((r['pct'] as num?)?.toDouble() ?? 0.0) >= 75 ? Colors.green : Colors.red,
                                    ),
                                  ),
                                ),
                              ),
                          ],
                        ))
                  : (students.isEmpty
                      ? const EmptyNote('No students in your class yet.')
                      : ListView.builder(
                          itemCount: students.length,
                          itemBuilder: (_, i) {
                            final r = students[i];
                            final id = r['id'] as int;
                            return ListTile(
                              title: Text('${r['name']}'),
                              subtitle: Text('${r['register_number']}'),
                              trailing: SegmentedButton<String>(
                                showSelectedIcon: false,
                                segments: const [
                                  ButtonSegment(value: 'P', label: Text('P')),
                                  ButtonSegment(value: 'A', label: Text('A')),
                                  ButtonSegment(value: 'L', label: Text('L')),
                                  ButtonSegment(value: 'OD', label: Text('OD')),
                                  ButtonSegment(value: 'HD', label: Text('HD')),
                                ],
                                selected: {status[id] ?? 'P'},
                                onSelectionChanged: (v) => setState(() => status[id] = v.first),
                              ),
                            );
                          },
                        )),
        ),
        if (mode == 'mark')
          Padding(
            padding: const EdgeInsets.all(12),
            child: SizedBox(
              width: double.infinity,
              child: FilledButton.icon(
                icon: const Icon(Icons.save),
                label: const Text('Submit attendance'),
                onPressed: students.isEmpty
                    ? null
                    : () => runAction(context, () => Repo.i.saveAttendance(widget.session, ymd(date), status), ok: 'Attendance saved'),
              ),
            ),
          ),
      ]);
}
