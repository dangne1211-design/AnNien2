export type CtvTierId = 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';

export interface CtvTierConfig {
  id: CtvTierId;
  order: 1 | 2 | 3 | 4 | 5;
  name: string;
  shortName: string;
  title: string;
  minHours: number;
  maxHours: number | null;
  minRating: number;
  platformCommissionRate: number; // e.g. 0.60
  platformCommissionPct: number; // e.g. 60
  ctvShareRate: number; // e.g. 0.40
  ctvSharePct: number; // e.g. 40
  ctvHourlyRate: number; // VND/hour from 120.000đ/hour
  platformHourlyCommission: number; // VND/hour from 120.000đ/hour
  perkSummary: string;
  marketBenchmarkNote: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  accentHex: string;
}

export const CTV_HOURLY_BASE_PRICE = 120_000;

export const CTV_TIERS: readonly CtvTierConfig[] = [
  {
    id: 'bronze',
    order: 1,
    name: 'Hạng Đồng',
    shortName: 'Đồng',
    title: 'CTV Đồng · Khởi đầu',
    minHours: 0,
    maxHours: 19,
    minRating: 0,
    platformCommissionRate: 0.6,
    platformCommissionPct: 60,
    ctvShareRate: 0.4,
    ctvSharePct: 40,
    ctvHourlyRate: 48_000,
    platformHourlyCommission: 72_000,
    perkSummary: 'Đào tạo sơ cứu & kỹ năng giao tiếp; bảo hiểm mini 2 chiều mọi ca',
    marketBenchmarkNote: 'Cao gấp ~1,6 lần việc part-time F&B phổ thông tại TP.HCM (28–30k/h)',
    badgeBg: 'bg-[#F8EFE8]',
    badgeText: 'text-[#8E4D24]',
    badgeBorder: 'border-[#DFC1AA]',
    accentHex: '#9A5B2C',
  },
  {
    id: 'silver',
    order: 2,
    name: 'Hạng Bạc',
    shortName: 'Bạc',
    title: 'CTV Bạc · Tin cậy',
    minHours: 20,
    maxHours: 49,
    minRating: 4.5,
    platformCommissionRate: 0.52,
    platformCommissionPct: 52,
    ctvShareRate: 0.48,
    ctvSharePct: 48,
    ctvHourlyRate: 57_600,
    platformHourlyCommission: 62_400,
    perkSummary: 'Huy hiệu CTV Bạc trên màn hình Gia đình; ưu tiên ca gần trường đại học',
    marketBenchmarkNote: 'Tương đương trợ giảng & gia sư cơ bản cho sinh viên năm 2–3',
    badgeBg: 'bg-[#EEF2F5]',
    badgeText: 'text-[#3F4F5C]',
    badgeBorder: 'border-[#CBD6DF]',
    accentHex: '#52606D',
  },
  {
    id: 'gold',
    order: 3,
    name: 'Hạng Vàng',
    shortName: 'Vàng',
    title: 'CTV Vàng · Tận tâm',
    minHours: 50,
    maxHours: 99,
    minRating: 4.7,
    platformCommissionRate: 0.44,
    platformCommissionPct: 44,
    ctvShareRate: 0.56,
    ctvSharePct: 56,
    ctvHourlyRate: 67_200,
    platformHourlyCommission: 52_800,
    perkSummary: 'Nổi bật trong danh sách đặt lịch Gia đình; ưu tiên duyệt rút tiền nhanh trong ngày',
    marketBenchmarkNote: 'Thu nhập tốt cho sinh viên chuyên ngành Tâm lý, Điều dưỡng, Sư phạm',
    badgeBg: 'bg-[#FDF6E3]',
    badgeText: 'text-[#8F6212]',
    badgeBorder: 'border-[#E9CF8E]',
    accentHex: '#B07D20',
  },
  {
    id: 'platinum',
    order: 4,
    name: 'Hạng Bạch Kim',
    shortName: 'Bạch Kim',
    title: 'CTV Bạch Kim · Xuất sắc',
    minHours: 100,
    maxHours: 179,
    minRating: 4.85,
    platformCommissionRate: 0.36,
    platformCommissionPct: 36,
    ctvShareRate: 0.64,
    ctvSharePct: 64,
    ctvHourlyRate: 76_800,
    platformHourlyCommission: 43_200,
    perkSummary: 'Chứng nhận CTXH hạng Xuất sắc; quyền nhận sớm các gói Combo 12 buổi dài hạn',
    marketBenchmarkNote: 'Thu nhập bán thời gian top đầu sinh viên tại TP.HCM & Hà Nội',
    badgeBg: 'bg-[#EDF1F8]',
    badgeText: 'text-[#324869]',
    badgeBorder: 'border-[#C5D3E8]',
    accentHex: '#4A5D7A',
  },
  {
    id: 'diamond',
    order: 5,
    name: 'Hạng Kim Cương',
    shortName: 'Kim Cương',
    title: 'Đại sứ Kim Cương',
    minHours: 180,
    maxHours: null,
    minRating: 4.9,
    platformCommissionRate: 0.3,
    platformCommissionPct: 30,
    ctvShareRate: 0.7,
    ctvSharePct: 70,
    ctvHourlyRate: 84_000,
    platformHourlyCommission: 36_000,
    perkSummary: 'Huy hiệu Đại sứ Kim Cương, ưu tiên đặt lại cao nhất & xét học bổng quý An Niên',
    marketBenchmarkNote: 'Ngang mức gia sư chuyên sâu cao cấp tại TP.HCM (80–90k/giờ)',
    badgeBg: 'bg-[#E7F6F8]',
    badgeText: 'text-[#145866]',
    badgeBorder: 'border-[#A9DCE5]',
    accentHex: '#1C6B7C',
  },
] as const;

