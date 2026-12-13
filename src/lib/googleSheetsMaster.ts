import type { AppDatabase, MasterSheetBinding } from '../types';

export const MASTER_SPREADSHEET_NAME = 'GURU ADMIN PRO - MASTER DATA';
export const MASTER_BINDING_STORAGE_KEY = 'guru_admin_pro_master_sheet_v1';
export const SNAPSHOT_CHUNK_SIZE = 40000;
const MAX_ATTACHMENT_SNAPSHOT_BYTES = 120000;

export const MASTER_TABS = {
  SUMMARY: 'RingkasanMaster',
  SCHOOL: 'IdentitasSekolah',
  TEACHERS: 'DataGuru',
  CLASSES: 'DataKelas',
  HOMEROOM: 'WaliKelas',
  STUDENTS: 'DataSiswa',
  ATTENDANCE: 'AbsensiSiswa',
  GRADES: 'NilaiSiswa',
  DOCS: 'PerangkatAjar',
  USERS: 'Pengguna',
  SNAPSHOT: 'MasterSnapshot',
} as const;

export const ALL_MASTER_TAB_NAMES: string[] = Object.values(MASTER_TABS);

export class WorkspaceApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
  }
}

export function extractSpreadsheetId(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  const urlMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]{10,120})/);
  if (urlMatch?.[1]) {
    return urlMatch[1];
  }

  if (/^[a-zA-Z0-9-_]{10,120}$/.test(trimmed)) {
    return trimmed;
  }

  return null;
}

export function buildSafeSpreadsheetUrl(spreadsheetId: string): string {
  return `https://docs.google.com/spreadsheets/d/${encodeURIComponent(spreadsheetId)}/edit`;
}

export function isSafeSpreadsheetUrl(url: string): boolean {
  return url.startsWith('https://docs.google.com/spreadsheets/d/');
}

export function detectDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Perangkat';
  const ua = navigator.userAgent || '';
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) {
    return 'HP / Mobile';
  }
  return 'Laptop / Desktop';
}

export function loadStoredMasterBinding(): MasterSheetBinding | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(MASTER_BINDING_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MasterSheetBinding;
    if (!parsed?.spreadsheetId || !extractSpreadsheetId(parsed.spreadsheetId)) {
      return null;
    }
    return {
      ...parsed,
      spreadsheetUrl: isSafeSpreadsheetUrl(parsed.spreadsheetUrl)
        ? parsed.spreadsheetUrl
        : buildSafeSpreadsheetUrl(parsed.spreadsheetId),
    };
  } catch {
    return null;
  }
}

export function saveStoredMasterBinding(binding: MasterSheetBinding | null): void {
  if (typeof window === 'undefined') return;
  if (!binding) {
    localStorage.removeItem(MASTER_BINDING_STORAGE_KEY);
    return;
  }
  localStorage.setItem(MASTER_BINDING_STORAGE_KEY, JSON.stringify(binding));
}

export function chunkString(input: string, chunkSize = SNAPSHOT_CHUNK_SIZE): string[] {
  if (!input) return [''];
  const chunks: string[] = [];
  for (let i = 0; i < input.length; i += chunkSize) {
    chunks.push(input.slice(i, i + chunkSize));
  }
  return chunks;
}

export function serializeDatabaseForSnapshot(db: AppDatabase): string {
  const sanitizedDocs = db.lessonDocuments.map((doc) => {
    const tooLarge = (doc.base64Data?.length ?? 0) > MAX_ATTACHMENT_SNAPSHOT_BYTES;
    return tooLarge
      ? {
          ...doc,
          base64Data: undefined,
          htmlPreview: doc.htmlPreview && doc.htmlPreview.length > 25000 ? doc.htmlPreview.slice(0, 25000) : doc.htmlPreview,
        }
      : doc;
  });

  const compactDb: AppDatabase = {
    ...db,
    lessonDocuments: sanitizedDocs,
    activityLogs: db.activityLogs.slice(0, 100),
    notifications: db.notifications.slice(0, 50),
  };

  return JSON.stringify(compactDb);
}

export interface SheetValueRange {
  range: string;
  values: (string | number | boolean)[][];
}

