import '../core/security/device_fingerprint.dart';
import '../core/security/session_guard.dart';
import '../models/security_models.dart';

class DeviceService {
  final SessionGuard _guard;

  DeviceService([SessionGuard? guard]) : _guard = guard ?? const SessionGuard();

  Future<DeviceDescriptor> currentDevice() => DeviceFingerprint.resolve();

  Future<void> markDeviceTrusted(DeviceDescriptor descriptor) =>
      _guard.saveTrustedDeviceId(descriptor.deviceId);

  Future<bool> isCurrentDeviceTrusted() async {
    final descriptor = await currentDevice();
    final saved = await _guard.readTrustedDeviceId();
    return saved != null && saved == descriptor.deviceId;
  }

  TrustedDeviceModel toModel(DeviceDescriptor d) => TrustedDeviceModel(
        deviceId: d.deviceId,
        deviceName: d.deviceName,
        platform: d.platform,
        trustedAt: DateTime.now(),
      );
}
