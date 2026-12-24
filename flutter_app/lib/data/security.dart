import 'dart:convert';
import 'dart:math';
import 'package:crypto/crypto.dart';

String newSalt() {
  final r = Random.secure();
  return base64Url.encode(List<int>.generate(16, (_) => r.nextInt(256)));
}

/// Passwords are never stored in plain text - only salted SHA-256 hashes.
String hashPassword(String salt, String password) =>
    sha256.convert(utf8.encode('$salt:$password')).toString();

bool verifyPassword(String salt, String password, String expectedHash) {
  final actual = hashPassword(salt, password);
  if (actual.length != expectedHash.length) return false;
  var diff = 0;
  for (var i = 0; i < actual.length; i++) {
    diff |= actual.codeUnitAt(i) ^ expectedHash.codeUnitAt(i);
  }
  return diff == 0;
}

String generateOtp() {
  final r = Random.secure();
  return (100000 + r.nextInt(900000)).toString();
}
