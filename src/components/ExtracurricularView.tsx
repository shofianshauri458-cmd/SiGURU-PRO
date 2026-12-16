import React, { useEffect, useMemo, useState } from 'react';
import { Archive, FileSpreadsheet, FileText, Search, Trash2, Trophy, UserCheck } from 'lucide-react';
import type {
  ExtracurricularAssignment,
  ExtracurricularName,
  SchoolIdentity,
  SemesterType,
  Teacher,
} from '../types';
import {
  EXTRACURRICULAR_OPTIONS,
  filterExtracurricularAssignments,
  resolveExtracurricularCoachName,
} from '../utils/calculations';
import { exportOfficialPdf, exportToExcel } from '../utils/documents';

interface ExtracurricularViewProps {
  assignments: ExtracurricularAssignment[];
  teachers: Teacher[];
  school: SchoolIdentity;
  canEdit: boolean;
  onAssignCoach: (params: {
    extracurricular: ExtracurricularName | string;
    teacherId: string;
    coachName?: string;
    academicYear: string;
    semester: SemesterType;
    scheduleNote?: string;
  }) => void;
  onDeactivateCoach: (assignmentId: string) => void;
  onDeleteCoach: (assignmentId: string) => void;
  onClearAll: () => void;
}

const MANUAL_COACH_VALUE = '__MANUAL__';

