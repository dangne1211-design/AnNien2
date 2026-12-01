import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Info,
  LogOut,
  MessageCircle,
  Monitor,
  RotateCcw,
  Smartphone,
  UserRound,
  Wifi,
  X,
} from 'lucide-react';
import { useAnNhien } from '../context/AnNhienContext';
import { useAuth } from '../context/AuthContext';
import { UserRole } from '../types/annhien';
import { AssistantDrawer } from './ai/AssistantDrawer';
import { AdminPinModal } from './auth/AdminPinModal';
import { SafeImage } from './SafeImage';
import { AccountSettingsSheet } from './shared/AccountSettingsSheet';
import {
  AnimatedRoleStage,
  BrandLogoMark,
  EASE_SMOOTH,
  SPRING_SNAPPY,
} from './shared/AnNienMotion';
import { getNameInitials } from './shared/AvatarEditorPanel';
import { ExportWordSheet } from './shared/ExportWordSheet';
import { FamilyConnectionsSheet } from './shared/FamilyConnectionsSheet';
import { OfflineIndicator, PWAInstallButton } from './shared/PWAInstallButton';

const ROLE_OPTIONS: { id: UserRole; label: string; shortLabel: string }[] = [
  { id: 'senior', label: '1. Người cao tuổi', shortLabel: 'Người cao tuổi' },
  { id: 'family', label: '2. Con cháu', shortLabel: 'Con cháu' },
  { id: 'volunteer', label: '3. CTV Sinh viên', shortLabel: 'CTV' },
  { id: 'admin', label: '4. Quản trị (Admin)', shortLabel: 'Admin' },
];

const ROLE_ORDER: readonly UserRole[] = ['senior', 'family', 'volunteer', 'admin'];

const ROLE_WORKSPACE_TITLES: Record<UserRole, string> = {
  senior: 'Không gian Người cao tuổi',
  family: 'Không gian Con cháu',
  volunteer: 'Cổng CTV Sinh viên',
  admin: 'Trung tâm Quản trị',
};

// True flagship 19.5:9 modern smartphone proportions (iPhone 16 Pro: 393×852pt screen)
// Concentric corner geometry: screen 44px + obsidian bezel 9px = 53px + titanium rim 2.5px = 55.5px
const PHONE_SCREEN_W = 393;
const PHONE_SCREEN_H = 852;
const PHONE_BEZEL_PAD = 9;
const PHONE_RIM_PAD = 2.5;
const PHONE_OUTER_W = PHONE_SCREEN_W + (PHONE_BEZEL_PAD + PHONE_RIM_PAD) * 2; // 416px
const PHONE_OUTER_H = PHONE_SCREEN_H + (PHONE_BEZEL_PAD + PHONE_RIM_PAD) * 2; // 875px
const DESKTOP_BREAKPOINT = 640;

interface PhoneFrameProps {
  children: React.ReactNode;
  showRoleOverlayTools?: boolean;
  transitionOverlay?: React.ReactNode;
}

const CellularSignalBars: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 17 12"
    className={`w-[15px] h-[11px] ${className}`}
    fill="currentColor"
    aria-hidden="true"
  >
    <rect x="0.5" y="7.5" width="2.8" height="4" rx="0.9" />
    <rect x="4.8" y="5.5" width="2.8" height="6" rx="0.9" />
    <rect x="9.1" y="3" width="2.8" height="8.5" rx="0.9" />
    <rect x="13.4" y="0.5" width="2.8" height="11" rx="0.9" />
  </svg>
);

const StatusBatteryPill: React.FC<{
  level: number;
  isDarkSurface: boolean;
}> = ({ level, isDarkSurface }) => {
  const clamped = Math.max(5, Math.min(100, Math.round(level)));
  const isLow = clamped <= 20;
  const fillClass = isLow
    ? 'bg-[#D32F2F]'
    : isDarkSurface
      ? 'bg-[#F6F0E6]'
      : 'bg-[#231F1C]';
  const borderClass = isDarkSurface
    ? 'border-[#F6F0E6]/45'
    : 'border-[#231F1C]/40';
  const capClass = isDarkSurface ? 'bg-[#F6F0E6]/45' : 'bg-[#231F1C]/40';

  return (
    <div className="flex items-center gap-1 tabular-nums">
      <span className="text-[11px] font-bold tracking-tight leading-none">
        {clamped}%
      </span>
      <div className="flex items-center" aria-hidden="true">
        <div
          className={`relative w-[22px] h-[11.5px] rounded-[3.5px] border-[1.25px] p-[1.5px] flex items-center ${borderClass}`}
        >
          <div
            className={`h-full rounded-[1.5px] transition-all duration-300 ${fillClass}`}
            style={{ width: `${clamped}%` }}
          />
        </div>
        <div className={`w-[1.5px] h-[4px] rounded-r-full ml-[1px] ${capClass}`} />
      </div>
    </div>
  );
};

