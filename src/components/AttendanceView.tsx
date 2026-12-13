import React, { useEffect, useMemo, useState } from 'react';
import { CalendarCheck, CheckCheck, Printer, Save } from 'lucide-react';
import type {
  AttendanceCode,
  AttendanceRecord,
  SchoolClass,
  SchoolIdentity,
  Student,
  UserAccount,
} from '../types';
import { buildAttendanceId, computeAttendanceStats } from '../utils/calculations';
import { exportOfficialPdf } from '../utils/documents';

interface AttendanceViewProps {
  classes: SchoolClass[];
  students: Student[];
  attendance: AttendanceRecord[];
  school: SchoolIdentity;
  currentUser: UserAccount;
  onSaveBatch: (
    items: Array<{
      studentId: string;
      classId: string;
      date: string;
      status: AttendanceCode;
      note: string;
      recordedBy: string;
      academicYear: string;
      semester: SchoolIdentity['activeSemester'];
    }>
  ) => void;
}

const CODES: Array<{ code: AttendanceCode; label: string; activeStyle: string }> = [
  { code: 'H', label: 'Hadir', activeStyle: 'bg-emerald-600 text-white border-emerald-600' },
  { code: 'S', label: 'Sakit', activeStyle: 'bg-amber-500 text-white border-amber-500' },
  { code: 'I', label: 'Izin', activeStyle: 'bg-sky-600 text-white border-sky-600' },
  { code: 'A', label: 'Alpa', activeStyle: 'bg-red-600 text-white border-red-600' },
  { code: 'T', label: 'Terlambat', activeStyle: 'bg-indigo-600 text-white border-indigo-600' },
];

