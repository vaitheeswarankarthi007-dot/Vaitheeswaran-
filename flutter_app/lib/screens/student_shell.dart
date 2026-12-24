import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'campus_info_page.dart';
import 'download_manager_page.dart';
import 'global_search_sheet.dart';
import 'help_support_page.dart';
import 'settings_page.dart';
import 'student_academics_page.dart';
import 'widgets.dart';

class StudentShell extends StatefulWidget {
  const StudentShell({super.key, required this.session});
  final Session session;

  @override
  State<StudentShell> createState() => _StudentShellState();
}

class _StudentShellState extends State<StudentShell> {
  int index = 0;

  void _openSearch() {
    final s = widget.session;
    showGlobalSearchSheet(
      context,
      s,
      onSelect: (section, _) {
        if (section == 'exams') {
          setState(() => index = 3);
        } else if (section == 'timetable') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: 0)));
        } else if (section == 'assignments') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: 1)));
        } else if (section == 'materials' || section == 'subjects') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: 2)));
        } else if (section == 'calendar') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: 4)));
        } else if (section == 'notices' || section == 'notifications') {
          Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: 6)));
        }
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.session;
    void goTab(int i) => setState(() => index = i);
    final pages = <Widget>[
      _HomePage(s, onNavigate: goTab),
      _ProfilePage(s),
      _FeesAttendancePage(s),
      StudentExamsPage(session: s),
      SettingsPage(session: s),
    ];
    const titles = ['Smart Byte · Home', 'My Profile', 'Fees & Attendance', 'Examinations', 'Settings'];
    return ResponsiveShell(
      title: titles[index],
      index: index,
      onSelected: goTab,
      actions: [
        IconButton(
          tooltip: 'Search Smart Byte',
          icon: const Icon(Icons.search_rounded),
          onPressed: _openSearch,
        ),
      ],
      quickActions: [
        QuickSheetAction(
          label: 'Campus Hub',
          icon: Icons.apartment_rounded,
          color: BrandColors.royalBlue,
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s))),
        ),
        QuickSheetAction(
          label: 'GPA Planner',
          icon: Icons.calculate_rounded,
          color: BrandColors.violet,
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s, initialTab: 1))),
        ),
        QuickSheetAction(
          label: 'Timetable',
          icon: Icons.calendar_view_week_rounded,
          color: const Color(0xFF0EA5E9),
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: 0))),
        ),
        QuickSheetAction(
          label: 'Search App',
          icon: Icons.search_rounded,
          color: const Color(0xFF10B981),
          onTap: _openSearch,
        ),
        QuickSheetAction(
          label: 'Leave Box',
          icon: Icons.outgoing_mail,
          color: const Color(0xFFE11D48),
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: 3))),
        ),
        QuickSheetAction(
          label: 'Help & Support',
          icon: Icons.support_agent_rounded,
          color: const Color(0xFF6366F1),
          onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => HelpSupportPage(session: s))),
        ),
      ],
      destinations: const [
        NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Home'),
        NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profile'),
        NavigationDestination(icon: Icon(Icons.fact_check_outlined), selectedIcon: Icon(Icons.fact_check), label: 'Fees'),
        NavigationDestination(icon: Icon(Icons.assignment_outlined), selectedIcon: Icon(Icons.assignment), label: 'Exams'),
        NavigationDestination(icon: Icon(Icons.settings_outlined), selectedIcon: Icon(Icons.settings), label: 'Settings'),
      ],
      body: pages[index],
    );
  }
}

class AnnouncementList extends StatelessWidget {
  const AnnouncementList(this.items, {super.key});
  final List<Rec> items;

