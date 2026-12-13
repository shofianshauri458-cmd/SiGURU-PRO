import 'dotenv/config';
import crypto from 'node:crypto';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import {
  SESSION_COOKIE_NAME,
  STATE_COOKIE_NAME,
  consumeOAuthState,
  createOAuthState,
  deleteSessionToken,
  getRedirectUri,
  getSessionToken,
  isAllowedRequestOrigin,
  renderOAuthCallbackHtml,
  saveSessionToken,
} from './server/oauthHelpers.ts';

const GITHUB_AUTHORIZE_URL = 'https://github.com/login/oauth/authorize';
const GITHUB_TOKEN_URL = 'https://github.com/login/oauth/access_token';
const GITHUB_API_BASE = 'https://api.github.com';
const GITHUB_SCOPE = 'read:user repo workflow';
const BACKUP_FILE_PATH = 'backups/guru-admin-pro-backup.json';

const VALID_SLUG_REGEX = /^[a-zA-Z0-9._-]{1,100}$/;
const VALID_BRANCH_REGEX = /^[a-zA-Z0-9._/-]{1,120}$/;

function isSafeSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    VALID_SLUG_REGEX.test(value) &&
    value !== '.' &&
    value !== '..'
  );
}

function isSafeBranch(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    VALID_BRANCH_REGEX.test(value) &&
    !value.includes('..')
  );
}

function githubHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'Guru-Admin-Pro-App',
  };
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));
app.use(cookieParser());

const BASE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/',
};

const STATE_COOKIE_BASE = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/auth/callback',
};

// 1. Return GitHub OAuth authorization URL and set browser-bound state nonce cookie
app.get('/api/auth/url', (_req, res) => {
  const clientId = process.env['GITHUB_CLIENT_ID'];
  if (!clientId) {
    res.status(500).json({
      error: 'GITHUB_CLIENT_ID belum dikonfigurasi di Settings > Secrets.',
    });
    return;
  }

  const { state, nonce } = createOAuthState();
  res.cookie(STATE_COOKIE_NAME, nonce, {
    ...STATE_COOKIE_BASE,
    maxAge: 10 * 60 * 1000,
  });

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: getRedirectUri('/auth/callback'),
    response_type: 'code',
    scope: GITHUB_SCOPE,
    state,
  });
  res.json({ url: `${GITHUB_AUTHORIZE_URL}?${params.toString()}` });
});

// 2. Callback handler - register BOTH with and without trailing slash
app.get(['/auth/callback', '/auth/callback/'], async (req, res) => {
  const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
  const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
  const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
  const stateNonce = req.cookies?.[STATE_COOKIE_NAME] as string | undefined;

  res.clearCookie(STATE_COOKIE_NAME, STATE_COOKIE_BASE);

  if (error || !code || !consumeOAuthState(state, stateNonce)) {
    res
      .status(400)
      .type('html')
      .send(renderOAuthCallbackHtml(false, error || 'Invalid OAuth state'));
    return;
  }

  try {
    const tokenResp = await fetch(GITHUB_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: process.env['GITHUB_CLIENT_ID'] || '',
        client_secret: process.env['GITHUB_CLIENT_SECRET'] || '',
        code,
        redirect_uri: getRedirectUri('/auth/callback'),
      }),
    });

    const tokenData = (await tokenResp.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenResp.ok || !tokenData.access_token) {
      throw new Error(
        tokenData.error_description || tokenData.error || 'Token exchange failed',
      );
    }

    const sessionId = crypto.randomBytes(32).toString('hex');
    saveSessionToken(sessionId, tokenData.access_token);
    res.cookie(SESSION_COOKIE_NAME, sessionId, {
      ...BASE_COOKIE_OPTIONS,
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    res.type('html').send(renderOAuthCallbackHtml(true));
  } catch (err) {
    console.error('GitHub OAuth callback error:', err);
    res
      .status(500)
      .type('html')
      .send(renderOAuthCallbackHtml(false, 'Penukaran token GitHub gagal'));
  }
});

