import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from '../firebase';
import {
  ADMIN_BOOTSTRAP_EMAIL,
  computeAttendanceStats,
  computeGrade,
  DEFAULT_ATTENDANCE_POLICY,
  normalizeRegisterNumber,
  normalizeText,
  toDocId,
  toSlugKey,
  todayYmd,
  type AttendancePolicyConfig,
  type AttendanceStats,
  type ImportDuplicateMode,
  type ImportRowPreview,
  type TemplateDataset,
} from './collegeRules';

export type PortalRole = 'student' | 'faculty' | 'admin';

export interface AppUserProfile {
  uid: string;
  role: 'staff' | 'student' | 'admin';
  name: string;
  email: string;
  staffId?: string;
  collegeName?: string;
  collegeKey?: string;
  department?: string;
  departmentLower?: string;
  hodName?: string;
  hodNameLower?: string;
  advisorName?: string;
  advisorNameLower?: string;
  studentId?: string;
  setupComplete: boolean;
}

export interface StudentRecord {
  id: string;
  registerNumber: string;
  name: string;
  email?: string;
  mobile?: string;
  semester: number;
  academicYear: string;
  section: string;
  collegeName: string;
  collegeKey: string;
  department: string;
  departmentLower: string;
  hodName: string;
  hodNameLower: string;
  facultyName: string;
  advisorName: string;
  advisorNameLower: string;
  createdBy: string;
  accountLinked: boolean;
  linkedUid?: string | null;
}

export class StudentVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StudentVerificationError';
  }
}