  @override
  Widget build(BuildContext context) {
    if (items.isEmpty) return const Text('No announcements yet.');
    return Column(children: [
      for (final a in items)
        ListTile(
          contentPadding: EdgeInsets.zero,
          leading: CircleAvatar(
            backgroundColor: const Color(0xFFEEF2FF),
            child: Icon(a['department_id'] == null ? Icons.campaign : Icons.groups, color: BrandColors.royalBlue, size: 20),
          ),
          title: Row(
            children: [
              Expanded(child: Text('${a['title']}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14))),
              if ((a['category'] ?? '').toString().isNotEmpty)
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                  decoration: BoxDecoration(color: const Color(0xFFEEF2FF), borderRadius: BorderRadius.circular(8)),
                  child: Text('${a['category']}', style: const TextStyle(fontSize: 10.5, fontWeight: FontWeight.w700, color: BrandColors.royalBlue)),
                ),
            ],
          ),
          subtitle: Text('${a['body']}\n${a['published_by']} • ${('${a['created_at']}').substring(0, 10)}'),
          isThreeLine: true,
        ),
    ]);
  }
}

class _QuickLeaveBoxCard extends StatefulWidget {
  const _QuickLeaveBoxCard({required this.session});
  final Session session;

  @override
  State<_QuickLeaveBoxCard> createState() => _QuickLeaveBoxCardState();
}

class _QuickLeaveBoxCardState extends State<_QuickLeaveBoxCard> {
  final _fromCtrl = TextEditingController(text: ymd(DateTime.now()));
  final _toCtrl = TextEditingController(text: ymd(DateTime.now()));
  final _reasonCtrl = TextEditingController();
  bool _submitting = false;

  static const _presets = ['Medical Leave', 'Family Function', 'On-Duty (Event)'];

  @override
  void dispose() {
    _fromCtrl.dispose();
    _toCtrl.dispose();
    _reasonCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _submitting = true);
    final ok = await runAction(
      context,
      () => Repo.i.applyLeave(widget.session, _fromCtrl.text, _toCtrl.text, _reasonCtrl.text),
      ok: 'Leave sent to Staff Leave Box',
    );
    if (mounted) {
      setState(() => _submitting = false);
      if (ok) _reasonCtrl.clear();
    }
  }

  @override
  Widget build(BuildContext context) {
    return SectionCard(
      title: 'Students Leave Box — Inform Staff',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(children: [
            Expanded(
              child: TextField(
                controller: _fromCtrl,
                decoration: const InputDecoration(labelText: 'From (YYYY-MM-DD)', isDense: true),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: TextField(
                controller: _toCtrl,
                decoration: const InputDecoration(labelText: 'To (YYYY-MM-DD)', isDense: true),
              ),
            ),
          ]),
          const SizedBox(height: 8),
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: [
              for (final p in _presets)
                ActionChip(
                  label: Text(p, style: const TextStyle(fontSize: 11.5)),
                  onPressed: () => _reasonCtrl.text = p,
                ),
            ],
          ),
          const SizedBox(height: 8),
          TextField(
            controller: _reasonCtrl,
            decoration: const InputDecoration(labelText: 'Reason for leave', hintText: 'e.g. Fever / Medical appointment', isDense: true),
          ),
          const SizedBox(height: 10),
          FilledButton.icon(
            icon: const Icon(Icons.send_rounded, size: 18),
            label: Text(_submitting ? 'Sending...' : 'Send to Staff Leave Box'),
            onPressed: _submitting ? null : _submit,
          ),
        ],
      ),
    );
  }
}

class _HomePage extends StatelessWidget {
  const _HomePage(this.s, {required this.onNavigate});
  final Session s;
  final ValueChanged<int> onNavigate;

