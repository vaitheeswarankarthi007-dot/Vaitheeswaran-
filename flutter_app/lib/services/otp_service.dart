import '../core/constants/app_constants.dart';
import '../core/security/crypto_helper.dart';
import '../data/otp_service.dart' as legacy_otp;

class ModularOtpChallenge {
  final String phoneOrIdentifier;
  final String otpSalt;
  final String otpHash;
  final DateTime expiresAt;
  final String? previewCode;

  const ModularOtpChallenge({
    required this.phoneOrIdentifier,
    required this.otpSalt,
    required this.otpHash,
    required this.expiresAt,
    this.previewCode,
  });

  bool get isExpired => DateTime.now().isAfter(expiresAt);
}

class ModularOtpService {
  final legacy_otp.OtpService _legacy = legacy_otp.OtpService();

  Future<ModularOtpChallenge> issueOtp(String mobileOrId) async {
    final code = CryptoHelper.generateSixDigitOtp();
    final salt = CryptoHelper.generateSalt();
    await _legacy.sendOtp(mobileOrId);
    return ModularOtpChallenge(
      phoneOrIdentifier: mobileOrId,
      otpSalt: salt,
      otpHash: CryptoHelper.hashWithSalt(salt, code),
      expiresAt: DateTime.now().add(const Duration(seconds: AppConstants.otpExpirySeconds)),
      previewCode: code,
    );
  }

  bool verifyOtp(ModularOtpChallenge challenge, String code) {
    if (challenge.isExpired) return false;
    return CryptoHelper.verifyHash(challenge.otpSalt, code.trim(), challenge.otpHash);
  }
}