// 3. Check GitHub connection status and return authenticated GitHub user profile
app.get('/api/auth/status', async (req, res) => {
  const configured = Boolean(
    process.env['GITHUB_CLIENT_ID'] && process.env['GITHUB_CLIENT_SECRET'],
  );
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.json({ connected: false, configured, user: null });
    return;
  }

  try {
    const userResp = await fetch(`${GITHUB_API_BASE}/user`, {
      headers: githubHeaders(token),
    });
    if (!userResp.ok) {
      deleteSessionToken(sid);
      res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
      res.json({ connected: false, configured, user: null });
      return;
    }
    const profile = (await userResp.json()) as {
      login: string;
      name: string | null;
      avatar_url: string;
      html_url: string;
    };
    res.json({
      connected: true,
      configured,
      user: {
        login: profile.login,
        name: profile.name || profile.login,
        avatarUrl: profile.avatar_url,
        htmlUrl: profile.html_url,
      },
    });
  } catch {
    res.json({ connected: true, configured, user: null });
  }
});

// 4. Logout from GitHub OAuth session (CSRF protected via exact Origin check)
app.post('/api/auth/logout', (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  deleteSessionToken(sid);
  res.clearCookie(SESSION_COOKIE_NAME, BASE_COOKIE_OPTIONS);
  res.json({ ok: true });
});

// 5. List authenticated user's GitHub repositories
app.get('/api/github/repos', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Belum terhubung ke GitHub.' });
    return;
  }

  try {
    const ghResp = await fetch(
      `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=30&affiliation=owner,collaborator`,
      { headers: githubHeaders(token) },
    );
    if (!ghResp.ok) {
      res.status(ghResp.status).json({ error: 'Gagal mengambil daftar repositori GitHub.' });
      return;
    }
    const repos = (await ghResp.json()) as Array<{
      id: number;
      name: string;
      full_name: string;
      private: boolean;
      default_branch: string;
      html_url: string;
      updated_at: string;
      owner: { login: string };
    }>;
    res.json({
      repos: repos.map((r) => ({
        id: r.id,
        name: r.name,
        owner: r.owner.login,
        fullName: r.full_name,
        isPrivate: r.private,
        defaultBranch: r.default_branch,
        htmlUrl: r.html_url,
        updatedAt: r.updated_at,
      })),
    });
  } catch {
    res.status(500).json({ error: 'Kesalahan jaringan saat menghubungi GitHub API.' });
  }
});

// 6. Create a new repository on the user's GitHub account
app.post('/api/github/repos', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Belum terhubung ke GitHub.' });
    return;
  }

  const { name, isPrivate, description } = (req.body || {}) as {
    name?: unknown;
    isPrivate?: unknown;
    description?: unknown;
  };
  if (!isSafeSlug(name)) {
    res.status(400).json({
      error: 'Nama repositori hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.',
    });
    return;
  }

  try {
    const ghResp = await fetch(`${GITHUB_API_BASE}/user/repos`, {
      method: 'POST',
      headers: {
        ...githubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name,
        private: isPrivate !== false,
        description:
          typeof description === 'string' && description.trim()
            ? description.trim().slice(0, 200)
            : 'Backup & sinkronisasi data GURU ADMIN PRO',
        auto_init: true,
      }),
    });
    const data = (await ghResp.json()) as {
      id?: number;
      name?: string;
      full_name?: string;
      private?: boolean;
      default_branch?: string;
      html_url?: string;
      updated_at?: string;
      owner?: { login: string };
      message?: string;
    };
    if (!ghResp.ok || !data.id || !data.owner) {
      res.status(ghResp.status).json({
        error: data.message || 'Gagal membuat repositori GitHub.',
      });
      return;
    }
    res.json({
      repo: {
        id: data.id,
        name: data.name,
        owner: data.owner.login,
        fullName: data.full_name,
        isPrivate: Boolean(data.private),
        defaultBranch: data.default_branch || 'main',
        htmlUrl: data.html_url,
        updatedAt: data.updated_at || new Date().toISOString(),
      },
    });
  } catch {
    res.status(500).json({ error: 'Kesalahan saat membuat repositori di GitHub.' });
  }
});

