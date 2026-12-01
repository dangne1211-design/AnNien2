import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  GoogleAuthProvider,
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import {
  auth,
  googleAuthProvider,
  googleContactsAuthProvider,
} from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authError: string | null;
  contactsAccessToken: string | null;
  signInWithGoogle: () => Promise<void>;
  connectGoogleContacts: () => Promise<string | null>;
  clearContactsAccessToken: () => void;
  signOut: () => Promise<void>;
  getIdToken: (forceRefresh?: boolean) => Promise<string | null>;
  updateAuthDisplayProfile: (patch: {
    displayName?: string;
    photoURL?: string;
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  // Strictly in-memory OAuth token cache for Google Contacts (never stored in localStorage/sessionStorage)
  const [contactsAccessToken, setContactsAccessToken] = useState<string | null>(null);
  const isSigningInRef = useRef(false);

  useEffect(() => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        setLoading(false);
      }
    };

    const fallbackTimer = window.setTimeout(finish, 3500);

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onAuthStateChanged(
        auth,
        (firebaseUser) => {
          setUser(firebaseUser);
          if (!firebaseUser && !isSigningInRef.current) {
            setContactsAccessToken(null);
          }
          finish();
        },
        () => {
          setUser(null);
          setContactsAccessToken(null);
          finish();
        }
      );
    } catch {
      setUser(null);
      setContactsAccessToken(null);
      finish();
    }

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe?.();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    isSigningInRef.current = true;
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      setUser(result.user);
    } catch (error: unknown) {
      const errObj = error as { code?: string };
      if (errObj?.code === 'auth/popup-closed-by-user') {
        return;
      }
      setAuthError('Không thể đăng nhập Google lúc này. Vui lòng thử lại.');
    } finally {
      isSigningInRef.current = false;
    }
  }, []);

  const connectGoogleContacts = useCallback(async (): Promise<string | null> => {
    setAuthError(null);
    isSigningInRef.current = true;
    try {
      const result = await signInWithPopup(auth, googleContactsAuthProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken ?? null;
      setUser(result.user);
      if (token) {
        setContactsAccessToken(token);
      }
      return token;
    } catch (error: unknown) {
      const errObj = error as { code?: string };
      if (errObj?.code === 'auth/popup-closed-by-user') {
        return null;
      }
      setAuthError('Không thể kết nối quyền Danh bạ Google lúc này. Vui lòng thử lại.');
      return null;
    } finally {
      isSigningInRef.current = false;
    }
  }, []);

  const clearContactsAccessToken = useCallback(() => {
    setContactsAccessToken(null);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      await firebaseSignOut(auth);
      setContactsAccessToken(null);
    } catch {
      setAuthError('Không thể đăng xuất lúc này.');
    }
  }, []);

  const getIdToken = useCallback(async (forceRefresh = false): Promise<string | null> => {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  }, []);

  const updateAuthDisplayProfile = useCallback(
    async (patch: { displayName?: string; photoURL?: string }) => {
      if (!auth.currentUser) return;
      try {
        const safePatch: { displayName?: string; photoURL?: string } = {};
        if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
          safePatch.displayName = patch.displayName.trim();
        }
        if (
          typeof patch.photoURL === 'string' &&
          patch.photoURL.startsWith('https://') &&
          patch.photoURL.length <= 1024
        ) {
          safePatch.photoURL = patch.photoURL;
        }
        if (Object.keys(safePatch).length > 0) {
          await updateProfile(auth.currentUser, safePatch);
          setUser(auth.currentUser);
        }
      } catch {
        // Non-blocking: Firestore remains primary source of truth for custom avatars
      }
    },
    []
  );

  const contextValue = useMemo(
    () => ({
      user,
      loading,
      authError,
      contactsAccessToken,
      signInWithGoogle,
      connectGoogleContacts,
      clearContactsAccessToken,
      signOut,
      getIdToken,
      updateAuthDisplayProfile,
    }),
    [
      user,
      loading,
      authError,
      contactsAccessToken,
      signInWithGoogle,
      connectGoogleContacts,
      clearContactsAccessToken,
      signOut,
      getIdToken,
      updateAuthDisplayProfile,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth phải được dùng trong AuthProvider');
  }
  return ctx;
};
