import React, { useEffect, useMemo, useState } from 'react';
import { FileSpreadsheet, FileText, Printer } from 'lucide-react';
import type { AppDatabase, UserAccount } from '../types';
import { computeAttendanceStats, formatCombinedNisNisn } from '../utils/calculations';
import { exportOfficialPdf, exportToCsv, exportToExcel, exportWordDocument } from '../utils/documents';

type ReportCode =
  | 'A_GURU'
  | 'B_SISWA'
  | 'C_SISWA_KELAS'
  | 'D_WALI_KELAS'
  | 'E_ABSEN_HARIAN'
  | 'F_ABSEN_BULANAN'
  | 'G_ABSEN_SEMESTER'
  | 'H_NILAI_HARIAN'
  | 'I_NILAI_PTS'
  | 'J_NILAI_PAS'
  | 'K_REKAP_NILAI'
  | 'L_PERANGKAT'
  | 'M_AKTIVITAS';

const REPORT_TYPES: Array<{ code: ReportCode; label: string; adminOnly?: boolean }> = [
  { code: 'A_GURU', label: 'A. Laporan Data Guru' },
  { code: 'B_SISWA', label: 'B. Laporan Data Siswa' },
  { code: 'C_SISWA_KELAS', label: 'C. Laporan Siswa Per Kelas' },
  { code: 'D_WALI_KELAS', label: 'D. Laporan Wali Kelas' },
  { code: 'E_ABSEN_HARIAN', label: 'E. Laporan Absensi Harian' },
  { code: 'F_ABSEN_BULANAN', label: 'F. Laporan Absensi Bulanan' },
  { code: 'G_ABSEN_SEMESTER', label: 'G. Laporan Absensi Semester' },
  { code: 'H_NILAI_HARIAN', label: 'H. Laporan Nilai Harian' },
  { code: 'I_NILAI_PTS', label: 'I. Laporan Nilai PTS' },
  { code: 'J_NILAI_PAS', label: 'J. Laporan Nilai PAS/ASAS' },
  { code: 'K_REKAP_NILAI', label: 'K. Laporan Rekap Nilai' },
  { code: 'L_PERANGKAT', label: 'L. Laporan Perangkat Pembelajaran' },
  { code: 'M_AKTIVITAS', label: 'M. Laporan Aktivitas Pengguna', adminOnly: true },
];

interface ReportsCenterViewProps {
  db: AppDatabase;
  currentUser: UserAccount;
}

