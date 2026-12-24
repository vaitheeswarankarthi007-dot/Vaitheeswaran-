import crypto from 'node:crypto';

export function newSalt(): string {
  return crypto.randomBytes(16).toString('base64url');
}

export function hashPassword(salt: string, password: string): string {
  const derived = crypto.scryptSync(password, salt, 64);
  return derived.toString('hex');
}

export function verifyPassword(salt: string, password: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashPassword(salt, password), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(salt: string, code: string): string {
  return crypto.createHash('sha256').update(`${salt}:${code}`).digest('hex');
}

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : EPHEMERAL_SECRET;
}

export function generateSessionId(): string {
  return crypto.randomBytes(18).toString('base64url');
}

export function hashDeviceFingerprint(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
}

export interface TokenPayload {
  userId: number;
  role: 'student' | 'faculty' | 'admin';
  collegeId: number;
  departmentId: number | null;
  refId: number | null;
  name: string;
  sessionId?: string;
  tokenVersion?: number;
  exp: number;
}

export function signSessionToken(payload: Omit<TokenPayload, 'exp'>, ttlMs = 1000 * 60 * 60 * 12): string {
  const full: TokenPayload = { ...payload, exp: Date.now() + ttlMs };
  const encoded = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}
