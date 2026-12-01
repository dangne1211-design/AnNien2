import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { PeerVerificationStatus } from '../../types/annhien';

export const AdminPeerSafetySection: React.FC = () => {
  const {
    peerDirectory,
    safetyReports,
    resolveSafetyReportByAdmin,
    updatePeerVerificationByAdmin,
  } = useAnNhien();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | 'open'>('open');

  const openReportsCount = useMemo(
    () => safetyReports.filter((r) => r.status === 'open').length,
    [safetyReports]
  );

  const visibleReports = useMemo(
    () =>
      filterStatus === 'open'
        ? safetyReports.filter((r) => r.status === 'open')
        : safetyReports,
    [safetyReports, filterStatus]
  );

  const verifiedCount = useMemo(
    () => peerDirectory.filter((d) => d.verificationStatus === 'verified').length,
    [peerDirectory]
  );
  const blockedCount = useMemo(
    () => peerDirectory.filter((d) => d.verificationStatus === 'blocked').length,
    [peerDirectory]
  );

  const handleResolveReport = async (
    reportId: string,
    decision: 'blocked' | 'dismissed'
  ) => {
    setBusyId(reportId);
    try {
      await resolveSafetyReportByAdmin(reportId, decision);
    } finally {
      setBusyId(null);
    }
  };

  const handleVerificationChange = async (
    peerId: string,
    status: PeerVerificationStatus
  ) => {
    setBusyId(peerId);
    try {
      await updatePeerVerificationByAdmin(peerId, status);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="card-elevated rounded-2xl p-4 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-sm font-extrabold text-[#231F1C] flex items-center gap-1.5">
            <ShieldAlert className="w-4 h-4 text-[#C84B1B] shrink-0" />
            <span>Xác minh Đồng niên & Xử lý Báo cáo</span>
          </h2>
          <p className="text-[11px] text-[#6B6257] mt-0.5 tabular-nums">
            {openReportsCount} báo cáo chờ xử lý · {verifiedCount} đã xác minh · {blockedCount} đã chặn
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#F3EFE8] p-0.5 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setFilterStatus('open')}
            className={`px-2 py-1 rounded-md text-[11px] font-extrabold whitespace-nowrap ${
              filterStatus === 'open'
                ? 'bg-white text-[#231F1C] shadow-2xs'
                : 'text-[#615A52]'
            }`}
          >
            Chờ ({openReportsCount})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            className={`px-2 py-1 rounded-md text-[11px] font-extrabold whitespace-nowrap ${
              filterStatus === 'all'
                ? 'bg-white text-[#231F1C] shadow-2xs'
                : 'text-[#615A52]'
            }`}
          >
            Tất cả
          </button>
        </div>
      </div>

      {/* 1. Anomaly Reports Queue */}
      <div className="space-y-2.5">
        <p className="text-xs font-extrabold text-[#615A52]">
          Hàng đợi báo cáo bất thường / lừa đảo
        </p>

        {visibleReports.length === 0 ? (
          <div className="rounded-xl bg-[#EEF7EF] border border-[#C6E1C8] p-3 flex items-center gap-2 text-xs font-bold text-[#2E7D32]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Không có báo cáo bất thường nào đang chờ xử lý.</span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleReports.map((report) => (
              <article
                key={report.id}
                className={`rounded-xl border p-3 space-y-2.5 ${
                  report.status === 'open'
                    ? 'bg-[#FFF5F5] border-[#E8BEBE]'
                    : 'bg-[#FAF9F6] border-[#E6DDD0]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#231F1C] truncate">
                      Đối tượng: {report.targetName} · {report.targetArea}
                    </p>
                    <p className="text-[11px] text-[#615A52] mt-0.5">
                      Người báo: {report.reportedByName} · {report.createdAtLabel}
                    </p>
                  </div>
                  <span
                    className={`text-[11px] font-extrabold whitespace-nowrap shrink-0 ${
                      report.status === 'open'
                        ? 'text-[#D32F2F]'
                        : report.status === 'blocked'
                          ? 'text-[#B71C1C]'
                          : 'text-[#2E7D32]'
                    }`}
                  >
                    {report.status === 'open'
                      ? 'Cần xử lý ngay'
                      : report.status === 'blocked'
                        ? 'Đã chặn tài khoản'
                        : 'Đã đóng · An toàn'}
                  </span>
                </div>

                <div className="text-xs text-[#231F1C] space-y-0.5">
                  <p className="font-bold text-[#B71C1C]">{report.reason}</p>
                  <p className="text-[11px] text-[#5A5248] leading-relaxed">
                    {report.details}
                  </p>
                  {report.adminNote && (
                    <p className="text-[11px] font-semibold text-[#2E7D32] pt-1">
                      Xử lý Admin ({report.resolvedAtLabel}): {report.adminNote}
                    </p>
                  )}
                </div>

                {report.status === 'open' && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => void handleResolveReport(report.id, 'blocked')}
                      className="min-h-[40px] px-3 rounded-xl bg-[#D32F2F] hover:bg-[#B71C1C] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      {busyId === report.id ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <>
                          <Ban className="w-3.5 h-3.5" />
                          <span>Chặn ngay lập tức</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busyId === report.id}
                      onClick={() => void handleResolveReport(report.id, 'dismissed')}
                      className="min-h-[40px] px-3 rounded-xl bg-white hover:bg-[#F3EFE8] border border-[#DDD3C4] text-[#231F1C] text-xs font-extrabold whitespace-nowrap"
                    >
                      Xác nhận an toàn
                    </button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* 2. Peer Account Verification Management */}
      <div className="space-y-2 pt-2 border-t border-[#EFEAE2]">
        <p className="text-xs font-extrabold text-[#615A52]">
          Quản lý trạng thái xác minh tài khoản đồng niên
        </p>

        <div className="divide-y divide-[#F0EAE0] rounded-xl border border-[#EAE2D6] bg-white overflow-hidden">
          {peerDirectory.map((profile) => {
            const isVerified = profile.verificationStatus === 'verified';
            const isBlocked = profile.verificationStatus === 'blocked';
            return (
              <div
                key={profile.peerId}
                className="p-3 flex items-center justify-between gap-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-[#231F1C] truncate">
                    {profile.name} ({profile.age} tuổi)
                  </p>
                  <p className="text-[11px] text-[#615A52] truncate mt-0.5 tabular-nums">
                    {profile.area} · QR {profile.qrCode}
                  </p>
                  <p
                    className={`text-[11px] font-bold mt-0.5 flex items-center gap-1 ${
                      isBlocked
                        ? 'text-[#D32F2F]'
                        : isVerified
                          ? 'text-[#2E7D32]'
                          : 'text-[#B08347]'
                    }`}
                  >
                    {isBlocked ? (
                      <Ban className="w-3 h-3 shrink-0" />
                    ) : isVerified ? (
                      <CheckCircle2 className="w-3 h-3 shrink-0" />
                    ) : (
                      <Clock className="w-3 h-3 shrink-0" />
                    )}
                    <span>
                      {isBlocked
                        ? 'Đã chặn · Khóa tìm kiếm & nhắn tin'
                        : isVerified
                          ? 'Đã xác minh danh tính'
                          : 'Chờ Admin xác minh'}
                    </span>
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isVerified && (
                    <button
                      type="button"
                      disabled={busyId === profile.peerId}
                      onClick={() =>
                        void handleVerificationChange(profile.peerId, 'verified')
                      }
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#2E7D32] hover:bg-[#256628] text-white text-[11px] font-extrabold flex items-center gap-1 whitespace-nowrap"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      <span>{isBlocked ? 'Mở khóa' : 'Xác minh'}</span>
                    </button>
                  )}
                  {!isBlocked && (
                    <button
                      type="button"
                      disabled={busyId === profile.peerId}
                      onClick={() =>
                        void handleVerificationChange(profile.peerId, 'blocked')
                      }
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#FDF2F2] hover:bg-[#FBE2E2] border border-[#D32F2F]/25 text-[#D32F2F] text-[11px] font-extrabold whitespace-nowrap"
                    >
                      Chặn
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
