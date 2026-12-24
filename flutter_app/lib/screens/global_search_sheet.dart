import 'dart:async';
import 'package:flutter/material.dart';
import '../data/repository.dart';
import 'widgets.dart';

Future<void> showGlobalSearchSheet(
  BuildContext context,
  Session session, {
  required void Function(String section, Rec item) onSelect,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (ctx) => _GlobalSearchSheet(session: session, onSelect: onSelect),
  );
}

class _GlobalSearchSheet extends StatefulWidget {
  const _GlobalSearchSheet({required this.session, required this.onSelect});
  final Session session;
  final void Function(String section, Rec item) onSelect;

  @override
  State<_GlobalSearchSheet> createState() => _GlobalSearchSheetState();
}

class _GlobalSearchSheetState extends State<_GlobalSearchSheet> {
  final _ctrl = TextEditingController();
  Timer? _debounce;
  bool _loading = false;
  Rec _results = {};

  static const _suggestions = ['Question Paper', 'Internal', 'Assignment', 'Notice', 'Calendar', 'Material'];

  @override
  void dispose() {
    _debounce?.cancel();
    _ctrl.dispose();
    super.dispose();
  }

  void _onQueryChanged(String q) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 220), () => _runSearch(q));
  }

  Future<void> _runSearch(String q) async {
    if (q.trim().isEmpty) {
      if (mounted) setState(() => _results = {});
      return;
    }
    setState(() => _loading = true);
    try {
      final res = await Repo.i.globalSearch(widget.session, q);
      if (mounted) setState(() => _results = res);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isStaff = widget.session.role == 'faculty' || widget.session.role == 'admin';
    final sections = <(String key, String label, IconData icon)>[
      if (isStaff) ('students', 'Students', Icons.groups_rounded),
      ('subjects', 'Subjects', Icons.book_outlined),
      ('materials', 'Study Materials & Question Papers', Icons.menu_book_rounded),
      ('assignments', 'Assignments', Icons.assignment_turned_in_rounded),
      ('exams', 'Exam Schedules', Icons.event_note_rounded),
      ('timetable', 'Timetable', Icons.calendar_view_week_rounded),
      ('notices', 'Notice Board', Icons.campaign_rounded),
      ('notifications', 'Notifications', Icons.notifications_outlined),
      ('calendar', 'College Calendar', Icons.calendar_month_rounded),
    ];

    final totalCount = sections.fold<int>(
      0,
      (sum, s) => sum + ((_results[s.$1] as List?)?.length ?? 0),
    );

    return DraggableScrollableSheet(
      expand: false,
      initialChildSize: 0.85,
      minChildSize: 0.55,
      maxChildSize: 0.96,
      builder: (ctx, scrollCtrl) => Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 12, 8),
            child: Row(
              children: [
                Expanded(
                  child: TextField(
                    controller: _ctrl,
                    autofocus: true,
                    decoration: InputDecoration(
                      prefixIcon: const Icon(Icons.search),
                      hintText: isStaff
                          ? 'Search students, exams, materials, notices...'
                          : 'Search subjects, materials, exams, notices, timetable...',
                      suffixIcon: _ctrl.text.isNotEmpty
                          ? IconButton(
                              icon: const Icon(Icons.clear),
                              onPressed: () {
                                _ctrl.clear();
                                _runSearch('');
                              },
                            )
                          : null,
                    ),
                    onChanged: _onQueryChanged,
                  ),
                ),
                IconButton(icon: const Icon(Icons.close), onPressed: () => Navigator.pop(context)),
              ],
            ),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 4),
            child: Row(
              children: [
                for (final chip in _suggestions)
                  Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ActionChip(
                      label: Text(chip, style: const TextStyle(fontSize: 12)),
                      onPressed: () {
                        _ctrl.text = chip;
                        _runSearch(chip);
                      },
                    ),
                  ),
              ],
            ),
          ),
          const Divider(height: 1),
          Expanded(
            child: _ctrl.text.trim().isEmpty
                ? const EmptyNote('Type a keyword to search across Smart Byte modules.')
                : _loading
                    ? const Center(child: CircularProgressIndicator())
                    : totalCount == 0
                        ? EmptyNote('No matching records for "${_ctrl.text.trim()}".')
                        : ListView(
                            controller: scrollCtrl,
                            padding: const EdgeInsets.all(16),
                            children: [
                              for (final sec in sections)
                                if (((_results[sec.$1] as List?) ?? []).isNotEmpty) ...[
                                  Padding(
                                    padding: const EdgeInsets.only(top: 6, bottom: 4),
                                    child: Row(
                                      children: [
                                        Icon(sec.$3, size: 17, color: BrandColors.royalBlue),
                                        const SizedBox(width: 6),
                                        Text(
                                          '${sec.$2} (${(_results[sec.$1] as List).length})',
                                          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5, color: BrandColors.ink),
                                        ),
                                      ],
                                    ),
                                  ),
                                  for (final item in (_results[sec.$1] as List).cast<Rec>())
                                    Card(
                                      margin: const EdgeInsets.only(bottom: 6),
                                      child: ListTile(
                                        dense: true,
                                        title: Text(_itemTitle(sec.$1, item), style: const TextStyle(fontWeight: FontWeight.w600)),
                                        subtitle: Text(_itemSub(sec.$1, item), maxLines: 2, overflow: TextOverflow.ellipsis),
                                        trailing: const Icon(Icons.chevron_right, size: 18),
                                        onTap: () {
                                          Navigator.pop(context);
                                          widget.onSelect(sec.$1, item);
                                        },
                                      ),
                                    ),
                                  const SizedBox(height: 8),
                                ],
                            ],
                          ),
          ),
        ],
      ),
    );
  }

  String _itemTitle(String key, Rec item) {
    switch (key) {
      case 'students':
        return '${item['name']} (${item['register_number']})';
      case 'subjects':
        return '${item['code']} — ${item['name']}';
      case 'exams':
        return '${item['code']} ${item['exam_type']}';
      case 'timetable':
        return '${item['day_of_week']} • ${item['code']}';
      default:
        return '${item['title'] ?? item['name'] ?? item['code'] ?? 'Item'}';
    }
  }

  String _itemSub(String key, Rec item) {
    switch (key) {
      case 'students':
        return '${item['dept_code']} • Sem ${item['semester']}';
      case 'materials':
        return '${item['code']} • ${item['category'] ?? 'Material'} • ${item['unit_label'] ?? 'General'}';
      case 'assignments':
        return '${item['code']} • Due ${item['due_date']}';
      case 'exams':
        return '${item['date']} • ${item['session']} • ${item['room'] ?? 'Hall A'}';
      case 'timetable':
        return '${item['time_slot']} • ${item['room'] ?? '-'}';
      case 'calendar':
        return '${item['event_date']} • ${item['event_type']}';
      default:
        return '${item['body'] ?? item['description'] ?? ''}';
    }
  }
}
