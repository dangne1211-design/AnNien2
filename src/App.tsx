import React, { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AnNhienProvider, useAnNhien } from './context/AnNhienContext';
import { UserRole } from './types/annhien';
import { PhoneFrame } from './components/PhoneFrame';
import { WelcomeAuthScreen } from './components/auth/WelcomeAuthScreen';
import { SeniorView } from './components/senior/SeniorView';
import { FamilyView } from './components/family/FamilyView';
import { VolunteerView } from './components/volunteer/VolunteerView';
import { AdminView } from './components/admin/AdminView';
import {
  BrandTransitionOverlay,
  BrandTransitionState,
  BrandTransitionVariant,
} from './components/shared/AnNienMotion';
import { AppBootSkeleton } from './components/shared/AnNienSkeleton';

const ROLE_TRANSITION_COPY: Record<
  UserRole,
  { title: string; subtitle: string }
> = {
  senior: {
    title: 'An Niên',
    subtitle: 'Không gian Người cao tuổi · Chữ lớn, ấm áp & an toàn',
  },
  family: {
    title: 'An Niên',
    subtitle: 'Góc nhìn Con cháu · Kết nối & đồng hành cùng gia đình',
  },
  volunteer: {
    title: 'An Niên',
    subtitle: 'Cổng CTV Sinh viên · Lan tỏa yêu thương tuổi vàng',
  },
  admin: {
    title: 'An Niên',
    subtitle: 'Trung tâm Quản trị · Minh bạch tài chính & an toàn',
  },
};

