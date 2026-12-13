import React from 'react';
import {
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  School,
  Settings,
  Shield,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AppDatabase, NavSection, UserAccount } from '../types';
import { computeAttendanceStats, computeGradeStats } from '../utils/calculations';

interface DashboardViewProps {
  db: AppDatabase;
  currentUser: UserAccount;
  onNavigate: (section: NavSection) => void;
  onMarkNotificationsRead: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  currentUser,
  onNavigate,
  onMarkNotificationsRead,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const activeStudents = db.students.filter((s) => s.status === 'Aktif');
  const activeTeachers = db.teachers.filter((t) => t.isActive);
  const homeroomCount = db.classes.filter((c) => Boolean(c.homeroomTeacherId)).length;

  const todayAttendance = db.attendance.filter((a) => a.date === today);
  const todayStats = computeAttendanceStats(todayAttendance);
  const overallStats = computeAttendanceStats(db.attendance);
  const gradeStats = computeGradeStats(db.grades);

  // Build 5-day attendance trend for SVG bar chart
  const uniqueDates = Array.from(new Set(db.attendance.map((a) => a.date))).sort().slice(-5);
  const attendanceTrend = uniqueDates.map((d) => {
    const dayRecords = db.attendance.filter((a) => a.date === d);
    const stats = computeAttendanceStats(dayRecords);
    return { date: d.slice(5), rate: stats.presentRate, count: dayRecords.length };
  });

  // Build subject average trend for SVG chart
  const subjectsWithGrades = Array.from(new Set(db.grades.map((g) => g.subject)));
  const subjectAverages = subjectsWithGrades.map((subj) => {
    const sGrades = db.grades.filter((g) => g.subject === subj);
    const sStats = computeGradeStats(sGrades);
    return { subject: subj, avg: sStats.average, passRate: sStats.passRate };
  });

  const unreadCount = db.notifications.filter((n) => !n.read).length;

  const isAdmin = currentUser.role === 'admin';
  const rawMenus: Array<{
    id: NavSection;
    label: string;
    desc: string;
    icon: React.ReactNode;
    visible: boolean;
  }> = [
    { id: 'school', label: 'Identitas Sekolah', desc: 'Profil & logo sekolah', icon: <School className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canManageSchool },
    { id: 'users', label: 'Data User & Akses', desc: 'Akun admin, guru & izin', icon: <Shield className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canManageUsers },
    { id: 'teachers', label: 'Data Guru', desc: 'Profil pendidik & mapel', icon: <UserCheck className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canManageTeachers },
    { id: 'classes', label: 'Data Kelas', desc: 'Tingkat, rombel & kapasitas', icon: <Layers className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canManageClasses },
    { id: 'homeroom', label: 'Wali Kelas', desc: 'Penetapan wali kelas aktif', icon: <UserCheck className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canManageClasses },
    { id: 'students', label: 'Data Siswa', desc: 'Induk siswa & riwayat', icon: <GraduationCap className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canManageStudents },
    { id: 'class-roster', label: 'Siswa Per Kelas', desc: 'Roster & pindah kelas', icon: <Users className="w-5 h-5" />, visible: true },
    { id: 'attendance', label: 'Absensi Sekali Klik', desc: 'Rekam kehadiran H/S/I/A/T', icon: <CalendarCheck className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canInputAttendance },
    { id: 'grades', label: 'Penilaian Siswa', desc: 'NH1-4, PTS, PAS & Rumus', icon: <ClipboardList className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canInputGrades },
    { id: 'import-export', label: 'Import & Export', desc: 'XLSX, CSV & Template', icon: <FileSpreadsheet className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canExportData },
    { id: 'lesson-docs', label: 'Perangkat Ajar', desc: 'Modul Ajar, Prota, RPP', icon: <BookOpen className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canManageDocs },
    { id: 'reports', label: 'Pusat Laporan', desc: 'Cetak PDF, Excel, Word', icon: <FileText className="w-5 h-5" />, visible: isAdmin || currentUser.permissions.canViewReports },
    { id: 'settings', label: 'Pengaturan', desc: 'Tema, backup & sinkron', icon: <Settings className="w-5 h-5" />, visible: true },
  ];
  const quickMenus = rawMenus.filter((m) => m.visible);

