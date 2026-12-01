import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import rawFirebaseConfig from '../../firebase-applet-config.json';

// Strip empty optional keys (e.g. measurementId: "", recaptchaSiteKey: "")
// so optional Firebase services never fail at runtime on blank strings.
const sanitizedFirebaseConfig: FirebaseOptions = {
  apiKey: rawFirebaseConfig.apiKey,
  authDomain: rawFirebaseConfig.authDomain,
  projectId: rawFirebaseConfig.projectId,
  storageBucket: rawFirebaseConfig.storageBucket,
  messagingSenderId: rawFirebaseConfig.messagingSenderId,
  appId: rawFirebaseConfig.appId,
  ...(rawFirebaseConfig.measurementId?.trim()
    ? { measurementId: rawFirebaseConfig.measurementId.trim() }
    : {}),
};

export const FIREBASE_PROJECT_ID = rawFirebaseConfig.projectId;
export const FIRESTORE_DATABASE_ID = rawFirebaseConfig.firestoreDatabaseId;
export const BOOTSTRAP_ADMIN_EMAIL = 'dangne1211@gmail.com';
export const FIRESTORE_QUOTA_UPGRADE_URL = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/firestore/databases/${FIRESTORE_DATABASE_ID}/data?openUpgradeDialog=true`;

export const hasFirebaseAnalyticsConfig = Boolean(
  rawFirebaseConfig.measurementId?.trim()
);
export const hasFirebaseAppCheckConfig = Boolean(
  rawFirebaseConfig.recaptchaSiteKey?.trim()
);

const app = getApps().length ? getApps()[0] : initializeApp(sanitizedFirebaseConfig);

export const GOOGLE_CONTACTS_SCOPES = [
  'https://www.googleapis.com/auth/contacts',
  'https://www.googleapis.com/auth/contacts.other.readonly',
  'https://www.googleapis.com/auth/contacts.readonly',
  'https://www.googleapis.com/auth/directory.readonly',
  'https://www.googleapis.com/auth/user.addresses.read',
  'https://www.googleapis.com/auth/user.birthday.read',
  'https://www.googleapis.com/auth/user.emails.read',
  'https://www.googleapis.com/auth/user.gender.read',
  'https://www.googleapis.com/auth/user.organization.read',
  'https://www.googleapis.com/auth/user.phonenumbers.read',
] as const;

function createOptimizedFirestore(): Firestore {
  const dbId = rawFirebaseConfig.firestoreDatabaseId;
  if (typeof window !== 'undefined') {
    try {
      return initializeFirestore(
        app,
        {
          localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
          }),
        },
        dbId
      );
    } catch {
      // Fallback safely if Firestore was already initialized or IndexedDB is unavailable
    }
  }
  return getFirestore(app, dbId);
}

export const db = createOptimizedFirestore();
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const googleContactsAuthProvider = new GoogleAuthProvider();
for (const scope of GOOGLE_CONTACTS_SCOPES) {
  googleContactsAuthProvider.addScope(scope);
}
googleContactsAuthProvider.setCustomParameters({ prompt: 'consent select_account' });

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

export function parseFirestoreErrorInfo(error: unknown): FirestoreErrorInfo | null {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  if (!raw.trim().startsWith('{')) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (typeof parsed.error === 'string' && typeof parsed.operationType === 'string') {
      return parsed as FirestoreErrorInfo;
    }
    return null;
  } catch {
    return null;
  }
}

export function formatFriendlyFirestoreError(error: unknown): {
  title: string;
  message: string;
  upgradeUrl?: string;
} {
  const info = parseFirestoreErrorInfo(error);
  const rawMsg = (info?.error || (error instanceof Error ? error.message : String(error))).toLowerCase();

  if (
    rawMsg.includes("free daily read units per project") ||
    rawMsg.includes('quota exceeded')
  ) {
    return {
      title: 'Firestore chạm hạn mức miễn phí trong ngày',
      message:
        'Hạn mức đọc dữ liệu miễn phí hằng ngày của Firestore đã hết và sẽ tự động đặt lại vào ngày mai. Bạn có thể nâng cấp gói dự án trong Firebase Console nếu cần dùng ngay.',
      upgradeUrl: FIRESTORE_QUOTA_UPGRADE_URL,
    };
  }

  if (rawMsg.includes('permission') || rawMsg.includes('insufficient')) {
    return {
      title: 'Không có quyền thực hiện thao tác này',
      message:
        'Quy tắc bảo mật Firestore đã chặn yêu cầu vì tài khoản chưa được cấp quyền tương ứng hoặc bản ghi đã khóa trạng thái.',
    };
  }

  if (rawMsg.includes('offline') || rawMsg.includes('network') || rawMsg.includes('unavailable')) {
    return {
      title: 'Mất kết nối tới Cloud Firestore',
      message:
        'Ứng dụng tạm thời chưa kết nối được tới máy chủ Firebase. Vui lòng kiểm tra đường truyền mạng và thử lại.',
    };
  }

  return {
    title: 'Không thể đồng bộ dữ liệu Firestore',
    message: 'Đã xảy ra sự cố tạm thời khi lưu hoặc tải dữ liệu. Vui lòng thử lại sau giây lát.',
  };
}

let connectionStatus: 'checking' | 'online' | 'offline' = 'checking';

export function getFirestoreConnectionStatus(): 'checking' | 'online' | 'offline' {
  return connectionStatus;
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    connectionStatus = 'online';
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      connectionStatus = 'offline';
      console.error('Please check your Firebase configuration.');
    } else {
      // Permission-denied or not-found proves the client reached Firestore online.
      connectionStatus = 'online';
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}
