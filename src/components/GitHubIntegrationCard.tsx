import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderGit2,
  GitBranch,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Upload,
} from 'lucide-react';
import type { AppDatabase } from '../types';
import { isSafeGitHubUrl, isTrustedOAuthOrigin } from '../lib/oauthOrigin';

interface GitHubUser {
  login: string;
  name: string;
  avatarUrl: string;
  htmlUrl: string;
}

interface GitHubRepo {
  id: number;
  name: string;
  owner: string;
  fullName: string;
  isPrivate: boolean;
  defaultBranch: string;
  htmlUrl: string;
  updatedAt: string;
}

interface WorkflowArtifact {
  id: number;
  name: string;
  sizeInBytes: number;
}

interface WorkflowRun {
  id: number;
  status: string;
  conclusion: string | null;
  htmlUrl: string;
  createdAt: string;
  artifacts?: WorkflowArtifact[];
}

interface GitHubIntegrationCardProps {
  db: AppDatabase;
  onRestoreJson: (jsonText: string) => boolean;
}

const SELECTED_REPO_KEY = 'guru_admin_pro_github_repo_v1';

export const GitHubIntegrationCard: React.FC<GitHubIntegrationCardProps> = ({
  db,
  onRestoreJson,
}) => {
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [connected, setConnected] = useState(false);
  const [ghUser, setGhUser] = useState<GitHubUser | null>(null);
  const [connecting, setConnecting] = useState(false);

  const [repos, setRepos] = useState<GitHubRepo[]>([]);
  const [loadingRepos, setLoadingRepos] = useState(false);
  const [selectedFullName, setSelectedFullName] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    return localStorage.getItem(SELECTED_REPO_KEY) || '';
  });

  const [showCreateRepo, setShowCreateRepo] = useState(false);
  const [newRepoName, setNewRepoName] = useState('guru-admin-pro-backup');
  const [newRepoPrivate, setNewRepoPrivate] = useState(true);

  const [busyAction, setBusyAction] = useState<
    'backup' | 'restore' | 'create' | 'dispatch' | null
  >(null);
  const [statusMsg, setStatusMsg] = useState<{
    tone: 'success' | 'error' | 'info';
    text: string;
    linkUrl?: string | null;
  } | null>(null);

  const [workflowAvailable, setWorkflowAvailable] = useState(false);
  const [workflowRuns, setWorkflowRuns] = useState<WorkflowRun[]>([]);
  const [copiedCallback, setCopiedCallback] = useState(false);

  const popupRef = useRef<Window | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const callbackUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/auth/callback`
      : '/auth/callback';

  const selectedRepo = repos.find((r) => r.fullName === selectedFullName) || null;

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  const fetchRepos = useCallback(async () => {
    setLoadingRepos(true);
    try {
      const resp = await fetch('/api/github/repos', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as { repos: GitHubRepo[] };
      const list = data.repos || [];
      setRepos(list);
      setSelectedFullName((prev) => {
        if (prev && list.some((r) => r.fullName === prev)) return prev;
        return list[0]?.fullName || '';
      });
    } catch {
      // Ignore transient network errors
    } finally {
      setLoadingRepos(false);
    }
  }, []);

  const fetchStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const resp = await fetch('/api/auth/status', { credentials: 'include' });
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        connected: boolean;
        configured: boolean;
        user: GitHubUser | null;
      };
      setConfigured(data.configured);
      setConnected(data.connected);
      setGhUser(data.user);
      if (data.connected) {
        void fetchRepos();
      } else {
        setRepos([]);
      }
    } catch {
      // Ignore when offline
    } finally {
      setLoadingStatus(false);
    }
  }, [fetchRepos]);

  useEffect(() => {
    void fetchStatus();
  }, [fetchStatus]);

  useEffect(() => {
    if (typeof window !== 'undefined' && selectedFullName) {
      localStorage.setItem(SELECTED_REPO_KEY, selectedFullName);
    }
  }, [selectedFullName]);

  const fetchWorkflows = useCallback(async (repo: GitHubRepo | null) => {
    if (!repo) {
      setWorkflowAvailable(false);
      setWorkflowRuns([]);
      return;
    }
    try {
      const resp = await fetch(
        `/api/github/workflows?owner=${encodeURIComponent(repo.owner)}&repo=${encodeURIComponent(repo.name)}`,
        { credentials: 'include' },
      );
      if (!resp.ok) return;
      const data = (await resp.json()) as {
        available: boolean;
        runs: WorkflowRun[];
      };
      setWorkflowAvailable(Boolean(data.available));
      setWorkflowRuns(data.runs || []);
    } catch {
      setWorkflowAvailable(false);
      setWorkflowRuns([]);
    }
  }, []);

  useEffect(() => {
    if (connected && selectedRepo) {
      void fetchWorkflows(selectedRepo);
    }
  }, [connected, selectedRepo, fetchWorkflows]);

  useEffect(() => {
    if (!connected || !selectedRepo) return;
    const hasActiveRun = workflowRuns.some(
      (r) => r.status === 'queued' || r.status === 'in_progress',
    );
    if (!hasActiveRun) return;
    const timer = window.setInterval(() => {
      void fetchWorkflows(selectedRepo);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [connected, selectedRepo, workflowRuns, fetchWorkflows]);

  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!isTrustedOAuthOrigin(event.origin)) return;
      if (!popupRef.current || event.source !== popupRef.current) return;
      if (event.data?.type === 'OAUTH_AUTH_SUCCESS') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setStatusMsg({
          tone: 'success',
          text: 'Akun GitHub berhasil terhubung.',
        });
        void fetchStatus();
      } else if (event.data?.type === 'OAUTH_AUTH_ERROR') {
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        setStatusMsg({
          tone: 'error',
          text: event.data.error || 'Autentikasi GitHub gagal.',
        });
      }
    };
    window.addEventListener('message', handleMessage);
    return () => {
      window.removeEventListener('message', handleMessage);
      stopPolling();
    };
  }, [fetchStatus, stopPolling]);

  const handleConnect = async () => {
    setStatusMsg(null);
    setConnecting(true);
    try {
      const response = await fetch('/api/auth/url', { credentials: 'include' });
      const data = (await response.json()) as { url?: string; error?: string };
      if (!response.ok || !data.url) {
        setConnecting(false);
        setStatusMsg({
          tone: 'error',
          text: data.error || 'Gagal mendapatkan URL otorisasi GitHub.',
        });
        return;
      }

      const popup = window.open(data.url, 'oauth_popup', 'width=620,height=720');
      if (!popup) {
        setConnecting(false);
        setStatusMsg({
          tone: 'error',
          text: 'Popup diblokir browser. Izinkan popup untuk menyambungkan akun GitHub.',
        });
        return;
      }

      popupRef.current = popup;
      stopPolling();
      pollTimerRef.current = window.setInterval(async () => {
        if (!popup.closed) return;
        stopPolling();
        popupRef.current = null;
        setConnecting(false);
        try {
          const statusRes = await fetch('/api/auth/status', { credentials: 'include' });
          if (statusRes.ok) {
            const statusJson = (await statusRes.json()) as { connected: boolean };
            if (statusJson.connected) {
              setStatusMsg({
                tone: 'success',
                text: 'Akun GitHub berhasil terhubung.',
              });
              void fetchStatus();
            }
          }
        } catch {
          // Ignore transient close check error
        }
      }, 500);
    } catch (err) {
      setConnecting(false);
      setStatusMsg({
        tone: 'error',
        text: err instanceof Error ? err.message : 'Gagal membuka koneksi GitHub.',
      });
    }
  };

  const handleDisconnect = async () => {
    setStatusMsg(null);
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
      setConnected(false);
      setGhUser(null);
      setRepos([]);
      setWorkflowAvailable(false);
      setWorkflowRuns([]);
      setStatusMsg({ tone: 'info', text: 'Koneksi GitHub diputuskan.' });
    } catch {
      setStatusMsg({ tone: 'error', text: 'Gagal memutuskan sesi GitHub.' });
    }
  };

  const handleCreateRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRepoName.trim()) return;
    setBusyAction('create');
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/github/repos', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newRepoName.trim(),
          isPrivate: newRepoPrivate,
        }),
      });
      const data = (await resp.json()) as { repo?: GitHubRepo; error?: string };
      if (!resp.ok || !data.repo) {
        setStatusMsg({
          tone: 'error',
          text: data.error || 'Gagal membuat repositori baru.',
        });
        return;
      }
      setRepos((prev) => [data.repo!, ...prev]);
      setSelectedFullName(data.repo.fullName);
      setShowCreateRepo(false);
      setStatusMsg({
        tone: 'success',
        text: `Repositori ${data.repo.fullName} berhasil dibuat.`,
        linkUrl: data.repo.htmlUrl,
      });
    } catch {
      setStatusMsg({ tone: 'error', text: 'Kesalahan jaringan saat membuat repositori.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleBackupToGitHub = async () => {
    if (!selectedRepo) return;
    setBusyAction('backup');
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/github/backup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: selectedRepo.owner,
          repo: selectedRepo.name,
          branch: selectedRepo.defaultBranch,
          snapshot: db,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        commitUrl?: string | null;
        filePath?: string;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        setStatusMsg({
          tone: 'error',
          text: data.error || 'Gagal mengunggah backup ke GitHub.',
        });
        return;
      }
      setStatusMsg({
        tone: 'success',
        text: `Database berhasil di-backup ke ${selectedRepo.fullName} (${data.filePath}).`,
        linkUrl: data.commitUrl,
      });
    } catch {
      setStatusMsg({ tone: 'error', text: 'Kesalahan jaringan saat backup ke GitHub.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleRestoreFromGitHub = async () => {
    if (!selectedRepo) return;
    setBusyAction('restore');
    setStatusMsg(null);
    try {
      const resp = await fetch(
        `/api/github/backup?owner=${encodeURIComponent(selectedRepo.owner)}&repo=${encodeURIComponent(selectedRepo.name)}&branch=${encodeURIComponent(selectedRepo.defaultBranch)}`,
        { credentials: 'include' },
      );
      const data = (await resp.json()) as { jsonText?: string; error?: string };
      if (!resp.ok || !data.jsonText) {
        setStatusMsg({
          tone: 'error',
          text: data.error || 'Backup tidak ditemukan di repositori ini.',
        });
        return;
      }
      const ok = onRestoreJson(data.jsonText);
      if (ok) {
        setStatusMsg({
          tone: 'success',
          text: `Database berhasil dipulihkan dari ${selectedRepo.fullName}.`,
        });
      }
    } catch {
      setStatusMsg({ tone: 'error', text: 'Kesalahan jaringan saat mengambil backup GitHub.' });
    } finally {
      setBusyAction(null);
    }
  };

  const handleTriggerWorkflow = async () => {
    if (!selectedRepo) return;
    setBusyAction('dispatch');
    setStatusMsg(null);
    try {
      const resp = await fetch('/api/github/workflows/dispatch', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          owner: selectedRepo.owner,
          repo: selectedRepo.name,
          ref: selectedRepo.defaultBranch,
        }),
      });
      const data = (await resp.json()) as { ok?: boolean; error?: string };
      if (!resp.ok || !data.ok) {
        setStatusMsg({
          tone: 'error',
          text: data.error || 'Gagal menjalankan workflow GitHub Actions.',
        });
        return;
      }
      setStatusMsg({
        tone: 'success',
        text: 'Build Native (.EXE / .APK / iOS) dipicu di GitHub Actions.',
      });
      setTimeout(() => void fetchWorkflows(selectedRepo), 2000);
    } catch {
      setStatusMsg({ tone: 'error', text: 'Kesalahan jaringan saat memicu workflow.' });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <section className="glass-surface rounded-2xl p-6 space-y-4 lg:col-span-2">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <FolderGit2 className="w-5 h-5 text-blue-600" />
            <span>Integrasi GitHub (Backup Repositori & Build Actions)</span>
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
            Hubungkan akun GitHub Anda untuk menyimpan cadangan database sekolah ke repositori pribadi, memulihkan data lintas perangkat, dan memantau build native (.EXE / .APK / iOS).
          </p>
        </div>

        {connected && ghUser ? (
          <div className="flex items-center gap-2 shrink-0">
            {isSafeGitHubUrl(ghUser.htmlUrl) && (
              <a
                href={ghUser.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl bg-white/70 dark:bg-slate-900/60 border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-2"
              >
                <img
                  src={ghUser.avatarUrl}
                  alt={ghUser.login}
                  className="w-5 h-5 rounded-full"
                />
                <span>@{ghUser.login}</span>
                <ExternalLink className="w-3 h-3 text-slate-400" />
              </a>
            )}
            <button
              type="button"
              onClick={handleDisconnect}
              className="px-3 py-2 rounded-xl bg-red-500/10 text-red-700 dark:text-red-300 text-xs font-semibold flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Putuskan</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={handleConnect}
            disabled={connecting || loadingStatus}
            className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-100 text-white text-xs font-semibold flex items-center gap-2 shrink-0 disabled:opacity-60 transition-colors"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current" aria-hidden="true">
              <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z" />
            </svg>
            <span>{connecting ? 'Menghubungkan...' : 'Hubungkan dengan GitHub'}</span>
          </button>
        )}
      </div>

      {statusMsg && (
        <div
          role={statusMsg.tone === 'error' ? 'alert' : 'status'}
          className={`rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 border ${
            statusMsg.tone === 'error'
              ? 'bg-red-500/10 border-red-500/30 text-red-700 dark:text-red-300'
              : statusMsg.tone === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
              : 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-300'
          }`}
        >
          <span>{statusMsg.text}</span>
          {isSafeGitHubUrl(statusMsg.linkUrl) && (
            <a
              href={statusMsg.linkUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline flex items-center gap-1"
            >
              <span>Lihat di GitHub</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      {!configured && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-4 space-y-2 text-xs">
          <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4" />
            <span>Konfigurasi GitHub OAuth Diperlukan</span>
          </p>
          <p className="text-slate-700 dark:text-slate-300">
            Tambahkan <code className="font-mono font-semibold">GITHUB_CLIENT_ID</code> dan{' '}
            <code className="font-mono font-semibold">GITHUB_CLIENT_SECRET</code> di{' '}
            <strong>Settings &gt; Secrets</strong>, lalu daftarkan Callback URL berikut pada GitHub OAuth App:
          </p>
          <div className="flex items-center gap-2">
            <code className="flex-1 px-3 py-2 rounded-lg bg-slate-900 text-slate-100 font-mono text-[11px] break-all">
              {callbackUrl}
            </code>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(callbackUrl);
                setCopiedCallback(true);
                setTimeout(() => setCopiedCallback(false), 2000);
              }}
              className="px-3 py-2 rounded-lg border border-slate-300/70 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              {copiedCallback ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCallback ? 'Disalin' : 'Salin URL'}</span>
            </button>
          </div>
        </div>
      )}

      {connected && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2">
          {/* Repo Selector & Backup/Restore */}
          <div className="p-4 rounded-xl bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
            <div className="flex items-center justify-between">
              <label htmlFor="gh-repo-select" className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <GitBranch className="w-4 h-4 text-blue-600" />
                <span>Repositori Target</span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void fetchRepos()}
                  disabled={loadingRepos}
                  className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                  aria-label="Muat ulang daftar repositori"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingRepos ? 'animate-spin' : ''}`} />
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateRepo((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-700 dark:text-blue-300 text-[11px] font-semibold flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Repo Baru</span>
                </button>
              </div>
            </div>

            {showCreateRepo && (
              <form onSubmit={handleCreateRepo} className="p-3 rounded-xl bg-white/80 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-700 space-y-2.5">
                <input
                  type="text"
                  value={newRepoName}
                  onChange={(e) => setNewRepoName(e.target.value)}
                  placeholder="nama-repositori-sekolah"
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300/70 dark:border-slate-700 text-xs font-mono"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newRepoPrivate}
                      onChange={(e) => setNewRepoPrivate(e.target.checked)}
                    />
                    <span>Repositori Privat</span>
                  </label>
                  <button
                    type="submit"
                    disabled={busyAction === 'create'}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {busyAction === 'create' ? 'Membuat...' : 'Buat di GitHub'}
                  </button>
                </div>
              </form>
            )}

            <select
              id="gh-repo-select"
              value={selectedFullName}
              onChange={(e) => setSelectedFullName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-white/90 dark:bg-slate-900 border border-slate-300/70 dark:border-slate-700 text-xs font-mono"
            >
              {repos.length === 0 && <option value="">Belum ada repositori</option>}
              {repos.map((r) => (
                <option key={r.id} value={r.fullName}>
                  {r.fullName} ({r.isPrivate ? 'Privat' : 'Publik'} · {r.defaultBranch})
                </option>
              ))}
            </select>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                disabled={!selectedRepo || busyAction !== null}
                onClick={handleBackupToGitHub}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{busyAction === 'backup' ? 'Mengunggah...' : 'Backup Database ke GitHub'}</span>
              </button>
              <button
                type="button"
                disabled={!selectedRepo || busyAction !== null}
                onClick={handleRestoreFromGitHub}
                className="px-3.5 py-2 rounded-xl border border-slate-300/70 dark:border-slate-700 disabled:opacity-50 text-xs font-semibold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{busyAction === 'restore' ? 'Mengambil...' : 'Pulihkan dari GitHub'}</span>
              </button>
            </div>
          </div>

          {/* GitHub Actions Native Build Status */}
          <div className="p-4 rounded-xl bg-white/60 dark:bg-slate-900/50 border border-slate-200/70 dark:border-slate-700/60 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                GitHub Actions (Build .EXE / .APK / iOS)
              </span>
              {selectedRepo && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void fetchWorkflows(selectedRepo)}
                    className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
                    aria-label="Muat ulang status workflow"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={!workflowAvailable || busyAction !== null}
                    onClick={handleTriggerWorkflow}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[11px] font-semibold flex items-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>{busyAction === 'dispatch' ? 'Memicu...' : 'Jalankan Build'}</span>
                  </button>
                </div>
              )}
            </div>

            {!workflowAvailable ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Workflow <code className="font-mono">build-native-apps.yml</code> belum terdeteksi di repositori terpilih. Jika Anda mem-push kode aplikasi ini ke repositori tersebut, build installer otomatis dapat dipicu langsung dari sini.
              </p>
            ) : workflowRuns.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Workflow siap dijalankan. Klik <strong>Jalankan Build</strong> untuk membuat installer .EXE, .APK, dan iOS.
              </p>
            ) : (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {workflowRuns.map((run) => (
                  <div
                    key={run.id}
                    className="px-3 py-2 rounded-lg bg-white/80 dark:bg-slate-950/50 space-y-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold capitalize">
                          {run.conclusion || run.status}
                        </span>
                        <span className="text-slate-500 ml-2 text-[11px]">
                          {new Date(run.createdAt).toLocaleString('id-ID')}
                        </span>
                      </div>
                      {isSafeGitHubUrl(run.htmlUrl) && (
                        <a
                          href={run.htmlUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-300 font-semibold flex items-center gap-1 shrink-0"
                        >
                          <span>Detail & Unduh</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                    {run.artifacts && run.artifacts.length > 0 && isSafeGitHubUrl(run.htmlUrl) && (
                      <div className="flex flex-wrap gap-1.5">
                        {run.artifacts.map((art) => (
                          <a
                            key={art.id}
                            href={run.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-mono text-[10px] font-semibold"
                          >
                            {art.name} ({Math.max(1, Math.round(art.sizeInBytes / (1024 * 1024)))} MB)
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
