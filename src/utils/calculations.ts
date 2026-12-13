import type {
  AttendanceCode,
  AttendanceRecord,
  GradeRecord,
  GradingFormula,
  SchoolClass,
  SemesterType,
  Student,
  Teacher,
  UserAccount,
  WaliKelasAssignment,
} from '../types';

export function generateInternalId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 7).toUpperCase();
  const timePart = Date.now().toString(36).toUpperCase();
  return `${prefix}-${timePart}-${randomPart}`;
}

export function validateGradingFormula(formula: GradingFormula): { valid: boolean; error?: string } {
  const totalWeight = formula.dailyWeight + formula.ptsWeight + formula.pasWeight;
  if (Math.abs(totalWeight - 100) > 0.001) {
    return {
      valid: false,
      error: `Total bobot harus 100% (saat ini ${totalWeight}%).`,
    };
  }
  if (formula.dailyWeight < 0 || formula.ptsWeight < 0 || formula.pasWeight < 0) {
    return { valid: false, error: 'Bobot penilaian tidak boleh bernilai negatif.' };
  }
  if (formula.kkm < 0 || formula.kkm > 100) {
    return { valid: false, error: 'KKM harus berada di antara 0 dan 100.' };
  }
  if (!(formula.predicateA > formula.predicateB && formula.predicateB > formula.predicateC && formula.predicateC >= 0)) {
    return { valid: false, error: 'Batas predikat harus berurutan: A > B > C >= 0.' };
  }
  return { valid: true };
}