export const PhoneFrame: React.FC<PhoneFrameProps> = ({
  children,
  showRoleOverlayTools = true,
  transitionOverlay,
}) => {
  const {
    appMode,
    exitDemoMode,
    canUseDesktopLayout,
    isDesktopLayout,
    toggleViewLayout,
    accountRole,
    activeRole,
    setActiveRole,
    elderBattery,
    seniorSettings,
    toast,
    dismissToast,
    unreadBadges,
    emergency,
    resetDemo,
    chatOpen,
    setChatOpen,
    wordExportOpen,
    setWordExportOpen,
    accountSheetOpen,
    setAccountSheetOpen,
    adminPinOpen,
    setAdminPinOpen,
    unlockAdminWithToken,
    incomingRequests,
    peerSuggestions,
    reports,
    ratingDisputes,
    payments,
    payouts,
    safetyReports,
    shifts,
    userProfile,
  } = useAnNhien();
  const { user } = useAuth();
  const topChromeRef = useRef<HTMLDivElement | null>(null);

  const [viewportMetrics, setViewportMetrics] = useState<{
    isDesktop: boolean;
    scale: number;
  }>(() => {
    if (typeof window === 'undefined') {
      return { isDesktop: true, scale: 1 };
    }
    const isDesktop = window.innerWidth >= DESKTOP_BREAKPOINT;
    if (!isDesktop) return { isDesktop: false, scale: 1 };
    const availH = Math.max(460, window.innerHeight - 138);
    const availW = Math.max(320, window.innerWidth - 48);
    const scale = Math.max(
      0.62,
      Math.min(1, availH / PHONE_OUTER_H, availW / (PHONE_OUTER_W + 12))
    );
    return { isDesktop: true, scale };
  });

  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('vi-VN', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        })
      );
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const isDemo = appMode === 'demo';
  const currentRole: UserRole = isDemo ? activeRole : (accountRole ?? activeRole);
  const currentScreenKey = `${appMode}-${currentRole}`;

  // Dynamically fit the exact 19.5:9 smartphone frame to any laptop/desktop screen without distorting aspect ratio
  useEffect(() => {
    const recalculateScale = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      if (w < DESKTOP_BREAKPOINT) {
        setViewportMetrics((prev) =>
          !prev.isDesktop && prev.scale === 1
            ? prev
            : { isDesktop: false, scale: 1 }
        );
        return;
      }

      const chromeHeight = topChromeRef.current?.getBoundingClientRect().height ?? (isDemo ? 98 : 48);
      const verticalBreathing = 36;
      const horizontalBreathing = 52;
      const availH = Math.max(440, h - chromeHeight - verticalBreathing);
      const availW = Math.max(320, w - horizontalBreathing);

      const rawScale = Math.min(
        1,
        availH / PHONE_OUTER_H,
        availW / (PHONE_OUTER_W + 12)
      );
      const clampedScale = Math.round(Math.max(0.62, rawScale) * 1000) / 1000;

      setViewportMetrics((prev) =>
        prev.isDesktop && Math.abs(prev.scale - clampedScale) < 0.002
          ? prev
          : { isDesktop: true, scale: clampedScale }
      );
    };

    recalculateScale();

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined' && topChromeRef.current) {
      observer = new ResizeObserver(recalculateScale);
      observer.observe(topChromeRef.current);
    }

    window.addEventListener('resize', recalculateScale);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', recalculateScale);
    };
  }, [isDemo]);

  // Synchronize simulated smartphone status bar & home indicator with Senior Display Theme
  const isSeniorScreenActive = showRoleOverlayTools && currentRole === 'senior';
  const isSeniorNight = isSeniorScreenActive && seniorSettings.themeMode === 'night';
  const isSeniorContrast =
    isSeniorScreenActive && seniorSettings.themeMode === 'contrast';

  const screenBgClass = isSeniorNight
    ? 'bg-[#171513]'
    : isSeniorContrast
      ? 'bg-white'
      : 'bg-[#F6F2EA]';

  const statusBarThemeClass = isSeniorNight
    ? 'bg-[#171513] text-[#F4EEE5]'
    : isSeniorContrast
      ? 'bg-white text-[#0A0908]'
      : 'bg-[#F6F2EA] text-[#1F1C19]';

  const homeIndicatorBarClass = isSeniorNight
    ? 'bg-white/30'
    : isSeniorContrast
      ? 'bg-[#0A0908]/45'
      : 'bg-[#1F1C19]/22';

  // Live actionable counts synchronized across all 4 roles
  const liveRolePendingCounts = useMemo<Record<UserRole, number>>(() => {
    const seniorPending =
      incomingRequests.length +
      peerSuggestions.filter((s) => s.status === 'pending').length;

    const familyRechecks = ratingDisputes.filter(
      (d) => d.status === 'rechecking' && d.familyRecheckStatus === 'pending'
    ).length;
    const unreviewedReports = reports.filter(
      (r) => typeof r.familyRating !== 'number'
    ).length;
    const familyPending =
      familyRechecks + unreviewedReports + incomingRequests.length;

    const volunteerReviewAlerts = reports.filter((r) => {
      if (typeof r.familyRating !== 'number') return false;
      const d = ratingDisputes.find((item) => item.reportId === r.id);
      return (
        (r.familyRating <= 3 && !d) ||
        r.ratingShieldStatus === 'under_review' ||
        d?.status === 'submitted' ||
        d?.status === 'rechecking'
      );
    }).length;
    const activeShiftLive = shifts.some((s) => s.status === 'checked_in') ? 1 : 0;
    const volunteerPending = volunteerReviewAlerts + activeShiftLive;

    const adminPending =
      payments.filter((p) => p.status === 'pending_verification').length +
      payouts.filter((p) => p.status === 'pending').length +
      safetyReports.filter((r) => r.status === 'open').length +
      ratingDisputes.filter(
        (d) => d.status === 'submitted' || d.status === 'rechecking'
      ).length;

    return {
      senior: Math.max(unreadBadges.senior, seniorPending),
      family: Math.max(unreadBadges.family, familyPending),
      volunteer: Math.max(unreadBadges.volunteer, volunteerPending),
      admin: Math.max(unreadBadges.admin, adminPending),
    };
  }, [
    incomingRequests.length,
    peerSuggestions,
    ratingDisputes,
    reports,
    shifts,
    payments,
    payouts,
    safetyReports,
    unreadBadges,
  ]);

  const { isDesktop, scale } = viewportMetrics;
  const scaledW = Math.round(PHONE_OUTER_W * scale);
  const scaledH = Math.round(PHONE_OUTER_H * scale);
  const needsTransformScale = isDesktop && scale < 0.999;

  const sharedOverlays = (
    <>
      {/* Gemini Multi-Turn Assistant Drawer */}
      <AssistantDrawer />

      {/* Native Word (.docx) Detailed Specification Exporter */}
      <ExportWordSheet
        open={wordExportOpen}
        onClose={() => setWordExportOpen(false)}
      />

      {/* Account & Settings Bottom Sheet */}
      <AccountSettingsSheet
        open={accountSheetOpen}
        onClose={() => setAccountSheetOpen(false)}
        onRequestAdminPin={() => {
          setAccountSheetOpen(false);
          setAdminPinOpen(true);
        }}
      />

      {/* Family & Friend Phone Connections Bottom Sheet */}
      <FamilyConnectionsSheet />

      {/* Admin 6-Digit PIN Security Modal */}
      <AdminPinModal
        open={adminPinOpen}
        onClose={() => setAdminPinOpen(false)}
        onUnlocked={(adminToken) => {
          unlockAdminWithToken(adminToken);
          setAdminPinOpen(false);
        }}
      />
    </>
  );

  // =========================================================================
  // DEDICATED FULL-SCREEN DESKTOP SHELL (No phone frame, no Dynamic Island)
  // =========================================================================
  if (isDesktopLayout) {
    return (
      <div
        data-layout="desktop"
        className={`h-[100dvh] w-full ${screenBgClass} flex flex-col overflow-hidden transition-colors duration-200`}
      >
        {/* Full-Width Warm Editorial Desktop Top Bar */}
        <header className="h-[60px] w-full bg-[#FFFDFA] border-b border-[#E5DDD0] px-5 lg:px-7 flex items-center justify-between gap-4 shrink-0 z-30">
          {/* Brand + Active Workspace Context */}
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <BrandLogoMark
              size="sm"
              surface="light"
              alt="Logo An Niên"
              className="w-8 h-8"
            />
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-editorial text-[21px] font-semibold tracking-tight text-[#1F1C19] whitespace-nowrap leading-none">
                An Niên
              </span>
              <span className="h-4 w-px bg-[#E5DDD0] hidden lg:block" aria-hidden="true" />
              <span className="text-xs font-semibold text-[#6A6258] hidden lg:inline truncate">
                {showRoleOverlayTools
                  ? ROLE_WORKSPACE_TITLES[currentRole]
                  : 'Tài khoản độc lập · Giao diện Máy tính'}
              </span>
            </div>
          </div>

          {/* Center: 4-Role Demo Switcher (Demo mode only) */}
          {isDemo && (
            <div
              role="tablist"
              aria-label="Chuyển đổi 4 vai trò ứng dụng (Chế độ Demo)"
              className="bg-[#F6F2EA] border border-[#E5DDD0] rounded-xl p-1 flex items-center gap-1 shrink-0"
            >
              {ROLE_OPTIONS.map((role) => {
                const isActive = activeRole === role.id;
                const badgeCount = liveRolePendingCounts[role.id];
                const hasSosBadge =
                  (role.id === 'family' || role.id === 'admin') && emergency.active;

                return (
                  <button
                    key={role.id}
                    role="tab"
                    aria-selected={isActive}
                    type="button"
                    onClick={() => setActiveRole(role.id)}
                    className={`relative min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors duration-150 flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      isActive
                        ? 'text-[#FFFDFA]'
                        : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#EFE9DF]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="desktop-demo-role-active-bg"
                        transition={SPRING_SNAPPY}
                        className="absolute inset-0 rounded-lg bg-[#1F1C19]"
                        aria-hidden="true"
                      />
                    )}
                    <span className="relative z-10">{role.shortLabel}</span>

                    {hasSosBadge && !isActive && (
                      <span className="relative z-10 px-1 py-0.5 rounded bg-[#B92B27] text-white text-[9px] font-bold leading-none shrink-0">
                        SOS
                      </span>
                    )}

                    {!hasSosBadge && badgeCount > 0 && !isActive && (
                      <span className="relative z-10 min-w-[16px] h-[16px] px-1 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shrink-0">
                        {badgeCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Right: 1-Tap Return to Phone Frame + Utility Actions */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleViewLayout}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FAF5ED] hover:bg-[#EFE6D8] border border-[#D4C7B4] text-[#1F1C19] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              title="Quay lại khung mô phỏng điện thoại"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#B85A32] stroke-[2] shrink-0" />
              <span>Giao diện Điện thoại</span>
            </button>

            <PWAInstallButton variant="compact" />

            <button
              type="button"
              onClick={() => setWordExportOpen(true)}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#1F1C19] hover:bg-[#342F2A] text-[#F6F2EA] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              title="Tải hồ sơ chức năng chi tiết An Niên dạng Microsoft Word (.docx)"
            >
              <FileText className="w-3.5 h-3.5 text-[#D8B986] stroke-[1.75] shrink-0" />
              <span className="hidden xl:inline">Xuất bản Word</span>
              <span className="xl:hidden">Word</span>
            </button>

            {isDemo && (
              <>
                <button
                  type="button"
                  onClick={resetDemo}
                  className="min-h-[36px] text-xs font-medium text-[#5A534B] hover:text-[#1F1C19] flex items-center gap-1 px-2.5 py-1.5 rounded-xl hover:bg-[#F3EDE3] transition-colors whitespace-nowrap shrink-0"
                  title="Khôi phục dữ liệu mẫu ban đầu"
                >
                  <RotateCcw className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span className="hidden xl:inline">Đặt lại</span>
                </button>
                <button
                  type="button"
                  onClick={exitDemoMode}
                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#FFFDFA] hover:bg-[#F6EFE5] border border-[#DDD4C6] text-xs font-semibold text-[#B85A32] flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Quay lại màn hình đăng nhập Người dùng thật"
                >
                  <LogOut className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span>Thoát Demo</span>
                </button>
              </>
            )}

            {(!isDemo && user) || (isDemo && (userProfile.isCustomName || userProfile.isCustomPhoto)) ? (
              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                title="Mở Tài khoản & Cài đặt"
                className="min-h-[36px] pl-1.5 pr-3 py-1 rounded-xl bg-[#FFFDFA] hover:bg-[#F6EFE5] border border-[#DDD4C6] text-xs font-semibold text-[#1F1C19] flex items-center gap-2 whitespace-nowrap shrink-0 max-w-[180px]"
              >
                <span className="w-6 h-6 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#F3E9DC] flex items-center justify-center shrink-0">
                  {userProfile.photoUrl ? (
                    <SafeImage
                      src={userProfile.photoUrl}
                      alt={userProfile.displayName || 'Tài khoản'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[10px] font-extrabold text-[#B85A32]">
                      {getNameInitials(userProfile.displayName || user?.displayName || 'AN')}
                    </span>
                  )}
                </span>
                <span className="truncate">
                  {userProfile.displayName || user?.displayName || 'Tài khoản'}
                </span>
              </button>
            ) : !isDemo ? null : (
              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                title="Chỉnh sửa ảnh đại diện & Tài khoản"
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFFDFA] hover:bg-[#F6EFE5] border border-[#DDD4C6] text-xs font-semibold text-[#1F1C19] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <UserRound className="w-3.5 h-3.5 text-[#8B7355] stroke-[1.75]" />
                <span>Hồ sơ</span>
              </button>
            )}
          </div>
        </header>

        {/* Real Connectivity Offline Banner */}
        <OfflineIndicator />

        {/* Full-Viewport Desktop Main Workspace */}
        <main className="flex-1 min-h-0 w-full overflow-hidden relative">
          {/* Desktop Top-Right Floating Toast */}
          <AnimatePresence>
            {toast && (
              <motion.div
                key={toast.id}
                role="status"
                aria-live="polite"
                initial={{ opacity: 0, y: -12, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8, scale: 0.97 }}
                transition={{ duration: 0.18, ease: EASE_SMOOTH }}
                className="absolute top-4 right-6 z-40 pointer-events-none max-w-[420px] w-full flex justify-end"
              >
                <button
                  type="button"
                  onClick={dismissToast}
                  aria-label="Đóng thông báo"
                  className={`pointer-events-auto rounded-2xl px-4 py-3 text-xs font-semibold shadow-lg flex items-center justify-between gap-3 text-left transition-opacity active:scale-[0.99] ${
                    toast.tone === 'safe'
                      ? 'bg-[#3D6B59] text-[#FFFDFA]'
                      : toast.tone === 'sos'
                        ? 'bg-[#B92B27] text-white'
                        : 'bg-[#1F1C19] text-[#F6F2EA]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    {toast.tone === 'safe' ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                    ) : toast.tone === 'sos' ? (
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                    ) : (
                      <Info className="w-4 h-4 text-[#F5C689] shrink-0" />
                    )}
                    <span className="leading-snug">{toast.text}</span>
                  </span>
                  <X className="w-3.5 h-3.5 opacity-75 shrink-0" />
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatedRoleStage
            roleKey={currentScreenKey}
            role={currentRole}
            roleOrder={ROLE_ORDER}
            className="h-full w-full"
          >
            {children}
          </AnimatedRoleStage>

          {/* Floating Gentle Help & Q&A Trigger positioned for desktop bottom-right */}
          <AnimatePresence>
            {showRoleOverlayTools && currentRole !== 'senior' && !chatOpen && (
              <motion.button
                key="floating-help-trigger-desktop"
                type="button"
                initial={{ opacity: 0, y: 14, scale: 0.94 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 12, scale: 0.92 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.96 }}
                transition={SPRING_SNAPPY}
                onClick={() => setChatOpen(true)}
                className="absolute right-6 bottom-6 z-30 min-h-[44px] px-4 rounded-full bg-[#FFFDFA] hover:bg-white text-[#231F1C] text-xs font-bold flex items-center gap-2 shadow-[0_12px_28px_-10px_rgba(31,28,25,0.28)] border border-[#DDD4C6] whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4 text-[#B85A32] shrink-0" />
                <span>Hỏi đáp An Niên</span>
              </motion.button>
            )}
          </AnimatePresence>

          {sharedOverlays}
          {transitionOverlay}
        </main>
      </div>
    );
  }

  const phoneScreenContent = (
    <div
      className={`w-full h-full ${screenBgClass} sm:rounded-[44px] overflow-hidden flex flex-col relative pb-safe sm:pb-0 transition-colors duration-200`}
    >
      {/* Flagship Simulated Status Bar with Dynamic Island — Desktop frame only */}
      <div
        className={`hidden sm:flex relative h-[46px] px-7 items-center justify-between text-[13px] font-bold shrink-0 select-none transition-colors duration-200 ${statusBarThemeClass}`}
      >
        <span className="tabular-nums tracking-[-0.015em] z-10 pl-0.5">
          {clockText}
        </span>

        {/* Authentic Dynamic Island with subtle recessed sapphire front camera */}
        <div
          className="absolute left-1/2 top-[11px] -translate-x-1/2 w-[108px] h-[27px] rounded-full bg-[#0C0B0A] flex items-center justify-between px-3 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),0_1px_2px_rgba(0,0,0,0.35)] pointer-events-none"
          aria-hidden="true"
        >
          <span className="w-[5px] h-[5px] rounded-full bg-[#191818]" />
          <span className="w-[11px] h-[11px] rounded-full ring-1 ring-[#2B2B30] bg-[radial-gradient(circle_at_34%_32%,#3B548A_0%,#151F35_45%,#07090E_85%)] flex items-center justify-center">
            <span className="w-[3px] h-[3px] rounded-full bg-[#7CA6FF]/55 -translate-x-[1px] -translate-y-[1px]" />
          </span>
        </div>

        <div className="flex items-center gap-[5px] z-10 pr-0.5">
          <CellularSignalBars />
          <Wifi className="w-[14px] h-[14px] stroke-[2.3]" />
          <StatusBatteryPill
            level={currentRole === 'senior' ? elderBattery : 94}
            isDarkSurface={isSeniorNight}
          />
        </div>
      </div>

      {/* Real Connectivity Offline Banner */}
      <OfflineIndicator />

      {/* Live Toast Notification inside app with semantic icon & tap-to-dismiss */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: -12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.97 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            className="absolute top-3 sm:top-[50px] inset-x-4 z-40 pointer-events-none flex justify-center"
          >
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Đóng thông báo"
              className={`pointer-events-auto w-full rounded-2xl px-3.5 py-2.5 text-xs font-semibold shadow-lg flex items-center justify-between gap-2.5 text-left transition-opacity active:scale-[0.99] ${
                toast.tone === 'safe'
                  ? 'bg-[#3D6B59] text-[#FFFDFA]'
                  : toast.tone === 'sos'
                    ? 'bg-[#B92B27] text-white'
                    : 'bg-[#1F1C19] text-[#F6F2EA]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                {toast.tone === 'safe' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : toast.tone === 'sos' ? (
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-[#F5C689] shrink-0" />
                )}
                <span className="leading-snug">{toast.text}</span>
              </span>
              <X className="w-3.5 h-3.5 opacity-75 shrink-0" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Screen with synchronized motion/react directional Role transition */}
      <main className="flex-1 min-h-0 overflow-hidden relative">
        <AnimatedRoleStage
          roleKey={currentScreenKey}
          role={currentRole}
          roleOrder={ROLE_ORDER}
          className="h-full"
        >
          {children}
        </AnimatedRoleStage>

        {/* Floating Gentle Help & Q&A Trigger (when viewing an active non-senior role) */}
        <AnimatePresence>
          {showRoleOverlayTools && activeRole !== 'senior' && !chatOpen && (
            <motion.button
              key="floating-help-trigger"
              type="button"
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.92 }}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.96 }}
              transition={SPRING_SNAPPY}
              onClick={() => setChatOpen(true)}
              className="absolute right-3.5 bottom-[76px] z-30 min-h-[42px] px-3.5 rounded-full bg-[#FFFDFA]/95 hover:bg-white backdrop-blur-xs text-[#231F1C] text-xs font-bold flex items-center gap-2 shadow-[0_8px_22px_-8px_rgba(31,28,25,0.28)] border border-[#DDD4C6] whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4 text-[#B85A32] shrink-0" />
              <span>Hỏi đáp</span>
            </motion.button>
          )}
        </AnimatePresence>

        {sharedOverlays}
      </main>

      {/* Authentic Flagship Home Indicator — Desktop frame only */}
      <div
        className={`hidden sm:flex h-[22px] items-center justify-center shrink-0 transition-colors duration-200 ${screenBgClass}`}
      >
        <div
          className={`w-[132px] h-[4.5px] rounded-full transition-colors duration-200 ${homeIndicatorBarClass}`}
          aria-hidden="true"
        />
      </div>

      {/* Warm Brand Entrance / Login / Role-Switch Overlay */}
      {transitionOverlay}
    </div>
  );

  return (
    <div className="h-[100dvh] w-full bg-[#F6F2EA] sm:min-h-[100dvh] sm:h-auto sm:luxury-canvas flex flex-col items-center sm:justify-center sm:px-4 sm:py-3 overflow-hidden sm:overflow-x-hidden sm:overflow-y-auto">
      {/* Desktop Top Brand Bar (Hidden on mobile phones in Real Mode for 100% edge-to-edge native feel) */}
      <div
        ref={topChromeRef}
        className={`w-full max-w-[740px] flex-col items-center gap-2 sm:mb-3 shrink-0 ${
          isDemo
            ? 'flex px-2.5 pt-2 pb-2 sm:p-0 bg-[#EFE9DF] sm:bg-transparent border-b border-[#E5DDD0] sm:border-0 pt-safe'
            : 'hidden sm:flex'
        }`}
      >
        <div className="w-full flex items-center justify-between gap-2.5 px-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogoMark
              size="sm"
              surface="light"
              alt="Logo An Niên"
              className="w-8 h-8"
            />
            <div className="flex items-baseline gap-2.5 min-w-0">
              <span className="font-editorial text-xl sm:text-[22px] font-semibold tracking-tight text-[#1F1C19] whitespace-nowrap leading-none">
                An Niên
              </span>
              <span className="text-xs font-medium text-[#6A6258] hidden sm:inline truncate">
                {isDemo
                  ? 'Xem thử 4 vai trò'
                  : 'Chăm sóc tinh thần · Bạn đồng hành tuổi vàng'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {canUseDesktopLayout && (
              <button
                type="button"
                onClick={toggleViewLayout}
                className="hidden md:flex min-h-[34px] px-3 py-1.5 rounded-xl bg-[#FFFDFA] hover:bg-[#EFE6D8] border border-[#D4C7B4] text-[#1F1C19] text-xs font-bold items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 shadow-[0_2px_8px_-4px_rgba(31,28,25,0.16)]"
                title="Chuyển sang giao diện máy tính toàn màn hình (ẩn khung điện thoại)"
              >
                <Monitor className="w-3.5 h-3.5 text-[#B85A32] stroke-[2] shrink-0" />
                <span>Giao diện Máy tính</span>
              </button>
            )}

            <PWAInstallButton variant="compact" />

            <button
              type="button"
              onClick={() => setWordExportOpen(true)}
              className="min-h-[34px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#1F1C19] hover:bg-[#342F2A] text-[#F6F2EA] text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              title="Tải hồ sơ chức năng chi tiết An Niên dạng Microsoft Word (.docx)"
            >
              <FileText className="w-3.5 h-3.5 text-[#D8B986] stroke-[1.75] shrink-0" />
              <span className="hidden sm:inline">Xuất bản Word</span>
              <span className="sm:hidden">Word</span>
            </button>

            {isDemo && (
              <>
                <button
                  type="button"
                  onClick={resetDemo}
                  className="min-h-[34px] text-xs font-medium text-[#5A534B] hover:text-[#1F1C19] flex items-center gap-1 px-2 py-1.5 rounded-xl hover:bg-[#FFFDFA]/70 transition-colors whitespace-nowrap shrink-0"
                  title="Khôi phục dữ liệu mẫu ban đầu"
                >
                  <RotateCcw className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span className="hidden sm:inline">Đặt lại</span>
                </button>
                <button
                  type="button"
                  onClick={exitDemoMode}
                  className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-[#FFFDFA] hover:bg-[#F6EFE5] border border-[#DDD4C6] text-xs font-semibold text-[#B85A32] flex items-center gap-1 whitespace-nowrap shrink-0"
                  title="Quay lại màn hình đăng nhập Người dùng thật"
                >
                  <LogOut className="w-3.5 h-3.5 stroke-[1.75]" />
                  <span>Thoát Demo</span>
                </button>
              </>
            )}

            {(!isDemo && user) || (isDemo && (userProfile.isCustomName || userProfile.isCustomPhoto)) ? (
              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                title="Mở Tài khoản & Đổi ảnh đại diện"
                className="min-h-[34px] pl-1.5 pr-2.5 py-1 rounded-xl bg-[#FFFDFA] hover:bg-[#F6EFE5] border border-[#DDD4C6] text-xs font-semibold text-[#1F1C19] flex items-center gap-1.5 whitespace-nowrap shrink-0 max-w-[168px]"
              >
                <span className="w-5 h-5 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#F3E9DC] flex items-center justify-center shrink-0">
                  {userProfile.photoUrl ? (
                    <SafeImage
                      src={userProfile.photoUrl}
                      alt={userProfile.displayName || 'Tài khoản'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[9px] font-extrabold text-[#B85A32]">
                      {getNameInitials(userProfile.displayName || user?.displayName || 'AN')}
                    </span>
                  )}
                </span>
                <span className="truncate">
                  {userProfile.displayName || user?.displayName || 'Tài khoản'}
                </span>
              </button>
            ) : !isDemo ? null : (
              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                title="Chỉnh sửa ảnh đại diện & Tài khoản"
                className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-[#FFFDFA] hover:bg-[#F6EFE5] border border-[#DDD4C6] text-xs font-semibold text-[#1F1C19] flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <UserRound className="w-3.5 h-3.5 text-[#8B7355] stroke-[1.75]" />
                <span className="hidden sm:inline">Hồ sơ</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Role Quick Switcher — ONLY visible in Demo Mode */}
        {isDemo && (
          <div
            role="tablist"
            aria-label="Chuyển đổi 4 vai trò ứng dụng (Chế độ Demo)"
            className="w-full bg-[#FFFDFA]/92 backdrop-blur-md border border-[#E2D9CB] rounded-2xl p-1 grid grid-cols-4 gap-1"
          >
            {ROLE_OPTIONS.map((role) => {
              const isActive = activeRole === role.id;
              const badgeCount = liveRolePendingCounts[role.id];
              const hasSosBadge =
                (role.id === 'family' || role.id === 'admin') && emergency.active;

              return (
                <button
                  key={role.id}
                  role="tab"
                  aria-selected={isActive}
                  type="button"
                  onClick={() => setActiveRole(role.id)}
                  className={`relative min-h-[36px] sm:min-h-[38px] px-1 sm:px-2.5 py-1 rounded-xl text-[10.5px] sm:text-[12px] font-semibold transition-colors duration-150 flex items-center justify-center gap-1 whitespace-nowrap ${
                    isActive
                      ? 'text-[#FFFDFA]'
                      : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F3EDE3]'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="demo-role-active-bg"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-[#1F1C19]"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10 truncate hidden sm:inline">
                    {role.label}
                  </span>
                  <span className="relative z-10 truncate sm:hidden">
                    {role.shortLabel}
                  </span>

                  {hasSosBadge && !isActive && (
                    <span className="relative z-10 px-1 py-0.5 rounded-md bg-[#B92B27] text-white text-[9px] font-bold leading-none shrink-0">
                      SOS
                    </span>
                  )}

                  {!hasSosBadge && badgeCount > 0 && !isActive && (
                    <span className="relative z-10 min-w-[16px] h-[16px] px-1 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shrink-0">
                      {badgeCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Real Mobile (< 640px): 100% Native Edge-to-Edge · Desktop (>= 640px): True 19.5:9 Natural Titanium Flagship Frame */}
      {!isDesktop ? (
        <div
          className={`w-full flex-1 min-h-0 flex flex-col ${
            !isDemo ? 'pt-safe' : ''
          }`}
        >
          {phoneScreenContent}
        </div>
      ) : (
        <div
          className="relative shrink-0 select-none"
          style={{ width: `${scaledW}px`, height: `${scaledH}px` }}
        >
          {/* Scaled Hardware Chassis Container — preserves exact 393×852 (19.5:9) inner viewport at all laptop heights */}
          <div
            className="relative"
            style={{
              width: `${PHONE_OUTER_W}px`,
              height: `${PHONE_OUTER_H}px`,
              transform: needsTransformScale ? `scale(${scale})` : undefined,
              transformOrigin: 'top left',
            }}
          >
            {/* Physical Side Hardware Buttons — Left Rail (Action + Volume Up/Down) */}
            <div
              className="absolute -left-[3px] top-[128px] w-[3.5px] h-[28px] rounded-l-[3px] bg-gradient-to-b from-[#DDD4C6] via-[#9E9384] to-[#6E6458] shadow-[-1px_0_2px_rgba(25,20,16,0.28)] pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute -left-[3px] top-[180px] w-[3.5px] h-[52px] rounded-l-[3px] bg-gradient-to-b from-[#DDD4C6] via-[#9E9384] to-[#6E6458] shadow-[-1px_0_2px_rgba(25,20,16,0.28)] pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute -left-[3px] top-[244px] w-[3.5px] h-[52px] rounded-l-[3px] bg-gradient-to-b from-[#DDD4C6] via-[#9E9384] to-[#6E6458] shadow-[-1px_0_2px_rgba(25,20,16,0.28)] pointer-events-none"
              aria-hidden="true"
            />

            {/* Physical Side Hardware Button — Right Rail (Power / Side Button) */}
            <div
              className="absolute -right-[3px] top-[206px] w-[3.5px] h-[78px] rounded-r-[3px] bg-gradient-to-b from-[#DDD4C6] via-[#9E9384] to-[#6E6458] shadow-[1px_0_2px_rgba(25,20,16,0.28)] pointer-events-none"
              aria-hidden="true"
            />

            {/* Warm Natural Titanium Outer Metallic Frame (concentric 55.5px radius) */}
            <div className="relative w-full h-full rounded-[55.5px] p-[2.5px] bg-[linear-gradient(148deg,#E7DFD3_0%,#B7AC9D_22%,#8A7F72_52%,#C9BEB0_78%,#6D6358_100%)] shadow-[0_40px_90px_-24px_rgba(32,24,18,0.42),0_16px_36px_-14px_rgba(32,24,18,0.24),0_2px_6px_rgba(32,24,18,0.14)]">
              {/* Subtle Titanium Antenna Bands */}
              <span
                className="absolute left-0 top-[76px] w-[2.5px] h-[5px] bg-[#574F46]/65 pointer-events-none"
                aria-hidden="true"
              />
              <span
                className="absolute right-0 top-[76px] w-[2.5px] h-[5px] bg-[#574F46]/65 pointer-events-none"
                aria-hidden="true"
              />
              <span
                className="absolute left-0 bottom-[76px] w-[2.5px] h-[5px] bg-[#574F46]/65 pointer-events-none"
                aria-hidden="true"
              />
              <span
                className="absolute right-0 bottom-[76px] w-[2.5px] h-[5px] bg-[#574F46]/65 pointer-events-none"
                aria-hidden="true"
              />

              {/* Satin Obsidian Inner Glass Bezel (concentric 53px radius, 9px uniform frame) */}
              <div className="relative w-full h-full rounded-[53px] bg-[#131211] p-[9px] ring-1 ring-inset ring-white/[0.12] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.65)]">
                {/* Microscopic Top Earpiece Speaker Slit */}
                <div
                  className="absolute top-[4px] left-1/2 -translate-x-1/2 w-[48px] h-[2.5px] rounded-full bg-[#272523] pointer-events-none"
                  aria-hidden="true"
                />

                {/* Glass Screen Rim Container (exact 393×852pt, concentric 44px radius) */}
                <div className="w-full h-full rounded-[44px] overflow-hidden ring-1 ring-black/25 select-text">
                  {phoneScreenContent}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
