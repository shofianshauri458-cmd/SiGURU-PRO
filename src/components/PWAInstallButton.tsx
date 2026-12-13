import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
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
  const [copiedUrl, setCopiedUrl] = useState(false);

  if (isInstalled) {
    return null;
  }

  const isInIframe =
    typeof window !== 'undefined' && window.self !== window.top;
  const appUrl =
    typeof window !== 'undefined' ? window.location.origin : '/';

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) return;
    }
    setShowGuideModal(true);
  };

  const handleCopyUrl = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(appUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2000);
    }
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
                {isIOS || platform === 'android' ? (
                  <Smartphone className="w-5 h-5 text-blue-600" />
                ) : (
                  <Laptop className="w-5 h-5 text-blue-600" />
                )}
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

            {isInIframe && (
              <div className="rounded-2xl bg-blue-500/10 border border-blue-500/25 p-3.5 space-y-2.5">
                <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed">
                  Anda sedang melihat pratinjau di dalam frame. Browser hanya mengizinkan tombol instalasi aplikasi saat dibuka di <strong>tab browser penuh</strong>.
                </p>
                <div className="flex flex-wrap gap-2">
                  <a
                    href={appUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Buka di Tab Penuh untuk Install</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyUrl}
                    className="px-3 py-2 rounded-xl border border-slate-300/70 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {copiedUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedUrl ? 'Link Disalin' : 'Salin Link'}</span>
                  </button>
                </div>
              </div>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 list-decimal pl-4">
                <li>
                  Buka link aplikasi di browser <strong>Safari</strong> pada iPhone atau iPad.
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
                <li>Buka link aplikasi di browser <strong>Google Chrome</strong> pada tab penuh.</li>
                <li>Ketuk tombol <strong>Install App</strong> atau buka menu titik tiga (⋮) di pojok kanan atas Chrome.</li>
                <li>Pilih <strong>Instal aplikasi / Tambahkan ke layar utama</strong> untuk memasang ikon GURU ADMIN PRO di HP Anda.</li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-200 list-decimal pl-4">
                <li>Buka link aplikasi di tab penuh menggunakan <strong>Google Chrome</strong> atau <strong>Microsoft Edge</strong>.</li>
                <li>Klik tombol <strong>Install App</strong> di header aplikasi atau ikon instal di kanan bilah alamat (address bar).</li>
                <li>Aplikasi berjalan sebagai jendela desktop mandiri (mendukung mode offline) dan juga dapat dibungkus menjadi installer <code>.EXE</code> melalui Electron.</li>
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
