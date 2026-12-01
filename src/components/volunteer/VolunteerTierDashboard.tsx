import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Check,
  Clock,
  ShieldAlert,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  CTV_HOURLY_BASE_PRICE,
  CTV_TIERS,
  CtvTierEvaluation,
} from '../../lib/ctvTiers';
import { AnimatedPageOverlay } from '../shared/AnNienMotion';

export { RankProgressCard } from './RankProgressCard';

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

interface VolunteerTierProgressScreenProps {
  open: boolean;
  onClose: () => void;
  evaluation: CtvTierEvaluation;
  volunteerName: string;
  weeklyCommunityHoursDone: number;
  weeklyCommunityHoursTarget: number;
  underReviewCount: number;
  restoredCount: number;
  onJumpToReviews: () => void;
}

function formatKRate(vnd: number): string {
  const k = vnd / 1000;
  return `${k.toLocaleString('vi-VN')}k/h`;
}

function formatRating(val: number): string {
  return val.toFixed(2).replace(/0$/, '');
}

/**
 * Converts a star rating (0–5) onto a readable 3.0★–5.0★ precision bar percentage
 * so differences between 4.5★, 4.7★, 4.85★, and 4.9★ are visually clear.
 */
function ratingToBarPct(rating: number): number {
  const minScale = 3.0;
  const maxScale = 5.0;
  const clamped = Math.max(minScale, Math.min(maxScale, rating));
  return Math.round(((clamped - minScale) / (maxScale - minScale)) * 100);
}