// 7. Backup AppDatabase JSON snapshot to a selected GitHub repository
app.post('/api/github/backup', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Belum terhubung ke GitHub.' });
    return;
  }

  const { owner, repo, branch, snapshot } = (req.body || {}) as {
    owner?: unknown;
    repo?: unknown;
    branch?: unknown;
    snapshot?: unknown;
  };
  if (!isSafeSlug(owner) || !isSafeSlug(repo)) {
    res.status(400).json({ error: 'Parameter owner atau repo tidak valid.' });
    return;
  }
  if (branch !== undefined && !isSafeBranch(branch)) {
    res.status(400).json({ error: 'Nama branch tidak valid.' });
    return;
  }
  if (!snapshot || typeof snapshot !== 'object') {
    res.status(400).json({ error: 'Data backup tidak valid.' });
    return;
  }

  const contentsUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${BACKUP_FILE_PATH}`;
  const targetBranch = isSafeBranch(branch) ? branch : undefined;

  try {
    let existingSha: string | undefined;
    const checkUrl = targetBranch
      ? `${contentsUrl}?ref=${encodeURIComponent(targetBranch)}`
      : contentsUrl;
    const existingResp = await fetch(checkUrl, { headers: githubHeaders(token) });
    if (existingResp.ok) {
      const existingData = (await existingResp.json()) as { sha?: string };
      existingSha = existingData.sha;
    }

    const contentBase64 = Buffer.from(
      JSON.stringify(snapshot, null, 2),
      'utf8',
    ).toString('base64');

    const putBody: Record<string, unknown> = {
      message: `Backup GURU ADMIN PRO (${new Date().toISOString()})`,
      content: contentBase64,
    };
    if (existingSha) putBody['sha'] = existingSha;
    if (targetBranch) putBody['branch'] = targetBranch;

    const putResp = await fetch(contentsUrl, {
      method: 'PUT',
      headers: {
        ...githubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(putBody),
    });

    const putData = (await putResp.json()) as {
      commit?: { html_url?: string; sha?: string };
      content?: { html_url?: string };
      message?: string;
    };
    if (!putResp.ok) {
      res.status(putResp.status).json({
        error: putData.message || 'Gagal mengunggah backup ke repositori GitHub.',
      });
      return;
    }

    res.json({
      ok: true,
      commitUrl: putData.commit?.html_url || putData.content?.html_url || null,
      commitSha: putData.commit?.sha || null,
      filePath: BACKUP_FILE_PATH,
    });
  } catch {
    res.status(500).json({ error: 'Kesalahan jaringan saat backup ke GitHub.' });
  }
});

// 8. Restore AppDatabase JSON snapshot from a selected GitHub repository
app.get('/api/github/backup', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Belum terhubung ke GitHub.' });
    return;
  }

  const owner = req.query['owner'];
  const repo = req.query['repo'];
  const branch = req.query['branch'];

  if (!isSafeSlug(owner) || !isSafeSlug(repo)) {
    res.status(400).json({ error: 'Parameter owner atau repo tidak valid.' });
    return;
  }
  if (branch !== undefined && !isSafeBranch(branch)) {
    res.status(400).json({ error: 'Nama branch tidak valid.' });
    return;
  }

  const baseUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${BACKUP_FILE_PATH}`;
  const fetchUrl = isSafeBranch(branch)
    ? `${baseUrl}?ref=${encodeURIComponent(branch)}`
    : baseUrl;

  try {
    const ghResp = await fetch(fetchUrl, { headers: githubHeaders(token) });
    if (ghResp.status === 404) {
      res.status(404).json({
        error: `File ${BACKUP_FILE_PATH} belum ditemukan di repositori ${owner}/${repo}.`,
      });
      return;
    }
    if (!ghResp.ok) {
      res.status(ghResp.status).json({ error: 'Gagal mengambil backup dari GitHub.' });
      return;
    }
    const fileData = (await ghResp.json()) as { content?: string; encoding?: string };
    if (!fileData.content || fileData.encoding !== 'base64') {
      res.status(422).json({ error: 'Format file backup GitHub tidak valid.' });
      return;
    }
    const decodedJson = Buffer.from(fileData.content, 'base64').toString('utf8');
    res.json({ jsonText: decodedJson });
  } catch {
    res.status(500).json({ error: 'Kesalahan jaringan saat mengambil backup dari GitHub.' });
  }
});

