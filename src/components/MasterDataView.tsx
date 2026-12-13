import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Copy,
  Database,
  ExternalLink,
  FileSpreadsheet,
  Laptop,
  Link2,
  PlusCircle,
  RefreshCw,
  Search,
  Smartphone,
  Unlink,
} from 'lucide-react';
import type { AppDatabase, MasterSheetBinding, UserAccount } from '../types';
import {
  clearWorkspaceAccessToken,
  getWorkspaceAccessToken,
  signInWithGoogleWorkspace,
  subscribeFirebaseAuth,
} from '../lib/firebase';
import {
  ALL_MASTER_TAB_NAMES,
  buildSafeSpreadsheetUrl,
  createMasterSpreadsheet,
  detectDeviceLabel,
  extractSpreadsheetId,
  findMasterSpreadsheet,
  getSpreadsheetMetadata,
  isSafeSpreadsheetUrl,
  loadStoredMasterBinding,
  MASTER_SPREADSHEET_NAME,
  pullMasterDatabaseFromSheet,
  pushMasterDatabaseToSheet,
  saveStoredMasterBinding,
  WorkspaceApiError,
} from '../lib/googleSheetsMaster';

interface MasterDataViewProps {
  db: AppDatabase;
  currentUser: UserAccount;
  isOnline: boolean;
  onRestoreJson: (jsonText: string) => boolean;
  onSyncLogged?: (action: string) => void;
  notify: (message: string, tone?: 'success' | 'error' | 'info') => void;
}

type ConfirmActionType = 'create' | 'push' | 'pull' | null;