export function buildMasterSheetValues(
  db: AppDatabase,
  deviceLabel: string,
  syncedAt = new Date().toISOString()
): SheetValueRange[] {
  const teacherMap = new Map(db.teachers.map((t) => [t.id, t]));
  const classMap = new Map(db.classes.map((c) => [c.id, c]));
  const studentMap = new Map(db.students.map((s) => [s.id, s]));

  const summaryValues: (string | number | boolean)[][] = [
    ['GURU ADMIN PRO — MASTER DATA TERPADU', ''],
    ['Nama Sekolah', db.school.name],
    ['NPSN', db.school.npsn],
    ['Tahun Pelajaran', db.school.activeYear],
    ['Semester Aktif', db.school.activeSemester],
    ['Terakhir Sinkron', syncedAt],
    ['Perangkat Pengirim', deviceLabel],
    ['', ''],
    ['Entitas Master Data', 'Jumlah Record'],
    ['Data Guru', db.teachers.length],
    ['Data Kelas', db.classes.length],
    ['Wali Kelas (Riwayat & Aktif)', db.waliKelasHistory.length],
    ['Data Siswa', db.students.length],
    ['Absensi Siswa', db.attendance.length],
    ['Nilai Siswa', db.grades.length],
    ['Perangkat Ajar', db.lessonDocuments.length],
    ['Pengguna Sistem', db.users.length],
  ];

  const schoolValues: (string | number | boolean)[][] = [
    ['Atribut', 'Nilai'],
    ['id', db.school.id],
    ['name', db.school.name],
    ['npsn', db.school.npsn],
    ['nss', db.school.nss],
    ['level', db.school.level],
    ['status', db.school.status],
    ['address', db.school.address],
    ['village', db.school.village],
    ['district', db.school.district],
    ['city', db.school.city],
    ['province', db.school.province],
    ['postalCode', db.school.postalCode],
    ['email', db.school.email],
    ['phone', db.school.phone],
    ['website', db.school.website],
    ['principalName', db.school.principalName],
    ['principalNip', db.school.principalNip],
    ['activeYear', db.school.activeYear],
    ['activeSemester', db.school.activeSemester],
    ['invitationCode', db.school.invitationCode],
    ['reportFooterCity', db.school.reportFooterCity],
    ['dailyWeight', db.school.gradingFormula.dailyWeight],
    ['ptsWeight', db.school.gradingFormula.ptsWeight],
    ['pasWeight', db.school.gradingFormula.pasWeight],
    ['kkm', db.school.gradingFormula.kkm],
    ['subjects', db.school.subjects.join(' | ')],
    ['updatedAt', db.school.updatedAt],
  ];

  const teachersValues: (string | number | boolean)[][] = [
    ['ID Guru', 'NIP', 'NUPTK', 'Nama Lengkap', 'L/P', 'Mapel', 'Jabatan', 'Status Pegawai', 'Email', 'No HP', 'Status Aktif', 'Diperbarui'],
    ...db.teachers.map((t) => [
      t.id,
      t.nip,
      t.nuptk,
      t.fullName,
      t.gender,
      t.subject,
      t.position,
      t.employmentStatus,
      t.email,
      t.phone,
      t.isActive ? 'Aktif' : 'Nonaktif',
      t.updatedAt,
    ]),
  ];

  const classesValues: (string | number | boolean)[][] = [
    ['ID Kelas', 'Tingkat', 'Jurusan', 'Nama Kelas', 'Tahun Pelajaran', 'Kapasitas', 'ID Wali Kelas', 'Nama Wali Kelas', 'Diperbarui'],
    ...db.classes.map((c) => [
      c.id,
      c.gradeLevel,
      c.major,
      c.name,
      c.academicYear,
      c.capacity,
      c.homeroomTeacherId,
      teacherMap.get(c.homeroomTeacherId)?.fullName ?? '-',
      c.updatedAt,
    ]),
  ];

  const homeroomValues: (string | number | boolean)[][] = [
    ['ID Penetapan', 'ID Kelas', 'Nama Kelas', 'ID Guru', 'Nama Wali Kelas', 'Tahun Pelajaran', 'Semester', 'Status Aktif', 'Tanggal Ditetapkan', 'Tanggal Berakhir'],
    ...db.waliKelasHistory.map((w) => [
      w.id,
      w.classId,
      classMap.get(w.classId)?.name ?? w.classId,
      w.teacherId,
      teacherMap.get(w.teacherId)?.fullName ?? w.teacherId,
      w.academicYear,
      w.semester,
      w.isActive ? 'Aktif' : 'Riwayat',
      w.assignedAt,
      w.endedAt ?? '',
    ]),
  ];

  const studentsValues: (string | number | boolean)[][] = [
    ['ID Siswa', 'NIS', 'NISN', 'Nama Lengkap', 'L/P', 'ID Kelas', 'Nama Kelas', 'Tahun Masuk', 'Status', 'Nama Orang Tua', 'No HP Orang Tua', 'Alamat', 'Diperbarui'],
    ...db.students.map((s) => [
      s.id,
      s.nis,
      s.nisn,
      s.fullName,
      s.gender,
      s.classId,
      classMap.get(s.classId)?.name ?? '-',
      s.entryYear,
      s.status,
      s.parentName,
      s.parentPhone,
      s.address,
      s.updatedAt,
    ]),
  ];

  const attendanceValues: (string | number | boolean)[][] = [
    ['ID Absensi', 'Tanggal', 'ID Siswa', 'Nama Siswa', 'ID Kelas', 'Nama Kelas', 'Status', 'Catatan', 'Tahun Pelajaran', 'Semester', 'Pencatat', 'Diperbarui'],
    ...db.attendance.map((a) => [
      a.id,
      a.date,
      a.studentId,
      studentMap.get(a.studentId)?.fullName ?? a.studentId,
      a.classId,
      classMap.get(a.classId)?.name ?? a.classId,
      a.status,
      a.note,
      a.academicYear,
      a.semester,
      a.recordedBy,
      a.updatedAt,
    ]),
  ];

  const gradesValues: (string | number | boolean)[][] = [
    ['ID Nilai', 'ID Siswa', 'Nama Siswa', 'Kelas', 'Mata Pelajaran', 'Tahun Pelajaran', 'Semester', 'NH1', 'NH2', 'NH3', 'NH4', 'PTS', 'PAS', 'Nilai Akhir', 'Predikat', 'Tuntas', 'Diperbarui'],
    ...db.grades.map((g) => [
      g.id,
      g.studentId,
      studentMap.get(g.studentId)?.fullName ?? g.studentId,
      classMap.get(g.classId)?.name ?? g.classId,
      g.subject,
      g.academicYear,
      g.semester,
      g.nh1 ?? '',
      g.nh2 ?? '',
      g.nh3 ?? '',
      g.nh4 ?? '',
      g.pts ?? '',
      g.pas ?? '',
      g.finalScore,
      g.predicate,
      g.passed ? 'Tuntas' : 'Belum Tuntas',
      g.updatedAt,
    ]),
  ];

  const docsValues: (string | number | boolean)[][] = [
    ['ID Dokumen', 'Judul', 'Kategori', 'Mapel', 'Guru', 'Tahun Pelajaran', 'Semester', 'Nama File', 'Tipe', 'Ukuran KB', 'Ringkasan Konten', 'Diperbarui'],
    ...db.lessonDocuments.map((d) => [
      d.id,
      d.title,
      d.category,
      d.subject,
      d.teacherName,
      d.academicYear,
      d.semester,
      d.fileName,
      d.fileType,
      d.fileSizeKb,
      d.contentText.slice(0, 500),
      d.updatedAt,
    ]),
  ];

  const usersValues: (string | number | boolean)[][] = [
    ['ID User', 'Nama Lengkap', 'Email', 'NIP', 'No HP', 'Username', 'Peran', 'Status', 'Login Terakhir', 'Diperbarui'],
    ...db.users.map((u) => [
      u.id,
      u.fullName,
      u.email,
      u.nip,
      u.phone,
      u.username,
      u.role,
      u.status,
      u.lastLoginAt ?? '',
      u.updatedAt,
    ]),
  ];

  const snapshotJson = serializeDatabaseForSnapshot(db);
  const chunks = chunkString(snapshotJson, SNAPSHOT_CHUNK_SIZE);
  const snapshotValues: (string | number | boolean)[][] = [
    ['CHUNK_INDEX', 'TOTAL_CHUNKS', 'SYNCED_AT', 'DEVICE', 'PAYLOAD_CHUNK'],
    ...chunks.map((chunk, idx) => [idx, chunks.length, syncedAt, deviceLabel, chunk]),
  ];

  return [
    { range: `'${MASTER_TABS.SUMMARY}'!A1`, values: summaryValues },
    { range: `'${MASTER_TABS.SCHOOL}'!A1`, values: schoolValues },
    { range: `'${MASTER_TABS.TEACHERS}'!A1`, values: teachersValues },
    { range: `'${MASTER_TABS.CLASSES}'!A1`, values: classesValues },
    { range: `'${MASTER_TABS.HOMEROOM}'!A1`, values: homeroomValues },
    { range: `'${MASTER_TABS.STUDENTS}'!A1`, values: studentsValues },
    { range: `'${MASTER_TABS.ATTENDANCE}'!A1`, values: attendanceValues },
    { range: `'${MASTER_TABS.GRADES}'!A1`, values: gradesValues },
    { range: `'${MASTER_TABS.DOCS}'!A1`, values: docsValues },
    { range: `'${MASTER_TABS.USERS}'!A1`, values: usersValues },
    { range: `'${MASTER_TABS.SNAPSHOT}'!A1`, values: snapshotValues },
  ];
}