export const AttendanceView: React.FC<AttendanceViewProps> = ({
  classes,
  students,
  attendance,
  school,
  currentUser,
  onSaveBatch,
}) => {
  const allowedClasses = useMemo(() => {
    if (currentUser.role === 'admin' || currentUser.permissions.allowedClassIds.length === 0) {
      return classes;
    }
    return classes.filter((c) => currentUser.permissions.allowedClassIds.includes(c.id));
  }, [classes, currentUser]);

  const [tab, setTab] = useState<'input' | 'recap'>('input');
  const [selectedClassId, setSelectedClassId] = useState(allowedClasses[0]?.id ?? '');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [recapScope, setRecapScope] = useState<'daily' | 'monthly' | 'semester'>('monthly');
  const [recapMonth, setRecapMonth] = useState(() => new Date().toISOString().slice(0, 7));

  useEffect(() => {
    if (allowedClasses.length === 0) {
      if (selectedClassId !== '') setSelectedClassId('');
    } else if (!allowedClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(allowedClasses[0].id);
    }
  }, [allowedClasses, selectedClassId]);

  const classStudents = useMemo(
    () => students.filter((s) => s.classId === selectedClassId && s.status === 'Aktif'),
    [students, selectedClassId]
  );

  const [drafts, setDrafts] = useState<Record<string, { status: AttendanceCode; note: string }>>({});

  useEffect(() => {
    const next: Record<string, { status: AttendanceCode; note: string }> = {};
    for (const st of classStudents) {
      const existing = attendance.find((a) => a.id === buildAttendanceId(st.id, date));
      next[st.id] = {
        status: existing?.status ?? 'H',
        note: existing?.note ?? '',
      };
    }
    setDrafts(next);
  }, [classStudents, attendance, date]);

  const alreadySavedCount = useMemo(
    () => classStudents.filter((st) => attendance.some((a) => a.id === buildAttendanceId(st.id, date))).length,
    [classStudents, attendance, date]
  );

  const canModify =
    currentUser.role === 'admin' ||
    (currentUser.permissions.canInputAttendance &&
      (alreadySavedCount === 0 || currentUser.permissions.canEditSavedAttendance));

  const setAllStatus = (code: AttendanceCode) => {
    if (!canModify) return;
    setDrafts((prev) => {
      const updated = { ...prev };
      for (const st of classStudents) {
        updated[st.id] = { status: code, note: prev[st.id]?.note ?? '' };
      }
      return updated;
    });
  };

  const handleSaveAll = () => {
    if (!canModify || classStudents.length === 0) return;
    const items = classStudents.map((st) => ({
      studentId: st.id,
      classId: selectedClassId,
      date,
      status: drafts[st.id]?.status ?? 'H',
      note: drafts[st.id]?.note ?? '',
      recordedBy: currentUser.fullName,
      academicYear: school.activeYear,
      semester: school.activeSemester,
    }));
    onSaveBatch(items);
  };

  const draftStats = useMemo(() => {
    const counts = { H: 0, S: 0, I: 0, A: 0, T: 0 };
    for (const st of classStudents) {
      const status = drafts[st.id]?.status ?? 'H';
      counts[status]++;
    }
    const total = classStudents.length;
    const rate = total === 0 ? 0 : Math.round(((counts.H + counts.T) / total) * 1000) / 10;
    return { ...counts, total, rate };
  }, [classStudents, drafts]);

  const recapRecords = useMemo(() => {
    return attendance.filter((a) => {
      if (a.classId !== selectedClassId) return false;
      if (recapScope === 'daily') return a.date === date;
      if (recapScope === 'monthly') return a.date.startsWith(recapMonth);
      return a.academicYear === school.activeYear && a.semester === school.activeSemester;
    });
  }, [attendance, selectedClassId, recapScope, date, recapMonth, school]);

  const recapClassStats = useMemo(() => computeAttendanceStats(recapRecords), [recapRecords]);

  const handlePrintRecap = async () => {
    const clsName = classes.find((c) => c.id === selectedClassId)?.name ?? '';
    await exportOfficialPdf({
      school,
      title: `REKAP ABSENSI SISWA KELAS ${clsName}`,
      subtitle: `Periode ${recapScope === 'daily' ? date : recapScope === 'monthly' ? recapMonth : `Semester ${school.activeSemester} ${school.activeYear}`}`,
      headers: ['No', 'Nama Siswa', 'Hadir', 'Sakit', 'Izin', 'Alpa', 'Terlambat', '% Hadir'],
      rows: classStudents.map((st, i) => {
        const stRec = recapRecords.filter((r) => r.studentId === st.id);
        const s = computeAttendanceStats(stRec);
        return [i + 1, st.fullName, s.H, s.S, s.I, s.A, s.T, `${s.presentRate}%`];
      }),
      fileName: `Rekap_Absensi_${clsName.replace(/\s+/g, '_')}.pdf`,
      preparedBy: currentUser.fullName,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Absensi Siswa Per Kelas Sekali Klik
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            Atur kehadiran H / S / I / A / T secara massal atau individual dengan pencegahan duplikasi per tanggal.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/70 w-fit">
          <button
            type="button"
            onClick={() => setTab('input')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${
              tab === 'input' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Input Absensi
          </button>
          <button
            type="button"
            onClick={() => setTab('recap')}
            className={`px-4 py-2 rounded-lg text-xs font-semibold ${
              tab === 'recap' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-300 shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Rekap & Statistik
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="glass-surface rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div>
          <label htmlFor="att-class" className="block text-xs font-semibold mb-1">Pilih Kelas</label>
          <select
            id="att-class"
            value={selectedClassId}
            onChange={(e) => setSelectedClassId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
          >
            {allowedClasses.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </select>
        </div>
        {tab === 'input' ? (
          <div>
            <label htmlFor="att-date" className="block text-xs font-semibold mb-1">Tanggal Absensi</label>
            <input
              id="att-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm font-mono"
            />
          </div>
        ) : (
          <div>
            <label htmlFor="att-scope" className="block text-xs font-semibold mb-1">Periode Rekap</label>
            <select
              id="att-scope"
              value={recapScope}
              onChange={(e) => setRecapScope(e.target.value as 'daily' | 'monthly' | 'semester')}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
            >
              <option value="daily">Harian ({date})</option>
              <option value="monthly">Bulanan</option>
              <option value="semester">Semester ({school.activeSemester})</option>
            </select>
          </div>
        )}
        <div className="flex items-end">
          {tab === 'input' ? (
            <div className="w-full px-4 py-2.5 rounded-xl bg-blue-600/10 text-xs flex items-center justify-between">
              <span className="text-slate-600 dark:text-slate-300">
                {alreadySavedCount > 0 ? 'Status: Tersimpan (Siap diperbarui)' : 'Status: Belum direkam'}
              </span>
              <span className="font-mono font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                {draftStats.rate}% Hadir
              </span>
            </div>
          ) : (
            <div className="w-full flex gap-2">
              {recapScope === 'monthly' && (
                <input
                  type="month"
                  aria-label="Pilih bulan rekap"
                  value={recapMonth}
                  onChange={(e) => setRecapMonth(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm font-mono"
                />
              )}
              <button
                type="button"
                onClick={handlePrintRecap}
                className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {tab === 'input' ? (
        <>
          {/* One-Click Bulk Action Toolbar */}
          <div className="glass-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!canModify}
                onClick={() => setAllStatus('H')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <CheckCheck className="w-4 h-4" />
                <span>HADIR SEMUA</span>
              </button>
              <button type="button" disabled={!canModify} onClick={() => setAllStatus('S')} className="px-3 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-800 dark:text-amber-300 text-xs font-semibold">SAKIT</button>
              <button type="button" disabled={!canModify} onClick={() => setAllStatus('I')} className="px-3 py-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-800 dark:text-sky-300 text-xs font-semibold">IZIN</button>
              <button type="button" disabled={!canModify} onClick={() => setAllStatus('A')} className="px-3 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-800 dark:text-red-300 text-xs font-semibold">ALPA</button>
              <button type="button" disabled={!canModify} onClick={() => setAllStatus('T')} className="px-3 py-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-800 dark:text-indigo-300 text-xs font-semibold">TERLAMBAT</button>
            </div>

            <button
              type="button"
              disabled={!canModify || classStudents.length === 0}
              onClick={handleSaveAll}
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Save className="w-4 h-4" />
              <span>Simpan Absensi Sekali Klik</span>
            </button>
          </div>

          {!canModify && alreadySavedCount > 0 && (
            <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
              Absensi tanggal ini sudah tersimpan dan akun Anda tidak memiliki izin mengedit absensi tersimpan.
            </div>
          )}

          {/* Student List */}
          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200/80 dark:border-slate-700/70 text-xs text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">No</th>
                    <th className="px-5 py-3.5 font-semibold">Nama Siswa</th>
                    <th className="px-5 py-3.5 font-semibold">Status Kehadiran (H/S/I/A/T)</th>
                    <th className="px-5 py-3.5 font-semibold">Catatan Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-700/50">
                  {classStudents.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center text-slate-500">
                        Tidak ada siswa aktif di kelas ini.
                      </td>
                    </tr>
                  ) : (
                    classStudents.map((st, idx) => {
                      const current = drafts[st.id] ?? { status: 'H', note: '' };
                      return (
                        <tr key={st.id}>
                          <td className="px-5 py-3 font-mono text-xs tabular-nums">{idx + 1}</td>
                          <td className="px-5 py-3">
                            <p className="font-semibold text-slate-900 dark:text-white">{st.fullName}</p>
                            <p className="font-mono text-xs text-slate-500">{st.nis || st.id}</p>
                          </td>
                          <td className="px-5 py-3">
                            <div className="inline-flex items-center gap-1.5">
                              {CODES.map((c) => (
                                <button
                                  key={c.code}
                                  type="button"
                                  disabled={!canModify}
                                  aria-label={`Set ${st.fullName} ${c.label}`}
                                  onClick={() =>
                                    setDrafts((prev) => ({
                                      ...prev,
                                      [st.id]: { ...current, status: c.code },
                                    }))
                                  }
                                  className={`w-9 h-9 rounded-lg text-xs font-bold border transition-colors ${
                                    current.status === c.code
                                      ? c.activeStyle
                                      : 'bg-white/70 dark:bg-slate-900/60 border-slate-300/70 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white'
                                  }`}
                                >
                                  {c.code}
                                </button>
                              ))}
                            </div>
                          </td>
                          <td className="px-5 py-3">
                            <input
                              type="text"
                              disabled={!canModify}
                              aria-label={`Catatan absensi ${st.fullName}`}
                              value={current.note}
                              onChange={(e) =>
                                setDrafts((prev) => ({
                                  ...prev,
                                  [st.id]: { ...current, note: e.target.value },
                                }))
                              }
                              placeholder="Keterangan opsional..."
                              className="w-full min-w-[180px] px-3 py-1.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs"
                            />
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
            <div className="glass-surface rounded-xl p-4">
              <p className="text-xs text-slate-500">Hadir (H)</p>
              <p className="font-mono text-2xl font-bold text-emerald-600 tabular-nums">{recapClassStats.H}</p>
            </div>
            <div className="glass-surface rounded-xl p-4">
              <p className="text-xs text-slate-500">Sakit (S)</p>
              <p className="font-mono text-2xl font-bold text-amber-600 tabular-nums">{recapClassStats.S}</p>
            </div>
            <div className="glass-surface rounded-xl p-4">
              <p className="text-xs text-slate-500">Izin (I)</p>
              <p className="font-mono text-2xl font-bold text-sky-600 tabular-nums">{recapClassStats.I}</p>
            </div>
            <div className="glass-surface rounded-xl p-4">
              <p className="text-xs text-slate-500">Alpa (A)</p>
              <p className="font-mono text-2xl font-bold text-red-600 tabular-nums">{recapClassStats.A}</p>
            </div>
            <div className="glass-surface rounded-xl p-4">
              <p className="text-xs text-slate-500">Terlambat (T)</p>
              <p className="font-mono text-2xl font-bold text-indigo-600 tabular-nums">{recapClassStats.T}</p>
            </div>
            <div className="glass-surface rounded-xl p-4">
              <p className="text-xs text-slate-500">% Kehadiran</p>
              <p className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-300 tabular-nums">{recapClassStats.presentRate}%</p>
            </div>
          </div>

          <div className="glass-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200/80 dark:border-slate-700/70 text-xs text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Nama Siswa</th>
                    <th className="px-5 py-3.5 font-semibold text-right">H</th>
                    <th className="px-5 py-3.5 font-semibold text-right">S</th>
                    <th className="px-5 py-3.5 font-semibold text-right">I</th>
                    <th className="px-5 py-3.5 font-semibold text-right">A</th>
                    <th className="px-5 py-3.5 font-semibold text-right">T</th>
                    <th className="px-5 py-3.5 font-semibold text-right">% Kehadiran</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/60 dark:divide-slate-700/50">
                  {classStudents.map((st) => {
                    const stRecords = recapRecords.filter((r) => r.studentId === st.id);
                    const s = computeAttendanceStats(stRecords);
                    return (
                      <tr key={st.id}>
                        <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <CalendarCheck className="w-4 h-4 text-blue-600 shrink-0" />
                          <span>{st.fullName}</span>
                        </td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{s.H}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{s.S}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{s.I}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{s.A}</td>
                        <td className="px-5 py-3 text-right font-mono tabular-nums">{s.T}</td>
                        <td className="px-5 py-3 text-right font-mono font-bold text-blue-700 dark:text-blue-300 tabular-nums">
                          {s.presentRate}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
