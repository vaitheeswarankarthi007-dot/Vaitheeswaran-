import 'dart:convert';
import 'dart:typed_data';
import 'package:archive/archive.dart';
import 'package:excel/excel.dart';

enum ImportDuplicateMode { insertOnly, updateExisting, skipDuplicates }

enum ImportRowStatus { isNew, duplicate, error }

class ImportRowPreview {
  final int rowNumber;
  final String registerNumber;
  final String name;
  final int semester;
  final String academicYear;
  final String mobile;
  final ImportRowStatus status;
  final List<String> errors;
  final int? existingStudentId;

  const ImportRowPreview({
    required this.rowNumber,
    required this.registerNumber,
    required this.name,
    required this.semester,
    required this.academicYear,
    required this.mobile,
    required this.status,
    required this.errors,
    this.existingStudentId,
  });
}

class ImportPreview {
  final List<ImportRowPreview> rows;
  int get totalRows => rows.length;
  int get validNewCount => rows.where((r) => r.status == ImportRowStatus.isNew).length;
  int get duplicateCount => rows.where((r) => r.status == ImportRowStatus.duplicate).length;
  int get errorCount => rows.where((r) => r.status == ImportRowStatus.error).length;

  const ImportPreview(this.rows);
}

class ImportCommitResult {
  final int inserted;
  final int updated;
  final int skipped;
  final List<List<String>> errorReportRows;

  const ImportCommitResult({
    required this.inserted,
    required this.updated,
    required this.skipped,
    required this.errorReportRows,
  });
}

class ImportParser {
  static List<Map<String, String>> parseBytes(Uint8List bytes, String fileName) {
    final lower = fileName.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      return _parseExcel(bytes);
    }
    if (lower.endsWith('.docx')) {
      return _parseTemplatedDocx(bytes);
    }
    return _parseCsv(utf8.decode(bytes, allowMalformed: true));
  }

  static List<Map<String, String>> _parseExcel(Uint8List bytes) {
    final excel = Excel.decodeBytes(bytes);
    if (excel.tables.isEmpty) return [];
    final sheet = excel.tables.values.first;
    if (sheet.rows.length < 2) return [];
    final headers = sheet.rows.first
        .map((c) => (c?.value?.toString() ?? '').trim().toLowerCase().replaceAll(' ', '_'))
        .toList();
    final out = <Map<String, String>>[];
    for (var i = 1; i < sheet.rows.length; i++) {
      final row = sheet.rows[i];
      final map = <String, String>{};
      for (var c = 0; c < headers.length && c < row.length; c++) {
        map[headers[c]] = (row[c]?.value?.toString() ?? '').trim();
      }
      if (map.values.any((v) => v.isNotEmpty)) out.add(map);
    }
    return out;
  }

  static List<Map<String, String>> _parseTemplatedDocx(Uint8List bytes) {
    final archive = ZipDecoder().decodeBytes(bytes);
    final docXml = archive.findFile('word/document.xml');
    if (docXml == null) return [];
    final xml = utf8.decode(docXml.content as List<int>, allowMalformed: true);
    final rowMatches = RegExp(r'<w:tr[^>]*>(.*?)</w:tr>', dotAll: true).allMatches(xml).toList();
    if (rowMatches.length < 2) return [];

    List<String> extractCells(String rowXml) {
      final cellMatches = RegExp(r'<w:tc[^>]*>(.*?)</w:tc>', dotAll: true).allMatches(rowXml);
      return cellMatches.map((cm) {
        final textMatches = RegExp(r'<w:t[^>]*>(.*?)</w:t>', dotAll: true).allMatches(cm.group(1)!);
        return textMatches.map((tm) => tm.group(1) ?? '').join().trim();
      }).toList();
    }

    final headers = extractCells(rowMatches.first.group(1)!)
        .map((h) => h.toLowerCase().replaceAll(' ', '_'))
        .toList();
    final out = <Map<String, String>>[];
    for (var i = 1; i < rowMatches.length; i++) {
      final cells = extractCells(rowMatches[i].group(1)!);
      final map = <String, String>{};
      for (var c = 0; c < headers.length && c < cells.length; c++) {
        map[headers[c]] = cells[c];
      }
      if (map.values.any((v) => v.isNotEmpty)) out.add(map);
    }
    return out;
  }

  static List<Map<String, String>> _parseCsv(String csv) {
    final lines = const LineSplitter().convert(csv).where((l) => l.trim().isNotEmpty).toList();
    if (lines.length < 2) return [];
    final headers = _splitCsvLine(lines.first).map((h) => h.trim().toLowerCase().replaceAll(' ', '_')).toList();
    final out = <Map<String, String>>[];
    for (var i = 1; i < lines.length; i++) {
      final cells = _splitCsvLine(lines[i]);
      final map = <String, String>{};
      for (var c = 0; c < headers.length && c < cells.length; c++) {
        map[headers[c]] = cells[c].trim();
      }
      out.add(map);
    }
    return out;
  }

  static List<String> _splitCsvLine(String line) {
    final out = <String>[];
    final buf = StringBuffer();
    var inQuotes = false;
    for (var i = 0; i < line.length; i++) {
      final ch = line[i];
      if (ch == '"') {
        if (inQuotes && i + 1 < line.length && line[i + 1] == '"') {
          buf.write('"');
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch == ',' && !inQuotes) {
        out.add(buf.toString());
        buf.clear();
      } else {
        buf.write(ch);
      }
    }
    out.add(buf.toString());
    return out;
  }
}
