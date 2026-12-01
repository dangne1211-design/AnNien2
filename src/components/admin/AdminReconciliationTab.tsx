import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  Building2,
  CheckCircle2,
  Clock,
  QrCode,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { formatVndFull } from '../../lib/financialModel';
import { AnimatedTabPanel, SPRING_SNAPPY } from '../shared/AnNienMotion';

const RECON_FILTER_ORDER: readonly ('all' | 'pending')[] = ['all', 'pending'];

export const AdminReconciliationTab: React.FC = () => {
  const {
    payments,
    payouts,
    volunteerWallet,
    verifyPayment,
    processPayoutRequest,
  } = useAnNhien();

  const [payFilter, setPayFilter] = useState<'pending' | 'all'>('all');
  const [payoutFilter, setPayoutFilter] = useState<'pending' | 'all'>('all');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const summary = useMemo(() => {
    const verifiedPayments = payments.filter((p) => p.status === 'verified');
    const pendingPaymentsCount = payments.filter(
      (p) => p.status === 'pending_verification'
    ).length;
    const totalCollected = verifiedPayments.reduce((s, p) => s + p.totalAmount, 0);
    const totalPlatformFee = verifiedPayments.reduce(
      (s, p) => s + p.platformCommission,
      0
    );
    const totalInsuranceFund = verifiedPayments.reduce(
      (s, p) => s + p.insuranceAmount,
      0
    );
    const pendingPayoutsCount = payouts.filter((p) => p.status === 'pending').length;
    const pendingPayoutAmount = payouts
      .filter((p) => p.status === 'pending')
      .reduce((s, p) => s + p.amount, 0);

    return {
      pendingPaymentsCount,
      totalCollected,
      totalPlatformFee,
      totalInsuranceFund,
      pendingPayoutsCount,
      pendingPayoutAmount,
    };
  }, [payments, payouts]);

  const visiblePayments = useMemo(() => {
    if (payFilter === 'pending') {
      return payments.filter((p) => p.status === 'pending_verification');
    }
    return payments;
  }, [payments, payFilter]);

  const visiblePayouts = useMemo(() => {
    if (payoutFilter === 'pending') {
      return payouts.filter((p) => p.status === 'pending');
    }
    return payouts;
  }, [payouts, payoutFilter]);

  return (
    <div className="space-y-4">
      {/* 1. Live Cashflow Settlement Summary */}
      <section className="rounded-[24px] bg-gradient-to-br from-[#26211E] via-[#2F2823] to-[#3B3028] text-[#FAF9F6] p-4 space-y-3 border border-[#B08347]/35">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold text-[#D8C5A8]">
              Tổng thu VietQR đã đối soát
            </p>
            <p className="text-[26px] font-extrabold text-[#9FE2A4] tabular-nums leading-tight mt-0.5">
              {formatVndFull(summary.totalCollected)}
            </p>
          </div>
          <span className="text-xs font-bold text-[#F5C689] tabular-nums shrink-0">
            {summary.pendingPaymentsCount} QR chờ · {summary.pendingPayoutsCount} rút chờ
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-white/10 text-[11px] tabular-nums">
          <div>
            <p className="text-[#C8BDAF]">Hoa hồng 5 hạng</p>
            <p className="font-extrabold text-white text-sm mt-0.5">
              {formatVndFull(summary.totalPlatformFee)}
            </p>
          </div>
          <div className="border-l border-white/10 pl-2">
            <p className="text-[#C8BDAF]">Quỹ BH mini</p>
            <p className="font-extrabold text-[#9FE2A4] text-sm mt-0.5">
              {formatVndFull(summary.totalInsuranceFund)}
            </p>
          </div>
          <div className="border-l border-white/10 pl-2">
            <p className="text-[#C8BDAF]">Số dư ví CTV</p>
            <p className="font-extrabold text-[#F5C689] text-sm mt-0.5">
              {formatVndFull(volunteerWallet.availableBalance)}
            </p>
          </div>
        </div>
      </section>

      {/* 2. VietQR Family Payments Verification Queue */}
      <section className="card-elevated rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#E26B3B] shrink-0" />
              <span className="truncate">Đối soát VietQR từ Gia đình</span>
            </h2>
            <p className="text-[11px] text-[#6B6257]">
              Xác nhận tiền vào để cấp dấu đối soát trên biên lai Gia đình
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-[#F3EFE8] p-1 rounded-xl">
          {(
            [
              { id: 'all', label: `Tất cả (${payments.length})`, activeClass: 'text-[#231F1C]' },
              {
                id: 'pending',
                label: `Chờ đối soát (${summary.pendingPaymentsCount})`,
                activeClass: 'text-[#E26B3B]',
              },
            ] as const
          ).map((opt) => {
            const isSelected = payFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPayFilter(opt.id)}
                className={`relative min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                  isSelected ? opt.activeClass : 'text-[#615A52]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="admin-pay-filter-bg"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-white shadow-2xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatedTabPanel tabKey={payFilter} tabOrder={RECON_FILTER_ORDER} className="">
        {visiblePayments.length === 0 ? (
          <p className="text-xs text-[#615A52] text-center py-3">
            Không có giao dịch QR nào cần đối soát.
          </p>
        ) : (
          <div className="divide-y divide-[#F0EAE0]">
            {visiblePayments.map((pay) => {
              const isVerified = pay.status === 'verified';
              const isFreeQuota =
                pay.method === 'free_weekly_quota' ||
                pay.paymentMode === 'free_weekly_quota';
              return (
                <article key={pay.id} className="py-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#231F1C] tabular-nums">
                        {pay.paymentCode} · {pay.elderName}
                      </p>
                      <p className="text-[11px] text-[#615A52] mt-0.5 tabular-nums">
                        {pay.packageName} ({pay.sessionsCount} buổi
                        {pay.durationHours ? ` × ${pay.durationHours}h` : ''}) · CTV{' '}
                        {pay.companionName}
                      </p>
                      <p className="text-[11px] text-[#7D756B]">
                        {isFreeQuota
                          ? `Kích hoạt lúc ${pay.createdAt} · Suất ${pay.durationHours ?? 2}h miễn phí tuần`
                          : `Chuyển lúc ${pay.createdAt}${pay.verifiedAt ? ` · Duyệt ${pay.verifiedAt}` : ''}`}
                      </p>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p
                        className={`text-sm font-extrabold ${
                          isFreeQuota ? 'text-[#2E7D32]' : 'text-[#231F1C]'
                        }`}
                      >
                        {isFreeQuota ? '0đ' : formatVndFull(pay.totalAmount)}
                      </p>
                      <p
                        className={`text-[11px] font-bold flex items-center justify-end gap-1 ${
                          isVerified ? 'text-[#2E7D32]' : 'text-[#B08347]'
                        }`}
                      >
                        {isVerified ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>
                          {isFreeQuota
                            ? 'Ưu đãi 2h miễn phí'
                            : isVerified
                              ? 'Đã đối soát'
                              : 'Chờ đối soát'}
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] p-2 text-[10px] tabular-nums">
                    {(() => {
                      const commPct =
                        !isFreeQuota && pay.serviceAmount > 0
                          ? Math.round((pay.platformCommission / pay.serviceAmount) * 100)
                          : 0;
                      const ctvPct = !isFreeQuota && commPct > 0 ? 100 - commPct : 0;
                      return (
                        <>
                          <div>
                            <span className="text-[#7A6F63] block">
                              {isFreeQuota ? 'Hoa hồng' : `Nền tảng (${commPct}%)`}
                            </span>
                            <span className="font-extrabold text-[#E26B3B]">
                              {isFreeQuota
                                ? '0đ'
                                : `+${formatVndFull(pay.platformCommission)}`}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#7A6F63] block">
                              {isFreeQuota ? 'Thù lao CTV' : `CTV (${ctvPct}%)`}
                            </span>
                            <span className="font-extrabold text-[#231F1C]">
                              {isFreeQuota
                                ? '0đ (CTXH)'
                                : formatVndFull(pay.companionPayout)}
                            </span>
                          </div>
                        </>
                      );
                    })()}
                    <div>
                      <span className="text-[#7A6F63] block">
                        {isFreeQuota ? 'BH tài trợ' : 'BH mini an toàn'}
                      </span>
                      <span className="font-extrabold text-[#2E7D32] flex items-center gap-0.5">
                        <ShieldCheck className="w-3 h-3 shrink-0" />
                        {formatVndFull(pay.insuranceAmount)}
                      </span>
                    </div>
                  </div>

                  {!isVerified && (
                    <button
                      type="button"
                      onClick={() => verifyPayment(pay.id)}
                      className="w-full min-h-[44px] rounded-xl bg-[#2E7D32] hover:bg-[#256628] active:scale-[0.99] transition-all text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Xác nhận đã nhận tiền VietQR</span>
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
        </AnimatedTabPanel>
      </section>

      {/* 3. CTV Withdrawal Approval Queue */}
      <section className="card-elevated rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-1.5">
              <Wallet className="w-4 h-4 text-[#B08347] shrink-0" />
              <span className="truncate">Duyệt chi yêu cầu rút tiền CTV</span>
            </h2>
            <p className="text-[11px] text-[#6B6257]">
              Giải ngân thù lao CTV theo 5 hạng mức (48k–84k/giờ · 40%–70%) về tài khoản sinh viên hoặc hoàn ví khi cần
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-[#F3EFE8] p-1 rounded-xl">
          {(
            [
              { id: 'all', label: `Tất cả (${payouts.length})`, activeClass: 'text-[#231F1C]' },
              {
                id: 'pending',
                label: `Chờ duyệt (${summary.pendingPayoutsCount})`,
                activeClass: 'text-[#E26B3B]',
              },
            ] as const
          ).map((opt) => {
            const isSelected = payoutFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPayoutFilter(opt.id)}
                className={`relative min-h-[38px] rounded-lg text-xs font-bold transition-colors ${
                  isSelected ? opt.activeClass : 'text-[#615A52]'
                }`}
              >
                {isSelected && (
                  <motion.span
                    layoutId="admin-payout-filter-bg"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-lg bg-white shadow-2xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>

        <AnimatedTabPanel tabKey={payoutFilter} tabOrder={RECON_FILTER_ORDER} className="">
        {visiblePayouts.length === 0 ? (
          <p className="text-xs text-[#615A52] text-center py-3">
            Không có lệnh rút tiền nào đang chờ duyệt.
          </p>
        ) : (
          <div className="divide-y divide-[#F0EAE0]">
            {visiblePayouts.map((po) => {
              const isPending = po.status === 'pending';
              const isPaid = po.status === 'paid';

              return (
                <article key={po.id} className="py-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex items-center justify-center shrink-0 mt-0.5">
                        <Building2 className="w-4 h-4 text-[#231F1C]" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#231F1C] truncate">
                          {po.companionName}
                        </p>
                        <p className="text-[11px] font-semibold text-[#5A5248] tabular-nums">
                          {po.bankName} · {po.accountNumber}
                        </p>
                        <p className="text-[11px] text-[#7D756B]">
                          {po.accountHolder} · {po.createdAt}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-sm font-extrabold text-[#231F1C]">
                        {formatVndFull(po.amount)}
                      </p>
                      <p
                        className={`text-[11px] font-bold flex items-center justify-end gap-1 ${
                          isPaid
                            ? 'text-[#2E7D32]'
                            : isPending
                              ? 'text-[#B08347]'
                              : 'text-[#D32F2F]'
                        }`}
                      >
                        {isPaid ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : isPending ? (
                          <Clock className="w-3 h-3" />
                        ) : (
                          <XCircle className="w-3 h-3" />
                        )}
                        <span>
                          {isPaid
                            ? 'Đã chi trả'
                            : isPending
                              ? 'Chờ duyệt chi'
                              : 'Đã hoàn ví'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {po.referenceCode && (
                    <p className="text-[11px] font-semibold text-[#2E7D32] tabular-nums">
                      Mã lệnh chi: {po.referenceCode}
                      {po.processedAt ? ` · ${po.processedAt}` : ''}
                    </p>
                  )}

                  {po.note && (
                    <p className="text-[11px] text-[#D32F2F]">{po.note}</p>
                  )}

                  {isPending && (
                    <div className="space-y-2">
                      {rejectingId === po.id ? (
                        <div className="rounded-xl bg-[#FDF4F4] border border-[#D32F2F]/25 p-3 space-y-2">
                          <input
                            type="text"
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="Nhập lý do hoàn ví (VD: Sai tên chủ TK)..."
                            className="w-full min-h-[40px] rounded-lg border border-[#E5C5C5] bg-white px-2.5 text-xs text-[#231F1C]"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setRejectingId(null);
                                setRejectReason('');
                              }}
                              className="min-h-[40px] rounded-lg bg-white border border-[#DDD6CC] text-xs font-bold text-[#615A52]"
                            >
                              Hủy
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                processPayoutRequest({
                                  payoutId: po.id,
                                  decision: 'rejected',
                                  note: rejectReason,
                                });
                                setRejectingId(null);
                                setRejectReason('');
                              }}
                              className="min-h-[40px] rounded-lg bg-[#D32F2F] text-white text-xs font-extrabold"
                            >
                              Xác nhận hoàn ví
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              processPayoutRequest({
                                payoutId: po.id,
                                decision: 'paid',
                              })
                            }
                            className="min-h-[44px] rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Duyệt & Chi trả</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectingId(po.id);
                              setRejectReason('');
                            }}
                            className="min-h-[44px] rounded-xl bg-white border border-[#D32F2F]/35 text-[#D32F2F] hover:bg-[#FDF2F2] text-xs font-bold flex items-center justify-center gap-1.5"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>Từ chối & Hoàn ví</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
        </AnimatedTabPanel>
      </section>
    </div>
  );
};
