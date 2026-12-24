import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTemplateMatrix,
  computeAttendanceStats,
  computeGrade,
  computeSgpaProjection,
  getDefaultSchoolWeekday,
  getScheduleForDay,
  groupTimetableByDay,
  normalizeRegisterNumber,
  toDocId,
  toSlugKey,
  validateImportRows,
  verifyThreeFields,
} from './collegeRules';

test('verifyThreeFields requires exact normalized match on Advisor, Department, and HOD', () => {
  const staffRecord = {
    advisorName: 'Dr. Meena S',
    advisorNameLower: 'dr. meena s',
    department: 'Computer Science',
    departmentLower: 'computer science',
    hodName: 'Dr. Prakash K',
    hodNameLower: 'dr. prakash k',
  };

  const pass = verifyThreeFields(staffRecord, {
    advisorName: '  dr. meena   s ',
    departmentName: 'COMPUTER SCIENCE',
    hodName: 'Dr. Prakash K',
  });
  assert.equal(pass.ok, true);
  assert.deepEqual(pass.mismatchFields, []);

  const wrongAdvisor = verifyThreeFields(staffRecord, {
    advisorName: 'Prof. Wrong',
    departmentName: 'Computer Science',
    hodName: 'Dr. Prakash K',
  });
  assert.equal(wrongAdvisor.ok, false);
  assert.deepEqual(wrongAdvisor.mismatchFields, ['Class Advisor Name']);

  const wrongHodAndDept = verifyThreeFields(staffRecord, {
    advisorName: 'Dr. Meena S',
    departmentName: 'Mechanical',
    hodName: 'Dr. Other',
  });
  assert.equal(wrongHodAndDept.ok, false);
  assert.deepEqual(wrongHodAndDept.mismatchFields, ['Department Name', 'HOD Name']);
});

test('ID and key sanitizers produce Firestore-safe identifiers', () => {
  assert.equal(normalizeRegisterNumber(' 21it 058 '), '21IT058');
  assert.equal(toSlugKey('AKT College of Engineering & Tech!'), 'akt_college_of_engineering_tech');
  assert.equal(toDocId('Internal 1 / CS3501'), 'Internal_1_CS3501');
});

test('computeAttendanceStats applies configurable leave, OD, and half-day weights', () => {
  const rows = [
    { date: '2026-03-01', status: 'P' },
    { date: '2026-03-02', status: 'A' },
    { date: '2026-03-03', status: 'L' },
    { date: '2026-03-04', status: 'OD' },
    { date: '2026-03-05', status: 'HD' },
  ];

  // Default: OD counts (1), Leave does not (0), HD = 0.5 -> (1 + 1 + 0.5) / 5 = 50%
  const def = computeAttendanceStats(rows, { leaveCountsAsPresent: false, odCountsAsPresent: true, halfDayWeight: 0.5 }, '2026-03-05');
  assert.equal(def.total, 5);
  assert.equal(def.pct, 50);
  assert.equal(def.today, 'HD');

  // Strict: Leave off, OD off, HD = 0 -> 1 / 5 = 20%
  const strict = computeAttendanceStats(rows, { leaveCountsAsPresent: false, odCountsAsPresent: false, halfDayWeight: 0 });
  assert.equal(strict.pct, 20);

  // Lenient: Leave on, OD on, HD = 1 -> 4 / 5 = 80%
  const lenient = computeAttendanceStats(rows, { leaveCountsAsPresent: true, odCountsAsPresent: true, halfDayWeight: 1 });
  assert.equal(lenient.pct, 80);
});

