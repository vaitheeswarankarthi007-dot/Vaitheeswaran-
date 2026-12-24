# SMART BYTE — Database Schema & Security Architecture

Smart Byte operates with **dual-mode persistence**:
1. **Local Campus Database** (`SQLite` via `better-sqlite3` on Express API `/api/*`, plus on-device `sqflite` in Flutter).
2. **Cloud Campus Database** (`Cloud Firestore` + `Firebase Authentication` on Firebase Project `funky-drummer-kxjsq`, Database ID `ai-studio-collegemanagemen-71e65573-ab3d-49ed-983f-31f346c1ed4d`).

---

## 1. Relational SQLite Schema (36 Tables)

All relational tables live in `smartbyte.db` (configured in `src/backend/database.ts`, schema versioned across migrations `v1`, `v2`, `v3`) with `PRAGMA foreign_keys = ON` and `WAL` journaling mode.

### Institutional Hierarchy & Identity
| Table | Purpose | Key Columns & Scoping |
|---|---|---|
| `schema_migrations` | Ordered schema migration ledger | `version`, `applied_at` |
| `colleges` | Registered campus institutions | `id`, `name`, `code` |
| `departments` | Academic departments per college | `id`, `college_id`, `name`, `code`, `hod_name` |
| `users` | Auth accounts (Student / Faculty / Admin) | `id`, `role`, `college_id`, `department_id`, `ref_id`, `mobile`, `password_hash`, `salt`, `status` |
| `faculty` | Faculty roster & permissions | `id`, `college_id`, `department_id`, `staff_id`, `name`, `mobile`, `is_advisor`, `advisor_section`, `allowed_modules` |
| `students` | Student master records | `id`, `college_id`, `department_id`, `register_number`, `name`, `semester`, `academic_year`, `mobile`, `user_id` |

### Authentication, Sessions & Security
| Table | Purpose | Key Columns & Scoping |
|---|---|---|
| `otp_challenges` | Hashed 6-digit OTP verification challenges | `id`, `mobile`, `code_hash`, `purpose`, `expires_at`, `verified`, `attempts` |
| `device_sessions` | Active session registry (`HttpOnly` cookie + Bearer) | `id`, `user_id`, `token_hash`, `device_name`, `trusted`, `created_at`, `expires_at`, `revoked` |
| `security_policies` | Institutional password, OTP & session policies | `id`, `college_id`, `min_password_length`, `otp_expiry_minutes`, `max_failed_attempts`, `session_timeout_hours`, `mfa_required_roles` |
| `failed_logins` | Rate-limiting & lockout tracking | `id`, `identifier`, `role`, `ip`, `attempted_at` |
| `audit_log` | Immutable governance & mutation log | `id`, `college_id`, `actor_user_id`, `actor_role`, `action`, `target`, `details`, `created_at` |

### Attendance, Assessments, Fees & Leaves
| Table | Purpose | Key Columns & Scoping |
|---|---|---|
| `attendance_records` | Daily student attendance (`P`/`A`/`L`/`OD`/`HD`) | `id`, `college_id`, `department_id`, `student_id`, `date`, `status`, `marked_by` |
| `attendance_policies` | College minimum percentage & OD/HD weights | `id`, `college_id`, `min_percentage`, `od_counts_as_present`, `half_day_weight` |
| `subjects` | Course catalog by department & semester | `id`, `college_id`, `department_id`, `semester`, `code`, `title`, `credits` |
| `marks` | Assessment & internal marks ledger | `id`, `student_id`, `subject_code`, `assessment`, `marks`, `max_marks`, `updated_by` |
| `arrears` | Pending & cleared arrear tracking | `id`, `student_id`, `subject_code`, `status`, `updated_at` |
| `fees` | Student semester fee totals & due dates | `id`, `student_id`, `total`, `paid`, `due_date`, `updated_at` |
| `fee_payments` | Receipt-level fee payment history | `id`, `student_id`, `amount`, `paid_on`, `note`, `recorded_by` |
| `leave_requests` | Student leave workflow & faculty approval | `id`, `student_id`, `from_date`, `to_date`, `reason`, `status`, `reviewed_by`, `reviewed_at` |

