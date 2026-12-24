import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { openDatabase } from './src/backend/database';
import { seedDatabaseIfEmpty } from './src/backend/seed';
import {
  AccessDenied,
  CollegeRepository,
  REPORT_TEMPLATES,
  type Session,
  ValidationError,
} from './src/backend/repository';
import { signSessionToken, verifySessionToken } from './src/backend/security';
import {
  parseSpreadsheetRows,
  toCsv,
  toDocxBuffer,
  toPdfBuffer,
  toXlsxBuffer,
} from './src/backend/export_utils';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  createHostelLeaveForUser,
  createNoticeForUser,
  createSmartTimetableSlot,
  getDigitalIdForFirebaseUid,
  getHostelDataForFirebaseUid,
  getOrCreateUser,
  listAlumniFeedForUser,
  listNoticesForUser,
  listSmartTimetableSlots,
  updateUserWorkspaceProfile,
  upsertAlumniProfileForUser,
  upsertDigitalIdForUser,
  upsertHostelProfileForUser,
} from './src/db/users.ts';

const db = openDatabase();
seedDatabaseIfEmpty(db);
const repo = new CollegeRepository(db);

interface AuthedRequest extends Request {
  session?: Session;
}

function parseCookieValue(cookieHeader: string | undefined, key: string): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === key) return decodeURIComponent(rest.join('='));
  }
  return null;
}

function setSessionCookie(req: Request, res: Response, token: string, ttlSeconds: number) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const flags = isHttps
    ? `HttpOnly; Path=/; Max-Age=${ttlSeconds}; SameSite=None; Secure; Partitioned`
    : `HttpOnly; Path=/; Max-Age=${ttlSeconds}; SameSite=Lax`;
  res.setHeader('Set-Cookie', `sb_session=${encodeURIComponent(token)}; ${flags}`);
}

function clearSessionCookie(req: Request, res: Response) {
  const isHttps = req.secure || req.headers['x-forwarded-proto'] === 'https';
  const flags = isHttps
    ? 'HttpOnly; Path=/; Max-Age=0; SameSite=None; Secure; Partitioned'
    : 'HttpOnly; Path=/; Max-Age=0; SameSite=Lax';
  res.setHeader('Set-Cookie', `sb_session=; ${flags}`);
}

function authMiddleware(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const bearer = header && header.startsWith('Bearer ') ? header.slice(7) : null;
  const cookieToken = parseCookieValue(req.headers.cookie, 'sb_session');
  const token = bearer || cookieToken;
  if (!token) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session Expired. Please sign in again.' });
    return;
  }
  const active = repo.verifyActiveSession(payload);
  if (!active) {
    clearSessionCookie(req, res);
    res.status(401).json({ error: 'Session Expired or revoked.' });
    return;
  }
  req.session = active;
  next();
}

function handleError(res: Response, err: unknown) {
  if (err instanceof AccessDenied) {
    res.status(403).json({ error: err.message });
    return;
  }
  if (err instanceof ValidationError) {
    res.status(400).json({ error: err.message });
    return;
  }
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
}

