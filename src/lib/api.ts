import { useEffect, useState } from 'react';

export type UserRole = 'student' | 'faculty' | 'admin';
export type ThemeMode = 'light' | 'dark';

export interface Session {
  userId: number;
  role: UserRole;
  collegeId: number;
  departmentId: number | null;
  refId: number | null;
  name: string;
  sessionId?: string;
  tokenVersion?: number;
}

export interface ClientDeviceContext {
  deviceId: string;
  deviceName: string;
  deviceType: string;
  appVersion: string;
  rememberDevice?: boolean;
}

export type LoginResponse =
  | {
      status: 'authenticated';
      token: string;
      session: Session;
    }
  | {
      status: 'mfa_required';
      challengeId: number;
      maskedMobile: string;
      requiresDeviceVerification: boolean;
      role: UserRole;
      demoOtp?: string;
    };

// Keep session JWT strictly in JS memory; reload persistence uses the HttpOnly sb_session cookie.
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

const THEME_KEY = 'sb_theme';
const DEVICE_ID_KEY = 'sb_device_id';

export function getStoredTheme(): ThemeMode {
  try {
    if (typeof window === 'undefined') return 'light';
    return window.localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function applyThemeMode(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', mode === 'dark');
  try {
    window.localStorage.setItem(THEME_KEY, mode);
  } catch {
    // Ignore restricted storage environments
  }
}

export function useThemeMode() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const initial = getStoredTheme();
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', initial === 'dark');
    }
    return initial;
  });

  useEffect(() => {
    applyThemeMode(theme);
  }, [theme]);

  return {
    theme,
    setTheme,
    toggleTheme: () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark')),
  };
}

