import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileText,
  MessageCircle,
  ReceiptText,
  RefreshCw,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { calculateSessionPricing, PRICING_CONFIG } from '../../data/initialData';
import { evaluateCtvTier } from '../../lib/ctvTiers';
import { formatVndFull } from '../../lib/financialModel';
import { SafeImage } from '../SafeImage';
import {
  AnimatedTabPanel,
  BrandLogoMark,
  SPRING_SNAPPY,
} from '../shared/AnNienMotion';
import { getNameInitials } from '../shared/AvatarEditorPanel';
import {
  DashboardSkeleton,
  ScheduleSkeleton,
  SkeletonContentSwap,
} from '../shared/AnNienSkeleton';
import { BusinessFinanceTab } from '../family/BusinessFinanceTab';
import { AdminPeerSafetySection } from './AdminPeerSafetySection';
import { AdminRatingDisputesSection } from './AdminRatingDisputesSection';
import { AdminReconciliationTab } from './AdminReconciliationTab';
import { DirectChatHub } from '../shared/DirectChatHub';

type AdminTab = 'finance' | 'reconciliation' | 'operations' | 'chat';
const ADMIN_TAB_ORDER: readonly AdminTab[] = ['finance', 'reconciliation', 'operations', 'chat'];

export const AdminView: React.FC = () => {
  const {
    appMode,
    isDesktopLayout,
    shifts,
    companions,
    emergency,
    cancelSOS,
    reports,
    payments,
    payouts,
    safetyReports,
    ratingDisputes,
    setWordExportOpen,
    setAccountSheetOpen,
    isSyncingData,
    refreshAppData,
    userProfile,
    unreadDirectChatCount,
  } = useAnNhien();
  const [tab, setTab] = useState<AdminTab>('finance');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const peerSafetySectionRef = useRef<HTMLDivElement | null>(null);
  const disputesSectionRef = useRef<HTMLDivElement | null>(null);

  const jumpToOperationsDesk = (desk: 'disputes' | 'safety') => {
    const scrollNow = () => {
      const target =
        desk === 'disputes' ? disputesSectionRef.current : peerSafetySectionRef.current;
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    if (tab === 'operations') {
      scrollNow();
      return;
    }
    setTab('operations');
    window.setTimeout(scrollNow, 210);
  };

  const pendingReconciliationCount = useMemo(
    () =>
      payments.filter((p) => p.status === 'pending_verification').length +
      payouts.filter((p) => p.status === 'pending').length,
    [payments, payouts]
  );

  const openSafetyReportsCount = useMemo(
    () => safetyReports.filter((r) => r.status === 'open').length,
    [safetyReports]
  );

  const openDisputesCount = useMemo(
    () =>
      ratingDisputes.filter(
        (d) => d.status === 'submitted' || d.status === 'rechecking'
      ).length,
    [ratingDisputes]
  );

  const openOperationsAlertsCount = openSafetyReportsCount + openDisputesCount;

  const opsStats = useMemo(() => {
    const totalShifts = shifts.length;
    const activeCount = shifts.filter((s) => s.status === 'checked_in').length;
    const upcomingCount = shifts.filter((s) => s.status === 'upcoming').length;
    const completedCount = shifts.filter((s) => s.status === 'completed').length;
    const communityShiftsCount = shifts.filter(
      (s) => s.shiftType === 'community' || s.isFreeWeeklyQuota
    ).length;
    const sponsoredInsuranceTotal = shifts
      .filter((s) => s.shiftType === 'community' || s.isFreeWeeklyQuota)
      .reduce(
        (sum, s) => sum + (s.insuranceFee ?? PRICING_CONFIG.miniInsuranceFeePerSession),
        0
      );
    const totalMiniInsurance = shifts.reduce(
      (sum, s) => sum + (s.insuranceFee ?? PRICING_CONFIG.miniInsuranceFeePerSession),
      0
    );
    const totalPlatformCommission = shifts.reduce((sum, s) => {
      const isCommunityOrFree =
        s.shiftType === 'community' || Boolean(s.isFreeWeeklyQuota);
      const comp = companions.find((c) => c.id === s.companionId) ?? companions[0];
      const tierRate = comp
        ? evaluateCtvTier(comp.totalHours, comp.rating).currentTier.platformCommissionRate
        : PRICING_CONFIG.platformCommissionRate;
      const fallbackCommission = calculateSessionPricing(
        s.durationHours,
        1,
        isCommunityOrFree,
        tierRate
      ).platformCommissionPerSession;
      return sum + (s.platformCommission ?? fallbackCommission);
    }, 0);
    const totalCompanionPayout = shifts.reduce(
      (sum, s) => sum + s.compensation,
      0
    );
    return {
      totalShifts,
      activeCount,
      upcomingCount,
      completedCount,
      communityShiftsCount,
      sponsoredInsuranceTotal,
      totalMiniInsurance,
      totalPlatformCommission,
      totalCompanionPayout,
    };
  }, [shifts, companions]);

  const statusMeta = (status: string) => {
    if (status === 'checked_in') {
      return { label: 'Đang bảo vệ trong ca', color: 'text-[#3D6B59]' };
    }
    if (status === 'upcoming') {
      return { label: 'Đã cấp đơn BH · Chờ Check-in', color: 'text-[#B85A32]' };
    }
    if (status === 'completed') {
      return { label: 'Đã hoàn tất & tất toán', color: 'text-[#5A534B]' };
    }
    return { label: 'Chờ CTV xác nhận quy định', color: 'text-[#8B7355]' };
  };

  return (
    <div
      className={`flex h-full bg-[#F6F2EA] text-[#1F1C19] relative overflow-hidden ${
        isDesktopLayout ? 'flex-row' : 'flex-col'
      }`}
    >
      {/* Dedicated Desktop Left Console Sidebar */}
      {isDesktopLayout && (
        <aside className="w-[264px] xl:w-[284px] shrink-0 h-full bg-[#FFFDFA] border-r border-[#E5DDD0] p-4 flex flex-col justify-between gap-5 overflow-y-auto no-scrollbar">
          <div className="space-y-5">
            <div className="pb-4 border-b border-[#EFE9DF] space-y-1.5">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] truncate">
                {userProfile.isSignedIn || userProfile.isCustomName
                  ? `Quản trị · ${userProfile.displayName}`
                  : 'Quản trị An Niên · 120k/h'}
              </p>
              <h1 className="font-serif-editorial text-[20px] font-bold text-[#1F1C19] leading-snug">
                {tab === 'finance'
                  ? 'Tài chính & Kinh doanh'
                  : tab === 'reconciliation'
                    ? 'Đối soát QR & CTV'
                    : tab === 'chat'
                      ? 'Trò chuyện thời gian thực'
                      : 'Vận hành, BH & SOS'}
              </h1>
            </div>

            <nav aria-label="Điều hướng Quản trị Admin (Máy tính)" className="space-y-1.5">
              <button
                type="button"
                onClick={() => {
                  setTab('finance');
                  scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'finance'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <BarChart3
                    className={`w-4 h-4 ${tab === 'finance' ? 'text-[#F5C689]' : 'text-[#8B7355]'}`}
                  />
                  <span>Tài chính</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab('reconciliation');
                  scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'reconciliation'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <ReceiptText
                    className={`w-4 h-4 ${tab === 'reconciliation' ? 'text-[#F5C689]' : 'text-[#8B7355]'}`}
                  />
                  <span>Đối soát QR &amp; CTV</span>
                </span>
                {pendingReconciliationCount > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {pendingReconciliationCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab('operations');
                  scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'operations'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Users
                    className={`w-4 h-4 ${tab === 'operations' ? 'text-[#F5C689]' : 'text-[#8B7355]'}`}
                  />
                  <span>Vận hành &amp; SOS</span>
                </span>
                {emergency.active ? (
                  <span className="px-1.5 py-0.5 rounded bg-[#B92B27] text-white text-[10px] font-bold leading-none">
                    SOS
                  </span>
                ) : openOperationsAlertsCount > 0 ? (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B92B27] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {openOperationsAlertsCount}
                  </span>
                ) : null}
              </button>

              <button
                type="button"
                onClick={() => {
                  setTab('chat');
                  scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
                }}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'chat'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <MessageCircle
                    className={`w-4 h-4 ${tab === 'chat' ? 'text-[#F5C689]' : 'text-[#8B7355]'}`}
                  />
                  <span>Trò chuyện</span>
                </span>
                {unreadDirectChatCount > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadDirectChatCount}
                  </span>
                )}
              </button>
            </nav>
          </div>

          <div className="space-y-2 pt-3 border-t border-[#EFE9DF]">
            <button
              type="button"
              onClick={() =>
                void refreshAppData(tab === 'operations' ? 'schedule' : 'dashboard')
              }
              disabled={isSyncingData}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF6EE] hover:bg-[#F1E8DA] border border-[#E5DDD0] disabled:opacity-60 text-xs font-bold text-[#1F1C19] flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#B85A32] ${isSyncingData ? 'animate-spin' : ''}`}
              />
              <span>Làm mới dữ liệu</span>
            </button>

            <button
              type="button"
              onClick={() => setAccountSheetOpen(true)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-white hover:bg-[#FAF6EE] border border-[#E5DDD0] text-xs font-bold text-[#5A534B] flex items-center justify-center gap-2 transition-colors"
            >
              <Settings className="w-3.5 h-3.5" />
              <span>Tài khoản &amp; Cài đặt</span>
            </button>
          </div>
        </aside>
      )}

      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
      {/* Baoyu Executive Editorial Paper Header (Mobile / Phone frame only) */}
      {!isDesktopLayout && (
      <header className="px-4 py-3.5 bg-[#FFFDFA]/95 backdrop-blur-sm text-[#1F1C19] border-b border-[#E5DDD0] flex items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandLogoMark
            size="sm"
            surface="light"
            alt="An Niên Admin"
            showAuraOnMount
            interactive
          />
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] truncate">
              {userProfile.isSignedIn || userProfile.isCustomName
                ? `Quản trị · ${userProfile.displayName}`
                : 'Quản trị An Niên · 120k/h · 5 hạng'}
            </p>
            <h1 className="font-serif-editorial text-[17px] font-bold text-[#1F1C19] leading-tight mt-0.5 truncate">
              {tab === 'finance'
                ? 'Tài chính & Kinh doanh'
                : tab === 'reconciliation'
                  ? 'Đối soát QR & Duyệt chi CTV'
                  : tab === 'chat'
                    ? 'Trò chuyện thời gian thực'
                    : 'Vận hành, Bảo hiểm & SOS'}
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              void refreshAppData(tab === 'operations' ? 'schedule' : 'dashboard')
            }
            disabled={isSyncingData}
            aria-label="Làm mới dữ liệu quản trị"
            title="Làm mới dữ liệu quản trị"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F8F5EE] hover:bg-[#EFE9DF] border border-[#E5DDD0] disabled:opacity-60 text-[#B85A32] flex items-center justify-center transition-colors shrink-0"
          >
            <RefreshCw className={`w-4 h-4 stroke-[1.8] ${isSyncingData ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setAccountSheetOpen(true)}
            aria-label="Mở Tài khoản, Ảnh đại diện và Cài đặt"
            title="Tài khoản & Ảnh đại diện"
            className="min-h-[40px] pl-1 pr-2 rounded-xl bg-[#F8F5EE] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[#5A534B] flex items-center gap-1.5 transition-colors shrink-0"
          >
            <span className="w-7 h-7 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#F3E9DC] flex items-center justify-center shrink-0">
              {userProfile.photoUrl ? (
                <SafeImage
                  src={userProfile.photoUrl}
                  alt={userProfile.displayName || 'Quản trị'}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-[10px] font-extrabold text-[#B85A32]">
                  {getNameInitials(userProfile.displayName || 'AD')}
                </span>
              )}
            </span>
            <Settings className="w-3.5 h-3.5 stroke-[1.8] shrink-0" />
          </button>
        </div>
      </header>
      )}

      {/* Live SOS Alert Banner synced across all roles */}
      {emergency.active && (
        <div className="bg-[#B92B27] text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2 min-w-0">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold">
                {emergency.triggeredBy === 'senior'
                  ? appMode === 'demo'
                    ? `SOS KHẨN CẤP từ Ông Mai Thái Sơn (${emergency.triggeredAt})`
                    : `SOS KHẨN CẤP từ Người cao tuổi (${emergency.triggeredAt})`
                  : `Cảnh báo an toàn kín từ CTV (${emergency.triggeredAt})`}
              </p>
              <p className="text-[11px] text-white/90">
                Tổng đài Admin cần liên hệ gia đình & kích hoạt hỗ trợ ngay
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={cancelSOS}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white text-[#B92B27] text-[11px] font-bold whitespace-nowrap shrink-0"
          >
            Đã điều phối
          </button>
        </div>
      )}

      {/* Scrollable Body */}
      <div
        ref={scrollRef}
        className={`flex-1 overflow-y-auto overflow-x-hidden no-scrollbar ${
          isDesktopLayout
            ? 'px-8 xl:px-10 py-6 pb-16'
            : 'px-4 py-4 pb-28 space-y-4'
        }`}
      >
        <div className={isDesktopLayout ? 'max-w-[1160px] mx-auto space-y-5' : 'space-y-4'}>
        {/* Contextual 1-Tap Admin Action Summary Strip (only shown when queues have open items) */}
        {(pendingReconciliationCount > 0 ||
          openDisputesCount > 0 ||
          openSafetyReportsCount > 0) && (
          <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8B7355]">
                Hàng đợi cần Admin xử lý
              </p>
              <span className="text-[11px] font-bold text-[#B85A32] tabular-nums">
                {pendingReconciliationCount + openDisputesCount + openSafetyReportsCount} đầu việc
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {pendingReconciliationCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTab('reconciliation');
                    scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-[#1F1C19] hover:bg-[#322D28] text-[#F6F2EA] text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors tabular-nums"
                >
                  <ReceiptText className="w-3.5 h-3.5 text-[#D8B986] stroke-[1.8] shrink-0" />
                  <span>Đối soát QR & CTV ({pendingReconciliationCount})</span>
                </button>
              )}
              {openDisputesCount > 0 && (
                <button
                  type="button"
                  onClick={() => jumpToOperationsDesk('disputes')}
                  className="min-h-[36px] px-3 rounded-xl bg-[#A6834B] hover:bg-[#8C6830] text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors tabular-nums"
                >
                  <Scale className="w-3.5 h-3.5 stroke-[1.8] shrink-0" />
                  <span>Xác minh đánh giá ({openDisputesCount})</span>
                </button>
              )}
              {openSafetyReportsCount > 0 && (
                <button
                  type="button"
                  onClick={() => jumpToOperationsDesk('safety')}
                  className="min-h-[36px] px-3 rounded-xl bg-[#B92B27] hover:bg-[#99211E] text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors tabular-nums"
                >
                  <ShieldAlert className="w-3.5 h-3.5 stroke-[1.8] shrink-0" />
                  <span>Báo cáo an toàn ({openSafetyReportsCount})</span>
                </button>
              )}
            </div>
          </section>
        )}

        <SkeletonContentSwap
          isLoading={isSyncingData}
          skeleton={
            tab === 'operations' ? (
              <ScheduleSkeleton
                variant="volunteer"
                ariaLabel="Đang tải dữ liệu vận hành và lịch bảo hiểm"
              />
            ) : (
              <DashboardSkeleton ariaLabel="Đang tải dữ liệu tài chính và đối soát" />
            )
          }
          contentKey="admin-main"
          className="space-y-4"
        >
        <AnimatedTabPanel
          tabKey={tab}
          tabOrder={ADMIN_TAB_ORDER}
          className={
            isDesktopLayout && tab === 'operations'
              ? 'space-y-4 desktop-bento-grid'
              : 'space-y-4'
          }
        >
        {tab === 'finance' && <BusinessFinanceTab />}

        {tab === 'reconciliation' && <AdminReconciliationTab />}

        {tab === 'operations' && (
          <>
            {/* 1. Live SOS Dispatch Center */}
            <section
              className={`rounded-2xl p-4 space-y-3 border ${
                emergency.active
                  ? 'bg-[#FBF0EF] border-[#E5B8B6]'
                  : 'bg-[#FFFDFA] border-[#E5DDD0]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldAlert
                    className={`w-5 h-5 stroke-[1.8] shrink-0 ${
                      emergency.active ? 'text-[#B92B27]' : 'text-[#3D6B59]'
                    }`}
                  />
                  <div>
                    <h2 className="font-serif-editorial text-[16px] font-bold text-[#1F1C19] leading-snug">
                      Trung tâm Cảnh báo SOS trực tiếp
                    </h2>
                    <p className="text-[11px] text-[#5A534B]">
                      Giám sát khẩn cấp hai chiều từ Người cao tuổi & CTV
                    </p>
                  </div>
                </div>
                <span
                  className={`text-xs font-bold shrink-0 ${
                    emergency.active ? 'text-[#B92B27]' : 'text-[#3D6B59]'
                  }`}
                >
                  {emergency.active ? 'Đang báo động' : 'An toàn'}
                </span>
              </div>

              {emergency.active ? (
                <div className="rounded-xl bg-[#FFFDFA] border border-[#E5B8B6] p-3 space-y-2.5 text-xs">
                  <p className="font-bold text-[#99211E]">
                    Nguồn tín hiệu:{' '}
                    {emergency.triggeredBy === 'senior'
                      ? appMode === 'demo'
                        ? 'Ông Mai Thái Sơn (Nút SOS lớn trên màn hình chính)'
                        : 'Người cao tuổi (Nút SOS lớn trên màn hình chính)'
                      : appMode === 'demo'
                        ? 'Cộng tác viên Nguyễn Minh Anh (Nút báo động ẩn trong ca)'
                        : 'Cộng tác viên (Nút báo động ẩn trong ca)'}
                  </p>
                  <p className="text-[#5A534B] tabular-nums">
                    {appMode === 'demo'
                      ? `Thời điểm kích hoạt: ${emergency.triggeredAt} · Địa chỉ: 142/8 Võ Văn Tần, P.6, Quận 3, TP.HCM`
                      : `Thời điểm kích hoạt: ${emergency.triggeredAt}`}
                  </p>
                  <button
                    type="button"
                    onClick={cancelSOS}
                    className="w-full min-h-[44px] rounded-xl bg-[#B92B27] hover:bg-[#99211E] text-white text-xs font-bold"
                  >
                    Xác nhận tổng đài đã xử lý & Đóng cảnh báo SOS
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-[#EEF4F1] border border-[#C9DDD3] px-3 py-2.5 text-xs text-[#284E3F] font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#3D6B59] stroke-[1.8] shrink-0" />
                  <span>
                    Không có cảnh báo SOS nào đang mở · {companions.length} CTV đã xác minh CCCD & sơ cứu
                  </span>
                </div>
              )}
            </section>

            {/* 1.5. Safe Peer Verification & Anomaly Safety Report Moderation */}
            <div ref={peerSafetySectionRef} className="scroll-mt-3">
              <AdminPeerSafetySection />
            </div>

            {/* 1.6. CTV Fair-Rating Review & Two-Way Recheck Desk */}
            <div ref={disputesSectionRef} className="scroll-mt-3">
              <AdminRatingDisputesSection />
            </div>

            {/* 2. Mini-Insurance 2.000đ/buổi & Pricing Split Summary */}
            <section className="rounded-[22px] bg-[#1F1C19] text-[#F6F2EA] p-4 space-y-3 border border-[#352F29]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-semibold text-[#D8B986]">
                    Quỹ Bảo hiểm mini chuyến đi ({formatVndFull(PRICING_CONFIG.miniInsuranceFeePerSession)}/buổi)
                  </p>
                  <p className="text-[26px] font-bold text-[#8BC2AA] tabular-nums leading-tight mt-0.5">
                    {formatVndFull(opsStats.totalMiniInsurance)}
                  </p>
                </div>
                <span className="text-xs font-bold text-[#D8B986] tabular-nums shrink-0">
                  {opsStats.totalShifts} chuyến đã cấp
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-white/10 text-[11px] tabular-nums">
                <div>
                  <p className="text-[#BFB6A9]">Hoa hồng 5 hạng</p>
                  <p className="font-bold text-white text-sm mt-0.5">
                    {formatVndFull(opsStats.totalPlatformCommission)}
                  </p>
                </div>
                <div className="border-l border-white/10 pl-2">
                  <p className="text-[#BFB6A9]">Chi trả CTV</p>
                  <p className="font-bold text-[#D8B986] text-sm mt-0.5">
                    {formatVndFull(opsStats.totalCompanionPayout)}
                  </p>
                </div>
                <div className="border-l border-white/10 pl-2">
                  <p className="text-[#BFB6A9]">Trạng thái ca</p>
                  <p className="font-bold text-[#8BC2AA] text-sm mt-0.5">
                    {opsStats.activeCount} chạy · {opsStats.upcomingCount} sắp
                  </p>
                </div>
              </div>
              <p className="text-[11px] text-[#CFC6B8] pt-2 border-t border-white/10 tabular-nums">
                Ca công ích / ưu đãi 2h miễn phí: {opsStats.communityShiftsCount} ca · An Niên tài
                trợ BH mini {formatVndFull(opsStats.sponsoredInsuranceTotal)}
              </p>
            </section>

            {/* 3. Trip Insurance & Legal Compliance Ledger */}
            <section className="card-elevated rounded-2xl p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#2E7D32]" />
                    <span>Sổ Bảo hiểm chuyến & Tuân thủ pháp lý</span>
                  </h2>
                  <p className="text-[11px] text-[#6B6257] mt-0.5">
                    Đơn giá 120k/giờ · Ca 1h/2h/3h + 2.000đ BH · Hoa hồng 5 hạng CTV (Đồng 60% → Kim Cương 30%)
                  </p>
                </div>
                <span className="text-[11px] font-bold text-[#8A7152] tabular-nums shrink-0">
                  {reports.length} báo cáo
                </span>
              </div>

              <div className="divide-y divide-[#F0EAE0]">
                {shifts.map((shift) => {
                  const comp =
                    companions.find((c) => c.id === shift.companionId) ??
                    companions[0];
                  const compTier = evaluateCtvTier(comp.totalHours, comp.rating).currentTier;
                  const st = statusMeta(shift.status);
                  const isCommunityOrFree =
                    shift.shiftType === 'community' || Boolean(shift.isFreeWeeklyQuota);
                  const fallbackPricing = calculateSessionPricing(
                    shift.durationHours,
                    1,
                    isCommunityOrFree,
                    compTier.platformCommissionRate
                  );
                  const insFee =
                    shift.insuranceFee ?? fallbackPricing.insuranceFeePerSession;
                  const platformFee =
                    shift.platformCommission ??
                    fallbackPricing.platformCommissionPerSession;
                  const familyPaid =
                    shift.familyTotalPaid ?? fallbackPricing.familyTotalPerSession;
                  const serviceBase = Math.max(0, familyPaid - insFee);
                  const commPct =
                    !isCommunityOrFree && serviceBase > 0
                      ? Math.round((platformFee / serviceBase) * 100)
                      : compTier.platformCommissionPct;
                  const ctvPct = Math.max(0, 100 - commPct);

                  return (
                    <article key={shift.id} className="py-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold text-[#231F1C] truncate">
                            {isCommunityOrFree ? '[Ưu đãi / Công ích] ' : ''}
                            {shift.elderName} · {shift.dateLabel} ({shift.timeRange} ·{' '}
                            {shift.durationHours}h)
                          </p>
                          <p className="text-[11px] text-[#6B6257] mt-0.5 flex flex-wrap items-center gap-1">
                            <span>
                              CTV: <strong className="text-[#231F1C]">{comp.name}</strong>
                            </span>
                            <span
                              className={`inline-flex px-1.5 py-0.2 rounded border text-[9.5px] font-extrabold ${compTier.badgeBg} ${compTier.badgeText} ${compTier.badgeBorder}`}
                            >
                              {compTier.shortName}
                            </span>
                            <span>· {shift.district}</span>
                          </p>
                        </div>
                        <span className={`text-[11px] font-extrabold shrink-0 ${st.color}`}>
                          {st.label}
                        </span>
                      </div>

                      <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-2 text-[10px] tabular-nums">
                        {isCommunityOrFree ? (
                          <>
                            <div>
                              <span className="text-[#7A6F63] block">Gia đình trả</span>
                              <span className="font-extrabold text-[#2E7D32]">
                                0đ (Ưu đãi 2h)
                              </span>
                            </div>
                            <div>
                              <span className="text-[#7A6F63] block">Nền tảng</span>
                              <span className="font-extrabold text-[#B08347]">
                                Tài trợ BH -{insFee / 1000}k
                              </span>
                            </div>
                            <div>
                              <span className="text-[#7A6F63] block">CTV · Công ích</span>
                              <span className="font-extrabold text-[#2E7D32]">
                                +{shift.durationHours}h CTXH (0đ)
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div>
                              <span className="text-[#7A6F63] block">Gia đình trả</span>
                              <span className="font-extrabold text-[#231F1C]">
                                {formatVndFull(familyPaid)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#7A6F63] block">
                                Nền tảng ({commPct}%)
                              </span>
                              <span className="font-extrabold text-[#E26B3B]">
                                +{formatVndFull(platformFee)}
                              </span>
                            </div>
                            <div>
                              <span className="text-[#7A6F63] block">
                                CTV ({ctvPct}%) · BH
                              </span>
                              <span className="font-extrabold text-[#2E7D32]">
                                {formatVndFull(shift.compensation)} · +{insFee / 1000}k
                              </span>
                            </div>
                          </>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#5A5248]">
                        <span className="inline-flex items-center gap-1 font-semibold">
                          <Scale className="w-3 h-3 text-[#8A7152]" />
                          Gia đình:{' '}
                          <strong className="text-[#2E7D32]">
                            {shift.familyPolicyAccepted === false
                              ? 'Chưa xác nhận'
                              : 'Đã đồng ý quy định'}
                          </strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold">
                          CTV:{' '}
                          <strong
                            className={
                              shift.volunteerPolicyAccepted ||
                              shift.status === 'checked_in' ||
                              shift.status === 'completed'
                                ? 'text-[#2E7D32]'
                                : 'text-[#8A7152]'
                            }
                          >
                            {shift.volunteerPolicyAccepted ||
                            shift.status === 'checked_in' ||
                            shift.status === 'completed'
                              ? 'Đã đồng ý quy định'
                              : 'Chờ xác nhận trước Check-in'}
                          </strong>
                        </span>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            {/* 4. Official Word (.docx) Full Specification Exporter */}
            <section className="card-elevated rounded-2xl p-4 space-y-3">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#B85A32] stroke-[1.8]" />
                  <span>Tài liệu đặc tả hệ thống</span>
                </p>
                <h2 className="font-serif-editorial text-[16px] font-bold text-[#1F1C19] mt-0.5">
                  Hồ sơ Chức năng Chi tiết dạng Word (.docx)
                </h2>
                <p className="text-[11px] text-[#5A534B] leading-relaxed mt-1">
                  Xuất đầy đủ 10 chương (4 vai trò, biểu phí 120k/h · 5 hạng CTV Đồng 60% → Kim
                  Cương 30%, ưu đãi 2h/3h, VietQR, Ví CTV, hòa vốn 3 kịch bản, SOS & kiến trúc
                  AI/Cloud SQL) mở chỉnh sửa trực tiếp trên Microsoft Word.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWordExportOpen(true)}
                className="w-full min-h-[46px] rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] active:scale-[0.99] transition-all text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 stroke-[1.8] shrink-0" />
                <span>Chọn chương & Tải file Word (.docx)</span>
              </button>
            </section>
          </>
        )}

        {tab === 'chat' && <DirectChatHub currentRole="admin" />}
        </AnimatedTabPanel>
        </SkeletonContentSwap>
        </div>
      </div>

      {/* Admin Bottom Tab Bar (4 focused tabs — Mobile / Phone frame only) */}
      {!isDesktopLayout && (
      <nav
        aria-label="Điều hướng Quản trị Admin"
        className="absolute inset-x-0 bottom-0 bg-[#FFFDFA]/95 backdrop-blur-md border-t border-[#E5DDD0] grid grid-cols-4 h-16 px-1"
      >
        <button
          type="button"
          onClick={() => {
            setTab('finance');
            scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          }}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'finance' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'finance' && (
            <motion.span
              layoutId="admin-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-10 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <BarChart3 className="w-5 h-5 stroke-[1.75]" />
          <span className="text-[11px] font-bold whitespace-nowrap">Tài chính</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('reconciliation');
            scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          }}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'reconciliation'
              ? 'text-[#B85A32]'
              : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'reconciliation' && (
            <motion.span
              layoutId="admin-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-10 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <div className="relative">
            <ReceiptText className="w-5 h-5 stroke-[1.75]" />
            {pendingReconciliationCount > 0 && (
              <span className="absolute -top-1 -right-2.5 min-w-[16px] px-1 rounded bg-[#B85A32] text-white text-[9px] font-bold leading-tight text-center tabular-nums">
                {pendingReconciliationCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold whitespace-nowrap">Đối soát</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('operations');
            scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          }}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'operations' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'operations' && (
            <motion.span
              layoutId="admin-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-10 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <div className="relative">
            <Users className="w-5 h-5 stroke-[1.75]" />
            {emergency.active ? (
              <span className="absolute -top-1 -right-2 px-1 rounded bg-[#B92B27] text-white text-[8px] font-bold leading-tight">
                SOS
              </span>
            ) : openOperationsAlertsCount > 0 ? (
              <span className="absolute -top-1 -right-2.5 min-w-[16px] px-1 rounded bg-[#B92B27] text-white text-[9px] font-bold leading-tight text-center tabular-nums">
                {openOperationsAlertsCount}
              </span>
            ) : null}
          </div>
          <span className="text-[11px] font-bold whitespace-nowrap">Vận hành</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setTab('chat');
            scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
          }}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'chat' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'chat' && (
            <motion.span
              layoutId="admin-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-8 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <div className="relative">
            <MessageCircle className="w-5 h-5 stroke-[1.75]" />
            {unreadDirectChatCount > 0 && (
              <span className="absolute -top-1 -right-2.5 min-w-[16px] px-1 rounded bg-[#B85A32] text-white text-[9px] font-bold leading-tight text-center tabular-nums">
                {unreadDirectChatCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold whitespace-nowrap">Trò chuyện</span>
        </button>
      </nav>
      )}
      </div>
    </div>
  );
};
