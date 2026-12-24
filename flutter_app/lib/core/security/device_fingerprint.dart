import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'package:device_info_plus/device_info_plus.dart';
import 'package:flutter/foundation.dart';

class DeviceDescriptor {
  final String deviceId;
  final String deviceName;
  final String platform;

  const DeviceDescriptor({
    required this.deviceId,
    required this.deviceName,
    required this.platform,
  });

  Map<String, dynamic> toJson() => {
        'deviceId': deviceId,
        'deviceName': deviceName,
        'platform': platform,
      };
}

class DeviceFingerprint {
  DeviceFingerprint._();

  static Future<DeviceDescriptor> resolve() async {
    final plugin = DeviceInfoPlugin();
    try {
      if (kIsWeb) {
        final info = await plugin.webBrowserInfo;
        final raw = '${info.browserName.name}:${info.platform}:${info.userAgent ?? ''}';
        final digest = sha256.convert(utf8.encode(raw)).toString().substring(0, 16);
        return DeviceDescriptor(
          deviceId: 'web-$digest',
          deviceName: '${info.browserName.name.toUpperCase()} (${info.platform ?? 'Web'})',
          platform: 'web',
        );
      }
      switch (defaultTargetPlatform) {
        case TargetPlatform.android:
          final info = await plugin.androidInfo;
          final raw = '${info.id}:${info.brand}:${info.model}';
          final digest = sha256.convert(utf8.encode(raw)).toString().substring(0, 16);
          return DeviceDescriptor(
            deviceId: 'and-$digest',
            deviceName: '${info.brand} ${info.model}',
            platform: 'android',
          );
        case TargetPlatform.iOS:
          final info = await plugin.iosInfo;
          final raw = '${info.identifierForVendor ?? ''}:${info.name}:${info.model}';
          final digest = sha256.convert(utf8.encode(raw)).toString().substring(0, 16);
          return DeviceDescriptor(
            deviceId: 'ios-$digest',
            deviceName: '${info.name} (${info.model})',
            platform: 'ios',
          );
        case TargetPlatform.windows:
          final info = await plugin.windowsInfo;
          final raw = '${info.deviceId}:${info.computerName}';
          final digest = sha256.convert(utf8.encode(raw)).toString().substring(0, 16);
          return DeviceDescriptor(
            deviceId: 'win-$digest',
            deviceName: info.computerName,
            platform: 'windows',
          );
        default:
          return const DeviceDescriptor(
            deviceId: 'desk-fallback',
            deviceName: 'Authorized Workstation',
            platform: 'desktop',
          );
      }
    } catch (_) {
      return const DeviceDescriptor(
        deviceId: 'device-fallback',
        deviceName: 'Smart Byte Client',
        platform: kIsWeb ? 'web' : 'mobile',
      );
    }
  }
}
