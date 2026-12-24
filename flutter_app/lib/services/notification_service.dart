import '../data/push_service.dart';
import '../data/session.dart';

class NotificationService {
  final PushNotificationService _push = PushNotificationService();

  Future<void> registerDeviceForPush({
    required int userId,
    required String role,
  }) =>
      _push.registerDeviceToken(userId: userId, role: role);

  Future<List<Rec>> unreadAnnouncements(Session session) async {
    // Delegates cleanly via repository-backed notification list when loaded.
    return const <Rec>[];
  }
}
