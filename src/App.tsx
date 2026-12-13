import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  CalendarCheck,
  Check,
  ClipboardList,
  Database,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Palette,
  RefreshCw,
  School,
  Settings,
  Shield,
  Sun,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { AttendanceView } from './components/AttendanceView';
import { AuthScreen } from './components/AuthScreen';
import { ClassRosterView } from './components/ClassRosterView';
import { ClassesAndHomeroomView } from './components/ClassesAndHomeroomView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GradesView } from './components/GradesView';
import { ImportExportView } from './components/ImportExportView';
import { LessonDocsView } from './components/LessonDocsView';
import { MasterDataView } from './components/MasterDataView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportsCenterView } from './components/ReportsCenterView';
import { SchoolIdentityView } from './components/SchoolIdentityView';
import { SettingsView } from './components/SettingsView';
import { StudentsView } from './components/StudentsView';
import { TeachersView } from './components/TeachersView';
import { UsersView } from './components/UsersView';
import { useAppDatabase } from './hooks/useAppDatabase';
import type { NavSection } from './types';
import { APP_THEMES, getAppTheme } from './utils/themes';
import {
  assignHomeroomTeacher,
  extractUniqueTeacherSubjects,
  hasAnyGradeScore,
  mergeMissingTeacherSubjects,
  pruneUserAllowedSubjects,
  recalculateAllGrades,
  syncSubjectsWithTeachers,
  upsertAttendanceBatch,
} from './utils/calculations';
import { NAV_LABELS, peekBackTarget, popNavHistory, pushNavHistory } from './utils/navigation';

