import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../models/chatbyet_models.dart';
import '../../providers/app_providers.dart';

class HostelScreen extends StatefulWidget {
  const HostelScreen({super.key});

  @override
  State<HostelScreen> createState() => _HostelScreenState();
}

class _HostelScreenState extends State<HostelScreen> {
  String _category = 'Hostel';
  String _filter = 'All';
  final _nameCtrl = TextEditingController();
  final _regCtrl = TextEditingController();
  final _hostelCtrl = TextEditingController(text: 'Kaveri Hostel');
  final _blockCtrl = TextEditingController(text: 'Block A');
  final _roomCtrl = TextEditingController(text: '204');
  final _busCtrl = TextEditingController(text: 'Route 11 · Tambaram');
  final _stopCtrl = TextEditingController(text: 'Chromepet Gate');

  @override
  void dispose() {
    _nameCtrl.dispose();
    _regCtrl.dispose();
    _hostelCtrl.dispose();
    _blockCtrl.dispose();
    _roomCtrl.dispose();
    _busCtrl.dispose();
    _stopCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppProviders>();
    final rows = app.hostelRecords.where((r) => _filter == 'All' || r.category == _filter).toList();

    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Card(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('Student Category Allocation', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 12),
                  SegmentedButton<String>(
                    segments: const [
                      ButtonSegment(value: 'Hostel', label: Text('Hostel Resident')),
                      ButtonSegment(value: 'Day Scholar', label: Text('Day Scholar')),
                    ],
                    selected: {_category},
                    onSelectionChanged: (s) => setState(() => _category = s.first),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(child: TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Student Name'))),
                      const SizedBox(width: 12),
                      Expanded(child: TextField(controller: _regCtrl, decoration: const InputDecoration(labelText: 'Register Number'))),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (_category == 'Hostel')
                    Row(
                      children: [
                        Expanded(child: TextField(controller: _hostelCtrl, decoration: const InputDecoration(labelText: 'Hostel Name'))),
                        const SizedBox(width: 12),
                        Expanded(child: TextField(controller: _blockCtrl, decoration: const InputDecoration(labelText: 'Block'))),
                        const SizedBox(width: 12),
                        Expanded(child: TextField(controller: _roomCtrl, decoration: const InputDecoration(labelText: 'Room No'))),
                      ],
                    )
                  else
                    Row(
                      children: [
                        Expanded(child: TextField(controller: _busCtrl, decoration: const InputDecoration(labelText: 'Bus Route'))),
                        const SizedBox(width: 12),
                        Expanded(child: TextField(controller: _stopCtrl, decoration: const InputDecoration(labelText: 'Boarding Point'))),
                      ],
                    ),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: () {
                      if (_nameCtrl.text.trim().isEmpty || _regCtrl.text.trim().isEmpty) return;
                      app.saveHostelRecord(HostelRecord(
                        studentName: _nameCtrl.text.trim(),
                        registerNumber: _regCtrl.text.trim().toUpperCase(),
                        department: 'Computer Science',
                        category: _category,
                        hostelName: _category == 'Hostel' ? _hostelCtrl.text.trim() : '',
                        blockName: _category == 'Hostel' ? _blockCtrl.text.trim() : '',
                        roomNumber: _category == 'Hostel' ? _roomCtrl.text.trim() : '',
                        busRoute: _category == 'Day Scholar' ? _busCtrl.text.trim() : '',
                        boardingStop: _category == 'Day Scholar' ? _stopCtrl.text.trim() : '',
                      ));
                      _nameCtrl.clear();
                      _regCtrl.clear();
                    },
                    child: const Text('Save Category Record'),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              const Text('Student Directory', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
              const Spacer(),
              DropdownButton<String>(
                value: _filter,
                items: const [
                  DropdownMenuItem(value: 'All', child: Text('All Categories')),
                  DropdownMenuItem(value: 'Hostel', child: Text('Hostel')),
                  DropdownMenuItem(value: 'Day Scholar', child: Text('Day Scholar')),
                ],
                onChanged: (v) => setState(() => _filter = v ?? 'All'),
              ),
            ],
          ),
          const SizedBox(height: 8),
          ...rows.map((r) => Card(
                child: ListTile(
                  title: Text('${r.studentName} (${r.registerNumber})'),
                  subtitle: Text(r.category == 'Hostel'
                      ? '${r.hostelName} · ${r.blockName} · Room ${r.roomNumber}'
                      : '${r.busRoute} · Stop: ${r.boardingStop}'),
                  trailing: Text(r.category, style: const TextStyle(fontWeight: FontWeight.w700)),
                ),
              )),
          const SizedBox(height: 16),
          const Text('Hostel Leave Requests', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          ...app.hostelLeaves.map((leave) => Card(
                child: ListTile(
                  title: Text('${leave.studentName} · ${leave.leaveType}'),
                  subtitle: Text('${leave.fromDate} to ${leave.toDate} · ${leave.reason}'),
                  trailing: app.role.isLeader && leave.status == 'pending'
                      ? Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            TextButton(
                              onPressed: () => app.reviewLeave(leave.id, 'approved'),
                              child: const Text('Approve'),
                            ),
                            TextButton(
                              onPressed: () => app.reviewLeave(leave.id, 'rejected'),
                              child: const Text('Reject'),
                            ),
                          ],
                        )
                      : Text(leave.status.toUpperCase()),
                ),
              )),
        ],
      ),
    );
  }
}
