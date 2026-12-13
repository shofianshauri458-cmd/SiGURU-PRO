import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  serverTimestamp,
  enableIndexedDbPersistence,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AppDatabase } from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = initializeApp(firebaseConfig);
const configuredFirestoreDbId = (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId;
export const db = configuredFirestoreDbId ? getFirestore(app, configuredFirestoreDbId) : getFirestore(app);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/spreadsheets',
  'https://www.googleapis.com/auth/drive.file',
] as const;

for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}

// Strict in-memory cache for Google Workspace OAuth access token (never persisted to storage)
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceUserEmail: string | null = null;
let isWorkspaceSigningIn = false;

interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleIdentityGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (response: GisTokenResponse) => void;
        error_callback?: (error: { type?: string; message?: string }) => void;
      }) => GisTokenClient;
    };
  };
}

let gisLoadPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Identity Services hanya tersedia di browser.'));
  }
  const win = window as unknown as { google?: GoogleIdentityGlobal };
  if (win.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-gis-client="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Gagal memuat Google Identity Services.')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.gisClient = 'true';
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Gagal memuat skrip Google Identity Services. Periksa koneksi internet Anda.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

async function requestTokenViaGis(): Promise<{ email: string | null; accessToken: string }> {
  const clientId = (firebaseConfig as { oAuthClientId?: string }).oAuthClientId;
  if (!clientId) {
    throw new Error('OAuth Client ID belum dikonfigurasi pada proyek ini.');
  }

  await loadGoogleIdentityScript();
  const win = window as unknown as { google?: GoogleIdentityGlobal };
  const initTokenClient = win.google?.accounts?.oauth2?.initTokenClient;
  if (!initTokenClient) {
    throw new Error('Layanan Google OAuth di browser belum siap.');
  }

  const accessToken = await new Promise<string>((resolve, reject) => {
    const client = initTokenClient({
      client_id: clientId,
      scope: WORKSPACE_SCOPES.join(' '),
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Otorisasi Google tidak disetujui.'));
          return;
        }
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Popup OAuth Google dibatalkan atau diblokir.'));
      },
    });
    client.requestAccessToken({ prompt: 'consent' });
  });

  let email: string | null = null;
  try {
    const aboutRes = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (aboutRes.ok) {
      const aboutData = (await aboutRes.json()) as { user?: { emailAddress?: string } };
      email = aboutData.user?.emailAddress ?? null;
    }
  } catch {
    // Email lookup is optional; token itself grants Drive & Sheets access
  }

  return { email, accessToken };
}

export function isUnauthorizedDomainError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  return (
    raw.includes('auth/unauthorized-domain') ||
    raw.includes('unauthorized-domain') ||
    raw.includes('origin_mismatch') ||
    raw.includes('redirect_uri_mismatch') ||
    raw.includes('idpiframe_initialization_failed')
  );
}

export function formatGoogleAuthErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (raw.includes('popup-closed-by-user') || raw.includes('popup_closed')) {
    return 'Popup login Google ditutup sebelum selesai. Silakan klik "Sign in with Google" kembali.';
  }
  if (isUnauthorizedDomainError(err)) {
    return `Domain "${host || 'aplikasi ini'}" belum diizinkan pada Firebase Auth / OAuth Console (auth/unauthorized-domain). Gunakan tab "Mode Bridge Apps Script" di bawah agar langsung terhubung ke 1 Google Spreadsheet di semua HP & Laptop tanpa error domain!`;
  }
  if (raw.includes('popup-blocked')) {
    return 'Popup login Google diblokir oleh browser. Izinkan popup untuk situs ini atau gunakan tab "Mode Bridge Apps Script".';
  }
  return raw || 'Gagal menghubungkan akun Google Drive & Spreadsheet.';
}

// Enable offline persistence when supported by browser
if (typeof window !== 'undefined') {
  enableIndexedDbPersistence(db).catch(() => {
    // Multi-tab or unsupported browser mode falls back cleanly to memory + localStorage cache
  });
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    return false;
  }
}

