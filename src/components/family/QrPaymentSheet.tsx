import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  QrCode,
  ReceiptText,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  BANK_RECEIVING_ACCOUNT,
  calculateSessionPricing,
  normalizeSessionDuration,
  PRICING_CONFIG,
} from '../../data/initialData';
import { evaluateCtvTier } from '../../lib/ctvTiers';
import type {
  CompanionProfile,
  PaymentMode,
  PaymentTransaction,
  SessionDurationHours,
} from '../../types/annhien';
import { EASE_SMOOTH, SPRING_SHEET } from '../shared/AnNienMotion';

interface QrPaymentSheetProps {
  companion: CompanionProfile;
  packageName: string;
  packageSessions: number;
  durationHours: SessionDurationHours;
  dateLabel: string;
  timeRange: string;
  activities: string[];
  onClose: () => void;
  onConfirmTransfer: (params: {
    paymentMode: PaymentMode;
    sessionsCount: number;
    paymentCode: string;
  }) => void;
  onCopySuccess: (label: string) => void;
}

const VietQrSvg: React.FC<{ seed: string }> = ({ seed }) => {
  const cells = useMemo(() => {
    const size = 21;
    const matrix: boolean[][] = Array.from({ length: size }, () =>
      Array.from({ length: size }, () => false)
    );

    const drawFinder = (ox: number, oy: number) => {
      for (let y = 0; y < 7; y += 1) {
        for (let x = 0; x < 7; x += 1) {
          const border = x === 0 || x === 6 || y === 0 || y === 6;
          const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
          matrix[oy + y][ox + x] = border || core;
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(size - 7, 0);
    drawFinder(0, size - 7);

    let hash = 2166136261;
    for (let i = 0; i < seed.length; i += 1) {
      hash ^= seed.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const inTopLeft = x < 8 && y < 8;
        const inTopRight = x >= size - 8 && y < 8;
        const inBottomLeft = x < 8 && y >= size - 8;
        const inCenterLogo = x >= 8 && x <= 12 && y >= 8 && y <= 12;
        if (inTopLeft || inTopRight || inBottomLeft || inCenterLogo) continue;

        if (x === 6 || y === 6) {
          matrix[y][x] = (x + y) % 2 === 0;
          continue;
        }

        hash = Math.imul(hash ^ (x * 31 + y * 17), 16777619) >>> 0;
        matrix[y][x] = (hash & 1) === 1;
      }
    }

    return matrix;
  }, [seed]);

  return (
    <svg
      viewBox="0 0 210 210"
      className="w-40 h-40 rounded-xl bg-white p-2 border border-[#E7DFD3]"
      role="img"
      aria-label={`Mã VietQR thanh toán ${seed}`}
    >
      <rect width="210" height="210" fill="#FFFFFF" />
      {cells.map((row, y) =>
        row.map((filled, x) =>
          filled ? (
            <rect
              key={`${x}-${y}`}
              x={x * 10}
              y={y * 10}
              width="9.4"
              height="9.4"
              rx="1.5"
              fill="#231F1C"
            />
          ) : null
        )
      )}
      <rect x="82" y="82" width="46" height="46" rx="10" fill="#FAF9F6" stroke="#E26B3B" strokeWidth="2.5" />
      <text
        x="105"
        y="110"
        textAnchor="middle"
        fontSize="16"
        fontWeight="800"
        fill="#231F1C"
      >
        AN
      </text>
    </svg>
  );
};

export const QrPaymentSheet: React.FC<QrPaymentSheetProps> = ({
  companion,
  packageName,
  packageSessions,
  durationHours,
  dateLabel,
  timeRange,
  activities,
  onClose,
  onConfirmTransfer,
  onCopySuccess,
}) => {
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('single_session');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [paymentCode] = useState(
    () => `AN26-${String(Math.floor(1000 + Math.random() * 9000))}`
  );

  const safeDuration = normalizeSessionDuration(durationHours);
  const sessionsCount = paymentMode === 'monthly_package' ? packageSessions : 1;
  const companionTier = evaluateCtvTier(companion.totalHours, companion.rating).currentTier;
  const pricing = calculateSessionPricing(
    safeDuration,
    sessionsCount,
    false,
    companionTier.platformCommissionRate
  );
  const { serviceAmount, insuranceAmount, totalAmount } = pricing;

  const copyText = (value: string, field: string, label: string) => {
    try {
      void navigator.clipboard?.writeText(value);
    } catch {
      // Clipboard API may be unavailable in restricted frames
    }
    setCopiedField(field);
    onCopySuccess(label);
    window.setTimeout(() => {
      setCopiedField((curr) => (curr === field ? null : curr));
    }, 1800);
  };

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_SMOOTH }}
      className="absolute inset-0 z-50 bg-[#231F1C]/50 backdrop-blur-xs flex items-end"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Thanh toán VietQR An Niên"
        initial={{ y: '100%', opacity: 0.92 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0.9 }}
        transition={SPRING_SHEET}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-h-[90%] bg-[#FAF9F6] rounded-t-[28px] border-t border-[#E6DDD0] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Drag Handle */}
        <div className="pt-2.5 pb-1 bg-white flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#DDD5C9]" aria-hidden="true" />
        </div>

        {/* Header */}
        <div className="px-4 pb-3 pt-1 bg-white border-b border-[#EAE2D6] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#231F1C] text-[#F5C689] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-extrabold text-[#231F1C] truncate">
                Thanh toán VietQR · An Niên
              </h2>
              <p className="text-[11px] text-[#615A52] truncate">
                {companion.name} · {safeDuration} giờ · {dateLabel} ({timeRange})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F3EFE8] text-[#231F1C] flex items-center justify-center shrink-0"
            aria-label="Đóng cửa sổ thanh toán QR"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto no-scrollbar px-4 py-4 space-y-4">
          {/* Mode selector */}
          <div className="grid grid-cols-2 gap-1.5 bg-[#EFEAE2] p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setPaymentMode('single_session')}
              className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                paymentMode === 'single_session'
                  ? 'bg-white text-[#231F1C] shadow-2xs'
                  : 'text-[#615A52]'
              }`}
            >
              Thanh toán 1 buổi lẻ
            </button>
            <button
              type="button"
              onClick={() => setPaymentMode('monthly_package')}
              className={`min-h-[44px] px-2.5 py-2 rounded-lg text-xs font-bold transition-colors ${
                paymentMode === 'monthly_package'
                  ? 'bg-white text-[#231F1C] shadow-2xs'
                  : 'text-[#615A52]'
              }`}
            >
              Trọn gói {packageSessions} buổi
            </button>
          </div>

          {/* QR Code & Beneficiary Card */}
          <div className="bg-white rounded-2xl border border-[#E7DFD3] p-4 space-y-3.5">
            <div className="flex flex-col items-center text-center space-y-2">
              <VietQrSvg seed={`${paymentCode}-${totalAmount}`} />
              <div>
                <p className="text-[11px] font-semibold text-[#615A52]">
                  Tổng số tiền cần chuyển khoản
                </p>
                <p className="text-2xl font-extrabold text-[#E26B3B] tabular-nums leading-tight mt-0.5">
                  {totalAmount.toLocaleString('vi-VN')}đ
                </p>
              </div>
            </div>

            <div className="divide-y divide-[#F0EAE0] text-xs border-t border-[#F0EAE0] pt-1">
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#615A52]">Ngân hàng</span>
                <span className="font-bold text-[#231F1C] text-right">
                  {BANK_RECEIVING_ACCOUNT.bankName}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#615A52]">Chủ tài khoản</span>
                <span className="font-bold text-[#231F1C] text-right">
                  {BANK_RECEIVING_ACCOUNT.accountHolder}
                </span>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#615A52]">Số tài khoản</span>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-[#231F1C] tabular-nums">
                    {BANK_RECEIVING_ACCOUNT.accountNumber}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(
                        BANK_RECEIVING_ACCOUNT.accountNumberRaw,
                        'stk',
                        'Đã sao chép số tài khoản'
                      )
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#F3EFE8] hover:bg-[#E7DFD3] text-[#231F1C] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {copiedField === 'stk' ? (
                      <Check className="w-3.5 h-3.5 text-[#2E7D32]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === 'stk' ? 'Đã chép' : 'Sao chép'}</span>
                  </button>
                </div>
              </div>
              <div className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#615A52]">Nội dung CK</span>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-[#2E7D32] tabular-nums">
                    {paymentCode}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      copyText(paymentCode, 'code', 'Đã sao chép nội dung chuyển khoản')
                    }
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#EBF5EC] hover:bg-[#DCECDC] text-[#2E7D32] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    {copiedField === 'code' ? (
                      <Check className="w-3.5 h-3.5" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedField === 'code' ? 'Đã chép' : 'Sao chép'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Transparent Breakdown */}
          <div className="bg-white rounded-2xl border border-[#E7DFD3] p-4 space-y-2 text-xs">
            <p className="font-extrabold text-[#231F1C]">
              Chi tiết thanh toán · {packageName}
            </p>
            <p className="text-[11px] text-[#615A52]">
              Hoạt động: {activities.join(' · ')}
            </p>
            <div className="pt-2 border-t border-[#F0EAE0] space-y-1.5 tabular-nums">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#615A52]">
                  Dịch vụ đồng hành ({sessionsCount} buổi × {safeDuration} giờ ·{' '}
                  {(PRICING_CONFIG.hourlyRate / 1000).toLocaleString('vi-VN')}k/h)
                </span>
                <span className="font-bold text-[#231F1C] shrink-0">
                  {serviceAmount.toLocaleString('vi-VN')}đ
                </span>
              </div>
              <div className="flex items-center justify-between text-[#2E7D32]">
                <span className="font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Bảo hiểm mini an toàn ({sessionsCount} buổi × 2.000đ)</span>
                </span>
                <span className="font-bold">
                  +{insuranceAmount.toLocaleString('vi-VN')}đ
                </span>
              </div>
              <div className="pt-1.5 border-t border-[#F0EAE0] flex items-center justify-between text-sm">
                <span className="font-extrabold text-[#231F1C]">Tổng thanh toán</span>
                <span className="font-extrabold text-[#E26B3B]">
                  {totalAmount.toLocaleString('vi-VN')}đ
                </span>
              </div>
              <p className="text-[10.5px] text-[#7A6F63] pt-0.5">
                Phân bổ theo {companionTier.name}: {companionTier.ctvSharePct}% CTV (
                {pricing.companionPayout.toLocaleString('vi-VN')}đ ·{' '}
                {(companionTier.ctvHourlyRate / 1000).toLocaleString('vi-VN')}k/h) ·{' '}
                {companionTier.platformCommissionPct}% nền tảng (
                {pricing.platformCommission.toLocaleString('vi-VN')}đ)
              </p>
            </div>
            <p className="text-[11px] text-[#615A52] pt-1">
              Ông Sơn sẽ thấy xác nhận đã thanh toán trực tuyến và không cần trả thêm tiền mặt cho CTV.
            </p>
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="p-4 bg-white border-t border-[#EAE2D6] shrink-0">
          <button
            type="button"
            onClick={() =>
              onConfirmTransfer({
                paymentMode,
                sessionsCount,
                paymentCode,
              })
            }
            className="w-full min-h-[48px] rounded-xl bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.98] transition-all text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Tôi đã chuyển khoản — Xác nhận đặt lịch</span>
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};

interface PaymentReceiptSheetProps {
  payment: PaymentTransaction;
  onClose: () => void;
}

export const PaymentReceiptSheet: React.FC<PaymentReceiptSheetProps> = ({
  payment,
  onClose,
}) => {
  const isVerified = payment.status === 'verified';
  const isFreeQuota =
    payment.method === 'free_weekly_quota' || payment.paymentMode === 'free_weekly_quota';
  const receiptDuration =
    payment.durationHours ??
    (payment.sessionsCount > 0 && payment.serviceAmount > 0
      ? normalizeSessionDuration(
          Math.round(
            payment.serviceAmount / (payment.sessionsCount * PRICING_CONFIG.hourlyRate)
          )
        )
      : PRICING_CONFIG.sessionHours);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, ease: EASE_SMOOTH }}
      className="absolute inset-0 z-50 bg-[#231F1C]/50 backdrop-blur-xs flex items-end"
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="Biên lai điện tử An Niên"
        initial={{ y: '100%', opacity: 0.92 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: '100%', opacity: 0.9 }}
        transition={SPRING_SHEET}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-h-[86%] bg-[#FAF9F6] rounded-t-[28px] border-t border-[#E6DDD0] shadow-2xl flex flex-col overflow-hidden"
      >
        <div className="pt-2.5 pb-1 bg-white flex justify-center shrink-0">
          <div className="w-10 h-1.5 rounded-full bg-[#DDD5C9]" aria-hidden="true" />
        </div>

        <div className="px-4 pb-3 pt-1 bg-white border-b border-[#EAE2D6] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <ReceiptText className="w-5 h-5 text-[#2E7D32] shrink-0" />
            <h2 className="text-sm font-extrabold text-[#231F1C] truncate">
              Biên lai điện tử · {payment.paymentCode}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] rounded-xl bg-[#F3EFE8] text-[#231F1C] flex items-center justify-center shrink-0"
            aria-label="Đóng biên lai"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto no-scrollbar p-4 space-y-4">
          <div className="bg-white rounded-2xl border border-[#E7DFD3] p-4 space-y-3">
            <div className="text-center space-y-1 pb-3 border-b border-dashed border-[#DFD5C7]">
              <p
                className={`text-xs font-extrabold inline-flex items-center gap-1.5 ${
                  isVerified ? 'text-[#2E7D32]' : 'text-[#B08347]'
                }`}
              >
                {isVerified ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Clock className="w-4 h-4" />
                )}
                <span>
                  {isFreeQuota
                    ? `Suất ưu đãi ${receiptDuration} giờ miễn phí tuần này · Đã xác nhận`
                    : isVerified
                      ? 'Admin đã đối soát & xác nhận thanh toán'
                      : 'Đã ghi nhận chuyển khoản · Chờ Admin đối soát'}
                </span>
              </p>
              <p className="text-2xl font-extrabold text-[#231F1C] tabular-nums">
                {isFreeQuota ? '0đ' : `${payment.totalAmount.toLocaleString('vi-VN')}đ`}
              </p>
              <p className="text-[11px] text-[#615A52]">
                {isFreeQuota
                  ? `Ưu đãi tạo thói quen hàng tuần · An Niên tài trợ bảo hiểm 2.000đ · ${payment.createdAt}`
                  : `Chuyển khoản VietQR · ${payment.createdAt}${payment.verifiedAt ? ` · Đối soát ${payment.verifiedAt}` : ''}`}
              </p>
            </div>

            <div className="divide-y divide-[#F2ECE3] text-xs">
              <div className="py-2 flex justify-between gap-2">
                <span className="text-[#615A52]">Người cao tuổi</span>
                <span className="font-bold text-[#231F1C]">{payment.elderName}</span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-[#615A52]">Bạn đồng hành</span>
                <span className="font-bold text-[#231F1C]">{payment.companionName}</span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-[#615A52]">Gói & thời lượng</span>
                <span className="font-bold text-[#231F1C] tabular-nums text-right">
                  {payment.packageName} ({payment.sessionsCount} buổi × {receiptDuration}h)
                </span>
              </div>
              <div className="py-2 flex justify-between gap-2 tabular-nums">
                <span className="text-[#615A52]">
                  {isFreeQuota
                    ? `Phí dịch vụ (${receiptDuration} giờ miễn phí)`
                    : `Phí dịch vụ (${receiptDuration}h/buổi · 120k/h)`}
                </span>
                <span className="font-bold text-[#231F1C]">
                  {isFreeQuota ? '0đ' : `${payment.serviceAmount.toLocaleString('vi-VN')}đ`}
                </span>
              </div>
              <div className="py-2 flex justify-between gap-2 tabular-nums">
                <span className="text-[#2E7D32] font-semibold">
                  {isFreeQuota
                    ? 'Bảo hiểm mini an toàn (An Niên tài trợ)'
                    : 'Bảo hiểm mini an toàn'}
                </span>
                <span className="font-bold text-[#2E7D32]">
                  {isFreeQuota
                    ? '0đ (Tài trợ 2.000đ)'
                    : `+${payment.insuranceAmount.toLocaleString('vi-VN')}đ`}
                </span>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <span className="text-[#615A52]">Mã bảo hiểm chuyến</span>
                <span className="font-extrabold text-[#2E7D32] tabular-nums">
                  BH-{payment.paymentCode}
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4 bg-white border-t border-[#EAE2D6] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[48px] rounded-xl bg-[#231F1C] hover:bg-[#3A332E] text-white text-sm font-bold"
          >
            Đóng biên lai
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
};