export const VolunteerTierProgressScreen: React.FC<VolunteerTierProgressScreenProps> = ({
  open,
  onClose,
  evaluation,
  volunteerName,
  weeklyCommunityHoursDone,
  weeklyCommunityHoursTarget,
  underReviewCount,
  restoredCount,
  onJumpToReviews,
}) => {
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

  const targetTier = blockedByRatingForTier ?? nextTier;
  const targetRating = targetTier ? targetTier.minRating : currentTier.minRating;
  const ratingGap = targetTier
    ? Math.max(0, Math.round((targetTier.minRating - effectiveRating) * 100) / 100)
    : 0;
  const hourlyGainNext = nextTier
    ? nextTier.ctvHourlyRate - currentTier.ctvHourlyRate
    : 0;

  // SVG Ring metrics
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - hoursProgressPct / 100);

  const ratingBarPct = ratingToBarPct(effectiveRating);
  const targetMarkerPct = targetTier ? ratingToBarPct(targetTier.minRating) : ratingToBarPct(4.9);

  return (
    <AnimatedPageOverlay
      open={open}
      overlayKey="volunteer-tier-progress-screen"
      variant="push"
      zIndexClass="z-40"
    >
      <div className="flex flex-col h-full bg-[#FAF9F6] text-[#231F1C]">
        {/* Sticky Compact Top App Bar */}
        <header className="h-14 px-3 bg-white/95 backdrop-blur-md border-b border-[#E7DFD3] flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            aria-label="Quay lại Dashboard CTV"
            className="min-w-[44px] min-h-[44px] rounded-xl hover:bg-[#F3EFE8] flex items-center justify-center text-[#231F1C] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <div className="min-w-0 text-center">
            <h2 className="text-sm font-extrabold text-[#231F1C] truncate">
              Tiến độ thăng hạng CTV
            </h2>
            <p className="text-[10.5px] text-[#6B6257] truncate">
              {volunteerName} · Bậc {currentTier.order}/5
            </p>
          </div>

          <span
            className={`px-2 py-1 rounded-lg border text-[11px] font-extrabold whitespace-nowrap shrink-0 ${currentTier.badgeBg} ${currentTier.badgeText} ${currentTier.badgeBorder}`}
          >
            {currentTier.shortName}
          </span>
        </header>

        {/* Scrollable Visual Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
          {/* Hero Visual Ring + Immediate Next Tier Summary */}
          <section className="rounded-2xl bg-gradient-to-br from-[#231F1C] via-[#2D2621] to-[#3B3027] text-[#FAF9F6] p-4 space-y-4 shadow-[0_14px_30px_-16px_rgba(35,31,28,0.5)]">
            <div className="flex items-center gap-4">
              {/* SVG Circular Hours Ring */}
              <div className="relative w-[104px] h-[104px] shrink-0 flex items-center justify-center">
                <svg
                  className="w-full h-full -rotate-90"
                  viewBox="0 0 100 100"
                  aria-hidden="true"
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke="rgba(255,255,255,0.14)"
                    strokeWidth="8"
                  />
                  <motion.circle
                    cx="50"
                    cy="50"
                    r={ringRadius}
                    fill="none"
                    stroke={
                      !nextTier || hoursToNextTier === 0 ? '#7EE081' : '#F3C978'
                    }
                    strokeWidth="8"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    initial={{ strokeDashoffset: ringCircumference }}
                    animate={{ strokeDashoffset: ringDashOffset }}
                    transition={{ duration: 0.65, ease: EASE_OUT_EXPO }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center tabular-nums">
                  {nextTier ? (
                    <>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#D2C6B8]">
                        Còn lại
                      </span>
                      <span className="text-2xl font-extrabold text-[#F3C978] leading-none mt-0.5">
                        {hoursToNextTier}h
                      </span>
                      <span className="text-[10px] text-[#DED4C8] mt-0.5">
                        {totalHours}/{nextTier.minHours}h
                      </span>
                    </>
                  ) : (
                    <>
                      <Star className="w-4 h-4 text-[#7EE081] fill-[#7EE081] mb-0.5" />
                      <span className="text-base font-extrabold text-white leading-none">
                        {totalHours}h
                      </span>
                      <span className="text-[9.5px] text-[#CBE6CC] mt-0.5">
                        Tối đa 5/5
                      </span>
                    </>
                  )}
                </div>
              </div>

              {/* Right Text Summary */}
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#D2C6B8]">
                  {currentTier.title}
                </p>
                <h3 className="text-lg font-extrabold text-white leading-tight">
                  {currentTier.ctvSharePct}% · {formatKRate(currentTier.ctvHourlyRate)}
                </h3>
                <p className="text-[11px] text-[#DED4C8] leading-snug tabular-nums">
                  Trên đơn giá {(CTV_HOURLY_BASE_PRICE / 1000).toLocaleString('vi-VN')}k/giờ · Phí
                  nền tảng hiện tại {currentTier.platformCommissionPct}% (
                  {formatKRate(currentTier.platformHourlyCommission)}).
                </p>
              </div>
            </div>

            {/* Next-Tier Reward Preview Strip */}
            {nextTier ? (
              <div className="pt-3 border-t border-white/12 flex items-center justify-between gap-2 text-xs tabular-nums">
                <div className="min-w-0">
                  <p className="text-[10.5px] text-[#D2C6B8]">Mục tiêu kế tiếp</p>
                  <p className="font-extrabold text-white truncate">
                    {nextTier.name} · {nextTier.ctvSharePct}% ({formatKRate(nextTier.ctvHourlyRate)})
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[11px] font-extrabold text-[#7EE081] whitespace-nowrap">
                    +{hourlyGainNext.toLocaleString('vi-VN')}đ/giờ
                  </p>
                  <p className="text-[10px] text-[#D2C6B8] whitespace-nowrap">
                    Phí giảm còn {nextTier.platformCommissionPct}%
                  </p>
                </div>
              </div>
            ) : (
              <div className="pt-3 border-t border-white/12 text-xs text-[#CBE6CC] leading-relaxed">
                Bạn đã chinh phục đỉnh cao <strong className="text-white">Hạng Kim Cương</strong>{' '}
                (70% CTV · 30% nền tảng) và đủ điều kiện xét học bổng quý An Niên.
              </div>
            )}
          </section>

          {/* Detailed Dual Progress Trackers Card */}
          <section className="rounded-2xl bg-white border border-[#E7DFD3] p-4 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-[#231F1C]">
                Điều kiện thăng hạng (Giờ + Sao)
              </h3>
              <span className="text-[11px] font-bold text-[#6B6257] tabular-nums whitespace-nowrap">
                {targetTier ? `Mốc ${targetTier.shortName}` : 'Đạt 5/5 bậc'}
              </span>
            </div>

            {/* Condition 1: Working Hours */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-extrabold text-[#231F1C] flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-[#E26B3B] shrink-0" />
                  <span>1. Tổng giờ đồng hành</span>
                </span>
                <span
                  className={`font-extrabold whitespace-nowrap ${
                    !nextTier || hoursToNextTier === 0 ? 'text-[#2E7D32]' : 'text-[#231F1C]'
                  }`}
                >
                  {nextTier ? `${totalHours} / ${nextTier.minHours} giờ` : `${totalHours} giờ`}
                </span>
              </div>

              <div className="h-3 w-full rounded-full bg-[#EFEAE2] overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: Math.max(0.03, hoursProgressPct / 100) }}
                  transition={{ duration: 0.5, ease: EASE_OUT_EXPO }}
                  style={{ transformOrigin: 'left center' }}
                  className="h-full w-full rounded-full bg-gradient-to-r from-[#E26B3B] to-[#2E7D32]"
                />
              </div>

              {nextTier ? (
                <div className="grid grid-cols-3 gap-2 pt-1 text-center tabular-nums">
                  <div className="rounded-xl bg-[#FAF7F2] border border-[#ECE4D8] py-2 px-1.5">
                    <p className="text-[10px] text-[#6B6257]">Nếu nhận ca 1h</p>
                    <p className="text-xs font-extrabold text-[#231F1C] mt-0.5">
                      {hoursToNextTier} ca
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FFF6EE] border border-[#F0C8A8] py-2 px-1.5">
                    <p className="text-[10px] text-[#9A4B22] font-bold">Ca chuẩn 2h</p>
                    <p className="text-xs font-extrabold text-[#C84B1B] mt-0.5">
                      {Math.ceil(hoursToNextTier / 2)} ca
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#FAF7F2] border border-[#ECE4D8] py-2 px-1.5">
                    <p className="text-[10px] text-[#6B6257]">Nếu nhận ca 3h</p>
                    <p className="text-xs font-extrabold text-[#231F1C] mt-0.5">
                      {Math.ceil(hoursToNextTier / 3)} ca
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[#2E7D32] font-semibold">
                  Đã vượt mốc 180 giờ tích lũy cao nhất của hệ thống.
                </p>
              )}

              <p className="text-[11px] text-[#6B6257] tabular-nums">
                Tuần này bạn đã tích lũy {weeklyCommunityHoursDone}/{weeklyCommunityHoursTarget}h
                công ích (CTXH) — cả giờ CTXH và giờ có lương đều được cộng vào tổng giờ thăng hạng.
              </p>
            </div>

            <div className="border-t border-[#F0EAE0]" />

            {/* Condition 2: Effective Star Rating */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs tabular-nums">
                <span className="font-extrabold text-[#231F1C] flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-[#FF8A5B] fill-[#FF8A5B] shrink-0" />
                  <span>2. Điểm sao uy tín hiệu lực</span>
                </span>
                <span
                  className={`font-extrabold whitespace-nowrap ${
                    ratingMetForNextTier && !blockedByRatingForTier
                      ? 'text-[#2E7D32]'
                      : 'text-[#B06C16]'
                  }`}
                >
                  {effectiveRating.toFixed(2)}★
                  {targetTier ? ` / ${formatRating(targetRating)}★` : ''}
                </span>
              </div>

              {/* Scale Bar 3.0★ -> 5.0★ with exact target threshold marker */}
              <div className="space-y-1">
                <div className="relative h-3 w-full rounded-full bg-[#EFEAE2]">
                  <div className="h-full w-full rounded-full overflow-hidden">
                    <motion.div
                      initial={{ scaleX: 0 }}
                      animate={{ scaleX: Math.max(0.05, ratingBarPct / 100) }}
                      transition={{ duration: 0.5, ease: EASE_OUT_EXPO, delay: 0.08 }}
                      style={{ transformOrigin: 'left center' }}
                      className={`h-full w-full rounded-full ${
                        ratingMetForNextTier && !blockedByRatingForTier
                          ? 'bg-[#2E7D32]'
                          : 'bg-[#D97706]'
                      }`}
                    />
                  </div>
                  {targetTier && (
                    <span
                      style={{ left: `${targetMarkerPct}%` }}
                      className="absolute -top-1 -bottom-1 w-[2.5px] bg-[#231F1C] rounded-full"
                    />
                  )}
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#7A6F63] tabular-nums">
                  <span>3.0★</span>
                  <span>4.0★</span>
                  <span className="font-bold text-[#231F1C]">
                    Chuẩn {targetTier ? `${formatRating(targetRating)}★` : '4.9★'}
                  </span>
                  <span>5.0★</span>
                </div>
              </div>

              {blockedByRatingForTier || !ratingMetForNextTier ? (
                <div className="rounded-xl bg-[#FFFBF2] border border-[#E5C997] p-3 space-y-2">
                  <div className="flex items-start gap-2">
                    <ShieldAlert className="w-4 h-4 text-[#B06C16] shrink-0 mt-0.5" />
                    <p className="text-[11px] text-[#7A4E11] leading-relaxed tabular-nums">
                      {blockedByRatingForTier ? (
                        <>
                          Bạn đã đủ giờ lên <strong>{blockedByRatingForTier.name}</strong> nhưng cần
                          thêm <strong>+{ratingGap.toFixed(2)}★</strong> để đạt chuẩn{' '}
                          <strong>{formatRating(blockedByRatingForTier.minRating)}★</strong>.
                        </>
                      ) : (
                        <>
                          Cần nâng thêm <strong>+{ratingGap.toFixed(2)}★</strong> (tối thiểu{' '}
                          {formatRating(targetRating)}★) để mở khóa {targetTier?.name}.
                        </>
                      )}{' '}
                      Nếu có đánh giá thiếu công bằng, hãy gửi xem xét lại để khôi phục điểm sao.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onJumpToReviews();
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-[#B08347] hover:bg-[#966D38] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>Mở Lá chắn Đánh giá Công bằng</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#2E7D32] font-semibold">
                  <span className="flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      Đạt chuẩn sao · Lá chắn công bằng đang bảo vệ
                      {underReviewCount > 0 ? ` (${underReviewCount} đang xem xét)` : ''}
                      {restoredCount > 0 ? ` · Đã gỡ ${restoredCount} đánh giá sai` : ''}
                    </span>
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Complete 5-Tier Roadmap (Bronze -> Diamond) */}
          <section className="rounded-2xl bg-white border border-[#E7DFD3] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-[#231F1C]">
                  Lộ trình 5 hạng mức An Niên
                </h3>
                <p className="text-[11px] text-[#6B6257]">
                  Đơn giá 120.000đ/giờ · Phí nền tảng giảm dần từ 60% xuống 30%
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#F0EAE0]">
              {CTV_TIERS.map((tier) => {
                const isCurrent = tier.id === currentTier.id;
                const isUnlocked = tier.order < currentTier.order;
                const remainingForThisTier = Math.max(0, tier.minHours - totalHours);
                const isNextTarget = nextTier?.id === tier.id;

                return (
                  <div
                    key={tier.id}
                    className={`py-3 first:pt-1 last:pb-1 flex items-start gap-3 ${
                      isCurrent ? 'bg-[#FFFDF8] -mx-2 px-2 rounded-xl' : ''
                    }`}
                  >
                    {/* Step Node */}
                    <div className="pt-0.5 shrink-0">
                      <span
                        className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold tabular-nums ${
                          isUnlocked
                            ? 'bg-[#E9F5EA] text-[#2E7D32]'
                            : isCurrent
                              ? 'bg-[#231F1C] text-[#F3C978] ring-4 ring-[#F3C978]/30'
                              : isNextTarget
                                ? 'bg-[#FFF3E5] text-[#C84B1B] border border-[#F0B896]'
                                : 'bg-[#F3EFE8] text-[#7D756B]'
                        }`}
                      >
                        {isUnlocked ? <Check className="w-4 h-4 stroke-[2.5]" /> : tier.order}
                      </span>
                    </div>

                    {/* Tier Info */}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="text-xs font-extrabold text-[#231F1C] truncate">
                            {tier.name}
                          </span>
                          <span className="text-[11px] font-bold text-[#6B6257] tabular-nums whitespace-nowrap">
                            · {tier.minHours === 0 ? '0–19h' : `≥ ${tier.minHours}h`}
                            {tier.minRating > 0 ? ` · ≥ ${formatRating(tier.minRating)}★` : ''}
                          </span>
                        </div>

                        <span
                          className={`text-[11px] font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                            isCurrent
                              ? 'text-[#B06C16]'
                              : isUnlocked
                                ? 'text-[#2E7D32]'
                                : remainingForThisTier === 0
                                  ? 'text-[#B06C16]'
                                  : 'text-[#6B6257]'
                          }`}
                        >
                          {isCurrent
                            ? 'Hiện tại'
                            : isUnlocked
                              ? 'Đã đạt'
                              : remainingForThisTier === 0
                                ? 'Đủ giờ · Cần sao'
                                : `Còn ${remainingForThisTier}h`}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11.5px] tabular-nums">
                        <span className="font-extrabold text-[#2E7D32]">
                          CTV nhận {tier.ctvSharePct}% ({formatKRate(tier.ctvHourlyRate)})
                        </span>
                        <span className="text-[#9E9589]">·</span>
                        <span className="text-[#6B6257] font-semibold">
                          Nền tảng {tier.platformCommissionPct}% (
                          {formatKRate(tier.platformHourlyCommission)})
                        </span>
                      </div>

                      <p className="text-[11px] text-[#5C554C] leading-snug">
                        {tier.perkSummary}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Sticky Bottom Return CTA */}
        <div className="p-3.5 bg-white/95 backdrop-blur-md border-t border-[#E7DFD3] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-[#231F1C] hover:bg-[#3A332E] active:scale-[0.99] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-all"
          >
            <span>Quay lại Lịch ca để nhận ca</span>
          </button>
        </div>
      </div>
    </AnimatedPageOverlay>
  );
};
