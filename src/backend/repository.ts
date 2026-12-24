import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import {
  generateOtpCode,
  generateSessionId,
  hashPassword,
  hashOtp,
  newSalt,
  verifyPassword,
} from './security';
import { ALL_FACULTY_MODULES, type FacultyModule } from './seed';
import {
  buildDigitalIdPayload,
  parseAndVerifyDigitalIdPayload,
  validateHostelProfileInput,
} from '../lib/chatbyetLogic';

export interface Session {
  userId: number;
  role: 'student' | 'faculty' | 'admin';
  collegeId: number;
  departmentId: number | null;
  refId: number | null;
  name: string;
  sessionId?: string;
  tokenVersion?: number;
}

export interface DeviceContext {
  deviceId?: string;
  deviceName?: string;
  deviceType?: string;
  appVersion?: string;
  rememberDevice?: boolean;
}

export type LoginResult =
  | {
      status: 'authenticated';
      session: Session;
      sessionId: string;
      expiresAt: number;
    }
  | {
      status: 'mfa_required';
      challengeId: number;
      maskedMobile: string;
      requiresDeviceVerification: boolean;
      role: 'student' | 'faculty' | 'admin';
      demoOtp?: string;
    }
  | {
      status: 'error';
      errorCode: string;
      error: string;
      httpStatus: number;
    };

export interface AttendancePolicy {
  leaveCountsAsPresent: boolean;
  odCountsAsPresent: boolean;
  halfDayWeight: number;
}

export class AccessDenied extends Error {
  constructor(message = 'Access denied') {
    super(message);
    this.name = 'AccessDenied';
  }
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function ymd(d: Date): string {
  return `${d.getFullYear().toString().padStart(4, '0')}-${(d.getMonth() + 1)
    .toString()
    .padStart(2, '0')}-${d.getDate().toString().padStart(2, '0')}`;
}

export function computeAttendanceStats(
  recs: Array<{ date: string; status: string }>,
  policy: AttendancePolicy
) {
  let present = 0;
  let absent = 0;
  let leave = 0;
  let od = 0;
  let halfDay = 0;

  for (const r of recs) {
    if (r.status === 'P') present++;
    else if (r.status === 'A') absent++;
    else if (r.status === 'L') leave++;
    else if (r.status === 'OD') od++;
    else if (r.status === 'HD') halfDay++;
  }

  const total = recs.length;
  const effectivePresent =
    present +
    (policy.leaveCountsAsPresent ? leave : 0) +
    (policy.odCountsAsPresent ? od : 0) +
    halfDay * policy.halfDayWeight;

  const pct = total === 0 ? 0 : (effectivePresent * 100) / total;
  const todayStr = ymd(new Date());
  const todayRec = recs.find((r) => r.date === todayStr);

  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthBuckets = new Map<string, { ym: string; present: number; total: number }>();
  for (const r of recs) {
    const ym = r.date.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(ym)) continue;
    const cur = monthBuckets.get(ym) ?? { ym, present: 0, total: 0 };
    cur.total += 1;
    if (
      r.status === 'P' ||
      (policy.leaveCountsAsPresent && r.status === 'L') ||
      (policy.odCountsAsPresent && r.status === 'OD')
    ) {
      cur.present += 1;
    } else if (r.status === 'HD') {
      cur.present += policy.halfDayWeight;
    }
    monthBuckets.set(ym, cur);
  }
  const monthly = [...monthBuckets.values()]
    .sort((a, b) => a.ym.localeCompare(b.ym))
    .slice(-6)
    .map((m) => {
      const monthIdx = Number(m.ym.slice(5, 7)) - 1;
      return {
        month: monthNames[monthIdx] ?? m.ym,
        pct: m.total === 0 ? 0 : Math.round((m.present * 1000) / m.total) / 10,
        present: m.present,
        total: m.total,
      };
    });

  return {
    total,
    present,
    absent,
    leave,
    od,
    halfDay,
    effectivePresent,
    pct,
    today: todayRec ? todayRec.status : null,
    policy,
    monthly,
    recent: recs.slice(0, 30),
  };
}

export interface ImportRowPreview {
  rowNumber: number;
  registerNumber: string;
  name: string;
  semester: number;
  academicYear: string;
  mobile: string;
  email: string;
  sectionName: string;
  status: 'new' | 'duplicate' | 'error';
  errors: string[];
  existingStudentId?: number;
}

export interface ImportPreviewResult {
  totalRows: number;
  validNewCount: number;
  duplicateCount: number;
  errorCount: number;
  rows: ImportRowPreview[];
}

export type DuplicateMode = 'insert_only' | 'update_existing' | 'skip_duplicates';

export const REPORT_TEMPLATES: Record<string, { title: string; fields: string[] }> = {
  students: {
    title: 'Student Information',
    fields: ['Register No', 'Name', 'Department', 'Section', 'Semester', 'Academic Year', 'Mobile', 'Email'],
  },
  attendance_daily: {
    title: 'Daily Attendance',
    fields: ['Register No', 'Name', 'Department', 'Date', 'Status'],
  },
  attendance_pct: {
    title: 'Attendance Percentage',
    fields: ['Register No', 'Name', 'Department', 'Working Days', 'Present', 'Absent', 'Leave', 'OD', 'Half-Day', 'Percentage'],
  },
  fees: {
    title: 'Fees Details',
    fields: ['Register No', 'Name', 'Department', 'Academic Year', 'Total', 'Paid', 'Pending', 'Due Date'],
  },
  arrears: {
    title: 'Arrear Details',
    fields: ['Register No', 'Name', 'Department', 'Subject Code', 'Subject', 'Semester', 'Status'],
  },
  marks: {
    title: 'Internal Marks',
    fields: ['Register No', 'Name', 'Subject Code', 'Subject', 'Assessment', 'Marks', 'Max Marks', 'Grade'],
  },
  semester_results: {
    title: 'Semester Results',
    fields: ['Register No', 'Name', 'Subject Code', 'Subject', 'Marks', 'Max Marks', 'Grade', 'Result'],
  },
  exam_timetable: {
    title: 'Exam Timetable',
    fields: ['Department', 'Semester', 'Exam Type', 'Date', 'Session', 'Subject Code', 'Subject', 'Room'],
  },
  student_list: {
    title: 'Student List',
    fields: ['Register No', 'Name', 'Department', 'Semester', 'Registration Status'],
  },
  staff_details: {
    title: 'Staff Details',
    fields: ['Staff ID', 'Name', 'Department', 'Mobile', 'Class Advisor', 'Account Status'],
  },
  department_details: {
    title: 'Department Details',
    fields: ['Code', 'Department Name', 'HOD', 'Faculty Count', 'Student Count'],
  },
  custom_report: {
    title: 'Custom Report',
    fields: ['Register No', 'Name', 'Department', 'Semester', 'Attendance %', 'Pending Fees', 'Pending Arrears'],
  },
};

export class CollegeRepository {
  constructor(private readonly db: DatabaseSync) {}

  private withTx<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private requireStaff(s: Session): void {
    if (s.role !== 'faculty' && s.role !== 'admin') {
      throw new AccessDenied('Staff credentials required.');
    }
  }

  private requireAdmin(s: Session): void {
    if (s.role !== 'admin') {
      throw new AccessDenied('Only the College Admin can perform this action.');
    }
  }

  private requireStudent(s: Session): number {
    if (s.role !== 'student' || s.refId == null) {
      throw new AccessDenied('Student session required.');
    }
    return s.refId;
  }

  private requireModule(s: Session, mod: FacultyModule): void {
    this.requireStaff(s);
    if (s.role === 'admin') return;
    if (s.refId == null) throw new AccessDenied('Faculty profile missing.');
    const row = this.db
      .prepare(`SELECT allowed FROM faculty_permissions WHERE faculty_id = ? AND module_key = ?`)
      .get(s.refId, mod) as { allowed: number } | undefined;
    if (!row || row.allowed !== 1) {
      throw new AccessDenied(`Module permission "${mod}" has not been granted to your account.`);
    }
  }

  private scopedStudent(s: Session, studentId: number): Record<string, SQLInputValue> {
    this.requireStaff(s);
    let row: Record<string, SQLInputValue> | undefined;
    if (s.role === 'faculty') {
      row = this.db
        .prepare(`SELECT * FROM students WHERE id = ? AND college_id = ? AND department_id = ?`)
        .get(studentId, s.collegeId, s.departmentId) as Record<string, SQLInputValue> | undefined;
    } else {
      row = this.db
        .prepare(`SELECT * FROM students WHERE id = ? AND college_id = ?`)
        .get(studentId, s.collegeId) as Record<string, SQLInputValue> | undefined;
    }
    if (!row) {
      throw new AccessDenied('Student is outside your assigned college or department.');
    }
    return row;
  }

  private audit(
    s: Session,
    action: string,
    targetType: string | null,
    targetId: number | null,
    detail: string
  ): void {
    this.db
      .prepare(
        `INSERT INTO audit_logs(college_id, actor_user_id, action, target_type, target_id, detail, ts)
         VALUES(?, ?, ?, ?, ?, ?, ?)`
      )
      .run(s.collegeId, s.userId, action, targetType, targetId, detail, new Date().toISOString());
  }

  getAttendancePolicy(collegeId: number): AttendancePolicy {
    const row = this.db
      .prepare(
        `SELECT leave_counts_as_present, od_counts_as_present, half_day_weight FROM college_settings WHERE college_id = ?`
      )
      .get(collegeId) as
      | { leave_counts_as_present: number; od_counts_as_present: number; half_day_weight: number }
      | undefined;

    if (!row) {
      return { leaveCountsAsPresent: false, odCountsAsPresent: true, halfDayWeight: 0.5 };
    }
    return {
      leaveCountsAsPresent: row.leave_counts_as_present === 1,
      odCountsAsPresent: row.od_counts_as_present === 1,
      halfDayWeight: Number(row.half_day_weight),
    };
  }

  // ------------------------- PUBLIC DISCOVERY -------------------------
  colleges() {
    return this.db
      .prepare(`SELECT id, name, code, address, status FROM colleges WHERE status = 'active' ORDER BY name`)
      .all();
  }

  departments(collegeId: number) {
    return this.db
      .prepare(`SELECT id, college_id, name, code, hod_name FROM departments WHERE college_id = ? ORDER BY name`)
      .all(collegeId);
  }

  // ------------------------- AUTH, LOCKOUTS, MFA, SESSIONS & OTP -------------------------
  private getSecurityPolicy(collegeId: number) {
    const row = this.db
      .prepare(
        `SELECT allow_student_registration, session_timeout_minutes, max_login_attempts, lockout_minutes, require_student_otp, require_faculty_device_check, last_backup_at
         FROM college_settings WHERE college_id = ?`
      )
      .get(collegeId) as
      | {
          allow_student_registration: number;
          session_timeout_minutes: number;
          max_login_attempts: number;
          lockout_minutes: number;
          require_student_otp: number;
          require_faculty_device_check: number;
          last_backup_at: string | null;
        }
      | undefined;

    return {
      allowStudentRegistration: row ? row.allow_student_registration === 1 : true,
      sessionTimeoutMinutes: row?.session_timeout_minutes ?? 720,
      maxLoginAttempts: row?.max_login_attempts ?? 5,
      lockoutMinutes: row?.lockout_minutes ?? 15,
      requireStudentOtp: row ? row.require_student_otp === 1 : false,
      requireFacultyDeviceCheck: row ? row.require_faculty_device_check === 1 : false,
      lastBackupAt: row?.last_backup_at ?? null,
    };
  }

  private resolveUserByIdentifier(identifier: string, role: 'student' | 'faculty' | 'admin') {
    const cleanId = identifier.trim();
    const upperId = cleanId.toUpperCase();
    type UserRow = {
      id: number;
      role: 'student' | 'faculty' | 'admin';
      college_id: number;
      department_id: number | null;
      mobile: string;
      display_name: string;
      password_hash: string;
      salt: string;
      status: string;
      ref_id: number | null;
      mfa_enabled: number;
      biometric_enabled: number;
      token_version: number;
      failed_attempts: number;
      locked_until: number | null;
      admin_code: string | null;
    };

    let u = this.db
      .prepare(
        `SELECT id, role, college_id, department_id, mobile, display_name, password_hash, salt, status, ref_id, mfa_enabled, biometric_enabled, token_version, failed_attempts, locked_until, admin_code
         FROM users WHERE mobile = ? AND role = ?`
      )
      .get(cleanId, role) as UserRow | undefined;

    if (!u && role === 'student') {
      u = this.db
        .prepare(
          `SELECT u.id, u.role, u.college_id, u.department_id, u.mobile, u.display_name, u.password_hash, u.salt, u.status, u.ref_id, u.mfa_enabled, u.biometric_enabled, u.token_version, u.failed_attempts, u.locked_until, u.admin_code
           FROM users u
           JOIN students s ON s.id = u.ref_id
           WHERE UPPER(s.register_number) = ? AND u.role = 'student'`
        )
        .get(upperId) as UserRow | undefined;
    }

    if (!u && role === 'faculty') {
      u = this.db
        .prepare(
          `SELECT u.id, u.role, u.college_id, u.department_id, u.mobile, u.display_name, u.password_hash, u.salt, u.status, u.ref_id, u.mfa_enabled, u.biometric_enabled, u.token_version, u.failed_attempts, u.locked_until, u.admin_code
           FROM users u
           JOIN faculty f ON f.id = u.ref_id
           WHERE UPPER(f.staff_id) = ? AND u.role = 'faculty'`
        )
        .get(upperId) as UserRow | undefined;
    }

    if (!u && role === 'admin') {
      u = this.db
        .prepare(
          `SELECT id, role, college_id, department_id, mobile, display_name, password_hash, salt, status, ref_id, mfa_enabled, biometric_enabled, token_version, failed_attempts, locked_until, admin_code
           FROM users WHERE UPPER(COALESCE(admin_code, '')) = ? AND role = 'admin'`
        )
        .get(upperId) as UserRow | undefined;
    }

    return u;
  }

