import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, animate, motion } from 'motion/react';
import {
  Award,
  Check,
  ChevronRight,
  Clock,
  ShieldCheck,
  Star,
  TrendingUp,
} from 'lucide-react';
import {
  CTV_TIERS,
  CtvTierEvaluation,
  evaluateCtvTier,
} from '../../lib/ctvTiers';

export interface RankProgressCardProps {
  /** Precomputed evaluation from context; optional if totalHours & rating are passed directly */
  evaluation?: CtvTierEvaluation;
  /** Raw total completed working hours used to compute tier progression when evaluation is omitted */
  totalHours?: number;
  /** Raw effective star rating (0–5) used to compute tier progression when evaluation is omitted */
  rating?: number;
  onOpenDetail?: () => void;
  onJumpToReviews?: () => void;
  variant?: 'dashboard' | 'profile';
}

const SPRING_PROGRESS = {
  type: 'spring' as const,
  stiffness: 110,
  damping: 20,
  mass: 0.85,
};

const SPRING_NODE = {
  type: 'spring' as const,
  stiffness: 260,
  damping: 24,
};

function formatKRate(vnd: number): string {
  return `${(vnd / 1000).toLocaleString('vi-VN')}k/h`;
}

function formatRating(val: number): string {
  return val.toFixed(2).replace(/0$/, '');
}

/**
 * Maps a star rating (0–5) onto a high-precision 3.0★–5.0★ visual meter
 * so differences between 4.5★, 4.7★, 4.85★, and 4.9★ are immediately readable.
 */
function ratingToMeterPct(rating: number): number {
  const minScale = 3.0;
  const maxScale = 5.0;
  const clamped = Math.max(minScale, Math.min(maxScale, rating));
  return ((clamped - minScale) / (maxScale - minScale)) * 100;
}

interface AnimatedValueProps {
  value: number;
  decimals?: number;
  suffix?: string;
}

const AnimatedValue: React.FC<AnimatedValueProps> = ({
  value,
  decimals = 0,
  suffix = '',
}) => {
  const prevRef = useRef(value);
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const from = prevRef.current;
    if (from === value) {
      setDisplay(value);
      return;
    }
    const controls = animate(from, value, {
      duration: 0.55,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(latest),
      onComplete: () => {
        prevRef.current = value;
        setDisplay(value);
      },
    });
    return () => {
      prevRef.current = value;
      controls.stop();
    };
  }, [value]);

  const formatted =
    decimals > 0 ? display.toFixed(decimals) : Math.round(display).toString();

  return (
    <span className="tabular-nums">
      {formatted}
      {suffix}
    </span>
  );
};

/**
 * 5-star visual rating strip with smooth partial fill for fractional ratings (e.g. 4.75★).
 */
const PrecisionStars: React.FC<{ rating: number; isDark: boolean }> = ({
  rating,
  isDark,
}) => {
  return (
    <div className="inline-flex items-center gap-0.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((starIndex) => {
        const fillFraction = Math.max(0, Math.min(1, rating - (starIndex - 1)));
        return (
          <span key={starIndex} className="relative w-3.5 h-3.5 inline-block">
            <Star
              className={`w-3.5 h-3.5 ${
                isDark ? 'text-white/20' : 'text-[#DDD4C7]'
              }`}
            />
            <motion.span
              initial={false}
              animate={{ width: `${Math.round(fillFraction * 100)}%` }}
              transition={SPRING_PROGRESS}
              className="absolute inset-y-0 left-0 overflow-hidden"
            >
              <Star className="w-3.5 h-3.5 text-[#D8B986] fill-[#D8B986] shrink-0" />
            </motion.span>
          </span>
        );
      })}
    </div>
  );
};

