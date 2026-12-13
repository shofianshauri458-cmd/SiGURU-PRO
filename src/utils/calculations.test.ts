import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignHomeroomTeacher,
  buildStudentExportRow,
  buildStudentTemplateRow,
  computeAttendanceStats,
  computeDashboardSummary,
  computeFinalScoreAndPredicate,
  computeGradeStats,
  detectEditConflict,
  formatClassToastLabel,
  formatCombinedNisNisn,
  hasAnyGradeScore,
  mergeMissingTeacherSubjects,
  parseCombinedNisNisn,
  syncSubjectsWithTeachers,
  upsertAttendanceBatch,
  validateClassPayload,
  validateGradingFormula,
  validateStudentImportRows,
  validateStudentPayload,
} from './calculations';
import type { AttendanceRecord, GradeRecord, GradingFormula, SchoolClass, Student, Teacher, WaliKelasAssignment } from '../types';

const baseFormula: GradingFormula = {
  dailyWeight: 40,
  ptsWeight: 30,
  pasWeight: 30,
  kkm: 75,
  dailyMode: 'entered',
  predicateA: 90,
  predicateB: 80,
  predicateC: 70,
};

test('grading formula validation enforces 100% weight sum and predicate order', () => {
  assert.equal(validateGradingFormula(baseFormula).valid, true);
  assert.equal(
    validateGradingFormula({ ...baseFormula, pasWeight: 20 }).valid,
    false
  );
  assert.equal(
    validateGradingFormula({ ...baseFormula, predicateB: 95 }).valid,
    false
  );
});

test('dynamic grading formula computes final score, predicate, and KKM pass status', () => {
  const scores = { nh1: 80, nh2: 90, nh3: null, nh4: null, pts: 84, pas: 88 };
  const result = computeFinalScoreAndPredicate(scores, baseFormula);
  // dailyAvg = 85; weighted = 85*0.4 + 84*0.3 + 88*0.3 = 34 + 25.2 + 26.4 = 85.6
  assert.equal(result.dailyAvg, 85);
  assert.equal(result.finalScore, 85.6);
  assert.equal(result.predicate, 'B');
  assert.equal(result.passed, true);

  // Changing formula dynamically shifts score
  const heavyPas: GradingFormula = { ...baseFormula, dailyWeight: 20, ptsWeight: 20, pasWeight: 60 };
  const shifted = computeFinalScoreAndPredicate(scores, heavyPas);
  // 85*0.2 + 84*0.2 + 88*0.6 = 17 + 16.8 + 52.8 = 86.6
  assert.equal(shifted.finalScore, 86.6);
});

test('attendance batch upsert prevents duplicate records for same student and date', () => {
  const initial = upsertAttendanceBatch([], [
    {
      studentId: 'SIS-1',
      classId: 'CLS-1',
      date: '2026-12-12',
      status: 'H',
      note: '',
      recordedBy: 'Admin',
      academicYear: '2026/2027',
      semester: 'Ganjil',
    },
  ]);
  const updated = upsertAttendanceBatch(initial, [
    {
      studentId: 'SIS-1',
      classId: 'CLS-1',
      date: '2026-12-12',
      status: 'S',
      note: 'Demam',
      recordedBy: 'Admin',
      academicYear: '2026/2027',
      semester: 'Ganjil',
    },
  ]);
  assert.equal(updated.length, 1);
  assert.equal(updated[0].status, 'S');
  assert.equal(updated[0].note, 'Demam');

  const stats = computeAttendanceStats(updated);
  assert.equal(stats.S, 1);
  assert.equal(stats.presentRate, 0);
});

test('student validation allows empty NIS and NISN without failing', () => {
  const res = validateStudentPayload({
    fullName: 'Budi Santoso',
    nis: '',
    nisn: '',
    gender: 'L',
    status: 'Aktif',
  });
  assert.equal(res.valid, true);
  assert.equal(res.errors.length, 0);
});