const ActiveRoleViewport: React.FC = () => {
  const { user, loading: authLoading } = useAuth();
  const {
    appMode,
    enterDemoMode,
    accountRole,
    cloudStateLoaded,
    selectAccountRole,
    setAdminPinOpen,
    activeRole,
  } = useAnNhien();

  const isLoadingProfile = appMode === 'real' && (authLoading || (Boolean(user) && !cloudStateLoaded));
  const effectiveRole: UserRole | null =
    appMode === 'demo' ? activeRole : accountRole;

  const [transition, setTransition] = useState<BrandTransitionState>({
    visible: true,
    variant: 'launch',
    title: 'An Niên',
    subtitle: 'Chăm sóc tinh thần · Bạn đồng hành tuổi vàng',
    accentRole: 'brand',
  });

  const timerRef = useRef<number | null>(null);
  const prevUserUidRef = useRef<string | null>(null);
  const prevAppModeRef = useRef(appMode);
  const prevEffectiveRoleRef = useRef<UserRole | null>(effectiveRole);
  const didInitRef = useRef(false);

  const clearTransitionTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const triggerBrandTransition = useCallback(
    (
      variant: Exclude<BrandTransitionVariant, 'loading'>,
      accentRole: UserRole | 'brand',
      title: string,
      subtitle: string,
      durationMs: number
    ) => {
      clearTransitionTimer();
      setTransition({
        visible: true,
        variant,
        title,
        subtitle,
        accentRole,
      });
      timerRef.current = window.setTimeout(() => {
        setTransition((prev) => ({ ...prev, visible: false }));
        timerRef.current = null;
      }, durationMs);
    },
    [clearTransitionTimer]
  );

  // 1. Cold launch entrance splash (~0.85s)
  useEffect(() => {
    timerRef.current = window.setTimeout(() => {
      setTransition((prev) =>
        prev.variant === 'launch' ? { ...prev, visible: false } : prev
      );
      timerRef.current = null;
    }, 850);

    return () => {
      clearTransitionTimer();
    };
  }, [clearTransitionTimer]);

  // 2. Watch Login, Demo Entry, and Onboarding Role Pick (keep live role switching instant)
  useEffect(() => {
    const currentUid = user?.uid ?? null;

    if (!didInitRef.current) {
      didInitRef.current = true;
      prevUserUidRef.current = currentUid;
      prevAppModeRef.current = appMode;
      prevEffectiveRoleRef.current = effectiveRole;
      return;
    }

    // Just signed in with Google
    if (!prevUserUidRef.current && currentUid) {
      const targetRole = accountRole;
      const copy = targetRole
        ? ROLE_TRANSITION_COPY[targetRole]
        : {
            title: 'Chào mừng trở lại',
            subtitle: 'Đang mở hồ sơ An Niên của bạn...',
          };
      triggerBrandTransition('login', targetRole ?? 'brand', copy.title, copy.subtitle, 580);
    } else if (prevAppModeRef.current !== appMode) {
      // Entered or exited Demo mode
      if (appMode === 'demo') {
        const copy = ROLE_TRANSITION_COPY[activeRole];
        triggerBrandTransition('login', activeRole, copy.title, copy.subtitle, 540);
      } else {
        triggerBrandTransition(
          'login',
          'brand',
          'An Niên',
          'Chăm sóc tinh thần · Bạn đồng hành tuổi vàng',
          500
        );
      }
    } else if (
      effectiveRole &&
      prevEffectiveRoleRef.current === null
    ) {
      // Onboarding completion from role selection into the chosen role
      const copy = ROLE_TRANSITION_COPY[effectiveRole];
      triggerBrandTransition(
        'login',
        effectiveRole,
        copy.title,
        copy.subtitle,
        540
      );
    }

    prevUserUidRef.current = currentUid;
    prevAppModeRef.current = appMode;
    prevEffectiveRoleRef.current = effectiveRole;
  }, [user?.uid, appMode, activeRole, accountRole, effectiveRole, triggerBrandTransition]);

  const effectiveOverlayState: BrandTransitionState = isLoadingProfile
    ? {
        visible: true,
        variant: 'loading',
        title: 'An Niên',
        subtitle: 'Đang đồng bộ hồ sơ & dữ liệu gia đình...',
        accentRole: effectiveRole ?? 'brand',
      }
    : transition;

  const handleSkipTransition = useCallback(() => {
    if (isLoadingProfile) return;
    clearTransitionTimer();
    setTransition((prev) => ({ ...prev, visible: false }));
  }, [isLoadingProfile, clearTransitionTimer]);

  const overlayNode = (
    <BrandTransitionOverlay
      state={effectiveOverlayState}
      onSkip={isLoadingProfile ? undefined : handleSkipTransition}
    />
  );

  // Real User Mode routing (4-role demo bar is hidden; direct routing into user's saved role)
  if (appMode === 'real') {
    if (isLoadingProfile) {
      return (
        <PhoneFrame showRoleOverlayTools={false} transitionOverlay={overlayNode}>
          <AppBootSkeleton />
        </PhoneFrame>
      );
    }

    if (!user) {
      return (
        <PhoneFrame showRoleOverlayTools={false} transitionOverlay={overlayNode}>
          <WelcomeAuthScreen
            mode="login"
            onEnterDemo={enterDemoMode}
            onSelectRole={async (role) => {
              await selectAccountRole(role);
            }}
            onOpenAdminPin={() => setAdminPinOpen(true)}
          />
        </PhoneFrame>
      );
    }

    if (!accountRole) {
      return (
        <PhoneFrame showRoleOverlayTools={false} transitionOverlay={overlayNode}>
          <WelcomeAuthScreen
            mode="onboarding"
            onEnterDemo={enterDemoMode}
            onSelectRole={async (role) => {
              await selectAccountRole(role);
            }}
            onOpenAdminPin={() => setAdminPinOpen(true)}
          />
        </PhoneFrame>
      );
    }

    return (
      <PhoneFrame showRoleOverlayTools transitionOverlay={overlayNode}>
        {accountRole === 'senior' && <SeniorView />}
        {accountRole === 'family' && <FamilyView />}
        {accountRole === 'volunteer' && <VolunteerView />}
        {accountRole === 'admin' && <AdminView />}
      </PhoneFrame>
    );
  }

  // Demo Presentation Mode (4-role switcher visible)
  return (
    <PhoneFrame showRoleOverlayTools transitionOverlay={overlayNode}>
      {activeRole === 'senior' && <SeniorView />}
      {activeRole === 'family' && <FamilyView />}
      {activeRole === 'volunteer' && <VolunteerView />}
      {activeRole === 'admin' && <AdminView />}
    </PhoneFrame>
  );
};

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: unknown) {
    console.error('An Niên runtime error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[100dvh] w-full bg-[#F6F2EA] text-[#1F1C19] flex items-center justify-center p-6">
          <div className="max-w-sm w-full rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-6 text-center space-y-4">
            <h1 className="font-serif-editorial text-xl font-bold text-[#1F1C19]">
              An Niên đang tải lại dữ liệu
            </h1>
            <p className="text-xs text-[#5A534B] leading-relaxed">
              Trình duyệt gặp sự cố tạm thời khi hiển thị giao diện. Bạn hãy tải lại trang để tiếp tục sử dụng bình thường.
            </p>
            <div className="space-y-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="w-full min-h-[44px] rounded-xl bg-[#1F1C19] hover:bg-[#332E29] text-[#FFFDFA] text-xs font-bold transition-colors"
              >
                Tải lại ứng dụng
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    window.localStorage.removeItem('annhien_state_v1');
                  } catch {
                    // ignore
                  }
                  window.location.reload();
                }}
                className="w-full min-h-[42px] rounded-xl bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#5A534B] text-xs font-bold transition-colors"
              >
                Xóa bộ nhớ tạm &amp; Tải lại
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AuthProvider>
          <AnNhienProvider>
            <ActiveRoleViewport />
          </AnNhienProvider>
        </AuthProvider>
      </MotionConfig>
    </AppErrorBoundary>
  );
}
