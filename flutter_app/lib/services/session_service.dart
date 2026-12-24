import '../core/constants/app_constants.dart';
import '../core/security/crypto_helper.dart';
import '../core/security/device_fingerprint.dart';
import '../core/security/session_guard.dart';
import '../models/security_models.dart';

class SessionService {
  final SessionGuard _guard;
  final List<ActiveSessionModel> _localSessions = <ActiveSessionModel>[];

  SessionService([SessionGuard? guard]) : _guard = guard ?? const SessionGuard();

  Future<ActiveSessionModel> startSession({
    required String role,
    required DeviceDescriptor device,
  }) async {
    final token = CryptoHelper.generateSalt(24);
    final expires = DateTime.now().add(const Duration(hours: AppConstants.sessionTtlHours));
    await _guard.persistSessionToken(token: token, role: role, expiresAt: expires);

    final session = ActiveSessionModel(
      sessionId: CryptoHelper.generateSalt(12),
      deviceName: device.deviceName,
      platform: device.platform,
      ipAddress: 'local-client',
      lastSeenAt: DateTime.now(),
      isCurrent: true,
    );
    _localSessions.removeWhere((s) => s.isCurrent);
    _localSessions.insert(0, session);
    return session;
  }

  List<ActiveSessionModel> activeSessions() => List.unmodifiable(_localSessions);

  Future<void> revokeSession(String sessionId) async {
    final removingCurrent = _localSessions.any((s) => s.sessionId == sessionId && s.isCurrent);
    _localSessions.removeWhere((s) => s.sessionId == sessionId);
    if (removingCurrent) {
      await _guard.clear();
    }
  }

  Future<void> logoutAllDevices() async {
    _localSessions.clear();
    await _guard.clear();
  }
}
