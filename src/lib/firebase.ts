import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

export interface FirebaseAppletConfig {
  projectId: string;
  appId: string;
  apiKey: string;
  authDomain: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  messagingSenderId?: string;
}

const RUNTIME_CONFIG_STORAGE_KEY = 'examlens_firebase_config';

function cleanString(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.trim().replace(/^["']|["']$/g, '').trim();
}

function readRuntimeConfig(): Partial<FirebaseAppletConfig> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(RUNTIME_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<FirebaseAppletConfig>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

const localConfigModules = import.meta.glob('../../firebase-applet-config.json', {
  eager: true,
}) as Record<string, { default?: FirebaseAppletConfig }>;

const fileConfig = Object.values(localConfigModules)[0]?.default;
const runtimeConfig = readRuntimeConfig();

export function saveRuntimeFirebaseConfig(input: Partial<FirebaseAppletConfig> & { apiKey: string }): void {
  if (typeof window === 'undefined') return;
  const projectId =
    cleanString(input.projectId) ||
    cleanString(import.meta.env.VITE_FIREBASE_PROJECT_ID) ||
    cleanString(fileConfig?.projectId);
  const payload: FirebaseAppletConfig = {
    apiKey: cleanString(input.apiKey),
    projectId,
    authDomain:
      cleanString(input.authDomain) ||
      cleanString(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) ||
      cleanString(fileConfig?.authDomain) ||
      (projectId ? `${projectId}.firebaseapp.com` : ''),
    firestoreDatabaseId:
      cleanString(input.firestoreDatabaseId) ||
      cleanString(import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) ||
      cleanString(fileConfig?.firestoreDatabaseId) ||
      '(default)',
    storageBucket:
      cleanString(input.storageBucket) ||
      cleanString(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) ||
      cleanString(fileConfig?.storageBucket),
    messagingSenderId:
      cleanString(input.messagingSenderId) ||
      cleanString(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
      cleanString(fileConfig?.messagingSenderId),
    appId:
      cleanString(input.appId) ||
      cleanString(import.meta.env.VITE_FIREBASE_APP_ID) ||
      cleanString(fileConfig?.appId),
  };
  window.localStorage.setItem(RUNTIME_CONFIG_STORAGE_KEY, JSON.stringify(payload));
}

export function clearRuntimeFirebaseConfig(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(RUNTIME_CONFIG_STORAGE_KEY);
}

export function hasRuntimeFirebaseConfig(): boolean {
  const cfg = readRuntimeConfig();
  return Boolean(cleanString(cfg?.apiKey));
}

const resolvedApiKey =
  cleanString(import.meta.env.VITE_FIREBASE_API_KEY) ||
  cleanString(fileConfig?.apiKey) ||
  cleanString(runtimeConfig?.apiKey);

const resolvedProjectId =
  cleanString(import.meta.env.VITE_FIREBASE_PROJECT_ID) ||
  cleanString(fileConfig?.projectId) ||
  cleanString(runtimeConfig?.projectId);

const firebaseConfig: FirebaseAppletConfig = {
  apiKey: resolvedApiKey,
  authDomain:
    cleanString(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) ||
    cleanString(fileConfig?.authDomain) ||
    cleanString(runtimeConfig?.authDomain) ||
    (resolvedProjectId ? `${resolvedProjectId}.firebaseapp.com` : ''),
  projectId: resolvedProjectId,
  storageBucket:
    cleanString(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) ||
    cleanString(fileConfig?.storageBucket) ||
    cleanString(runtimeConfig?.storageBucket),
  messagingSenderId:
    cleanString(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
    cleanString(fileConfig?.messagingSenderId) ||
    cleanString(runtimeConfig?.messagingSenderId),
  appId:
    cleanString(import.meta.env.VITE_FIREBASE_APP_ID) ||
    cleanString(fileConfig?.appId) ||
    cleanString(runtimeConfig?.appId),
  firestoreDatabaseId:
    cleanString(import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) ||
    cleanString(fileConfig?.firestoreDatabaseId) ||
    cleanString(runtimeConfig?.firestoreDatabaseId) ||
    '(default)',
};

const isApiKeyPlausible =
  Boolean(resolvedApiKey) &&
  resolvedApiKey !== 'placeholder-api-key' &&
  resolvedApiKey !== 'YOUR_FIREBASE_WEB_API_KEY' &&
  resolvedApiKey.length >= 10 &&
  Boolean(resolvedProjectId);

let initializedApp: ReturnType<typeof initializeApp> | null = null;
let initializedDb: ReturnType<typeof getFirestore> | null = null;
let initializedAuth: ReturnType<typeof getAuth> | null = null;
let initializedGoogleProvider: GoogleAuthProvider | null = null;
let initError: string | null = null;

if (isApiKeyPlausible) {
  try {
    initializedApp = initializeApp(firebaseConfig);
    initializedDb = getFirestore(initializedApp, firebaseConfig.firestoreDatabaseId || '(default)');
    initializedAuth = getAuth(initializedApp);
    initializedGoogleProvider = new GoogleAuthProvider();
  } catch (err) {
    initError = err instanceof Error ? err.message : String(err);
    console.warn('Firebase initialization failed.');
    initializedApp = null;
    initializedDb = null;
    initializedAuth = null;
    initializedGoogleProvider = null;
  }
}

export const db = initializedDb;
export const auth = initializedAuth;
export const googleProvider = initializedGoogleProvider;
export const firebaseInitError = initError;
export const isFirebaseConfigured = Boolean(initializedApp && initializedDb && initializedAuth);

export function requireDb() {
  if (!initializedDb) {
    throw new Error('Firebase Firestore is not configured yet. Connect Firebase to continue.');
  }
  return initializedDb;
}

export function requireAuth() {
  if (!initializedAuth) {
    throw new Error('Firebase Auth is not configured yet. Connect Firebase to continue.');
  }
  return initializedAuth;
}

export function getSafeApiBaseUrl(): string {
  const raw = cleanString(import.meta.env.VITE_API_BASE_URL);
  if (!raw) return '';
  if (raw.startsWith('/')) return raw.replace(/\/$/, '');
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1') {
      return parsed.origin;
    }
  } catch {
    // ignore invalid URL
  }
  return '';
}

export async function testConnection(): Promise<{ ok: boolean; error?: string }> {
  if (!isFirebaseConfigured || !db) {
    return {
      ok: false,
      error: firebaseInitError || 'Firebase configuration is incomplete.',
    };
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return { ok: true };
  } catch (error) {
    const code =
      typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code: unknown }).code)
        : '';
    const message = error instanceof Error ? error.message : String(error);

    if (code === 'permission-denied' || message.includes('Missing or insufficient permissions')) {
      return { ok: true };
    }

    if (
      message.includes('the client is offline') ||
      code === 'unavailable' ||
      code === 'failed-precondition' ||
      message.toLowerCase().includes('api key')
    ) {
      return { ok: false, error: 'Unable to reach Firestore database. Check your Firebase configuration.' };
    }
    return { ok: true };
  }
}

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const currentUser = auth?.currentUser ?? null;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore operation failed:', operationType, path, errInfo.error);
  throw new Error(JSON.stringify(errInfo));
}

export function formatSafeErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof Error)) return fallback;
  const msg = error.message.trim();
  if (!msg) return fallback;
  if (msg.startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as Partial<FirestoreErrorInfo>;
      if (parsed && typeof parsed.error === 'string' && parsed.error) {
        if (parsed.error.toLowerCase().includes('permission')) {
          return 'You do not have permission to perform this action.';
        }
        return parsed.error;
      }
    } catch {
      return fallback;
    }
  }
  return msg;
}