export function getCtvTierById(id: CtvTierId): CtvTierConfig {
  return CTV_TIERS.find((t) => t.id === id) ?? CTV_TIERS[0];
}

export interface CtvTierEvaluation {
  currentTier: CtvTierConfig;
  nextTier: CtvTierConfig | null;
  totalHours: number;
  effectiveRating: number;
  hoursToNextTier: number;
  hoursProgressPct: number;
  ratingMetForNextTier: boolean;
  blockedByRatingForTier: CtvTierConfig | null;
}

/**
 * Tính điểm đánh giá sao hiệu lực của CTV (đã tích hợp Lá chắn Đánh giá Công bằng:
 * loại trừ đánh giá đang xem xét 'under_review' và đã phục hồi 'restored').
 */
export function calculateEffectiveCtvRating(
  reports: Array<{
    familyRating?: number | null;
    ratingShieldStatus?: string | null;
  }>,
  baseRating = 4.9,
  baseReviewCount = 18
): number {
  const counted = reports.filter(
    (r) =>
      typeof r.familyRating === 'number' &&
      r.familyRating >= 1 &&
      r.familyRating <= 5 &&
      r.ratingShieldStatus !== 'under_review' &&
      r.ratingShieldStatus !== 'restored'
  );
  if (counted.length === 0) {
    return Math.round(baseRating * 100) / 100;
  }
  const liveSum = counted.reduce((sum, r) => sum + (r.familyRating ?? 5), 0);
  const blended =
    (baseRating * baseReviewCount + liveSum) / (baseReviewCount + counted.length);
  return Math.round(blended * 100) / 100;
}

/**
 * Xét hạng CTV từ 5 bậc Đồng -> Kim Cương dựa trên đồng thời:
 * 1) Tổng giờ đồng hành hoàn thành (minHours)
 * 2) Điểm đánh giá sao hiệu lực (minRating)
 */
