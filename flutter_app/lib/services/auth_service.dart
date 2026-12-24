import '../core/security/biometric_helper.dart';
import '../core/security/device_fingerprint.dart';
import '../data/repository.dart';
import '../models/security_models.dart';
import 'device_service.dart';
import 'otp_service.dart';
import 'session_service.dart';

class LoginOutcome {
  final Session? session;
  final bool requiresMfa;
  final ModularOtpChallenge? mfaChallenge;
  final DeviceDescriptor device;
  final String? errorMessage;

  const LoginOutcome({
    this.session,
    this.requiresMfa = false,
    this.mfaChallenge,
    required this.device,
    this.errorMessage,
  });
}

class AuthService {
  final CollegeRepo _repo;
  final DeviceService _deviceService;
  final SessionService _sessionService;
  final ModularOtpService _otpService;
  final BiometricHelper _biometricHelper;

  final List<LoginHistoryEntry> _loginHistory = <LoginHistoryEntry>[];
  final Map<String, int> _failedAttempts = <String, int>{};

  AuthService({
    CollegeRepo? repo,
    DeviceService? deviceService,
    SessionService? sessionService,
    ModularOtpService? otpService,
    BiometricHelper? biometricHelper,
  })  : _repo = repo ?? Repo.i,
        _deviceService = deviceService ?? DeviceService(),
        _sessionService = sessionService ?? SessionService(),
        _otpService = otpService ?? ModularOtpService(),
        _biometricHelper = biometricHelper ?? BiometricHelper();

  List<LoginHistoryEntry> get loginHistory => List.unmodifiable(_loginHistory);

  Future<LoginOutcome> signIn({
    required String identifier,
    required String password,
    required String role,
    bool rememberDevice = true,
    bool requireBiometricForFaculty = false,
  }) async {
    final device = await _deviceService.currentDevice();
    final key = '${role.toLowerCase()}:${identifier.trim()}';
    final attempts = _failedAttempts[key] ?? 0;
    if (attempts >= 5) {
      return LoginOutcome(
        device: device,
        errorMessage: 'Account temporarily locked after 5 failed attempts. Try again later.',
      );
    }

    if (role == 'faculty' && requireBiometricForFaculty) {
      final bioOk = await _biometricHelper.authenticate();
      if (!bioOk) {
        return LoginOutcome(
          device: device,
          errorMessage: 'Biometric verification canceled or failed.',
        );
      }
    }

    final session = await _repo.login(identifier.trim(), password, role);
    if (session == null) {
      _failedAttempts[key] = attempts + 1;
      _loginHistory.insert(
        0,
        LoginHistoryEntry(
          identifier: identifier.trim(),
          role: role,
          outcome: 'failed',
          deviceName: device.deviceName,
          timestamp: DateTime.now().toIso8601String(),
        ),
      );
      return LoginOutcome(
        device: device,
        errorMessage: 'Invalid credentials or account not registered.',
      );
    }

    _failedAttempts.remove(key);

    if (role == 'admin') {
      final challenge = await _otpService.issueOtp(identifier.trim());
      return LoginOutcome(
        session: session,
        requiresMfa: true,
        mfaChallenge: challenge,
        device: device,
      );
    }

    await _sessionService.startSession(role: role, device: device);
    if (rememberDevice) {
      await _deviceService.markDeviceTrusted(device);
    }
    _loginHistory.insert(
      0,
      LoginHistoryEntry(
        identifier: identifier.trim(),
        role: role,
        outcome: 'success',
        deviceName: device.deviceName,
        timestamp: DateTime.now().toIso8601String(),
      ),
    );
    return LoginOutcome(session: session, device: device);
  }

  Future<bool> completeAdminMfa({
    required Session pendingSession,
    required ModularOtpChallenge challenge,
    required String otpCode,
    required DeviceDescriptor device,
    bool trustDevice = true,
  }) async {
    if (!_otpService.verifyOtp(challenge, otpCode)) {
      return false;
    }
    await _sessionService.startSession(role: pendingSession.role, device: device);
    if (trustDevice) {
      await _deviceService.markDeviceTrusted(device);
    }
    _loginHistory.insert(
      0,
      LoginHistoryEntry(
        identifier: pendingSession.name,
        role: pendingSession.role,
        outcome: 'mfa_verified',
        deviceName: device.deviceName,
        timestamp: DateTime.now().toIso8601String(),
      ),
    );
    return true;
  }

  Future<void> signOut() async {
    await _sessionService.logoutAllDevices();
    await _repo.signOut();
  }
}