export function tsToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function expandYmdRange(fromDate: string, toDate: string): string[] {
  const out: string[] = [];
  const start = new Date(`${fromDate}T00:00:00Z`);
  const end = new Date(`${toDate}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
    return [fromDate];
  }
  for (let i = 0; i < 31; i += 1) {
    const cur = new Date(start.getTime() + i * 86400000);
    if (cur > end) break;
    out.push(cur.toISOString().slice(0, 10));
  }
  return out.length > 0 ? out : [fromDate];
}

export async function createFirestoreNotification(input: {
  createdBy: string;
  collegeKey: string;
  departmentLower: string;
  recipientUid?: string | null;
  targetRole?: 'all' | 'student' | 'faculty';
  notifType?: string;
  title: string;
  body: string;
}): Promise<void> {
  const ref = doc(collection(db, 'notifications'));
  try {
    await setDoc(ref, {
      createdBy: input.createdBy,
      collegeKey: input.collegeKey || 'campus',
      departmentLower: input.departmentLower || 'general',
      ...(input.recipientUid ? { recipientUid: input.recipientUid } : {}),
      targetRole: input.targetRole || 'student',
      notifType: (input.notifType || 'general').slice(0, 40),
      title: input.title.trim().slice(0, 140),
      body: input.body.trim().slice(0, 1000),
      isRead: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking notification failure should not revert core records
  }
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signOutFirebase(): Promise<void> {
  await signOut(auth);
}

export async function getUserProfile(uid: string): Promise<AppUserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as AppUserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function checkIsAdminUser(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email === ADMIN_BOOTSTRAP_EMAIL) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function ensureAdminUserProfile(user: User, collegeName: string): Promise<AppUserProfile> {
  const path = `users/${user.uid}`;
  const cleanCollege = collegeName.trim() || 'Institution Admin';
  try {
    const existing = await getDoc(doc(db, 'users', user.uid));
    if (existing.exists()) {
      const data = existing.data() as AppUserProfile;
      if (data.role !== 'admin') {
        throw new Error(`This Google account is registered as "${data.role}". Sign in with your Admin Google account.`);
      }
      return data;
    }
    const payload = {
      uid: user.uid,
      role: 'admin' as const,
      name: user.displayName?.trim() || 'College Admin',
      email: user.email || ADMIN_BOOTSTRAP_EMAIL,
      collegeName: cleanCollege,
      collegeKey: toSlugKey(cleanCollege),
      setupComplete: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', user.uid), payload);
    return {
      ...payload,
      role: 'admin',
      setupComplete: true,
    };
  } catch (err) {
    if (err instanceof Error && !err.message.toLowerCase().includes('permission')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveStaffSetup(
  user: User,
  input: {
    name: string;
    staffId: string;
    collegeName: string;
    department: string;
    hodName: string;
    advisorName: string;
  }
): Promise<AppUserProfile> {
  const uid = user.uid;
  const path = `users/${uid}`;
  const name = input.name.trim() || user.displayName?.trim() || 'Faculty';
  const staffId = input.staffId.trim().toUpperCase();
  const collegeName = input.collegeName.trim();
  const collegeKey = toSlugKey(collegeName);
  const department = input.department.trim();
  const departmentLower = normalizeText(department);
  const hodName = input.hodName.trim();
  const hodNameLower = normalizeText(hodName);
  const advisorName = input.advisorName.trim();
  const advisorNameLower = normalizeText(advisorName);

  try {
    const existingSnap = await getDoc(doc(db, 'users', uid));
    if (existingSnap.exists()) {
      const prev = existingSnap.data() as AppUserProfile;
      if (prev.role !== 'staff') {
        throw new Error(`This Google account is already linked as "${prev.role}".`);
      }
      await updateDoc(doc(db, 'users', uid), {
        name,
        staffId,
        collegeName,
        collegeKey,
        department,
        departmentLower,
        hodName,
        hodNameLower,
        advisorName,
        advisorNameLower,
        setupComplete: true,
        updatedAt: serverTimestamp(),
      });

      // Keep existing staff-created students synchronized with the updated HOD/Department/Advisor
      const stSnap = await getDocs(query(collection(db, 'students'), where('createdBy', '==', uid)));
      if (!stSnap.empty) {
        let batch = writeBatch(db);
        let ops = 0;
        for (const d of stSnap.docs) {
          batch.update(d.ref, {
            collegeName,
            collegeKey,
            department,
            departmentLower,
            hodName,
            hodNameLower,
            facultyName: name,
            advisorName,
            advisorNameLower,
            updatedAt: serverTimestamp(),
          });
          batch.set(doc(db, 'department_directory', d.id), {
            studentId: d.id,
            name: String(d.data().name ?? ''),
            createdBy: uid,
            collegeKey,
            departmentLower,
            updatedAt: serverTimestamp(),
          });
          ops += 2;
          if (ops >= 400) {
            await batch.commit();
            batch = writeBatch(db);
            ops = 0;
          }
        }
        if (ops > 0) {
          await batch.commit();
        }
      }
    } else {
      await setDoc(doc(db, 'users', uid), {
        uid,
        role: 'staff',
        name,
        email: user.email || '',
        staffId,
        collegeName,
        collegeKey,
        department,
        departmentLower,
        hodName,
        hodNameLower,
        advisorName,
        advisorNameLower,
        setupComplete: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return {
      uid,
      role: 'staff',
      name,
      email: user.email || '',
      staffId,
      collegeName,
      collegeKey,
      department,
      departmentLower,
      hodName,
      hodNameLower,
      advisorName,
      advisorNameLower,
      setupComplete: true,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('already linked')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

async function writeAuditLog(
  staff: AppUserProfile,
  action: string,
  detail: string,
  targetType?: string,
  targetId?: string
): Promise<void> {
  const ref = doc(collection(db, 'audit_logs'));
  try {
    await setDoc(ref, {
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      actorName: staff.name,
      action,
      ...(targetType ? { targetType } : {}),
      ...(targetId ? { targetId } : {}),
      detail: detail.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `audit_logs/${ref.id}`);
  }
}

export async function verifyStudentAccess(
  user: User,
  input: {
    registerNumber: string;
    advisorName: string;
    departmentName: string;
    hodName: string;
  }
): Promise<{ profile: AppUserProfile; student: StudentRecord }> {
  const regNo = normalizeRegisterNumber(input.registerNumber);
  if (!regNo || !/^[A-Za-z0-9_-]{2,64}$/.test(regNo)) {
    throw new StudentVerificationError('Enter a valid Register Number (letters, digits, hyphens).');
  }

  const verifyAdvisorLower = normalizeText(input.advisorName);
  const verifyDepartmentLower = normalizeText(input.departmentName);
  const verifyHodLower = normalizeText(input.hodName);
  if (!verifyAdvisorLower || !verifyDepartmentLower || !verifyHodLower) {
    throw new StudentVerificationError(
      'Enter Class Advisor Name, Department Name, and HOD Name to verify your record.'
    );
  }

  const existingProfile = await getUserProfile(user.uid);
  if (existingProfile && existingProfile.role !== 'student') {
    throw new StudentVerificationError(
      `This Google account is already registered as ${existingProfile.role}. Sign in with a Student Google account.`
    );
  }

  if (existingProfile && existingProfile.studentId && existingProfile.studentId !== regNo) {
    throw new StudentVerificationError(
      `This Google account is already linked to Register Number ${existingProfile.studentId}.`
    );
  }

  try {
    if (!existingProfile) {
      const batch = writeBatch(db);
      batch.update(doc(db, 'students', regNo), {
        accountLinked: true,
        linkedUid: user.uid,
        verifyAdvisorLower,
        verifyDepartmentLower,
        verifyHodLower,
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid), {
        uid: user.uid,
        role: 'student',
        name: user.displayName?.trim() || regNo,
        email: user.email || '',
        studentId: regNo,
        setupComplete: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'students', regNo), {
        verifyAdvisorLower,
        verifyDepartmentLower,
        verifyHodLower,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code ?? '';
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (
      code === 'permission-denied' ||
      code === 'not-found' ||
      msg.includes('permission') ||
      msg.includes('not found') ||
      msg.includes('no document to update')
    ) {
      throw new StudentVerificationError(
        'Verification failed. Check that your Staff created this Register Number and that Class Advisor, Department, and HOD names match exactly.'
      );
    }
    throw err;
  }

  const stPath = `students/${regNo}`;
  try {
    const [stSnap, userSnap] = await Promise.all([
      getDoc(doc(db, 'students', regNo)),
      getDoc(doc(db, 'users', user.uid)),
    ]);
    if (!stSnap.exists() || !userSnap.exists()) {
      throw new StudentVerificationError('Student record could not be loaded after verification.');
    }
    return {
      profile: userSnap.data() as AppUserProfile,
      student: { id: stSnap.id, ...(stSnap.data() as Omit<StudentRecord, 'id'>) },
    };
  } catch (err) {
    if (err instanceof StudentVerificationError) throw err;
    handleFirestoreError(err, OperationType.GET, stPath);
  }
}

export async function addStudentByStaff(
  staff: AppUserProfile,
  input: {
    name: string;
    registerNumber: string;
    semester: number;
    academicYear: string;
    section?: string;
    mobile?: string;
    email?: string;
  }
): Promise<StudentRecord> {
  const regNo = normalizeRegisterNumber(input.registerNumber);
  if (!regNo || !/^[A-Za-z0-9_-]{2,64}$/.test(regNo)) {
    throw new Error('Register number must be 2-64 letters/digits/hyphens.');
  }
  const name = input.name.trim();
  const academicYear = input.academicYear.trim();
  const section = (input.section || 'A').trim() || 'A';
  const semester = Number(input.semester);
  if (!name || !academicYear || !Number.isInteger(semester) || semester < 1 || semester > 12) {
    throw new Error('Name, valid semester (1-12), and academic year are required.');
  }
  const mobile = (input.mobile || '').trim();
  if (mobile && !/^\d{10}$/.test(mobile)) {
    throw new Error('Mobile number must be 10 digits when provided.');
  }
  const email = (input.email || '').trim();

  const stRef = doc(db, 'students', regNo);
  const path = `students/${regNo}`;
  try {
    const existing = await getDoc(stRef);
    if (existing.exists()) {
      throw new Error(`Register number ${regNo} already exists.`);
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('already exists')) throw err;
    // Unlinked student docs created by other staff throw permission-denied on getDoc
    if ((err as { code?: string })?.code === 'permission-denied') {
      throw new Error(`Register number ${regNo} already exists in another staff roster.`);
    }
    handleFirestoreError(err, OperationType.GET, path);
  }

  const recordPayload = {
    registerNumber: regNo,
    name,
    ...(email ? { email } : {}),
    ...(mobile ? { mobile } : {}),
    semester,
    academicYear,
    section,
    collegeName: staff.collegeName || '',
    collegeKey: staff.collegeKey || 'campus',
    department: staff.department || '',
    departmentLower: staff.departmentLower || '',
    hodName: staff.hodName || '',
    hodNameLower: staff.hodNameLower || '',
    facultyName: staff.name,
    advisorName: staff.advisorName || '',
    advisorNameLower: staff.advisorNameLower || '',
    createdBy: staff.uid,
    accountLinked: false,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(stRef, recordPayload);
    batch.set(doc(db, 'department_directory', regNo), {
      studentId: regNo,
      name,
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    await writeAuditLog(staff, 'student.add', `${regNo} - ${name}`, 'student', regNo);
    return { id: regNo, ...(recordPayload as unknown as Omit<StudentRecord, 'id'>) };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listStaffStudents(staffUid: string): Promise<StudentRecord[]> {
  const path = 'students';
  try {
    const snap = await getDocs(query(collection(db, 'students'), where('createdBy', '==', staffUid), limit(100)));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentRecord, 'id'>) }))
      .sort((a, b) => a.registerNumber.localeCompare(b.registerNumber));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function commitBulkStudentsImport(
  staff: AppUserProfile,
  rows: ImportRowPreview[],
  mode: ImportDuplicateMode
): Promise<{ inserted: number; updated: number; skipped: number; errorReportRows: string[][] }> {
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const errorReportRows: string[][] = [];

  try {
    let batch = writeBatch(db);
    let batchOps = 0;

    for (const r of rows) {
      if (r.status === 'error') {
        errorReportRows.push([String(r.rowNumber), r.registerNumber, r.name, r.errors.join('; ')]);
        continue;
      }
      if (r.status === 'duplicate') {
        if (mode === 'skip_duplicates' || mode === 'insert_only') {
          skipped += 1;
          continue;
        }
        batch.update(doc(db, 'students', r.registerNumber), {
          name: r.name,
          semester: r.semester,
          academicYear: r.academicYear,
          section: r.section || 'A',
          ...(r.mobile ? { mobile: r.mobile } : {}),
          ...(r.email ? { email: r.email } : {}),
          collegeName: staff.collegeName || '',
          collegeKey: staff.collegeKey || 'campus',
          department: staff.department || '',
          departmentLower: staff.departmentLower || '',
          hodName: staff.hodName || '',
          hodNameLower: staff.hodNameLower || '',
          facultyName: staff.name,
          advisorName: staff.advisorName || '',
          advisorNameLower: staff.advisorNameLower || '',
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'department_directory', r.registerNumber), {
          studentId: r.registerNumber,
          name: r.name,
          createdBy: staff.uid,
          collegeKey: staff.collegeKey || 'campus',
          departmentLower: staff.departmentLower || '',
          updatedAt: serverTimestamp(),
        });
        updated += 1;
        batchOps += 2;
      } else {
        batch.set(doc(db, 'students', r.registerNumber), {
          registerNumber: r.registerNumber,
          name: r.name,
          ...(r.email ? { email: r.email } : {}),
          ...(r.mobile ? { mobile: r.mobile } : {}),
          semester: r.semester,
          academicYear: r.academicYear,
          section: r.section || 'A',
          collegeName: staff.collegeName || '',
          collegeKey: staff.collegeKey || 'campus',
          department: staff.department || '',
          departmentLower: staff.departmentLower || '',
          hodName: staff.hodName || '',
          hodNameLower: staff.hodNameLower || '',
          facultyName: staff.name,
          advisorName: staff.advisorName || '',
          advisorNameLower: staff.advisorNameLower || '',
          createdBy: staff.uid,
          accountLinked: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'department_directory', r.registerNumber), {
          studentId: r.registerNumber,
          name: r.name,
          createdBy: staff.uid,
          collegeKey: staff.collegeKey || 'campus',
          departmentLower: staff.departmentLower || '',
          updatedAt: serverTimestamp(),
        });
        inserted += 1;
        batchOps += 2;
      }

      if (batchOps >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        batchOps = 0;
      }
    }

    if (batchOps > 0) {
      await batch.commit();
    }
    await writeAuditLog(
      staff,
      'students.bulk_import',
      `mode=${mode}, inserted=${inserted}, updated=${updated}, skipped=${skipped}, errors=${errorReportRows.length}`
    );
    return {
      inserted,
      updated,
      skipped,
      errorReportRows:
        errorReportRows.length > 0 ? [['Row', 'Register No', 'Name', 'Validation Errors'], ...errorReportRows] : [],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'students');
  }
}

export async function getCollegePolicy(collegeKey: string): Promise<AttendancePolicyConfig> {
  if (!collegeKey) return DEFAULT_ATTENDANCE_POLICY;
  try {
    const snap = await getDoc(doc(db, 'college_settings', collegeKey));
    if (!snap.exists()) return DEFAULT_ATTENDANCE_POLICY;
    const d = snap.data();
    return {
      leaveCountsAsPresent: Boolean(d.leaveCountsAsPresent),
      odCountsAsPresent: Boolean(d.odCountsAsPresent ?? true),
      halfDayWeight: typeof d.halfDayWeight === 'number' ? d.halfDayWeight : 0.5,
    };
  } catch {
    return DEFAULT_ATTENDANCE_POLICY;
  }
}

export async function saveCollegePolicy(
  actor: AppUserProfile,
  collegeKey: string,
  policy: AttendancePolicyConfig
): Promise<void> {
  const path = `college_settings/${collegeKey}`;
  try {
    await setDoc(doc(db, 'college_settings', collegeKey), {
      collegeKey,
      leaveCountsAsPresent: Boolean(policy.leaveCountsAsPresent),
      odCountsAsPresent: Boolean(policy.odCountsAsPresent),
      halfDayWeight: Number(policy.halfDayWeight),
      updatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      actor,
      'policy.attendance',
      `leave=${policy.leaveCountsAsPresent}, od=${policy.odCountsAsPresent}, hd=${policy.halfDayWeight}`,
      'college_settings',
      collegeKey
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function getStudentFullRecord(
  studentId: string,
  collegeKey: string
): Promise<{
  attendance: AttendanceStats;
  fees: { academicYear: string; total: number; paid: number; pending: number; dueDate?: string; payments: Array<{ id: string; amount: number; paidOn: string; note?: string }> };
  arrears: Array<{ id: string; code: string; name: string; semester: number; status: 'pending' | 'cleared' }>;
  marks: Array<{ id: string; code: string; name: string; assessment: string; semester?: number; marks: number; maxMarks: number; grade: string }>;
  certificates: Array<{ id: string; title: string; category: string; referenceCode: string; issuedOn: string }>;
  leaves: Array<{ id: string; fromDate: string; toDate: string; reason: string; status: string; reviewNote?: string }>;
}> {
  const basePath = `students/${studentId}`;
  try {
    const [policy, attSnap, feeSnap, paySnap, arrSnap, markSnap, certSnap, leaveSnap] = await Promise.all([
      getCollegePolicy(collegeKey),
      getDocs(query(collection(db, 'students', studentId, 'attendance'), limit(100))),
      getDoc(doc(db, 'students', studentId, 'fees', 'summary')),
      getDocs(query(collection(db, 'students', studentId, 'payments'), limit(100))),
      getDocs(query(collection(db, 'students', studentId, 'arrears'), limit(100))),
      getDocs(query(collection(db, 'students', studentId, 'marks'), limit(100))),
      getDocs(query(collection(db, 'students', studentId, 'certificates'), limit(100))),
      getDocs(query(collection(db, 'students', studentId, 'leaves'), limit(100))),
    ]);

    const attEntries = attSnap.docs.map((d) => ({
      date: String(d.data().date),
      status: String(d.data().status),
    }));
    const attendance = computeAttendanceStats(attEntries, policy);

    const payments = paySnap.docs
      .map((d) => ({
        id: d.id,
        amount: Number(d.data().amount ?? 0),
        paidOn: String(d.data().paidOn ?? ''),
        note: d.data().note ? String(d.data().note) : '',
      }))
      .sort((a, b) => b.paidOn.localeCompare(a.paidOn));

    const paid = payments.reduce((sum, p) => sum + p.amount, 0);
    const feeData = feeSnap.exists() ? feeSnap.data() : null;
    const total = feeData ? Number(feeData.total ?? 0) : 0;

    return {
      attendance,
      fees: {
        academicYear: feeData?.academicYear ? String(feeData.academicYear) : '-',
        total,
        paid,
        pending: total - paid,
        dueDate: feeData?.dueDate ? String(feeData.dueDate) : undefined,
        payments,
      },
      arrears: arrSnap.docs
        .map((d) => ({
          id: d.id,
          code: String(d.data().code),
          name: String(d.data().name),
          semester: Number(d.data().semester),
          status: (d.data().status as 'pending' | 'cleared') || 'pending',
        }))
        .sort((a, b) => a.semester - b.semester || a.code.localeCompare(b.code)),
      marks: markSnap.docs
        .map((d) => ({
          id: d.id,
          code: String(d.data().code),
          name: String(d.data().name),
          assessment: String(d.data().assessment),
          semester: typeof d.data().semester === 'number' ? Number(d.data().semester) : undefined,
          marks: Number(d.data().marks),
          maxMarks: Number(d.data().maxMarks),
          grade: String(d.data().grade ?? computeGrade(Number(d.data().marks), Number(d.data().maxMarks))),
        }))
        .sort((a, b) => a.code.localeCompare(b.code) || a.assessment.localeCompare(b.assessment)),
      certificates: certSnap.docs
        .map((d) => ({
          id: d.id,
          title: String(d.data().title),
          category: String(d.data().category),
          referenceCode: String(d.data().referenceCode),
          issuedOn: String(d.data().issuedOn),
        }))
        .sort((a, b) => b.issuedOn.localeCompare(a.issuedOn)),
      leaves: leaveSnap.docs
        .map((d) => ({
          id: d.id,
          fromDate: String(d.data().fromDate),
          toDate: String(d.data().toDate),
          reason: String(d.data().reason),
          status: String(d.data().status),
          reviewNote: d.data().reviewNote ? String(d.data().reviewNote) : undefined,
        }))
        .sort((a, b) => b.fromDate.localeCompare(a.fromDate)),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, basePath);
  }
}

export async function getAttendanceForDate(studentIds: string[], dateStr: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  try {
    await Promise.all(
      studentIds.map(async (id) => {
        const snap = await getDoc(doc(db, 'students', id, 'attendance', dateStr));
        if (snap.exists()) {
          out[id] = String(snap.data().status);
        }
      })
    );
    return out;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `students/*/attendance/${dateStr}`);
  }
}

export async function saveDailyAttendance(
  staff: AppUserProfile,
  dateStr: string,
  statuses: Record<string, string>
): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new Error('Invalid date format.');
  }
  if (dateStr > todayYmd()) {
    throw new Error('Cannot mark attendance for a future date.');
  }
  const entries = Object.entries(statuses);
  if (entries.length === 0) return;

  try {
    let batch = writeBatch(db);
    let ops = 0;
    for (const [studentId, status] of entries) {
      batch.set(doc(db, 'students', studentId, 'attendance', dateStr), {
        studentId,
        createdBy: staff.uid,
        date: dateStr,
        status,
        updatedAt: serverTimestamp(),
      });
      ops += 1;
      if (ops >= 450) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }
    if (ops > 0) {
      await batch.commit();
    }
    await writeAuditLog(staff, 'attendance.save', `${dateStr}: ${entries.length} students`, 'class', dateStr);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `students/*/attendance/${dateStr}`);
  }
}

export async function setStudentFees(
  staff: AppUserProfile,
  student: StudentRecord,
  total: number,
  dueDate: string
): Promise<void> {
  const path = `students/${student.registerNumber}/fees/summary`;
  if (!Number.isInteger(total) || total < 0) {
    throw new Error('Total fee must be a valid non-negative integer.');
  }
  try {
    await setDoc(doc(db, 'students', student.registerNumber, 'fees', 'summary'), {
      studentId: student.registerNumber,
      createdBy: staff.uid,
      academicYear: student.academicYear,
      total,
      ...(dueDate.trim() ? { dueDate: dueDate.trim() } : {}),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(staff, 'fees.set', `${student.registerNumber}: total=${total}`, 'student', student.registerNumber);
    if (student.linkedUid && dueDate.trim()) {
      await createFirestoreNotification({
        createdBy: staff.uid,
        collegeKey: student.collegeKey || staff.collegeKey || 'campus',
        departmentLower: student.departmentLower || staff.departmentLower || 'general',
        recipientUid: student.linkedUid,
        targetRole: 'student',
        notifType: 'fee_reminder',
        title: `Fee Reminder: Due ${dueDate.trim()}`,
        body: `Your academic fee total of ₹${total.toLocaleString()} is due on ${dueDate.trim()}.`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function sendFeeRemindersFirestore(
  staff: AppUserProfile,
  pendingStudents: Array<{ student: StudentRecord; pending: number; dueDate?: string }>
): Promise<number> {
  let sent = 0;
  for (const item of pendingStudents) {
    if (item.pending <= 0 || !item.student.linkedUid) continue;
    await createFirestoreNotification({
      createdBy: staff.uid,
      collegeKey: item.student.collegeKey || staff.collegeKey || 'campus',
      departmentLower: item.student.departmentLower || staff.departmentLower || 'general',
      recipientUid: item.student.linkedUid,
      targetRole: 'student',
      notifType: 'fee_reminder',
      title: `Fee Due Alert — ₹${item.pending.toLocaleString()} Pending`,
      body: `Please pay your pending fee of ₹${item.pending.toLocaleString()}${item.dueDate ? ` before ${item.dueDate}` : ''}.`,
    });
    sent += 1;
  }
  await writeAuditLog(staff, 'fees.reminder', `Sent ${sent} fee reminders`, 'fees', staff.departmentLower || 'general');
  return sent;
}

export async function addStudentPayment(
  staff: AppUserProfile,
  studentId: string,
  amount: number,
  note: string
): Promise<void> {
  if (!Number.isInteger(amount) || amount <= 0) {
    throw new Error('Payment amount must be a positive integer.');
  }
  const ref = doc(collection(db, 'students', studentId, 'payments'));
  const path = `students/${studentId}/payments/${ref.id}`;
  try {
    await setDoc(ref, {
      studentId,
      createdBy: staff.uid,
      amount,
      paidOn: todayYmd(),
      ...(note.trim() ? { note: note.trim() } : {}),
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(staff, 'fees.payment', `${studentId}: Rs.${amount}`, 'student', studentId);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function addStudentArrear(
  staff: AppUserProfile,
  studentId: string,
  code: string,
  subjectName: string,
  semester: number
): Promise<void> {
  const cleanCode = code.trim().toUpperCase();
  const cleanName = subjectName.trim() || cleanCode;
  if (cleanCode.length < 2) throw new Error('Subject code is required.');
  const arrearId = toDocId(cleanCode);
  const path = `students/${studentId}/arrears/${arrearId}`;
  const arrearRef = doc(db, 'students', studentId, 'arrears', arrearId);
  try {
    const existing = await getDoc(arrearRef);
    if (existing.exists()) {
      throw new Error(`Arrear for ${cleanCode} is already recorded. Use the status toggle button to update it.`);
    }
    await setDoc(arrearRef, {
      studentId,
      createdBy: staff.uid,
      code: cleanCode,
      name: cleanName,
      semester: Number(semester) || 1,
      status: 'pending',
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(staff, 'arrear.add', `${studentId}: ${cleanCode}`, 'student', studentId);
  } catch (err) {
    if (err instanceof Error && err.message.includes('already recorded')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function toggleStudentArrear(
  staff: AppUserProfile,
  studentId: string,
  arrearId: string,
  nextStatus: 'pending' | 'cleared'
): Promise<void> {
  const path = `students/${studentId}/arrears/${arrearId}`;
  try {
    await updateDoc(doc(db, 'students', studentId, 'arrears', arrearId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(staff, 'arrear.status', `${studentId} ${arrearId} -> ${nextStatus}`, 'arrear', arrearId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveStudentMark(
  staff: AppUserProfile,
  studentId: string,
  input: { code: string; subjectName: string; assessment: string; marks: number; maxMarks: number; semester?: number; studentUid?: string | null }
): Promise<void> {
  const code = input.code.trim().toUpperCase();
  const subjectName = input.subjectName.trim() || code;
  const assessment = input.assessment.trim();
  const marks = Math.round(Number(input.marks));
  const maxMarks = Math.round(Number(input.maxMarks));

  if (code.length < 2 || !assessment) {
    throw new Error('Subject code and assessment name are required.');
  }
  if (!Number.isInteger(marks) || !Number.isInteger(maxMarks) || maxMarks <= 0 || marks < 0 || marks > maxMarks) {
    throw new Error('Marks must be between 0 and maximum marks.');
  }

  const markId = toDocId(`${code}_${assessment}`);
  const grade = computeGrade(marks, maxMarks);
  const path = `students/${studentId}/marks/${markId}`;
  try {
    await setDoc(doc(db, 'students', studentId, 'marks', markId), {
      studentId,
      createdBy: staff.uid,
      code,
      name: subjectName,
      assessment,
      ...(input.semester ? { semester: Number(input.semester) } : {}),
      marks,
      maxMarks,
      grade,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(staff, 'marks.set', `${studentId} ${code} ${assessment}=${marks}/${maxMarks}`, 'student', studentId);
    if (input.studentUid) {
      await createFirestoreNotification({
        createdBy: staff.uid,
        collegeKey: staff.collegeKey || 'campus',
        departmentLower: staff.departmentLower || 'general',
        recipientUid: input.studentUid,
        targetRole: 'student',
        notifType: 'marks',
        title: `Internal Marks Published: ${code}`,
        body: `${subjectName} (${assessment}): ${marks}/${maxMarks} (Grade ${grade}).`,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function issueStudentCertificate(
  staff: AppUserProfile,
  studentId: string,
  title: string,
  category: string
): Promise<void> {
  const ref = doc(collection(db, 'students', studentId, 'certificates'));
  const path = `students/${studentId}/certificates/${ref.id}`;
  const referenceCode = `SB-${studentId.slice(0, 8)}-${ref.id.slice(0, 5).toUpperCase()}`;
  try {
    await setDoc(ref, {
      studentId,
      createdBy: staff.uid,
      title: title.trim(),
      category: category.trim(),
      referenceCode,
      issuedOn: todayYmd(),
      createdAt: serverTimestamp(),
    });
    await writeAuditLog(staff, 'certificate.issue', `${studentId}: ${title}`, 'certificate', ref.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function submitStudentLeave(
  student: StudentRecord,
  studentUid: string,
  input: { fromDate: string; toDate: string; reason: string }
): Promise<void> {
  if (!input.fromDate || !input.toDate || input.reason.trim().length < 2) {
    throw new Error('From date, to date, and a clear reason are required.');
  }
  if (input.toDate < input.fromDate) {
    throw new Error('To date must be on or after From date.');
  }
  const ref = doc(collection(db, 'students', student.registerNumber, 'leaves'));
  const path = `students/${student.registerNumber}/leaves/${ref.id}`;
  try {
    await setDoc(ref, {
      studentId: student.registerNumber,
      studentUid,
      studentName: student.name,
      registerNumber: student.registerNumber,
      createdBy: student.createdBy,
      fromDate: input.fromDate,
      toDate: input.toDate,
      reason: input.reason.trim().slice(0, 400),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await createFirestoreNotification({
      createdBy: studentUid,
      collegeKey: student.collegeKey || 'campus',
      departmentLower: student.departmentLower || 'general',
      recipientUid: student.createdBy,
      targetRole: 'faculty',
      notifType: 'leave_request',
      title: `Leave Box Request: ${student.name} (${student.registerNumber})`,
      body: `${input.fromDate} to ${input.toDate} — ${input.reason.trim().slice(0, 160)}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function listDepartmentLeavesForStaff(
  students: StudentRecord[]
): Promise<Array<{ id: string; studentId: string; studentName: string; registerNumber: string; fromDate: string; toDate: string; reason: string; status: string; reviewNote?: string }>> {
  try {
    const nested = await Promise.all(
      students.slice(0, 50).map(async (st) => {
        const snap = await getDocs(query(collection(db, 'students', st.registerNumber, 'leaves'), limit(20)));
        return snap.docs.map((d) => ({
          id: d.id,
          studentId: st.registerNumber,
          studentName: String(d.data().studentName ?? st.name),
          registerNumber: String(d.data().registerNumber ?? st.registerNumber),
          fromDate: String(d.data().fromDate),
          toDate: String(d.data().toDate),
          reason: String(d.data().reason),
          status: String(d.data().status),
          reviewNote: d.data().reviewNote ? String(d.data().reviewNote) : undefined,
        }));
      })
    );
    return nested.flat().sort((a, b) => b.fromDate.localeCompare(a.fromDate));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'students/*/leaves');
  }
}

export async function reviewStudentLeave(
  staff: AppUserProfile,
  studentId: string,
  leaveId: string,
  status: 'approved' | 'rejected',
  reviewNote: string
): Promise<void> {
  const path = `students/${studentId}/leaves/${leaveId}`;
  try {
    const leaveRef = doc(db, 'students', studentId, 'leaves', leaveId);
    const leaveSnap = await getDoc(leaveRef);
    const leaveData = leaveSnap.exists() ? leaveSnap.data() : null;

    await updateDoc(leaveRef, {
      status,
      reviewNote: reviewNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    if (status === 'approved' && leaveData?.fromDate && leaveData?.toDate) {
      const dates = expandYmdRange(String(leaveData.fromDate), String(leaveData.toDate));
      const batch = writeBatch(db);
      for (const dateStr of dates) {
        batch.set(doc(db, 'students', studentId, 'attendance', dateStr), {
          studentId,
          createdBy: staff.uid,
          date: dateStr,
          status: 'L',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }

    if (leaveData?.studentUid) {
      await createFirestoreNotification({
        createdBy: staff.uid,
        collegeKey: staff.collegeKey || 'campus',
        departmentLower: staff.departmentLower || 'general',
        recipientUid: String(leaveData.studentUid),
        targetRole: 'student',
        notifType: 'leave_status',
        title: `Leave Request ${status === 'approved' ? 'Approved' : 'Rejected'}`,
        body: `Your leave (${leaveData.fromDate} to ${leaveData.toDate}) was ${status}${reviewNote.trim() ? `: ${reviewNote.trim()}` : '.'}`,
      });
    }

    await writeAuditLog(staff, 'leave.review', `${studentId} leave -> ${status}`, 'leave', leaveId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listClassmatesNames(student: StudentRecord): Promise<string[]> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'department_directory'),
        where('createdBy', '==', student.createdBy),
        where('departmentLower', '==', student.departmentLower),
        limit(100)
      )
    );
    return snap.docs
      .map((d) => String(d.data().name ?? ''))
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'department_directory');
  }
}

export async function loadDepartmentContentForScope(scope: {
  createdBy: string;
  departmentLower: string;
  collegeKey: string;
  studentId?: string;
}): Promise<{
  exams: Array<{ id: string; examType: string; date: string; session: string; code: string; name: string; semester: number; room?: string }>;
  timetable: Array<{ id: string; dayOfWeek: string; periodNumber: number; timeSlot: string; subjectCode: string; subjectName: string; facultyName?: string; room?: string; semester: number }>;
  assignments: Array<{
    id: string;
    subjectCode: string;
    subjectName: string;
    title: string;
    description?: string;
    dueDate: string;
    attachmentName?: string;
    semester: number;
    submission?: { fileName: string; submissionText?: string; status: string; marks?: number; maxMarks?: number; remarks?: string; submittedAt: string };
  }>;
  materials: Array<{
    id: string;
    subjectCode: string;
    subjectName: string;
    title: string;
    category: 'Material' | 'Notes' | 'Question Paper';
    unitLabel?: string;
    fileType: string;
    fileName: string;
    summary?: string;
    semester: number;
  }>;
  announcements: Array<{ id: string; title: string; body: string; publishedBy: string; scope: string; category?: string; targetSection?: string; createdAt: string }>;
  calendar: Array<{ id: string; title: string; eventDate: string; eventType: string; description?: string }>;
  extraInfo: Array<{ id: string; category: string; title: string; content: string }>;
}> {
  const { createdBy, departmentLower, collegeKey, studentId } = scope;
  try {
    const [exSnap, ttSnap, asSnap, matSnap, deptAnnSnap, colAnnSnap, calSnap, extSnap] = await Promise.all([
      getDocs(query(collection(db, 'exams'), where('createdBy', '==', createdBy), where('departmentLower', '==', departmentLower), limit(100))),
      getDocs(query(collection(db, 'timetables'), where('createdBy', '==', createdBy), where('departmentLower', '==', departmentLower), limit(100))),
      getDocs(query(collection(db, 'assignments'), where('createdBy', '==', createdBy), where('departmentLower', '==', departmentLower), limit(100))),
      getDocs(query(collection(db, 'materials'), where('createdBy', '==', createdBy), where('departmentLower', '==', departmentLower), limit(100))),
      getDocs(query(collection(db, 'announcements'), where('createdBy', '==', createdBy), where('departmentLower', '==', departmentLower), limit(50))),
      getDocs(query(collection(db, 'announcements'), where('scope', '==', 'college'), where('collegeKey', '==', collegeKey), limit(50))),
      getDocs(query(collection(db, 'calendar_events'), where('createdBy', '==', createdBy), where('departmentLower', '==', departmentLower), limit(100))),
      getDocs(query(collection(db, 'extra_info'), where('createdBy', '==', createdBy), where('departmentLower', '==', departmentLower), limit(100))),
    ]);

    const annMap = new Map<string, { id: string; title: string; body: string; publishedBy: string; scope: string; category?: string; targetSection?: string; createdAt: string }>();
    for (const d of [...deptAnnSnap.docs, ...colAnnSnap.docs]) {
      annMap.set(d.id, {
        id: d.id,
        title: String(d.data().title),
        body: String(d.data().body),
        publishedBy: String(d.data().publishedBy),
        scope: String(d.data().scope || 'department'),
        category: d.data().category ? String(d.data().category) : 'Academic',
        targetSection: d.data().targetSection ? String(d.data().targetSection) : undefined,
        createdAt: tsToIso(d.data().createdAt),
      });
    }

    const submissionByAssign = new Map<string, { fileName: string; submissionText?: string; status: string; marks?: number; maxMarks?: number; remarks?: string; submittedAt: string }>();
    if (studentId) {
      await Promise.all(
        asSnap.docs.slice(0, 50).map(async (asDoc) => {
          try {
            const subSnap = await getDoc(doc(db, 'assignments', asDoc.id, 'submissions', studentId));
            if (subSnap.exists()) {
              const sd = subSnap.data();
              submissionByAssign.set(asDoc.id, {
                fileName: String(sd.fileName || ''),
                submissionText: sd.submissionText ? String(sd.submissionText) : undefined,
                status: String(sd.status || 'submitted'),
                marks: typeof sd.marks === 'number' ? sd.marks : undefined,
                maxMarks: typeof sd.maxMarks === 'number' ? sd.maxMarks : undefined,
                remarks: sd.remarks ? String(sd.remarks) : undefined,
                submittedAt: tsToIso(sd.submittedAt),
              });
            }
          } catch {
            // Skip missing submission
          }
        })
      );
    }

    return {
      exams: exSnap.docs
        .map((d) => ({
          id: d.id,
          examType: String(d.data().examType),
          date: String(d.data().date),
          session: String(d.data().session),
          code: String(d.data().code),
          name: String(d.data().name),
          semester: Number(d.data().semester),
          room: d.data().room ? String(d.data().room) : undefined,
        }))
        .sort((a, b) => a.date.localeCompare(b.date)),
      timetable: ttSnap.docs
        .map((d) => ({
          id: d.id,
          dayOfWeek: String(d.data().dayOfWeek),
          periodNumber: Number(d.data().periodNumber),
          timeSlot: String(d.data().timeSlot),
          subjectCode: String(d.data().subjectCode),
          subjectName: String(d.data().subjectName),
          facultyName: d.data().facultyName ? String(d.data().facultyName) : undefined,
          room: d.data().room ? String(d.data().room) : undefined,
          semester: Number(d.data().semester),
        }))
        .sort((a, b) => a.dayOfWeek.localeCompare(b.dayOfWeek) || a.periodNumber - b.periodNumber),
      assignments: asSnap.docs
        .map((d) => ({
          id: d.id,
          subjectCode: String(d.data().subjectCode),
          subjectName: String(d.data().subjectName),
          title: String(d.data().title),
          description: d.data().description ? String(d.data().description) : undefined,
          dueDate: String(d.data().dueDate),
          attachmentName: d.data().attachmentName ? String(d.data().attachmentName) : undefined,
          semester: Number(d.data().semester),
          submission: submissionByAssign.get(d.id),
        }))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      materials: matSnap.docs.map((d) => ({
        id: d.id,
        subjectCode: String(d.data().subjectCode),
        subjectName: String(d.data().subjectName),
        title: String(d.data().title),
        category: ((d.data().category as 'Material' | 'Notes' | 'Question Paper') ||
          (d.data().fileType === 'Notes' ? 'Notes' : 'Material')),
        unitLabel: d.data().unitLabel ? String(d.data().unitLabel) : undefined,
        fileType: String(d.data().fileType),
        fileName: String(d.data().fileName),
        summary: d.data().summary ? String(d.data().summary) : undefined,
        semester: Number(d.data().semester),
      })),
      announcements: Array.from(annMap.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      calendar: calSnap.docs
        .map((d) => ({
          id: d.id,
          title: String(d.data().title),
          eventDate: String(d.data().eventDate),
          eventType: String(d.data().eventType),
          description: d.data().description ? String(d.data().description) : undefined,
        }))
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
      extraInfo: extSnap.docs.map((d) => ({
        id: d.id,
        category: String(d.data().category),
        title: String(d.data().title),
        content: String(d.data().content),
      })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'department_content');
  }
}

export async function addExamSchedule(
  staff: AppUserProfile,
  input: { semester: number; examType: 'Internal' | 'Semester'; date: string; code: string; name: string; session: string; room?: string }
): Promise<void> {
  const ref = doc(collection(db, 'exams'));
  try {
    await setDoc(ref, {
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      semester: Number(input.semester) || 1,
      examType: input.examType,
      date: input.date,
      session: input.session.trim(),
      code: input.code.trim().toUpperCase(),
      name: input.name.trim() || input.code.trim().toUpperCase(),
      ...(input.room?.trim() ? { room: input.room.trim() } : {}),
      createdAt: serverTimestamp(),
    });
    await createFirestoreNotification({
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      targetRole: 'student',
      notifType: 'exam',
      title: `Exam Scheduled: ${input.code.trim().toUpperCase()} (${input.examType})`,
      body: `${input.name.trim()} on ${input.date} (${input.session.trim()})${input.room?.trim() ? ` in ${input.room.trim()}` : ''}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `exams/${ref.id}`);
  }
}

export async function upsertTimetableSlot(
  staff: AppUserProfile,
  input: { semester: number; dayOfWeek: string; periodNumber: number; timeSlot: string; subjectCode: string; subjectName: string; room?: string }
): Promise<void> {
  const slotId = toDocId(`${staff.uid.slice(0, 8)}_${input.semester}_${input.dayOfWeek}_P${input.periodNumber}`);
  const ref = doc(db, 'timetables', slotId);
  try {
    const prev = await getDoc(ref);
    const payload = {
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      semester: Number(input.semester) || 1,
      dayOfWeek: input.dayOfWeek.trim(),
      periodNumber: Number(input.periodNumber) || 1,
      timeSlot: input.timeSlot.trim(),
      subjectCode: input.subjectCode.trim().toUpperCase(),
      subjectName: input.subjectName.trim() || input.subjectCode.trim().toUpperCase(),
      facultyName: staff.name,
      ...(input.room?.trim() ? { room: input.room.trim() } : {}),
      createdAt: prev.exists() ? prev.data().createdAt : serverTimestamp(),
    };
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `timetables/${slotId}`);
  }
}

export async function addAssignmentItem(
  staff: AppUserProfile,
  input: { semester: number; subjectCode: string; subjectName: string; title: string; description?: string; dueDate: string; attachmentName?: string }
): Promise<void> {
  const ref = doc(collection(db, 'assignments'));
  try {
    await setDoc(ref, {
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      semester: Number(input.semester) || 1,
      subjectCode: input.subjectCode.trim().toUpperCase(),
      subjectName: input.subjectName.trim() || input.subjectCode.trim().toUpperCase(),
      title: input.title.trim(),
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      dueDate: input.dueDate,
      ...(input.attachmentName?.trim() ? { attachmentName: input.attachmentName.trim() } : {}),
      createdAt: serverTimestamp(),
    });
    await createFirestoreNotification({
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      targetRole: 'student',
      notifType: 'assignment',
      title: `New Assignment: ${input.title.trim()}`,
      body: `${input.subjectCode.trim().toUpperCase()} — Due on ${input.dueDate}.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `assignments/${ref.id}`);
  }
}

export async function submitStudentAssignment(
  student: StudentRecord,
  studentUid: string,
  assignmentId: string,
  input: { fileName: string; submissionText?: string }
): Promise<void> {
  const subRef = doc(db, 'assignments', assignmentId, 'submissions', student.registerNumber);
  const path = `assignments/${assignmentId}/submissions/${student.registerNumber}`;
  try {
    const prev = await getDoc(subRef);
    if (prev.exists()) {
      await updateDoc(subRef, {
        fileName: input.fileName.trim(),
        submissionText: (input.submissionText || '').trim().slice(0, 1000),
        status: 'submitted',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(subRef, {
        assignmentId,
        studentId: student.registerNumber,
        studentUid,
        studentName: student.name,
        registerNumber: student.registerNumber,
        createdBy: student.createdBy,
        fileName: input.fileName.trim(),
        ...(input.submissionText?.trim() ? { submissionText: input.submissionText.trim().slice(0, 1000) } : {}),
        status: 'submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function listAssignmentSubmissionsForStaff(
  assignmentId: string
): Promise<Array<{
  id: string;
  assignmentId: string;
  studentId: string;
  studentUid: string;
  studentName: string;
  registerNumber: string;
  fileName: string;
  submissionText?: string;
  status: string;
  marks?: number;
  maxMarks?: number;
  remarks?: string;
  submittedAt: string;
}>> {
  const path = `assignments/${assignmentId}/submissions`;
  try {
    const snap = await getDocs(query(collection(db, 'assignments', assignmentId, 'submissions'), limit(100)));
    return snap.docs.map((d) => ({
      id: d.id,
      assignmentId: String(d.data().assignmentId ?? assignmentId),
      studentId: String(d.data().studentId ?? d.id),
      studentUid: String(d.data().studentUid ?? ''),
      studentName: String(d.data().studentName ?? ''),
      registerNumber: String(d.data().registerNumber ?? d.id),
      fileName: String(d.data().fileName ?? ''),
      submissionText: d.data().submissionText ? String(d.data().submissionText) : undefined,
      status: String(d.data().status ?? 'submitted'),
      marks: typeof d.data().marks === 'number' ? d.data().marks : undefined,
      maxMarks: typeof d.data().maxMarks === 'number' ? d.data().maxMarks : undefined,
      remarks: d.data().remarks ? String(d.data().remarks) : undefined,
      submittedAt: tsToIso(d.data().submittedAt),
    }));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function evaluateAssignmentSubmission(
  staff: AppUserProfile,
  assignmentId: string,
  studentId: string,
  studentUid: string,
  input: { marks: number; maxMarks: number; remarks: string }
): Promise<void> {
  const path = `assignments/${assignmentId}/submissions/${studentId}`;
  const marks = Math.round(Number(input.marks));
  const maxMarks = Math.round(Number(input.maxMarks));
  if (!Number.isInteger(marks) || !Number.isInteger(maxMarks) || maxMarks <= 0 || marks < 0 || marks > maxMarks) {
    throw new Error('Marks must be between 0 and maximum marks.');
  }
  try {
    await updateDoc(doc(db, 'assignments', assignmentId, 'submissions', studentId), {
      marks,
      maxMarks,
      remarks: input.remarks.trim().slice(0, 400),
      status: 'evaluated',
      updatedAt: serverTimestamp(),
    });
    if (studentUid) {
      await createFirestoreNotification({
        createdBy: staff.uid,
        collegeKey: staff.collegeKey || 'campus',
        departmentLower: staff.departmentLower || 'general',
        recipientUid: studentUid,
        targetRole: 'student',
        notifType: 'assignment_evaluation',
        title: `Assignment Evaluated (${marks}/${maxMarks})`,
        body: input.remarks.trim() ? `Remarks: ${input.remarks.trim()}` : 'Your assignment submission has been graded.',
      });
    }
    await writeAuditLog(staff, 'assignment.evaluate', `${studentId}: ${marks}/${maxMarks}`, 'assignment', assignmentId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function addMaterialItem(
  staff: AppUserProfile,
  input: {
    semester: number;
    subjectCode: string;
    subjectName: string;
    title: string;
    category?: 'Material' | 'Notes' | 'Question Paper';
    unitLabel?: string;
    fileType: 'PDF' | 'Notes' | 'PPT' | 'Link';
    fileName: string;
    summary?: string;
  }
): Promise<void> {
  const ref = doc(collection(db, 'materials'));
  const category = input.category || (input.fileType === 'Notes' ? 'Notes' : 'Material');
  try {
    await setDoc(ref, {
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      semester: Number(input.semester) || 1,
      subjectCode: input.subjectCode.trim().toUpperCase(),
      subjectName: input.subjectName.trim() || input.subjectCode.trim().toUpperCase(),
      title: input.title.trim(),
      category,
      ...(input.unitLabel?.trim() ? { unitLabel: input.unitLabel.trim().slice(0, 40) } : {}),
      fileType: input.fileType,
      fileName: input.fileName.trim(),
      ...(input.summary?.trim() ? { summary: input.summary.trim() } : {}),
      createdAt: serverTimestamp(),
    });
    await createFirestoreNotification({
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      targetRole: 'student',
      notifType: category === 'Question Paper' ? 'question_paper' : 'material',
      title: `${category} Uploaded: ${input.subjectCode.trim().toUpperCase()}`,
      body: `${input.title.trim()} (${input.fileName.trim()}) is now available for download.`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `materials/${ref.id}`);
  }
}

export async function updateMaterialItem(
  staff: AppUserProfile,
  materialId: string,
  input: {
    title: string;
    category?: 'Material' | 'Notes' | 'Question Paper';
    unitLabel?: string;
    fileName: string;
    summary?: string;
  }
): Promise<void> {
  const ref = doc(db, 'materials', materialId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) throw new Error('Material not found.');
    const cur = snap.data();
    await setDoc(ref, {
      createdBy: staff.uid,
      collegeKey: String(cur.collegeKey),
      departmentLower: String(cur.departmentLower),
      semester: Number(cur.semester),
      subjectCode: String(cur.subjectCode),
      subjectName: String(cur.subjectName),
      title: input.title.trim(),
      category: input.category || cur.category || 'Material',
      ...(input.unitLabel?.trim() ? { unitLabel: input.unitLabel.trim().slice(0, 40) } : {}),
      fileType: String(cur.fileType || 'PDF'),
      fileName: input.fileName.trim(),
      ...(input.summary?.trim() ? { summary: input.summary.trim() } : {}),
      createdAt: cur.createdAt,
    });
    await writeAuditLog(staff, 'material.update', `Updated ${input.title.trim()}`, 'material', materialId);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `materials/${materialId}`);
  }
}

export async function deleteMaterialItem(staff: AppUserProfile, materialId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'materials', materialId));
    await writeAuditLog(staff, 'material.delete', `Removed ${materialId}`, 'material', materialId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `materials/${materialId}`);
  }
}

export async function publishAnnouncement(
  actor: AppUserProfile,
  input: { title: string; body: string; scope: 'department' | 'college'; collegeKey?: string; category?: string; targetSection?: string }
): Promise<void> {
  const ref = doc(collection(db, 'announcements'));
  const deptLower = input.scope === 'college' ? 'all' : actor.departmentLower || 'general';
  const collegeKey = input.collegeKey || actor.collegeKey || 'campus';
  try {
    await setDoc(ref, {
      createdBy: actor.uid,
      collegeKey,
      departmentLower: deptLower,
      scope: input.scope,
      category: (input.category || 'Academic').trim().slice(0, 40),
      ...(input.targetSection?.trim() ? { targetSection: input.targetSection.trim().slice(0, 60) } : {}),
      title: input.title.trim(),
      body: input.body.trim(),
      publishedBy: actor.name,
      createdAt: serverTimestamp(),
    });
    await createFirestoreNotification({
      createdBy: actor.uid,
      collegeKey,
      departmentLower: deptLower,
      targetRole: 'student',
      notifType: 'announcement',
      title: `Notice: ${input.title.trim()}`,
      body: input.body.trim(),
    });
    await writeAuditLog(actor, 'announcement.publish', `${input.scope}: ${input.title.trim()}`, 'announcement', ref.id);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `announcements/${ref.id}`);
  }
}

export async function addCalendarEventItem(
  staff: AppUserProfile,
  input: { title: string; eventDate: string; eventType: 'Academic' | 'Exam' | 'Holiday' | 'Event'; description?: string }
): Promise<void> {
  const ref = doc(collection(db, 'calendar_events'));
  try {
    await setDoc(ref, {
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      title: input.title.trim(),
      eventDate: input.eventDate,
      eventType: input.eventType,
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `calendar_events/${ref.id}`);
  }
}

export async function addExtraInfoItem(
  staff: AppUserProfile,
  input: { category: string; title: string; content: string }
): Promise<void> {
  const ref = doc(collection(db, 'extra_info'));
  try {
    await setDoc(ref, {
      createdBy: staff.uid,
      collegeKey: staff.collegeKey || 'campus',
      departmentLower: staff.departmentLower || 'general',
      category: input.category.trim(),
      title: input.title.trim(),
      content: input.content.trim(),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `extra_info/${ref.id}`);
  }
}

export async function loadNotificationsForStudent(student: StudentRecord, studentUid: string): Promise<Array<{ id: string; title: string; body: string; notifType: string; isRead: boolean; createdAt: string }>> {
  try {
    const [personalSnap, deptSnap] = await Promise.all([
      getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', studentUid), limit(50))),
      getDocs(
        query(
          collection(db, 'notifications'),
          where('createdBy', '==', student.createdBy),
          where('departmentLower', '==', student.departmentLower),
          limit(50)
        )
      ),
    ]);
    const map = new Map<string, { id: string; title: string; body: string; notifType: string; isRead: boolean; createdAt: string }>();
    for (const d of [...personalSnap.docs, ...deptSnap.docs]) {
      const data = d.data();
      if (data.targetRole === 'faculty') continue;
      if (data.recipientUid && data.recipientUid !== studentUid) continue;
      map.set(d.id, {
        id: d.id,
        title: String(data.title || ''),
        body: String(data.body || ''),
        notifType: String(data.notifType || 'general'),
        isRead: Boolean(data.isRead),
        createdAt: tsToIso(data.createdAt),
      });
    }
    return Array.from(map.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function loadNotificationsForStaff(staffUid: string): Promise<Array<{ id: string; title: string; body: string; notifType: string; isRead: boolean; createdAt: string }>> {
  try {
    const snap = await getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', staffUid), limit(50)));
    return snap.docs
      .map((d) => ({
        id: d.id,
        title: String(d.data().title || ''),
        body: String(d.data().body || ''),
        notifType: String(d.data().notifType || 'general'),
        isRead: Boolean(d.data().isRead),
        createdAt: tsToIso(d.data().createdAt),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function createSupportIssueFirestore(input: {
  userId: string;
  role: 'student' | 'faculty' | 'staff' | 'admin';
  collegeKey: string;
  category: string;
  subject: string;
  description: string;
}): Promise<void> {
  const ref = doc(collection(db, 'support_issues'));
  try {
    await setDoc(ref, {
      userId: input.userId,
      role: input.role,
      collegeKey: input.collegeKey || 'campus',
      category: input.category.trim().slice(0, 60),
      subject: input.subject.trim().slice(0, 140),
      description: input.description.trim().slice(0, 1000),
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `support_issues/${ref.id}`);
  }
}

export async function listSupportIssuesFirestore(userId: string): Promise<Array<{ id: string; category: string; subject: string; description: string; status: string; createdAt: string }>> {
  try {
    const snap = await getDocs(query(collection(db, 'support_issues'), where('userId', '==', userId), limit(30)));
    return snap.docs
      .map((d) => ({
        id: d.id,
        category: String(d.data().category || ''),
        subject: String(d.data().subject || ''),
        description: String(d.data().description || ''),
        status: String(d.data().status || 'open'),
        createdAt: tsToIso(d.data().createdAt),
      }))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'support_issues');
  }
}

export async function buildStaffTemplateDataset(
  students: StudentRecord[],
  staffList: AppUserProfile[],
  exams: Array<{ examType: string; date: string; session: string; code: string; name: string; semester: number; room?: string }>,
  collegeKey: string
): Promise<TemplateDataset> {
  const attendanceByStudent: TemplateDataset['attendanceByStudent'] = {};
  const feesByStudent: TemplateDataset['feesByStudent'] = {};
  const arrearsByStudent: TemplateDataset['arrearsByStudent'] = {};
  const marksByStudent: TemplateDataset['marksByStudent'] = {};

  await Promise.all(
    students.slice(0, 60).map(async (st) => {
      const rec = await getStudentFullRecord(st.registerNumber, st.collegeKey || collegeKey);
      attendanceByStudent[st.registerNumber] = rec.attendance;
      feesByStudent[st.registerNumber] = {
        academicYear: rec.fees.academicYear,
        total: rec.fees.total,
        paid: rec.fees.paid,
        pending: rec.fees.pending,
        dueDate: rec.fees.dueDate,
      };
      arrearsByStudent[st.registerNumber] = rec.arrears;
      marksByStudent[st.registerNumber] = rec.marks;
    })
  );

  return {
    students,
    attendanceByStudent,
    feesByStudent,
    arrearsByStudent,
    marksByStudent,
    exams,
    staffList,
  };
}

export async function loadAdminDashboardData(): Promise<{
  users: AppUserProfile[];
  students: StudentRecord[];
  announcements: Array<{ id: string; title: string; body: string; publishedBy: string; scope: string; createdAt: string }>;
  exams: Array<{ id: string; examType: string; date: string; session: string; code: string; name: string; semester: number; room?: string }>;
  auditLogs: Array<{ id: string; actorName: string; action: string; detail: string; createdAt: string }>;
}> {
  try {
    const [uSnap, sSnap, aSnap, eSnap, logSnap] = await Promise.all([
      getDocs(query(collection(db, 'users'), limit(100))),
      getDocs(query(collection(db, 'students'), limit(100))),
      getDocs(query(collection(db, 'announcements'), limit(100))),
      getDocs(query(collection(db, 'exams'), limit(100))),
      getDocs(query(collection(db, 'audit_logs'), limit(100))),
    ]);

    return {
      users: uSnap.docs.map((d) => d.data() as AppUserProfile),
      students: sSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StudentRecord, 'id'>) }))
        .sort((a, b) => a.registerNumber.localeCompare(b.registerNumber)),
      announcements: aSnap.docs
        .map((d) => ({
          id: d.id,
          title: String(d.data().title),
          body: String(d.data().body),
          publishedBy: String(d.data().publishedBy),
          scope: String(d.data().scope || 'department'),
          createdAt: tsToIso(d.data().createdAt),
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      exams: eSnap.docs.map((d) => ({
        id: d.id,
        examType: String(d.data().examType),
        date: String(d.data().date),
        session: String(d.data().session),
        code: String(d.data().code),
        name: String(d.data().name),
        semester: Number(d.data().semester),
        room: d.data().room ? String(d.data().room) : undefined,
      })),
      auditLogs: logSnap.docs
        .map((d) => ({
          id: d.id,
          actorName: String(d.data().actorName),
          action: String(d.data().action),
          detail: String(d.data().detail),
          createdAt: tsToIso(d.data().createdAt),
        }))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_dashboard');
  }
}

export async function deleteStudentAdmin(admin: AppUserProfile, studentId: string): Promise<void> {
  const path = `students/${studentId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'students', studentId));
    batch.delete(doc(db, 'department_directory', studentId));
    await batch.commit();
    await writeAuditLog(admin, 'student.delete', `Removed ${studentId}`, 'student', studentId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
