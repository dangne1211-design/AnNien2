import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  Loader2,
  Mic,
  QrCode,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Square,
  UserPlus,
  Volume2,
  X,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import {
  PEER_QUICK_GREETINGS,
  SAFETY_REPORT_REASONS,
} from '../../data/initialData';
import { PeerFriend, PeerMessage } from '../../types/annhien';

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result.includes(',') ? result.split(',')[1] : result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

interface WindowWithBarcodeDetector extends Window {
  BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike;
}

export const SafePeerPanel: React.FC = () => {
  const {
    activeRole,
    peerPrivacy,
    peerDirectory,
    peerFriends,
    peerMessages,
    peerSuggestions,
    updatePeerPrivacy,
    pairPeerByQr,
    sendPeerGreeting,
    respondPeerSuggestion,
    reportSuspiciousPeer,
    showToast,
  } = useAnNhien();

  const isSenior = activeRole === 'senior';

  // Active sub-screen inside Bạn đồng niên tab
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [showQrPanel, setShowQrPanel] = useState(false);
  const [qrTab, setQrTab] = useState<'my_qr' | 'scan_qr'>('my_qr');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrInput, setQrInput] = useState('');
  const [pairingQr, setPairingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);

  // Optional live camera scan via BarcodeDetector
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraHint, setCameraHint] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const scanRafRef = useRef<number | null>(null);

  // Chat / Voice Greeting state
  const [textDraft, setTextDraft] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [transcribing, setTranscribing] = useState(false);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState(SAFETY_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [respondingSuggestionId, setRespondingSuggestionId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Record<string, string>>({});

  // Generate real scannable QR code data URL
  useEffect(() => {
    let cancelled = false;
    const payload = `ANNIEN:QR:${peerPrivacy.qrPairCode}`;
    QRCode.toDataURL(payload, {
      width: 220,
      margin: 2,
      color: {
        dark: '#231F1C',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [peerPrivacy.qrPairCode]);

  const stopCamera = () => {
    if (scanRafRef.current) {
      window.cancelAnimationFrame(scanRafRef.current);
      scanRafRef.current = null;
    }
    cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
    cameraStreamRef.current = null;
    setCameraActive(false);
  };

  const stopPlayback = () => {
    if (activeAudioRef.current) {
      activeAudioRef.current.pause();
      activeAudioRef.current.currentTime = 0;
      activeAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingMsgId(null);
    setLoadingAudioId(null);
  };

  useEffect(() => {
    return () => {
      stopCamera();
      stopPlayback();
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const activeFriends = useMemo(
    () =>
      peerFriends.filter(
        (f) => f.familyReviewStatus !== 'blocked' && f.verificationStatus !== 'blocked'
      ),
    [peerFriends]
  );

  const pendingSuggestions = useMemo(
    () => peerSuggestions.filter((s) => s.status === 'pending'),
    [peerSuggestions]
  );

  const selectedFriend: PeerFriend | null = useMemo(
    () => activeFriends.find((f) => f.id === selectedFriendId) ?? null,
    [activeFriends, selectedFriendId]
  );

  const friendMessages = useMemo(
    () =>
      selectedFriend
        ? peerMessages.filter((m) => m.peerFriendId === selectedFriend.id)
        : [],
    [peerMessages, selectedFriend]
  );

  // Sample unlinked QR peers for easy 1-tap meet-in-person demonstration
  const availableSampleQrPeers = useMemo(() => {
    const existingIds = new Set(peerFriends.map((f) => f.peerId));
    return peerDirectory.filter(
      (d) => !existingIds.has(d.peerId) && d.verificationStatus === 'verified'
    );
  }, [peerDirectory, peerFriends]);

  const handlePairQrSubmit = async (codeOverride?: string) => {
    const targetCode = (codeOverride ?? qrInput).trim();
    setQrError(null);
    if (!targetCode) {
      setQrError('Vui lòng nhập mã QR 6 ký tự trên máy của bạn đồng niên.');
      return;
    }
    setPairingQr(true);
    try {
      const res = await pairPeerByQr(targetCode);
      if (!res.ok) {
        setQrError(res.error || 'Không thể kết bạn bằng mã QR này.');
      } else {
        setQrInput('');
        stopCamera();
        setShowQrPanel(false);
      }
    } finally {
      setPairingQr(false);
    }
  };

  const handleStartCameraScan = async () => {
    setCameraHint(null);
    const win = window as WindowWithBarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia || !win.BarcodeDetector) {
      setCameraHint(
        'Trình duyệt này chưa hỗ trợ quét QR trực tiếp bằng camera. Bạn chỉ cần nhập mã 6 ký tự (ví dụ: AN-6904) ngay bên dưới để kết bạn ngay.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      cameraStreamRef.current = stream;
      setCameraActive(true);
      const detector = new win.BarcodeDetector({ formats: ['qr_code'] });

      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
        const tick = async () => {
          if (!videoRef.current || !cameraStreamRef.current) return;
          try {
            const found = await detector.detect(videoRef.current);
            const raw = found[0]?.rawValue;
            if (raw && raw.toUpperCase().includes('AN-')) {
              stopCamera();
              void handlePairQrSubmit(raw);
              return;
            }
          } catch {
            // continue scanning
          }
          scanRafRef.current = window.requestAnimationFrame(() => void tick());
        };
        scanRafRef.current = window.requestAnimationFrame(() => void tick());
      }, 150);
    } catch {
      setCameraHint(
        'Chưa được cấp quyền camera. Bạn hãy nhập mã 6 ký tự trên màn hình của bạn đồng niên ở ô bên dưới nhé.'
      );
    }
  };

  const handlePlayMessage = async (msg: PeerMessage) => {
    if (playingMsgId === msg.id) {
      stopPlayback();
      return;
    }
    stopPlayback();

    if (msg.audioUrl) {
      const audio = new Audio(msg.audioUrl);
      activeAudioRef.current = audio;
      setPlayingMsgId(msg.id);
      audio.onended = () => setPlayingMsgId(null);
      audio.onerror = () => setPlayingMsgId(null);
      void audio.play().catch(() => setPlayingMsgId(null));
      return;
    }

    const cached = ttsCacheRef.current[msg.id];
    if (cached) {
      const audio = new Audio(cached);
      activeAudioRef.current = audio;
      setPlayingMsgId(msg.id);
      audio.onended = () => setPlayingMsgId(null);
      audio.onerror = () => setPlayingMsgId(null);
      void audio.play().catch(() => setPlayingMsgId(null));
      return;
    }

    setLoadingAudioId(msg.id);
    try {
      const res = await fetch('/api/ai/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: msg.textContent,
          senderName: msg.senderName,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.audioBase64) {
          const url = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          ttsCacheRef.current[msg.id] = url;
          const audio = new Audio(url);
          activeAudioRef.current = audio;
          setLoadingAudioId(null);
          setPlayingMsgId(msg.id);
          audio.onended = () => setPlayingMsgId(null);
          audio.onerror = () => setPlayingMsgId(null);
          void audio.play().catch(() => setPlayingMsgId(null));
          return;
        }
      }
    } catch {
      // fall through to Web Speech API
    }

    setLoadingAudioId(null);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      const utter = new SpeechSynthesisUtterance(msg.textContent);
      utter.lang = 'vi-VN';
      utter.rate = 0.92;
      setPlayingMsgId(msg.id);
      utter.onend = () => setPlayingMsgId(null);
      utter.onerror = () => setPlayingMsgId(null);
      window.speechSynthesis.speak(utter);
    } else {
      showToast('Trình duyệt không hỗ trợ phát giọng nói lúc này.', 'default');
    }
  };

  const handleSendGreetingText = async (
    text: string,
    isVoice = true,
    durationSec = 4,
    audioUrl?: string
  ) => {
    if (!selectedFriend || !text.trim()) return;
    setSendingMsg(true);
    try {
      const res = await sendPeerGreeting(selectedFriend.id, text, {
        isVoice,
        voiceDurationSec: durationSec,
        audioUrl,
      });
      if (res.ok) {
        setTextDraft('');
      } else if (res.error) {
        showToast(res.error, 'default');
      }
    } finally {
      setSendingMsg(false);
    }
  };

  const handleToggleVoiceRecord = async () => {
    if (!selectedFriend) return;
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      return;
    }

    stopPlayback();
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast(
        'Thiết bị chưa bật micro — Bạn hãy chạm nhanh các câu chào thoại cỡ lớn bên dưới nhé!',
        'default'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recordStartRef.current = Date.now();
      setRecordSec(0);
      setIsRecording(true);

      recordTimerRef.current = window.setInterval(() => {
        setRecordSec(Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000)));
      }, 500);

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        setIsRecording(false);

        const duration = Math.max(
          2,
          Math.round((Date.now() - recordStartRef.current) / 1000)
        );
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 400) return;

        const objectUrl = URL.createObjectURL(blob);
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
          const data = await res.json().catch(() => ({}));
          const transcript =
            typeof data?.transcript === 'string' && data.transcript.trim()
              ? data.transcript.trim()
              : 'Chào bác! Chúc bác hôm nay thật mạnh khỏe, chiều rảnh mình trò chuyện nhé!';
          await handleSendGreetingText(transcript, true, duration, objectUrl);
        } catch {
          await handleSendGreetingText(
            'Chào bác! Chúc bác hôm nay nhiều sức khỏe và niềm vui nhé!',
            true,
            duration,
            objectUrl
          );
        } finally {
          setTranscribing(false);
        }
      };

      recorder.start();
    } catch {
      showToast(
        'Chưa có quyền dùng micro — Bạn có thể chạm nhanh các câu chào thoại cỡ lớn bên dưới.',
        'default'
      );
    }
  };

  const handleSubmitReport = async () => {
    if (!selectedFriend) return;
    setSubmittingReport(true);
    try {
      const res = await reportSuspiciousPeer({
        targetPeerId: selectedFriend.peerId,
        targetName: selectedFriend.name,
        targetArea: selectedFriend.area,
        reportedByRole: activeRole === 'senior' ? 'senior' : 'family',
        reason: reportReason,
        details: reportDetails.trim() || reportReason,
        blockImmediately: true,
      });
      if (res.ok) {
        setShowReportBox(false);
        setReportDetails('');
        setSelectedFriendId(null);
      }
    } finally {
      setSubmittingReport(false);
    }
  };

  // =========================================================================
  // VIEW A: LARGE-BUTTON PEER VOICE GREETING & CHAT ROOM
  // =========================================================================
  if (selectedFriend) {
    return (
      <div className="space-y-3.5">
        {/* Peer Chat Header */}
        <div className="bg-white rounded-2xl border border-[#E6DDD0] p-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => {
                stopPlayback();
                setShowReportBox(false);
                setSelectedFriendId(null);
              }}
              aria-label="Quay lại danh sách bạn đồng niên"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F3EFE8] hover:bg-[#EAE2D6] text-[#231F1C] flex items-center justify-center shrink-0"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p
                className={`${
                  isSenior ? 'text-base' : 'text-sm'
                } font-extrabold text-[#231F1C] truncate`}
              >
                {selectedFriend.name}
              </p>
              <p className="text-xs text-[#615A52] truncate">
                {selectedFriend.area} · {selectedFriend.hobbies.slice(0, 2).join(', ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowReportBox((prev) => !prev)}
            className="min-h-[40px] px-2.5 rounded-xl bg-[#FDF2F2] hover:bg-[#FBE2E2] border border-[#D32F2F]/25 text-[#D32F2F] text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
            <span>Báo cáo</span>
          </button>
        </div>

        {/* Inline Report & Instant Block Panel */}
        {showReportBox && (
          <div className="bg-[#FFF5F5] rounded-2xl border border-[#D32F2F]/30 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-extrabold text-[#B71C1C] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>Chặn & Báo cáo dấu hiệu bất thường</span>
              </p>
              <button
                type="button"
                onClick={() => setShowReportBox(false)}
                className="text-[#615A52] p-1"
                aria-label="Đóng khung báo cáo"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              {SAFETY_REPORT_REASONS.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setReportReason(reason)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                    reportReason === reason
                      ? 'bg-[#D32F2F] text-white border-[#D32F2F]'
                      : 'bg-white text-[#231F1C] border-[#E8D5D5] hover:bg-[#FDECEC]'
                  }`}
                >
                  {reason}
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Ghi chú thêm cho Con cháu và Admin (không bắt buộc)..."
              className="w-full min-h-[42px] px-3 rounded-xl bg-white border border-[#E8D5D5] text-xs text-[#231F1C] focus:outline-none focus:border-[#D32F2F]"
            />
            <button
              type="button"
              disabled={submittingReport}
              onClick={() => void handleSubmitReport()}
              className="w-full min-h-[46px] rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              {submittingReport ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <>
                  <ShieldAlert className="w-4 h-4" />
                  <span>Chặn ngay & Gửi báo cáo lên Admin</span>
                </>
              )}
            </button>
          </div>
        )}

        {/* Messages Feed with Large Play Voice Buttons */}
        <div className="space-y-2.5 max-h-60 overflow-y-auto no-scrollbar pr-0.5">
          {friendMessages.length === 0 ? (
            <p className="text-center text-xs text-[#615A52] bg-white rounded-2xl border border-[#E6DDD0] p-4">
              Hãy bấm nút nói lớn bên dưới để gửi lời chào đầu tiên tới {selectedFriend.name}!
            </p>
          ) : (
            friendMessages.map((msg) => {
              const isMine = msg.senderType === 'senior';
              const isPlaying = playingMsgId === msg.id;
              const isLoading = loadingAudioId === msg.id;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl p-3.5 space-y-2 ${
                      isMine
                        ? 'bg-[#231F1C] text-[#FAF9F6]'
                        : 'bg-white border border-[#E6DDD0] text-[#231F1C]'
                    }`}
                  >
                    <p className={`${isSenior ? 'text-base' : 'text-sm'} leading-snug font-medium`}>
                      {msg.textContent}
                    </p>
                    <div className="flex items-center justify-between gap-3 pt-0.5">
                      <button
                        type="button"
                        onClick={() => void handlePlayMessage(msg)}
                        className={`min-h-[40px] px-3 rounded-xl text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                          isPlaying
                            ? 'bg-[#C84B1B] text-white'
                            : isMine
                              ? 'bg-white/15 hover:bg-white/25 text-[#FAF9F6]'
                              : 'bg-[#FFF3EB] hover:bg-[#FFE5D4] text-[#C84B1B]'
                        }`}
                      >
                        {isLoading ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : isPlaying ? (
                          <Square className="w-3.5 h-3.5 fill-current" />
                        ) : (
                          <Volume2 className="w-4 h-4" />
                        )}
                        <span className="tabular-nums">
                          {isPlaying ? 'Đang nghe...' : `Nghe lời chào (${msg.voiceDurationSec}s)`}
                        </span>
                      </button>
                      <span
                        className={`text-[11px] tabular-nums ${
                          isMine ? 'text-[#C8BEB2]' : 'text-[#8A7152]'
                        }`}
                      >
                        {msg.createdAtLabel}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Giant Primary Voice Greeting Recorder */}
        <section className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-3">
          <button
            type="button"
            disabled={transcribing || sendingMsg}
            onClick={() => void handleToggleVoiceRecord()}
            className={`w-full min-h-[56px] px-4 rounded-2xl font-extrabold flex items-center justify-center gap-2.5 transition-all active:scale-[0.99] whitespace-nowrap ${
              isRecording
                ? 'bg-[#D32F2F] text-white shadow-md'
                : 'bg-[#2E7D32] hover:bg-[#256628] text-white shadow-sm'
            } ${isSenior ? 'text-base' : 'text-sm'}`}
          >
            {transcribing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                <span>Đang chuyển giọng nói thành lời chào...</span>
              </>
            ) : isRecording ? (
              <>
                <Square className="w-5 h-5 fill-current shrink-0" />
                <span className="tabular-nums">
                  Đang thu âm ({recordSec}s) · Bấm để gửi ngay
                </span>
              </>
            ) : (
              <>
                <Mic className="w-5 h-5 shrink-0" />
                <span>Bấm để nói lời chào thoại</span>
              </>
            )}
          </button>

          {/* 1-Tap Large Quick Voice Greetings */}
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold text-[#615A52]">
              Hoặc chọn 1 chạm câu chào thoại nhanh
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              {PEER_QUICK_GREETINGS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={sendingMsg}
                  onClick={() => void handleSendGreetingText(preset, true, 4)}
                  className={`w-full text-left ${
                    isSenior ? 'min-h-[48px] text-sm' : 'min-h-[42px] text-xs'
                  } px-3.5 py-2.5 rounded-xl bg-[#FAF5ED] hover:bg-[#F1E6D6] border border-[#E6DDD0] font-bold text-[#231F1C] flex items-center justify-between gap-2 transition-colors`}
                >
                  <span className="leading-snug">{preset}</span>
                  <Send className="w-4 h-4 text-[#C84B1B] shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Optional Text Greeting Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendGreetingText(textDraft, false, 3);
            }}
            className="flex items-center gap-2 pt-1 border-t border-[#EFEAE2]"
          >
            <input
              type="text"
              value={textDraft}
              onChange={(e) => setTextDraft(e.target.value)}
              placeholder="Hoặc gõ lời nhắn cho bạn đồng niên..."
              className={`flex-1 min-w-0 ${
                isSenior ? 'min-h-[48px] text-base' : 'min-h-[44px] text-xs'
              } px-3.5 rounded-xl bg-[#FAF9F6] border border-[#DDD3C4] focus:border-[#C84B1B] focus:outline-none text-[#231F1C] font-medium`}
            />
            <button
              type="submit"
              disabled={sendingMsg || !textDraft.trim()}
              className={`${
                isSenior ? 'min-h-[48px] px-4 text-sm' : 'min-h-[44px] px-3.5 text-xs'
              } rounded-xl bg-[#231F1C] hover:bg-[#3A332E] disabled:opacity-45 text-white font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0`}
            >
              <Send className="w-4 h-4" />
              <span>Gửi</span>
            </button>
          </form>
        </section>
      </div>
    );
  }

  // =========================================================================
  // VIEW B: SAFE PEER FRIENDS HOME (STEALTH SHIELD + QR PAIRING + LIST)
  // =========================================================================
  return (
    <div className="space-y-4">
      {/* 1. Stealth Privacy Mode Card (Ẩn tìm kiếm lạ — ON by default) */}
      <section className="rounded-2xl bg-[#EEF7EF] border border-[#C6E1C8] p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <ShieldCheck className="w-5 h-5 text-[#2E7D32] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p
                className={`${
                  isSenior ? 'text-sm' : 'text-xs'
                } font-extrabold text-[#1E5622]`}
              >
                {peerPrivacy.hideFromStrangerSearch
                  ? 'Đang bật chế độ Ẩn tìm kiếm lạ'
                  : 'Đang tạm tắt Ẩn tìm kiếm lạ'}
              </p>
              <p className="text-[11px] text-[#2D5B30] leading-relaxed mt-0.5">
                {peerPrivacy.hideFromStrangerSearch
                  ? 'Người lạ không thể tìm thấy tài khoản của bạn. Chỉ kết bạn được qua Mã QR gặp mặt trực tiếp hoặc gợi ý từ người thân đã xác minh.'
                  : 'Khuyến nghị bật lại chế độ Ẩn tìm kiếm lạ để chặn triệt để tin nhắn rác và lừa đảo.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              void updatePeerPrivacy({
                hideFromStrangerSearch: !peerPrivacy.hideFromStrangerSearch,
              })
            }
            className={`min-h-[36px] px-2.5 rounded-xl text-[11px] font-extrabold whitespace-nowrap shrink-0 transition-colors ${
              peerPrivacy.hideFromStrangerSearch
                ? 'bg-white text-[#2E7D32] border border-[#B9D9BC]'
                : 'bg-[#2E7D32] text-white'
            }`}
          >
            {peerPrivacy.hideFromStrangerSearch ? 'Đang bảo vệ' : 'Bật bảo vệ'}
          </button>
        </div>

        <p className="text-[11px] font-semibold text-[#3C6A40] pt-1 border-t border-[#D3E8D5]">
          Khu vực: {peerPrivacy.peerArea} · Sở thích: {peerPrivacy.peerHobbies.join(', ')}
        </p>
      </section>

      {/* 2. Large Primary Button: Meet-in-Person QR Pairing */}
      <section className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-3">
        <button
          type="button"
          onClick={() => {
            if (showQrPanel) stopCamera();
            setShowQrPanel((prev) => !prev);
          }}
          className={`w-full ${
            isSenior ? 'min-h-[54px] text-base' : 'min-h-[48px] text-sm'
          } px-4 rounded-2xl bg-[#C84B1B] hover:bg-[#B24015] text-white font-extrabold flex items-center justify-center gap-2.5 shadow-xs whitespace-nowrap transition-colors`}
        >
          <QrCode className="w-5 h-5 shrink-0" />
          <span>{showQrPanel ? 'Đóng khung Mã QR gặp mặt' : 'Kết bạn bằng Mã QR gặp mặt'}</span>
        </button>

        {showQrPanel && (
          <div className="pt-2 border-t border-[#EFEAE2] space-y-3">
            {/* Switch between My QR and Scan/Enter Peer QR */}
            <div className="grid grid-cols-2 gap-1.5 bg-[#F3EFE8] p-1 rounded-xl">
              <button
                type="button"
                onClick={() => {
                  stopCamera();
                  setQrTab('my_qr');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap ${
                  qrTab === 'my_qr'
                    ? 'bg-white text-[#231F1C] shadow-2xs'
                    : 'text-[#615A52]'
                }`}
              >
                Mã QR của tôi
              </button>
              <button
                type="button"
                onClick={() => setQrTab('scan_qr')}
                className={`min-h-[40px] rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap ${
                  qrTab === 'scan_qr'
                    ? 'bg-white text-[#231F1C] shadow-2xs'
                    : 'text-[#615A52]'
                }`}
              >
                Quét / Nhập mã bạn
              </button>
            </div>

            {qrTab === 'my_qr' ? (
              <div className="flex flex-col items-center text-center space-y-2.5 py-1">
                <div className="p-3 bg-white rounded-2xl border border-[#E6DDD0] shadow-xs">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={`Mã QR gặp mặt An Niên ${peerPrivacy.qrPairCode}`}
                      className="w-40 h-40 block"
                    />
                  ) : (
                    <div className="w-40 h-40 flex items-center justify-center bg-[#FAF9F6] rounded-xl">
                      <QrCode className="w-12 h-12 text-[#8A7152]" />
                    </div>
                  )}
                </div>
                <div>
                  <p className="text-xs font-bold text-[#615A52]">Mã gặp mặt trực tiếp</p>
                  <p className="text-xl font-extrabold text-[#231F1C] tracking-wider tabular-nums mt-0.5">
                    {peerPrivacy.qrPairCode}
                  </p>
                  <p className="text-[11px] text-[#615A52] max-w-[260px] mx-auto mt-1">
                    Đưa mã này cho bạn đồng niên gặp tại công viên hoặc CLB quét để kết bạn an toàn.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void updatePeerPrivacy({ rotateQrCode: true })}
                  className="min-h-[40px] px-3.5 rounded-xl bg-[#F5F0E8] hover:bg-[#EAE2D6] text-xs font-extrabold text-[#231F1C] flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Đổi mã QR mới</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Camera QR Scanner */}
                {cameraActive ? (
                  <div className="space-y-2">
                    <div className="relative rounded-2xl overflow-hidden bg-[#231F1C] aspect-[4/3]">
                      <video
                        ref={videoRef}
                        muted
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="w-full min-h-[42px] rounded-xl bg-[#F3EFE8] text-xs font-extrabold text-[#231F1C]"
                    >
                      Tắt camera quét mã
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartCameraScan()}
                    className="w-full min-h-[46px] rounded-xl bg-[#231F1C] hover:bg-[#3A332E] text-white text-xs font-extrabold flex items-center justify-center gap-2 whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4 text-[#F5C689]" />
                    <span>Mở camera quét mã QR trực tiếp</span>
                  </button>
                )}

                {cameraHint && (
                  <p className="text-[11px] font-semibold text-[#8A5A2B] bg-[#FFF8EE] border border-[#F0DEC4] rounded-xl px-3 py-2">
                    {cameraHint}
                  </p>
                )}

                {/* Direct 6-char QR Code Input */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handlePairQrSubmit();
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    type="text"
                    value={qrInput}
                    onChange={(e) => {
                      setQrInput(e.target.value.toUpperCase());
                      if (qrError) setQrError(null);
                    }}
                    placeholder="Nhập mã QR (VD: AN-6904)"
                    className={`flex-1 min-w-0 ${
                      isSenior ? 'min-h-[48px] text-base' : 'min-h-[44px] text-sm'
                    } px-3.5 rounded-xl bg-[#FAF9F6] border border-[#DDD3C4] focus:border-[#C84B1B] focus:outline-none font-extrabold text-[#231F1C] uppercase tracking-wide tabular-nums`}
                  />
                  <button
                    type="submit"
                    disabled={pairingQr}
                    className={`${
                      isSenior ? 'min-h-[48px] px-4 text-sm' : 'min-h-[44px] px-3.5 text-xs'
                    } rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white font-extrabold flex items-center gap-1.5 whitespace-nowrap shrink-0`}
                  >
                    {pairingQr ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <span>Kết bạn</span>
                    )}
                  </button>
                </form>

                {qrError && (
                  <p className="text-xs font-semibold text-[#D32F2F]">{qrError}</p>
                )}

                {/* Quick Meet-in-Person Sample QR Cards for effortless testing */}
                {availableSampleQrPeers.length > 0 && (
                  <div className="space-y-1.5 pt-1 border-t border-[#EFEAE2]">
                    <p className="text-[11px] font-extrabold text-[#615A52]">
                      Thử quét nhanh mã QR gặp mặt tại CLB công viên:
                    </p>
                    <div className="space-y-1.5">
                      {availableSampleQrPeers.slice(0, 2).map((peer) => (
                        <button
                          key={peer.peerId}
                          type="button"
                          disabled={pairingQr}
                          onClick={() => void handlePairQrSubmit(peer.qrCode)}
                          className="w-full min-h-[48px] px-3 py-2 rounded-xl bg-[#FAF5ED] hover:bg-[#F1E6D6] border border-[#E6DDD0] flex items-center justify-between gap-2 text-left transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#231F1C] truncate">
                              {peer.name} ({peer.age} tuổi)
                            </p>
                            <p className="text-[11px] text-[#615A52] truncate">
                              {peer.area} · {peer.hobbies.slice(0, 2).join(', ')}
                            </p>
                          </div>
                          <span className="text-xs font-extrabold text-[#C84B1B] tabular-nums whitespace-nowrap shrink-0">
                            Quét {peer.qrCode}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 3. Family-Verified Suggestions (Gợi ý từ người thân đã xác minh) */}
      {pendingSuggestions.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-extrabold text-[#615A52] tabular-nums">
            Gợi ý từ người thân đã xác minh ({pendingSuggestions.length})
          </h3>
          <div className="space-y-2.5">
            {pendingSuggestions.map((sug) => (
              <article
                key={sug.id}
                className="bg-[#FFF9F2] rounded-2xl border border-[#EED8BD] p-3.5 space-y-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#9A6A33]">
                    {sug.suggestedByName} giới thiệu · {sug.createdAtLabel}
                  </p>
                  <p
                    className={`${
                      isSenior ? 'text-base' : 'text-sm'
                    } font-extrabold text-[#231F1C] mt-0.5`}
                  >
                    {sug.name} ({sug.age} tuổi)
                  </p>
                  <p className="text-xs text-[#615A52] mt-0.5">
                    {sug.area} · {sug.hobbies.join(', ')}
                  </p>
                  <p className="text-xs text-[#3E3730] mt-1.5 leading-relaxed">
                    “{sug.note}”
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={respondingSuggestionId === sug.id}
                    onClick={async () => {
                      setRespondingSuggestionId(sug.id);
                      try {
                        await respondPeerSuggestion(sug.id, 'accept');
                      } finally {
                        setRespondingSuggestionId(null);
                      }
                    }}
                    className={`${
                      isSenior ? 'min-h-[48px] text-sm' : 'min-h-[42px] text-xs'
                    } rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap`}
                  >
                    <UserPlus className="w-4 h-4 shrink-0" />
                    <span>Kết bạn ngay</span>
                  </button>
                  <button
                    type="button"
                    disabled={respondingSuggestionId === sug.id}
                    onClick={async () => {
                      setRespondingSuggestionId(sug.id);
                      try {
                        await respondPeerSuggestion(sug.id, 'dismiss');
                      } finally {
                        setRespondingSuggestionId(null);
                      }
                    }}
                    className={`${
                      isSenior ? 'min-h-[48px] text-sm' : 'min-h-[42px] text-xs'
                    } rounded-xl bg-white hover:bg-[#F3EFE8] border border-[#E2D6C5] text-[#5A5248] font-bold whitespace-nowrap`}
                  >
                    Để sau
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* 4. Connected Same-Age Peer Friends List */}
      <section className="space-y-2">
        <h3 className="text-xs font-extrabold text-[#615A52] tabular-nums">
          Bạn đồng niên đang kết nối ({activeFriends.length})
        </h3>
        {activeFriends.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E6DDD0] p-5 text-center space-y-1.5">
            <p className="text-sm font-extrabold text-[#231F1C]">
              Chưa có bạn đồng niên nào
            </p>
            <p className="text-xs text-[#615A52]">
              Hãy quét mã QR khi gặp bạn ở công viên hoặc chấp nhận gợi ý từ con cháu để bắt đầu gửi lời chào thoại.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {activeFriends.map((friend) => (
              <article
                key={friend.id}
                className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className={`${
                        isSenior ? 'text-base' : 'text-sm'
                      } font-extrabold text-[#231F1C] truncate`}
                    >
                      {friend.name} ({friend.age} tuổi)
                    </p>
                    <p className="text-xs text-[#615A52] mt-0.5">
                      {friend.area} · {friend.hobbies.join(', ')}
                    </p>
                    <p className="text-[11px] font-semibold text-[#2E7D32] mt-1 flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {friend.familyReviewStatus === 'family_verified'
                          ? 'Người thân đã xác nhận an toàn'
                          : friend.connectionSource === 'qr_in_person'
                            ? 'Kết bạn qua QR gặp mặt · Đã báo cho Con cháu'
                            : 'Gợi ý từ người thân'}
                      </span>
                    </p>
                  </div>
                </div>

                {friend.lastGreetingText && (
                  <p className="text-xs text-[#4A433B] bg-[#FAF7F2] rounded-xl px-3 py-2 line-clamp-2">
                    “{friend.lastGreetingText}”
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => setSelectedFriendId(friend.id)}
                  className={`w-full ${
                    isSenior ? 'min-h-[50px] text-sm' : 'min-h-[44px] text-xs'
                  } px-4 rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white font-extrabold flex items-center justify-center gap-2 whitespace-nowrap transition-colors`}
                >
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Gửi lời chào thoại & Trò chuyện</span>
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