// 9. Inspect native build workflow runs on a connected repository
app.get('/api/github/workflows', async (req, res) => {
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Belum terhubung ke GitHub.' });
    return;
  }
  const owner = req.query['owner'];
  const repo = req.query['repo'];
  if (!isSafeSlug(owner) || !isSafeSlug(repo)) {
    res.status(400).json({ error: 'Parameter owner atau repo tidak valid.' });
    return;
  }

  try {
    const runsUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/build-native-apps.yml/runs?per_page=5`;
    const ghResp = await fetch(runsUrl, { headers: githubHeaders(token) });
    if (ghResp.status === 404) {
      res.json({ available: false, runs: [] });
      return;
    }
    if (!ghResp.ok) {
      res.json({ available: false, runs: [] });
      return;
    }
    const data = (await ghResp.json()) as {
      workflow_runs?: Array<{
        id: number;
        status: string;
        conclusion: string | null;
        html_url: string;
        created_at: string;
      }>;
    };
    const rawRuns = data.workflow_runs || [];
    const latestCompleted = rawRuns.find((r) => r.status === 'completed');
    let latestArtifacts: Array<{ id: number; name: string; sizeInBytes: number }> = [];

    if (latestCompleted) {
      const artResp = await fetch(
        `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/runs/${latestCompleted.id}/artifacts`,
        { headers: githubHeaders(token) },
      );
      if (artResp.ok) {
        const artData = (await artResp.json()) as {
          artifacts?: Array<{ id: number; name: string; size_in_bytes: number; expired: boolean }>;
        };
        latestArtifacts = (artData.artifacts || [])
          .filter((a) => !a.expired)
          .map((a) => ({ id: a.id, name: a.name, sizeInBytes: a.size_in_bytes }));
      }
    }

    res.json({
      available: true,
      runs: rawRuns.map((r) => ({
        id: r.id,
        status: r.status,
        conclusion: r.conclusion,
        htmlUrl: r.html_url,
        createdAt: r.created_at,
        artifacts: latestCompleted && r.id === latestCompleted.id ? latestArtifacts : [],
      })),
    });
  } catch {
    res.json({ available: false, runs: [] });
  }
});

// 10. Trigger native build GitHub Action (workflow_dispatch)
app.post('/api/github/workflows/dispatch', async (req, res) => {
  if (!isAllowedRequestOrigin(req.headers.origin)) {
    res.status(403).json({ error: 'Forbidden origin' });
    return;
  }
  const sid = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const token = getSessionToken(sid);
  if (!token) {
    res.status(401).json({ error: 'Belum terhubung ke GitHub.' });
    return;
  }
  const { owner, repo, ref } = (req.body || {}) as {
    owner?: unknown;
    repo?: unknown;
    ref?: unknown;
  };
  if (!isSafeSlug(owner) || !isSafeSlug(repo) || !isSafeBranch(ref)) {
    res.status(400).json({ error: 'Parameter repositori atau branch tidak valid.' });
    return;
  }

  try {
    const dispatchUrl = `${GITHUB_API_BASE}/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows/build-native-apps.yml/dispatches`;
    const ghResp = await fetch(dispatchUrl, {
      method: 'POST',
      headers: {
        ...githubHeaders(token),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ ref }),
    });
    if (!ghResp.ok) {
      const errBody = (await ghResp.json().catch(() => ({}))) as { message?: string };
      res.status(ghResp.status).json({
        error:
          errBody.message ||
          'Workflow build-native-apps.yml belum tersedia di repositori ini atau gagal dijalankan.',
      });
      return;
    }
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Gagal memicu GitHub Actions.' });
  }
});

async function startServer() {
  const port = Number(process.env['PORT'] || 3000);
  const httpServer = http.createServer(app);
  if (process.env['NODE_ENV'] !== 'production') {
    const disableHmr = process.env['DISABLE_HMR'] === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        watch: disableHmr ? null : {},
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve('dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