export function parseMasterSnapshotRows(rows: unknown[][]): {
  jsonText: string;
  syncedAt?: string;
  deviceLabel?: string;
} {
  if (!Array.isArray(rows) || rows.length < 2) {
    throw new Error('Tab MasterSnapshot pada spreadsheet masih kosong atau belum pernah disinkronkan dari aplikasi.');
  }

  const dataRows = rows.slice(1).filter((row) => Array.isArray(row) && row.length >= 5);
  if (dataRows.length === 0) {
    throw new Error('Tidak ditemukan data snapshot terstruktur di tab MasterSnapshot.');
  }

  const totalChunks = Number(dataRows[0][1]);
  const syncedAt = typeof dataRows[0][2] === 'string' ? dataRows[0][2] : undefined;
  const deviceLabel = typeof dataRows[0][3] === 'string' ? dataRows[0][3] : undefined;

  if (!Number.isInteger(totalChunks) || totalChunks <= 0) {
    throw new Error('Metadata chunk pada MasterSnapshot tidak valid.');
  }

  const sorted = [...dataRows].sort((a, b) => Number(a[0]) - Number(b[0]));
  if (sorted.length !== totalChunks) {
    throw new Error(`Snapshot tidak lengkap (${sorted.length}/${totalChunks} bagian). Coba kirim ulang dari perangkat sumber.`);
  }

  for (let i = 0; i < sorted.length; i += 1) {
    if (Number(sorted[i][0]) !== i) {
      throw new Error(`Urutan bagian snapshot terputus pada indeks ${i}.`);
    }
  }

  const jsonText = sorted.map((r) => String(r[4] ?? '')).join('');
  const parsed = JSON.parse(jsonText) as Partial<AppDatabase>;
  if (!parsed || !parsed.school || !Array.isArray(parsed.students) || !Array.isArray(parsed.teachers)) {
    throw new Error('Isi snapshot Master Data tidak sesuai struktur database aplikasi.');
  }

  return { jsonText, syncedAt, deviceLabel };
}