  @override
  Widget build(BuildContext context) => Async<List<Object>>(
        future: Future.wait<Object>([
          Repo.i.studentHome(s),
          Repo.i.announcements(s),
          Repo.i.myAttendance(s),
          Repo.i.myFees(s),
          Repo.i.myArrears(s),
          Repo.i.myTimetable(s),
        ]),
        builder: (d) {
          final h = d[0] as Rec;
          final news = d[1] as List<Rec>;
          final att = d[2] as Rec;
          final fees = d[3] as Rec;
          final arr = d[4] as List<Rec>;
          final timetable = d[5] as List<Rec>;
          final pendingArrears = arr.where((a) => a['status'] == 'pending').length;
          final pct = (att['pct'] as double).toStringAsFixed(0);
          final pendingFee = (fees['pending'] as int?) ?? 0;

          void openAcademics([int tab = 0]) =>
              Navigator.push(context, MaterialPageRoute(builder: (_) => StudentAcademicsSheet(session: s, initialTab: tab)));

          return ListView(padding: const EdgeInsets.all(16), children: [
            GradientHeroCard(
              gradient: BrandColors.studentGradient,
              title: 'Hello Student! 👋',
              subtitle: '${s.name} • ${h['department']} • Sem ${h['semester']}',
              avatarText: s.name,
              trailing: Container(
                padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.18),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: Colors.white.withValues(alpha: 0.28)),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text('$pct%', style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w900)),
                    const Text('Attendance', style: TextStyle(color: Color(0xFFE0F2FE), fontSize: 10, fontWeight: FontWeight.w600)),
                  ],
                ),
              ),
            ),
            if (pendingFee > 0) ...[
              const SizedBox(height: 12),
              Card(
                color: const Color(0xFFFFFBEB),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(18),
                  side: const BorderSide(color: Color(0xFFFDE68A)),
                ),
                child: ListTile(
                  leading: const CircleAvatar(
                    backgroundColor: Color(0xFFFEF3C7),
                    child: Icon(Icons.notifications_active_rounded, color: Color(0xFFD97706)),
                  ),
                  title: Text('Fee Due Reminder · ${rupee(pendingFee)} Pending',
                      style: const TextStyle(fontWeight: FontWeight.w800, color: Color(0xFF92400E))),
                  subtitle: Text('Due Date: ${fees['due'] ?? 'Upcoming'} • Status: Payment Due'),
                  trailing: TextButton(onPressed: () => onNavigate(2), child: const Text('Pay / View')),
                ),
              ),
            ],
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Row(
                  children: [
                    SizedBox(
                      width: 68,
                      height: 68,
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          CircularProgressIndicator(
                            value: ((att['pct'] as double) / 100).clamp(0.0, 1.0),
                            strokeWidth: 8,
                            color: const Color(0xFF0EA5E9),
                            backgroundColor: const Color(0xFFE2E8F0),
                          ),
                          Center(
                            child: Text(
                              '$pct%',
                              style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 15, color: BrandColors.ink),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Attendance Summary', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800)),
                          const SizedBox(height: 2),
                          Text(
                            (att['pct'] as double) >= 75 ? 'Excellent! Above 75% requirement' : 'Action needed: below 75% threshold',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: (att['pct'] as double) >= 75 ? const Color(0xFF059669) : const Color(0xFFDC2626),
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            'Present ${att['present']} / ${att['total']} working days',
                            style: const TextStyle(fontSize: 11.5, color: Color(0xFF64748B)),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 12),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${h['college']}', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.bold)),
                  const SizedBox(height: 6),
                  Text('Class Advisor: ${h['advisor'] ?? 'Not assigned'} • HOD: ${h['hod'] ?? 'Not assigned'}',
                      style: const TextStyle(fontSize: 12.5, color: Color(0xFF475569))),
                  const SizedBox(height: 4),
                  Text('Verified via Class Advisor, Department (${h['department']}), and HOD',
                      style: const TextStyle(fontSize: 11.5, color: BrandColors.royalBlue, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 10),
                  Wrap(spacing: 10, runSpacing: 10, children: [
                    StatTile('Students', '${h['studentCount']}'),
                    StatTile('Departments', '${h['departmentCount']}'),
                    StatTile('Faculty', '${h['facultyCount']}'),
                  ]),
                ]),
              ),
            ),
            const SizedBox(height: 12),
            TodayScheduleCard(
              entries: timetable,
              onOpenFullTimetable: () => openAcademics(0),
            ),
            Card(
              child: ListTile(
                leading: Container(
                  width: 42,
                  height: 42,
                  decoration: BoxDecoration(color: const Color(0xFFEEF2FF), borderRadius: BorderRadius.circular(12)),
                  child: const Icon(Icons.apartment_rounded, color: BrandColors.royalBlue),
                ),
                title: const Text('Campus Hub, Directory & GPA Planner', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                subtitle: const Text('Library, bus routes, rules, grade scale & SGPA estimator'),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s, homeData: h))),
              ),
            ),
            const SizedBox(height: 12),
            GridView.count(
              crossAxisCount: 4,
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              mainAxisSpacing: 10,
              crossAxisSpacing: 10,
              childAspectRatio: 0.90,
              children: [
                QuickModuleTile(label: 'Attendance', badge: '$pct%', icon: Icons.pie_chart_rounded, color: const Color(0xFF0EA5E9), onTap: () => onNavigate(2)),
                QuickModuleTile(label: 'Fees', badge: pendingFee == 0 ? 'Paid' : rupee(pendingFee), icon: Icons.payments_rounded, color: const Color(0xFF10B981), onTap: () => onNavigate(2)),
                QuickModuleTile(label: 'Exams', badge: pendingArrears > 0 ? '$pendingArrears Arr' : null, icon: Icons.event_note_rounded, color: BrandColors.royalBlue, onTap: () => onNavigate(3)),
                QuickModuleTile(label: 'Timetable', icon: Icons.calendar_view_week_rounded, color: BrandColors.violet, onTap: () => openAcademics(0)),
                QuickModuleTile(label: 'Assignments', icon: Icons.assignment_turned_in_rounded, color: const Color(0xFF8B5CF6), onTap: () => openAcademics(1)),
                QuickModuleTile(label: 'Materials', icon: Icons.menu_book_rounded, color: const Color(0xFFF59E0B), onTap: () => openAcademics(2)),
                QuickModuleTile(label: 'Campus Hub', icon: Icons.apartment_rounded, color: const Color(0xFF0284C7), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s, homeData: h)))),
                QuickModuleTile(label: 'GPA Tool', icon: Icons.calculate_rounded, color: const Color(0xFF4F46E5), onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => CampusInfoPage(session: s, initialTab: 1, homeData: h)))),
                QuickModuleTile(label: 'Calendar', icon: Icons.calendar_month_rounded, color: const Color(0xFF14B8A6), onTap: () => openAcademics(4)),
                QuickModuleTile(
                  label: 'Downloads',
                  icon: Icons.download_for_offline_rounded,
                  color: const Color(0xFF0369A1),
                  onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const DownloadManagerPage())),
                ),
                QuickModuleTile(label: 'Notices', icon: Icons.campaign_rounded, color: const Color(0xFFF97316), onTap: () => openAcademics(6)),
                QuickModuleTile(label: 'Leaves', icon: Icons.outgoing_mail, color: const Color(0xFFE11D48), onTap: () => openAcademics(3)),
              ],
            ),
            const SizedBox(height: 14),
            _QuickLeaveBoxCard(session: s),
            SectionCard(title: 'Notice Board & Updates', child: AnnouncementList(news)),
          ]);
        },
      );
}

