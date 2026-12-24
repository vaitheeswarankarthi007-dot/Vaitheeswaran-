import 'dart:io';
import 'package:flutter/material.dart';
import 'package:printing/printing.dart';
import '../data/download_service.dart';
import 'widgets.dart';

class DownloadManagerPage extends StatefulWidget {
  const DownloadManagerPage({super.key});

  @override
  State<DownloadManagerPage> createState() => _DownloadManagerPageState();
}

class _DownloadManagerPageState extends State<DownloadManagerPage> {
  late Future<List<DownloadedMaterial>> _future = DownloadService.list();
  String _selectedSubject = 'ALL';

  void _reload() => setState(() => _future = DownloadService.list());

  Future<void> _openOfflineReader(DownloadedMaterial item) async {
    final file = File(item.localPath);
    final exists = await file.exists();
    if (!mounted) return;
    await showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(item.title),
        content: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Wrap(spacing: 6, runSpacing: 6, children: [
                Chip(label: Text(item.subjectCode)),
                Chip(label: Text(item.category)),
                Chip(label: Text(item.unitLabel)),
              ]),
              const SizedBox(height: 8),
              Text('Filename: ${item.fileName}', style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 13)),
              Text('Saved offline (${(item.sizeBytes / 1024).toStringAsFixed(1)} KB)', style: const TextStyle(fontSize: 12, color: Color(0xFF64748B))),
              const Divider(height: 18),
              Text(item.summary.isEmpty ? 'Available offline for study.' : item.summary),
              if (!exists)
                const Padding(
                  padding: EdgeInsets.only(top: 8),
                  child: Text('Local file not found on device; re-download from Materials.', style: TextStyle(color: Colors.red, fontSize: 12)),
                ),
            ],
          ),
        ),
        actions: [
          if (exists)
            TextButton.icon(
              icon: const Icon(Icons.picture_as_pdf_outlined),
              label: const Text('Open PDF'),
              onPressed: () async {
                final bytes = await file.readAsBytes();
                await Printing.layoutPdf(onLayout: (_) async => bytes, name: item.fileName);
              },
            ),
          FilledButton(onPressed: () => Navigator.pop(ctx), child: const Text('Close')),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Download Manager')),
      body: Async<List<DownloadedMaterial>>(
        future: _future,
        builder: (items) {
          if (items.isEmpty) {
            return const EmptyNote('No offline downloads yet.\nOpen Academic Hub → Materials to download notes or question papers.');
          }
          final subjects = ['ALL', ...{for (final i in items) i.subjectCode}];
          final filtered = _selectedSubject == 'ALL' ? items : items.where((i) => i.subjectCode == _selectedSubject).toList();
          final totalKb = items.fold<int>(0, (s, e) => s + e.sizeBytes) / 1024.0;

          return ListView(
            padding: const EdgeInsets.all(16),
            children: [
              GradientHeroCard(
                gradient: BrandColors.studentGradient,
                title: '${items.length} Offline Files Ready',
                subtitle: 'Organized by subject • ${totalKb.toStringAsFixed(1)} KB stored locally',
              ),
              const SizedBox(height: 12),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    for (final sub in subjects)
                      Padding(
                        padding: const EdgeInsets.only(right: 8),
                        child: ChoiceChip(
                          label: Text(sub == 'ALL' ? 'All Subjects' : sub),
                          selected: _selectedSubject == sub,
                          onSelected: (_) => setState(() => _selectedSubject = sub),
                        ),
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 10),
              for (final item in filtered)
                Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: CircleAvatar(
                      backgroundColor: const Color(0xFFE0F2FE),
                      child: Icon(
                        item.category.toLowerCase().contains('question') ? Icons.quiz_outlined : Icons.picture_as_pdf,
                        color: BrandColors.royalBlue,
                      ),
                    ),
                    title: Text(item.title, style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text(
                      '${item.subjectCode} • ${item.category} • ${item.unitLabel} • ${(item.sizeBytes / 1024).toStringAsFixed(1)} KB',
                    ),
                    trailing: Wrap(
                      spacing: 2,
                      children: [
                        IconButton(
                          tooltip: 'Open offline file',
                          icon: const Icon(Icons.visibility_outlined, color: BrandColors.royalBlue),
                          onPressed: () => _openOfflineReader(item),
                        ),
                        IconButton(
                          tooltip: 'Remove download',
                          icon: const Icon(Icons.delete_outline, color: Colors.red),
                          onPressed: () async {
                            await DownloadService.deleteItem(item.id);
                            if (context.mounted) snack(context, 'Removed ${item.title}');
                            _reload();
                          },
                        ),
                      ],
                    ),
                    onTap: () => _openOfflineReader(item),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }
}