export const ExtracurricularView: React.FC<ExtracurricularViewProps> = ({
  assignments,
  teachers,
  school,
  canEdit,
  onAssignCoach,
  onDeactivateCoach,
  onDeleteCoach,
  onClearAll,
}) => {
  const activeTeachers = useMemo(() => teachers.filter((t) => t.isActive), [teachers]);

  const [selectedEkskul, setSelectedEkskul] = useState<string>(EXTRACURRICULAR_OPTIONS[0]);
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    activeTeachers[0]?.id ?? MANUAL_COACH_VALUE
  );
  const [manualCoachName, setManualCoachName] = useState('');
  const [academicYear, setAcademicYear] = useState(school.activeYear);
  const [semester, setSemester] = useState<SemesterType>(school.activeSemester);
  const [scheduleNote, setScheduleNote] = useState('');
  const [formError, setFormError] = useState('');

  // Filters
  const [filterEkskul, setFilterEkskul] = useState<string>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'ACTIVE' | 'ARCHIVE'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  useEffect(() => {
    if (selectedTeacherId === MANUAL_COACH_VALUE) return;
    if (activeTeachers.length === 0) {
      setSelectedTeacherId(MANUAL_COACH_VALUE);
      return;
    }
    if (!activeTeachers.some((t) => t.id === selectedTeacherId)) {
      setSelectedTeacherId(activeTeachers[0].id);
    }
  }, [activeTeachers, selectedTeacherId]);

  const activeByEkskul = useMemo(() => {
    const map = new Map<string, ExtracurricularAssignment>();
    for (const item of assignments) {
      if (item.isActive && !map.has(item.extracurricular)) {
        map.set(item.extracurricular, item);
      }
    }
    return map;
  }, [assignments]);

  const filledCount = useMemo(
    () => EXTRACURRICULAR_OPTIONS.filter((opt) => activeByEkskul.has(opt)).length,
    [activeByEkskul]
  );

  const filteredAssignments = useMemo(
    () =>
      filterExtracurricularAssignments(assignments, teachers, {
        extracurricular: filterEkskul,
        status: filterStatus,
        query: searchQuery,
      }),
    [assignments, teachers, filterEkskul, filterStatus, searchQuery]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isManual = selectedTeacherId === MANUAL_COACH_VALUE;
    const chosenTeacher = isManual
      ? undefined
      : activeTeachers.find((t) => t.id === selectedTeacherId);
    const coachName = isManual ? manualCoachName.trim() : chosenTeacher?.fullName ?? '';

    if (!selectedEkskul.trim()) {
      setFormError('Silakan pilih nama ekstrakurikuler terlebih dahulu.');
      return;
    }
    if ((!chosenTeacher && !isManual) || !coachName) {
      setFormError('Silakan pilih guru pembina atau isi nama pembina/pelatih.');
      return;
    }

    setFormError('');
    onAssignCoach({
      extracurricular: selectedEkskul,
      teacherId: chosenTeacher?.id ?? '',
      coachName,
      academicYear: academicYear.trim() || school.activeYear,
      semester,
      scheduleNote: scheduleNote.trim(),
    });
    setScheduleNote('');
    if (isManual) setManualCoachName('');
  };

  const handleExportPdf = () => {
    const rows = filteredAssignments.map((item, idx) => [
      idx + 1,
      item.extracurricular,
      resolveExtracurricularCoachName(item, teachers),
      `${item.academicYear} (${item.semester})`,
      item.scheduleNote || '-',
      item.isActive ? 'Aktif' : 'Arsip',
    ]);
    void exportOfficialPdf({
      school,
      title: 'DAFTAR PEMBINA EKSTRAKURIKULER',
      subtitle: `Tahun Pelajaran ${school.activeYear} · Semester ${school.activeSemester}`,
      headers: ['No', 'Ekstrakurikuler', 'Pembina / Pelatih', 'Periode', 'Jadwal / Keterangan', 'Status'],
      rows,
      fileName: `Pembina_Ekstrakurikuler_${school.activeYear.replace(/\//g, '-')}.pdf`,
      signature: school.reportSignature,
    });
  };

  const handleExportExcel = () => {
    const rows = filteredAssignments.map((item, idx) => ({
      No: idx + 1,
      Ekstrakurikuler: item.extracurricular,
      'Pembina / Pelatih': resolveExtracurricularCoachName(item, teachers),
      'Tahun Pelajaran': item.academicYear,
      Semester: item.semester,
      'Jadwal / Keterangan': item.scheduleNote || '-',
      Status: item.isActive ? 'Aktif' : 'Arsip',
      'Tanggal Ditetapkan': new Date(item.assignedAt).toLocaleDateString('id-ID'),
    }));
    void exportToExcel(
      'Pembina Ekskul',
      `Pembina_Ekstrakurikuler_${school.activeYear.replace(/\//g, '-')}.xlsx`,
      rows
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Trophy className="w-6 h-6 text-amber-500 shrink-0" />
            <span>Pembina Ekstrakurikuler</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Kelola penetapan pembina dan pelatih untuk 15 bidang ekstrakurikuler sekolah secara terstruktur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start">
          {filteredAssignments.length > 0 && (
            <>
              <button
                type="button"
                onClick={handleExportPdf}
                className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-red-500" />
                <span>Export PDF</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>Export Excel</span>
              </button>
            </>
          )}
          {canEdit && assignments.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmClearOpen(true)}
              className="px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Kosongkan Pembina</span>
            </button>
          )}
        </div>
      </div>

      {canEdit && (
        <form onSubmit={handleSubmit} className="glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Tetapkan Pembina Ekstrakurikuler
            </h2>
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              Terisi Aktif: <span className="font-mono text-blue-600 dark:text-blue-400">{filledCount}/{EXTRACURRICULAR_OPTIONS.length}</span> bidang
            </span>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-xl bg-red-500/10 border border-red-500/30 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div>
              <label htmlFor="ekskul-select" className="block text-xs font-semibold mb-1">
                Pilih Ekstrakurikuler *
              </label>
              <select
                id="ekskul-select"
                value={selectedEkskul}
                onChange={(e) => {
                  setSelectedEkskul(e.target.value);
                  if (formError) setFormError('');
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
              >
                {EXTRACURRICULAR_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="ekskul-teacher" className="block text-xs font-semibold mb-1">
                Pilih Guru / Pembina *
              </label>
              <select
                id="ekskul-teacher"
                value={selectedTeacherId}
                onChange={(e) => {
                  setSelectedTeacherId(e.target.value);
                  if (formError) setFormError('');
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
              >
                {activeTeachers.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.fullName}
                  </option>
                ))}
                <option value={MANUAL_COACH_VALUE}>+ Input Nama Pembina Manual</option>
              </select>
            </div>

            <div>
              <label htmlFor="ekskul-year" className="block text-xs font-semibold mb-1">
                Tahun Pelajaran
              </label>
              <input
                id="ekskul-year"
                value={academicYear}
                onChange={(e) => setAcademicYear(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm font-mono"
              />
            </div>

            <div>
              <label htmlFor="ekskul-sem" className="block text-xs font-semibold mb-1">
                Semester
              </label>
              <select
                id="ekskul-sem"
                value={semester}
                onChange={(e) => setSemester(e.target.value as SemesterType)}
                className="w-full px-3 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
              >
                <option value="Ganjil">Ganjil</option>
                <option value="Genap">Genap</option>
              </select>
            </div>

            <div>
              <label htmlFor="ekskul-schedule" className="block text-xs font-semibold mb-1">
                Jadwal / Keterangan
              </label>
              <input
                id="ekskul-schedule"
                value={scheduleNote}
                onChange={(e) => setScheduleNote(e.target.value)}
                placeholder="Contoh: Sabtu, 15.00 WIB"
                className="w-full px-3 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
              />
            </div>
          </div>

          {selectedTeacherId === MANUAL_COACH_VALUE && (
            <div className="max-w-md">
              <label htmlFor="ekskul-coach-manual" className="block text-xs font-semibold mb-1">
                Nama Pembina / Pelatih Eksternal *
              </label>
              <input
                id="ekskul-coach-manual"
                value={manualCoachName}
                onChange={(e) => {
                  setManualCoachName(e.target.value);
                  if (formError) setFormError('');
                }}
                placeholder="Masukkan nama lengkap pembina atau pelatih..."
                className="w-full px-3 py-2.5 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
              />
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Menyimpan pembina baru pada ekstrakurikuler dan periode yang sama akan mengarsipkan pembina sebelumnya secara otomatis.
            </p>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer shrink-0"
            >
              <UserCheck className="w-4 h-4" />
              <span>Simpan Pembina Ekskul</span>
            </button>
          </div>
        </form>
      )}

      {/* Ringkasan 15 Bidang Ekstrakurikuler */}
      <div className="glass-surface rounded-2xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
            Daftar 15 Bidang Ekstrakurikuler
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {canEdit ? 'Klik salah satu bidang untuk memilih di formulir.' : 'Status pembina aktif saat ini.'}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {EXTRACURRICULAR_OPTIONS.map((ekskul) => {
            const activeItem = activeByEkskul.get(ekskul);
            const coach = activeItem
              ? resolveExtracurricularCoachName(activeItem, teachers)
              : 'Belum ditetapkan';
            const isSelected = canEdit && selectedEkskul === ekskul;

            return (
              <button
                key={ekskul}
                type="button"
                disabled={!canEdit}
                onClick={() => {
                  if (!canEdit) return;
                  setSelectedEkskul(ekskul);
                }}
                className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-blue-600/12 border-blue-500/60 dark:bg-blue-500/20'
                    : 'bg-white/60 dark:bg-slate-900/45 border-slate-200/80 dark:border-slate-700/60 hover:bg-white/90 dark:hover:bg-slate-800/60'
                } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {ekskul}
                  </span>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      activeItem ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                    }`}
                  >
                    {activeItem ? 'Aktif' : 'Kosong'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 truncate mt-0.5">
                  {coach}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Filter & Riwayat Pembina */}
      <div className="glass-surface rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-slate-700/60 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Riwayat & Status Pembina Ekstrakurikuler
          </h2>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Cari pembina ekstrakurikuler"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari pembina atau ekskul..."
                className="w-full sm:w-52 pl-9 pr-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs"
              />
            </div>

            <select
              id="ekskul-filter-select"
              aria-label="Filter berdasarkan ekstrakurikuler"
              value={filterEkskul}
              onChange={(e) => setFilterEkskul(e.target.value)}
              className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs font-medium"
            >
              <option value="ALL">Semua Ekstrakurikuler (15)</option>
              {EXTRACURRICULAR_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>

            <select
              id="ekskul-status-filter"
              aria-label="Filter status pembina"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'ALL' | 'ACTIVE' | 'ARCHIVE')}
              className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs font-medium"
            >
              <option value="ALL">Semua Status</option>
              <option value="ACTIVE">Aktif</option>
              <option value="ARCHIVE">Arsip</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200/70 dark:border-slate-700/60 text-xs text-slate-500">
              <tr>
                <th className="px-5 py-3 font-semibold">No</th>
                <th className="px-5 py-3 font-semibold">Ekstrakurikuler</th>
                <th className="px-5 py-3 font-semibold">Pembina / Pelatih</th>
                <th className="px-5 py-3 font-semibold">Periode</th>
                <th className="px-5 py-3 font-semibold">Jadwal / Keterangan</th>
                <th className="px-5 py-3 font-semibold">Status</th>
                <th className="px-5 py-3 font-semibold">Tanggal Ditetapkan</th>
                {canEdit && <th className="px-5 py-3 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/60 dark:divide-slate-700/50">
              {filteredAssignments.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 8 : 7}
                    className="px-5 py-8 text-center text-slate-500 dark:text-slate-400"
                  >
                    Belum ada data penetapan pembina ekstrakurikuler.
                  </td>
                </tr>
              ) : (
                filteredAssignments.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums">{idx + 1}</td>
                    <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white">
                      {item.extracurricular}
                    </td>
                    <td className="px-5 py-3">{resolveExtracurricularCoachName(item, teachers)}</td>
                    <td className="px-5 py-3 font-mono text-xs whitespace-nowrap">
                      {item.academicYear} · {item.semester}
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {item.scheduleNote || '-'}
                    </td>
                    <td className="px-5 py-3 text-xs font-semibold">
                      <span
                        className={
                          item.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'
                        }
                      >
                        {item.isActive ? 'Aktif' : 'Arsip'}
                      </span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                      {new Date(item.assignedAt).toLocaleDateString('id-ID')}
                    </td>
                    {canEdit && (
                      <td className="px-5 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {item.isActive && (
                            <button
                              type="button"
                              onClick={() => onDeactivateCoach(item.id)}
                              title="Arsipkan penetapan"
                              aria-label={`Arsipkan ${item.extracurricular}`}
                              className="p-1.5 rounded-lg hover:bg-amber-500/15 text-amber-600 dark:text-amber-400 cursor-pointer"
                            >
                              <Archive className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteCoach(item.id)}
                            title="Hapus catatan"
                            aria-label={`Hapus ${item.extracurricular}`}
                            className="p-1.5 rounded-lg hover:bg-red-500/15 text-red-600 dark:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {confirmClearOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface max-w-md w-full rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Kosongkan Semua Data Pembina Ekstrakurikuler?
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Seluruh penetapan dan riwayat pembina ekstrakurikuler ({assignments.length} catatan) akan dihapus permanen.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClearOpen(false);
                  onClearAll();
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold cursor-pointer"
              >
                Ya, Kosongkan Semua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
