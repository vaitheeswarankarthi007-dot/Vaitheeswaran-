export type ChatbyetRole =
  | 'super_admin'
  | 'principal'
  | 'hod'
  | 'staff'
  | 'student'
  | 'alumni';

export interface ChatbyetRoleInfo {
  id: ChatbyetRole;
  label: string;
  scopeSummary: string;
  canManageHostel: boolean;
  canApproveLeaves: boolean;
  canVerifyAndIssueId: boolean;
  canCreateAlumniEvents: boolean;
  canEditTimetable: boolean;
  canPostAnnouncements: boolean;
}

export const CHATBYET_ROLES: ChatbyetRoleInfo[] = [
  {
    id: 'super_admin',
    label: 'Super Admin',
    scopeSummary: 'Full platform control across campuses, roles, and modules',
    canManageHostel: true,
    canApproveLeaves: true,
    canVerifyAndIssueId: true,
    canCreateAlumniEvents: true,
    canEditTimetable: true,
    canPostAnnouncements: true,
  },
  {
    id: 'principal',
    label: 'Principal',
    scopeSummary: 'Institution-wide approvals, timetables, and governance',
    canManageHostel: true,
    canApproveLeaves: true,
    canVerifyAndIssueId: true,
    canCreateAlumniEvents: true,
    canEditTimetable: true,
    canPostAnnouncements: true,
  },
  {
    id: 'hod',
    label: 'HOD',
    scopeSummary: 'Department schedules, hostel leaves, and student verification',
    canManageHostel: true,
    canApproveLeaves: true,
    canVerifyAndIssueId: true,
    canCreateAlumniEvents: true,
    canEditTimetable: true,
    canPostAnnouncements: true,
  },
  {
    id: 'staff',
    label: 'Staff',
    scopeSummary: 'Hostel/day-scholar verification, ID scan, and timetable access',
    canManageHostel: true,
    canApproveLeaves: true,
    canVerifyAndIssueId: true,
    canCreateAlumniEvents: true,
    canEditTimetable: true,
    canPostAnnouncements: true,
  },
  {
    id: 'student',
    label: 'Student',
    scopeSummary: 'Manage category/leaves, Digital ID card, timetable, and alumni updates',
    canManageHostel: false,
    canApproveLeaves: false,
    canVerifyAndIssueId: false,
    canCreateAlumniEvents: false,
    canEditTimetable: false,
    canPostAnnouncements: false,
  },
  {
    id: 'alumni',
    label: 'Alumni',
    scopeSummary: 'Alumni profile, reunion event RSVPs, gallery, and campus directory',
    canManageHostel: false,
    canApproveLeaves: false,
    canVerifyAndIssueId: false,
    canCreateAlumniEvents: false,
    canEditTimetable: false,
    canPostAnnouncements: false,
  },
];

export function getChatbyetRolePermissions(role: ChatbyetRole): ChatbyetRoleInfo {
  return CHATBYET_ROLES.find((r) => r.id === role) ?? CHATBYET_ROLES[4];
}

export type ScholarCategory = 'Hostel' | 'Day Scholar';

export interface HostelProfileInput {
  category: ScholarCategory;
  hostelName?: string;
  blockName?: string;
  roomNumber?: string;
  busRoute?: string;
  boardingPoint?: string;
  guardianPhone?: string;
}

