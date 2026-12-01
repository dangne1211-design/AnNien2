import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Heart,
  Loader2,
  Mic,
  Send,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { LocketPost } from '../../types/annhien';
import { resolveLocketPostPhoto } from '../../assets/realPhotos';
import {
  blobToLiveLocketAudioDataUrl,
  isLocketChimeMuted,
  playGentleLocketChime,
  setLocketChimeMuted,
} from '../../lib/liveLocketRepo';
import { SafeImage } from '../SafeImage';
import { AnimatedPageOverlay, MotionWaveBars } from '../shared/AnNienMotion';

interface LiveLocketOverlayProps {
  post: LocketPost | null;
  seniorName: string;
  voicePlaybackRate: number;
  onClose: () => void;
  onToggleFavorite?: (postId: string) => void;
  onSendVoiceReply: (params: {
    locketPostId: string;
    transcript: string;
    durationSec: number;
    audioUrl?: string;
  }) => Promise<void> | void;
}

const QUICK_FALLBACK_REPLIES = [
  'Ông bà xem ảnh rồi, đẹp quá con ơi!',
  'Nhìn con cháu vui khỏe ông bà mừng lắm!',
  'Ông bà khỏe, cuối tuần sang chơi với ông bà nha!',
];

const MAX_REPLY_SECONDS = 25;