test('assignHomeroomTeacher ensures only one active homeroom teacher per class period', () => {
  const classes: SchoolClass[] = [
    {
      id: 'CLS-1',
      gradeLevel: 'X',
      major: 'IPA',
      name: 'X IPA 1',
      academicYear: '2026/2027',
      capacity: 36,
      homeroomTeacherId: 'GUR-1',
      version: 1,
      updatedAt: '2026-07-01T00:00:00Z',
    },
  ];
  const history: WaliKelasAssignment[] = [
    {
      id: 'WK-1',
      classId: 'CLS-1',
      teacherId: 'GUR-1',
      academicYear: '2026/2027',
      semester: 'Ganjil',
      isActive: true,
      assignedAt: '2026-07-01T00:00:00Z',
    },
  ];
  const next = assignHomeroomTeacher(classes, history, {
    classId: 'CLS-1',
    teacherId: 'GUR-2',
    academicYear: '2026/2027',
    semester: 'Ganjil',
  });
  const activeForClass = next.history.filter((h) => h.classId === 'CLS-1' && h.isActive);
  assert.equal(activeForClass.length, 1);
  assert.equal(activeForClass[0].teacherId, 'GUR-2');
  assert.equal(next.classes[0].homeroomTeacherId, 'GUR-2');
});

test('student import validation detects duplicates and accepts optional NIS/NISN', () => {
  const classes: SchoolClass[] = [
    {
      id: 'CLS-1',
      gradeLevel: 'X',
      major: 'Merdeka',
      name: 'X-1',
      academicYear: '2026/2027',
      capacity: 36,
      homeroomTeacherId: 'GUR-1',
      version: 1,
      updatedAt: '2026-07-01T00:00:00Z',
    },
  ];
  const existing: Student[] = [
    {
      id: 'SIS-1',
      nis: '1001',
      nisn: '009911',
      fullName: 'Siti Aminah',
      gender: 'P',
      birthPlace: 'Bandung',
      birthDate: '2010-01-01',
      address: 'Jl. Merdeka',
      parentName: 'Ahmad',
      parentPhone: '08123',
      parentEmail: '',
      classId: 'CLS-1',
      entryYear: '2026',
      status: 'Aktif',
      photoUrl: '',
      academicHistory: [],
      version: 1,
      updatedAt: '2026-07-01T00:00:00Z',
    },
  ];

  const report = validateStudentImportRows(
    [
      { 'Nama Siswa': 'Siti Aminah', 'NIS/NISN': '1001', Kelas: 'X-1' },
      { 'NIS/NISN': '', 'Nama Siswa': 'Andi Wijaya', 'Jenis Kelamin': 'L', Kelas: 'X-1' },
      { 'NIS/NISN': '241099 / 0099887766', 'Nama Siswa': 'Dewi Lestari', 'Jenis Kelamin': 'P', Kelas: 'X-1' },
      { 'Nama Siswa': '', Kelas: 'X-1' },
    ],
    existing,
    classes
  );

  assert.equal(report.validRows.length, 2);
  assert.equal(report.validRows[0].fullName, 'Andi Wijaya');
  assert.equal(report.validRows[1].fullName, 'Dewi Lestari');
  assert.equal(report.validRows[1].nis, '241099');
  assert.equal(report.validRows[1].nisn, '0099887766');
  assert.equal(report.duplicateCount, 1);
  assert.equal(report.errors.length, 2);

  const tplKeys = Object.keys(buildStudentTemplateRow('X Merdeka 1'));
  assert.deepEqual(tplKeys.slice(0, 4), ['NIS/NISN', 'Nama Siswa', 'Jenis Kelamin', 'Kelas']);

  const exportKeys = Object.keys(buildStudentExportRow(existing[0], 'X-1'));
  assert.deepEqual(exportKeys.slice(0, 4), ['NIS/NISN', 'Nama Siswa', 'Jenis Kelamin', 'Kelas']);
});

test('formatCombinedNisNisn and parseCombinedNisNisn merge and split cleanly', () => {
  assert.equal(formatCombinedNisNisn('241001', '0081234501'), '241001 / 0081234501');
  assert.equal(formatCombinedNisNisn('241001', ''), '241001');
  assert.equal(formatCombinedNisNisn('', '0081234501'), '0081234501');
  assert.equal(formatCombinedNisNisn('', ''), '');

  assert.deepEqual(parseCombinedNisNisn('241001 / 0081234501'), { nis: '241001', nisn: '0081234501' });
  assert.deepEqual(parseCombinedNisNisn('241001'), { nis: '241001', nisn: '' });
  assert.deepEqual(parseCombinedNisNisn('/ 0081234501'), { nis: '', nisn: '0081234501' });
  assert.deepEqual(parseCombinedNisNisn('  '), { nis: '', nisn: '' });
});

