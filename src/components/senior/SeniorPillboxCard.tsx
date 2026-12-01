import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  CloudSun,
  Loader2,
  Moon,
  RotateCcw,
  Square,
  Sun,
  Sunset,
  Volume2,
} from 'lucide-react';
import type {
  MedicationSessionId,
  MedicationSlot,
  SeniorDisplaySettings,
} from '../../types/annhien';
import { EASE_SMOOTH, MotionWaveBars } from '../shared/AnNienMotion';
import {
  describePillAppearance,
  getVoicePlaybackRate,
  PillVisual,
} from '../shared/PillVisual';

interface SeniorPillboxCardProps {
  slots: MedicationSlot[];
  seniorSettings: SeniorDisplaySettings;
  onToggleSlotTaken: (sessionId: MedicationSessionId) => void;
}

const SESSION_META: Record<
  MedicationSessionId,
  { shortLabel: string; icon: React.ComponentType<{ className?: string }> }
> = {
  morning: { shortLabel: 'Buổi Sáng', icon: Sun },
  noon: { shortLabel: 'Buổi Trưa', icon: CloudSun },
  afternoon: { shortLabel: 'Buổi Chiều', icon: Sunset },
  evening: { shortLabel: 'Buổi Tối', icon: Moon },
};

export const SeniorPillboxCard: React.FC<SeniorPillboxCardProps> = ({
  slots,
  seniorSettings,
  onToggleSlotTaken,
}) => {
  const defaultSessionId = useMemo<MedicationSessionId>(() => {
    const firstPending = slots.find((s) => !s.taken && s.pills.length > 0);
    return firstPending?.id ?? slots[0]?.id ?? 'morning';
  }, [slots]);

  const [selectedId, setSelectedId] = useState<MedicationSessionId>(defaultSessionId);
  const [isReading, setIsReading] = useState(false);
  const [ttsLoading, setTtsLoading] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Record<string, string>>({});

  const activeSlot = useMemo(
    () => slots.find((s) => s.id === selectedId) ?? slots[0],
    [slots, selectedId]
  );

  const takenCount = useMemo(
    () => slots.filter((s) => s.taken).length,
    [slots]
  );

  const isNight = seniorSettings.themeMode === 'night';
  const isContrast = seniorSettings.themeMode === 'contrast';

  const stopReading = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsReading(false);
    setTtsLoading(false);
  };

  useEffect(() => {
    stopReading();
  }, [selectedId]);

  useEffect(() => {
    return () => {
      stopReading();
    };
  }, []);

  const buildSlotSpeechText = (slot: MedicationSlot): string => {
    if (slot.pills.length === 0) {
      return `${slot.label} lúc ${slot.time}, Ông chưa có đơn thuốc nào cần uống.`;
    }
    const pillPhrases = slot.pills.map((pill) => {
      const appearance = describePillAppearance(pill.dosage, pill.shape, pill.color);
      return `${pill.name}, lấy ${appearance}, ${pill.timingNote}`;
    });
    const statusTail = slot.taken
      ? `Buổi này Ông đã uống xong lúc ${slot.takenAt ?? slot.time}.`
      : 'Ông nhớ uống cùng nước ấm và bấm nút Đã uống xong nhé.';
    return `Đơn thuốc ${slot.label} lúc ${slot.time} gồm ${slot.pills.length} loại: ${pillPhrases.join('. ')}. ${statusTail}`;
  };

  const handleReadSlotAloud = async () => {
    if (!activeSlot) return;
    if (isReading || ttsLoading) {
      stopReading();
      return;
    }

    const speechText = buildSlotSpeechText(activeSlot);
    const rate = getVoicePlaybackRate(seniorSettings.voiceSpeed);
    const cacheKey = `${activeSlot.id}:${speechText}`;

    setTtsLoading(true);
    try {
      let dataUrl = ttsCacheRef.current[cacheKey];
      if (!dataUrl) {
        const res = await fetch('/api/ai/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: speechText,
            senderName: 'An Niên',
          }),
        });
        const data = await res.json();
        if (!res.ok || !data.audioBase64) {
          throw new Error(data.error || 'Không thể tải giọng đọc');
        }
        dataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
        ttsCacheRef.current[cacheKey] = dataUrl;
      }

      const audio = new Audio(dataUrl);
      audio.playbackRate = rate;
      audioRef.current = audio;
      audio.onended = () => stopReading();
      audio.onerror = () => stopReading();
      setTtsLoading(false);
      setIsReading(true);
      await audio.play();
    } catch {
      setTtsLoading(false);
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(speechText);
          utter.lang = 'vi-VN';
          utter.rate = rate;
          utter.onend = () => setIsReading(false);
          utter.onerror = () => setIsReading(false);
          setIsReading(true);
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }
      setIsReading(false);
    }
  };

  if (!activeSlot) return null;

  return (
    <section
      aria-label="Hộp thuốc trực quan 4 buổi"
      className="card-elevated rounded-[30px] p-6 space-y-6"
    >
      {/* Header & Daily 4-Slot Progress */}
      <div className="space-y-3.5">
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[22px] font-extrabold leading-snug senior-ink">
              Hộp thuốc 4 buổi
            </h2>
            <span className="text-sm font-extrabold text-[#2E7D32] tabular-nums whitespace-nowrap shrink-0">
              Đã uống {takenCount}/{slots.length} buổi
            </span>
          </div>
          <p className="text-sm font-medium text-[#615A52] senior-muted-text leading-snug">
            Chọn từng buổi bên dưới để xem rõ màu và hình viên thuốc
          </p>
        </div>

        {/* Progress Bar */}
        <div
          className={`h-3 w-full rounded-full overflow-hidden ${
            isNight ? 'bg-white/15' : 'bg-[#EFEAE2]'
          }`}
        >
          <motion.div
            initial={false}
            animate={{
              width: `${Math.round((takenCount / Math.max(1, slots.length)) * 100)}%`,
            }}
            transition={{ duration: 0.35, ease: EASE_SMOOTH }}
            className="h-full rounded-full bg-[#2E7D32]"
          />
        </div>
      </div>

      {/* Spacious 2x2 Tactile Pillbox Compartments — Big Easy-to-Tap Targets */}
      <div
        className="grid grid-cols-2 gap-3.5"
        role="tablist"
        aria-label="Chọn buổi uống thuốc"
      >
        {slots.map((slot) => {
          const meta = SESSION_META[slot.id];
          const SessionIcon = meta.icon;
          const isSelected = slot.id === activeSlot.id;

          return (
            <button
              key={slot.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedId(slot.id)}
              className={`relative min-h-[82px] rounded-[22px] px-4 py-3.5 flex items-center gap-3 text-left border-2 transition-all tabular-nums ${
                isSelected
                  ? isNight
                    ? 'bg-[#3D3026] border-[#FF8A5B] text-white shadow-sm'
                    : isContrast
                      ? 'bg-[#FFF3E6] border-[#0B0A09] text-[#0B0A09]'
                      : 'bg-[#FFF4EA] border-[#E26B3B] text-[#231F1C] shadow-sm'
                  : slot.taken
                    ? isNight
                      ? 'bg-[#1F3122] border-[#2E7D32]/55 text-[#CBE6CC]'
                      : 'bg-[#F2FAF3] border-[#CBE4CD] text-[#1F5C24]'
                    : isNight
                      ? 'bg-[#2E2823] border-[#443B33] text-[#DED4C8]'
                      : 'bg-[#FAF8F4] border-[#E8E0D4] text-[#4E4740]'
              }`}
            >
              <div
                className={`relative w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                  slot.taken
                    ? isNight
                      ? 'bg-[#2E7D32]/30 text-[#7CE082]'
                      : 'bg-[#DFF2E1] text-[#2E7D32]'
                    : isSelected
                      ? isNight
                        ? 'bg-[#FF8A5B]/20 text-[#FFAD87]'
                        : 'bg-[#FFE4D4] text-[#C84B1B]'
                      : isNight
                        ? 'bg-white/10 text-[#CFC5B7]'
                        : 'bg-white text-[#7A7167]'
                }`}
              >
                <SessionIcon className="w-5 h-5" />
                {slot.taken && (
                  <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[#2E7D32] text-white flex items-center justify-center shadow-xs">
                    <Check className="w-3 h-3 stroke-[3.5]" />
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-base font-extrabold leading-tight">
                  {meta.shortLabel}
                </p>
                <p
                  className={`text-sm font-bold mt-1 leading-none ${
                    isSelected
                      ? isNight
                        ? 'text-[#FFAD87]'
                        : 'text-[#C84B1B]'
                      : slot.taken
                        ? 'text-[#2E7D32]'
                        : isNight
                          ? 'text-[#B5AB9D]'
                          : 'text-[#6B6257]'
                  }`}
                >
                  {slot.taken ? 'Đã uống ✓' : slot.time}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Session Details with Generous Separation */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={activeSlot.id}
          initial={{ opacity: 0, y: 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: EASE_SMOOTH }}
          className={`space-y-5 pt-5 border-t ${
            isNight ? 'border-[#3D352E]' : 'border-[#EFE8DC]'
          }`}
        >
          {/* Clear Session Heading + Dedicated Full-Width Voice Read-Aloud Button */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <Clock className="w-5 h-5 text-[#E26B3B] shrink-0" />
                <p className="text-xl font-extrabold senior-ink tabular-nums">
                  {activeSlot.label} · {activeSlot.time}
                </p>
              </div>
              <span className="text-sm font-bold text-[#615A52] senior-muted-text shrink-0">
                {activeSlot.pills.length} loại thuốc
              </span>
            </div>

            <button
              type="button"
              onClick={handleReadSlotAloud}
              className={`w-full min-h-[54px] px-4 rounded-2xl text-base font-extrabold flex items-center justify-center gap-2.5 transition-colors ${
                isReading
                  ? 'bg-[#231F1C] text-white'
                  : isNight
                    ? 'bg-[#3D3127] text-[#FFAD87] border border-[#FF8A5B]/45'
                    : 'bg-[#FFF0E8] text-[#C84B1B] border border-[#FF8A5B]/45 hover:bg-[#FFE4D6]'
              }`}
              aria-label={`Nghe đọc đơn thuốc ${activeSlot.label}`}
            >
              {ttsLoading ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin shrink-0" />
                  <span>Đang mở giọng đọc...</span>
                </>
              ) : isReading ? (
                <>
                  <MotionWaveBars variant="warm" />
                  <span>Đang đọc đơn thuốc... Bấm để dừng</span>
                  <Square className="w-4 h-4 fill-current shrink-0" />
                </>
              ) : (
                <>
                  <Volume2 className="w-5 h-5 shrink-0" />
                  <span>Nghe đọc to khay thuốc {activeSlot.label}</span>
                </>
              )}
            </button>
          </div>

          {/* Spacious Pills Visual List */}
          {activeSlot.pills.length === 0 ? (
            <div className="rounded-[22px] p-5 text-center border border-dashed border-[#DDD4C7] senior-surface-soft">
              <p className="text-base font-semibold text-[#615A52] senior-muted-text">
                {activeSlot.label} hôm nay không có thuốc cần uống.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              {activeSlot.pills.map((pill) => {
                const appearanceText = describePillAppearance(
                  pill.dosage,
                  pill.shape,
                  pill.color
                );
                return (
                  <div
                    key={pill.id}
                    className={`rounded-[22px] p-4.5 border flex items-center gap-4 senior-surface-soft ${
                      isNight
                        ? 'bg-[#2E2823] border-[#453C34]'
                        : isContrast
                          ? 'bg-[#FAF9F7] border-[#1F1D1B]'
                          : 'bg-[#FAF8F4] border-[#EAE1D5]'
                    }`}
                  >
                    <PillVisual shape={pill.shape} color={pill.color} size="lg" />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-lg font-extrabold senior-ink leading-snug">
                        {pill.name}
                      </p>
                      <p className="text-base font-bold text-[#C84B1B] leading-snug">
                        {appearanceText}
                      </p>
                      <p className="text-sm font-medium text-[#615A52] senior-muted-text leading-snug">
                        {pill.timingNote}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Large 1-Tap Confirmation Action */}
          {activeSlot.pills.length > 0 && (
            <div className="space-y-3 pt-1">
              {activeSlot.taken ? (
                <div className="space-y-3">
                  <div
                    className={`rounded-[22px] p-4.5 border flex items-center gap-3.5 ${
                      isNight
                        ? 'bg-[#1C3320] border-[#2E7D32] text-[#D7F5D9]'
                        : 'bg-[#EEF8EF] border-[#BFE2C2] text-[#1D5922]'
                    }`}
                  >
                    <CheckCircle2 className="w-9 h-9 text-[#2E7D32] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-lg font-extrabold leading-snug">
                        Đã uống xong {activeSlot.label}
                      </p>
                      <p className="text-sm font-semibold opacity-90 mt-1 tabular-nums leading-snug">
                        Ghi nhận lúc {activeSlot.takenAt ?? activeSlot.time} · Đã báo cho gia đình
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleSlotTaken(activeSlot.id)}
                    className={`w-full min-h-[50px] px-4 rounded-2xl border text-base font-bold inline-flex items-center justify-center gap-2 transition-colors ${
                      isNight
                        ? 'bg-[#2E2823] border-[#453C34] text-[#DED4C8]'
                        : 'bg-[#FAF8F4] border-[#E4DBCE] text-[#5A5248] hover:bg-[#F2ECE2]'
                    }`}
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Bấm nhầm? Đánh dấu lại chưa uống</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleSlotTaken(activeSlot.id)}
                  className="w-full min-h-[66px] rounded-[22px] bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.98] transition-all text-white text-xl font-extrabold flex items-center justify-center gap-3 shadow-sm px-5"
                >
                  <Check className="w-7 h-7 stroke-[3] shrink-0" />
                  <span>ĐÃ UỐNG XONG {activeSlot.label.toUpperCase()}</span>
                </button>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
};
