import 'dart:convert';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:http/http.dart' as http;
import 'security.dart';

class OtpChallenge {
  final String mobile;
  final String? verificationId;
  final String? demoCode;
  final bool usesFirebasePhoneAuth;

  const OtpChallenge({
    required this.mobile,
    this.verificationId,
    this.demoCode,
    this.usesFirebasePhoneAuth = false,
  });
}

/// Real mobile OTP service supporting Firebase Phone Auth, custom SMS gateway
/// via `--dart-define=SMS_GATEWAY_URL=...`, and a local demo OTP fallback.
class OtpService {
  static const String _smsGatewayUrl = String.fromEnvironment('SMS_GATEWAY_URL');

  Future<OtpChallenge> sendOtp(String mobile, {bool useFirebase = false}) async {
    final clean = mobile.trim();
    if (useFirebase) {
      String? verId;
      await FirebaseAuth.instance.verifyPhoneNumber(
        phoneNumber: '+91$clean',
        verificationCompleted: (_) {},
        verificationFailed: (e) => throw Exception(e.message ?? 'Phone verification failed'),
        codeSent: (id, _) => verId = id,
        codeAutoRetrievalTimeout: (id) => verId = id,
      );
      return OtpChallenge(mobile: clean, verificationId: verId, usesFirebasePhoneAuth: true);
    }

    final code = generateOtp();
    if (_smsGatewayUrl.isNotEmpty) {
      final res = await http.post(
        Uri.parse(_smsGatewayUrl),
        headers: {'Content-Type': 'application/json'},
        body: jsonEncode({'mobile': clean, 'otp': code}),
      );
      if (res.statusCode < 200 || res.statusCode >= 300) {
        throw Exception('SMS provider rejected OTP request (${res.statusCode}).');
      }
      return OtpChallenge(mobile: clean, demoCode: code);
    }

    return OtpChallenge(mobile: clean, demoCode: code);
  }

  Future<bool> verify(OtpChallenge challenge, String enteredCode) async {
    final code = enteredCode.trim();
    if (challenge.usesFirebasePhoneAuth && challenge.verificationId != null) {
      final cred = PhoneAuthProvider.credential(
        verificationId: challenge.verificationId!,
        smsCode: code,
      );
      final auth = await FirebaseAuth.instance.signInWithCredential(cred);
      return auth.user != null;
    }
    return challenge.demoCode != null && code == challenge.demoCode;
  }
}
