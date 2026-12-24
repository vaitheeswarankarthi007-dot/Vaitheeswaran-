import 'package:flutter/material.dart';
import '../config/app_router.dart';
import '../models/chatbyet_models.dart';
import '../services/supabase_service.dart';

class AppProviders extends ChangeNotifier {
  final SupabaseService _supabase = SupabaseService();

  bool _isAuthenticated = false;
  UserRole _role = UserRole.student;
  String _userName = 'Priya Raman';
  bool _darkMode = false;
  ChatbyetRoute _route = ChatbyetRoute.dashboard;
  String _searchQuery = '';

  final List<String> notifications = [
    'Timetable Updated: Saturday Period 2 scheduled in AI & Mobile Lab',
    'Alumni Homecoming 2026 registration open for all batches',
  ];

  final List<HostelRecord> hostelRecords = [
    HostelRecord(
      studentName: 'Priya Raman',
      registerNumber: '21CS001',
      department: 'Computer Science',
      category: 'Hostel',
      hostelName: 'Kaveri Hostel',
      blockName: 'Block A',
      roomNumber: '201',
    ),
    HostelRecord(
      studentName: 'Karthik Kumar',
      registerNumber: '21CS002',
      department: 'Computer Science',
      category: 'Day Scholar',
      busRoute: 'Route 11 · Tambaram Shuttle',
      boardingStop: 'Chromepet Bus Stop',
    ),
  ];

  final List<HostelLeaveItem> hostelLeaves = [
    HostelLeaveItem(
      id: 'LV-101',
      studentName: 'Priya Raman',
      registerNumber: '21CS001',
      leaveType: 'Weekend Outpass',
      fromDate: '2026-06-12',
      toDate: '2026-06-14',
      reason: 'Family function at Coimbatore',
      status: 'pending',
    ),
  ];

  DigitalIdRecord activeDigitalId = DigitalIdRecord(
    studentName: 'Priya Raman',
    registerNumber: '21CS001',
    department: 'Computer Science',
    yearLabel: 'III Year',
    sectionName: 'A',
    bloodGroup: 'O+',
    qrToken: DigitalIdRecord.buildQrToken('21CS001'),
  );

  final List<AlumniProfileItem> alumniDirectory = [
    AlumniProfileItem(
      fullName: 'Aravind Sundaram',
      email: 'aravind.2019@alumni.chatbyet.edu',
      graduationYear: 2019,
      department: 'Computer Science',
      company: 'Zoho Corp',
      designation: 'Senior Systems Architect',
    ),
    AlumniProfileItem(
      fullName: 'Nandhini Venkatesh',
      email: 'nandhini.2021@alumni.chatbyet.edu',
      graduationYear: 2021,
      department: 'Computer Science',
      company: 'Freshworks',
      designation: 'Lead Product Engineer',
    ),
  ];

  final List<AlumniEventItem> alumniEvents = [
    AlumniEventItem(
      id: 'EV-1',
      title: 'CHATBYET Annual Alumni Homecoming',
      date: '2026-08-22',
      time: '10:00 AM',
      venue: 'Main Auditorium',
      batchFocus: '2015–2024 Batches',
      description: 'Keynotes, campus lab tour, and alumni reunion networking.',
      rsvpCount: 42,
    ),
  ];

  final List<TimetableSlotItem> timetableSlots = [
    TimetableSlotItem(
      dayOfWeek: 'Monday',
      periodNumber: 1,
      timeSlot: '09:00 - 09:50',
      subjectCode: 'CS3501',
      subjectName: 'Compiler Design',
      facultyName: 'Prof. A. Lakshmi',
      roomName: 'LH-201',
      roomType: 'Classroom',
    ),
    TimetableSlotItem(
      dayOfWeek: 'Monday',
      periodNumber: 2,
      timeSlot: '10:00 - 11:40',
      subjectCode: 'CS3511',
      subjectName: 'Compiler & Networks Lab',
      facultyName: 'Prof. A. Lakshmi',
      roomName: 'Systems Lab 1',
      roomType: 'Laboratory',
    ),
    TimetableSlotItem(
      dayOfWeek: 'Saturday',
      periodNumber: 1,
      timeSlot: '09:30 - 11:10',
      subjectCode: 'CS3594',
      subjectName: 'Cross-Platform Flutter Lab',
      facultyName: 'Dr. S. Karthikeyan',
      roomName: 'AI & Mobile Lab',
      roomType: 'Laboratory',
    ),
  ];

  bool get isAuthenticated => _isAuthenticated;
  UserRole get role => _role;
  String get userName => _userName;
  bool get darkMode => _darkMode;
  ChatbyetRoute get route => _route;
  String get searchQuery => _searchQuery;

  void toggleDarkMode() {
    _darkMode = !_darkMode;
    notifyListeners();
  }

  void setSearchQuery(String query) {
    _searchQuery = query;
    notifyListeners();
  }

  void navigate(ChatbyetRoute next) {
    _route = next;
    notifyListeners();
  }

  Future<void> signIn({
    required UserRole role,
    required String name,
    required String email,
    required String password,
  }) async {
    _role = role;
    _userName = name.trim().isEmpty ? role.label : name.trim();
    await _supabase.signInWithEmail(email, password);
    _isAuthenticated = true;
    _route = ChatbyetRoute.dashboard;
    notifyListeners();
  }

  void signOut() {
    _isAuthenticated = false;
    notifyListeners();
  }

  Future<void> saveHostelRecord(HostelRecord record) async {
    final idx = hostelRecords.indexWhere(
      (r) => r.registerNumber.toUpperCase() == record.registerNumber.toUpperCase(),
    );
    if (idx >= 0) {
      hostelRecords[idx] = record;
    } else {
      hostelRecords.insert(0, record);
    }
    await _supabase.upsertHostelAllocation(record);
    notifyListeners();
  }

  void submitLeaveRequest(HostelLeaveItem item) {
    hostelLeaves.insert(0, item);
    notifyListeners();
  }

  void reviewLeave(String leaveId, String nextStatus) {
    if (!_role.isLeader) return;
    final idx = hostelLeaves.indexWhere((e) => e.id == leaveId);
    if (idx >= 0) {
      hostelLeaves[idx] = hostelLeaves[idx].copyWith(status: nextStatus);
      notifications.insert(0, 'Hostel Leave ${hostelLeaves[idx].id} $nextStatus');
      notifyListeners();
    }
  }

  Future<void> updateDigitalId(DigitalIdRecord updated) async {
    activeDigitalId = updated;
    await _supabase.upsertDigitalId(updated);
    notifyListeners();
  }

  void createAlumniEvent(AlumniEventItem item) {
    alumniEvents.insert(0, item);
    notifications.insert(0, 'Alumni Event Scheduled: ${item.title}');
    notifyListeners();
  }

  void registerAlumniProfile(AlumniProfileItem profile) {
    alumniDirectory.insert(0, profile);
    notifyListeners();
  }

  void rsvpEvent(String eventId) {
    final idx = alumniEvents.indexWhere((e) => e.id == eventId);
    if (idx >= 0) {
      alumniEvents[idx].rsvpCount += 1;
      notifyListeners();
    }
  }

  Future<void> addTimetableSlot(TimetableSlotItem slot) async {
    timetableSlots.add(slot);
    notifications.insert(
      0,
      'Timetable Updated: ${slot.dayOfWeek} P${slot.periodNumber} · ${slot.subjectCode} (${slot.roomName})',
    );
    await _supabase.upsertTimetableSlot(slot, _userName);
    notifyListeners();
  }
}
