import 'package:flutter/material.dart';
import 'package:printing/printing.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';
import '../../providers/app_providers.dart';

class DigitalIdScreen extends StatefulWidget {
  const DigitalIdScreen({super.key});

  @override
  State<DigitalIdScreen> createState() => _DigitalIdScreenState();
}

class _DigitalIdScreenState extends State<DigitalIdScreen> {
  final _verifyCtrl = TextEditingController();
  String? _verifyMessage;

  @override
  void dispose() {
    _verifyCtrl.dispose();
    super.dispose();
  }

  Future<void> _printIdCard() async {
    final id = context.read<AppProviders>().activeDigitalId;
    final doc = pw.Document();
    doc.addPage(
      pw.Page(
        build: (ctx) => pw.Container(
          padding: const pw.EdgeInsets.all(24),
          decoration: pw.BoxDecoration(border: pw.Border.all()),
          child: pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Text('CHATBYET SMART COLLEGE - DIGITAL ID', style: pw.TextStyle(fontSize: 16, fontWeight: pw.FontWeight.bold)),
              pw.SizedBox(height: 12),
              pw.Text('Name: ${id.studentName}'),
              pw.Text('Register No: ${id.registerNumber}'),
              pw.Text('Department: ${id.department}'),
              pw.Text('Year & Section: ${id.yearLabel} - Sec ${id.sectionName}'),
              pw.SizedBox(height: 12),
              pw.Text('Verification Token: ${id.qrToken}'),
            ],
          ),
        ),
      ),
    );
    await Printing.layoutPdf(onLayout: (_) async => doc.save());
  }

  @override
  Widget build(BuildContext context) {
    final id = context.watch<AppProviders>().activeDigitalId;

    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      const CircleAvatar(radius: 28, child: Icon(Icons.person, size: 30)),
                      const SizedBox(width: 14),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(id.studentName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                            Text('${id.registerNumber} · ${id.department}'),
                            Text('${id.yearLabel} · Section ${id.sectionName} · Blood ${id.bloodGroup}'),
                          ],
                        ),
                      ),
                      QrImageView(data: id.qrToken, size: 110, backgroundColor: Colors.white),
                    ],
                  ),
                  const SizedBox(height: 14),
                  SelectableText('QR Token: ${id.qrToken}', style: const TextStyle(fontSize: 12)),
                  const SizedBox(height: 12),
                  FilledButton.icon(
                    onPressed: _printIdCard,
                    icon: const Icon(Icons.print_outlined),
                    label: const Text('Print / Export Digital ID PDF'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Verify Digital ID QR Token', style: TextStyle(fontWeight: FontWeight.w700)),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _verifyCtrl,
                          decoration: const InputDecoration(hintText: 'Paste QR token to verify'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      FilledButton(
                        onPressed: () {
                          final ok = _verifyCtrl.text.trim() == id.qrToken;
                          setState(() {
                            _verifyMessage = ok
                                ? 'Verified active student: ${id.studentName} (${id.registerNumber})'
                                : 'Token mismatch or unrecognized ID.';
                          });
                        },
                        child: const Text('Verify'),
                      ),
                    ],
                  ),
                  if (_verifyMessage != null) ...[
                    const SizedBox(height: 8),
                    Text(_verifyMessage!, style: const TextStyle(fontWeight: FontWeight.w600)),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
