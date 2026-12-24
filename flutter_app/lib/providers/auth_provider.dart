import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/security/device_fingerprint.dart';
import '../data/session.dart';
import '../models/security_models.dart';
import '../services/auth_service.dart';
import '../services/device_service.dart';
import '../services/otp_service.dart';
import '../services/session_service.dart';

class AuthState {
  final Session? session;
  final Session? pendingMfaSession;
  final ModularOtpChallenge? pendingMfaChallenge;
  final DeviceDescriptor? pendingDevice;
  final bool loading;
  final String? error;
  final ThemeMode themeMode;

  const AuthState({
    this.session,
    this.pendingMfaSession,
    this.pendingMfaChallenge,
    this.pendingDevice,
    this.loading = false,
    this.error,
    this.themeMode = ThemeMode.light,
  });

  bool get isAuthenticated => session != null;

  AuthState copyWith({
    Session? session,
    bool clearSession = false,
    Session? pendingMfaSession,
    ModularOtpChallenge? pendingMfaChallenge,
    DeviceDescriptor? pendingDevice,
    bool clearMfa = false,
    bool? loading,
    String? error,
    bool clearError = false,
    ThemeMode? themeMode,
  }) =>
      AuthState(
        session: clearSession ? null : (session ?? this.session),
        pendingMfaSession: clearMfa ? null : (pendingMfaSession ?? this.pendingMfaSession),
        pendingMfaChallenge: clearMfa ? null : (pendingMfaChallenge ?? this.pendingMfaChallenge),
        pendingDevice: clearMfa ? null : (pendingDevice ?? this.pendingDevice),
        loading: loading ?? this.loading,
        error: clearError ? null : (error ?? this.error),
        themeMode: themeMode ?? this.themeMode,
      );
}

final sessionServiceProvider = Provider<SessionService>((ref) => SessionService());
final deviceServiceProvider = Provider<DeviceService>((ref) => DeviceService());
final authServiceProvider = Provider<AuthService>(
  (ref) => AuthService(
    sessionService: ref.read(sessionServiceProvider),
    deviceService: ref.read(deviceServiceProvider),
  ),
);

class AuthNotifier extends StateNotifier<AuthState> {
  AuthNotifier(this._authService) : super(const AuthState());

  final AuthService _authService;

  void setSession(Session session) {
    state = state.copyWith(session: session, clearMfa: true, clearError: true, loading: false);
  }

  void toggleTheme() {
    state = state.copyWith(
      themeMode: state.themeMode == ThemeMode.light ? ThemeMode.dark : ThemeMode.light,
    );
  }

  Future<bool> login({
    required String identifier,
    required String password,
    required String role,
    bool rememberDevice = true,
    bool requireBiometricForFaculty = false,
  }) async {
    state = state.copyWith(loading: true, clearError: true);
    final outcome = await _authService.signIn(
      identifier: identifier,
      password: password,
      role: role,
      rememberDevice: rememberDevice,
      requireBiometricForFaculty: requireBiometricForFaculty,
    );
    if (outcome.errorMessage != null) {
      state = state.copyWith(loading: false, error: outcome.errorMessage);
      return false;
    }
    if (outcome.requiresMfa && outcome.session != null) {
      state = state.copyWith(
        loading: false,
        pendingMfaSession: outcome.session,
        pendingMfaChallenge: outcome.mfaChallenge,
        pendingDevice: outcome.device,
      );
      return true;
    }
    state = state.copyWith(loading: false, session: outcome.session, clearMfa: true);
    return true;
  }

  Future<bool> verifyAdminMfa(String otpCode, {bool trustDevice = true}) async {
    final pending = state.pendingMfaSession;
    final challenge = state.pendingMfaChallenge;
    final device = state.pendingDevice;
    if (pending == null || challenge == null || device == null) return false;

    state = state.copyWith(loading: true, clearError: true);
    final ok = await _authService.completeAdminMfa(
      pendingSession: pending,
      challenge: challenge,
      otpCode: otpCode,
      device: device,
      trustDevice: trustDevice,
    );
    if (!ok) {
      state = state.copyWith(loading: false, error: 'Invalid or expired MFA OTP code.');
      return false;
    }
    state = state.copyWith(loading: false, session: pending, clearMfa: true);
    return true;
  }

  List<LoginHistoryEntry> get loginHistory => _authService.loginHistory;

  Future<void> signOut() async {
    await _authService.signOut();
    state = state.copyWith(clearSession: true, clearMfa: true, clearError: true, loading: false);
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>(
  (ref) => AuthNotifier(ref.read(authServiceProvider)),
);
