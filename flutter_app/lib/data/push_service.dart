import 'package:firebase_messaging/firebase_messaging.dart';
import 'session.dart';

/// Firebase Cloud Messaging integration for college & department push notifications.
class PushNotificationService {
  static Future<void> registerForSession(Session s) async {
    try {
      final fcm = FirebaseMessaging.instance;
      await fcm.requestPermission();
      await fcm.subscribeToTopic('college_${s.collegeId}');
      if (s.departmentId != null) {
        await fcm.subscribeToTopic('college_${s.collegeId}_dept_${s.departmentId}');
      }
      if (s.role == 'student' && s.refId != null) {
        await fcm.subscribeToTopic('student_${s.refId}');
      }
    } catch (_) {
      // Gracefully skipped when Firebase is not initialized (local SQLite mode).
    }
  }
}