const GoogleSignInButton: React.FC<{ onClick: () => void; disabled?: boolean; label?: string }> = ({
  onClick,
  disabled,
  label = 'Sign in with Google',
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="gsi-material-button"
  >
    <div className="gsi-material-button-state" />
    <div className="gsi-material-button-content-wrapper">
      <div className="gsi-material-button-icon">
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          style={{ display: 'block' }}
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
          <path fill="none" d="M0 0h48v48H0z" />
        </svg>
      </div>
      <span className="gsi-material-button-contents">{label}</span>
      <span style={{ display: 'none' }}>{label}</span>
    </div>
  </button>
);

export const MasterDataView: React.FC<MasterDataViewProps> = ({
  db,
  currentUser,
  isOnline,
  onRestoreJson,
  onSyncLogged,
  notify,
}) => {
  const [googleEmail, setGoogleEmail] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string | null>(() => getWorkspaceAccessToken());
  const [binding, setBinding] = useState<MasterSheetBinding | null>(() => loadStoredMasterBinding());
  const [manualInput, setManualInput] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionType>(null);

  const deviceLabel = detectDeviceLabel();

  useEffect(() => {
    const unsubscribe = subscribeFirebaseAuth((fbUser) => {
      setGoogleEmail(fbUser?.email ?? null);
      setAccessToken(getWorkspaceAccessToken());
    });
    return unsubscribe;
  }, []);

  const persistBinding = (next: MasterSheetBinding | null) => {
    setBinding(next);
    saveStoredMasterBinding(next);
  };

  const handleApiError = (err: unknown, fallbackMsg: string) => {
    if (err instanceof WorkspaceApiError && err.status === 401) {
      clearWorkspaceAccessToken();
      setAccessToken(null);
    }
    const msg = err instanceof Error ? err.message : fallbackMsg;
    setErrorMsg(msg);
    notify(msg, 'error');
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setBusyAction('auth');
    try {
      const { user, accessToken: freshToken } = await signInWithGoogleWorkspace();
      setGoogleEmail(user.email ?? null);
      setAccessToken(freshToken);
      notify(`Terhubung dengan Google (${user.email ?? 'Akun Google'}).`, 'success');

      // Read-only auto discovery so HP & Laptop immediately locate the shared Master Spreadsheet
      const found = await findMasterSpreadsheet(freshToken, MASTER_SPREADSHEET_NAME);
      if (found) {
        persistBinding(found);
        notify(`Master Spreadsheet "${found.spreadsheetTitle}" ditemukan dan ditautkan.`, 'info');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungkan akun Google.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMsg('Login Google dibatalkan. Silakan klik tombol Sign in with Google untuk menghubungkan Google Spreadsheet.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleSearchExistingMaster = async () => {
    if (!accessToken) return;
    setErrorMsg('');
    setBusyAction('search');
    try {
      const found = await findMasterSpreadsheet(accessToken, MASTER_SPREADSHEET_NAME);
      if (found) {
        persistBinding(found);
        notify(`Master Spreadsheet "${found.spreadsheetTitle}" berhasil ditemukan.`, 'success');
      } else {
        notify(
          `Belum ditemukan file "${MASTER_SPREADSHEET_NAME}" di Google Drive akun ini. Anda dapat membuat baru atau menautkan lewat URL.`,
          'info'
        );
      }
    } catch (err) {
      handleApiError(err, 'Gagal mencari Master Spreadsheet di Google Drive.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBindByUrlOrId = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const extractedId = extractSpreadsheetId(manualInput);
    if (!extractedId) {
      setErrorMsg('URL atau ID Google Spreadsheet tidak valid. Tempel link lengkap Google Sheets atau ID spreadsheet-nya.');
      return;
    }

    if (!accessToken) {
      const nextBinding: MasterSheetBinding = {
        spreadsheetId: extractedId,
        spreadsheetTitle: MASTER_SPREADSHEET_NAME,
        spreadsheetUrl: buildSafeSpreadsheetUrl(extractedId),
      };
      persistBinding(nextBinding);
      setManualInput('');
      notify('ID Spreadsheet disimpan. Klik "Sign in with Google" untuk mulai sinkronisasi.', 'info');
      return;
    }

    setBusyAction('bind');
    try {
      const meta = await getSpreadsheetMetadata(accessToken, extractedId);
      const nextBinding: MasterSheetBinding = {
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.properties?.title || MASTER_SPREADSHEET_NAME,
        spreadsheetUrl: buildSafeSpreadsheetUrl(meta.spreadsheetId),
      };
      persistBinding(nextBinding);
      setManualInput('');
      notify(`Terhubung ke spreadsheet "${nextBinding.spreadsheetTitle}".`, 'success');
    } catch (err) {
      handleApiError(err, 'Gagal memverifikasi Google Spreadsheet tersebut.');
    } finally {
      setBusyAction(null);
    }
  };

  const executeConfirmedCreate = async () => {
    setConfirmAction(null);
    if (!accessToken) return;
    setErrorMsg('');
    setBusyAction('create');
    try {
      const created = await createMasterSpreadsheet(accessToken, MASTER_SPREADSHEET_NAME);
      const pushed = await pushMasterDatabaseToSheet(accessToken, created.spreadsheetId, db, deviceLabel);
      persistBinding({
        spreadsheetId: created.spreadsheetId,
        spreadsheetTitle: pushed.spreadsheetTitle,
        spreadsheetUrl: pushed.spreadsheetUrl,
        lastPushedAt: pushed.syncedAt,
        deviceLabel,
      });
      onSyncLogged?.(`Membuat & mengirim Master Data ke Google Spreadsheet (${pushed.spreadsheetTitle})`);
      notify('Master Spreadsheet baru berhasil dibuat dan seluruh data langsung tersinkron!', 'success');
    } catch (err) {
      handleApiError(err, 'Gagal membuat Master Spreadsheet baru.');
    } finally {
      setBusyAction(null);
    }
  };

  const executeConfirmedPush = async () => {
    setConfirmAction(null);
    if (!accessToken || !binding) return;
    setErrorMsg('');
    setBusyAction('push');
    try {
      const pushed = await pushMasterDatabaseToSheet(accessToken, binding.spreadsheetId, db, deviceLabel);
      persistBinding({
        ...binding,
        spreadsheetTitle: pushed.spreadsheetTitle,
        spreadsheetUrl: pushed.spreadsheetUrl,
        lastPushedAt: pushed.syncedAt,
        deviceLabel,
      });
      onSyncLogged?.(`Mengirim seluruh Master Data ke Google Spreadsheet dari ${deviceLabel}`);
      notify('Seluruh data berhasil dikirim & diperbarui di Master Google Spreadsheet!', 'success');
    } catch (err) {
      handleApiError(err, 'Gagal mengirim Master Data ke Google Spreadsheet.');
    } finally {
      setBusyAction(null);
    }
  };

  const executeConfirmedPull = async () => {
    setConfirmAction(null);
    if (!accessToken || !binding) return;
    setErrorMsg('');
    setBusyAction('pull');
    try {
      const pulled = await pullMasterDatabaseFromSheet(accessToken, binding.spreadsheetId);
      const ok = onRestoreJson(pulled.jsonText);
      if (ok) {
        const now = new Date().toISOString();
        persistBinding({
          ...binding,
          spreadsheetTitle: pulled.spreadsheetTitle,
          spreadsheetUrl: pulled.spreadsheetUrl,
          lastPulledAt: now,
          deviceLabel: pulled.deviceLabel ?? binding.deviceLabel,
        });
        onSyncLogged?.(`Menarik seluruh Master Data dari Google Spreadsheet ke ${deviceLabel}`);
        notify('Seluruh data perangkat ini berhasil disinkronkan dari Master Google Spreadsheet!', 'success');
      }
    } catch (err) {
      handleApiError(err, 'Gagal mengambil Master Data dari Google Spreadsheet.');
    } finally {
      setBusyAction(null);
    }
  };

  const summaryItems = [
    { label: 'Identitas Sekolah', count: 1, detail: db.school.name },
    { label: 'Data Guru', count: db.teachers.length, detail: 'Pendidik & Mapel' },
    { label: 'Data Kelas', count: db.classes.length, detail: 'Rombel X, XI, XII' },
    { label: 'Wali Kelas', count: db.waliKelasHistory.length, detail: 'Aktif & Riwayat' },
    { label: 'Data Siswa', count: db.students.length, detail: 'Induk & Rombel' },
    { label: 'Absensi Siswa', count: db.attendance.length, detail: 'Kehadiran H/S/I/A/T' },
    { label: 'Nilai Siswa', count: db.grades.length, detail: 'NH1-4, PTS, PAS' },
    { label: 'Perangkat Ajar', count: db.lessonDocuments.length, detail: 'Modul, Prota, RPP' },
    { label: 'Pengguna Sistem', count: db.users.length, detail: 'Admin & Guru' },
  ];

  const hasValidToken = Boolean(accessToken);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Database className="w-6 h-6 text-blue-600" />
            <span>Master Data Google Spreadsheet</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
            Satu pusat Master Data untuk semua entitas sekolah agar HP dan Laptop terhubung ke satu Google Spreadsheet yang sama.
          </p>
        </div>

        <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl glass-surface text-xs font-semibold text-slate-700 dark:text-slate-200 shrink-0">
          {deviceLabel.includes('HP') ? (
            <Smartphone className="w-4 h-4 text-blue-600" />
          ) : (
            <Laptop className="w-4 h-4 text-blue-600" />
          )}
          <span>Perangkat Aktif: {deviceLabel}</span>
          <span className="text-slate-400">·</span>
          <span className={isOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600'}>
            {isOnline ? 'Online' : 'Offline'}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-red-500/10 border border-red-500/30 px-4 py-3 text-sm text-red-700 dark:text-red-300 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Step 1: Google Connection & Spreadsheet Binding */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 glass-surface rounded-2xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              1. Koneksi Akun Google (HP & Laptop)
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
              Masuk dengan akun Google yang sama di HP maupun Laptop untuk mengakses dan menyinkronkan satu Master Google Spreadsheet secara aman.
            </p>
          </div>

          {!hasValidToken ? (
            <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/25 space-y-3">
              <p className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                {googleEmail
                  ? `Akun ${googleEmail} perlu otorisasi ulang Google Sheets & Drive untuk sesi browser ini.`
                  : 'Hubungkan akun Google Anda untuk mengaktifkan akses baca & tulis ke Google Spreadsheet Master Data.'}
              </p>
              <GoogleSignInButton
                onClick={handleGoogleSignIn}
                disabled={busyAction !== null || !isOnline}
                label={busyAction === 'auth' ? 'Menghubungkan...' : 'Sign in with Google'}
              />
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                    Google Sheets & Drive Terhubung
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-200 font-mono mt-0.5">
                    {googleEmail ?? 'Akun Google Aktif'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={busyAction !== null}
                  className="px-3 py-1.5 rounded-lg border border-emerald-500/40 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-500/10"
                >
                  Ganti Akun
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleSearchExistingMaster}
                  disabled={busyAction !== null || !isOnline}
                  className="px-3.5 py-2 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800"
                >
                  <Search className="w-3.5 h-3.5 text-blue-600" />
                  <span>{busyAction === 'search' ? 'Mencari...' : 'Cari Master di Drive'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmAction('create')}
                  disabled={busyAction !== null || !isOnline}
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-60"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>Buat Master Baru</span>
                </button>
              </div>
            </div>
          )}

          {/* Manual URL/ID Binding for Cross-Device Linking */}
          <form onSubmit={handleBindByUrlOrId} className="pt-4 border-t border-slate-200/70 dark:border-slate-700/60 space-y-2.5">
            <label htmlFor="master-sheet-url" className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Atau Tautkan Menggunakan Link / ID Google Spreadsheet
            </label>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Berguna jika Anda ingin menghubungkan HP/Laptop ke file Master Spreadsheet yang dibagikan oleh Admin.
            </p>
            <div className="flex gap-2">
              <input
                id="master-sheet-url"
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="https://docs.google.com/spreadsheets/d/..."
                className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-300/70 dark:border-slate-700 text-xs"
              />
              <button
                type="submit"
                disabled={busyAction !== null}
                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Tautkan</span>
              </button>
            </div>
          </form>
        </section>

        {/* Step 2: Active Master Spreadsheet & Sync Controls */}
        <section className="lg:col-span-7 glass-surface rounded-2xl p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  2. Status & Sinkronisasi Master Spreadsheet
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                  Semua tab terstruktur ({ALL_MASTER_TAB_NAMES.length} sheet) dikelola otomatis dalam satu file Master Google Spreadsheet.
                </p>
              </div>
              {binding && (
                <button
                  type="button"
                  onClick={() => {
                    persistBinding(null);
                    notify('Tautan spreadsheet pada perangkat ini dilepas.', 'info');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-slate-300/70 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 hover:bg-red-500/10 hover:text-red-600"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Lepas Tautan</span>
                </button>
              )}
            </div>

            {binding ? (
              <div className="p-4 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">Spreadsheet Master Tertaut</p>
                    <p className="font-display text-base font-bold text-slate-900 dark:text-white flex items-center gap-2 truncate">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="truncate">{binding.spreadsheetTitle}</span>
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                      ID: {binding.spreadsheetId}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(binding.spreadsheetUrl);
                        setCopiedUrl(true);
                        setTimeout(() => setCopiedUrl(false), 2000);
                        notify('Link Master Spreadsheet disalin ke clipboard.', 'info');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-white dark:hover:bg-slate-800"
                    >
                      {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedUrl ? 'Disalin' : 'Salin Link'}</span>
                    </button>

                    {isSafeSpreadsheetUrl(binding.spreadsheetUrl) && (
                      <a
                        href={binding.spreadsheetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka Sheets</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/60 text-xs">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Terakhir Kirim (Push): </span>
                    <span className="font-mono font-semibold">
                      {binding.lastPushedAt
                        ? new Date(binding.lastPushedAt).toLocaleString('id-ID')
                        : 'Belum pernah'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Terakhir Ambil (Pull): </span>
                    <span className="font-mono font-semibold">
                      {binding.lastPulledAt
                        ? new Date(binding.lastPulledAt).toLocaleString('id-ID')
                        : 'Belum pernah'}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
                <FileSpreadsheet className="w-8 h-8 text-blue-600 mx-auto opacity-80" />
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Belum ada Master Spreadsheet yang ditautkan di perangkat ini
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                  Klik "Sign in with Google" di sebelah kiri, lalu pilih "Cari Master di Drive", "Buat Master Baru", atau tempel Link Google Spreadsheet yang sudah ada.
                </p>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-slate-200/70 dark:border-slate-700/60 flex flex-col sm:flex-row gap-3">
            <button
              type="button"
              onClick={() => setConfirmAction('push')}
              disabled={!hasValidToken || !binding || busyAction !== null || !isOnline}
              className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {busyAction === 'push' ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowUpFromLine className="w-4 h-4" />
              )}
              <span>{busyAction === 'push' ? 'Mengirim ke Sheets...' : 'Kirim Data ke Master Sheets'}</span>
            </button>

            <button
              type="button"
              onClick={() => setConfirmAction('pull')}
              disabled={!hasValidToken || !binding || busyAction !== null || !isOnline}
              className="flex-1 py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              {busyAction === 'pull' ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <ArrowDownToLine className="w-4 h-4" />
              )}
              <span>{busyAction === 'pull' ? 'Mengambil dari Sheets...' : 'Ambil Data dari Master Sheets'}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Unified Master Data Entities Inventory */}
      <section className="glass-surface rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Cakupan Entitas dalam Satu Master Data
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Setiap kali Anda menekan Kirim Data, seluruh 9 modul data di bawah ini disinkronkan sekaligus ke tab-tab Google Spreadsheet ({currentUser.fullName}).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {summaryItems.map((item) => (
            <div
              key={item.label}
              className="rounded-xl p-3.5 bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/60"
            >
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">{item.label}</p>
              <p className="font-mono text-2xl font-bold text-blue-700 dark:text-blue-300 mt-1 tabular-nums">
                {item.count}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Panduan Sinkron HP & Laptop */}
      <section className="glass-surface rounded-2xl p-6 space-y-2">
        <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
          Cara Kerja Sinkronisasi Satu Master Data (HP & Laptop)
        </h2>
        <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-300 space-y-1.5 leading-relaxed">
          <li>
            Di <strong>Laptop</strong>, masuk dengan akun Google Anda, buat atau pilih file <strong>{MASTER_SPREADSHEET_NAME}</strong>, lalu tekan <strong>Kirim Data ke Master Sheets</strong>.
          </li>
          <li>
            Di <strong>HP</strong>, buka menu <strong>Master Data Sheets</strong>, klik <strong>Sign in with Google</strong> dengan akun Google yang sama (atau tempel Link Google Spreadsheet yang disalin), lalu tekan <strong>Ambil Data dari Master Sheets</strong>.
          </li>
          <li>
            Setelah menginput absensi atau nilai baru dari HP, tekan <strong>Kirim Data ke Master Sheets</strong> agar Laptop langsung dapat mengambil pembaruan terbaru dari satu sumber yang sama.
          </li>
        </ol>
      </section>

      {/* Explicit Confirmation Modals before any Google Sheets / Local Database Mutation */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface max-w-md w-full rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {confirmAction === 'create'
                ? 'Konfirmasi Buat Master Google Spreadsheet'
                : confirmAction === 'push'
                ? 'Konfirmasi Kirim Data ke Master Sheets'
                : 'Konfirmasi Ambil Data dari Master Sheets'}
            </h3>

            {confirmAction === 'create' && (
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>
                  Aplikasi akan membuat file Google Spreadsheet baru bernama{' '}
                  <strong>{MASTER_SPREADSHEET_NAME}</strong> di Google Drive akun{' '}
                  <span className="font-mono">{googleEmail ?? 'Anda'}</span> dan langsung mengisi seluruh data sekolah saat ini.
                </p>
                <p>
                  Total yang akan ditulis: {db.teachers.length} guru, {db.classes.length} kelas,{' '}
                  {db.students.length} siswa, {db.attendance.length} absensi, {db.grades.length} nilai,{' '}
                  {db.lessonDocuments.length} perangkat ajar.
                </p>
              </div>
            )}

            {confirmAction === 'push' && binding && (
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>
                  Seluruh tab pada spreadsheet <strong>{binding.spreadsheetTitle}</strong> akan dibersihkan dan diperbarui dengan data terbaru dari perangkat ini ({deviceLabel}):
                </p>
                <ul className="list-disc list-inside space-y-0.5 text-slate-700 dark:text-slate-200">
                  <li>{db.teachers.length} Data Guru & {db.classes.length} Data Kelas</li>
                  <li>{db.students.length} Data Siswa & {db.waliKelasHistory.length} Riwayat Wali Kelas</li>
                  <li>{db.attendance.length} Rekam Absensi & {db.grades.length} Rekam Nilai</li>
                  <li>{db.lessonDocuments.length} Perangkat Ajar & {db.users.length} Pengguna</li>
                </ul>
              </div>
            )}

            {confirmAction === 'pull' && binding && (
              <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <p>
                  Data pada perangkat ini ({deviceLabel}) akan diperbarui menggunakan snapshot Master Data dari spreadsheet{' '}
                  <strong>{binding.spreadsheetTitle}</strong>.
                </p>
                <p className="text-amber-700 dark:text-amber-300 font-semibold">
                  Pastikan perubahan lokal yang belum dikirim sudah dicadangkan sebelum menimpa database perangkat ini.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-4 py-2 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'create') void executeConfirmedCreate();
                  else if (confirmAction === 'push') void executeConfirmedPush();
                  else if (confirmAction === 'pull') void executeConfirmedPull();
                }}
                className={`px-4 py-2 rounded-xl text-white text-xs font-semibold ${
                  confirmAction === 'pull' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {confirmAction === 'create'
                  ? 'Ya, Buat & Sinkronkan'
                  : confirmAction === 'push'
                  ? 'Ya, Kirim Sekarang'
                  : 'Ya, Ambil & Terapkan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