export function validateHostelProfileInput(input: HostelProfileInput): {
  ok: boolean;
  errors: string[];
  normalized: {
    category: ScholarCategory;
    hostelName: string;
    blockName: string;
    roomNumber: string;
    busRoute: string;
    boardingPoint: string;
    guardianPhone: string;
  };
} {
  const errors: string[] = [];
  const category: ScholarCategory = input.category === 'Day Scholar' ? 'Day Scholar' : 'Hostel';
  const hostelName = (input.hostelName ?? '').trim();
  const blockName = (input.blockName ?? '').trim();
  const roomNumber = (input.roomNumber ?? '').trim().toUpperCase();
  const busRoute = (input.busRoute ?? '').trim();
  const boardingPoint = (input.boardingPoint ?? '').trim();
  const guardianPhone = (input.guardianPhone ?? '').replace(/\D/g, '').slice(-10);

  if (category === 'Hostel') {
    if (!hostelName) errors.push('Hostel name is required for Hostel residents.');
    if (!blockName) errors.push('Hostel block is required.');
    if (!roomNumber) errors.push('Room number is required.');
  } else {
    if (!busRoute) errors.push('Bus route is required for Day Scholars.');
    if (!boardingPoint) errors.push('Boarding stop is required for Day Scholars.');
  }

  return {
    ok: errors.length === 0,
    errors,
    normalized: {
      category,
      hostelName: category === 'Hostel' ? hostelName : '',
      blockName: category === 'Hostel' ? blockName : '',
      roomNumber: category === 'Hostel' ? roomNumber : '',
      busRoute: category === 'Day Scholar' ? busRoute : '',
      boardingPoint: category === 'Day Scholar' ? boardingPoint : '',
      guardianPhone,
    },
  };
}

export const CHATBYET_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

export type ChatbyetDay = (typeof CHATBYET_DAYS)[number];

export interface SmartTimetableEntry {
  id?: number;
  dayOfWeek: string;
  periodNumber: number;
  timeSlot: string;
  subjectCode: string;
  subjectName: string;
  facultyName: string;
  roomName: string;
  roomType: 'Classroom' | 'Laboratory';
  semester: number;
  sectionName: string;
}

