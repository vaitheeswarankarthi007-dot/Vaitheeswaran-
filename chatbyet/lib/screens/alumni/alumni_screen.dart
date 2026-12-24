import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../models/chatbyet_models.dart';
import '../../providers/app_providers.dart';

class AlumniScreen extends StatefulWidget {
  const AlumniScreen({super.key});

  @override
  State<AlumniScreen> createState() => _AlumniScreenState();
}

class _AlumniScreenState extends State<AlumniScreen> {
  final _titleCtrl = TextEditingController();
  final _dateCtrl = TextEditingController(text: '2026-09-18');
  final _venueCtrl = TextEditingController(text: 'Main Auditorium');

  @override
  void dispose() {
    _titleCtrl.dispose();
    _dateCtrl.dispose();
    _venueCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppProviders>();

    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          if (app.role.isLeader)
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Create Alumni Meet Event', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                    const SizedBox(height: 10),
                    TextField(controller: _titleCtrl, decoration: const InputDecoration(labelText: 'Event Title')),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        Expanded(child: TextField(controller: _dateCtrl, decoration: const InputDecoration(labelText: 'Event Date'))),
                        const SizedBox(width: 10),
                        Expanded(child: TextField(controller: _venueCtrl, decoration: const InputDecoration(labelText: 'Venue'))),
                      ],
                    ),
                    const SizedBox(height: 10),
                    FilledButton(
                      onPressed: () {
                        if (_titleCtrl.text.trim().isEmpty) return;
                        app.createAlumniEvent(AlumniEventItem(
                          id: 'EV-${DateTime.now().millisecondsSinceEpoch}',
                          title: _titleCtrl.text.trim(),
                          date: _dateCtrl.text.trim(),
                          time: '10:00 AM',
                          venue: _venueCtrl.text.trim(),
                          batchFocus: 'All Batches',
                          description: 'Campus reunion & alumni mentorship mixer.',
                        ));
                        _titleCtrl.clear();
                      },
                      child: const Text('Publish Event'),
                    ),
                  ],
                ),
              ),
            ),
          const SizedBox(height: 14),
          const Text('Upcoming Alumni Meets', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
          const SizedBox(height: 8),
          ...app.alumniEvents.map((ev) => Card(
                child: ListTile(
                  title: Text(ev.title),
                  subtitle: Text('${ev.date} · ${ev.time} · ${ev.venue} · ${ev.rsvpCount} RSVPs'),
                  trailing: FilledButton.tonal(
                    onPressed: () => app.rsvpEvent(ev.id),
                    child: const Text('RSVP'),
                  ),
                ),
              )),
          const SizedBox(height: 14),
          const Text('Alumni Directory', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
          const SizedBox(height: 8),
          ...app.alumniDirectory.map((a) => Card(
                child: ListTile(
                  title: Text('${a.fullName} (Batch ${a.graduationYear})'),
                  subtitle: Text('${a.designation} at ${a.company} · ${a.department}'),
                ),
              )),
        ],
      ),
    );
  }
}
