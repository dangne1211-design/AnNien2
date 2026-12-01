import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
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

  useEffect(() => {
    let settled = false;
    const finish = () => {
      if (!settled) {
        settled = true;
        setLoading(false);
      }
    };

    // Safety timeout: never trap the app on the boot splash if iframe storage blocks Firebase Auth
    const fallbackTimer = window.setTimeout(finish, 3500);

    let unsubscribe: (() => void) | undefined;
    try {
      unsubscribe = onAuthStateChanged(
        auth,
        (firebaseUser) => {
          setUser(firebaseUser);
          finish();
        },
        () => {
          setUser(null);
          finish();
        }
      );
    } catch {
      setUser(null);
      finish();
    }

    return () => {
      window.clearTimeout(fallbackTimer);
      unsubscribe?.();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (error: unknown) {
      const errObj = error as { code?: string };
      if (errObj?.code === 'auth/popup-closed-by-user') {
        return;
      }
      setAuthError('Không thể đăng nhập Google lúc này. Vui lòng thử lại.');
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    try {
      await firebaseSignOut(auth);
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
        // Firebase Auth photoURL has a ~2KB limit, so only sync HTTPS URLs directly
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
        // Non-blocking: Cloud SQL remains the primary source of truth for custom avatars
      }
    },
    []
  );

  const contextValue = useMemo(
    () => ({
      user,
      loading,
      authError,
      signInWithGoogle,
      signOut,
      getIdToken,
      updateAuthDisplayProfile,
    }),
    [user, loading, authError, signInWithGoogle, signOut, getIdToken, updateAuthDisplayProfile]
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
