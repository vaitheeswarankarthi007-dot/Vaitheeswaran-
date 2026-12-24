import 'dart:convert';
import 'dart:io';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

class DownloadedMaterial {
  final String id;
  final String title;
  final String subjectCode;
  final String subjectName;
  final String category;
  final String unitLabel;
  final String fileType;
  final String fileName;
  final String localPath;
  final int sizeBytes;
  final String summary;
  final String downloadedAt;

  const DownloadedMaterial({
    required this.id,
    required this.title,
    required this.subjectCode,
    required this.subjectName,
    required this.category,
    required this.unitLabel,
    required this.fileType,
    required this.fileName,
    required this.localPath,
    required this.sizeBytes,
    required this.summary,
    required this.downloadedAt,
  });

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'subjectCode': subjectCode,
        'subjectName': subjectName,
        'category': category,
        'unitLabel': unitLabel,
        'fileType': fileType,
        'fileName': fileName,
        'localPath': localPath,
        'sizeBytes': sizeBytes,
        'summary': summary,
        'downloadedAt': downloadedAt,
      };

  factory DownloadedMaterial.fromJson(Map<String, dynamic> m) => DownloadedMaterial(
        id: '${m['id'] ?? ''}',
        title: '${m['title'] ?? ''}',
        subjectCode: '${m['subjectCode'] ?? 'GEN'}',
        subjectName: '${m['subjectName'] ?? ''}',
        category: '${m['category'] ?? 'Material'}',
        unitLabel: '${m['unitLabel'] ?? 'General'}',
        fileType: '${m['fileType'] ?? 'PDF'}',
        fileName: '${m['fileName'] ?? 'document.pdf'}',
        localPath: '${m['localPath'] ?? ''}',
        sizeBytes: (m['sizeBytes'] as num?)?.toInt() ?? 0,
        summary: '${m['summary'] ?? ''}',
        downloadedAt: '${m['downloadedAt'] ?? ''}',
      );
}

class DownloadService {
  DownloadService._();

  static Future<Directory> _baseDir() async {
    final docs = await getApplicationDocumentsDirectory();
    final dir = Directory(p.join(docs.path, 'smart_byte_downloads'));
    if (!await dir.exists()) {
      await dir.create(recursive: true);
    }
    return dir;
  }

  static Future<File> _manifestFile() async {
    final dir = await _baseDir();
    return File(p.join(dir.path, 'manifest.json'));
  }

  static Future<List<DownloadedMaterial>> list() async {
    try {
      final f = await _manifestFile();
      if (!await f.exists()) return [];
      final raw = await f.readAsString();
      if (raw.trim().isEmpty) return [];
      final decoded = jsonDecode(raw);
      if (decoded is! List) return [];
      return decoded
          .whereType<Map>()
          .map((e) => DownloadedMaterial.fromJson(Map<String, dynamic>.from(e)))
          .toList()
        ..sort((a, b) => b.downloadedAt.compareTo(a.downloadedAt));
    } catch (_) {
      return [];
    }
  }

  static Future<void> _saveList(List<DownloadedMaterial> items) async {
    final f = await _manifestFile();
    await f.writeAsString(jsonEncode(items.map((e) => e.toJson()).toList()));
  }

  static Future<DownloadedMaterial> downloadMaterial(
    Map<String, Object?> item, {
    void Function(double progress)? onProgress,
  }) async {
    onProgress?.call(0.15);
    await Future<void>.delayed(const Duration(milliseconds: 120));

    final code = '${item['code'] ?? item['subjectCode'] ?? 'GEN'}'.trim().toUpperCase();
    final subjectName = '${item['subject_name'] ?? item['subjectName'] ?? code}'.trim();
    final title = '${item['title'] ?? 'Study Resource'}'.trim();
    final category = '${item['category'] ?? 'Material'}'.trim();
    final unitLabel = '${item['unit_label'] ?? item['unitLabel'] ?? 'General'}'.trim();
    final fileType = '${item['file_type'] ?? item['fileType'] ?? 'PDF'}'.trim();
    final origFileName = '${item['file_name'] ?? item['fileName'] ?? 'resource.pdf'}'.trim();
    final summary = '${item['summary'] ?? 'Offline campus resource prepared via Smart Byte.'}'.trim();

    onProgress?.call(0.45);
    final doc = pw.Document();
    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4,
        build: (_) => [
          pw.Text('SMART BYTE · OFFLINE ACADEMIC RESOURCE',
              style: pw.TextStyle(fontSize: 11, fontWeight: pw.FontWeight.bold, color: PdfColors.indigo)),
          pw.SizedBox(height: 8),
          pw.Text(title, style: pw.TextStyle(fontSize: 18, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 6),
          pw.Text('Subject: $code — $subjectName'),
          pw.Text('Category: $category  •  Unit: $unitLabel  •  Format: $fileType'),
          pw.Text('Original Filename: $origFileName'),
          pw.Divider(),
          pw.SizedBox(height: 8),
          pw.Text(summary.isNotEmpty ? summary : 'No additional notes provided by faculty.'),
        ],
      ),
    );
    final bytes = await doc.save();

    onProgress?.call(0.75);
    await Future<void>.delayed(const Duration(milliseconds: 120));

    final dir = await _baseDir();
    final safeCode = code.replaceAll(RegExp(r'[^A-Za-z0-9_-]'), '_');
    final safeName = origFileName.replaceAll(RegExp(r'[^A-Za-z0-9._-]'), '_');
    final id = '${safeCode}_${DateTime.now().millisecondsSinceEpoch}';
    final outFile = File(p.join(dir.path, '${id}_$safeName.pdf'));
    await outFile.writeAsBytes(bytes, flush: true);

    final record = DownloadedMaterial(
      id: id,
      title: title,
      subjectCode: code,
      subjectName: subjectName,
      category: category,
      unitLabel: unitLabel,
      fileType: fileType,
      fileName: origFileName,
      localPath: outFile.path,
      sizeBytes: bytes.length,
      summary: summary,
      downloadedAt: DateTime.now().toIso8601String(),
    );

    final current = await list();
    final updated = [
      record,
      ...current.where((e) => !(e.subjectCode == record.subjectCode && e.title == record.title)),
    ];
    await _saveList(updated);
    onProgress?.call(1.0);
    return record;
  }

  static Future<void> deleteItem(String id) async {
    final current = await list();
    for (final item in current.where((e) => e.id == id)) {
      if (item.localPath.isNotEmpty) {
        final f = File(item.localPath);
        if (await f.exists()) {
          await f.delete();
        }
      }
    }
    await _saveList(current.where((e) => e.id != id).toList());
  }
}