export function evaluateCtvTier(
  rawTotalHours: number,
  rawEffectiveRating: number
): CtvTierEvaluation {
  const totalHours = Math.max(0, Math.round(rawTotalHours));
  const effectiveRating = Math.min(5, Math.max(0, Math.round(rawEffectiveRating * 100) / 100));

  let currentTier: CtvTierConfig = CTV_TIERS[0];
  for (let i = CTV_TIERS.length - 1; i >= 0; i -= 1) {
    const candidate = CTV_TIERS[i];
    if (totalHours >= candidate.minHours && effectiveRating >= candidate.minRating) {
      currentTier = candidate;
      break;
    }
  }

  let highestByHours: CtvTierConfig = CTV_TIERS[0];
  for (let i = CTV_TIERS.length - 1; i >= 0; i -= 1) {
    if (totalHours >= CTV_TIERS[i].minHours) {
      highestByHours = CTV_TIERS[i];
      break;
    }
  }

  const blockedByRatingForTier =
    highestByHours.order > currentTier.order ? highestByHours : null;

  const nextIdx = CTV_TIERS.findIndex((t) => t.id === currentTier.id) + 1;
  const nextTier = nextIdx < CTV_TIERS.length ? CTV_TIERS[nextIdx] : null;

  if (!nextTier) {
    return {
      currentTier,
      nextTier: null,
      totalHours,
      effectiveRating,
      hoursToNextTier: 0,
      hoursProgressPct: 100,
      ratingMetForNextTier: true,
      blockedByRatingForTier: null,
    };
  }

  const hoursToNextTier = Math.max(0, nextTier.minHours - totalHours);
  const span = Math.max(1, nextTier.minHours - currentTier.minHours);
  const progressed = Math.max(0, totalHours - currentTier.minHours);
  const hoursProgressPct = Math.min(100, Math.round((progressed / span) * 100));
  const ratingMetForNextTier = effectiveRating >= nextTier.minRating;

  return {
    currentTier,
    nextTier,
    totalHours,
    effectiveRating,
    hoursToNextTier,
    hoursProgressPct,
    ratingMetForNextTier,
    blockedByRatingForTier,
  };
}

/**
 * Cơ cấu đội ngũ 5 hạng CTV ước tính theo giai đoạn phát triển tại TP.HCM
 * dùng để tính tỷ lệ hoa hồng bình quân gia quyền trong Mô hình Tài chính Admin.
 */
export interface FleetTierMixPreset {
  sharesPct: Record<CtvTierId, number>;
  blendedPlatformTakeRatePct: number;
  blendedCtvSharePct: number;
  blendedCtvHourlyRate: number;
  note: string;
}

export const CTV_FLEET_MIX_BY_SCENARIO: Record<
  'conservative' | 'base' | 'growth',
  FleetTierMixPreset
> = {
  conservative: {
    sharesPct: { bronze: 45, silver: 35, gold: 15, platinum: 5, diamond: 0 },
    blendedPlatformTakeRatePct: 54,
    blendedCtvSharePct: 46,
    blendedCtvHourlyRate: 55_200,
    note: 'Giai đoạn khởi chạy: đa số CTV mới (Đồng 45% · Bạc 35%), biên nền tảng cao hỗ trợ hoàn vốn sớm.',
  },
  base: {
    sharesPct: { bronze: 20, silver: 30, gold: 25, platinum: 15, diamond: 10 },
    blendedPlatformTakeRatePct: 47,
    blendedCtvSharePct: 53,
    blendedCtvHourlyRate: 63_600,
    note: 'Quy mô ổn định: đội ngũ phân bổ cân bằng 5 bậc, thu nhập CTV bình quân 63,6k/giờ.',
  },
  growth: {
    sharesPct: { bronze: 10, silver: 20, gold: 30, platinum: 25, diamond: 15 },
    blendedPlatformTakeRatePct: 43,
    blendedCtvSharePct: 57,
    blendedCtvHourlyRate: 68_400,
    note: 'Quy mô tăng trưởng: tỷ trọng CTV kỳ cựu Vàng–Kim Cương đạt 70%, giữ chân nhân sự vượt trội.',
  },
};