export function getClientDeviceContext(rememberDevice = false): ClientDeviceContext {
  let deviceId = 'web-browser-default';
  let deviceName = 'Web Browser';
  try {
    if (typeof window !== 'undefined') {
      const existing = window.localStorage.getItem(DEVICE_ID_KEY);
      if (existing) {
        deviceId = existing;
      } else {
        deviceId =
          typeof crypto !== 'undefined' && crypto.randomUUID
            ? `web-${crypto.randomUUID()}`
            : `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        window.localStorage.setItem(DEVICE_ID_KEY, deviceId);
      }
      const ua = navigator.userAgent;
      if (/Android/i.test(ua)) deviceName = 'Android Web Browser';
      else if (/iPhone|iPad/i.test(ua)) deviceName = 'iOS Safari / Browser';
      else if (/Windows/i.test(ua)) deviceName = 'Windows Desktop Browser';
      else if (/Mac OS X/i.test(ua)) deviceName = 'macOS Desktop Browser';
      else deviceName = 'Linux Desktop Browser';
    }
  } catch {
    // Fallback if storage is disabled
  }

  return {
    deviceId,
    deviceName,
    deviceType: 'Web',
    appVersion: '2.0.0',
    rememberDevice,
  };
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && typeof options.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(path, {
    ...options,
    headers,
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: `Request failed (${res.status})` }));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function loginWithPassword(params: {
  userId: string;
  password: string;
  role: UserRole;
  rememberDevice?: boolean;
}): Promise<LoginResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      userId: params.userId,
      password: params.password,
      role: params.role,
      device: getClientDeviceContext(Boolean(params.rememberDevice)),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as LoginResponse & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Authentication failed.');
  }
  if (data.status === 'authenticated' && data.token) {
    setAuthToken(data.token);
  }
  return data;
}

export async function verifyMfaChallenge(params: {
  challengeId: number;
  otpCode: string;
  rememberDevice?: boolean;
}): Promise<{ token: string; session: Session }> {
  const res = await fetch('/api/auth/login/verify-mfa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({
      challengeId: params.challengeId,
      otpCode: params.otpCode,
      device: getClientDeviceContext(Boolean(params.rememberDevice ?? true)),
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    status?: string;
    token?: string;
    session?: Session;
    error?: string;
  };
  if (!res.ok || !data.token || !data.session) {
    throw new Error(data.error || 'OTP Verification Failed.');
  }
  setAuthToken(data.token);
  return { token: data.token, session: data.session };
}

export async function logoutServerSession(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      headers: memoryToken ? { Authorization: `Bearer ${memoryToken}` } : undefined,
      credentials: 'include',
    });
  } catch {
    // Clear local state regardless of transient network failures
  } finally {
    setAuthToken(null);
  }
}

export async function apiDownload(path: string, body: unknown, fallbackFilename: string): Promise<void> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(path, {
    method: 'POST',
    headers,
    credentials: 'include',
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Export failed' }));
    throw new Error(err.error || 'Export failed');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function downloadCsvRows(filename: string, rows: string[][]) {
  const csv = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatRupee(n: number | string | null | undefined): string {
  const num = Number(n ?? 0);
  return `Rs. ${num.toLocaleString('en-IN')}`;
}

export interface GlobalSearchResults {
  query: string;
  subjects: Array<Record<string, any>>;
  materials: Array<Record<string, any>>;
  questionPapers: Array<Record<string, any>>;
  assignments: Array<Record<string, any>>;
  exams: Array<Record<string, any>>;
  timetable: Array<Record<string, any>>;
  announcements: Array<Record<string, any>>;
  notifications: Array<Record<string, any>>;
  students: Array<Record<string, any>>;
}

export async function searchGlobalApi(q: string): Promise<GlobalSearchResults> {
  return apiFetch<GlobalSearchResults>(`/api/search?q=${encodeURIComponent(q)}`);
}

export async function submitStudentAssignmentApi(
  assignmentId: number,
  payload: { fileName: string; fileDataUrl?: string }
): Promise<{ ok: boolean; submittedAt: string }> {
  return apiFetch<{ ok: boolean; submittedAt: string }>(`/api/student/assignments/${assignmentId}/submit`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface AttendanceReportResponse {
  period: 'daily' | 'weekly' | 'monthly';
  fromDate: string;
  toDate: string;
  summary: {
    totalStudents: number;
    avgPct: number;
    totalPresent: number;
    totalAbsent: number;
    totalLeave: number;
    totalOd: number;
  };
  students: Array<{
    id: number;
    registerNumber: string;
    name: string;
    semester: number;
    totalDays: number;
    present: number;
    absent: number;
    leave: number;
    od: number;
    halfDay: number;
    pct: number;
    latestStatus: string;
  }>;
}

export async function getStaffAttendanceReportApi(
  period: 'daily' | 'weekly' | 'monthly',
  date?: string
): Promise<AttendanceReportResponse> {
  const qs = new URLSearchParams({ period });
  if (date) qs.set('date', date);
  return apiFetch<AttendanceReportResponse>(`/api/staff/attendance-report?${qs.toString()}`);
}

export async function triggerStaffFeeRemindersApi(): Promise<{ notifiedCount: number }> {
  return apiFetch<{ notifiedCount: number }>('/api/staff/fee-reminders', { method: 'POST' });
}

export async function getStaffSubmissionsApi(assignmentId: number): Promise<Array<Record<string, any>>> {
  return apiFetch<Array<Record<string, any>>>(`/api/staff/assignments/${assignmentId}/submissions`);
}

export async function evaluateStaffSubmissionApi(
  submissionId: number,
  payload: { marks: number; maxMarks: number; remarks: string }
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/staff/submissions/${submissionId}/evaluate`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateStaffMaterialApi(
  materialId: number,
  payload: {
    title: string;
    fileType: 'PDF' | 'Notes' | 'PPT' | 'Link';
    fileName: string;
    summary: string;
    category?: string;
    unitLabel?: string;
  }
): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/staff/materials/${materialId}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteStaffMaterialApi(materialId: number): Promise<{ ok: boolean }> {
  return apiFetch<{ ok: boolean }>(`/api/staff/materials/${materialId}`, { method: 'DELETE' });
}

export async function listSupportIssuesApi(): Promise<Array<Record<string, any>>> {
  return apiFetch<Array<Record<string, any>>>('/api/support/issues');
}

export async function createSupportIssueApi(payload: {
  category: string;
  subject: string;
  description: string;
  contactPhone?: string;
}): Promise<{ id: number; status: string; createdAt: string }> {
  return apiFetch<{ id: number; status: string; createdAt: string }>('/api/support/issues', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export interface CampusDirectoryResponse {
  college: { name: string; code: string; address: string | null };
  departments: Array<{ id: number; name: string; code: string; hodName: string | null }>;
  courses: Array<{
    id: number;
    code: string;
    name: string;
    degree: string;
    durationYears: number;
    departmentName: string;
  }>;
  facultyDirectory: Array<{
    id: number;
    staffId: string;
    name: string;
    isAdvisor: boolean;
    departmentName: string;
    departmentCode: string;
  }>;
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    semester: number;
    credits: number;
  }>;
  attendancePolicy: {
    leaveCountsAsPresent: boolean;
    odCountsAsPresent: boolean;
    halfDayWeight: number;
  };
}

export async function getCampusDirectoryApi(): Promise<CampusDirectoryResponse> {
  return apiFetch<CampusDirectoryResponse>('/api/campus/directory');
}

