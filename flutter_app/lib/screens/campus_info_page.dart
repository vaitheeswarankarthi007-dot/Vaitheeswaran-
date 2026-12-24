import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'widgets.dart';

class GradeScaleEntry {
  const GradeScaleEntry(this.grade, this.points, this.range, this.label);
  final String grade;
  final int points;
  final String range;
  final String label;
}

const kGradeScale = <GradeScaleEntry>[
  GradeScaleEntry('O', 10, '91 - 100', 'Outstanding'),
  GradeScaleEntry('A+', 9, '81 - 90', 'Excellent'),
  GradeScaleEntry('A', 8, '71 - 80', 'Very Good'),
  GradeScaleEntry('B+', 7, '61 - 70', 'Good'),
  GradeScaleEntry('B', 6, '56 - 60', 'Above Average'),
  GradeScaleEntry('C', 5, '50 - 55', 'Average / Pass'),
  GradeScaleEntry('RA', 0, '< 50', 'Re-Appear'),
];

const kGradePoints = <String, int>{
  'O': 10,
  'A+': 9,
  'A': 8,
  'B+': 7,
  'B': 6,
  'C': 5,
  'RA': 0,
};

const kCampusGuideItems = <Map<String, String>>[
  {
    'category': 'Library & Labs',
    'title': 'Central Library & Digital Resource Hub',
    'detail':
        'Open Mon-Sat 8:00 AM - 7:30 PM. IEEE/Springer digital portals, quiet study pods, and 24-seat GPU computing lab.',
    'contact': 'librarian@smartbyte.edu • Ext 204',
  },
  {
    'category': 'Transport',
    'title': 'Campus Bus Routes (R1 - R14)',
    'detail':
        'GPS-tracked shuttles depart city hubs at 7:15 AM and return at 4:45 PM & 6:00 PM. Pass renewal opens 1st week each term.',
    'contact': 'transport@smartbyte.edu • +91 98400 11204',
  },
  {
    'category': 'Hostel & Dining',
    'title': 'Boys & Girls Hostels + Campus Mess',
    'detail':
        '24/7 Warden support, high-speed Wi-Fi, medical bay access, and hygienic vegetarian/non-vegetarian dining halls.',
    'contact': 'warden@smartbyte.edu • Ext 301',
  },
  {
    'category': 'Placement & Career',
    'title': 'Training & Placement Cell',
    'detail':
        'Aptitude bootcamps, mock technical interviews, internship NOC approvals, and campus drive schedules.',
    'contact': 'placements@smartbyte.edu • Block C-102',
  },
  {
    'category': 'Student Services',
    'title': 'Scholarships, Medical & Grievance Desk',
    'detail':
        'Bonafide requests, fee concessions, anti-ragging cell, and first-aid infirmary (Ground Floor, Admin Block).',
    'contact': 'studentcare@smartbyte.edu • 1800-425-7200',
  },
];

const kAcademicRules = <Map<String, String>>[
  {
    'title': 'Minimum Attendance Eligibility (75%)',
    'detail':
        'Students must maintain at least 75% attendance per semester to appear for End-Semester University Examinations.',
  },
  {
    'title': 'Medical Condonation (65% - 74%)',
    'detail':
        'Attendance between 65% and 74% requires HOD verification and an approved Medical Certificate before exam hall ticket generation.',
  },
  {
    'title': 'On-Duty (OD) & Leave Box Policy',
    'detail':
        'Submit Leave or On-Duty requests via the Students Leave Box prior to absence. Advisor approval automatically updates attendance.',
  },
  {
    'title': 'Internal Assessment Weightage',
    'detail':
        'Continuous Internal Assessment comprises CIA-1, CIA-2, Assignment/Lab records, and attendance regularity.',
  },
];

const kWeekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

String defaultSchoolWeekday([DateTime? now]) {
  final d = (now ?? DateTime.now()).weekday; // 1=Mon .. 7=Sun
  if (d >= 1 && d <= 6) return kWeekdays[d - 1];
  return 'Monday';
}

class TodayScheduleCard extends StatefulWidget {
  const TodayScheduleCard({
    super.key,
    required this.entries,
    this.onOpenFullTimetable,
    this.title = "Today's Class Schedule",
  });

  final List<Rec> entries;
  final VoidCallback? onOpenFullTimetable;
  final String title;

  @override
  State<TodayScheduleCard> createState() => _TodayScheduleCardState();
}