export function sortSmartTimetableSlots(
  slots: SmartTimetableEntry[],
  options?: {
    day?: string;
    mode?: 'student' | 'faculty';
    facultyFilter?: string;
    sectionFilter?: string;
    search?: string;
  }
): SmartTimetableEntry[] {
  const dayOrder = new Map<string, number>(CHATBYET_DAYS.map((d, idx) => [d.toLowerCase(), idx]));
  const query = (options?.search ?? '').trim().toLowerCase();
  const facultyFilter = (options?.facultyFilter ?? '').trim().toLowerCase();
  const sectionFilter = (options?.sectionFilter ?? '').trim().toLowerCase();
  const dayFilter = (options?.day ?? '').trim().toLowerCase();

  return slots
    .filter((slot) => {
      if (dayFilter && dayFilter !== 'all' && slot.dayOfWeek.toLowerCase() !== dayFilter) {
        return false;
      }
      if (options?.mode === 'faculty' && facultyFilter && facultyFilter !== 'all') {
        if (slot.facultyName.toLowerCase() !== facultyFilter) return false;
      }
      if (options?.mode === 'student' && sectionFilter && sectionFilter !== 'all') {
        if (`${slot.semester}-${slot.sectionName}`.toLowerCase() !== sectionFilter &&
            slot.sectionName.toLowerCase() !== sectionFilter) {
          return false;
        }
      }
      if (query) {
        const hay = `${slot.subjectCode} ${slot.subjectName} ${slot.facultyName} ${slot.roomName} ${slot.roomType} ${slot.dayOfWeek}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      const da = dayOrder.get(a.dayOfWeek.toLowerCase()) ?? 99;
      const db = dayOrder.get(b.dayOfWeek.toLowerCase()) ?? 99;
      if (da !== db) return da - db;
      return a.periodNumber - b.periodNumber;
    });
}

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).toUpperCase().padStart(8, '0');
}

export function buildDigitalIdPayload(
  collegeCode: string,
  registerNumber: string,
  academicYear = '2025-26'
): { token: string; signature: string; qrText: string } {
  const cleanCollege = collegeCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '') || 'SB01';
  const cleanReg = registerNumber.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  const cleanYear = academicYear.trim().replace(/[^0-9-]/g, '') || '2025-26';
  const sig = fnv1aHex(`CHATBYET::${cleanCollege}::${cleanReg}::${cleanYear}`);
  const qrText = `CHATBYET-ID|${cleanCollege}|${cleanReg}|${cleanYear}|${sig}`;
  return { token: qrText, signature: sig, qrText };
}

export function parseAndVerifyDigitalIdPayload(
  qrPayload: string,
  expectedCollegeCode?: string
): {
  valid: boolean;
  collegeCode: string | null;
  registerNumber: string | null;
  academicYear: string | null;
  reason: string;
} {
  const raw = qrPayload.trim();
  const parts = raw.split('|');
  if (parts.length !== 5 || parts[0] !== 'CHATBYET-ID') {
    return {
      valid: false,
      collegeCode: null,
      registerNumber: null,
      academicYear: null,
      reason: 'QR token must follow CHATBYET-ID|<COLLEGE>|<REGNO>|<YEAR>|<SIG> format.',
    };
  }
  const [, collegeCode, registerNumber, academicYear, providedSig] = parts;
  if (!collegeCode || !registerNumber || !academicYear || !providedSig) {
    return {
      valid: false,
      collegeCode: collegeCode || null,
      registerNumber: registerNumber || null,
      academicYear: academicYear || null,
      reason: 'QR payload has missing verification fields.',
    };
  }
  if (expectedCollegeCode && collegeCode !== expectedCollegeCode.trim().toUpperCase()) {
    return {
      valid: false,
      collegeCode,
      registerNumber,
      academicYear,
      reason: `QR belongs to campus ${collegeCode}, not ${expectedCollegeCode}.`,
    };
  }
  const expected = buildDigitalIdPayload(collegeCode, registerNumber, academicYear);
  if (expected.signature !== providedSig.toUpperCase()) {
    return {
      valid: false,
      collegeCode,
      registerNumber,
      academicYear,
      reason: 'Digital signature mismatch. ID token is invalid or tampered.',
    };
  }
  return {
    valid: true,
    collegeCode,
    registerNumber,
    academicYear,
    reason: 'Verified active campus Digital ID.',
  };
}

// ---------------------------------------------------------------------------
// Real Byte-Mode QR Code Matrix Generator (Version 4-L: 33x33 & Version 6-L: 41x41)
// Uses standard GF(256) polynomial 0x11D Reed-Solomon error correction (Level L).
// ---------------------------------------------------------------------------
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(ecLen: number): number[] {
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array<number>(data.length + ecLen).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const factor = res[i];
    if (factor !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], factor);
      }
    }
  }
  return res.slice(data.length);
}

interface QrVersionSpec {
  version: 4 | 6;
  size: number;
  dataBytes: number;
  ecBytesPerBlock: number;
  blocks: number;
  alignmentCenters: number[];
}

const QR_VERSION_4L: QrVersionSpec = {
  version: 4,
  size: 33, // 4*4 + 17
  dataBytes: 80,
  ecBytesPerBlock: 20,
  blocks: 1,
  alignmentCenters: [6, 26],
};

const QR_VERSION_6L: QrVersionSpec = {
  version: 6,
  size: 41, // 6*4 + 17
  dataBytes: 136,
  ecBytesPerBlock: 18,
  blocks: 2,
  alignmentCenters: [6, 34],
};

function encodeBytePayload(bytes: number[], spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  // Mode indicator 0100 (Byte), Char count 8-bit (versions 1..9)
  pushBits(0b0100, 4);
  const maxBytes = spec.dataBytes - 2;
  const payload = bytes.slice(0, maxBytes);
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  // Terminator up to 4 zeros
  const remainingBits = spec.dataBytes * 8 - bits.length;
  for (let i = 0; i < Math.min(4, remainingBits); i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b++) byte = (byte << 1) | bits[i + b];
    codewords.push(byte);
  }
  let padToggle = 0;
  while (codewords.length < spec.dataBytes) {
    codewords.push(padToggle % 2 === 0 ? 0xec : 0x11);
    padToggle++;
  }

  // Split into blocks and interleave (Version 4-L = 1 block of 80; Version 6-L = 2 blocks of 68)
  const blockSize = Math.floor(spec.dataBytes / spec.blocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let b = 0; b < spec.blocks; b++) {
    const chunk = codewords.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(chunk);
    ecBlocks.push(rsComputeEcc(chunk, spec.ecBytesPerBlock));
  }

  const finalCodewords: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCodewords.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < spec.ecBytesPerBlock; i++) {
    for (let b = 0; b < spec.blocks; b++) finalCodewords.push(ecBlocks[b][i]);
  }
  return finalCodewords;
}

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text));
  const spec = bytes.length <= 78 ? QR_VERSION_4L : QR_VERSION_6L;
  const n = spec.size;

  const matrix: number[][] = Array.from({ length: n }, () => Array(n).fill(-1));
  const reserved: boolean[][] = Array.from({ length: n }, () => Array(n).fill(false));

  const setFixed = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < n && c >= 0 && c < n) {
      matrix[r][c] = dark ? 1 : 0;
      reserved[r][c] = true;
    }
  };

  // Finder patterns + separators
  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || r >= n || c < 0 || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        if (!inOuter) {
          setFixed(r, c, false);
        } else {
          const isBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const isCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          setFixed(r, c, isBorder || isCenter);
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Alignment patterns
  for (const rCenter of spec.alignmentCenters) {
    for (const cCenter of spec.alignmentCenters) {
      if (
        (rCenter === 6 && cCenter === 6) ||
        (rCenter === 6 && cCenter > n - 10) ||
        (rCenter > n - 10 && cCenter === 6)
      ) {
        continue;
      }
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
          setFixed(rCenter + dr, cCenter + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // Dark module
  setFixed(4 * spec.version + 9, 8, true);

  // Reserve format info coordinates (will be written after masking)
  const formatCoordsA: Array<[number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const formatCoordsB: Array<[number, number]> = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (const [r, c] of [...formatCoordsA, ...formatCoordsB]) {
    reserved[r][c] = true;
    matrix[r][c] = 0;
  }

  // Build final bitstream
  const codewords = encodeBytePayload(bytes, spec);
  const bitStream: number[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i--) bitStream.push((cw >> i) & 1);
  }

  // Zig-zag module placement with mask 0 ((r + c) % 2 === 0)
  const MASK_PATTERN = 0;
  let bitIdx = 0;
  let up = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let step = 0; step < n; step++) {
      const r = up ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
        const maskBit = (r + c) % 2 === 0 ? 1 : 0;
        matrix[r][c] = bit ^ maskBit;
      }
    }
    up = !up;
  }

  // Compute 15-bit format string for ECC L (01) + Mask 0 (000) -> BCH + XOR 0x5412 = 0x77c4
  const formatData = (0b01 << 3) | MASK_PATTERN;
  let bch = formatData << 10;
  const gen = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((bch >> i) & 1) bch ^= gen << (i - 10);
  }
  const formatBits = ((formatData << 10) | bch) ^ 0x5412;

  for (let i = 0; i < 15; i++) {
    const bit = (formatBits >> (14 - i)) & 1;
    const [rA, cA] = formatCoordsA[i];
    const [rB, cB] = formatCoordsB[i];
    matrix[rA][cA] = bit;
    matrix[rB][cB] = bit;
  }

  return matrix.map((row) => row.map((v) => v === 1));
}

export function qrMatrixToSvgString(matrix: boolean[][], sizePx = 180): string {
  const n = matrix.length;
  const quiet = 2;
  const dim = n + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1" />`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges"><rect width="${dim}" height="${dim}" fill="#ffffff"/><g fill="#0f172a">${rects.join('')}</g></svg>`;
}
