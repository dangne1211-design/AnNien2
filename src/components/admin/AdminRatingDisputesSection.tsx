import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  Scale,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';

export const AdminRatingDisputesSection: React.FC = () => {
  const {
    ratingDisputes,
    triggerDisputeTwoWayRecheck,
    resolveRatingDisputeByAdmin,
  } = useAnNhien();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [adjustRatings, setAdjustRatings] = useState<Record<string, number>>({});

  const openDisputes = useMemo(
    () =>
      ratingDisputes.filter(
        (d) => d.status === 'submitted' || d.status === 'rechecking'
      ),
    [ratingDisputes]
  );

  const resolvedDisputes = useMemo(
    () =>
      ratingDisputes.filter(
        (d) =>
          d.status === 'restored' ||
          d.status === 'adjusted' ||
          d.status === 'upheld'
      ),
    [ratingDisputes]
  );

  const handleTriggerRecheck = async (disputeId: string) => {
    setBusyId(disputeId);
    try {
      await triggerDisputeTwoWayRecheck(disputeId, adminNotes[disputeId]);
    } finally {
      setBusyId(null);
    }
  };

  const handleResolve = async (
    disputeId: string,
    decision: 'restored' | 'adjusted' | 'upheld',
    defaultStars?: number
  ) => {
    setBusyId(disputeId);
    try {
      await resolveRatingDisputeByAdmin({
        disputeId,
        decision,
        finalRating: adjustRatings[disputeId] ?? defaultStars ?? 5,
        adminNote: adminNotes[disputeId],
      });
    } finally {
      setBusyId(null);
    }
  };

  const recheckLabel = (
    status: 'not_requested' | 'pending' | 'adjusted_mistake' | 'confirmed_original' | 'confirmed'
  ) => {
    if (status === 'pending') return 'Đang chờ phản hồi';
    if (status === 'adjusted_mistake') return 'Đồng ý điều chỉnh sao';
    if (status === 'confirmed_original') return 'Giữ nguyên ý kiến';
    if (status === 'confirmed') return 'Đã xác nhận trung thực';
    return 'Chưa gửi kiểm tra lại';
  };

  return (
    <section className="card-elevated rounded-2xl p-4 space-y-3.5 border border-[#E6DDD0]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#FFF3EB] text-[#E26B3B] flex items-center justify-center shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-extrabold text-[#231F1C]">
              Rà soát Đánh giá CTV Công bằng
            </h2>
            <p className="text-[11px] text-[#6B6257] mt-0.5">
              Đối chiếu GPS/báo cáo ca · Xác minh lại 2 chiều Gia đình & CTV · Khôi phục uy tín
            </p>
          </div>
        </div>
        <span
          className={`text-xs font-extrabold tabular-nums shrink-0 ${
            openDisputes.length > 0 ? 'text-[#C84B1B]' : 'text-[#2E7D32]'
          }`}
        >
          {openDisputes.length > 0 ? `${openDisputes.length} cần xử lý` : 'Ổn định'}
        </span>
      </div>

      {openDisputes.length === 0 ? (
        <div className="rounded-xl bg-[#F4FAF4] border border-[#DCECDC] px-3 py-2.5 text-xs text-[#2E7D32] font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>
            Chưa có khiếu nại đánh giá CTV nào đang chờ. Khi CTV gửi yêu cầu xem xét lại từ thẻ đánh giá, hồ sơ kèm bằng chứng GPS sẽ hiện ngay tại đây.
          </span>
        </div>
      ) : (
        <div className="space-y-3">
          {openDisputes.map((d) => {
            const isBusy = busyId === d.id;
            const targetStars = adjustRatings[d.id] ?? d.familyProposedRating ?? 5;
            const bothRechecked =
              (d.familyRecheckStatus === 'adjusted_mistake' ||
                d.familyRecheckStatus === 'confirmed_original') &&
              d.ctvRecheckStatus === 'confirmed';

            return (
              <div
                key={d.id}
                className="rounded-2xl bg-[#FFFDF9] border border-[#E6D5BD] p-3.5 space-y-3"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#231F1C]">
                      CTV {d.companionName} · Ca {d.elderName}
                    </p>
                    <p className="text-[11px] text-[#7D756B] mt-0.5 tabular-nums">
                      Gửi lúc {d.createdAtLabel} · Đánh giá ban đầu {d.originalRating}.0★
                    </p>
                  </div>
                  <span className="text-[11px] font-extrabold text-[#9A6700] whitespace-nowrap shrink-0">
                    {d.status === 'rechecking'
                      ? 'Đang xác minh 2 chiều'
                      : 'Chờ đối chiếu'}
                  </span>
                </div>

                {/* Side-by-side comparison */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  {/* Family side */}
                  <div className="rounded-xl bg-[#FAF6F0] border border-[#EAE0D2] p-2.5 space-y-1.5">
                    <p className="text-[11px] font-extrabold text-[#8A5A2B]">
                      Phản hồi từ Gia đình ({d.originalRating}★)
                    </p>
                    <p className="font-semibold text-[#231F1C]">
                      Lý do: {d.familyReason}
                    </p>
                    {d.familyComment && (
                      <p className="text-[11px] text-[#5A5248] leading-relaxed">
                        “{d.familyComment}”
                      </p>
                    )}
                    <p className="text-[11px] text-[#6B6257] pt-1 border-t border-[#E6DDD0]">
                      Xác minh lại Gia đình:{' '}
                      <strong className="text-[#231F1C]">
                        {recheckLabel(d.familyRecheckStatus)}
                      </strong>
                      {d.familyRecheckStatus === 'adjusted_mistake' &&
                        d.familyProposedRating && (
                          <span className="text-[#2E7D32] font-extrabold">
                            {' '}
                            ({d.familyProposedRating}★)
                          </span>
                        )}
                    </p>
                    {d.familyRecheckNote && (
                      <p className="text-[11px] text-[#2E7D32] leading-snug">
                        ↳ “{d.familyRecheckNote}”
                      </p>
                    )}
                  </div>

                  {/* CTV & Evidence side */}
                  <div className="rounded-xl bg-[#F4FAF4] border border-[#D8EBD9] p-2.5 space-y-1.5">
                    <p className="text-[11px] font-extrabold text-[#2E7D32]">
                      Bằng chứng ca khách quan & Giải trình CTV
                    </p>
                    <div className="space-y-0.5 text-[11px] text-[#231F1C] tabular-nums">
                      <p className="flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-[#2E7D32] shrink-0" />
                        <span>
                          GPS hợp lệ · Cách nhà {d.evidence.checkinDistanceM ?? 14}m
                        </span>
                      </p>
                      <p className="flex items-center gap-1">
                        <Clock className="w-3 h-3 text-[#2E7D32] shrink-0" />
                        <span>
                          Check-in {d.evidence.checkedInAt || '15:00'} · Đủ {d.evidence.durationHours}h
                        </span>
                      </p>
                    </div>
                    <p className="text-[11px] text-[#3E4C40] leading-relaxed">
                      Giải trình: “{d.ctvExplanation}”
                    </p>
                    {d.evidence.additionalEvidenceTypes &&
                      d.evidence.additionalEvidenceTypes.length > 0 && (
                        <p className="text-[11px] text-[#231F1C]">
                          Bằng chứng bổ sung:{' '}
                          <strong>{d.evidence.additionalEvidenceTypes.join(' · ')}</strong>
                        </p>
                      )}
                    {d.evidence.additionalEvidenceNote && (
                      <p className="text-[11px] text-[#3E4C40]">
                        Chi tiết dẫn chứng: {d.evidence.additionalEvidenceNote}
                      </p>
                    )}
                    {d.evidence.evidencePhotoUrl && (
                      <div className="pt-1">
                        <img
                          src={d.evidence.evidencePhotoUrl}
                          alt={
                            d.evidence.evidencePhotoCaption ||
                            'Ảnh bằng chứng CTV đính kèm'
                          }
                          referrerPolicy="no-referrer"
                          className="w-full max-h-36 rounded-lg object-cover border border-[#CBE4CD]"
                        />
                        {d.evidence.evidencePhotoCaption && (
                          <p className="text-[10px] text-[#526554] mt-1 truncate">
                            Ảnh đính kèm: {d.evidence.evidencePhotoCaption}
                          </p>
                        )}
                      </div>
                    )}
                    <p className="text-[11px] text-[#526554] pt-1 border-t border-[#D8EBD9]">
                      Xác nhận lại CTV:{' '}
                      <strong className="text-[#231F1C]">
                        {recheckLabel(d.ctvRecheckStatus)}
                      </strong>
                    </p>
                    {d.ctvRecheckNote && (
                      <p className="text-[11px] text-[#2E7D32] leading-snug">
                        ↳ “{d.ctvRecheckNote}”
                      </p>
                    )}
                  </div>
                </div>

                {/* Admin note input */}
                <div>
                  <label className="block text-[11px] font-bold text-[#615A52] mb-1">
                    Ghi chú kiểm tra / góp ý riêng của Admin (tùy chọn)
                  </label>
                  <input
                    type="text"
                    value={adminNotes[d.id] || ''}
                    onChange={(e) =>
                      setAdminNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                    }
                    placeholder="Ví dụ: Đã kiểm tra GPS đúng giờ & trời mưa lớn, mời hai bên xác nhận lại..."
                    className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#DFD6C9] text-xs text-[#231F1C] focus:outline-none focus:border-[#E26B3B]"
                  />
                </div>

                {/* Step 1: Two-way recheck trigger */}
                {d.status === 'submitted' && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleTriggerRecheck(d.id)}
                    className="w-full min-h-[44px] px-3 rounded-xl bg-[#FFF3EB] hover:bg-[#FFE5D4] border border-[#F3C8AE] text-[#C84B1B] text-xs font-extrabold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <RefreshCw className="w-4 h-4 shrink-0" />
                    <span>Gửi kiểm tra xác minh lại 1 lần nữa với Gia đình & CTV</span>
                  </button>
                )}

                {d.status === 'rechecking' && (
                  <div className="rounded-xl bg-[#FFF8EB] border border-[#EFD6A7] px-3 py-2 text-[11px] text-[#8A5A00]">
                    {bothRechecked
                      ? 'Cả Gia đình và CTV đã hoàn tất xác minh lại. Admin có thể chốt kết quả công bằng ngay bên dưới.'
                      : 'Đã gửi thẻ xác minh lại tới vai trò Gia đình & CTV. Bạn có thể chuyển vai trò để kiểm thử phản hồi hoặc chốt ngay khi đủ căn cứ.'}
                  </div>
                )}

                {/* Adjust star picker if Admin wants to apply negotiated rating */}
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#EFE7DC]">
                  <span className="text-[11px] font-bold text-[#615A52]">
                    Điểm sao sau xác minh (nếu điều chỉnh):
                  </span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() =>
                          setAdjustRatings((prev) => ({ ...prev, [d.id]: star }))
                        }
                        aria-label={`Chọn ${star} sao`}
                        className="min-w-[32px] min-h-[32px] rounded-lg flex items-center justify-center hover:bg-[#F5EFE6]"
                      >
                        <Star
                          className={`w-4 h-4 ${
                            star <= targetStars
                              ? 'fill-[#FF8A5B] text-[#FF8A5B]'
                              : 'text-[#D6CEC2]'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                {/* Final Admin decisions */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleResolve(d.id, 'restored', 5)}
                    className="min-h-[44px] px-2.5 rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                    <span>Gỡ đánh giá sai</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleResolve(d.id, 'adjusted', targetStars)}
                    className="min-h-[44px] px-2.5 rounded-xl bg-[#231F1C] hover:bg-[#3A332D] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <span>Cập nhật {targetStars}★</span>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleResolve(d.id, 'upheld', d.originalRating)}
                    className="min-h-[44px] px-2.5 rounded-xl bg-[#F3EFE8] hover:bg-[#E7DFD3] text-[#5A5248] text-[11px] font-extrabold whitespace-nowrap transition-colors"
                  >
                    Giữ & góp ý riêng
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Resolved history */}
      {resolvedDisputes.length > 0 && (
        <div className="pt-2 border-t border-[#F0EAE0] space-y-2">
          <p className="text-[11px] font-bold text-[#7D756B]">
            Lịch sử rà soát công bằng gần đây ({resolvedDisputes.length})
          </p>
          <div className="divide-y divide-[#F0EAE0]">
            {resolvedDisputes.slice(0, 4).map((d) => (
              <div key={d.id} className="py-2 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#231F1C] truncate">
                    CTV {d.companionName} · {d.elderName}
                  </span>
                  <span
                    className={`text-[11px] font-extrabold shrink-0 ${
                      d.status === 'restored'
                        ? 'text-[#2E7D32]'
                        : d.status === 'adjusted'
                          ? 'text-[#E26B3B]'
                          : 'text-[#615A52]'
                    }`}
                  >
                    {d.status === 'restored'
                      ? 'Đã gỡ & khôi phục uy tín'
                      : d.status === 'adjusted'
                        ? `Đã cập nhật ${d.finalRating ?? 5}.0★`
                        : 'Giữ nguyên kèm góp ý'}
                  </span>
                </div>
                {d.adminNote && (
                  <p className="text-[11px] text-[#6B6257] leading-snug">
                    {d.adminNote}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
};