function formatTimer(sec: number): string {
  const mm = String(Math.floor(sec / 60)).padStart(2, '0');
  const ss = String(sec % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

export const LiveLocketOverlay: React.FC<LiveLocketOverlayProps> = ({
  post,
  seniorName,
  voicePlaybackRate,
  onClose,
  onToggleFavorite,
  onSendVoiceReply,
}) => {
  const [chimeMuted, setChimeMuted] = useState<boolean>(() => isLocketChimeMuted());
  const [isRecording, setIsRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [isSendingReply, setIsSendingReply] = useState(false);
  const [replySentSuccess, setReplySentSuccess] = useState(false);
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [micErrorHint, setMicErrorHint] = useState<string | null>(null);
  const [isPlayingSenderVoice, setIsPlayingSenderVoice] = useState(false);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const senderAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopSenderAudio = () => {
    if (senderAudioRef.current) {
      senderAudioRef.current.pause();
      senderAudioRef.current.currentTime = 0;
      senderAudioRef.current = null;
    }
    setIsPlayingSenderVoice(false);
  };

  const cleanupRecorder = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    mediaRecorderRef.current = null;
    setIsRecording(false);
  };

  useEffect(() => {
    setReplySentSuccess(false);
    setShowQuickReplies(false);
    setMicErrorHint(null);
    setRecordSec(0);
    stopSenderAudio();
    cleanupRecorder();
  }, [post?.id]);

  useEffect(() => {
    return () => {
      stopSenderAudio();
      cleanupRecorder();
    };
  }, []);

  const handleToggleChimeMute = () => {
    const next = !chimeMuted;
    setChimeMuted(next);
    setLocketChimeMuted(next);
    if (!next) {
      playGentleLocketChime(true);
    }
  };

  const handleToggleSenderVoice = async () => {
    if (!post?.voiceAudioUrl) return;
    if (isPlayingSenderVoice) {
      stopSenderAudio();
      return;
    }
    stopSenderAudio();
    try {
      const audio = new Audio(post.voiceAudioUrl);
      audio.playbackRate = voicePlaybackRate;
      senderAudioRef.current = audio;
      setIsPlayingSenderVoice(true);
      audio.onended = () => setIsPlayingSenderVoice(false);
      audio.onerror = () => setIsPlayingSenderVoice(false);
      await audio.play();
    } catch {
      setIsPlayingSenderVoice(false);
    }
  };

  const startQuickVoiceRecording = async () => {
    if (!post || isRecording || isSendingReply) return;
    stopSenderAudio();
    setMicErrorHint(null);
    setReplySentSuccess(false);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setMicErrorHint('Thiết bị chưa mở micro. Ông/Bà có thể chạm câu trả lời nhanh bên dưới.');
      setShowQuickReplies(true);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      cancelledRef.current = false;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const options: MediaRecorderOptions = { audioBitsPerSecond: 24000 };
      if (mimeType) options.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, options);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (recordTimerRef.current) {
          window.clearInterval(recordTimerRef.current);
          recordTimerRef.current = null;
        }
        setIsRecording(false);

        if (cancelledRef.current) {
          cancelledRef.current = false;
          return;
        }

        const durationSec = Math.max(
          1,
          Math.min(MAX_REPLY_SECONDS, Math.round((Date.now() - recordStartRef.current) / 1000))
        );
        const blob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });

        if (blob.size < 350) {
          setMicErrorHint('Đoạn ghi âm hơi ngắn — Ông/Bà nói khoảng 2 giây rồi bấm gửi nhé.');
          return;
        }

        setIsSendingReply(true);
        try {
          const audioDataUrl = await blobToLiveLocketAudioDataUrl(blob);
          let transcript = `Lời nhắn thoại từ ${seniorName} (${durationSec} giây)`;

          // Fast best-effort transcription with a strict 3.5s timeout so real-time voice delivery stays instant
          try {
            const base64 = audioDataUrl.includes(',') ? audioDataUrl.split(',')[1] : audioDataUrl;
            const controller = new AbortController();
            const timeoutId = window.setTimeout(() => controller.abort(), 3500);
            const res = await fetch('/api/ai/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: blob.type || 'audio/webm',
              }),
              signal: controller.signal,
            });
            window.clearTimeout(timeoutId);
            if (res.ok) {
              const data = await res.json();
              if (data.transcript && String(data.transcript).trim()) {
                transcript = String(data.transcript).trim();
              }
            }
          } catch {
            // Keep instant voice reply even if transcription times out or is unavailable
          }

          await onSendVoiceReply({
            locketPostId: post.id,
            transcript,
            durationSec,
            audioUrl: audioDataUrl,
          });
          setReplySentSuccess(true);
        } catch (err) {
          setMicErrorHint(
            err instanceof Error
              ? err.message
              : 'Chưa gửi được đoạn ghi âm, Ông/Bà thử lại nhé.'
          );
        } finally {
          setIsSendingReply(false);
        }
      };

      recordStartRef.current = Date.now();
      setRecordSec(0);
      setIsRecording(true);
      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordSec(elapsed);
        if (elapsed >= MAX_REPLY_SECONDS && mediaRecorderRef.current?.state === 'recording') {
          mediaRecorderRef.current.stop();
        }
      }, 250);
    } catch {
      setMicErrorHint('Chưa cấp quyền micro — Ông/Bà chọn nhanh câu trả lời bên dưới nhé.');
      setShowQuickReplies(true);
    }
  };

  const stopAndSendRecording = () => {
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
  };

  const cancelRecording = () => {
    cancelledRef.current = true;
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecorder();
    }
  };

  const handleQuickTextReply = async (phrase: string) => {
    if (!post || isSendingReply) return;
    setIsSendingReply(true);
    try {
      await onSendVoiceReply({
        locketPostId: post.id,
        transcript: phrase,
        durationSec: 3,
      });
      setReplySentSuccess(true);
      setShowQuickReplies(false);
    } finally {
      setIsSendingReply(false);
    }
  };

  const resolvedPhoto = post ? resolveLocketPostPhoto(post) : '';
  const hasPhoto = Boolean(post?.imageUrl || resolvedPhoto);

  return (
    <AnimatedPageOverlay
      open={Boolean(post)}
      overlayKey={post ? `live-locket-${post.id}` : 'live-locket-empty'}
      variant="modal"
      zIndexClass="z-[60]"
    >
      {post && (
        <div className="flex flex-col h-full bg-[#1B1714] text-[#FAF6EE] overflow-hidden">
          {/* Top Header Bar */}
          <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-[#FF8A5B] bg-[#362D27] shrink-0 flex items-center justify-center">
                {post.senderAvatar ? (
                  <SafeImage
                    src={post.senderAvatar}
                    alt={post.senderName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-base font-extrabold text-[#FF9E75]">
                    {post.senderName.trim().slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[0.06em] text-[#FF9E75]">
                  Ảnh Locket mới vừa gửi tới
                </p>
                <h2 className="text-xl font-extrabold text-white leading-tight truncate">
                  {post.senderName}
                  {post.senderRelation ? (
                    <span className="text-sm font-semibold text-[#D6C8B8] ml-1.5">
                      · {post.senderRelation}
                    </span>
                  ) : null}
                </h2>
                <p className="text-xs text-[#C7B9A8] tabular-nums">{post.createdAt}</p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleToggleChimeMute}
                aria-label={chimeMuted ? 'Bật chuông báo Locket' : 'Tắt chuông báo Locket'}
                title={chimeMuted ? 'Đang tắt chuông' : 'Chuông báo đang bật'}
                className="min-w-[46px] min-h-[46px] rounded-2xl bg-white/10 hover:bg-white/20 text-[#FAF6EE] flex items-center justify-center transition-colors"
              >
                {chimeMuted ? (
                  <BellOff className="w-5 h-5 text-[#C7B9A8]" />
                ) : (
                  <Bell className="w-5 h-5 text-[#FF9E75]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopSenderAudio();
                  cancelRecording();
                  onClose();
                }}
                aria-label="Đóng khung ảnh Locket"
                className="min-w-[46px] min-h-[46px] rounded-2xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          </div>

          {/* Center Scrollable Photo & Warm Caption Showcase */}
          <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 flex flex-col items-center justify-center gap-4">
            <div className="w-full max-w-[520px] space-y-4">
              {hasPhoto && (
                <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] rounded-[28px] overflow-hidden border-2 border-white/15 bg-[#2A241F] shadow-2xl">
                  <SafeImage
                    src={post.imageUrl || resolvedPhoto}
                    alt={post.caption || `Ảnh mới từ ${post.senderName}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}

              {post.caption && (
                <div className="rounded-[24px] bg-[#FAF6EE] text-[#231F1C] px-5 py-4 shadow-lg border border-[#E7DCCB]">
                  <p className="text-[21px] leading-relaxed font-bold text-[#231F1C]">
                    “{post.caption}”
                  </p>
                </div>
              )}

              {post.voiceAudioUrl && (
                <button
                  type="button"
                  onClick={handleToggleSenderVoice}
                  className={`w-full min-h-[58px] rounded-[20px] px-5 py-3 text-lg font-extrabold flex items-center justify-center gap-3 transition-colors ${
                    isPlayingSenderVoice
                      ? 'bg-[#FF8A5B] text-white'
                      : 'bg-white/15 hover:bg-white/20 text-[#FAF6EE] border border-white/20'
                  }`}
                >
                  {isPlayingSenderVoice ? (
                    <>
                      <MotionWaveBars variant="warm" />
                      <span>Đang phát lời nhắn của {post.senderName}...</span>
                      <Square className="w-4 h-4 fill-current shrink-0" />
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-6 h-6 text-[#FF9E75] shrink-0" />
                      <span className="tabular-nums">
                        Nghe lời nhắn của {post.senderName} ({post.voiceDurationSec ?? 3}s)
                      </span>
                    </>
                  )}
                </button>
              )}

              {post.isFavorite && (
                <div className="rounded-2xl bg-[#3D1D24] border border-[#F06278]/45 px-4 py-3 flex items-center gap-3 text-[#FFE4E9]">
                  <Heart className="w-5 h-5 fill-[#F06278] text-[#F06278] shrink-0" />
                  <p className="text-base font-bold leading-snug">
                    Đã tự động lưu vào mục Kỷ niệm yêu thích để Ông/Bà xem lại bất cứ lúc nào.
                  </p>
                </div>
              )}

              {replySentSuccess && (
                <div className="rounded-2xl bg-[#1E4625] border border-[#4CAF50]/45 px-4 py-3.5 flex items-center gap-3 text-[#E8F8EA]">
                  <CheckCircle2 className="w-6 h-6 text-[#7EE286] shrink-0" />
                  <p className="text-base font-bold leading-snug">
                    Đã gửi giọng nói trả lời tới {post.senderName} ngay lập tức!
                  </p>
                </div>
              )}

              {micErrorHint && (
                <p className="text-sm font-semibold text-[#FFD2B8] bg-[#46291D] border border-[#FF8A5B]/35 rounded-2xl px-4 py-2.5 text-center">
                  {micErrorHint}
                </p>
              )}

              {showQuickReplies && (
                <div className="space-y-2">
                  {QUICK_FALLBACK_REPLIES.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      disabled={isSendingReply}
                      onClick={() => void handleQuickTextReply(phrase)}
                      className="w-full min-h-[52px] text-left rounded-2xl bg-white/12 hover:bg-white/20 border border-white/15 px-4 py-3 text-base font-bold text-white transition-colors"
                    >
                      “{phrase}”
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Bottom Thumb-Zone Quick Voice Reply & Close Bar */}
          <div className="px-4 pt-3 pb-5 bg-[#14110F] border-t border-white/10 shrink-0">
            <div className="w-full max-w-[520px] mx-auto space-y-2.5">
              {isRecording ? (
                <div className="rounded-[22px] bg-[#3B1818] border-2 border-[#E55353] p-3 space-y-3">
                  <div className="flex items-center justify-between gap-3 px-1">
                    <div className="flex items-center gap-2.5">
                      <MotionWaveBars variant="recording" />
                      <span className="text-lg font-extrabold text-[#FFD4D4] tabular-nums">
                        Đang ghi âm · {formatTimer(recordSec)} / 00:{MAX_REPLY_SECONDS}
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={cancelRecording}
                      className="min-h-[56px] rounded-2xl bg-white/12 hover:bg-white/20 text-white text-base font-bold"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={stopAndSendRecording}
                      className="col-span-2 min-h-[56px] rounded-2xl bg-[#2E7D32] hover:bg-[#256628] text-white text-lg font-extrabold flex items-center justify-center gap-2 shadow-lg"
                    >
                      <Send className="w-5 h-5 shrink-0" />
                      <span>Dừng &amp; Gửi giọng nói</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isSendingReply}
                  onClick={() => void startQuickVoiceRecording()}
                  className="w-full min-h-[64px] rounded-[22px] bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.99] disabled:opacity-65 transition-all text-white text-xl font-extrabold flex items-center justify-center gap-3 px-5 shadow-lg"
                >
                  {isSendingReply ? (
                    <>
                      <Loader2 className="w-6 h-6 animate-spin shrink-0" />
                      <span>Đang gửi giọng nói về cho con...</span>
                    </>
                  ) : (
                    <>
                      <Mic className="w-6 h-6 shrink-0" />
                      <span>
                        {replySentSuccess
                          ? 'Ghi âm trả lời thêm cho con'
                          : 'Ghi âm giọng nói trả lời nhanh'}
                      </span>
                    </>
                  )}
                </button>
              )}

              <div className="flex items-center gap-2">
                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(post.id)}
                    aria-pressed={Boolean(post.isFavorite)}
                    className={`min-h-[54px] px-4 rounded-2xl text-base font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all active:scale-[0.98] ${
                      post.isFavorite
                        ? 'bg-[#D83A52] hover:bg-[#BE2F45] text-white shadow-md'
                        : 'bg-white/14 hover:bg-white/22 text-[#FFE8EC] border border-white/20'
                    }`}
                  >
                    <Heart
                      className={`w-5 h-5 shrink-0 ${
                        post.isFavorite ? 'fill-white text-white' : 'text-[#FF9EB0]'
                      }`}
                    />
                    <span>{post.isFavorite ? 'Đã lưu tim' : 'Thả tim'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowQuickReplies((v) => !v)}
                  className="min-h-[54px] px-3.5 rounded-2xl bg-white/10 hover:bg-white/16 text-[#E6DDD0] text-sm font-bold whitespace-nowrap shrink-0 transition-colors"
                >
                  {showQuickReplies ? 'Ẩn câu mẫu' : 'Câu mẫu'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    stopSenderAudio();
                    cancelRecording();
                    onClose();
                  }}
                  className="flex-1 min-h-[54px] rounded-2xl bg-[#FAF6EE] hover:bg-[#EFE7DA] text-[#231F1C] text-base sm:text-lg font-extrabold whitespace-nowrap transition-colors"
                >
                  Đã xem · Quay lại
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AnimatedPageOverlay>
  );
};
