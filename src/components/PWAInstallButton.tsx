import React, { useState } from 'react';
import { Download, Laptop, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenDeploymentGuide?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  onOpenDeploymentGuide,
}) => {
  const { isInstallable, isInstalled, isIOS, platform, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Pasang Aplikasi ke Perangkat"
        className={
          compact
            ? 'px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shadow-sm transition-colors'
            : 'px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-2 whitespace-nowrap shadow-sm transition-colors'
        }
      >
        <Download className="w-3.5 h-3.5" />
        <span className={compact ? 'hidden md:inline' : ''}>
          {isInstallable
            ? 'Install App'
            : isIOS
              ? 'Install iOS'
              : 'Install Aplikasi'}
        </span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="glass-surface max-w-md w-full rounded-3xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                {isIOS ? <Smartphone className="w-5 h-5 text-blue-600" /> : <Laptop className="w-5 h-5 text-blue-600" />}
                <span>
                  {isIOS
                    ? 'Pasang di iPhone / iPad (iOS)'
                    : platform === 'android'
                      ? 'Pasang di Android'
                      : 'Pasang di Laptop / Desktop'}
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                aria-label="Tutup panduan instalasi"
                className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 list-decimal pl-4">
                <li>
                  Buka aplikasi ini menggunakan browser <strong>Safari</strong> di iPhone/iPad.
                </li>
                <li className="flex items-center gap-1.5 flex-wrap">
                  <span>Ketuk ikon</span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-500/10 text-blue-700 dark:text-blue-300 font-semibold">
                    <Share className="w-3 h-3" /> Bagikan (Share)
                  </span>
                  <span>di bilah bawah Safari.</span>
                </li>
                <li>
                  Pilih <strong>Tambah ke Layar Utama (Add to Home Screen)</strong> lalu ketuk <strong>Tambah</strong>.
                </li>
              </ol>
            ) : platform === 'android' ? (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 list-decimal pl-4">
                <li>Buka aplikasi di browser <strong>Google Chrome</strong> (di tab penuh, bukan preview iframe).</li>
                <li>Ketuk menu titik tiga (⋮) di pojok kanan atas Chrome.</li>
                <li>Pilih <strong>Instal aplikasi / Tambahkan ke layar utama</strong> untuk memasang ikon aplikasi secara penuh.</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 list-decimal pl-4">
                <li>Buka aplikasi pada tab browser penuh di <strong>Google Chrome</strong> atau <strong>Microsoft Edge</strong>.</li>
                <li>Klik ikon <strong>Install App</strong> di sisi kanan bilah alamat (address bar) atau menu browser → <em>Apps / Install GURU ADMIN PRO</em>.</li>
                <li>Aplikasi berjalan sebagai jendela desktop mandiri seperti software Windows (dan bisa dibungkus menjadi <code>.EXE</code> melalui konfigurasi Electron).</li>
              </ol>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              {onOpenDeploymentGuide && (
                <button
                  type="button"
                  onClick={() => {
                    setShowGuideModal(false);
                    onOpenDeploymentGuide();
                  }}
                  className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-semibold"
                >
                  Paket .EXE / .APK / iOS
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
