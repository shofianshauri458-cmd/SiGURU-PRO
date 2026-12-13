import React from 'react';
import {
  Activity,
  ArrowUpRight,
  Bell,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Database,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  Moon,
  Palette,
  School,
  Settings,
  Shield,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import type { AppDatabase, AppThemeId, NavSection, UserAccount } from '../types';
import { computeDashboardSummary } from '../utils/calculations';
import { APP_THEMES, getAppTheme } from '../utils/themes';

interface DashboardViewProps {
  db: AppDatabase;
  currentUser: UserAccount;
  appTheme: AppThemeId;
  isDark: boolean;
  onChangeAppTheme: (theme: AppThemeId) => void;
  onToggleDark: () => void;
  onNavigate: (section: NavSection) => void;
  onMarkNotificationsRead: () => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  db,
  currentUser,
  appTheme,
  isDark,
  onChangeAppTheme,
  onToggleDark,
  onNavigate,
  onMarkNotificationsRead,
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const activeTeachers = db.teachers.filter((t) => t.isActive);
  const homeroomCount = db.classes.filter((c) => Boolean(c.homeroomTeacherId)).length;
  const activeThemeMeta = getAppTheme(appTheme);

  const {
    activeStudents,
    todayStats,
    overallStats,
    attendanceTrend,
    gradeStats,
    subjectAverages,
  } = computeDashboardSummary({
    students: db.students,
    attendance: db.attendance,
    grades: db.grades,
    today,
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
    { id: 'master-data', label: 'Master Data Sheets', desc: 'Satu Google Sheets HP & Laptop', icon: <Database className="w-5 h-5" />, visible: true },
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

  const maleCount = activeStudents.filter((s) => s.gender === 'L').length;
  const femaleCount = activeStudents.filter((s) => s.gender === 'P').length;
  const displayAttendanceRate =
    todayStats.total > 0
      ? `${todayStats.presentRate}%`
      : overallStats.total > 0
        ? `${overallStats.presentRate}% (Rekap Keseluruhan)`
        : '0%';

  return (
    <div className="space-y-6">
      {/* Glossy v4 Hero Command Surface */}
      <section className="glossy-v4-hero rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4 sm:gap-5">
            {db.school.logoUrl && (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl p-1.5 glossy-v4-well shrink-0 flex items-center justify-center">
                <img
                  src={db.school.logoUrl}
                  alt={`Logo ${db.school.name}`}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-xl object-cover bg-white"
                />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold theme-accent-text tracking-wide">
                {db.school.name} · Tahun Pelajaran {db.school.activeYear} · Semester {db.school.activeSemester}
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white mt-1 tracking-tight">
                Selamat Datang, {currentUser.fullName}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
                {currentUser.role === 'admin'
                  ? 'Administrator Sekolah · Akses Penuh Manajemen Akademik'
                  : 'Guru Mata Pelajaran / Wali Kelas'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="btn-theme-primary px-5 py-2.5 rounded-xl text-sm font-semibold flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <CalendarCheck className="w-4 h-4" />
              <span>Input Absensi Hari Ini</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="glossy-v4-well px-5 py-2.5 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-100 hover:brightness-105 transition-all flex items-center gap-2 whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-4 h-4 theme-accent-text" />
              <span>Buka Pusat Laporan</span>
            </button>
          </div>
        </div>

        {/* Glossy v4 Live Theme Switcher Bar */}
        <div className="relative z-10 pt-4 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
              <Palette className="w-3.5 h-3.5 theme-accent-text" />
              <span>Tema Tampilan:</span>
              <span className="text-slate-900 dark:text-white">{activeThemeMeta.name}</span>
            </span>
            <div className="flex items-center gap-2" role="radiogroup" aria-label="Pilih tema warna aplikasi">
              {APP_THEMES.map((theme) => {
                const selected = appTheme === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={`Tema ${theme.name}`}
                    title={theme.name}
                    onClick={() => onChangeAppTheme(theme.id)}
                    className={`w-6 h-6 rounded-full transition-transform cursor-pointer border border-white/80 dark:border-slate-700 shadow-sm ${
                      selected
                        ? 'scale-110 ring-2 ring-offset-2 ring-slate-800 dark:ring-white dark:ring-offset-slate-900'
                        : 'opacity-80 hover:opacity-100 hover:scale-105'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${theme.previewFrom}, ${theme.previewTo})`,
                    }}
                  />
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={onToggleDark}
              className="glossy-v4-well px-3 py-1.5 rounded-xl font-semibold flex items-center gap-1.5 hover:brightness-105 transition-all cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 theme-accent-text" />}
              <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="font-semibold theme-accent-text hover:underline whitespace-nowrap cursor-pointer"
            >
              Atur Tampilan
            </button>
          </div>
        </div>
      </section>

      {/* Glossy v4 Primary KPI Bento Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Ringkasan Data Sekolah">
        <div className="glossy-v4-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Guru Aktif</p>
            <span className="w-9 h-9 rounded-xl theme-icon-badge flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </span>
          </div>
          <p className="font-mono text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
            {activeTeachers.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-2.5 border-t border-slate-200/60 dark:border-white/10 tabular-nums">
            Total terdaftar: {db.teachers.length} guru
          </p>
        </div>

        <div className="glossy-v4-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Siswa Aktif</p>
            <span className="w-9 h-9 rounded-xl theme-icon-badge flex items-center justify-center shrink-0">
              <GraduationCap className="w-4 h-4" />
            </span>
          </div>
          <p className="font-mono text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
            {activeStudents.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-2.5 border-t border-slate-200/60 dark:border-white/10 tabular-nums">
            L: {maleCount} · P: {femaleCount}
          </p>
        </div>

        <div className="glossy-v4-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Jumlah Kelas</p>
            <span className="w-9 h-9 rounded-xl theme-icon-badge flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <p className="font-mono text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
            {db.classes.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-2.5 border-t border-slate-200/60 dark:border-white/10">
            Tingkat X, XI & XII
          </p>
        </div>

        <div className="glossy-v4-panel rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">Wali Kelas</p>
            <span className="w-9 h-9 rounded-xl theme-icon-badge flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="font-mono text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
            {homeroomCount}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-2.5 border-t border-slate-200/60 dark:border-white/10 tabular-nums">
            Periode {db.school.activeYear}
          </p>
        </div>
      </section>

      {/* Glossy v4 Today Attendance Metrics */}
      <section className="glossy-v4-panel rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Statistik Kehadiran Siswa Hari Ini ({today})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Persentase kehadiran:{' '}
              <span className="font-mono font-semibold theme-accent-text tabular-nums">
                {displayAttendanceRate}
              </span>
            </p>
          </div>
          <span className="text-xs font-mono text-slate-600 dark:text-slate-300 tabular-nums">
            Tercatat: {todayStats.total} siswa
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <div className="glossy-v4-well rounded-2xl p-4">
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">Hadir (H)</p>
            <p className="font-mono text-2xl font-bold text-emerald-800 dark:text-emerald-200 mt-1.5 tabular-nums">
              {todayStats.H + todayStats.T}
            </p>
          </div>
          <div className="glossy-v4-well rounded-2xl p-4">
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">Sakit (S)</p>
            <p className="font-mono text-2xl font-bold text-amber-800 dark:text-amber-200 mt-1.5 tabular-nums">
              {todayStats.S}
            </p>
          </div>
          <div className="glossy-v4-well rounded-2xl p-4">
            <p className="text-xs font-semibold text-sky-700 dark:text-sky-300">Izin (I)</p>
            <p className="font-mono text-2xl font-bold text-sky-800 dark:text-sky-200 mt-1.5 tabular-nums">
              {todayStats.I}
            </p>
          </div>
          <div className="glossy-v4-well rounded-2xl p-4">
            <p className="text-xs font-semibold text-rose-700 dark:text-rose-300">Alpa (A)</p>
            <p className="font-mono text-2xl font-bold text-rose-800 dark:text-rose-200 mt-1.5 tabular-nums">
              {todayStats.A}
            </p>
          </div>
          <div className="glossy-v4-well rounded-2xl p-4 col-span-2 sm:col-span-1">
            <p className="text-xs font-semibold theme-accent-text">Persentase</p>
            <p className="font-mono text-2xl font-bold text-slate-900 dark:text-white mt-1.5 tabular-nums">
              {todayStats.presentRate}%
            </p>
          </div>
        </div>
      </section>

      {/* Glossy v4 Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glossy-v4-panel rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Grafik Kehadiran 5 Hari Terakhir
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              Rata-rata {overallStats.presentRate}%
            </span>
          </div>
          <div className="h-52 flex items-end gap-4 pt-4">
            {attendanceTrend.length === 0 ? (
              <div className="w-full h-full flex flex-col items-center justify-center text-center gap-3 py-6">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Belum ada data absensi untuk ditampilkan pada grafik.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('attendance')}
                  className="glossy-v4-well px-4 py-2 rounded-xl text-xs font-semibold theme-accent-text hover:brightness-105 cursor-pointer"
                >
                  Catat Absensi Sekarang
                </button>
              </div>
            ) : (
              attendanceTrend.map((item) => (
                <div key={item.date} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="text-xs font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                    {item.rate}%
                  </span>
                  <div className="w-full max-w-[48px] glossy-v4-well rounded-xl h-32 p-1 flex items-end overflow-hidden">
                    <div
                      className="w-full glossy-v4-bar-vertical rounded-lg transition-all duration-300"
                      style={{ height: `${Math.max(10, item.rate)}%` }}
                    />
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {item.date}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="glossy-v4-panel rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Perkembangan Nilai Mapel
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap shrink-0">
              Rata-rata {gradeStats.average} · Tuntas {gradeStats.passRate}%
            </span>
          </div>
          <div className="space-y-4 pt-1 flex-1 flex flex-col justify-center">
            {subjectAverages.length === 0 ? (
              <div className="w-full flex flex-col items-center justify-center text-center gap-3 py-8">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Belum ada nilai yang diinput untuk mata pelajaran apa pun.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('grades')}
                  className="glossy-v4-well px-4 py-2 rounded-xl text-xs font-semibold theme-accent-text hover:brightness-105 cursor-pointer"
                >
                  Input Penilaian Siswa
                </button>
              </div>
            ) : (
              subjectAverages.map((item) => (
                <div key={item.subject} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                      {item.subject}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-300 tabular-nums shrink-0">
                      Rata-rata {item.avg} · Tuntas {item.passRate}%
                    </span>
                  </div>
                  <div className="w-full h-3.5 rounded-full glossy-v4-well p-0.5 overflow-hidden">
                    <div
                      className="h-full rounded-full glossy-v4-bar transition-all duration-300"
                      style={{ width: `${Math.min(100, item.avg)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

      {/* Glossy v4 Quick Access Menu */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Akses Cepat Menu Aplikasi
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {quickMenus.length} modul tersedia
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
          {quickMenus.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="glossy-v4-tile rounded-2xl p-4 text-left group cursor-pointer flex flex-col justify-between gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="w-10 h-10 rounded-xl theme-icon-badge flex items-center justify-center shrink-0">
                  {item.icon}
                </div>
                <ArrowUpRight className="w-4 h-4 text-slate-400 opacity-0 group-hover:opacity-100 theme-accent-text transition-opacity" />
              </div>
              <div>
                <p className="font-semibold text-sm text-slate-900 dark:text-white">{item.label}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{item.desc}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Glossy v4 Activity & Notifications Split */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glossy-v4-panel rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Activity className="w-5 h-5 theme-accent-text" />
              <span>Aktivitas Terbaru</span>
            </h2>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              {Math.min(6, db.activityLogs.length)} catatan terakhir
            </span>
          </div>
          {db.activityLogs.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              Belum ada aktivitas yang tercatat.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/10">
              {db.activityLogs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-3 flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{log.action}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {log.actorName} · {log.module}
                    </p>
                  </div>
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                    {new Date(log.createdAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="glossy-v4-panel rounded-2xl p-6">
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Bell className="w-5 h-5 theme-accent-text" />
              <span>Notifikasi Sistem ({unreadCount})</span>
            </h2>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkNotificationsRead}
                className="text-xs font-semibold theme-accent-text hover:underline flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Tandai Semua Dibaca</span>
              </button>
            )}
          </div>
          {db.notifications.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400 py-4">
              Tidak ada notifikasi baru saat ini.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/70 dark:divide-white/10">
              {db.notifications.slice(0, 6).map((notif) => (
                <div
                  key={notif.id}
                  className={`py-3.5 transition-opacity ${notif.read ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{notif.title}</p>
                    {!notif.read && (
                      <span className="text-[11px] font-semibold theme-accent-text shrink-0">
                        Baru
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{notif.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