test('grade summary stats and edit conflict detection work accurately', () => {
  const stats = computeGradeStats([
    {
      id: 'G1',
      studentId: 'S1',
      classId: 'C1',
      subject: 'Matematika',
      teacherId: 'T1',
      academicYear: '2026/2027',
      semester: 'Ganjil',
      nh1: 80,
      nh2: 80,
      nh3: null,
      nh4: null,
      pts: 80,
      pas: 80,
      finalScore: 80,
      predicate: 'B',
      passed: true,
      version: 1,
      updatedAt: '2026-12-01T00:00:00Z',
    },
    {
      id: 'G2',
      studentId: 'S2',
      classId: 'C1',
      subject: 'Matematika',
      teacherId: 'T1',
      academicYear: '2026/2027',
      semester: 'Ganjil',
      nh1: 60,
      nh2: 60,
      nh3: null,
      nh4: null,
      pts: 60,
      pas: 60,
      finalScore: 60,
      predicate: 'D',
      passed: false,
      version: 1,
      updatedAt: '2026-12-01T00:00:00Z',
    },
  ]);

  assert.equal(stats.average, 70);
  assert.equal(stats.highest, 80);
  assert.equal(stats.lowest, 60);
  assert.equal(stats.passRate, 50);

  assert.equal(detectEditConflict(1, '2026-12-01T00:00:00Z', 2, '2026-12-02T00:00:00Z'), true);
  assert.equal(detectEditConflict(2, '2026-12-02T00:00:00Z', 2, '2026-12-02T00:00:00Z'), false);
});

test('class payload validation requires class name and formats toast labels cleanly', () => {
  assert.equal(validateClassPayload({ gradeLevel: 'X', name: '   ' }).valid, false);
  const ok = validateClassPayload({ gradeLevel: 'X', name: '  Kelas X. 1  ' });
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedName, 'Kelas X. 1');

  assert.equal(formatClassToastLabel('Kelas X. 1'), 'Kelas X. 1');
  assert.equal(formatClassToastLabel('kelas X. 1'), 'kelas X. 1');
  assert.equal(formatClassToastLabel('X Merdeka 1'), 'Kelas X Merdeka 1');
});

test('computeDashboardSummary clears all chart and recap stats immediately when students or grades are empty', () => {
  const sampleStudent: Student = {
    id: 'SIS-1',
    nis: '1001',
    nisn: '',
    fullName: 'Raka Pratama',
    gender: 'L',
    birthPlace: '',
    birthDate: '',
    address: '',
    parentName: '',
    parentPhone: '',
    parentEmail: '',
    classId: 'CLS-1',
    entryYear: '2026',
    status: 'Aktif',
    photoUrl: '',
    academicHistory: [],
    version: 1,
    updatedAt: '2026-12-12T00:00:00Z',
  };
  const sampleAttendance: AttendanceRecord[] = [
    {
      id: 'SIS-1_2026-12-12',
      studentId: 'SIS-1',
      classId: 'CLS-1',
      date: '2026-12-12',
      status: 'H',
      note: '',
      recordedBy: 'Admin',
      academicYear: '2026/2027',
      semester: 'Ganjil',
      version: 1,
      updatedAt: '2026-12-12T00:00:00Z',
    },
  ];
  const sampleGrades: GradeRecord[] = [
    {
      id: 'G1',
      studentId: 'SIS-1',
      classId: 'CLS-1',
      subject: 'Matematika',
      teacherId: 'GUR-1',
      academicYear: '2026/2027',
      semester: 'Ganjil',
      nh1: 90,
      nh2: 90,
      nh3: null,
      nh4: null,
      pts: 90,
      pas: 90,
      finalScore: 90,
      predicate: 'A',
      passed: true,
      version: 1,
      updatedAt: '2026-12-12T00:00:00Z',
    },
  ];

  // With populated student & grade data
  const populated = computeDashboardSummary({
    students: [sampleStudent],
    attendance: sampleAttendance,
    grades: sampleGrades,
    today: '2026-12-12',
  });
  assert.equal(populated.activeStudents.length, 1);
  assert.equal(populated.todayStats.presentRate, 100);
  assert.equal(populated.attendanceTrend.length, 1);
  assert.equal(populated.subjectAverages.length, 1);
  assert.equal(populated.gradeStats.average, 90);

  // When all students are empty (even if orphaned attendance/grade records linger)
  const emptyStudents = computeDashboardSummary({
    students: [],
    attendance: sampleAttendance,
    grades: sampleGrades,
    today: '2026-12-12',
  });
  assert.equal(emptyStudents.activeStudents.length, 0);
  assert.equal(emptyStudents.todayStats.total, 0);
  assert.equal(emptyStudents.todayStats.presentRate, 0);
  assert.equal(emptyStudents.overallStats.total, 0);
  assert.equal(emptyStudents.overallStats.presentRate, 0);
  assert.deepEqual(emptyStudents.attendanceTrend, []);
  assert.equal(emptyStudents.gradeStats.average, 0);
  assert.equal(emptyStudents.gradeStats.passRate, 0);
  assert.deepEqual(emptyStudents.subjectAverages, []);

  // When grades are cleared or contain only null components
  const blankGrade: GradeRecord = {
    ...sampleGrades[0],
    nh1: null,
    nh2: null,
    nh3: null,
    nh4: null,
    pts: null,
    pas: null,
    finalScore: 0,
  };
  assert.equal(hasAnyGradeScore(blankGrade), false);
  const emptyGrades = computeDashboardSummary({
    students: [sampleStudent],
    attendance: sampleAttendance,
    grades: [blankGrade],
    today: '2026-12-12',
  });
  assert.equal(emptyGrades.gradeStats.count, 0);
  assert.equal(emptyGrades.gradeStats.average, 0);
  assert.deepEqual(emptyGrades.subjectAverages, []);
});