class _ProfilePage extends StatelessWidget {
  const _ProfilePage(this.s);
  final Session s;

  @override
  Widget build(BuildContext context) => Async<Rec>(
        future: Repo.i.myProfile(s),
        builder: (p) {
          final mates = (p['classmates'] as List).cast<String>();
          Widget row(IconData icon, Color c, String k, Object? v) => Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(children: [
                  Container(
                    width: 32,
                    height: 32,
                    decoration: BoxDecoration(color: c.withValues(alpha: 0.12), borderRadius: BorderRadius.circular(10)),
                    child: Icon(icon, size: 17, color: c),
                  ),
                  const SizedBox(width: 12),
                  Expanded(child: Text(k, style: const TextStyle(color: Color(0xFF64748B), fontSize: 13))),
                  Text('${v ?? '-'}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13.5)),
                ]),
              );
          return ListView(padding: const EdgeInsets.all(16), children: [
            Container(
              padding: const EdgeInsets.symmetric(vertical: 24, horizontal: 16),
              decoration: BoxDecoration(gradient: BrandColors.gradient, borderRadius: BorderRadius.circular(22)),
              child: Column(children: [
                CircleAvatar(
                  radius: 38,
                  backgroundColor: Colors.white,
                  child: Text(s.name.isEmpty ? '?' : s.name[0], style: const TextStyle(fontSize: 30, fontWeight: FontWeight.bold, color: BrandColors.royalBlue)),
                ),
                const SizedBox(height: 12),
                Text('${p['name']}', style: const TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.bold)),
                const SizedBox(height: 2),
                Text('Reg No: ${p['register_number']} • ${p['department']}', style: const TextStyle(color: Color(0xFFE0E7FF), fontSize: 12.5)),
              ]),
            ),
            const SizedBox(height: 14),
            SectionCard(
              title: 'My details',
              child: Column(children: [
                row(Icons.menu_book_rounded, BrandColors.royalBlue, 'Semester', 'Sem ${p['semester']}'),
                row(Icons.apartment_rounded, BrandColors.violet, 'Department', p['department']),
                row(Icons.date_range_rounded, const Color(0xFF0EA5E9), 'Academic Year', p['academic_year']),
                row(Icons.person_pin_rounded, const Color(0xFF10B981), 'Class Advisor', p['advisor']),
                row(Icons.verified_user_rounded, const Color(0xFF6366F1), 'HOD', p['hod']),
                row(Icons.school_rounded, const Color(0xFFF97316), 'College', p['college']),
                row(Icons.phone_android_rounded, const Color(0xFF64748B), 'Mobile', p['mobile']),
              ]),
            ),
            SectionCard(
              title: 'Department students (${mates.length}) — names only',
              child: Column(children: [
                for (final n in mates)
                  ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    leading: const CircleAvatar(radius: 15, child: Icon(Icons.person_outline, size: 16)),
                    title: Text(n),
                  ),
              ]),
            ),
          ]);
        },
      );
}

