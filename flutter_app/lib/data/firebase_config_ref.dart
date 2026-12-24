import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_core/firebase_core.dart';

/// Provisioned Firebase coordinates for Smart Byte.
const String kFirebaseProjectId = 'funky-drummer-kxjsq';
const String kFirestoreDatabaseId = 'ai-studio-collegemanagemen-71e65573-ab3d-49ed-983f-31f346c1ed4d';
const String kAdminBootstrapEmail = 'vaitheeswarankarthi007@gmail.com';

/// Returns the named Cloud Firestore instance provisioned for Smart Byte.
FirebaseFirestore smartByteFirestore() => FirebaseFirestore.instanceFor(
      app: Firebase.app(),
      databaseId: kFirestoreDatabaseId,
    );

String normalizeText(String value) =>
    value.trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');

String normalizeRegisterNumber(String value) =>
    value.trim().toUpperCase().replaceAll(RegExp(r'\s+'), '');

String toSlugKey(String value) {
  final cleaned = normalizeText(value).replaceAll(RegExp(r'[^a-z0-9]+'), '-');
  return cleaned.replaceAll(RegExp(r'^-+|-+$'), '');
}

String toSafeDocId(String value) {
  final cleaned = value.trim().replaceAll(RegExp(r'[^A-Za-z0-9_\-]'), '_');
  if (cleaned.isEmpty) return 'doc_${DateTime.now().millisecondsSinceEpoch}';
  return cleaned.length > 120 ? cleaned.substring(0, 120) : cleaned;
}
