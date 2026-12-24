import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../providers/app_providers.dart';

class TimetableScreen extends StatefulWidget {
  const TimetableScreen({super.key});

  @override
  State<TimetableScreen> createState() => _TimetableScreenState();
}

class _TimetableScreenState extends State<TimetableScreen> {
  static const _days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  String _selectedDay = 'Monday';
  bool _facultyMode = false;

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppProviders>();
    final slots = app.timetableSlots.where((s) => s.dayOfWeek == _selectedDay).toList()
      ..sort((a, b) => a.periodNumber.compareTo(b.periodNumber));

    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: _days
                .map((d) => ChoiceChip(
                      label: Text(d.substring(0, 3)),
                      selected: _selectedDay == d,
                      onSelected: (_) => setState(() => _selectedDay = d),
                    ))
                .toList(),
          ),
          const SizedBox(height: 12),
          SegmentedButton<bool>(
            segments: const [
              ButtonSegment(value: false, label: Text('Student-Wise')),
              ButtonSegment(value: true, label: Text('Faculty-Wise')),
            ],
            selected: {_facultyMode},
            onSelectionChanged: (s) => setState(() => _facultyMode = s.first),
          ),
          const SizedBox(height: 14),
          if (slots.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(20),
                child: Text('No classes scheduled for this day.'),
              ),
            )
          else
            ...slots.map((slot) => Card(
                  child: ListTile(
                    leading: CircleAvatar(child: Text('P${slot.periodNumber}')),
                    title: Text('${slot.subjectCode} · ${slot.subjectName}'),
                    subtitle: Text(
                      _facultyMode
                          ? '${slot.facultyName} · ${slot.roomName} (${slot.roomType}) · ${slot.timeSlot}'
                          : '${slot.sectionLabel} · ${slot.roomName} (${slot.roomType}) · ${slot.facultyName}',
                    ),
                    trailing: Text(slot.timeSlot, style: const TextStyle(fontWeight: FontWeight.w600)),
                  ),
                )),
        ],
      ),
    );
  }
}
