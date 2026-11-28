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

// Non-secret project defaults so setting just VITE_FIREBASE_API_KEY (or pasting the API key)
// auto-connects to this ExamLens Firebase project & Firestore database.
const DEFAULT_PROJECT_METADATA: Omit<FirebaseAppletConfig, 'apiKey'> = {
  projectId: 'gen-lang-client-0506951691',
  authDomain: 'gen-lang-client-0506951691.firebaseapp.com',
  firestoreDatabaseId: 'ai-studio-fa8f2377-5751-44af-877d-254806b76f60',
  storageBucket: 'gen-lang-client-0506951691.firebasestorage.app',
  messagingSenderId: '1057588526992',
  appId: '1:1057588526992:web:848e693d3aa0d10cf0fd15',
};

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

export function saveRuntimeFirebaseConfig(input: Partial<FirebaseAppletConfig> & { apiKey: string }): void {
  if (typeof window === 'undefined') return;
  const payload: FirebaseAppletConfig = {
    apiKey: cleanString(input.apiKey),
    projectId: cleanString(input.projectId) || DEFAULT_PROJECT_METADATA.projectId,
    authDomain: cleanString(input.authDomain) || DEFAULT_PROJECT_METADATA.authDomain,
    firestoreDatabaseId:
      cleanString(input.firestoreDatabaseId) || DEFAULT_PROJECT_METADATA.firestoreDatabaseId,
    storageBucket: cleanString(input.storageBucket) || DEFAULT_PROJECT_METADATA.storageBucket,
    messagingSenderId:
      cleanString(input.messagingSenderId) || DEFAULT_PROJECT_METADATA.messagingSenderId,
    appId: cleanString(input.appId) || DEFAULT_PROJECT_METADATA.appId,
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

const localConfigModules = import.meta.glob('../../firebase-applet-config.json', {
  eager: true,
}) as Record<string, { default?: FirebaseAppletConfig }>;

const fileConfig = Object.values(localConfigModules)[0]?.default;
const runtimeConfig = readRuntimeConfig();

const resolvedApiKey =
  cleanString(import.meta.env.VITE_FIREBASE_API_KEY) ||
  cleanString(fileConfig?.apiKey) ||
  cleanString(runtimeConfig?.apiKey);

const resolvedProjectId =
  cleanString(import.meta.env.VITE_FIREBASE_PROJECT_ID) ||
  cleanString(fileConfig?.projectId) ||
  cleanString(runtimeConfig?.projectId) ||
  DEFAULT_PROJECT_METADATA.projectId;

const firebaseConfig: FirebaseAppletConfig = {
  apiKey: resolvedApiKey || 'placeholder-api-key',
  authDomain:
    cleanString(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN) ||
    cleanString(fileConfig?.authDomain) ||
    cleanString(runtimeConfig?.authDomain) ||
    (resolvedProjectId === DEFAULT_PROJECT_METADATA.projectId
      ? DEFAULT_PROJECT_METADATA.authDomain
      : `${resolvedProjectId}.firebaseapp.com`),
  projectId: resolvedProjectId,
  storageBucket:
    cleanString(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET) ||
    cleanString(fileConfig?.storageBucket) ||
    cleanString(runtimeConfig?.storageBucket) ||
    (resolvedProjectId === DEFAULT_PROJECT_METADATA.projectId
      ? DEFAULT_PROJECT_METADATA.storageBucket
      : ''),
  messagingSenderId:
    cleanString(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID) ||
    cleanString(fileConfig?.messagingSenderId) ||
    cleanString(runtimeConfig?.messagingSenderId) ||
    (resolvedProjectId === DEFAULT_PROJECT_METADATA.projectId
      ? DEFAULT_PROJECT_METADATA.messagingSenderId
      : ''),
  appId:
    cleanString(import.meta.env.VITE_FIREBASE_APP_ID) ||
    cleanString(fileConfig?.appId) ||
    cleanString(runtimeConfig?.appId) ||
    DEFAULT_PROJECT_METADATA.appId,
  firestoreDatabaseId:
    cleanString(import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID) ||
    cleanString(fileConfig?.firestoreDatabaseId) ||
    cleanString(runtimeConfig?.firestoreDatabaseId) ||
    DEFAULT_PROJECT_METADATA.firestoreDatabaseId ||
    '(default)',
};

export const isFirebaseConfigured = Boolean(
  resolvedApiKey && resolvedApiKey !== 'placeholder-api-key' && resolvedProjectId,
);

if (!isFirebaseConfigured && typeof window !== 'undefined') {
  console.warn(
    'Firebase API key is missing. Set VITE_FIREBASE_API_KEY in your build environment, provide firebase-applet-config.json, or click "Connect Firebase" in the app.',
  );
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId || '(default)');
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const BOOTSTRAPPED_ADMIN_EMAIL =
  cleanString(import.meta.env.VITE_ADMIN_EMAIL) || 'bbx25.pv@gmail.com';

export async function testConnection(): Promise<{ ok: boolean; error?: string }> {
  if (!isFirebaseConfigured) {
    return { ok: false, error: 'Firebase API key is not configured.' };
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

    // permission-denied on /test/connection confirms live round-trip to Firestore
    if (code === 'permission-denied' || message.includes('Missing or insufficient permissions')) {
      return { ok: true };
    }

    if (
      message.includes('the client is offline') ||
      code === 'unavailable' ||
      code === 'failed-precondition' ||
      message.toLowerCase().includes('api key')
    ) {
      console.error('Firebase connectivity check failed:', message);
      return { ok: false, error: message };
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
