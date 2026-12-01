import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Contrast,
  Loader2,
  Moon,
  Square,
  Sun,
  Type,
  Volume2,
  X,
} from 'lucide-react';
import type {
  SeniorDisplaySettings,
  SeniorFontScale,
  SeniorThemeMode,
  SeniorVoiceSpeed,
} from '../../types/annhien';
import { AnimatedBottomSheet } from '../shared/AnNienMotion';
import { getVoicePlaybackRate } from '../shared/PillVisual';

interface SeniorDisplaySettingsSheetProps {
  open: boolean;
  onClose: () => void;
  settings: SeniorDisplaySettings;
  onUpdate: (patch: Partial<SeniorDisplaySettings>) => void;
}

const FONT_SCALE_OPTIONS: ReadonlyArray<{
  id: SeniorFontScale;
  label: string;
  sampleClass: string;
  caption: string;
}> = [
  { id: 'normal', label: 'Chuẩn', sampleClass: 'text-base', caption: '100%' },
  { id: 'large', label: 'Lớn', sampleClass: 'text-lg', caption: '115%' },
  { id: 'xlarge', label: 'Siêu lớn', sampleClass: 'text-xl', caption: '125%' },
];

const THEME_OPTIONS: ReadonlyArray<{
  id: SeniorThemeMode;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  previewClass: string;
}> = [
  {
    id: 'warm',
    label: 'Ấm áp',
    description: 'Kem dịu mắt',
    icon: Sun,
    previewClass: 'bg-[#FAF9F6] text-[#231F1C] border-[#DDD4C7]',
  },
  {
    id: 'contrast',
    label: 'Tương phản cao',
    description: 'Chữ đen đậm rõ',
    icon: Contrast,
    previewClass: 'bg-white text-[#0B0A09] border-[#0B0A09] border-2',
  },
  {
    id: 'night',
    label: 'Ban đêm',
    description: 'Tối chống chói',
    icon: Moon,
    previewClass: 'bg-[#1E1A17] text-[#F6F0E6] border-[#4A4038]',
  },
];

const VOICE_SPEED_OPTIONS: ReadonlyArray<{
  id: SeniorVoiceSpeed;
  label: string;
  caption: string;
}> = [
  { id: 'slow', label: 'Chậm rõ', caption: '0.82×' },
  { id: 'normal', label: 'Vừa phải', caption: '1.0×' },
  { id: 'fast', label: 'Nhanh', caption: '1.15×' },
];

const SAMPLE_TEST_PHRASE =
  'Chào Ông Sơn, đây là giọng đọc tiếng Việt của An Niên giúp Ông nghe rõ lời nhắn gia đình và đơn thuốc hằng ngày.';

