import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:smart_byte/data/database.dart';
import 'package:smart_byte/data/repository.dart';
import 'package:smart_byte/data/sqlite_repo.dart';
import 'package:smart_byte/screens/auth_screen.dart';
import 'package:smart_byte/screens/staff_setup_screen.dart';
import 'package:smart_byte/screens/welcome_screen.dart';

void main() {
  setUp(() async {
    await AppDb.openInMemoryForTest();
    Repo.i = SqliteRepo();
  });

  testWidgets('WelcomeScreen renders Smart Byte header and role cards', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: WelcomeScreen()));

    expect(find.text('Smart Byte'), findsOneWidget);
    expect(find.text('Student'), findsOneWidget);
    expect(find.text('Faculty / Staff'), findsOneWidget);
    expect(find.text('College Admin'), findsOneWidget);
  });

  testWidgets('AuthScreen supports 3-field student verification and mobile registration', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: AuthScreen(role: 'student')));
    await tester.pumpAndSettle();

    // Toggle to Mobile / OTP mode and test validation + registration fields
    await tester.tap(find.text('Mobile / OTP'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Login'));
    await tester.pump();
    expect(find.text('Enter a 10-digit mobile number'), findsOneWidget);
    expect(find.text('Required'), findsOneWidget);

    await tester.tap(find.text('New here? Register'));
    await tester.pumpAndSettle();
    expect(find.text('Student Name'), findsOneWidget);
    expect(find.text('Register Number'), findsOneWidget);
    expect(find.text('College Name'), findsOneWidget);
    expect(find.text('Department'), findsOneWidget);
    expect(find.text('Confirm Password'), findsOneWidget);
    expect(find.text('Verify OTP & Register'), findsOneWidget);

    // Switch back to 3-Field Verify mode -> Advisor, Department, HOD fields render
    await tester.tap(find.text('3-Field Verify'));
    await tester.pumpAndSettle();
    expect(find.text('Class Advisor Name'), findsOneWidget);
    expect(find.text('Department Name'), findsOneWidget);
    expect(find.text('HOD Name'), findsOneWidget);
  });

  testWidgets('StaffSetupScreen renders empty dynamic inputs with zero pre-filled campus data', (tester) async {
    const emptyStaff = Session(
      userId: 1,
      role: 'faculty',
      collegeId: 0,
      departmentId: null,
      refId: null,
      name: '',
      setupComplete: false,
    );
    await tester.pumpWidget(const MaterialApp(home: StaffSetupScreen(session: emptyStaff)));
    await tester.pumpAndSettle();

    expect(find.text('Faculty Name'), findsOneWidget);
    expect(find.text('Staff ID'), findsOneWidget);
    expect(find.text('College Name'), findsOneWidget);
    expect(find.text('Department Name'), findsOneWidget);
    expect(find.text('HOD Name'), findsOneWidget);
    expect(find.text('Class Advisor / Representative Name'), findsOneWidget);
  });
}
