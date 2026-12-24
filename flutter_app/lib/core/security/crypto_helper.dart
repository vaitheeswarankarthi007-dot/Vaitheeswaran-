import 'dart:convert';
import 'dart:math';
import 'package:crypto/crypto.dart';

class CryptoHelper {
  CryptoHelper._();

  static String generateSalt([int bytes = 16]) {
    final rng = Random.secure();
    return base64Url.encode(List<int>.generate(bytes, (_) => rng.nextInt(256)));
  }

  static String hashWithSalt(String salt, String value) =>
      sha256.convert(utf8.encode('$salt:$value')).toString();

  static bool verifyHash(String salt, String value, String expectedHash) {
    final actual = hashWithSalt(salt, value);
    if (actual.length != expectedHash.length) return false;
    var diff = 0;
    for (var i = 0; i < actual.length; i++) {
      diff |= actual.codeUnitAt(i) ^ expectedHash.codeUnitAt(i);
    }
    return diff == 0;
  }

  static String generateSixDigitOtp() {
    final rng = Random.secure();
    return (100000 + rng.nextInt(900000)).toString();
  }

  /// Validates strong password requirements for staff/admin security updates.
  static String? validateStrongPassword(String password, {bool requireComplexity = false}) {
    if (password.length < 8) {
      return 'Password must be at least 8 characters long.';
    }
    if (requireComplexity) {
      final hasUpper = RegExp(r'[A-Z]').hasMatch(password);
      final hasLower = RegExp(r'[a-z]').hasMatch(password);
      final hasDigit = RegExp(r'[0-9]').hasMatch(password);
      if (!hasUpper || !hasLower || !hasDigit) {
        return 'Password must contain uppercase, lowercase, and numeric characters.';
      }
    }
    return null;
  }
}