export const SeniorDisplaySettingsSheet: React.FC<SeniorDisplaySettingsSheetProps> = ({
  open,
  onClose,
  settings,
  onUpdate,
}) => {
  const [testingVoice, setTestingVoice] = useState(false);
  const [loadingVoice, setLoadingVoice] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const cachedAudioUrlRef = useRef<string | null>(null);

  const stopTestVoice = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setTestingVoice(false);
    setLoadingVoice(false);
  };

  useEffect(() => {
    if (!open) {
      stopTestVoice();
    }
  }, [open]);

  useEffect(() => {
    return () => stopTestVoice();
  }, []);

  const handleTestVoice = async () => {
    if (testingVoice || loadingVoice) {
      stopTestVoice();
      return;
    }
    const rate = getVoicePlaybackRate(settings.voiceSpeed);
    setLoadingVoice(true);
    try {
      let url = cachedAudioUrlRef.current;
      if (!url) {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: SAMPLE_TEST_PHRASE,
            senderName: 'Trợ lý An Niên',
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.audioBase64) {
          throw new Error('TTS unavailable');
        }
        url = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        cachedAudioUrlRef.current = url;
      }

      const audio = new Audio(url);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onended = () => stopTestVoice();
      audio.onerror = () => stopTestVoice();
      setLoadingVoice(false);
      setTestingVoice(true);
      await audio.play();
    } catch {
      setLoadingVoice(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(SAMPLE_TEST_PHRASE);
          utter.lang = 'vi-VN';
          utter.rate = rate;
          utter.onend = () => setTestingVoice(false);
          utter.onerror = () => setTestingVoice(false);
          setTestingVoice(true);
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }
      setTestingVoice(false);
    }
  };

  return (
    <AnimatedBottomSheet
      open={open}
      onClose={onClose}
      ariaLabel="Cài đặt hiển thị và giọng đọc cho Người cao tuổi"
      zIndexClass="z-40"
      backdropClass="bg-black/55 backdrop-blur-xs"
      sheetClassName="w-full max-h-[88%] overflow-y-auto no-scrollbar bg-[#FAF9F6] text-[#231F1C] rounded-t-3xl p-5 space-y-5 shadow-2xl border-t border-[#E6DDD0]"
    >
      <div className="w-12 h-1.5 bg-[#D4CBBF] rounded-full mx-auto" />

      {/* Title Row */}
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#231F1C] leading-tight">
            Cài đặt hiển thị Ông/Bà
          </h2>
          <p className="text-sm text-[#615A52] mt-0.5">
            Chỉnh cỡ chữ, ánh sáng màn hình & giọng đọc tiếng Việt
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng cài đặt hiển thị"
          className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#EFEAE2] hover:bg-[#E5DDD1] text-[#231F1C] flex items-center justify-center shrink-0"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 1. Font Size Selector (3 Levels) */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Type className="w-5 h-5 text-[#E26B3B] shrink-0" />
          <h3 className="text-base font-extrabold text-[#231F1C]">
            1. Cỡ chữ trên màn hình
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {FONT_SCALE_OPTIONS.map((opt) => {
            const selected = settings.fontScale === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ fontScale: opt.id })}
                className={`min-h-[76px] rounded-2xl p-3 border-2 flex flex-col items-center justify-center gap-1 transition-all ${
                  selected
                    ? 'bg-[#FFF3E8] border-[#E26B3B] text-[#231F1C] shadow-xs'
                    : 'bg-white border-[#E6DDD0] text-[#5A5248] hover:border-[#CFC4B5]'
                }`}
              >
                <span className={`${opt.sampleClass} font-extrabold leading-none`}>
                  Aa
                </span>
                <span className="text-sm font-extrabold leading-tight">
                  {opt.label}
                </span>
                <span className="text-xs font-semibold text-[#7A7167] tabular-nums">
                  {opt.caption}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Screen Theme & High Contrast Mode */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Contrast className="w-5 h-5 text-[#E26B3B] shrink-0" />
          <h3 className="text-base font-extrabold text-[#231F1C]">
            2. Chế độ sáng & độ tương phản
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const selected = settings.themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ themeMode: opt.id })}
                className={`relative min-h-[88px] rounded-2xl p-3 border-2 flex flex-col items-center justify-center gap-1.5 text-center transition-all ${
                  selected
                    ? 'bg-[#FFF3E8] border-[#E26B3B] text-[#231F1C] shadow-xs'
                    : 'bg-white border-[#E6DDD0] text-[#5A5248] hover:border-[#CFC4B5]'
                }`}
              >
                {selected && (
                  <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-[#2E7D32] text-white flex items-center justify-center">
                    <Check className="w-3 h-3 stroke-[3]" />
                  </span>
                )}
                <span
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center ${opt.previewClass}`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className="text-xs font-extrabold leading-tight">
                  {opt.label}
                </span>
                <span className="text-[11px] font-medium text-[#6B6257] leading-tight">
                  {opt.description}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Vietnamese Voice Speed & Test Button */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Volume2 className="w-5 h-5 text-[#E26B3B] shrink-0" />
          <h3 className="text-base font-extrabold text-[#231F1C]">
            3. Tốc độ giọng đọc tiếng Việt
          </h3>
        </div>
        <div className="grid grid-cols-3 gap-2.5">
          {VOICE_SPEED_OPTIONS.map((opt) => {
            const selected = settings.voiceSpeed === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdate({ voiceSpeed: opt.id })}
                className={`min-h-[60px] rounded-2xl px-2 py-2.5 border-2 flex flex-col items-center justify-center gap-0.5 transition-all ${
                  selected
                    ? 'bg-[#EBF5EC] border-[#2E7D32] text-[#1D5922]'
                    : 'bg-white border-[#E6DDD0] text-[#5A5248] hover:border-[#CFC4B5]'
                }`}
              >
                <span className="text-sm font-extrabold whitespace-nowrap">
                  {opt.label}
                </span>
                <span className="text-xs font-bold opacity-80 tabular-nums">
                  {opt.caption}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleTestVoice}
          className={`w-full min-h-[50px] rounded-2xl px-4 text-base font-extrabold flex items-center justify-center gap-2 border transition-colors ${
            testingVoice
              ? 'bg-[#231F1C] text-white border-[#231F1C]'
              : 'bg-white hover:bg-[#FFF5EC] text-[#C84B1B] border-[#F0C8AE]'
          }`}
        >
          {loadingVoice ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              <span>Đang mở giọng đọc mẫu...</span>
            </>
          ) : testingVoice ? (
            <>
              <Square className="w-4 h-4 fill-current shrink-0" />
              <span>Đang đọc thử · Bấm để dừng</span>
            </>
          ) : (
            <>
              <Volume2 className="w-5 h-5 shrink-0" />
              <span>Nghe thử giọng đọc hiện tại</span>
            </>
          )}
        </button>
      </section>

      {/* Primary Close CTA */}
      <button
        type="button"
        onClick={onClose}
        className="w-full min-h-[56px] rounded-2xl bg-[#2E7D32] hover:bg-[#256628] text-white text-lg font-extrabold flex items-center justify-center gap-2 shadow-sm"
      >
        <Check className="w-5 h-5 stroke-[3]" />
        <span>Lưu & Quay lại màn hình chính</span>
      </button>
    </AnimatedBottomSheet>
  );
};
