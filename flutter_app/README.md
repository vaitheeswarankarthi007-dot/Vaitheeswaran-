# Smart Byte — College Management System (Flutter — Android, iOS, Windows, Web)

Complete multi-platform Flutter implementation (`smart_byte`) of the **College Management System** featuring Student, Faculty, and College Admin workspaces, Riverpod state management, GoRouter navigation, repository-enforced RBAC (`lib/data/repository.dart`), Cloud Firestore + Firebase Auth + App Check + Cloud Functions, and an offline SQLite fallback (`SqliteRepo`).

## Modular Folder Architecture (`lib/`)
- `core/constants/app_constants.dart`: Brand constants, Firestore coordinates, security thresholds, routes.
- `core/theme/app_theme.dart`: Institutional Navy (`#102A43`) & Royal Blue (`#2563EB`) Light & Dark Material 3 themes.
- `core/routing/app_router.dart`: Role-aware GoRouter configuration.
- `core/security/`: `crypto_helper.dart`, `biometric_helper.dart`, `device_fingerprint.dart`, `session_guard.dart`.
- `models/`: `user_model.dart`, `student_model.dart`, `faculty_model.dart`, `admin_model.dart`, `security_models.dart`.
- `services/`: `auth_service.dart`, `otp_service.dart`, `firebase_service.dart`, `session_service.dart`, `device_service.dart`, `notification_service.dart`.
- `providers/`: `auth_provider.dart`, `student_provider.dart`, `faculty_provider.dart`, `admin_provider.dart`.
- `widgets/`: `custom_button.dart`, `custom_textfield.dart`, `loading_widget.dart`, `error_widget.dart`.
- `screens/`: Modular Student, Faculty, Admin, Welcome, Authentication, and `security/security_settings_screen.dart` workspaces.

## Provisioned Firebase Coordinates
- **Project ID**: `funky-drummer-kxjsq`
- **Firestore Database ID**: `ai-studio-collegemanagemen-71e65573-ab3d-49ed-983f-31f346c1ed4d`
- **Cloud Functions**: `../functions/index.js` (`issueMfaOtp`, `verifyMfaOtp`, `revokeUserSession`, `exportCollegeBackup`)

## Setup & Run (Android, iOS, Windows, Web)
1. Install Flutter SDK 3.19+ (Dart >= 3.3.0) and FlutterFire CLI (`dart pub global activate flutterfire_cli`).
2. Scaffold & configure Firebase:
   ```bash
   flutter create --platforms=android,ios,windows,web smart_byte
   cd smart_byte
   flutter pub get
   flutterfire configure --project=funky-drummer-kxjsq
   ```
3. In Firebase Console (`funky-drummer-kxjsq`):
   - Enable **Email/Password** and **Google** sign-in providers under **Authentication > Sign-in method**.
   - Enable **Firebase App Check** (Play Integrity / DeviceCheck / reCAPTCHA).
   - Deploy `firestore.rules`, `storage.rules`, and `functions/`:
     ```bash
     firebase deploy --only firestore:rules,storage,functions
     ```
4. Launch & test:
   ```bash
   flutter test
   flutter analyze
   flutter run
   ```

## Security & Role Access
- **Students**: Register Number + Password (+ OTP/3-field verification when required), strictly scoped to their own attendance, results, fees (view-only), and schedule.
- **Faculty**: Staff ID + Password + OTP + optional Biometric verification, scoped to assigned classes/departments and allowed modules.
- **Admin**: Admin ID + Strong Password + Mandatory MFA OTP + Device Verification, full institutional governance, account lock/disable controls, active session revocation, and backup export.
