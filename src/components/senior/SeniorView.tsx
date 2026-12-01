import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  GraduationCap,
  Heart,
  HeartPulse,
  Loader2,
  Maximize2,
  MessageCircle,
  Mic,
  Phone,
  PhoneOff,
  Pill,
  Play,
  RefreshCw,
  Settings,
  ShieldCheck,
  Square,
  Sun,
  Type,
  UserCheck,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { ASSETS, MEDICAL_ID_ONG_BA } from '../../data/initialData';
import { resolveLocketPostPhoto } from '../../assets/realPhotos';
import { SafeImage } from '../SafeImage';
import {
  AnimatedPageOverlay,
  EASE_SMOOTH,
  MotionWaveBars,
} from '../shared/AnNienMotion';
import {
  SeniorDashboardSkeleton,
  SkeletonContentSwap,
} from '../shared/AnNienSkeleton';
import { getVoicePlaybackRate } from '../shared/PillVisual';
import { getNameInitials } from '../shared/AvatarEditorPanel';
import { SeniorDisplaySettingsSheet } from './SeniorDisplaySettingsSheet';
import { SeniorPillboxCard } from './SeniorPillboxCard';
import { LiveLocketOverlay } from './LiveLocketOverlay';
import { FavoriteLocketSlideshowModal } from './FavoriteLocketSlideshowModal';
import { DirectChatHub } from '../shared/DirectChatHub';
import { blobToLiveLocketAudioDataUrl } from '../../lib/liveLocketRepo';

interface ActiveCall {
  name: string;
  relation: string;
  phone: string;
  avatar?: string;
  isEmergency?: boolean;
}

const HOLD_DURATION_MS = 3000;

