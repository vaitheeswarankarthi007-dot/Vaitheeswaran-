import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDigitalIdPayload,
  generateQrMatrix,
  getChatbyetRolePermissions,
  parseAndVerifyDigitalIdPayload,
  qrMatrixToSvgString,
  sortSmartTimetableSlots,
  validateHostelProfileInput,
} from './chatbyetLogic';

test('generateQrMatrix produces deterministic 33x33 matrix with valid finder patterns and SVG output', () => {
  const token = buildDigitalIdPayload('SB01', '21CS001', '2025-26').qrText;
  const m1 = generateQrMatrix(token);
  const m2 = generateQrMatrix(token);

  assert.equal(m1.length, 33);
  assert.equal(m1[0].length, 33);
  assert.deepEqual(m1, m2);

  // Top-left 7x7 finder outer border must be dark, center 3x3 dark, and ring at offset 1 light
  assert.equal(m1[0][0], true);
  assert.equal(m1[0][6], true);
  assert.equal(m1[6][0], true);
  assert.equal(m1[1][1], false);
  assert.equal(m1[3][3], true);

  // Top-right and bottom-left finders also present
  assert.equal(m1[0][32], true);
  assert.equal(m1[32][0], true);

  const svg = qrMatrixToSvgString(m1, 200);
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<rect x='));
});

test('Digital ID payload verification detects valid tokens, campus mismatch, and tampering', () => {
  const payload = buildDigitalIdPayload('SB01', '21CS001', '2025-26');
  const ok = parseAndVerifyDigitalIdPayload(payload.qrText, 'SB01');
  assert.equal(ok.valid, true);
  assert.equal(ok.registerNumber, '21CS001');

  const wrongCampus = parseAndVerifyDigitalIdPayload(payload.qrText, 'OTHER99');
  assert.equal(wrongCampus.valid, false);

  const tampered = parseAndVerifyDigitalIdPayload(payload.qrText.replace('21CS001', '21CS999'), 'SB01');
  assert.equal(tampered.valid, false);
});

test('validateHostelProfileInput enforces Hostel vs Day Scholar specific requirements', () => {
  const missingHostel = validateHostelProfileInput({
    category: 'Hostel',
    hostelName: 'Kaveri Hostel',
    blockName: '',
    roomNumber: '',
  });
  assert.equal(missingHostel.ok, false);
  assert.equal(missingHostel.errors.length, 2);

  const validDayScholar = validateHostelProfileInput({
    category: 'Day Scholar',
    busRoute: 'Route 14 · Tambaram',
    boardingPoint: 'Chromepet Gate',
    guardianPhone: '+91 9876543210',
  });
  assert.equal(validDayScholar.ok, true);
  assert.equal(validDayScholar.normalized.guardianPhone, '9876543210');
  assert.equal(validDayScholar.normalized.hostelName, '');
});

test('sortSmartTimetableSlots orders Monday-Saturday chronologically and filters student vs faculty views', () => {
  const sample = [
    {
      dayOfWeek: 'Saturday',
      periodNumber: 2,
      timeSlot: '10:00 - 10:50',
      subjectCode: 'CS3592',
      subjectName: 'Cloud Lab',
      facultyName: 'Dr. S. Karthikeyan',
      roomName: 'Cloud Lab 2',
      roomType: 'Laboratory' as const,
      semester: 5,
      sectionName: 'A',
    },
    {
      dayOfWeek: 'Monday',
      periodNumber: 3,
      timeSlot: '11:00 - 11:50',
      subjectCode: 'CS3551',
      subjectName: 'Distributed Computing',
      facultyName: 'Prof. A. Lakshmi',
      roomName: 'LH-204',
      roomType: 'Classroom' as const,
      semester: 5,
      sectionName: 'A',
    },
    {
      dayOfWeek: 'Monday',
      periodNumber: 1,
      timeSlot: '09:00 - 09:50',
      subjectCode: 'CS3501',
      subjectName: 'Compiler Design',
      facultyName: 'Prof. A. Lakshmi',
      roomName: 'LH-201',
      roomType: 'Classroom' as const,
      semester: 5,
      sectionName: 'A',
    },
  ];

  const sortedAll = sortSmartTimetableSlots(sample);
  assert.equal(sortedAll[0].subjectCode, 'CS3501');
  assert.equal(sortedAll[1].subjectCode, 'CS3551');
  assert.equal(sortedAll[2].dayOfWeek, 'Saturday');

  const facultyView = sortSmartTimetableSlots(sample, {
    mode: 'faculty',
    facultyFilter: 'Prof. A. Lakshmi',
  });
  assert.equal(facultyView.length, 2);

  assert.equal(getChatbyetRolePermissions('principal').canApproveLeaves, true);
  assert.equal(getChatbyetRolePermissions('student').canEditTimetable, false);
  assert.equal(getChatbyetRolePermissions('alumni').canManageHostel, false);
});