test('validateImportRows flags invalid rows, duplicates against existing roster, and in-sheet duplicates', () => {
  const existing = new Set(['21IT001']);
  const preview = validateImportRows(
    [
      { register_number: '21IT002', name: 'Asha R', semester: '5', academic_year: '2025-26', mobile: '9876543210' },
      { register_number: '21IT001', name: 'Existing Student', semester: '5', academic_year: '2025-26', mobile: '9876543211' },
      { register_number: '21IT002', name: 'Batch Dup', semester: '5', academic_year: '2025-26', mobile: '' },
      { register_number: '', name: '', semester: '99', academic_year: '', mobile: '123' },
    ],
    existing
  );

  assert.equal(preview.totalRows, 4);
  assert.equal(preview.validNewCount, 1);
  assert.equal(preview.duplicateCount, 1);
  assert.equal(preview.errorCount, 2);
  assert.equal(preview.rows[0].status, 'new');
  assert.equal(preview.rows[1].status, 'duplicate');
  assert.equal(preview.rows[2].status, 'error');
  assert.equal(preview.rows[3].status, 'error');
});

test('computeGrade and buildTemplateMatrix build filtered report projections', () => {
  assert.equal(computeGrade(46, 50), 'O');
  assert.equal(computeGrade(20, 50), 'RA');

  const matrix = buildTemplateMatrix(
    'students',
    {
      students: [
        { registerNumber: '21IT001', name: 'Kavya', department: 'IT', semester: 5, section: 'A', academicYear: '2025-26' },
        { registerNumber: '21IT002', name: 'Bala', department: 'IT', semester: 3, section: 'A', academicYear: '2025-26' },
      ],
      attendanceByStudent: {},
      feesByStudent: {},
      arrearsByStudent: {},
      marksByStudent: {},
      exams: [],
      staffList: [],
    },
    { semester: 5, selectedFields: ['Register No', 'Name'] }
  );

  assert.deepEqual(matrix.headers, ['Register No', 'Name']);
  assert.deepEqual(matrix.rows, [['21IT001', 'Kavya']]);
});

test('computeSgpaProjection calculates credit-weighted SGPA, projected CGPA, and arrear counts', () => {
  const result = computeSgpaProjection(
    [
      { code: 'CS3501', name: 'Compiler Design', credits: 4, grade: 'O' },
      { code: 'CS3551', name: 'Distributed Computing', credits: 4, grade: 'A+' },
      { code: 'CS3591', name: 'Computer Networks', credits: 3, grade: 'A' },
      { code: 'CS3592', name: 'Cloud Computing', credits: 3, grade: 'RA' },
    ],
    8.5,
    40
  );

  // Total points: 4*10 + 4*9 + 3*8 + 3*0 = 100 across 14 credits -> 7.14
  assert.equal(result.totalCredits, 14);
  assert.equal(result.earnedCredits, 11);
  assert.equal(result.totalPoints, 100);
  assert.equal(result.sgpa, 7.14);
  // Prior: 8.5 * 40 = 340 -> (340 + 100) / 54 = 8.15
  assert.equal(result.projectedCgpa, 8.15);
  assert.equal(result.passCount, 3);
  assert.equal(result.arrearCount, 1);
});

test('groupTimetableByDay and getScheduleForDay sort slots cleanly by period number', () => {
  const slots = [
    { day_of_week: 'Monday', period_number: 3, subject_code: 'CS3591' },
    { day_of_week: 'Monday', period_number: 1, subject_code: 'CS3501' },
    { dayOfWeek: 'Tuesday', periodNumber: 2, subject_code: 'CS3551' },
  ];

  const grouped = groupTimetableByDay(slots);
  assert.equal(grouped.Monday.length, 2);
  assert.equal(grouped.Monday[0].subject_code, 'CS3501');
  assert.equal(grouped.Monday[1].subject_code, 'CS3591');
  assert.equal(getScheduleForDay(slots, 'tuesday').length, 1);
  assert.equal(getDefaultSchoolWeekday(new Date('2026-04-12T10:00:00')), 'Monday'); // Sunday -> Monday
  assert.equal(getDefaultSchoolWeekday(new Date('2026-04-15T10:00:00')), 'Wednesday');
});
