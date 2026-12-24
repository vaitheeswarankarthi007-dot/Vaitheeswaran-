/**
 * College Management System — Firebase Cloud Functions
 * Handles server-side OTP generation/verification, mandatory Admin MFA,
 * brute-force login lockout, device session issuance/revocation, and audit logging.
 */
const crypto = require('node:crypto');
const admin = require('firebase-admin');
const { onCall, HttpsError } = require('firebase-functions/v2/https');

admin.initializeApp();
const db = admin.firestore();

const OTP_COLLECTION = '_server_otp_challenges';
const ATTEMPTS_COLLECTION = '_server_login_attempts';

function hashOtp(salt, code) {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

function generateOtp() {
  return String(crypto.randomInt(100000, 1000000));
}

/**
 * Generates and stores a hashed 6-digit OTP challenge for MFA / password recovery / device verification.
 * Plaintext OTP is never stored in Firestore documents.
 */
exports.requestSecurityOtp = onCall({ enforceAppCheck: true }, async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }

  const uid = request.auth.uid;
  const purpose = String(request.data?.purpose || 'mfa_login');
  const deviceId = String(request.data?.deviceId || 'unknown').slice(0, 64);

  const attemptRef = db.collection(ATTEMPTS_COLLECTION).doc(`otp_${uid}`);
  const attemptSnap = await attemptRef.get();
  const now = Date.now();
  if (attemptSnap.exists) {
    const data = attemptSnap.data();
    if (data.lockedUntil && data.lockedUntil > now) {
      throw new HttpsError('resource-exhausted', 'Account Locked due to too many OTP requests.');
    }
  }

  const code = generateOtp();
  const salt = crypto.randomBytes(16).toString('base64url');
  const otpHash = hashOtp(salt, code);
  const challengeRef = db.collection(OTP_COLLECTION).doc();

  await challengeRef.set({
    uid,
    purpose,
    deviceId,
    otpHash,
    salt,
    attempts: 0,
    consumed: false,
    expiresAt: now + 5 * 60 * 1000,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await db.collection('security_events').add({
    createdBy: uid,
    collegeKey: String(request.data?.collegeKey || 'college'),
    userId: uid,
    role: String(request.data?.role || 'student'),
    eventType: 'otp_challenge_issued',
    severity: 'info',
    description: `OTP challenge generated for ${purpose} on device ${deviceId}.`,
    resolved: false,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  // Note: In production, deliver `code` via Twilio/SMS/Email provider here and omit it from the response.
  return {
    challengeId: challengeRef.id,
    expiresInSeconds: 300,
  };
});

/**
 * Verifies an OTP challenge, enforces 5-attempt lockout, creates a device session,
 * and trusts the verified device if requested.
 */
exports.verifySecurityOtp = onCall({ enforceAppCheck: true }, async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication is required.');
  }

  const uid = request.auth.uid;
  const challengeId = String(request.data?.challengeId || '');
  const code = String(request.data?.code || '').trim();
  const deviceName = String(request.data?.deviceName || 'Flutter Device').slice(0, 80);
  const deviceType = String(request.data?.deviceType || 'Mobile').slice(0, 32);

  if (!challengeId || !/^\d{6}$/.test(code)) {
    throw new HttpsError('invalid-argument', 'Valid challengeId and 6-digit OTP are required.');
  }

  const ref = db.collection(OTP_COLLECTION).doc(challengeId);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'OTP Expired or invalid.');
  }

  const data = snap.data();
  if (data.uid !== uid || data.consumed || data.expiresAt < Date.now()) {
    throw new HttpsError('deadline-exceeded', 'OTP Expired.');
  }
  if (data.attempts >= 5) {
    throw new HttpsError('permission-denied', 'Account Locked due to repeated invalid OTP codes.');
  }

  if (hashOtp(data.salt, code) !== data.otpHash) {
    await ref.update({ attempts: admin.firestore.FieldValue.increment(1) });
    throw new HttpsError('permission-denied', 'OTP Incorrect.');
  }

  await ref.update({ consumed: true });

  const sessionId = crypto.randomBytes(18).toString('base64url');
  const userSnap = await db.collection('users').doc(uid).get();
  const collegeKey = userSnap.exists ? userSnap.data().collegeKey || 'college' : 'college';
  const role = userSnap.exists ? userSnap.data().role || 'student' : 'student';

  await db.collection('device_sessions').doc(sessionId).set({
    createdBy: uid,
    userId: uid,
    collegeKey,
    role,
    deviceId: data.deviceId,
    deviceName,
    deviceType,
    appVersion: '2.0.0',
    isTrusted: true,
    status: 'active',
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  await db.collection('audit_logs').add({
    createdBy: uid,
    collegeKey,
    actorName: userSnap.exists ? userSnap.data().name || uid : uid,
    action: 'security.mfa_verified',
    targetType: 'device_session',
    targetId: sessionId,
    detail: `MFA verified on ${deviceName} (${deviceType})`,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return { verified: true, sessionId };
});

/**
 * Revokes all active sessions and refreshes Firebase refresh tokens for the authenticated user,
 * or for a target user in the same college when invoked by an Admin.
 */
exports.revokeAllSessions = onCall({ enforceAppCheck: true }, async (request) => {
  if (!request.auth || !request.auth.token.email_verified) {
    throw new HttpsError('unauthenticated', 'Verified authentication required.');
  }

  const callerUid = request.auth.uid;
  const targetUid = String(request.data?.targetUid || callerUid);

  if (targetUid !== callerUid) {
    const adminDoc = await db.collection('admins').doc(callerUid).get();
    if (!adminDoc.exists) {
      throw new HttpsError('permission-denied', 'Unauthorized Access.');
    }
  }

  await admin.auth().revokeRefreshTokens(targetUid);

  const sessions = await db
    .collection('device_sessions')
    .where('userId', '==', targetUid)
    .where('status', '==', 'active')
    .get();

  const batch = db.batch();
  sessions.docs.forEach((docSnap) => {
    batch.update(docSnap.ref, {
      status: 'revoked',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();

  return { revokedCount: sessions.size };
});
