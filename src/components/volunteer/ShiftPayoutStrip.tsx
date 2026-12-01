import React from 'react';
import { CheckCircle2, Info, Wallet } from 'lucide-react';
import { CTV_HOURLY_BASE_PRICE, CtvTierConfig } from '../../lib/ctvTiers';

export interface ShiftPayoutStripProps {
  durationHours: number;
  currentTier: CtvTierConfig;
  weeklyCommunityHoursDone: number;
  weeklyCommunityHoursTarget: number;
  shiftStatus: 'available' | 'upcoming' | 'checked_in' | 'completed';
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function formatKRate(amount: number): string {
  return `${(amount / 1000).toLocaleString('vi-VN')}k/h`;
}

export const ShiftPayoutStrip: React.FC<ShiftPayoutStripProps> = ({
  durationHours,
  currentTier,
  weeklyCommunityHoursDone,
  weeklyCommunityHoursTarget,
  shiftStatus,
}) => {
  const safeHours = Math.max(1, durationHours);
  const grossAmount = safeHours * CTV_HOURLY_BASE_PRICE;
  const ctvNetPayout = safeHours * currentTier.ctvHourlyRate;
  const remainingCommunityHours = Math.max(
    0,
    weeklyCommunityHoursTarget - weeklyCommunityHoursDone
  );
  const isQuotaMet = remainingCommunityHours === 0;
  const paidHoursAfterOffset = Math.max(0, safeHours - remainingCommunityHours);
  const partialCashPayout = paidHoursAfterOffset * currentTier.ctvHourlyRate;

  const isCompleted = shiftStatus === 'completed';

  return (
    <div
      className={`rounded-xl border p-3 space-y-2 tabular-nums ${
        isCompleted || isQuotaMet
          ? 'bg-[#EEF4F1] border-[#C9DDD3]'
          : 'bg-[#F8F5EE] border-[#E5DDD0]'
      }`}
    >
      {/* Top 2-Column Price & Tier Payout Row */}
      <div className="grid grid-cols-2 gap-3 items-center">
        <div className="min-w-0">
          <p className="text-[10.5px] font-semibold text-[#5A534B] flex items-center gap-1">
            <span>Giá ca ({safeHours}h × 120k)</span>
          </p>
          <p className="text-sm font-bold text-[#1F1C19] mt-0.5 truncate">
            {formatVnd(grossAmount)}
          </p>
        </div>

        <div className="min-w-0 text-right border-l border-[#DDD4C6] pl-3">
          <p className="text-[10.5px] font-bold text-[#3D6B59] flex items-center justify-end gap-1 whitespace-nowrap">
            <Wallet className="w-3 h-3 stroke-[1.8] shrink-0" />
            <span>
              Thực nhận · {currentTier.shortName} ({currentTier.ctvSharePct}%)
            </span>
          </p>
          <p className="text-base font-bold text-[#3D6B59] leading-tight mt-0.5">
            {formatVnd(ctvNetPayout)}
            <span className="text-[10.5px] font-semibold text-[#4E695E] ml-1">
              ({formatKRate(currentTier.ctvHourlyRate)})
            </span>
          </p>
        </div>
      </div>

      {/* Transparent Community-Quota & Platform Guarantee Footnote */}
      <div
        className={`pt-2 border-t text-[11px] leading-snug flex items-start gap-1.5 ${
          isCompleted || isQuotaMet
            ? 'border-[#D1E2D9] text-[#284E3F]'
            : 'border-[#E5DDD0] text-[#5A534B]'
        }`}
      >
        {isCompleted || isQuotaMet ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-[#3D6B59] stroke-[1.8] shrink-0 mt-0.5" />
        ) : (
          <Info className="w-3.5 h-3.5 text-[#A6834B] stroke-[1.8] shrink-0 mt-0.5" />
        )}
        <p className="min-w-0">
          {isCompleted ? (
            <>
              Đã tổng kết vào Ví theo mức <strong>{currentTier.name}</strong> (
              {currentTier.ctvSharePct}% · {formatKRate(currentTier.ctvHourlyRate)}).
            </>
          ) : isQuotaMet ? (
            <>
              Đã đủ {weeklyCommunityHoursTarget}h CTXH tuần · Nền tảng chi trả đủ{' '}
              <strong>{formatVnd(ctvNetPayout)}</strong> cho mọi ca (kể cả ca công ích).
            </>
          ) : paidHoursAfterOffset > 0 ? (
            <>
              Còn thiếu <strong>{remainingCommunityHours}h CTXH</strong> tuần này —{' '}
              {remainingCommunityHours}h đầu tính công ích, {paidHoursAfterOffset}h còn lại trả{' '}
              <strong>{formatVnd(partialCashPayout)}</strong> vào Ví.
            </>
          ) : (
            <>
              Còn thiếu <strong>{remainingCommunityHours}h CTXH</strong> tuần này — {safeHours}h ca
              này tự đối trừ vào giờ công ích, các ca sau đủ {weeklyCommunityHoursTarget}h nhận đủ{' '}
              <strong>{formatKRate(currentTier.ctvHourlyRate)}</strong>.
            </>
          )}
        </p>
      </div>
    </div>
  );
};
