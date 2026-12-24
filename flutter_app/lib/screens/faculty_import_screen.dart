import 'dart:io';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import '../data/export_service.dart';
import '../data/repository.dart';
import 'widgets.dart';

class FacultyImportScreen extends StatefulWidget {
  const FacultyImportScreen({super.key, required this.session});
  final Session session;

  @override
  State<FacultyImportScreen> createState() => _FacultyImportScreenState();
}

class _FacultyImportScreenState extends State<FacultyImportScreen> {
  List<Map<String, String>> rawRows = [];
  ImportPreview? preview;
  ImportDuplicateMode mode = ImportDuplicateMode.skipDuplicates;
  bool confirmed = false;
  ImportCommitResult? result;
  String fileLabel = 'No file chosen';

  Future<void> _pickFile() async {
    final res = await FilePicker.platform.pickFiles(
      type: FileType.custom,
      allowedExtensions: ['xlsx', 'csv', 'docx'],
      withData: true,
    );
    if (res == null || res.files.single.bytes == null) return;
    final parsed = ImportParser.parseBytes(res.files.single.bytes!, res.files.single.name);
    await _runPreview(parsed, res.files.single.name);
  }

  Future<void> _saveBlankTemplate() async {
    const headers = [
      ['register_number', 'name', 'semester', 'academic_year', 'mobile']
    ];
    final dir = await getApplicationDocumentsDirectory();
    final f = File('${dir.path}${Platform.pathSeparator}smart_byte_import_template.csv');
    await f.writeAsString(ExportService.toCsv(headers));
    if (mounted) snack(context, 'Blank CSV template saved: ${f.path}');
  }

  Future<void> _runPreview(List<Map<String, String>> rows, String label) async {
    try {
      final p = await Repo.i.previewStudentImport(widget.session, rows, departmentId: widget.session.departmentId);
      if (!mounted) return;
      setState(() {
        rawRows = rows;
        preview = p;
        fileLabel = label;
        confirmed = false;
        result = null;
      });
    } on AccessDenied catch (e) {
      if (mounted) snack(context, e.toString());
    }
  }

  Future<void> _commit() async {
    if (!confirmed || preview == null) return;
    try {
      final r = await Repo.i.commitStudentImport(
        widget.session,
        rawRows: rawRows,
        mode: mode,
        confirmed: confirmed,
        departmentId: widget.session.departmentId,
      );
      if (!mounted) return;
      setState(() => result = r);
      snack(context, 'Imported: +${r.inserted} inserted, ~${r.updated} updated, -${r.skipped} skipped');
    } catch (e) {
      if (mounted) snack(context, '$e');
    }
  }

  Future<void> _saveErrorCsv() async {
    if (result == null || result!.errorReportRows.isEmpty) return;
    final dir = await getApplicationDocumentsDirectory();
    final f = File('${dir.path}${Platform.pathSeparator}import_errors_${ymd(DateTime.now())}.csv');
    await f.writeAsString(ExportService.toCsv(result!.errorReportRows));
    if (mounted) snack(context, 'Error report saved: ${f.path}');
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Bulk Student Import')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          Wrap(spacing: 10, runSpacing: 10, children: [
            FilledButton.icon(
              icon: const Icon(Icons.upload_file),
              label: const Text('Pick Excel / CSV / Templated DOCX'),
              onPressed: _pickFile,
            ),
            OutlinedButton.icon(
              icon: const Icon(Icons.file_download_outlined),
              onPressed: _saveBlankTemplate,
              label: const Text('Save Blank CSV Template'),
            ),
          ]),
          const SizedBox(height: 8),
          Text('Selected: $fileLabel'),
          if (preview != null) ...[
            const SizedBox(height: 12),
            Wrap(spacing: 10, runSpacing: 10, children: [
              StatTile('Total', '${preview!.totalRows}'),
              StatTile('New', '${preview!.validNewCount}', color: Colors.green),
              StatTile('Duplicates', '${preview!.duplicateCount}', color: Colors.orange),
              StatTile('Errors', '${preview!.errorCount}', color: Colors.red),
            ]),
            const SizedBox(height: 12),
            DropdownButtonFormField<ImportDuplicateMode>(
              initialValue: mode,
              decoration: const InputDecoration(labelText: 'Duplicate handling policy (never overwrite silently)'),
              items: const [
                DropdownMenuItem(value: ImportDuplicateMode.insertOnly, child: Text('Insert new rows only')),
                DropdownMenuItem(value: ImportDuplicateMode.updateExisting, child: Text('Update matching Register No + College')),
                DropdownMenuItem(value: ImportDuplicateMode.skipDuplicates, child: Text('Skip duplicate rows')),
              ],
              onChanged: (v) => setState(() => mode = v ?? ImportDuplicateMode.skipDuplicates),
            ),
            const SizedBox(height: 8),
            CheckboxListTile(
              value: confirmed,
              onChanged: (v) => setState(() => confirmed = v ?? false),
              title: const Text('I have reviewed the preview and confirm this import'),
            ),
            FilledButton.icon(
              icon: const Icon(Icons.check_circle_outline),
              label: const Text('Commit Import'),
              onPressed: confirmed ? _commit : null,
            ),
            const SizedBox(height: 12),
            SectionCard(
              title: 'Validation Preview',
              child: Column(children: [
                for (final r in preview!.rows)
                  ListTile(
                    dense: true,
                    contentPadding: EdgeInsets.zero,
                    title: Text('Row ${r.rowNumber}: ${r.registerNumber} — ${r.name}'),
                    subtitle: Text(r.errors.isEmpty ? r.status.name : r.errors.join(', ')),
                    trailing: Icon(
                      r.status == ImportRowStatus.isNew
                          ? Icons.add_circle_outline
                          : (r.status == ImportRowStatus.duplicate ? Icons.copy : Icons.error_outline),
                      color: r.status == ImportRowStatus.error ? Colors.red : null,
                    ),
                  ),
              ]),
            ),
          ],
          if (result != null && result!.errorReportRows.isNotEmpty)
            OutlinedButton.icon(
              icon: const Icon(Icons.download),
              label: const Text('Save Error Report CSV'),
              onPressed: _saveErrorCsv,
            ),
        ]),
      );
}
