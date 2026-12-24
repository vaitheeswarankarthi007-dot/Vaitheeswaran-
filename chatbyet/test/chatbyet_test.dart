import 'package:flutter_test/flutter_test.dart';
import 'package:chatbyet/models/chatbyet_models.dart';

void main() {
  test('Digital ID builds deterministic verification token', () {
    final token = DigitalIdRecord.buildQrToken(' 21cs001 ');
    expect(token, 'CHATBYET-ID|SB01|21CS001|2025-26|VERIFIED');
  });

  test('All 6 institutional roles expose proper labels and leader privileges', () {
    expect(UserRole.values.length, 6);
    expect(UserRole.superAdmin.isLeader, isTrue);
    expect(UserRole.principal.isLeader, isTrue);
    expect(UserRole.hod.isLeader, isTrue);
    expect(UserRole.staff.isLeader, isTrue);
    expect(UserRole.student.isLeader, isFalse);
    expect(UserRole.alumni.isLeader, isFalse);
  });
}
