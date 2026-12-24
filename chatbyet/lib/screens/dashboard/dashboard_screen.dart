import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../config/app_router.dart';
import '../../providers/app_providers.dart';

class DashboardScreen extends StatelessWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final app = context.watch<AppProviders>();

    final cards = [
      (
        'Hostel / Day Scholar',
        '${app.hostelRecords.length} student records · ${app.hostelLeaves.where((l) => l.status == 'pending').length} pending leaves',
        Icons.apartment_outlined,
        ChatbyetRoute.hostel,
      ),
      (
        'Digital ID Card',
        '${app.activeDigitalId.registerNumber} · QR ready & print export',
        Icons.badge_outlined,
        ChatbyetRoute.digitalId,
      ),
      (
        'Alumni Meet',
        '${app.alumniEvents.length} events · ${app.alumniDirectory.length} verified alumni',
        Icons.groups_outlined,
        ChatbyetRoute.alumni,
      ),
      (
        'Smart Timetable',
        '${app.timetableSlots.length} Mon–Sat slots scheduled',
        Icons.calendar_view_week_outlined,
        ChatbyetRoute.timetable,
      ),
    ];

    return SingleChildScrollView(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Welcome, ${app.userName}',
            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800),
          ),
          Text(
            'Active Role: ${app.role.label} · Android, Windows & iOS Unified Workspace',
            style: Theme.of(context).textTheme.bodyMedium,
          ),
          const SizedBox(height: 16),
          LayoutBuilder(
            builder: (context, constraints) {
              final cols = constraints.maxWidth > 760 ? 2 : 1;
              return GridView.count(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisCount: cols,
                crossAxisSpacing: 14,
                mainAxisSpacing: 14,
                childAspectRatio: cols == 2 ? 2.4 : 2.6,
                children: cards.map((card) {
                  return InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: () => app.navigate(card.$4),
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Row(
                          children: [
                            CircleAvatar(
                              radius: 24,
                              backgroundColor: const Color(0xFF2563EB).withValues(alpha: 0.12),
                              child: Icon(card.$3, color: const Color(0xFF2563EB)),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(card.$1, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                                  const SizedBox(height: 4),
                                  Text(card.$2, style: Theme.of(context).textTheme.bodySmall),
                                ],
                              ),
                            ),
                            const Icon(Icons.arrow_forward_ios, size: 16),
                          ],
                        ),
                      ),
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ],
      ),
    );
  }
}