export const RankProgressCard: React.FC<RankProgressCardProps> = ({
  evaluation: providedEvaluation,
  totalHours: rawHours,
  rating: rawRating,
  onOpenDetail,
  onJumpToReviews,
  variant = 'dashboard',
}) => {
  const evaluation = useMemo<CtvTierEvaluation>(() => {
    if (providedEvaluation) return providedEvaluation;
    return evaluateCtvTier(rawHours ?? 0, rawRating ?? 0);
  }, [providedEvaluation, rawHours, rawRating]);

  const {
    currentTier,
    nextTier,
    totalHours,
    effectiveRating,
    hoursToNextTier,
    hoursProgressPct,
    ratingMetForNextTier,
    blockedByRatingForTier,
  } = evaluation;

  // Live change-detection feedback when hours, star rating, or rank updates dynamically
  const prevStatsRef = useRef({
    hours: totalHours,
    rating: effectiveRating,
    tierOrder: currentTier.order,
  });
  const [liveDelta, setLiveDelta] = useState<{
    hoursDiff: number;
    ratingDiff: number;
    promotedTierName: string | null;
  } | null>(null);

  useEffect(() => {
    const prev = prevStatsRef.current;
    const hoursDiff = totalHours - prev.hours;
    const ratingDiff = Math.round((effectiveRating - prev.rating) * 100) / 100;
    const promotedTierName =
      currentTier.order > prev.tierOrder ? currentTier.name : null;

    prevStatsRef.current = {
      hours: totalHours,
      rating: effectiveRating,
      tierOrder: currentTier.order,
    };

    if (hoursDiff === 0 && ratingDiff === 0 && !promotedTierName) return;

    setLiveDelta({ hoursDiff, ratingDiff, promotedTierName });
    const timer = window.setTimeout(() => setLiveDelta(null), 3600);
    return () => window.clearTimeout(timer);
  }, [totalHours, effectiveRating, currentTier.order, currentTier.name]);

  const isDark = variant === 'dashboard';
  const targetTier = blockedByRatingForTier ?? nextTier;
  const targetRating = targetTier ? targetTier.minRating : currentTier.minRating;
  const ratingGap = targetTier
    ? Math.max(0, Math.round((targetTier.minRating - effectiveRating) * 100) / 100)
    : 0;
  const ratingSurplus = targetTier
    ? Math.max(0, Math.round((effectiveRating - targetTier.minRating) * 100) / 100)
    : 0;
  const ratingMeterPct = ratingToMeterPct(effectiveRating);
  const targetMarkerPct = targetTier
    ? ratingToMeterPct(targetTier.minRating)
    : ratingToMeterPct(4.9);

  const shifts2hRemaining = hoursToNextTier > 0 ? Math.ceil(hoursToNextTier / 2) : 0;
  const isMaxTier = !nextTier;
  const ratingPassed = ratingMetForNextTier && !blockedByRatingForTier;
  const stepperProgressRatio =
    (currentTier.order - 1) / (CTV_TIERS.length - 1);

  return (
    <section
      aria-label="Thẻ tiến độ thăng hạng Cộng tác viên"
      className={
        isDark
          ? 'rounded-2xl bg-[#1F1C19] text-[#F6F2EA] p-4 space-y-3.5 border border-[#352F29]'
          : 'rounded-2xl bg-[#FFFDFA] text-[#1F1C19] p-4 space-y-3.5 border border-[#E5DDD0]'
      }
    >
      {/* Animated Promotion / Live Metric Delta Strip */}
      <AnimatePresence initial={false}>
        {liveDelta && (
          <motion.div
            key={`${liveDelta.hoursDiff}-${liveDelta.ratingDiff}-${liveDelta.promotedTierName ?? 'none'}`}
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
            className={`rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold tabular-nums ${
              liveDelta.promotedTierName
                ? isDark
                  ? 'bg-[#3D6B59]/30 border border-[#8BC2AA]/40 text-[#D7ECE2]'
                  : 'bg-[#EEF4F1] border border-[#C9DDD3] text-[#284E3F]'
                : isDark
                  ? 'bg-white/8 border border-white/15 text-[#D8B986]'
                  : 'bg-[#F8ECE5] border border-[#EBC9B8] text-[#9D4925]'
            }`}
          >
            <span className="flex items-center gap-1.5 min-w-0 truncate">
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                {liveDelta.promotedTierName
                  ? `Chúc mừng! Bạn vừa thăng lên ${liveDelta.promotedTierName}`
                  : 'Tiến độ hạng CTV vừa được cập nhật'}
              </span>
            </span>
            <span className="whitespace-nowrap shrink-0 font-extrabold">
              {liveDelta.hoursDiff !== 0
                ? `${liveDelta.hoursDiff > 0 ? '+' : ''}${liveDelta.hoursDiff}h`
                : ''}
              {liveDelta.hoursDiff !== 0 && liveDelta.ratingDiff !== 0 ? ' · ' : ''}
              {liveDelta.ratingDiff !== 0
                ? `${liveDelta.ratingDiff > 0 ? '+' : ''}${liveDelta.ratingDiff.toFixed(2)}★`
                : ''}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Top Row: Animated Current Tier Identity & Exact Gap Countdown */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <motion.div
            key={currentTier.id}
            initial={{ scale: 0.9, opacity: 0.7 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={SPRING_NODE}
            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${
              isDark ? 'border-white/15' : 'border-[#E6DAC9]'
            }`}
            style={{
              backgroundColor: isDark
                ? `${currentTier.accentHex}38`
                : `${currentTier.accentHex}18`,
            }}
          >
            <Award
              className="w-5 h-5"
              style={{ color: isDark ? '#D8B986' : currentTier.accentHex }}
            />
          </motion.div>

          <div className="min-w-0">
            <p
              className={`text-[10px] font-bold uppercase tracking-wider ${
                isDark ? 'text-[#C8BCB0]' : 'text-[#8B7355]'
              }`}
            >
              Hạng CTV hiện tại · Bậc {currentTier.order}/5
            </p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.h2
                key={currentTier.id}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2 }}
                className={`text-base font-extrabold leading-tight truncate mt-0.5 ${
                  isDark ? 'text-white' : 'text-[#1F1C19]'
                }`}
              >
                {currentTier.name}
              </motion.h2>
            </AnimatePresence>
            <p
              className={`text-[11px] tabular-nums mt-0.5 ${
                isDark ? 'text-[#D6CCC0]' : 'text-[#5A534B]'
              }`}
            >
              Nhận{' '}
              <strong className={isDark ? 'text-[#D8B986]' : 'text-[#3D6B59]'}>
                {currentTier.ctvSharePct}%
              </strong>{' '}
              ·{' '}
              <strong className={isDark ? 'text-white' : 'text-[#1F1C19]'}>
                {formatKRate(currentTier.ctvHourlyRate)}
              </strong>{' '}
              · Nền tảng {currentTier.platformCommissionPct}%
            </p>
          </div>
        </div>

        <div className="text-right shrink-0 tabular-nums">
          {blockedByRatingForTier ? (
            <>
              <p
                className={`text-sm font-extrabold leading-tight whitespace-nowrap ${
                  isDark ? 'text-[#D8B986]' : 'text-[#A6834B]'
                }`}
              >
                Đủ <AnimatedValue value={totalHours} suffix="h" />
              </p>
              <p
                className={`text-[10px] mt-0.5 whitespace-nowrap ${
                  isDark ? 'text-[#DFCAA6]' : 'text-[#8C6830]'
                }`}
              >
                Cần +{ratingGap.toFixed(2)}★
              </p>
            </>
          ) : nextTier ? (
            <>
              <p
                className={`text-base font-extrabold leading-tight whitespace-nowrap ${
                  isDark ? 'text-[#D8B986]' : 'text-[#B85A32]'
                }`}
              >
                Còn <AnimatedValue value={hoursToNextTier} suffix=" giờ" />
              </p>
              <p
                className={`text-[10px] mt-0.5 whitespace-nowrap ${
                  isDark ? 'text-[#C8BCB0]' : 'text-[#5A534B]'
                }`}
              >
                lên {nextTier.name}
              </p>
            </>
          ) : (
            <>
              <p
                className={`text-sm font-extrabold leading-tight whitespace-nowrap ${
                  isDark ? 'text-[#8BC2AA]' : 'text-[#3D6B59]'
                }`}
              >
                Bậc tối đa
              </p>
              <p
                className={`text-[10px] mt-0.5 whitespace-nowrap ${
                  isDark ? 'text-[#C6E2D5]' : 'text-[#3D6B59]'
                }`}
              >
                70% · 84k/h
              </p>
            </>
          )}
        </div>
      </div>

      {/* 5-Tier Animated Milestone Ladder: Đồng → Bạc → Vàng → Bạch Kim → Kim Cương */}
      <div className="pt-1">
        <div className="relative flex items-center justify-between">
          <div
            className={`absolute left-3 right-3 top-2.5 h-[2px] rounded-full ${
              isDark ? 'bg-white/15' : 'bg-[#E5DDD0]'
            }`}
          />
          <motion.div
            initial={false}
            animate={{ scaleX: stepperProgressRatio }}
            transition={SPRING_PROGRESS}
            style={{ transformOrigin: 'left center' }}
            className={`absolute left-3 right-3 top-2.5 h-[2px] rounded-full ${
              isDark ? 'bg-[#D8B986]' : 'bg-[#3D6B59]'
            }`}
          />

          {CTV_TIERS.map((tier) => {
            const isPassed = tier.order < currentTier.order;
            const isCurrent = tier.id === currentTier.id;
            const isNext = nextTier?.id === tier.id;
            return (
              <div
                key={tier.id}
                className="relative z-10 flex flex-col items-center gap-1 min-w-0"
              >
                <motion.span
                  layout
                  animate={{ scale: isCurrent ? 1.08 : 1 }}
                  transition={SPRING_NODE}
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold transition-colors ${
                    isPassed
                      ? isDark
                        ? 'bg-[#8BC2AA] text-[#162E25]'
                        : 'bg-[#3D6B59] text-white'
                      : isCurrent
                        ? isDark
                          ? 'bg-[#D8B986] text-[#1F1C19] ring-4 ring-[#D8B986]/25'
                          : 'bg-[#1F1C19] text-[#D8B986] ring-4 ring-[#D8B986]/35'
                        : isNext
                          ? isDark
                            ? 'bg-[#352E28] border-2 border-[#D8B986] text-[#D8B986]'
                            : 'bg-[#F8ECE5] border-2 border-[#B85A32] text-[#B85A32]'
                          : isDark
                            ? 'bg-[#2B2520] border border-white/25 text-white/50'
                            : 'bg-[#F6F2EA] border border-[#DDD4C6] text-[#8B7355]'
                  }`}
                >
                  {isPassed ? <Check className="w-3 h-3 stroke-[3]" /> : tier.order}
                </motion.span>
                <span
                  className={`text-[9.5px] leading-none whitespace-nowrap ${
                    isCurrent
                      ? isDark
                        ? 'font-extrabold text-[#D8B986]'
                        : 'font-extrabold text-[#1F1C19]'
                      : isNext
                        ? isDark
                          ? 'font-bold text-white'
                          : 'font-bold text-[#B85A32]'
                        : isPassed
                          ? isDark
                            ? 'font-semibold text-[#C6E2D5]'
                            : 'font-semibold text-[#3D6B59]'
                          : isDark
                            ? 'font-medium text-white/45'
                            : 'font-medium text-[#8B7355]'
                  }`}
                >
                  {tier.shortName}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Dual Animated Progress Trackers */}
      <div
        className={`space-y-3 pt-2.5 border-t ${
          isDark ? 'border-white/12' : 'border-[#EFE9DF]'
        }`}
      >
        {/* 1. Working Hours Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
            <span
              className={`font-bold flex items-center gap-1.5 ${
                isDark ? 'text-[#F2EAE0]' : 'text-[#1F1C19]'
              }`}
            >
              <Clock
                className={`w-3.5 h-3.5 shrink-0 ${
                  isDark ? 'text-[#D8B986]' : 'text-[#B85A32]'
                }`}
              />
              <span>Tổng giờ làm việc</span>
            </span>
            <span
              className={`font-extrabold whitespace-nowrap ${
                isDark ? 'text-white' : 'text-[#1F1C19]'
              }`}
            >
              {nextTier ? (
                <>
                  <AnimatedValue value={totalHours} /> / {nextTier.minHours} giờ{' '}
                  <span
                    className={`font-bold ${
                      isDark ? 'text-[#D8B986]' : 'text-[#B85A32]'
                    }`}
                  >
                    (<AnimatedValue value={hoursProgressPct} suffix="%" />)
                  </span>
                </>
              ) : (
                <span className={isDark ? 'text-[#8BC2AA]' : 'text-[#3D6B59]'}>
                  <AnimatedValue value={totalHours} suffix=" giờ" /> · 100%
                </span>
              )}
            </span>
          </div>

          <div
            className={`relative h-2.5 w-full rounded-full overflow-hidden ${
              isDark ? 'bg-white/12' : 'bg-[#EFE9DF]'
            }`}
            role="progressbar"
            aria-label="Tiến độ tổng số giờ làm việc thăng hạng"
            aria-valuenow={hoursProgressPct}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <motion.div
              initial={false}
              animate={{ scaleX: Math.max(0.03, hoursProgressPct / 100) }}
              transition={SPRING_PROGRESS}
              style={{ transformOrigin: 'left center' }}
              className={`h-full w-full rounded-full ${
                isMaxTier || hoursToNextTier === 0
                  ? isDark
                    ? 'bg-[#8BC2AA]'
                    : 'bg-[#3D6B59]'
                  : 'bg-gradient-to-r from-[#B85A32] to-[#D8B986]'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[10.5px] tabular-nums">
            <span className={isDark ? 'text-[#CFC6B8]' : 'text-[#5A534B]'}>
              {blockedByRatingForTier ? (
                <>
                  Đủ mốc {blockedByRatingForTier.minHours}h cho{' '}
                  <strong className={isDark ? 'text-white' : 'text-[#1F1C19]'}>
                    {blockedByRatingForTier.name}
                  </strong>
                </>
              ) : nextTier ? (
                <>
                  Còn{' '}
                  <strong className={isDark ? 'text-[#D8B986]' : 'text-[#B85A32]'}>
                    <AnimatedValue value={hoursToNextTier} suffix=" giờ" />
                  </strong>{' '}
                  (≈ {shifts2hRemaining} ca 2h) để nhận{' '}
                  <strong className={isDark ? 'text-[#8BC2AA]' : 'text-[#3D6B59]'}>
                    {nextTier.ctvSharePct}% ({formatKRate(nextTier.ctvHourlyRate)})
                  </strong>
                </>
              ) : (
                <>
                  Đạt danh hiệu cao nhất{' '}
                  <strong className={isDark ? 'text-white' : 'text-[#1F1C19]'}>
                    Đại sứ Kim Cương
                  </strong>
                </>
              )}
            </span>
            {nextTier && (
              <span
                className={`whitespace-nowrap shrink-0 font-semibold ${
                  isDark ? 'text-white/55' : 'text-[#8B7355]'
                }`}
              >
                {currentTier.minHours}h → {nextTier.minHours}h
              </span>
            )}
          </div>
        </div>

        {/* 2. Star Rating Meter Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
            <span
              className={`font-bold flex items-center gap-1.5 ${
                isDark ? 'text-[#F2EAE0]' : 'text-[#1F1C19]'
              }`}
            >
              <Star className="w-3.5 h-3.5 text-[#D8B986] fill-[#D8B986] shrink-0" />
              <span>Điểm đánh giá sao</span>
            </span>
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <PrecisionStars rating={effectiveRating} isDark={isDark} />
              <span className={`font-extrabold ${isDark ? 'text-white' : 'text-[#1F1C19]'}`}>
                <AnimatedValue value={effectiveRating} decimals={2} suffix="★" />
              </span>
              {targetTier && (
                <span
                  className={`text-[11px] font-bold ${
                    isDark ? 'text-white/55' : 'text-[#8B7355]'
                  }`}
                >
                  / {formatRating(targetRating)}★
                </span>
              )}
            </div>
          </div>

          {/* Precision Gauge Track (3.0★ -> 5.0★) with animated thumb & target threshold marker */}
          <div
            className={`relative h-2.5 w-full rounded-full ${
              isDark ? 'bg-white/12' : 'bg-[#EFE9DF]'
            }`}
            role="progressbar"
            aria-label="Thanh đo điểm đánh giá sao"
            aria-valuenow={Math.round(effectiveRating * 20)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="h-full w-full rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ scaleX: Math.max(0.05, ratingMeterPct / 100) }}
                transition={SPRING_PROGRESS}
                style={{ transformOrigin: 'left center' }}
                className={`h-full w-full rounded-full ${
                  ratingPassed
                    ? isDark
                      ? 'bg-[#8BC2AA]'
                      : 'bg-[#3D6B59]'
                    : 'bg-[#A6834B]'
                }`}
              />
            </div>

            {/* Required Next-Tier Star Threshold Gate */}
            {targetTier && (
              <span
                title={`Mốc tối thiểu ${formatRating(targetRating)}★ cho ${targetTier.name}`}
                style={{ left: `${targetMarkerPct}%` }}
                className={`absolute -top-0.5 -bottom-0.5 w-[2px] rounded-full ${
                  isDark ? 'bg-white/90' : 'bg-[#1F1C19]'
                }`}
              />
            )}

            {/* Animated Current Score Indicator Dot */}
            <motion.span
              initial={false}
              animate={{ left: `${Math.min(98, Math.max(2, ratingMeterPct))}%` }}
              transition={SPRING_PROGRESS}
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full border-2 shadow-xs ${
                ratingPassed
                  ? isDark
                    ? 'bg-[#8BC2AA] border-[#1F1C19]'
                    : 'bg-[#3D6B59] border-white'
                  : isDark
                    ? 'bg-[#D8B986] border-[#1F1C19]'
                    : 'bg-[#A6834B] border-white'
              }`}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span
              className={`flex items-center gap-1 truncate ${
                ratingPassed
                  ? isDark
                    ? 'text-[#C6E2D5] font-semibold'
                    : 'text-[#3D6B59] font-semibold'
                  : isDark
                    ? 'text-[#D8B986] font-semibold'
                    : 'text-[#A6834B] font-semibold'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate tabular-nums">
                {ratingPassed
                  ? targetTier
                    ? `Đạt chuẩn ${targetTier.shortName}${
                        ratingSurplus > 0 ? ` (+${ratingSurplus.toFixed(2)}★ dư)` : ''
                      } · Có Lá chắn uy tín`
                    : 'Duy trì uy tín chuẩn Đại sứ Kim Cương'
                  : `Thiếu +${ratingGap.toFixed(2)}★ để mở khóa ${targetTier?.name ?? 'bậc kế tiếp'}`}
              </span>
            </span>

            {!ratingPassed && onJumpToReviews && (
              <button
                type="button"
                onClick={onJumpToReviews}
                className={`font-extrabold underline underline-offset-2 whitespace-nowrap shrink-0 ${
                  isDark
                    ? 'text-[#D8B986] hover:text-white'
                    : 'text-[#A6834B] hover:text-[#1F1C19]'
                }`}
              >
                Lá chắn sao
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Action Button to Open Full Visual Progression Screen */}
      {onOpenDetail && (
        <button
          type="button"
          onClick={onOpenDetail}
          className={`w-full min-h-[44px] px-3.5 rounded-xl active:scale-[0.99] text-xs font-extrabold flex items-center justify-between gap-2 transition-all ${
            isDark
              ? 'bg-white/10 hover:bg-white/15 border border-white/15 text-white'
              : 'bg-[#1F1C19] hover:bg-[#342E29] text-white'
          }`}
        >
          <span className="flex items-center gap-2 truncate">
            <TrendingUp className="w-4 h-4 text-[#D8B986] shrink-0" />
            <span className="truncate">Xem chi tiết lộ trình 5 hạng (Đồng → Kim Cương)</span>
          </span>
          <ChevronRight className="w-4 h-4 text-[#D8B986] shrink-0" />
        </button>
      )}
    </section>
  );
};
