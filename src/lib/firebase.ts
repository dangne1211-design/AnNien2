import { initializeApp, getApps, type FirebaseOptions } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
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

export const hasFirebaseAnalyticsConfig = Boolean(
  rawFirebaseConfig.measurementId?.trim()
);
export const hasFirebaseAppCheckConfig = Boolean(
  rawFirebaseConfig.recaptchaSiteKey?.trim()
);

const app = getApps().length ? getApps()[0] : initializeApp(sanitizedFirebaseConfig);

export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });
