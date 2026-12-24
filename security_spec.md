# Smart Byte — Firestore & Storage Security Specification

## 1. Data Invariants
1. **Zero Pre-Seeded Authority**: No college, department, HOD, advisor, or student exists until authenticated Staff/Admin creates verified records.
2. **Staff Ownership & Tenant Isolation**: Every student record (`students/{studentId}`) and every academic resource (`exams`, `examinations`, `timetables`, `assignments`, `materials`, `announcements`, `calendar_events`, `extra_info`, `department_directory`, `courses`, `subjects`, `departments`) is stamped with immutable `createdBy == request.auth.uid` and `collegeKey` / `departmentLower`. Staff A can never read or modify Staff B's students or academic collections.
3. **3-Field Student Gate**: An unlinked `students/{studentId}` document cannot be read (`get` or `list`) by any student. Linking requires an atomic `writeBatch` that writes `users/{uid}` (`role: 'student'`, `studentId`) AND updates `students/{studentId}` (`accountLinked: true`, `linkedUid: request.auth.uid`) while proving `verifyAdvisorLower == existing().advisorNameLower`, `verifyDepartmentLower == existing().departmentLower`, and `verifyHodLower == existing().hodNameLower`.
4. **Student Strict Self-Access & Read-Only Academics**: Once linked, a Student can read only their own `students/{studentId}` and its subcollections (`attendance`, `fees`, `payments`, `arrears`, `marks`, `certificates`, `leaves`), can read only `department_directory` (names only), can only `create` `leaves` with `status == 'pending'`, and can never modify attendance, fees, arrears, marks, or certificates.
5. **Security & Session Isolation**: `device_sessions/{sessionId}` never stores raw bearer tokens, passwords, or OTP secrets; users can read and revoke (`status: 'revoked'`) only their own sessions unless `isAdmin()`. `security_events/{eventId}` are read-only for regular users (own events only) and admin-resolvable. OTP verification codes and attempt counters reside strictly in backend/Cloud Functions and are never exposed in public Firestore collections.
6. **Immutable Audit Trail**: `audit_logs` permits `create` only by verified Staff/Admin with `createdBy == request.auth.uid` and `createdAt == request.time`; `update` and `delete` are permanently denied (`if false`).
7. **Verified Accounts & Temporal Integrity**: All writes require `request.auth != null && request.auth.token.email_verified == true`. Creation timestamps must equal `request.time`; update timestamps must equal `request.time`.

---

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Unverified Email Token Write**: Authenticated user with `email_verified: false` attempts `POST /users/{uid}` -> **MUST DENY**.
2. **Admin Privilege Escalation on Registration**: User attempts `setDoc(doc(db, 'users', uid), { role: 'admin', ... })` -> **MUST DENY**.
3. **Shadow Ghost Field Injection**: Staff sends `{ ..., isVerified: true, ghostField: 1 }` on `students/{regNo}` -> **MUST DENY** (`keys().hasOnly(...)`).
4. **Register Number Alone / Wrong Advisor Lookup**: Student calls `getDoc(doc(db, 'students', '21CS001'))` before linking -> **MUST DENY**.
5. **3-Field Verification Bypass (Wrong HOD / Advisor / Department)**: Student attempts linking `students/21CS001` with `verifyHodLower: 'wrong hod'` -> **MUST DENY**.
6. **Student Account Hijack (Double Link)**: Student B attempts to link `students/21CS001` when `accountLinked == true` -> **MUST DENY**.
7. **Cross-Student Subcollection Read**: Student A (`21CS001`) attempts `getDocs(collection(db, 'students/21CS002/marks'))` -> **MUST DENY**.
8. **Student Fee/Mark Tampering**: Student A attempts `setDoc(doc(db, 'students/21CS001/fees/summary'), { total: 0, paid: 85000 })` -> **MUST DENY**.
9. **Leave Approval Self-Grant**: Student A creates or updates `students/21CS001/leaves/lv1` with `status: 'approved'` -> **MUST DENY**.
10. **Cross-Staff Student Hijack**: Staff B attempts `updateDoc(doc(db, 'students/21CS001'), { createdBy: staffB.uid })` -> **MUST DENY** (`createdBy` immutable + caller != `existing().createdBy`).
11. **Session / Security Event Tampering**: Non-admin user attempts `updateDoc(doc(db, 'security_events/ev1'), { resolved: true })` or reads another user's `device_sessions/{sessionId}` -> **MUST DENY**.
12. **Blanket Collection Scraping**: Signed-in user runs `getDocs(collection(db, 'students'))` without `where('createdBy', '==', uid)` -> **MUST DENY**.