function GuruAdminProApp() {
  const {
    db,
    updateDb,
    currentUser,
    loginUser,
    logoutUser,
    isDark,
    setIsDark,
    appTheme,
    setAppTheme,
    isOnline,
    syncConflicts,
    simulateConflict,
    resolveConflict,
    runSyncNow,
    restoreDatabase,
    resetToSeed,
    toast,
    notify,
  } = useAppDatabase();

  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [navHistory, setNavHistory] = useState<NavSection[]>([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [themePopoverOpen, setThemePopoverOpen] = useState(false);
  const themePopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!themePopoverOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (themePopoverRef.current && !themePopoverRef.current.contains(event.target as Node)) {
        setThemePopoverOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [themePopoverOpen]);

  if (!currentUser) {
    return (
      <AuthScreen
        db={db}
        isDark={isDark}
        appTheme={appTheme}
        onToggleTheme={() => setIsDark((p) => !p)}
        onChangeAppTheme={setAppTheme}
        onLoginSuccess={(user, remember) => {
          loginUser(user, remember);
          setActiveNav('dashboard');
          setNavHistory([]);
          notify(`Selamat datang, ${user.fullName}`);
        }}
        onRegisterUser={(newUser) => {
          updateDb(
            (prev) => ({
              ...prev,
              users: [newUser, ...prev.users],
              notifications: [
                {
                  id: `NOTIF-${Date.now()}`,
                  title: 'Pendaftaran Akun Guru Baru',
                  message: `${newUser.fullName} menunggu persetujuan Admin.`,
                  level: 'warning',
                  read: false,
                  createdAt: new Date().toISOString(),
                },
                ...prev.notifications,
              ],
            }),
            { module: 'Autentikasi', action: `Registrasi akun baru: ${newUser.fullName}`, type: 'auth' }
          );
        }}
        onResetPasswordRequest={(userId, passwordHash, passwordSalt) => {
          updateDb(
            (prev) => ({
              ...prev,
              users: prev.users.map((u) =>
                u.id === userId ? { ...u, passwordHash, passwordSalt, updatedAt: new Date().toISOString() } : u
              ),
            }),
            { module: 'Autentikasi', action: 'Reset kata sandi akun pengguna', type: 'auth' }
          );
        }}
      />
    );
  }

  const isAdmin = currentUser.role === 'admin';

  const navItems: Array<{ id: NavSection; label: string; icon: React.ReactNode; visible: boolean }> = [
    { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, visible: true },
    { id: 'master-data', label: 'Master Data Sheets', icon: <Database className="w-4 h-4" />, visible: true },
    { id: 'school', label: 'Identitas Sekolah', icon: <School className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canManageSchool },
    { id: 'users', label: 'Data User & Akses', icon: <Shield className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canManageUsers },
    { id: 'teachers', label: 'Data Guru', icon: <UserCheck className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canManageTeachers },
    { id: 'classes', label: 'Data Kelas', icon: <Layers className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canManageClasses },
    { id: 'homeroom', label: 'Wali Kelas', icon: <UserCheck className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canManageClasses },
    { id: 'students', label: 'Data Siswa', icon: <GraduationCap className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canManageStudents },
    { id: 'class-roster', label: 'Siswa Per Kelas', icon: <Users className="w-4 h-4" />, visible: true },
    { id: 'attendance', label: 'Absensi Sekali Klik', icon: <CalendarCheck className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canInputAttendance },
    { id: 'grades', label: 'Penilaian Siswa', icon: <ClipboardList className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canInputGrades },
    { id: 'import-export', label: 'Import & Export', icon: <FileSpreadsheet className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canExportData },
    { id: 'lesson-docs', label: 'Perangkat Ajar', icon: <BookOpen className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canManageDocs },
    { id: 'reports', label: 'Pusat Laporan', icon: <FileText className="w-4 h-4" />, visible: isAdmin || currentUser.permissions.canViewReports },
    { id: 'settings', label: 'Pengaturan', icon: <Settings className="w-4 h-4" />, visible: true },
  ];

  const visibleNavItems = navItems.filter((item) => item.visible);
  const visibleIdSet = new Set<NavSection>(visibleNavItems.map((item) => item.id));
  const backTarget = peekBackTarget(navHistory, activeNav, visibleIdSet);

  const scrollTopSafe = () => {
    if (typeof window === 'undefined') return;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
  };

  const navigateTo = (section: NavSection) => {
    if (section !== activeNav) {
      setNavHistory((prev) => pushNavHistory(prev, activeNav, section));
      setActiveNav(section);
      scrollTopSafe();
    }
    setMobileMenuOpen(false);
  };

  const goBack = () => {
    const { target, nextHistory } = popNavHistory(navHistory, activeNav, visibleIdSet);
    if (!target) return;
    setNavHistory(nextHistory);
    setActiveNav(target);
    setMobileMenuOpen(false);
    scrollTopSafe();
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 glass-sidebar z-30 no-print">
        <div className="p-5 flex items-center gap-3 border-b border-slate-200/70 dark:border-slate-700/60">
          {db.school.logoUrl && (
            <img
              src={db.school.logoUrl}
              alt={`Logo ${db.school.name}`}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-xl object-cover bg-white p-0.5 border border-blue-200/70 shrink-0"
            />
          )}
          <div className="min-w-0">
            <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
              GURU ADMIN PRO
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {db.school.name}
            </p>
          </div>
        </div>

        <nav aria-label="Menu Utama" className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center gap-3 transition-all whitespace-nowrap cursor-pointer ${
                activeNav === item.id
                  ? 'nav-item-active'
                  : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
              }`}
            >
              {item.icon}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2">
          <div className="px-3 py-2 rounded-xl bg-white/50 dark:bg-slate-900/50 text-xs">
            <p className="font-semibold text-slate-900 dark:text-white truncate">{currentUser.fullName}</p>
            <p className="text-slate-500 dark:text-slate-400">
              {currentUser.role === 'admin' ? 'Administrator' : 'Guru'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            className="w-full px-3.5 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar Sesi</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-950/50 backdrop-blur-sm flex">
          <div className="w-72 max-w-[85vw] glass-sidebar h-full flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200/70 dark:border-slate-700/60">
              <span className="font-display font-bold text-base text-slate-900 dark:text-white">
                GURU ADMIN PRO
              </span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} aria-label="Tutup menu" className="p-1.5 rounded-lg">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav aria-label="Menu Mobile" className="flex-1 overflow-y-auto py-3 space-y-1">
              {visibleNavItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  className={`w-full px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold flex items-center gap-3 ${
                    activeNav === item.id
                      ? 'nav-item-active'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-800/60'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setLogoutConfirmOpen(true);
              }}
              className="mt-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold text-red-600 bg-red-500/10 flex items-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar Sesi</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Clean 3-Zone Top Bar */}
        <header className="sticky top-0 z-20 glass-surface border-b border-white/60 dark:border-slate-700/60 px-4 sm:px-8 py-3 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu navigasi"
              className="lg:hidden p-2 rounded-xl hover:bg-white/60 dark:hover:bg-slate-800/60"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-semibold text-sm sm:text-base text-slate-900 dark:text-white truncate">
              {visibleNavItems.find((i) => i.id === activeNav)?.label ?? 'Dashboard'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact onOpenDeploymentGuide={() => navigateTo('settings')} />
            <button
              type="button"
              onClick={runSyncNow}
              aria-label="Sinkronkan data sekarang"
              className="px-3 py-2 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 theme-accent-text" />
              <span className="hidden sm:inline">{isOnline ? 'Sinkron' : 'Offline'}</span>
            </button>

            <div className="relative" ref={themePopoverRef}>
              <button
                type="button"
                onClick={() => setThemePopoverOpen((p) => !p)}
                aria-label="Pilih tema aplikasi"
                aria-expanded={themePopoverOpen}
                title={`Tema: ${getAppTheme(appTheme).name}`}
                className="px-2.5 py-2 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Palette className="w-4 h-4 theme-accent-text" />
                <span className="hidden md:inline text-slate-700 dark:text-slate-200">Tema</span>
              </button>

              {themePopoverOpen && (
                <div className="absolute right-0 mt-2 w-64 glossy-v4-panel rounded-2xl p-3.5 z-40 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-white">Tema Aplikasi</span>
                    <button
                      type="button"
                      onClick={() => setIsDark((p) => !p)}
                      className="text-[11px] font-semibold theme-accent-text hover:underline cursor-pointer"
                    >
                      {isDark ? 'Mode Terang' : 'Mode Gelap'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {APP_THEMES.map((theme) => {
                      const active = appTheme === theme.id;
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => {
                            setAppTheme(theme.id);
                            setThemePopoverOpen(false);
                          }}
                          className={`w-full px-2.5 py-2 rounded-xl text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                            active
                              ? 'theme-accent-soft border font-semibold'
                              : 'hover:bg-white/60 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-4 h-4 rounded-full shrink-0 border border-white/80 shadow-sm"
                              style={{
                                background: `linear-gradient(135deg, ${theme.previewFrom}, ${theme.previewTo})`,
                              }}
                            />
                            <span className="truncate">{theme.name}</span>
                          </span>
                          {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsDark((p) => !p)}
              aria-label={isDark ? 'Ganti ke Mode Terang' : 'Ganti ke Mode Gelap'}
              className="p-2 rounded-xl bg-white/70 dark:bg-slate-800/70 border border-slate-300/60 dark:border-slate-700 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 theme-accent-text" />}
            </button>
            <button
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              aria-label="Logout"
              className="lg:hidden p-2 rounded-xl bg-red-500/10 text-red-600"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>
        <OfflineIndicator />

        <main className="flex-1 p-4 sm:p-8 pb-24 max-w-7xl w-full mx-auto">
          {activeNav === 'dashboard' && (
            <DashboardView
              db={db}
              currentUser={currentUser}
              appTheme={appTheme}
              isDark={isDark}
              onChangeAppTheme={setAppTheme}
              onToggleDark={() => setIsDark((p) => !p)}
              onNavigate={navigateTo}
              onMarkNotificationsRead={() => {
                updateDb((prev) => ({
                  ...prev,
                  notifications: prev.notifications.map((n) => ({ ...n, read: true })),
                }));
                notify('Semua notifikasi ditandai sudah dibaca.', 'info');
              }}
            />
          )}

          {activeNav === 'school' && (
            <SchoolIdentityView
              school={db.school}
              canEdit={isAdmin || currentUser.permissions.canManageSchool}
              onSave={(updatedSchool) => {
                updateDb(
                  (prev) => ({ ...prev, school: updatedSchool }),
                  { module: 'Identitas Sekolah', action: `Memperbarui profil ${updatedSchool.name}` }
                );
                notify('Identitas sekolah berhasil diperbarui.');
              }}
            />
          )}

          {activeNav === 'users' && (
            <UsersView
              users={db.users}
              classes={db.classes}
              subjects={db.school.subjects}
              activityLogs={db.activityLogs}
              currentUser={currentUser}
              onAddUser={(u) => {
                updateDb(
                  (prev) => ({ ...prev, users: [u, ...prev.users] }),
                  { module: 'Data User', action: `Menambah user ${u.fullName} (${u.role})` }
                );
                notify(`Pengguna ${u.fullName} berhasil ditambahkan.`);
              }}
              onUpdateUser={(u) => {
                updateDb(
                  (prev) => ({ ...prev, users: prev.users.map((x) => (x.id === u.id ? u : x)) }),
                  { module: 'Data User', action: `Memperbarui akun & hak akses ${u.fullName}` }
                );
                notify(`Data akun ${u.fullName} diperbarui.`);
              }}
              onDeleteUser={(uid) => {
                updateDb(
                  (prev) => ({ ...prev, users: prev.users.filter((x) => x.id !== uid) }),
                  { module: 'Data User', action: 'Menghapus / menolak pendaftaran pengguna' }
                );
                notify('Pengguna dihapus.', 'info');
              }}
            />
          )}

          {activeNav === 'teachers' && (
            <TeachersView
              teachers={db.teachers}
              school={db.school}
              canEdit={isAdmin || currentUser.permissions.canManageTeachers}
              onAdd={(teacher) => {
                updateDb(
                  (prev) => {
                    const nextTeachers = [teacher, ...prev.teachers];
                    const nextSubjects = syncSubjectsWithTeachers({
                      currentSubjects: prev.school.subjects,
                      prevTeachers: prev.teachers,
                      nextTeachers,
                    });
                    return {
                      ...prev,
                      teachers: nextTeachers,
                      school: {
                        ...prev.school,
                        subjects: nextSubjects,
                        version: prev.school.version + 1,
                        updatedAt: new Date().toISOString(),
                      },
                    };
                  },
                  { module: 'Data Guru', action: `Menambah guru ${teacher.fullName} (${teacher.subject})` }
                );
                notify(`Guru ${teacher.fullName} berhasil ditambahkan.`);
              }}
              onUpdate={(teacher) => {
                updateDb(
                  (prev) => {
                    const nextTeachers = prev.teachers.map((t) => (t.id === teacher.id ? teacher : t));
                    const nextSubjects = syncSubjectsWithTeachers({
                      currentSubjects: prev.school.subjects,
                      prevTeachers: prev.teachers,
                      nextTeachers,
                    });
                    return {
                      ...prev,
                      teachers: nextTeachers,
                      school: {
                        ...prev.school,
                        subjects: nextSubjects,
                        version: prev.school.version + 1,
                        updatedAt: new Date().toISOString(),
                      },
                      users: pruneUserAllowedSubjects(prev.users, nextSubjects),
                    };
                  },
                  { module: 'Data Guru', action: `Memperbarui data guru ${teacher.fullName} (${teacher.subject})` }
                );
                notify(`Data guru ${teacher.fullName} diperbarui.`);
              }}
              onDelete={(id) => {
                updateDb(
                  (prev) => {
                    const now = new Date().toISOString();
                    const nextTeachers = prev.teachers.filter((t) => t.id !== id);
                    const nextSubjects = syncSubjectsWithTeachers({
                      currentSubjects: prev.school.subjects,
                      prevTeachers: prev.teachers,
                      nextTeachers,
                    });
                    return {
                      ...prev,
                      teachers: nextTeachers,
                      classes: prev.classes.map((c) =>
                        c.homeroomTeacherId === id ? { ...c, homeroomTeacherId: '', updatedAt: now } : c
                      ),
                      waliKelasHistory: prev.waliKelasHistory.map((w) =>
                        w.teacherId === id && w.isActive ? { ...w, isActive: false, endedAt: now } : w
                      ),
                      school: {
                        ...prev.school,
                        subjects: nextSubjects,
                        version: prev.school.version + 1,
                        updatedAt: now,
                      },
                      users: pruneUserAllowedSubjects(prev.users, nextSubjects),
                    };
                  },
                  { module: 'Data Guru', action: `Menghapus data guru (${id})` }
                );
                notify('Data guru & daftar mata pelajaran diperbarui.', 'info');
              }}
              onClearAll={() => {
                updateDb(
                  (prev) => {
                    const now = new Date().toISOString();
                    return {
                      ...prev,
                      teachers: [],
                      classes: prev.classes.map((c) => ({ ...c, homeroomTeacherId: '', updatedAt: now })),
                      waliKelasHistory: prev.waliKelasHistory.map((w) =>
                        w.isActive ? { ...w, isActive: false, endedAt: now } : w
                      ),
                      school: {
                        ...prev.school,
                        subjects: [],
                        version: prev.school.version + 1,
                        updatedAt: now,
                      },
                      users: pruneUserAllowedSubjects(prev.users, []),
                    };
                  },
                  { module: 'Data Guru', action: 'Mengosongkan seluruh data guru dan mata pelajaran terkait' }
                );
                notify('Seluruh data guru dan daftar mapel lama telah dikosongkan.', 'info');
              }}
            />
          )}

          {(activeNav === 'classes' || activeNav === 'homeroom') && (
            <ClassesAndHomeroomView
              mode={activeNav === 'homeroom' ? 'homeroom' : 'classes'}
              classes={db.classes}
              teachers={db.teachers}
              students={db.students}
              waliKelasHistory={db.waliKelasHistory}
              school={db.school}
              canEdit={isAdmin || currentUser.permissions.canManageClasses}
              onAddClass={(cls) => {
                const trimmed = cls.name.trim();
                const label = /^kelas\s+/i.test(trimmed) ? trimmed : `Kelas ${trimmed}`;
                updateDb(
                  (prev) => ({ ...prev, classes: [...prev.classes, cls] }),
                  { module: 'Data Kelas', action: `Menambah ${label}` }
                );
                notify(`${label} berhasil ditambahkan.`);
              }}
              onUpdateClass={(cls) => {
                const trimmed = cls.name.trim();
                const label = /^kelas\s+/i.test(trimmed) ? trimmed : `Kelas ${trimmed}`;
                updateDb(
                  (prev) => ({ ...prev, classes: prev.classes.map((c) => (c.id === cls.id ? cls : c)) }),
                  { module: 'Data Kelas', action: `Memperbarui ${label}` }
                );
                notify(`${label} diperbarui.`);
              }}
              onDeleteClass={(classId) => {
                updateDb(
                  (prev) => ({ ...prev, classes: prev.classes.filter((c) => c.id !== classId) }),
                  { module: 'Data Kelas', action: `Menghapus kelas (${classId})` }
                );
                notify('Kelas dihapus.', 'info');
              }}
              onAssignHomeroom={(params) => {
                updateDb(
                  (prev) => {
                    const next = assignHomeroomTeacher(prev.classes, prev.waliKelasHistory, params);
                    return { ...prev, classes: next.classes, waliKelasHistory: next.history };
                  },
                  { module: 'Wali Kelas', action: `Menetapkan wali kelas untuk ${params.academicYear} ${params.semester}` }
                );
                notify('Penetapan wali kelas aktif berhasil disimpan.');
              }}
            />
          )}

          {activeNav === 'students' && (
            <StudentsView
              students={db.students}
              classes={db.classes}
              school={db.school}
              canEdit={isAdmin || currentUser.permissions.canManageStudents}
              onAdd={(student) => {
                updateDb(
                  (prev) => ({ ...prev, students: [student, ...prev.students] }),
                  { module: 'Data Siswa', action: `Menambah siswa ${student.fullName} (${student.id})` }
                );
                notify(`Siswa ${student.fullName} berhasil disimpan.`);
              }}
              onUpdate={(student) => {
                updateDb(
                  (prev) => ({ ...prev, students: prev.students.map((s) => (s.id === student.id ? student : s)) }),
                  { module: 'Data Siswa', action: `Memperbarui data siswa ${student.fullName}` }
                );
                notify(`Data siswa ${student.fullName} diperbarui.`);
              }}
              onDelete={(id) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    students: prev.students.filter((s) => s.id !== id),
                    attendance: prev.attendance.filter((a) => a.studentId !== id),
                    grades: prev.grades.filter((g) => g.studentId !== id),
                  }),
                  { module: 'Data Siswa', action: `Menghapus siswa (${id})` }
                );
                notify('Data siswa dihapus.', 'info');
              }}
              onClearAll={() => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    students: [],
                    attendance: [],
                    grades: [],
                  }),
                  { module: 'Data Siswa', action: 'Mengosongkan seluruh data siswa' }
                );
                notify('Seluruh data siswa dan rekapan terkait dikosongkan.', 'info');
              }}
            />
          )}

          {activeNav === 'class-roster' && (
            <ClassRosterView
              classes={db.classes}
              students={db.students}
              canEdit={isAdmin || currentUser.permissions.canManageStudents}
              onUpdateStudent={(student) => {
                updateDb(
                  (prev) => ({ ...prev, students: prev.students.map((s) => (s.id === student.id ? student : s)) }),
                  { module: 'Siswa Per Kelas', action: `Memperbarui rombel siswa ${student.fullName}` }
                );
                notify(`Rombel siswa ${student.fullName} diperbarui.`);
              }}
            />
          )}

          {activeNav === 'attendance' && (
            <AttendanceView
              classes={db.classes}
              students={db.students}
              attendance={db.attendance}
              school={db.school}
              currentUser={currentUser}
              onSaveBatch={(items) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    attendance: upsertAttendanceBatch(prev.attendance, items),
                  }),
                  { module: 'Absensi Siswa', action: `Menyimpan absensi ${items.length} siswa (${items[0]?.date ?? ''})` }
                );
                notify(`Absensi ${items.length} siswa berhasil disimpan.`);
              }}
            />
          )}

          {activeNav === 'grades' && (
            <GradesView
              classes={db.classes}
              students={db.students}
              teachers={db.teachers}
              grades={db.grades}
              school={db.school}
              currentUser={currentUser}
              onSaveGrades={(records) => {
                updateDb(
                  (prev) => {
                    const map = new Map(prev.grades.map((g) => [g.id, g]));
                    for (const rec of records) {
                      if (hasAnyGradeScore(rec)) map.set(rec.id, rec);
                      else map.delete(rec.id);
                    }
                    return { ...prev, grades: Array.from(map.values()) };
                  },
                  { module: 'Penilaian Siswa', action: `Menyimpan ${records.length} nilai mapel ${records[0]?.subject ?? ''}` }
                );
                notify(`${records.length} data nilai berhasil disimpan.`);
              }}
              onClearAllGrades={() => {
                updateDb(
                  (prev) => ({ ...prev, grades: [] }),
                  { module: 'Penilaian Siswa', action: 'Mengosongkan seluruh data nilai siswa' }
                );
                notify('Seluruh data nilai siswa dikosongkan.', 'info');
              }}
              onUpdateFormula={(formula) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    school: { ...prev.school, gradingFormula: formula, version: prev.school.version + 1, updatedAt: new Date().toISOString() },
                    grades: recalculateAllGrades(prev.grades, formula),
                  }),
                  { module: 'Penilaian Siswa', action: `Mengubah rumus nilai akhir (Harian ${formula.dailyWeight}%, PTS ${formula.ptsWeight}%, PAS ${formula.pasWeight}%)` }
                );
                notify('Rumus nilai diperbarui dan seluruh nilai dihitung ulang.');
              }}
            />
          )}

          {activeNav === 'lesson-docs' && (
            <LessonDocsView
              documents={db.lessonDocuments}
              teachers={db.teachers}
              school={db.school}
              currentUser={currentUser}
              onAdd={(doc) => {
                updateDb(
                  (prev) => ({ ...prev, lessonDocuments: [doc, ...prev.lessonDocuments] }),
                  { module: 'Perangkat Pembelajaran', action: `Menambah ${doc.category}: ${doc.title}` }
                );
                notify('Dokumen perangkat pembelajaran disimpan.');
              }}
              onUpdate={(doc) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    lessonDocuments: prev.lessonDocuments.map((d) => (d.id === doc.id ? doc : d)),
                  }),
                  { module: 'Perangkat Pembelajaran', action: `Memperbarui ${doc.title}` }
                );
                notify('Dokumen diperbarui.');
              }}
              onDelete={(id) => {
                updateDb(
                  (prev) => ({ ...prev, lessonDocuments: prev.lessonDocuments.filter((d) => d.id !== id) }),
                  { module: 'Perangkat Pembelajaran', action: `Menghapus dokumen (${id})` }
                );
                notify('Dokumen dihapus.', 'info');
              }}
            />
          )}

          {activeNav === 'reports' && <ReportsCenterView db={db} currentUser={currentUser} />}

          {activeNav === 'master-data' && (
            <MasterDataView
              db={db}
              currentUser={currentUser}
              isOnline={isOnline}
              onRestoreJson={restoreDatabase}
              onSyncLogged={(action) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    lastSyncedAt: new Date().toISOString(),
                    pendingSyncCount: 0,
                  }),
                  { module: 'Master Data Sheets', action, type: 'sync' }
                );
              }}
              notify={notify}
            />
          )}

          {activeNav === 'import-export' && (
            <ImportExportView
              db={db}
              canWrite={isAdmin || currentUser.permissions.canExportData}
              onCommitStudents={(newStudents) => {
                updateDb(
                  (prev) => ({ ...prev, students: [...newStudents, ...prev.students] }),
                  { module: 'Import Data', action: `Mengimpor ${newStudents.length} siswa baru via Excel/CSV` }
                );
                notify(`${newStudents.length} siswa berhasil diimpor.`);
              }}
              onCommitTeachers={(newTeachers) => {
                updateDb(
                  (prev) => {
                    const nextTeachers = [...newTeachers, ...prev.teachers];
                    const nextSubjects = syncSubjectsWithTeachers({
                      currentSubjects: prev.school.subjects,
                      prevTeachers: prev.teachers,
                      nextTeachers,
                    });
                    return {
                      ...prev,
                      teachers: nextTeachers,
                      school: {
                        ...prev.school,
                        subjects: nextSubjects,
                        version: prev.school.version + 1,
                        updatedAt: new Date().toISOString(),
                      },
                    };
                  },
                  { module: 'Import Data', action: `Mengimpor ${newTeachers.length} guru baru via Excel/CSV` }
                );
                notify(`${newTeachers.length} guru berhasil diimpor & daftar mapel disinkronkan.`);
              }}
              onCommitClasses={(newClasses) => {
                updateDb(
                  (prev) => ({ ...prev, classes: [...prev.classes, ...newClasses] }),
                  { module: 'Import Data', action: `Mengimpor ${newClasses.length} kelas baru via Excel/CSV` }
                );
                notify(`${newClasses.length} kelas berhasil diimpor.`);
              }}
              onCommitGrades={(newGrades) => {
                updateDb(
                  (prev) => {
                    const map = new Map(prev.grades.map((g) => [g.id, g]));
                    for (const g of newGrades) map.set(g.id, g);
                    const nextSubjects = mergeMissingTeacherSubjects(
                      prev.school.subjects,
                      newGrades.map((g) => ({ subject: g.subject }))
                    );
                    return {
                      ...prev,
                      grades: Array.from(map.values()),
                      school: {
                        ...prev.school,
                        subjects: nextSubjects,
                        updatedAt: new Date().toISOString(),
                      },
                    };
                  },
                  { module: 'Import Data', action: `Mengimpor ${newGrades.length} nilai siswa via Excel/CSV` }
                );
                notify(`${newGrades.length} nilai berhasil diimpor.`);
              }}
              onCommitAttendance={(mergedAttendance) => {
                updateDb(
                  (prev) => ({ ...prev, attendance: mergedAttendance }),
                  { module: 'Import Data', action: 'Mengimpor rekaman absensi via Excel/CSV' }
                );
                notify('Data absensi berhasil diimpor.');
              }}
            />
          )}

          {activeNav === 'settings' && (
            <SettingsView
              db={db}
              currentUser={currentUser}
              isDark={isDark}
              appTheme={appTheme}
              isOnline={isOnline}
              syncConflicts={syncConflicts}
              onToggleTheme={() => setIsDark((p) => !p)}
              onChangeAppTheme={setAppTheme}
              onSyncNow={runSyncNow}
              onOpenMasterData={() => navigateTo('master-data')}
              onSimulateConflict={simulateConflict}
              onResolveConflict={resolveConflict}
              onRestoreJson={restoreDatabase}
              onResetSeed={resetToSeed}
              onUpdateSubjects={(subjects) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    school: {
                      ...prev.school,
                      subjects,
                      version: prev.school.version + 1,
                      updatedAt: new Date().toISOString(),
                    },
                    users: pruneUserAllowedSubjects(prev.users, subjects),
                  }),
                  { module: 'Pengaturan', action: 'Memperbarui daftar mata pelajaran' }
                );
                notify('Daftar mata pelajaran disimpan.');
              }}
              onSyncSubjectsFromTeachers={() => {
                updateDb(
                  (prev) => {
                    const synced = extractUniqueTeacherSubjects(prev.teachers);
                    return {
                      ...prev,
                      school: {
                        ...prev.school,
                        subjects: synced,
                        version: prev.school.version + 1,
                        updatedAt: new Date().toISOString(),
                      },
                      users: pruneUserAllowedSubjects(prev.users, synced),
                    };
                  },
                  { module: 'Pengaturan', action: 'Menyelaraskan daftar mata pelajaran dengan data guru terbaru' }
                );
                notify('Daftar mata pelajaran diselaraskan dengan data guru terbaru.');
              }}
              onChangeOwnPassword={(passwordHash, passwordSalt) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    users: prev.users.map((u) =>
                      u.id === currentUser.id
                        ? { ...u, passwordHash, passwordSalt, updatedAt: new Date().toISOString() }
                        : u
                    ),
                  }),
                  { module: 'Keamanan', action: 'Mengubah kata sandi akun pribadi', type: 'auth' }
                );
                notify('Password berhasil diperbarui.');
              }}
              onUpdateProfileName={(fullName, phone) => {
                updateDb(
                  (prev) => ({
                    ...prev,
                    users: prev.users.map((u) =>
                      u.id === currentUser.id ? { ...u, fullName, phone, updatedAt: new Date().toISOString() } : u
                    ),
                  }),
                  { module: 'Profil', action: 'Memperbarui profil akun pribadi' }
                );
                notify('Profil akun disimpan.');
              }}
            />
          )}
        </main>
      </div>

      {/* Logout Confirmation Modal */}
      {logoutConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface max-w-sm w-full rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Konfirmasi Keluar
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Apakah Anda yakin ingin keluar dari sesi {currentUser.fullName}? Data lokal tetap tersimpan aman.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLogoutConfirmOpen(false)} className="px-4 py-2 rounded-xl border text-sm">
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setLogoutConfirmOpen(false);
                  setNavHistory([]);
                  setActiveNav('dashboard');
                  logoutUser();
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-sm font-semibold"
              >
                Ya, Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Back to Previous Page Floating Navigation (Bottom-Right Corner) */}
      <div className="fixed bottom-5 right-5 z-40 no-print">
        <button
          type="button"
          onClick={goBack}
          disabled={!backTarget}
          aria-label={
            backTarget
              ? `Kembali ke halaman sebelumnya: ${NAV_LABELS[backTarget]}`
              : 'Kembali ke halaman sebelumnya (sedang di halaman awal)'
          }
          title={backTarget ? `Kembali ke ${NAV_LABELS[backTarget]}` : 'Sudah berada di halaman awal'}
          className={`glossy-v4-panel rounded-2xl px-4 py-2.5 min-h-[44px] text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition-all ${
            backTarget
              ? 'text-slate-900 dark:text-white hover:-translate-y-0.5 hover:brightness-105 cursor-pointer'
              : 'text-slate-400 dark:text-slate-500 opacity-60 cursor-not-allowed'
          }`}
        >
          <ArrowLeft className={`w-4 h-4 shrink-0 ${backTarget ? 'theme-accent-text' : ''}`} />
          <span>Kembali</span>
          {backTarget && (
            <span className="hidden sm:inline text-slate-500 dark:text-slate-400 font-medium">
              · {NAV_LABELS[backTarget]}
            </span>
          )}
        </button>
      </div>

      {/* Toast Notification (stacked cleanly above bottom-right Back button) */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-20 right-5 z-50 px-4 py-3 rounded-2xl shadow-lg text-sm font-medium border backdrop-blur-xl max-w-[calc(100vw-2.5rem)] ${
            toast.tone === 'error'
              ? 'bg-red-600 text-white border-red-400'
              : toast.tone === 'info'
              ? 'bg-slate-900/90 text-white border-slate-700'
              : 'btn-theme-primary'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <GuruAdminProApp />
    </ErrorBoundary>
  );
}