test('syncSubjectsWithTeachers clears stale initial subjects when all teachers are deleted and follows new teachers', () => {
  const mkTeacher = (id: string, subject: string): Pick<Teacher, 'id' | 'subject'> => ({ id, subject });
  const initialSubjects = ['Matematika', 'Bahasa Indonesia', 'Fisika', 'Kimia', 'Biologi'];
  const initialTeachers = [
    mkTeacher('G1', 'Matematika'),
    mkTeacher('G2', 'Bahasa Indonesia'),
    mkTeacher('G3', 'Fisika'),
  ];

  // 1. Delete all teachers -> subjects become completely empty (no stale initial subjects)
  const afterClear = syncSubjectsWithTeachers({
    currentSubjects: initialSubjects,
    prevTeachers: initialTeachers,
    nextTeachers: [],
  });
  assert.deepEqual(afterClear, []);

  // 2. Add new teacher roster -> subjects reflect ONLY the new teachers
  const newTeacher1 = [mkTeacher('G10', 'PJOK')];
  const afterAdd1 = syncSubjectsWithTeachers({
    currentSubjects: initialSubjects, // even if stale array was still present
    prevTeachers: [],
    nextTeachers: newTeacher1,
  });
  assert.deepEqual(afterAdd1, ['PJOK']);

  // 3. Add a second teacher -> appended cleanly without duplicates
  const newTeachers2 = [mkTeacher('G10', 'PJOK'), mkTeacher('G11', 'Seni Budaya'), mkTeacher('G12', 'pjok')];
  const afterAdd2 = syncSubjectsWithTeachers({
    currentSubjects: afterAdd1,
    prevTeachers: newTeacher1,
    nextTeachers: newTeachers2,
  });
  assert.deepEqual(afterAdd2, ['PJOK', 'Seni Budaya']);

  // 4. Edit teacher's subject -> replaces orphaned subject with updated one
  const editedTeachers = [mkTeacher('G10', 'PJOK'), mkTeacher('G11', 'Prakarya')];
  const afterEdit = syncSubjectsWithTeachers({
    currentSubjects: afterAdd2,
    prevTeachers: newTeachers2,
    nextTeachers: editedTeachers,
  });
  assert.deepEqual(afterEdit, ['PJOK', 'Prakarya']);

  // 5. Delete single teacher -> removes their subject if no other teacher teaches it
  const afterDeleteOne = syncSubjectsWithTeachers({
    currentSubjects: afterEdit,
    prevTeachers: editedTeachers,
    nextTeachers: [mkTeacher('G10', 'PJOK')],
  });
  assert.deepEqual(afterDeleteOne, ['PJOK']);

  // 6. Merge missing subjects preserves order and deduplicates case-insensitively
  assert.deepEqual(
    mergeMissingTeacherSubjects(['PJOK'], [mkTeacher('G1', 'pjok'), mkTeacher('G2', 'Bahasa Arab')]),
    ['PJOK', 'Bahasa Arab']
  );
});


