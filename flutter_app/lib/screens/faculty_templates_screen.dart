import 'dart:io';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:printing/printing.dart';
import '../data/export_service.dart';
import '../data/repository.dart';
import 'widgets.dart';

class TemplatesTab extends StatefulWidget {
  const TemplatesTab({super.key, required this.session});
  final Session session;

  @override
  State<TemplatesTab> createState() => _TemplatesTabState();
}

class _TemplatesTabState extends State<TemplatesTab> {
  String selectedKey = kReportTemplates.first.key;
  int? filterDeptId;
  int? filterSem;
  late List<String> selectedFields = List.of(kReportTemplates.first.fields);
  List<Rec> depts = [];
  List<List<String>> previewRows = [];

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    depts = await Repo.i.departments(widget.session.collegeId);
    if (widget.session.role == 'faculty') filterDeptId = widget.session.departmentId;
    await _loadPreview();
  }

  Future<void> _loadPreview() async {
    try {
      final rows = await Repo.i.report(
        widget.session,
        selectedKey,
        departmentId: filterDeptId,
        semester: filterSem,
        fields: selectedFields,
      );
      if (mounted) setState(() => previewRows = rows);
    } on AccessDenied catch (e) {
      if (mounted) snack(context, e.toString());
    }
  }

  ReportTemplateMeta get currentMeta => kReportTemplates.firstWhere((t) => t.key == selectedKey);

  Future<void> _saveExport(String ext) async {
    if (previewRows.isEmpty) return;
    final dir = await getApplicationDocumentsDirectory();
    final file = File('${dir.path}${Platform.pathSeparator}${selectedKey}_${ymd(DateTime.now())}.$ext');
    if (ext == 'csv') {
      await file.writeAsString(ExportService.toCsv(previewRows));
    } else if (ext == 'xlsx') {
      await file.writeAsBytes(ExportService.toXlsx(currentMeta.title, previewRows));
    } else if (ext == 'docx') {
      await file.writeAsBytes(ExportService.toDocx(currentMeta.title, previewRows));
    } else if (ext == 'pdf') {
      await file.writeAsBytes(await ExportService.toPdf(currentMeta.title, previewRows));
    }
    if (mounted) snack(context, 'Exported: ${file.path}');
  }

  Future<void> _printReport() async {
    if (previewRows.isEmpty) return;
    await Printing.layoutPdf(onLayout: (_) => ExportService.toPdf(currentMeta.title, previewRows));
  }

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(16), children: [
        DropdownButtonFormField<String>(
          initialValue: selectedKey,
          decoration: const InputDecoration(labelText: '1. Choose Report Template (12 Templates)'),
          items: [
            for (final t in kReportTemplates) DropdownMenuItem(value: t.key, child: Text(t.title)),
          ],
          onChanged: (k) {
            if (k == null) return;
            final meta = kReportTemplates.firstWhere((t) => t.key == k);
            setState(() {
              selectedKey = k;
              selectedFields = List.of(meta.fields);
            });
            _loadPreview();
          },
        ),
        const SizedBox(height: 10),
        if (widget.session.role == 'admin')
          DropdownButtonFormField<int?>(
            initialValue: filterDeptId,
            decoration: const InputDecoration(labelText: '2. Filter Department'),
            items: [
              const DropdownMenuItem<int?>(value: null, child: Text('All Departments')),
              for (final d in depts) DropdownMenuItem<int?>(value: d['id'] as int, child: Text('${d['name']}')),
            ],
            onChanged: (v) {
              setState(() => filterDeptId = v);
              _loadPreview();
            },
          ),
        const SizedBox(height: 10),
        SectionCard(
          title: '3. Select Fields',
          child: Wrap(spacing: 6, runSpacing: 6, children: [
            for (final f in currentMeta.fields)
              FilterChip(
                label: Text(f),
                selected: selectedFields.contains(f),
                onSelected: (on) {
                  setState(() {
                    if (on) {
                      selectedFields.add(f);
                    } else if (selectedFields.length > 1) {
                      selectedFields.remove(f);
                    }
                  });
                  _loadPreview();
                },
              ),
          ]),
        ),
        Wrap(spacing: 8, runSpacing: 8, children: [
          FilledButton(onPressed: () => _saveExport('xlsx'), child: const Text('Export .xlsx')),
          FilledButton.tonal(onPressed: () => _saveExport('docx'), child: const Text('Export .docx')),
          FilledButton.tonal(onPressed: () => _saveExport('pdf'), child: const Text('Export .pdf')),
          OutlinedButton(onPressed: () => _saveExport('csv'), child: const Text('Export .csv')),
          OutlinedButton.icon(icon: const Icon(Icons.print), label: const Text('Print'), onPressed: _printReport),
        ]),
        const SizedBox(height: 12),
        if (previewRows.isNotEmpty)
          SectionCard(
            title: '4. Preview (${previewRows.length - 1} rows)',
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: DataTable(
                columns: [for (final h in previewRows.first) DataColumn(label: Text(h))],
                rows: [
                  for (final r in previewRows.skip(1).take(25))
                    DataRow(cells: [for (final c in r) DataCell(Text(c))]),
                ],
              ),
            ),
          ),
      ]);
}
