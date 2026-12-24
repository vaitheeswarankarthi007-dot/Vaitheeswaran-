import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_app_check/firebase_app_check.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import '../core/constants/app_constants.dart';

class FirebaseService {
  FirebaseService._();

  static bool _initialized = false;

  static FirebaseFirestore get firestore => FirebaseFirestore.instanceFor(
        app: Firebase.app(),
        databaseId: AppConstants.firestoreDatabaseId,
      );

  static FirebaseFunctions get functions => FirebaseFunctions.instance;

  static Future<void> activateAppCheckIfConfigured() async {
    if (_initialized || Firebase.apps.isEmpty) return;
    try {
      await FirebaseAppCheck.instance.activate(
        androidProvider: kDebugMode ? AndroidProvider.debug : AndroidProvider.playIntegrity,
        appleProvider: kDebugMode ? AppleProvider.debug : AppleProvider.deviceCheck,
      );
      _initialized = true;
    } catch (_) {
      // Safe fallback when running offline/local SQLite mode without firebase_options.dart
    }
  }
}