const QUICK_VOICE_REPLIES = [
  'Bố nhận được tin rồi, hai cha con ăn ngon miệng nhé!',
  'Cháu Ân giỏi quá, cuối tuần sang ông thưởng bánh nha!',
  'Bố khỏe lắm, chiều nay bạn Minh Anh sang đi dạo với bố.',
];

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export const SeniorView: React.FC = () => {
  const {
    appMode,
    isDesktopLayout,
    locketPosts,
    favoriteLocketPosts,
    reminders,
    medicationSlots,
    toggleMedicationSlotTaken,
    seniorSettings,
    updateSeniorSettings,
    companions,
    shifts,
    emergency,
    completeReminder,
    incomingLiveLocket,
    dismissIncomingLiveLocket,
    openLiveLocketShowcase,
    toggleLocketFavorite,
    addLocketVoiceReply,
    triggerSOS,
    cancelSOS,
    setChatOpen,
    setAccountSheetOpen,
    setConnectionsSheetOpen,
    friends,
    incomingRequests,
    peerSuggestions,
    isSyncingData,
    syncingScope,
    refreshAppData,
    showToast,
    userProfile,
    unreadDirectChatCount,
  } = useAnNhien();

  const isDashboardLoading =
    isSyncingData && (syncingScope === 'all' || syncingScope === 'dashboard');

  const connectBadgeCount = useMemo(
    () =>
      incomingRequests.length +
      peerSuggestions.filter((s) => s.status === 'pending').length,
    [incomingRequests.length, peerSuggestions]
  );

  const liveCheckedInShift = useMemo(
    () => shifts.find((s) => s.status === 'checked_in') ?? null,
    [shifts]
  );

  const [now, setNow] = useState(() => new Date());
  const [activeSection, setActiveSection] = useState<'today' | 'pillbox' | 'family' | 'chat'>('today');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [locketIndex, setLocketIndex] = useState(0);
  const [locketSubTab, setLocketSubTab] = useState<'recent' | 'favorites'>('recent');
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowInitialIndex, setSlideshowInitialIndex] = useState(0);
  const [slideshowAutoPlay, setSlideshowAutoPlay] = useState(true);
  const [locketCollapsed, setLocketCollapsed] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('annhien_locket_collapsed') === '1';
    } catch {
      return false;
    }
  });

  const toggleLocketCollapsed = () => {
    setLocketCollapsed((prev) => {
      const next = !prev;
      try {
        window.sessionStorage.setItem('annhien_locket_collapsed', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Real Vietnamese TTS + Synchronized Waveform & Highlight state
  const [isReading, setIsReading] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const [highlightedWordIdx, setHighlightedWordIdx] = useState(-1);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Record<string, string>>({});
  const highlightIntervalRef = useRef<number | null>(null);

  // Hold-to-reply Voice Recording + Speech-to-Text state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [showQuickVoicePicker, setShowQuickVoicePicker] = useState(false);
  const [playingOwnReplyId, setPlayingOwnReplyId] = useState<string | null>(null);
  const ownReplyAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const isPointerDownRef = useRef(false);

  const [showCompanionDetail, setShowCompanionDetail] = useState(false);
  const [showCompletedList, setShowCompletedList] = useState(false);
  const [displaySettingsOpen, setDisplaySettingsOpen] = useState(false);
  const [activeCall, setActiveCall] = useState<ActiveCall | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);

  // SOS hold state (3 seconds)
  const [isHoldingSOS, setIsHoldingSOS] = useState(false);
  const [holdProgress, setHoldProgress] = useState(0);
  const [sosHint, setSosHint] = useState<string | null>(null);
  const holdRafRef = useRef<number | null>(null);
  const holdStartRef = useRef<number>(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  const stopReading = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.currentTime = 0;
      ttsAudioRef.current = null;
    }
    if (highlightIntervalRef.current) {
      window.clearInterval(highlightIntervalRef.current);
      highlightIntervalRef.current = null;
    }
    setIsReading(false);
    setTtsLoading(false);
    setHighlightedWordIdx(-1);
  };

  useEffect(() => {
    setLocketIndex(0);
    stopReading();
  }, [locketPosts.length, locketPosts[0]?.id]);

  useEffect(() => {
    return () => {
      stopReading();
      ownReplyAudioRef.current?.pause();
      if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const currentPost = locketPosts[locketIndex] ?? locketPosts[0];
  const captionWords = useMemo(
    () => (currentPost?.caption ? currentPost.caption.split(/\s+/) : []),
    [currentPost?.caption]
  );

  const startWordHighlight = (totalMs: number) => {
    if (highlightIntervalRef.current) {
      window.clearInterval(highlightIntervalRef.current);
    }
    if (captionWords.length === 0) return;
    const perWordMs = Math.max(180, Math.min(480, Math.floor(totalMs / captionWords.length)));
    setHighlightedWordIdx(0);
    highlightIntervalRef.current = window.setInterval(() => {
      setHighlightedWordIdx((prev) => {
        if (prev + 1 >= captionWords.length) {
          if (highlightIntervalRef.current) {
            window.clearInterval(highlightIntervalRef.current);
            highlightIntervalRef.current = null;
          }
          return captionWords.length - 1;
        }
        return prev + 1;
      });
    }, perWordMs);
  };

  // Real Family Voice Playback OR Gemini Vietnamese TTS + Synchronized Waveform & Highlight
  const handleToggleReadLocket = async () => {
    if (isReading || ttsLoading) {
      stopReading();
      return;
    }
    if (!currentPost) return;

    setTtsLoading(true);
    try {
      let dataUrl = currentPost.voiceAudioUrl || ttsCacheRef.current[currentPost.id];
      if (!dataUrl) {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: currentPost.caption,
            senderName: currentPost.senderName,
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || 'Không thể tải giọng đọc');
        }
        dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        ttsCacheRef.current[currentPost.id] = dataUrl;
      }

      const audio = new Audio(dataUrl);
      audio.playbackRate = getVoicePlaybackRate(seniorSettings.voiceSpeed);
      ttsAudioRef.current = audio;

      audio.onloadedmetadata = () => {
        const durationMs =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration * 1000
            : captionWords.length * 340;
        startWordHighlight(durationMs);
      };

      audio.onended = () => {
        stopReading();
      };

      audio.onerror = () => {
        stopReading();
      };

      setTtsLoading(false);
      setIsReading(true);
      await audio.play();
      // Fallback if metadata already loaded before handler attached
      if (highlightIntervalRef.current === null) {
        const durationMs =
          Number.isFinite(audio.duration) && audio.duration > 0
            ? audio.duration * 1000
            : captionWords.length * 340;
        startWordHighlight(durationMs);
      }
    } catch {
      // Fallback gracefully to visual waveform + word-by-word highlight
      setTtsLoading(false);
      setIsReading(true);
      const fallbackMs = captionWords.length * 340;
      startWordHighlight(fallbackMs);
      window.setTimeout(() => {
        setIsReading(false);
        setHighlightedWordIdx(-1);
      }, fallbackMs + 300);
    }
  };

  // Hold-to-reply Voice Recording with Gemini Speech-to-Text
  const startVoiceRecording = async () => {
    if (!currentPost || transcribing || isRecording) return;
    isPointerDownRef.current = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setShowQuickVoicePicker(true);
      showToast('Thiết bị chưa hỗ trợ micro — Ông chọn câu nhắn nhanh bên dưới nhé', 'default');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!isPointerDownRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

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

      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000)
        );
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        if (blob.size < 400) {
          showToast('Ông giữ lâu hơn 1 giây để thu rõ tiếng nhé', 'default');
          return;
        }

        let audioUrl: string | undefined;
        try {
          audioUrl = await blobToLiveLocketAudioDataUrl(blob);
        } catch {
          audioUrl = URL.createObjectURL(blob);
        }
        setTranscribing(true);

        try {
          const base64 = await blobToBase64(blob);
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: blob.type || 'audio/webm',
            }),
          });
          const data = await res.json();
          const transcript =
            res.ok && data.transcript
              ? String(data.transcript)
              : 'Bố nhận được tin rồi, cảm ơn hai cha con nhiều lắm nha!';

          addLocketVoiceReply({
            locketPostId: currentPost.id,
            transcript,
            durationSec,
            audioUrl,
          });
        } catch {
          addLocketVoiceReply({
            locketPostId: currentPost.id,
            transcript: 'Bố nhận được tin rồi, cảm ơn hai cha con nhé!',
            durationSec,
            audioUrl,
          });
        } finally {
          setTranscribing(false);
        }
      };

      recordStartRef.current = Date.now();
      setRecordingSec(0);
      setIsRecording(true);
      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 250);
    } catch {
      isPointerDownRef.current = false;
      setShowQuickVoicePicker(true);
      showToast('Chưa cấp quyền micro — Ông có thể chọn câu nhắn nhanh bên dưới', 'default');
    }
  };

  const stopVoiceRecording = () => {
    isPointerDownRef.current = false;
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (isRecording && mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handlePlayOwnReply = async (replyId: string, transcript: string, audioUrl?: string) => {
    if (playingOwnReplyId === replyId) {
      ownReplyAudioRef.current?.pause();
      setPlayingOwnReplyId(null);
      return;
    }
    stopReading();
    ownReplyAudioRef.current?.pause();
    setPlayingOwnReplyId(replyId);
    try {
      let src = audioUrl;
      if (!src) {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: transcript,
            senderName: appMode === 'demo' ? 'Ông Sơn' : activeSeniorName,
          }),
        });
        const data = await res.json();
        if (res.ok && data.audioBase64) {
          src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        }
      }
      if (src) {
        const audio = new Audio(src);
        audio.playbackRate = getVoicePlaybackRate(seniorSettings.voiceSpeed);
        ownReplyAudioRef.current = audio;
        audio.onended = () => setPlayingOwnReplyId(null);
        audio.onerror = () => setPlayingOwnReplyId(null);
        await audio.play();
      } else {
        setPlayingOwnReplyId(null);
      }
    } catch {
      setPlayingOwnReplyId(null);
    }
  };

  // Call timer
  useEffect(() => {
    if (!activeCall) {
      setCallSeconds(0);
      return;
    }
    const interval = window.setInterval(() => {
      setCallSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(interval);
  }, [activeCall]);

  const activeSeniorName =
    userProfile.isSignedIn || userProfile.isCustomName
      ? userProfile.displayName || 'Ông Sơn'
      : 'Ông Sơn';

  const greetingText = useMemo(() => {
    const hour = now.getHours();
    if (hour < 12) return `Chào buổi sáng, ${activeSeniorName}`;
    if (hour < 18) return `Chào buổi chiều, ${activeSeniorName}`;
    return `Chào buổi tối, ${activeSeniorName}`;
  }, [now, activeSeniorName]);

  const formattedDate = useMemo(() => {
    const days = [
      'Chủ Nhật',
      'Thứ Hai',
      'Thứ Ba',
      'Thứ Tư',
      'Thứ Năm',
      'Thứ Sáu',
      'Thứ Bảy',
    ];
    const dayName = days[now.getDay()];
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${dayName}, ${dd}/${mm}`;
  }, [now]);

  const formattedClock = useMemo(() => {
    return now.toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }, [now]);

  const nextReminder = useMemo(
    () => reminders.find((r) => !r.completed) ?? null,
    [reminders]
  );

  const completedReminders = useMemo(
    () => reminders.filter((r) => r.completed),
    [reminders]
  );

  const todayShift = useMemo(() => {
    const elderShifts =
      appMode === 'demo'
        ? shifts.filter(
            (s) => s.elderName.includes('Mai Thái Sơn') || s.elderName.includes('Nguyễn Văn Ba')
          )
        : shifts;
    return (
      elderShifts.find((s) => s.status === 'checked_in') ??
      elderShifts.find((s) => s.status === 'upcoming') ??
      elderShifts[0]
    );
  }, [shifts, appMode]);

  const todayCompanion = useMemo(() => {
    if (!todayShift) return companions[0];
    return companions.find((c) => c.id === todayShift.companionId) ?? companions[0];
  }, [todayShift, companions]);

  const startHoldSOS = () => {
    if (emergency.active) return;
    setSosHint(null);
    setIsHoldingSOS(true);
    holdStartRef.current = performance.now();

    const step = (timestamp: number) => {
      const elapsed = timestamp - holdStartRef.current;
      const pct = Math.min(100, (elapsed / HOLD_DURATION_MS) * 100);
      setHoldProgress(pct);

      if (elapsed >= HOLD_DURATION_MS) {
        setIsHoldingSOS(false);
        setHoldProgress(0);
        triggerSOS('senior', false);
        return;
      }
      holdRafRef.current = requestAnimationFrame(step);
    };

    holdRafRef.current = requestAnimationFrame(step);
  };

  const cancelHoldSOS = () => {
    if (!isHoldingSOS) return;
    if (holdRafRef.current) cancelAnimationFrame(holdRafRef.current);
    const wasPartial = holdProgress > 4 && holdProgress < 100;
    setIsHoldingSOS(false);
    setHoldProgress(0);
    if (wasPartial) {
      setSosHint('Giữ yên nút đỏ đủ 3 giây để mở Thẻ ID Y tế');
      window.setTimeout(() => setSosHint(null), 2600);
    }
  };

  const remainingHoldSeconds = Math.max(
    1,
    Math.ceil(((100 - holdProgress) / 100) * 3)
  );

  const formatCallTime = (secs: number) => {
    const mm = String(Math.floor(secs / 60)).padStart(2, '0');
    const ss = String(secs % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  };

  const pendingPillSlotsCount = useMemo(
    () => medicationSlots.filter((slot) => !slot.taken && slot.pills.length > 0).length,
    [medicationSlots]
  );

  const nextPendingPillSlot = useMemo(
    () => medicationSlots.find((slot) => !slot.taken && slot.pills.length > 0) ?? null,
    [medicationSlots]
  );

  const takenPillSlotsCount = useMemo(
    () => medicationSlots.filter((slot) => slot.taken).length,
    [medicationSlots]
  );

  const totalPillsCount = useMemo(
    () => medicationSlots.reduce((sum, slot) => sum + slot.pills.length, 0),
    [medicationSlots]
  );

  const switchSection = (section: 'today' | 'pillbox' | 'family' | 'chat') => {
    setActiveSection(section);
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isNightTheme = seniorSettings.themeMode === 'night';
  const hasCustomDisplay =
    seniorSettings.fontScale !== 'normal' ||
    seniorSettings.themeMode !== 'warm' ||
    seniorSettings.voiceSpeed !== 'normal';

  return (
    <div
      data-senior-scale={seniorSettings.fontScale}
      data-senior-theme={seniorSettings.themeMode}
      className={`senior-root flex h-full bg-[#FAF9F6] text-[#231F1C] relative overflow-hidden transition-colors duration-200 ${
        isDesktopLayout ? 'flex-row' : 'flex-col'
      }`}
    >
      {/* Dedicated Desktop Left Accessible Navigation & SOS Rail */}
      {isDesktopLayout && (
        <aside
          className={`w-[332px] xl:w-[368px] shrink-0 h-full overflow-y-auto no-scrollbar border-r p-6 flex flex-col justify-between gap-6 ${
            isNightTheme
              ? 'bg-[#1D1916] border-[#3B332C]'
              : 'bg-[#FFFDFA] border-[#E5DDD0]'
          }`}
        >
          <div className="space-y-5">
            {/* Greeting + Clock */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-[#8A7152] senior-muted-text">
                  {formattedDate}
                </p>
                <span className="text-[26px] font-extrabold tracking-tight text-[#E26B3B] tabular-nums leading-none shrink-0">
                  {formattedClock}
                </span>
              </div>
              <h1 className="text-[26px] font-extrabold leading-tight text-[#231F1C] senior-ink">
                {greetingText}
              </h1>
            </div>

            {/* Display Accessibility & Utility Row */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setDisplaySettingsOpen(true)}
                aria-label="Mở cài đặt cỡ chữ, độ tương phản và giọng đọc"
                title="Cài đặt cỡ chữ & hiển thị"
                className={`flex-1 min-h-[48px] px-3.5 rounded-2xl border text-sm font-extrabold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                  hasCustomDisplay
                    ? 'bg-[#231F1C] text-[#FAF9F6] border-[#231F1C]'
                    : isNightTheme
                      ? 'bg-[#2E2823] text-[#F6F0E6] border-[#453C34] hover:bg-[#3A322B]'
                      : 'bg-[#FAF7F2] hover:bg-[#F1EAE0] border-[#DDD4C7] text-[#231F1C]'
                }`}
              >
                <Type className="w-5 h-5 text-[#E26B3B] shrink-0" />
                <span>Cỡ chữ &amp; Hiển thị</span>
              </button>

              <button
                type="button"
                onClick={() => void refreshAppData('dashboard')}
                disabled={isDashboardLoading}
                aria-label="Làm mới thông tin hôm nay"
                title="Làm mới"
                className={`min-w-[48px] min-h-[48px] rounded-2xl border flex items-center justify-center disabled:opacity-60 transition-colors shrink-0 ${
                  isNightTheme
                    ? 'bg-[#2E2823] hover:bg-[#3A322B] border-[#453C34] text-[#DED4C8]'
                    : 'bg-white hover:bg-[#FAF7F2] border-[#DDD4C7] text-[#5A5248]'
                }`}
              >
                <RefreshCw
                  className={`w-5 h-5 text-[#E26B3B] ${
                    isDashboardLoading ? 'animate-spin' : ''
                  }`}
                />
              </button>
            </div>

            {/* Stacked Large Accessible Section Tabs */}
            <nav
              role="tablist"
              aria-label="Chọn mục chính của Ông/Bà"
              className="space-y-2.5 pt-1"
            >
              {(
                [
                  {
                    id: 'today' as const,
                    label: 'Hôm nay',
                    sub: 'Lịch nhắc & bạn đồng hành',
                    icon: Sun,
                    badge: nextReminder ? 1 : 0,
                  },
                  {
                    id: 'pillbox' as const,
                    label: 'Hộp thuốc 4 buổi',
                    sub: `${takenPillSlotsCount}/4 buổi đã uống`,
                    icon: Pill,
                    badge: pendingPillSlotsCount,
                  },
                  {
                    id: 'family' as const,
                    label: 'Gia đình & Locket',
                    sub: 'Gọi nhanh & lời nhắn thoại',
                    icon: Heart,
                    badge: connectBadgeCount,
                  },
                  {
                    id: 'chat' as const,
                    label: 'Trò chuyện',
                    sub: 'Nhắn tin, ảnh & thoại trực tiếp',
                    icon: MessageCircle,
                    badge: unreadDirectChatCount,
                  },
                ]
              ).map((tab) => {
                const Icon = tab.icon;
                const isSelected = activeSection === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => switchSection(tab.id)}
                    className={`w-full min-h-[70px] rounded-[20px] px-4 py-3.5 border-2 flex items-center justify-between gap-3 text-left transition-all ${
                      isSelected
                        ? isNightTheme
                          ? 'bg-[#3D3026] border-[#FF8A5B] text-white shadow-sm'
                          : 'bg-[#231F1C] border-[#231F1C] text-[#FAF9F6] shadow-sm'
                        : isNightTheme
                          ? 'bg-[#26211D] border-[#3F3730] text-[#DED4C8] hover:bg-[#302923]'
                          : 'bg-[#FAF8F4] border-[#E5DDD0] text-[#231F1C] hover:bg-[#F3ECE1]'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon
                        className={`w-6 h-6 shrink-0 ${
                          isSelected ? 'text-[#FF9E75]' : 'text-[#E26B3B]'
                        }`}
                      />
                      <div className="min-w-0">
                        <p className="text-base font-extrabold leading-tight truncate">
                          {tab.label}
                        </p>
                        <p
                          className={`text-xs mt-0.5 truncate ${
                            isSelected ? 'text-[#E8DFD3]' : 'text-[#746B60] senior-muted-text'
                          }`}
                        >
                          {tab.sub}
                        </p>
                      </div>
                    </div>

                    {tab.badge > 0 && !isSelected && (
                      <span className="min-w-[24px] h-[24px] px-1.5 rounded-full bg-[#E26B3B] text-white text-xs font-extrabold flex items-center justify-center leading-none tabular-nums shrink-0">
                        {tab.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Desktop Anchored Red SOS Emergency Card (Hold 3 seconds) */}
          <div className="space-y-2.5 pt-4 border-t border-[#E5DDD0]/60">
            {sosHint && (
              <p className="text-center text-sm font-bold text-[#D32F2F] bg-[#FDECEC] py-2 px-3 rounded-2xl">
                {sosHint}
              </p>
            )}
            <button
              type="button"
              onPointerDown={startHoldSOS}
              onPointerUp={cancelHoldSOS}
              onPointerLeave={cancelHoldSOS}
              onPointerCancel={cancelHoldSOS}
              onContextMenu={(e) => e.preventDefault()}
              onKeyDown={(e) => {
                if ((e.key === ' ' || e.key === 'Enter') && !isHoldingSOS) {
                  e.preventDefault();
                  startHoldSOS();
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') {
                  cancelHoldSOS();
                }
              }}
              className="relative w-full min-h-[68px] rounded-[22px] bg-[#D32F2F] hover:bg-[#BE2424] text-white font-extrabold text-base overflow-hidden select-none touch-none shadow-md active:scale-[0.99] transition-transform"
            >
              <div
                className="absolute inset-y-0 left-0 bg-[#9A1B1B] transition-none"
                style={{ width: `${holdProgress}%` }}
              />
              <span className="relative z-10 flex items-center justify-center gap-2.5 px-4">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <span>
                  {isHoldingSOS
                    ? `ĐANG KÍCH HOẠT SOS... (${remainingHoldSeconds}s)`
                    : 'GỌI KHẨN CẤP SOS (Giữ 3s)'}
                </span>
              </span>
            </button>
          </div>
        </aside>
      )}

      {/* Scrollable Main Content — Generous Margins & Calm Breathing Room */}
      <div
        ref={scrollContainerRef}
        className={`flex-1 overflow-y-auto no-scrollbar ${
          isDesktopLayout
            ? 'px-8 xl:px-10 py-7 pb-16'
            : 'px-5 pt-5 pb-32 space-y-6'
        }`}
      >
        <div className={isDesktopLayout ? 'max-w-[820px] mx-auto space-y-6' : 'space-y-6'}>
        {/* 1. Calm Editorial Greeting Header + Simplified Controls (Mobile / Phone frame only) */}
        {!isDesktopLayout && (
        <header
          className={`space-y-4 pb-5 border-b ${
            isNightTheme ? 'border-[#3B332C]' : 'border-[#ECE4D8]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <p className="text-sm font-semibold text-[#8A7152] senior-muted-text">
                {formattedDate}
              </p>
              <h1 className="text-[24px] font-extrabold leading-tight text-[#231F1C] senior-ink">
                {greetingText}
              </h1>
            </div>
            <span className="text-[24px] font-extrabold tracking-tight text-[#E26B3B] tabular-nums leading-none pt-1 shrink-0">
              {formattedClock}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setDisplaySettingsOpen(true)}
              aria-label="Mở cài đặt cỡ chữ, độ tương phản và giọng đọc"
              title="Cài đặt cỡ chữ & hiển thị"
              className={`min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                hasCustomDisplay
                  ? 'bg-[#231F1C] text-[#FAF9F6] border-[#231F1C]'
                  : isNightTheme
                    ? 'bg-[#2E2823] text-[#F6F0E6] border-[#453C34] hover:bg-[#3A322B]'
                    : 'bg-white hover:bg-[#FAF7F2] border-[#DDD4C7] text-[#231F1C]'
              }`}
            >
              <Type className="w-5 h-5 text-[#E26B3B] shrink-0" />
              <span>Cỡ chữ & Hiển thị</span>
            </button>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => void refreshAppData('dashboard')}
                disabled={isDashboardLoading}
                aria-label="Làm mới thông tin hôm nay"
                title="Làm mới"
                className={`min-w-[48px] min-h-[48px] rounded-2xl border flex items-center justify-center disabled:opacity-60 transition-colors shrink-0 ${
                  isNightTheme
                    ? 'bg-[#2E2823] hover:bg-[#3A322B] border-[#453C34] text-[#DED4C8]'
                    : 'bg-white hover:bg-[#FAF7F2] border-[#DDD4C7] text-[#5A5248]'
                }`}
              >
                <RefreshCw
                  className={`w-5 h-5 text-[#E26B3B] ${
                    isDashboardLoading ? 'animate-spin' : ''
                  }`}
                />
              </button>

              <button
                type="button"
                onClick={() => setAccountSheetOpen(true)}
                aria-label="Mở Tài khoản, Ảnh đại diện và Cài đặt"
                title="Tài khoản & Ảnh đại diện"
                className={`min-h-[48px] pl-1.5 pr-3 rounded-2xl border flex items-center gap-2 transition-colors shrink-0 ${
                  isNightTheme
                    ? 'bg-[#2E2823] hover:bg-[#3A322B] border-[#453C34] text-[#DED4C8]'
                    : 'bg-[#F3EFE8] hover:bg-[#EAE3D7] border-[#E6DDD0] text-[#5A5248]'
                }`}
              >
                <div className="w-8 h-8 rounded-full overflow-hidden border border-[#DDD4C7] bg-[#F5EAE0] flex items-center justify-center shrink-0">
                  {userProfile.photoUrl ? (
                    <SafeImage
                      src={userProfile.photoUrl}
                      alt={activeSeniorName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-xs font-extrabold text-[#B85A32]">
                      {getNameInitials(activeSeniorName)}
                    </span>
                  )}
                </div>
                <Settings className="w-4 h-4 shrink-0" />
              </button>
            </div>
          </div>

          {/* 4 Large, Easy-to-Tap Section Tabs */}
          <nav
            role="tablist"
            aria-label="Chọn mục chính của Ông/Bà"
            className="grid grid-cols-4 gap-2 pt-1"
          >
            {(
              [
                {
                  id: 'today' as const,
                  label: 'Hôm nay',
                  icon: Sun,
                  badge: nextReminder ? 1 : 0,
                },
                {
                  id: 'pillbox' as const,
                  label: 'Hộp thuốc',
                  icon: Pill,
                  badge: pendingPillSlotsCount,
                },
                {
                  id: 'family' as const,
                  label: 'Gia đình',
                  icon: Heart,
                  badge: connectBadgeCount,
                },
                {
                  id: 'chat' as const,
                  label: 'Trò chuyện',
                  icon: MessageCircle,
                  badge: unreadDirectChatCount,
                },
              ]
            ).map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeSection === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => switchSection(tab.id)}
                  className={`relative min-h-[70px] rounded-[20px] px-1.5 py-2.5 border-2 flex flex-col items-center justify-center gap-1.5 transition-all ${
                    isSelected
                      ? isNightTheme
                        ? 'bg-[#3D3026] border-[#FF8A5B] text-white shadow-sm'
                        : 'bg-[#231F1C] border-[#231F1C] text-[#FAF9F6] shadow-sm'
                      : isNightTheme
                        ? 'bg-[#26211D] border-[#3F3730] text-[#DED4C8] hover:bg-[#302923]'
                        : 'bg-white border-[#E5DDD0] text-[#4A433D] hover:bg-[#FAF6EF]'
                  }`}
                >
                  <Icon
                    className={`w-5 h-5 shrink-0 ${
                      isSelected ? 'text-[#FF9E75]' : 'text-[#E26B3B]'
                    }`}
                  />
                  <span className="text-[12.5px] font-extrabold leading-none whitespace-nowrap">
                    {tab.label}
                  </span>

                  {tab.badge > 0 && !isSelected && (
                    <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#E26B3B] text-white text-[10px] font-extrabold flex items-center justify-center leading-none tabular-nums">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </header>
        )}

        <SkeletonContentSwap
          isLoading={isDashboardLoading}
          skeleton={<SeniorDashboardSkeleton />}
          contentKey={`senior-dashboard-${activeSection}`}
          className="space-y-6"
        >
        {/* ============================================================
            TAB 1: HÔM NAY (Tập trung nhẹ nhàng: Thuốc · Nhắc việc · Bạn đồng hành)
            ============================================================ */}
        {activeSection === 'today' && (
          <>
            {/* Authentic Morning Editorial Photo — Warm Human Everyday Atmosphere */}
            <figure
              className={`relative aspect-[16/9] w-full rounded-[28px] overflow-hidden border ${
                isNightTheme ? 'border-[#3B332C]' : 'border-[#E7DFD3]'
              }`}
            >
              <SafeImage
                src={ASSETS.morningTea}
                alt="Buổi sáng bình yên bên ấm trà nóng ngoài hiên nhà"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1A1512]/80 via-[#1A1512]/25 to-transparent" />
              <figcaption className="absolute inset-x-0 bottom-0 p-4.5 text-[#FAF6EE]">
                <p className="font-serif-editorial text-xl font-bold leading-snug">
                  Sáng an yên bên hiên nhà
                </p>
                <p className="text-sm text-[#EDE5D9] mt-0.5 leading-snug">
                  {formattedDate} · Chúc Ông ngày mới nhẹ nhàng, khỏe mạnh
                </p>
              </figcaption>
            </figure>

            {/* Live On-Shift Companion Notice */}
            {liveCheckedInShift && (
              <section className="rounded-[26px] bg-[#F4FAF4] border-2 border-[#CBE4CD] p-5 space-y-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-[#2E7D32] text-white flex items-center justify-center shrink-0">
                    <UserCheck className="w-6 h-6" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-[#2E7D32]">
                      Đang đồng hành trực tiếp
                    </p>
                    <p className="text-lg font-extrabold text-[#231F1C] leading-snug truncate">
                      {companions.find((c) => c.id === liveCheckedInShift.companionId)?.name ??
                        'Cộng tác viên An Niên'}
                    </p>
                    <p className="text-sm text-[#4F5D51] tabular-nums mt-0.5">
                      {liveCheckedInShift.checkedInAt
                        ? `Đã đến lúc ${liveCheckedInShift.checkedInAt}`
                        : liveCheckedInShift.timeRange}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCompanionDetail(true)}
                  className="w-full min-h-[54px] px-4 rounded-2xl bg-[#2E7D32] hover:bg-[#256628] text-white text-base font-extrabold transition-colors"
                >
                  Xem thông tin buổi đồng hành
                </button>
              </section>
            )}

            {/* Quick Calm Pillbox Summary Card -> 1 Tap to Full Pillbox Tab */}
            <section className="card-elevated rounded-[30px] p-6 space-y-5">
              <div className="space-y-1.5">
                <p className="text-sm font-bold text-[#615A52] senior-muted-text tabular-nums">
                  {totalPillsCount > 0 ? (
                    <>
                      Hộp thuốc hôm nay · Đã uống{' '}
                      <span className="text-[#2E7D32] font-extrabold">
                        {takenPillSlotsCount}/{medicationSlots.length} buổi
                      </span>
                    </>
                  ) : (
                    'Hộp thuốc 4 buổi hôm nay'
                  )}
                </p>
                <h2 className="text-[22px] font-extrabold senior-ink leading-snug">
                  {totalPillsCount === 0
                    ? 'Chưa có đơn thuốc trong hộp thuốc'
                    : nextPendingPillSlot
                      ? `Sắp uống: ${nextPendingPillSlot.label} (${nextPendingPillSlot.time})`
                      : 'Đã uống đủ thuốc hôm nay!'}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => switchSection('pillbox')}
                className="w-full min-h-[60px] rounded-[20px] bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.98] transition-all text-white text-lg font-extrabold flex items-center justify-center gap-2.5 px-5 shadow-sm"
              >
                <Pill className="w-5 h-5 shrink-0" />
                <span>
                  {totalPillsCount === 0
                    ? 'Mở hộp thuốc 4 buổi'
                    : nextPendingPillSlot
                      ? `Mở khay thuốc ${nextPendingPillSlot.label}`
                      : 'Xem lại hộp thuốc 4 buổi'}
                </span>
                <ChevronRight className="w-5 h-5 shrink-0" />
              </button>
            </section>

            {/* Nearest Reminder Card — Spacious Padding */}
            <section className="card-elevated rounded-[30px] p-6 space-y-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-base font-bold text-[#615A52] senior-muted-text">
                    Nhắc việc gần nhất
                  </span>
                  {completedReminders.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowCompletedList((v) => !v)}
                      className="min-h-[40px] px-2 text-base font-bold text-[#2E7D32] underline underline-offset-4 tabular-nums"
                    >
                      Đã xong {completedReminders.length}/{reminders.length}
                    </button>
                  )}
                </div>
                {reminders.length > 0 && (
                  <div className="h-2.5 w-full rounded-full bg-[#EFEAE2] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#2E7D32] transition-all duration-300"
                      style={{
                        width: `${Math.round((completedReminders.length / reminders.length) * 100)}%`,
                      }}
                    />
                  </div>
                )}
              </div>

              {nextReminder ? (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center gap-2.5 text-[#E26B3B] font-extrabold text-xl tabular-nums">
                      <Clock className="w-6 h-6 shrink-0" />
                      <span>{nextReminder.time}</span>
                    </div>
                    <h2 className="text-[23px] font-extrabold text-[#231F1C] senior-ink leading-snug">
                      {nextReminder.title}
                    </h2>
                    {nextReminder.note && (
                      <p className="text-lg text-[#615A52] senior-muted-text leading-relaxed">
                        {nextReminder.note}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => completeReminder(nextReminder.id)}
                    className="w-full min-h-[64px] rounded-[20px] bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.98] transition-transform text-white text-xl font-extrabold flex items-center justify-center gap-2.5 shadow-sm"
                  >
                    <Check className="w-7 h-7 stroke-[3]" />
                    <span>
                      {nextReminder.category === 'medicine'
                        ? 'ĐÃ UỐNG XONG'
                        : 'ĐÃ LÀM XONG'}
                    </span>
                  </button>
                </>
              ) : reminders.length === 0 ? (
                <div className="py-4 text-center space-y-2">
                  <Clock className="w-11 h-11 text-[#9A8B7A] mx-auto" />
                  <p className="text-xl font-extrabold text-[#231F1C] senior-ink">
                    Chưa có lịch nhắc nào hôm nay
                  </p>
                  <p className="text-base text-[#615A52] senior-muted-text leading-relaxed">
                    Khi người thân kết nối và gửi lịch nhắc mới, lịch sẽ hiển thị ngay tại đây.
                  </p>
                </div>
              ) : (
                <div className="py-4 text-center space-y-2.5">
                  <CheckCircle2 className="w-12 h-12 text-[#2E7D32] mx-auto" />
                  <p className="text-xl font-extrabold text-[#2E7D32]">
                    Đã hoàn thành đủ lịch hôm nay!
                  </p>
                  <p className="text-base text-[#615A52] senior-muted-text">
                    {appMode === 'demo'
                      ? 'Anh Bửu đã nhận được thông báo yên tâm.'
                      : 'Gia đình đã nhận được thông báo yên tâm.'}
                  </p>
                </div>
              )}

              {showCompletedList && completedReminders.length > 0 && (
                <div className="border-t border-[#EFEAE2] pt-4 space-y-3">
                  {completedReminders.map((rem) => (
                    <div
                      key={rem.id}
                      className="flex items-center justify-between text-base text-[#615A52] senior-muted-text"
                    >
                      <span className="truncate pr-3">
                        {rem.time} · {rem.title}
                      </span>
                      <span className="text-[#2E7D32] font-bold shrink-0 tabular-nums">
                        Xong {rem.completedAt}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Today's Companion Card — Warm Real Portrait & Human Copy */}
            {todayCompanion && todayShift && (
              <section className="card-elevated rounded-[30px] p-6 space-y-5">
                <div className="space-y-1">
                  <h2 className="text-lg font-extrabold text-[#231F1C] senior-ink">
                    Cháu ghé thăm Ông hôm nay
                  </h2>
                  <p className="text-sm font-semibold text-[#2E7D32]">
                    Gia đình đã lo chi phí · Ông không cần trả tiền mặt
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <div className="w-[82px] h-[82px] rounded-[22px] overflow-hidden border border-[#E6DDD0] shrink-0">
                    <SafeImage
                      src={todayCompanion.avatar}
                      alt={todayCompanion.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <p className="text-xl font-extrabold text-[#231F1C] senior-ink leading-snug">
                      {todayCompanion.name}
                    </p>
                    <p className="text-base text-[#615A52] senior-muted-text leading-snug">
                      {todayCompanion.university}
                    </p>
                  </div>
                </div>

                <div
                  className={`rounded-2xl px-4 py-3.5 flex items-center gap-3 font-extrabold text-base tabular-nums senior-surface-soft ${
                    todayShift.status === 'checked_in'
                      ? 'bg-[#EEF8EF] text-[#2E7D32]'
                      : 'bg-[#FFF5EC] text-[#C84B1B]'
                  }`}
                >
                  {todayShift.status === 'checked_in' ? (
                    <>
                      <UserCheck className="w-5 h-5 shrink-0" />
                      <span>Đang ở cùng Ông</span>
                    </>
                  ) : (
                    <>
                      <Calendar className="w-5 h-5 shrink-0" />
                      <span>
                        {todayShift.dateLabel} · {todayShift.timeRange}
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setShowCompanionDetail(true)}
                  className={`w-full min-h-[56px] rounded-[20px] border text-base font-extrabold flex items-center justify-center gap-2 transition-colors ${
                    isNightTheme
                      ? 'bg-[#2E2823] hover:bg-[#3A322B] border-[#453C34] text-[#F6F0E6]'
                      : 'bg-[#F7F3EC] hover:bg-[#EFE8DD] border-[#E4DBCE] text-[#231F1C]'
                  }`}
                >
                  <span>Xem chi tiết lịch hẹn &amp; Gọi cháu</span>
                  <ChevronRight className="w-5 h-5 shrink-0" />
                </button>
              </section>
            )}

            {/* Warm Linen Conversation Entry (No Stark Dark AI Slab) */}
            <section>
              <button
                type="button"
                onClick={() => setChatOpen(true)}
                className="card-elevated w-full min-h-[78px] rounded-[28px] px-6 py-5 flex items-center justify-between gap-4 text-left hover:border-[#D9C7B0] active:scale-[0.99] transition-all"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <MessageCircle className="w-7 h-7 text-[#C84B1B] shrink-0" />
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-lg font-extrabold senior-ink leading-snug">
                      Trò chuyện cùng An Niên
                    </p>
                    <p className="text-sm text-[#615A52] senior-muted-text leading-snug">
                      Hỏi chuyện ăn uống, tập thở hay nghe kể chuyện vui
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-6 h-6 text-[#8A7152] shrink-0" />
              </button>
            </section>
          </>
        )}

        {/* ============================================================
            TAB 2: HỘP THUỐC (100% không gian thoáng cho Hộp thuốc 4 buổi)
            ============================================================ */}
        {activeSection === 'pillbox' && (
          <SeniorPillboxCard
            slots={medicationSlots}
            seniorSettings={seniorSettings}
            onToggleSlotTaken={toggleMedicationSlotTaken}
          />
        )}

        {/* ============================================================
            TAB 3: GIA ĐÌNH (Gọi nhanh · Ảnh & Voice Locket · Bạn đồng niên)
            ============================================================ */}
        {activeSection === 'family' && (
          <>
            {/* Quick Call Family Row — Real Connected Contacts vs Demo Sample */}
            <section className="space-y-4">
              <h2 className="text-xl font-extrabold text-[#231F1C] senior-ink px-1">
                Gọi nhanh người thân
              </h2>
              {appMode === 'demo' ? (
                <div className="grid grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveCall({
                        name: 'Anh Bửu',
                        relation: 'Con trai',
                        phone: MEDICAL_ID_ONG_BA.emergencyContactPhone,
                        avatar: ASSETS.avatarBuu,
                      })
                    }
                    className="card-elevated rounded-[28px] p-5 flex flex-col items-center gap-3.5 hover:border-[#FF8A5B] active:scale-[0.98] transition-all"
                  >
                    <div className="w-20 h-20 rounded-full overflow-hidden border-3 border-[#FF8A5B]/35">
                      <SafeImage
                        src={ASSETS.avatarBuu}
                        alt="Anh Bửu"
                        className="w-full h-full object-cover text-2xl"
                      />
                    </div>
                    <div className="text-center space-y-0.5">
                      <p className="text-xl font-extrabold text-[#231F1C] senior-ink">
                        Anh Bửu
                      </p>
                      <p className="text-base text-[#615A52] senior-muted-text">
                        Con trai
                      </p>
                    </div>
                    <span className="w-full min-h-[48px] py-2.5 rounded-2xl bg-[#EBF5EC] text-[#2E7D32] font-extrabold text-base flex items-center justify-center gap-2">
                      <Phone className="w-5 h-5" />
                      Gọi ngay
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setActiveCall({
                        name: 'Cháu Ân',
                        relation: 'Cháu nội',
                        phone: 'Máy bảng của Ân',
                        avatar: ASSETS.avatarAn,
                      })
                    }
                    className="card-elevated rounded-[28px] p-5 flex flex-col items-center gap-3.5 hover:border-[#FF8A5B] active:scale-[0.98] transition-all"
                  >
                    <div className="w-20 h-20 rounded-full overflow-hidden border-3 border-[#FF8A5B]/35">
                      <SafeImage
                        src={ASSETS.avatarAn}
                        alt="Cháu Ân"
                        className="w-full h-full object-cover text-2xl"
                      />
                    </div>
                    <div className="text-center space-y-0.5">
                      <p className="text-xl font-extrabold text-[#231F1C] senior-ink">
                        Cháu Ân
                      </p>
                      <p className="text-base text-[#615A52] senior-muted-text">
                        Cháu nội
                      </p>
                    </div>
                    <span className="w-full min-h-[48px] py-2.5 rounded-2xl bg-[#EBF5EC] text-[#2E7D32] font-extrabold text-base flex items-center justify-center gap-2">
                      <Phone className="w-5 h-5" />
                      Gọi ngay
                    </span>
                  </button>
                </div>
              ) : friends.length > 0 ? (
                <div className="grid grid-cols-2 gap-4">
                  {friends.slice(0, 4).map((friend) => (
                    <button
                      key={friend.id}
                      type="button"
                      onClick={() =>
                        setActiveCall({
                          name: friend.displayName,
                          relation: friend.relationLabel || 'Người thân',
                          phone: friend.phoneNumber || friend.maskedPhone || 'Kết nối An Niên',
                        })
                      }
                      className="card-elevated rounded-[28px] p-5 flex flex-col items-center gap-3.5 hover:border-[#FF8A5B] active:scale-[0.98] transition-all"
                    >
                      <div className="w-20 h-20 rounded-full overflow-hidden border-3 border-[#FF8A5B]/35 bg-[#F5EAE0] flex items-center justify-center">
                        <span className="text-2xl font-extrabold text-[#B85A32]">
                          {getNameInitials(friend.displayName)}
                        </span>
                      </div>
                      <div className="text-center space-y-0.5 min-w-0 w-full">
                        <p className="text-lg font-extrabold text-[#231F1C] senior-ink truncate">
                          {friend.displayName}
                        </p>
                        <p className="text-sm text-[#615A52] senior-muted-text truncate">
                          {friend.relationLabel || 'Người thân'}
                        </p>
                      </div>
                      <span className="w-full min-h-[48px] py-2.5 rounded-2xl bg-[#EBF5EC] text-[#2E7D32] font-extrabold text-base flex items-center justify-center gap-2">
                        <Phone className="w-5 h-5" />
                        Gọi ngay
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="card-elevated rounded-[28px] p-6 text-center space-y-3.5">
                  <p className="text-lg font-extrabold senior-ink">
                    Chưa có người thân nào được kết nối
                  </p>
                  <p className="text-base text-[#615A52] senior-muted-text leading-relaxed">
                    Kết bạn bằng số điện thoại hoặc mã mời để gọi nhanh cho con cháu chỉ với 1 chạm.
                  </p>
                  <button
                    type="button"
                    onClick={() => setConnectionsSheetOpen(true)}
                    className="w-full min-h-[54px] rounded-[20px] bg-[#2E7D32] hover:bg-[#256628] text-white text-base font-extrabold flex items-center justify-center gap-2"
                  >
                    <UserPlus className="w-5 h-5" />
                    <span>Kết nối người thân ngay</span>
                  </button>
                </div>
              )}
            </section>

            {/* Locket Family Section Switcher: Ảnh mới | Kỷ niệm đã lưu */}
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Chọn xem ảnh Locket mới hoặc kỷ niệm đã lưu"
                className={`grid grid-cols-2 gap-2 p-1.5 rounded-[24px] border ${
                  isNightTheme
                    ? 'bg-[#26211D] border-[#3F3730]'
                    : 'bg-[#EFEAE1] border-[#E4DBCC]'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={locketSubTab === 'recent'}
                  onClick={() => setLocketSubTab('recent')}
                  className={`min-h-[56px] px-3 rounded-[18px] text-base font-extrabold flex items-center justify-center gap-2 whitespace-nowrap transition-all ${
                    locketSubTab === 'recent'
                      ? isNightTheme
                        ? 'bg-[#3D3026] text-white shadow-xs border border-[#FF8A5B]/50'
                        : 'bg-[#231F1C] text-[#FAF9F6] shadow-xs'
                      : isNightTheme
                        ? 'text-[#D6CCC0] hover:bg-[#302923]'
                        : 'text-[#5A5248] hover:text-[#231F1C]'
                  }`}
                >
                  <span>Ảnh mới</span>
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      locketSubTab === 'recent' ? 'text-[#FF9E75]' : 'text-[#8A7152]'
                    }`}
                  >
                    ({locketPosts.length})
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={locketSubTab === 'favorites'}
                  onClick={() => {
                    stopReading();
                    setLocketSubTab('favorites');
                  }}
                  className={`min-h-[56px] px-3 rounded-[18px] text-base font-extrabold flex items-center justify-center gap-2 whitespace-nowrap transition-all ${
                    locketSubTab === 'favorites'
                      ? 'bg-[#D83A52] text-white shadow-xs'
                      : isNightTheme
                        ? 'text-[#D6CCC0] hover:bg-[#302923]'
                        : 'text-[#5A5248] hover:text-[#231F1C]'
                  }`}
                >
                  <Heart
                    className={`w-5 h-5 shrink-0 ${
                      locketSubTab === 'favorites'
                        ? 'fill-white text-white'
                        : 'text-[#D83A52]'
                    }`}
                  />
                  <span>Kỷ niệm đã lưu</span>
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      locketSubTab === 'favorites' ? 'text-white/90' : 'text-[#D83A52]'
                    }`}
                  >
                    ({favoriteLocketPosts.length})
                  </span>
                </button>
              </div>

            {locketSubTab === 'recent' ? (
              <>
            {/* Locket Family Frame (Collapsible or Full) */}
            {currentPost && (
              <section className="card-elevated rounded-[30px] overflow-hidden">
            <AnimatePresence mode="wait" initial={false}>
            {locketCollapsed ? (
              <motion.div
                key="locket-collapsed"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.18, ease: EASE_SMOOTH }}
                className="p-3.5 flex items-center gap-3 bg-gradient-to-r from-[#FFF7ED] to-[#FFFFFF]"
              >
                <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[#FF8A5B]/35 shrink-0">
                  <SafeImage
                    src={currentPost.imageUrl || currentPost.senderAvatar}
                    alt={currentPost.senderName}
                    className="w-full h-full object-cover"
                  />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-extrabold text-[#231F1C]">
                    <span className="truncate">{currentPost.senderName}</span>
                    <span className="text-xs font-semibold text-[#8A7152] shrink-0">
                      · {currentPost.createdAt}
                    </span>
                  </div>
                  <p className="text-sm text-[#5A5248] truncate mt-0.5">
                    {currentPost.voiceAudioUrl
                      ? `Lời nhắn thoại (${currentPost.voiceDurationSec ?? 3}s) · ${currentPost.caption}`
                      : currentPost.caption}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      toggleLocketFavorite(currentPost.id, 'senior', activeSeniorName)
                    }
                    aria-pressed={Boolean(currentPost.isFavorite)}
                    aria-label={
                      currentPost.isFavorite
                        ? 'Bỏ lưu khỏi Kỷ niệm yêu thích'
                        : 'Thả tim lưu vào Kỷ niệm yêu thích'
                    }
                    className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center transition-colors ${
                      currentPost.isFavorite
                        ? 'bg-[#D83A52] text-white'
                        : 'bg-[#FFF0F2] text-[#D83A52] border border-[#D83A52]/25 hover:bg-[#FFE3E8]'
                    }`}
                  >
                    <Heart
                      className={`w-5 h-5 ${
                        currentPost.isFavorite ? 'fill-white text-white' : ''
                      }`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleReadLocket}
                    className={`min-w-[44px] min-h-[44px] rounded-2xl flex items-center justify-center transition-colors ${
                      isReading
                        ? 'bg-[#231F1C] text-white'
                        : 'bg-[#FFF0E8] text-[#C84B1B] border border-[#FF8A5B]/40 hover:bg-[#FFE4D6]'
                    }`}
                    aria-label={isReading ? 'Dừng phát lời nhắn' : 'Nghe nhanh lời nhắn'}
                    title={isReading ? 'Dừng phát' : 'Nghe nhanh'}
                  >
                    {ttsLoading ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : isReading ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Volume2 className="w-5 h-5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={toggleLocketCollapsed}
                    className="min-h-[44px] px-3 rounded-2xl bg-[#F3EFE8] hover:bg-[#EAE2D6] text-[#231F1C] text-sm font-extrabold flex items-center gap-1 whitespace-nowrap transition-colors"
                    aria-expanded={false}
                  >
                    <span>Mở rộng</span>
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key={`locket-expanded-${currentPost.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE_SMOOTH }}
              >
                {currentPost.imageUrl ? (
                  <div className="relative aspect-[4/3] w-full bg-[#EFEAE2]">
                    <SafeImage
                      src={currentPost.imageUrl}
                      alt={`Ảnh gia đình từ ${currentPost.senderName}`}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-3 inset-x-3 flex items-start justify-between gap-2">
                      {currentPost.voiceAudioUrl ? (
                        <div className="bg-[#231F1C]/85 backdrop-blur-xs text-white text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1.5 shadow-sm">
                          <Mic className="w-3.5 h-3.5 text-[#FF8A5B] shrink-0" />
                          <span className="tabular-nums">
                            Voice {currentPost.senderName} · {currentPost.voiceDurationSec ?? 3}s
                          </span>
                        </div>
                      ) : (
                        <span />
                      )}

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            toggleLocketFavorite(currentPost.id, 'senior', activeSeniorName)
                          }
                          aria-pressed={Boolean(currentPost.isFavorite)}
                          aria-label={
                            currentPost.isFavorite
                              ? 'Đã lưu vào Kỷ niệm yêu thích'
                              : 'Thả tim lưu vào Kỷ niệm'
                          }
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 transition-all shadow-sm active:scale-[0.97] ${
                            currentPost.isFavorite
                              ? 'bg-[#D83A52] hover:bg-[#BE2F45] text-white'
                              : 'bg-black/55 hover:bg-black/75 backdrop-blur-xs text-white'
                          }`}
                        >
                          <Heart
                            className={`w-4 h-4 shrink-0 ${
                              currentPost.isFavorite
                                ? 'fill-white text-white'
                                : 'text-[#FF9EB0]'
                            }`}
                          />
                          <span>{currentPost.isFavorite ? 'Đã lưu' : 'Thả tim'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openLiveLocketShowcase(currentPost)}
                          className="min-h-[40px] px-3 rounded-xl bg-[#E26B3B] hover:bg-[#C85A2E] text-white text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors shadow-sm"
                          aria-label="Mở ảnh Locket toàn màn hình"
                        >
                          <Maximize2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Xem lớn</span>
                        </button>
                        <button
                          type="button"
                          onClick={toggleLocketCollapsed}
                          className="min-h-[40px] px-3 rounded-xl bg-black/55 hover:bg-black/75 backdrop-blur-xs text-white text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                          aria-expanded={true}
                        >
                          <span>Thu gọn</span>
                          <ChevronUp className="w-4 h-4 shrink-0" />
                        </button>
                      </div>
                    </div>

                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 pt-8 pb-3 flex items-end justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-white shrink-0">
                          <SafeImage
                            src={currentPost.senderAvatar}
                            alt={currentPost.senderName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="text-white leading-tight">
                          <p className="text-lg font-bold">{currentPost.senderName}</p>
                          <p className="text-sm text-white/85">{currentPost.createdAt}</p>
                        </div>
                      </div>

                      {locketPosts.length > 1 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white/90 mr-1 tabular-nums">
                            {locketIndex + 1}/{locketPosts.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              stopReading();
                              setLocketIndex(
                                (i) => (i - 1 + locketPosts.length) % locketPosts.length
                              );
                            }}
                            className="w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/65 transition-colors"
                            aria-label="Tin trước"
                          >
                            <ChevronLeft className="w-6 h-6" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              stopReading();
                              setLocketIndex((i) => (i + 1) % locketPosts.length);
                            }}
                            className="w-10 h-10 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/65 transition-colors"
                            aria-label="Tin tiếp theo"
                          >
                            <ChevronRight className="w-6 h-6" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-gradient-to-br from-[#FFF5EA] via-[#FAF0E1] to-[#F2E2CC] border-b border-[#E9DAC5] px-4 py-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-white shadow-xs shrink-0">
                          <SafeImage
                            src={currentPost.senderAvatar}
                            alt={currentPost.senderName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="leading-tight min-w-0">
                          <p className="text-lg font-extrabold text-[#231F1C] truncate">
                            {currentPost.senderName}
                            <span className="text-sm font-semibold text-[#8A7152] ml-1.5">
                              · {currentPost.senderRelation}
                            </span>
                          </p>
                          <p className="text-sm font-medium text-[#6B6257] mt-0.5">
                            Locket · {currentPost.createdAt}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={toggleLocketCollapsed}
                        className="min-h-[42px] px-3 rounded-xl bg-white/90 hover:bg-white border border-[#E4D6C1] text-[#231F1C] text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                        aria-expanded={true}
                      >
                        <span>Thu gọn</span>
                        <ChevronUp className="w-4 h-4 shrink-0" />
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      {currentPost.voiceAudioUrl ? (
                        <div className="inline-flex items-center gap-2 bg-[#231F1C] text-white text-xs font-bold px-3 py-1.5 rounded-xl">
                          <Mic className="w-3.5 h-3.5 text-[#FF8A5B] shrink-0" />
                          <span className="tabular-nums">
                            Voice từ {currentPost.senderName} · {currentPost.voiceDurationSec ?? 3}s
                          </span>
                        </div>
                      ) : (
                        <span className="text-xs font-semibold text-[#8A7152]">
                          Tin nhắn gia đình
                        </span>
                      )}

                      {locketPosts.length > 1 && (
                        <div className="flex items-center gap-1 shrink-0">
                          <span className="text-xs font-bold text-[#6B6257] mr-0.5 tabular-nums">
                            {locketIndex + 1}/{locketPosts.length}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              stopReading();
                              setLocketIndex(
                                (i) => (i - 1 + locketPosts.length) % locketPosts.length
                              );
                            }}
                            className="w-9 h-9 rounded-full bg-white/85 border border-[#E4D6C1] text-[#231F1C] flex items-center justify-center hover:bg-white transition-colors"
                            aria-label="Tin trước"
                          >
                            <ChevronLeft className="w-5 h-5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              stopReading();
                              setLocketIndex((i) => (i + 1) % locketPosts.length);
                            }}
                            className="w-9 h-9 rounded-full bg-white/85 border border-[#E4D6C1] text-[#231F1C] flex items-center justify-center hover:bg-white transition-colors"
                            aria-label="Tin tiếp theo"
                          >
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}

            <div className="p-5 space-y-5">
              {/* Highlighted reading text */}
              <p className="text-[19px] leading-relaxed font-medium text-[#231F1C] senior-ink">
                {captionWords.map((word, idx) => {
                  const isActive = isReading && idx === highlightedWordIdx;
                  const isPast = isReading && idx < highlightedWordIdx;
                  return (
                    <span
                      key={`${idx}-${word}`}
                      className={`inline-block mr-1.5 px-1 rounded-md transition-colors duration-150 ${
                        isActive
                          ? 'bg-[#FF8A5B] text-white font-bold'
                          : isPast
                            ? 'text-[#231F1C] senior-ink'
                            : isReading
                              ? 'text-[#7D756B]'
                              : 'text-[#231F1C] senior-ink'
                      }`}
                    >
                      {word}
                    </span>
                  );
                })}
              </p>

              {/* Action 0: One-Tap Favorite Keepsake Button for Ông Bà */}
              <button
                type="button"
                onClick={() =>
                  toggleLocketFavorite(currentPost.id, 'senior', activeSeniorName)
                }
                aria-pressed={Boolean(currentPost.isFavorite)}
                className={`w-full min-h-[56px] rounded-[20px] px-4 py-3 text-base sm:text-lg font-extrabold flex items-center justify-center gap-2.5 transition-all active:scale-[0.99] ${
                  currentPost.isFavorite
                    ? 'bg-[#FCECEF] text-[#B8253E] border-2 border-[#D83A52]/40 hover:bg-[#F9DDE3]'
                    : 'bg-[#FAF6F0] text-[#231F1C] border border-[#E2D8C8] hover:bg-[#F3ECE1]'
                }`}
              >
                <Heart
                  className={`w-5 h-5 shrink-0 ${
                    currentPost.isFavorite
                      ? 'fill-[#D83A52] text-[#D83A52]'
                      : 'text-[#D83A52]'
                  }`}
                />
                <span>
                  {currentPost.isFavorite
                    ? 'Đã lưu vào Kỷ niệm yêu thích · Chạm để bỏ lưu'
                    : 'Thả tim · Tự động lưu vào Kỷ niệm yêu thích'}
                </span>
              </button>

              {/* Action 1: Play Family Real Voice (if attached) OR Vietnamese Voice Read-Aloud */}
              <button
                type="button"
                onClick={handleToggleReadLocket}
                className={`w-full min-h-[62px] rounded-[20px] px-4 py-3.5 text-lg font-extrabold flex items-center justify-center gap-3 transition-colors active:scale-[0.99] ${
                  isReading
                    ? 'bg-[#231F1C] text-white'
                    : currentPost.voiceAudioUrl
                      ? 'bg-[#FF8A5B] text-white hover:bg-[#E26B3B] shadow-sm'
                      : 'bg-[#FFF0E8] text-[#C84B1B] border border-[#FF8A5B]/45 hover:bg-[#FFE4D6]'
                }`}
              >
                {ttsLoading ? (
                  <>
                    <Loader2 className="w-6 h-6 animate-spin shrink-0" />
                    <span>
                      {currentPost.voiceAudioUrl
                        ? `Đang mở voice của ${currentPost.senderName}...`
                        : 'Đang mở giọng đọc tiếng Việt...'}
                    </span>
                  </>
                ) : isReading ? (
                  <>
                    <MotionWaveBars variant="warm" />
                    <span>
                      {currentPost.voiceAudioUrl
                        ? `Đang phát giọng ${currentPost.senderName}...`
                        : 'Đang đọc lời nhắn...'}
                    </span>
                    <Square className="w-4 h-4 fill-current ml-1" />
                  </>
                ) : (
                  <>
                    <Volume2 className="w-6 h-6 shrink-0" />
                    <span className="tabular-nums">
                      {currentPost.voiceAudioUrl
                        ? `Nghe voice của ${currentPost.senderName} (${currentPost.voiceDurationSec ?? 3}s)`
                        : 'Nghe giọng đọc tiếng Việt'}
                    </span>
                  </>
                )}
              </button>

              {/* Action 2: Hold-to-Reply Voice Message (Two-Way Connection) */}
              <div className="space-y-3.5">
                <button
                  type="button"
                  onPointerDown={startVoiceRecording}
                  onPointerUp={stopVoiceRecording}
                  onPointerLeave={stopVoiceRecording}
                  onPointerCancel={stopVoiceRecording}
                  onContextMenu={(e) => e.preventDefault()}
                  disabled={transcribing}
                  className={`w-full min-h-[62px] rounded-[20px] px-4 py-3.5 text-lg font-extrabold flex items-center justify-center gap-2.5 select-none touch-none transition-all ${
                    isRecording
                      ? 'bg-[#D32F2F] text-white scale-[0.99] shadow-md'
                      : transcribing
                        ? 'bg-[#F3EFE8] text-[#615A52]'
                        : 'bg-[#EBF5EC] text-[#2E7D32] border border-[#2E7D32]/30 hover:bg-[#DFEFE1]'
                  }`}
                >
                  {transcribing ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                      <span>Đang chuyển giọng nói thành chữ...</span>
                    </>
                  ) : isRecording ? (
                    <>
                      <Mic className="w-6 h-6 shrink-0" />
                      <span className="tabular-nums">
                        Đang thu tiếng ({recordingSec}s) · Thả để gửi
                      </span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-6 h-6 shrink-0" />
                      <span>Nhấn giữ để nhắn lại</span>
                    </>
                  )}
                </button>

                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setShowQuickVoicePicker((v) => !v)}
                    className="text-sm font-semibold text-[#615A52] underline underline-offset-4 hover:text-[#231F1C]"
                  >
                    {showQuickVoicePicker
                      ? 'Ẩn câu nhắn nhanh'
                      : 'Hoặc bấm chọn câu nhắn nhanh'}
                  </button>
                </div>

                {showQuickVoicePicker && (
                  <div className="space-y-2 pt-1">
                    {QUICK_VOICE_REPLIES.map((phrase) => (
                      <button
                        key={phrase}
                        type="button"
                        onClick={() => {
                          addLocketVoiceReply({
                            locketPostId: currentPost.id,
                            transcript: phrase,
                            durationSec: 4,
                          });
                          setShowQuickVoicePicker(false);
                        }}
                        className="w-full text-left text-base font-semibold bg-[#FAF8F4] hover:bg-[#FFF0E8] border border-[#E6DDD0] rounded-xl px-3.5 py-2.5 text-[#231F1C] transition-colors"
                      >
                        “{phrase}”
                      </button>
                    ))}
                  </div>
                )}

                {/* Ông Ba's latest sent voice reply confirmation */}
                {currentPost.replies && currentPost.replies.length > 0 && (
                  <div className="bg-[#F6FAF6] border border-[#2E7D32]/20 rounded-2xl p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#2E7D32]">
                        Ông đã nhắn cho {currentPost.senderName} · {currentPost.replies[0].createdAt}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handlePlayOwnReply(
                            currentPost.replies![0].id,
                            currentPost.replies![0].transcript,
                            currentPost.replies![0].audioUrl
                          )
                        }
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                          playingOwnReplyId === currentPost.replies[0].id
                            ? 'bg-[#231F1C] text-white'
                            : 'bg-white text-[#2E7D32] border border-[#2E7D32]/25'
                        }`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        <span>
                          {playingOwnReplyId === currentPost.replies[0].id
                            ? 'Đang phát'
                            : 'Nghe lại'}
                        </span>
                      </button>
                    </div>
                    <p className="text-base font-medium text-[#231F1C] leading-snug">
                      “{currentPost.replies[0].transcript}”
                    </p>
                  </div>
                )}
              </div>
            </div>
              </motion.div>
            )}
            </AnimatePresence>
          </section>
        )}

            {!currentPost && (
              <section className="card-elevated rounded-[30px] p-6 text-center space-y-3">
                <p className="text-lg font-extrabold senior-ink">
                  Khung ảnh Locket gia đình đang trống
                </p>
                <p className="text-base text-[#615A52] senior-muted-text leading-relaxed">
                  Khi con cháu gửi ảnh hoặc lời nhắn thoại, khoảnh khắc gia đình sẽ tự động hiện lên tại đây.
                </p>
              </section>
            )}
              </>
            ) : (
              /* TAB 3B: KỶ NIỆM ĐÃ LƯU — Lưới ảnh lớn + Trình chiếu toàn màn hình */
              <section className="card-elevated rounded-[30px] p-5 sm:p-6 space-y-5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-xl sm:text-2xl font-extrabold senior-ink leading-tight">
                      Góc Kỷ Niệm Gia Đình
                    </h2>
                    <span className="text-sm font-bold text-[#D83A52] tabular-nums shrink-0">
                      {favoriteLocketPosts.length} kỷ niệm
                    </span>
                  </div>
                  <p className="text-base text-[#615A52] senior-muted-text leading-snug">
                    Những khoảnh khắc Ông/Bà đã thả tim hoặc con cháu đánh dấu đẹp được lưu giữ riêng tại đây.
                  </p>
                </div>

                {favoriteLocketPosts.length > 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setSlideshowInitialIndex(0);
                        setSlideshowAutoPlay(true);
                        setSlideshowOpen(true);
                      }}
                      className="w-full min-h-[60px] rounded-[20px] bg-[#D83A52] hover:bg-[#BE2F45] active:scale-[0.99] transition-all text-white text-lg font-extrabold flex items-center justify-center gap-2.5 px-5 shadow-sm"
                    >
                      <Play className="w-5 h-5 fill-current shrink-0" />
                      <span>Trình chiếu kỷ niệm toàn màn hình</span>
                    </button>

                    <div
                      className={`grid gap-3.5 ${
                        isDesktopLayout ? 'grid-cols-3' : 'grid-cols-2'
                      }`}
                    >
                      {favoriteLocketPosts.map((favPost, idx) => {
                        const thumbSrc = favPost.imageUrl || resolveLocketPostPhoto(favPost);
                        return (
                          <div
                            key={favPost.id}
                            className="group relative rounded-[22px] overflow-hidden border border-[#E5DDD0] bg-[#26201C] shadow-xs"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSlideshowInitialIndex(idx);
                                setSlideshowAutoPlay(false);
                                setSlideshowOpen(true);
                              }}
                              className="block w-full text-left focus-visible:outline-2 focus-visible:outline-[#D83A52]"
                              aria-label={`Mở xem kỷ niệm từ ${favPost.senderName}`}
                            >
                              <div className="relative aspect-[4/3] w-full bg-[#332B25]">
                                {thumbSrc ? (
                                  <SafeImage
                                    src={thumbSrc}
                                    alt={favPost.caption || `Kỷ niệm từ ${favPost.senderName}`}
                                    className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                                  />
                                ) : (
                                  <div className="w-full h-full flex items-center justify-center px-3 text-center bg-gradient-to-br from-[#FFF1E6] to-[#F3DFCE] text-[#5A483A] text-sm font-bold">
                                    {favPost.senderName}
                                  </div>
                                )}
                                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />

                                {favPost.voiceAudioUrl && (
                                  <div className="absolute top-2.5 left-2.5 bg-black/65 backdrop-blur-xs text-white text-[11px] font-bold px-2 py-1 rounded-lg flex items-center gap-1">
                                    <Volume2 className="w-3 h-3 text-[#FF9E75] shrink-0" />
                                    <span className="tabular-nums">
                                      {favPost.voiceDurationSec ?? 3}s
                                    </span>
                                  </div>
                                )}

                                <div className="absolute inset-x-0 bottom-0 p-3 text-white space-y-0.5">
                                  <p className="text-sm sm:text-base font-extrabold leading-tight truncate">
                                    {favPost.senderName}
                                  </p>
                                  <p className="text-[11px] sm:text-xs text-white/85 tabular-nums truncate">
                                    {favPost.favoritedAtLabel || favPost.createdAt}
                                  </p>
                                  {favPost.caption && (
                                    <p className="text-xs text-white/90 line-clamp-1 pt-0.5">
                                      {favPost.caption}
                                    </p>
                                  )}
                                </div>
                              </div>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleLocketFavorite(favPost.id, 'senior', activeSeniorName);
                              }}
                              aria-label="Bỏ lưu kỷ niệm này"
                              title="Bỏ lưu kỷ niệm"
                              className="absolute top-2 right-2 min-w-[40px] min-h-[40px] rounded-xl bg-[#D83A52]/90 hover:bg-[#BE2F45] text-white flex items-center justify-center shadow-sm transition-colors"
                            >
                              <Heart className="w-4 h-4 fill-white text-white" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div className="rounded-[24px] bg-[#FAF6F0] border border-[#E5DDD0] p-6 text-center space-y-4">
                    <div className="w-14 h-14 mx-auto rounded-2xl bg-[#FCECEF] text-[#D83A52] flex items-center justify-center">
                      <Heart className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5">
                      <p className="text-lg font-extrabold text-[#231F1C]">
                        Chưa có kỷ niệm nào được lưu giữ
                      </p>
                      <p className="text-base text-[#615A52] leading-relaxed">
                        Khi xem ảnh mới từ con cháu, Ông/Bà chỉ cần chạm nút Thả tim là ảnh sẽ tự động chuyển về đây để xem lại mãi.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setLocketSubTab('recent')}
                      className="w-full min-h-[54px] rounded-[20px] bg-[#231F1C] hover:bg-[#38322D] text-white text-base font-extrabold transition-colors"
                    >
                      Xem ảnh mới để thả tim lưu kỷ niệm
                    </button>
                  </div>
                )}
              </section>
            )}
            </div>

            {/* Safe Peer & Family Connections Dedicated Card */}
            <section className="card-elevated rounded-[30px] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <h2 className="text-xl font-extrabold senior-ink leading-snug">
                    Bạn đồng niên &amp; Kết nối
                  </h2>
                  <p className="text-base font-medium text-[#615A52] senior-muted-text leading-snug">
                    {connectBadgeCount > 0
                      ? `Có ${connectBadgeCount} lời mời và gợi ý kết nối mới từ người thân`
                      : 'Kết nối an toàn đã được gia đình xác minh'}
                  </p>
                </div>
                {connectBadgeCount > 0 && (
                  <span className="min-w-[26px] h-[26px] px-2 rounded-full bg-[#D32F2F] text-white text-xs font-extrabold flex items-center justify-center tabular-nums shrink-0 mt-0.5">
                    {connectBadgeCount}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setConnectionsSheetOpen(true)}
                className="w-full min-h-[56px] rounded-[20px] bg-[#FFF3EB] hover:bg-[#FFE6D6] border border-[#F3C8AE] text-[#C84B1B] text-base font-extrabold flex items-center justify-center gap-2 transition-colors"
              >
                <UserPlus className="w-5 h-5 shrink-0" />
                <span>Mở danh sách kết nối an toàn</span>
              </button>
            </section>
          </>
        )}

        {activeSection === 'chat' && (
          <DirectChatHub currentRole="senior" isNightTheme={isNightTheme} />
        )}
        </SkeletonContentSwap>
        </div>
      </div>

      {/* 7. Fixed Bottom Red SOS Button (Hold 3 seconds — Mobile / Phone frame only) */}
      {!isDesktopLayout && (
      <div className="senior-bottom-fade absolute inset-x-0 bottom-0 px-5 pb-4 pt-7 bg-gradient-to-t from-[#FAF9F6] via-[#FAF9F6] to-transparent">
        {sosHint && (
          <p className="text-center text-sm font-bold text-[#D32F2F] mb-2.5 bg-[#FDECEC] py-2 px-4 rounded-2xl">
            {sosHint}
          </p>
        )}
        <button
          type="button"
          onPointerDown={startHoldSOS}
          onPointerUp={cancelHoldSOS}
          onPointerLeave={cancelHoldSOS}
          onPointerCancel={cancelHoldSOS}
          onContextMenu={(e) => e.preventDefault()}
          onKeyDown={(e) => {
            if ((e.key === ' ' || e.key === 'Enter') && !isHoldingSOS) {
              e.preventDefault();
              startHoldSOS();
            }
          }}
          onKeyUp={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              cancelHoldSOS();
            }
          }}
          className="relative w-full min-h-[64px] rounded-[22px] bg-[#D32F2F] text-white font-extrabold text-lg overflow-hidden select-none touch-none shadow-md active:scale-[0.99] transition-transform"
        >
          <div
            className="absolute inset-y-0 left-0 bg-[#9A1B1B] transition-none"
            style={{ width: `${holdProgress}%` }}
          />
          <span className="relative z-10 flex items-center justify-center gap-2.5 px-4">
            <AlertTriangle className="w-6 h-6 shrink-0" />
            <span className="whitespace-nowrap">
              {isHoldingSOS
                ? `ĐANG KÍCH HOẠT SOS... (${remainingHoldSeconds}s)`
                : 'GỌI KHẨN CẤP SOS (Giữ 3 giây)'}
            </span>
          </span>
        </button>
      </div>
      )}

      {/* Smooth Push Overlay: Today's Companion Detail Screen */}
      <AnimatedPageOverlay
        open={Boolean(showCompanionDetail && todayCompanion)}
        overlayKey="senior-companion-detail"
        variant="push"
        zIndexClass="z-30"
      >
        {todayCompanion && (
          <div className="flex flex-col h-full bg-[#FAF9F6] text-[#231F1C]">
            <div className="flex items-center gap-3 px-4 py-4 border-b border-[#EAE2D6] bg-white">
              <button
                type="button"
                onClick={() => setShowCompanionDetail(false)}
                className="min-w-[48px] min-h-[48px] rounded-xl bg-[#F3EFE8] flex items-center justify-center text-[#231F1C]"
                aria-label="Quay lại"
              >
                <ChevronLeft className="w-7 h-7" />
              </button>
              <h2 className="text-xl font-bold">Bạn đồng hành hôm nay</h2>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar p-5 space-y-5">
              <div className="card-elevated rounded-2xl p-5 text-center">
                <div className="w-32 h-32 rounded-full overflow-hidden mx-auto border-4 border-[#FF8A5B]/30">
                  <SafeImage
                    src={todayCompanion.avatar}
                    alt={todayCompanion.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                <h3 className="text-2xl font-extrabold mt-4 text-[#231F1C]">
                  {todayCompanion.name}
                </h3>
                <p className="text-lg font-medium text-[#615A52] mt-1 flex items-center justify-center gap-2">
                  <GraduationCap className="w-5 h-5 text-[#FF8A5B] shrink-0" />
                  <span>{todayCompanion.university}</span>
                </p>
                <p className="text-base text-[#2E7D32] font-semibold mt-2 flex items-center justify-center gap-1.5">
                  <ShieldCheck className="w-5 h-5 shrink-0" />
                  <span>Đã xác minh CCCD & Thẻ sinh viên</span>
                </p>
              </div>

              {todayShift && (
                <div className="card-elevated rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between border-b border-[#F2EFE9] pb-3">
                    <span className="text-lg text-[#615A52]">Giờ đến thăm</span>
                    <span className="text-xl font-extrabold text-[#231F1C] tabular-nums">
                      {todayShift.dateLabel}, {todayShift.timeRange}
                    </span>
                  </div>

                  <div className="flex items-center justify-between border-b border-[#F2EFE9] pb-3">
                    <span className="text-lg text-[#615A52]">Trạng thái</span>
                    <span
                      className={`text-lg font-bold ${
                        todayShift.status === 'checked_in'
                          ? 'text-[#2E7D32]'
                          : todayShift.status === 'completed'
                            ? 'text-[#615A52]'
                            : 'text-[#E26B3B]'
                      }`}
                    >
                      {todayShift.status === 'checked_in'
                        ? `Đang ở cùng Ông (${todayShift.checkedInAt})`
                        : todayShift.status === 'completed'
                          ? 'Đã hoàn thành buổi hôm nay'
                          : 'Sắp đến nhà Ông'}
                    </span>
                  </div>

                  <div className="rounded-xl bg-[#F4FAF4] border border-[#DCECDC] p-3.5 flex items-start gap-2.5">
                    <ShieldCheck className="w-6 h-6 text-[#2E7D32] shrink-0 mt-0.5" />
                    <p className="text-base font-bold text-[#2E7D32] leading-snug">
                      {todayShift.isFreeWeeklyQuota
                        ? 'Suất ưu đãi 2 giờ miễn phí tuần này · An Niên tài trợ bảo hiểm · Không cần trả tiền mặt'
                        : todayShift.paymentStatus === 'pending_verification'
                          ? appMode === 'demo'
                            ? 'Anh Bửu đã chuyển khoản QR cho buổi hôm nay · Ông không cần đưa tiền mặt cho cháu'
                            : 'Gia đình đã chuyển khoản QR cho buổi hôm nay · Không cần trả tiền mặt'
                          : appMode === 'demo'
                            ? 'Anh Bửu đã thanh toán & bảo hiểm an toàn · Ông không cần trả thêm tiền mặt'
                            : 'Gia đình đã thanh toán & bảo hiểm an toàn · Không cần trả thêm tiền mặt'}
                    </p>
                  </div>

                  <div>
                    <p className="text-lg font-bold text-[#231F1C] mb-2">
                      Hoạt động cùng Ông:
                    </p>
                    <ul className="space-y-2">
                      {todayShift.activities.map((act) => (
                        <li
                          key={act}
                          className="text-lg text-[#231F1C] flex items-center gap-2.5"
                        >
                          <CheckCircle2 className="w-5 h-5 text-[#2E7D32] shrink-0" />
                          <span>{act}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  setActiveCall({
                    name: todayCompanion.name,
                    relation: `Bạn đồng hành · ${todayCompanion.university}`,
                    phone: todayCompanion.phone,
                    avatar: todayCompanion.avatar,
                  })
                }
                className="w-full min-h-[60px] rounded-2xl bg-[#2E7D32] hover:bg-[#256628] text-white text-xl font-bold flex items-center justify-center gap-3"
              >
                <Phone className="w-6 h-6" />
                <span>Gọi cho {todayCompanion.name.split(' ').slice(-2).join(' ')}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCompanionDetail(false)}
                className="w-full min-h-[56px] rounded-2xl bg-[#EFEAE2] text-[#231F1C] text-lg font-bold"
              >
                Quay lại màn hình chính
              </button>
            </div>
          </div>
        )}
      </AnimatedPageOverlay>

      {/* Smooth Modal Overlay: Medical ID & SOS Screen */}
      <AnimatedPageOverlay
        open={Boolean(emergency.active && emergency.triggeredBy === 'senior')}
        overlayKey="senior-medical-sos"
        variant="modal"
        zIndexClass="z-40"
      >
        <div className="flex flex-col h-full bg-[#FAF9F6] text-[#231F1C] overflow-y-auto no-scrollbar">
          <div className="bg-[#D32F2F] text-white px-5 pt-5 pb-6">
            <div className="flex items-center gap-3">
              <AlertTriangle className="w-8 h-8 shrink-0" />
              <div>
                <p className="text-sm font-semibold opacity-90">
                  {appMode === 'demo'
                    ? 'ĐÃ BÁO TỚI ANH BỬU'
                    : friends.length > 0
                      ? 'ĐÃ BÁO TỚI NGƯỜI THÂN ĐÃ KẾT NỐI'
                      : 'CHẾ ĐỘ KHẨN CẤP ĐỘC LẬP'}
                </p>
                <h2 className="text-2xl font-extrabold leading-tight">THẺ ID Y TẾ KHẨN CẤP</h2>
              </div>
            </div>
          </div>

          <div className="p-5 space-y-4 flex-1">
            {appMode === 'demo' ? (
              <div className="bg-white rounded-2xl border-2 border-[#D32F2F]/25 p-5 space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-[#EFEAE2] pb-4">
                  <div className="min-w-0">
                    <p className="text-sm text-[#615A52] font-medium">Họ và tên</p>
                    <p className="text-2xl font-extrabold text-[#231F1C] mt-0.5 leading-tight">
                      {MEDICAL_ID_ONG_BA.fullName}
                    </p>
                    <p className="text-lg text-[#615A52] mt-0.5 tabular-nums">
                      {MEDICAL_ID_ONG_BA.age} tuổi
                    </p>
                  </div>
                  <div className="bg-[#FDECEC] text-[#D32F2F] rounded-xl px-4 py-2.5 text-center shrink-0">
                    <p className="text-xs font-bold">NHÓM MÁU</p>
                    <p className="text-3xl font-extrabold tabular-nums">
                      {MEDICAL_ID_ONG_BA.bloodType}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="text-base text-[#615A52] font-medium">Bệnh nền</p>
                  <p className="text-xl font-bold text-[#231F1C] mt-1">
                    {MEDICAL_ID_ONG_BA.conditions}
                  </p>
                </div>

                <div className="border-t border-[#EFEAE2] pt-3">
                  <p className="text-base text-[#615A52] font-medium">Dị ứng thuốc / thức ăn</p>
                  <p className="text-xl font-bold text-[#2E7D32] mt-1">
                    {MEDICAL_ID_ONG_BA.allergies}
                  </p>
                </div>

                <div className="border-t border-[#EFEAE2] pt-3">
                  <p className="text-base text-[#615A52] font-medium">Địa chỉ nhà</p>
                  <p className="text-lg font-semibold text-[#231F1C] mt-1">
                    {MEDICAL_ID_ONG_BA.address}
                  </p>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border-2 border-[#D32F2F]/25 p-5 space-y-3">
                <p className="text-sm text-[#615A52] font-medium">Chủ tài khoản</p>
                <p className="text-2xl font-extrabold text-[#231F1C] leading-tight">
                  {activeSeniorName}
                </p>
                <p className="text-base text-[#615A52] leading-relaxed">
                  {friends.length > 0
                    ? `Đã kết nối ${friends.length} người thân. Bạn có thể gọi nhanh bên dưới hoặc gọi Cấp cứu 115.`
                    : 'Tài khoản chưa liên kết người thân. Bạn có thể gọi ngay Cấp cứu 115 bên dưới.'}
                </p>
              </div>
            )}

            <div className="space-y-3 pt-1">
              {appMode === 'demo' ? (
                <button
                  type="button"
                  onClick={() =>
                    setActiveCall({
                      name: MEDICAL_ID_ONG_BA.emergencyContactName,
                      relation: MEDICAL_ID_ONG_BA.emergencyContactRelation,
                      phone: MEDICAL_ID_ONG_BA.emergencyContactPhone,
                      avatar: ASSETS.avatarBuu,
                    })
                  }
                  className="w-full min-h-[60px] rounded-2xl bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.98] transition-transform text-white text-xl font-bold flex items-center justify-center gap-3 px-4"
                >
                  <Phone className="w-6 h-6 shrink-0" />
                  <span>Gọi Anh Bửu (Con trai)</span>
                </button>
              ) : friends[0] ? (
                <button
                  type="button"
                  onClick={() =>
                    setActiveCall({
                      name: friends[0].displayName,
                      relation: friends[0].relationLabel || 'Người thân',
                      phone: friends[0].phoneNumber || friends[0].maskedPhone || 'Kết nối An Niên',
                    })
                  }
                  className="w-full min-h-[60px] rounded-2xl bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.98] transition-transform text-white text-xl font-bold flex items-center justify-center gap-3 px-4"
                >
                  <Phone className="w-6 h-6 shrink-0" />
                  <span>Gọi {friends[0].displayName}</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={() =>
                  setActiveCall({
                    name: 'Cấp cứu Y tế 115',
                    relation: 'Trung tâm Cấp cứu TP.HCM',
                    phone: '115',
                    isEmergency: true,
                  })
                }
                className="w-full min-h-[60px] rounded-2xl bg-[#D32F2F] hover:bg-[#B71C1C] active:scale-[0.98] transition-transform text-white text-xl font-bold flex items-center justify-center gap-3 px-4"
              >
                <HeartPulse className="w-6 h-6 shrink-0" />
                <span>Gọi Cấp cứu 115</span>
              </button>

              <button
                type="button"
                onClick={cancelSOS}
                className="w-full min-h-[56px] rounded-2xl bg-[#EFEAE2] hover:bg-[#E5DFD5] text-[#231F1C] text-lg font-bold flex items-center justify-center gap-2 px-4"
              >
                <X className="w-6 h-6" />
                <span>Hủy báo động (Tôi ổn)</span>
              </button>
            </div>
          </div>
        </div>
      </AnimatedPageOverlay>

      {/* Smooth Modal Overlay: Active Phone Call Screen */}
      <AnimatedPageOverlay
        open={Boolean(activeCall)}
        overlayKey="senior-active-call"
        variant="modal"
        zIndexClass="z-50"
      >
        {activeCall && (
          <div className="flex flex-col h-full bg-[#231F1C] text-[#FAF9F6] px-6 py-8 justify-between">
            <div className="text-center mt-6">
              <p className="text-lg text-[#D6CFC5] font-medium">
                {activeCall.isEmergency ? 'Cuộc gọi khẩn cấp' : 'Đang gọi thoại...'}
              </p>
              <h2 className="text-3xl font-bold mt-2 tracking-tight">{activeCall.name}</h2>
              <p className="text-xl text-[#FF8A5B] mt-1 font-semibold tabular-nums">
                {callSeconds < 2 ? 'Đang đổ chuông...' : formatCallTime(callSeconds - 1)}
              </p>
            </div>

            <div className="flex flex-col items-center">
              {!activeCall.isEmergency ? (
                <div className="w-40 h-40 rounded-full overflow-hidden border-4 border-[#FF8A5B] shadow-xl">
                  <SafeImage
                    src={activeCall.avatar || ''}
                    alt={activeCall.name}
                    className="w-full h-full object-cover text-4xl"
                  />
                </div>
              ) : (
                <div className="w-36 h-36 rounded-full bg-[#D32F2F] flex items-center justify-center border-4 border-white/25 shadow-xl">
                  <Phone className="w-16 h-16 text-white" />
                </div>
              )}
              <p className="mt-5 text-lg text-[#D6CFC5]">{activeCall.relation}</p>
              <p className="text-base text-[#A39B90] tabular-nums mt-1">{activeCall.phone}</p>
            </div>

            <button
              type="button"
              onClick={() => setActiveCall(null)}
              className="w-full min-h-[64px] rounded-2xl bg-[#D32F2F] hover:bg-[#B71C1C] active:scale-[0.98] transition-transform text-white text-xl font-bold flex items-center justify-center gap-3 shadow-lg"
            >
              <PhoneOff className="w-7 h-7" />
              <span>Kết thúc cuộc gọi</span>
            </button>
          </div>
        )}
      </AnimatedPageOverlay>

      {/* Dedicated Senior Display & Accessibility Settings Sheet */}
      <SeniorDisplaySettingsSheet
        open={displaySettingsOpen}
        onClose={() => setDisplaySettingsOpen(false)}
        settings={seniorSettings}
        onUpdate={updateSeniorSettings}
      />

      {/* Real-Time Full-Screen Live Locket Showcase Overlay (Auto-pops on ANY tab with gentle chime) */}
      <LiveLocketOverlay
        post={incomingLiveLocket}
        seniorName={activeSeniorName}
        voicePlaybackRate={getVoicePlaybackRate(seniorSettings.voiceSpeed)}
        onClose={dismissIncomingLiveLocket}
        onToggleFavorite={(postId) =>
          toggleLocketFavorite(postId, 'senior', activeSeniorName)
        }
        onSendVoiceReply={addLocketVoiceReply}
      />

      {/* Full-Screen Keepsake Slideshow Modal for Favorite Lockets */}
      <FavoriteLocketSlideshowModal
        open={slideshowOpen}
        posts={favoriteLocketPosts}
        initialIndex={slideshowInitialIndex}
        autoPlayDefault={slideshowAutoPlay}
        voicePlaybackRate={getVoicePlaybackRate(seniorSettings.voiceSpeed)}
        onClose={() => setSlideshowOpen(false)}
        onToggleFavorite={(postId) =>
          toggleLocketFavorite(postId, 'senior', activeSeniorName)
        }
        onOpenQuickReply={(post) => openLiveLocketShowcase(post)}
      />
    </div>
  );
};