function parsePositiveId(raw: unknown, label = 'record ID'): number {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ValidationError(`Invalid ${label}.`);
  }
  return n;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // Public discovery & auth
  app.get('/api/colleges', (_req, res) => {
    try {
      res.json(repo.colleges());
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/colleges/:id/departments', (req, res) => {
    try {
      res.json(repo.departments(parsePositiveId(req.params.id, 'college ID')));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const { mobile, userId, password, role, device } = req.body ?? {};
      const identifier = String(userId ?? mobile ?? '').trim();
      if (!identifier || !password || !['student', 'faculty', 'admin'].includes(role)) {
        res.status(400).json({ error: 'User ID / mobile, password, and role are required.' });
        return;
      }
      const result = repo.beginLogin({
        identifier,
        password: String(password),
        role,
        device: device ?? {},
      });
      if (result.status === 'error') {
        res.status(result.httpStatus).json({ error: result.error, errorCode: result.errorCode });
        return;
      }
      if (result.status === 'mfa_required') {
        res.json(result);
        return;
      }
      const ttlMs = Math.max(60_000, result.expiresAt - Date.now());
      const token = signSessionToken(result.session, ttlMs);
      setSessionCookie(req, res, token, Math.floor(ttlMs / 1000));
      res.json({ status: 'authenticated', token, session: result.session });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/auth/login/verify-mfa', (req, res) => {
    try {
      const { challengeId, otpCode, device } = req.body ?? {};
      const result = repo.completeMfaLogin({
        challengeId: Number(challengeId),
        otpCode: String(otpCode ?? ''),
        device: device ?? {},
      });
      if (result.status === 'error') {
        res.status(result.httpStatus).json({ error: result.error, errorCode: result.errorCode });
        return;
      }
      if (result.status !== 'authenticated') {
        res.status(400).json({ error: 'Verification could not be completed.' });
        return;
      }
      const ttlMs = Math.max(60_000, result.expiresAt - Date.now());
      const token = signSessionToken(result.session, ttlMs);
      setSessionCookie(req, res, token, Math.floor(ttlMs / 1000));
      res.json({ status: 'authenticated', token, session: result.session });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    try {
      const header = req.headers.authorization;
      const bearer = header && header.startsWith('Bearer ') ? header.slice(7) : null;
      const cookieToken = parseCookieValue(req.headers.cookie, 'sb_session');
      const token = bearer || cookieToken;
      const payload = token ? verifySessionToken(token) : null;
      if (payload?.sessionId) repo.logoutSession(payload.sessionId);
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/auth/session', (req, res) => {
    const header = req.headers.authorization;
    const bearer = header && header.startsWith('Bearer ') ? header.slice(7) : null;
    const cookieToken = parseCookieValue(req.headers.cookie, 'sb_session');
    const token = bearer || cookieToken;
    const payload = token ? verifySessionToken(token) : null;
    const active = payload ? repo.verifyActiveSession(payload) : null;
    if (!active) {
      res.json({ authenticated: false, session: null });
      return;
    }
    res.json({ authenticated: true, session: active });
  });

  app.get('/api/auth/me', authMiddleware, (req: AuthedRequest, res) => {
    res.json({ session: req.session });
  });

  app.post('/api/auth/otp/request', (req, res) => {
    try {
      const { mobile, purpose } = req.body ?? {};
      const data = repo.requestOtp(String(mobile ?? ''), purpose === 'reset_password' ? 'reset_password' : 'register');
      res.json(data);
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/auth/register/student', (req, res) => {
    try {
      const b = req.body ?? {};
      repo.registerStudent({
        name: String(b.name ?? ''),
        regNo: String(b.regNo ?? ''),
        collegeId: Number(b.collegeId),
        departmentId: Number(b.departmentId),
        mobile: String(b.mobile ?? ''),
        password: String(b.password ?? ''),
        otpChallengeId: Number(b.otpChallengeId),
        otpCode: String(b.otpCode ?? ''),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/auth/register/faculty', (req, res) => {
    try {
      const b = req.body ?? {};
      repo.registerFaculty({
        name: String(b.name ?? ''),
        staffId: String(b.staffId ?? ''),
        collegeId: Number(b.collegeId),
        departmentId: Number(b.departmentId),
        mobile: String(b.mobile ?? ''),
        password: String(b.password ?? ''),
        otpChallengeId: Number(b.otpChallengeId),
        otpCode: String(b.otpCode ?? ''),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/auth/password/reset', (req, res) => {
    try {
      const b = req.body ?? {};
      repo.resetPasswordWithOtp({
        mobile: String(b.mobile ?? ''),
        newPassword: String(b.newPassword ?? ''),
        otpChallengeId: Number(b.otpChallengeId),
        otpCode: String(b.otpCode ?? ''),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/auth/password/change', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { oldPassword, newPassword } = req.body ?? {};
      repo.changePassword(req.session!, String(oldPassword ?? ''), String(newPassword ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  // Shared authenticated feeds
  app.get('/api/announcements', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.announcements(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/calendar', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.calendarEvents(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/extra-info', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.extraInfo(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/campus/directory', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.campusDirectory(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/notifications', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myNotifications(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/notifications/:id/read', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.markNotificationRead(req.session!, parsePositiveId(req.params.id, 'notification ID'));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/search', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.globalSearch(req.session!, String(req.query.q ?? '')));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/support/issues', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.listSupportIssues(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/support/issues', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      const out = repo.createSupportIssue(req.session!, {
        category: String(b.category ?? 'Technical Issue'),
        subject: String(b.subject ?? ''),
        description: String(b.description ?? ''),
        contactPhone: b.contactPhone ? String(b.contactPhone) : undefined,
      });
      res.json(out);
    } catch (e) {
      handleError(res, e);
    }
  });

  // Student-scoped endpoints (never accept studentId from client)
  app.get('/api/student/home', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.studentHome(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/profile', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myProfile(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/attendance', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myAttendance(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/fees', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myFees(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/arrears', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myArrears(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/marks', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myMarks(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/subject-attendance', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.mySubjectAttendance(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/results', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.mySemesterResults(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  // Security & Session Controls (all roles)
  app.get('/api/security/overview', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.getSecurityOverview(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/security/preferences', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.updateSecurityPreferences(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/security/devices/:action', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const action = req.params.action === 'revoke' ? 'revoke' : 'trust';
      repo.trustOrRevokeDevice(req.session!, String(req.body?.deviceId ?? ''), action);
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/security/sessions/:id/revoke', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.revokeSession(req.session!, String(req.params.id));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/security/logout-all', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.logoutAllDevices(req.session!);
      clearSessionCookie(req, res);
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/exams', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myExams(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/timetable', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myTimetable(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/assignments', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myAssignments(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/student/assignments/:id/submit', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      const out = repo.submitAssignment(
        req.session!,
        parsePositiveId(req.params.id, 'assignment ID'),
        String(b.fileName ?? ''),
        b.fileDataUrl ? String(b.fileDataUrl) : undefined
      );
      res.json(out);
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/materials', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myMaterials(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/certificates', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myCertificates(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/student/leaves', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.myLeaves(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/student/leaves', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { fromDate, toDate, reason } = req.body ?? {};
      const id = repo.applyLeave(req.session!, String(fromDate ?? ''), String(toDate ?? ''), String(reason ?? ''));
      res.json({ id });
    } catch (e) {
      handleError(res, e);
    }
  });

  // Staff (Faculty + Admin) endpoints
  app.get('/api/staff/home', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.facultyHome(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/faculty/overview', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.facultyProfileAndClasses(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/faculty/performance', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.facultyStudentPerformance(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/faculty/activity', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.facultyActivityHistory(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/staff/subjects', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.subjects(req.session!, req.query.departmentId ? Number(req.query.departmentId) : undefined));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/staff/sections', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.classSections(req.session!, req.query.departmentId ? Number(req.query.departmentId) : undefined));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/staff/students', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.students(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/students', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      const id = repo.addStudent(req.session!, {
        name: String(b.name ?? ''),
        regNo: String(b.regNo ?? ''),
        semester: Number(b.semester),
        academicYear: String(b.academicYear ?? ''),
        mobile: b.mobile ? String(b.mobile) : undefined,
        email: b.email ? String(b.email) : undefined,
        departmentId: b.departmentId ? Number(b.departmentId) : undefined,
        sectionId: b.sectionId ? Number(b.sectionId) : null,
      });
      res.json({ id });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/staff/students/:id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.updateStudent(req.session!, parsePositiveId(req.params.id, 'student ID'), {
        name: String(b.name ?? ''),
        semester: Number(b.semester),
        academicYear: String(b.academicYear ?? ''),
        mobile: b.mobile ? String(b.mobile) : undefined,
        email: b.email ? String(b.email) : undefined,
        sectionId: b.sectionId ? Number(b.sectionId) : null,
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  // Bulk import (Excel base64 or raw rows)
  app.post('/api/staff/import/preview', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { fileBase64, rows, targetDepartmentId } = req.body ?? {};
      const parsedRows = fileBase64
        ? parseSpreadsheetRows(Buffer.from(String(fileBase64), 'base64'))
        : Array.isArray(rows)
          ? rows
          : [];
      res.json({
        parsedRows,
        preview: repo.previewStudentImport(
          req.session!,
          parsedRows,
          targetDepartmentId ? Number(targetDepartmentId) : undefined
        ),
      });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/import/commit', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { rawRows, targetDepartmentId, duplicateMode, confirmed } = req.body ?? {};
      const result = repo.commitStudentImport(req.session!, {
        rawRows: Array.isArray(rawRows) ? rawRows : [],
        targetDepartmentId: targetDepartmentId ? Number(targetDepartmentId) : undefined,
        duplicateMode: duplicateMode ?? 'skip_duplicates',
        confirmed: Boolean(confirmed),
      });
      res.json(result);
    } catch (e) {
      handleError(res, e);
    }
  });

  // Attendance
  app.get('/api/staff/attendance', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const date = String(req.query.date ?? '');
      res.json(repo.attendanceOn(req.session!, date));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/attendance', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { date, statuses } = req.body ?? {};
      repo.saveAttendance(req.session!, String(date ?? ''), statuses ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/staff/attendance-report', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const rawPeriod = String(req.query.period ?? 'monthly');
      const period = rawPeriod === 'daily' || rawPeriod === 'weekly' ? rawPeriod : 'monthly';
      const date = req.query.date ? String(req.query.date) : undefined;
      res.json(repo.facultyAttendanceReport(req.session!, period, date));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/fee-reminders', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.triggerFeeReminders(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });

  // Per-student staff records
  app.get('/api/staff/students/:id/record', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const sid = parsePositiveId(req.params.id, 'student ID');
      res.json({
        attendance: repo.studentAttendanceFor(req.session!, sid),
        fees: repo.feesFor(req.session!, sid),
        arrears: repo.arrearsFor(req.session!, sid),
        marks: repo.marksFor(req.session!, sid),
      });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/students/:id/fees', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { total, dueDate } = req.body ?? {};
      repo.setFees(req.session!, parsePositiveId(req.params.id, 'student ID'), Number(total), String(dueDate ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/students/:id/payments', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { amount, note } = req.body ?? {};
      repo.addPayment(req.session!, parsePositiveId(req.params.id, 'student ID'), Number(amount), String(note ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/students/:id/arrears', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { subjectCode } = req.body ?? {};
      repo.addArrear(req.session!, parsePositiveId(req.params.id, 'student ID'), String(subjectCode ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.patch('/api/staff/arrears/:id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { status } = req.body ?? {};
      repo.setArrearStatus(req.session!, parsePositiveId(req.params.id, 'arrear ID'), status === 'cleared' ? 'cleared' : 'pending');
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/students/:id/marks', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { subjectCode, assessment, marks, maxMarks } = req.body ?? {};
      repo.addMark(
        req.session!,
        parsePositiveId(req.params.id, 'student ID'),
        String(subjectCode ?? ''),
        String(assessment ?? ''),
        Number(marks),
        Number(maxMarks)
      );
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  // Staff academic modules
  app.get('/api/staff/exams', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.examsForStaff(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/exams', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.addExam(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/staff/timetable', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.timetableForStaff(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/timetable', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.upsertTimetableSlot(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/staff/assignments', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.assignmentsForStaff(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/assignments', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.addAssignment(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/staff/assignments/:id/submissions', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.assignmentSubmissionsForStaff(req.session!, parsePositiveId(req.params.id, 'assignment ID')));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/submissions/:id/evaluate', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.evaluateAssignmentSubmission(
        req.session!,
        parsePositiveId(req.params.id, 'submission ID'),
        Number(b.marks),
        Number(b.maxMarks ?? 25),
        String(b.remarks ?? '')
      );
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/staff/materials', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.materialsForStaff(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/materials', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.addMaterial(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/staff/materials/:id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.updateMaterial(req.session!, parsePositiveId(req.params.id, 'material ID'), req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.delete('/api/staff/materials/:id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.deleteMaterial(req.session!, parsePositiveId(req.params.id, 'material ID'));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/staff/leaves', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.leaveRequestsForStaff(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.patch('/api/staff/leaves/:id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { status, note } = req.body ?? {};
      repo.reviewLeave(req.session!, parsePositiveId(req.params.id, 'leave ID'), status === 'approved' ? 'approved' : 'rejected', String(note ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/staff/certificates', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.certificatesForStaff(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/staff/certificates', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { studentId, title, category } = req.body ?? {};
      repo.issueCertificate(req.session!, Number(studentId), String(title ?? ''), String(category ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/calendar', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.addCalendarEvent(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/extra-info', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { category, title, content } = req.body ?? {};
      repo.addExtraInfo(req.session!, String(category ?? ''), String(title ?? ''), String(content ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/announcements', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { title, body, targetSection, category } = req.body ?? {};
      repo.publishAnnouncement(req.session!, String(title ?? ''), String(body ?? ''), {
        targetSection: targetSection ? String(targetSection) : undefined,
        category: category ? String(category) : undefined,
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/notifications', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { title, body, studentId } = req.body ?? {};
      repo.sendNotification(req.session!, String(title ?? ''), String(body ?? ''), studentId ? Number(studentId) : null);
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  // Templates & Exports (12 templates, xlsx/docx/pdf/csv)
  app.get('/api/staff/templates/meta', authMiddleware, (_req, res) => {
    res.json(REPORT_TEMPLATES);
  });

  app.post('/api/staff/templates/preview', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { templateKey, departmentId, semester, status, fields } = req.body ?? {};
      const report = repo.generateReport(req.session!, String(templateKey ?? ''), {
        departmentId: departmentId ? Number(departmentId) : undefined,
        semester: semester ? Number(semester) : undefined,
        status: status ? String(status) : undefined,
        fields: Array.isArray(fields) ? fields.map(String) : undefined,
      });
      res.json(report);
    } catch (e) {
      handleError(res, e);
    }
  });

  app.post('/api/staff/templates/export', authMiddleware, async (req: AuthedRequest, res) => {
    try {
      const { templateKey, format, departmentId, semester, status, fields } = req.body ?? {};
      const report = repo.generateReport(req.session!, String(templateKey ?? ''), {
        departmentId: departmentId ? Number(departmentId) : undefined,
        semester: semester ? Number(semester) : undefined,
        status: status ? String(status) : undefined,
        fields: Array.isArray(fields) ? fields.map(String) : undefined,
      });
      const matrix = [report.headers, ...report.rows];
      const safeName = String(templateKey).replace(/[^a-z0-9_]/gi, '_');

      if (format === 'xlsx') {
        const buf = toXlsxBuffer(report.title, matrix);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}.xlsx"`);
        res.send(buf);
        return;
      }
      if (format === 'docx') {
        const buf = await toDocxBuffer(report.title, matrix);
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}.docx"`);
        res.send(buf);
        return;
      }
      if (format === 'pdf') {
        const buf = toPdfBuffer(report.title, matrix);
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}.pdf"`);
        res.send(buf);
        return;
      }
      const csv = toCsv(matrix);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}.csv"`);
      res.send(csv);
    } catch (e) {
      handleError(res, e);
    }
  });

  // Admin endpoints
  app.get('/api/admin/overview', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.adminOverview(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/admin/college', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { name, code, address } = req.body ?? {};
      repo.updateCollegeDetails(req.session!, String(name ?? ''), String(code ?? ''), String(address ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/admin/attendance-policy', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.updateAttendancePolicy(req.session!, {
        leaveCountsAsPresent: Boolean(b.leaveCountsAsPresent),
        odCountsAsPresent: Boolean(b.odCountsAsPresent),
        halfDayWeight: Number(b.halfDayWeight ?? 0.5),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/departments', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { name, code, hod } = req.body ?? {};
      repo.addDepartment(req.session!, String(name ?? ''), String(code ?? ''), String(hod ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.patch('/api/admin/departments/:id/hod', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { hod } = req.body ?? {};
      repo.setHod(req.session!, parsePositiveId(req.params.id, 'department ID'), String(hod ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/faculty', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { staffId, name, mobile, deptCode, isAdvisor } = req.body ?? {};
      repo.addFaculty(req.session!, String(staffId ?? ''), String(name ?? ''), String(mobile ?? ''), String(deptCode ?? ''), Boolean(isAdvisor));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/admin/faculty/:id/permissions', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { allowedModules } = req.body ?? {};
      repo.setFacultyPermissions(req.session!, parsePositiveId(req.params.id, 'faculty ID'), Array.isArray(allowedModules) ? allowedModules.map(String) : []);
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/advisor', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const { sectionId, facultyId } = req.body ?? {};
      repo.assignClassAdvisor(req.session!, Number(sectionId), Number(facultyId));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/academic-years', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.addAcademicYearAndSection(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/admin/audit', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.auditLog(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/admin/courses', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.adminCourses(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/courses', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.addCourse(req.session!, {
        departmentId: Number(b.departmentId),
        code: String(b.code ?? ''),
        name: String(b.name ?? ''),
        degree: String(b.degree ?? 'B.Sc'),
        durationYears: Number(b.durationYears ?? 3),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/subjects', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.addSubject(req.session!, {
        departmentId: Number(b.departmentId),
        semester: Number(b.semester ?? 1),
        code: String(b.code ?? ''),
        name: String(b.name ?? ''),
        credits: Number(b.credits ?? 4),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/admin/accounts', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.adminUserAccounts(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.patch('/api/admin/users/:id/status', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const st = req.body?.status;
      const status = st === 'locked' ? 'locked' : st === 'disabled' ? 'disabled' : 'active';
      repo.updateUserAccountStatus(req.session!, parsePositiveId(req.params.id, 'user ID'), status);
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/admin/security', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.adminSecurityDashboard(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/admin/database-info', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.adminDatabaseAndSecurityInfo(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/security/events/:id/resolve', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.resolveSecurityEvent(req.session!, parsePositiveId(req.params.id, 'security event ID'));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/admin/security/sessions/:id/revoke', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.revokeSession(req.session!, String(req.params.id));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/admin/security-policy', authMiddleware, (req: AuthedRequest, res) => {
    try {
      repo.updateCollegeSecuritySettings(req.session!, req.body ?? {});
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.get('/api/admin/backup', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const snapshot = repo.exportBackupSnapshot(req.session!);
      res.setHeader('Content-Disposition', `attachment; filename="college-backup-${snapshot.exportedAt.slice(0, 10)}.json"`);
      res.json(snapshot);
    } catch (e) {
      handleError(res, e);
    }
  });

  // CHATBYET Module APIs
  app.get('/api/chatbyet/alumni/public', (req, res) => {
    try {
      const collegeId = Number(req.query.collegeId ?? 1) || 1;
      res.json(repo.chatbyetAlumniData(collegeId));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/alumni/register', (req, res) => {
    try {
      const b = req.body ?? {};
      const profile = repo.registerChatbyetAlumni({
        collegeId: Number(b.collegeId ?? 1) || 1,
        fullName: String(b.fullName ?? ''),
        email: String(b.email ?? ''),
        phone: String(b.phone ?? ''),
        graduationYear: Number(b.graduationYear ?? 2022),
        departmentName: String(b.departmentName ?? ''),
        company: String(b.company ?? ''),
        designation: String(b.designation ?? ''),
        city: String(b.city ?? ''),
        bio: String(b.bio ?? ''),
        password: String(b.password ?? ''),
      });
      res.json({ ok: true, profile });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/alumni/login', (req, res) => {
    try {
      const b = req.body ?? {};
      const profile = repo.loginChatbyetAlumni({
        collegeId: Number(b.collegeId ?? 1) || 1,
        email: String(b.email ?? ''),
        password: String(b.password ?? ''),
      });
      res.json({ ok: true, profile });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/alumni/events/:id/rsvp', (req, res) => {
    try {
      const b = req.body ?? {};
      repo.rsvpChatbyetAlumniEvent(Number(b.collegeId ?? 1) || 1, parsePositiveId(req.params.id, 'event ID'), {
        attendeeName: String(b.attendeeName ?? ''),
        attendeeEmail: String(b.attendeeEmail ?? ''),
        graduationYear: Number(b.graduationYear ?? 2022),
        departmentName: String(b.departmentName ?? ''),
        guests: Number(b.guests ?? 0),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/chatbyet/hostel', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.chatbyetHostelData(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/chatbyet/hostel/profile', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.saveChatbyetHostelProfile(req.session!, {
        studentId: b.studentId != null ? Number(b.studentId) : undefined,
        category: b.category === 'Day Scholar' ? 'Day Scholar' : 'Hostel',
        hostelName: String(b.hostelName ?? ''),
        blockName: String(b.blockName ?? ''),
        roomNumber: String(b.roomNumber ?? ''),
        busRoute: String(b.busRoute ?? ''),
        boardingPoint: String(b.boardingPoint ?? ''),
        guardianPhone: String(b.guardianPhone ?? ''),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/hostel/leaves', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.submitChatbyetHostelLeave(req.session!, {
        studentId: b.studentId != null ? Number(b.studentId) : undefined,
        leaveType: String(b.leaveType ?? 'Weekend Outpass'),
        fromDate: String(b.fromDate ?? ''),
        toDate: String(b.toDate ?? ''),
        reason: String(b.reason ?? ''),
        destination: String(b.destination ?? ''),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.patch('/api/chatbyet/hostel/leaves/:id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      const status = b.status === 'rejected' ? 'rejected' : 'approved';
      repo.reviewChatbyetHostelLeave(
        req.session!,
        parsePositiveId(req.params.id, 'hostel leave ID'),
        status,
        String(b.reviewNote ?? '')
      );
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/chatbyet/digital-id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.chatbyetDigitalIdCards(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.put('/api/chatbyet/digital-id', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      const out = repo.upsertChatbyetDigitalId(req.session!, {
        studentId: b.studentId != null ? Number(b.studentId) : undefined,
        yearLabel: b.yearLabel != null ? String(b.yearLabel) : undefined,
        sectionName: b.sectionName != null ? String(b.sectionName) : undefined,
        bloodGroup: b.bloodGroup != null ? String(b.bloodGroup) : undefined,
        photoDataUrl: b.photoDataUrl != null ? String(b.photoDataUrl) : undefined,
      });
      res.json({ ok: true, ...out });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/digital-id/verify', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.verifyChatbyetDigitalId(req.session!, String(req.body?.qrPayload ?? '')));
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/chatbyet/alumni', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.chatbyetAlumniData(req.session!.collegeId));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/alumni/events', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.createChatbyetAlumniEvent(req.session!, {
        title: String(b.title ?? ''),
        eventDate: String(b.eventDate ?? ''),
        eventTime: String(b.eventTime ?? ''),
        venue: String(b.venue ?? ''),
        batchFocus: String(b.batchFocus ?? ''),
        description: String(b.description ?? ''),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/alumni/announcements', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.addChatbyetAlumniAnnouncement(req.session!, String(b.title ?? ''), String(b.body ?? ''));
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/alumni/gallery', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.addChatbyetAlumniGalleryItem(req.session!, {
        title: String(b.title ?? ''),
        yearLabel: String(b.yearLabel ?? ''),
        caption: String(b.caption ?? ''),
        paletteKey: String(b.paletteKey ?? 'navy'),
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  app.get('/api/chatbyet/timetable', authMiddleware, (req: AuthedRequest, res) => {
    try {
      res.json(repo.chatbyetSmartTimetable(req.session!));
    } catch (e) {
      handleError(res, e);
    }
  });
  app.post('/api/chatbyet/timetable', authMiddleware, (req: AuthedRequest, res) => {
    try {
      const b = req.body ?? {};
      repo.upsertChatbyetSmartTimetableSlot(req.session!, {
        semester: Number(b.semester ?? 5),
        sectionName: String(b.sectionName ?? 'A'),
        dayOfWeek: String(b.dayOfWeek ?? 'Monday'),
        periodNumber: Number(b.periodNumber ?? 1),
        timeSlot: String(b.timeSlot ?? '09:00 - 09:50'),
        subjectCode: String(b.subjectCode ?? ''),
        subjectName: String(b.subjectName ?? ''),
        facultyName: String(b.facultyName ?? ''),
        roomName: String(b.roomName ?? ''),
        roomType: b.roomType === 'Laboratory' ? 'Laboratory' : 'Classroom',
      });
      res.json({ ok: true });
    } catch (e) {
      handleError(res, e);
    }
  });

  // Authenticated Cloud SQL (PostgreSQL + Drizzle) API routes
  app.get('/api/cloudsql/me', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      const displayName = typeof req.user!.name === 'string' ? req.user!.name : '';
      const user = await getOrCreateUser(uid, email, displayName);
      res.json({ user });
    } catch (error: unknown) {
      console.error('Failed to sync Cloud SQL user:', error);
      const message = error instanceof Error ? error.message : 'Failed to load user profile';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/cloudsql/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email ?? '';
      await getOrCreateUser(uid, email, typeof req.user!.name === 'string' ? req.user!.name : '');
      const b = req.body ?? {};
      const user = await updateUserWorkspaceProfile(uid, {
        displayName: b.displayName !== undefined ? String(b.displayName) : undefined,
        role: b.role !== undefined ? String(b.role) : undefined,
        collegeName: b.collegeName !== undefined ? String(b.collegeName) : undefined,
        department: b.department !== undefined ? String(b.department) : undefined,
      });
      res.json({ user });
    } catch (error: unknown) {
      console.error('Failed to update Cloud SQL profile:', error);
      const message = error instanceof Error ? error.message : 'Failed to update profile';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/cloudsql/hostel', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await getOrCreateUser(uid, req.user!.email ?? '');
      const data = await getHostelDataForFirebaseUid(uid);
      res.json(data);
    } catch (error: unknown) {
      console.error('Failed to fetch Cloud SQL hostel data:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch hostel data';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/cloudsql/hostel', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const b = req.body ?? {};
      const registerNumber = String(b.registerNumber ?? '').trim();
      const studentName = String(b.studentName ?? '').trim();
      if (!registerNumber || !studentName) {
        res.status(400).json({ error: 'Register number and student name are required.' });
        return;
      }
      const profile = await upsertHostelProfileForUser(user.id, {
        registerNumber,
        studentName,
        category: b.category === 'Day Scholar' ? 'Day Scholar' : 'Hostel',
        hostelName: String(b.hostelName ?? ''),
        blockName: String(b.blockName ?? ''),
        roomNumber: String(b.roomNumber ?? ''),
        busRoute: String(b.busRoute ?? ''),
        boardingPoint: String(b.boardingPoint ?? ''),
        guardianPhone: String(b.guardianPhone ?? ''),
      });
      res.json({ profile });
    } catch (error: unknown) {
      console.error('Failed to save Cloud SQL hostel profile:', error);
      const message = error instanceof Error ? error.message : 'Failed to save hostel profile';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/cloudsql/hostel/leaves', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const b = req.body ?? {};
      const registerNumber = String(b.registerNumber ?? '').trim();
      const studentName = String(b.studentName ?? '').trim();
      const fromDate = String(b.fromDate ?? '').trim();
      const toDate = String(b.toDate ?? '').trim();
      const reason = String(b.reason ?? '').trim();
      if (!registerNumber || !studentName || !fromDate || !toDate || !reason) {
        res.status(400).json({ error: 'All hostel leave request fields are required.' });
        return;
      }
      const leave = await createHostelLeaveForUser(user.id, {
        registerNumber,
        studentName,
        leaveType: String(b.leaveType ?? 'Weekend Outpass'),
        fromDate,
        toDate,
        reason,
        destination: String(b.destination ?? ''),
      });
      res.status(201).json({ leave });
    } catch (error: unknown) {
      console.error('Failed to submit Cloud SQL hostel leave:', error);
      const message = error instanceof Error ? error.message : 'Failed to submit hostel leave';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/cloudsql/digital-id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await getOrCreateUser(uid, req.user!.email ?? '');
      const card = await getDigitalIdForFirebaseUid(uid);
      res.json({ card });
    } catch (error: unknown) {
      console.error('Failed to fetch Cloud SQL digital ID:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch digital ID';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/cloudsql/digital-id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const b = req.body ?? {};
      const registerNumber = String(b.registerNumber ?? '').trim();
      const studentName = String(b.studentName ?? '').trim();
      const qrToken = String(b.qrToken ?? '').trim();
      if (!registerNumber || !studentName || !qrToken) {
        res.status(400).json({ error: 'Register number, student name, and QR token are required.' });
        return;
      }
      const card = await upsertDigitalIdForUser(user.id, {
        registerNumber,
        studentName,
        department: String(b.department ?? ''),
        yearLabel: String(b.yearLabel ?? 'III Year'),
        sectionName: String(b.sectionName ?? 'A'),
        bloodGroup: String(b.bloodGroup ?? 'O+'),
        qrToken,
      });
      res.json({ card });
    } catch (error: unknown) {
      console.error('Failed to save Cloud SQL digital ID:', error);
      const message = error instanceof Error ? error.message : 'Failed to save digital ID';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/cloudsql/alumni', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await getOrCreateUser(uid, req.user!.email ?? '');
      const feed = await listAlumniFeedForUser(uid);
      res.json(feed);
    } catch (error: unknown) {
      console.error('Failed to fetch Cloud SQL alumni feed:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch alumni feed';
      res.status(500).json({ error: message });
    }
  });

  app.put('/api/cloudsql/alumni/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const b = req.body ?? {};
      const fullName = String(b.fullName ?? '').trim();
      const departmentName = String(b.departmentName ?? '').trim();
      if (!fullName || !departmentName) {
        res.status(400).json({ error: 'Full name and department name are required.' });
        return;
      }
      const profile = await upsertAlumniProfileForUser(user.id, {
        fullName,
        email: String(b.email ?? req.user!.email ?? ''),
        graduationYear: Number(b.graduationYear ?? 2022),
        departmentName,
        company: String(b.company ?? ''),
        designation: String(b.designation ?? ''),
        city: String(b.city ?? ''),
        bio: String(b.bio ?? ''),
      });
      res.json({ profile });
    } catch (error: unknown) {
      console.error('Failed to save Cloud SQL alumni profile:', error);
      const message = error instanceof Error ? error.message : 'Failed to save alumni profile';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/cloudsql/timetable', requireAuth, async (req: AuthRequest, res) => {
    try {
      await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const slots = await listSmartTimetableSlots();
      res.json({ slots });
    } catch (error: unknown) {
      console.error('Failed to fetch Cloud SQL timetable:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch timetable';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/cloudsql/timetable', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const b = req.body ?? {};
      const subjectCode = String(b.subjectCode ?? '').trim();
      const subjectName = String(b.subjectName ?? '').trim();
      if (!subjectCode || !subjectName) {
        res.status(400).json({ error: 'Subject code and subject name are required.' });
        return;
      }
      const slot = await createSmartTimetableSlot(user.id, {
        department: String(b.department ?? 'Computer Science'),
        semester: Number(b.semester ?? 5),
        sectionName: String(b.sectionName ?? 'A'),
        dayOfWeek: String(b.dayOfWeek ?? 'Monday'),
        periodNumber: Number(b.periodNumber ?? 1),
        timeSlot: String(b.timeSlot ?? '09:00 - 09:50'),
        subjectCode,
        subjectName,
        facultyName: String(b.facultyName ?? ''),
        roomName: String(b.roomName ?? ''),
        roomType: b.roomType === 'Laboratory' ? 'Laboratory' : 'Classroom',
      });
      res.status(201).json({ slot });
    } catch (error: unknown) {
      console.error('Failed to save Cloud SQL timetable slot:', error);
      const message = error instanceof Error ? error.message : 'Failed to save timetable slot';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/cloudsql/notices', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      await getOrCreateUser(uid, req.user!.email ?? '');
      const notices = await listNoticesForUser(uid);
      res.json({ notices });
    } catch (error: unknown) {
      console.error('Failed to fetch Cloud SQL notices:', error);
      const message = error instanceof Error ? error.message : 'Failed to fetch notices';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/cloudsql/notices', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
      const b = req.body ?? {};
      const title = String(b.title ?? '').trim();
      const body = String(b.body ?? '').trim();
      if (!title || !body) {
        res.status(400).json({ error: 'Title and body are required.' });
        return;
      }
      const notice = await createNoticeForUser(user.id, {
        title,
        body,
        category: String(b.category ?? 'General'),
      });
      res.status(201).json({ notice });
    } catch (error: unknown) {
      console.error('Failed to create Cloud SQL notice:', error);
      const message = error instanceof Error ? error.message : 'Failed to create notice';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/health', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true, online: true, timestamp: new Date().toISOString() });
  });

  const serveBackupZip = (filename: string, res: express.Response) => {
    const candidates = [
      path.resolve(process.cwd(), 'public', 'downloads', 'SMART_BYTE_COMPLETE_PROJECT_BACKUP.zip'),
      path.resolve(process.cwd(), 'dist', 'downloads', 'SMART_BYTE_COMPLETE_PROJECT_BACKUP.zip'),
      path.resolve(process.cwd(), 'public', 'downloads', 'smart-byte-college-app.zip'),
      path.resolve(process.cwd(), 'dist', 'downloads', 'smart-byte-college-app.zip'),
    ];
    const archivePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!archivePath) {
      res.status(404).json({ error: 'App ZIP package is not available yet.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(archivePath, (err) => {
      if (err && !res.headersSent) {
        console.error('Failed to send backup ZIP archive:', err);
        res.status(500).json({ error: 'Unable to download ZIP archive.' });
      }
    });
  };

  app.get('/api/download/SMART_BYTE_COMPLETE_PROJECT_BACKUP.zip', (_req, res) => {
    serveBackupZip('SMART_BYTE_COMPLETE_PROJECT_BACKUP.zip', res);
  });

  app.get('/api/download/smart-byte-college-app.zip', (_req, res) => {
    serveBackupZip('SMART_BYTE_COMPLETE_PROJECT_BACKUP.zip', res);
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found.' });
  });

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    console.error(`Unhandled server error on ${req.method} ${req.path}:`, err);
    res.status(500).json({ error: 'Internal server error.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(3000, '0.0.0.0', () => {
    console.log('College Management System running on http://localhost:3000');
  });
}

startServer();
