import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileCheck2,
  Frown,
  GraduationCap,
  Heart,
  ImagePlus,
  Loader2,
  MapPin,
  Meh,
  MessageCircle,
  Navigation,
  Paperclip,
  PhoneCall,
  RefreshCw,
  Scale,
  Send,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smile,
  Star,
  User,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { ASSETS } from '../../data/initialData';
import { CTV_TIERS } from '../../lib/ctvTiers';
import { ElderMood } from '../../types/annhien';
import { SafeImage } from '../SafeImage';
import {
  AnimatedBottomSheet,
  AnimatedPageOverlay,
  AnimatedTabPanel,
  BrandLogoMark,
  SPRING_SNAPPY,
} from '../shared/AnNienMotion';
import {
  ScheduleSkeleton,
  SkeletonContentSwap,
} from '../shared/AnNienSkeleton';
import { SafetyPolicyAgreement } from '../shared/SafetyPolicyAgreement';
import { RankProgressCard } from './RankProgressCard';
import { ShiftPayoutStrip } from './ShiftPayoutStrip';
import { VolunteerTierProgressScreen } from './VolunteerTierDashboard';
import { VolunteerWalletTab } from './VolunteerWalletTab';
import { DirectChatHub } from '../shared/DirectChatHub';

type VolunteerTab = 'shifts' | 'active' | 'wallet' | 'chat' | 'profile';
type ShiftFilter = 'assigned' | 'available' | 'completed';

const VOLUNTEER_TAB_ORDER: readonly VolunteerTab[] = [
  'shifts',
  'active',
  'wallet',
  'chat',
  'profile',
];
const SHIFT_FILTER_ORDER: readonly ShiftFilter[] = [
  'assigned',
  'available',
  'completed',
];

const ALLOWED_TASKS = [
  'Trò chuyện, lắng nghe, đọc báo hoặc chơi cờ cùng cụ',
  'Đi dạo công viên nhẹ nhàng, đi siêu thị cùng cụ',
  'Nhắc cụ uống nước ấm, hướng dẫn dùng điện thoại / Zalo',
  'Ghi nhận tình trạng tinh thần và gửi báo cáo cho gia đình',
];

const FORBIDDEN_TASKS = [
  'Không dọn dẹp nhà cửa nặng, giặt giũ hoặc nấu ăn quy mô lớn',
  'Không tiêm thuốc, thay băng hay can thiệp y tế chuyên môn',
  'Không cầm giữ tiền mặt lớn, thẻ ngân hàng hoặc giấy tờ tài sản',
];

const REPORT_NOTE_PRESETS = [
  'Hôm nay Ông Sơn rất vui vẻ, đi dạo nhẹ nhàng và kể chuyện thời trẻ rất say mê.',
  'Ông đã uống đủ nước ấm, đọc báo cùng cháu và ăn trái cây ngon miệng.',
  'Tinh thần Ông ổn định, cháu đã nhắc Ông nghỉ ngơi sớm trước bữa tối.',
];

const DISPUTE_EVIDENCE_TYPE_OPTIONS = [
  'Ảnh hoạt động / thời tiết trong ca',
  'Tin nhắn trao đổi với gia đình',
  'Sự cố khách quan ngoài ý muốn',
  'Xác nhận trực tiếp từ Ông/Bà',
];

function compressEvidenceImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Tệp ảnh không hợp lệ.'));
      img.onload = () => {
        const maxDim = 900;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ nén ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

// Reference coordinates for Ông Mai Thái Sơn's home (Quận 3, TP.HCM)
const ELDER_HOME_COORDS = { lat: 10.7758, lng: 106.6889 };

function computeHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function formatDistanceLabel(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(1).replace('.', ',')} km`;
}

export const VolunteerView: React.FC = () => {
  const {
    isDesktopLayout,
    shifts,
    activeShiftId,
    setActiveShiftId,
    reports,
    ratingDisputes,
    volunteer,
    volunteerTier,
    volunteerWallet,
    weeklyQuota,
    preferredCompanionId,
    emergency,
    acceptShift,
    checkInShift,
    checkOutShift,
    submitShiftReport,
    submitRatingDispute,
    submitCtvRecheck,
    triggerSOS,
    cancelSOS,
    setAccountSheetOpen,
    isSyncingData,
    syncingScope,
    refreshAppData,
    showToast,
    unreadDirectChatCount,
  } = useAnNhien();

  const isScheduleLoading =
    isSyncingData && (syncingScope === 'all' || syncingScope === 'schedule');

  const [tab, setTab] = useState<VolunteerTab>('shifts');
  const [shiftFilter, setShiftFilter] = useState<ShiftFilter>('assigned');
  const [disputeReportId, setDisputeReportId] = useState<string | null>(null);
  const [disputeExplanation, setDisputeExplanation] = useState('');
  const [disputeEvidenceTypes, setDisputeEvidenceTypes] = useState<string[]>([]);
  const [disputeEvidenceNote, setDisputeEvidenceNote] = useState('');
  const [disputeEvidencePhoto, setDisputeEvidencePhoto] = useState<{
    dataUrl: string;
    caption: string;
  } | null>(null);
  const [disputeEvidenceError, setDisputeEvidenceError] = useState<string | null>(null);
  const [submittingDispute, setSubmittingDispute] = useState(false);
  const [ctvRecheckNotes, setCtvRecheckNotes] = useState<Record<string, string>>({});
  const [submittingCtvRecheckId, setSubmittingCtvRecheckId] = useState<string | null>(null);
  const evidenceFileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const reviewsSectionRef = useRef<HTMLElement | null>(null);
  const pendingScrollTargetRef = useRef<'reviews' | null>(null);

  const liveCheckedInShift = useMemo(
    () => shifts.find((s) => s.status === 'checked_in') ?? null,
    [shifts]
  );

  const ctvRecheckPendingCount = useMemo(
    () =>
      ratingDisputes.filter(
        (d) => d.status === 'rechecking' && d.ctvRecheckStatus === 'pending'
      ).length,
    [ratingDisputes]
  );

  const waitingAdminVerifyCount = useMemo(
    () =>
      ratingDisputes.filter(
        (d) => d.status === 'submitted' || d.status === 'rechecking'
      ).length,
    [ratingDisputes]
  );

  const profileReviewAlertCount = useMemo(() => {
    return reports.filter((r) => {
      if (typeof r.familyRating !== 'number') return false;
      const d = ratingDisputes.find((item) => item.reportId === r.id);
      const isAwaitingAction =
        (r.familyRating <= 3 && !d) ||
        r.ratingShieldStatus === 'under_review' ||
        d?.status === 'submitted' ||
        d?.status === 'rechecking';
      return isAwaitingAction;
    }).length;
  }, [reports, ratingDisputes]);

  const jumpToReviewsSection = () => {
    if (tab === 'profile') {
      reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    pendingScrollTargetRef.current = 'reviews';
    setTab('profile');
  };

  const handleSelectEvidencePhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDisputeEvidenceError(null);
    if (!file.type.startsWith('image/')) {
      setDisputeEvidenceError('Vui lòng chọn tệp hình ảnh (JPG, PNG, WEBP).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setDisputeEvidenceError('Ảnh quá lớn (tối đa 10MB). Vui lòng chọn ảnh nhỏ hơn.');
      return;
    }
    try {
      const dataUrl = await compressEvidenceImage(file);
      if (dataUrl.length > 440000) {
        setDisputeEvidenceError('Ảnh sau nén vẫn quá nặng, vui lòng chọn ảnh rõ gọn hơn.');
        return;
      }
      setDisputeEvidencePhoto({
        dataUrl,
        caption: file.name.slice(0, 80),
      });
    } catch {
      setDisputeEvidenceError('Không thể đọc tệp ảnh này. Vui lòng thử ảnh khác.');
    }
  };

  useEffect(() => {
    if (pendingScrollTargetRef.current === 'reviews' && tab === 'profile') {
      pendingScrollTargetRef.current = null;
      const timer = window.setTimeout(() => {
        reviewsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 210);
      return () => window.clearTimeout(timer);
    }
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [tab]);

  // Active shift timer when checked in
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Real device GPS check-in state
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Report form state
  const [mood, setMood] = useState<ElderMood>('happy');
  const [checkedActivities, setCheckedActivities] = useState<string[]>([]);
  const [reportNote, setReportNote] = useState('');

  // Modals: Discreet safety panel, Community Certificate preview & Tier Progression screen
  const [showSafetyPanel, setShowSafetyPanel] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);
  const [showTierProgressScreen, setShowTierProgressScreen] = useState(false);

  const handleJumpToFairRatingReviews = () => {
    pendingScrollTargetRef.current = 'reviews';
    setTab('profile');
  };

  // Mandatory Safety, Responsibility & Legal Policy agreement for CTV
  const [volunteerPolicyAccepted, setVolunteerPolicyAccepted] = useState(false);
  const [volunteerPolicyError, setVolunteerPolicyError] = useState(false);

  const activeShift = useMemo(() => {
    return (
      shifts.find((s) => s.id === activeShiftId) ??
      shifts.find((s) => s.status === 'checked_in' || s.status === 'upcoming') ??
      shifts[0]
    );
  }, [shifts, activeShiftId]);

  useEffect(() => {
    if (activeShift) {
      setCheckedActivities(activeShift.activities);
    }
  }, [activeShift?.id]);

  useEffect(() => {
    if (activeShift?.status !== 'checked_in' || activeShift.checkedOutAt) {
      return;
    }
    const timer = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeShift?.status, activeShift?.checkedOutAt]);

  const filteredShifts = useMemo(() => {
    if (shiftFilter === 'assigned') {
      return shifts.filter((s) => s.status === 'upcoming' || s.status === 'checked_in');
    }
    if (shiftFilter === 'available') {
      return shifts.filter((s) => s.status === 'available');
    }
    return shifts.filter((s) => s.status === 'completed');
  }, [shifts, shiftFilter]);

  const shiftCounts = useMemo(
    () => ({
      assigned: shifts.filter((s) => s.status === 'upcoming' || s.status === 'checked_in').length,
      available: shifts.filter((s) => s.status === 'available').length,
      completed: shifts.filter((s) => s.status === 'completed').length,
    }),
    [shifts]
  );

  const formatTimer = (secs: number) => {
    const h = String(Math.floor(secs / 3600)).padStart(2, '0');
    const m = String(Math.floor((secs % 3600) / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const toggleReportActivity = (act: string) => {
    setCheckedActivities((prev) =>
      prev.includes(act) ? prev.filter((a) => a !== act) : [...prev, act]
    );
  };

  const handleSubmitReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift) return;
    submitShiftReport({
      shiftId: activeShift.id,
      mood,
      completedActivities:
        checkedActivities.length > 0 ? checkedActivities : activeShift.activities,
      note: reportNote,
    });
    setReportNote('');
    setElapsedSeconds(0);
    setTab('profile');
  };

  const handleRealGpsCheckIn = () => {
    if (!activeShift || activeShift.status === 'checked_in' || locatingGps) return;
    if (
      activeShift.status === 'upcoming' &&
      !activeShift.volunteerPolicyAccepted &&
      !volunteerPolicyAccepted
    ) {
      setVolunteerPolicyError(true);
      showToast(
        'Vui lòng đọc và tích đồng ý quy định an toàn & pháp luật trước khi Check-in GPS',
        'default'
      );
      return;
    }
    setVolunteerPolicyError(false);
    setGpsError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError(
        'Thiết bị hoặc trình duyệt hiện tại không hỗ trợ GPS. Bạn có thể dùng nút xác nhận dự phòng bên dưới.'
      );
      return;
    }

    setLocatingGps(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6));
        const lng = Number(position.coords.longitude.toFixed(6));
        const accuracyM = Math.round(position.coords.accuracy || 0);
        const distanceM = computeHaversineMeters(
          lat,
          lng,
          ELDER_HOME_COORDS.lat,
          ELDER_HOME_COORDS.lng
        );
        setLocatingGps(false);
        setGpsError(null);
        checkInShift(activeShift.id, { lat, lng, accuracyM, distanceM });
      },
      (err) => {
        setLocatingGps(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError(
            'Bạn chưa cấp quyền vị trí GPS cho trình duyệt. Hãy bật quyền Vị trí hoặc dùng Check-in dự phòng.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGpsError(
            'Quá thời gian bắt tín hiệu vệ tinh GPS. Bạn có thể thử lại hoặc dùng Check-in dự phòng.'
          );
        } else {
          setGpsError(
            'Không thể đọc tọa độ GPS lúc này. Bạn có thể thử lại hoặc dùng Check-in dự phòng.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0,
      }
    );
  };

  return (
    <div
      className={`flex h-full bg-[#F6F2EA] text-[#1F1C19] relative overflow-hidden ${
        isDesktopLayout ? 'flex-row' : 'flex-col'
      }`}
    >
      {/* Dedicated Desktop Left Navigation Rail for CTV */}
      {isDesktopLayout && (
        <aside className="w-[264px] xl:w-[280px] shrink-0 h-full bg-[#FFFDFA] border-r border-[#E5DDD0] p-4 flex flex-col justify-between gap-5 overflow-y-auto no-scrollbar">
          <div className="space-y-5">
            {/* Volunteer Identity + Wallet Summary */}
            <div className="pb-4 border-b border-[#EFE9DF] space-y-3">
              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                className="w-full flex items-center gap-3 text-left rounded-xl hover:bg-[#FAF5ED] p-1.5 -m-1.5 transition-colors"
              >
                <div className="w-11 h-11 rounded-full overflow-hidden border border-[#DDD4C6] shrink-0">
                  <SafeImage
                    src={volunteer.avatar}
                    alt={volunteer.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0">
                  <p className="font-serif-editorial text-[17px] font-bold text-[#1F1C19] leading-tight truncate">
                    {volunteer.name}
                  </p>
                  <p className="text-[11px] font-medium text-[#5A534B] truncate mt-0.5 tabular-nums">
                    {volunteer.totalHours} giờ cộng đồng · {volunteerTier.currentTier.name}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setTab('wallet')}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF6EE] hover:bg-[#F2E9DB] border border-[#E5DDD0] flex items-center justify-between gap-2 transition-colors"
              >
                <span className="flex items-center gap-2 text-xs font-bold text-[#5A534B]">
                  <Wallet className="w-4 h-4 text-[#A6834B] stroke-[1.8]" />
                  <span>Số dư khả dụng</span>
                </span>
                <span className="text-sm font-extrabold text-[#1F1C19] tabular-nums">
                  {volunteerWallet.availableBalance.toLocaleString('vi-VN')}đ
                </span>
              </button>
            </div>

            {/* Vertical Desktop Navigation */}
            <nav aria-label="Điều hướng Cộng tác viên (Máy tính)" className="space-y-1.5">
              <button
                type="button"
                onClick={() => setTab('shifts')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'shifts'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Briefcase
                    className={`w-4 h-4 ${tab === 'shifts' ? 'text-[#D8B986]' : 'text-[#8B7355]'}`}
                  />
                  <span>Lịch ca</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('active')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'active'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <ClipboardCheck
                    className={`w-4 h-4 ${tab === 'active' ? 'text-[#D8B986]' : 'text-[#8B7355]'}`}
                  />
                  <span>Đang làm &amp; GPS</span>
                </span>
                {liveCheckedInShift && (
                  <span className="px-1.5 py-0.5 rounded bg-[#3D6B59] text-white text-[10px] font-bold leading-none">
                    Live
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setTab('wallet')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'wallet'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Wallet
                    className={`w-4 h-4 ${tab === 'wallet' ? 'text-[#D8B986]' : 'text-[#8B7355]'}`}
                  />
                  <span>Ví thu nhập</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('chat')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'chat'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <MessageCircle
                    className={`w-4 h-4 ${tab === 'chat' ? 'text-[#D8B986]' : 'text-[#8B7355]'}`}
                  />
                  <span>Trò chuyện</span>
                </span>
                {unreadDirectChatCount > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadDirectChatCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setTab('profile')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'profile'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <User
                    className={`w-4 h-4 ${tab === 'profile' ? 'text-[#D8B986]' : 'text-[#8B7355]'}`}
                  />
                  <span>Hồ sơ &amp; Xếp hạng</span>
                </span>
                {profileReviewAlertCount > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {profileReviewAlertCount}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Bottom Safety & Settings Controls */}
          <div className="space-y-2 pt-3 border-t border-[#EFE9DF]">
            <button
              type="button"
              onClick={() => setShowSafetyPanel(true)}
              className={`w-full min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-colors ${
                emergency.active && emergency.triggeredBy === 'volunteer'
                  ? 'bg-[#B92B27] border-[#B92B27] text-white'
                  : 'bg-[#FDF4F3] hover:bg-[#FBE6E4] border-[#E8C5C1] text-[#B92B27]'
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Hỗ trợ an toàn kín đáo</span>
            </button>

            <button
              type="button"
              onClick={() => setAccountSheetOpen(true)}
              className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#FAF6EE] hover:bg-[#F1E8DA] border border-[#E5DDD0] text-xs font-bold text-[#1F1C19] flex items-center justify-center gap-2 transition-colors"
            >
              <Settings className="w-4 h-4 text-[#5A534B]" />
              <span>Tài khoản &amp; Cài đặt</span>
            </button>
          </div>
        </aside>
      )}

      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
      {/* Baoyu Editorial Top App Bar (Mobile / Phone frame only) */}
      {!isDesktopLayout && (
      <header className="px-4 py-3.5 bg-[#FFFDFA]/95 backdrop-blur-sm border-b border-[#E5DDD0] flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => setAccountSheetOpen(true)}
          aria-label="Mở hồ sơ và đổi ảnh đại diện"
          title="Chạm để chỉnh sửa ảnh đại diện & tên"
          className="flex items-center gap-2.5 min-w-0 text-left rounded-xl hover:bg-[#F5EFE5] pr-2 py-0.5 transition-colors"
        >
          <div className="w-9 h-9 rounded-full overflow-hidden border border-[#DDD4C6] shrink-0">
            <SafeImage
              src={volunteer.avatar}
              alt={volunteer.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="font-serif-editorial text-[16px] font-bold text-[#1F1C19] leading-tight truncate">
              {volunteer.name}
            </p>
            <p className="text-[11px] font-medium text-[#5A534B] truncate mt-0.5 tabular-nums">
              SV ĐH KHXH&NV · {volunteer.totalHours} giờ cộng đồng
            </p>
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {/* Quick Wallet Balance Entry */}
          <button
            type="button"
            onClick={() => setTab('wallet')}
            className={`min-h-[40px] px-2.5 rounded-xl flex items-center gap-1.5 text-xs font-bold tabular-nums transition-colors ${
              tab === 'wallet'
                ? 'bg-[#1F1C19] text-[#D8B986]'
                : 'bg-[#F8F5EE] border border-[#E5DDD0] text-[#1F1C19] hover:border-[#A6834B]'
            }`}
            aria-label="Mở Ví Thu Nhập"
          >
            <Wallet className="w-3.5 h-3.5 text-[#A6834B] stroke-[1.8] shrink-0" />
            <span>{volunteerWallet.availableBalance.toLocaleString('vi-VN')}đ</span>
          </button>

          {/* Discreet hidden safety trigger */}
          <button
            type="button"
            onClick={() => setShowSafetyPanel(true)}
            title="Báo động an toàn ẩn"
            className={`min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center transition-colors shrink-0 border ${
              emergency.active && emergency.triggeredBy === 'volunteer'
                ? 'bg-[#B92B27] border-[#B92B27] text-white'
                : 'bg-[#F8F5EE] border-[#E5DDD0] text-[#5A534B] hover:text-[#B92B27]'
            }`}
            aria-label="Mở bảng hỗ trợ an toàn ẩn"
          >
            <ShieldAlert className="w-4.5 h-4.5 stroke-[1.8]" />
          </button>

          {/* Account & Settings */}
          <button
            type="button"
            onClick={() => setAccountSheetOpen(true)}
            title="Tài khoản & Cài đặt"
            aria-label="Mở Tài khoản và Cài đặt"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F8F5EE] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[#5A534B] flex items-center justify-center transition-colors shrink-0"
          >
            <Settings className="w-4 h-4 stroke-[1.8]" />
          </button>
        </div>
      </header>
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
        <div className={isDesktopLayout ? 'max-w-[1180px] mx-auto space-y-5' : 'space-y-4'}>
        {/* Contextual 1-Tap Priority Strip for CTV */}
        {liveCheckedInShift && tab !== 'active' ? (
          <section className="rounded-2xl bg-[#EEF4F1] border border-[#C9DDD3] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <ClipboardCheck className="w-4 h-4 text-[#3D6B59] stroke-[1.8] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#284E3F] truncate">
                  Đang trong ca cùng {liveCheckedInShift.elderName}
                </p>
                <p className="text-[11px] text-[#495C53] tabular-nums mt-0.5">
                  Thời lượng: {formatTimer(elapsedSeconds)} · Nhớ Check-out & gửi báo cáo
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveShiftId(liveCheckedInShift.id);
                setTab('active');
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Vào ca
            </button>
          </section>
        ) : ctvRecheckPendingCount > 0 ? (
          <section className="rounded-2xl bg-[#F7F1E5] border border-[#E2CFA8] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <Scale className="w-4 h-4 text-[#8C6830] stroke-[1.8] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#6E5020]">
                  Admin mời CTV xác nhận đối chiếu 2 chiều
                </p>
                <p className="text-[11px] text-[#5A534B] leading-snug mt-0.5 tabular-nums">
                  {ctvRecheckPendingCount} đánh giá đang chờ bạn gửi phản hồi cuối.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={jumpToReviewsSection}
              className="min-h-[38px] px-3 rounded-xl bg-[#A6834B] hover:bg-[#8C6830] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Phản hồi
            </button>
          </section>
        ) : profileReviewAlertCount > 0 && tab !== 'profile' ? (
          <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <ShieldCheck className="w-4 h-4 text-[#B85A32] stroke-[1.8] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1F1C19]">
                  {waitingAdminVerifyCount > 0
                    ? `Đang chờ Admin xác minh (${waitingAdminVerifyCount} đánh giá)`
                    : 'Có đánh giá thấp cần kiểm tra & bảo vệ uy tín'}
                </p>
                <p className="text-[11px] text-[#5A534B] leading-snug mt-0.5">
                  Theo dõi tiến độ hoặc bổ sung bằng chứng trực tiếp tại thẻ đánh giá.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={jumpToReviewsSection}
              className="min-h-[38px] px-3 rounded-xl bg-[#B85A32] hover:bg-[#9D4925] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Xem hồ sơ
            </button>
          </section>
        ) : null}

        <AnimatedTabPanel
          tabKey={tab}
          tabOrder={VOLUNTEER_TAB_ORDER}
          className="space-y-4"
        >
        {/* TAB 1: NEARBY / RECENT SHIFTS */}
        {tab === 'shifts' && (
          <>
            {/* Editorial Section Header */}
            <div className="flex items-center justify-between gap-3 px-0.5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#8B7355] truncate">
                  Nhịp đồng hành
                </p>
                <p className="font-serif-editorial text-[19px] font-bold text-[#1F1C19] truncate leading-snug">
                  Lịch ca &amp; hành trình tuần này
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshAppData('schedule')}
                disabled={isScheduleLoading}
                aria-label="Làm mới lịch ca đồng hành"
                title="Làm mới lịch ca đồng hành"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#FFFDFA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-xs font-bold text-[#1F1C19] flex items-center gap-1.5 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#B85A32] stroke-[1.8] shrink-0 ${
                    isScheduleLoading ? 'animate-spin' : ''
                  }`}
                />
                <span>{isScheduleLoading ? 'Đang tải...' : 'Làm mới'}</span>
              </button>
            </div>

            <SkeletonContentSwap
              isLoading={isScheduleLoading}
              skeleton={
                <ScheduleSkeleton
                  variant="volunteer"
                  ariaLabel="Đang tải danh sách lịch ca đồng hành"
                />
              }
              contentKey="volunteer-shifts"
              className="space-y-4"
            >
              <div
                className={
                  isDesktopLayout
                    ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                    : 'space-y-4'
                }
              >
                {/* LEFT COLUMN (Desktop 5 cols): Companion Banner + Rank Card + Weekly Community Quota */}
                <div className={isDesktopLayout ? 'lg:col-span-5 space-y-4' : 'space-y-4'}>
                  {/* Documentary Companion Walk Banner */}
                  <figure
                    className={`relative w-full rounded-[22px] overflow-hidden border border-[#E5DDD0] ${
                      isDesktopLayout ? 'aspect-[16/9]' : 'aspect-[21/9]'
                    }`}
                  >
                    <SafeImage
                      src={ASSETS.companionWalk}
                      alt="Sinh viên An Niên dạo bộ trò chuyện cùng ông bà tại công viên"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#1A1512]/78 via-[#1A1512]/22 to-transparent" />
                    <figcaption className="absolute inset-x-0 bottom-0 px-4 py-3 text-[#FAF6EE]">
                      <p className="font-serif-editorial text-[15.5px] font-bold leading-snug">
                        Mỗi bước chân là một buổi trò chuyện ấm áp
                      </p>
                      <p className="text-[11px] text-[#E5DDD0] mt-0.5">
                        Đồng hành chân thành cùng ông bà tại Quận 1 &amp; Quận 3
                      </p>
                    </figcaption>
                  </figure>

                  {/* Animated RankProgressCard (Working Hours Bar + Star Rating Gauge + 5-Tier Ladder) */}
                  <RankProgressCard
                    evaluation={volunteerTier}
                    variant="dashboard"
                    onOpenDetail={() => setShowTierProgressScreen(true)}
                    onJumpToReviews={handleJumpToFairRatingReviews}
                  />

                  {/* Weekly 3h Auto-Allocated Community Progress Card */}
                  <section
                    className={`rounded-2xl p-4 space-y-2.5 border ${
                      weeklyQuota.ctvPaidShiftsUnlocked
                        ? 'bg-[#EEF4F1] border-[#C9DDD3]'
                        : 'bg-[#FFFDFA] border-[#E5DDD0]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <p
                          className={`text-[10.5px] font-bold uppercase tracking-[0.07em] flex items-center gap-1.5 ${
                            weeklyQuota.ctvPaidShiftsUnlocked
                              ? 'text-[#3D6B59]'
                              : 'text-[#A6834B]'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5 stroke-[1.8] shrink-0" />
                          <span>
                            {weeklyQuota.ctvPaidShiftsUnlocked
                              ? 'Hoàn thành công ích tuần'
                              : 'Chỉ tiêu cộng đồng tuần'}
                          </span>
                        </p>
                        <p className="text-xs font-bold text-[#1F1C19] mt-1">
                          {weeklyQuota.ctvPaidShiftsUnlocked
                            ? `Đã đủ ${weeklyQuota.ctvCommunityHoursDone}/${weeklyQuota.ctvCommunityHoursTarget} giờ công ích tuần này`
                            : `Giờ công ích tuần này: ${weeklyQuota.ctvCommunityHoursDone}/${weeklyQuota.ctvCommunityHoursTarget} giờ`}
                        </p>
                        <p className="text-[11.5px] leading-relaxed text-[#5A534B] mt-1">
                          {weeklyQuota.ctvPaidShiftsUnlocked
                            ? `Mọi giờ đồng hành tiếp theo trong tuần được tự động tổng kết thù lao ${volunteerTier.currentTier.name} (${volunteerTier.currentTier.ctvSharePct}% · ${volunteerTier.currentTier.ctvHourlyRate.toLocaleString('vi-VN')}đ/giờ) tại Ví Thu Nhập.`
                            : `Nhận mọi ca bình thường để đối đãi công bằng với mọi Người cao tuổi. ${weeklyQuota.ctvCommunityHoursTarget} giờ đầu tuần tự động tính công ích (CTXH), từ giờ thứ ${weeklyQuota.ctvCommunityHoursTarget + 1} tự động tính lương ${volunteerTier.currentTier.name} (${volunteerTier.currentTier.ctvHourlyRate.toLocaleString('vi-VN')}đ/giờ) trong Ví.`}
                        </p>
                      </div>
                      <span
                        className={`text-sm font-bold tabular-nums whitespace-nowrap shrink-0 ${
                          weeklyQuota.ctvPaidShiftsUnlocked
                            ? 'text-[#3D6B59]'
                            : 'text-[#A6834B]'
                        }`}
                      >
                        {weeklyQuota.ctvCommunityHoursDone}/{weeklyQuota.ctvCommunityHoursTarget}h
                      </span>
                    </div>

                    <div
                      className={`h-1.5 w-full rounded-full overflow-hidden ${
                        weeklyQuota.ctvPaidShiftsUnlocked ? 'bg-[#D2E4DB]' : 'bg-[#EFE9DF]'
                      }`}
                    >
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          weeklyQuota.ctvPaidShiftsUnlocked ? 'bg-[#3D6B59]' : 'bg-[#A6834B]'
                        }`}
                        style={{
                          width: `${Math.min(
                            100,
                            Math.round(
                              (weeklyQuota.ctvCommunityHoursDone /
                                weeklyQuota.ctvCommunityHoursTarget) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>
                  </section>
                </div>

                {/* RIGHT COLUMN (Desktop 7 cols): Segmented Shift Filter + Shift Cards */}
                <div className={isDesktopLayout ? 'lg:col-span-7 space-y-3.5' : 'space-y-3.5'}>
                  {/* Segmented Filter with Live Counts */}
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFE9DF] border border-[#E5DDD0] rounded-xl">
                    {(
                      [
                        { id: 'assigned', label: 'Ca của bạn', count: shiftCounts.assigned },
                        { id: 'available', label: 'Ca mới', count: shiftCounts.available },
                        { id: 'completed', label: 'Đã xong', count: shiftCounts.completed },
                      ] as const
                    ).map((f) => {
                      const isSelected = shiftFilter === f.id;
                      return (
                        <button
                          type="button"
                          key={f.id}
                          onClick={() => setShiftFilter(f.id)}
                          className={`relative min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap flex items-center justify-center gap-1 ${
                            isSelected ? 'text-[#1F1C19]' : 'text-[#5A534B] hover:text-[#1F1C19]'
                          }`}
                        >
                          {isSelected && (
                            <motion.span
                              layoutId="volunteer-shift-filter-bg"
                              transition={SPRING_SNAPPY}
                              className="absolute inset-0 rounded-lg bg-[#FFFDFA] border border-[#E5DDD0]/80 shadow-2xs"
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{f.label}</span>
                          <span
                            className={`relative z-10 text-[11px] tabular-nums ${
                              isSelected ? 'text-[#B85A32]' : 'text-[#8B7355]'
                            }`}
                          >
                            ({f.count})
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <AnimatedTabPanel
                    tabKey={shiftFilter}
                    tabOrder={SHIFT_FILTER_ORDER}
                    className="space-y-3"
                  >
                    {shiftFilter === 'available' && filteredShifts.length > 0 && (
                      <SafetyPolicyAgreement
                        audience="volunteer"
                        checked={volunteerPolicyAccepted}
                        onChange={(next) => {
                          setVolunteerPolicyAccepted(next);
                          if (next) setVolunteerPolicyError(false);
                        }}
                        highlightError={volunteerPolicyError}
                      />
                    )}

                    {filteredShifts.length === 0 ? (
                      <div className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-6 text-center space-y-2">
                        <Briefcase className="w-8 h-8 text-[#A69B8D] mx-auto stroke-[1.6]" />
                        <p className="text-sm font-bold text-[#1F1C19]">
                          Chưa có ca nào trong mục này
                        </p>
                        <p className="text-xs text-[#5A534B]">
                          Các ca mới hoặc lịch đặt từ gia đình sẽ hiển thị ngay tại đây.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {filteredShifts.map((shift) => (
                          <article
                            key={shift.id}
                            className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-3"
                          >
                            {/* Tier 1: Schedule, Elder Identity & Estimated Payout */}
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#B85A32] tabular-nums">
                                  {shift.dateLabel} · {shift.timeRange}
                                </p>
                                <h3 className="font-serif-editorial text-[17px] font-bold text-[#1F1C19] mt-0.5 leading-snug">
                                  {shift.elderName}{' '}
                                  <span className="font-sans text-xs font-semibold text-[#5A534B]">
                                    ({shift.elderAge} tuổi)
                                  </span>
                                </h3>
                                <p className="text-xs text-[#5A534B] flex items-center gap-1 mt-0.5">
                                  <MapPin className="w-3.5 h-3.5 text-[#8B7355] shrink-0" />
                                  <span className="truncate">{shift.district}</span>
                                </p>
                              </div>
                              <div className="text-right shrink-0 tabular-nums">
                                <p className="text-sm font-bold text-[#1F1C19]">
                                  {shift.durationHours} giờ
                                </p>
                                <p className="text-xs font-bold text-[#3D6B59] whitespace-nowrap">
                                  +
                                  {(
                                    shift.durationHours * volunteerTier.currentTier.ctvHourlyRate
                                  ).toLocaleString('vi-VN')}
                                  đ
                                </p>
                              </div>
                            </div>

                            {/* Tier 2: Activities, Care Note & Insurance */}
                            <div className="space-y-2 pt-2.5 border-t border-[#EFE9DF]">
                              <p className="text-xs font-medium text-[#1F1C19] leading-relaxed">
                                <span className="text-[#8B7355] font-semibold">Hoạt động:</span>{' '}
                                {shift.activities.join(' · ')}
                              </p>

                              <div className="bg-[#FAF6EE] rounded-xl px-3 py-2.5 border border-[#EFE9DF]">
                                <p className="text-[11px] font-bold text-[#8B7355] mb-0.5">
                                  Lưu ý về Người cao tuổi
                                </p>
                                <p className="text-xs text-[#1F1C19] leading-relaxed">
                                  {shift.notes}
                                </p>
                              </div>

                              <p className="text-[11px] font-semibold text-[#3D6B59] flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Bảo hiểm mini chuyến đi đã kích hoạt · An Niên bảo vệ 2 chiều
                                </span>
                              </p>
                            </div>

                            {/* Tier 3: Transparent Shift Payout Strip + Primary Action */}
                            <ShiftPayoutStrip
                              durationHours={shift.durationHours}
                              currentTier={volunteerTier.currentTier}
                              weeklyCommunityHoursDone={weeklyQuota.ctvCommunityHoursDone}
                              weeklyCommunityHoursTarget={weeklyQuota.ctvCommunityHoursTarget}
                              shiftStatus={shift.status}
                            />

                            <div className="pt-0.5">
                              {shift.status === 'available' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!volunteerPolicyAccepted) {
                                      setVolunteerPolicyError(true);
                                      showToast(
                                        'Vui lòng đọc và tích đồng ý quy định an toàn & pháp luật trước khi nhận ca',
                                        'default'
                                      );
                                      return;
                                    }
                                    setVolunteerPolicyError(false);
                                    const ok = acceptShift(shift.id);
                                    if (ok) setTab('active');
                                  }}
                                  className="w-full min-h-[44px] rounded-xl bg-[#B85A32] hover:bg-[#9D4925] text-white text-xs font-bold transition-colors whitespace-nowrap"
                                >
                                  Nhận ca đồng hành
                                </button>
                              )}
                              {(shift.status === 'upcoming' || shift.status === 'checked_in') && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setActiveShiftId(shift.id);
                                    setTab('active');
                                  }}
                                  className="w-full min-h-[44px] rounded-xl bg-[#1F1C19] hover:bg-[#332E29] text-[#FFFDFA] text-xs font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                                >
                                  <Navigation className="w-4 h-4 text-[#D8B986]" />
                                  <span>
                                    {shift.status === 'checked_in'
                                      ? 'Tiếp tục ca đang diễn ra'
                                      : 'Mở màn hình thực hiện ca'}
                                  </span>
                                </button>
                              )}
                              {shift.status === 'completed' && (
                                <p className="text-xs font-bold text-[#3D6B59] flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                  <span>Đã hoàn thành &amp; gửi báo cáo cho gia đình</span>
                                </p>
                              )}
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                  </AnimatedTabPanel>
                </div>
              </div>
            </SkeletonContentSwap>
          </>
        )}

        {/* TAB 2: ACTIVE SHIFT */}
        {tab === 'active' && !activeShift && (
          <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-6 text-center space-y-3">
            <p className="font-serif-editorial text-base font-bold text-[#1F1C19]">
              Chưa có ca đồng hành nào đang thực hiện
            </p>
            <p className="text-xs text-[#5A534B] leading-relaxed">
              Khi có ca mới hoặc sau khi bạn nhận ca ở mục Danh sách ca, thông tin Check-in GPS và báo cáo cuối buổi sẽ hiển thị tại đây.
            </p>
            <button
              type="button"
              onClick={() => setTab('shifts')}
              className="w-full max-w-xs mx-auto min-h-[44px] rounded-xl bg-[#1F1C19] hover:bg-[#332E29] text-[#FFFDFA] text-xs font-bold transition-colors"
            >
              Xem danh sách ca
            </button>
          </section>
        )}

        {tab === 'active' && activeShift && (
          <div
            className={
              isDesktopLayout
                ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                : 'space-y-4'
            }
          >
            {/* LEFT COLUMN (Desktop 7 cols): Active Shift Header & GPS Console + Emotional Report Form */}
            <div className={isDesktopLayout ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
              {/* Active Shift Summary & GPS Check-in / Check-out */}
              <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#B85A32] tabular-nums">
                      {activeShift.dateLabel} · {activeShift.timeRange}
                    </p>
                    <h2 className="font-serif-editorial text-[20px] font-bold text-[#1F1C19] leading-snug mt-0.5">
                      {activeShift.elderName}{' '}
                      <span className="font-sans text-xs font-semibold text-[#5A534B]">
                        ({activeShift.elderAge} tuổi)
                      </span>
                    </h2>
                    <p className="text-xs text-[#5A534B] mt-0.5">{activeShift.address}</p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <span className="text-sm font-bold text-[#1F1C19] block">
                      {activeShift.durationHours} giờ
                    </span>
                    <span className="text-xs font-bold text-[#3D6B59] whitespace-nowrap">
                      +
                      {(
                        activeShift.durationHours * volunteerTier.currentTier.ctvHourlyRate
                      ).toLocaleString('vi-VN')}
                      đ
                    </span>
                  </div>
                </div>

                {/* GPS Check-in / Check-out block */}
                <div className="bg-[#FAF6EE] rounded-xl border border-[#E5DDD0] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 text-[#3D6B59] shrink-0" />
                      <span className="text-xs font-bold text-[#1F1C19] truncate">
                        {activeShift.status === 'checked_in'
                          ? activeShift.checkedOutAt
                            ? `Đã Check-out GPS lúc ${activeShift.checkedOutAt}`
                            : `Đang trong ca · Check-in ${activeShift.checkedInAt}`
                          : activeShift.status === 'completed'
                            ? 'Ca đã hoàn thành'
                            : 'Chưa Check-in GPS tại nhà Người cao tuổi'}
                      </span>
                    </div>
                    {activeShift.status === 'checked_in' && (
                      <span className="text-sm font-extrabold text-[#3D6B59] tabular-nums shrink-0">
                        {formatTimer(elapsedSeconds)}
                      </span>
                    )}
                  </div>

                  {/* Real GPS Coordinates Readout when recorded */}
                  {activeShift.checkinLat != null && activeShift.checkinLng != null && (
                    <div className="rounded-xl bg-[#EEF4F1] border border-[#C9DDD3] px-3 py-2 text-[11px] text-[#284E3F] space-y-0.5 tabular-nums">
                      <p className="font-bold flex items-center gap-1.5">
                        <Navigation className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          GPS xác thực: {activeShift.checkinLat.toFixed(5)},{' '}
                          {activeShift.checkinLng.toFixed(5)}
                        </span>
                      </p>
                      <p className="text-[#495C53] pl-5">
                        {activeShift.checkinAccuracyM != null
                          ? `Sai số ±${activeShift.checkinAccuracyM} m`
                          : 'Định vị thiết bị'}
                        {activeShift.checkinDistanceM != null
                          ? ` · Cách nhà cụ ${formatDistanceLabel(activeShift.checkinDistanceM)}`
                          : ''}
                      </p>
                    </div>
                  )}

                  {/* Graceful GPS Fallback notice if permission denied / unavailable */}
                  {gpsError && activeShift.status !== 'checked_in' && (
                    <div className="rounded-xl bg-[#F8ECE5] border border-[#E6C5B3] p-3 space-y-2">
                      <p className="text-xs font-medium text-[#8C3D1C] leading-relaxed">
                        {gpsError}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setGpsError(null);
                          checkInShift(activeShift.id);
                        }}
                        className="w-full min-h-[40px] px-3 rounded-lg bg-[#1F1C19] hover:bg-[#332E29] text-[#FFFDFA] text-xs font-bold whitespace-nowrap transition-colors"
                      >
                        Xác nhận Check-in dự phòng (không dùng GPS)
                      </button>
                    </div>
                  )}

                  {activeShift.status !== 'completed' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={activeShift.status === 'checked_in' || locatingGps}
                        onClick={handleRealGpsCheckIn}
                        className={`min-h-[46px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                          activeShift.status === 'checked_in'
                            ? 'bg-[#EEF4F1] border border-[#C9DDD3] text-[#284E3F] cursor-default'
                            : locatingGps
                              ? 'bg-[#3D6B59]/80 text-white cursor-wait'
                              : 'bg-[#3D6B59] hover:bg-[#2F5747] text-white'
                        }`}
                      >
                        {locatingGps ? (
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        )}
                        <span>
                          {activeShift.status === 'checked_in'
                            ? 'Đã Check-in GPS'
                            : locatingGps
                              ? 'Đang định vị...'
                              : 'Check-in GPS'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={
                          activeShift.status !== 'checked_in' ||
                          Boolean(activeShift.checkedOutAt)
                        }
                        onClick={() => checkOutShift(activeShift.id)}
                        className={`min-h-[46px] px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                          activeShift.status !== 'checked_in'
                            ? 'bg-[#EFE9DF] text-[#9C9388] cursor-not-allowed'
                            : activeShift.checkedOutAt
                              ? 'bg-[#F8ECE5] border border-[#E6C5B3] text-[#9D4925]'
                              : 'bg-[#B85A32] hover:bg-[#9D4925] text-white'
                        }`}
                      >
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>
                          {activeShift.checkedOutAt
                            ? `Out ${activeShift.checkedOutAt}`
                            : 'Check-out GPS'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </section>

              {/* End-of-Shift Emotional Report Form */}
              <form
                onSubmit={handleSubmitReport}
                className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-3.5"
              >
                <div>
                  <h3 className="font-serif-editorial text-[17px] font-bold text-[#1F1C19]">
                    Báo cáo tinh thần cuối buổi về cho Con cháu
                  </h3>
                  <p className="text-xs text-[#5A534B] mt-0.5 tabular-nums">
                    {activeShift.shiftType === 'community'
                      ? `Gửi trực tiếp tới gia đình & cộng +${activeShift.durationHours} giờ CTXH vào mốc 3h công ích tuần`
                      : `Gửi trực tiếp tới Dashboard gia đình & mở khóa +${activeShift.compensation.toLocaleString('vi-VN')}đ vào Ví Thu Nhập`}
                  </p>
                </div>

                {/* Mood Picker */}
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'happy', label: 'Vui vẻ', icon: Smile },
                      { id: 'calm', label: 'Bình thường', icon: Meh },
                      { id: 'tired', label: 'Hơi mệt', icon: Frown },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const selected = mood === id;
                    return (
                      <button
                        type="button"
                        key={id}
                        onClick={() => setMood(id)}
                        className={`min-h-[54px] rounded-xl border flex flex-col items-center justify-center gap-1 text-xs font-bold transition-colors ${
                          selected
                            ? 'bg-[#F8ECE5] border-[#B85A32] text-[#9D4925]'
                            : 'bg-[#FAF6EE] border-[#E5DDD0] text-[#5A534B] hover:border-[#CBBFA9]'
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Activities Checklist */}
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#5A534B]">
                    Hoạt động đã cùng cụ thực hiện:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {activeShift.activities.map((act) => {
                      const checked = checkedActivities.includes(act);
                      return (
                        <button
                          type="button"
                          key={act}
                          onClick={() => toggleReportActivity(act)}
                          className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                            checked
                              ? 'bg-[#EEF4F1] border-[#C9DDD3] text-[#284E3F]'
                              : 'bg-[#FAF6EE] border-[#E5DDD0] text-[#5A534B]'
                          }`}
                        >
                          {checked && <Check className="w-3.5 h-3.5" />}
                          <span>{act}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Notes + 1-tap presets */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    {REPORT_NOTE_PRESETS.map((preset, idx) => (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => setReportNote(preset)}
                        className="text-[11px] font-semibold text-[#5A534B] bg-[#EFE9DF] hover:bg-[#E5DDD0] px-2.5 py-1.5 rounded-lg transition-colors"
                      >
                        Mẫu ghi chú {idx + 1}
                      </button>
                    ))}
                  </div>
                  <textarea
                    value={reportNote}
                    onChange={(e) => setReportNote(e.target.value)}
                    rows={3}
                    placeholder="Ghi chú ngắn cho Anh Bửu về tinh thần, ăn uống hoặc điều thú vị hôm nay cùng Ông Sơn..."
                    className="w-full rounded-xl border border-[#DDD4C6] bg-[#FAF6EE] px-3 py-2.5 text-sm text-[#1F1C19] placeholder:text-[#8E867B] focus:outline-none focus:border-[#3D6B59]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={activeShift.status === 'completed'}
                  className={`w-full min-h-[48px] rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                    activeShift.status === 'completed'
                      ? 'bg-[#EEF4F1] border border-[#C9DDD3] text-[#284E3F]'
                      : 'bg-[#3D6B59] hover:bg-[#2F5747] text-white'
                  }`}
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {activeShift.status === 'completed'
                      ? 'Đã gửi báo cáo ca này'
                      : 'Gửi báo cáo & Hoàn thành ca'}
                  </span>
                </button>
              </form>
            </div>

            {/* RIGHT COLUMN (Desktop 5 cols): Payout & Insurance + Policy + Work Boundaries + Discreet Safety */}
            <div className={isDesktopLayout ? 'lg:col-span-5 space-y-4' : 'space-y-4'}>
              {/* Payout & Insurance Card */}
              <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-3">
                <div className="rounded-xl bg-[#EEF4F1] border border-[#C9DDD3] px-3 py-2.5 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#284E3F] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#3D6B59] shrink-0" />
                    <span>Bảo hiểm mini chuyến đi đã kích hoạt</span>
                  </span>
                  <span className="font-bold text-[#3D6B59] shrink-0 whitespace-nowrap">
                    Bảo vệ 2 chiều
                  </span>
                </div>

                <ShiftPayoutStrip
                  durationHours={activeShift.durationHours}
                  currentTier={volunteerTier.currentTier}
                  weeklyCommunityHoursDone={weeklyQuota.ctvCommunityHoursDone}
                  weeklyCommunityHoursTarget={weeklyQuota.ctvCommunityHoursTarget}
                  shiftStatus={activeShift.status}
                />

                {activeShift.status === 'upcoming' && !activeShift.volunteerPolicyAccepted && (
                  <SafetyPolicyAgreement
                    audience="volunteer"
                    checked={volunteerPolicyAccepted}
                    onChange={(next) => {
                      setVolunteerPolicyAccepted(next);
                      if (next) setVolunteerPolicyError(false);
                    }}
                    highlightError={volunteerPolicyError}
                  />
                )}
              </section>

              {/* Work Boundaries Card ("Ranh giới công việc") */}
              <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif-editorial text-[16px] font-bold text-[#1F1C19]">
                    Ranh giới công việc An Niên
                  </h3>
                  <span className="text-[11px] font-semibold text-[#8B7355] shrink-0">
                    Bảo vệ CTV &amp; Gia đình
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="bg-[#EEF4F1] border border-[#C9DDD3] rounded-xl p-3 space-y-1.5">
                    <p className="text-xs font-bold text-[#284E3F] flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-[#3D6B59] shrink-0" />
                      <span>Việc được làm</span>
                    </p>
                    <ul className="space-y-1 text-xs text-[#1F1C19] pl-5 list-disc">
                      {ALLOWED_TASKS.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-[#FBF0EF] border border-[#E8C5C1] rounded-xl p-3 space-y-1.5">
                    <p className="text-xs font-bold text-[#B92B27] flex items-center gap-1.5">
                      <XCircle className="w-4 h-4 shrink-0" />
                      <span>Việc KHÔNG làm</span>
                    </p>
                    <ul className="space-y-1 text-xs text-[#1F1C19] pl-5 list-disc">
                      {FORBIDDEN_TASKS.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* Subtle Discreet Safety Alarm Link */}
                <div className="pt-2.5 border-t border-[#EFE9DF] flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#5A534B]">
                    Cần hỗ trợ kín đáo trong ca?
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSafetyPanel(true)}
                    className="text-xs font-bold text-[#5A534B] hover:text-[#B92B27] underline underline-offset-4 whitespace-nowrap transition-colors"
                  >
                    Báo động an toàn ẩn
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}

        {/* TAB 3: EARNINGS WALLET & WITHDRAWAL */}
        {tab === 'wallet' && <VolunteerWalletTab />}

        {/* TAB 4: PROFILE & SOCIAL HOURS */}
        {tab === 'profile' && (
          <div
            className={
              isDesktopLayout
                ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                : 'space-y-4'
            }
          >
            {/* LEFT COLUMN (Desktop 5 cols): Identity + Rank + 5-Tier Commission Matrix + Verification */}
            <div className={isDesktopLayout ? 'lg:col-span-5 space-y-4' : 'space-y-4'}>
              {/* Student Header Card */}
              <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-2xl overflow-hidden border border-[#DDD4C6] shrink-0">
                  <SafeImage
                    src={volunteer.avatar}
                    alt={volunteer.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h2 className="font-serif-editorial text-[18px] font-bold text-[#1F1C19] truncate leading-tight">
                      {volunteer.name}
                    </h2>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-bold leading-tight ${volunteerTier.currentTier.badgeBg} ${volunteerTier.currentTier.badgeText} ${volunteerTier.currentTier.badgeBorder}`}
                    >
                      {volunteerTier.currentTier.name}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-[#5A534B] flex items-center gap-1 mt-1">
                    <GraduationCap className="w-3.5 h-3.5 text-[#B85A32] shrink-0" />
                    <span className="truncate">{volunteer.university}</span>
                  </p>
                  <p className="text-xs text-[#3D6B59] font-semibold mt-1 tabular-nums">
                    {volunteerTier.effectiveRating.toFixed(2)}★ uy tín · CCCD · Thẻ SV · Sơ cứu
                  </p>
                </div>
              </section>

              {/* Animated RankProgressCard on Profile Tab */}
              <RankProgressCard
                evaluation={volunteerTier}
                variant="profile"
                onOpenDetail={() => setShowTierProgressScreen(true)}
                onJumpToReviews={handleJumpToFairRatingReviews}
              />

              {/* 5-Tier Commission Matrix & Certificate Card */}
              <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-4">
                {/* Compact 5-Tier Ladder Table (Bronze → Diamond) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-bold text-[#1F1C19]">
                      Lộ trình 5 hạng mức (Đơn giá 120k/giờ)
                    </span>
                    <span className="text-[#8B7355] font-semibold">Xét giờ + sao</span>
                  </div>
                  <div className="space-y-1.5">
                    {CTV_TIERS.map((tier) => {
                      const isCurrent = tier.id === volunteerTier.currentTier.id;
                      const isUnlocked = tier.order <= volunteerTier.currentTier.order;
                      return (
                        <div
                          key={tier.id}
                          className={`rounded-xl px-3 py-2 border flex items-center justify-between gap-2 text-xs tabular-nums ${
                            isCurrent
                              ? 'bg-[#F7F1E5] border-[#A6834B]'
                              : isUnlocked
                                ? 'bg-[#EEF4F1] border-[#C9DDD3]'
                                : 'bg-[#FAF6EE] border-[#EFE9DF]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-flex px-1.5 py-0.5 rounded border text-[10px] font-bold leading-none ${tier.badgeBg} ${tier.badgeText} ${tier.badgeBorder}`}
                              >
                                {tier.shortName}
                              </span>
                              <span className="font-bold text-[#1F1C19] text-[11px]">
                                {tier.minHours === 0 ? '0–19h' : `≥ ${tier.minHours}h`}
                                {tier.minRating > 0
                                  ? ` · ≥ ${tier.minRating.toFixed(2).replace(/0$/, '')}★`
                                  : ' · Mới vào'}
                              </span>
                              {isCurrent && (
                                <span className="text-[10px] font-bold text-[#8C6830]">
                                  · Hiện tại
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-bold text-[#284E3F] text-[11.5px]">
                              {tier.ctvSharePct}% (
                              {(tier.ctvHourlyRate / 1000).toLocaleString('vi-VN')}k/h)
                            </span>
                            <span className="block text-[10px] text-[#5A534B]">
                              Nền tảng {tier.platformCommissionPct}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCertificate(true)}
                  className="w-full min-h-[46px] rounded-xl bg-[#B85A32] hover:bg-[#9D4925] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <Award className="w-5 h-5" />
                  <span>Xem trước Giấy chứng nhận cộng đồng</span>
                </button>
              </section>

              {/* Quick Verification Summary */}
              <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-2.5">
                <h3 className="font-serif-editorial text-[16px] font-bold text-[#1F1C19]">
                  Thông tin hồ sơ sinh viên
                </h3>
                <div className="divide-y divide-[#EFE9DF] text-xs">
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-[#5A534B]">Mã số sinh viên</span>
                    <span className="font-bold text-[#1F1C19] tabular-nums">
                      {volunteer.studentId}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-[#5A534B]">Chuyên ngành</span>
                    <span className="font-bold text-[#1F1C19] text-right">
                      {volunteer.major}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-[#5A534B]">Tham gia An Niên từ</span>
                    <span className="font-bold text-[#1F1C19] tabular-nums">
                      {volunteer.joinedDate}
                    </span>
                  </div>
                  <div className="py-2 flex justify-between gap-2">
                    <span className="text-[#5A534B]">Mã chứng nhận CTXH</span>
                    <span className="font-bold text-[#1F1C19] tabular-nums">
                      {volunteer.certificateCode}
                    </span>
                  </div>
                </div>
              </section>
            </div>

            {/* RIGHT COLUMN (Desktop 7 cols): Closed-Loop Family Reviews, Fair-Rating Shield & Two-Way Recheck */}
            <div className={isDesktopLayout ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
              {(() => {
                const ratedReports = reports.filter((r) => typeof r.familyRating === 'number');
                const countedForAvg = ratedReports.filter(
                  (r) =>
                    r.ratingShieldStatus !== 'under_review' &&
                    r.ratingShieldStatus !== 'restored'
                );
                const underReviewCount = ratedReports.filter(
                  (r) => r.ratingShieldStatus === 'under_review'
                ).length;
                const restoredCount = ratedReports.filter(
                  (r) => r.ratingShieldStatus === 'restored'
                ).length;
                const shieldedAvg =
                  countedForAvg.length > 0
                    ? (
                        countedForAvg.reduce((sum, r) => sum + (r.familyRating || 5), 0) /
                        countedForAvg.length
                      ).toFixed(1)
                    : '4.9';

                return (
                  <section
                    ref={reviewsSectionRef}
                    className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-4 space-y-3 scroll-mt-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-serif-editorial text-[17px] font-bold text-[#1F1C19]">
                          Đánh giá &amp; Bảo vệ uy tín CTV
                        </h3>
                        <p className="text-[11.5px] text-[#5A534B] mt-0.5 tabular-nums">
                          <strong className="text-[#3D6B59]">
                            {shieldedAvg}★ uy tín được bảo vệ
                          </strong>
                          {underReviewCount > 0
                            ? ` · ${underReviewCount} đang chờ Admin xác minh`
                            : ''}
                          {restoredCount > 0 ? ` · Đã gỡ ${restoredCount} đánh giá sai` : ''}
                        </p>
                      </div>
                      {preferredCompanionId === volunteer.id && (
                        <span className="text-[11px] font-bold text-[#8C6830] flex items-center gap-1 shrink-0 whitespace-nowrap">
                          <Heart className="w-3.5 h-3.5 fill-[#A6834B] text-[#A6834B]" />
                          Ưu tiên đặt lại
                        </span>
                      )}
                    </div>

                    {ratedReports.length === 0 ? (
                      <p className="text-xs text-[#5A534B] leading-relaxed">
                        Khi Anh Bửu đánh giá và gửi lời cảm ơn trên báo cáo cuối buổi, nhận xét uy
                        tín của bạn sẽ hiển thị ngay tại đây.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {ratedReports.map((rev) => {
                          const dispute = ratingDisputes.find((d) => d.reportId === rev.id);
                          const linkedShift = shifts.find((s) => s.id === rev.shiftId);
                          const isLowStar = (rev.familyRating ?? 5) <= 3;
                          const isWaitingAdminVerify =
                            rev.ratingShieldStatus === 'under_review' ||
                            dispute?.status === 'submitted' ||
                            dispute?.status === 'rechecking';
                          const isRestored = rev.ratingShieldStatus === 'restored';
                          const isAdjusted = rev.ratingShieldStatus === 'adjusted';
                          const isUpheld = rev.ratingShieldStatus === 'upheld';
                          const isFormOpen = disputeReportId === rev.id;
                          const needsCtvRecheck =
                            dispute?.status === 'rechecking' &&
                            dispute.ctvRecheckStatus === 'pending';

                          return (
                            <div
                              key={rev.id}
                              className={`rounded-xl p-3.5 space-y-2.5 border ${
                                isWaitingAdminVerify
                                  ? 'bg-[#F7F1E5] border-[#E2CFA8]'
                                  : isRestored
                                    ? 'bg-[#EEF4F1] border-[#C9DDD3]'
                                    : 'bg-[#FAF6EE] border-[#E5DDD0]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-[#1F1C19] block truncate">
                                    Gia đình {rev.elderName}
                                  </span>
                                  <span className="text-[11px] text-[#5A534B] block">
                                    {rev.submittedAt}
                                  </span>
                                </div>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  {[1, 2, 3, 4, 5].map((s) => (
                                    <Star
                                      key={s}
                                      className={`w-3.5 h-3.5 ${
                                        isRestored
                                          ? 'text-[#C6BEB2]'
                                          : s <= (rev.familyRating || 5)
                                            ? 'fill-[#B85A32] text-[#B85A32]'
                                            : 'text-[#D6CEC2]'
                                      }`}
                                    />
                                  ))}
                                  <span
                                    className={`text-xs font-bold ml-1 tabular-nums ${
                                      isRestored
                                        ? 'line-through text-[#8A7F73]'
                                        : isLowStar
                                          ? 'text-[#B85A32]'
                                          : 'text-[#1F1C19]'
                                    }`}
                                  >
                                    {rev.familyRating}.0
                                  </span>
                                </div>
                              </div>

                              {rev.familyRatingReason && (
                                <p className="text-[11px] font-bold text-[#9D4925]">
                                  Lý do gia đình chọn: {rev.familyRatingReason}
                                </p>
                              )}

                              {rev.familyThankYou && (
                                <p className="text-xs text-[#3F3933] leading-relaxed">
                                  “{rev.familyThankYou}”
                                </p>
                              )}

                              {rev.preferredRebook && (
                                <p className="text-[11px] font-semibold text-[#3D6B59]">
                                  Gia đình đã chọn ưu tiên đặt lại bạn cho tháng sau
                                </p>
                              )}

                              {/* Prominent "Đang chờ Admin xác minh" Status & 3-Step Protection Progress */}
                              {isWaitingAdminVerify && (
                                <div className="rounded-xl bg-[#FFFDFA] border border-[#E2CFA8] p-3 space-y-2.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2 min-w-0">
                                      <Clock className="w-4 h-4 text-[#A6834B] shrink-0 mt-0.5" />
                                      <div className="min-w-0">
                                        <p className="text-xs font-bold text-[#8C6830]">
                                          Đang chờ Admin xác minh
                                        </p>
                                        <p className="text-[11px] text-[#5A534B] mt-0.5 leading-snug">
                                          Quy trình bảo vệ uy tín đang diễn ra · Điểm sao này tạm thời
                                          chưa bị tính trừ vào uy tín của bạn.
                                        </p>
                                      </div>
                                    </div>
                                  </div>

                                  {/* 3-Step Reputation Protection Tracker */}
                                  <div className="grid grid-cols-3 gap-1.5 pt-2 border-t border-[#EFE9DF] text-[10px] tabular-nums">
                                    <div className="space-y-0.5">
                                      <p className="font-bold text-[#3D6B59] flex items-center gap-1">
                                        <CheckCircle2 className="w-3 h-3 shrink-0" />
                                        <span>1. Đã gửi</span>
                                      </p>
                                      <p className="text-[#5A534B] leading-tight">
                                        Hồ sơ &amp; bằng chứng
                                      </p>
                                    </div>
                                    <div className="space-y-0.5">
                                      <p className="font-bold text-[#A6834B] flex items-center gap-1">
                                        <Clock className="w-3 h-3 shrink-0" />
                                        <span>2. Xác minh</span>
                                      </p>
                                      <p className="text-[#5A534B] leading-tight">
                                        {dispute?.status === 'rechecking'
                                          ? 'Đối chiếu 2 chiều'
                                          : 'Chờ Admin rà soát'}
                                      </p>
                                    </div>
                                    <div className="space-y-0.5">
                                      <p className="font-bold text-[#9A9185] flex items-center gap-1">
                                        <ShieldCheck className="w-3 h-3 shrink-0" />
                                        <span>3. Kết quả</span>
                                      </p>
                                      <p className="text-[#9A9185] leading-tight">
                                        Khôi phục uy tín
                                      </p>
                                    </div>
                                  </div>

                                  {/* Submitted Evidence Summary */}
                                  {dispute && (
                                    <div className="pt-2 border-t border-[#EFE9DF] space-y-1.5 text-[11px] text-[#4A433C]">
                                      <p className="leading-relaxed">
                                        <strong className="text-[#1F1C19]">Giải trình đã gửi:</strong>{' '}
                                        “{dispute.ctvExplanation}”
                                      </p>
                                      {dispute.evidence.additionalEvidenceTypes &&
                                        dispute.evidence.additionalEvidenceTypes.length > 0 && (
                                          <p className="text-[#5A534B]">
                                            <strong className="text-[#1F1C19]">
                                              Bằng chứng bổ sung:
                                            </strong>{' '}
                                            {dispute.evidence.additionalEvidenceTypes.join(' · ')}
                                          </p>
                                        )}
                                      {dispute.evidence.additionalEvidenceNote && (
                                        <p className="text-[#5A534B]">
                                          <strong className="text-[#1F1C19]">Chi tiết mốc giờ:</strong>{' '}
                                          {dispute.evidence.additionalEvidenceNote}
                                        </p>
                                      )}
                                      {dispute.evidence.evidencePhotoUrl && (
                                        <div className="flex items-center gap-2.5 pt-1">
                                          <img
                                            src={dispute.evidence.evidencePhotoUrl}
                                            alt={
                                              dispute.evidence.evidencePhotoCaption ||
                                              'Ảnh bằng chứng CTV gửi kèm'
                                            }
                                            referrerPolicy="no-referrer"
                                            className="w-14 h-14 rounded-lg object-cover border border-[#E5DDD0] shrink-0"
                                          />
                                          <p className="text-[11px] text-[#5A534B] min-w-0 truncate">
                                            Đã đính kèm ảnh bằng chứng
                                            {dispute.evidence.evidencePhotoCaption
                                              ? ` · ${dispute.evidence.evidencePhotoCaption}`
                                              : ''}
                                          </p>
                                        </div>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}

                              {isRestored && (
                                <p className="text-[11px] font-bold text-[#284E3F] flex items-center gap-1.5">
                                  <ShieldCheck className="w-3.5 h-3.5 text-[#3D6B59] shrink-0" />
                                  <span>
                                    Admin đã gỡ đánh giá sai · Uy tín &amp; điểm thưởng của bạn được bảo toàn
                                  </span>
                                </p>
                              )}
                              {isAdjusted && (
                                <p className="text-[11px] font-bold text-[#3D6B59] tabular-nums">
                                  Đã điều chỉnh điểm sau xác minh 2 chiều
                                  {rev.originalFamilyRating
                                    ? ` (${rev.originalFamilyRating}★ → ${rev.familyRating}★)`
                                    : ''}
                                </p>
                              )}
                              {isUpheld && (
                                <p className="text-[11px] font-semibold text-[#5A534B]">
                                  Admin đã hoàn tất xem xét kèm góp ý riêng để cải thiện ca sau
                                </p>
                              )}

                              {/* CTV action: "Xem xét lại đánh giá" for <= 3 stars */}
                              {isLowStar && !dispute && !isFormOpen && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDisputeReportId(rev.id);
                                    setDisputeExplanation('');
                                    setDisputeEvidenceTypes([]);
                                    setDisputeEvidenceNote('');
                                    setDisputeEvidencePhoto(null);
                                    setDisputeEvidenceError(null);
                                  }}
                                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#FFFDFA] hover:bg-[#F8ECE5] border border-[#E6C5B3] text-[#B85A32] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                                >
                                  <Scale className="w-4 h-4 shrink-0" />
                                  <span>Xem xét lại đánh giá</span>
                                </button>
                              )}

                              {/* Inline Dispute Form with Auto-Attached GPS + Additional CTV Evidence */}
                              {isFormOpen && !dispute && (
                                <div className="rounded-xl bg-[#FFFDFA] border border-[#E5DDD0] p-3.5 space-y-3">
                                  <div className="space-y-1">
                                    <p className="text-xs font-bold text-[#1F1C19]">
                                      Yêu cầu xem xét lại đánh giá &amp; Cung cấp bằng chứng
                                    </p>
                                    <p className="text-[11px] text-[#5A534B] leading-relaxed">
                                      An Niên tự động đính kèm lịch sử GPS ca. Bạn hãy bổ sung thêm
                                      bằng chứng và giải trình để Admin xác minh công bằng và tạm bảo
                                      vệ điểm uy tín ngay.
                                    </p>
                                  </div>

                                  {/* Auto-attached objective shift proof */}
                                  <div className="rounded-lg bg-[#FAF6EE] border border-[#EFE9DF] p-2.5 text-[11px] text-[#4A433C] space-y-1 tabular-nums">
                                    <p className="font-bold text-[#3D6B59]">
                                      Bằng chứng hệ thống tự động đính kèm:
                                    </p>
                                    <p>
                                      GPS Check-in:{' '}
                                      <strong className="text-[#1F1C19]">
                                        {linkedShift && typeof linkedShift.checkinDistanceM === 'number'
                                          ? `Đã định vị hợp lệ (${linkedShift.checkinDistanceM}m${
                                              linkedShift.checkedInAt
                                                ? ` lúc ${linkedShift.checkedInAt}`
                                                : ''
                                            })`
                                          : 'Đã định vị hợp lệ trong bán kính an toàn'}
                                      </strong>
                                    </p>
                                    <p>
                                      Khung giờ ca:{' '}
                                      <strong className="text-[#1F1C19]">
                                        {linkedShift
                                          ? `${linkedShift.dateLabel} · ${linkedShift.timeRange} (${linkedShift.durationHours}h)`
                                          : rev.submittedAt}
                                      </strong>
                                    </p>
                                    <p>
                                      Hoạt động đã báo cáo: {rev.completedActivities.join(' · ')}
                                    </p>
                                  </div>

                                  {/* Step 1: Select additional evidence types */}
                                  <div className="space-y-1.5">
                                    <p className="text-[11px] font-bold text-[#1F1C19]">
                                      Loại bằng chứng bổ sung bạn cung cấp:
                                    </p>
                                    <div className="flex flex-wrap gap-1.5">
                                      {DISPUTE_EVIDENCE_TYPE_OPTIONS.map((opt) => {
                                        const selected = disputeEvidenceTypes.includes(opt);
                                        return (
                                          <button
                                            key={opt}
                                            type="button"
                                            onClick={() =>
                                              setDisputeEvidenceTypes((prev) =>
                                                prev.includes(opt)
                                                  ? prev.filter((item) => item !== opt)
                                                  : [...prev, opt]
                                              )
                                            }
                                            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors text-left ${
                                              selected
                                                ? 'bg-[#1F1C19] border-[#1F1C19] text-[#FFFDFA]'
                                                : 'bg-[#FAF6EE] border-[#DDD4C6] text-[#4A433C] hover:border-[#B85A32]'
                                            }`}
                                          >
                                            {selected ? `✓ ${opt}` : opt}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* Step 2: Upload photo proof from device */}
                                  <div className="space-y-1.5">
                                    <p className="text-[11px] font-bold text-[#1F1C19]">
                                      Ảnh bằng chứng đính kèm (ảnh hoạt động, thời tiết, tin nhắn):
                                    </p>
                                    <input
                                      ref={evidenceFileInputRef}
                                      type="file"
                                      accept="image/*"
                                      onChange={handleSelectEvidencePhoto}
                                      className="hidden"
                                    />
                                    {disputeEvidencePhoto ? (
                                      <div className="rounded-xl bg-[#FAF6EE] border border-[#E5DDD0] p-2.5 flex items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2.5 min-w-0">
                                          <img
                                            src={disputeEvidencePhoto.dataUrl}
                                            alt={disputeEvidencePhoto.caption}
                                            referrerPolicy="no-referrer"
                                            className="w-12 h-12 rounded-lg object-cover border border-[#DDD4C6] shrink-0"
                                          />
                                          <div className="min-w-0">
                                            <p className="text-xs font-bold text-[#1F1C19] truncate">
                                              {disputeEvidencePhoto.caption}
                                            </p>
                                            <p className="text-[11px] text-[#3D6B59] font-semibold">
                                              Sẵn sàng gửi tới Admin
                                            </p>
                                          </div>
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => setDisputeEvidencePhoto(null)}
                                          aria-label="Xóa ảnh bằng chứng"
                                          className="min-w-[36px] min-h-[36px] rounded-lg bg-[#FFFDFA] border border-[#DDD4C6] text-[#5A534B] flex items-center justify-center shrink-0"
                                        >
                                          <X className="w-4 h-4" />
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => evidenceFileInputRef.current?.click()}
                                        className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF6EE] hover:bg-[#EFE9DF] border border-dashed border-[#CDBEA9] text-xs font-bold text-[#5A534B] flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                                      >
                                        <ImagePlus className="w-4 h-4 text-[#B85A32] shrink-0" />
                                        <span>Tải ảnh bằng chứng từ thiết bị</span>
                                      </button>
                                    )}
                                    {disputeEvidenceError && (
                                      <p className="text-[11px] font-semibold text-[#B92B27]">
                                        {disputeEvidenceError}
                                      </p>
                                    )}
                                  </div>

                                  {/* Step 3: Optional timestamp / context reference note */}
                                  <input
                                    type="text"
                                    value={disputeEvidenceNote}
                                    onChange={(e) => setDisputeEvidenceNote(e.target.value)}
                                    placeholder="Mốc thời gian / dẫn chứng thêm (VD: 15:25 trời mưa to, có nhắn Zalo báo Anh Bửu...)"
                                    className="w-full min-h-[40px] rounded-xl bg-[#FAF6EE] border border-[#DDD4C6] focus:border-[#B85A32] focus:outline-none px-3 text-xs text-[#1F1C19]"
                                  />

                                  {/* Step 4: Detailed explanation */}
                                  <div className="space-y-1">
                                    <label className="text-[11px] font-bold text-[#1F1C19] block">
                                      Giải trình thực tế trong ca (bắt buộc)
                                    </label>
                                    <textarea
                                      rows={3}
                                      value={disputeExplanation}
                                      onChange={(e) => setDisputeExplanation(e.target.value)}
                                      placeholder="Trình bày ngắn gọn tình huống thực tế (VD: Trời mưa giông nên cháu giữ Ông an toàn trong nhà và chơi cờ cùng Ông đủ 2 tiếng...)"
                                      className="w-full rounded-xl bg-[#FAF6EE] border border-[#DDD4C6] focus:border-[#B85A32] focus:outline-none px-3 py-2 text-xs text-[#1F1C19] resize-none"
                                    />
                                  </div>

                                  <div className="grid grid-cols-2 gap-2">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDisputeReportId(null);
                                        setDisputeExplanation('');
                                        setDisputeEvidenceTypes([]);
                                        setDisputeEvidenceNote('');
                                        setDisputeEvidencePhoto(null);
                                        setDisputeEvidenceError(null);
                                      }}
                                      className="min-h-[44px] rounded-xl bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#5A534B] text-xs font-bold whitespace-nowrap transition-colors"
                                    >
                                      Để sau
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        submittingDispute || disputeExplanation.trim().length < 8
                                      }
                                      onClick={async () => {
                                        setSubmittingDispute(true);
                                        try {
                                          const res = await submitRatingDispute({
                                            reportId: rev.id,
                                            ctvExplanation: disputeExplanation.trim(),
                                            additionalEvidenceTypes: disputeEvidenceTypes,
                                            additionalEvidenceNote:
                                              disputeEvidenceNote.trim() || undefined,
                                            evidencePhotoUrl: disputeEvidencePhoto?.dataUrl,
                                            evidencePhotoCaption: disputeEvidencePhoto?.caption,
                                          });
                                          if (res.ok) {
                                            setDisputeReportId(null);
                                            setDisputeExplanation('');
                                            setDisputeEvidenceTypes([]);
                                            setDisputeEvidenceNote('');
                                            setDisputeEvidencePhoto(null);
                                            setDisputeEvidenceError(null);
                                          } else if (res.error) {
                                            setDisputeEvidenceError(res.error);
                                          }
                                        } finally {
                                          setSubmittingDispute(false);
                                        }
                                      }}
                                      className="min-h-[44px] rounded-xl bg-[#1F1C19] hover:bg-[#332E29] disabled:opacity-50 text-[#FFFDFA] text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                                    >
                                      {submittingDispute ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <>
                                          <Paperclip className="w-3.5 h-3.5 shrink-0" />
                                          <span>Gửi xem xét lại</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              )}

                              {/* Inline Two-Way Admin Recheck Form for CTV */}
                              {needsCtvRecheck && dispute && (
                                <div className="rounded-xl bg-[#FFFDFA] border border-[#E2CFA8] p-3 space-y-2.5">
                                  <div className="space-y-1">
                                    <p className="text-xs font-bold text-[#8C6830]">
                                      Admin mời bạn xác nhận lại lần cuối
                                    </p>
                                    {dispute.adminNote && (
                                      <p className="text-[11px] text-[#5A534B] leading-relaxed">
                                        Lời nhắn từ Admin: “{dispute.adminNote}”
                                      </p>
                                    )}
                                    <p className="text-[11px] text-[#5A534B] leading-relaxed">
                                      Vui lòng xác nhận lại diễn biến thực tế trong ca (Admin cũng
                                      đang kiểm tra lại 1 lần nữa với Gia đình để chốt công bằng).
                                    </p>
                                  </div>
                                  <textarea
                                    rows={2}
                                    value={ctvRecheckNotes[dispute.id] ?? ''}
                                    onChange={(e) =>
                                      setCtvRecheckNotes((prev) => ({
                                        ...prev,
                                        [dispute.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="VD: Cháu xác nhận trung thực đã ở cạnh Ông đủ giờ, có báo Ông nghỉ trong nhà do mưa to..."
                                    className="w-full rounded-xl bg-[#FAF6EE] border border-[#DDD4C6] focus:border-[#A6834B] focus:outline-none px-3 py-2 text-xs text-[#1F1C19] resize-none"
                                  />
                                  <button
                                    type="button"
                                    disabled={
                                      submittingCtvRecheckId === dispute.id ||
                                      (ctvRecheckNotes[dispute.id] ?? '').trim().length < 6
                                    }
                                    onClick={async () => {
                                      setSubmittingCtvRecheckId(dispute.id);
                                      try {
                                        await submitCtvRecheck({
                                          disputeId: dispute.id,
                                          note: (ctvRecheckNotes[dispute.id] ?? '').trim(),
                                        });
                                      } finally {
                                        setSubmittingCtvRecheckId(null);
                                      }
                                    }}
                                    className="w-full min-h-[42px] rounded-xl bg-[#A6834B] hover:bg-[#8C6830] disabled:opacity-50 text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                                  >
                                    {submittingCtvRecheckId === dispute.id ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <span>Gửi xác nhận trung thực tới Admin</span>
                                    )}
                                  </button>
                                </div>
                              )}

                              {/* CTV already submitted two-way recheck */}
                              {dispute &&
                                dispute.status === 'rechecking' &&
                                dispute.ctvRecheckStatus === 'confirmed' && (
                                  <p className="text-[11px] font-semibold text-[#3D6B59]">
                                    Bạn đã gửi xác nhận lại lần cuối · Đang chờ Admin &amp; Gia đình hoàn
                                    tất đối chiếu.
                                  </p>
                                )}

                              {/* Resolved Admin decision note */}
                              {dispute &&
                                dispute.adminNote &&
                                (dispute.status === 'restored' ||
                                  dispute.status === 'adjusted' ||
                                  dispute.status === 'upheld') && (
                                  <div className="rounded-lg bg-[#FFFDFA] border border-[#E5DDD0] px-2.5 py-2 text-[11px] text-[#4A433C]">
                                    <strong className="text-[#1F1C19]">Kết luận Admin:</strong>{' '}
                                    {dispute.adminNote}
                                  </div>
                                )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                );
              })()}
            </div>
          </div>
        )}

        {tab === 'chat' && <DirectChatHub currentRole="volunteer" />}
        </AnimatedTabPanel>
        </div>
      </div>

      {/* Discreet Safety Alarm Bottom Sheet */}
      <AnimatedBottomSheet
        open={showSafetyPanel}
        onClose={() => setShowSafetyPanel(false)}
        ariaLabel="Hỗ trợ an toàn kín đáo"
        zIndexClass="z-40"
        backdropClass="bg-black/50 backdrop-blur-xs"
        sheetClassName="w-full bg-[#FFFDFA] rounded-t-3xl p-5 space-y-4 shadow-2xl border-t border-[#E5DDD0]"
      >
        <div className="w-10 h-1.5 bg-[#DDD4C6] rounded-full mx-auto" />
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-serif-editorial text-lg font-bold text-[#1F1C19]">
              Hỗ trợ an toàn kín đáo (Im lặng)
            </h3>
            <p className="text-xs text-[#5A534B] mt-0.5">
              Không phát âm thanh báo động trên máy để đảm bảo an toàn cho bạn.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowSafetyPanel(false)}
            className="min-w-[36px] min-h-[36px] rounded-xl bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#1F1C19] flex items-center justify-center transition-colors"
            aria-label="Đóng bảng an toàn"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={() => {
              triggerSOS('volunteer', true);
              setShowSafetyPanel(false);
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#B92B27] hover:bg-[#9B221F] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <ShieldAlert className="w-4 h-4" />
            <span>Gửi GPS &amp; Cảnh báo im lặng tới Tổng đài</span>
          </button>

          <button
            type="button"
            onClick={() => {
              showToast('Tổng đài An Niên sẽ gọi giả lập trong 10 giây để bạn rời ca an toàn', 'default');
              setShowSafetyPanel(false);
            }}
            className="w-full min-h-[46px] rounded-xl bg-[#FAF6EE] hover:bg-[#EFE9DF] border border-[#DDD4C6] text-[#1F1C19] text-xs font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <PhoneCall className="w-4 h-4 text-[#3D6B59]" />
            <span>Yêu cầu cuộc gọi hỗ trợ rời ca khéo léo</span>
          </button>

          {emergency.active && emergency.triggeredBy === 'volunteer' && (
            <button
              type="button"
              onClick={() => {
                cancelSOS();
                setShowSafetyPanel(false);
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#EEF4F1] border border-[#C9DDD3] text-[#284E3F] text-xs font-bold transition-colors"
            >
              Xác nhận tôi đã an toàn &amp; Tắt cảnh báo
            </button>
          )}
        </div>
      </AnimatedBottomSheet>

      {/* Bottom Tab Bar (5 concise tabs — Mobile / Phone frame only) */}
      {!isDesktopLayout && (
      <nav
        aria-label="Điều hướng Cộng tác viên"
        className="absolute inset-x-0 bottom-0 bg-[#FFFDFA]/95 backdrop-blur-md border-t border-[#E5DDD0] grid grid-cols-5 h-16 px-0.5"
      >
        <button
          type="button"
          onClick={() => setTab('shifts')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'shifts' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'shifts' && (
            <motion.span
              layoutId="volunteer-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-7 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <Briefcase className="w-5 h-5 stroke-[1.75]" />
          <span className="text-[10.5px] font-bold whitespace-nowrap">Lịch ca</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('active')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'active' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'active' && (
            <motion.span
              layoutId="volunteer-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-7 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <div className="relative">
            <ClipboardCheck className="w-5 h-5 stroke-[1.75]" />
            {liveCheckedInShift && (
              <span className="absolute -top-1 -right-2.5 px-1 rounded bg-[#3D6B59] text-white text-[8px] font-bold leading-tight">
                Live
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-bold whitespace-nowrap">Đang làm</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('wallet')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'wallet' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'wallet' && (
            <motion.span
              layoutId="volunteer-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-7 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <Wallet className="w-5 h-5 stroke-[1.75]" />
          <span className="text-[10.5px] font-bold whitespace-nowrap">Ví</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('chat')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'chat' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'chat' && (
            <motion.span
              layoutId="volunteer-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-7 h-0.5 rounded-full bg-[#B85A32]"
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
          <span className="text-[10.5px] font-bold whitespace-nowrap">Trò chuyện</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'profile' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'profile' && (
            <motion.span
              layoutId="volunteer-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-7 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <div className="relative">
            <User className="w-5 h-5 stroke-[1.75]" />
            {profileReviewAlertCount > 0 && (
              <span className="absolute -top-1 -right-2.5 min-w-[16px] px-1 rounded bg-[#B85A32] text-white text-[9px] font-bold leading-tight text-center tabular-nums">
                {profileReviewAlertCount}
              </span>
            )}
          </div>
          <span className="text-[10.5px] font-bold whitespace-nowrap">Hồ sơ</span>
        </button>
      </nav>
      )}
      </div>

      {/* Smooth Push Overlay: Community Activity Certificate Preview */}
      <AnimatedPageOverlay
        open={showCertificate}
        overlayKey="volunteer-certificate"
        variant="push"
        zIndexClass="z-40"
      >
        <div className="flex flex-col h-full bg-[#F6F2EA] text-[#1F1C19]">
          <div className="px-4 py-3 bg-[#FFFDFA] border-b border-[#E5DDD0] flex items-center justify-between shrink-0">
            <h2 className="font-serif-editorial text-lg font-bold text-[#1F1C19]">
              Giấy chứng nhận cộng đồng
            </h2>
            <button
              type="button"
              onClick={() => setShowCertificate(false)}
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#EFE9DF] hover:bg-[#E5DDD0] flex items-center justify-center transition-colors"
              aria-label="Đóng chứng nhận"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto no-scrollbar p-4 sm:p-6">
            <div className="max-w-[540px] mx-auto w-full flex flex-col justify-between gap-4">
              {/* Official Certificate Document */}
              <div className="bg-[#FFFDFA] rounded-2xl border-2 border-[#C8A772] p-5 shadow-[0_14px_34px_-14px_rgba(140,109,63,0.28)] relative overflow-hidden">
                <div className="border border-[#E2CFA8] rounded-xl p-5 text-center space-y-3 bg-gradient-to-b from-[#FFFDFA] to-[#FAF6EE]">
                  <div className="space-y-0.5">
                    <p className="text-[11px] font-bold tracking-wider text-[#8C6830]">
                      NỀN TẢNG CHĂM SÓC TINH THẦN AN NIÊN
                    </p>
                    <p className="text-[10.5px] text-[#5A534B]">
                      Mạng lưới Sinh viên Đồng hành cùng Người cao tuổi Việt Nam
                    </p>
                  </div>

                  <div className="py-1 flex flex-col items-center">
                    <BrandLogoMark
                      size="md"
                      surface="light"
                      alt="Logo An Niên"
                      className="w-14 h-14 p-2 rounded-2xl"
                    />
                    <h3 className="font-editorial text-xl font-bold text-[#1F1C19] mt-1.5 tracking-tight">
                      GIẤY CHỨNG NHẬN
                    </h3>
                    <p className="text-xs font-semibold text-[#5A534B]">
                      HOẠT ĐỘNG CÔNG TÁC XÃ HỘI &amp; CỘNG ĐỒNG
                    </p>
                  </div>

                  <div className="space-y-1 py-2.5 border-y border-[#E5DDD0]">
                    <p className="text-xs text-[#5A534B]">Trân trọng chứng nhận sinh viên</p>
                    <p className="font-editorial text-2xl font-bold text-[#1F1C19]">
                      {volunteer.name}
                    </p>
                    <p className="text-xs font-semibold text-[#5A534B]">
                      {volunteer.university} · MSSV: {volunteer.studentId}
                    </p>
                  </div>

                  <div className="space-y-1">
                    <p className="text-xs text-[#5A534B]">
                      Đã tham gia tích cực chương trình Bạn đồng hành tuổi vàng với tổng thời lượng:
                    </p>
                    <p className="text-3xl font-extrabold text-[#3D6B59] tabular-nums">
                      {volunteer.totalHours} giờ
                    </p>
                    <p className="text-xs font-bold text-[#B85A32]">
                      Danh hiệu: {volunteer.rankTitle}
                    </p>
                  </div>

                  <div className="pt-3 flex items-end justify-between text-left text-[10.5px] text-[#5A534B] border-t border-[#EFE9DF]">
                    <div>
                      <p>Mã xác thực:</p>
                      <p className="font-bold text-[#1F1C19] tabular-nums">
                        {volunteer.certificateCode}
                      </p>
                      <p className="mt-0.5">TP.HCM, ngày 20/11/2026</p>
                    </div>
                    <div className="text-right">
                      <div className="inline-flex items-center gap-1 text-[#3D6B59] font-bold mb-1">
                        <ShieldCheck className="w-4 h-4" />
                        <span>Đã ký số xác thực</span>
                      </div>
                      <p className="font-bold text-[#1F1C19]">Ban Điều hành An Niên</p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    showToast('Đã lưu bản PDF chứng nhận để nộp điểm rèn luyện', 'safe')
                  }
                  className="w-full min-h-[48px] rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                >
                  <FileCheck2 className="w-4 h-4" />
                  <span>Tải PDF xác nhận điểm rèn luyện</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowCertificate(false)}
                  className="w-full min-h-[44px] rounded-xl bg-[#EFE9DF] hover:bg-[#E5DDD0] text-[#1F1C19] text-sm font-bold transition-colors"
                >
                  Quay lại Hồ sơ
                </button>
              </div>
            </div>
          </div>
        </div>
      </AnimatedPageOverlay>

      {/* Smooth Push Overlay: Visual CTV Tier Progression Screen */}
      <VolunteerTierProgressScreen
        open={showTierProgressScreen}
        onClose={() => setShowTierProgressScreen(false)}
        evaluation={volunteerTier}
        volunteerName={volunteer.name}
        weeklyCommunityHoursDone={weeklyQuota.ctvCommunityHoursDone}
        weeklyCommunityHoursTarget={weeklyQuota.ctvCommunityHoursTarget}
        underReviewCount={
          reports.filter((r) => r.ratingShieldStatus === 'under_review').length
        }
        restoredCount={
          reports.filter((r) => r.ratingShieldStatus === 'restored').length
        }
        onJumpToReviews={handleJumpToFairRatingReviews}
      />
    </div>
  );
};