  return (
    <div className="space-y-6">
      {/* School Hero Summary */}
      <section className="glass-surface rounded-3xl p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
        <div className="flex items-center gap-4">
          <img
            src={db.school.logoUrl}
            alt={`Logo ${db.school.name}`}
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover bg-white p-1 border border-blue-200/70 dark:border-slate-700 shrink-0"
          />
          <div>
            <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
              {db.school.name} · Tahun Pelajaran {db.school.activeYear} · Semester {db.school.activeSemester}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-0.5">
              Selamat Datang, {currentUser.fullName}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Hak Akses: {currentUser.role === 'admin' ? 'Administrator Sekolah (Akses Penuh)' : 'Guru Mata Pelajaran / Wali Kelas'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Input Absensi Hari Ini
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="px-4 py-2.5 rounded-xl bg-white/80 dark:bg-slate-800/80 hover:bg-white text-slate-800 dark:text-slate-100 border border-slate-300/70 dark:border-slate-700 text-sm font-semibold transition-colors whitespace-nowrap"
          >
            Buka Pusat Laporan
          </button>
        </div>
      </section>

      {/* Primary KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Ringkasan Data Sekolah">
        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Jumlah Guru Aktif</p>
          <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {activeTeachers.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Total terdaftar: {db.teachers.length} guru
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Jumlah Siswa Aktif</p>
          <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {activeStudents.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            L: {activeStudents.filter((s) => s.gender === 'L').length} · P: {activeStudents.filter((s) => s.gender === 'P').length}
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Jumlah Kelas</p>
          <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {db.classes.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Tingkat X, XI & XII
          </p>
        </div>

        <div className="glass-surface rounded-2xl p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Jumlah Wali Kelas</p>
          <p className="font-mono text-3xl font-bold text-slate-900 dark:text-white mt-2 tabular-nums">
            {homeroomCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Periode {db.school.activeYear}
          </p>
        </div>
      </section>

      {/* Today Attendance Metrics */}
      <section className="glass-surface rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Statistik Kehadiran Siswa Hari Ini ({today})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Persentase kehadiran hari ini:{' '}
              <span className="font-mono font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
                {todayStats.total > 0 ? `${todayStats.presentRate}%` : `${overallStats.presentRate}% (Rekap Keseluruhan)`}
              </span>
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            Tercatat: {todayStats.total} siswa
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="rounded-xl p-3.5 bg-emerald-500/10 border border-emerald-500/20">
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Hadir (H)</p>
            <p className="font-mono text-2xl font-bold text-emerald-800 dark:text-emerald-200 mt-1 tabular-nums">
              {todayStats.H + todayStats.T}
            </p>
          </div>
          <div className="rounded-xl p-3.5 bg-amber-500/10 border border-amber-500/20">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-300">Sakit (S)</p>
            <p className="font-mono text-2xl font-bold text-amber-800 dark:text-amber-200 mt-1 tabular-nums">
              {todayStats.S}
            </p>
          </div>
          <div className="rounded-xl p-3.5 bg-sky-500/10 border border-sky-500/20">
            <p className="text-xs font-medium text-sky-700 dark:text-sky-300">Izin (I)</p>
            <p className="font-mono text-2xl font-bold text-sky-800 dark:text-sky-200 mt-1 tabular-nums">
              {todayStats.I}
            </p>
          </div>
          <div className="rounded-xl p-3.5 bg-red-500/10 border border-red-500/20">
            <p className="text-xs font-medium text-red-700 dark:text-red-300">Alpa (A)</p>
            <p className="font-mono text-2xl font-bold text-red-800 dark:text-red-200 mt-1 tabular-nums">
              {todayStats.A}
            </p>
          </div>
          <div className="rounded-xl p-3.5 bg-blue-500/10 border border-blue-500/20 col-span-2 sm:col-span-1">
            <p className="text-xs font-medium text-blue-700 dark:text-blue-300">Persentase</p>
            <p className="font-mono text-2xl font-bold text-blue-800 dark:text-blue-200 mt-1 tabular-nums">
              {todayStats.presentRate}%
            </p>
          </div>
        </div>
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-surface rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Grafik Kehadiran 5 Hari Terakhir
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Rata-rata {overallStats.presentRate}%
            </span>
          </div>
          <div className="h-48 flex items-end gap-4 pt-4">
            {attendanceTrend.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada data absensi.</p>
            ) : (
              attendanceTrend.map((item) => (
                <div key={item.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {item.rate}%
                  </span>
                  <div className="w-full max-w-[44px] bg-slate-200/70 dark:bg-slate-800 rounded-xl h-32 flex items-end overflow-hidden">
                    <div
                      className="w-full bg-gradient-to-t from-blue-700 to-sky-400 rounded-xl transition-all"
                      style={{ height: `${Math.max(8, item.rate)}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400">{item.date}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Perkembangan Nilai Mapel
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              Rata-rata {gradeStats.average} · Tuntas {gradeStats.passRate}%
            </span>
          </div>
          <div className="space-y-4 pt-2">
            {subjectAverages.length === 0 ? (
              <p className="text-sm text-slate-500">Belum ada nilai yang diinput.</p>
            ) : (
              subjectAverages.map((item) => (
                <div key={item.subject} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">{item.subject}</span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums">
                      Rata-rata {item.avg} · Ketuntasan {item.passRate}%
                    </span>
                  </div>
                  <div className="w-full h-3 rounded-full bg-slate-200/70 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-blue-600 to-cyan-400"
                      style={{ width: `${Math.min(100, item.avg)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Quick Access Menu */}
      <section className="space-y-3">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
          Akses Cepat Menu Aplikasi
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {quickMenus.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="glass-surface rounded-2xl p-4 text-left hover:scale-[1.01] hover:border-blue-400/60 transition-all group"
            >
              <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-700 dark:text-blue-300 flex items-center justify-center mb-3 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                {item.icon}
              </div>
              <p className="font-semibold text-sm text-slate-900 dark:text-white">{item.label}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Recent Activity & System Notifications */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-4">
            Aktivitas Terbaru
          </h2>
          <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
            {db.activityLogs.slice(0, 6).map((log) => (
              <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{log.action}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {log.actorName} · {log.module}
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-400 shrink-0 tabular-nums">
                  {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>Notifikasi Sistem ({unreadCount})</span>
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkNotificationsRead}
                className="text-xs font-semibold text-blue-700 dark:text-blue-300 hover:underline flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Tandai Semua Dibaca</span>
              </button>
            )}
          </div>
          <div className="space-y-3">
            {db.notifications.map((notif) => (
              <div
                key={notif.id}
                className={`rounded-xl p-3.5 border ${
                  notif.read
                    ? 'bg-slate-500/5 border-slate-300/40 dark:border-slate-700/50 opacity-75'
                    : 'bg-blue-500/10 border-blue-500/30'
                }`}
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{notif.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{notif.message}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