### Academics, Campus Operations & Templates
| Table | Purpose | Key Columns & Scoping |
|---|---|---|
| `announcements` | College-wide & department circulars | `id`, `college_id`, `department_id`, `title`, `body`, `published_by`, `created_at` |
| `timetable` | Weekly class schedule slots | `id`, `college_id`, `department_id`, `semester`, `day`, `slot`, `subject_code`, `faculty_name`, `room` |
| `assignments` | Coursework & due dates | `id`, `college_id`, `department_id`, `semester`, `subject_code`, `title`, `description`, `due_date`, `attachment` |
| `materials` | Study notes & resource links | `id`, `college_id`, `department_id`, `semester`, `subject_code`, `title`, `file_type`, `file_name` |
| `exam_schedule` | CIA / Model / End-Semester exam timetable | `id`, `college_id`, `department_id`, `semester`, `exam_type`, `date`, `subject_code`, `session_slot` |
| `certificates` | Verified student academic certificates | `id`, `student_id`, `title`, `category`, `issued_on`, `issued_by` |
| `notifications` | User-scoped unread/read portal notifications | `id`, `user_id`, `title`, `body`, `category`, `read`, `created_at` |
| `calendar_events` | Academic calendar & holidays | `id`, `college_id`, `date`, `title`, `category` |
| `extra_info` | Custom student metadata entries | `id`, `student_id`, `label`, `value` |
| `report_templates` | Institutional report definitions & exports | `id`, `college_id`, `key`, `title`, `columns_json`, `updated_at` |
| `campus_tasks` | Action items assigned to faculty/admin | `id`, `college_id`, `assignee_user_id`, `title`, `status`, `due_date` |
| `disciplinary_logs` | Academic/conduct advisory records | `id`, `student_id`, `incident`, `action_taken`, `recorded_by`, `created_at` |
| `scholarships` | Scholarship & fee concession records | `id`, `student_id`, `scheme`, `amount`, `status` |
| `library_loans` | Book circulation tracking | `id`, `student_id`, `book_title`, `issued_on`, `due_on`, `returned` |
| `hostel_records` | Hostel room & mess allocation | `id`, `student_id`, `block`, `room_no`, `status` |
| `transport_passes` | Bus route & pass verification | `id`, `student_id`, `route_name`, `stop_name`, `valid_until` |
| `placement_drives` | Campus recruitment & eligibility drives | `id`, `college_id`, `company`, `role_title`, `drive_date`, `min_cgpa` |

---

## 2. Cloud Firestore Collections (`funky-drummer-kxjsq`)

Configured in `firebase-applet-config.json` and `firestore.rules`:
- **`users/{uid}`**: Signed-in Firebase / Google Auth profile, `role`, `collegeId`, `departmentId`, `staffId`, `registerNumber`, `verified`.
- **`colleges/{collegeId}`**: Institutional metadata & academic attendance rules.
- **`colleges/{collegeId}/departments/{deptId}`**: Department code, HOD, and advisor assignments.
- **`students/{studentId}`**: Student academic profile, linked advisor/HOD, fees ledger (`total`, `paid`, `due`), attendance summary, marks, and arrears.
- **`announcements/{docId}`**: Campus & department news feeds.
- **`leaveRequests/{docId}`**: Student leave submissions and staff approvals.
- **`auditLogs/{docId}`**: Cloud governance trail.

---

## 3. Multi-Layer Security Controls

1. **Authentication & Password Hashing**: Per-user random 16-byte cryptographic salt with `PBKDF2-SHA256` (`100,000` iterations in Node.js; password hashes, salts, and raw OTP hashes are never serialized in API responses).
2. **Session Transport**: `HttpOnly`, `SameSite=Lax` signed session cookies plus short-lived in-memory Bearer token (`localStorage` never stores JWT/session secrets).
3. **Admin MFA & Student 3-Factor Campus Check**: Admin sign-in requires MFA OTP challenge verification; Student self-registration validates Register Number + Class Advisor + Department + HOD against institutional records.
4. **Role-Based Access Control (RBAC)**: Strict Express middleware (`authMiddleware`, `requireRole(...)`) and Firestore Security Rules enforce `college_id` / `department_id` / `student_id` scoping on every read and write.
5. **Admin Live Inspector**: Admins can inspect all 36 SQLite tables and live row counts directly in the **Database & Security** tab via `GET /api/admin/database-info` without exposing sensitive secret columns.