export const ReportsCenterView: React.FC<ReportsCenterViewProps> = ({ db, currentUser }) => {
  const availableReports = REPORT_TYPES.filter((r) => !r.adminOnly || currentUser.role === 'admin');
  const [selectedReport, setSelectedReport] = useState<ReportCode>('A_GURU');
  const [selectedClassId, setSelectedClassId] = useState(db.classes[0]?.id ?? '');
  const [selectedSubject, setSelectedSubject] = useState(db.school.subjects[0] ?? '');
  const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedMonth, setSelectedMonth] = useState(() => new Date().toISOString().slice(0, 7));

  useEffect(() => {
    if (db.classes.length === 0) {
      if (selectedClassId !== '') setSelectedClassId('');
    } else if (!db.classes.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(db.classes[0].id);
    }
  }, [db.classes, selectedClassId]);

  useEffect(() => {
    if (db.school.subjects.length === 0) {
      if (selectedSubject !== '') setSelectedSubject('');
    } else if (!db.school.subjects.includes(selectedSubject)) {
      setSelectedSubject(db.school.subjects[0]);
    }
  }, [db.school.subjects, selectedSubject]);

  const getClassName = (id: string) => db.classes.find((c) => c.id === id)?.name ?? '-';
  const getTeacherName = (id: string) => db.teachers.find((t) => t.id === id)?.fullName ?? '-';

  const reportPayload = useMemo(() => {
    const className = getClassName(selectedClassId);
    const classStudents = db.students.filter((s) => s.classId === selectedClassId);

    switch (selectedReport) {
      case 'A_GURU':
        return {
          title: 'LAPORAN DATA GURU',
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Semester ${db.school.activeSemester}`,
          headers: ['No', 'NIP', 'Nama Lengkap', 'Mapel', 'Jabatan', 'Status'],
          rows: db.teachers.map((t, i) => [i + 1, t.nip || '-', t.fullName, t.subject, t.position, t.isActive ? 'Aktif' : 'Nonaktif']),
        };
      case 'B_SISWA':
        return {
          title: 'LAPORAN DATA INDUK SISWA',
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Total ${db.students.length} siswa`,
          headers: ['No', 'ID Internal', 'NIS/NISN', 'Nama Lengkap', 'L/P', 'Kelas', 'Status'],
          rows: db.students.map((s, i) => [i + 1, s.id, formatCombinedNisNisn(s.nis, s.nisn) || '-', s.fullName, s.gender, getClassName(s.classId), s.status]),
        };
      case 'C_SISWA_KELAS':
        return {
          title: `LAPORAN SISWA KELAS ${className.toUpperCase()}`,
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Wali Kelas: ${getTeacherName(db.classes.find((c) => c.id === selectedClassId)?.homeroomTeacherId ?? '')}`,
          headers: ['No', 'NIS/NISN', 'Nama Lengkap', 'L/P', 'Orang Tua', 'Status'],
          rows: classStudents.map((s, i) => [i + 1, formatCombinedNisNisn(s.nis, s.nisn) || '-', s.fullName, s.gender, s.parentName || '-', s.status]),
        };
      case 'D_WALI_KELAS':
        return {
          title: 'LAPORAN PENETAPAN WALI KELAS',
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Semester ${db.school.activeSemester}`,
          headers: ['No', 'Kelas', 'Tingkat', 'Jurusan', 'Wali Kelas', 'Kapasitas'],
          rows: db.classes.map((c, i) => [i + 1, c.name, c.gradeLevel, c.major, getTeacherName(c.homeroomTeacherId), c.capacity]),
        };
      case 'E_ABSEN_HARIAN': {
        const recs = db.attendance.filter((a) => a.classId === selectedClassId && a.date === selectedDate);
        return {
          title: `LAPORAN ABSENSI HARIAN KELAS ${className.toUpperCase()}`,
          subtitle: `Tanggal ${selectedDate}`,
          headers: ['No', 'Nama Siswa', 'Status', 'Keterangan'],
          rows: classStudents.map((s, i) => {
            const r = recs.find((a) => a.studentId === s.id);
            return [i + 1, s.fullName, r?.status ?? '-', r?.note ?? '-'];
          }),
        };
      }
      case 'F_ABSEN_BULANAN': {
        const recs = db.attendance.filter((a) => a.classId === selectedClassId && a.date.startsWith(selectedMonth));
        return {
          title: `LAPORAN ABSENSI BULANAN KELAS ${className.toUpperCase()}`,
          subtitle: `Bulan ${selectedMonth}`,
          headers: ['No', 'Nama Siswa', 'H', 'S', 'I', 'A', 'T', '% Hadir'],
          rows: classStudents.map((s, i) => {
            const st = computeAttendanceStats(recs.filter((r) => r.studentId === s.id));
            return [i + 1, s.fullName, st.H, st.S, st.I, st.A, st.T, `${st.presentRate}%`];
          }),
        };
      }
      case 'G_ABSEN_SEMESTER': {
        const recs = db.attendance.filter((a) => a.classId === selectedClassId && a.semester === db.school.activeSemester);
        return {
          title: `LAPORAN ABSENSI SEMESTER ${db.school.activeSemester.toUpperCase()} — ${className.toUpperCase()}`,
          subtitle: `Tahun Pelajaran ${db.school.activeYear}`,
          headers: ['No', 'Nama Siswa', 'H', 'S', 'I', 'A', 'T', '% Hadir'],
          rows: classStudents.map((s, i) => {
            const st = computeAttendanceStats(recs.filter((r) => r.studentId === s.id));
            return [i + 1, s.fullName, st.H, st.S, st.I, st.A, st.T, `${st.presentRate}%`];
          }),
        };
      }
      case 'H_NILAI_HARIAN': {
        const recs = db.grades.filter((g) => g.classId === selectedClassId && g.subject === selectedSubject);
        return {
          title: `LAPORAN NILAI HARIAN ${selectedSubject.toUpperCase()} — ${className.toUpperCase()}`,
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Semester ${db.school.activeSemester}`,
          headers: ['No', 'Nama Siswa', 'NH1', 'NH2', 'NH3', 'NH4'],
          rows: classStudents.map((s, i) => {
            const g = recs.find((x) => x.studentId === s.id);
            return [i + 1, s.fullName, g?.nh1 ?? '-', g?.nh2 ?? '-', g?.nh3 ?? '-', g?.nh4 ?? '-'];
          }),
        };
      }
      case 'I_NILAI_PTS': {
        const recs = db.grades.filter((g) => g.classId === selectedClassId && g.subject === selectedSubject);
        return {
          title: `LAPORAN NILAI PTS ${selectedSubject.toUpperCase()} — ${className.toUpperCase()}`,
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Semester ${db.school.activeSemester}`,
          headers: ['No', 'Nama Siswa', 'Nilai PTS', 'KKM', 'Status'],
          rows: classStudents.map((s, i) => {
            const g = recs.find((x) => x.studentId === s.id);
            const hasPts = g?.pts !== null && g?.pts !== undefined;
            return [
              i + 1,
              s.fullName,
              g?.pts ?? '-',
              db.school.gradingFormula.kkm,
              hasPts ? ((g.pts as number) >= db.school.gradingFormula.kkm ? 'Tuntas' : 'Belum') : '-',
            ];
          }),
        };
      }
      case 'J_NILAI_PAS': {
        const recs = db.grades.filter((g) => g.classId === selectedClassId && g.subject === selectedSubject);
        return {
          title: `LAPORAN NILAI PAS/ASAS ${selectedSubject.toUpperCase()} — ${className.toUpperCase()}`,
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Semester ${db.school.activeSemester}`,
          headers: ['No', 'Nama Siswa', 'Nilai PAS/ASAS', 'KKM', 'Status'],
          rows: classStudents.map((s, i) => {
            const g = recs.find((x) => x.studentId === s.id);
            const hasPas = g?.pas !== null && g?.pas !== undefined;
            return [
              i + 1,
              s.fullName,
              g?.pas ?? '-',
              db.school.gradingFormula.kkm,
              hasPas ? ((g.pas as number) >= db.school.gradingFormula.kkm ? 'Tuntas' : 'Belum') : '-',
            ];
          }),
        };
      }
      case 'K_REKAP_NILAI': {
        const recs = db.grades.filter((g) => g.classId === selectedClassId && g.subject === selectedSubject);
        return {
          title: `LAPORAN REKAP NILAI AKHIR ${selectedSubject.toUpperCase()} — ${className.toUpperCase()}`,
          subtitle: `Bobot Harian ${db.school.gradingFormula.dailyWeight}% · PTS ${db.school.gradingFormula.ptsWeight}% · PAS ${db.school.gradingFormula.pasWeight}%`,
          headers: ['No', 'Nama Siswa', 'PTS', 'PAS', 'Nilai Akhir', 'Predikat', 'Keterangan'],
          rows: classStudents.map((s, i) => {
            const g = recs.find((x) => x.studentId === s.id);
            return [i + 1, s.fullName, g?.pts ?? '-', g?.pas ?? '-', g?.finalScore ?? '-', g?.predicate ?? '-', g ? (g.passed ? 'Tuntas' : 'Belum Tuntas') : '-'];
          }),
        };
      }
      case 'L_PERANGKAT':
        return {
          title: 'LAPORAN PERANGKAT PEMBELAJARAN GURU',
          subtitle: `Tahun Pelajaran ${db.school.activeYear} · Semester ${db.school.activeSemester}`,
          headers: ['No', 'Judul Dokumen', 'Kategori', 'Mapel', 'Guru Penyusun', 'Format'],
          rows: db.lessonDocuments.map((d, i) => [i + 1, d.title, d.category, d.subject, d.teacherName, d.fileType]),
        };
      case 'M_AKTIVITAS':
        return {
          title: 'LAPORAN AKTIVITAS PENGGUNA SISTEM',
          subtitle: `Log Audit ${db.school.name}`,
          headers: ['No', 'Waktu', 'Pengguna', 'Peran', 'Modul', 'Aktivitas'],
          rows: db.activityLogs.slice(0, 50).map((l, i) => [
            i + 1,
            new Date(l.createdAt).toLocaleString('id-ID'),
            l.actorName,
            l.actorRole.toUpperCase(),
            l.module,
            l.action,
          ]),
        };
    }
  }, [db, selectedReport, selectedClassId, selectedSubject, selectedDate, selectedMonth]);

  const toObjectRows = () =>
    reportPayload.rows.map((row) => {
      const obj: Record<string, string | number> = {};
      reportPayload.headers.forEach((h, idx) => {
        obj[h] = row[idx] ?? '';
      });
      return obj;
    });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Pusat Laporan Sekolah (A – M)
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Pratinjau laporan resmi lengkap dengan Kop Sekolah dan Logo, lalu ekspor ke PDF, Excel (.xlsx), CSV, atau Word (.docx).
        </p>
      </div>

      {/* Controls */}
      <div className="glass-surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="rep-type" className="block text-xs font-semibold mb-1">Jenis Laporan</label>
          <select
            id="rep-type"
            value={selectedReport}
            onChange={(e) => setSelectedReport(e.target.value as ReportCode)}
            className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
          >
            {availableReports.map((r) => (
              <option key={r.code} value={r.code}>{r.label}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="rep-class" className="block text-xs font-semibold mb-1">Kelas Filter</label>
          <select
            id="rep-class"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
          >
            {db.classes.length === 0 ? (
              <option value="">-- Belum ada kelas --</option>
            ) : (
              db.classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))
            )}
          </select>
        </div>
        <div>
          <label htmlFor="rep-subj" className="block text-xs font-semibold mb-1">Mata Pelajaran</label>
          <select
            id="rep-subj"
            value={selectedSubject}
            onChange={(e) => setSelectedSubject(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
          >
            {db.school.subjects.length === 0 ? (
              <option value="">-- Belum ada mata pelajaran --</option>
            ) : (
              db.school.subjects.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))
            )}
          </select>
        </div>
        {selectedReport === 'E_ABSEN_HARIAN' && (
          <div>
            <label htmlFor="rep-date" className="block text-xs font-semibold mb-1">Tanggal</label>
            <input id="rep-date" type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm font-mono" />
          </div>
        )}
        {selectedReport === 'F_ABSEN_BULANAN' && (
          <div>
            <label htmlFor="rep-month" className="block text-xs font-semibold mb-1">Bulan</label>
            <input id="rep-month" type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm font-mono" />
          </div>
        )}
      </div>

      {/* Export Action Buttons */}
      <div className="flex flex-wrap gap-2.5">
        <button
          type="button"
          onClick={() =>
            exportOfficialPdf({
              school: db.school,
              title: reportPayload.title,
              subtitle: reportPayload.subtitle,
              headers: reportPayload.headers,
              rows: reportPayload.rows,
              fileName: `${selectedReport}.pdf`,
              preparedBy: currentUser.fullName,
            })
          }
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-2"
        >
          <Printer className="w-4 h-4" />
          <span>Export PDF (Kop Sekolah)</span>
        </button>
        <button
          type="button"
          onClick={() => exportToExcel(selectedReport, `${selectedReport}.xlsx`, toObjectRows())}
          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-2"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Export Excel (.xlsx)</span>
        </button>
        <button
          type="button"
          onClick={() => exportToCsv(`${selectedReport}.csv`, toObjectRows())}
          className="px-4 py-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-2"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Export CSV</span>
        </button>
        <button
          type="button"
          onClick={() =>
            exportWordDocument({
              school: db.school,
              title: reportPayload.title,
              subtitle: reportPayload.subtitle,
              headers: reportPayload.headers,
              rows: reportPayload.rows,
              fileName: `${selectedReport}.docx`,
            })
          }
          className="px-4 py-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-2"
        >
          <FileText className="w-4 h-4" />
          <span>Export Word (.docx)</span>
        </button>
      </div>

      {/* Live Print Preview with Kop Sekolah */}
      <div className="glass-surface rounded-3xl p-6 sm:p-8 bg-white/95 dark:bg-slate-900/90 space-y-6">
        <div className="flex flex-col sm:flex-row items-center gap-4 pb-4 border-b-2 border-slate-800 dark:border-slate-500">
          {db.school.logoUrl && (
            <img
              src={db.school.logoUrl}
              alt={`Logo ${db.school.name}`}
              className="w-16 h-16 rounded-xl object-cover bg-white p-1 border shrink-0"
            />
          )}
          <div className="flex-1 text-center">
            <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              {db.school.name}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {db.school.address}, {db.school.district}, {db.school.city}, {db.school.province} {db.school.postalCode}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              NPSN: {db.school.npsn} · Telp: {db.school.phone} · Email: {db.school.email}
            </p>
          </div>
          {db.school.logoUrl && <div className="hidden sm:block w-16 shrink-0" aria-hidden="true" />}
        </div>

        <div className="text-center">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {reportPayload.title}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">{reportPayload.subtitle}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-700">
            <thead className="bg-blue-700 text-white">
              <tr>
                {reportPayload.headers.map((h) => (
                  <th key={h} className="px-3 py-2.5 font-semibold border border-blue-600">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
              {reportPayload.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportPayload.headers.length} className="px-4 py-6 text-center text-slate-500">
                    Tidak ada data pada filter yang dipilih.
                  </td>
                </tr>
              ) : (
                reportPayload.rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {r.map((cell, cIdx) => (
                      <td key={cIdx} className="px-3 py-2 border-x border-slate-200/70 dark:border-slate-700/70 tabular-nums">
                        {cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="grid grid-cols-2 pt-6 text-xs text-slate-700 dark:text-slate-300">
          <div>
            <p>Mengetahui,</p>
            <p>Kepala Sekolah</p>
            <p className="font-bold mt-12">{db.school.principalName}</p>
            <p className="font-mono">NIP. {db.school.principalNip}</p>
          </div>
          <div className="text-right">
            <p>
              {db.school.reportFooterCity || db.school.city},{' '}
              {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
            <p>Penyusun Laporan</p>
            <p className="font-bold mt-12">{currentUser.fullName}</p>
            <p className="font-mono">NIP. {currentUser.nip || '-'}</p>
          </div>
        </div>
      </div>
    </div>
  );
};
