import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../../data/session.dart';

class SessionGuard {
  static const _keyToken = 'sb_secure_session_token';
  static const _keyRole = 'sb_secure_session_role';
  static const _keyExpiresAt = 'sb_secure_session_expires';
  static const _keyTrustedDevice = 'sb_trusted_device_id';

  final FlutterSecureStorage _storage;

  const SessionGuard([FlutterSecureStorage? storage])
      : _storage = storage ??
            const FlutterSecureStorage(
              aOptions: AndroidOptions(encryptedSharedPreferences: true),
            );

  Future<void> persistSessionToken({
    required String token,
    required String role,
    required DateTime expiresAt,
  }) async {
    await _storage.write(key: _keyToken, value: token);
    await _storage.write(key: _keyRole, value: role);
    await _storage.write(key: _keyExpiresAt, value: expiresAt.toIso8601String());
  }

  Future<String?> readValidToken() async {
    final token = await _storage.read(key: _keyToken);
    final exp = await _storage.read(key: _keyExpiresAt);
    if (token == null || exp == null) return null;
    final parsed = DateTime.tryParse(exp);
    if (parsed == null || parsed.isBefore(DateTime.now())) {
      await clear();
      return null;
    }
    return token;
  }

  Future<void> saveTrustedDeviceId(String deviceId) =>
      _storage.write(key: _keyTrustedDevice, value: deviceId);

  Future<String?> readTrustedDeviceId() => _storage.read(key: _keyTrustedDevice);

  Future<void> clear() async {
    await _storage.delete(key: _keyToken);
    await _storage.delete(key: _keyRole);
    await _storage.delete(key: _keyExpiresAt);
  }

  static bool hasRoleAccess(Session? session, String requiredRole) =>
      session != null && session.role.toLowerCase() == requiredRole.toLowerCase();

  static String encodeAuditContext(Map<String, Object?> data) => jsonEncode(data);
}