  private recordLoginHistory(params: {
    userId: number | null;
    identifier: string;
    role: string;
    deviceType: string;
    deviceName: string;
    appVersion: string;
    authResult: string;
    sessionId?: string | null;
    securityEvent?: string | null;
  }) {
    const now = new Date();
    const loginDate = ymd(now);
    const loginTime = now.toTimeString().slice(0, 8);
    this.db
      .prepare(
        `INSERT INTO login_history(user_id, identifier, role, login_date, login_time, device_type, device_name, app_version, auth_result, session_id, security_event, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.userId,
        params.identifier,
        params.role,
        loginDate,
        loginTime,
        params.deviceType,
        params.deviceName,
        params.appVersion,
        params.authResult,
        params.sessionId ?? null,
        params.securityEvent ?? null,
        now.toISOString()
      );
  }

  private logSecurityEvent(
    collegeId: number,
    userId: number | null,
    role: string | null,
    eventType: string,
    severity: 'info' | 'warning' | 'critical',
    description: string,
    deviceType?: string
  ) {
    this.db
      .prepare(
        `INSERT INTO security_events(college_id, user_id, role, event_type, severity, description, device_type, resolved, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .run(collegeId, userId, role, eventType, severity, description, deviceType ?? 'Web', new Date().toISOString());
  }

  private issueDeviceSession(
    u: {
      id: number;
      role: 'student' | 'faculty' | 'admin';
      college_id: number;
      department_id: number | null;
      ref_id: number | null;
      display_name: string;
      token_version: number;
    },
    identifier: string,
    device: DeviceContext,
    isTrusted: boolean,
    authResult: string,
    securityEvent?: string | null
  ): { session: Session; sessionId: string; expiresAt: number } {
    const policy = this.getSecurityPolicy(u.college_id);
    const now = Date.now();
    const expiresAt = now + policy.sessionTimeoutMinutes * 60 * 1000;
    const sessionId = generateSessionId();
    const deviceId = (device.deviceId || 'web-browser').slice(0, 64);
    const deviceName = (device.deviceName || 'Campus Web Browser').slice(0, 64);
    const deviceType = (device.deviceType || 'Web').slice(0, 32);
    const appVersion = (device.appVersion || '2.0.0').slice(0, 24);

    this.db
      .prepare(
        `INSERT INTO device_sessions(session_id, user_id, role, device_id, device_name, device_type, app_version, is_trusted, status, created_at, expires_at, last_active_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
      )
      .run(sessionId, u.id, u.role, deviceId, deviceName, deviceType, appVersion, isTrusted ? 1 : 0, now, expiresAt, now);

    if (device.rememberDevice) {
      this.db
        .prepare(
          `INSERT INTO trusted_devices(user_id, device_id, device_name, device_type, verified_at, status)
           VALUES(?, ?, ?, ?, ?, 'trusted')
           ON CONFLICT(user_id, device_id) DO UPDATE SET device_name = excluded.device_name, device_type = excluded.device_type, verified_at = excluded.verified_at, status = 'trusted'`
        )
        .run(u.id, deviceId, deviceName, deviceType, new Date(now).toISOString());
    }

    this.recordLoginHistory({
      userId: u.id,
      identifier,
      role: u.role,
      deviceType,
      deviceName,
      appVersion,
      authResult,
      sessionId,
      securityEvent: securityEvent ?? null,
    });

    const session: Session = {
      userId: u.id,
      role: u.role,
      collegeId: u.college_id,
      departmentId: u.department_id,
      refId: u.ref_id,
      name: u.display_name,
      sessionId,
      tokenVersion: u.token_version,
    };
    return { session, sessionId, expiresAt };
  }

  beginLogin(params: {
    identifier: string;
    password: string;
    role: 'student' | 'faculty' | 'admin';
    device?: DeviceContext;
  }): LoginResult {
    const cleanId = params.identifier.trim();
    const device = params.device ?? {};
    const deviceId = (device.deviceId || 'web-browser').slice(0, 64);
    const deviceName = (device.deviceName || 'Campus Web Browser').slice(0, 64);
    const deviceType = (device.deviceType || 'Web').slice(0, 32);
    const appVersion = (device.appVersion || '2.0.0').slice(0, 24);
    const now = Date.now();

    const attemptKey = cleanId.toUpperCase();
    const attemptRow = this.db
      .prepare(`SELECT failed_count, locked_until FROM login_attempts WHERE identifier = ? AND role = ?`)
      .get(attemptKey, params.role) as { failed_count: number; locked_until: number | null } | undefined;

    if (attemptRow?.locked_until && attemptRow.locked_until > now) {
      const minsLeft = Math.max(1, Math.ceil((attemptRow.locked_until - now) / 60000));
      return {
        status: 'error',
        errorCode: 'Account Locked',
        error: `Account Locked due to multiple failed attempts. Try again in ${minsLeft} min.`,
        httpStatus: 423,
      };
    }

    const u = this.resolveUserByIdentifier(cleanId, params.role);
    if (!u) {
      const notFoundMsg =
        params.role === 'student'
          ? 'Invalid Register Number'
          : params.role === 'faculty'
            ? 'Invalid Faculty ID'
            : 'Unauthorized Access';
      this.recordLoginHistory({
        userId: null,
        identifier: cleanId,
        role: params.role,
        deviceType,
        deviceName,
        appVersion,
        authResult: 'FAILED_UNKNOWN_ID',
        securityEvent: notFoundMsg,
      });
      return {
        status: 'error',
        errorCode: notFoundMsg,
        error: `${notFoundMsg}. Verify your ID and selected portal role.`,
        httpStatus: 401,
      };
    }

    if (u.status === 'disabled') {
      this.recordLoginHistory({
        userId: u.id,
        identifier: cleanId,
        role: u.role,
        deviceType,
        deviceName,
        appVersion,
        authResult: 'BLOCKED_DISABLED',
        securityEvent: 'Account Disabled',
      });
      return {
        status: 'error',
        errorCode: 'Account Disabled',
        error: 'Account Disabled. Contact your College Administrator.',
        httpStatus: 403,
      };
    }

    if (u.status === 'locked' || (u.locked_until && u.locked_until > now)) {
      const minsLeft = u.locked_until ? Math.max(1, Math.ceil((u.locked_until - now) / 60000)) : 15;
      return {
        status: 'error',
        errorCode: 'Account Locked',
        error: `Account Locked. Try again in ${minsLeft} min or contact Admin.`,
        httpStatus: 423,
      };
    }

    const policy = this.getSecurityPolicy(u.college_id);
    if (!verifyPassword(u.salt, params.password, u.password_hash)) {
      const nextCount = (u.failed_attempts ?? 0) + 1;
      const shouldLock = nextCount >= policy.maxLoginAttempts;
      const lockUntil = shouldLock ? now + policy.lockoutMinutes * 60 * 1000 : null;

      this.db
        .prepare(`UPDATE users SET failed_attempts = ?, locked_until = ? WHERE id = ?`)
        .run(nextCount, lockUntil, u.id);
      this.db
        .prepare(
          `INSERT INTO login_attempts(identifier, role, failed_count, locked_until, last_attempt_at)
           VALUES(?, ?, ?, ?, ?)
           ON CONFLICT(identifier, role) DO UPDATE SET failed_count = excluded.failed_count, locked_until = excluded.locked_until, last_attempt_at = excluded.last_attempt_at`
        )
        .run(attemptKey, params.role, nextCount, lockUntil, now);

      this.recordLoginHistory({
        userId: u.id,
        identifier: cleanId,
        role: u.role,
        deviceType,
        deviceName,
        appVersion,
        authResult: shouldLock ? 'LOCKED_AFTER_ATTEMPTS' : 'FAILED_PASSWORD',
        securityEvent: shouldLock ? 'Account Locked' : `Failed attempt ${nextCount}/${policy.maxLoginAttempts}`,
      });

      if (shouldLock) {
        this.logSecurityEvent(
          u.college_id,
          u.id,
          u.role,
          'account_locked',
          'warning',
          `Account temporarily locked after ${nextCount} failed password attempts.`,
          deviceType
        );
        return {
          status: 'error',
          errorCode: 'Account Locked',
          error: `Account Locked for ${policy.lockoutMinutes} minutes after ${nextCount} failed attempts.`,
          httpStatus: 423,
        };
      }

      const remaining = policy.maxLoginAttempts - nextCount;
      return {
        status: 'error',
        errorCode: 'Incorrect Password',
        error: `Incorrect Password. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining before lockout.`,
        httpStatus: 401,
      };
    }

    // Valid password -> reset attempt counters
    this.db.prepare(`UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?`).run(u.id);
    this.db.prepare(`DELETE FROM login_attempts WHERE identifier = ? AND role = ?`).run(attemptKey, params.role);

    const trustedRow = this.db
      .prepare(`SELECT status FROM trusted_devices WHERE user_id = ? AND device_id = ? AND status = 'trusted'`)
      .get(u.id, deviceId) as { status: string } | undefined;
    const isTrusted = Boolean(trustedRow);

    const needsMfa =
      u.role === 'admin' ||
      u.mfa_enabled === 1 ||
      (u.role === 'student' && policy.requireStudentOtp && !isTrusted) ||
      (u.role === 'faculty' && policy.requireFacultyDeviceCheck && !isTrusted);

    if (needsMfa) {
      const code = generateOtpCode();
      const salt = newSalt();
      const otpHash = hashOtp(salt, code);
      const expiresAt = now + 5 * 60 * 1000;
      const res = this.db
        .prepare(
          `INSERT INTO mfa_challenges(user_id, role, device_id, otp_hash, salt, expires_at) VALUES(?, ?, ?, ?, ?, ?)`
        )
        .run(u.id, u.role, deviceId, otpHash, salt, expiresAt);

      if (!isTrusted) {
        this.logSecurityEvent(
          u.college_id,
          u.id,
          u.role,
          'unrecognized_device_mfa',
          u.role === 'admin' ? 'warning' : 'info',
          `Device verification + OTP challenge triggered on ${deviceName} (${deviceType}).`,
          deviceType
        );
      }

      const maskedMobile = u.mobile.length >= 4 ? `******${u.mobile.slice(-4)}` : 'Registered Mobile';
      const smsConfigured = Boolean(process.env.SMS_WEBHOOK_URL);
      return {
        status: 'mfa_required',
        challengeId: Number(res.lastInsertRowid),
        maskedMobile,
        requiresDeviceVerification: !isTrusted,
        role: u.role,
        ...(smsConfigured ? {} : { demoOtp: code }),
      };
    }

    const issued = this.issueDeviceSession(
      u,
      cleanId,
      device,
      isTrusted || Boolean(device.rememberDevice),
      'SUCCESS',
      isTrusted ? 'Trusted device sign-in' : null
    );
    return { status: 'authenticated', ...issued };
  }

  completeMfaLogin(params: { challengeId: number; otpCode: string; device?: DeviceContext }): LoginResult {
    const ch = this.db
      .prepare(`SELECT * FROM mfa_challenges WHERE id = ?`)
      .get(params.challengeId) as
      | {
          id: number;
          user_id: number;
          role: 'student' | 'faculty' | 'admin';
          device_id: string;
          otp_hash: string;
          salt: string;
          expires_at: number;
          attempts: number;
          consumed: number;
        }
      | undefined;

    if (!ch || ch.consumed === 1 || ch.expires_at < Date.now()) {
      return {
        status: 'error',
        errorCode: 'OTP Expired',
        error: 'OTP Expired. Please request a fresh verification challenge.',
        httpStatus: 400,
      };
    }
    if (ch.attempts >= 5) {
      return {
        status: 'error',
        errorCode: 'Account Locked',
        error: 'Too many incorrect OTP attempts. Start sign-in again.',
        httpStatus: 423,
      };
    }

    if (hashOtp(ch.salt, params.otpCode.trim()) !== ch.otp_hash) {
      this.db.prepare(`UPDATE mfa_challenges SET attempts = attempts + 1 WHERE id = ?`).run(ch.id);
      return {
        status: 'error',
        errorCode: 'OTP Incorrect',
        error: 'OTP Incorrect. Check the 6-digit verification code and try again.',
        httpStatus: 401,
      };
    }

    const u = this.db
      .prepare(
        `SELECT id, role, college_id, department_id, ref_id, display_name, status, token_version, mobile
         FROM users WHERE id = ?`
      )
      .get(ch.user_id) as
      | {
          id: number;
          role: 'student' | 'faculty' | 'admin';
          college_id: number;
          department_id: number | null;
          ref_id: number | null;
          display_name: string;
          status: string;
          token_version: number;
          mobile: string;
        }
      | undefined;

    if (!u || u.status !== 'active') {
      return {
        status: 'error',
        errorCode: 'Account Disabled',
        error: 'Account Disabled or unavailable.',
        httpStatus: 403,
      };
    }

    this.db.prepare(`UPDATE mfa_challenges SET consumed = 1 WHERE id = ?`).run(ch.id);

    const device = { ...(params.device ?? {}), rememberDevice: params.device?.rememberDevice ?? true };
    const issued = this.issueDeviceSession(u, u.mobile, device, true, 'SUCCESS_MFA', 'MFA & Device Verified');
    return { status: 'authenticated', ...issued };
  }

  login(identifier: string, password: string, role: 'student' | 'faculty' | 'admin'): Session | null {
    const u = this.resolveUserByIdentifier(identifier, role);
    if (!u || u.status !== 'active') return null;
    if (u.locked_until && u.locked_until > Date.now()) return null;
    if (!verifyPassword(u.salt, password, u.password_hash)) return null;
    const issued = this.issueDeviceSession(
      u,
      identifier.trim(),
      { deviceId: 'direct-api', deviceName: 'Programmatic Session', deviceType: 'API' },
      true,
      'SUCCESS',
      null
    );
    return issued.session;
  }

  verifyActiveSession(payload: {
    userId: number;
    role: 'student' | 'faculty' | 'admin';
    collegeId: number;
    departmentId: number | null;
    refId: number | null;
    name: string;
    sessionId?: string;
    tokenVersion?: number;
  }): Session | null {
    const u = this.db
      .prepare(`SELECT id, status, token_version FROM users WHERE id = ?`)
      .get(payload.userId) as { id: number; status: string; token_version: number } | undefined;
    if (!u || u.status !== 'active') return null;
    if (payload.tokenVersion != null && u.token_version !== payload.tokenVersion) return null;

    if (payload.sessionId) {
      const ds = this.db
        .prepare(`SELECT status, expires_at FROM device_sessions WHERE session_id = ? AND user_id = ?`)
        .get(payload.sessionId, payload.userId) as { status: string; expires_at: number } | undefined;
      if (!ds || ds.status !== 'active') return null;
      if (ds.expires_at < Date.now()) {
        this.db.prepare(`UPDATE device_sessions SET status = 'expired' WHERE session_id = ?`).run(payload.sessionId);
        return null;
      }
      this.db.prepare(`UPDATE device_sessions SET last_active_at = ? WHERE session_id = ?`).run(Date.now(), payload.sessionId);
    }

    return {
      userId: payload.userId,
      role: payload.role,
      collegeId: payload.collegeId,
      departmentId: payload.departmentId,
      refId: payload.refId,
      name: payload.name,
      sessionId: payload.sessionId,
      tokenVersion: u.token_version,
    };
  }

  logoutSession(sessionId?: string) {
    if (!sessionId) return;
    this.db.prepare(`UPDATE device_sessions SET status = 'revoked' WHERE session_id = ?`).run(sessionId);
  }

  getSecurityOverview(s: Session) {
    const u = this.db
      .prepare(
        `SELECT mfa_enabled, biometric_enabled, privacy_hide_contact, security_alerts_enabled, role, mobile, display_name
         FROM users WHERE id = ?`
      )
      .get(s.userId) as {
      mfa_enabled: number;
      biometric_enabled: number;
      privacy_hide_contact: number;
      security_alerts_enabled: number;
      role: string;
      mobile: string;
      display_name: string;
    };

    const sessions = this.db
      .prepare(
        `SELECT session_id, device_id, device_name, device_type, app_version, is_trusted, status, created_at, expires_at, last_active_at
         FROM device_sessions WHERE user_id = ? ORDER BY last_active_at DESC LIMIT 20`
      )
      .all(s.userId) as Array<Record<string, any>>;

    const trustedDevices = this.db
      .prepare(`SELECT id, device_id, device_name, device_type, verified_at, status FROM trusted_devices WHERE user_id = ? ORDER BY id DESC`)
      .all(s.userId);

    const loginHistory = this.db
      .prepare(
        `SELECT id, user_id, role, login_date, login_time, device_type, device_name, app_version, auth_result, session_id, security_event
         FROM login_history WHERE user_id = ? ORDER BY id DESC LIMIT 40`
      )
      .all(s.userId);

    return {
      mfaEnabled: u.role === 'admin' ? true : u.mfa_enabled === 1,
      mfaMandatory: u.role === 'admin',
      biometricEnabled: u.biometric_enabled === 1,
      privacyHideContact: u.privacy_hide_contact === 1,
      securityAlertsEnabled: u.security_alerts_enabled === 1,
      maskedMobile: u.mobile.length >= 4 ? `******${u.mobile.slice(-4)}` : u.mobile,
      currentSessionId: s.sessionId ?? null,
      sessions: sessions.map((row) => ({
        ...row,
        isCurrent: row.session_id === s.sessionId,
      })),
      trustedDevices,
      loginHistory,
    };
  }

  updateSecurityPreferences(
    s: Session,
    prefs: { mfaEnabled?: boolean; biometricEnabled?: boolean; privacyHideContact?: boolean; securityAlertsEnabled?: boolean }
  ) {
    const u = this.db
      .prepare(`SELECT mfa_enabled, biometric_enabled, privacy_hide_contact, security_alerts_enabled FROM users WHERE id = ?`)
      .get(s.userId) as {
      mfa_enabled: number;
      biometric_enabled: number;
      privacy_hide_contact: number;
      security_alerts_enabled: number;
    };

    const nextMfa = s.role === 'admin' ? 1 : prefs.mfaEnabled !== undefined ? (prefs.mfaEnabled ? 1 : 0) : u.mfa_enabled;
    const nextBio = prefs.biometricEnabled !== undefined ? (prefs.biometricEnabled ? 1 : 0) : u.biometric_enabled;
    const nextPriv = prefs.privacyHideContact !== undefined ? (prefs.privacyHideContact ? 1 : 0) : u.privacy_hide_contact;
    const nextAlerts =
      prefs.securityAlertsEnabled !== undefined ? (prefs.securityAlertsEnabled ? 1 : 0) : u.security_alerts_enabled;

    this.withTx(() => {
      this.db
        .prepare(
          `UPDATE users SET mfa_enabled = ?, biometric_enabled = ?, privacy_hide_contact = ?, security_alerts_enabled = ? WHERE id = ?`
        )
        .run(nextMfa, nextBio, nextPriv, nextAlerts, s.userId);
      this.audit(
        s,
        'security.preferences',
        'user',
        s.userId,
        `mfa=${nextMfa} bio=${nextBio} privacy=${nextPriv} alerts=${nextAlerts}`
      );
    });
  }

  trustOrRevokeDevice(s: Session, deviceId: string, action: 'trust' | 'revoke') {
    const cleanDev = deviceId.trim();
    if (!cleanDev) throw new ValidationError('Device ID is required.');
    this.withTx(() => {
      if (action === 'revoke') {
        this.db.prepare(`UPDATE trusted_devices SET status = 'revoked' WHERE user_id = ? AND device_id = ?`).run(s.userId, cleanDev);
        this.db
          .prepare(`UPDATE device_sessions SET status = 'revoked' WHERE user_id = ? AND device_id = ? AND status = 'active'`)
          .run(s.userId, cleanDev);
        this.logSecurityEvent(s.collegeId, s.userId, s.role, 'device_revoked', 'info', `Trusted device ${cleanDev} revoked.`);
      } else {
        this.db
          .prepare(`UPDATE trusted_devices SET status = 'trusted', verified_at = ? WHERE user_id = ? AND device_id = ?`)
          .run(new Date().toISOString(), s.userId, cleanDev);
      }
      this.audit(s, `device.${action}`, 'user', s.userId, cleanDev);
    });
  }

  revokeSession(s: Session, targetSessionId: string) {
    const row = this.db
      .prepare(
        `SELECT ds.session_id, ds.user_id, u.college_id
         FROM device_sessions ds JOIN users u ON u.id = ds.user_id
         WHERE ds.session_id = ?`
      )
      .get(targetSessionId) as { session_id: string; user_id: number; college_id: number } | undefined;

    if (!row) throw new ValidationError('Session not found.');
    if (row.user_id !== s.userId && !(s.role === 'admin' && row.college_id === s.collegeId)) {
      throw new AccessDenied('Cannot revoke sessions outside your scope.');
    }

    this.withTx(() => {
      this.db.prepare(`UPDATE device_sessions SET status = 'revoked' WHERE session_id = ?`).run(targetSessionId);
      this.logSecurityEvent(
        s.collegeId,
        row.user_id,
        null,
        'session_revoked',
        'warning',
        `Session ${targetSessionId.slice(0, 8)} revoked by ${s.name}.`
      );
      this.audit(s, 'session.revoke', 'user', row.user_id, targetSessionId.slice(0, 8));
    });
  }

  logoutAllDevices(s: Session) {
    this.withTx(() => {
      this.db.prepare(`UPDATE users SET token_version = token_version + 1 WHERE id = ?`).run(s.userId);
      this.db.prepare(`UPDATE device_sessions SET status = 'revoked' WHERE user_id = ? AND status = 'active'`).run(s.userId);
      this.logSecurityEvent(
        s.collegeId,
        s.userId,
        s.role,
        'logout_all_devices',
        'warning',
        `User triggered remote sign-out across all devices.`
      );
      this.audit(s, 'security.logout_all', 'user', s.userId, 'All device sessions invalidated');
    });
  }

  requestOtp(mobile: string, purpose: 'register' | 'reset_password'): { challengeId: number; demoOtp?: string } {
    const clean = mobile.trim();
    if (!/^\d{10}$/.test(clean)) {
      throw new ValidationError('Enter a valid 10-digit mobile number.');
    }
    if (purpose === 'reset_password') {
      const user = this.db.prepare(`SELECT id, role FROM users WHERE mobile = ? AND status = 'active'`).get(clean) as
        | { id: number; role: string }
        | undefined;
      if (!user) {
        throw new ValidationError('No active account found for this mobile number.');
      }
    }

    const code = generateOtpCode();
    const salt = newSalt();
    const otpHash = hashOtp(salt, code);
    const expiresAt = Date.now() + 5 * 60 * 1000;

    const res = this.db
      .prepare(
        `INSERT INTO otp_challenges(mobile, purpose, otp_hash, salt, expires_at) VALUES(?, ?, ?, ?, ?)`
      )
      .run(clean, purpose, otpHash, salt, expiresAt);

    const smsConfigured = Boolean(process.env.SMS_WEBHOOK_URL);
    return {
      challengeId: Number(res.lastInsertRowid),
      ...(smsConfigured ? {} : { demoOtp: code }),
    };
  }

  verifyOtp(challengeId: number, mobile: string, code: string): boolean {
    const row = this.db
      .prepare(`SELECT * FROM otp_challenges WHERE id = ? AND mobile = ?`)
      .get(challengeId, mobile.trim()) as
      | {
          id: number;
          otp_hash: string;
          salt: string;
          expires_at: number;
          attempts: number;
          verified: number;
        }
      | undefined;

    if (!row) return false;
    if (row.expires_at < Date.now() || row.attempts >= 5) return false;

    const ok = hashOtp(row.salt, code.trim()) === row.otp_hash;
    if (!ok) {
      this.db.prepare(`UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?`).run(challengeId);
      return false;
    }
    this.db.prepare(`UPDATE otp_challenges SET verified = 1 WHERE id = ?`).run(challengeId);
    return true;
  }

  registerStudent(params: {
    name: string;
    regNo: string;
    collegeId: number;
    departmentId: number;
    mobile: string;
    password: string;
    otpChallengeId: number;
    otpCode: string;
  }): void {
    const policy = this.getSecurityPolicy(params.collegeId);
    if (!policy.allowStudentRegistration) {
      throw new ValidationError('Self-registration is disabled by your college. Contact Faculty/Admin.');
    }
    const cleanMobile = params.mobile.trim();
    if (!/^\d{10}$/.test(cleanMobile)) throw new ValidationError('Mobile number must be 10 digits.');
    if (params.password.length < 6) throw new ValidationError('Password must be at least 6 characters.');
    if (!this.verifyOtp(params.otpChallengeId, cleanMobile, params.otpCode)) {
      throw new ValidationError('Invalid or expired mobile OTP.');
    }

    const st = this.db
      .prepare(
        `SELECT * FROM students WHERE college_id = ? AND department_id = ? AND UPPER(register_number) = UPPER(?) AND LOWER(name) = LOWER(?)`
      )
      .get(params.collegeId, params.departmentId, params.regNo.trim(), params.name.trim()) as
      | { id: number; name: string; user_id: number | null }
      | undefined;

    if (!st) {
      throw new ValidationError('No pre-registered student record matches these details. Contact your department office.');
    }
    if (st.user_id != null) {
      throw new ValidationError('This student already has a registered account.');
    }
    const existingMobile = this.db.prepare(`SELECT id FROM users WHERE mobile = ?`).get(cleanMobile);
    if (existingMobile) {
      throw new ValidationError('This mobile number is already registered.');
    }

    const salt = newSalt();
    const hash = hashPassword(salt, params.password);
    this.withTx(() => {
      const uid = Number(
        this.db
          .prepare(
            `INSERT INTO users(role, college_id, department_id, mobile, display_name, password_hash, salt, status, ref_id)
             VALUES('student', ?, ?, ?, ?, ?, ?, 'active', ?)`
          )
          .run(params.collegeId, params.departmentId, cleanMobile, st.name, hash, salt, st.id).lastInsertRowid
      );
      this.db.prepare(`UPDATE students SET user_id = ?, mobile = ? WHERE id = ?`).run(uid, cleanMobile, st.id);
    });
  }

  registerFaculty(params: {
    name: string;
    staffId: string;
    collegeId: number;
    departmentId: number;
    mobile: string;
    password: string;
    otpChallengeId: number;
    otpCode: string;
  }): void {
    const cleanMobile = params.mobile.trim();
    if (!/^\d{10}$/.test(cleanMobile)) throw new ValidationError('Mobile number must be 10 digits.');
    if (params.password.length < 6) throw new ValidationError('Password must be at least 6 characters.');
    if (!this.verifyOtp(params.otpChallengeId, cleanMobile, params.otpCode)) {
      throw new ValidationError('Invalid or expired mobile OTP.');
    }

    const fac = this.db
      .prepare(
        `SELECT * FROM faculty WHERE college_id = ? AND department_id = ? AND UPPER(staff_id) = UPPER(?) AND mobile = ? AND LOWER(name) = LOWER(?)`
      )
      .get(params.collegeId, params.departmentId, params.staffId.trim(), cleanMobile, params.name.trim()) as
      | { id: number; name: string; user_id: number | null }
      | undefined;

    if (!fac) {
      throw new ValidationError('No admin-approved faculty record matches these details.');
    }
    if (fac.user_id != null) {
      throw new ValidationError('This faculty member already has an account.');
    }
    const existingMobile = this.db.prepare(`SELECT id FROM users WHERE mobile = ?`).get(cleanMobile);
    if (existingMobile) {
      throw new ValidationError('This mobile number is already registered.');
    }

    const salt = newSalt();
    const hash = hashPassword(salt, params.password);
    this.withTx(() => {
      const uid = Number(
        this.db
          .prepare(
            `INSERT INTO users(role, college_id, department_id, mobile, display_name, password_hash, salt, status, ref_id)
             VALUES('faculty', ?, ?, ?, ?, ?, ?, 'active', ?)`
          )
          .run(params.collegeId, params.departmentId, cleanMobile, fac.name, hash, salt, fac.id).lastInsertRowid
      );
      this.db.prepare(`UPDATE faculty SET user_id = ? WHERE id = ?`).run(uid, fac.id);
    });
  }

  resetPasswordWithOtp(params: {
    mobile: string;
    newPassword: string;
    otpChallengeId: number;
    otpCode: string;
  }): void {
    const cleanMobile = params.mobile.trim();
    if (params.newPassword.length < 6) throw new ValidationError('New password must be at least 6 characters.');
    if (!this.verifyOtp(params.otpChallengeId, cleanMobile, params.otpCode)) {
      throw new ValidationError('Invalid or expired OTP.');
    }
    const u = this.db.prepare(`SELECT id, college_id FROM users WHERE mobile = ? AND status = 'active'`).get(cleanMobile) as
      | { id: number; college_id: number }
      | undefined;
    if (!u) throw new ValidationError('Account not found.');

    const salt = newSalt();
    const hash = hashPassword(salt, params.newPassword);
    this.db.prepare(`UPDATE users SET salt = ?, password_hash = ? WHERE id = ?`).run(salt, hash, u.id);
  }

  changePassword(s: Session, oldPw: string, newPw: string): void {
    if (newPw.length < 6) throw new ValidationError('New password must be at least 6 characters.');
    const u = this.db.prepare(`SELECT password_hash, salt FROM users WHERE id = ?`).get(s.userId) as
      | { password_hash: string; salt: string }
      | undefined;
    if (!u || !verifyPassword(u.salt, oldPw, u.password_hash)) {
      throw new ValidationError('Current password is incorrect.');
    }
    const salt = newSalt();
    this.withTx(() => {
      this.db
        .prepare(`UPDATE users SET salt = ?, password_hash = ?, token_version = token_version + 1 WHERE id = ?`)
        .run(salt, hashPassword(salt, newPw), s.userId);
      if (s.sessionId) {
        this.db
          .prepare(`UPDATE device_sessions SET status = 'revoked' WHERE user_id = ? AND session_id != ? AND status = 'active'`)
          .run(s.userId, s.sessionId);
      }
      this.logSecurityEvent(s.collegeId, s.userId, s.role, 'password_changed', 'info', 'Account password updated cleanly.');
      this.audit(s, 'security.password_change', 'user', s.userId, 'Password updated');
    });
  }

  // ------------------------- STUDENT: OWN DATA ONLY -------------------------
  studentHome(s: Session) {
    const sid = this.requireStudent(s);
    const st = this.db.prepare(`SELECT * FROM students WHERE id = ? AND college_id = ?`).get(sid, s.collegeId) as Record<
      string,
      SQLInputValue
    >;
    const college = this.db.prepare(`SELECT name, code, address FROM colleges WHERE id = ?`).get(s.collegeId) as Record<
      string,
      SQLInputValue
    >;
    const dept = this.db.prepare(`SELECT name, code, hod_name FROM departments WHERE id = ?`).get(st.department_id) as Record<
      string,
      SQLInputValue
    >;
    const advisor = st.advisor_id
      ? (this.db.prepare(`SELECT name, mobile FROM faculty WHERE id = ?`).get(st.advisor_id) as
          | Record<string, SQLInputValue>
          | undefined)
      : undefined;
    const section = st.section_id
      ? (this.db.prepare(`SELECT name FROM class_sections WHERE id = ?`).get(st.section_id) as { name: string } | undefined)
      : undefined;

    const studentCount = (
      this.db.prepare(`SELECT COUNT(*) AS c FROM students WHERE college_id = ?`).get(s.collegeId) as { c: number }
    ).c;
    const departmentCount = (
      this.db.prepare(`SELECT COUNT(*) AS c FROM departments WHERE college_id = ?`).get(s.collegeId) as { c: number }
    ).c;
    const facultyCount = (
      this.db.prepare(`SELECT COUNT(*) AS c FROM faculty WHERE college_id = ?`).get(s.collegeId) as { c: number }
    ).c;

    return {
      college: college.name,
      collegeCode: college.code,
      department: dept.name,
      departmentCode: dept.code,
      hod: dept.hod_name ?? 'Not assigned',
      advisor: advisor?.name ?? 'Not assigned',
      semester: st.semester,
      academicYear: st.academic_year,
      section: section?.name ?? 'A',
      studentCount,
      departmentCount,
      facultyCount,
    };
  }

  myProfile(s: Session) {
    const sid = this.requireStudent(s);
    const st = this.db.prepare(`SELECT * FROM students WHERE id = ? AND college_id = ?`).get(sid, s.collegeId) as Record<
      string,
      SQLInputValue
    >;
    const home = this.studentHome(s);
    // Security invariant: department directory exposes NAMES ONLY.
    const mates = this.db
      .prepare(`SELECT name FROM students WHERE college_id = ? AND department_id = ? ORDER BY name`)
      .all(s.collegeId, st.department_id) as Array<{ name: string }>;

    return {
      id: st.id,
      name: st.name,
      registerNumber: st.register_number,
      mobile: st.mobile,
      email: st.email,
      ...home,
      classmates: mates.map((m) => m.name),
    };
  }

  myAttendance(s: Session) {
    const sid = this.requireStudent(s);
    return this.attendanceForStudentInternal(sid, s.collegeId);
  }

  myFees(s: Session) {
    const sid = this.requireStudent(s);
    return this.feesForStudentInternal(sid);
  }

  myArrears(s: Session) {
    const sid = this.requireStudent(s);
    return this.arrearsForStudentInternal(sid);
  }

  myMarks(s: Session) {
    const sid = this.requireStudent(s);
    return this.marksForStudentInternal(sid);
  }

  mySubjectAttendance(s: Session) {
    const sid = this.requireStudent(s);
    const st = this.db.prepare(`SELECT department_id, semester FROM students WHERE id = ?`).get(sid) as {
      department_id: number;
      semester: number;
    };
    const overall = this.attendanceForStudentInternal(sid, s.collegeId);
    const subjects = this.db
      .prepare(`SELECT id, code, name, credits FROM subjects WHERE college_id = ? AND department_id = ? AND semester = ? ORDER BY code`)
      .all(s.collegeId, st.department_id, st.semester) as Array<{ id: number; code: string; name: string; credits: number }>;

    const totalClasses = Math.max(overall.total, 12);
    return {
      overallPct: overall.pct,
      subjects: subjects.map((sub, idx) => {
        const presentEstimate = Math.min(totalClasses, Math.max(0, Math.round((overall.pct / 100) * totalClasses) - (idx % 2)));
        const pct = totalClasses === 0 ? 0 : (presentEstimate * 100) / totalClasses;
        return {
          code: sub.code,
          name: sub.name,
          credits: sub.credits,
          attended: presentEstimate,
          conducted: totalClasses,
          pct: Number(pct.toFixed(1)),
          status: pct >= 75 ? 'Eligible' : 'Low Attendance',
        };
      }),
    };
  }

  mySemesterResults(s: Session) {
    const sid = this.requireStudent(s);
    const marks = this.marksForStudentInternal(sid) as Array<{
      id: number;
      assessment: string;
      marks: number;
      max_marks: number;
      grade: string;
      code: string;
      name: string;
    }>;
    const semesterMarks = marks.filter((m) => String(m.assessment).toLowerCase().includes('semester'));
    const internalMarks = marks.filter((m) => !String(m.assessment).toLowerCase().includes('semester'));
    const gradePoints: Record<string, number> = { O: 10, 'A+': 9, A: 8, 'B+': 7, B: 6, RA: 0 };
    const source = semesterMarks.length > 0 ? semesterMarks : internalMarks;
    const totalPoints = source.reduce((sum, m) => sum + (gradePoints[m.grade] ?? 7), 0);
    const gpa = source.length === 0 ? 0 : Number((totalPoints / source.length).toFixed(2));
    const arrears = (this.arrearsForStudentInternal(sid) as Array<{ status: string }>).filter((a) => a.status === 'pending').length;

    return {
      gpa,
      cgpa: Number(Math.max(0, gpa - arrears * 0.25).toFixed(2)),
      pendingArrears: arrears,
      results: marks.map((m) => ({
        ...m,
        result: m.marks >= m.max_marks * 0.5 ? 'PASS' : 'RA',
      })),
    };
  }

  private insertNotification(params: {
    collegeId: number;
    departmentId: number | null;
    studentId: number | null;
    title: string;
    body: string;
    targetRole: 'all' | 'student' | 'faculty';
    notifType: string;
    channel?: string;
  }) {
    this.db
      .prepare(
        `INSERT INTO notifications(college_id, department_id, student_id, title, body, channel, target_role, notif_type, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.collegeId,
        params.departmentId,
        params.studentId,
        params.title.trim(),
        params.body.trim(),
        params.channel ?? 'fcm_push',
        params.targetRole,
        params.notifType,
        new Date().toISOString()
      );
  }

  myExams(s: Session) {
    const sid = this.requireStudent(s);
    const st = this.db.prepare(`SELECT department_id, semester FROM students WHERE id = ?`).get(sid) as {
      department_id: number;
      semester: number;
    };
    return this.db
      .prepare(
        `SELECT e.id, e.semester, e.exam_type, e.date, e.session, e.room, sb.code, sb.name
         FROM exams e JOIN subjects sb ON sb.id = e.subject_id
         WHERE e.college_id = ? AND e.department_id = ?
         ORDER BY CASE WHEN e.semester = ? THEN 0 ELSE 1 END, e.semester DESC, e.date ASC`
      )
      .all(s.collegeId, st.department_id, st.semester);
  }

  myTimetable(s: Session) {
    const sid = this.requireStudent(s);
    const st = this.db.prepare(`SELECT department_id, semester, section_id FROM students WHERE id = ?`).get(sid) as {
      department_id: number;
      semester: number;
      section_id: number | null;
    };
    return this.db
      .prepare(
        `SELECT t.id, t.day_of_week, t.period_number, t.time_slot, t.room, sb.code AS subject_code, sb.name AS subject_name, f.name AS faculty_name
         FROM timetables t
         JOIN subjects sb ON sb.id = t.subject_id
         LEFT JOIN faculty f ON f.id = t.faculty_id
         WHERE t.college_id = ? AND t.department_id = ? AND t.semester = ?
           AND (t.section_id IS NULL OR t.section_id = ?)
         ORDER BY CASE t.day_of_week WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 ELSE 6 END, t.period_number`
      )
      .all(s.collegeId, st.department_id, st.semester, st.section_id);
  }

  myAssignments(s: Session) {
    const sid = this.requireStudent(s);
    const st = this.db.prepare(`SELECT department_id, semester FROM students WHERE id = ?`).get(sid) as {
      department_id: number;
      semester: number;
    };
    return this.db
      .prepare(
        `SELECT a.*, sb.code AS subject_code, sb.name AS subject_name,
                sub.id AS submission_id, sub.file_name AS submitted_file_name,
                sub.submitted_at, sub.marks, sub.max_marks,
                COALESCE(sub.status, 'pending') AS submission_status, sub.remarks
         FROM assignments a
         JOIN subjects sb ON sb.id = a.subject_id
         LEFT JOIN assignment_submissions sub ON sub.assignment_id = a.id AND sub.student_id = ?
         WHERE a.college_id = ? AND a.department_id = ? AND a.semester = ?
         ORDER BY a.due_date ASC`
      )
      .all(sid, s.collegeId, st.department_id, st.semester);
  }

  submitAssignment(s: Session, assignmentId: number, fileName: string, fileDataUrl?: string) {
    const sid = this.requireStudent(s);
    const cleanFile = fileName.trim();
    if (!cleanFile) throw new ValidationError('Submission file name is required.');
    const st = this.db.prepare(`SELECT id, name, register_number, department_id FROM students WHERE id = ? AND college_id = ?`).get(sid, s.collegeId) as {
      id: number;
      name: string;
      register_number: string;
      department_id: number;
    };
    const asg = this.db
      .prepare(`SELECT id, title, department_id FROM assignments WHERE id = ? AND college_id = ?`)
      .get(assignmentId, s.collegeId) as { id: number; title: string; department_id: number } | undefined;
    if (!asg || asg.department_id !== st.department_id) {
      throw new AccessDenied('Assignment not found in your department.');
    }

    const stamp = new Date().toISOString();
    return this.withTx(() => {
      this.db
        .prepare(
          `INSERT INTO assignment_submissions(college_id, assignment_id, student_id, file_name, file_data_url, submitted_at, status)
           VALUES(?, ?, ?, ?, ?, ?, 'submitted')
           ON CONFLICT(assignment_id, student_id) DO UPDATE SET
             file_name = excluded.file_name,
             file_data_url = COALESCE(excluded.file_data_url, assignment_submissions.file_data_url),
             submitted_at = excluded.submitted_at,
             status = CASE WHEN assignment_submissions.status = 'evaluated' THEN 'submitted' ELSE assignment_submissions.status END`
        )
        .run(s.collegeId, assignmentId, sid, cleanFile, fileDataUrl ?? null, stamp);

      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: st.department_id,
        studentId: null,
        title: `Assignment Submitted: ${st.register_number}`,
        body: `${st.name} submitted "${asg.title}" (${cleanFile}).`,
        targetRole: 'faculty',
        notifType: 'assignment_submission',
      });
      this.audit(s, 'assignment.submit', 'assignment', assignmentId, cleanFile);
      return { ok: true, submittedAt: stamp };
    });
  }

  myMaterials(s: Session) {
    const sid = this.requireStudent(s);
    const st = this.db.prepare(`SELECT department_id, semester FROM students WHERE id = ?`).get(sid) as {
      department_id: number;
      semester: number;
    };
    return this.db
      .prepare(
        `SELECT m.*, sb.code AS subject_code, sb.name AS subject_name
         FROM materials m JOIN subjects sb ON sb.id = m.subject_id
         WHERE m.college_id = ? AND m.department_id = ? AND m.semester = ?
         ORDER BY m.created_at DESC`
      )
      .all(s.collegeId, st.department_id, st.semester);
  }

  myCertificates(s: Session) {
    const sid = this.requireStudent(s);
    return this.db
      .prepare(`SELECT * FROM certificates WHERE college_id = ? AND student_id = ? ORDER BY issued_on DESC`)
      .all(s.collegeId, sid);
  }

  myLeaves(s: Session) {
    const sid = this.requireStudent(s);
    return this.db
      .prepare(`SELECT * FROM leave_requests WHERE student_id = ? ORDER BY from_date DESC, id DESC`)
      .all(sid);
  }

  applyLeave(s: Session, fromDate: string, toDate: string, reason: string) {
    const sid = this.requireStudent(s);
    if (!fromDate || !toDate || !reason.trim()) {
      throw new ValidationError('From date, to date, and reason are required.');
    }
    if (toDate < fromDate) {
      throw new ValidationError('To date cannot be before From date.');
    }
    const st = this.db
      .prepare(`SELECT name, register_number, department_id FROM students WHERE id = ?`)
      .get(sid) as { name: string; register_number: string; department_id: number };

    return this.withTx(() => {
      const res = this.db
        .prepare(`INSERT INTO leave_requests(student_id, from_date, to_date, reason, status) VALUES(?, ?, ?, ?, 'pending')`)
        .run(sid, fromDate, toDate, reason.trim());
      const leaveId = Number(res.lastInsertRowid);
      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: st.department_id,
        studentId: null,
        title: `Leave Box Alert: ${st.name} (${st.register_number})`,
        body: `${fromDate} to ${toDate} — ${reason.trim()}`,
        targetRole: 'faculty',
        notifType: 'leave_request',
      });
      this.audit(s, 'leave.apply', 'leave_request', leaveId, `${fromDate}..${toDate}`);
      return leaveId;
    });
  }

  announcements(s: Session) {
    if (s.departmentId != null) {
      return this.db
        .prepare(
          `SELECT * FROM announcements WHERE college_id = ? AND (department_id IS NULL OR department_id = ?) ORDER BY created_at DESC, id DESC`
        )
        .all(s.collegeId, s.departmentId);
    }
    return this.db
      .prepare(`SELECT * FROM announcements WHERE college_id = ? ORDER BY created_at DESC, id DESC`)
      .all(s.collegeId);
  }

  calendarEvents(s: Session) {
    if (s.departmentId != null) {
      return this.db
        .prepare(
          `SELECT * FROM calendar_events WHERE college_id = ? AND (department_id IS NULL OR department_id = ?) ORDER BY event_date ASC`
        )
        .all(s.collegeId, s.departmentId);
    }
    return this.db
      .prepare(`SELECT * FROM calendar_events WHERE college_id = ? ORDER BY event_date ASC`)
      .all(s.collegeId);
  }

  extraInfo(s: Session) {
    if (s.departmentId != null) {
      return this.db
        .prepare(
          `SELECT * FROM extra_information WHERE college_id = ? AND (department_id IS NULL OR department_id = ?) ORDER BY updated_at DESC`
        )
        .all(s.collegeId, s.departmentId);
    }
    return this.db
      .prepare(`SELECT * FROM extra_information WHERE college_id = ? ORDER BY updated_at DESC`)
      .all(s.collegeId);
  }

  myNotifications(s: Session) {
    if (s.role === 'student') {
      const sid = this.requireStudent(s);
      return this.db
        .prepare(
          `SELECT * FROM notifications
           WHERE college_id = ?
             AND (
               student_id = ?
               OR (student_id IS NULL AND COALESCE(target_role, 'all') IN ('all', 'student') AND (department_id IS NULL OR department_id = ?))
             )
           ORDER BY created_at DESC, id DESC`
        )
        .all(s.collegeId, sid, s.departmentId);
    }
    if (s.role === 'faculty') {
      return this.db
        .prepare(
          `SELECT * FROM notifications
           WHERE college_id = ?
             AND student_id IS NULL
             AND COALESCE(target_role, 'all') IN ('all', 'faculty')
             AND (department_id IS NULL OR department_id = ?)
           ORDER BY created_at DESC, id DESC`
        )
        .all(s.collegeId, s.departmentId);
    }
    return this.db
      .prepare(
        `SELECT * FROM notifications WHERE college_id = ?
         ORDER BY created_at DESC, id DESC`
      )
      .all(s.collegeId);
  }

  markNotificationRead(s: Session, notificationId: number) {
    const row = this.db
      .prepare(`SELECT id, student_id, target_role, college_id FROM notifications WHERE id = ? AND college_id = ?`)
      .get(notificationId, s.collegeId) as { id: number; student_id: number | null; target_role: string } | undefined;
    if (!row) throw new AccessDenied('Notification not found in your college.');
    if (s.role === 'student') {
      if ((row.student_id != null && row.student_id !== s.refId) || row.target_role === 'faculty') {
        throw new AccessDenied('Cannot access another user notification.');
      }
    }
    this.db.prepare(`UPDATE notifications SET is_read = 1 WHERE id = ?`).run(notificationId);
  }

  // ------------------------- SHARED INTERNAL -------------------------
  private attendanceForStudentInternal(studentId: number, collegeId: number) {
    const recs = this.db
      .prepare(`SELECT date, status FROM attendance WHERE student_id = ? ORDER BY date DESC`)
      .all(studentId) as Array<{ date: string; status: string }>;
    const policy = this.getAttendancePolicy(collegeId);
    return computeAttendanceStats(recs, policy);
  }

  private feesForStudentInternal(studentId: number) {
    const f = this.db.prepare(`SELECT * FROM fees WHERE student_id = ?`).get(studentId) as
      | { total: number; due_date: string | null; academic_year: string }
      | undefined;
    const payments = this.db
      .prepare(`SELECT * FROM fee_payments WHERE student_id = ? ORDER BY paid_on DESC, id DESC`)
      .all(studentId) as Array<{ id: number; amount: number; paid_on: string; note: string | null }>;

    const paid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
    const total = f ? Number(f.total) : 0;
    const tuitionFee = Math.round(total * 0.6);
    const developmentFee = Math.round(total * 0.2);
    const otherFee = Math.max(0, total - tuitionFee - developmentFee);
    return {
      total,
      paid,
      pending: total - paid,
      due: f?.due_date ?? null,
      academicYear: f?.academic_year ?? '2025-26',
      particulars: {
        tuitionFee,
        developmentFee,
        otherFee,
        totalAmount: total,
      },
      payments,
    };
  }

  private arrearsForStudentInternal(studentId: number) {
    return this.db
      .prepare(
        `SELECT a.id, a.status, sb.code, sb.name, sb.semester
         FROM arrears a JOIN subjects sb ON sb.id = a.subject_id
         WHERE a.student_id = ? ORDER BY sb.semester, sb.code`
      )
      .all(studentId);
  }

  private marksForStudentInternal(studentId: number) {
    return this.db
      .prepare(
        `SELECT m.id, m.assessment, m.marks, m.max_marks, m.grade, sb.code, sb.name, sb.semester
         FROM marks m JOIN subjects sb ON sb.id = m.subject_id
         WHERE m.student_id = ? ORDER BY sb.semester DESC, sb.code, m.assessment`
      )
      .all(studentId);
  }

  // ------------------------- STAFF / FACULTY -------------------------
  myFacultyPermissions(s: Session): string[] {
    this.requireStaff(s);
    if (s.role === 'admin') return [...ALL_FACULTY_MODULES];
    const rows = this.db
      .prepare(`SELECT module_key FROM faculty_permissions WHERE faculty_id = ? AND allowed = 1`)
      .all(s.refId) as Array<{ module_key: string }>;
    return rows.map((r) => r.module_key);
  }

  facultyHome(s: Session) {
    this.requireStaff(s);
    const college = this.db.prepare(`SELECT name, code FROM colleges WHERE id = ?`).get(s.collegeId) as {
      name: string;
      code: string;
    };
    const dept =
      s.departmentId != null
        ? (this.db.prepare(`SELECT name, code, hod_name FROM departments WHERE id = ?`).get(s.departmentId) as
            | { name: string; code: string; hod_name: string | null }
            | undefined)
        : undefined;
    const fac =
      s.refId != null
        ? (this.db.prepare(`SELECT staff_id, is_advisor FROM faculty WHERE id = ?`).get(s.refId) as
            | { staff_id: string; is_advisor: number }
            | undefined)
        : undefined;
    const studentList = this.students(s);
    const pendingLeaves = this.leaveRequestsForStaff(s).filter((l: any) => l.status === 'pending').length;

    return {
      college: college.name,
      collegeCode: college.code,
      department: dept?.name ?? 'All Departments',
      departmentCode: dept?.code ?? 'ALL',
      hod: dept?.hod_name ?? '-',
      staffId: fac?.staff_id ?? 'ADMIN',
      isAdvisor: fac?.is_advisor === 1,
      studentCount: studentList.length,
      pendingLeaves,
      permissions: this.myFacultyPermissions(s),
    };
  }

  facultyProfileAndClasses(s: Session) {
    this.requireStaff(s);
    const home = this.facultyHome(s);
    const fac =
      s.refId != null
        ? (this.db.prepare(`SELECT * FROM faculty WHERE id = ?`).get(s.refId) as Record<string, any> | undefined)
        : undefined;
    const subjects = this.subjects(s);
    const sections = this.classSections(s);
    return {
      ...home,
      name: s.name,
      mobile: fac?.mobile ?? '-',
      role: s.role,
      subjects,
      sections,
    };
  }

  facultyStudentPerformance(s: Session) {
    this.requireStaff(s);
    const studentList = this.students(s) as Array<Record<string, any>>;
    return studentList.map((st) => {
      const att = this.attendanceForStudentInternal(st.id, s.collegeId);
      const fees = this.feesForStudentInternal(st.id);
      const arrears = (this.arrearsForStudentInternal(st.id) as Array<{ status: string }>).filter(
        (a) => a.status === 'pending'
      ).length;
      const marks = this.marksForStudentInternal(st.id) as Array<{ marks: number; max_marks: number }>;
      const avgPct =
        marks.length === 0
          ? 0
          : Number(
              (marks.reduce((sum, m) => sum + (m.max_marks > 0 ? (m.marks * 100) / m.max_marks : 0), 0) / marks.length).toFixed(1)
            );
      return {
        id: st.id,
        registerNumber: st.register_number,
        name: st.name,
        semester: st.semester,
        attendancePct: Number(att.pct.toFixed(1)),
        marksAvgPct: avgPct,
        pendingFees: fees.pending,
        pendingArrears: arrears,
        riskLevel: att.pct < 75 || arrears > 0 ? 'Attention' : 'On Track',
      };
    });
  }

  facultyActivityHistory(s: Session) {
    this.requireStaff(s);
    return this.db
      .prepare(`SELECT id, action, target_type, target_id, detail, ts FROM audit_logs WHERE college_id = ? AND actor_user_id = ? ORDER BY id DESC LIMIT 50`)
      .all(s.collegeId, s.userId);
  }

  subjects(s: Session, departmentId?: number) {
    this.requireStaff(s);
    const dept = s.role === 'faculty' ? s.departmentId : departmentId;
    if (dept != null) {
      return this.db
        .prepare(`SELECT * FROM subjects WHERE college_id = ? AND department_id = ? ORDER BY semester, code`)
        .all(s.collegeId, dept);
    }
    return this.db.prepare(`SELECT * FROM subjects WHERE college_id = ? ORDER BY semester, code`).all(s.collegeId);
  }

  classSections(s: Session, departmentId?: number) {
    this.requireStaff(s);
    const dept = s.role === 'faculty' ? s.departmentId : departmentId;
    if (dept != null) {
      return this.db
        .prepare(
          `SELECT cs.*, d.code AS dept_code, f.name AS advisor_name
           FROM class_sections cs
           JOIN departments d ON d.id = cs.department_id
           LEFT JOIN faculty f ON f.id = cs.advisor_faculty_id
           WHERE cs.college_id = ? AND cs.department_id = ?
           ORDER BY cs.semester, cs.name`
        )
        .all(s.collegeId, dept);
    }
    return this.db
      .prepare(
        `SELECT cs.*, d.code AS dept_code, f.name AS advisor_name
         FROM class_sections cs
         JOIN departments d ON d.id = cs.department_id
         LEFT JOIN faculty f ON f.id = cs.advisor_faculty_id
         WHERE cs.college_id = ?
         ORDER BY d.code, cs.semester, cs.name`
      )
      .all(s.collegeId);
  }

  students(s: Session) {
    this.requireStaff(s);
    if (s.role === 'faculty') {
      return this.db
        .prepare(
          `SELECT st.*, d.code AS dept_code, d.name AS dept_name, cs.name AS section_name
           FROM students st
           JOIN departments d ON d.id = st.department_id
           LEFT JOIN class_sections cs ON cs.id = st.section_id
           WHERE st.college_id = ? AND st.department_id = ?
           ORDER BY st.register_number`
        )
        .all(s.collegeId, s.departmentId);
    }
    return this.db
      .prepare(
        `SELECT st.*, d.code AS dept_code, d.name AS dept_name, cs.name AS section_name
         FROM students st
         JOIN departments d ON d.id = st.department_id
         LEFT JOIN class_sections cs ON cs.id = st.section_id
         WHERE st.college_id = ?
         ORDER BY d.code, st.register_number`
      )
      .all(s.collegeId);
  }

  addStudent(
    s: Session,
    input: {
      name: string;
      regNo: string;
      semester: number;
      academicYear: string;
      mobile?: string;
      email?: string;
      departmentId?: number;
      sectionId?: number | null;
    }
  ): number {
    this.requireModule(s, 'students');
    const deptId = s.role === 'faculty' ? s.departmentId : input.departmentId;
    if (!deptId) throw new ValidationError('Department is required.');
    const name = input.name.trim();
    const regNo = input.regNo.trim();
    const ay = input.academicYear.trim();
    const mobile = (input.mobile ?? '').trim();
    const email = (input.email ?? '').trim();

    if (!name || !regNo || !ay) throw new ValidationError('Name, register number, and academic year are required.');
    if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
      throw new ValidationError('Semester must be between 1 and 12.');
    }
    if (mobile && !/^\d{10}$/.test(mobile)) throw new ValidationError('Mobile number must be 10 digits.');

    const dept = this.db
      .prepare(`SELECT id FROM departments WHERE id = ? AND college_id = ?`)
      .get(deptId, s.collegeId);
    if (!dept) throw new AccessDenied('Department does not belong to your college.');

    const dup = this.db
      .prepare(`SELECT id FROM students WHERE college_id = ? AND UPPER(register_number) = UPPER(?)`)
      .get(s.collegeId, regNo);
    if (dup) throw new ValidationError(`Register number ${regNo} already exists.`);

    const adv = this.db
      .prepare(`SELECT id FROM faculty WHERE college_id = ? AND department_id = ? AND is_advisor = 1 LIMIT 1`)
      .get(s.collegeId, deptId) as { id: number } | undefined;

    return this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO students(college_id, department_id, register_number, name, mobile, email, semester, academic_year, advisor_id, section_id)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            s.collegeId,
            deptId,
            regNo,
            name,
            mobile || null,
            email || null,
            input.semester,
            ay,
            adv?.id ?? null,
            input.sectionId ?? null
          ).lastInsertRowid
      );
      this.audit(s, 'student.add', 'student', id, regNo);
      return id;
    });
  }

  updateStudent(
    s: Session,
    studentId: number,
    input: { name: string; semester: number; academicYear: string; mobile?: string; email?: string; sectionId?: number | null }
  ): void {
    this.requireModule(s, 'students');
    this.scopedStudent(s, studentId);
    const name = input.name.trim();
    const ay = input.academicYear.trim();
    const mobile = (input.mobile ?? '').trim();
    if (!name || !ay) throw new ValidationError('Name and academic year are required.');
    if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
      throw new ValidationError('Semester must be between 1 and 12.');
    }
    if (mobile && !/^\d{10}$/.test(mobile)) throw new ValidationError('Mobile number must be 10 digits.');

    this.withTx(() => {
      this.db
        .prepare(
          `UPDATE students SET name = ?, semester = ?, academic_year = ?, mobile = ?, email = ?, section_id = ? WHERE id = ?`
        )
        .run(name, input.semester, ay, mobile || null, (input.email ?? '').trim() || null, input.sectionId ?? null, studentId);
      this.audit(s, 'student.update', 'student', studentId, `Updated ${name}`);
    });
  }

  // ------------------------- BULK IMPORT (VALIDATE -> PREVIEW -> CONFIRM) -------------------------
  previewStudentImport(
    s: Session,
    rawRows: Array<Record<string, string>>,
    targetDepartmentId?: number
  ): ImportPreviewResult {
    this.requireModule(s, 'bulk_import');
    const deptId = s.role === 'faculty' ? s.departmentId : targetDepartmentId;
    if (!deptId) throw new ValidationError('Select a target department for import.');
    const dept = this.db
      .prepare(`SELECT id FROM departments WHERE id = ? AND college_id = ?`)
      .get(deptId, s.collegeId);
    if (!dept) throw new AccessDenied('Invalid department for your college.');

    const seenInFile = new Set<string>();
    const rows: ImportRowPreview[] = [];

    rawRows.forEach((raw, idx) => {
      const regNo = (raw.register_number || raw.reg_no || raw.regno || '').trim();
      const name = (raw.name || raw.student_name || '').trim();
      const semNum = Number.parseInt(raw.semester || raw.sem || '1', 10);
      const ay = (raw.academic_year || raw.year || '2025-26').trim();
      const mobile = (raw.mobile || raw.phone || '').trim();
      const email = (raw.email || '').trim();
      const sectionName = (raw.section || raw.section_name || '').trim();
      const errors: string[] = [];

      if (!regNo) errors.push('Missing register_number');
      if (!name) errors.push('Missing name');
      if (!Number.isInteger(semNum) || semNum < 1 || semNum > 12) errors.push('Semester must be 1-12');
      if (!ay) errors.push('Missing academic_year');
      if (mobile && !/^\d{10}$/.test(mobile)) errors.push('Mobile must be 10 digits');

      const regKey = regNo.toUpperCase();
      if (regKey && seenInFile.has(regKey)) {
        errors.push(`Duplicate register_number "${regNo}" within uploaded file`);
      }
      if (regKey) seenInFile.add(regKey);

      let existing: { id: number; department_id: number } | undefined;
      if (regNo) {
        existing = this.db
          .prepare(`SELECT id, department_id FROM students WHERE college_id = ? AND UPPER(register_number) = UPPER(?)`)
          .get(s.collegeId, regNo) as { id: number; department_id: number } | undefined;
        if (existing && s.role === 'faculty' && existing.department_id !== s.departmentId) {
          errors.push(`Register number ${regNo} belongs to another department`);
        }
      }

      let status: 'new' | 'duplicate' | 'error' = 'new';
      if (errors.length > 0) status = 'error';
      else if (existing) status = 'duplicate';

      rows.push({
        rowNumber: idx + 1,
        registerNumber: regNo,
        name,
        semester: Number.isInteger(semNum) ? semNum : 0,
        academicYear: ay,
        mobile,
        email,
        sectionName,
        status,
        errors,
        existingStudentId: existing?.id,
      });
    });

    return {
      totalRows: rows.length,
      validNewCount: rows.filter((r) => r.status === 'new').length,
      duplicateCount: rows.filter((r) => r.status === 'duplicate').length,
      errorCount: rows.filter((r) => r.status === 'error').length,
      rows,
    };
  }

  commitStudentImport(
    s: Session,
    params: {
      rawRows: Array<Record<string, string>>;
      targetDepartmentId?: number;
      duplicateMode: DuplicateMode;
      confirmed: boolean;
    }
  ) {
    this.requireModule(s, 'bulk_import');
    if (!params.confirmed) {
      throw new ValidationError('Explicit confirmation is required before importing records.');
    }

    const preview = this.previewStudentImport(s, params.rawRows, params.targetDepartmentId);
    const deptId = (s.role === 'faculty' ? s.departmentId : params.targetDepartmentId)!;
    const adv = this.db
      .prepare(`SELECT id FROM faculty WHERE college_id = ? AND department_id = ? AND is_advisor = 1 LIMIT 1`)
      .get(s.collegeId, deptId) as { id: number } | undefined;

    let inserted = 0;
    let updated = 0;
    let skipped = 0;
    const errorReportRows: string[][] = [['Row', 'Register No', 'Name', 'Status', 'Details']];

    this.withTx(() => {
      for (const r of preview.rows) {
        if (r.status === 'error') {
          skipped++;
          errorReportRows.push([String(r.rowNumber), r.registerNumber, r.name, 'error', r.errors.join('; ')]);
          continue;
        }
        if (r.status === 'duplicate') {
          if (params.duplicateMode === 'update_existing' && r.existingStudentId) {
            this.db
              .prepare(`UPDATE students SET name = ?, semester = ?, academic_year = ?, mobile = ?, email = ? WHERE id = ?`)
              .run(r.name, r.semester, r.academicYear, r.mobile || null, r.email || null, r.existingStudentId);
            updated++;
          } else {
            skipped++;
            errorReportRows.push([
              String(r.rowNumber),
              r.registerNumber,
              r.name,
              'skipped_duplicate',
              `Skipped under mode "${params.duplicateMode}"`,
            ]);
          }
          continue;
        }

        // Insert new
        this.db
          .prepare(
            `INSERT INTO students(college_id, department_id, register_number, name, mobile, email, semester, academic_year, advisor_id)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            s.collegeId,
            deptId,
            r.registerNumber,
            r.name,
            r.mobile || null,
            r.email || null,
            r.semester,
            r.academicYear,
            adv?.id ?? null
          );
        inserted++;
      }

      this.audit(
        s,
        'student.bulk_import',
        'department',
        deptId,
        `mode=${params.duplicateMode} inserted=${inserted} updated=${updated} skipped=${skipped}`
      );
    });

    return {
      inserted,
      updated,
      skipped,
      errorReportRows: errorReportRows.length > 1 ? errorReportRows : [],
    };
  }

  // ------------------------- ATTENDANCE -------------------------
  attendanceOn(s: Session, date: string): Record<number, string> {
    this.requireStaff(s);
    const list = this.students(s) as Array<{ id: number }>;
    if (list.length === 0) return {};
    const ids = list.map((r) => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const rows = this.db
      .prepare(`SELECT student_id, status FROM attendance WHERE date = ? AND student_id IN (${placeholders})`)
      .all(date, ...ids) as Array<{ student_id: number; status: string }>;
    const out: Record<number, string> = {};
    for (const r of rows) out[r.student_id] = r.status;
    return out;
  }

  saveAttendance(s: Session, date: string, statuses: Record<number, string>): void {
    this.requireModule(s, 'attendance');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new ValidationError('Invalid date (YYYY-MM-DD).');
    if (date > ymd(new Date())) throw new ValidationError('Cannot mark attendance for a future date.');

    const allowedIds = new Set((this.students(s) as Array<{ id: number }>).map((r) => r.id));
    const validCodes = new Set(['P', 'A', 'L', 'OD', 'HD']);
    for (const [idStr, code] of Object.entries(statuses)) {
      const sid = Number(idStr);
      if (!allowedIds.has(sid)) {
        throw new AccessDenied('One or more students are outside your assigned college/department.');
      }
      if (!validCodes.has(code)) {
        throw new ValidationError(`Invalid attendance status "${code}".`);
      }
    }

    const stamp = new Date().toISOString();
    const upsert = this.db.prepare(
      `INSERT INTO attendance(student_id, date, status, marked_by, updated_at)
       VALUES(?, ?, ?, ?, ?)
       ON CONFLICT(student_id, date) DO UPDATE SET status = excluded.status, marked_by = excluded.marked_by, updated_at = excluded.updated_at`
    );

    this.withTx(() => {
      for (const [idStr, code] of Object.entries(statuses)) {
        upsert.run(Number(idStr), date, code, s.userId, stamp);
      }
      this.audit(s, 'attendance.save', 'class', null, `${date}: ${Object.keys(statuses).length} records`);
    });
  }

  studentAttendanceFor(s: Session, studentId: number) {
    this.scopedStudent(s, studentId);
    return this.attendanceForStudentInternal(studentId, s.collegeId);
  }

  facultyAttendanceReport(s: Session, period: 'daily' | 'weekly' | 'monthly', refDate?: string) {
    this.requireStaff(s);
    const today = ymd(new Date());
    const cleanRef = refDate && /^\d{4}-\d{2}-\d{2}$/.test(refDate) ? refDate : today;
    const baseDate = new Date(`${cleanRef}T00:00:00`);
    let fromDate = cleanRef;
    let toDate = cleanRef;

    if (period === 'weekly') {
      const start = new Date(baseDate.getTime() - 6 * 86400000);
      fromDate = ymd(start);
      toDate = cleanRef;
    } else if (period === 'monthly') {
      fromDate = `${cleanRef.slice(0, 7)}-01`;
      toDate = `${cleanRef.slice(0, 7)}-31`;
    }

    const policy = this.getAttendancePolicy(s.collegeId);
    const studentList = this.students(s) as Array<Record<string, any>>;
    if (studentList.length === 0) {
      return {
        period,
        fromDate,
        toDate,
        summary: { totalStudents: 0, avgPct: 0, totalPresent: 0, totalAbsent: 0, totalLeave: 0, totalOd: 0 },
        students: [],
      };
    }

    const ids = studentList.map((st) => Number(st.id));
    const placeholders = ids.map(() => '?').join(',');
    const rows = this.db
      .prepare(
        `SELECT student_id, date, status FROM attendance
         WHERE student_id IN (${placeholders}) AND date >= ? AND date <= ?
         ORDER BY date DESC`
      )
      .all(...ids, fromDate, toDate) as Array<{ student_id: number; date: string; status: string }>;

    const byStudent = new Map<number, Array<{ date: string; status: string }>>();
    for (const r of rows) {
      const list = byStudent.get(r.student_id) ?? [];
      list.push({ date: r.date, status: r.status });
      byStudent.set(r.student_id, list);
    }

    let totalPresent = 0;
    let totalAbsent = 0;
    let totalLeave = 0;
    let totalOd = 0;
    let pctSum = 0;
    let markedCount = 0;

    const students = studentList.map((st) => {
      const recs = byStudent.get(Number(st.id)) ?? [];
      const stats = computeAttendanceStats(recs, policy);
      totalPresent += stats.present;
      totalAbsent += stats.absent;
      totalLeave += stats.leave;
      totalOd += stats.od;
      if (stats.total > 0) {
        pctSum += stats.pct;
        markedCount++;
      }
      return {
        id: Number(st.id),
        registerNumber: String(st.register_number),
        name: String(st.name),
        semester: Number(st.semester),
        totalDays: stats.total,
        present: stats.present,
        absent: stats.absent,
        leave: stats.leave,
        od: stats.od,
        halfDay: stats.halfDay,
        pct: Number(stats.pct.toFixed(1)),
        latestStatus: recs[0]?.status ?? 'Unmarked',
      };
    });

    return {
      period,
      fromDate,
      toDate,
      summary: {
        totalStudents: students.length,
        avgPct: markedCount === 0 ? 0 : Number((pctSum / markedCount).toFixed(1)),
        totalPresent,
        totalAbsent,
        totalLeave,
        totalOd,
      },
      students,
    };
  }

  // ------------------------- FEES -------------------------
  feesFor(s: Session, studentId: number) {
    this.scopedStudent(s, studentId);
    return this.feesForStudentInternal(studentId);
  }

  setFees(s: Session, studentId: number, total: number, dueDate: string): void {
    this.requireModule(s, 'fees');
    const st = this.scopedStudent(s, studentId);
    if (!Number.isInteger(total) || total < 0) throw new ValidationError('Enter a valid fee total.');
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) throw new ValidationError('Due date must be YYYY-MM-DD.');

    const paid = this.feesForStudentInternal(studentId).paid;
    if (total < paid) {
      throw new ValidationError(`Total cannot be less than amount already paid (Rs.${paid}).`);
    }

    this.withTx(() => {
      const existing = this.db.prepare(`SELECT id FROM fees WHERE student_id = ?`).get(studentId);
      if (!existing) {
        this.db
          .prepare(`INSERT INTO fees(student_id, academic_year, total, due_date, updated_by) VALUES(?, ?, ?, ?, ?)`)
          .run(studentId, st.academic_year, total, dueDate || null, s.userId);
      } else {
        this.db
          .prepare(`UPDATE fees SET total = ?, due_date = ?, updated_by = ? WHERE student_id = ?`)
          .run(total, dueDate || null, s.userId, studentId);
      }
      const pending = total - paid;
      if (pending > 0) {
        this.insertNotification({
          collegeId: s.collegeId,
          departmentId: Number(st.department_id),
          studentId,
          title: 'Fee Assessment & Due Reminder',
          body: `Pending fee balance: Rs.${pending.toLocaleString('en-IN')}${dueDate ? ` (Due: ${dueDate})` : ''}.`,
          targetRole: 'student',
          notifType: 'fee_reminder',
        });
      }
      this.audit(s, 'fees.set', 'student', studentId, `total=${total} due=${dueDate || '-'}`);
    });
  }

  triggerFeeReminders(s: Session): { notifiedCount: number } {
    this.requireModule(s, 'fees');
    const list = this.students(s) as Array<Record<string, any>>;
    let count = 0;
    this.withTx(() => {
      for (const st of list) {
        const fee = this.feesForStudentInternal(Number(st.id));
        if (fee.pending > 0) {
          this.insertNotification({
            collegeId: s.collegeId,
            departmentId: Number(st.department_id),
            studentId: Number(st.id),
            title: 'Upcoming Fee Deadline Reminder',
            body: `Reminder: Rs.${fee.pending.toLocaleString('en-IN')} is pending${fee.due ? ` before ${fee.due}` : ''}.`,
            targetRole: 'student',
            notifType: 'fee_reminder',
          });
          count++;
        }
      }
      this.audit(s, 'fees.reminders', 'department', s.departmentId, `Sent ${count} student fee reminders`);
    });
    return { notifiedCount: count };
  }

  addPayment(s: Session, studentId: number, amount: number, note: string): void {
    this.requireModule(s, 'fees');
    this.scopedStudent(s, studentId);
    if (!Number.isInteger(amount) || amount <= 0) throw new ValidationError('Enter a valid positive amount.');
    const current = this.feesForStudentInternal(studentId);
    if (amount > current.pending) {
      throw new ValidationError(`Amount exceeds pending balance (Rs.${current.pending}).`);
    }
    this.withTx(() => {
      this.db
        .prepare(`INSERT INTO fee_payments(student_id, amount, paid_on, note, recorded_by) VALUES(?, ?, ?, ?, ?)`)
        .run(studentId, amount, ymd(new Date()), note.trim(), s.userId);
      this.audit(s, 'fees.payment', 'student', studentId, `Rs.${amount} (${note.trim()})`);
    });
  }

  // ------------------------- ARREARS & MARKS -------------------------
  arrearsFor(s: Session, studentId: number) {
    this.scopedStudent(s, studentId);
    return this.arrearsForStudentInternal(studentId);
  }

  addArrear(s: Session, studentId: number, subjectCode: string): void {
    this.requireModule(s, 'arrears');
    const st = this.scopedStudent(s, studentId);
    const sub = this.db
      .prepare(`SELECT id FROM subjects WHERE college_id = ? AND department_id = ? AND UPPER(code) = UPPER(?)`)
      .get(st.college_id, st.department_id, subjectCode.trim()) as { id: number } | undefined;
    if (!sub) throw new ValidationError(`Subject code "${subjectCode}" not found in this department.`);

    const dup = this.db
      .prepare(`SELECT id FROM arrears WHERE student_id = ? AND subject_id = ?`)
      .get(studentId, sub.id);
    if (dup) throw new ValidationError('This arrear is already recorded.');

    this.withTx(() => {
      this.db
        .prepare(`INSERT INTO arrears(student_id, subject_id, status, updated_by) VALUES(?, ?, 'pending', ?)`)
        .run(studentId, sub.id, s.userId);
      this.audit(s, 'arrear.add', 'student', studentId, subjectCode.toUpperCase());
    });
  }

  setArrearStatus(s: Session, arrearId: number, status: 'pending' | 'cleared'): void {
    this.requireModule(s, 'arrears');
    const a = this.db.prepare(`SELECT student_id FROM arrears WHERE id = ?`).get(arrearId) as
      | { student_id: number }
      | undefined;
    if (!a) throw new ValidationError('Arrear not found.');
    this.scopedStudent(s, a.student_id);

    this.withTx(() => {
      this.db.prepare(`UPDATE arrears SET status = ?, updated_by = ? WHERE id = ?`).run(status, s.userId, arrearId);
      this.audit(s, 'arrear.status', 'arrear', arrearId, status);
    });
  }

  marksFor(s: Session, studentId: number) {
    this.scopedStudent(s, studentId);
    return this.marksForStudentInternal(studentId);
  }

  addMark(
    s: Session,
    studentId: number,
    subjectCode: string,
    assessment: string,
    marks: number,
    maxMarks: number
  ): void {
    this.requireModule(s, 'marks');
    const st = this.scopedStudent(s, studentId);
    if (!assessment.trim()) throw new ValidationError('Assessment name is required.');
    if (!Number.isInteger(marks) || !Number.isInteger(maxMarks) || maxMarks <= 0 || marks < 0 || marks > maxMarks) {
      throw new ValidationError('Marks must be between 0 and maximum marks.');
    }
    const sub = this.db
      .prepare(`SELECT id FROM subjects WHERE college_id = ? AND department_id = ? AND UPPER(code) = UPPER(?)`)
      .get(st.college_id, st.department_id, subjectCode.trim()) as { id: number } | undefined;
    if (!sub) throw new ValidationError(`Subject code "${subjectCode}" not found in this department.`);

    const pct = (marks * 100) / maxMarks;
    const grade = pct >= 90 ? 'O' : pct >= 80 ? 'A+' : pct >= 70 ? 'A' : pct >= 60 ? 'B+' : pct >= 50 ? 'B' : 'RA';

    this.withTx(() => {
      this.db
        .prepare(
          `INSERT INTO marks(student_id, subject_id, assessment, marks, max_marks, grade, updated_by)
           VALUES(?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(student_id, subject_id, assessment) DO UPDATE SET
             marks = excluded.marks, max_marks = excluded.max_marks, grade = excluded.grade, updated_by = excluded.updated_by`
        )
        .run(studentId, sub.id, assessment.trim(), marks, maxMarks, grade, s.userId);
      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: Number(st.department_id),
        studentId,
        title: `Marks Updated: ${subjectCode.toUpperCase()}`,
        body: `${assessment.trim()} score recorded: ${marks}/${maxMarks} (Grade ${grade}).`,
        targetRole: 'student',
        notifType: 'marks',
      });
      this.audit(s, 'marks.set', 'student', studentId, `${subjectCode.toUpperCase()} ${assessment}=${marks}/${maxMarks}`);
    });
  }

  // ------------------------- ACADEMICS: EXAMS, TIMETABLE, ASSIGNMENTS, MATERIALS, LEAVES, CERTS -------------------------
  examsForStaff(s: Session) {
    this.requireStaff(s);
    if (s.role === 'faculty') {
      return this.db
        .prepare(
          `SELECT e.*, sb.code, sb.name, d.code AS dept_code
           FROM exams e JOIN subjects sb ON sb.id = e.subject_id JOIN departments d ON d.id = e.department_id
           WHERE e.college_id = ? AND e.department_id = ? ORDER BY e.date`
        )
        .all(s.collegeId, s.departmentId);
    }
    return this.db
      .prepare(
        `SELECT e.*, sb.code, sb.name, d.code AS dept_code
         FROM exams e JOIN subjects sb ON sb.id = e.subject_id JOIN departments d ON d.id = e.department_id
         WHERE e.college_id = ? ORDER BY e.date`
      )
      .all(s.collegeId);
  }

  addExam(
    s: Session,
    input: { departmentId?: number; semester: number; examType: string; date: string; subjectCode: string; sessionSlot: string; room: string }
  ) {
    this.requireModule(s, 'exams');
    const deptId = s.role === 'faculty' ? s.departmentId : input.departmentId;
    if (!deptId) throw new ValidationError('Department is required.');
    if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
      throw new ValidationError('Semester must be between 1 and 12.');
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(input.date ?? '').trim())) {
      throw new ValidationError('Valid exam date (YYYY-MM-DD) is required.');
    }
    if (!String(input.examType ?? '').trim() || !String(input.sessionSlot ?? '').trim()) {
      throw new ValidationError('Exam type and session slot are required.');
    }
    const sub = this.db
      .prepare(`SELECT id, name FROM subjects WHERE college_id = ? AND department_id = ? AND UPPER(code) = UPPER(?)`)
      .get(s.collegeId, deptId, input.subjectCode.trim()) as { id: number; name: string } | undefined;
    if (!sub) throw new ValidationError(`Subject "${input.subjectCode}" not found in department.`);
    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO exams(college_id, department_id, semester, exam_type, date, subject_id, session, room)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(s.collegeId, deptId, input.semester, input.examType, input.date, sub.id, input.sessionSlot, input.room || 'Hall A')
          .lastInsertRowid
      );
      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: deptId,
        studentId: null,
        title: `Exam Timetable Update: ${input.subjectCode.toUpperCase()}`,
        body: `Sem ${input.semester} ${input.examType} exam (${sub.name}) on ${input.date} (${input.sessionSlot}) in ${input.room || 'Hall A'}.`,
        targetRole: 'student',
        notifType: 'exam',
      });
      this.audit(s, 'exam.add', 'exam', id, `${input.examType} ${input.subjectCode} on ${input.date}`);
    });
  }

  timetableForStaff(s: Session) {
    this.requireStaff(s);
    const where = s.role === 'faculty' ? 'AND t.department_id = ?' : '';
    const args = s.role === 'faculty' ? [s.collegeId, s.departmentId] : [s.collegeId];
    return this.db
      .prepare(
        `SELECT t.*, sb.code AS subject_code, sb.name AS subject_name, f.name AS faculty_name, d.code AS dept_code
         FROM timetables t
         JOIN subjects sb ON sb.id = t.subject_id
         JOIN departments d ON d.id = t.department_id
         LEFT JOIN faculty f ON f.id = t.faculty_id
         WHERE t.college_id = ? ${where}
         ORDER BY t.semester, CASE t.day_of_week WHEN 'Monday' THEN 1 WHEN 'Tuesday' THEN 2 WHEN 'Wednesday' THEN 3 WHEN 'Thursday' THEN 4 WHEN 'Friday' THEN 5 ELSE 6 END, t.period_number`
      )
      .all(...args);
  }

  upsertTimetableSlot(
    s: Session,
    input: {
      departmentId?: number;
      semester: number;
      dayOfWeek: string;
      periodNumber: number;
      timeSlot: string;
      subjectCode: string;
      room: string;
    }
  ) {
    this.requireModule(s, 'timetable');
    const deptId = s.role === 'faculty' ? s.departmentId : input.departmentId;
    if (!deptId) throw new ValidationError('Department is required.');
    if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
      throw new ValidationError('Semester must be between 1 and 12.');
    }
    if (!Number.isInteger(input.periodNumber) || input.periodNumber < 1 || input.periodNumber > 12) {
      throw new ValidationError('Period number must be between 1 and 12.');
    }
    const dayOfWeek = String(input.dayOfWeek ?? '').trim();
    const timeSlot = String(input.timeSlot ?? '').trim();
    if (!dayOfWeek || !timeSlot) {
      throw new ValidationError('Day of week and time slot are required.');
    }
    const sub = this.db
      .prepare(`SELECT id FROM subjects WHERE college_id = ? AND department_id = ? AND UPPER(code) = UPPER(?)`)
      .get(s.collegeId, deptId, input.subjectCode.trim()) as { id: number } | undefined;
    if (!sub) throw new ValidationError(`Subject "${input.subjectCode}" not found.`);

    const sec = this.db
      .prepare(`SELECT id FROM class_sections WHERE college_id = ? AND department_id = ? AND semester = ? LIMIT 1`)
      .get(s.collegeId, deptId, input.semester) as { id: number } | undefined;

    this.withTx(() => {
      if (sec?.id != null) {
        this.db
          .prepare(
            `INSERT INTO timetables(college_id, department_id, semester, section_id, day_of_week, period_number, time_slot, subject_id, faculty_id, room)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
             ON CONFLICT(college_id, department_id, semester, section_id, day_of_week, period_number) DO UPDATE SET
               time_slot = excluded.time_slot, subject_id = excluded.subject_id, room = excluded.room`
          )
          .run(
            s.collegeId,
            deptId,
            input.semester,
            sec.id,
            dayOfWeek,
            input.periodNumber,
            timeSlot,
            sub.id,
            s.refId,
            input.room || 'Room 101'
          );
      } else {
        const existing = this.db
          .prepare(
            `SELECT id FROM timetables
             WHERE college_id = ? AND department_id = ? AND semester = ? AND section_id IS NULL AND day_of_week = ? AND period_number = ?
             LIMIT 1`
          )
          .get(s.collegeId, deptId, input.semester, dayOfWeek, input.periodNumber) as { id: number } | undefined;
        if (existing) {
          this.db
            .prepare(`UPDATE timetables SET time_slot = ?, subject_id = ?, faculty_id = ?, room = ? WHERE id = ?`)
            .run(timeSlot, sub.id, s.refId, input.room || 'Room 101', existing.id);
        } else {
          this.db
            .prepare(
              `INSERT INTO timetables(college_id, department_id, semester, section_id, day_of_week, period_number, time_slot, subject_id, faculty_id, room)
               VALUES(?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`
            )
            .run(
              s.collegeId,
              deptId,
              input.semester,
              dayOfWeek,
              input.periodNumber,
              timeSlot,
              sub.id,
              s.refId,
              input.room || 'Room 101'
            );
        }
      }
      this.audit(s, 'timetable.update', 'timetable', null, `${dayOfWeek} P${input.periodNumber} ${input.subjectCode}`);
    });
  }

  assignmentsForStaff(s: Session) {
    this.requireStaff(s);
    const where = s.role === 'faculty' ? 'AND a.department_id = ?' : '';
    const args = s.role === 'faculty' ? [s.collegeId, s.departmentId] : [s.collegeId];
    return this.db
      .prepare(
        `SELECT a.*, sb.code AS subject_code, sb.name AS subject_name,
                (SELECT COUNT(*) FROM assignment_submissions sub WHERE sub.assignment_id = a.id) AS submission_count,
                (SELECT COUNT(*) FROM assignment_submissions sub WHERE sub.assignment_id = a.id AND sub.status = 'evaluated') AS evaluated_count
         FROM assignments a JOIN subjects sb ON sb.id = a.subject_id
         WHERE a.college_id = ? ${where} ORDER BY a.due_date ASC`
      )
      .all(...args);
  }

  addAssignment(
    s: Session,
    input: { departmentId?: number; semester: number; subjectCode: string; title: string; description: string; dueDate: string; attachmentName?: string }
  ) {
    this.requireModule(s, 'assignments');
    const deptId = s.role === 'faculty' ? s.departmentId : input.departmentId;
    if (!deptId) throw new ValidationError('Department is required.');
    if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
      throw new ValidationError('Semester must be between 1 and 12.');
    }
    const sub = this.db
      .prepare(`SELECT id FROM subjects WHERE college_id = ? AND department_id = ? AND UPPER(code) = UPPER(?)`)
      .get(s.collegeId, deptId, input.subjectCode.trim()) as { id: number } | undefined;
    if (!sub) throw new ValidationError(`Subject "${input.subjectCode}" not found.`);
    if (!input.title.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(String(input.dueDate ?? '').trim())) {
      throw new ValidationError('Title and a valid due date (YYYY-MM-DD) are required.');
    }

    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO assignments(college_id, department_id, semester, subject_id, title, description, due_date, attachment_name, created_by, created_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            s.collegeId,
            deptId,
            input.semester,
            sub.id,
            input.title.trim(),
            input.description.trim(),
            input.dueDate,
            input.attachmentName?.trim() || null,
            s.userId,
            new Date().toISOString()
          ).lastInsertRowid
      );
      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: deptId,
        studentId: null,
        title: `New Assignment: ${input.title.trim()}`,
        body: `${input.subjectCode.toUpperCase()} — Due on ${input.dueDate}.`,
        targetRole: 'student',
        notifType: 'assignment',
      });
      this.audit(s, 'assignment.add', 'assignment', id, input.title.trim());
    });
  }

  assignmentSubmissionsForStaff(s: Session, assignmentId: number) {
    this.requireModule(s, 'assignments');
    const asg = this.db
      .prepare(`SELECT id, department_id FROM assignments WHERE id = ? AND college_id = ?`)
      .get(assignmentId, s.collegeId) as { id: number; department_id: number } | undefined;
    if (!asg) throw new ValidationError('Assignment not found.');
    if (s.role === 'faculty' && asg.department_id !== s.departmentId) {
      throw new AccessDenied('Assignment outside your department.');
    }
    return this.db
      .prepare(
        `SELECT sub.*, st.name AS student_name, st.register_number
         FROM assignment_submissions sub
         JOIN students st ON st.id = sub.student_id
         WHERE sub.assignment_id = ? AND sub.college_id = ?
         ORDER BY sub.submitted_at DESC`
      )
      .all(assignmentId, s.collegeId);
  }

  evaluateAssignmentSubmission(s: Session, submissionId: number, marks: number, maxMarks: number, remarks: string) {
    this.requireModule(s, 'assignments');
    if (!Number.isInteger(marks) || !Number.isInteger(maxMarks) || maxMarks <= 0 || marks < 0 || marks > maxMarks) {
      throw new ValidationError('Marks must be between 0 and max marks.');
    }
    const sub = this.db
      .prepare(
        `SELECT sub.id, sub.student_id, sub.assignment_id, a.title AS assignment_title
         FROM assignment_submissions sub
         JOIN assignments a ON a.id = sub.assignment_id
         WHERE sub.id = ? AND sub.college_id = ?`
      )
      .get(submissionId, s.collegeId) as
      | { id: number; student_id: number; assignment_id: number; assignment_title: string }
      | undefined;
    if (!sub) throw new ValidationError('Submission not found.');
    const st = this.scopedStudent(s, sub.student_id);

    this.withTx(() => {
      this.db
        .prepare(
          `UPDATE assignment_submissions
           SET marks = ?, max_marks = ?, status = 'evaluated', remarks = ?, evaluated_by = ?, evaluated_at = ?
           WHERE id = ?`
        )
        .run(marks, maxMarks, remarks.trim(), s.userId, new Date().toISOString(), submissionId);

      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: Number(st.department_id),
        studentId: sub.student_id,
        title: `Assignment Evaluated: ${sub.assignment_title}`,
        body: `Score: ${marks}/${maxMarks}${remarks.trim() ? ` — "${remarks.trim()}"` : ''}`,
        targetRole: 'student',
        notifType: 'assignment_eval',
      });
      this.audit(s, 'assignment.evaluate', 'assignment_submission', submissionId, `${marks}/${maxMarks}`);
    });
  }

  materialsForStaff(s: Session) {
    this.requireStaff(s);
    const where = s.role === 'faculty' ? 'AND m.department_id = ?' : '';
    const args = s.role === 'faculty' ? [s.collegeId, s.departmentId] : [s.collegeId];
    return this.db
      .prepare(
        `SELECT m.*, sb.code AS subject_code, sb.name AS subject_name
         FROM materials m JOIN subjects sb ON sb.id = m.subject_id
         WHERE m.college_id = ? ${where} ORDER BY m.created_at DESC`
      )
      .all(...args);
  }

  addMaterial(
    s: Session,
    input: {
      departmentId?: number;
      semester: number;
      subjectCode: string;
      title: string;
      fileType: 'PDF' | 'Notes' | 'PPT' | 'Link';
      fileName: string;
      summary: string;
      category?: string;
      unitLabel?: string;
    }
  ) {
    this.requireModule(s, 'materials');
    const deptId = s.role === 'faculty' ? s.departmentId : input.departmentId;
    if (!deptId) throw new ValidationError('Department is required.');
    if (!Number.isInteger(input.semester) || input.semester < 1 || input.semester > 12) {
      throw new ValidationError('Semester must be between 1 and 12.');
    }
    const sub = this.db
      .prepare(`SELECT id FROM subjects WHERE college_id = ? AND department_id = ? AND UPPER(code) = UPPER(?)`)
      .get(s.collegeId, deptId, input.subjectCode.trim()) as { id: number } | undefined;
    if (!sub) throw new ValidationError(`Subject "${input.subjectCode}" not found.`);
    if (!input.title.trim() || !input.fileName.trim()) throw new ValidationError('Title and filename are required.');

    const category = input.category?.trim() || (input.fileType === 'Notes' ? 'Notes' : 'Material');
    const unitLabel = input.unitLabel?.trim() || 'General';

    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO materials(college_id, department_id, semester, subject_id, title, file_type, file_name, content_summary, category, unit_label, uploaded_by, created_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            s.collegeId,
            deptId,
            input.semester,
            sub.id,
            input.title.trim(),
            input.fileType,
            input.fileName.trim(),
            input.summary.trim(),
            category,
            unitLabel,
            s.userId,
            new Date().toISOString()
          ).lastInsertRowid
      );
      const isQp = category === 'Question Paper';
      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: deptId,
        studentId: null,
        title: isQp ? `New Question Paper: ${input.subjectCode.toUpperCase()}` : `New Study Material: ${input.subjectCode.toUpperCase()}`,
        body: `${input.title.trim()} (${unitLabel}) — ${input.fileName.trim()}`,
        targetRole: 'student',
        notifType: isQp ? 'question_paper' : 'material',
      });
      this.audit(s, 'material.upload', 'material', id, `${category}: ${input.title}`);
    });
  }

  updateMaterial(
    s: Session,
    materialId: number,
    input: { title: string; fileType: 'PDF' | 'Notes' | 'PPT' | 'Link'; fileName: string; summary: string; category?: string; unitLabel?: string }
  ) {
    this.requireModule(s, 'materials');
    const row = this.db
      .prepare(`SELECT id, department_id FROM materials WHERE id = ? AND college_id = ?`)
      .get(materialId, s.collegeId) as { id: number; department_id: number } | undefined;
    if (!row) throw new ValidationError('Material not found.');
    if (s.role === 'faculty' && row.department_id !== s.departmentId) {
      throw new AccessDenied('Material belongs to another department.');
    }
    if (!input.title.trim() || !input.fileName.trim()) {
      throw new ValidationError('Title and filename are required.');
    }
    const category = input.category?.trim() || 'Material';
    const unitLabel = input.unitLabel?.trim() || 'General';
    this.withTx(() => {
      this.db
        .prepare(
          `UPDATE materials SET title = ?, file_type = ?, file_name = ?, content_summary = ?, category = ?, unit_label = ? WHERE id = ?`
        )
        .run(input.title.trim(), input.fileType, input.fileName.trim(), input.summary.trim(), category, unitLabel, materialId);
      this.audit(s, 'material.update', 'material', materialId, input.title.trim());
    });
  }

  deleteMaterial(s: Session, materialId: number) {
    this.requireModule(s, 'materials');
    const row = this.db
      .prepare(`SELECT id, department_id, title FROM materials WHERE id = ? AND college_id = ?`)
      .get(materialId, s.collegeId) as { id: number; department_id: number; title: string } | undefined;
    if (!row) throw new ValidationError('Material not found.');
    if (s.role === 'faculty' && row.department_id !== s.departmentId) {
      throw new AccessDenied('Material belongs to another department.');
    }
    this.withTx(() => {
      this.db.prepare(`DELETE FROM materials WHERE id = ?`).run(materialId);
      this.audit(s, 'material.delete', 'material', materialId, row.title);
    });
  }

  leaveRequestsForStaff(s: Session) {
    this.requireStaff(s);
    if (s.role === 'faculty') {
      return this.db
        .prepare(
          `SELECT lr.*, st.name AS student_name, st.register_number, d.code AS dept_code
           FROM leave_requests lr
           JOIN students st ON st.id = lr.student_id
           JOIN departments d ON d.id = st.department_id
           WHERE st.college_id = ? AND st.department_id = ?
           ORDER BY CASE lr.status WHEN 'pending' THEN 0 ELSE 1 END, lr.id DESC`
        )
        .all(s.collegeId, s.departmentId);
    }
    return this.db
      .prepare(
        `SELECT lr.*, st.name AS student_name, st.register_number, d.code AS dept_code
         FROM leave_requests lr
         JOIN students st ON st.id = lr.student_id
         JOIN departments d ON d.id = st.department_id
         WHERE st.college_id = ?
         ORDER BY CASE lr.status WHEN 'pending' THEN 0 ELSE 1 END, lr.id DESC`
      )
      .all(s.collegeId);
  }

  reviewLeave(s: Session, leaveId: number, status: 'approved' | 'rejected', note: string) {
    this.requireModule(s, 'leaves');
    const lr = this.db.prepare(`SELECT student_id, from_date, to_date, reason FROM leave_requests WHERE id = ?`).get(leaveId) as
      | { student_id: number; from_date: string; to_date: string; reason: string }
      | undefined;
    if (!lr) throw new ValidationError('Leave request not found.');
    const st = this.scopedStudent(s, lr.student_id);

    const stamp = new Date().toISOString();
    this.withTx(() => {
      this.db
        .prepare(`UPDATE leave_requests SET status = ?, reviewed_by = ?, review_note = ? WHERE id = ?`)
        .run(status, s.userId, note.trim(), leaveId);

      if (status === 'approved') {
        const start = new Date(`${lr.from_date}T00:00:00`);
        const end = new Date(`${lr.to_date}T00:00:00`);
        const upsertAtt = this.db.prepare(
          `INSERT INTO attendance(student_id, date, status, marked_by, updated_at)
           VALUES(?, ?, 'L', ?, ?)
           ON CONFLICT(student_id, date) DO UPDATE SET status = 'L', marked_by = excluded.marked_by, updated_at = excluded.updated_at`
        );
        for (let d = new Date(start.getTime()), steps = 0; d <= end && steps < 60; d = new Date(d.getTime() + 86400000), steps++) {
          upsertAtt.run(lr.student_id, ymd(d), s.userId, stamp);
        }
      }

      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: Number(st.department_id),
        studentId: lr.student_id,
        title: `Leave Request ${status === 'approved' ? 'Approved' : 'Rejected'}`,
        body: `Your leave (${lr.from_date} to ${lr.to_date}) was ${status} by ${s.name}${note.trim() ? `: ${note.trim()}` : '.'}`,
        targetRole: 'student',
        notifType: 'leave_status',
      });
      this.audit(s, 'leave.review', 'leave_request', leaveId, `${status}: ${note.trim()}`);
    });
  }

  certificatesForStaff(s: Session) {
    this.requireStaff(s);
    const where = s.role === 'faculty' ? 'AND st.department_id = ?' : '';
    const args = s.role === 'faculty' ? [s.collegeId, s.departmentId] : [s.collegeId];
    return this.db
      .prepare(
        `SELECT c.*, st.name AS student_name, st.register_number
         FROM certificates c JOIN students st ON st.id = c.student_id
         WHERE c.college_id = ? ${where} ORDER BY c.issued_on DESC`
      )
      .all(...args);
  }

  issueCertificate(s: Session, studentId: number, title: string, category: string) {
    this.requireModule(s, 'certificates');
    this.scopedStudent(s, studentId);
    if (!title.trim()) throw new ValidationError('Certificate title is required.');
    const refCode = `CERT-${Date.now().toString().slice(-6)}`;

    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO certificates(college_id, student_id, title, category, issued_on, reference_code, status, issued_by)
             VALUES(?, ?, ?, ?, ?, ?, 'issued', ?)`
          )
          .run(s.collegeId, studentId, title.trim(), category.trim() || 'Bonafide', ymd(new Date()), refCode, s.userId)
          .lastInsertRowid
      );
      this.audit(s, 'certificate.issue', 'certificate', id, `${refCode} for student=${studentId}`);
    });
  }

  addCalendarEvent(
    s: Session,
    input: { title: string; eventDate: string; eventType: 'Holiday' | 'Exam' | 'Academic' | 'Event'; description: string }
  ) {
    this.requireModule(s, 'calendar');
    if (!input.title.trim() || !input.eventDate) throw new ValidationError('Title and date are required.');
    const deptId = s.role === 'faculty' ? s.departmentId : null;
    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO calendar_events(college_id, department_id, title, event_date, event_type, description)
             VALUES(?, ?, ?, ?, ?, ?)`
          )
          .run(s.collegeId, deptId, input.title.trim(), input.eventDate, input.eventType, input.description.trim())
          .lastInsertRowid
      );
      this.audit(s, 'calendar.add', 'calendar_event', id, input.title.trim());
    });
  }

  addExtraInfo(s: Session, category: string, title: string, content: string) {
    this.requireModule(s, 'extra_info');
    if (!title.trim() || !content.trim()) throw new ValidationError('Title and content are required.');
    const deptId = s.role === 'faculty' ? s.departmentId : null;
    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO extra_information(college_id, department_id, category, title, content, updated_by, updated_at)
             VALUES(?, ?, ?, ?, ?, ?, ?)`
          )
          .run(s.collegeId, deptId, category.trim() || 'General', title.trim(), content.trim(), s.userId, new Date().toISOString())
          .lastInsertRowid
      );
      this.audit(s, 'extra_info.add', 'extra_information', id, title.trim());
    });
  }

  publishAnnouncement(
    s: Session,
    title: string,
    body: string,
    opts?: { targetSection?: string; category?: string }
  ): void {
    this.requireModule(s, 'announcements');
    if (!title.trim() || !body.trim()) throw new ValidationError('Title and message are required.');
    const deptId = s.role === 'faculty' ? s.departmentId : null;
    const targetSection = opts?.targetSection?.trim() || 'All';
    const category = opts?.category?.trim() || (deptId ? 'Department' : 'College');
    const stamp = new Date().toISOString();
    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO announcements(college_id, department_id, title, body, published_by, target_section, category, created_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(s.collegeId, deptId, title.trim(), body.trim(), s.name, targetSection, category, stamp).lastInsertRowid
      );
      this.insertNotification({
        collegeId: s.collegeId,
        departmentId: deptId,
        studentId: null,
        title: `[${category}] ${title.trim()}`,
        body: targetSection && targetSection !== 'All' ? `(${targetSection}) ${body.trim()}` : body.trim(),
        targetRole: 'student',
        notifType: 'announcement',
      });
      this.audit(s, 'announcement.publish', 'announcement', id, title.trim());
    });
  }

  sendNotification(s: Session, title: string, body: string, studentId?: number | null) {
    this.requireStaff(s);
    if (!title.trim() || !body.trim()) throw new ValidationError('Title and message are required.');
    if (studentId != null) {
      this.scopedStudent(s, studentId);
    }
    const deptId = s.role === 'faculty' ? s.departmentId : null;
    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO notifications(college_id, department_id, student_id, title, body, channel, target_role, notif_type, created_at)
             VALUES(?, ?, ?, ?, ?, 'fcm_push', 'student', 'general', ?)`
          )
          .run(s.collegeId, deptId, studentId ?? null, title.trim(), body.trim(), new Date().toISOString()).lastInsertRowid
      );
      this.audit(s, 'notification.send', 'notification', id, title.trim());
    });
  }

  // ------------------------- GLOBAL SEARCH (RBAC ISOLATED) & HELP SUPPORT -------------------------
  globalSearch(s: Session, rawQuery: string) {
    const q = rawQuery.trim().toLowerCase();
    if (!q) {
      return {
        query: '',
        subjects: [],
        materials: [],
        questionPapers: [],
        assignments: [],
        exams: [],
        timetable: [],
        announcements: [],
        notifications: [],
        students: [],
      };
    }

    const match = (...fields: Array<unknown>) =>
      fields.some((f) => f != null && String(f).toLowerCase().includes(q));

    const subjRows =
      s.departmentId != null
        ? (this.db
            .prepare(`SELECT id, code, name, semester, credits FROM subjects WHERE college_id = ? AND department_id = ? ORDER BY semester, code`)
            .all(s.collegeId, s.departmentId) as Array<Record<string, any>>)
        : (this.db
            .prepare(`SELECT id, code, name, semester, credits FROM subjects WHERE college_id = ? ORDER BY semester, code`)
            .all(s.collegeId) as Array<Record<string, any>>);

    const rawMaterials = s.role === 'student' ? (this.myMaterials(s) as Array<Record<string, any>>) : (this.materialsForStaff(s) as Array<Record<string, any>>);
    const matchedMaterials = rawMaterials.filter((m) =>
      match(m.title, m.file_name, m.content_summary, m.subject_code, m.subject_name, m.unit_label, m.category)
    );

    const rawAssignments =
      s.role === 'student' ? (this.myAssignments(s) as Array<Record<string, any>>) : (this.assignmentsForStaff(s) as Array<Record<string, any>>);
    const rawExams = s.role === 'student' ? (this.myExams(s) as Array<Record<string, any>>) : (this.examsForStaff(s) as Array<Record<string, any>>);
    const rawTimetable =
      s.role === 'student' ? (this.myTimetable(s) as Array<Record<string, any>>) : (this.timetableForStaff(s) as Array<Record<string, any>>);
    const rawAnnouncements = this.announcements(s) as Array<Record<string, any>>;
    const rawNotifications = this.myNotifications(s) as Array<Record<string, any>>;

    const matchedStudents =
      s.role === 'faculty' || s.role === 'admin'
        ? (this.students(s) as Array<Record<string, any>>).filter((st) =>
            match(st.name, st.register_number, st.dept_code, st.email, st.semester)
          )
        : [];

    return {
      query: rawQuery.trim(),
      subjects: subjRows.filter((sb) => match(sb.code, sb.name, `sem ${sb.semester}`)),
      materials: matchedMaterials.filter((m) => m.category !== 'Question Paper'),
      questionPapers: matchedMaterials.filter((m) => m.category === 'Question Paper'),
      assignments: rawAssignments.filter((a) => match(a.title, a.description, a.subject_code, a.subject_name, a.attachment_name)),
      exams: rawExams.filter((e) => match(e.code, e.name, e.exam_type, e.room, e.date, e.session)),
      timetable: rawTimetable.filter((t) => match(t.subject_code, t.subject_name, t.day_of_week, t.faculty_name, t.room)),
      announcements: rawAnnouncements.filter((an) => match(an.title, an.body, an.category, an.target_section, an.published_by)),
      notifications: rawNotifications.filter((n) => match(n.title, n.body, n.notif_type)),
      students: matchedStudents,
    };
  }

  listSupportIssues(s: Session) {
    if (s.role === 'admin') {
      return this.db
        .prepare(`SELECT * FROM support_issues WHERE college_id = ? ORDER BY id DESC LIMIT 50`)
        .all(s.collegeId);
    }
    return this.db
      .prepare(`SELECT * FROM support_issues WHERE college_id = ? AND user_id = ? ORDER BY id DESC LIMIT 30`)
      .all(s.collegeId, s.userId);
  }

  createSupportIssue(
    s: Session,
    input: { category: string; subject: string; description: string; contactPhone?: string }
  ) {
    if (!input.subject.trim() || !input.description.trim()) {
      throw new ValidationError('Issue subject and description are required.');
    }
    const stamp = new Date().toISOString();
    return this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO support_issues(college_id, user_id, role, user_name, category, subject, description, contact_phone, status, created_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
          )
          .run(
            s.collegeId,
            s.userId,
            s.role,
            s.name,
            input.category.trim() || 'Technical Issue',
            input.subject.trim(),
            input.description.trim(),
            input.contactPhone?.trim() || null,
            stamp
          ).lastInsertRowid
      );
      this.audit(s, 'support.issue', 'support_issue', id, input.subject.trim());
      return { id, status: 'open', createdAt: stamp };
    });
  }

  // ------------------------- 12 REPORTS / TEMPLATES -------------------------
  generateReport(
    s: Session,
    templateKey: string,
    filters?: { departmentId?: number; semester?: number; status?: string; fields?: string[] }
  ): { title: string; headers: string[]; rows: string[][] } {
    this.requireModule(s, 'templates');
    const meta = REPORT_TEMPLATES[templateKey];
    if (!meta) throw new ValidationError(`Unknown template "${templateKey}".`);

    let studentRows = this.students(s) as Array<Record<string, any>>;
    if (filters?.departmentId) {
      studentRows = studentRows.filter((r) => Number(r.department_id) === Number(filters.departmentId));
    }
    if (filters?.semester) {
      studentRows = studentRows.filter((r) => Number(r.semester) === Number(filters.semester));
    }

    const fullHeaders = meta.fields;
    const rawMatrix: string[][] = [];

    switch (templateKey) {
      case 'students':
        for (const r of studentRows) {
          rawMatrix.push([
            String(r.register_number),
            String(r.name),
            String(r.dept_code),
            String(r.section_name ?? 'A'),
            String(r.semester),
            String(r.academic_year),
            String(r.mobile ?? ''),
            String(r.email ?? ''),
          ]);
        }
        break;
      case 'attendance_daily': {
        const today = ymd(new Date());
        const map = this.attendanceOn(s, today);
        for (const r of studentRows) {
          const st = map[r.id] ?? 'Not marked';
          rawMatrix.push([String(r.register_number), String(r.name), String(r.dept_code), today, st]);
        }
        break;
      }
      case 'attendance_pct':
        for (const r of studentRows) {
          const a = this.attendanceForStudentInternal(r.id, s.collegeId);
          rawMatrix.push([
            String(r.register_number),
            String(r.name),
            String(r.dept_code),
            String(a.total),
            String(a.present),
            String(a.absent),
            String(a.leave),
            String(a.od),
            String(a.halfDay),
            `${a.pct.toFixed(1)}%`,
          ]);
        }
        break;
      case 'fees':
        for (const r of studentRows) {
          const f = this.feesForStudentInternal(r.id);
          rawMatrix.push([
            String(r.register_number),
            String(r.name),
            String(r.dept_code),
            String(f.academicYear),
            String(f.total),
            String(f.paid),
            String(f.pending),
            String(f.due ?? ''),
          ]);
        }
        break;
      case 'arrears':
        for (const r of studentRows) {
          const arr = this.arrearsForStudentInternal(r.id) as Array<Record<string, any>>;
          for (const a of arr) {
            if (filters?.status && a.status !== filters.status) continue;
            rawMatrix.push([
              String(r.register_number),
              String(r.name),
              String(r.dept_code),
              String(a.code),
              String(a.name),
              String(a.semester),
              String(a.status),
            ]);
          }
        }
        break;
      case 'marks':
        for (const r of studentRows) {
          const ms = this.marksForStudentInternal(r.id) as Array<Record<string, any>>;
          for (const m of ms) {
            rawMatrix.push([
              String(r.register_number),
              String(r.name),
              String(m.code),
              String(m.name),
              String(m.assessment),
              String(m.marks),
              String(m.max_marks),
              String(m.grade ?? ''),
            ]);
          }
        }
        break;
      case 'semester_results':
        for (const r of studentRows) {
          const ms = this.marksForStudentInternal(r.id) as Array<Record<string, any>>;
          for (const m of ms.filter((x) => String(x.assessment).toLowerCase().includes('semester'))) {
            const pass = Number(m.marks) >= Number(m.max_marks) * 0.5 ? 'PASS' : 'RA';
            rawMatrix.push([
              String(r.register_number),
              String(r.name),
              String(m.code),
              String(m.name),
              String(m.marks),
              String(m.max_marks),
              String(m.grade ?? ''),
              pass,
            ]);
          }
        }
        break;
      case 'exam_timetable': {
        const ex = this.examsForStaff(s) as Array<Record<string, any>>;
        for (const e of ex) {
          if (filters?.semester && Number(e.semester) !== Number(filters.semester)) continue;
          rawMatrix.push([
            String(e.dept_code),
            String(e.semester),
            String(e.exam_type),
            String(e.date),
            String(e.session),
            String(e.code),
            String(e.name),
            String(e.room ?? ''),
          ]);
        }
        break;
      }
      case 'student_list':
        for (const r of studentRows) {
          rawMatrix.push([
            String(r.register_number),
            String(r.name),
            String(r.dept_code),
            String(r.semester),
            r.user_id ? 'Registered' : 'Pending Registration',
          ]);
        }
        break;
      case 'staff_details': {
        const facRows =
          s.role === 'admin'
            ? (this.facultyList(s) as Array<Record<string, any>>)
            : (this.db
                .prepare(
                  `SELECT f.*, d.code AS dept_code FROM faculty f JOIN departments d ON d.id = f.department_id
                   WHERE f.college_id = ? AND f.department_id = ? ORDER BY f.staff_id`
                )
                .all(s.collegeId, s.departmentId) as Array<Record<string, any>>);
        for (const f of facRows) {
          rawMatrix.push([
            String(f.staff_id),
            String(f.name),
            String(f.dept_code),
            String(f.mobile),
            f.is_advisor === 1 ? 'Yes' : 'No',
            f.user_id ? 'Active' : 'Not registered',
          ]);
        }
        break;
      }
      case 'department_details': {
        const depts = this.departments(s.collegeId) as Array<Record<string, any>>;
        for (const d of depts) {
          if (s.role === 'faculty' && Number(d.id) !== s.departmentId) continue;
          const fc = (
            this.db.prepare(`SELECT COUNT(*) AS c FROM faculty WHERE department_id = ?`).get(d.id) as { c: number }
          ).c;
          const sc = (
            this.db.prepare(`SELECT COUNT(*) AS c FROM students WHERE department_id = ?`).get(d.id) as { c: number }
          ).c;
          rawMatrix.push([String(d.code), String(d.name), String(d.hod_name ?? 'Unassigned'), String(fc), String(sc)]);
        }
        break;
      }
      case 'custom_report':
        for (const r of studentRows) {
          const a = this.attendanceForStudentInternal(r.id, s.collegeId);
          const f = this.feesForStudentInternal(r.id);
          const arr = (this.arrearsForStudentInternal(r.id) as Array<{ status: string }>).filter(
            (x) => x.status === 'pending'
          ).length;
          rawMatrix.push([
            String(r.register_number),
            String(r.name),
            String(r.dept_code),
            String(r.semester),
            `${a.pct.toFixed(1)}%`,
            String(f.pending),
            String(arr),
          ]);
        }
        break;
    }

    const selectedFields =
      filters?.fields && filters.fields.length > 0
        ? fullHeaders.filter((h) => filters.fields!.includes(h))
        : fullHeaders;
    const indices = selectedFields.map((h) => fullHeaders.indexOf(h)).filter((i) => i >= 0);

    return {
      title: meta.title,
      headers: selectedFields,
      rows: rawMatrix.map((row) => indices.map((i) => row[i] ?? '')),
    };
  }

  // ------------------------- ADMIN (COLLEGE-SCOPED ONLY) -------------------------
  adminOverview(s: Session) {
    this.requireAdmin(s);
    const college = this.db.prepare(`SELECT * FROM colleges WHERE id = ?`).get(s.collegeId);
    const depts = this.departments(s.collegeId);
    const fac = this.facultyList(s);
    const students = this.students(s);
    const years = this.db
      .prepare(`SELECT * FROM academic_years WHERE college_id = ? ORDER BY label DESC`)
      .all(s.collegeId);
    const semesters = this.db
      .prepare(
        `SELECT sem.*, ay.label AS academic_year_label FROM semesters sem
         JOIN academic_years ay ON ay.id = sem.academic_year_id
         WHERE sem.college_id = ? ORDER BY ay.label DESC, sem.number DESC`
      )
      .all(s.collegeId);
    const sections = this.classSections(s);
    const policy = this.getAttendancePolicy(s.collegeId);
    const securityPolicy = this.getSecurityPolicy(s.collegeId);
    const courses = this.adminCourses(s);
    const subjects = this.subjects(s);

    const feeAgg = this.db
      .prepare(
        `SELECT COALESCE(SUM(f.total), 0) AS total_billed
         FROM fees f JOIN students st ON st.id = f.student_id
         WHERE st.college_id = ?`
      )
      .get(s.collegeId) as { total_billed: number };
    const paidAgg = this.db
      .prepare(
        `SELECT COALESCE(SUM(fp.amount), 0) AS total_paid
         FROM fee_payments fp JOIN students st ON st.id = fp.student_id
         WHERE st.college_id = ?`
      )
      .get(s.collegeId) as { total_paid: number };

    const attRows = this.db
      .prepare(
        `SELECT a.status
         FROM attendance a JOIN students st ON st.id = a.student_id
         WHERE st.college_id = ?`
      )
      .all(s.collegeId) as Array<{ status: string }>;

    let attWeighted = 0;
    for (const r of attRows) {
      if (r.status === 'P') attWeighted += 1;
      else if (r.status === 'L' && policy.leaveCountsAsPresent) attWeighted += 1;
      else if (r.status === 'OD' && policy.odCountsAsPresent) attWeighted += 1;
      else if (r.status === 'HD') attWeighted += policy.halfDayWeight;
    }
    const avgAttendancePct =
      attRows.length === 0 ? 0 : Math.round((attWeighted * 1000) / attRows.length) / 10;

    const feesCollected = Number(paidAgg?.total_paid ?? 0);
    const feesTotal = Number(feeAgg?.total_billed ?? 0);
    const feesPending = Math.max(0, feesTotal - feesCollected);

    return {
      college,
      departments: depts,
      faculty: fac,
      studentCount: students.length,
      avgAttendancePct,
      feesCollected,
      feesPending,
      academicYears: years,
      semesters,
      sections,
      courses,
      subjects,
      attendancePolicy: policy,
      securityPolicy,
      allModules: [...ALL_FACULTY_MODULES],
    };
  }

  adminDatabaseAndSecurityInfo(s: Session) {
    this.requireAdmin(s);
    const pr = this.db.prepare('PRAGMA user_version').get() as { user_version: number } | undefined;

    const TABLE_CATALOG: ReadonlyArray<{ name: string; category: string; description: string }> = [
      { name: 'colleges', category: 'Core Campus', description: 'Tenant institution profiles & status' },
      { name: 'departments', category: 'Core Campus', description: 'Academic departments & HOD assignments' },
      { name: 'courses', category: 'Core Campus', description: 'Degree & honours programmes per department' },
      { name: 'academic_years', category: 'Core Campus', description: 'Active and archival academic year windows' },
      { name: 'semesters', category: 'Core Campus', description: 'Semester states linked to academic years' },
      { name: 'class_sections', category: 'Core Campus', description: 'Sections & class advisor bindings' },
      { name: 'college_settings', category: 'Core Campus', description: 'Attendance weights, OTP & session policies' },
      { name: 'users', category: 'Identity & Security', description: 'Role accounts (hashed credentials only)' },
      { name: 'device_sessions', category: 'Identity & Security', description: 'Active/revoked browser & app sessions' },
      { name: 'trusted_devices', category: 'Identity & Security', description: 'Authorized device fingerprints per user' },
      { name: 'login_attempts', category: 'Identity & Security', description: 'Brute-force counters & lockout timers' },
      { name: 'login_history', category: 'Identity & Security', description: 'Timestamped sign-in & device telemetry' },
      { name: 'security_events', category: 'Identity & Security', description: 'Alerts for lockouts, MFA & revocations' },
      { name: 'otp_challenges', category: 'Identity & Security', description: 'Salted OTP challenges for activation/reset' },
      { name: 'mfa_challenges', category: 'Identity & Security', description: 'Salted Admin/Device MFA verification codes' },
      { name: 'faculty_permissions', category: 'Identity & Security', description: 'Per-module faculty access control matrix' },
      { name: 'audit_logs', category: 'Identity & Security', description: 'Immutable staff/admin mutation trail' },
      { name: 'students', category: 'Academics & Operations', description: 'Student rosters scoped to college/dept' },
      { name: 'faculty', category: 'Academics & Operations', description: 'Faculty staff profiles & advisor links' },
      { name: 'subjects', category: 'Academics & Operations', description: 'Department subjects & credit catalog' },
      { name: 'attendance', category: 'Academics & Operations', description: 'Daily P/A/L/OD/HD attendance ledger' },
      { name: 'fees', category: 'Academics & Operations', description: 'Student fee assessments & due dates' },
      { name: 'fee_payments', category: 'Academics & Operations', description: 'Installment & receipt payment history' },
      { name: 'arrears', category: 'Academics & Operations', description: 'Pending/cleared backlog subject tracking' },
      { name: 'marks', category: 'Academics & Operations', description: 'Internal, model & end-semester marks' },
      { name: 'exams', category: 'Academics & Operations', description: 'Scheduled exam timetable & halls' },
      { name: 'timetables', category: 'Academics & Operations', description: 'Weekly period & room schedule' },
      { name: 'assignments', category: 'Academics & Operations', description: 'Coursework briefs & due dates' },
      { name: 'assignment_submissions', category: 'Academics & Operations', description: 'Student assignment PDFs & faculty evaluations' },
      { name: 'materials', category: 'Academics & Operations', description: 'PDF, Notes, PPT & Question Paper resources' },
      { name: 'certificates', category: 'Academics & Operations', description: 'Issued bonafide & conduct certificates' },
      { name: 'leave_requests', category: 'Academics & Operations', description: 'Student leave applications & reviews' },
      { name: 'announcements', category: 'Notices & Reports', description: 'Campus & department official bulletins' },
      { name: 'notifications', category: 'Notices & Reports', description: 'Targeted alerts & read tracking' },
      { name: 'calendar_events', category: 'Notices & Reports', description: 'Holidays, exams & campus events' },
      { name: 'extra_information', category: 'Notices & Reports', description: 'Library, hostel & rules handbooks' },
      { name: 'templates', category: 'Notices & Reports', description: 'Saved Excel/Word/PDF/CSV report layouts' },
      { name: 'support_issues', category: 'Notices & Reports', description: 'User-reported application support tickets' },
    ];

    const existingTables = new Set(
      (this.db.prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`).all() as Array<{ name: string }>).map(
        (r) => r.name
      )
    );

    const tables = TABLE_CATALOG.filter((t) => existingTables.has(t.name)).map((t) => {
      const row = this.db.prepare(`SELECT COUNT(*) AS c FROM "${t.name}"`).get() as { c: number };
      return {
        name: t.name,
        category: t.category,
        description: t.description,
        rowCount: Number(row?.c ?? 0),
      };
    });

    return {
      engine: 'SQLite (node:sqlite) + Cloud Firestore',
      schemaVersion: Number(pr?.user_version ?? 3),
      tableCount: tables.length,
      firestoreProjectId: 'funky-drummer-kxjsq',
      firestoreDatabaseId: 'ai-studio-collegemanagemen-71e65573-ab3d-49ed-983f-31f346c1ed4d',
      tables,
      securityControls: [
        {
          name: 'Password Hashing (scrypt + Random Salt)',
          status: 'Active',
          detail: 'All user passwords and OTP codes use per-record random salts with scrypt key derivation.',
        },
        {
          name: 'Signed HttpOnly Partitioned Session Cookies',
          status: 'Active',
          detail: 'HMAC-SHA256 tokens validated against token_version & device_sessions on every request.',
        },
        {
          name: 'Brute-Force Account Lockout',
          status: 'Active',
          detail: 'Repeated failed password attempts lock the account and log a security event.',
        },
        {
          name: 'Admin Mandatory MFA & Trusted Devices',
          status: 'Active',
          detail: 'Admin sign-ins enforce 6-digit OTP verification and browser device trust validation.',
        },
        {
          name: 'Strict Server-Side RBAC & Tenant Isolation',
          status: 'Active',
          detail: 'Every endpoint verifies role, college_id, and student/faculty ownership server-side.',
        },
      ],
    };
  }

  adminCourses(s: Session) {
    this.requireAdmin(s);
    return this.db
      .prepare(
        `SELECT c.*, d.code AS dept_code, d.name AS dept_name
         FROM courses c JOIN departments d ON d.id = c.department_id
         WHERE c.college_id = ? ORDER BY c.code`
      )
      .all(s.collegeId);
  }

  addCourse(s: Session, input: { departmentId: number; code: string; name: string; degree: string; durationYears: number }) {
    this.requireAdmin(s);
    if (!input.code.trim() || !input.name.trim()) throw new ValidationError('Course code and name are required.');
    const dept = this.db.prepare(`SELECT id FROM departments WHERE id = ? AND college_id = ?`).get(input.departmentId, s.collegeId);
    if (!dept) throw new AccessDenied('Department outside your college.');
    const upper = input.code.trim().toUpperCase();
    const dup = this.db.prepare(`SELECT id FROM courses WHERE college_id = ? AND UPPER(code) = ?`).get(s.collegeId, upper);
    if (dup) throw new ValidationError(`Course code "${upper}" already exists.`);

    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(`INSERT INTO courses(college_id, department_id, code, name, degree, duration_years) VALUES(?, ?, ?, ?, ?, ?)`)
          .run(s.collegeId, input.departmentId, upper, input.name.trim(), input.degree.trim() || 'B.Sc', input.durationYears || 3)
          .lastInsertRowid
      );
      this.audit(s, 'course.add', 'course', id, upper);
    });
  }

  addSubject(s: Session, input: { departmentId: number; semester: number; code: string; name: string; credits: number }) {
    this.requireAdmin(s);
    if (!input.code.trim() || !input.name.trim()) throw new ValidationError('Subject code and name are required.');
    const dept = this.db.prepare(`SELECT id FROM departments WHERE id = ? AND college_id = ?`).get(input.departmentId, s.collegeId);
    if (!dept) throw new AccessDenied('Department outside your college.');
    const upper = input.code.trim().toUpperCase();
    const dup = this.db
      .prepare(`SELECT id FROM subjects WHERE college_id = ? AND department_id = ? AND UPPER(code) = ?`)
      .get(s.collegeId, input.departmentId, upper);
    if (dup) throw new ValidationError(`Subject "${upper}" already exists in this department.`);

    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(`INSERT INTO subjects(college_id, department_id, semester, code, name, credits) VALUES(?, ?, ?, ?, ?, ?)`)
          .run(s.collegeId, input.departmentId, input.semester || 1, upper, input.name.trim(), input.credits || 4)
          .lastInsertRowid
      );
      this.audit(s, 'subject.add', 'subject', id, upper);
    });
  }

  adminUserAccounts(s: Session) {
    this.requireAdmin(s);
    return this.db
      .prepare(
        `SELECT u.id, u.role, u.department_id, u.mobile, u.display_name, u.status, u.mfa_enabled, u.biometric_enabled, u.failed_attempts, u.locked_until, u.admin_code,
                d.code AS dept_code
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
         WHERE u.college_id = ?
         ORDER BY CASE u.role WHEN 'admin' THEN 1 WHEN 'faculty' THEN 2 ELSE 3 END, u.display_name`
      )
      .all(s.collegeId);
  }

  updateUserAccountStatus(s: Session, userId: number, status: 'active' | 'locked' | 'disabled') {
    this.requireAdmin(s);
    if (userId === s.userId) {
      throw new ValidationError('Cannot lock or disable your own active Admin account.');
    }
    const target = this.db
      .prepare(`SELECT id, role, mobile, admin_code, ref_id FROM users WHERE id = ? AND college_id = ?`)
      .get(userId, s.collegeId) as
      | { id: number; role: string; mobile: string; admin_code: string | null; ref_id: number | null }
      | undefined;
    if (!target) throw new AccessDenied('User account does not belong to your college.');

    this.withTx(() => {
      this.db
        .prepare(
          `UPDATE users SET status = ?, failed_attempts = CASE WHEN ? = 'active' THEN 0 ELSE failed_attempts END,
           locked_until = CASE WHEN ? = 'active' THEN NULL ELSE locked_until END
           WHERE id = ?`
        )
        .run(status, status, status, userId);

      if (status !== 'active') {
        this.db.prepare(`UPDATE device_sessions SET status = 'revoked' WHERE user_id = ? AND status = 'active'`).run(userId);
        this.db.prepare(`UPDATE users SET token_version = token_version + 1 WHERE id = ?`).run(userId);
      } else {
        const identifiers = new Set<string>();
        if (target.mobile?.trim()) identifiers.add(target.mobile.trim().toUpperCase());
        if (target.admin_code?.trim()) identifiers.add(target.admin_code.trim().toUpperCase());
        if (target.role === 'student' && target.ref_id) {
          const st = this.db
            .prepare(`SELECT register_number FROM students WHERE id = ? AND college_id = ?`)
            .get(target.ref_id, s.collegeId) as { register_number: string } | undefined;
          if (st?.register_number?.trim()) identifiers.add(st.register_number.trim().toUpperCase());
        } else if (target.role === 'faculty' && target.ref_id) {
          const fc = this.db
            .prepare(`SELECT staff_id FROM faculty WHERE id = ? AND college_id = ?`)
            .get(target.ref_id, s.collegeId) as { staff_id: string } | undefined;
          if (fc?.staff_id?.trim()) identifiers.add(fc.staff_id.trim().toUpperCase());
        }
        const idList = [...identifiers];
        if (idList.length > 0) {
          const placeholders = idList.map(() => '?').join(', ');
          this.db
            .prepare(`DELETE FROM login_attempts WHERE role = ? AND UPPER(identifier) IN (${placeholders})`)
            .run(target.role, ...idList);
        }
      }
      this.logSecurityEvent(s.collegeId, userId, target.role, `account_${status}`, status === 'active' ? 'info' : 'warning', `Account set to ${status} by ${s.name}.`);
      this.audit(s, 'account.status', 'user', userId, status);
    });
  }

  adminSecurityDashboard(s: Session) {
    this.requireAdmin(s);
    const events = this.db
      .prepare(
        `SELECT se.*, u.display_name, u.mobile
         FROM security_events se LEFT JOIN users u ON u.id = se.user_id
         WHERE se.college_id = ? ORDER BY se.id DESC LIMIT 60`
      )
      .all(s.collegeId);

    const activeSessions = this.db
      .prepare(
        `SELECT ds.session_id, ds.user_id, ds.role, ds.device_name, ds.device_type, ds.app_version, ds.is_trusted, ds.status, ds.created_at, ds.expires_at, ds.last_active_at,
                u.display_name
         FROM device_sessions ds
         JOIN users u ON u.id = ds.user_id
         WHERE u.college_id = ? AND ds.status = 'active'
         ORDER BY ds.last_active_at DESC`
      )
      .all(s.collegeId);

    const recentLogins = this.db
      .prepare(
        `SELECT lh.id, lh.user_id, lh.role, lh.login_date, lh.login_time, lh.device_type, lh.device_name, lh.app_version, lh.auth_result, lh.security_event,
                u.display_name
         FROM login_history lh
         JOIN users u ON u.id = lh.user_id
         WHERE u.college_id = ?
         ORDER BY lh.id DESC LIMIT 50`
      )
      .all(s.collegeId);

    return {
      events,
      activeSessions,
      recentLogins,
      policy: this.getSecurityPolicy(s.collegeId),
      accounts: this.adminUserAccounts(s),
    };
  }

  resolveSecurityEvent(s: Session, eventId: number) {
    this.requireAdmin(s);
    const ev = this.db
      .prepare(`SELECT id FROM security_events WHERE id = ? AND college_id = ?`)
      .get(eventId, s.collegeId);
    if (!ev) throw new AccessDenied('Security event outside your college.');
    this.withTx(() => {
      this.db.prepare(`UPDATE security_events SET resolved = 1 WHERE id = ?`).run(eventId);
      this.audit(s, 'security.event_resolve', 'security_event', eventId, 'Marked resolved');
    });
  }

  updateCollegeSecuritySettings(
    s: Session,
    settings: {
      allowStudentRegistration?: boolean;
      sessionTimeoutMinutes?: number;
      maxLoginAttempts?: number;
      lockoutMinutes?: number;
      requireStudentOtp?: boolean;
      requireFacultyDeviceCheck?: boolean;
    }
  ) {
    this.requireAdmin(s);
    const cur = this.getSecurityPolicy(s.collegeId);
    const allowReg = settings.allowStudentRegistration !== undefined ? (settings.allowStudentRegistration ? 1 : 0) : cur.allowStudentRegistration ? 1 : 0;
    const timeout = Math.min(1440, Math.max(15, Number(settings.sessionTimeoutMinutes ?? cur.sessionTimeoutMinutes)));
    const maxAttempts = Math.min(12, Math.max(3, Number(settings.maxLoginAttempts ?? cur.maxLoginAttempts)));
    const lockMins = Math.min(120, Math.max(1, Number(settings.lockoutMinutes ?? cur.lockoutMinutes)));
    const reqStuOtp = settings.requireStudentOtp !== undefined ? (settings.requireStudentOtp ? 1 : 0) : cur.requireStudentOtp ? 1 : 0;
    const reqFacDev = settings.requireFacultyDeviceCheck !== undefined ? (settings.requireFacultyDeviceCheck ? 1 : 0) : cur.requireFacultyDeviceCheck ? 1 : 0;

    this.withTx(() => {
      this.db
        .prepare(
          `INSERT INTO college_settings(college_id, allow_student_registration, session_timeout_minutes, max_login_attempts, lockout_minutes, require_student_otp, require_faculty_device_check)
           VALUES(?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(college_id) DO UPDATE SET
             allow_student_registration = excluded.allow_student_registration,
             session_timeout_minutes = excluded.session_timeout_minutes,
             max_login_attempts = excluded.max_login_attempts,
             lockout_minutes = excluded.lockout_minutes,
             require_student_otp = excluded.require_student_otp,
             require_faculty_device_check = excluded.require_faculty_device_check`
        )
        .run(s.collegeId, allowReg, timeout, maxAttempts, lockMins, reqStuOtp, reqFacDev);
      this.audit(
        s,
        'policy.security',
        'college',
        s.collegeId,
        `reg=${allowReg} timeout=${timeout}m maxAttempts=${maxAttempts}`
      );
    });
  }

  exportBackupSnapshot(s: Session) {
    this.requireAdmin(s);
    const stamp = new Date().toISOString();
    this.db.prepare(`UPDATE college_settings SET last_backup_at = ? WHERE college_id = ?`).run(stamp, s.collegeId);
    this.audit(s, 'backup.export', 'college', s.collegeId, 'College JSON snapshot exported');

    return {
      exportedAt: stamp,
      college: this.db.prepare(`SELECT * FROM colleges WHERE id = ?`).get(s.collegeId),
      departments: this.departments(s.collegeId),
      courses: this.adminCourses(s),
      subjects: this.subjects(s),
      faculty: this.facultyList(s),
      students: this.students(s),
      exams: this.examsForStaff(s),
      timetables: this.timetableForStaff(s),
      announcements: this.announcements(s),
    };
  }

  updateCollegeDetails(s: Session, name: string, code: string, address: string) {
    this.requireAdmin(s);
    if (!name.trim() || !code.trim()) throw new ValidationError('College name and code are required.');
    this.withTx(() => {
      this.db
        .prepare(`UPDATE colleges SET name = ?, code = ?, address = ? WHERE id = ?`)
        .run(name.trim(), code.trim().toUpperCase(), address.trim(), s.collegeId);
      this.audit(s, 'college.update', 'college', s.collegeId, name.trim());
    });
  }

  updateAttendancePolicy(s: Session, policy: AttendancePolicy) {
    this.requireAdmin(s);
    if (policy.halfDayWeight < 0 || policy.halfDayWeight > 1) {
      throw new ValidationError('Half-day weight must be between 0 and 1.');
    }
    this.withTx(() => {
      this.db
        .prepare(
          `INSERT INTO college_settings(college_id, leave_counts_as_present, od_counts_as_present, half_day_weight)
           VALUES(?, ?, ?, ?)
           ON CONFLICT(college_id) DO UPDATE SET
             leave_counts_as_present = excluded.leave_counts_as_present,
             od_counts_as_present = excluded.od_counts_as_present,
             half_day_weight = excluded.half_day_weight`
        )
        .run(s.collegeId, policy.leaveCountsAsPresent ? 1 : 0, policy.odCountsAsPresent ? 1 : 0, policy.halfDayWeight);
      this.audit(
        s,
        'policy.attendance',
        'college',
        s.collegeId,
        `leave=${policy.leaveCountsAsPresent} od=${policy.odCountsAsPresent} hd=${policy.halfDayWeight}`
      );
    });
  }

  addDepartment(s: Session, name: string, code: string, hod: string) {
    this.requireAdmin(s);
    if (!name.trim() || !code.trim()) throw new ValidationError('Department name and code are required.');
    const upper = code.trim().toUpperCase();
    const dup = this.db
      .prepare(`SELECT id FROM departments WHERE college_id = ? AND UPPER(code) = ?`)
      .get(s.collegeId, upper);
    if (dup) throw new ValidationError(`Department code "${upper}" already exists.`);

    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(`INSERT INTO departments(college_id, name, code, hod_name) VALUES(?, ?, ?, ?)`)
          .run(s.collegeId, name.trim(), upper, hod.trim() || null).lastInsertRowid
      );
      this.audit(s, 'department.add', 'department', id, upper);
    });
  }

  setHod(s: Session, departmentId: number, hod: string) {
    this.requireAdmin(s);
    const dept = this.db
      .prepare(`SELECT id FROM departments WHERE id = ? AND college_id = ?`)
      .get(departmentId, s.collegeId);
    if (!dept) throw new AccessDenied('Department is outside your college.');
    this.withTx(() => {
      this.db.prepare(`UPDATE departments SET hod_name = ? WHERE id = ?`).run(hod.trim() || null, departmentId);
      this.audit(s, 'department.hod', 'department', departmentId, hod.trim());
    });
  }

  facultyList(s: Session) {
    this.requireAdmin(s);
    const list = this.db
      .prepare(
        `SELECT f.*, d.code AS dept_code, d.name AS dept_name
         FROM faculty f JOIN departments d ON d.id = f.department_id
         WHERE f.college_id = ? ORDER BY d.code, f.staff_id`
      )
      .all(s.collegeId) as Array<Record<string, any>>;

    const getPerms = this.db.prepare(
      `SELECT module_key FROM faculty_permissions WHERE faculty_id = ? AND allowed = 1`
    );
    return list.map((f) => ({
      ...f,
      permissions: (getPerms.all(f.id) as Array<{ module_key: string }>).map((p) => p.module_key),
    }));
  }

  addFaculty(s: Session, staffId: string, name: string, mobile: string, deptCode: string, isAdvisor: boolean) {
    this.requireAdmin(s);
    if (!staffId.trim() || !name.trim()) throw new ValidationError('Staff ID and name are required.');
    if (!/^\d{10}$/.test(mobile.trim())) throw new ValidationError('Mobile number must be 10 digits.');
    const dept = this.db
      .prepare(`SELECT id FROM departments WHERE college_id = ? AND UPPER(code) = UPPER(?)`)
      .get(s.collegeId, deptCode.trim()) as { id: number } | undefined;
    if (!dept) throw new ValidationError(`Department code "${deptCode}" not found.`);

    const dup = this.db
      .prepare(`SELECT id FROM faculty WHERE college_id = ? AND UPPER(staff_id) = UPPER(?)`)
      .get(s.collegeId, staffId.trim());
    if (dup) throw new ValidationError('Staff ID already exists.');

    this.withTx(() => {
      const fid = Number(
        this.db
          .prepare(
            `INSERT INTO faculty(college_id, department_id, staff_id, name, mobile, is_advisor)
             VALUES(?, ?, ?, ?, ?, ?)`
          )
          .run(s.collegeId, dept.id, staffId.trim(), name.trim(), mobile.trim(), isAdvisor ? 1 : 0).lastInsertRowid
      );
      for (const mod of ALL_FACULTY_MODULES) {
        this.db
          .prepare(`INSERT INTO faculty_permissions(college_id, faculty_id, module_key, allowed, updated_by) VALUES(?, ?, ?, 1, ?)`)
          .run(s.collegeId, fid, mod, s.userId);
      }
      this.audit(s, 'faculty.add', 'faculty', fid, staffId.trim());
    });
  }

  setFacultyPermissions(s: Session, facultyId: number, allowedModules: string[]) {
    this.requireAdmin(s);
    const fac = this.db
      .prepare(`SELECT id FROM faculty WHERE id = ? AND college_id = ?`)
      .get(facultyId, s.collegeId);
    if (!fac) throw new AccessDenied('Faculty member does not belong to your college.');

    const allowedSet = new Set(allowedModules);
    this.withTx(() => {
      for (const mod of ALL_FACULTY_MODULES) {
        this.db
          .prepare(
            `INSERT INTO faculty_permissions(college_id, faculty_id, module_key, allowed, updated_by)
             VALUES(?, ?, ?, ?, ?)
             ON CONFLICT(faculty_id, module_key) DO UPDATE SET allowed = excluded.allowed, updated_by = excluded.updated_by`
          )
          .run(s.collegeId, facultyId, mod, allowedSet.has(mod) ? 1 : 0, s.userId);
      }
      this.audit(s, 'faculty.permissions', 'faculty', facultyId, `modules=${allowedModules.length}`);
    });
  }

  assignClassAdvisor(s: Session, sectionId: number, facultyId: number) {
    this.requireAdmin(s);
    const sec = this.db
      .prepare(`SELECT id, department_id FROM class_sections WHERE id = ? AND college_id = ?`)
      .get(sectionId, s.collegeId) as { id: number; department_id: number } | undefined;
    if (!sec) throw new AccessDenied('Class section outside your college.');
    const fac = this.db
      .prepare(`SELECT id, department_id FROM faculty WHERE id = ? AND college_id = ?`)
      .get(facultyId, s.collegeId) as { id: number; department_id: number } | undefined;
    if (!fac) throw new AccessDenied('Faculty outside your college.');

    this.withTx(() => {
      this.db.prepare(`UPDATE class_sections SET advisor_faculty_id = ? WHERE id = ?`).run(facultyId, sectionId);
      this.db.prepare(`UPDATE faculty SET is_advisor = 1, assigned_section_id = ? WHERE id = ?`).run(sectionId, facultyId);
      this.db.prepare(`UPDATE students SET advisor_id = ? WHERE section_id = ?`).run(facultyId, sectionId);
      this.audit(s, 'advisor.assign', 'section', sectionId, `faculty=${facultyId}`);
    });
  }

  addAcademicYearAndSection(
    s: Session,
    input: { yearLabel?: string; startDate?: string; endDate?: string; departmentId?: number; semester?: number; sectionName?: string }
  ) {
    this.requireAdmin(s);
    this.withTx(() => {
      if (input.yearLabel && input.startDate && input.endDate) {
        const ayId = Number(
          this.db
            .prepare(`INSERT INTO academic_years(college_id, label, is_current, start_date, end_date) VALUES(?, ?, 1, ?, ?)`)
            .run(s.collegeId, input.yearLabel.trim(), input.startDate, input.endDate).lastInsertRowid
        );
        this.db.prepare(`UPDATE academic_years SET is_current = 0 WHERE college_id = ? AND id != ?`).run(s.collegeId, ayId);
        if (input.semester) {
          this.db
            .prepare(`INSERT OR IGNORE INTO semesters(college_id, academic_year_id, number, status) VALUES(?, ?, ?, 'active')`)
            .run(s.collegeId, ayId, input.semester);
        }
        this.audit(s, 'academic_year.add', 'academic_year', ayId, input.yearLabel.trim());
      }
      if (input.departmentId && input.semester && input.sectionName) {
        const dept = this.db
          .prepare(`SELECT id FROM departments WHERE id = ? AND college_id = ?`)
          .get(input.departmentId, s.collegeId);
        if (!dept) throw new AccessDenied('Department outside your college.');
        const sid = Number(
          this.db
            .prepare(
              `INSERT INTO class_sections(college_id, department_id, semester, name) VALUES(?, ?, ?, ?)`
            )
            .run(s.collegeId, input.departmentId, input.semester, input.sectionName.trim().toUpperCase()).lastInsertRowid
        );
        this.audit(s, 'section.add', 'section', sid, `${input.sectionName.trim().toUpperCase()}`);
      }
    });
  }

  auditLog(s: Session) {
    this.requireAdmin(s);
    return this.db
      .prepare(
        `SELECT a.*, u.display_name AS actor, u.role AS actor_role
         FROM audit_logs a
         JOIN users u ON u.id = a.actor_user_id
         WHERE a.college_id = ?
         ORDER BY a.id DESC LIMIT 150`
      )
      .all(s.collegeId);
  }

  campusDirectory(s: Session) {
    const college = this.db
      .prepare(`SELECT name, code, address FROM colleges WHERE id = ?`)
      .get(s.collegeId) as { name: string; code: string; address: string | null } | undefined;

    const departments = this.db
      .prepare(`SELECT id, name, code, hod_name AS hodName FROM departments WHERE college_id = ? ORDER BY name`)
      .all(s.collegeId) as Array<{ id: number; name: string; code: string; hodName: string | null }>;

    const courses = this.db
      .prepare(
        `SELECT c.id, c.code, c.name, c.degree, c.duration_years AS durationYears, d.name AS departmentName
         FROM courses c
         JOIN departments d ON d.id = c.department_id
         WHERE c.college_id = ?
         ORDER BY c.code`
      )
      .all(s.collegeId) as Array<{
      id: number;
      code: string;
      name: string;
      degree: string;
      durationYears: number;
      departmentName: string;
    }>;

    const facultyRows = this.db
      .prepare(
        `SELECT f.id, f.staff_id AS staffId, f.name, f.is_advisor AS isAdvisor, d.name AS departmentName, d.code AS departmentCode
         FROM faculty f
         JOIN departments d ON d.id = f.department_id
         WHERE f.college_id = ?
         ORDER BY d.name, f.name`
      )
      .all(s.collegeId) as Array<{
      id: number;
      staffId: string;
      name: string;
      isAdvisor: number;
      departmentName: string;
      departmentCode: string;
    }>;

    const subjects =
      s.departmentId != null
        ? (this.db
            .prepare(
              `SELECT id, code, name, semester, credits
               FROM subjects
               WHERE college_id = ? AND department_id = ?
               ORDER BY semester DESC, code ASC`
            )
            .all(s.collegeId, s.departmentId) as Array<{
            id: number;
            code: string;
            name: string;
            semester: number;
            credits: number;
          }>)
        : (this.db
            .prepare(
              `SELECT id, code, name, semester, credits
               FROM subjects
               WHERE college_id = ?
               ORDER BY semester DESC, code ASC`
            )
            .all(s.collegeId) as Array<{
            id: number;
            code: string;
            name: string;
            semester: number;
            credits: number;
          }>);

    return {
      college: college ?? { name: 'SMART BYTE Campus', code: 'SB', address: '' },
      departments,
      courses,
      facultyDirectory: facultyRows.map((f) => ({
        id: f.id,
        staffId: f.staffId,
        name: f.name,
        isAdvisor: f.isAdvisor === 1,
        departmentName: f.departmentName,
        departmentCode: f.departmentCode,
      })),
      subjects,
      attendancePolicy: this.getAttendancePolicy(s.collegeId),
    };
  }

  // ---------------------------------------------------------------------------
  // CHATBYET – Hostel / Day Scholar, Digital ID Card, Alumni Meet, Smart Timetable
  // ---------------------------------------------------------------------------

  private getCollegeCode(collegeId: number): string {
    const row = this.db.prepare(`SELECT code FROM colleges WHERE id = ?`).get(collegeId) as
      | { code: string }
      | undefined;
    return (row?.code || 'SB01').toUpperCase();
  }

  chatbyetHostelData(s: Session) {
    const studentsScope =
      s.role === 'student'
        ? this.db
            .prepare(
              `SELECT st.id AS studentId, st.register_number AS registerNumber, st.name, st.semester, st.academic_year AS academicYear,
                      d.name AS departmentName, d.code AS departmentCode,
                      COALESCE(hp.category, 'Hostel') AS category,
                      COALESCE(hp.hostel_name, '') AS hostelName,
                      COALESCE(hp.block_name, '') AS blockName,
                      COALESCE(hp.room_number, '') AS roomNumber,
                      COALESCE(hp.bus_route, '') AS busRoute,
                      COALESCE(hp.boarding_point, '') AS boardingPoint,
                      COALESCE(hp.guardian_phone, COALESCE(st.mobile, '')) AS guardianPhone,
                      COALESCE(hp.updated_at, '') AS updatedAt
               FROM students st
               JOIN departments d ON d.id = st.department_id
               LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
               WHERE st.id = ? AND st.college_id = ?`
            )
            .all(s.refId ?? -1, s.collegeId)
        : s.role === 'faculty' && s.departmentId != null
          ? this.db
              .prepare(
                `SELECT st.id AS studentId, st.register_number AS registerNumber, st.name, st.semester, st.academic_year AS academicYear,
                        d.name AS departmentName, d.code AS departmentCode,
                        COALESCE(hp.category, 'Hostel') AS category,
                        COALESCE(hp.hostel_name, '') AS hostelName,
                        COALESCE(hp.block_name, '') AS blockName,
                        COALESCE(hp.room_number, '') AS roomNumber,
                        COALESCE(hp.bus_route, '') AS busRoute,
                        COALESCE(hp.boarding_point, '') AS boardingPoint,
                        COALESCE(hp.guardian_phone, COALESCE(st.mobile, '')) AS guardianPhone,
                        COALESCE(hp.updated_at, '') AS updatedAt
                 FROM students st
                 JOIN departments d ON d.id = st.department_id
                 LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
                 WHERE st.college_id = ? AND st.department_id = ?
                 ORDER BY st.register_number`
              )
              .all(s.collegeId, s.departmentId)
          : this.db
              .prepare(
                `SELECT st.id AS studentId, st.register_number AS registerNumber, st.name, st.semester, st.academic_year AS academicYear,
                        d.name AS departmentName, d.code AS departmentCode,
                        COALESCE(hp.category, 'Hostel') AS category,
                        COALESCE(hp.hostel_name, '') AS hostelName,
                        COALESCE(hp.block_name, '') AS blockName,
                        COALESCE(hp.room_number, '') AS roomNumber,
                        COALESCE(hp.bus_route, '') AS busRoute,
                        COALESCE(hp.boarding_point, '') AS boardingPoint,
                        COALESCE(hp.guardian_phone, COALESCE(st.mobile, '')) AS guardianPhone,
                        COALESCE(hp.updated_at, '') AS updatedAt
                 FROM students st
                 JOIN departments d ON d.id = st.department_id
                 LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
                 WHERE st.college_id = ?
                 ORDER BY st.register_number`
              )
              .all(s.collegeId);

    const leaves =
      s.role === 'student'
        ? this.db
            .prepare(
              `SELECT hl.*, st.name AS studentName, st.register_number AS registerNumber, d.code AS departmentCode,
                      COALESCE(hp.hostel_name, 'Campus Hostel') AS hostelName, COALESCE(hp.room_number, '') AS roomNumber
               FROM hostel_leaves hl
               JOIN students st ON st.id = hl.student_id
               JOIN departments d ON d.id = st.department_id
               LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
               WHERE hl.student_id = ? AND hl.college_id = ?
               ORDER BY hl.id DESC`
            )
            .all(s.refId ?? -1, s.collegeId)
        : s.role === 'faculty' && s.departmentId != null
          ? this.db
              .prepare(
                `SELECT hl.*, st.name AS studentName, st.register_number AS registerNumber, d.code AS departmentCode,
                        COALESCE(hp.hostel_name, 'Campus Hostel') AS hostelName, COALESCE(hp.room_number, '') AS roomNumber
                 FROM hostel_leaves hl
                 JOIN students st ON st.id = hl.student_id
                 JOIN departments d ON d.id = st.department_id
                 LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
                 WHERE hl.college_id = ? AND st.department_id = ?
                 ORDER BY hl.id DESC`
              )
              .all(s.collegeId, s.departmentId)
          : this.db
              .prepare(
                `SELECT hl.*, st.name AS studentName, st.register_number AS registerNumber, d.code AS departmentCode,
                        COALESCE(hp.hostel_name, 'Campus Hostel') AS hostelName, COALESCE(hp.room_number, '') AS roomNumber
                 FROM hostel_leaves hl
                 JOIN students st ON st.id = hl.student_id
                 JOIN departments d ON d.id = st.department_id
                 LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
                 WHERE hl.college_id = ?
                 ORDER BY hl.id DESC`
              )
              .all(s.collegeId);

    return {
      profiles: studentsScope,
      leaves,
    };
  }

  saveChatbyetHostelProfile(
    s: Session,
    input: {
      studentId?: number;
      category: 'Hostel' | 'Day Scholar';
      hostelName?: string;
      blockName?: string;
      roomNumber?: string;
      busRoute?: string;
      boardingPoint?: string;
      guardianPhone?: string;
    }
  ) {
    const targetStudentId = s.role === 'student' ? (s.refId ?? -1) : Number(input.studentId);
    const st = this.db
      .prepare(`SELECT id, college_id, department_id, name FROM students WHERE id = ? AND college_id = ?`)
      .get(targetStudentId, s.collegeId) as
      | { id: number; college_id: number; department_id: number; name: string }
      | undefined;
    if (!st) throw new AccessDenied('Student record not accessible in your campus.');
    if (s.role === 'faculty' && s.departmentId != null && st.department_id !== s.departmentId) {
      throw new AccessDenied('Department scope violation.');
    }

    const validated = validateHostelProfileInput({
      category: input.category,
      hostelName: input.hostelName,
      blockName: input.blockName,
      roomNumber: input.roomNumber,
      busRoute: input.busRoute,
      boardingPoint: input.boardingPoint,
      guardianPhone: input.guardianPhone,
    });
    if (!validated.ok) {
      throw new ValidationError(validated.errors[0]);
    }
    const n = validated.normalized;
    const now = new Date().toISOString();

    this.withTx(() => {
      this.db
        .prepare(
          `INSERT INTO hostel_profiles(college_id, student_id, category, hostel_name, block_name, room_number, bus_route, boarding_point, guardian_phone, updated_at)
           VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(student_id) DO UPDATE SET
             category = excluded.category,
             hostel_name = excluded.hostel_name,
             block_name = excluded.block_name,
             room_number = excluded.room_number,
             bus_route = excluded.bus_route,
             boarding_point = excluded.boarding_point,
             guardian_phone = excluded.guardian_phone,
             updated_at = excluded.updated_at`
        )
        .run(
          s.collegeId,
          st.id,
          n.category,
          n.hostelName,
          n.blockName,
          n.roomNumber,
          n.busRoute,
          n.boardingPoint,
          n.guardianPhone,
          now
        );
      this.audit(s, 'chatbyet.hostel.profile', 'student', st.id, `${n.category} (${n.hostelName || n.busRoute})`);
    });
  }

  submitChatbyetHostelLeave(
    s: Session,
    input: {
      studentId?: number;
      leaveType: string;
      fromDate: string;
      toDate: string;
      reason: string;
      destination?: string;
    }
  ) {
    const targetStudentId = s.role === 'student' ? (s.refId ?? -1) : Number(input.studentId);
    const st = this.db
      .prepare(`SELECT id, college_id, department_id, name FROM students WHERE id = ? AND college_id = ?`)
      .get(targetStudentId, s.collegeId) as
      | { id: number; college_id: number; department_id: number; name: string }
      | undefined;
    if (!st) throw new AccessDenied('Student record not accessible.');

    const fromDate = input.fromDate.trim();
    const toDate = input.toDate.trim();
    const reason = input.reason.trim();
    const destination = (input.destination ?? '').trim();
    const allowedTypes = new Set(['Weekend Outpass', 'Medical Leave', 'Home Visit', 'Emergency']);
    const leaveType = allowedTypes.has(input.leaveType) ? input.leaveType : 'Weekend Outpass';

    if (!fromDate || !toDate || !reason) {
      throw new ValidationError('Leave dates and reason are required.');
    }
    if (toDate < fromDate) {
      throw new ValidationError('Return date cannot be earlier than departure date.');
    }

    const now = new Date().toISOString();
    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO hostel_leaves(college_id, student_id, leave_type, from_date, to_date, reason, destination, status, created_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, 'pending', ?)`
          )
          .run(s.collegeId, st.id, leaveType, fromDate, toDate, reason, destination, now).lastInsertRowid
      );
      this.audit(s, 'chatbyet.hostel.leave_request', 'hostel_leave', id, `${st.name} (${fromDate} to ${toDate})`);
    });
  }

  reviewChatbyetHostelLeave(
    s: Session,
    leaveId: number,
    status: 'approved' | 'rejected',
    reviewNote = ''
  ) {
    this.requireStaff(s);
    const leave = this.db
      .prepare(
        `SELECT hl.id, hl.college_id, hl.student_id, st.department_id, st.name
         FROM hostel_leaves hl
         JOIN students st ON st.id = hl.student_id
         WHERE hl.id = ? AND hl.college_id = ?`
      )
      .get(leaveId, s.collegeId) as
      | { id: number; college_id: number; student_id: number; department_id: number; name: string }
      | undefined;
    if (!leave) throw new AccessDenied('Hostel leave record not found in your college.');
    if (s.role === 'faculty' && s.departmentId != null && leave.department_id !== s.departmentId) {
      throw new AccessDenied('Department scope violation.');
    }

    const now = new Date().toISOString();
    this.withTx(() => {
      this.db
        .prepare(`UPDATE hostel_leaves SET status = ?, reviewed_by_name = ?, review_note = ? WHERE id = ?`)
        .run(status, s.name, reviewNote.trim() || `Reviewed by ${s.name}`, leaveId);
      this.db
        .prepare(
          `INSERT INTO notifications(college_id, department_id, student_id, title, body, channel, target_role, notif_type, created_at)
           VALUES(?, ?, ?, ?, ?, 'in_app', 'student', 'hostel_leave', ?)`
        )
        .run(
          s.collegeId,
          leave.department_id,
          leave.student_id,
          `Hostel Leave ${status === 'approved' ? 'Approved' : 'Rejected'}`,
          `Your hostel outpass request was ${status} by ${s.name}.`,
          now
        );
      this.audit(s, 'chatbyet.hostel.leave_review', 'hostel_leave', leaveId, `${status} for ${leave.name}`);
    });
  }

  chatbyetDigitalIdCards(s: Session) {
    const college = this.db.prepare(`SELECT name, code, address FROM colleges WHERE id = ?`).get(s.collegeId) as
      | { name: string; code: string; address: string | null }
      | undefined;
    const collegeCode = (college?.code || 'SB01').toUpperCase();

    const rows = (
      s.role === 'student'
        ? this.db
            .prepare(
              `SELECT st.id AS studentId, st.register_number AS registerNumber, st.name, st.semester, st.academic_year AS academicYear,
                      st.mobile, d.name AS departmentName, d.code AS departmentCode,
                      COALESCE(hp.category, 'Hostel') AS scholarCategory,
                      COALESCE(dic.year_label, '') AS yearLabel,
                      COALESCE(dic.section_name, 'A') AS sectionName,
                      COALESCE(dic.blood_group, 'O+') AS bloodGroup,
                      COALESCE(dic.photo_data_url, '') AS photoDataUrl,
                      COALESCE(dic.qr_token, '') AS qrToken,
                      COALESCE(dic.verified_count, 0) AS verifiedCount,
                      dic.last_verified_at AS lastVerifiedAt,
                      COALESCE(dic.issued_at, '') AS issuedAt
               FROM students st
               JOIN departments d ON d.id = st.department_id
               LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
               LEFT JOIN digital_id_cards dic ON dic.student_id = st.id
               WHERE st.id = ? AND st.college_id = ?`
            )
            .all(s.refId ?? -1, s.collegeId)
        : s.role === 'faculty' && s.departmentId != null
          ? this.db
              .prepare(
                `SELECT st.id AS studentId, st.register_number AS registerNumber, st.name, st.semester, st.academic_year AS academicYear,
                        st.mobile, d.name AS departmentName, d.code AS departmentCode,
                        COALESCE(hp.category, 'Hostel') AS scholarCategory,
                        COALESCE(dic.year_label, '') AS yearLabel,
                        COALESCE(dic.section_name, 'A') AS sectionName,
                        COALESCE(dic.blood_group, 'O+') AS bloodGroup,
                        COALESCE(dic.photo_data_url, '') AS photoDataUrl,
                        COALESCE(dic.qr_token, '') AS qrToken,
                        COALESCE(dic.verified_count, 0) AS verifiedCount,
                        dic.last_verified_at AS lastVerifiedAt,
                        COALESCE(dic.issued_at, '') AS issuedAt
                 FROM students st
                 JOIN departments d ON d.id = st.department_id
                 LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
                 LEFT JOIN digital_id_cards dic ON dic.student_id = st.id
                 WHERE st.college_id = ? AND st.department_id = ?
                 ORDER BY st.register_number`
              )
              .all(s.collegeId, s.departmentId)
          : this.db
              .prepare(
                `SELECT st.id AS studentId, st.register_number AS registerNumber, st.name, st.semester, st.academic_year AS academicYear,
                        st.mobile, d.name AS departmentName, d.code AS departmentCode,
                        COALESCE(hp.category, 'Hostel') AS scholarCategory,
                        COALESCE(dic.year_label, '') AS yearLabel,
                        COALESCE(dic.section_name, 'A') AS sectionName,
                        COALESCE(dic.blood_group, 'O+') AS bloodGroup,
                        COALESCE(dic.photo_data_url, '') AS photoDataUrl,
                        COALESCE(dic.qr_token, '') AS qrToken,
                        COALESCE(dic.verified_count, 0) AS verifiedCount,
                        dic.last_verified_at AS lastVerifiedAt,
                        COALESCE(dic.issued_at, '') AS issuedAt
                 FROM students st
                 JOIN departments d ON d.id = st.department_id
                 LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
                 LEFT JOIN digital_id_cards dic ON dic.student_id = st.id
                 WHERE st.college_id = ?
                 ORDER BY st.register_number`
              )
              .all(s.collegeId)
    ) as Array<{
      studentId: number;
      registerNumber: string;
      name: string;
      semester: number;
      academicYear: string;
      mobile: string | null;
      departmentName: string;
      departmentCode: string;
      scholarCategory: string;
      yearLabel: string;
      sectionName: string;
      bloodGroup: string;
      photoDataUrl: string;
      qrToken: string;
      verifiedCount: number;
      lastVerifiedAt: string | null;
      issuedAt: string;
    }>;

    const cards = rows.map((r) => {
      const yearLabel =
        r.yearLabel ||
        (r.semester >= 7 ? 'IV Year' : r.semester >= 5 ? 'III Year' : r.semester >= 3 ? 'II Year' : 'I Year');
      const qrToken = r.qrToken || buildDigitalIdPayload(collegeCode, r.registerNumber, r.academicYear).qrText;
      return {
        ...r,
        yearLabel,
        qrToken,
        collegeName: college?.name ?? 'CHATBYET Smart Campus',
        collegeCode,
        collegeAddress: college?.address ?? '',
      };
    });

    return {
      collegeName: college?.name ?? 'CHATBYET Smart Campus',
      collegeCode,
      cards,
    };
  }

  upsertChatbyetDigitalId(
    s: Session,
    input: {
      studentId?: number;
      yearLabel?: string;
      sectionName?: string;
      bloodGroup?: string;
      photoDataUrl?: string;
    }
  ) {
    const targetStudentId = s.role === 'student' ? (s.refId ?? -1) : Number(input.studentId);
    const st = this.db
      .prepare(`SELECT id, college_id, department_id, register_number, academic_year, semester FROM students WHERE id = ? AND college_id = ?`)
      .get(targetStudentId, s.collegeId) as
      | {
          id: number;
          college_id: number;
          department_id: number;
          register_number: string;
          academic_year: string;
          semester: number;
        }
      | undefined;
    if (!st) throw new AccessDenied('Student record not accessible.');
    if (s.role === 'faculty' && s.departmentId != null && st.department_id !== s.departmentId) {
      throw new AccessDenied('Department scope violation.');
    }

    const photo = (input.photoDataUrl ?? '').trim();
    if (photo && !photo.startsWith('data:image/')) {
      throw new ValidationError('Student photo must be a valid image data URL.');
    }
    if (photo.length > 450_000) {
      throw new ValidationError('Photo file is too large (max 300 KB).');
    }

    const collegeCode = this.getCollegeCode(s.collegeId);
    const qrToken = buildDigitalIdPayload(collegeCode, st.register_number, st.academic_year).qrText;
    const defaultYear =
      st.semester >= 7 ? 'IV Year' : st.semester >= 5 ? 'III Year' : st.semester >= 3 ? 'II Year' : 'I Year';
    const yearLabel = (input.yearLabel ?? '').trim() || defaultYear;
    const sectionName = ((input.sectionName ?? '').trim().toUpperCase() || 'A').slice(0, 4);
    const bloodGroup = ((input.bloodGroup ?? '').trim().toUpperCase() || 'O+').slice(0, 5);
    const now = new Date().toISOString();

    this.withTx(() => {
      this.db
        .prepare(
          `INSERT INTO digital_id_cards(college_id, student_id, year_label, section_name, blood_group, photo_data_url, qr_token, issued_at)
           VALUES(?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(student_id) DO UPDATE SET
             year_label = excluded.year_label,
             section_name = excluded.section_name,
             blood_group = excluded.blood_group,
             photo_data_url = CASE WHEN excluded.photo_data_url != '' THEN excluded.photo_data_url ELSE digital_id_cards.photo_data_url END,
             qr_token = excluded.qr_token`
        )
        .run(s.collegeId, st.id, yearLabel, sectionName, bloodGroup, photo, qrToken, now);
      this.audit(s, 'chatbyet.digital_id.update', 'student', st.id, qrToken);
    });
    return { qrToken };
  }

  verifyChatbyetDigitalId(s: Session, qrPayload: string) {
    const collegeCode = this.getCollegeCode(s.collegeId);
    const parsed = parseAndVerifyDigitalIdPayload(qrPayload, collegeCode);
    if (!parsed.valid || !parsed.registerNumber) {
      return {
        valid: false,
        reason: parsed.reason,
        student: null,
      };
    }

    const student = this.db
      .prepare(
        `SELECT st.id AS studentId, st.register_number AS registerNumber, st.name, st.semester, st.academic_year AS academicYear,
                d.name AS departmentName, d.code AS departmentCode,
                COALESCE(hp.category, 'Hostel') AS scholarCategory,
                COALESCE(dic.year_label, 'III Year') AS yearLabel,
                COALESCE(dic.section_name, 'A') AS sectionName,
                COALESCE(dic.blood_group, 'O+') AS bloodGroup,
                COALESCE(dic.verified_count, 0) AS verifiedCount
         FROM students st
         JOIN departments d ON d.id = st.department_id
         LEFT JOIN hostel_profiles hp ON hp.student_id = st.id
         LEFT JOIN digital_id_cards dic ON dic.student_id = st.id
         WHERE st.college_id = ? AND UPPER(st.register_number) = ?`
      )
      .get(s.collegeId, parsed.registerNumber.toUpperCase()) as
      | {
          studentId: number;
          registerNumber: string;
          name: string;
          semester: number;
          academicYear: string;
          departmentName: string;
          departmentCode: string;
          scholarCategory: string;
          yearLabel: string;
          sectionName: string;
          bloodGroup: string;
          verifiedCount: number;
        }
      | undefined;

    if (!student) {
      return {
        valid: false,
        reason: `Register number ${parsed.registerNumber} is not active in this campus directory.`,
        student: null,
      };
    }

    const now = new Date().toISOString();
    this.db
      .prepare(
        `UPDATE digital_id_cards
         SET verified_count = verified_count + 1, last_verified_at = ?
         WHERE student_id = ?`
      )
      .run(now, student.studentId);

    return {
      valid: true,
      reason: `Verified · ${student.name} (${student.registerNumber}) · ${student.departmentCode}`,
      verifiedAt: now,
      student: {
        ...student,
        verifiedCount: student.verifiedCount + 1,
      },
    };
  }

  chatbyetAlumniData(collegeId = 1) {
    const profiles = this.db
      .prepare(
        `SELECT id, full_name AS fullName, email, graduation_year AS graduationYear,
                department_name AS departmentName, company, designation, city, bio, created_at AS createdAt
         FROM alumni_profiles
         WHERE college_id = ?
         ORDER BY graduation_year DESC, full_name ASC`
      )
      .all(collegeId);

    const events = this.db
      .prepare(
        `SELECT ae.id, ae.title, ae.event_date AS eventDate, ae.event_time AS eventTime,
                ae.venue, ae.batch_focus AS batchFocus, ae.description, ae.created_by_name AS createdByName,
                ae.created_at AS createdAt,
                (SELECT COUNT(*) FROM alumni_event_registrations r WHERE r.event_id = ae.id) AS attendeeCount
         FROM alumni_events ae
         WHERE ae.college_id = ?
         ORDER BY ae.event_date ASC, ae.id DESC`
      )
      .all(collegeId);

    const registrations = this.db
      .prepare(
        `SELECT r.id, r.event_id AS eventId, r.attendee_name AS attendeeName, r.attendee_email AS attendeeEmail,
                r.graduation_year AS graduationYear, r.department_name AS departmentName, r.guests, r.registered_at AS registeredAt
         FROM alumni_event_registrations r
         JOIN alumni_events ae ON ae.id = r.event_id
         WHERE ae.college_id = ?
         ORDER BY r.id DESC`
      )
      .all(collegeId);

    const announcements = this.db
      .prepare(
        `SELECT id, title, body, author_name AS authorName, created_at AS createdAt
         FROM alumni_announcements
         WHERE college_id = ?
         ORDER BY id DESC`
      )
      .all(collegeId);

    const gallery = this.db
      .prepare(
        `SELECT id, title, year_label AS yearLabel, caption, palette_key AS paletteKey, uploaded_by AS uploadedBy, created_at AS createdAt
         FROM alumni_gallery
         WHERE college_id = ?
         ORDER BY id DESC`
      )
      .all(collegeId);

    return {
      profiles,
      events,
      registrations,
      announcements,
      gallery,
    };
  }

  registerChatbyetAlumni(input: {
    collegeId?: number;
    fullName: string;
    email: string;
    phone?: string;
    graduationYear: number;
    departmentName: string;
    company?: string;
    designation?: string;
    city?: string;
    bio?: string;
    password?: string;
  }) {
    const collegeId = Number(input.collegeId ?? 1) || 1;
    const fullName = input.fullName.trim();
    const email = input.email.trim().toLowerCase();
    const departmentName = input.departmentName.trim();
    const graduationYear = Number(input.graduationYear);

    if (!fullName || !email || !email.includes('@') || !departmentName) {
      throw new ValidationError('Full name, valid email, and department are required.');
    }
    if (!Number.isInteger(graduationYear) || graduationYear < 1975 || graduationYear > 2030) {
      throw new ValidationError('Enter a valid graduation year (1975–2030).');
    }

    const salt = newSalt();
    const passwordHash = hashPassword(salt, input.password?.trim() || 'alumni123');
    const now = new Date().toISOString();

    const id = Number(
      this.db
        .prepare(
          `INSERT INTO alumni_profiles(
             college_id, full_name, email, phone, graduation_year, department_name,
             company, designation, city, bio, password_hash, salt, created_at
           ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(college_id, email) DO UPDATE SET
             full_name = excluded.full_name,
             phone = excluded.phone,
             graduation_year = excluded.graduation_year,
             department_name = excluded.department_name,
             company = excluded.company,
             designation = excluded.designation,
             city = excluded.city,
             bio = excluded.bio`
        )
        .run(
          collegeId,
          fullName,
          email,
          (input.phone ?? '').trim(),
          graduationYear,
          departmentName,
          (input.company ?? '').trim(),
          (input.designation ?? '').trim(),
          (input.city ?? '').trim(),
          (input.bio ?? '').trim(),
          passwordHash,
          salt,
          now
        ).lastInsertRowid
    );

    return {
      id,
      fullName,
      email,
      graduationYear,
      departmentName,
    };
  }

  loginChatbyetAlumni(input: { collegeId?: number; email: string; password: string }) {
    const collegeId = Number(input.collegeId ?? 1) || 1;
    const email = input.email.trim().toLowerCase();
    const password = input.password;
    if (!email || !password) {
      throw new ValidationError('Email and password are required.');
    }

    const row = this.db
      .prepare(
        `SELECT id, full_name AS fullName, email, graduation_year AS graduationYear, department_name AS departmentName,
                company, designation, city, password_hash, salt
         FROM alumni_profiles
         WHERE college_id = ? AND LOWER(email) = ?`
      )
      .get(collegeId, email) as
      | {
          id: number;
          fullName: string;
          email: string;
          graduationYear: number;
          departmentName: string;
          company: string;
          designation: string;
          city: string;
          password_hash: string;
          salt: string;
        }
      | undefined;

    if (!row) {
      throw new ValidationError('No alumni account found with that email.');
    }
    const validDemo = row.password_hash === 'demo' && password === 'alumni123';
    const validHash = row.password_hash !== 'demo' && verifyPassword(row.salt, password, row.password_hash);
    if (!validDemo && !validHash) {
      throw new ValidationError('Invalid alumni credentials.');
    }
    return {
      id: row.id,
      fullName: row.fullName,
      email: row.email,
      graduationYear: row.graduationYear,
      departmentName: row.departmentName,
      company: row.company,
      designation: row.designation,
      city: row.city,
    };
  }

  createChatbyetAlumniEvent(
    s: Session,
    input: {
      title: string;
      eventDate: string;
      eventTime: string;
      venue: string;
      batchFocus?: string;
      description: string;
    }
  ) {
    this.requireStaff(s);
    const title = input.title.trim();
    const eventDate = input.eventDate.trim();
    const eventTime = input.eventTime.trim();
    const venue = input.venue.trim();
    const description = input.description.trim();
    if (!title || !eventDate || !eventTime || !venue || !description) {
      throw new ValidationError('Event title, date, time, venue, and description are required.');
    }

    const now = new Date().toISOString();
    this.withTx(() => {
      const id = Number(
        this.db
          .prepare(
            `INSERT INTO alumni_events(college_id, title, event_date, event_time, venue, batch_focus, description, created_by_name, created_at)
             VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            s.collegeId,
            title,
            eventDate,
            eventTime,
            venue,
            (input.batchFocus ?? 'All Batches').trim() || 'All Batches',
            description,
            s.name,
            now
          ).lastInsertRowid
      );
      this.db
        .prepare(
          `INSERT INTO alumni_announcements(college_id, title, body, author_name, created_at)
           VALUES(?, ?, ?, ?, ?)`
        )
        .run(s.collegeId, `New Reunion Event: ${title}`, `${eventDate} · ${eventTime} at ${venue}. ${description}`, s.name, now);
      this.audit(s, 'chatbyet.alumni.event_create', 'alumni_event', id, title);
    });
  }

  rsvpChatbyetAlumniEvent(
    collegeId: number,
    eventId: number,
    input: { attendeeName: string; attendeeEmail: string; graduationYear: number; departmentName: string; guests?: number }
  ) {
    const ev = this.db
      .prepare(`SELECT id FROM alumni_events WHERE id = ? AND college_id = ?`)
      .get(eventId, collegeId);
    if (!ev) throw new ValidationError('Alumni event not found.');
    const name = input.attendeeName.trim();
    const email = input.attendeeEmail.trim().toLowerCase();
    const dept = input.departmentName.trim();
    if (!name || !email || !dept) {
      throw new ValidationError('Attendee name, email, and department are required to RSVP.');
    }
    const guests = Math.max(0, Math.min(5, Number(input.guests ?? 0) || 0));
    const now = new Date().toISOString();

    this.db
      .prepare(
        `INSERT INTO alumni_event_registrations(event_id, attendee_name, attendee_email, graduation_year, department_name, guests, registered_at)
         VALUES(?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(event_id, attendee_email) DO UPDATE SET
           attendee_name = excluded.attendee_name,
           graduation_year = excluded.graduation_year,
           department_name = excluded.department_name,
           guests = excluded.guests`
      )
      .run(eventId, name, email, Number(input.graduationYear) || 2022, dept, guests, now);
  }

  addChatbyetAlumniAnnouncement(s: Session, title: string, body: string) {
    this.requireStaff(s);
    if (!title.trim() || !body.trim()) {
      throw new ValidationError('Announcement title and message are required.');
    }
    this.db
      .prepare(
        `INSERT INTO alumni_announcements(college_id, title, body, author_name, created_at)
         VALUES(?, ?, ?, ?, ?)`
      )
      .run(s.collegeId, title.trim(), body.trim(), s.name, new Date().toISOString());
  }

  addChatbyetAlumniGalleryItem(
    s: Session,
    input: { title: string; yearLabel: string; caption: string; paletteKey?: string }
  ) {
    if (!input.title.trim() || !input.yearLabel.trim() || !input.caption.trim()) {
      throw new ValidationError('Photo title, batch year, and caption are required.');
    }
    const palette = ['navy', 'teal', 'indigo', 'emerald'].includes(input.paletteKey ?? '')
      ? input.paletteKey!
      : 'navy';
    this.db
      .prepare(
        `INSERT INTO alumni_gallery(college_id, title, year_label, caption, palette_key, uploaded_by, created_at)
         VALUES(?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        s.collegeId,
        input.title.trim(),
        input.yearLabel.trim(),
        input.caption.trim(),
        palette,
        s.name,
        new Date().toISOString()
      );
  }

  chatbyetSmartTimetable(s: Session) {
    const slots = this.db
      .prepare(
        `SELECT id, semester, section_name AS sectionName, day_of_week AS dayOfWeek,
                period_number AS periodNumber, time_slot AS timeSlot,
                subject_code AS subjectCode, subject_name AS subjectName,
                faculty_name AS facultyName, room_name AS roomName,
                room_type AS roomType, updated_by AS updatedBy, updated_at AS updatedAt
         FROM smart_timetable_slots
         WHERE college_id = ?
         ORDER BY period_number ASC`
      )
      .all(s.collegeId);

    const updates = this.db
      .prepare(
        `SELECT id, title, body, created_at AS createdAt
         FROM notifications
         WHERE college_id = ? AND notif_type = 'timetable_update'
         ORDER BY id DESC LIMIT 10`
      )
      .all(s.collegeId);

    return { slots, updates };
  }

  upsertChatbyetSmartTimetableSlot(
    s: Session,
    input: {
      semester: number;
      sectionName: string;
      dayOfWeek: string;
      periodNumber: number;
      timeSlot: string;
      subjectCode: string;
      subjectName: string;
      facultyName: string;
      roomName: string;
      roomType: 'Classroom' | 'Laboratory';
    }
  ) {
    this.requireStaff(s);
    const validDays = new Set(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    if (!validDays.has(input.dayOfWeek)) {
      throw new ValidationError('Day of week must be Monday through Saturday.');
    }
    const period = Number(input.periodNumber);
    if (!Number.isInteger(period) || period < 1 || period > 8) {
      throw new ValidationError('Period must be between 1 and 8.');
    }
    const roomType = input.roomType === 'Laboratory' ? 'Laboratory' : 'Classroom';
    const subjectCode = input.subjectCode.trim().toUpperCase();
    const subjectName = input.subjectName.trim();
    const facultyName = input.facultyName.trim();
    const roomName = input.roomName.trim();
    const timeSlot = input.timeSlot.trim();
    const sectionName = (input.sectionName.trim().toUpperCase() || 'A').slice(0, 4);
    const semester = Math.max(1, Math.min(8, Number(input.semester) || 5));

    if (!subjectCode || !subjectName || !facultyName || !roomName || !timeSlot) {
      throw new ValidationError('Subject code, subject name, faculty name, room, and period timing are required.');
    }

    const now = new Date().toISOString();
    this.withTx(() => {
      this.db
        .prepare(
          `INSERT INTO smart_timetable_slots(
             college_id, department_id, semester, section_name, day_of_week, period_number,
             time_slot, subject_code, subject_name, faculty_name, room_name, room_type, updated_by, updated_at
           ) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(college_id, semester, section_name, day_of_week, period_number) DO UPDATE SET
             time_slot = excluded.time_slot,
             subject_code = excluded.subject_code,
             subject_name = excluded.subject_name,
             faculty_name = excluded.faculty_name,
             room_name = excluded.room_name,
             room_type = excluded.room_type,
             updated_by = excluded.updated_by,
             updated_at = excluded.updated_at`
        )
        .run(
          s.collegeId,
          s.departmentId ?? null,
          semester,
          sectionName,
          input.dayOfWeek,
          period,
          timeSlot,
          subjectCode,
          subjectName,
          facultyName,
          roomName,
          roomType,
          s.name,
          now
        );

      this.db
        .prepare(
          `INSERT INTO notifications(college_id, department_id, student_id, title, body, channel, target_role, notif_type, created_at)
           VALUES(?, ?, NULL, ?, ?, 'in_app', 'all', 'timetable_update', ?)`
        )
        .run(
          s.collegeId,
          s.departmentId ?? null,
          `Timetable Updated · ${input.dayOfWeek} P${period}`,
          `${subjectCode} (${subjectName}) scheduled in ${roomName} (${roomType}) by ${facultyName} · ${timeSlot}.`,
          now
        );

      this.audit(s, 'chatbyet.timetable.upsert', 'smart_timetable', period, `${input.dayOfWeek} P${period} ${subjectCode}`);
    });
  }
}