class _FeesAttendancePage extends StatelessWidget {
  const _FeesAttendancePage(this.s);
  final Session s;

  @override
  Widget build(BuildContext context) => DefaultTabController(
        length: 3,
        child: Column(children: [
          const TabBar(tabs: [Tab(text: 'Attendance'), Tab(text: 'Fees Payment'), Tab(text: 'Leave')]),
          Expanded(
            child: TabBarView(children: [
              AttendanceView(future: Repo.i.myAttendance(s)),
              _FeesView(s),
              StudentLeavesTab(session: s),
            ]),
          ),
        ]),
      );
}

class AttendanceView extends StatelessWidget {
  const AttendanceView({super.key, required this.future});
  final Future<Rec> future;
  static const _label = {'P': 'Present', 'A': 'Absent', 'L': 'Leave', 'OD': 'On Duty', 'HD': 'Half-Day'};

  @override
  Widget build(BuildContext context) => Async<Rec>(
        future: future,
        builder: (a) {
          final pct = a['pct'] as double;
          final recent = (a['recent'] as List).cast<Rec>();
          return ListView(padding: const EdgeInsets.all(16), children: [
            SectionCard(
              title: 'Attendance percentage',
              child: Row(children: [
                SizedBox(
                  width: 80,
                  height: 80,
                  child: Stack(fit: StackFit.expand, children: [
                    CircularProgressIndicator(
                      value: pct / 100,
                      strokeWidth: 8,
                      color: pct >= 75 ? Colors.green : Colors.red,
                      backgroundColor: Colors.black12,
                    ),
                    Center(child: Text('${pct.toStringAsFixed(1)}%', style: const TextStyle(fontWeight: FontWeight.bold))),
                  ]),
                ),
                const SizedBox(width: 16),
                Expanded(child: Text('Today: ${a['today'] == null ? 'Not marked yet' : _label[a['today']]}')),
              ]),
            ),
            Wrap(spacing: 10, runSpacing: 10, children: [
              StatTile('Working days', '${a['total']}'),
              StatTile('Present', '${a['present']}', color: Colors.green),
              StatTile('Absent', '${a['absent']}', color: Colors.red),
              StatTile('Leave', '${a['leave']}', color: Colors.orange),
              StatTile('OD', '${a['od'] ?? 0}', color: Colors.blue),
              StatTile('Half-Day', '${a['halfDay'] ?? 0}', color: Colors.teal),
            ]),
            const SizedBox(height: 16),
            SectionCard(
              title: 'Recent records',
              child: recent.isEmpty
                  ? const Text('No attendance recorded yet.')
                  : Column(children: [
                      for (final r in recent)
                        ListTile(dense: true, contentPadding: EdgeInsets.zero, title: Text('${r['date']}'), trailing: Text(_label[r['status']] ?? '${r['status']}')),
                    ]),
            ),
          ]);
        },
      );
}

