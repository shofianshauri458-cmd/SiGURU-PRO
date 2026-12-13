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
let isWorkspaceSigningIn = false;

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
    }
    return result.user;
  } finally {
    isWorkspaceSigningIn = false;
  }
}

export async function signInWithGoogleWorkspace(): Promise<{ user: FirebaseUser; accessToken: string }> {
  isWorkspaceSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Token akses Google Sheets & Drive tidak diterima. Silakan coba login ulang.');
    }
    cachedWorkspaceAccessToken = credential.accessToken;
    return { user: result.user, accessToken: credential.accessToken };
  } finally {
    isWorkspaceSigningIn = false;
  }
}

export function getWorkspaceAccessToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
}

export async function signOutFirebase(): Promise<void> {
  cachedWorkspaceAccessToken = null;
  await signOut(auth);
}

export function subscribeFirebaseAuth(callback: (user: FirebaseUser | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user && !isWorkspaceSigningIn) {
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
  try {
    await setDoc(
      doc(db, 'schools', database.school.id),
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
        ownerId: user.uid,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    return { synced: true, message: 'Sinkronisasi ke Firebase Firestore berhasil.' };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, schoolPath);
  }
}
