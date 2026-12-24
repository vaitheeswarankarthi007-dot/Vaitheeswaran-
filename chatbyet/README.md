# CHATBYET – Smart College Management Platform

Multi-platform **Flutter** (Android, Windows Desktop, iOS) + **HTML/CSS/JS + Supabase PostgreSQL** college management platform implementing all four core modules and six institutional roles.

## Included Modules
1. **Hostel / Day Scholar Management**: Student category selection (`Hostel` vs `Day Scholar`), hostel name, block and room allocation, hostel outpass/leave requests & approvals, day scholar bus routes & boarding stops, and student-wise management.
2. **Digital ID Card**: Student photo, name, register number, department, year & section, college crest, cryptographic QR payload generation & verification, and PDF/Print export.
3. **Alumni Meet**: Alumni registration & login, graduation year & department profile management, alumni reunion event creation, RSVP registration, reunion announcements, and photo gallery.
4. **Smart Timetable**: Monday–Saturday schedule, subject code & name, faculty assignment, classroom & laboratory badges, period timings, timetable update notifications, and Student-wise / Faculty-wise views.

## Supported Roles
- `super_admin` (Super Admin)
- `principal` (Principal)
- `hod` (HOD)
- `staff` (Staff)
- `student` (Student)
- `alumni` (Alumni)

## Project Layout
```
chatbyet/
├── lib/
│   ├── main.dart
│   ├── config/
│   ├── models/
│   ├── services/
│   ├── screens/
│   │   ├── login/
│   │   ├── dashboard/
│   │   ├── hostel/
│   │   ├── digital_id/
│   │   ├── alumni/
│   │   └── timetable/
│   ├── widgets/
│   └── providers/
├── web_supabase/
│   ├── index.html
│   ├── styles.css
│   ├── supabase-config.js
│   └── app.js
├── supabase/
│   └── schema.sql
├── assets/
└── test/
```

## Setup Instructions
1. Install Flutter stable SDK and verify with `flutter doctor`.
2. Create a Supabase project at [supabase.com](https://supabase.com).
3. Run `supabase/schema.sql` in the **Supabase SQL Editor** (provisions tables, RLS policies for all 6 roles, Storage buckets `id-photos` & `alumni-gallery`, triggers, and Realtime).
4. In `lib/main.dart` (and `lib/config/app_config.dart`) replace:
   - `YOUR_SUPABASE_PROJECT_URL`
   - `YOUR_SUPABASE_ANON_KEY`
5. Install Dart dependencies:
   ```bash
   flutter pub get
   ```
6. Run unit tests:
   ```bash
   flutter test
   ```
7. Launch on target platform:
   - Android APK: `flutter build apk --release`
   - Windows Desktop: `flutter build windows --release` (requires Visual Studio Desktop C++ workload)
   - iOS: `flutter build ios --release` (requires macOS & Xcode)
8. For standalone Web (HTML/CSS/JS + Supabase), configure `web_supabase/supabase-config.js` and serve `web_supabase/`.
