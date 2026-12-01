import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  BatteryCharging,
  CalendarPlus,
  Camera,
  Check,
  CheckCheck,
  CheckCircle2,
  Clock,
  Contact,
  Gift,
  Heart,
  HeartHandshake,
  Home,
  Loader2,
  MapPin,
  MessageCircle,
  MessageSquareHeart,
  Mic,
  Moon,
  Pill,
  Play,
  QrCode,
  RefreshCw,
  Scale,
  Send,
  Settings,
  ShieldCheck,
  Smartphone,
  Smile,
  Square,
  Star,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Volume2,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { useAuth } from '../../context/AuthContext';
import {
  ALLOWED_SESSION_DURATIONS,
  ASSETS,
  BOOKING_ACTIVITIES,
  buildMonthlyPackages,
  calculateSessionPricing,
  getTimeRangesForDuration,
  LOW_RATING_REASONS,
  MONTHLY_PACKAGES,
  PRICING_CONFIG,
} from '../../data/initialData';
import { evaluateCtvTier } from '../../lib/ctvTiers';
import { fetchGoogleContacts } from '../../lib/googleContacts';
import { matchGoogleContactsFs } from '../../lib/directChatRepo';
import {
  blobToLiveLocketAudioDataUrl,
  compressLocketPhotoFile,
} from '../../lib/liveLocketRepo';
import {
  LocketRecipientTarget,
  LocketVoiceReply,
  MatchedGoogleContact,
  PaymentMode,
  ReminderCategory,
  SessionDurationHours,
} from '../../types/annhien';
import { resolveLocketPostPhoto } from '../../assets/realPhotos';
import { SafeImage } from '../SafeImage';
import {
  AnimatedTabPanel,
  MotionWaveBars,
  SPRING_SNAPPY,
} from '../shared/AnNienMotion';
import {
  DashboardSkeleton,
  ScheduleSkeleton,
  SkeletonContentSwap,
} from '../shared/AnNienSkeleton';
import { SafetyPolicyAgreement } from '../shared/SafetyPolicyAgreement';
import { PaymentReceiptSheet, QrPaymentSheet } from './QrPaymentSheet';
import { FamilyBookingTrackerTab } from './FamilyBookingTrackerTab';
import { FamilyPeerSafetyCard } from './FamilyPeerSafetyCard';
import { FamilyPillboxCard } from './FamilyPillboxCard';
import { SleepWidgetCard } from './SleepWidgetCard';
import { DirectChatHub } from '../shared/DirectChatHub';

type FamilyTab = 'dashboard' | 'locket' | 'booking' | 'chat';
type BookingSubTab = 'new' | 'track';

const FAMILY_TAB_ORDER: readonly FamilyTab[] = ['dashboard', 'locket', 'booking', 'chat'];
const BOOKING_SUBTAB_ORDER: readonly BookingSubTab[] = ['new', 'track'];

const QUICK_CAPTIONS = [
  'Bố ơi hôm nay trời nắng đẹp, bố nhớ uống thuốc huyết áp đúng giờ nha!',
  'Cháu Ân vừa được 10 điểm tập đọc nè ông nội ơi, cuối tuần Ân sang khoe ông!',
  'Con mới mua trà sen bố thích, chiều mai con mang qua cho bố nhé!',
];