class _TodayScheduleCardState extends State<TodayScheduleCard> {
  late String _selectedDay = defaultSchoolWeekday();

  @override
  Widget build(BuildContext context) {
    final daySlots = widget.entries
        .where((e) => '${e['day_of_week'] ?? ''}'.toLowerCase().startsWith(_selectedDay.toLowerCase().substring(0, 3)))
        .toList()
      ..sort((a, b) => ((a['period_number'] as int?) ?? 0).compareTo((b['period_number'] as int?) ?? 0));

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.schedule_rounded, size: 18, color: BrandColors.royalBlue),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(widget.title, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                ),
                if (widget.onOpenFullTimetable != null)
                  TextButton(
                    onPressed: widget.onOpenFullTimetable,
                    style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
                    child: const Text('Full View'),
                  ),
              ],
            ),
            const SizedBox(height: 8),
            SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final day in kWeekdays)
                    Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: ChoiceChip(
                        label: Text(day.substring(0, 3), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                        selected: _selectedDay == day,
                        onSelected: (_) => setState(() => _selectedDay = day),
                        visualDensity: VisualDensity.compact,
                      ),
                    ),
                ],
              ),
            ),
            const SizedBox(height: 10),
            if (daySlots.isEmpty)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 10),
                child: Text(
                  'No classes scheduled for $_selectedDay.',
                  style: const TextStyle(fontSize: 12.5, color: Color(0xFF64748B)),
                ),
              )
            else
              Column(
                children: [
                  for (var i = 0; i < daySlots.length; i++) ...[
                    if (i > 0) const Divider(height: 12),
                    Row(
                      children: [
                        Container(
                          width: 34,
                          height: 34,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: const Color(0xFFEEF2FF),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: Text(
                            'P${daySlots[i]['period_number'] ?? (i + 1)}',
                            style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: BrandColors.royalBlue),
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${daySlots[i]['code']} · ${daySlots[i]['name']}',
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                '${daySlots[i]['time_slot'] ?? '-'} • Room ${daySlots[i]['room'] ?? '-'}',
                                style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
          ],
        ),
      ),
    );
  }
}

class _PlannerCourse {
  _PlannerCourse({required this.code, required this.name, required this.credits, required this.grade});
  final String code;
  final String name;
  int credits;
  String grade;
}

class CampusInfoPage extends StatefulWidget {
  const CampusInfoPage({
    super.key,
    required this.session,
    this.initialTab = 0,
    this.homeData,
  });

  final Session session;
  final int initialTab;
  final Rec? homeData;

  @override
  State<CampusInfoPage> createState() => _CampusInfoPageState();
}

class _CampusInfoPageState extends State<CampusInfoPage> {
  final _prevCgpaCtrl = TextEditingController(text: '8.20');
  final _prevCreditsCtrl = TextEditingController(text: '60');
  final _newCodeCtrl = TextEditingController();
  final _newCreditsCtrl = TextEditingController(text: '3');
  String _newGrade = 'A+';
  String _guideFilter = 'All';

  late final List<_PlannerCourse> _courses = [
    _PlannerCourse(code: 'CS3401', name: 'Algorithms & Problem Solving', credits: 4, grade: 'A+'),
    _PlannerCourse(code: 'CS3452', name: 'Theory of Computation', credits: 3, grade: 'A'),
    _PlannerCourse(code: 'CS3491', name: 'Artificial Intelligence & ML', credits: 4, grade: 'O'),
    _PlannerCourse(code: 'CS3492', name: 'Database Management Systems', credits: 3, grade: 'A+'),
    _PlannerCourse(code: 'CS3461', name: 'DBMS Laboratory', credits: 2, grade: 'O'),
  ];

  @override
  void dispose() {
    _prevCgpaCtrl.dispose();
    _prevCreditsCtrl.dispose();
    _newCodeCtrl.dispose();
    _newCreditsCtrl.dispose();
    super.dispose();
  }

  Map<String, double> _computeGpa() {
    var totalCredits = 0;
    var weightedPoints = 0;
    for (final c in _courses) {
      final pts = kGradePoints[c.grade] ?? 0;
      totalCredits += c.credits;
      weightedPoints += c.credits * pts;
    }
    final sgpa = totalCredits == 0 ? 0.0 : weightedPoints / totalCredits;
    final prevCgpa = double.tryParse(_prevCgpaCtrl.text.trim()) ?? 0.0;
    final prevCredits = int.tryParse(_prevCreditsCtrl.text.trim()) ?? 0;
    final combinedCredits = totalCredits + prevCredits;
    final cgpa = combinedCredits == 0
        ? sgpa
        : ((prevCgpa * prevCredits) + weightedPoints) / combinedCredits;
    return {
      'sgpa': sgpa,
      'cgpa': cgpa,
      'credits': totalCredits.toDouble(),
    };
  }

