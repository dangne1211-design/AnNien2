import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { SAFETY_REPORT_REASONS } from '../../data/initialData';
import { PeerFriend } from '../../types/annhien';

export const FamilyPeerSafetyCard: React.FC = () => {
  const {
    peerPrivacy,
    peerDirectory,
    peerFriends,
    peerSuggestions,
    reviewPeerFriendByFamily,
    suggestPeerToSenior,
    reportSuspiciousPeer,
    setConnectionsSheetOpen,
  } = useAnNhien();

  const [busyId, setBusyId] = useState<string | null>(null);
  const [showVerifiedList, setShowVerifiedList] = useState(false);
  const [showSuggestPicker, setShowSuggestPicker] = useState(false);
  const [suggestNote, setSuggestNote] = useState('');
  const [reportingFriend, setReportingFriend] = useState<PeerFriend | null>(null);
  const [reportReason, setReportReason] = useState(SAFETY_REPORT_REASONS[0]);
  const [reportDetails, setReportDetails] = useState('');

  const unreviewedFriends = useMemo(
    () =>
      peerFriends.filter(
        (f) => f.familyReviewStatus === 'unreviewed' && f.verificationStatus !== 'blocked'
      ),
    [peerFriends]
  );

  const verifiedFriends = useMemo(
    () =>
      peerFriends.filter(
        (f) => f.familyReviewStatus === 'family_verified' && f.verificationStatus !== 'blocked'
      ),
    [peerFriends]
  );

  const activeFriends = useMemo(
    () =>
      peerFriends.filter(
        (f) => f.familyReviewStatus !== 'blocked' && f.verificationStatus !== 'blocked'
      ),
    [peerFriends]
  );

  const blockedCount = useMemo(
    () =>
      peerFriends.filter(
        (f) => f.familyReviewStatus === 'blocked' || f.verificationStatus === 'blocked'
      ).length,
    [peerFriends]
  );

  const suggestablePeers = useMemo(() => {
    const existingFriendIds = new Set(peerFriends.map((f) => f.peerId));
    const pendingSugIds = new Set(
      peerSuggestions.filter((s) => s.status === 'pending').map((s) => s.peerId)
    );
    return peerDirectory.filter(
      (d) =>
        d.verificationStatus === 'verified' &&
        !existingFriendIds.has(d.peerId) &&
        !pendingSugIds.has(d.peerId)
    );
  }, [peerDirectory, peerFriends, peerSuggestions]);

  const handleVerifySafe = async (friendId: string) => {
    setBusyId(friendId);
    try {
      await reviewPeerFriendByFamily(friendId, 'family_verified');
    } finally {
      setBusyId(null);
    }
  };

  const handleBlockAndReport = async () => {
    if (!reportingFriend) return;
    setBusyId(reportingFriend.id);
    try {
      await reportSuspiciousPeer({
        targetPeerId: reportingFriend.peerId,
        targetName: reportingFriend.name,
        targetArea: reportingFriend.area,
        reportedByRole: 'family',
        reason: reportReason,
        details: reportDetails.trim() || reportReason,
        blockImmediately: true,
      });
      setReportingFriend(null);
      setReportDetails('');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="card-elevated rounded-2xl p-4 space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#3D6B59] stroke-[1.8] shrink-0" />
            <span>Kết bạn đồng niên</span>
          </p>
          <h2 className="font-serif-editorial text-[16px] font-bold text-[#1F1C19] leading-snug mt-0.5">
            An toàn cộng đồng tuổi vàng
          </h2>
          <p className="text-[11px] text-[#5A534B] mt-0.5 tabular-nums">
            {peerPrivacy.hideFromStrangerSearch ? 'Đã ẩn tìm kiếm lạ' : 'Cần bật Ẩn tìm kiếm lạ'} ·{' '}
            {activeFriends.length} bạn đồng niên
            {blockedCount > 0 ? ` · ${blockedCount} đã chặn` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setConnectionsSheetOpen(true)}
          className="min-h-[36px] px-2.5 rounded-xl bg-[#F6F2EA] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-xs font-bold text-[#1F1C19] whitespace-nowrap shrink-0 transition-colors"
        >
          Chi tiết
        </button>
      </div>

      {/* Live Notification Banner when Senior adds a new peer via QR */}
      {unreviewedFriends.length > 0 && (
        <div className="rounded-xl bg-[#F8ECE5] border border-[#E6C5B3] p-3 space-y-2.5">
          <div className="flex items-start gap-2">
            <Users className="w-4 h-4 text-[#B85A32] shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#8E3F1E] tabular-nums">
                Ông Sơn vừa có {unreviewedFriends.length} bạn đồng niên mới
              </p>
              <p className="text-[11px] text-[#6B4A38] mt-0.5 leading-relaxed">
                Ông vẫn có thể gửi lời chào thoại bình thường. Gia đình xem qua để xác nhận quen biết hoặc chặn từ xa nếu thấy bất thường.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {unreviewedFriends.map((friend) => (
              <div
                key={friend.id}
                className="rounded-xl bg-[#FFFDFA] border border-[#E8D5C8] p-3 space-y-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1F1C19] truncate">
                    {friend.name} ({friend.age} tuổi)
                  </p>
                  <p className="text-[11px] text-[#5A534B] mt-0.5">
                    {friend.area} · {friend.hobbies.join(', ')}
                  </p>
                  <p className="text-[11px] font-semibold text-[#8B7355] mt-0.5">
                    {friend.connectedAtLabel}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === friend.id}
                    onClick={() => void handleVerifySafe(friend.id)}
                    className="min-h-[40px] px-2.5 rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] text-white text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                  >
                    {busyId === friend.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Xác nhận an toàn</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportingFriend(friend)}
                    className="min-h-[40px] px-2.5 rounded-xl bg-[#FBF0EF] hover:bg-[#F5DADA] border border-[#E8C5C1] text-[#B92B27] text-xs font-bold flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>Chặn &amp; Báo cáo</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Inline Remote Block & Report Form */}
      {reportingFriend && (
        <div className="rounded-xl bg-[#FBF0EF] border border-[#E8C5C1] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#B92B27] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Chặn &amp; Báo cáo {reportingFriend.name}</span>
            </p>
            <button
              type="button"
              onClick={() => setReportingFriend(null)}
              className="text-[#5A534B] p-1"
              aria-label="Đóng khung báo cáo"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1">
            {SAFETY_REPORT_REASONS.map((reason) => (
              <button
                key={reason}
                type="button"
                onClick={() => setReportReason(reason)}
                className={`w-full text-left px-2.5 py-2 rounded-lg text-[11px] font-bold border transition-colors ${
                  reportReason === reason
                    ? 'bg-[#B92B27] text-white border-[#B92B27]'
                    : 'bg-[#FFFDFA] text-[#1F1C19] border-[#E8D5D3]'
                }`}
              >
                {reason}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={reportDetails}
            onChange={(e) => setReportDetails(e.target.value)}
            placeholder="Mô tả dấu hiệu nghi ngờ gửi Admin..."
            className="w-full min-h-[40px] px-3 rounded-xl bg-[#FFFDFA] border border-[#E8D5D3] text-xs text-[#1F1C19] focus:outline-none focus:border-[#B92B27]"
          />

          <button
            type="button"
            disabled={busyId === reportingFriend.id}
            onClick={() => void handleBlockAndReport()}
            className="w-full min-h-[42px] rounded-xl bg-[#B92B27] hover:bg-[#99221F] text-white text-xs font-bold flex items-center justify-center gap-1.5"
          >
            {busyId === reportingFriend.id ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <span>Chặn liên lạc ngay &amp; Gửi Admin xử lý</span>
            )}
          </button>
        </div>
      )}

      {/* Compact Collapsible Verified Peer Friends List */}
      {verifiedFriends.length > 0 && (
        <div className="border-t border-[#EFE9DF] pt-2.5 space-y-2">
          <button
            type="button"
            onClick={() => setShowVerifiedList((prev) => !prev)}
            className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-[#5A534B] hover:text-[#1F1C19] transition-colors"
          >
            <span className="flex items-center gap-1.5 tabular-nums">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#3D6B59] shrink-0" />
              <span>
                {verifiedFriends.length} bạn đồng niên đã xác nhận an toàn
              </span>
            </span>
            {showVerifiedList ? (
              <ChevronUp className="w-4 h-4 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 shrink-0" />
            )}
          </button>

          {showVerifiedList && (
            <div className="divide-y divide-[#EFE9DF] pt-1">
              {verifiedFriends.map((friend) => (
                <div
                  key={friend.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#1F1C19] truncate">
                      {friend.name} ({friend.age} tuổi)
                    </p>
                    <p className="text-[11px] text-[#5A534B] truncate mt-0.5">
                      {friend.area} · {friend.hobbies.slice(0, 2).join(', ')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReportingFriend(friend)}
                    className="min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold text-[#8B7355] hover:text-[#B92B27] hover:bg-[#FBF0EF] shrink-0 transition-colors"
                  >
                    Báo cáo
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Family Action: Suggest Verified Same-Age Peer Friends */}
      <div className="pt-2 border-t border-[#EFE9DF] space-y-2.5">
        <button
          type="button"
          onClick={() => setShowSuggestPicker((prev) => !prev)}
          className="w-full min-h-[42px] px-3 rounded-xl bg-[#FAF6EE] hover:bg-[#EFE9DF] border border-[#E5DDD0] text-xs font-bold text-[#1F1C19] flex items-center justify-between gap-2 transition-colors"
        >
          <span className="flex items-center gap-1.5 min-w-0">
            <UserPlus className="w-4 h-4 text-[#B85A32] stroke-[1.8] shrink-0" />
            <span className="truncate">Gợi ý bạn đồng niên đã xác minh</span>
          </span>
          {showSuggestPicker ? (
            <ChevronUp className="w-4 h-4 text-[#5A534B] shrink-0" />
          ) : (
            <ChevronDown className="w-4 h-4 text-[#5A534B] shrink-0" />
          )}
        </button>

        {showSuggestPicker && (
          <div className="space-y-2.5">
            <input
              type="text"
              value={suggestNote}
              onChange={(e) => setSuggestNote(e.target.value)}
              placeholder="Lời nhắn giới thiệu kèm theo cho Ông Sơn (tùy chọn)..."
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#F6F2EA] border border-[#DDD4C6] text-xs text-[#1F1C19] focus:outline-none focus:border-[#B85A32]"
            />

            {suggestablePeers.length === 0 ? (
              <p className="text-xs text-[#5A534B] text-center py-2">
                Tất cả bạn đồng niên đã xác minh trong khu vực đều đã được kết nối hoặc gợi ý cho Ông Sơn.
              </p>
            ) : (
              <div className="space-y-2">
                {suggestablePeers.map((peer) => (
                  <div
                    key={peer.peerId}
                    className="rounded-xl bg-[#FAF6EE] border border-[#E5DDD0] p-3 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1F1C19] truncate">
                        {peer.name} ({peer.age} tuổi)
                      </p>
                      <p className="text-[11px] text-[#5A534B] truncate mt-0.5">
                        {peer.area} · {peer.hobbies.join(', ')}
                      </p>
                      <p className="text-[11px] text-[#3D6B59] font-semibold mt-0.5">
                        {peer.clubLabel}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === peer.peerId}
                      onClick={async () => {
                        setBusyId(peer.peerId);
                        try {
                          await suggestPeerToSenior(peer, suggestNote);
                          setSuggestNote('');
                        } finally {
                          setBusyId(null);
                        }
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-[#1F1C19] hover:bg-[#342F2A] text-[#FFFDFA] text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                    >
                      {busyId === peer.peerId ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        'Gửi gợi ý'
                      )}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