export function clampScore(value: number | null): number | null {
  if (value === null || Number.isNaN(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

export function validateScoreInput(value: unknown): { valid: boolean; parsed: number | null; error?: string } {
  if (value === '' || value === null || value === undefined) {
    return { valid: true, parsed: null };
  }
  const num = typeof value === 'number' ? value : Number(String(value).replace(',', '.'));
  if (Number.isNaN(num)) {
    return { valid: false, parsed: null, error: 'Nilai harus berupa angka.' };
  }
  if (num < 0 || num > 100) {
    return { valid: false, parsed: null, error: 'Nilai harus berada di rentang 0 sampai 100.' };
  }
  return { valid: true, parsed: Math.round(num * 100) / 100 };
}

export function computeDailyAverage(
  scores: { nh1: number | null; nh2: number | null; nh3: number | null; nh4: number | null },
  mode: 'entered' | 'all4'
): number {
  const list = [scores.nh1, scores.nh2, scores.nh3, scores.nh4];
  if (mode === 'all4') {
    const sum = list.reduce<number>((acc, val) => acc + (val ?? 0), 0);
    return sum / 4;
  }
  const entered = list.filter((v): v is number => v !== null && !Number.isNaN(v));
  if (entered.length === 0) return 0;
  return entered.reduce((acc, v) => acc + v, 0) / entered.length;
}

export function computeFinalScoreAndPredicate(
  scores: {
    nh1: number | null;
    nh2: number | null;
    nh3: number | null;
    nh4: number | null;
    pts: number | null;
    pas: number | null;
  },
  formula: GradingFormula
): { finalScore: number; predicate: 'A' | 'B' | 'C' | 'D'; passed: boolean; dailyAvg: number } {
  const dailyAvg = computeDailyAverage(scores, formula.dailyMode);
  const pts = scores.pts ?? 0;
  const pas = scores.pas ?? 0;

  const weighted =
    (dailyAvg * formula.dailyWeight + pts * formula.ptsWeight + pas * formula.pasWeight) / 100;
  const finalScore = Math.round(weighted * 100) / 100;

  let predicate: 'A' | 'B' | 'C' | 'D' = 'D';
  if (finalScore >= formula.predicateA) predicate = 'A';
  else if (finalScore >= formula.predicateB) predicate = 'B';
  else if (finalScore >= formula.predicateC) predicate = 'C';

  return {
    finalScore,
    predicate,
    passed: finalScore >= formula.kkm,
    dailyAvg: Math.round(dailyAvg * 100) / 100,
  };
}

export function recalculateAllGrades(grades: GradeRecord[], formula: GradingFormula): GradeRecord[] {
  return grades.map((grade) => {
    const computed = computeFinalScoreAndPredicate(grade, formula);
    return {
      ...grade,
      finalScore: computed.finalScore,
      predicate: computed.predicate,
      passed: computed.passed,
    };
  });
}

export interface GradeSummaryStats {
  count: number;
  average: number;
  highest: number;
  lowest: number;
  passedCount: number;
  passRate: number;
}

export function computeGradeStats(records: GradeRecord[]): GradeSummaryStats {
  if (records.length === 0) {
    return { count: 0, average: 0, highest: 0, lowest: 0, passedCount: 0, passRate: 0 };
  }
  let sum = 0;
  let highest = -Infinity;
  let lowest = Infinity;
  let passedCount = 0;

  for (const r of records) {
    sum += r.finalScore;
    if (r.finalScore > highest) highest = r.finalScore;
    if (r.finalScore < lowest) lowest = r.finalScore;
    if (r.passed) passedCount++;
  }

  return {
    count: records.length,
    average: Math.round((sum / records.length) * 100) / 100,
    highest,
    lowest,
    passedCount,
    passRate: Math.round((passedCount / records.length) * 1000) / 10,
  };
}

export function hasAnyGradeScore(
  grade: Pick<GradeRecord, 'nh1' | 'nh2' | 'nh3' | 'nh4' | 'pts' | 'pas'>
): boolean {
  return (
    grade.nh1 !== null ||
    grade.nh2 !== null ||
    grade.nh3 !== null ||
    grade.nh4 !== null ||
    grade.pts !== null ||
    grade.pas !== null
  );
}

export interface AttendanceStats {
  total: number;
  H: number;
  S: number;
  I: number;
  A: number;
  T: number;
  presentRate: number;
}

export function computeAttendanceStats(records: AttendanceRecord[]): AttendanceStats {
  const counts = { H: 0, S: 0, I: 0, A: 0, T: 0 };
  for (const r of records) {
    if (r.status in counts) {
      counts[r.status]++;
    }
  }
  const total = records.length;
  const presentEffective = counts.H + counts.T;
  const presentRate = total === 0 ? 0 : Math.round((presentEffective / total) * 1000) / 10;
  return { total, ...counts, presentRate };
}

export interface DashboardSummary {
  activeStudents: Student[];
  todayStats: AttendanceStats;
  overallStats: AttendanceStats;
  attendanceTrend: Array<{ date: string; rate: number; count: number }>;
  gradeStats: GradeSummaryStats;
  subjectAverages: Array<{ subject: string; avg: number; passRate: number }>;
}

export function computeDashboardSummary(params: {
  students: Student[];
  attendance: AttendanceRecord[];
  grades: GradeRecord[];
  today?: string;
}): DashboardSummary {
  const today = params.today ?? new Date().toISOString().slice(0, 10);
  const activeStudents = params.students.filter((s) => s.status === 'Aktif');
  const hasStudents = params.students.length > 0;
  const studentIdSet = new Set(params.students.map((s) => s.id));

  const validAttendance = hasStudents
    ? params.attendance.filter((a) => studentIdSet.has(a.studentId))
    : [];
  const validGrades = hasStudents
    ? params.grades.filter((g) => studentIdSet.has(g.studentId) && hasAnyGradeScore(g))
    : [];

  const todayAttendance = validAttendance.filter((a) => a.date === today);
  const todayStats = computeAttendanceStats(todayAttendance);
  const overallStats = computeAttendanceStats(validAttendance);
  const gradeStats = computeGradeStats(validGrades);

  const uniqueDates = Array.from(new Set(validAttendance.map((a) => a.date))).sort().slice(-5);
  const attendanceTrend = uniqueDates.map((d) => {
    const dayRecords = validAttendance.filter((a) => a.date === d);
    const stats = computeAttendanceStats(dayRecords);
    return { date: d.slice(5), rate: stats.presentRate, count: dayRecords.length };
  });

  const subjectsWithGrades = Array.from(new Set(validGrades.map((g) => g.subject)));
  const subjectAverages = subjectsWithGrades.map((subj) => {
    const sGrades = validGrades.filter((g) => g.subject === subj);
    const sStats = computeGradeStats(sGrades);
    return { subject: subj, avg: sStats.average, passRate: sStats.passRate };
  });

  return {
    activeStudents,
    todayStats,
    overallStats,
    attendanceTrend,
    gradeStats,
    subjectAverages,
  };
}

export function buildAttendanceId(studentId: string, date: string): string {
  return `${studentId}_${date}`;
}

export function upsertAttendanceBatch(
  existing: AttendanceRecord[],
  incoming: Array<{
    studentId: string;
    classId: string;
    date: string;
    status: AttendanceCode;
    note: string;
    recordedBy: string;
    academicYear: string;
    semester: SemesterType;
  }>
): AttendanceRecord[] {
  const map = new Map<string, AttendanceRecord>();
  for (const rec of existing) {
    const key = buildAttendanceId(rec.studentId, rec.date);
    map.set(key, rec);
  }
  const now = new Date().toISOString();
  for (const item of incoming) {
    const id = buildAttendanceId(item.studentId, item.date);
    const prev = map.get(id);
    map.set(id, {
      id,
      studentId: item.studentId,
      classId: item.classId,
      date: item.date,
      status: item.status,
      note: item.note.trim(),
      recordedBy: item.recordedBy,
      academicYear: item.academicYear,
      semester: item.semester,
      version: (prev?.version ?? 0) + 1,
      updatedAt: now,
    });
  }
  return Array.from(map.values());
}

export function formatCombinedNisNisn(nis?: string, nisn?: string): string {
  const cleanNis = (nis ?? '').trim();
  const cleanNisn = (nisn ?? '').trim();
  if (cleanNis && cleanNisn) return `${cleanNis} / ${cleanNisn}`;
  return cleanNis || cleanNisn || '';
}

export function parseCombinedNisNisn(value: string): { nis: string; nisn: string } {
  const trimmed = value.trim();
  if (!trimmed) return { nis: '', nisn: '' };
  if (trimmed.includes('/')) {
    const slashIdx = trimmed.indexOf('/');
    const rawNis = trimmed.slice(0, slashIdx).trim();
    const rawNisn = trimmed.slice(slashIdx + 1).trim();
    return {
      nis: rawNis === '-' ? '' : rawNis,
      nisn: rawNisn === '-' ? '' : rawNisn,
    };
  }
  return { nis: trimmed === '-' ? '' : trimmed, nisn: '' };
}

export function validateStudentPayload(input: {
  fullName: string;
  nis?: string;
  nisn?: string;
  gender: string;
  status: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.fullName || input.fullName.trim().length < 2) {
    errors.push('Nama lengkap siswa wajib diisi minimal 2 karakter.');
  }
  if (input.gender !== 'L' && input.gender !== 'P') {
    errors.push('Jenis kelamin harus L atau P.');
  }
  if (!['Aktif', 'Pindah', 'Lulus', 'Nonaktif'].includes(input.status)) {
    errors.push('Status siswa tidak valid.');
  }
  // NIS and NISN are strictly optional and MUST NOT cause validation failure when empty.
  return { valid: errors.length === 0, errors };
}

export function assignHomeroomTeacher(
  classes: SchoolClass[],
  history: WaliKelasAssignment[],
  params: {
    classId: string;
    teacherId: string;
    academicYear: string;
    semester: SemesterType;
  }
): { classes: SchoolClass[]; history: WaliKelasAssignment[] } {
  const now = new Date().toISOString();
  const updatedHistory = history.map((item) => {
    if (
      item.classId === params.classId &&
      item.academicYear === params.academicYear &&
      item.semester === params.semester &&
      item.isActive
    ) {
      return { ...item, isActive: false, endedAt: now };
    }
    return item;
  });

  const newEntry: WaliKelasAssignment = {
    id: generateInternalId('WK'),
    classId: params.classId,
    teacherId: params.teacherId,
    academicYear: params.academicYear,
    semester: params.semester,
    isActive: true,
    assignedAt: now,
  };

  const updatedClasses = classes.map((cls) =>
    cls.id === params.classId
      ? { ...cls, homeroomTeacherId: params.teacherId, version: cls.version + 1, updatedAt: now }
      : cls
  );

  return {
    classes: updatedClasses,
    history: [newEntry, ...updatedHistory],
  };
}

export function buildStudentTemplateRow(defaultClassName = 'X Merdeka 1'): Record<string, string | number> {
  return {
    'NIS/NISN': '',
    'Nama Siswa': 'Contoh Siswa Baru',
    'Jenis Kelamin': 'L',
    Kelas: defaultClassName,
    'Nama Orang Tua': 'Bapak Budi',
    'No HP Orang Tua': '08123456789',
    'Tahun Masuk': '2026',
    Status: 'Aktif',
  };
}

export function buildStudentExportRow(
  student: Student,
  className: string
): Record<string, string | number> {
  return {
    'NIS/NISN': formatCombinedNisNisn(student.nis, student.nisn),
    'Nama Siswa': student.fullName,
    'Jenis Kelamin': student.gender,
    Kelas: className,
    'Nama Orang Tua': student.parentName,
    'No HP Orang Tua': student.parentPhone,
    'Tahun Masuk': student.entryYear,
    Status: student.status,
    'ID Internal': student.id,
  };
}

export interface StudentImportValidationResult {
  validRows: Student[];
  errors: Array<{ rowNumber: number; name: string; reason: string }>;
  duplicateCount: number;
}

export function validateStudentImportRows(
  rows: Array<Record<string, unknown>>,
  existingStudents: Student[],
  classes: SchoolClass[]
): StudentImportValidationResult {
  const existingNis = new Set(
    existingStudents.map((s) => s.nis.trim()).filter((v) => v.length > 0)
  );
  const existingNisn = new Set(
    existingStudents.map((s) => s.nisn.trim()).filter((v) => v.length > 0)
  );
  const existingNameClass = new Set(
    existingStudents.map((s) => `${s.fullName.trim().toLowerCase()}__${s.classId}`)
  );

  const classByName = new Map(classes.map((c) => [c.name.trim().toLowerCase(), c.id]));
  const seenInFile = new Set<string>();

  const validRows: Student[] = [];
  const errors: Array<{ rowNumber: number; name: string; reason: string }> = [];
  let duplicateCount = 0;

  rows.forEach((row, index) => {
    const rowNum = index + 2;
    const fullName = String(
      row['Nama Siswa'] ??
        row['nama siswa'] ??
        row['Nama Lengkap'] ??
        row['fullName'] ??
        row['nama'] ??
        ''
    ).trim();
    const combinedRaw = row['NIS/NISN'] ?? row['NIS / NISN'] ?? row['nis/nisn'] ?? row['nisNisn'];
    const parsedIds =
      combinedRaw !== undefined && combinedRaw !== null && String(combinedRaw).trim() !== ''
        ? parseCombinedNisNisn(String(combinedRaw))
        : {
            nis: String(row['NIS'] ?? row['nis'] ?? '').trim(),
            nisn: String(row['NISN'] ?? row['nisn'] ?? '').trim(),
          };
    const { nis, nisn } = parsedIds;
    const rawGender = String(row['Jenis Kelamin'] ?? row['gender'] ?? 'L').trim().toUpperCase();
    const gender: 'L' | 'P' = rawGender.startsWith('P') ? 'P' : 'L';
    const className = String(row['Kelas'] ?? row['className'] ?? '').trim().toLowerCase();
    const classId = classByName.get(className) ?? classes[0]?.id ?? '';
    const statusRaw = String(row['Status'] ?? row['status'] ?? 'Aktif').trim();
    const status = (['Aktif', 'Pindah', 'Lulus', 'Nonaktif'].includes(statusRaw)
      ? statusRaw
      : 'Aktif') as Student['status'];

    if (!fullName) {
      errors.push({ rowNumber: rowNum, name: '(Kosong)', reason: 'Kolom Nama Lengkap wajib diisi.' });
      return;
    }

    const fileKey = `${fullName.toLowerCase()}__${classId}`;
    if (
      (nis && existingNis.has(nis)) ||
      (nisn && existingNisn.has(nisn)) ||
      existingNameClass.has(fileKey) ||
      seenInFile.has(fileKey)
    ) {
      duplicateCount++;
      errors.push({
        rowNumber: rowNum,
        name: fullName,
        reason: 'Data ganda terdeteksi (NIS/NISN atau Nama+Kelas sudah ada).',
      });
      return;
    }

    seenInFile.add(fileKey);
    if (nis) existingNis.add(nis);
    if (nisn) existingNisn.add(nisn);

    const now = new Date().toISOString();
    validRows.push({
      id: generateInternalId('SIS'),
      nis,
      nisn,
      fullName,
      gender,
      birthPlace: String(row['Tempat Lahir'] ?? row['birthPlace'] ?? '').trim(),
      birthDate: String(row['Tanggal Lahir'] ?? row['birthDate'] ?? '').trim(),
      address: String(row['Alamat'] ?? row['address'] ?? '').trim(),
      parentName: String(row['Nama Orang Tua'] ?? row['parentName'] ?? '').trim(),
      parentPhone: String(row['No HP Orang Tua'] ?? row['parentPhone'] ?? '').trim(),
      parentEmail: String(row['Email Orang Tua'] ?? row['parentEmail'] ?? '').trim(),
      classId,
      entryYear: String(row['Tahun Masuk'] ?? row['entryYear'] ?? '2026').trim(),
      status,
      photoUrl: '',
      academicHistory: [
        {
          id: generateInternalId('HIS'),
          date: now.slice(0, 10),
          type: 'Masuk',
          description: 'Data diimpor melalui Excel/CSV',
        },
      ],
      version: 1,
      updatedAt: now,
    });
  });

  return { validRows, errors, duplicateCount };
}

export function detectEditConflict(
  localVersion: number,
  localUpdatedAt: string,
  remoteVersion: number,
  remoteUpdatedAt: string
): boolean {
  if (remoteVersion > localVersion) return true;
  if (remoteVersion === localVersion && remoteUpdatedAt !== localUpdatedAt) {
    return new Date(remoteUpdatedAt).getTime() > new Date(localUpdatedAt).getTime();
  }
  return false;
}

export function filterTeachers(
  teachers: Teacher[],
  query: string,
  statusFilter: 'all' | 'active' | 'inactive'
): Teacher[] {
  const q = query.trim().toLowerCase();
  return teachers.filter((t) => {
    if (statusFilter === 'active' && !t.isActive) return false;
    if (statusFilter === 'inactive' && t.isActive) return false;
    if (!q) return true;
    return (
      t.fullName.toLowerCase().includes(q) ||
      t.nip.toLowerCase().includes(q) ||
      t.subject.toLowerCase().includes(q) ||
      t.position.toLowerCase().includes(q)
    );
  });
}

export function validateClassPayload(input: {
  gradeLevel: string;
  name: string;
}): { valid: boolean; normalizedName: string; error?: string } {
  if (!['X', 'XI', 'XII'].includes(input.gradeLevel)) {
    return { valid: false, normalizedName: '', error: 'Tingkat kelas harus X, XI, atau XII.' };
  }
  const normalizedName = input.name.trim();
  if (!normalizedName) {
    return {
      valid: false,
      normalizedName: '',
      error: 'Nama kelas wajib diisi (contoh: Kelas X. 1).',
    };
  }
  return { valid: true, normalizedName };
}

export function formatClassToastLabel(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'Kelas';
  return /^kelas\s+/i.test(trimmed) ? trimmed : `Kelas ${trimmed}`;
}

export function extractUniqueTeacherSubjects(teachers: Pick<Teacher, 'subject'>[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const t of teachers) {
    const clean = t.subject.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

export function syncSubjectsWithTeachers(params: {
  currentSubjects: string[];
  prevTeachers: Pick<Teacher, 'subject'>[];
  nextTeachers: Pick<Teacher, 'subject'>[];
}): string[] {
  const { currentSubjects, prevTeachers, nextTeachers } = params;

  // When all teachers are removed, clear stale subjects so new teacher data starts clean.
  if (nextTeachers.length === 0) {
    return [];
  }

  const nextTeacherSubjects = extractUniqueTeacherSubjects(nextTeachers);

  // Starting fresh after an empty teacher roster should reflect only the new teachers' subjects.
  if (prevTeachers.length === 0) {
    return nextTeacherSubjects;
  }

  const nextTeacherKeys = new Set(nextTeacherSubjects.map((s) => s.toLowerCase()));
  const prevTeacherKeys = new Set(extractUniqueTeacherSubjects(prevTeachers).map((s) => s.toLowerCase()));

  const kept: string[] = [];
  const keptKeys = new Set<string>();

  for (const subj of currentSubjects) {
    const clean = subj.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (keptKeys.has(key)) continue;

    const stillTaught = nextTeacherKeys.has(key);
    const removedTeacherSubject = prevTeacherKeys.has(key) && !stillTaught;
    if (!removedTeacherSubject) {
      keptKeys.add(key);
      kept.push(clean);
    }
  }

  for (const subj of nextTeacherSubjects) {
    const key = subj.toLowerCase();
    if (!keptKeys.has(key)) {
      keptKeys.add(key);
      kept.push(subj);
    }
  }

  return kept;
}

export function mergeMissingTeacherSubjects(
  currentSubjects: string[],
  teachers: Pick<Teacher, 'subject'>[]
): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();
  for (const raw of [...currentSubjects, ...extractUniqueTeacherSubjects(teachers)]) {
    const clean = raw.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(clean);
    }
  }
  return merged;
}

export function pruneUserAllowedSubjects(users: UserAccount[], validSubjects: string[]): UserAccount[] {
  const validKeys = new Set(validSubjects.map((s) => s.trim().toLowerCase()));
  return users.map((u) => {
    const filtered = u.permissions.allowedSubjects.filter((s) => validKeys.has(s.trim().toLowerCase()));
    if (filtered.length === u.permissions.allowedSubjects.length) return u;
    return {
      ...u,
      permissions: {
        ...u.permissions,
        allowedSubjects: filtered,
      },
    };
  });
}