const THANK_YOU_PRESETS = [
  'Cảm ơn Minh Anh rất tận tâm với Ông Sơn!',
  'Ông khen cháu lễ phép, nói chuyện vui lắm!',
  'Gia đình rất yên tâm, mong cháu đồng hành lâu dài.',
];

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      resolve(typeof reader.result === 'string' ? reader.result : '');
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function formatSecClock(sec: number): string {
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const FamilyView: React.FC = () => {
  const {
    appMode,
    isDesktopLayout,
    locketPosts,
    reminders,
    medicationSlots,
    addMedicationPill,
    updateMedicationPill,
    removeMedicationPill,
    updateMedicationSlotTime,
    companions,
    shifts,
    reports,
    ratingDisputes,
    payments,
    weeklyQuota,
    emergency,
    preferredCompanionId,
    elderBattery,
    elderLocationText,
    sleepTracker,
    weeklySummary,
    weeklySummaryLoading,
    weeklySummaryError,
    generateWeeklySummary,
    favoriteLocketPosts,
    addLocketPost,
    toggleLocketFavorite,
    addReminder,
    reviewShiftReport,
    submitFamilyRecheck,
    bookCompanion,
    cancelSOS,
    setAccountSheetOpen,
    setConnectionsSheetOpen,
    friends,
    incomingRequests,
    isSyncingData,
    syncingScope,
    refreshAppData,
    showToast,
    userProfile,
    unreadDirectChatCount,
  } = useAnNhien();
  const { user, contactsAccessToken, connectGoogleContacts, clearContactsAccessToken } = useAuth();

  const activeFamilyName =
    (userProfile.isSignedIn || userProfile.isCustomName) && userProfile.displayName
      ? userProfile.displayName
      : 'Anh Bửu';
  const activeFamilyAvatar = userProfile.photoUrl || (appMode === 'demo' ? ASSETS.avatarBuu : '');
  const linkedElder = useMemo(
    () =>
      appMode === 'real'
        ? (friends.find((f) => f.role === 'senior') ?? friends[0] ?? null)
        : null,
    [appMode, friends]
  );
  const hasLinkedElder = appMode === 'demo' || Boolean(linkedElder);
  const elderHeaderTitle =
    appMode === 'demo'
      ? 'Ông Mai Thái Sơn (74 tuổi)'
      : linkedElder
        ? linkedElder.displayName
        : 'Tài khoản Gia đình độc lập';
  const elderShortName =
    appMode === 'demo'
      ? 'Ông Sơn'
      : linkedElder
        ? linkedElder.displayName
        : 'người thân';

  const isDashboardLoading =
    isSyncingData && (syncingScope === 'all' || syncingScope === 'dashboard');
  const isScheduleLoading =
    isSyncingData && (syncingScope === 'all' || syncingScope === 'schedule');

  const [tab, setTab] = useState<FamilyTab>('dashboard');
  const [careHubTab, setCareHubTab] = useState<'pillbox' | 'reminders'>('pillbox');
  const [bookingSubTab, setBookingSubTab] = useState<BookingSubTab>('new');
  const [markNewLocketFavorite, setMarkNewLocketFavorite] = useState(false);
  const [locketHistoryFilter, setLocketHistoryFilter] = useState<'all' | 'favorites'>('all');
  const [quickRebookCompanionId, setQuickRebookCompanionId] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const reportsSectionRef = useRef<HTMLElement | null>(null);
  const pendingScrollTargetRef = useRef<'reports' | null>(null);

  const pendingRecheckCount = useMemo(
    () =>
      ratingDisputes.filter(
        (d) => d.status === 'rechecking' && d.familyRecheckStatus === 'pending'
      ).length,
    [ratingDisputes]
  );

  const unreviewedReportsCount = useMemo(
    () => reports.filter((r) => typeof r.familyRating !== 'number').length,
    [reports]
  );

  const pendingPaymentCount = useMemo(
    () => payments.filter((p) => p.status === 'pending_verification').length,
    [payments]
  );

  const activeLiveShift = useMemo(
    () => shifts.find((s) => s.status === 'checked_in') ?? null,
    [shifts]
  );

  const dashboardAlertCount = pendingRecheckCount + unreviewedReportsCount;
  const bookingAlertCount = pendingPaymentCount + (activeLiveShift ? 1 : 0);

  const jumpToReportsSection = () => {
    if (tab === 'dashboard') {
      reportsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    pendingScrollTargetRef.current = 'reports';
    setTab('dashboard');
  };

  useEffect(() => {
    if (pendingScrollTargetRef.current === 'reports' && tab === 'dashboard') {
      pendingScrollTargetRef.current = null;
      const timer = window.setTimeout(() => {
        reportsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 210);
      return () => window.clearTimeout(timer);
    }
    scrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [tab, bookingSubTab]);

  // Locket composer state (Photo + Text + Family Voice + Fast Real-Time Target)
  const [selectedPhotoUrl, setSelectedPhotoUrl] = useState<string>('');
  const [compressingPhoto, setCompressingPhoto] = useState<boolean>(false);
  const [locketRecipientMode, setLocketRecipientMode] = useState<
    'shared_account' | 'connected' | 'google_contacts'
  >('shared_account');
  const [selectedRecipient, setSelectedRecipient] = useState<{
    uid: string;
    displayName: string;
    avatar?: string;
    source: 'connected' | 'google_contacts';
  } | null>(null);
  const [locketGoogleContacts, setLocketGoogleContacts] = useState<MatchedGoogleContact[]>([]);
  const [loadingLocketContacts, setLoadingLocketContacts] = useState(false);
  const [locketContactsError, setLocketContactsError] = useState<string | null>(null);
  const [senderChoice, setSenderChoice] = useState<'buu' | 'an'>('buu');
  const resolvedSenderName =
    appMode === 'demo'
      ? senderChoice === 'buu'
        ? activeFamilyName
        : 'Cháu Ân'
      : activeFamilyName;
  const [caption, setCaption] = useState('');
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecordSec, setVoiceRecordSec] = useState(0);
  const [isTranscribingVoice, setIsTranscribingVoice] = useState(false);
  const [micUnavailableHint, setMicUnavailableHint] = useState(false);
  const [generatingSampleVoice, setGeneratingSampleVoice] = useState(false);
  const [recordedVoice, setRecordedVoice] = useState<{
    audioUrl: string;
    durationSec: number;
  } | null>(null);
  const [isPlayingVoicePreview, setIsPlayingVoicePreview] = useState(false);
  const [playingSentPostId, setPlayingSentPostId] = useState<string | null>(null);

  const voiceRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartRef = useRef<number>(0);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceCancelledRef = useRef(false);
  const voicePreviewAudioRef = useRef<HTMLAudioElement | null>(null);

  // Playing Ông Ba's voice reply state
  const [playingReplyId, setPlayingReplyId] = useState<string | null>(null);
  const replyAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) window.clearInterval(voiceTimerRef.current);
      voiceStreamRef.current?.getTracks().forEach((t) => t.stop());
      voicePreviewAudioRef.current?.pause();
      replyAudioRef.current?.pause();
    };
  }, []);

  // Add reminder form state
  const [remTime, setRemTime] = useState('15:30');
  const [remTitle, setRemTitle] = useState('');
  const [remCategory, setRemCategory] = useState<ReminderCategory>('medicine');
  const [remNote, setRemNote] = useState('');

  // Closed-loop Report Review draft per reportId
  const [reviewDrafts, setReviewDrafts] = useState<
    Record<
      string,
      {
        rating: number;
        thankYou: string;
        ratingReason: string;
        lowStarConfirmed: boolean;
        preferredRebook: boolean;
      }
    >
  >({});

  // Family two-way Admin recheck panel state per disputeId
  const [recheckChoiceByDispute, setRecheckChoiceByDispute] = useState<
    Record<string, 'adjusted_mistake' | 'confirmed_original'>
  >({});
  const [recheckStarsByDispute, setRecheckStarsByDispute] = useState<Record<string, number>>({});
  const [recheckNotesByDispute, setRecheckNotesByDispute] = useState<Record<string, string>>({});
  const [submittingFamilyRecheckId, setSubmittingFamilyRecheckId] = useState<string | null>(null);

  // Companion booking state
  const [selectedPackageId, setSelectedPackageId] = useState(MONTHLY_PACKAGES[0].id);
  const [selectedDurationHours, setSelectedDurationHours] =
    useState<SessionDurationHours>(2);
  const [selectedActivities, setSelectedActivities] = useState<string[]>([
    'Trò chuyện',
    'Đi dạo công viên',
  ]);
  const [selectedDateLabel, setSelectedDateLabel] = useState('Ngày mai');
  const [selectedTimeRange, setSelectedTimeRange] = useState('15:00 - 17:00');
  const [bookingMode, setBookingMode] = useState<'free_weekly' | 'paid'>(() =>
    weeklyQuota.seniorFreeHoursRemaining >= 1 ? 'free_weekly' : 'paid'
  );
  const [bookingConfirmId, setBookingConfirmId] = useState<string | null>(null);
  const [familyPolicyAccepted, setFamilyPolicyAccepted] = useState(false);
  const [familyPolicyError, setFamilyPolicyError] = useState(false);
  const [pendingQrCompanionId, setPendingQrCompanionId] = useState<string | null>(null);
  const [activeReceiptId, setActiveReceiptId] = useState<string | null>(null);

  useEffect(() => {
    if (weeklyQuota.seniorFreeHoursRemaining < 1 && bookingMode === 'free_weekly') {
      setBookingMode('paid');
    } else if (
      bookingMode === 'free_weekly' &&
      selectedDurationHours > weeklyQuota.seniorFreeHoursRemaining
    ) {
      const clamped: SessionDurationHours =
        weeklyQuota.seniorFreeHoursRemaining >= 2 ? 2 : 1;
      setSelectedDurationHours(clamped);
      const nextSlots = getTimeRangesForDuration(clamped);
      setSelectedTimeRange((prev) => (nextSlots.includes(prev) ? prev : nextSlots[1]));
    }
  }, [weeklyQuota.seniorFreeHoursRemaining, bookingMode, selectedDurationHours]);

  const availableTimeRanges = useMemo(
    () => getTimeRangesForDuration(selectedDurationHours),
    [selectedDurationHours]
  );

  const isUsingFreeQuota =
    bookingMode === 'free_weekly' &&
    weeklyQuota.seniorFreeHoursRemaining >= 1 &&
    selectedDurationHours <= weeklyQuota.seniorFreeHoursRemaining &&
    selectedDurationHours <= PRICING_CONFIG.weeklyFreeSeniorHours;

  const monthlyPackages = useMemo(
    () => buildMonthlyPackages(selectedDurationHours),
    [selectedDurationHours]
  );

  const sessionPricing = useMemo(
    () => calculateSessionPricing(selectedDurationHours, 1, isUsingFreeQuota),
    [selectedDurationHours, isUsingFreeQuota]
  );

  const handleDurationChange = (nextDuration: SessionDurationHours) => {
    const prevSlots = getTimeRangesForDuration(selectedDurationHours);
    const prevIndex = Math.max(0, prevSlots.indexOf(selectedTimeRange));
    const nextSlots = getTimeRangesForDuration(nextDuration);
    setSelectedDurationHours(nextDuration);
    setSelectedTimeRange(nextSlots[Math.min(prevIndex, nextSlots.length - 1)]);
    if (
      bookingMode === 'free_weekly' &&
      (nextDuration > weeklyQuota.seniorFreeHoursRemaining ||
        nextDuration > PRICING_CONFIG.weeklyFreeSeniorHours)
    ) {
      setBookingMode('paid');
    }
  };

  const handleBookingModeChange = (nextMode: 'free_weekly' | 'paid') => {
    if (nextMode === 'free_weekly') {
      if (weeklyQuota.seniorFreeHoursRemaining < 1) return;
      if (
        selectedDurationHours > weeklyQuota.seniorFreeHoursRemaining ||
        selectedDurationHours > PRICING_CONFIG.weeklyFreeSeniorHours
      ) {
        const clamped: SessionDurationHours =
          weeklyQuota.seniorFreeHoursRemaining >= 2 ? 2 : 1;
        const prevSlots = getTimeRangesForDuration(selectedDurationHours);
        const prevIndex = Math.max(0, prevSlots.indexOf(selectedTimeRange));
        const nextSlots = getTimeRangesForDuration(clamped);
        setSelectedDurationHours(clamped);
        setSelectedTimeRange(nextSlots[Math.min(prevIndex, nextSlots.length - 1)]);
      }
    }
    setBookingMode(nextMode);
  };

  const activeReceipt = useMemo(
    () => (activeReceiptId ? payments.find((p) => p.id === activeReceiptId) ?? null : null),
    [payments, activeReceiptId]
  );

  const pendingQrCompanion = useMemo(
    () =>
      pendingQrCompanionId
        ? companions.find((c) => c.id === pendingQrCompanionId) ?? null
        : null,
    [companions, pendingQrCompanionId]
  );

  const selectedPkg = useMemo(
    () => monthlyPackages.find((p) => p.id === selectedPackageId) ?? monthlyPackages[0],
    [monthlyPackages, selectedPackageId]
  );

  const completedCount = useMemo(
    () => reminders.filter((r) => r.completed).length,
    [reminders]
  );

  const adherencePct = useMemo(
    () =>
      reminders.length > 0 ? Math.round((completedCount / reminders.length) * 100) : 0,
    [completedCount, reminders.length]
  );

  const lastSleepSummary = useMemo(() => {
    if (sleepTracker.isSleeping) {
      return { value: 'Đang ngủ', sub: 'Đã bật chế độ ngủ', isGood: true };
    }
    const latest = sleepTracker.history[sleepTracker.history.length - 1];
    if (!latest) {
      return { value: '—', sub: 'Chưa có dữ liệu', isGood: false };
    }
    const hrs = Math.floor(latest.durationMinutes / 60);
    const mins = latest.durationMinutes % 60;
    const goalMins = Math.round(sleepTracker.goalHours * 60);
    const metGoal = latest.durationMinutes >= goalMins || latest.quality === 'good';
    return {
      value: mins > 0 ? `${hrs}g${mins}p` : `${hrs} giờ`,
      sub: metGoal
        ? `Đạt chuẩn ${sleepTracker.goalHours}g`
        : `Mục tiêu ${sleepTracker.goalHours}g`,
      isGood: metGoal,
    };
  }, [sleepTracker]);

  // Latest two-way voice replies from Ông Ba across Locket posts
  const recentVoiceReplies = useMemo(() => {
    const items: Array<{ reply: LocketVoiceReply; postSender: string }> = [];
    for (const post of locketPosts) {
      for (const reply of post.replies ?? []) {
        items.push({ reply, postSender: post.senderName });
      }
    }
    return items;
  }, [locketPosts]);

  // Sort companions so quick-rebooked or preferred familiar companion appears first
  const orderedCompanions = useMemo(() => {
    const pinnedId = quickRebookCompanionId ?? preferredCompanionId;
    if (!pinnedId) return companions;
    return [...companions].sort((a, b) =>
      a.id === pinnedId ? -1 : b.id === pinnedId ? 1 : 0
    );
  }, [companions, preferredCompanionId, quickRebookCompanionId]);

  const activeHouseholdShiftsCount = useMemo(
    () =>
      shifts.filter((s) => {
        const matchesHousehold =
          appMode === 'demo'
            ? s.elderName.includes('Mai Thái Sơn') || s.elderName.includes('Nguyễn Văn Ba')
            : true;
        return matchesHousehold && s.status !== 'completed';
      }).length,
    [shifts, appMode]
  );

  const activeOngBaShift = useMemo(() => {
    const householdShifts =
      appMode === 'demo'
        ? shifts.filter(
            (s) => s.elderName.includes('Mai Thái Sơn') || s.elderName.includes('Nguyễn Văn Ba')
          )
        : shifts;
    return (
      householdShifts.find((s) => s.status === 'checked_in') ??
      householdShifts.find((s) => s.status === 'upcoming')
    );
  }, [shifts, appMode]);

  const activeCompanion = useMemo(() => {
    if (!activeOngBaShift) return null;
    return companions.find((c) => c.id === activeOngBaShift.companionId) ?? null;
  }, [activeOngBaShift, companions]);

  const handlePlayVoiceReply = async (reply: LocketVoiceReply) => {
    if (playingReplyId === reply.id) {
      replyAudioRef.current?.pause();
      setPlayingReplyId(null);
      return;
    }
    replyAudioRef.current?.pause();
    setPlayingReplyId(reply.id);

    try {
      let src = reply.audioUrl;
      if (!src) {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: reply.transcript,
            senderName: 'Ông Sơn',
          }),
        });
        const data = await res.json();
        if (res.ok && data.audioBase64) {
          src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        }
      }

      if (src) {
        const audio = new Audio(src);
        replyAudioRef.current = audio;
        audio.onended = () => setPlayingReplyId(null);
        audio.onerror = () => setPlayingReplyId(null);
        await audio.play();
      } else {
        window.setTimeout(() => setPlayingReplyId(null), 2000);
      }
    } catch {
      setPlayingReplyId(null);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingPhoto(true);
    try {
      const compactDataUrl = await compressLocketPhotoFile(file);
      setSelectedPhotoUrl(compactDataUrl);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Chưa xử lý được ảnh, vui lòng chọn ảnh khác.',
        'sos'
      );
    } finally {
      setCompressingPhoto(false);
    }
  };

  const handleLoadLocketGoogleContacts = async () => {
    if (appMode !== 'real' || !user?.uid) {
      showToast('Hãy đăng nhập tài khoản Google thật để chọn người nhận từ Danh bạ Google', 'default');
      return;
    }
    setLoadingLocketContacts(true);
    setLocketContactsError(null);
    try {
      let token = contactsAccessToken;
      if (!token) {
        token = await connectGoogleContacts();
        if (!token) {
          setLocketContactsError('Chưa cấp quyền đọc Danh bạ Google.');
          return;
        }
      }
      const res = await fetchGoogleContacts(token);
      if (res.tokenExpired) {
        clearContactsAccessToken();
      }
      if (res.error) {
        setLocketContactsError(res.error);
        return;
      }
      const matched = await matchGoogleContactsFs(user.uid, res.contacts);
      setLocketGoogleContacts(matched);
      const matchedCount = matched.filter((m) => Boolean(m.matchedUser)).length;
      if (matchedCount === 0) {
        setLocketContactsError(
          'Chưa thấy liên hệ nào trong Danh bạ Google đã đăng nhập An Niên. Hãy đăng nhập An Niên trên máy Ông Bà bằng tài khoản Google đó trước nhé.'
        );
      }
    } catch (err) {
      setLocketContactsError(
        err instanceof Error ? err.message : 'Không thể tải Danh bạ Google lúc này.'
      );
    } finally {
      setLoadingLocketContacts(false);
    }
  };

  const stopVoicePreview = () => {
    if (voicePreviewAudioRef.current) {
      voicePreviewAudioRef.current.pause();
      voicePreviewAudioRef.current.currentTime = 0;
      voicePreviewAudioRef.current = null;
    }
    setIsPlayingVoicePreview(false);
    setPlayingSentPostId(null);
  };

  const startFamilyVoiceRecord = async () => {
    if (isRecordingVoice || isTranscribingVoice) return;
    stopVoicePreview();
    setMicUnavailableHint(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicUnavailableHint(true);
      showToast('Thiết bị chưa bật micro — Bạn có thể tạo nhanh voice từ lời nhắn', 'default');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      voiceCancelledRef.current = false;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const recorderOptions: MediaRecorderOptions = { audioBitsPerSecond: 24000 };
      if (mimeType) recorderOptions.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, recorderOptions);

      voiceRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        voiceStreamRef.current = null;

        if (voiceCancelledRef.current) {
          voiceCancelledRef.current = false;
          return;
        }

        const durationSec = Math.max(
          1,
          Math.round((Date.now() - voiceStartRef.current) / 1000)
        );
        const blob = new Blob(voiceChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        if (blob.size < 400) {
          showToast('Đoạn ghi âm quá ngắn, bạn hãy nói ít nhất 1 giây nhé', 'default');
          return;
        }

        setIsTranscribingVoice(true);
        try {
          let dataUrl = '';
          try {
            dataUrl = await blobToLiveLocketAudioDataUrl(blob);
          } catch {
            dataUrl = await blobToDataUrl(blob);
          }
          setRecordedVoice({ audioUrl: dataUrl, durationSec });

          // Auto-transcribe via Gemini so caption can accompany the voice smoothly
          const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
            }),
          });
          const data = await res.json();
          if (res.ok && data.transcript) {
            setCaption((prev) => (prev.trim() ? prev : String(data.transcript)));
          }
          showToast(`Đã thu xong lời nhắn thoại (${durationSec}s)`, 'safe');
        } catch {
          showToast(`Đã lưu đoạn ghi âm (${durationSec}s)`, 'safe');
        } finally {
          setIsTranscribingVoice(false);
        }
      };

      voiceStartRef.current = Date.now();
      setVoiceRecordSec(0);
      setIsRecordingVoice(true);
      recorder.start();
      voiceTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - voiceStartRef.current) / 1000);
        setVoiceRecordSec(elapsed);
        if (elapsed >= 60 && voiceRecorderRef.current?.state === 'recording') {
          stopFamilyVoiceRecord();
        }
      }, 250);
    } catch {
      setMicUnavailableHint(true);
      showToast('Chưa cấp quyền micro — Bạn có thể tạo nhanh voice từ lời nhắn', 'default');
    }
  };

  const stopFamilyVoiceRecord = () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceRecorderRef.current?.state === 'recording') {
      voiceRecorderRef.current.stop();
    }
    setIsRecordingVoice(false);
  };

  const cancelFamilyVoiceRecord = () => {
    voiceCancelledRef.current = true;
    stopFamilyVoiceRecord();
    setVoiceRecordSec(0);
  };

  const clearRecordedVoice = () => {
    stopVoicePreview();
    setRecordedVoice(null);
  };

  const handleToggleVoicePreview = async () => {
    if (!recordedVoice) return;
    if (isPlayingVoicePreview) {
      stopVoicePreview();
      return;
    }
    stopVoicePreview();
    try {
      const audio = new Audio(recordedVoice.audioUrl);
      voicePreviewAudioRef.current = audio;
      setIsPlayingVoicePreview(true);
      audio.onended = () => setIsPlayingVoicePreview(false);
      audio.onerror = () => setIsPlayingVoicePreview(false);
      await audio.play();
    } catch {
      setIsPlayingVoicePreview(false);
    }
  };

  const handleGenerateSampleVoice = async () => {
    if (generatingSampleVoice) return;
    stopVoicePreview();
    const targetText =
      caption.trim() ||
      (senderChoice === 'buu' ? QUICK_CAPTIONS[0] : QUICK_CAPTIONS[1]);
    setGeneratingSampleVoice(true);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: targetText,
          senderName: resolvedSenderName,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.audioBase64) {
        throw new Error(data.error || 'Không tạo được voice mẫu');
      }
      const dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
      const approxSec = Math.max(3, Math.round(targetText.split(/\s+/).length * 0.42));
      setRecordedVoice({ audioUrl: dataUrl, durationSec: approxSec });
      if (!caption.trim()) setCaption(targetText);
      setMicUnavailableHint(false);
      showToast(`Đã tạo đoạn voice sẵn sàng gửi lên Locket ${elderShortName}`, 'safe');
    } catch {
      showToast('Chưa thể tạo voice lúc này, vui lòng thử lại', 'default');
    } finally {
      setGeneratingSampleVoice(false);
    }
  };

  const handlePlaySentPostVoice = async (postId: string, audioUrl?: string) => {
    if (!audioUrl) return;
    if (playingSentPostId === postId) {
      stopVoicePreview();
      return;
    }
    stopVoicePreview();
    try {
      const audio = new Audio(audioUrl);
      voicePreviewAudioRef.current = audio;
      setPlayingSentPostId(postId);
      audio.onended = () => setPlayingSentPostId(null);
      audio.onerror = () => setPlayingSentPostId(null);
      await audio.play();
    } catch {
      setPlayingSentPostId(null);
    }
  };

  const activeLocketTarget: LocketRecipientTarget = useMemo(() => {
    if (
      appMode === 'real' &&
      locketRecipientMode !== 'shared_account' &&
      selectedRecipient?.uid
    ) {
      return {
        mode: 'two_accounts',
        recipientUid: selectedRecipient.uid,
        recipientName: selectedRecipient.displayName,
        recipientAvatar: selectedRecipient.avatar,
      };
    }
    return {
      mode: 'shared_account',
      recipientName: 'Máy Ông Bà (Chung 1 tài khoản)',
    };
  }, [appMode, locketRecipientMode, selectedRecipient]);

  const activeLocketTargetLabel =
    activeLocketTarget.mode === 'two_accounts'
      ? activeLocketTarget.recipientName || elderShortName
      : appMode === 'demo'
        ? elderShortName
        : 'Máy Ông Bà (Chung 1 tài khoản)';

  const handleSendLocket = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRecordingVoice) {
      showToast('Hãy bấm “Dừng & Lưu” ghi âm trước khi gửi nhé', 'default');
      return;
    }
    if (compressingPhoto) {
      showToast('Đang tối ưu tốc độ ảnh, chờ trong giây lát nhé...', 'default');
      return;
    }
    if (!selectedPhotoUrl && !caption.trim() && !recordedVoice) {
      showToast(`Vui lòng chụp/chọn ảnh, viết lời nhắn hoặc ghi âm gửi ${activeLocketTargetLabel}`, 'default');
      return;
    }
    if (
      appMode === 'real' &&
      locketRecipientMode !== 'shared_account' &&
      !selectedRecipient?.uid
    ) {
      showToast('Vui lòng chọn 1 người nhận hoặc chuyển sang chế độ Chung 1 tài khoản', 'default');
      return;
    }
    stopVoicePreview();
    addLocketPost(
      selectedPhotoUrl,
      caption,
      resolvedSenderName,
      appMode === 'demo'
        ? senderChoice === 'buu'
          ? (userProfile.isSignedIn ? 'Gia đình' : 'Con trai')
          : 'Cháu nội'
        : 'Gia đình',
      appMode === 'demo'
        ? senderChoice === 'buu'
          ? activeFamilyAvatar
          : ASSETS.avatarAn
        : activeFamilyAvatar,
      recordedVoice ?? undefined,
      activeLocketTarget,
      { markAsFavorite: markNewLocketFavorite }
    );
    setCaption('');
    setSelectedPhotoUrl('');
    setRecordedVoice(null);
    setMarkNewLocketFavorite(false);
    setMicUnavailableHint(false);
  };

  const handleAddReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) {
      showToast('Vui lòng nhập nội dung nhắc việc', 'default');
      return;
    }
    addReminder(remTime, remTitle, remCategory, remNote);
    setRemTitle('');
    setRemNote('');
  };

  const toggleActivity = (act: string) => {
    setSelectedActivities((prev) =>
      prev.includes(act)
        ? prev.length > 1
          ? prev.filter((a) => a !== act)
          : prev
        : [...prev, act]
    );
  };

  const handleBookCompanion = (companionId: string) => {
    if (!familyPolicyAccepted) {
      setFamilyPolicyError(true);
      showToast(
        'Vui lòng đọc và tích đồng ý quy định an toàn & pháp luật trước khi đặt lịch',
        'default'
      );
      return;
    }
    setFamilyPolicyError(false);

    if (isUsingFreeQuota) {
      const tx = bookCompanion({
        companionId,
        packageName: `Suất ưu đãi ${selectedDurationHours}h miễn phí/tuần`,
        activities: selectedActivities,
        dateLabel: selectedDateLabel,
        timeRange: selectedTimeRange,
        durationHours: selectedDurationHours,
        familyPolicyAccepted: true,
        paymentMode: 'free_weekly_quota',
        sessionsCount: 1,
        useFreeWeeklyQuota: true,
      });
      setBookingConfirmId(companionId);
      setActiveReceiptId(tx.id);
      setBookingSubTab('track');
      window.setTimeout(() => setBookingConfirmId(null), 3000);
      return;
    }

    setPendingQrCompanionId(companionId);
  };

  const handleConfirmQrPayment = (payload: {
    paymentMode: PaymentMode;
    sessionsCount: number;
    paymentCode: string;
  }) => {
    if (!pendingQrCompanionId) return;
    const tx = bookCompanion({
      companionId: pendingQrCompanionId,
      packageName: selectedPkg.name,
      activities: selectedActivities,
      dateLabel: selectedDateLabel,
      timeRange: selectedTimeRange,
      durationHours: selectedDurationHours,
      familyPolicyAccepted: true,
      paymentMode: payload.paymentMode,
      sessionsCount: payload.sessionsCount,
      paymentCode: payload.paymentCode,
    });
    const bookedId = pendingQrCompanionId;
    setPendingQrCompanionId(null);
    setBookingConfirmId(bookedId);
    setActiveReceiptId(tx.id);
    setBookingSubTab('track');
    window.setTimeout(() => setBookingConfirmId(null), 3000);
  };

  const handleQuickRebook = (companionId: string, activities: string[]) => {
    setQuickRebookCompanionId(companionId);
    const matchedActivities = activities.filter((act) =>
      (BOOKING_ACTIVITIES as readonly string[]).includes(act)
    );
    if (matchedActivities.length > 0) {
      setSelectedActivities(matchedActivities);
    }
    setBookingSubTab('new');
    const comp = companions.find((c) => c.id === companionId);
    showToast(
      comp
        ? `Đã ghim CTV ${comp.name} & hoạt động quen thuộc — Chọn giờ và bấm đặt ngay!`
        : 'Đã điền sẵn thông tin đặt lại — Chọn giờ và bấm đặt ngay!',
      'safe'
    );
  };

  const getDraft = (reportId: string) =>
    reviewDrafts[reportId] ?? {
      rating: 5,
      thankYou: '',
      ratingReason: '',
      lowStarConfirmed: false,
      preferredRebook: true,
    };

  const updateDraft = (
    reportId: string,
    patch: Partial<{
      rating: number;
      thankYou: string;
      ratingReason: string;
      lowStarConfirmed: boolean;
      preferredRebook: boolean;
    }>
  ) => {
    setReviewDrafts((prev) => ({
      ...prev,
      [reportId]: { ...getDraft(reportId), ...patch },
    }));
  };

  const moodLabel = (mood: 'happy' | 'calm' | 'tired') => {
    if (mood === 'happy') return 'Vui vẻ, phấn khởi';
    if (mood === 'calm') return 'Bình thường, êm dịu';
    return 'Hơi mệt, cần nghỉ ngơi';
  };

  return (
    <div
      className={`flex h-full bg-[#F6F2EA] text-[#1F1C19] relative overflow-hidden ${
        isDesktopLayout ? 'flex-row' : 'flex-col'
      }`}
    >
      {/* Dedicated Desktop Left Navigation Rail */}
      {isDesktopLayout && (
        <aside className="w-[264px] xl:w-[280px] shrink-0 h-full bg-[#FFFDFA] border-r border-[#E5DDD0] p-4 flex flex-col justify-between gap-5 overflow-y-auto no-scrollbar">
          <div className="space-y-5">
            {/* Household Context Header */}
            <div className="pb-4 border-b border-[#EFE9DF] space-y-2.5">
              <div className="min-w-0">
                <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] truncate">
                  {hasLinkedElder
                    ? `Giám sát gia đình · ${activeFamilyName}`
                    : `Hoạt động độc lập · ${activeFamilyName}`}
                </p>
                <h1 className="font-serif-editorial text-[19px] font-bold text-[#1F1C19] leading-snug mt-1">
                  {elderHeaderTitle}
                </h1>
              </div>

              <button
                type="button"
                onClick={() => setConnectionsSheetOpen(true)}
                className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF6EE] hover:bg-[#F2E9DB] border border-[#E5DDD0] text-[#1F1C19] text-xs font-bold flex items-center justify-between gap-2 transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <UserPlus className="w-4 h-4 text-[#B85A32] stroke-[1.8] shrink-0" />
                  <span className="truncate">Kết nối gia đình &amp; SĐT</span>
                </span>
                {incomingRequests.length > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B92B27] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums shrink-0">
                    {incomingRequests.length}
                  </span>
                )}
              </button>
            </div>

            {/* Vertical Desktop Navigation */}
            <nav aria-label="Điều hướng Con cháu (Máy tính)" className="space-y-1.5">
              <button
                type="button"
                onClick={() => setTab('dashboard')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'dashboard'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Home
                    className={`w-4 h-4 shrink-0 ${
                      tab === 'dashboard' ? 'text-[#D8B986]' : 'text-[#8B7355]'
                    }`}
                  />
                  <span className="truncate">Tổng quan</span>
                </span>
                {dashboardAlertCount > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                    {dashboardAlertCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setTab('locket')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'locket'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <MessageSquareHeart
                    className={`w-4 h-4 shrink-0 ${
                      tab === 'locket' ? 'text-[#D8B986]' : 'text-[#8B7355]'
                    }`}
                  />
                  <span className="truncate">Locket &amp; Nhắc việc</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setTab('booking')}
                className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between gap-2 text-sm font-bold transition-colors ${
                  tab === 'booking'
                    ? 'bg-[#1F1C19] text-[#FFFDFA]'
                    : 'text-[#5A534B] hover:text-[#1F1C19] hover:bg-[#F5EFE6]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <HeartHandshake
                    className={`w-4 h-4 shrink-0 ${
                      tab === 'booking' ? 'text-[#D8B986]' : 'text-[#8B7355]'
                    }`}
                  />
                  <span className="truncate">Bạn đồng hành</span>
                </span>
                {bookingAlertCount > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#3D6B59] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                    {bookingAlertCount}
                  </span>
                )}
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
                <span className="flex items-center gap-2.5 min-w-0">
                  <MessageCircle
                    className={`w-4 h-4 shrink-0 ${
                      tab === 'chat' ? 'text-[#D8B986]' : 'text-[#8B7355]'
                    }`}
                  />
                  <span className="truncate">Trò chuyện</span>
                </span>
                {unreadDirectChatCount > 0 && (
                  <span className="min-w-[20px] h-[20px] px-1.5 rounded-full bg-[#B85A32] text-white text-[10px] font-bold flex items-center justify-center tabular-nums shrink-0">
                    {unreadDirectChatCount}
                  </span>
                )}
              </button>
            </nav>
          </div>

          {/* Bottom Profile & Settings Shortcut */}
          <button
            type="button"
            onClick={() => setAccountSheetOpen(true)}
            className="w-full p-2.5 rounded-2xl bg-[#FAF6EE] hover:bg-[#F1E8DA] border border-[#E5DDD0] flex items-center justify-between gap-2.5 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#F5EAE0] flex items-center justify-center shrink-0">
                {activeFamilyAvatar ? (
                  <SafeImage
                    src={activeFamilyAvatar}
                    alt={activeFamilyName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-extrabold text-[#B85A32]">
                    {activeFamilyName.trim().slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-[#1F1C19] truncate">
                  {activeFamilyName}
                </p>
                <p className="text-[11px] text-[#6A6258] truncate">
                  Tài khoản &amp; Cài đặt
                </p>
              </div>
            </div>
            <Settings className="w-4 h-4 text-[#5A534B] shrink-0" />
          </button>
        </aside>
      )}

      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
      {/* Baoyu Editorial Top App Bar (Mobile / Phone frame only) */}
      {!isDesktopLayout && (
      <header className="px-4 py-3.5 bg-[#FFFDFA]/95 backdrop-blur-sm border-b border-[#E5DDD0] flex items-center justify-between gap-2.5 shrink-0">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] truncate">
            {hasLinkedElder
              ? `Giám sát gia đình · ${activeFamilyName}`
              : `Hoạt động độc lập · ${activeFamilyName}`}
          </p>
          <h1 className="font-serif-editorial text-[18px] font-bold text-[#1F1C19] leading-tight mt-0.5 truncate">
            {elderHeaderTitle}
          </h1>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setConnectionsSheetOpen(true)}
            aria-label="Kết bạn qua số điện thoại và danh bạ"
            title="Kết nối gia đình & bạn bè"
            className="relative min-h-[44px] px-2.5 rounded-xl bg-[#FFFDFA] hover:bg-[#F8ECE5] border border-[#DDD4C6] text-[#1F1C19] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <UserPlus className="w-4 h-4 text-[#B85A32] stroke-[1.8] shrink-0" />
            <span>Kết nối</span>
            {incomingRequests.length > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#B92B27] text-white text-[10px] font-bold flex items-center justify-center leading-none tabular-nums">
                {incomingRequests.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setAccountSheetOpen(true)}
            aria-label="Mở Tài khoản, Ảnh đại diện và Cài đặt"
            title="Tài khoản & Ảnh đại diện"
            className="min-h-[44px] pl-1 pr-2.5 rounded-xl bg-[#F8F5EE] hover:bg-[#EFE9DF] border border-[#E5DDD0] flex items-center gap-1.5 transition-colors shrink-0"
          >
            <div className="w-8 h-8 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#F5EAE0] flex items-center justify-center shrink-0">
              {activeFamilyAvatar ? (
                <SafeImage
                  src={activeFamilyAvatar}
                  alt={activeFamilyName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-extrabold text-[#B85A32]">
                  {activeFamilyName.trim().slice(0, 2).toUpperCase()}
                </span>
              )}
            </div>
            <Settings className="w-4 h-4 text-[#5A534B] stroke-[1.8] shrink-0" />
          </button>
        </div>
      </header>
      )}

      {/* Live SOS Alert Banner synced from Role 1 */}
      {emergency.active && (
        <div className="bg-[#B92B27] text-white px-4 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-sm font-bold">
                {emergency.triggeredBy === 'senior'
                  ? `${elderShortName} đã bấm SOS lúc ${emergency.triggeredAt}!`
                  : `Cảnh báo an toàn từ CTV lúc ${emergency.triggeredAt}`}
              </p>
              <p className="text-xs text-white/90">
                {appMode === 'demo'
                  ? 'Thẻ ID Y tế đang mở tại nhà riêng Quận 3'
                  : 'Thẻ ID Y tế khẩn cấp đang được kích hoạt'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={cancelSOS}
            className="px-3 py-1.5 rounded-lg bg-white text-[#B92B27] text-xs font-bold whitespace-nowrap shrink-0"
          >
            Đã liên hệ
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
        <div className={isDesktopLayout ? 'max-w-[1180px] mx-auto space-y-5' : 'space-y-4'}>
        {/* Contextual 1-Tap Priority Action Strip (hidden when all clear) */}
        {pendingRecheckCount > 0 ? (
          <section className="rounded-2xl bg-[#F7F1E5] border border-[#E2CFA8] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <Scale className="w-4 h-4 text-[#8C6830] stroke-[1.8] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#6E5020]">
                  Admin mời gia đình xác minh lại đánh giá CTV
                </p>
                <p className="text-[11px] text-[#5A534B] leading-snug mt-0.5 tabular-nums">
                  {pendingRecheckCount} hồ sơ đang chờ gia đình xác nhận 2 chiều.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={jumpToReportsSection}
              className="min-h-[38px] px-3 rounded-xl bg-[#A6834B] hover:bg-[#8C6830] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Xem ngay
            </button>
          </section>
        ) : unreviewedReportsCount > 0 ? (
          <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <Star className="w-4 h-4 text-[#B85A32] stroke-[1.8] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1F1C19] tabular-nums">
                  {unreviewedReportsCount} báo cáo ca mới chờ đánh giá
                </p>
                <p className="text-[11px] text-[#5A534B] leading-snug mt-0.5">
                  Đánh giá & gửi lời cảm ơn để khích lệ CTV đồng hành.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={jumpToReportsSection}
              className="min-h-[38px] px-3 rounded-xl bg-[#B85A32] hover:bg-[#9D4925] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Đánh giá
            </button>
          </section>
        ) : activeLiveShift && !(tab === 'booking' && bookingSubTab === 'track') ? (
          <section className="rounded-2xl bg-[#EEF4F1] border border-[#C9DDD3] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <UserCheck className="w-4 h-4 text-[#3D6B59] stroke-[1.8] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#284E3F] truncate">
                  {companions.find((c) => c.id === activeLiveShift.companionId)?.name ??
                    'Cộng tác viên An Niên'}{' '}
                  đang trong ca cùng Ông Sơn
                </p>
                <p className="text-[11px] text-[#495C53] tabular-nums mt-0.5">
                  {activeLiveShift.checkedInAt
                    ? `Check-in lúc ${activeLiveShift.checkedInAt}`
                    : activeLiveShift.timeRange}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab('booking');
                setBookingSubTab('track');
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Theo dõi
            </button>
          </section>
        ) : pendingPaymentCount > 0 && !(tab === 'booking' && bookingSubTab === 'track') ? (
          <section className="rounded-2xl bg-[#FFFDFA] border border-[#E5DDD0] p-3 flex items-center justify-between gap-2.5">
            <div className="flex items-start gap-2 min-w-0">
              <Clock className="w-4 h-4 text-[#8B7355] stroke-[1.8] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#1F1C19] tabular-nums">
                  {pendingPaymentCount} giao dịch VietQR chờ đối soát
                </p>
                <p className="text-[11px] text-[#5A534B] leading-snug mt-0.5">
                  Theo dõi trạng thái xác nhận & biên lai điện tử.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setTab('booking');
                setBookingSubTab('track');
              }}
              className="min-h-[38px] px-3 rounded-xl bg-[#1F1C19] hover:bg-[#322D28] text-white text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors"
            >
              Xem lịch
            </button>
          </section>
        ) : null}

        <AnimatedTabPanel
          tabKey={tab}
          tabOrder={FAMILY_TAB_ORDER}
          className="space-y-4"
        >
        {/* TAB 1: DASHBOARD */}
        {tab === 'dashboard' && (
          <div className="space-y-4">
            {/* Editorial Page Header + Sync Control */}
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#8B7355] truncate">
                  Nhật ký hôm nay
                </p>
                <p className="font-serif-editorial text-[19px] font-bold text-[#1F1C19] truncate leading-snug">
                  {hasLinkedElder ? `Tổng quan chăm sóc ${elderShortName}` : 'Tổng quan chăm sóc gia đình'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void refreshAppData('dashboard')}
                disabled={isDashboardLoading}
                aria-label="Làm mới dữ liệu tổng quan"
                title="Làm mới dữ liệu tổng quan"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#FFFDFA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-xs font-bold text-[#1F1C19] flex items-center gap-1.5 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 text-[#B85A32] stroke-[1.8] shrink-0 ${
                    isDashboardLoading ? 'animate-spin' : ''
                  }`}
                />
                <span>{isDashboardLoading ? 'Đang tải...' : 'Làm mới'}</span>
              </button>
            </div>

            <SkeletonContentSwap
              isLoading={isDashboardLoading}
              skeleton={<DashboardSkeleton ariaLabel="Đang tải tổng quan chăm sóc gia đình" />}
              contentKey="family-dashboard"
              className=""
            >
              <div
                className={
                  isDesktopLayout
                    ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                    : 'space-y-4'
                }
              >
                {/* LEFT PRIMARY COLUMN (7/12 on Desktop): Care Hero + Vitals, Unified Pillbox/Routine Hub, Emotional Reports */}
                <div className={isDesktopLayout ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
                  {/* 1. Unified Care Hero Banner + 3-Metric Vital Strip */}
                  <section className="card-elevated rounded-2xl overflow-hidden">
                    <figure
                      className={`relative w-full overflow-hidden ${
                        isDesktopLayout ? 'aspect-[21/8]' : 'aspect-[21/9]'
                      }`}
                    >
                      <SafeImage
                        src={ASSETS.morningTea}
                        alt="Buổi sáng yên bình bên tách trà ấm"
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#1F1C19]/78 via-[#1F1C19]/22 to-transparent" />
                      <figcaption className="absolute inset-x-0 bottom-0 px-4 py-3 text-[#FAF6EE]">
                        <p className="font-serif-editorial text-[16px] sm:text-[18px] font-bold leading-snug">
                          {hasLinkedElder
                            ? `Bình an mỗi ngày cùng ${elderShortName}`
                            : 'Không gian gia đình độc lập của bạn'}
                        </p>
                        <p className="text-[11.5px] text-[#E8DFD1] mt-0.5">
                          {hasLinkedElder
                            ? 'Gia đình kết nối · Đồng hành nhẹ nhàng mỗi tuần'
                            : 'Sử dụng ngay các tiện ích · Chỉ kết nối người thân khi bạn muốn'}
                        </p>
                      </figcaption>
                    </figure>

                    {/* Seamless 3-Metric Vital Strip */}
                    <div className="grid grid-cols-3 divide-x divide-[#EFE9DF] bg-[#FFFDFA] tabular-nums">
                      {/* Vital 1: Battery / Link */}
                      <div className="px-3 py-3 min-w-0">
                        <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#8B7355]">
                          <span className="truncate">
                            {hasLinkedElder ? 'Pin máy' : 'Thiết bị'}
                          </span>
                          <BatteryCharging className="w-3.5 h-3.5 text-[#3D6B59] stroke-[1.8] shrink-0" />
                        </div>
                        {appMode === 'demo' ? (
                          <>
                            <p className="text-lg font-extrabold text-[#1F1C19] mt-1 leading-tight">
                              {elderBattery}%
                            </p>
                            <p className="text-[10.5px] text-[#3D6B59] font-medium truncate mt-0.5">
                              Wi-Fi ổn định
                            </p>
                          </>
                        ) : linkedElder ? (
                          <>
                            <p className="text-sm font-extrabold text-[#1F1C19] mt-1 truncate leading-tight">
                              {linkedElder.displayName}
                            </p>
                            <p className="text-[10.5px] text-[#3D6B59] font-medium truncate mt-0.5">
                              Đã liên kết
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-extrabold text-[#5A534B] mt-1 leading-tight">
                              Độc lập
                            </p>
                            <p className="text-[10.5px] text-[#8B7355] truncate mt-0.5">
                              Chưa liên kết
                            </p>
                          </>
                        )}
                      </div>

                      {/* Vital 2: Medication Progress */}
                      <div className="px-3 py-3 min-w-0">
                        <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#8B7355]">
                          <span className="truncate">Thuốc hôm nay</span>
                          <Pill className="w-3.5 h-3.5 text-[#B85A32] stroke-[1.8] shrink-0" />
                        </div>
                        <div className="flex items-center justify-between gap-1.5 mt-1">
                          <div className="min-w-0">
                            <p className="text-lg font-extrabold text-[#1F1C19] leading-tight">
                              {completedCount}/{reminders.length}
                            </p>
                            <p className="text-[10.5px] text-[#5A534B] truncate mt-0.5">
                              {reminders.length === 0
                                ? 'Chưa đặt'
                                : completedCount === reminders.length
                                  ? 'Đã đủ liều'
                                  : `${adherencePct}% đã uống`}
                            </p>
                          </div>
                          <svg
                            viewBox="0 0 36 36"
                            className="w-8 h-8 shrink-0 -rotate-90 hidden sm:block"
                            aria-label={`Hoàn thành ${adherencePct}% lịch uống thuốc`}
                          >
                            <circle
                              cx="18"
                              cy="18"
                              r="14"
                              fill="none"
                              stroke="#EFE9DF"
                              strokeWidth="3.5"
                            />
                            <circle
                              cx="18"
                              cy="18"
                              r="14"
                              fill="none"
                              stroke="#3D6B59"
                              strokeWidth="3.5"
                              strokeLinecap="round"
                              strokeDasharray={87.96}
                              strokeDashoffset={87.96 * (1 - adherencePct / 100)}
                              className="transition-all duration-300"
                            />
                          </svg>
                        </div>
                      </div>

                      {/* Vital 3: Last Night's Sleep */}
                      <div className="px-3 py-3 min-w-0">
                        <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-[#8B7355]">
                          <span className="truncate">Giấc ngủ</span>
                          <Moon className="w-3.5 h-3.5 text-[#A6834B] stroke-[1.8] shrink-0" />
                        </div>
                        <p className="text-lg font-extrabold text-[#1F1C19] mt-1 leading-tight truncate">
                          {lastSleepSummary.value}
                        </p>
                        <p
                          className={`text-[10.5px] font-medium truncate mt-0.5 ${
                            lastSleepSummary.isGood ? 'text-[#3D6B59]' : 'text-[#8B7355]'
                          }`}
                        >
                          {lastSleepSummary.sub}
                        </p>
                      </div>
                    </div>
                  </section>

                  {/* 2. Unified Medication & Daily Routine Hub (Pillbox + Reminders in one calm card) */}
                  <section className="card-elevated rounded-2xl p-4 space-y-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h2 className="text-sm font-extrabold text-[#1F1C19] flex items-center gap-1.5">
                          <Pill className="w-4 h-4 text-[#B85A32] shrink-0" />
                          <span>Thuốc &amp; Lịch nhắc hôm nay</span>
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setTab('locket')}
                        className="text-xs font-bold text-[#B85A32] hover:text-[#9D4925] whitespace-nowrap shrink-0 transition-colors"
                      >
                        + Thêm lịch
                      </button>
                    </div>

                    {/* 2-Segment Hub Switcher */}
                    <div
                      role="tablist"
                      aria-label="Chuyển đổi hộp thuốc và lịch nhắc giờ"
                      className="grid grid-cols-2 gap-1 p-1 bg-[#EFE9DF] rounded-xl"
                    >
                      <button
                        type="button"
                        role="tab"
                        aria-selected={careHubTab === 'pillbox'}
                        onClick={() => setCareHubTab('pillbox')}
                        className={`relative min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                          careHubTab === 'pillbox'
                            ? 'text-[#1F1C19]'
                            : 'text-[#5A534B] hover:text-[#1F1C19]'
                        }`}
                      >
                        {careHubTab === 'pillbox' && (
                          <motion.span
                            layoutId="family-care-hub-pill"
                            transition={SPRING_SNAPPY}
                            className="absolute inset-0 rounded-lg bg-[#FFFDFA] shadow-xs"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">Hộp thuốc 4 buổi</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={careHubTab === 'reminders'}
                        onClick={() => setCareHubTab('reminders')}
                        className={`relative min-h-[38px] px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap tabular-nums ${
                          careHubTab === 'reminders'
                            ? 'text-[#1F1C19]'
                            : 'text-[#5A534B] hover:text-[#1F1C19]'
                        }`}
                      >
                        {careHubTab === 'reminders' && (
                          <motion.span
                            layoutId="family-care-hub-pill"
                            transition={SPRING_SNAPPY}
                            className="absolute inset-0 rounded-lg bg-[#FFFDFA] shadow-xs"
                            aria-hidden="true"
                          />
                        )}
                        <span className="relative z-10">
                          Lịch nhắc giờ ({completedCount}/{reminders.length})
                        </span>
                      </button>
                    </div>

                    {careHubTab === 'pillbox' ? (
                      <FamilyPillboxCard
                        embedded
                        elderShortName={elderShortName}
                        slots={medicationSlots}
                        onAddPill={addMedicationPill}
                        onUpdatePill={updateMedicationPill}
                        onRemovePill={removeMedicationPill}
                        onUpdateSlotTime={updateMedicationSlotTime}
                      />
                    ) : reminders.length === 0 ? (
                      <div className="rounded-xl bg-[#FAF6EE] border border-dashed border-[#DDD4C6] px-3.5 py-5 text-center space-y-1">
                        <p className="text-xs font-bold text-[#1F1C19]">
                          Chưa có lịch nhắc uống thuốc hay sinh hoạt nào
                        </p>
                        <p className="text-[11px] text-[#5A534B]">
                          Bấm “+ Thêm lịch” ở góc trên để tạo lịch nhắc mới cho người thân.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-[#EFE9DF]">
                        {reminders.map((rem) => (
                          <div
                            key={rem.id}
                            className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <span
                                className={`mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                                  rem.completed
                                    ? 'bg-[#3D6B59] text-white'
                                    : 'border-2 border-[#D2C7B8] text-transparent'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                              </span>
                              <div className="min-w-0">
                                <p
                                  className={`text-sm font-semibold truncate ${
                                    rem.completed ? 'text-[#5A534B]' : 'text-[#1F1C19]'
                                  }`}
                                >
                                  <span className="tabular-nums font-bold mr-1.5">{rem.time}</span>
                                  {rem.title}
                                </p>
                                <p className="text-xs text-[#5A534B]">
                                  {rem.completed
                                    ? `Đã xác nhận lúc ${rem.completedAt}`
                                    : 'Đang chờ bấm xác nhận'}
                                </p>
                              </div>
                            </div>

                            <span
                              className={`text-xs font-bold whitespace-nowrap shrink-0 ${
                                rem.completed ? 'text-[#3D6B59]' : 'text-[#B85A32]'
                              }`}
                            >
                              {rem.completed ? 'Đã xong' : 'Chờ uống'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* 3. Companion Emotional Reports + Closed-Loop Star Review & Preferred Rebook */}
                  <section
                    ref={reportsSectionRef}
                    className="card-elevated rounded-2xl p-4 space-y-4 scroll-mt-3"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-extrabold text-[#1F1C19]">
                        Báo cáo tinh thần &amp; Đánh giá CTV
                      </h2>
                      <span className="text-xs text-[#5A534B] tabular-nums">
                        {reports.length} buổi
                      </span>
                    </div>

                    {reports.length === 0 && (
                      <div className="rounded-xl bg-[#FAF6EE] border border-dashed border-[#DDD4C6] px-3.5 py-4 text-center space-y-1">
                        <p className="text-xs font-bold text-[#1F1C19]">
                          Chưa có báo cáo buổi đồng hành nào
                        </p>
                        <p className="text-[11px] text-[#5A534B]">
                          Sau khi đặt bạn đồng hành và hoàn thành buổi gặp, báo cáo tinh thần sẽ xuất hiện tại đây.
                        </p>
                      </div>
                    )}

                    {reports.slice(0, 3).map((rep) => {
                      const draft = getDraft(rep.id);
                      const isReviewed = typeof rep.familyRating === 'number';
                      const targetCompId = rep.companionId || 'ctv-minh-anh';

                      return (
                        <div
                          key={rep.id}
                          className="pt-3.5 first:pt-0 border-t first:border-t-0 border-[#EFE9DF] space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 border border-[#E5DDD0]">
                                <SafeImage
                                  src={rep.companionAvatar}
                                  alt={rep.companionName}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#1F1C19] truncate">
                                  {rep.companionName}
                                </p>
                                <p className="text-xs text-[#5A534B]">{rep.submittedAt}</p>
                              </div>
                            </div>
                            <span className="text-xs font-bold text-[#3D6B59] flex items-center gap-1 shrink-0">
                              <Smile className="w-4 h-4" />
                              {moodLabel(rep.mood)}
                            </span>
                          </div>

                          <p className="text-sm text-[#1F1C19] leading-relaxed">{rep.note}</p>
                          <p className="text-xs text-[#5A534B]">
                            Hoạt động: {rep.completedActivities.join(' · ')}
                          </p>

                          {/* Closed-Loop Review, Fair Low-Star Verification & Admin Two-Way Recheck */}
                          {isReviewed ? (() => {
                            const dispute = ratingDisputes.find((d) => d.reportId === rep.id);
                            const needsFamilyRecheck =
                              dispute?.status === 'rechecking' &&
                              dispute.familyRecheckStatus === 'pending';
                            const activeChoice =
                              (dispute && recheckChoiceByDispute[dispute.id]) || 'adjusted_mistake';
                            const proposedStars =
                              (dispute && recheckStarsByDispute[dispute.id]) || 5;
                            const recheckNote =
                              (dispute && recheckNotesByDispute[dispute.id]) || '';

                            return (
                              <div className="space-y-2.5">
                                <div className="bg-[#FAF6EE] border border-[#E5DDD0] rounded-xl p-3 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-1">
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <Star
                                          key={star}
                                          className={`w-4 h-4 ${
                                            rep.ratingShieldStatus === 'restored'
                                              ? 'text-[#CFC7BC]'
                                              : star <= (rep.familyRating || 5)
                                                ? 'fill-[#B85A32] text-[#B85A32]'
                                                : 'text-[#D6CEC2]'
                                          }`}
                                        />
                                      ))}
                                      <span
                                        className={`text-xs font-bold ml-1 tabular-nums ${
                                          rep.ratingShieldStatus === 'restored'
                                            ? 'line-through text-[#8B7355]'
                                            : 'text-[#1F1C19]'
                                        }`}
                                      >
                                        {rep.familyRating}.0
                                      </span>
                                    </div>
                                    {rep.preferredRebook && (
                                      <span className="text-[11px] font-bold text-[#A6834B] flex items-center gap-1">
                                        <Heart className="w-3.5 h-3.5 fill-[#A6834B]" />
                                        Ưu tiên đặt lại
                                      </span>
                                    )}
                                  </div>

                                  {rep.familyRatingReason && (
                                    <p className="text-[11px] font-bold text-[#9D4925]">
                                      Lý do đã chọn: {rep.familyRatingReason}
                                    </p>
                                  )}

                                  {rep.familyThankYou && (
                                    <p className="text-xs text-[#4A433C] italic">
                                      “{rep.familyThankYou}”
                                    </p>
                                  )}

                                  {rep.ratingShieldStatus === 'under_review' && (
                                    <p className="text-[11px] font-bold text-[#8C6830]">
                                      Đang chờ Admin xác minh · Đánh giá đang được đối chiếu công bằng cùng CTV.
                                    </p>
                                  )}
                                  {rep.ratingShieldStatus === 'restored' && (
                                    <p className="text-[11px] font-bold text-[#3D6B59]">
                                      Admin đã gỡ đánh giá chưa khớp thực tế sau khi đối chiếu GPS &amp; báo cáo ca.
                                    </p>
                                  )}
                                  {rep.ratingShieldStatus === 'adjusted' && (
                                    <p className="text-[11px] font-bold text-[#3D6B59] tabular-nums">
                                      Đã cập nhật lại điểm sao sau xác minh 2 chiều
                                      {rep.originalFamilyRating
                                        ? ` (${rep.originalFamilyRating}★ → ${rep.familyRating}★)`
                                        : ''}.
                                    </p>
                                  )}

                                  {dispute &&
                                    dispute.familyRecheckStatus !== 'not_requested' &&
                                    dispute.familyRecheckStatus !== 'pending' && (
                                      <p className="text-[11px] font-semibold text-[#3D6B59]">
                                        {dispute.familyRecheckStatus === 'adjusted_mistake'
                                          ? `Gia đình đã xác minh lại: Đề nghị điều chỉnh thành ${dispute.familyProposedRating ?? 5}★`
                                          : 'Gia đình đã xác nhận lại phản hồi ban đầu gửi Admin'}
                                      </p>
                                    )}

                                  {dispute &&
                                    dispute.adminNote &&
                                    (dispute.status === 'restored' ||
                                      dispute.status === 'adjusted' ||
                                      dispute.status === 'upheld') && (
                                      <p className="text-[11px] text-[#5A534B]">
                                        <strong className="text-[#1F1C19]">Ghi chú từ Admin:</strong>{' '}
                                        {dispute.adminNote}
                                      </p>
                                    )}

                                  <button
                                    type="button"
                                    onClick={() => setTab('booking')}
                                    className="w-full min-h-[40px] rounded-xl bg-[#1F1C19] hover:bg-[#342E29] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                                  >
                                    <HeartHandshake className="w-3.5 h-3.5 text-[#D8B986]" />
                                    <span>
                                      Đặt lại {rep.companionName.split(' ').slice(-2).join(' ')} tháng sau
                                    </span>
                                  </button>
                                </div>

                                {/* Warm Two-Way Admin Recheck Card for Family */}
                                {needsFamilyRecheck && dispute && (
                                  <div className="rounded-xl bg-[#F7F1E5] border border-[#E2CFA8] p-3.5 space-y-3">
                                    <div className="space-y-1">
                                      <p className="text-xs font-extrabold text-[#8C6830] flex items-center gap-1.5">
                                        <Scale className="w-4 h-4 shrink-0" />
                                        <span>Admin mời Gia đình xác minh lại đánh giá này</span>
                                      </p>
                                      <p className="text-[11px] text-[#5A534B] leading-relaxed">
                                        CTV {dispute.companionName} đã gửi giải trình kèm dữ liệu GPS ca
                                        đồng hành. Gia đình vui lòng kiểm tra lại 1 lần nữa để đảm bảo
                                        công bằng nhé!
                                      </p>
                                    </div>

                                    <div className="rounded-lg bg-[#FFFDFA] border border-[#E5DDD0] p-2.5 text-[11px] text-[#4A433C] space-y-1 tabular-nums">
                                      <p>
                                        <strong className="text-[#1F1C19]">Giải trình từ CTV:</strong> “
                                        {dispute.ctvExplanation}”
                                      </p>
                                      <p className="text-[#3D6B59] font-semibold">
                                        Dữ liệu đối chiếu:{' '}
                                        {dispute.evidence.gpsVerified
                                          ? `GPS hợp lệ${
                                              typeof dispute.evidence.checkinDistanceM === 'number'
                                                ? ` (${dispute.evidence.checkinDistanceM}m)`
                                                : ''
                                            }`
                                          : 'Đã ghi nhận lịch sử ca'}{' '}
                                        · {dispute.evidence.durationHours}h
                                        {dispute.evidence.checkedInAt
                                          ? ` · Check-in ${dispute.evidence.checkedInAt}`
                                          : ''}
                                      </p>
                                      {dispute.evidence.additionalEvidenceTypes &&
                                        dispute.evidence.additionalEvidenceTypes.length > 0 && (
                                          <p className="text-[#5A534B]">
                                            <strong className="text-[#1F1C19]">
                                              Bằng chứng CTV gửi kèm:
                                            </strong>{' '}
                                            {dispute.evidence.additionalEvidenceTypes.join(' · ')}
                                          </p>
                                        )}
                                      {dispute.evidence.evidencePhotoUrl && (
                                        <img
                                          src={dispute.evidence.evidencePhotoUrl}
                                          alt={
                                            dispute.evidence.evidencePhotoCaption ||
                                            'Ảnh bằng chứng CTV gửi kèm'
                                          }
                                          referrerPolicy="no-referrer"
                                          className="w-full max-h-32 rounded-lg object-cover border border-[#E5DDD0] mt-1"
                                        />
                                      )}
                                      {dispute.adminNote && (
                                        <p className="text-[#5A534B]">
                                          <strong className="text-[#1F1C19]">Admin nhắn:</strong>{' '}
                                          {dispute.adminNote}
                                        </p>
                                      )}
                                    </div>

                                    <div className="grid grid-cols-2 gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRecheckChoiceByDispute((prev) => ({
                                            ...prev,
                                            [dispute.id]: 'adjusted_mistake',
                                          }))
                                        }
                                        className={`min-h-[40px] px-2.5 rounded-xl text-[11px] font-extrabold border transition-colors ${
                                          activeChoice === 'adjusted_mistake'
                                            ? 'bg-[#3D6B59] border-[#3D6B59] text-white'
                                            : 'bg-[#FFFDFA] border-[#DDD4C6] text-[#4A433C]'
                                        }`}
                                      >
                                        Điều chỉnh lại sao
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setRecheckChoiceByDispute((prev) => ({
                                            ...prev,
                                            [dispute.id]: 'confirmed_original',
                                          }))
                                        }
                                        className={`min-h-[40px] px-2.5 rounded-xl text-[11px] font-extrabold border transition-colors ${
                                          activeChoice === 'confirmed_original'
                                            ? 'bg-[#1F1C19] border-[#1F1C19] text-white'
                                            : 'bg-[#FFFDFA] border-[#DDD4C6] text-[#4A433C]'
                                        }`}
                                      >
                                        Giữ nguyên phản hồi
                                      </button>
                                    </div>

                                    {activeChoice === 'adjusted_mistake' && (
                                      <div className="flex items-center justify-between gap-2 bg-[#FFFDFA] rounded-xl border border-[#E5DDD0] px-3 py-2">
                                        <span className="text-xs font-bold text-[#1F1C19]">
                                          Chọn số sao mới:
                                        </span>
                                        <div className="flex items-center gap-1">
                                          {[1, 2, 3, 4, 5].map((s) => (
                                            <button
                                              key={s}
                                              type="button"
                                              onClick={() =>
                                                setRecheckStarsByDispute((prev) => ({
                                                  ...prev,
                                                  [dispute.id]: s,
                                                }))
                                              }
                                              className="p-0.5"
                                              aria-label={`Điều chỉnh thành ${s} sao`}
                                            >
                                              <Star
                                                className={`w-5 h-5 ${
                                                  s <= proposedStars
                                                    ? 'fill-[#B85A32] text-[#B85A32]'
                                                    : 'text-[#D6CEC2]'
                                                }`}
                                              />
                                            </button>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    <input
                                      type="text"
                                      value={recheckNote}
                                      onChange={(e) =>
                                        setRecheckNotesByDispute((prev) => ({
                                          ...prev,
                                          [dispute.id]: e.target.value,
                                        }))
                                      }
                                      placeholder={
                                        activeChoice === 'adjusted_mistake'
                                          ? 'VD: Gia đình hiểu rồi, hôm đó mưa to nên cháu làm vậy rất chu đáo!'
                                          : 'Ghi chú thêm cho Admin (không bắt buộc)...'
                                      }
                                      className="w-full min-h-[40px] rounded-xl border border-[#DDD4C6] bg-[#FFFDFA] px-3 text-xs focus:outline-none focus:border-[#A6834B]"
                                    />

                                    <button
                                      type="button"
                                      disabled={submittingFamilyRecheckId === dispute.id}
                                      onClick={async () => {
                                        setSubmittingFamilyRecheckId(dispute.id);
                                        try {
                                          await submitFamilyRecheck({
                                            disputeId: dispute.id,
                                            decision: activeChoice,
                                            proposedRating:
                                              activeChoice === 'adjusted_mistake'
                                                ? proposedStars
                                                : undefined,
                                            note: recheckNote.trim() || undefined,
                                          });
                                        } finally {
                                          setSubmittingFamilyRecheckId(null);
                                        }
                                      }}
                                      className="w-full min-h-[42px] rounded-xl bg-[#A6834B] hover:bg-[#8C6830] disabled:opacity-50 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                                    >
                                      {submittingFamilyRecheckId === dispute.id ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                      ) : (
                                        <span>
                                          {activeChoice === 'adjusted_mistake'
                                            ? `Gửi xác minh: Điều chỉnh thành ${proposedStars}★`
                                            : 'Gửi xác minh: Giữ nguyên phản hồi'}
                                        </span>
                                      )}
                                    </button>
                                  </div>
                                )}
                              </div>
                            );
                          })() : (
                            <div className="bg-[#FAF6EE] border border-[#E5DDD0] rounded-xl p-3 space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-[#1F1C19]">
                                  Đánh giá &amp; Gửi lời cảm ơn:
                                </span>
                                <div className="flex items-center gap-1">
                                  {[1, 2, 3, 4, 5].map((star) => (
                                    <button
                                      key={star}
                                      type="button"
                                      onClick={() =>
                                        updateDraft(rep.id, {
                                          rating: star,
                                          ...(star > 3
                                            ? { ratingReason: '', lowStarConfirmed: false }
                                            : { preferredRebook: false }),
                                        })
                                      }
                                      className="p-0.5"
                                      aria-label={`Đánh giá ${star} sao`}
                                    >
                                      <Star
                                        className={`w-5 h-5 transition-colors ${
                                          star <= draft.rating
                                            ? 'fill-[#B85A32] text-[#B85A32]'
                                            : 'text-[#D2C9BC]'
                                        }`}
                                      />
                                    </button>
                                  ))}
                                </div>
                              </div>

                              {draft.rating <= 3 ? (
                                <div className="rounded-xl bg-[#F8ECE5] border border-[#E6C5B3] p-2.5 space-y-2.5">
                                  <div className="space-y-0.5">
                                    <p className="text-xs font-extrabold text-[#9D4925]">
                                      Chọn lý do cụ thể cho đánh giá {draft.rating} sao
                                    </p>
                                    <p className="text-[11px] text-[#5A534B] leading-relaxed">
                                      Để tránh bấm nhầm hoặc hiểu lầm ảnh hưởng uy tín sinh viên, An Niên
                                      sẽ lưu lý do rõ ràng và hỗ trợ đối chiếu công bằng khi cần.
                                    </p>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5">
                                    {LOW_RATING_REASONS.map((reason) => {
                                      const selected = draft.ratingReason === reason;
                                      return (
                                        <button
                                          key={reason}
                                          type="button"
                                          onClick={() =>
                                            updateDraft(rep.id, { ratingReason: reason })
                                          }
                                          className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold text-left transition-colors border ${
                                            selected
                                              ? 'bg-[#B85A32] border-[#B85A32] text-white'
                                              : 'bg-[#FFFDFA] border-[#E5DDD0] text-[#4A433C] hover:border-[#B85A32]'
                                          }`}
                                        >
                                          {reason}
                                        </button>
                                      );
                                    })}
                                  </div>
                                  <label className="flex items-start gap-2 cursor-pointer text-[11px] font-semibold text-[#5A4B3B] leading-relaxed pt-0.5">
                                    <input
                                      type="checkbox"
                                      checked={draft.lowStarConfirmed}
                                      onChange={(e) =>
                                        updateDraft(rep.id, {
                                          lowStarConfirmed: e.target.checked,
                                        })
                                      }
                                      className="w-4 h-4 mt-0.5 accent-[#B85A32] rounded shrink-0"
                                    />
                                    <span>
                                      Tôi xác nhận lý do trên là chính xác và sẵn sàng phối hợp Admin kiểm
                                      tra lại 1 lần nữa nếu CTV có dữ liệu đối chiếu.
                                    </span>
                                  </label>
                                </div>
                              ) : (
                                <div className="flex flex-wrap gap-1.5">
                                  {THANK_YOU_PRESETS.map((preset, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => updateDraft(rep.id, { thankYou: preset })}
                                      className="text-[11px] font-medium bg-[#FFFDFA] border border-[#E5DDD0] hover:border-[#B85A32] px-2.5 py-1 rounded-lg text-[#4A433C] transition-colors"
                                    >
                                      Lời cảm ơn {idx + 1}
                                    </button>
                                  ))}
                                </div>
                              )}

                              <input
                                type="text"
                                value={draft.thankYou}
                                onChange={(e) =>
                                  updateDraft(rep.id, { thankYou: e.target.value })
                                }
                                placeholder={
                                  draft.rating <= 3
                                    ? 'Mô tả thêm chi tiết để Admin hỗ trợ hai bên (không bắt buộc)...'
                                    : 'Nhắn gửi lời cảm ơn tới Minh Anh...'
                                }
                                className="w-full min-h-[40px] rounded-xl border border-[#DDD4C6] bg-[#FFFDFA] px-3 text-xs focus:outline-none focus:border-[#B85A32]"
                              />

                              {draft.rating > 3 && (
                                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-[#1F1C19]">
                                  <input
                                    type="checkbox"
                                    checked={draft.preferredRebook}
                                    onChange={(e) =>
                                      updateDraft(rep.id, { preferredRebook: e.target.checked })
                                    }
                                    className="w-4 h-4 accent-[#A6834B] rounded"
                                  />
                                  <span>Ưu tiên đặt lại bạn đồng hành quen cho tháng sau</span>
                                </label>
                              )}

                              <button
                                type="button"
                                disabled={
                                  draft.rating <= 3 &&
                                  (!draft.ratingReason.trim() || !draft.lowStarConfirmed)
                                }
                                onClick={() =>
                                  reviewShiftReport({
                                    reportId: rep.id,
                                    rating: draft.rating,
                                    thankYou:
                                      draft.thankYou.trim() ||
                                      (draft.rating <= 3
                                        ? draft.ratingReason
                                        : 'Cảm ơn Minh Anh đã chăm sóc Ông Sơn rất chu đáo!'),
                                    ratingReason:
                                      draft.rating <= 3 ? draft.ratingReason : undefined,
                                    preferredRebook: draft.rating > 3 && draft.preferredRebook,
                                    companionId: targetCompId,
                                  })
                                }
                                className="w-full min-h-[44px] rounded-xl bg-[#B85A32] hover:bg-[#9D4925] disabled:opacity-45 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <Heart className="w-3.5 h-3.5" />
                                <span>
                                  {draft.rating <= 3
                                    ? `Xác nhận gửi đánh giá ${draft.rating} sao`
                                    : 'Gửi đánh giá & Cảm ơn'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </section>
                </div>

                {/* RIGHT SECONDARY COLUMN (5/12 on Desktop): Weekly Journal, Sleep Widget, Voice & Safe Zone, Peer Safety */}
                <div className={isDesktopLayout ? 'lg:col-span-5 space-y-4' : 'space-y-4'}>
                  {/* 1. Warm Printed-Paper Weekly Family Journal */}
                  <section className="rounded-2xl bg-[#FFFDFA] text-[#1F1C19] p-4 space-y-3 border border-[#E5DDD0] shadow-[0_6px_18px_-14px_rgba(31,28,25,0.2)]">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8B7355]">
                          Nhật ký tuần của Ông
                        </p>
                        <p className="text-[11.5px] text-[#5A534B] mt-0.5">
                          {weeklySummaryLoading
                            ? 'Đang tổng hợp ghi chép thuốc & sinh hoạt...'
                            : weeklySummary
                              ? weeklySummary.generatedAt
                              : 'Ghi nhận từ lịch thuốc, tâm trạng & ảnh gia đình'}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={generateWeeklySummary}
                        disabled={weeklySummaryLoading}
                        className="min-h-[36px] px-3 rounded-xl bg-[#B85A32] hover:bg-[#9D4925] disabled:opacity-60 text-white text-[11px] font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                      >
                        {weeklySummaryLoading ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang ghi...</span>
                          </>
                        ) : (
                          <>
                            <RefreshCw className="w-3.5 h-3.5 stroke-[1.8]" />
                            <span>{weeklySummary ? 'Cập nhật' : 'Xem tóm tắt'}</span>
                          </>
                        )}
                      </button>
                    </div>

                    {weeklySummaryError && (
                      <p className="text-xs text-[#B92B27] bg-[#FBF0EF] border border-[#E8C5C1] rounded-xl px-3 py-2">
                        {weeklySummaryError}
                      </p>
                    )}

                    {weeklySummaryLoading ? (
                      <div className="space-y-2.5 pt-2.5 border-t border-[#EFE9DF] animate-pulse">
                        <div className="h-4 w-3/4 rounded-md bg-[#EFE9DF]" />
                        <div className="h-3 w-full rounded-md bg-[#F6F2EA]" />
                        <div className="h-3 w-5/6 rounded-md bg-[#F6F2EA]" />
                      </div>
                    ) : weeklySummary ? (
                      <div className="space-y-3 pt-2.5 border-t border-[#EFE9DF]">
                        <h2 className="font-serif-editorial text-[17px] font-bold text-[#1F1C19] leading-snug">
                          {weeklySummary.headline}
                        </h2>

                        <div className="divide-y divide-[#EFE9DF] text-xs">
                          <div className="pb-2.5 leading-relaxed">
                            <span className="font-bold text-[#9D4925]">Uống thuốc &amp; nề nếp: </span>
                            <span className="text-[#453F39]">{weeklySummary.adherenceSummary}</span>
                          </div>
                          <div className="pt-2.5 leading-relaxed">
                            <span className="font-bold text-[#3D6B59]">Tinh thần cùng cháu: </span>
                            <span className="text-[#453F39]">{weeklySummary.moodHighlight}</span>
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-2 border-t border-[#EFE9DF]">
                          <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#8B7355]">
                            Gợi ý sinh hoạt tuần tới
                          </p>
                          <ul className="space-y-1 text-xs text-[#453F39] pl-4 list-disc">
                            {weeklySummary.nextWeekTips.map((tip, i) => (
                              <li key={i} className="leading-snug">
                                {tip}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2 pt-2.5 border-t border-[#EFE9DF]">
                        <div className="flex items-center justify-between text-xs text-[#5A534B]">
                          <span>Nề nếp uống thuốc hôm nay</span>
                          <span className="font-bold text-[#3D6B59] tabular-nums">
                            {completedCount}/{reminders.length} ({adherencePct}%)
                          </span>
                        </div>
                        <p className="text-xs text-[#5A534B] leading-relaxed">
                          Bấm <strong className="text-[#1F1C19]">“Xem tóm tắt”</strong> để xem lại{' '}
                          {appMode === 'demo'
                            ? 'tỷ lệ uống thuốc, ghi chép tinh thần của Ông từ bạn Minh Anh và vài gợi ý nhỏ cho tuần tới.'
                            : 'tỷ lệ hoàn thành lịch nhắc, ghi chép từ các buổi đồng hành và gợi ý chăm sóc cho tuần tới.'}
                        </p>
                      </div>
                    )}
                  </section>

                  {/* 2. Sleep Tracker Widget */}
                  <SleepWidgetCard />

                  {/* 3. Ông Sơn's Voice Replies on Locket */}
                  {recentVoiceReplies.length > 0 && (
                    <section className="card-elevated rounded-2xl p-4 space-y-2.5 border-[#C9DDD3]">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-extrabold text-[#1F1C19] flex items-center gap-1.5">
                          <Mic className="w-4 h-4 text-[#3D6B59]" />
                          <span>Lời nhắn thoại mới từ {elderShortName}</span>
                        </h2>
                        <span className="text-[11px] font-semibold text-[#3D6B59] tabular-nums">
                          {recentVoiceReplies.length} tin nhắn
                        </span>
                      </div>

                      {recentVoiceReplies.slice(0, 2).map(({ reply }) => {
                        const playing = playingReplyId === reply.id;
                        return (
                          <div
                            key={reply.id}
                            className="bg-[#EEF4F1]/75 rounded-xl p-3 border border-[#D4E4DC] space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-[#284E3F] truncate min-w-0">
                                {reply.senderName} · {reply.createdAt}
                              </span>
                              <button
                                type="button"
                                onClick={() => handlePlayVoiceReply(reply)}
                                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-colors shrink-0 ${
                                  playing
                                    ? 'bg-[#1F1C19] text-white'
                                    : 'bg-[#FFFDFA] text-[#3D6B59] border border-[#C9DDD3]'
                                }`}
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                                <span className="tabular-nums">
                                  {playing ? 'Đang phát...' : `Nghe (${reply.durationSec}s)`}
                                </span>
                              </button>
                            </div>
                            <p className="text-xs font-medium text-[#1F1C19] leading-relaxed">
                              “{reply.transcript}”
                            </p>
                          </div>
                        );
                      })}
                    </section>
                  )}

                  {/* 4. Location / Optional Connection Card */}
                  {appMode === 'demo' ? (
                    <section className="card-elevated rounded-2xl overflow-hidden">
                      <div className="relative h-36 bg-[#EFE9DF] overflow-hidden">
                        <svg
                          viewBox="0 0 360 150"
                          className="w-full h-full"
                          aria-label="Bản đồ vị trí hiện tại của Ông Sơn tại Quận 3"
                        >
                          <rect width="360" height="150" fill="#EFEAE1" />
                          <path d="M250,10 L345,10 L345,74 L272,74 Z" fill="#DDE8E1" rx="10" />
                          <text
                            x="298"
                            y="45"
                            fontSize="9"
                            fill="#3D6B59"
                            textAnchor="middle"
                            fontWeight="600"
                          >
                            CV Tao Đàn
                          </text>
                          <line x1="0" y1="50" x2="360" y2="50" stroke="#FFFFFF" strokeWidth="10" />
                          <line x1="0" y1="106" x2="360" y2="106" stroke="#FFFFFF" strokeWidth="8" />
                          <line x1="92" y1="0" x2="92" y2="150" stroke="#FFFFFF" strokeWidth="8" />
                          <line x1="210" y1="0" x2="210" y2="150" stroke="#FFFFFF" strokeWidth="10" />
                          <text x="150" y="53" fontSize="8" fill="#8B7355" fontWeight="600">
                            Đ. Võ Văn Tần
                          </text>
                          <text x="150" y="109" fontSize="8" fill="#8B7355" fontWeight="600">
                            Đ. Nguyễn Đình Chiểu
                          </text>
                          <circle
                            cx="148"
                            cy="76"
                            r="34"
                            fill="#3D6B59"
                            fillOpacity="0.12"
                            stroke="#3D6B59"
                            strokeOpacity="0.45"
                            strokeDasharray="4 3"
                          />
                          <circle cx="148" cy="76" r="10" fill="#B85A32" stroke="#FFFFFF" strokeWidth="3" />
                          <circle cx="148" cy="76" r="3.5" fill="#FFFFFF" />
                        </svg>

                        <div className="absolute top-2.5 left-2.5 bg-[#FFFDFA]/95 backdrop-blur-xs rounded-xl px-2.5 py-1.5 border border-[#E5DDD0] text-[11px] font-semibold text-[#1F1C19] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#B85A32]" />
                          <span>Vùng an toàn quanh nhà</span>
                        </div>

                        {activeOngBaShift?.status === 'checked_in' && activeCompanion && (
                          <div className="absolute bottom-2.5 left-2.5 right-2.5 bg-[#3D6B59] text-white rounded-xl px-3 py-2 text-xs font-semibold flex items-start gap-2">
                            <UserCheck className="w-4 h-4 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <p className="truncate">
                                CTV {activeCompanion.name} đã Check-in GPS lúc {activeOngBaShift.checkedInAt}
                              </p>
                              {activeOngBaShift.checkinLat != null &&
                                activeOngBaShift.checkinLng != null && (
                                  <p className="text-[10px] text-white/90 font-medium tabular-nums truncate mt-0.5">
                                    Tọa độ thực tế: {activeOngBaShift.checkinLat.toFixed(5)},{' '}
                                    {activeOngBaShift.checkinLng.toFixed(5)}
                                    {activeOngBaShift.checkinAccuracyM != null
                                      ? ` · ±${activeOngBaShift.checkinAccuracyM}m`
                                      : ''}
                                  </p>
                                )}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="px-4 py-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#1F1C19] truncate">
                            {elderLocationText}
                          </p>
                          <p className="text-xs text-[#5A534B]">
                            Cập nhật 2 phút trước · Cách Anh Bửu 4,2 km
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setTab('locket')}
                          className="px-3 py-2 rounded-xl bg-[#F8ECE5] hover:bg-[#F2DFD3] text-[#9D4925] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                        >
                          Gửi ảnh &amp; Voice
                        </button>
                      </div>
                    </section>
                  ) : (
                    <section className="card-elevated rounded-2xl p-4 space-y-3">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm font-extrabold text-[#1F1C19] flex items-center gap-1.5">
                          <MapPin className="w-4 h-4 text-[#B85A32] shrink-0" />
                          <span>
                            {linkedElder
                              ? `Đã kết nối với ${linkedElder.displayName}`
                              : 'Tài khoản hoạt động độc lập'}
                          </span>
                        </p>
                        <p className="text-xs text-[#5A534B] leading-relaxed">
                          {linkedElder
                            ? 'Bạn có thể gửi ảnh Locket, tạo lịch nhắc hoặc đặt bạn đồng hành cho gia đình.'
                            : 'Không bắt buộc liên kết ngay lúc này. Bạn vẫn dùng đầy đủ hộp thuốc, lịch nhắc, Locket và đặt lịch; khi nào cần mới bấm kết nối.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConnectionsSheetOpen(true)}
                          className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#FAF6EE] hover:bg-[#F1E8DA] border border-[#E5DDD0] text-xs font-bold text-[#1F1C19] flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <UserPlus className="w-3.5 h-3.5 text-[#B85A32]" />
                          <span>{linkedElder ? 'Quản lý kết nối' : 'Kết nối người thân'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('locket')}
                          className="min-h-[40px] px-3 rounded-xl bg-[#F8ECE5] hover:bg-[#F2DFD3] text-[#9D4925] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                        >
                          Mở Locket
                        </button>
                      </div>
                    </section>
                  )}

                  {/* 5. Safe Peer Friend Remote Safety & Verification Card (collapsible) */}
                  <FamilyPeerSafetyCard />
                </div>
              </div>
            </SkeletonContentSwap>
          </div>
        )}

        {/* TAB 2: SEND LOCKET & ADD REMINDER */}
        {tab === 'locket' && (
          <div
            className={
              isDesktopLayout
                ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                : 'space-y-4'
            }
          >
            {/* Left 7 Cols on Desktop: Locket Composer + Recently Sent */}
            <div className={isDesktopLayout ? 'lg:col-span-7 space-y-4' : 'space-y-4'}>
              <form
                onSubmit={handleSendLocket}
                className="card-elevated rounded-2xl p-4 space-y-4"
              >
                <div>
                  <h2 className="text-base font-extrabold text-[#1F1C19] flex items-center gap-2">
                    <Camera className="w-5 h-5 text-[#B85A32]" />
                    <span>Locket Thời Gian Thực · Gửi ảnh tức thì</span>
                  </h2>
                  <p className="text-xs text-[#5A534B] mt-0.5">
                    Ảnh được nén siêu nhẹ &amp; bật ngay toàn màn hình kèm chuông nhẹ trên máy Ông Bà
                  </p>
                </div>

                {/* Real-Time Delivery Mode & Recipient Picker (1 Shared Account / Connected Friends / Google Contacts) */}
                {appMode === 'real' && (
                  <div className="rounded-xl bg-[#FAF6EE] border border-[#E5DDD0] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-[#1F1C19]">
                        Gửi Locket tới ai?
                      </span>
                      <span className="text-[11px] font-bold text-[#3D6B59] truncate max-w-[200px]">
                        {activeLocketTargetLabel}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EFE9DF] rounded-xl">
                      <button
                        type="button"
                        onClick={() => setLocketRecipientMode('shared_account')}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                          locketRecipientMode === 'shared_account'
                            ? 'bg-[#1F1C19] text-white shadow-xs'
                            : 'text-[#5A534B] hover:text-[#1F1C19]'
                        }`}
                      >
                        <Smartphone className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Chung 1 TK</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocketRecipientMode('connected')}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                          locketRecipientMode === 'connected'
                            ? 'bg-[#1F1C19] text-white shadow-xs'
                            : 'text-[#5A534B] hover:text-[#1F1C19]'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Người thân</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setLocketRecipientMode('google_contacts');
                          if (locketGoogleContacts.length === 0 && !loadingLocketContacts) {
                            void handleLoadLocketGoogleContacts();
                          }
                        }}
                        className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors ${
                          locketRecipientMode === 'google_contacts'
                            ? 'bg-[#1F1C19] text-white shadow-xs'
                            : 'text-[#5A534B] hover:text-[#1F1C19]'
                        }`}
                      >
                        <Contact className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">Danh bạ GG</span>
                      </button>
                    </div>

                    {locketRecipientMode === 'shared_account' && (
                      <p className="text-[11px] text-[#5A534B] leading-snug">
                        Chỉ cần đăng nhập cùng 1 tài khoản Google trên máy Ông Bà (vai trò Người lớn tuổi): ảnh gửi từ máy này sẽ tự bật toàn màn hình ngay bên máy Ông Bà.
                      </p>
                    )}

                    {locketRecipientMode === 'connected' && (
                      <div className="space-y-2">
                        {friends.length > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {friends.map((fr) => {
                              const isPicked = selectedRecipient?.uid === fr.peerUid;
                              return (
                                <button
                                  key={fr.id}
                                  type="button"
                                  onClick={() =>
                                    setSelectedRecipient({
                                      uid: fr.peerUid,
                                      displayName: fr.displayName,
                                      source: 'connected',
                                    })
                                  }
                                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                                    isPicked
                                      ? 'bg-[#3D6B59] text-white border-[#3D6B59]'
                                      : 'bg-[#FFFDFA] text-[#1F1C19] border-[#DDD4C6] hover:border-[#B85A32]'
                                  }`}
                                >
                                  <span>{fr.displayName}</span>
                                  {fr.role === 'senior' && (
                                    <span
                                      className={`text-[10px] font-extrabold ${
                                        isPicked ? 'text-[#D6F5E3]' : 'text-[#B85A32]'
                                      }`}
                                    >
                                      · Ông Bà
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <div className="flex items-center justify-between gap-2 bg-[#FFFDFA] border border-[#E5DDD0] rounded-xl px-3 py-2">
                            <span className="text-[11px] text-[#5A534B]">
                              Chưa có người thân đã kết nối qua mã mời.
                            </span>
                            <button
                              type="button"
                              onClick={() => setConnectionsSheetOpen(true)}
                              className="text-[11px] font-extrabold text-[#B85A32] whitespace-nowrap shrink-0 underline underline-offset-2"
                            >
                              Kết nối ngay
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {locketRecipientMode === 'google_contacts' && (
                      <div className="space-y-2">
                        {loadingLocketContacts ? (
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#5A534B] py-2">
                            <Loader2 className="w-4 h-4 animate-spin text-[#B85A32]" />
                            <span>Đang đối chiếu Danh bạ Google với tài khoản An Niên...</span>
                          </div>
                        ) : (
                          <>
                            {locketGoogleContacts.filter((c) => Boolean(c.matchedUser)).length >
                            0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {locketGoogleContacts
                                  .filter((c) => Boolean(c.matchedUser))
                                  .map((entry) => {
                                    const matched = entry.matchedUser!;
                                    const isPicked = selectedRecipient?.uid === matched.uid;
                                    return (
                                      <button
                                        key={entry.resourceName}
                                        type="button"
                                        onClick={() =>
                                          setSelectedRecipient({
                                            uid: matched.uid,
                                            displayName: matched.displayName || entry.displayName,
                                            avatar: matched.photoUrl || entry.photoUrl,
                                            source: 'google_contacts',
                                          })
                                        }
                                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                                          isPicked
                                            ? 'bg-[#3D6B59] text-white border-[#3D6B59]'
                                            : 'bg-[#FFFDFA] text-[#1F1C19] border-[#DDD4C6] hover:border-[#B85A32]'
                                        }`}
                                      >
                                        <span>{matched.displayName || entry.displayName}</span>
                                        {matched.role === 'senior' && (
                                          <span
                                            className={`text-[10px] font-extrabold ${
                                              isPicked ? 'text-[#D6F5E3]' : 'text-[#B85A32]'
                                            }`}
                                          >
                                            · Ông Bà
                                          </span>
                                        )}
                                      </button>
                                    );
                                  })}
                              </div>
                            ) : null}

                            {locketContactsError && (
                              <p className="text-[11px] text-[#9D4925] bg-[#FDF2EC] border border-[#ECCAB9] rounded-lg px-2.5 py-2 leading-snug">
                                {locketContactsError}
                              </p>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleLoadLocketGoogleContacts()}
                              className="min-h-[36px] px-3 rounded-lg bg-[#FFFDFA] hover:bg-[#F3ECE0] border border-[#DDD4C6] text-[#1F1C19] text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-[#B85A32]" />
                              <span>
                                {contactsAccessToken
                                  ? 'Tải lại Danh bạ Google'
                                  : 'Kết nối & Chọn từ Danh bạ Google'}
                              </span>
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Real photo capture & high-speed compressed upload */}
                <div>
                  {compressingPhoto ? (
                    <div className="rounded-xl border border-[#E5DDD0] bg-[#FAF6EE] py-8 px-4 flex flex-col items-center justify-center gap-2 text-center">
                      <Loader2 className="w-6 h-6 animate-spin text-[#B85A32]" />
                      <p className="text-xs font-bold text-[#1F1C19]">
                        Đang nén ảnh siêu nhẹ để đồng bộ tức thì...
                      </p>
                    </div>
                  ) : selectedPhotoUrl ? (
                    <div className="relative aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#EFE9DF] border border-[#E5DDD0]">
                      <SafeImage
                        src={selectedPhotoUrl}
                        alt="Ảnh gia đình tải lên"
                        className="w-full h-full object-cover"
                      />
                      {recordedVoice && (
                        <div className="absolute top-2.5 left-2.5 bg-[#1F1C19]/85 backdrop-blur-xs text-white text-[11px] font-bold px-2.5 py-1 rounded-lg flex items-center gap-1.5">
                          <Mic className="w-3.5 h-3.5 text-[#D8B986]" />
                          <span className="tabular-nums">
                            Đính kèm Voice · {recordedVoice.durationSec}s
                          </span>
                        </div>
                      )}
                      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                        <label className="cursor-pointer bg-[#1F1C19]/75 hover:bg-[#1F1C19]/90 text-white text-xs font-semibold px-3 py-1.5 rounded-lg flex items-center gap-1.5">
                          <Upload className="w-3.5 h-3.5" />
                          <span>Đổi ảnh</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handlePhotoUpload}
                            className="hidden"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setSelectedPhotoUrl('')}
                          className="bg-[#1F1C19]/75 hover:bg-[#B92B27] text-white p-1.5 rounded-lg transition-colors"
                          aria-label="Xóa ảnh đã chọn"
                          title="Xóa ảnh"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="cursor-pointer flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#DFBFA9] hover:border-[#B85A32] bg-[#FDF5EE] hover:bg-[#F9EAE0] px-3 py-5 text-center transition-colors">
                        <div className="w-10 h-10 rounded-full bg-[#B85A32] text-white flex items-center justify-center shadow-2xs">
                          <Camera className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-extrabold text-[#1F1C19]">
                            Chụp ảnh ngay
                          </p>
                          <p className="text-[11px] text-[#8B7355] mt-0.5">
                            Mở camera gửi tức thì
                          </p>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>

                      <label className="cursor-pointer flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#DDD4C6] hover:border-[#B85A32] bg-[#FAF6EE] hover:bg-[#F8ECE5]/60 px-3 py-5 text-center transition-colors">
                        <div className="w-10 h-10 rounded-full bg-[#FFFDFA] border border-[#E5DDD0] flex items-center justify-center text-[#B85A32] shadow-2xs">
                          <Upload className="w-5 h-5" />
                        </div>
                        <div>
                          <p className="text-xs font-extrabold text-[#1F1C19]">
                            Chọn từ thư viện
                          </p>
                          <p className="text-[11px] text-[#8B7355] mt-0.5">
                            Tự nén siêu nhẹ &lt; 180KB
                          </p>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {appMode === 'demo' ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-[#5A534B]">Người gửi:</span>
                    <div className="flex gap-1.5 p-1 bg-[#EFE9DF] rounded-xl">
                      <button
                        type="button"
                        onClick={() => setSenderChoice('buu')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors max-w-[150px] truncate ${
                          senderChoice === 'buu'
                            ? 'bg-[#FFFDFA] text-[#1F1C19] shadow-xs'
                            : 'text-[#5A534B]'
                        }`}
                      >
                        {activeFamilyName}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSenderChoice('an')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                          senderChoice === 'an'
                            ? 'bg-[#FFFDFA] text-[#1F1C19] shadow-xs'
                            : 'text-[#5A534B]'
                        }`}
                      >
                        Cháu Ân
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#5A534B]">Người gửi:</span>
                    <span className="font-extrabold text-[#1F1C19] truncate">
                      {activeFamilyName}
                    </span>
                  </div>
                )}

                {/* Family Voice Message Recorder */}
                <div className="rounded-xl bg-[#FAF6EE] border border-[#E5DDD0] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Mic className="w-4 h-4 text-[#B85A32] shrink-0" />
                      <span className="text-xs font-extrabold text-[#1F1C19] truncate">
                        Gửi voice của {resolvedSenderName}
                      </span>
                    </div>
                    <span className="text-[11px] font-medium text-[#8B7355]">
                      Nghe trực tiếp trên Locket
                    </span>
                  </div>

                  {isRecordingVoice ? (
                    <div className="rounded-xl bg-[#FBF0EF] border border-[#E8C5C1] p-2.5 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <MotionWaveBars variant="recording" />
                        <span className="text-xs font-extrabold text-[#B92B27] tabular-nums">
                          Đang thu · {formatSecClock(voiceRecordSec)}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={cancelFamilyVoiceRecord}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FFFDFA] text-[#5A534B] border border-[#DDD4C6] text-xs font-bold"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={stopFamilyVoiceRecord}
                          className="px-3 py-1.5 rounded-lg bg-[#B92B27] text-white text-xs font-bold flex items-center gap-1"
                        >
                          <Square className="w-3 h-3 fill-current" />
                          <span>Dừng &amp; Lưu</span>
                        </button>
                      </div>
                    </div>
                  ) : isTranscribingVoice ? (
                    <div className="rounded-xl bg-[#FFFDFA] border border-[#E5DDD0] px-3 py-2.5 flex items-center justify-center gap-2 text-xs font-semibold text-[#5A534B]">
                      <Loader2 className="w-4 h-4 animate-spin text-[#B85A32]" />
                      <span>Đang lưu đoạn voice &amp; chuyển lời nói thành chữ...</span>
                    </div>
                  ) : recordedVoice ? (
                    <div className="rounded-xl bg-[#EEF4F1] border border-[#C9DDD3] p-2.5 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleToggleVoicePreview}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-2 transition-colors ${
                          isPlayingVoicePreview
                            ? 'bg-[#1F1C19] text-white'
                            : 'bg-[#3D6B59] text-white hover:bg-[#2F5747]'
                        }`}
                      >
                        {isPlayingVoicePreview ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Đang phát...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span className="tabular-nums">
                              Nghe thử ({recordedVoice.durationSec}s)
                            </span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={startFamilyVoiceRecord}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FFFDFA] border border-[#C9DDD3] text-xs font-bold text-[#3D6B59] hover:bg-[#E2EFE8]"
                        >
                          Thu lại
                        </button>
                        <button
                          type="button"
                          onClick={clearRecordedVoice}
                          className="p-1.5 rounded-lg bg-[#FFFDFA] border border-[#E5DDD0] text-[#8B7355] hover:text-[#B92B27]"
                          aria-label="Xóa đoạn voice"
                          title="Xóa đoạn voice"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={startFamilyVoiceRecord}
                        className="w-full min-h-[44px] rounded-xl bg-[#F8ECE5] hover:bg-[#F2DFD3] border border-[#E6C5B3] text-[#9D4925] text-xs font-extrabold flex items-center justify-center gap-2 transition-colors active:scale-[0.99]"
                      >
                        <Mic className="w-4 h-4 shrink-0" />
                        <span>
                          Bấm ghi âm giọng {resolvedSenderName}
                        </span>
                      </button>

                      {micUnavailableHint && (
                        <div className="rounded-lg bg-[#FFFDFA] border border-[#E5DDD0] p-2.5 flex items-center justify-between gap-2">
                          <p className="text-[11px] text-[#5A534B] leading-snug">
                            Trình duyệt chưa mở micro. Bạn có thể tạo nhanh voice từ lời nhắn:
                          </p>
                          <button
                            type="button"
                            onClick={handleGenerateSampleVoice}
                            disabled={generatingSampleVoice}
                            className="px-2.5 py-1.5 rounded-lg bg-[#1F1C19] text-white text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-60"
                          >
                            {generatingSampleVoice ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Volume2 className="w-3 h-3" />
                            )}
                            <span>Tạo voice</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <textarea
                    value={caption}
                    onChange={(e) => setCaption(e.target.value)}
                    rows={3}
                    placeholder={`Viết lời nhắn ấm áp cho ${elderShortName} (hoặc tự động điền khi bạn ghi âm)...`}
                    className="w-full rounded-xl border border-[#DDD4C6] bg-[#FAF6EE] px-3.5 py-2.5 text-sm text-[#1F1C19] placeholder:text-[#8E867B] focus:outline-none focus:border-[#B85A32]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CAPTIONS.map((text, idx) => (
                      <button
                        type="button"
                        key={idx}
                        onClick={() => setCaption(text)}
                        className="text-left text-xs text-[#5A534B] bg-[#EFE9DF] hover:bg-[#E5DDD0] px-2.5 py-1.5 rounded-lg transition-colors"
                      >
                        Gợi ý {idx + 1}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Family Option: Mark photo as Favorite Keepsake on send */}
                <button
                  type="button"
                  onClick={() => setMarkNewLocketFavorite((v) => !v)}
                  aria-pressed={markNewLocketFavorite}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-3 transition-colors ${
                    markNewLocketFavorite
                      ? 'bg-[#FCECEF] border-[#D83A52]/45 text-[#9E1F35]'
                      : 'bg-[#FAF6EE] border-[#E5DDD0] text-[#4A433C] hover:border-[#D83A52]/35'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Heart
                      className={`w-4 h-4 shrink-0 ${
                        markNewLocketFavorite
                          ? 'fill-[#D83A52] text-[#D83A52]'
                          : 'text-[#B85A32]'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold leading-tight truncate">
                        Đánh dấu là Kỷ niệm yêu thích
                      </p>
                      <p className="text-[11px] opacity-80 leading-tight mt-0.5 truncate">
                        Tự động chuyển thẳng vào mục Kỷ niệm đã lưu của Ông Bà
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                      markNewLocketFavorite ? 'text-[#D83A52]' : 'text-[#8B7355]'
                    }`}
                  >
                    {markNewLocketFavorite ? 'Đang bật' : 'Tắt'}
                  </span>
                </button>

                <button
                  type="submit"
                  disabled={isRecordingVoice || isTranscribingVoice || compressingPhoto}
                  className="w-full min-h-[48px] rounded-xl bg-[#B85A32] hover:bg-[#9D4925] disabled:opacity-60 active:scale-[0.99] transition-all text-white text-sm font-bold flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    {recordedVoice
                      ? `Đẩy ảnh & Voice tức thì → ${activeLocketTargetLabel}`
                      : `Đẩy Locket tức thì → ${activeLocketTargetLabel}`}
                  </span>
                </button>
              </form>

              {/* Recently sent Locket moments with live read status, real-time 'Ông Bà đã thích' & instant Elder voice replies */}
              {locketPosts.length > 0 && (
                <section className="card-elevated rounded-2xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#1F1C19]">
                      Locket đã gửi gần đây
                    </h3>
                    <div className="flex items-center gap-1 p-0.5 bg-[#EFE9DF] rounded-lg">
                      <button
                        type="button"
                        onClick={() => setLocketHistoryFilter('all')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors whitespace-nowrap tabular-nums ${
                          locketHistoryFilter === 'all'
                            ? 'bg-[#1F1C19] text-white shadow-2xs'
                            : 'text-[#5A534B] hover:text-[#1F1C19]'
                        }`}
                      >
                        Tất cả ({locketPosts.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setLocketHistoryFilter('favorites')}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap tabular-nums ${
                          locketHistoryFilter === 'favorites'
                            ? 'bg-[#D83A52] text-white shadow-2xs'
                            : 'text-[#5A534B] hover:text-[#1F1C19]'
                        }`}
                      >
                        <Heart
                          className={`w-3 h-3 shrink-0 ${
                            locketHistoryFilter === 'favorites'
                              ? 'fill-white text-white'
                              : 'text-[#D83A52]'
                          }`}
                        />
                        <span>Yêu thích ({favoriteLocketPosts.length})</span>
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const visibleSentPosts =
                      locketHistoryFilter === 'favorites'
                        ? favoriteLocketPosts.slice(0, 8)
                        : locketPosts.slice(0, 6);

                    if (visibleSentPosts.length === 0) {
                      return (
                        <div className="rounded-xl bg-[#FAF6EE] border border-[#E5DDD0] p-4 text-center space-y-1">
                          <p className="text-xs font-bold text-[#1F1C19]">
                            Chưa có ảnh Locket yêu thích nào
                          </p>
                          <p className="text-[11px] text-[#5A534B]">
                            Khi Ông Bà bấm thả tim hoặc bạn đánh dấu ảnh đẹp, kỷ niệm sẽ hiện ngay tại đây.
                          </p>
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-2.5">
                        {visibleSentPosts.map((post) => {
                          const isPlayingSent = playingSentPostId === post.id;
                          const latestReply = post.replies?.[0];
                          return (
                            <div
                              key={post.id}
                              className="p-2.5 rounded-xl bg-[#FAF6EE] border border-[#E5DDD0] space-y-2.5"
                            >
                              <div className="flex items-start gap-3">
                                <div className="w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-[#E5DDD0]">
                                  <SafeImage
                                    src={resolveLocketPostPhoto(post)}
                                    alt={post.senderName}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                                <div className="flex-1 min-w-0 space-y-1">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-[#1F1C19] truncate">
                                      {post.senderName} · {post.createdAt}
                                    </span>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleLocketFavorite(
                                            post.id,
                                            'family',
                                            resolvedSenderName
                                          )
                                        }
                                        aria-pressed={Boolean(post.isFavorite)}
                                        title={
                                          post.isFavorite
                                            ? 'Bỏ đánh dấu ảnh đẹp'
                                            : 'Đánh dấu ảnh đẹp vào Kỷ niệm Ông Bà'
                                        }
                                        className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors ${
                                          post.isFavorite
                                            ? 'bg-[#FCECEF] text-[#C8324B] border border-[#D83A52]/35'
                                            : 'bg-white text-[#5A534B] border border-[#DDD4C6] hover:border-[#D83A52]/40'
                                        }`}
                                      >
                                        <Heart
                                          className={`w-3 h-3 shrink-0 ${
                                            post.isFavorite
                                              ? 'fill-[#D83A52] text-[#D83A52]'
                                              : 'text-[#8B7355]'
                                          }`}
                                        />
                                        <span>{post.isFavorite ? 'Đã lưu' : 'Lưu đẹp'}</span>
                                      </button>

                                      {post.voiceAudioUrl && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handlePlaySentPostVoice(post.id, post.voiceAudioUrl)
                                          }
                                          className={`min-h-[30px] px-2 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors ${
                                            isPlayingSent
                                              ? 'bg-[#1F1C19] text-white'
                                              : 'bg-[#F8ECE5] text-[#9D4925] border border-[#E6C5B3]'
                                          }`}
                                        >
                                          {isPlayingSent ? (
                                            <Square className="w-3 h-3 fill-current" />
                                          ) : (
                                            <Volume2 className="w-3 h-3" />
                                          )}
                                          <span className="tabular-nums">
                                            {isPlayingSent
                                              ? 'Đang phát'
                                              : `Voice ${post.voiceDurationSec ?? 3}s`}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <p className="text-xs text-[#4A433C] line-clamp-2 leading-snug">
                                    {post.caption}
                                  </p>

                                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 pt-0.5 text-[11px]">
                                    {post.isFavorite && (
                                      <span
                                        className={`inline-flex items-center gap-1 font-extrabold tabular-nums ${
                                          post.favoritedByRole === 'senior'
                                            ? 'text-[#C8324B]'
                                            : 'text-[#B85A32]'
                                        }`}
                                      >
                                        <Heart className="w-3.5 h-3.5 fill-current shrink-0" />
                                        <span>
                                          {post.favoritedByRole === 'senior'
                                            ? `${post.favoritedByName || 'Ông Bà'} đã thích${
                                                post.favoritedAtLabel
                                                  ? ` · ${post.favoritedAtLabel}`
                                                  : ''
                                              }`
                                            : `Gia đình đã lưu kỷ niệm${
                                                post.favoritedAtLabel
                                                  ? ` · ${post.favoritedAtLabel}`
                                                  : ''
                                              }`}
                                        </span>
                                      </span>
                                    )}

                                    {post.isLiveSync && (
                                      <>
                                        <span className="font-semibold text-[#8B7355]">
                                          {post.deliveryMode === 'two_accounts'
                                            ? `Tới: ${post.recipientName || 'Ông Bà'}`
                                            : 'Chung 1 tài khoản'}
                                        </span>
                                        {post.seenByRecipientAtMs &&
                                        post.seenByRecipientAtMs > 0 ? (
                                          <span className="inline-flex items-center gap-1 font-bold text-[#2E7D32] tabular-nums">
                                            <CheckCheck className="w-3.5 h-3.5 shrink-0" />
                                            <span>
                                              Ông Bà đã xem lúc{' '}
                                              {post.seenByRecipientLabel || 'vừa xong'}
                                            </span>
                                          </span>
                                        ) : (
                                          <span className="inline-flex items-center gap-1 font-semibold text-[#7D756B]">
                                            <Check className="w-3.5 h-3.5 shrink-0" />
                                            <span>Đã đẩy tức thì · Chờ Ông Bà mở xem</span>
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* Real-time Elder voice reply playback right on the sent Locket card */}
                              {latestReply && (
                                <div className="rounded-lg bg-[#EEF6F0] border border-[#C9DFCE] px-2.5 py-2 flex items-center justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-extrabold text-[#2E7D32] truncate">
                                      {latestReply.senderName} trả lời · {latestReply.createdAt}
                                    </p>
                                    <p className="text-xs text-[#231F1C] line-clamp-2 leading-snug mt-0.5">
                                      “{latestReply.transcript}”
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => void handlePlayVoiceReply(latestReply)}
                                    className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors ${
                                      playingReplyId === latestReply.id
                                        ? 'bg-[#1F1C19] text-white'
                                        : 'bg-[#2E7D32] hover:bg-[#256628] text-white'
                                    }`}
                                  >
                                    {playingReplyId === latestReply.id ? (
                                      <Square className="w-3 h-3 fill-current" />
                                    ) : (
                                      <Volume2 className="w-3.5 h-3.5" />
                                    )}
                                    <span className="tabular-nums">
                                      {playingReplyId === latestReply.id
                                        ? 'Đang phát'
                                        : `Nghe (${latestReply.durationSec}s)`}
                                    </span>
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </section>
              )}
            </div>

            {/* Right 5 Cols on Desktop: Add Reminder Form */}
            <form
              onSubmit={handleAddReminder}
              className={`card-elevated rounded-2xl p-4 space-y-3.5 ${
                isDesktopLayout ? 'lg:col-span-5' : ''
              }`}
            >
              <div>
                <h2 className="text-base font-extrabold text-[#1F1C19] flex items-center gap-2">
                  <CalendarPlus className="w-5 h-5 text-[#3D6B59]" />
                  <span>Thêm lịch nhắc giờ mới</span>
                </h2>
                <p className="text-xs text-[#5A534B] mt-0.5">
                  Lưu lịch nhắc uống thuốc, sinh hoạt vào tài khoản gia đình
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-[#5A534B] mb-1">
                    Giờ nhắc
                  </label>
                  <input
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-[#DDD4C6] bg-[#FAF6EE] px-2.5 text-sm font-bold tabular-nums focus:outline-none focus:border-[#3D6B59]"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-[#5A534B] mb-1">
                    Phân loại
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 bg-[#EFE9DF] rounded-xl min-h-[44px]">
                    {(
                      [
                        { id: 'medicine', label: 'Thuốc' },
                        { id: 'activity', label: 'Vận động' },
                        { id: 'meal', label: 'Ăn uống' },
                      ] as const
                    ).map((cat) => (
                      <button
                        type="button"
                        key={cat.id}
                        onClick={() => setRemCategory(cat.id)}
                        className={`rounded-lg text-xs font-bold transition-colors ${
                          remCategory === cat.id
                            ? 'bg-[#FFFDFA] text-[#1F1C19] shadow-xs'
                            : 'text-[#5A534B]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5A534B] mb-1">
                  Nội dung nhắc việc
                </label>
                <input
                  type="text"
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="VD: Uống trà gừng ấm & tập thở 10 phút"
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD4C6] bg-[#FAF6EE] px-3 text-sm focus:outline-none focus:border-[#3D6B59]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#5A534B] mb-1">
                  Ghi chú thêm (không bắt buộc)
                </label>
                <input
                  type="text"
                  value={remNote}
                  onChange={(e) => setRemNote(e.target.value)}
                  placeholder="VD: Gói thuốc để ngăn trên bàn trà"
                  className="w-full min-h-[44px] rounded-xl border border-[#DDD4C6] bg-[#FAF6EE] px-3 text-sm focus:outline-none focus:border-[#3D6B59]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[48px] rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] active:scale-[0.99] transition-all text-white text-sm font-bold flex items-center justify-center gap-2"
              >
                <Clock className="w-4 h-4" />
                <span>Lưu lịch nhắc mới</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 3: BOOK A COMPANION + LIVE TRACKING & HISTORY */}
        {tab === 'booking' && (
          <div className="space-y-4">
            {/* Full-Width 2-Segment Sub-Tab Switcher + Manual Schedule Refresh */}
            <div className="flex items-center gap-2">
              <div
                role="tablist"
                aria-label="Mục con Bạn đồng hành"
                className="flex-1 grid grid-cols-2 gap-1 p-1 bg-[#EFE9DF] rounded-2xl"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingSubTab === 'new'}
                  onClick={() => setBookingSubTab('new')}
                  className={`relative min-h-[44px] px-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
                    bookingSubTab === 'new'
                      ? 'text-[#1F1C19]'
                      : 'text-[#5A534B] hover:text-[#1F1C19]'
                  }`}
                >
                  {bookingSubTab === 'new' && (
                    <motion.span
                      layoutId="family-booking-subtab-bg"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-[#FFFDFA] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">Đặt lịch mới</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={bookingSubTab === 'track'}
                  onClick={() => setBookingSubTab('track')}
                  className={`relative min-h-[44px] px-2 rounded-xl text-xs font-extrabold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    bookingSubTab === 'track'
                      ? 'text-[#1F1C19]'
                      : 'text-[#5A534B] hover:text-[#1F1C19]'
                  }`}
                >
                  {bookingSubTab === 'track' && (
                    <motion.span
                      layoutId="family-booking-subtab-bg"
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-xl bg-[#FFFDFA] shadow-xs"
                      aria-hidden="true"
                    />
                  )}
                  <span className="relative z-10">Theo dõi &amp; Lịch sử</span>
                  {activeHouseholdShiftsCount > 0 && (
                    <span className="relative z-10 min-w-[18px] h-[18px] px-1 rounded-full bg-[#3D6B59] text-white text-[10px] font-extrabold flex items-center justify-center leading-none tabular-nums">
                      {activeHouseholdShiftsCount}
                    </span>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => void refreshAppData('schedule')}
                disabled={isScheduleLoading}
                aria-label="Làm mới lịch đồng hành"
                title="Làm mới lịch đồng hành"
                className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#FFFDFA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-[#1F1C19] flex items-center justify-center disabled:opacity-60 transition-colors shrink-0"
              >
                <RefreshCw
                  className={`w-4 h-4 text-[#B85A32] ${
                    isScheduleLoading ? 'animate-spin' : ''
                  }`}
                />
              </button>
            </div>

            <SkeletonContentSwap
              isLoading={isScheduleLoading}
              skeleton={
                <ScheduleSkeleton
                  variant="family"
                  ariaLabel="Đang tải lịch đặt và theo dõi Bạn đồng hành"
                />
              }
              contentKey="family-schedule"
              className="space-y-4"
            >
              <AnimatedTabPanel
                tabKey={bookingSubTab}
                tabOrder={BOOKING_SUBTAB_ORDER}
                className="space-y-4"
              >
                {bookingSubTab === 'track' ? (
                  <FamilyBookingTrackerTab
                    isDesktopLayout={isDesktopLayout}
                    shifts={shifts}
                    companions={companions}
                    payments={payments}
                    reports={reports}
                    elderLocationText={elderLocationText}
                    onOpenReceipt={(paymentId) => setActiveReceiptId(paymentId)}
                    onQuickRebook={handleQuickRebook}
                    onGoToBookNew={() => setBookingSubTab('new')}
                    onCopySuccess={(label) => showToast(`Đã sao chép ${label}`, 'safe')}
                  />
                ) : (
                  <div
                    className={
                      isDesktopLayout
                        ? 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'
                        : 'space-y-4'
                    }
                  >
                    {/* Left 5 Cols on Desktop: Booking Configuration (Quota, Duration/Packages, Activities/Time, Policy) */}
                    <div className={isDesktopLayout ? 'lg:col-span-5 space-y-4' : 'space-y-4'}>
                      {/* Weekly 2h Free Senior Habit Quota Card + Mode Toggle */}
                      <section className="rounded-2xl bg-[#EEF4F1] border border-[#C9DDD3] p-4 space-y-3">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[#3D6B59] text-white flex items-center justify-center shrink-0 mt-0.5">
                              <Gift className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-extrabold text-[#284E3F]">
                                Ưu đãi {weeklyQuota.seniorFreeHoursLimit} giờ miễn phí mỗi tuần
                              </p>
                              <p className="text-[11px] text-[#456356] leading-snug mt-0.5">
                                Tạo thói quen đồng hành cho {elderShortName} · Miễn phí 0đ &amp; An Niên tài trợ bảo hiểm 2.000đ.
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-extrabold text-[#3D6B59] tabular-nums whitespace-nowrap shrink-0">
                            Còn {weeklyQuota.seniorFreeHoursRemaining}/{weeklyQuota.seniorFreeHoursLimit}h
                          </span>
                        </div>

                        <div className="h-2 w-full rounded-full bg-[#D6E5DD] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#3D6B59] transition-all duration-300"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (weeklyQuota.seniorFreeHoursRemaining /
                                    weeklyQuota.seniorFreeHoursLimit) *
                                    100
                                )
                              )}%`,
                            }}
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-1.5 bg-[#E0EDE6] p-1 rounded-xl">
                          <button
                            type="button"
                            disabled={weeklyQuota.seniorFreeHoursRemaining < 1}
                            onClick={() => handleBookingModeChange('free_weekly')}
                            className={`min-h-[44px] px-2 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap disabled:opacity-45 ${
                              isUsingFreeQuota
                                ? 'bg-[#3D6B59] text-white shadow-2xs'
                                : 'text-[#284E3F]'
                            }`}
                          >
                            {weeklyQuota.seniorFreeHoursRemaining >= 1
                              ? `Dùng miễn phí (còn ${weeklyQuota.seniorFreeHoursRemaining}h)`
                              : 'Đã dùng hết 2h tuần này'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleBookingModeChange('paid')}
                            className={`min-h-[44px] px-2 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                              !isUsingFreeQuota
                                ? 'bg-[#FFFDFA] text-[#1F1C19] shadow-2xs'
                                : 'text-[#284E3F]'
                            }`}
                          >
                            Đặt ca trả phí (120k/h)
                          </button>
                        </div>
                      </section>

                      <section className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-sm font-extrabold text-[#1F1C19]">
                            {isUsingFreeQuota
                              ? '1. Chọn thời lượng suất miễn phí'
                              : '1. Chọn thời lượng & gói dịch vụ'}
                          </h2>
                          <span className="text-[11px] font-bold text-[#3D6B59] tabular-nums whitespace-nowrap">
                            {isUsingFreeQuota
                              ? '0đ · Tài trợ BH'
                              : `${PRICING_CONFIG.hourlyRate.toLocaleString('vi-VN')}đ/giờ`}
                          </span>
                        </div>

                        {/* Flexible 1h | 2h | 3h Duration Segmented Picker */}
                        <div className="bg-[#FFFDFA] rounded-2xl p-3.5 border border-[#E5DDD0] space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-[#1F1C19]">
                              Thời lượng mỗi buổi
                            </span>
                            <span className="text-[11px] font-semibold text-[#5A534B] tabular-nums">
                              120k/giờ · Đồng giá mọi hạng
                            </span>
                          </div>
                          <div
                            className="grid grid-cols-3 gap-1.5 bg-[#EFE9DF] p-1 rounded-xl"
                            role="radiogroup"
                            aria-label="Chọn thời lượng mỗi buổi"
                          >
                            {ALLOWED_SESSION_DURATIONS.map((hours) => {
                              const active = selectedDurationHours === hours;
                              const freeEligible =
                                bookingMode === 'free_weekly' &&
                                hours <= weeklyQuota.seniorFreeHoursRemaining &&
                                hours <= PRICING_CONFIG.weeklyFreeSeniorHours;
                              const servicePriceK = (hours * PRICING_CONFIG.hourlyRate) / 1000;
                              return (
                                <button
                                  key={hours}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  onClick={() => handleDurationChange(hours)}
                                  className={`relative min-h-[48px] px-2 py-1.5 rounded-lg text-center transition-colors ${
                                    active ? 'text-[#1F1C19]' : 'text-[#5A534B] hover:text-[#1F1C19]'
                                  }`}
                                >
                                  {active && (
                                    <motion.span
                                      layoutId="family-duration-pill"
                                      transition={SPRING_SNAPPY}
                                      className="absolute inset-0 rounded-lg bg-[#FFFDFA] shadow-xs border border-[#E5DDD0]"
                                      aria-hidden="true"
                                    />
                                  )}
                                  <span className="relative z-10 block text-xs font-extrabold whitespace-nowrap tabular-nums">
                                    {hours} giờ
                                  </span>
                                  <span
                                    className={`relative z-10 block text-[10.5px] font-bold whitespace-nowrap tabular-nums mt-0.5 ${
                                      freeEligible
                                        ? 'text-[#3D6B59]'
                                        : active
                                          ? 'text-[#B85A32]'
                                          : 'text-[#8B7355]'
                                    }`}
                                  >
                                    {freeEligible ? '0đ (Ưu đãi)' : `${servicePriceK}k + 2k BH`}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {bookingMode === 'free_weekly' && (
                            <p className="text-[11px] text-[#456356] leading-snug">
                              Hạn mức miễn phí tối đa 2 giờ/tuần (chọn 1 giờ hoặc 2 giờ). Chọn 3 giờ sẽ tự chuyển sang ca trả phí 120k/giờ.
                            </p>
                          )}
                        </div>

                        {isUsingFreeQuota ? (
                          <div className="bg-[#FFFDFA] rounded-2xl p-3.5 border border-[#C9DDD3] space-y-1.5 text-xs">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#5A534B]">
                                Phí dịch vụ đồng hành ({selectedDurationHours} giờ miễn phí)
                              </span>
                              <span className="font-extrabold text-[#3D6B59] tabular-nums shrink-0">
                                Miễn phí (0đ)
                              </span>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[#3D6B59] font-semibold flex items-center gap-1">
                                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                <span>Bảo hiểm mini an toàn (2.000đ)</span>
                              </span>
                              <span className="font-bold text-[#3D6B59] tabular-nums shrink-0">
                                An Niên tài trợ (0đ)
                              </span>
                            </div>
                            <div className="pt-1.5 border-t border-[#EFE9DF] flex items-center justify-between gap-2">
                              <span className="font-extrabold text-[#1F1C19]">
                                Tổng thanh toán (không cần quét QR)
                              </span>
                              <span className="font-extrabold text-[#3D6B59] tabular-nums text-sm shrink-0">
                                0đ
                              </span>
                            </div>
                            <p className="text-[11px] text-[#456356] pt-0.5 tabular-nums">
                              Sau buổi này còn{' '}
                              <strong>
                                {Math.max(0, weeklyQuota.seniorFreeHoursRemaining - selectedDurationHours)}h
                              </strong>{' '}
                              miễn phí trong tuần.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div className="grid grid-cols-2 gap-2.5">
                              {monthlyPackages.map((pkg) => {
                                const active = selectedPackageId === pkg.id;
                                return (
                                  <button
                                    type="button"
                                    key={pkg.id}
                                    onClick={() => setSelectedPackageId(pkg.id)}
                                    className={`text-left rounded-2xl p-3.5 border-2 transition-all ${
                                      active
                                        ? 'bg-[#F8ECE5]/70 border-[#B85A32]'
                                        : 'bg-[#FFFDFA] border-[#E5DDD0] hover:border-[#D4C8B8]'
                                    }`}
                                  >
                                    <p className="text-sm font-extrabold text-[#1F1C19]">{pkg.name}</p>
                                    <p className="text-lg font-extrabold text-[#B85A32] mt-1 tabular-nums">
                                      {pkg.totalWithInsurance.toLocaleString('vi-VN')}đ
                                    </p>
                                    <p className="text-[11px] text-[#5A534B] mt-0.5 leading-snug">
                                      {pkg.frequency}
                                    </p>
                                    <p className="text-[10.5px] font-semibold text-[#3D6B59] mt-1 tabular-nums">
                                      Dịch vụ {pkg.price.toLocaleString('vi-VN')}đ + BH mini{' '}
                                      {pkg.insuranceTotal.toLocaleString('vi-VN')}đ
                                    </p>
                                  </button>
                                );
                              })}
                            </div>

                            {/* Transparent per-session pricing + mini insurance card */}
                            <div className="bg-[#FFFDFA] rounded-2xl p-3.5 border border-[#E5DDD0] space-y-1.5 text-xs">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#5A534B]">
                                  Đơn giá dịch vụ ({selectedDurationHours} giờ × 120.000đ)
                                </span>
                                <span className="font-bold text-[#1F1C19] tabular-nums shrink-0">
                                  {sessionPricing.serviceAmountPerSession.toLocaleString('vi-VN')}đ
                                </span>
                              </div>
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-[#3D6B59] font-semibold flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span>Bảo hiểm mini an toàn chuyến đi</span>
                                </span>
                                <span className="font-bold text-[#3D6B59] tabular-nums shrink-0">
                                  +{sessionPricing.insuranceFeePerSession.toLocaleString('vi-VN')}đ/buổi
                                </span>
                              </div>
                              <div className="pt-1.5 border-t border-[#EFE9DF] flex items-center justify-between gap-2">
                                <span className="font-extrabold text-[#1F1C19]">
                                  Tổng thanh toán mỗi buổi (đã gồm BH)
                                </span>
                                <span className="font-extrabold text-[#B85A32] tabular-nums shrink-0">
                                  {sessionPricing.familyTotalPerSession.toLocaleString('vi-VN')}đ/buổi
                                </span>
                              </div>
                              <p className="text-[10.5px] text-[#8B7355] pt-0.5 tabular-nums">
                                Gia đình luôn trả đồng giá 120k/giờ dù chọn CTV hạng nào · Thù lao CTV tự
                                tăng theo 5 hạng mức (Đồng 40% → Kim Cương 70%, 48k–84k/h).
                              </p>
                            </div>
                          </>
                        )}
                      </section>

                      <section className="card-elevated rounded-2xl p-4 space-y-3.5">
                        <div>
                          <h2 className="text-sm font-extrabold text-[#1F1C19] mb-2">
                            2. Hoạt động mong muốn cùng Ông
                          </h2>
                          <div className="flex flex-wrap gap-2">
                            {BOOKING_ACTIVITIES.map((act) => {
                              const checked = selectedActivities.includes(act);
                              return (
                                <button
                                  type="button"
                                  key={act}
                                  onClick={() => toggleActivity(act)}
                                  className={`px-3 py-2 rounded-xl text-xs font-bold transition-colors border ${
                                    checked
                                      ? 'bg-[#1F1C19] text-white border-[#1F1C19]'
                                      : 'bg-[#FAF6EE] text-[#5A534B] border-[#E5DDD0] hover:border-[#B85A32]/50'
                                  }`}
                                >
                                  {act}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#EFE9DF]">
                          <div>
                            <label className="block text-xs font-semibold text-[#5A534B] mb-1">
                              Ngày hẹn đầu tiên
                            </label>
                            <select
                              value={selectedDateLabel}
                              onChange={(e) => setSelectedDateLabel(e.target.value)}
                              className="w-full min-h-[42px] rounded-xl border border-[#DDD4C6] bg-[#FAF6EE] px-2.5 text-xs font-bold text-[#1F1C19]"
                            >
                              <option value="Hôm nay">Hôm nay</option>
                              <option value="Ngày mai">Ngày mai</option>
                              <option value="Thứ Bảy">Thứ Bảy</option>
                              <option value="Chủ Nhật">Chủ Nhật</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#5A534B] mb-1">
                              Khung giờ ({selectedDurationHours} tiếng)
                            </label>
                            <select
                              value={selectedTimeRange}
                              onChange={(e) => setSelectedTimeRange(e.target.value)}
                              className="w-full min-h-[42px] rounded-xl border border-[#DDD4C6] bg-[#FAF6EE] px-2.5 text-xs font-bold text-[#1F1C19] tabular-nums"
                            >
                              {availableTimeRanges.map((slot) => (
                                <option key={slot} value={slot}>
                                  {slot}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </section>

                      {/* Mandatory Safety, Responsibility & Legal Agreement before booking */}
                      <SafetyPolicyAgreement
                        audience="family"
                        checked={familyPolicyAccepted}
                        onChange={(next) => {
                          setFamilyPolicyAccepted(next);
                          if (next) setFamilyPolicyError(false);
                        }}
                        highlightError={familyPolicyError}
                      />
                    </div>

                    {/* Right 7 Cols on Desktop: Verified Student Companions List */}
                    <section className={isDesktopLayout ? 'lg:col-span-7 space-y-3' : 'space-y-3'}>
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-extrabold text-[#1F1C19]">
                          3. Sinh viên đã xác minh
                        </h2>
                        <span className="text-xs text-[#3D6B59] font-semibold">
                          100% kiểm duyệt hồ sơ
                        </span>
                      </div>

                      {orderedCompanions.map((comp) => {
                        const justBooked = bookingConfirmId === comp.id;
                        const isQuickRebook = quickRebookCompanionId === comp.id;
                        const isPreferred = preferredCompanionId === comp.id || isQuickRebook;
                        const compTier = evaluateCtvTier(comp.totalHours, comp.rating).currentTier;
                        return (
                          <article
                            key={comp.id}
                            className={`rounded-2xl p-4 space-y-3 border transition-all ${
                              isPreferred
                                ? 'bg-[#FFFDFA] border-[#A6834B] shadow-[0_10px_26px_-14px_rgba(166,131,75,0.3)]'
                                : 'card-elevated'
                            }`}
                          >
                            {isPreferred && (
                              <p className="text-[11px] font-extrabold text-[#8C6830] flex items-center gap-1.5">
                                <Heart className="w-3.5 h-3.5 fill-[#A6834B] text-[#A6834B]" />
                                <span>
                                  {isQuickRebook
                                    ? 'Đã chọn từ lịch sử đặt · Sẵn sàng đặt lại nhanh'
                                    : 'Bạn đồng hành quen · Ưu tiên đặt lại cho tháng sau'}
                                </span>
                              </p>
                            )}

                            <div className="flex items-start gap-3">
                              <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 border border-[#E5DDD0]">
                                <SafeImage
                                  src={comp.avatar}
                                  alt={comp.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <h3 className="text-base font-extrabold text-[#1F1C19] truncate">
                                    {comp.name}
                                  </h3>
                                  <span className="text-xs font-bold text-[#1F1C19] flex items-center gap-1 shrink-0 tabular-nums">
                                    <Star className="w-3.5 h-3.5 fill-[#B85A32] text-[#B85A32]" />
                                    {comp.rating.toFixed(1)}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10.5px] font-extrabold leading-tight ${compTier.badgeBg} ${compTier.badgeText} ${compTier.badgeBorder}`}
                                  >
                                    {compTier.name}
                                  </span>
                                  <span className="text-[11px] font-semibold text-[#8B7355] tabular-nums">
                                    {comp.totalHours}h kinh nghiệm
                                  </span>
                                </div>
                                <p className="text-xs font-semibold text-[#5A534B] mt-1">
                                  {comp.university} · {comp.major}
                                </p>
                                <p className="text-xs text-[#3D6B59] font-semibold mt-1 flex items-center gap-1">
                                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">
                                    {comp.verifiedDocs.join(' · ')}
                                  </span>
                                </p>
                              </div>
                            </div>

                            <p className="text-xs text-[#5A534B] leading-relaxed">{comp.bio}</p>

                            <div className="flex items-center justify-between pt-2.5 border-t border-[#EFE9DF] gap-3">
                              <span className="text-xs text-[#5A534B] tabular-nums">
                                {comp.completedShifts} buổi · {comp.reviewCount} đánh giá
                              </span>
                              <button
                                type="button"
                                onClick={() => handleBookCompanion(comp.id)}
                                className={`min-h-[44px] px-4 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                                  justBooked
                                    ? 'bg-[#3D6B59] text-white'
                                    : isUsingFreeQuota
                                      ? 'bg-[#3D6B59] hover:bg-[#2F5747] text-white'
                                      : isPreferred
                                        ? 'bg-[#1F1C19] hover:bg-[#342E29] text-white'
                                        : 'bg-[#B85A32] hover:bg-[#9D4925] text-white'
                                }`}
                              >
                                {justBooked ? (
                                  <>
                                    <CheckCircle2 className="w-4 h-4" />
                                    <span>Đã đặt lịch</span>
                                  </>
                                ) : isUsingFreeQuota ? (
                                  <>
                                    <Gift className="w-4 h-4" />
                                    <span>Đặt miễn phí {selectedDurationHours}h (0đ)</span>
                                  </>
                                ) : (
                                  <>
                                    <QrCode className="w-4 h-4" />
                                    <span>
                                      {isPreferred
                                        ? `Đặt lại ${selectedDurationHours}h · QR`
                                        : `Đặt ${selectedDurationHours}h · QR`}
                                    </span>
                                  </>
                                )}
                              </button>
                            </div>
                          </article>
                        );
                      })}
                    </section>
                  </div>
                )}
              </AnimatedTabPanel>
            </SkeletonContentSwap>
          </div>
        )}

        {tab === 'chat' && <DirectChatHub currentRole="family" />}
        </AnimatedTabPanel>
        </div>
      </div>

      {/* Bottom Tab Bar (4 focused family care tabs — Mobile / Phone frame only) */}
      {!isDesktopLayout && (
      <nav
        aria-label="Điều hướng Con cháu"
        className="absolute inset-x-0 bottom-0 bg-[#FFFDFA]/95 backdrop-blur-md border-t border-[#E5DDD0] grid grid-cols-4 h-16 px-1"
      >
        <button
          type="button"
          onClick={() => setTab('dashboard')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'dashboard' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'dashboard' && (
            <motion.span
              layoutId="family-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-8 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <div className="relative">
            <Home className="w-5 h-5 stroke-[1.75]" />
            {dashboardAlertCount > 0 && (
              <span className="absolute -top-1 -right-2.5 min-w-[16px] px-1 rounded bg-[#B85A32] text-white text-[9px] font-bold leading-tight text-center tabular-nums">
                {dashboardAlertCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold whitespace-nowrap">Tổng quan</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('locket')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'locket' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'locket' && (
            <motion.span
              layoutId="family-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-8 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <MessageSquareHeart className="w-5 h-5 stroke-[1.75]" />
          <span className="text-[11px] font-bold whitespace-nowrap">Locket</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('booking')}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors ${
            tab === 'booking' ? 'text-[#B85A32]' : 'text-[#7D756B] hover:text-[#1F1C19]'
          }`}
        >
          {tab === 'booking' && (
            <motion.span
              layoutId="family-tab-indicator"
              transition={SPRING_SNAPPY}
              className="absolute top-0 w-8 h-0.5 rounded-full bg-[#B85A32]"
            />
          )}
          <div className="relative">
            <HeartHandshake className="w-5 h-5 stroke-[1.75]" />
            {bookingAlertCount > 0 && (
              <span className="absolute -top-1 -right-2.5 min-w-[16px] px-1 rounded bg-[#3D6B59] text-white text-[9px] font-bold leading-tight text-center tabular-nums">
                {bookingAlertCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-bold whitespace-nowrap">Đồng hành</span>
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
              layoutId="family-tab-indicator"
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

      {/* VietQR Payment Sheet */}
      <AnimatePresence>
        {pendingQrCompanion && (
          <QrPaymentSheet
            key="family-qr-payment-sheet"
            companion={pendingQrCompanion}
            packageName={selectedPkg.name}
            packageSessions={selectedPkg.sessions}
            durationHours={selectedDurationHours}
            dateLabel={selectedDateLabel}
            timeRange={selectedTimeRange}
            activities={selectedActivities}
            onClose={() => setPendingQrCompanionId(null)}
            onConfirmTransfer={handleConfirmQrPayment}
            onCopySuccess={(label) => showToast(`Đã sao chép ${label}`, 'safe')}
          />
        )}
      </AnimatePresence>

      {/* Digital Payment & Insurance Receipt Sheet */}
      <AnimatePresence>
        {activeReceipt && (
          <PaymentReceiptSheet
            key="family-payment-receipt-sheet"
            payment={activeReceipt}
            onClose={() => setActiveReceiptId(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
};