async function fetchGoogleJson<T>(url: string, accessToken: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let apiMessage = `Google API Error (${response.status})`;
    try {
      const errorJson = (await response.json()) as { error?: { message?: string } };
      if (errorJson?.error?.message) {
        apiMessage = errorJson.error.message;
      }
    } catch {
      // fallback to status code message
    }
    if (response.status === 401) {
      throw new WorkspaceApiError('Sesi Google Sheets/Drive berakhir. Silakan login ulang dengan Google.', 401);
    }
    if (response.status === 403) {
      throw new WorkspaceApiError(
        `Akses ke Google Spreadsheet ditolak (403): ${apiMessage}. Pastikan login menggunakan akun Google yang memiliki akses ke spreadsheet ini.`,
        403
      );
    }
    throw new WorkspaceApiError(apiMessage, response.status);
  }

  return (await response.json()) as T;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  properties: { title: string };
  spreadsheetUrl: string;
  sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
}

export async function findMasterSpreadsheet(
  accessToken: string,
  title = MASTER_SPREADSHEET_NAME
): Promise<MasterSheetBinding | null> {
  const escapedTitle = title.replace(/'/g, "\\'");
  const q = `name='${escapedTitle}' and mimeType='application/vnd.google-apps.spreadsheet' and trashed=false`;
  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,modifiedTime,webViewLink)',
    orderBy: 'modifiedTime desc',
    pageSize: '10',
  });

  const data = await fetchGoogleJson<{
    files?: Array<{ id: string; name: string; modifiedTime?: string; webViewLink?: string }>;
  }>(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, accessToken);

  const file = data.files?.[0];
  if (!file) return null;

  return {
    spreadsheetId: file.id,
    spreadsheetTitle: file.name || MASTER_SPREADSHEET_NAME,
    spreadsheetUrl: buildSafeSpreadsheetUrl(file.id),
  };
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const encodedId = encodeURIComponent(spreadsheetId);
  return fetchGoogleJson<SpreadsheetMetadata>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}?fields=spreadsheetId,properties(title),spreadsheetUrl,sheets(properties(sheetId,title))`,
    accessToken
  );
}

export async function ensureMasterTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const metadata = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const existingTitles = new Set(
    (metadata.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t))
  );

  const missingTabs = ALL_MASTER_TAB_NAMES.filter((name) => !existingTitles.has(name));
  if (missingTabs.length > 0) {
    const encodedId = encodeURIComponent(spreadsheetId);
    await fetchGoogleJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missingTabs.map((tabName) => ({
            addSheet: {
              properties: { title: tabName },
            },
          })),
        }),
      }
    );
  }

  return metadata;
}

export async function createMasterSpreadsheet(
  accessToken: string,
  title = MASTER_SPREADSHEET_NAME
): Promise<MasterSheetBinding> {
  const created = await fetchGoogleJson<SpreadsheetMetadata>(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: { title },
        sheets: ALL_MASTER_TAB_NAMES.map((tabName, index) => ({
          properties: {
            title: tabName,
            index,
            gridProperties: {
              frozenRowCount: tabName === MASTER_TABS.SUMMARY || tabName === MASTER_TABS.SCHOOL ? 0 : 1,
            },
          },
        })),
      }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetTitle: created.properties?.title || title,
    spreadsheetUrl: buildSafeSpreadsheetUrl(created.spreadsheetId),
  };
}

export async function pushMasterDatabaseToSheet(
  accessToken: string,
  spreadsheetId: string,
  db: AppDatabase,
  deviceLabel = detectDeviceLabel()
): Promise<{
  syncedAt: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
}> {
  const metadata = await ensureMasterTabs(accessToken, spreadsheetId);
  const encodedId = encodeURIComponent(spreadsheetId);
  const syncedAt = new Date().toISOString();

  await fetchGoogleJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: ALL_MASTER_TAB_NAMES.map((tab) => `'${tab}'!A:Z`),
      }),
    }
  );

  const dataRanges = buildMasterSheetValues(db, deviceLabel, syncedAt);
  await fetchGoogleJson(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'RAW',
        data: dataRanges,
      }),
    }
  );

  return {
    syncedAt,
    spreadsheetTitle: metadata.properties?.title || MASTER_SPREADSHEET_NAME,
    spreadsheetUrl: buildSafeSpreadsheetUrl(spreadsheetId),
  };
}

export async function pullMasterDatabaseFromSheet(
  accessToken: string,
  spreadsheetId: string
): Promise<{
  jsonText: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  syncedAt?: string;
  deviceLabel?: string;
}> {
  const metadata = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const existingTitles = new Set(
    (metadata.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t))
  );

  if (!existingTitles.has(MASTER_TABS.SNAPSHOT)) {
    throw new Error(
      `Spreadsheet "${metadata.properties?.title ?? spreadsheetId}" belum memiliki tab ${MASTER_TABS.SNAPSHOT}. Kirim Master Data terlebih dahulu dari perangkat sumber.`
    );
  }

  const encodedId = encodeURIComponent(spreadsheetId);
  const encodedRange = encodeURIComponent(`'${MASTER_TABS.SNAPSHOT}'!A:E`);
  const result = await fetchGoogleJson<{ values?: unknown[][] }>(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodedId}/values/${encodedRange}`,
    accessToken
  );

  const parsed = parseMasterSnapshotRows(result.values ?? []);
  return {
    ...parsed,
    spreadsheetTitle: metadata.properties?.title || MASTER_SPREADSHEET_NAME,
    spreadsheetUrl: buildSafeSpreadsheetUrl(spreadsheetId),
  };
}