class _FeesView extends StatelessWidget {
  const _FeesView(this.s);
  final Session s;

  @override
  Widget build(BuildContext context) => Async<Rec>(
        future: Repo.i.myFees(s),
        builder: (f) {
          final pays = (f['payments'] as List).cast<Rec>();
          final totalAmt = (f['total'] as int?) ?? 0;
          final pendingAmt = (f['pending'] as int?) ?? 0;
          final tuition = (totalAmt * 0.6).round();
          final devFee = (totalAmt * 0.2).round();
          final others = totalAmt - tuition - devFee;
          return ListView(padding: const EdgeInsets.all(16), children: [
            GradientHeroCard(
              gradient: BrandColors.studentGradient,
              title: 'Total Fee · ${rupee(totalAmt)}',
              subtitle: 'Paid ${rupee(f['paid'])} • Pending ${rupee(pendingAmt)} • Due ${f['due'] ?? '-'} • ${pendingAmt == 0 ? 'Paid' : 'Pending'}',
            ),
            const SizedBox(height: 12),
            Wrap(spacing: 10, runSpacing: 10, children: [
              StatTile('Total', rupee(totalAmt)),
              StatTile('Paid', rupee(f['paid']), color: Colors.green),
              StatTile('Pending', rupee(pendingAmt), color: Colors.red),
            ]),
            const SizedBox(height: 12),
            SectionCard(
              title: 'Fee Particulars',
              child: Column(
                children: [
                  ListTile(dense: true, contentPadding: EdgeInsets.zero, title: const Text('Tuition Fee (60%)'), trailing: Text(rupee(tuition), style: const TextStyle(fontWeight: FontWeight.w700))),
                  ListTile(dense: true, contentPadding: EdgeInsets.zero, title: const Text('Development Fee (20%)'), trailing: Text(rupee(devFee), style: const TextStyle(fontWeight: FontWeight.w700))),
                  ListTile(dense: true, contentPadding: EdgeInsets.zero, title: const Text('Others & Lab (20%)'), trailing: Text(rupee(others), style: const TextStyle(fontWeight: FontWeight.w700))),
                  const Divider(),
                  ListTile(dense: true, contentPadding: EdgeInsets.zero, title: const Text('Total Amount', style: TextStyle(fontWeight: FontWeight.w800)), trailing: Text(rupee(totalAmt), style: const TextStyle(fontWeight: FontWeight.w900))),
                ],
              ),
            ),
            SectionCard(
              title: 'Payment history',
              child: pays.isEmpty
                  ? const Text('No payments recorded.')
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
            const Text('Institutional fee ledger synchronized with campus accounts.', style: TextStyle(fontSize: 12)),
          ]);
        },
      );
}
