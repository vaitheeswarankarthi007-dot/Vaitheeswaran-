import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../core/constants/app_constants.dart';
import '../data/repository.dart';
import 'widgets.dart';

class HelpSupportPage extends StatefulWidget {
  const HelpSupportPage({super.key, required this.session});
  final Session session;

  @override
  State<HelpSupportPage> createState() => _HelpSupportPageState();
}

class _HelpSupportPageState extends State<HelpSupportPage> {
  final _subjectCtrl = TextEditingController();
  final _descCtrl = TextEditingController();
  String _category = 'App Bug';
  late Future<List<Rec>> _issuesFuture = Repo.i.mySupportIssues(widget.session);

  @override
  void dispose() {
    _subjectCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  void _reload() => setState(() => _issuesFuture = Repo.i.mySupportIssues(widget.session));

  Future<void> _copy(String label, String value) async {
    await Clipboard.setData(ClipboardData(text: value));
    if (mounted) snack(context, '$label copied: $value');
  }

  Future<void> _submitIssue() async {
    final ok = await runAction(
      context,
      () => Repo.i.createSupportIssue(widget.session, _category, _subjectCtrl.text, _descCtrl.text),
      ok: 'Support ticket submitted',
    );
    if (ok) {
      _subjectCtrl.clear();
      _descCtrl.clear();
      _reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Help & Support')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          GradientHeroCard(
            title: 'Campus Helpdesk',
            subtitle: 'Call support, email our support team, or report an application issue.',
          ),
          const SizedBox(height: 12),
          Card(
            child: ListTile(
              leading: const CircleAvatar(backgroundColor: Color(0xFFDCFCE7), child: Icon(Icons.call, color: Color(0xFF15803D))),
              title: const Text('Call Support', style: TextStyle(fontWeight: FontWeight.w700)),
              subtitle: const Text('${AppConstants.supportPhone} (Mon–Sat, 9 AM – 6 PM)'),
              trailing: FilledButton.tonal(
                onPressed: () => _copy('Support phone', AppConstants.supportPhone),
                child: const Text('Copy'),
              ),
            ),
          ),
          Card(
            child: ListTile(
              leading: const CircleAvatar(backgroundColor: Color(0xFFE0F2FE), child: Icon(Icons.email_outlined, color: BrandColors.royalBlue)),
              title: const Text('Contact Support', style: TextStyle(fontWeight: FontWeight.w700)),
              subtitle: const Text(AppConstants.supportEmail),
              trailing: FilledButton.tonal(
                onPressed: () => _copy('Support email', AppConstants.supportEmail),
                child: const Text('Copy'),
              ),
            ),
          ),
          const SizedBox(height: 12),
          SectionCard(
            title: 'Report Application Issues',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                DropdownButtonFormField<String>(
                  value: _category,
                  decoration: const InputDecoration(labelText: 'Issue Category'),
                  items: const [
                    DropdownMenuItem(value: 'App Bug', child: Text('App Bug')),
                    DropdownMenuItem(value: 'Account / Login', child: Text('Account / Login')),
                    DropdownMenuItem(value: 'Marks / Attendance Sync', child: Text('Marks / Attendance Sync')),
                    DropdownMenuItem(value: 'Download / File Issue', child: Text('Download / File Issue')),
                  ],
                  onChanged: (v) {
                    if (v != null) setState(() => _category = v);
                  },
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _subjectCtrl,
                  decoration: const InputDecoration(labelText: 'Issue Subject'),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _descCtrl,
                  maxLines: 3,
                  decoration: const InputDecoration(labelText: 'Describe the issue'),
                ),
                const SizedBox(height: 12),
                FilledButton.icon(
                  icon: const Icon(Icons.send_rounded),
                  label: const Text('Submit Issue Report'),
                  onPressed: _submitIssue,
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          SectionCard(
            title: 'My Reported Tickets',
            child: Async<List<Rec>>(
              future: _issuesFuture,
              builder: (list) => list.isEmpty
                  ? const Text('No support tickets submitted yet.')
                  : Column(
                      children: [
                        for (final r in list)
                          ListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            title: Text('${r['subject']} (${r['category']})', style: const TextStyle(fontWeight: FontWeight.w600)),
                            subtitle: Text('${r['description']}'),
                            trailing: Chip(label: Text('${r['status']}'.toUpperCase(), style: const TextStyle(fontSize: 11))),
                          ),
                      ],
                    ),
            ),
          ),
        ],
      ),
    );
  }
}