// Run initial connection check on module boot
if (typeof window !== 'undefined') {
  void testConnection();
}

export async function signInWithGoogleFirebase(): Promise<FirebaseUser> {
  isWorkspaceSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) {
      cachedWorkspaceAccessToken = credential.accessToken;
      cachedWorkspaceUserEmail = result.user.email ?? null;
    }
    return result.user;
  } finally {
    isWorkspaceSigningIn = false;
  }
}

export async function signInWithGoogleWorkspace(): Promise<{
  email: string | null;
  accessToken: string;
  authVia: 'firebase' | 'gis';
}> {
  isWorkspaceSigningIn = true;
  try {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (!credential?.accessToken) {
        throw new Error('Token akses Google Sheets & Drive tidak diterima. Silakan coba login ulang.');
      }
      cachedWorkspaceAccessToken = credential.accessToken;
      cachedWorkspaceUserEmail = result.user.email ?? null;
      return { email: result.user.email ?? null, accessToken: credential.accessToken, authVia: 'firebase' };
    } catch (firebaseErr) {
      const msg = firebaseErr instanceof Error ? firebaseErr.message : String(firebaseErr ?? '');
      const shouldTryGisFallback =
        isUnauthorizedDomainError(firebaseErr) ||
        msg.includes('operation-not-supported-in-this-environment') ||
        msg.includes('popup-blocked');

      if (!shouldTryGisFallback) {
        throw firebaseErr;
      }

      const gisResult = await requestTokenViaGis();
      cachedWorkspaceAccessToken = gisResult.accessToken;
      cachedWorkspaceUserEmail = gisResult.email;
      return { ...gisResult, authVia: 'gis' };
    }
  } finally {
    isWorkspaceSigningIn = false;
  }
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function getWorkspaceUserEmail(): string | null {
  return cachedWorkspaceUserEmail;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceUserEmail = null;
}

export async function signOutFirebase(): Promise<void> {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceUserEmail = null;
  await signOut(auth);
}

export function subscribeFirebaseAuth(callback: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !isWorkspaceSigningIn && !cachedWorkspaceAccessToken) {
      cachedWorkspaceAccessToken = null;
    }
    callback(user);
  });
}

export async function syncSchoolSnapshotToFirestore(database: AppDatabase): Promise<{ synced: boolean; message: string }> {
  const user = auth.currentUser;
  if (!user) {
    return {
      synced: false,
      message: 'Perubahan tersimpan di database lokal. Masuk dengan Google Firebase untuk sinkronisasi cloud lintas perangkat.',
    };
  }
  const schoolPath = `schools/${database.school.id}`;
  const schoolRef = doc(db, 'schools', database.school.id);
  try {
    let ownerId = user.uid;
    try {
      const existingSnap = await getDoc(schoolRef);
      if (existingSnap.exists()) {
        const existingOwnerId = existingSnap.data()?.ownerId;
        if (typeof existingOwnerId === 'string' && existingOwnerId.trim()) {
          ownerId = existingOwnerId;
        }
      }
    } catch {
      // Proceed with current user uid when offline or first creation
    }

    await setDoc(
      schoolRef,
      {
        id: database.school.id,
        name: database.school.name,
        npsn: database.school.npsn,
        nss: database.school.nss,
        level: database.school.level,
        status: database.school.status,
        address: database.school.address,
        village: database.school.village,
        district: database.school.district,
        city: database.school.city,
        province: database.school.province,
        postalCode: database.school.postalCode,
        email: database.school.email,
        phone: database.school.phone,
        website: database.school.website,
        principalName: database.school.principalName,
        principalNip: database.school.principalNip,
        activeYear: database.school.activeYear,
        activeSemester: database.school.activeSemester,
        ownerId,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return { synced: true, message: 'Sinkronisasi ke Firebase Firestore berhasil.' };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, schoolPath);
  }
}
