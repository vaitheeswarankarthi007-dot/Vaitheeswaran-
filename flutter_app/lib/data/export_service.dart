import 'dart:convert';
import 'dart:typed_data';
import 'package:archive/archive.dart';
import 'package:excel/excel.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

class ReportTemplateMeta {
  final String key;
  final String title;
  final List<String> fields;

  const ReportTemplateMeta(this.key, this.title, this.fields);
}

const List<ReportTemplateMeta> kReportTemplates = <ReportTemplateMeta>[
  ReportTemplateMeta('students', 'Student Information', ['Register No', 'Name', 'Department', 'Semester', 'Academic Year', 'Mobile']),
  ReportTemplateMeta('attendance_daily', 'Daily Attendance', ['Register No', 'Name', 'Department', 'Date', 'Status']),
  ReportTemplateMeta('attendance_pct', 'Attendance Percentage', ['Register No', 'Name', 'Working Days', 'Present', 'Absent', 'Leave', 'OD', 'Half-Day', 'Percentage']),
  ReportTemplateMeta('fees', 'Fees Details', ['Register No', 'Name', 'Total', 'Paid', 'Pending', 'Due Date']),
  ReportTemplateMeta('arrears', 'Arrear Details', ['Register No', 'Name', 'Subject Code', 'Subject', 'Semester', 'Status']),
  ReportTemplateMeta('marks', 'Internal Marks', ['Register No', 'Name', 'Subject', 'Assessment', 'Marks', 'Max']),
  ReportTemplateMeta('semester_results', 'Semester Results', ['Register No', 'Name', 'Subject Code', 'Subject', 'Marks', 'Max', 'Result']),
  ReportTemplateMeta('exam_timetable', 'Exam Timetable', ['Department', 'Semester', 'Exam Type', 'Date', 'Session', 'Subject']),
  ReportTemplateMeta('student_list', 'Student List', ['Register No', 'Name', 'Department', 'Semester', 'Account']),
  ReportTemplateMeta('staff_details', 'Staff Details', ['Staff ID', 'Name', 'Department', 'Mobile', 'Advisor', 'Account']),
  ReportTemplateMeta('department_details', 'Department Details', ['Code', 'Name', 'HOD', 'Faculty Count', 'Student Count']),
  ReportTemplateMeta('custom_report', 'Custom Report', ['Register No', 'Name', 'Department', 'Semester', 'Attendance %', 'Pending Fees', 'Pending Arrears']),
];

class ExportService {
  static String toCsv(List<List<String>> rows) =>
      rows.map((r) => r.map((c) => '"${c.replaceAll('"', '""')}"').join(',')).join('\n');

  static Uint8List toXlsx(String title, List<List<String>> rows) {
    final excel = Excel.createExcel();
    final sheet = excel[title.length > 31 ? title.substring(0, 31) : title];
    for (final row in rows) {
      sheet.appendRow(row.map((c) => TextCellValue(c)).toList());
    }
    excel.delete('Sheet1');
    return Uint8List.fromList(excel.encode() ?? <int>[]);
  }

  static Future<Uint8List> toPdf(String title, List<List<String>> rows) async {
    final doc = pw.Document();
    final headers = rows.isNotEmpty ? rows.first : <String>[];
    final data = rows.length > 1 ? rows.sublist(1) : <List<String>>[];

    doc.addPage(
      pw.MultiPage(
        pageFormat: PdfPageFormat.a4.landscape,
        build: (_) => [
          pw.Text(title, style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold)),
          pw.SizedBox(height: 8),
          pw.TableHelper.fromTextArray(
            headers: headers,
            data: data,
            headerStyle: pw.TextStyle(fontWeight: pw.FontWeight.bold, fontSize: 9),
            cellStyle: const pw.TextStyle(fontSize: 8),
          ),
        ],
      ),
    );
    return doc.save();
  }

  /// Generates a valid OOXML .docx document containing the report title and table.
  static Uint8List toDocx(String title, List<List<String>> rows) {
    String xmlEsc(String s) => s
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;');

    final trs = StringBuffer();
    for (final row in rows) {
      trs.write('<w:tr>');
      for (final cell in row) {
        trs.write('<w:tc><w:p><w:r><w:t>${xmlEsc(cell)}</w:t></w:r></w:p></w:tc>');
      }
      trs.write('</w:tr>');
    }

    final documentXml = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:rPr><w:b/></w:rPr><w:t>${xmlEsc(title)}</w:t></w:r></w:p>
    <w:tbl>$trs</w:tbl>
    <w:sectPr/>
  </w:body>
</w:document>''';

    const contentTypes = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>''';

    const rels = '''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>''';

    final archive = Archive();
    void addText(String path, String text) {
      final bytes = utf8.encode(text);
      archive.addFile(ArchiveFile(path, bytes.length, bytes));
    }

    addText('[Content_Types].xml', contentTypes);
    addText('_rels/.rels', rels);
    addText('word/document.xml', documentXml);
    return Uint8List.fromList(ZipEncoder().encode(archive) ?? <int>[]);
  }
}
