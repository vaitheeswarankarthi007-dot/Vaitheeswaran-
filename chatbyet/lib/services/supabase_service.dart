import 'package:supabase_flutter/supabase_flutter.dart';
import '../config/app_config.dart';
import '../models/chatbyet_models.dart';

class SupabaseService {
  SupabaseClient? get client =>
      AppConfig.isSupabaseConfigured ? Supabase.instance.client : null;

  Future<void> signInWithEmail(String email, String password) async {
    final c = client;
    if (c == null) return;
    await c.auth.signInWithPassword(email: email, password: password);
  }

  Future<void> signUpAlumni({
    required String email,
    required String password,
    required String fullName,
    required int graduationYear,
    required String department,
  }) async {
    final c = client;
    if (c == null) return;
    final res = await c.auth.signUp(
      email: email,
      password: password,
      data: {'full_name': fullName, 'role': 'alumni'},
    );
    if (res.user != null) {
      await c.from('alumni_profiles').upsert({
        'user_id': res.user!.id,
        'full_name': fullName,
        'email': email,
        'graduation_year': graduationYear,
        'department': department,
      });
    }
  }

  Future<void> upsertHostelAllocation(HostelRecord record) async {
    final c = client;
    if (c == null) return;
    await c.from('hostel_allocations').upsert({
      'student_name': record.studentName,
      'register_number': record.registerNumber,
      'department': record.department,
      'category': record.category,
      'hostel_name': record.hostelName,
      'block_name': record.blockName,
      'room_number': record.roomNumber,
      'bus_route': record.busRoute,
      'boarding_stop': record.boardingStop,
    }, onConflict: 'register_number');
  }

  Future<void> upsertDigitalId(DigitalIdRecord card) async {
    final c = client;
    if (c == null) return;
    await c.from('digital_id_cards').upsert({
      'student_name': card.studentName,
      'register_number': card.registerNumber,
      'department': card.department,
      'year_label': card.yearLabel,
      'section_name': card.sectionName,
      'blood_group': card.bloodGroup,
      'qr_token': card.qrToken,
    }, onConflict: 'register_number');
  }

  Future<void> upsertTimetableSlot(TimetableSlotItem slot, String updatedBy) async {
    final c = client;
    if (c == null) return;
    await c.from('smart_timetable_slots').upsert({
      'department': 'Computer Science',
      'semester': 5,
      'section_name': 'A',
      'day_of_week': slot.dayOfWeek,
      'period_number': slot.periodNumber,
      'time_slot': slot.timeSlot,
      'subject_code': slot.subjectCode,
      'subject_name': slot.subjectName,
      'faculty_name': slot.facultyName,
      'room_name': slot.roomName,
      'room_type': slot.roomType,
      'updated_by': updatedBy,
    });
  }
}
