class ActiveSessionModel {
  final String sessionId;
  final String deviceName;
  final String platform;
  final String ipAddress;
  final DateTime lastSeenAt;
  final bool isCurrent;

  const ActiveSessionModel({
    required this.sessionId,
    required this.deviceName,
    required this.platform,
    required this.ipAddress,
    required this.lastSeenAt,
    this.isCurrent = false,
  });

  factory ActiveSessionModel.fromMap(Map<String, dynamic> map) => ActiveSessionModel(
        sessionId: (map['session_id'] ?? map['id'] ?? '').toString(),
        deviceName: (map['device_name'] as String?) ?? 'Registered Device',
        platform: (map['platform'] as String?) ?? 'unknown',
        ipAddress: (map['ip_address'] as String?) ?? '-',
        lastSeenAt: DateTime.tryParse((map['last_seen_at'] as String?) ?? '') ?? DateTime.now(),
        isCurrent: map['is_current'] == true,
      );
}

class TrustedDeviceModel {
  final String deviceId;
  final String deviceName;
  final String platform;
  final DateTime trustedAt;

  const TrustedDeviceModel({
    required this.deviceId,
    required this.deviceName,
    required this.platform,
    required this.trustedAt,
  });

  factory TrustedDeviceModel.fromMap(Map<String, dynamic> map) => TrustedDeviceModel(
        deviceId: (map['device_id'] as String?) ?? '',
        deviceName: (map['device_name'] as String?) ?? 'Authorized Device',
        platform: (map['platform'] as String?) ?? 'unknown',
        trustedAt: DateTime.tryParse((map['trusted_at'] as String?) ?? '') ?? DateTime.now(),
      );
}

class LoginHistoryEntry {
  final String identifier;
  final String role;
  final String outcome;
  final String deviceName;
  final String timestamp;

  const LoginHistoryEntry({
    required this.identifier,
    required this.role,
    required this.outcome,
    required this.deviceName,
    required this.timestamp,
  });

  factory LoginHistoryEntry.fromMap(Map<String, dynamic> map) => LoginHistoryEntry(
        identifier: (map['identifier'] as String?) ?? '',
        role: (map['role'] as String?) ?? '',
        outcome: (map['outcome'] as String?) ?? '',
        deviceName: (map['device_name'] as String?) ?? '',
        timestamp: (map['created_at'] as String?) ?? '',
      );
}

class SecurityAlertModel {
  final String id;
  final String eventType;
  final String severity;
  final String detail;
  final bool resolved;
  final String createdAt;

  const SecurityAlertModel({
    required this.id,
    required this.eventType,
    required this.severity,
    required this.detail,
    required this.resolved,
    required this.createdAt,
  });

  factory SecurityAlertModel.fromMap(Map<String, dynamic> map) => SecurityAlertModel(
        id: (map['id'] ?? '').toString(),
        eventType: (map['event_type'] as String?) ?? '',
        severity: (map['severity'] as String?) ?? 'medium',
        detail: (map['detail'] as String?) ?? '',
        resolved: map['resolved'] == 1 || map['resolved'] == true,
        createdAt: (map['created_at'] as String?) ?? '',
      );
}