  void _addCourse() {
    final code = _newCodeCtrl.text.trim().toUpperCase();
    final cr = int.tryParse(_newCreditsCtrl.text.trim()) ?? 3;
    if (code.isEmpty) {
      snack(context, 'Enter a subject code first.');
      return;
    }
    setState(() {
      _courses.add(_PlannerCourse(
        code: code,
        name: 'Custom Elective ($code)',
        credits: cr.clamp(1, 6),
        grade: _newGrade,
      ));
      _newCodeCtrl.clear();
    });
  }

  @override
  Widget build(BuildContext context) {
    final gpa = _computeGpa();
    final categories = ['All', 'Library & Labs', 'Transport', 'Hostel & Dining', 'Placement & Career', 'Student Services'];
    final visibleGuides = _guideFilter == 'All'
        ? kCampusGuideItems
        : kCampusGuideItems.where((g) => g['category'] == _guideFilter).toList();

    return DefaultTabController(
      initialIndex: widget.initialTab.clamp(0, 2),
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: const Text('Campus Hub & GPA Tools', style: TextStyle(fontWeight: FontWeight.w800)),
          bottom: const TabBar(
            tabs: [
              Tab(icon: Icon(Icons.apartment_rounded, size: 18), text: 'Campus Guide'),
              Tab(icon: Icon(Icons.calculate_rounded, size: 18), text: 'GPA Planner'),
              Tab(icon: Icon(Icons.policy_rounded, size: 18), text: 'Rules & Scale'),
            ],
          ),
        ),
        body: TabBarView(
          children: [
            // Tab 1: Campus Guide + Live Extra Info
            Async<List<Rec>>(
              future: Repo.i.myExtraInfo(widget.session),
              builder: (extraRows) => ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  GradientHeroCard(
                    gradient: widget.session.role == 'faculty' ? BrandColors.facultyGradient : BrandColors.studentGradient,
                    title: widget.session.collegeName.isNotEmpty
                        ? widget.session.collegeName
                        : '${widget.homeData?['college'] ?? 'Smart Byte Campus'}',
                    subtitle:
                        '${widget.session.department.isNotEmpty ? widget.session.department : (widget.homeData?['department'] ?? 'Campus Directory')} • HOD: ${widget.homeData?['hod'] ?? (widget.session.hodName.isNotEmpty ? widget.session.hodName : 'Dept Office')}',
                  ),
                  const SizedBox(height: 12),
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final cat in categories)
                          Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: ChoiceChip(
                              label: Text(cat, style: const TextStyle(fontSize: 12)),
                              selected: _guideFilter == cat,
                              onSelected: (_) => setState(() => _guideFilter = cat),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (extraRows.isNotEmpty) ...[
                    SectionCard(
                      title: 'Campus Bulletins & Circulars (${extraRows.length})',
                      child: Column(
                        children: [
                          for (var i = 0; i < extraRows.length; i++) ...[
                            if (i > 0) const Divider(height: 14),
                            ListTile(
                              dense: true,
                              contentPadding: EdgeInsets.zero,
                              leading: const CircleAvatar(
                                radius: 16,
                                backgroundColor: Color(0xFFEEF2FF),
                                child: Icon(Icons.info_outline_rounded, size: 17, color: BrandColors.royalBlue),
                              ),
                              title: Text('${extraRows[i]['title']}', style: const TextStyle(fontWeight: FontWeight.w700)),
                              subtitle: Text('${extraRows[i]['content'] ?? extraRows[i]['body'] ?? ''}'),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                  for (final g in visibleGuides)
                    Card(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: Padding(
                        padding: const EdgeInsets.all(14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              g['category']!.toUpperCase(),
                              style: const TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w800,
                                letterSpacing: 0.7,
                                color: BrandColors.royalBlue,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(g['title']!, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
                            const SizedBox(height: 4),
                            Text(g['detail']!, style: const TextStyle(fontSize: 13, color: Color(0xFF475569))),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                const Icon(Icons.support_agent_rounded, size: 15, color: Color(0xFF64748B)),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    g['contact']!,
                                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: BrandColors.ink),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    ),
                ],
              ),
            ),

            // Tab 2: Interactive SGPA / CGPA What-If Planner
            ListView(
              padding: const EdgeInsets.all(16),
              children: [
                GradientHeroCard(
                  gradient: BrandColors.gradient,
                  title: 'SGPA ${gpa['sgpa']!.toStringAsFixed(2)}',
                  subtitle:
                      'Projected CGPA: ${gpa['cgpa']!.toStringAsFixed(2)} • Active Credits: ${gpa['credits']!.toInt()}',
                ),
                const SizedBox(height: 12),
                SectionCard(
                  title: 'Prior Academic Standing (Optional)',
                  child: Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _prevCgpaCtrl,
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          decoration: const InputDecoration(labelText: 'Previous CGPA', isDense: true),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: TextField(
                          controller: _prevCreditsCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Completed Credits', isDense: true),
                          onChanged: (_) => setState(() {}),
                        ),
                      ),
                    ],
                  ),
                ),
                SectionCard(
                  title: 'Semester Courses (${_courses.length})',
                  child: Column(
                    children: [
                      for (var i = 0; i < _courses.length; i++) ...[
                        if (i > 0) const Divider(height: 12),
                        Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    '${_courses[i].code} · ${_courses[i].name}',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                                  ),
                                  Text(
                                    '${_courses[i].credits} Credits • ${kGradePoints[_courses[i].grade] ?? 0} pts',
                                    style: const TextStyle(fontSize: 12, color: Color(0xFF64748B)),
                                  ),
                                ],
                              ),
                            ),
                            DropdownButton<String>(
                              value: _courses[i].grade,
                              underline: const SizedBox.shrink(),
                              items: [
                                for (final g in kGradePoints.keys)
                                  DropdownMenuItem(value: g, child: Text(g, style: const TextStyle(fontWeight: FontWeight.w800))),
                              ],
                              onChanged: (v) {
                                if (v != null) setState(() => _courses[i].grade = v);
                              },
                            ),
                            IconButton(
                              tooltip: 'Remove course',
                              icon: const Icon(Icons.close_rounded, size: 18),
                              onPressed: _courses.length <= 1 ? null : () => setState(() => _courses.removeAt(i)),
                            ),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                SectionCard(
                  title: 'Add What-If Course',
                  child: Row(
                    children: [
                      Expanded(
                        flex: 3,
                        child: TextField(
                          controller: _newCodeCtrl,
                          decoration: const InputDecoration(labelText: 'Code (e.g. CS3591)', isDense: true),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        flex: 2,
                        child: TextField(
                          controller: _newCreditsCtrl,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(labelText: 'Credits', isDense: true),
                        ),
                      ),
                      const SizedBox(width: 8),
                      DropdownButton<String>(
                        value: _newGrade,
                        items: [
                          for (final g in kGradePoints.keys) DropdownMenuItem(value: g, child: Text(g)),
                        ],
                        onChanged: (v) {
                          if (v != null) setState(() => _newGrade = v);
                        },
                      ),
                      IconButton.filled(
                        tooltip: 'Add course',
                        onPressed: _addCourse,
                        icon: const Icon(Icons.add_rounded),
                      ),
                    ],
                  ),
                ),
              ],
            ),

            // Tab 3: Academic Rules & Grade Scale
            ListView(
              padding: const EdgeInsets.all(16),
              children: [
                SectionCard(
                  title: 'Official 10-Point Grade Scale',
                  child: Column(
                    children: [
                      for (var i = 0; i < kGradeScale.length; i++) ...[
                        if (i > 0) const Divider(height: 10),
                        Row(
                          children: [
                            Container(
                              width: 38,
                              height: 30,
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: kGradeScale[i].points == 0 ? const Color(0xFFFEE2E2) : const Color(0xFFEEF2FF),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                kGradeScale[i].grade,
                                style: TextStyle(
                                  fontWeight: FontWeight.w900,
                                  color: kGradeScale[i].points == 0 ? const Color(0xFFDC2626) : BrandColors.royalBlue,
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(kGradeScale[i].label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5)),
                                  Text('Marks: ${kGradeScale[i].range}', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
                                ],
                              ),
                            ),
                            Text('${kGradeScale[i].points} pts', style: const TextStyle(fontWeight: FontWeight.w800)),
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
                for (final rule in kAcademicRules)
                  SectionCard(
                    title: rule['title']!,
                    child: Text(rule['detail']!, style: const TextStyle(fontSize: 13, color: Color(0xFF475569))),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
