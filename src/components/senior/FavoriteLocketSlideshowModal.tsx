import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Heart,
  Loader2,
  Mic,
  Pause,
  Play,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { LocketPost } from '../../types/annhien';
import { resolveLocketPostPhoto } from '../../assets/realPhotos';
import { SafeImage } from '../SafeImage';
import { AnimatedPageOverlay, MotionWaveBars } from '../shared/AnNienMotion';

interface FavoriteLocketSlideshowModalProps {
  open: boolean;
  posts: LocketPost[];
  initialIndex: number;
  autoPlayDefault?: boolean;
  voicePlaybackRate: number;
  onClose: () => void;
  onToggleFavorite: (postId: string) => void;
  onOpenQuickReply?: (post: LocketPost) => void;
}

const SLIDE_INTERVAL_MS = 6500;

export const FavoriteLocketSlideshowModal: React.FC<FavoriteLocketSlideshowModalProps> = ({
  open,
  posts,
  initialIndex,
  autoPlayDefault = true,
  voicePlaybackRate,
  onClose,
  onToggleFavorite,
  onOpenQuickReply,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlayingAuto, setIsPlayingAuto] = useState(autoPlayDefault);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Record<string, string>>({});

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setIsSpeaking(false);
    setLoadingAudio(false);
  };

  useEffect(() => {
    if (open) {
      const safeIdx = Math.max(0, Math.min(initialIndex, Math.max(0, posts.length - 1)));
      setCurrentIndex(safeIdx);
      setIsPlayingAuto(autoPlayDefault && posts.length > 1);
      stopAudio();
    } else {
      stopAudio();
    }
  }, [open, initialIndex, autoPlayDefault]);

  // Clamp index or close cleanly if favorites list changes while open
  useEffect(() => {
    if (!open) return;
    if (posts.length === 0) {
      stopAudio();
      onClose();
      return;
    }
    if (currentIndex >= posts.length) {
      setCurrentIndex(posts.length - 1);
    }
  }, [open, posts.length, currentIndex, onClose]);

  useEffect(() => {
    return () => {
      stopAudio();
    };
  }, []);

  const currentPost = posts[currentIndex] ?? posts[0] ?? null;

  // Auto-advance slideshow timer (pauses automatically while listening to voice/TTS)
  useEffect(() => {
    if (!open || !isPlayingAuto || posts.length <= 1 || isSpeaking || loadingAudio) {
      return;
    }
    const timer = window.setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % posts.length);
    }, SLIDE_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [open, isPlayingAuto, posts.length, isSpeaking, loadingAudio]);

  // Keyboard navigation on desktop
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopAudio();
        onClose();
      } else if (e.key === 'ArrowRight' && posts.length > 1) {
        stopAudio();
        setCurrentIndex((prev) => (prev + 1) % posts.length);
      } else if (e.key === 'ArrowLeft' && posts.length > 1) {
        stopAudio();
        setCurrentIndex((prev) => (prev - 1 + posts.length) % posts.length);
      } else if (e.key === ' ') {
        e.preventDefault();
        if (posts.length > 1) setIsPlayingAuto((v) => !v);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, posts.length, onClose]);

  const handlePrev = () => {
    if (posts.length <= 1) return;
    stopAudio();
    setCurrentIndex((prev) => (prev - 1 + posts.length) % posts.length);
  };

  const handleNext = () => {
    if (posts.length <= 1) return;
    stopAudio();
    setCurrentIndex((prev) => (prev + 1) % posts.length);
  };

  const handleToggleAudio = async () => {
    if (!currentPost) return;
    if (isSpeaking || loadingAudio) {
      stopAudio();
      return;
    }

    setLoadingAudio(true);
    try {
      let src = currentPost.voiceAudioUrl || ttsCacheRef.current[currentPost.id];
      if (!src && currentPost.caption) {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: currentPost.caption,
            senderName: currentPost.senderName,
          }),
        });
        const data = await res.json();
        if (res.ok && data.audioBase64) {
          src = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          ttsCacheRef.current[currentPost.id] = src;
        }
      }
      if (!src) {
        setLoadingAudio(false);
        return;
      }
      const audio = new Audio(src);
      audio.playbackRate = voicePlaybackRate;
      audioRef.current = audio;
      audio.onended = () => stopAudio();
      audio.onerror = () => stopAudio();
      setLoadingAudio(false);
      setIsSpeaking(true);
      await audio.play();
    } catch {
      stopAudio();
    }
  };

  const resolvedPhoto = currentPost ? resolveLocketPostPhoto(currentPost) : '';
  const hasPhoto = Boolean(currentPost?.imageUrl || resolvedPhoto);

  return (
    <AnimatedPageOverlay
      open={open && Boolean(currentPost)}
      overlayKey={currentPost ? `fav-slideshow-${currentPost.id}` : 'fav-slideshow-empty'}
      variant="modal"
      zIndexClass="z-[65]"
    >
      {currentPost && (
        <div className="flex flex-col h-full bg-[#161210] text-[#FAF6EE] overflow-hidden">
          {/* Top Bar */}
          <div className="px-4 pt-4 pb-3 flex items-center justify-between gap-3 border-b border-white/10 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-[#E65C73] bg-[#2D2520] shrink-0 flex items-center justify-center">
                {currentPost.senderAvatar ? (
                  <SafeImage
                    src={currentPost.senderAvatar}
                    alt={currentPost.senderName}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-sm font-extrabold text-[#F59AAA]">
                    {currentPost.senderName.trim().slice(0, 2).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-[#F59AAA] tabular-nums truncate">
                  Kỷ niệm {currentIndex + 1}/{posts.length}
                  {currentPost.favoritedAtLabel ? ` · Đã lưu ${currentPost.favoritedAtLabel}` : ''}
                </p>
                <h2 className="text-lg sm:text-xl font-extrabold text-white leading-tight truncate">
                  {currentPost.senderName}
                  {currentPost.senderRelation ? (
                    <span className="text-sm font-semibold text-[#D6C8B8] ml-1.5">
                      · {currentPost.senderRelation}
                    </span>
                  ) : null}
                </h2>
                <p className="text-xs text-[#C7B9A8] tabular-nums">{currentPost.createdAt}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                stopAudio();
                onClose();
              }}
              aria-label="Đóng trình chiếu kỷ niệm"
              className="min-w-[48px] min-h-[48px] rounded-2xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-6 h-6" />
            </button>
          </div>

          {/* Center Media-First Showcase */}
          <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 flex flex-col items-center justify-center gap-4">
            <div className="w-full max-w-[580px] space-y-4">
              {hasPhoto && (
                <div className="relative w-full aspect-[4/3] sm:aspect-[16/11] rounded-[28px] overflow-hidden border-2 border-white/15 bg-[#26201C] shadow-2xl">
                  <SafeImage
                    src={currentPost.imageUrl || resolvedPhoto}
                    alt={currentPost.caption || `Kỷ niệm từ ${currentPost.senderName}`}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />
                  <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-xs font-bold text-white/95">
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <Heart className="w-4 h-4 fill-[#F06278] text-[#F06278] shrink-0" />
                      <span className="truncate">
                        {currentPost.favoritedByRole === 'senior'
                          ? `${currentPost.favoritedByName || 'Ông Bà'} đã thích`
                          : `${currentPost.favoritedByName || 'Gia đình'} đã lưu kỷ niệm`}
                      </span>
                    </span>
                    {isPlayingAuto && posts.length > 1 && !isSpeaking && (
                      <span className="text-[11px] font-semibold text-white/80 shrink-0">
                        Đang tự trình chiếu
                      </span>
                    )}
                  </div>
                </div>
              )}

              {currentPost.caption && (
                <div className="rounded-[24px] bg-[#FAF6EE] text-[#231F1C] px-5 py-4 shadow-lg border border-[#E7DCCB]">
                  <p className="text-[20px] sm:text-[21px] leading-relaxed font-bold text-[#231F1C]">
                    “{currentPost.caption}”
                  </p>
                </div>
              )}

              {/* Listen to Family Voice or Vietnamese Read-Aloud */}
              {(currentPost.voiceAudioUrl || currentPost.caption) && (
                <button
                  type="button"
                  onClick={() => void handleToggleAudio()}
                  className={`w-full min-h-[56px] rounded-[20px] px-5 py-3 text-lg font-extrabold flex items-center justify-center gap-3 transition-colors ${
                    isSpeaking
                      ? 'bg-[#E26B3B] text-white'
                      : 'bg-white/15 hover:bg-white/22 text-[#FAF6EE] border border-white/20'
                  }`}
                >
                  {loadingAudio ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                      <span>Đang mở âm thanh...</span>
                    </>
                  ) : isSpeaking ? (
                    <>
                      <MotionWaveBars variant="warm" />
                      <span>
                        {currentPost.voiceAudioUrl
                          ? `Đang phát giọng ${currentPost.senderName}...`
                          : 'Đang đọc lời nhắn...'}
                      </span>
                      <Square className="w-4 h-4 fill-current shrink-0" />
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-6 h-6 text-[#FF9E75] shrink-0" />
                      <span className="tabular-nums">
                        {currentPost.voiceAudioUrl
                          ? `Nghe giọng ${currentPost.senderName} (${currentPost.voiceDurationSec ?? 3}s)`
                          : 'Nghe đọc to lời nhắn'}
                      </span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Bottom Ergonomic Thumb-Zone Controls */}
          <div className="px-4 pt-3 pb-5 bg-[#100D0B] border-t border-white/10 shrink-0">
            <div className="w-full max-w-[580px] mx-auto space-y-2.5">
              {posts.length > 1 && (
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handlePrev}
                    className="min-h-[54px] rounded-2xl bg-white/12 hover:bg-white/20 text-white text-base font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5 shrink-0" />
                    <span>Ảnh trước</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsPlayingAuto((v) => !v)}
                    className={`min-h-[54px] rounded-2xl text-base font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                      isPlayingAuto
                        ? 'bg-[#E26B3B] hover:bg-[#CC5C30] text-white'
                        : 'bg-[#2E7D32] hover:bg-[#256628] text-white'
                    }`}
                  >
                    {isPlayingAuto ? (
                      <>
                        <Pause className="w-5 h-5 shrink-0" />
                        <span>Tạm dừng</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-5 h-5 fill-current shrink-0" />
                        <span>Tự chạy</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleNext}
                    className="min-h-[54px] rounded-2xl bg-white/12 hover:bg-white/20 text-white text-base font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <span>Ảnh sau</span>
                    <ChevronRight className="w-5 h-5 shrink-0" />
                  </button>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(currentPost.id)}
                  className="min-h-[52px] px-4 rounded-2xl bg-[#3D1D24] hover:bg-[#52242E] border border-[#E65C73]/45 text-[#FFD6DD] text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Heart className="w-5 h-5 fill-[#F06278] text-[#F06278] shrink-0" />
                  <span>Bỏ lưu</span>
                </button>

                {onOpenQuickReply && (
                  <button
                    type="button"
                    onClick={() => {
                      stopAudio();
                      onClose();
                      onOpenQuickReply(currentPost);
                    }}
                    className="flex-1 min-h-[52px] px-4 rounded-2xl bg-[#2E7D32] hover:bg-[#256628] text-white text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                  >
                    <Mic className="w-5 h-5 shrink-0" />
                    <span>Nhắn thoại lại</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    stopAudio();
                    onClose();
                  }}
                  className="min-h-[52px] px-5 rounded-2xl bg-[#FAF6EE] hover:bg-[#EDE4D5] text-[#231F1C] text-base font-extrabold whitespace-nowrap shrink-0 transition-colors"
                >
                  Đóng
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AnimatedPageOverlay>
  );
};
