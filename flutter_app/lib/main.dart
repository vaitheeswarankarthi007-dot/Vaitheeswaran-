import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'app.dart';
import 'data/database.dart';
import 'services/firebase_service.dart';

export 'app.dart';

/// Smart Byte starts with zero pre-filled campus, department, faculty, or student data.
/// To connect to the provisioned Cloud Firestore database:
/// 1) Run `flutterfire configure` to generate `lib/firebase_options.dart`.
/// 2) Initialize Firebase (`await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);`).
/// 3) Set `Repo.i = FirestoreRepo();` and `await FirebaseService.activateAppCheckIfConfigured();`.
Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await AppDb.instance;
  await FirebaseService.activateAppCheckIfConfigured();
  runApp(
    const ProviderScope(
      child: SmartByteApp(),
    ),
  );
}
