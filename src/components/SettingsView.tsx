import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Database,
  Download,
  ExternalLink,
  KeyRound,
  Laptop,
  Moon,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import type { AppDatabase, AppThemeId, SyncConflict, UserAccount } from '../types';
import { generateSalt, hashPassword, verifyUserPassword } from '../utils/auth';
import { NATIVE_BUILD_TARGETS } from '../utils/platform';
import { APP_THEMES, getAppTheme } from '../utils/themes';
import { GitHubIntegrationCard } from './GitHubIntegrationCard';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  db: AppDatabase;
  currentUser: UserAccount;
  isDark: boolean;
  appTheme: AppThemeId;
  isOnline: boolean;
  syncConflicts: SyncConflict[];
  onToggleTheme: () => void;
  onChangeAppTheme: (theme: AppThemeId) => void;
  onSyncNow: () => void;
  onOpenMasterData?: () => void;
  onSimulateConflict: () => void;
  onResolveConflict: (id: string, choice: 'local' | 'remote') => void;
  onRestoreJson: (jsonText: string) => boolean;
  onResetSeed: () => void;
  onUpdateSubjects: (subjects: string[]) => void;
  onSyncSubjectsFromTeachers?: () => void;
  onChangeOwnPassword: (newHash: string, newSalt: string) => void;
  onUpdateProfileName: (fullName: string, phone: string) => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  db,
  currentUser,
  isDark,
  appTheme,
  isOnline,
  syncConflicts,
  onToggleTheme,
  onChangeAppTheme,
  onSyncNow,
  onOpenMasterData,
  onSimulateConflict,
  onResolveConflict,
  onRestoreJson,
  onResetSeed,
  onUpdateSubjects,
  onSyncSubjectsFromTeachers,
  onChangeOwnPassword,
  onUpdateProfileName,
}) => {
  const [profileName, setProfileName] = useState(currentUser.fullName);
  const [profilePhone, setProfilePhone] = useState(currentUser.phone);
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [passMsg, setPassMsg] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

  useEffect(() => {
    setProfileName(currentUser.fullName);
    setProfilePhone(currentUser.phone);
  }, [currentUser.fullName, currentUser.phone]);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) return;
    onUpdateProfileName(profileName.trim(), profilePhone.trim());
  };

  const handleChangePass = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassMsg('');
    const ok = await verifyUserPassword(currentUser, oldPass);
    if (!ok) {
      setPassMsg('Password lama tidak cocok.');
      return;
    }
    if (newPass.length < 6) {
      setPassMsg('Password baru minimal 6 karakter.');
      return;
    }
    const salt = generateSalt();
    const hash = await hashPassword(newPass, salt);
    onChangeOwnPassword(hash, salt);
    setOldPass('');
    setNewPass('');
    setPassMsg('Password Anda berhasil diperbarui.');
  };

  const handleBackupDownload = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_GURU_ADMIN_PRO_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleRestoreUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    onRestoreJson(text);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Pengaturan Aplikasi, Tema & Sinkronisasi
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Pilih tema warna aplikasi, mode Terang/Gelap, profil akun, daftar mata pelajaran, backup/restore database, dan resolusi konflik sinkronisasi.
        </p>
      </div>

      {/* Appearance & Theme Gallery */}
      <section className="glossy-v4-panel rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Palette className="w-5 h-5 theme-accent-text" />
              <span>Tema Aplikasi & Mode Tampilan</span>
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Tema aktif: <span className="font-semibold text-slate-900 dark:text-white">{getAppTheme(appTheme).name}</span> · Mode {isDark ? 'Gelap (Dark)' : 'Terang (Light)'}
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="btn-theme-primary px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 self-start sm:self-auto cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{isDark ? 'Ganti ke Light Mode' : 'Ganti ke Dark Mode'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5" role="radiogroup" aria-label="Pilih tema warna utama aplikasi">
          {APP_THEMES.map((theme) => {
            const active = appTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChangeAppTheme(theme.id)}
                className={`glossy-v4-well rounded-2xl p-4 text-left transition-all cursor-pointer flex items-center justify-between gap-3 ${
                  active ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white dark:ring-offset-slate-900' : 'hover:brightness-105'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-10 h-10 rounded-xl shrink-0 border border-white/80 shadow-sm"
                    style={{
                      background: `linear-gradient(135deg, ${theme.previewFrom}, ${theme.previewTo})`,
                    }}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{theme.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{theme.tagline}</p>
                  </div>
                </div>
                {active && (
                  <span className="w-6 h-6 rounded-full theme-accent-soft border flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Conflict Alert Panel */}
      {syncConflicts.length > 0 && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-500/40 p-5 space-y-3">
          <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 font-bold text-sm">
            <AlertTriangle className="w-5 h-5" />
            <span>Konflik Perubahan Data Terdeteksi</span>
          </div>
          {syncConflicts.map((c) => (
            <div key={c.id} className="space-y-3 text-xs">
              <p className="font-semibold text-slate-900 dark:text-white">
                {c.entityType} — {c.entityLabel}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60">
                  <p className="font-semibold">Versi Lokal ({new Date(c.localUpdatedAt).toLocaleTimeString('id-ID')})</p>
                  <p className="text-slate-600 dark:text-slate-300 mt-1">{c.localSummary}</p>
                </div>
                <div className="p-3 rounded-xl bg-white/70 dark:bg-slate-900/60">
                  <p className="font-semibold">Versi Server ({new Date(c.remoteUpdatedAt).toLocaleTimeString('id-ID')})</p>
                  <p className="text-slate-600 dark:text-slate-300 mt-1">{c.remoteSummary}</p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => onResolveConflict(c.id, 'local')} className="px-3.5 py-2 rounded-xl bg-blue-600 text-white font-semibold">
                  Pertahankan Versi Lokal
                </button>
                <button type="button" onClick={() => onResolveConflict(c.id, 'remote')} className="px-3.5 py-2 rounded-xl bg-slate-800 text-white font-semibold">
                  Gunakan Versi Server
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Profile & Password */}
        <section className="glass-surface rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Profil Saya & Keamanan Akun
          </h2>
          <form onSubmit={handleSaveProfile} className="space-y-3">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold mb-1">Nama Lengkap</label>
              <input id="prof-name" value={profileName} onChange={(e) => setProfileName(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm" />
            </div>
            <div>
              <label htmlFor="prof-phone" className="block text-xs font-semibold mb-1">Nomor HP</label>
              <input id="prof-phone" value={profilePhone} onChange={(e) => setProfilePhone(e.target.value)} className="w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm font-mono" />
            </div>
            <button type="submit" className="btn-theme-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
              Perbarui Profil
            </button>
          </form>

          <form onSubmit={handleChangePass} className="pt-4 border-t border-slate-200/70 dark:border-slate-700/60 space-y-3">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <KeyRound className="w-4 h-4 theme-accent-text" />
              <span>Ganti Kata Sandi</span>
            </p>
            {passMsg && <p className="text-xs theme-accent-text">{passMsg}</p>}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input type="password" aria-label="Password lama" value={oldPass} onChange={(e) => setOldPass(e.target.value)} placeholder="Password lama" className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm" />
              <input type="password" aria-label="Password baru" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="Password baru" className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm" />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold">
              Simpan Password Baru
            </button>
          </form>
        </section>

        {/* Sync & Backup */}
        <section className="glass-surface rounded-2xl p-6 space-y-5">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Database & Sinkronisasi Cloud
          </h2>

          <div className="p-4 rounded-xl bg-white/60 dark:bg-slate-900/50 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <Cloud className="w-4 h-4 theme-accent-text" />
                <span>Sinkronisasi Offline & Cloud Firebase</span>
              </span>
              <span className="font-mono text-slate-500">
                {isOnline ? 'Online' : 'Offline'} · Antrean: {db.pendingSyncCount}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onSyncNow} className="btn-theme-primary px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sinkronkan Sekarang</span>
              </button>
              {onOpenMasterData && (
                <button
                  type="button"
                  onClick={onOpenMasterData}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>Master Data Google Sheets</span>
                </button>
              )}
              <button type="button" onClick={onSimulateConflict} className="px-3.5 py-2 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold">
                Uji Kontrol Konflik
              </button>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white/60 dark:bg-slate-900/50 space-y-3">
            <p className="text-xs font-semibold flex items-center gap-1.5">
              <Database className="w-4 h-4 text-blue-600" />
              <span>Backup & Restore Database Lokal</span>
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={handleBackupDownload} className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold flex items-center gap-1.5">
                <Download className="w-3.5 h-3.5" />
                <span>Backup JSON</span>
              </button>
              <label className="px-3.5 py-2 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                <span>Restore JSON</span>
                <input type="file" accept=".json" onChange={handleRestoreUpload} className="hidden" />
              </label>
              {currentUser.role === 'admin' && (
                <button type="button" onClick={onResetSeed} className="px-3.5 py-2 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Data Awal</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Subject Configuration */}
        {currentUser.role === 'admin' && (
          <section className="glass-surface rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Pengaturan Mata Pelajaran
              </h2>
              {onSyncSubjectsFromTeachers && (
                <button
                  type="button"
                  onClick={onSyncSubjectsFromTeachers}
                  className="px-3 py-1.5 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 theme-accent-text" />
                  <span>Sinkronkan dari Data Guru</span>
                </button>
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                aria-label="Tambah mata pelajaran baru"
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value)}
                placeholder="Nama mata pelajaran baru..."
                className="flex-1 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-sm"
              />
              <button
                type="button"
                onClick={() => {
                  const trimmed = newSubject.trim();
                  if (!trimmed || db.school.subjects.includes(trimmed)) return;
                  onUpdateSubjects([...db.school.subjects, trimmed]);
                  setNewSubject('');
                }}
                className="btn-theme-primary px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah</span>
              </button>
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-slate-700/50 max-h-56 overflow-y-auto">
              {db.school.subjects.length === 0 ? (
                <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
                  Belum ada mata pelajaran. Tambahkan di sini atau tambahkan guru baru pada menu Data Guru.
                </p>
              ) : (
                db.school.subjects.map((subj) => (
                  <div key={subj} className="py-2 flex items-center justify-between text-sm">
                    <span>{subj}</span>
                    <button
                      type="button"
                      aria-label={`Hapus mata pelajaran ${subj}`}
                      onClick={() => onUpdateSubjects(db.school.subjects.filter((s) => s !== subj))}
                      className="p-1.5 rounded-lg hover:bg-red-500/10 text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        )}

        {/* GitHub OAuth Integration & Cloud Backup */}
        <GitHubIntegrationCard db={db} onRestoreJson={onRestoreJson} />

        {/* Cross-Platform App Distribution */}
        <section className="glass-surface rounded-2xl p-6 space-y-4 lg:col-span-2">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Laptop className="w-5 h-5 text-blue-600" />
                <span>Aplikasi Desktop (.EXE), Android (.APK) & iPhone (iOS)</span>
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                Pasang langsung sebagai aplikasi mandiri (PWA Offline) di perangkat Anda, atau bangun file installer native menggunakan konfigurasi Electron & Capacitor yang sudah tersedia.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <PWAInstallButton />
              {typeof window !== 'undefined' && window.self !== window.top && (
                <a
                  href={window.location.origin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2.5 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5 text-blue-600" />
                  <span>Buka Tab Penuh</span>
                </a>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {NATIVE_BUILD_TARGETS.map((target) => (
              <div
                key={target.id}
                className="rounded-xl p-4 bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/60 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                      {target.id === 'exe' ? <Laptop className="w-4 h-4" /> : <Smartphone className="w-4 h-4" />}
                      <span>{target.platformLabel}</span>
                    </span>
                    <span className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 whitespace-nowrap shrink-0">
                      {target.packageFormat}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {target.runtimeLabel}
                  </p>
                  <pre className="mt-2 p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] whitespace-pre-wrap break-words leading-relaxed">
                    {target.commands.join('\n')}
                  </pre>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Output: <span className="font-mono">{target.outputHint}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(target.commands.join('\n'));
                    setCopiedTarget(target.id);
                    setTimeout(() => setCopiedTarget(null), 2000);
                  }}
                  className="w-full py-2 px-3 rounded-lg border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white dark:hover:bg-slate-800 transition-colors"
                >
                  {copiedTarget === target.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedTarget === target.id ? 'Perintah Disalin' : 'Salin Perintah Build'}</span>
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* About App */}
        <section className="glass-surface rounded-2xl p-6 space-y-2 lg:col-span-2">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Tentang Aplikasi
          </h2>
          <p className="text-sm font-semibold text-blue-700 dark:text-blue-300">
            GURU ADMIN PRO · Aplikasi Administrasi Guru SMA
          </p>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Mendukung manajemen sekolah multiuser (Admin & Guru), identitas sekolah & kop laporan resmi, absensi sekali klik, penilaian berbobot dinamis, pusat perangkat pembelajaran DOCX/PDF, import/export Excel & CSV, serta sinkronisasi offline-first dan Firebase Firestore.
          </p>
        </section>
      </div>
    </div>
  );
};
