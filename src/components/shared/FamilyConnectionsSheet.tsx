import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import QRCode from 'qrcode';
import {
  BookUser,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileUp,
  KeyRound,
  Loader2,
  Lock,
  MessageSquareHeart,
  Pencil,
  Phone,
  QrCode,
  RefreshCw,
  RotateCw,
  Search,
  ShieldCheck,
  Smartphone,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAnNhien } from '../../context/AnNhienContext';
import { DEMO_DEVICE_CONTACTS, FRIEND_GREETING_PRESETS } from '../../data/initialData';
import {
  formatPhoneDisplay,
  ParsedPhoneContact,
  parsePastedPhoneList,
  parseVcfContacts,
} from '../../lib/phoneContacts';
import {
  ConnectionPrivacyMode,
  ContactMatchItem,
  FriendConnectionChannel,
  FriendConnectionStatus,
  PhoneLookupUser,
  UserRole,
} from '../../types/annhien';
import { AnimatedBottomSheet, AnimatedTabPanel, SPRING_SNAPPY } from './AnNienMotion';
import { SafePeerPanel } from './SafePeerPanel';

type ConnectionsTab = 'peers' | 'discover' | 'requests' | 'friends';

interface BrowserContactEntry {
  name?: string[];
  tel?: string[];
}

interface NavigatorWithContacts extends Navigator {
  contacts?: {
    select: (
      properties: Array<'name' | 'tel'>,
      options?: { multiple?: boolean }
    ) => Promise<BrowserContactEntry[]>;
  };
}

const RELATION_PRESETS = ['Con cái', 'Cháu', 'Bố / Mẹ', 'Ông / Bà', 'Bạn bè'];

const PRIVACY_MODE_OPTIONS: Array<{
  id: ConnectionPrivacyMode;
  title: string;
  desc: string;
}> = [
  {
    id: 'balanced_greeting',
    title: 'Thoải mái an toàn',
    desc: 'Tìm qua Mã mời/QR & SĐT, luôn hiện lời chào giới thiệu trước khi bạn đồng ý',
  },
  {
    id: 'invite_qr_only',
    title: 'Chỉ Mã mời & QR',
    desc: 'Ẩn hoàn toàn khỏi tìm SĐT & danh bạ; chỉ kết bạn bằng mã mời bạn chủ động chia sẻ',
  },
  {
    id: 'family_verified_only',
    title: 'Chỉ Gia đình xác minh',
    desc: 'Chặn tìm kiếm qua SĐT lạ; ưu tiên kết nối qua mã gặp mặt hoặc người thân giới thiệu',
  },
];

function formatRoleLabel(role: UserRole | null): string {
  if (role === 'senior') return 'Người cao tuổi';
  if (role === 'family') return 'Con cháu';
  if (role === 'volunteer') return 'CTV Sinh viên';
  if (role === 'admin') return 'Quản trị';
  return 'Thành viên An Niên';
}

function formatChannelLabel(channel?: FriendConnectionChannel): string {
  if (channel === 'invite_code') return 'Qua Mã mời an toàn';
  if (channel === 'qr_scan') return 'Qua mã QR gặp mặt';
  return 'Qua SĐT kèm lời chào';
}

export const FamilyConnectionsSheet: React.FC = () => {
  const {
    appMode,
    activeRole,
    connectionsSheetOpen,
    setConnectionsSheetOpen,
    myPhoneNumber,
    myInviteCode,
    connectionPrivacyMode,
    friends,
    incomingRequests,
    outgoingRequests,
    connectionsLoading,
    refreshConnections,
    saveMyPhoneNumber,
    rotateMyInviteCode,
    updateConnectionPrivacyMode,
    lookupPhoneUser,
    lookupInviteCodeUser,
    matchPhoneContacts,
    sendFriendRequest,
    respondFriendConnection,
    peerSuggestions,
    refreshSafePeers,
    showToast,
  } = useAnNhien();

  const isSenior = activeRole === 'senior';
  const isDemo = appMode === 'demo';
  const hasNativeContactPicker = useMemo(() => {
    if (typeof navigator === 'undefined') return false;
    const nav = navigator as NavigatorWithContacts;
    return Boolean(nav.contacts && typeof nav.contacts.select === 'function');
  }, []);

  const [tab, setTab] = useState<ConnectionsTab>(() =>
    activeRole === 'senior' ? 'peers' : 'discover'
  );

  // Safe personal Invite Code / QR & privacy state
  const [showMyInviteQr, setShowMyInviteQr] = useState(false);
  const [myInviteQrDataUrl, setMyInviteQrDataUrl] = useState<string>('');
  const [rotatingInviteCode, setRotatingInviteCode] = useState(false);
  const [updatingPrivacyMode, setUpdatingPrivacyMode] = useState(false);

  // My phone number inline editor
  const [editingMyPhone, setEditingMyPhone] = useState(false);
  const [myPhoneDraft, setMyPhoneDraft] = useState('');
  const [savingMyPhone, setSavingMyPhone] = useState(false);
  const [myPhoneError, setMyPhoneError] = useState<string | null>(null);

  // Direct lookup state (Invite Code / QR OR Phone Number)
  const [lookupMode, setLookupMode] = useState<'invite' | 'phone'>('invite');
  const [searchInviteCode, setSearchInviteCode] = useState('');
  const [searchPhone, setSearchPhone] = useState('');
  const [searchingDirect, setSearchingDirect] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResult, setSearchResult] = useState<{
    status: 'found' | 'not_found' | 'self';
    user?: PhoneLookupUser;
    searchedRaw: string;
    channel: FriendConnectionChannel;
  } | null>(null);
  const [selectedRelation, setSelectedRelation] = useState<string>('Con cái');
  const [introGreeting, setIntroGreeting] = useState<string>('');
  const [sendingUid, setSendingUid] = useState<string | null>(null);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  // Phonebook multi-path discovery state
  const [pickerContacts, setPickerContacts] = useState<ParsedPhoneContact[]>(() =>
    isDemo ? DEMO_DEVICE_CONTACTS : []
  );
  const [selectedPhones, setSelectedPhones] = useState<Record<string, boolean>>(() => {
    if (!isDemo) return {};
    const initial: Record<string, boolean> = {};
    DEMO_DEVICE_CONTACTS.forEach((c) => {
      initial[c.normalizedPhone] = true;
    });
    return initial;
  });
  const [showManualPanel, setShowManualPanel] = useState<boolean>(isDemo);
  const [pastedText, setPastedText] = useState('');
  const [contactHint, setContactHint] = useState<string | null>(null);
  const [matchingContacts, setMatchingContacts] = useState(false);
  const [matchedResults, setMatchedResults] = useState<ContactMatchItem[] | null>(null);
  const vcfInputRef = useRef<HTMLInputElement | null>(null);

  // Sync defaults when opening sheet or switching mode
  useEffect(() => {
    if (!connectionsSheetOpen) return;
    setTab(activeRole === 'senior' ? 'peers' : 'discover');
    setMyPhoneDraft(myPhoneNumber ? formatPhoneDisplay(myPhoneNumber) : '');
    setEditingMyPhone(!myPhoneNumber);
    setMyPhoneError(null);
    if (!isDemo) {
      void refreshConnections();
      void refreshSafePeers();
    } else if (pickerContacts.length === 0) {
      setPickerContacts(DEMO_DEVICE_CONTACTS);
      const all: Record<string, boolean> = {};
      DEMO_DEVICE_CONTACTS.forEach((c) => {
        all[c.normalizedPhone] = true;
      });
      setSelectedPhones(all);
      setShowManualPanel(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connectionsSheetOpen, isDemo, activeRole]);

  // Keep live connection status synchronized for searchResult & matchedResults
  const resolveLiveStatus = (
    uid: string,
    fallbackStatus: FriendConnectionStatus,
    fallbackConnId?: string
  ): { status: FriendConnectionStatus; connectionId?: string } => {
    const friend = friends.find((f) => f.peerUid === uid);
    if (friend) return { status: 'accepted', connectionId: friend.id };
    const inc = incomingRequests.find((f) => f.peerUid === uid);
    if (inc) return { status: 'incoming_pending', connectionId: inc.id };
    const out = outgoingRequests.find((f) => f.peerUid === uid);
    if (out) return { status: 'outgoing_pending', connectionId: out.id };
    return { status: fallbackStatus === 'none' ? 'none' : 'none', connectionId: fallbackConnId };
  };

  const handleSaveMyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setMyPhoneError(null);
    setSavingMyPhone(true);
    try {
      const res = await saveMyPhoneNumber(myPhoneDraft);
      if (!res.ok) {
        setMyPhoneError(res.error || 'Số điện thoại không hợp lệ.');
      } else {
        setEditingMyPhone(false);
        setMyPhoneDraft(res.phoneNumber ? formatPhoneDisplay(res.phoneNumber) : '');
      }
    } finally {
      setSavingMyPhone(false);
    }
  };

  // Render scannable QR for personal invite code when expanded
  useEffect(() => {
    if (!showMyInviteQr || !myInviteCode) return;
    let active = true;
    QRCode.toDataURL(`ANNIEN:INVITE:${myInviteCode}`, {
      width: 220,
      margin: 1,
      color: { dark: '#231F1C', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setMyInviteQrDataUrl(url);
      })
      .catch(() => {
        if (active) setMyInviteQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [showMyInviteQr, myInviteCode]);

  const handleCopyMyInviteCode = async () => {
    if (!myInviteCode) return;
    try {
      await navigator.clipboard.writeText(myInviteCode);
      showToast(`Đã sao chép mã mời ${myInviteCode} (không lộ SĐT)`, 'safe');
    } catch {
      showToast(`Mã mời an toàn của bạn: ${myInviteCode}`, 'default');
    }
  };

  const handleRotateMyInviteCode = async () => {
    setRotatingInviteCode(true);
    try {
      await rotateMyInviteCode();
    } finally {
      setRotatingInviteCode(false);
    }
  };

  const handleUpdatePrivacyMode = async (mode: ConnectionPrivacyMode) => {
    if (mode === connectionPrivacyMode) return;
    setUpdatingPrivacyMode(true);
    try {
      await updateConnectionPrivacyMode(mode);
    } finally {
      setUpdatingPrivacyMode(false);
    }
  };

  const handleSearchInviteCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setSearchResult(null);
    const cleaned = searchInviteCode.trim().replace(/^ANNIEN:INVITE:/i, '');
    if (!cleaned) {
      setSearchError('Vui lòng nhập Mã mời an toàn (VD: AN-HOA77).');
      return;
    }
    setSearchingDirect(true);
    try {
      const res = await lookupInviteCodeUser(cleaned);
      if (!res.ok) {
        setSearchError(res.error || 'Không thể tra cứu mã mời lúc này.');
      } else if (res.status) {
        setSearchResult({
          status: res.status,
          user: res.user,
          searchedRaw: cleaned.toUpperCase(),
          channel: 'invite_code',
        });
      }
    } finally {
      setSearchingDirect(false);
    }
  };

  const handleSearchPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearchError(null);
    setSearchResult(null);
    if (!searchPhone.trim()) {
      setSearchError('Vui lòng nhập số điện thoại cần tìm.');
      return;
    }
    setSearchingDirect(true);
    try {
      const res = await lookupPhoneUser(searchPhone);
      if (!res.ok) {
        setSearchError(res.error || 'Không thể tra cứu số điện thoại.');
      } else if (res.status) {
        setSearchResult({
          status: res.status,
          user: res.user,
          searchedRaw: searchPhone.trim(),
          channel: 'phone_greeting',
        });
      }
    } finally {
      setSearchingDirect(false);
    }
  };

  const mergeIntoChecklist = (incoming: ParsedPhoneContact[], sourceLabel: string) => {
    if (incoming.length === 0) {
      setContactHint('Không tìm thấy số điện thoại Việt Nam hợp lệ trong dữ liệu vừa chọn.');
      return;
    }
    setPickerContacts((prev) => {
      const map = new Map<string, ParsedPhoneContact>();
      prev.forEach((c) => map.set(c.normalizedPhone, c));
      incoming.forEach((c) => map.set(c.normalizedPhone, c));
      return Array.from(map.values()).slice(0, 200);
    });
    setSelectedPhones((prev) => {
      const next = { ...prev };
      incoming.forEach((c) => {
        next[c.normalizedPhone] = true;
      });
      return next;
    });
    setShowManualPanel(true);
    setContactHint(`Đã nạp ${incoming.length} liên hệ từ ${sourceLabel}. Chọn liên hệ và bấm đối chiếu.`);
  };

  const handleOpenNativeContacts = async () => {
    setContactHint(null);
    const nav = navigator as NavigatorWithContacts;
    if (!nav.contacts || typeof nav.contacts.select !== 'function') {
      setShowManualPanel(true);
      setContactHint(
        'Trình duyệt hiện tại chưa hỗ trợ mở trực tiếp danh bạ hệ thống. Bạn có thể chọn tệp danh bạ (.vcf) từ máy hoặc dán/chọn danh sách số ngay bên dưới.'
      );
      return;
    }

    try {
      const picked = await nav.contacts.select(['name', 'tel'], { multiple: true });
      if (!picked || picked.length === 0) return;

      const parsed: ParsedPhoneContact[] = [];
      for (const entry of picked) {
        const contactName = (entry.name?.[0] || '').trim();
        const tels = Array.isArray(entry.tel) ? entry.tel : [];
        for (const rawTel of tels) {
          const items = parsePastedPhoneList(`${contactName} - ${rawTel}`, 5);
          parsed.push(...items);
        }
      }

      if (parsed.length === 0) {
        setContactHint('Các liên hệ bạn chọn chưa có số điện thoại Việt Nam hợp lệ.');
        return;
      }

      mergeIntoChecklist(parsed, 'danh bạ điện thoại');
      // Immediately run match on the picked contacts so it feels effortless on mobile
      setMatchingContacts(true);
      try {
        const res = await matchPhoneContacts(parsed);
        if (res.ok) {
          setMatchedResults(res.items);
          const onAppCount = res.items.filter((i) => i.isOnApp).length;
          showToast(
            onAppCount > 0
              ? `Tìm thấy ${onAppCount} người trong danh bạ đang dùng An Niên`
              : `Đã đối chiếu ${res.items.length} liên hệ từ danh bạ`,
            onAppCount > 0 ? 'safe' : 'default'
          );
        } else if (res.error) {
          setContactHint(res.error);
        }
      } finally {
        setMatchingContacts(false);
      }
    } catch {
      setShowManualPanel(true);
      setContactHint('Bạn đã hủy chọn danh bạ hoặc thiết bị chưa cấp quyền. Bạn vẫn có thể chọn tệp .vcf hoặc nhập danh sách SĐT bên dưới.');
    }
  };

  const handleVcfFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      setContactHint('Tệp danh bạ (.vcf) quá lớn (tối đa 4MB). Vui lòng chọn tệp nhỏ hơn.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = parseVcfContacts(text, 200);
      if (parsed.length === 0) {
        setContactHint('Không đọc được số điện thoại Việt Nam hợp lệ từ tệp .vcf này.');
        return;
      }
      mergeIntoChecklist(parsed, `tệp ${file.name}`);
      // Auto-match right away for smooth mobile experience
      setMatchingContacts(true);
      try {
        const res = await matchPhoneContacts(parsed);
        if (res.ok) {
          setMatchedResults(res.items);
          const onAppCount = res.items.filter((i) => i.isOnApp).length;
          showToast(
            onAppCount > 0
              ? `Phát hiện ${onAppCount} người từ danh bạ đang dùng An Niên`
              : `Đã quét ${res.items.length} liên hệ từ tệp danh bạ`,
            onAppCount > 0 ? 'safe' : 'default'
          );
        }
      } finally {
        setMatchingContacts(false);
      }
    } catch {
      setContactHint('Không thể đọc tệp danh bạ này. Vui lòng thử lại.');
    }
  };

  const handleAddPastedNumbers = () => {
    setContactHint(null);
    const parsed = parsePastedPhoneList(pastedText, 200);
    if (parsed.length === 0) {
      setContactHint(
        'Chưa thấy số điện thoại Việt Nam hợp lệ. Ví dụ: "Cô Lan - 0909 345 678" hoặc mỗi dòng một số.'
      );
      return;
    }
    mergeIntoChecklist(parsed, 'danh sách vừa nhập');
    setPastedText('');
  };

  const selectedContactList = useMemo(
    () => pickerContacts.filter((c) => selectedPhones[c.normalizedPhone]),
    [pickerContacts, selectedPhones]
  );

  const handleMatchSelectedContacts = async () => {
    setContactHint(null);
    const targets = selectedContactList;
    if (targets.length === 0) {
      setContactHint('Vui lòng chọn ít nhất 1 liên hệ trong danh sách để đối chiếu.');
      return;
    }
    setMatchingContacts(true);
    try {
      const res = await matchPhoneContacts(targets);
      if (!res.ok) {
        setContactHint(res.error || 'Không thể đối chiếu danh bạ lúc này.');
      } else {
        setMatchedResults(res.items);
        const onAppCount = res.items.filter((i) => i.isOnApp).length;
        showToast(
          onAppCount > 0
            ? `Tìm thấy ${onAppCount} người đang dùng An Niên trong danh bạ`
            : `Đã đối chiếu ${res.items.length} liên hệ`,
          onAppCount > 0 ? 'safe' : 'default'
        );
      }
    } finally {
      setMatchingContacts(false);
    }
  };

  const handleSendRequest = async (
    target: PhoneLookupUser,
    relation = selectedRelation,
    options?: { introGreeting?: string; connectionChannel?: FriendConnectionChannel }
  ) => {
    setSendingUid(target.uid);
    try {
      const res = await sendFriendRequest(target, relation, options);
      if (!res.ok && res.error) {
        showToast(res.error, 'default');
      } else if (res.ok) {
        setIntroGreeting('');
      }
    } finally {
      setSendingUid(null);
    }
  };

  const handleRespond = async (
    connectionId: string,
    action: 'accept' | 'decline' | 'cancel' | 'remove'
  ) => {
    setRespondingId(connectionId);
    try {
      const res = await respondFriendConnection(connectionId, action);
      if (!res.ok && res.error) {
        showToast(res.error, 'default');
      }
      if (action === 'remove') {
        setConfirmRemoveId(null);
      }
    } finally {
      setRespondingId(null);
    }
  };

  const handleCopyInvite = async (nameOrPhone: string) => {
    const inviteMsg = `Chào ${nameOrPhone}, mình đang dùng ứng dụng An Niên để chăm sóc gia đình và giữ liên lạc hàng ngày. Cài An Niên và nhập số điện thoại của mình${
      myPhoneNumber ? ` (${formatPhoneDisplay(myPhoneNumber)})` : ''
    } để kết bạn nhé!`;
    try {
      await navigator.clipboard.writeText(inviteMsg);
      showToast('Đã sao chép lời mời tải ứng dụng An Niên', 'safe');
    } catch {
      showToast('Hãy gửi lời mời cài An Niên qua tin nhắn cho người thân nhé!', 'default');
    }
  };

  const onAppMatches = useMemo(
    () => (matchedResults ? matchedResults.filter((m) => m.isOnApp && m.appUser) : []),
    [matchedResults]
  );
  const notOnAppMatches = useMemo(
    () => (matchedResults ? matchedResults.filter((m) => !m.isOnApp) : []),
    [matchedResults]
  );

  const totalPendingCount = incomingRequests.length + outgoingRequests.length;
  const pendingPeerSuggestionsCount = useMemo(
    () => peerSuggestions.filter((s) => s.status === 'pending').length,
    [peerSuggestions]
  );
  const allChecked =
    pickerContacts.length > 0 && selectedContactList.length === pickerContacts.length;

  return (
    <AnimatedBottomSheet
      open={connectionsSheetOpen}
      onClose={() => setConnectionsSheetOpen(false)}
      ariaLabel="Kết nối gia đình, bạn bè và bạn đồng niên an toàn"
      backdropClass="bg-black/50 backdrop-blur-[2px]"
      sheetClassName="w-full max-h-[92%] bg-[#FAF9F6] rounded-t-3xl border-t border-[#E6DDD0] shadow-2xl flex flex-col overflow-hidden"
    >
      {/* Drag Handle */}
      <div className="w-10 h-1.5 rounded-full bg-[#D5CBBF] mx-auto mt-2.5 mb-1 shrink-0" />

      {/* Sheet Header */}
      <div className="px-4 py-3 border-b border-[#EAE2D6] flex items-center justify-between gap-2 shrink-0 bg-white/80">
        <div className="min-w-0">
          <h2
            className={`${
              isSenior ? 'text-lg' : 'text-base'
            } font-extrabold text-[#231F1C] truncate`}
          >
            {tab === 'peers' ? 'Bạn đồng niên an toàn' : 'Kết nối Gia đình & Bạn bè'}
          </h2>
          <p className={`${isSenior ? 'text-xs' : 'text-[11px]'} text-[#615A52] truncate`}>
            {tab === 'peers'
              ? 'Ẩn tìm kiếm lạ · QR gặp mặt · Lời chào thoại cỡ lớn'
              : 'Mã mời / QR không lộ SĐT · Lời chào quan hệ · Quyền riêng tư'}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {!isDemo && (
            <button
              type="button"
              onClick={() => {
                void refreshConnections();
                void refreshSafePeers();
              }}
              disabled={connectionsLoading}
              aria-label="Làm mới danh sách kết nối"
              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F3EFE8] hover:bg-[#EAE2D6] text-[#5A5248] flex items-center justify-center"
            >
              <RefreshCw
                className={`w-4 h-4 ${connectionsLoading ? 'animate-spin' : ''}`}
              />
            </button>
          )}
          <button
            type="button"
            onClick={() => setConnectionsSheetOpen(false)}
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#EFEAE2] hover:bg-[#E5DDD0] flex items-center justify-center text-[#231F1C]"
            aria-label="Đóng cửa sổ kết nối"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Sliding 4-Tab Segmented Control */}
      <div className="px-3.5 pt-3 pb-2 bg-[#FAF9F6] shrink-0">
        <div
          role="tablist"
          aria-label="Mục kết nối bạn bè"
          className="bg-[#EFEAE1] p-1 rounded-2xl grid grid-cols-4 gap-1"
        >
          {(
            [
              {
                id: 'peers',
                label: 'Đồng niên',
                count: pendingPeerSuggestionsCount,
                highlight: true,
              },
              { id: 'discover', label: 'Kết nối', count: 0 },
              {
                id: 'requests',
                label: 'Lời mời',
                count: incomingRequests.length,
                highlight: true,
              },
              { id: 'friends', label: 'Bạn bè', count: friends.length },
            ] as Array<{
              id: ConnectionsTab;
              label: string;
              count: number;
              highlight?: boolean;
            }>
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative ${
                  isSenior ? 'min-h-[46px] text-[11px]' : 'min-h-[40px] text-[11px]'
                } px-1.5 rounded-xl font-extrabold flex items-center justify-center gap-1 transition-colors whitespace-nowrap`}
              >
                {active && (
                  <motion.span
                    layoutId="connections-sheet-tab-bg"
                    transition={SPRING_SNAPPY}
                    className="absolute inset-0 rounded-xl bg-white shadow-xs border border-[#E6DDD0]"
                    aria-hidden="true"
                  />
                )}
                <span
                  className={`relative z-10 ${
                    active ? 'text-[#231F1C]' : 'text-[#615A52]'
                  }`}
                >
                  {item.label}
                </span>
                {item.count > 0 && (
                  <span
                    className={`relative z-10 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                      item.highlight
                        ? 'bg-[#D32F2F] text-white'
                        : 'bg-[#231F1C] text-[#FAF9F6]'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar px-4 pb-6 pt-1">
        <AnimatedTabPanel
          tabKey={tab}
          tabOrder={['peers', 'discover', 'friends', 'requests']}
          className="space-y-4"
        >
          {/* =============================================================== */}
          {/* TAB 0: SAFE SAME-AGE PEERS (ẨN TÌM KIẾM LẠ · QR · LỜI CHÀO THOẠI) */}
          {/* =============================================================== */}
          {tab === 'peers' && <SafePeerPanel />}

          {/* =============================================================== */}
          {/* TAB 1: SAFE INVITE CODE / QR, PRIVACY & PHONE DISCOVERY         */}
          {/* =============================================================== */}
          {tab === 'discover' && (
            <>
              {/* 0. Personal Safe Invite Code & QR Card (No phone exposure needed) */}
              <section className="rounded-2xl bg-[#231F1C] text-[#FAF9F6] p-4 space-y-3 border border-[#3A332D]">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#D8C5A8] flex items-center gap-1.5">
                      <KeyRound className="w-3.5 h-3.5 text-[#F5C689] shrink-0" />
                      <span>Mã mời & QR an toàn của bạn (Không cần lộ SĐT)</span>
                    </p>
                    <p
                      className={`${
                        isSenior ? 'text-2xl' : 'text-xl'
                      } font-extrabold text-white tracking-wider tabular-nums mt-1`}
                    >
                      {myInviteCode || 'AN-BUU86'}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={rotatingInviteCode}
                    onClick={() => void handleRotateMyInviteCode()}
                    className="min-h-[36px] px-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-[#F5C689] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                  >
                    <RotateCw
                      className={`w-3.5 h-3.5 ${rotatingInviteCode ? 'animate-spin' : ''}`}
                    />
                    <span>Đổi mã mới</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCopyMyInviteCode()}
                    className={`${
                      isSenior ? 'min-h-[46px] text-sm' : 'min-h-[40px] text-xs'
                    } px-3 rounded-xl bg-white text-[#231F1C] hover:bg-[#F5EFE6] font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap`}
                  >
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    <span>Sao chép mã</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowMyInviteQr((prev) => !prev)}
                    className={`${
                      isSenior ? 'min-h-[46px] text-sm' : 'min-h-[40px] text-xs'
                    } px-3 rounded-xl bg-white/12 hover:bg-white/20 text-white font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap`}
                  >
                    <QrCode className="w-3.5 h-3.5 text-[#F5C689] shrink-0" />
                    <span>{showMyInviteQr ? 'Ẩn mã QR' : 'Hiện mã QR'}</span>
                  </button>
                </div>

                {showMyInviteQr && (
                  <div className="rounded-xl bg-white text-[#231F1C] p-3.5 flex flex-col items-center gap-2 text-center">
                    {myInviteQrDataUrl ? (
                      <img
                        src={myInviteQrDataUrl}
                        alt={`Mã QR kết bạn ${myInviteCode}`}
                        className="w-40 h-40 rounded-lg border border-[#EAE2D6]"
                      />
                    ) : (
                      <div className="w-40 h-40 rounded-lg bg-[#FAF7F2] flex items-center justify-center">
                        <Loader2 className="w-5 h-5 animate-spin text-[#8A7152]" />
                      </div>
                    )}
                    <p className="text-[11px] font-semibold text-[#5A5248] leading-relaxed">
                      Đưa mã QR này hoặc gửi mã <strong className="tabular-nums">{myInviteCode}</strong>{' '}
                      cho người thân / bạn bè. Bấm <strong>Đổi mã mới</strong> bất cứ lúc nào để vô
                      hiệu hóa mã cũ.
                    </p>
                  </div>
                )}
              </section>

              {/* 0.5. Connection Privacy Level Selector (3 comfortable levels) */}
              <section className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Lock className="w-4 h-4 text-[#2E7D32] shrink-0" />
                    <h3
                      className={`${
                        isSenior ? 'text-sm' : 'text-xs'
                      } font-extrabold text-[#231F1C] truncate`}
                    >
                      Mức riêng tư khi người khác tìm bạn
                    </h3>
                  </div>
                  {updatingPrivacyMode && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8A7152] shrink-0" />
                  )}
                </div>

                <div className="space-y-1.5">
                  {PRIVACY_MODE_OPTIONS.map((opt) => {
                    const active = connectionPrivacyMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={updatingPrivacyMode}
                        onClick={() => void handleUpdatePrivacyMode(opt.id)}
                        className={`w-full text-left rounded-xl p-2.5 border transition-colors flex items-start gap-2.5 ${
                          active
                            ? 'bg-[#F4FAF4] border-[#2E7D32]'
                            : 'bg-[#FAF9F6] border-[#EAE2D6] hover:bg-white'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full border-2 mt-0.5 flex items-center justify-center shrink-0 ${
                            active ? 'border-[#2E7D32] bg-[#2E7D32]' : 'border-[#BDB4A7]'
                          }`}
                        >
                          {active && <Check className="w-2.5 h-2.5 text-white" />}
                        </div>
                        <div className="min-w-0">
                          <p
                            className={`text-xs font-extrabold ${
                              active ? 'text-[#1E5E22]' : 'text-[#231F1C]'
                            }`}
                          >
                            {opt.title}
                          </p>
                          <p className="text-[11px] text-[#615A52] leading-snug mt-0.5">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 1. Search & Connect by Invite Code / QR OR Phone Number + Friendly Greeting */}
              <section className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#C84B1B] shrink-0" />
                    <h3
                      className={`${
                        isSenior ? 'text-base' : 'text-sm'
                      } font-extrabold text-[#231F1C]`}
                    >
                      Kết bạn an toàn kèm lời chào
                    </h3>
                  </div>

                  {/* Mode Switcher: Invite Code / QR (Recommended) vs Phone Number */}
                  <div className="grid grid-cols-2 gap-1.5 bg-[#F3EFE8] p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => {
                        setLookupMode('invite');
                        setSearchError(null);
                        setSearchResult(null);
                      }}
                      className={`min-h-[38px] px-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap ${
                        lookupMode === 'invite'
                          ? 'bg-white text-[#231F1C] shadow-xs'
                          : 'text-[#615A52]'
                      }`}
                    >
                      Mã mời / QR
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLookupMode('phone');
                        setSearchError(null);
                        setSearchResult(null);
                      }}
                      className={`min-h-[38px] px-2 rounded-lg text-xs font-extrabold transition-colors whitespace-nowrap ${
                        lookupMode === 'phone'
                          ? 'bg-white text-[#231F1C] shadow-xs'
                          : 'text-[#615A52]'
                      }`}
                    >
                      Số điện thoại
                    </button>
                  </div>
                </div>

                {lookupMode === 'invite' ? (
                  <form onSubmit={handleSearchInviteCode} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={searchInviteCode}
                      onChange={(e) => {
                        setSearchInviteCode(e.target.value.toUpperCase());
                        if (searchError) setSearchError(null);
                      }}
                      placeholder={isDemo ? 'Nhập mã VD: AN-HOA77' : 'Nhập Mã mời (VD: AN-HOA77)'}
                      className={`flex-1 min-w-0 ${
                        isSenior ? 'min-h-[48px] text-base' : 'min-h-[44px] text-sm'
                      } px-3.5 rounded-xl bg-[#FAF9F6] border border-[#DDD3C4] focus:border-[#C84B1B] focus:outline-none font-bold text-[#231F1C] uppercase tracking-wide tabular-nums`}
                    />
                    <button
                      type="submit"
                      disabled={searchingDirect}
                      className={`${
                        isSenior ? 'min-h-[48px] px-4 text-sm' : 'min-h-[44px] px-3.5 text-xs'
                      } rounded-xl bg-[#C84B1B] hover:bg-[#B24015] text-white font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0`}
                    >
                      {searchingDirect ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Search className="w-4 h-4 shrink-0" />
                          <span>Tìm</span>
                        </>
                      )}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleSearchPhone} className="flex items-center gap-2">
                    <input
                      type="tel"
                      inputMode="tel"
                      value={searchPhone}
                      onChange={(e) => {
                        setSearchPhone(e.target.value);
                        if (searchError) setSearchError(null);
                      }}
                      placeholder={
                        isDemo
                          ? 'Thử 0987 456 123 (Cháu Vy)'
                          : 'Nhập SĐT (VD: 0909 123 456)'
                      }
                      className={`flex-1 min-w-0 ${
                        isSenior ? 'min-h-[48px] text-base' : 'min-h-[44px] text-sm'
                      } px-3.5 rounded-xl bg-[#FAF9F6] border border-[#DDD3C4] focus:border-[#C84B1B] focus:outline-none font-bold text-[#231F1C] tabular-nums`}
                    />
                    <button
                      type="submit"
                      disabled={searchingDirect}
                      className={`${
                        isSenior ? 'min-h-[48px] px-4 text-sm' : 'min-h-[44px] px-3.5 text-xs'
                      } rounded-xl bg-[#C84B1B] hover:bg-[#B24015] text-white font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0`}
                    >
                      {searchingDirect ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <>
                          <Search className="w-4 h-4 shrink-0" />
                          <span>Tìm</span>
                        </>
                      )}
                    </button>
                  </form>
                )}

                {searchError && (
                  <p className="text-xs font-semibold text-[#D32F2F]">{searchError}</p>
                )}

                {/* Quick demo helpers */}
                {isDemo && !searchResult && (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <span className="text-[11px] font-semibold text-[#615A52]">Thử nhanh:</span>
                    {lookupMode === 'invite'
                      ? [
                          { label: 'Bà Hoa · AN-HOA77 (Ẩn SĐT)', val: 'AN-HOA77' },
                          { label: 'Cháu Vy · AN-VY987', val: 'AN-VY987' },
                        ].map((sample) => (
                          <button
                            key={sample.val}
                            type="button"
                            onClick={() => setSearchInviteCode(sample.val)}
                            className="px-2.5 py-1 rounded-lg bg-[#F5EFE6] hover:bg-[#EAE1D3] text-[11px] font-bold text-[#5A4B3B] tabular-nums transition-colors"
                          >
                            {sample.label}
                          </button>
                        ))
                      : [
                          { label: 'Cháu Vy (0987 456 123)', val: '0987456123' },
                          { label: 'Bà Hoa (Ẩn tìm SĐT)', val: '0938221199' },
                        ].map((sample) => (
                          <button
                            key={sample.val}
                            type="button"
                            onClick={() => setSearchPhone(sample.val)}
                            className="px-2.5 py-1 rounded-lg bg-[#F5EFE6] hover:bg-[#EAE1D3] text-[11px] font-bold text-[#5A4B3B] tabular-nums transition-colors"
                          >
                            {sample.label}
                          </button>
                        ))}
                  </div>
                )}

                {/* Lookup Result */}
                {searchResult && (
                  <div className="pt-2 border-t border-[#EFEAE2]">
                    {searchResult.status === 'self' && (
                      <p className="text-xs font-semibold text-[#615A52]">
                        {searchResult.channel === 'invite_code'
                          ? 'Đây là mã mời của chính tài khoản bạn.'
                          : 'Đây là số điện thoại đang gắn với tài khoản của chính bạn.'}
                      </p>
                    )}

                    {searchResult.status === 'not_found' && (
                      <div className="rounded-xl bg-[#FAF7F2] border border-[#E6DDD0] p-3 space-y-2">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#231F1C]">
                              {searchResult.channel === 'invite_code'
                                ? `Không tìm thấy mã ${searchResult.searchedRaw}`
                                : `Không tìm thấy ${searchResult.searchedRaw} qua SĐT`}
                            </p>
                            <p className="text-[11px] text-[#615A52] mt-0.5 leading-relaxed">
                              {searchResult.channel === 'invite_code'
                                ? 'Hãy kiểm tra lại mã mới nhất vì chủ tài khoản có thể vừa đổi mã để bảo mật.'
                                : 'Người này chưa dùng An Niên hoặc đang bật chế độ "Chỉ Mã mời & QR" để ẩn SĐT khỏi tìm kiếm.'}
                            </p>
                          </div>
                          {searchResult.channel === 'phone_greeting' && (
                            <button
                              type="button"
                              onClick={() => void handleCopyInvite(searchResult.searchedRaw)}
                              className="min-h-[38px] px-2.5 rounded-xl bg-white hover:bg-[#F3EFE8] border border-[#DDD3C4] text-[11px] font-extrabold text-[#231F1C] flex items-center gap-1 whitespace-nowrap shrink-0"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Mời tải</span>
                            </button>
                          )}
                        </div>
                        {searchResult.channel === 'phone_greeting' && (
                          <button
                            type="button"
                            onClick={() => {
                              setLookupMode('invite');
                              setSearchResult(null);
                            }}
                            className="text-xs font-extrabold text-[#C84B1B] hover:underline"
                          >
                            Chuyển sang kết bạn bằng Mã mời / QR →
                          </button>
                        )}
                      </div>
                    )}

                    {searchResult.status === 'found' && searchResult.user && (() => {
                      const foundUser = searchResult.user;
                      const live = resolveLiveStatus(
                        foundUser.uid,
                        foundUser.connectionStatus,
                        foundUser.connectionId
                      );
                      return (
                        <div className="rounded-2xl bg-[#FAF6F0] border border-[#E2D6C5] p-3.5 space-y-3">
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0">
                              <p
                                className={`${
                                  isSenior ? 'text-base' : 'text-sm'
                                } font-extrabold text-[#231F1C] truncate`}
                              >
                                {foundUser.displayName}
                              </p>
                              <p className="text-xs font-semibold text-[#615A52] mt-0.5 tabular-nums">
                                {formatRoleLabel(foundUser.role)} ·{' '}
                                {searchResult.channel === 'invite_code'
                                  ? 'Tìm qua Mã mời an toàn (Ẩn SĐT)'
                                  : foundUser.maskedPhone}
                              </p>
                            </div>
                            <span className="text-[11px] font-extrabold text-[#2E7D32] whitespace-nowrap shrink-0">
                              Đang dùng An Niên
                            </span>
                          </div>

                          {live.status === 'none' && (
                            <div className="space-y-2.5">
                              <div className="flex flex-wrap gap-1.5">
                                {RELATION_PRESETS.map((rel) => (
                                  <button
                                    key={rel}
                                    type="button"
                                    onClick={() => setSelectedRelation(rel)}
                                    className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                                      selectedRelation === rel
                                        ? 'bg-[#231F1C] text-white'
                                        : 'bg-white border border-[#E2D6C5] text-[#5A5248] hover:bg-[#F3ECE2]'
                                    }`}
                                  >
                                    {rel}
                                  </button>
                                ))}
                              </div>

                              {/* Friendly relationship intro greeting */}
                              <div className="space-y-1.5">
                                <label className="text-[11px] font-extrabold text-[#5A5248] flex items-center gap-1">
                                  <MessageSquareHeart className="w-3.5 h-3.5 text-[#C84B1B]" />
                                  <span>Lời chào giới thiệu (giúp đối phương yên tâm nhận ra bạn)</span>
                                </label>
                                <div className="flex flex-wrap gap-1">
                                  {FRIEND_GREETING_PRESETS.map((preset, idx) => (
                                    <button
                                      key={idx}
                                      type="button"
                                      onClick={() => setIntroGreeting(preset)}
                                      className="px-2 py-1 rounded-lg bg-white hover:bg-[#FFF5EC] border border-[#E2D6C5] text-[11px] font-semibold text-[#5A4B3B]"
                                    >
                                      Gợi ý {idx + 1}
                                    </button>
                                  ))}
                                </div>
                                <input
                                  type="text"
                                  value={introGreeting}
                                  onChange={(e) => setIntroGreeting(e.target.value)}
                                  placeholder="VD: Chào cô Hoa, cháu là Bửu - con trai Ông Sơn ở Quận 3 ạ!"
                                  className="w-full min-h-[40px] rounded-xl bg-white border border-[#DDD3C4] focus:border-[#C84B1B] focus:outline-none px-3 text-xs text-[#231F1C]"
                                />
                              </div>

                              <button
                                type="button"
                                disabled={sendingUid === foundUser.uid}
                                onClick={() =>
                                  void handleSendRequest(foundUser, selectedRelation, {
                                    introGreeting: introGreeting.trim(),
                                    connectionChannel: searchResult.channel,
                                  })
                                }
                                className={`w-full ${
                                  isSenior ? 'min-h-[48px] text-sm' : 'min-h-[44px] text-xs'
                                } rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white font-extrabold flex items-center justify-center gap-2 whitespace-nowrap`}
                              >
                                {sendingUid === foundUser.uid ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <>
                                    <UserPlus className="w-4 h-4 shrink-0" />
                                    <span>Gửi lời mời kết bạn ({selectedRelation})</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {live.status === 'outgoing_pending' && (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="text-xs font-bold text-[#B08347]">
                                Đã gửi lời mời · Đang chờ xác nhận
                              </span>
                              {live.connectionId && (
                                <button
                                  type="button"
                                  disabled={respondingId === live.connectionId}
                                  onClick={() =>
                                    void handleRespond(live.connectionId!, 'cancel')
                                  }
                                  className="min-h-[36px] px-3 rounded-lg bg-white border border-[#DDD3C4] text-xs font-bold text-[#615A52]"
                                >
                                  Hủy lời mời
                                </button>
                              )}
                            </div>
                          )}

                          {live.status === 'incoming_pending' && live.connectionId && (
                            <button
                              type="button"
                              disabled={respondingId === live.connectionId}
                              onClick={() =>
                                void handleRespond(live.connectionId!, 'accept')
                              }
                              className="w-full min-h-[44px] rounded-xl bg-[#2E7D32] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                            >
                              <Check className="w-4 h-4" />
                              <span>Người này đã gửi lời mời · Chấp nhận ngay</span>
                            </button>
                          )}

                          {live.status === 'accepted' && (
                            <p className="text-xs font-extrabold text-[#2E7D32] flex items-center gap-1.5">
                              <UserCheck className="w-4 h-4" />
                              <span>Hai bạn đã kết nối trong danh sách Bạn bè</span>
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )}
              </section>

              {/* 2. My Phone Number Card (Optional when using Invite Code / QR) */}
              <section className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Smartphone className="w-4 h-4 text-[#C84B1B] shrink-0" />
                    <h3
                      className={`${
                        isSenior ? 'text-sm' : 'text-xs'
                      } font-extrabold text-[#231F1C] truncate`}
                    >
                      Số điện thoại của bạn trên An Niên
                    </h3>
                  </div>
                  {myPhoneNumber && !editingMyPhone && (
                    <button
                      type="button"
                      onClick={() => {
                        setMyPhoneDraft(formatPhoneDisplay(myPhoneNumber));
                        setEditingMyPhone(true);
                        setMyPhoneError(null);
                      }}
                      className="min-h-[34px] px-2.5 rounded-lg bg-[#F5F0E8] hover:bg-[#EAE2D6] text-[#231F1C] text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Đổi số</span>
                    </button>
                  )}
                </div>

                {!editingMyPhone && myPhoneNumber ? (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <div>
                      <p
                        className={`${
                          isSenior ? 'text-lg' : 'text-base'
                        } font-extrabold text-[#231F1C] tabular-nums tracking-tight`}
                      >
                        {formatPhoneDisplay(myPhoneNumber)}
                      </p>
                      <p className="text-[11px] text-[#2E7D32] font-semibold mt-0.5">
                        {connectionPrivacyMode === 'balanced_greeting'
                          ? 'Người thân có số này trong danh bạ sẽ tìm thấy bạn kèm lời chào'
                          : 'SĐT đang được ẩn khỏi tìm kiếm lạ · Chỉ kết nối qua Mã mời / QR'}
                      </p>
                    </div>
                    <CheckCircle2 className="w-5 h-5 text-[#2E7D32] shrink-0" />
                  </div>
                ) : (
                  <form onSubmit={handleSaveMyPhone} className="space-y-2">
                    <p className="text-[11px] text-[#615A52] leading-relaxed">
                      Lưu số điện thoại (không bắt buộc nếu bạn chỉ muốn kết bạn qua Mã mời / QR).
                    </p>
                    <div className="flex items-center gap-2">
                      <input
                        type="tel"
                        inputMode="tel"
                        value={myPhoneDraft}
                        onChange={(e) => setMyPhoneDraft(e.target.value)}
                        placeholder="Ví dụ: 0909 123 456"
                        className={`flex-1 min-w-0 ${
                          isSenior ? 'min-h-[48px] text-base' : 'min-h-[44px] text-sm'
                        } px-3.5 rounded-xl bg-[#FAF9F6] border border-[#DDD3C4] focus:border-[#C84B1B] focus:outline-none font-bold text-[#231F1C] tabular-nums`}
                      />
                      <button
                        type="submit"
                        disabled={savingMyPhone}
                        className={`${
                          isSenior ? 'min-h-[48px] px-4 text-sm' : 'min-h-[44px] px-3.5 text-xs'
                        } rounded-xl bg-[#231F1C] hover:bg-[#3A332E] text-white font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0`}
                      >
                        {savingMyPhone ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <span>Lưu SĐT</span>
                        )}
                      </button>
                    </div>
                    {myPhoneError && (
                      <p className="text-xs font-semibold text-[#D32F2F]">{myPhoneError}</p>
                    )}
                    {myPhoneNumber && (
                      <button
                        type="button"
                        onClick={() => setEditingMyPhone(false)}
                        className="text-xs font-bold text-[#615A52] underline"
                      >
                        Hủy thay đổi
                      </button>
                    )}
                  </form>
                )}
              </section>

              {/* 3. Phonebook Contact Discovery (Direct Mobile Picker + .vcf + Quick Checklist/Paste) */}
              <section className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <BookUser className="w-4 h-4 text-[#C84B1B] shrink-0" />
                    <h3
                      className={`${
                        isSenior ? 'text-base' : 'text-sm'
                      } font-extrabold text-[#231F1C]`}
                    >
                      Gợi ý kết bạn từ danh bạ điện thoại
                    </h3>
                  </div>
                  <p className="text-[11px] text-[#615A52] leading-relaxed">
                    Chọn liên hệ trực tiếp trên điện thoại, tải tệp danh bạ (.vcf) hoặc dán danh sách SĐT để tìm người đang dùng An Niên.
                  </p>
                </div>

                {/* 3 Direct Action Controls */}
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    disabled={matchingContacts}
                    onClick={() => void handleOpenNativeContacts()}
                    className={`w-full ${
                      isSenior ? 'min-h-[50px] text-sm' : 'min-h-[46px] text-xs'
                    } px-3.5 rounded-xl bg-[#231F1C] hover:bg-[#3A332E] text-white font-extrabold flex items-center justify-center gap-2 whitespace-nowrap`}
                  >
                    <BookUser className="w-4 h-4 text-[#F5C689] shrink-0" />
                    <span>
                      {hasNativeContactPicker
                        ? 'Mở trực tiếp danh bạ trên điện thoại'
                        : 'Mở danh bạ điện thoại / Chọn liên hệ'}
                    </span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => vcfInputRef.current?.click()}
                      className={`${
                        isSenior ? 'min-h-[46px] text-xs' : 'min-h-[42px] text-xs'
                      } px-3 rounded-xl bg-[#FAF5ED] hover:bg-[#F1E7D8] border border-[#E2D6C5] text-[#231F1C] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap`}
                    >
                      <FileUp className="w-4 h-4 text-[#B08347] shrink-0" />
                      <span>Tệp danh bạ (.vcf)</span>
                    </button>
                    <input
                      ref={vcfInputRef}
                      type="file"
                      accept=".vcf,text/vcard,text/x-vcard"
                      onChange={handleVcfFileChange}
                      className="hidden"
                    />

                    <button
                      type="button"
                      onClick={() => setShowManualPanel((prev) => !prev)}
                      className={`${
                        isSenior ? 'min-h-[46px] text-xs' : 'min-h-[42px] text-xs'
                      } px-3 rounded-xl bg-white hover:bg-[#FAF7F2] border border-[#E2D6C5] text-[#231F1C] font-bold flex items-center justify-center gap-1.5 whitespace-nowrap`}
                    >
                      <span>Nhập & Chọn SĐT</span>
                      {showManualPanel ? (
                        <ChevronUp className="w-4 h-4 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      )}
                    </button>
                  </div>
                </div>

                {contactHint && (
                  <p className="text-[11px] font-semibold text-[#8A5A2B] bg-[#FFF8EE] border border-[#F0DEC4] rounded-xl px-3 py-2 leading-relaxed">
                    {contactHint}
                  </p>
                )}

                {/* Manual Paste + Selectable Contacts Checklist */}
                {showManualPanel && (
                  <div className="pt-2 border-t border-[#EFEAE2] space-y-3">
                    {/* Paste / Type phone list */}
                    <div className="space-y-1.5">
                      <label className="text-[11px] font-extrabold text-[#615A52] block">
                        Nhập hoặc dán nhiều số từ danh bạ (mỗi dòng 1 liên hệ)
                      </label>
                      <textarea
                        rows={2}
                        value={pastedText}
                        onChange={(e) => setPastedText(e.target.value)}
                        placeholder={'Ví dụ:\nChú Hùng - 0912 678 456\nCháu Vy - 0987 456 123'}
                        className="w-full rounded-xl bg-[#FAF9F6] border border-[#DDD3C4] focus:border-[#C84B1B] focus:outline-none px-3 py-2 text-xs text-[#231F1C] font-medium resize-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddPastedNumbers}
                        disabled={!pastedText.trim()}
                        className="min-h-[38px] px-3 rounded-xl bg-[#F3EFE8] hover:bg-[#E7DFD2] disabled:opacity-50 text-[#231F1C] text-xs font-extrabold whitespace-nowrap"
                      >
                        Thêm vào danh sách chọn
                      </button>
                    </div>

                    {/* Selectable Contact Checklist */}
                    {pickerContacts.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold text-[#231F1C] tabular-nums">
                            Chọn liên hệ đối chiếu ({selectedContactList.length}/{pickerContacts.length})
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextVal = !allChecked;
                              const next: Record<string, boolean> = {};
                              pickerContacts.forEach((c) => {
                                next[c.normalizedPhone] = nextVal;
                              });
                              setSelectedPhones(next);
                            }}
                            className="text-xs font-bold text-[#C84B1B] hover:underline whitespace-nowrap"
                          >
                            {allChecked ? 'Bỏ chọn tất cả' : 'Chọn tất cả'}
                          </button>
                        </div>

                        <div className="max-h-48 overflow-y-auto no-scrollbar divide-y divide-[#F0EAE0] rounded-xl border border-[#EAE2D6] bg-[#FAF9F6]">
                          {pickerContacts.map((c) => {
                            const checked = Boolean(selectedPhones[c.normalizedPhone]);
                            return (
                              <label
                                key={c.normalizedPhone}
                                className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-white transition-colors"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() =>
                                    setSelectedPhones((prev) => ({
                                      ...prev,
                                      [c.normalizedPhone]: !prev[c.normalizedPhone],
                                    }))
                                  }
                                  className="w-4 h-4 accent-[#C84B1B] rounded shrink-0"
                                />
                                <div className="min-w-0 flex-1">
                                  <p className="text-xs font-bold text-[#231F1C] truncate">
                                    {c.name}
                                  </p>
                                  <p className="text-[11px] text-[#615A52] tabular-nums">
                                    {c.phone}
                                  </p>
                                </div>
                              </label>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          disabled={matchingContacts || selectedContactList.length === 0}
                          onClick={() => void handleMatchSelectedContacts()}
                          className={`w-full ${
                            isSenior ? 'min-h-[48px] text-sm' : 'min-h-[44px] text-xs'
                          } rounded-xl bg-[#C84B1B] hover:bg-[#B24015] disabled:opacity-50 text-white font-extrabold flex items-center justify-center gap-2 whitespace-nowrap`}
                        >
                          {matchingContacts ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <Search className="w-4 h-4 shrink-0" />
                              <span className="tabular-nums">
                                Đối chiếu {selectedContactList.length} liên hệ với An Niên
                              </span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Matched Contact Results */}
                {matchedResults && (
                  <div className="pt-3 border-t border-[#EAE2D6] space-y-3">
                    {/* Group A: Already using An Niên */}
                    <div className="space-y-2">
                      <p className="text-xs font-extrabold text-[#2E7D32] tabular-nums">
                        Đang dùng An Niên ({onAppMatches.length})
                      </p>

                      {onAppMatches.length === 0 ? (
                        <p className="text-xs text-[#615A52]">
                          Chưa có liên hệ nào trong danh sách vừa quét đăng ký số điện thoại trên An Niên.
                        </p>
                      ) : (
                        <div className="divide-y divide-[#EFEAE2] rounded-xl border border-[#DCE8DC] bg-[#F7FBF7] overflow-hidden">
                          {onAppMatches.map((item) => {
                            const appUser = item.appUser!;
                            const live = resolveLiveStatus(
                              appUser.uid,
                              appUser.connectionStatus,
                              appUser.connectionId
                            );
                            return (
                              <div
                                key={item.normalizedPhone}
                                className="p-3 flex items-center justify-between gap-2.5"
                              >
                                <div className="min-w-0">
                                  <p
                                    className={`${
                                      isSenior ? 'text-sm' : 'text-xs'
                                    } font-extrabold text-[#231F1C] truncate`}
                                  >
                                    {appUser.displayName}
                                  </p>
                                  <p className="text-[11px] text-[#5A5248] truncate mt-0.5 tabular-nums">
                                    Danh bạ: {item.contactName} · {formatRoleLabel(appUser.role)}
                                  </p>
                                  <p className="text-[11px] text-[#615A52] tabular-nums">
                                    {appUser.maskedPhone}
                                  </p>
                                </div>

                                <div className="shrink-0">
                                  {live.status === 'none' && (
                                    <button
                                      type="button"
                                      disabled={sendingUid === appUser.uid}
                                      onClick={() =>
                                        void handleSendRequest(appUser, 'Người thân', {
                                          introGreeting:
                                            'Chào người thân, mình tìm thấy bạn từ danh bạ trên An Niên!',
                                          connectionChannel: 'phone_greeting',
                                        })
                                      }
                                      className="min-h-[38px] px-3 rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white text-xs font-extrabold flex items-center gap-1 whitespace-nowrap"
                                    >
                                      {sendingUid === appUser.uid ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <>
                                          <UserPlus className="w-3.5 h-3.5" />
                                          <span>Kết bạn</span>
                                        </>
                                      )}
                                    </button>
                                  )}
                                  {live.status === 'outgoing_pending' && (
                                    <span className="text-[11px] font-extrabold text-[#B08347] whitespace-nowrap">
                                      Đã gửi lời mời
                                    </span>
                                  )}
                                  {live.status === 'incoming_pending' && live.connectionId && (
                                    <button
                                      type="button"
                                      disabled={respondingId === live.connectionId}
                                      onClick={() =>
                                        void handleRespond(live.connectionId!, 'accept')
                                      }
                                      className="min-h-[38px] px-3 rounded-xl bg-[#231F1C] text-white text-xs font-extrabold whitespace-nowrap"
                                    >
                                      Đồng ý
                                    </button>
                                  )}
                                  {live.status === 'accepted' && (
                                    <span className="text-[11px] font-extrabold text-[#2E7D32] flex items-center gap-1 whitespace-nowrap">
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Bạn bè</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Group B: Not yet on An Niên */}
                    {notOnAppMatches.length > 0 && (
                      <div className="space-y-1.5">
                        <p className="text-xs font-extrabold text-[#615A52] tabular-nums">
                          Chưa dùng An Niên ({notOnAppMatches.length})
                        </p>
                        <div className="divide-y divide-[#EFEAE2] rounded-xl border border-[#EAE2D6] bg-[#FAF9F6] overflow-hidden">
                          {notOnAppMatches.map((item) => (
                            <div
                              key={item.normalizedPhone}
                              className="px-3 py-2.5 flex items-center justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-[#231F1C] truncate">
                                  {item.contactName}
                                </p>
                                <p className="text-[11px] text-[#615A52] tabular-nums">
                                  {item.formattedPhone}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopyInvite(item.contactName)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-white hover:bg-[#F3EFE8] border border-[#DDD3C4] text-[11px] font-extrabold text-[#231F1C] flex items-center gap-1 whitespace-nowrap shrink-0"
                              >
                                <Copy className="w-3 h-3" />
                                <span>Mời tải</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <p className="text-[11px] text-[#615A52] flex items-start gap-1.5 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#2E7D32] shrink-0 mt-0.5" />
                  <span>
                    An Niên chỉ dùng số điện thoại bạn chọn để đối chiếu tài khoản đang dùng ứng dụng, không lưu danh bạ máy lên máy chủ.
                  </span>
                </p>
              </section>
            </>
          )}

          {/* =============================================================== */}
          {/* TAB 2: INCOMING & OUTGOING REQUESTS                             */}
          {/* =============================================================== */}
          {tab === 'requests' && (
            <div className="space-y-4">
              {/* Incoming */}
              <section className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#615A52] tabular-nums">
                  Lời mời kết bạn đến ({incomingRequests.length})
                </h3>
                {incomingRequests.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-[#E6DDD0] p-5 text-center space-y-1">
                    <p className="text-sm font-extrabold text-[#231F1C]">
                      Chưa có lời mời mới
                    </p>
                    <p className="text-xs text-[#615A52]">
                      Khi người thân tìm số của bạn và gửi kết nối, lời mời sẽ hiện ngay tại đây.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {incomingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="bg-white rounded-2xl border border-[#E6DDD0] p-3.5 space-y-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <p
                            className={`${
                              isSenior ? 'text-base' : 'text-sm'
                            } font-extrabold text-[#231F1C] truncate`}
                          >
                            {req.displayName}
                          </p>
                          <p className="text-xs text-[#615A52] tabular-nums">
                            {req.relationLabel} · {formatRoleLabel(req.role)} ·{' '}
                            {req.connectionChannel === 'invite_code'
                              ? formatChannelLabel(req.connectionChannel)
                              : `${req.maskedPhone} · ${formatChannelLabel(req.connectionChannel)}`}
                          </p>
                          {req.introGreeting && (
                            <p className="rounded-xl bg-[#FAF7F2] border border-[#E6DDD0] px-3 py-2 text-xs text-[#3F3933] leading-relaxed">
                              “{req.introGreeting}”
                            </p>
                          )}
                          <p className="text-[11px] text-[#8A7152]">{req.createdAtLabel}</p>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={respondingId === req.id}
                            onClick={() => void handleRespond(req.id, 'accept')}
                            className={`${
                              isSenior ? 'min-h-[48px] text-sm' : 'min-h-[42px] text-xs'
                            } rounded-xl bg-[#2E7D32] hover:bg-[#256628] text-white font-extrabold flex items-center justify-center gap-1.5 whitespace-nowrap`}
                          >
                            {respondingId === req.id ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <>
                                <Check className="w-4 h-4" />
                                <span>Chấp nhận</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={respondingId === req.id}
                            onClick={() => void handleRespond(req.id, 'decline')}
                            className={`${
                              isSenior ? 'min-h-[48px] text-sm' : 'min-h-[42px] text-xs'
                            } rounded-xl bg-[#F3EFE8] hover:bg-[#EAE2D6] text-[#5A5248] font-bold whitespace-nowrap`}
                          >
                            Từ chối
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Outgoing */}
              <section className="space-y-2">
                <h3 className="text-xs font-extrabold text-[#615A52] tabular-nums">
                  Lời mời bạn đã gửi ({outgoingRequests.length})
                </h3>
                {outgoingRequests.length === 0 ? (
                  <p className="text-xs text-[#615A52] bg-white rounded-2xl border border-[#E6DDD0] p-4 text-center">
                    {totalPendingCount === 0
                      ? 'Bạn chưa gửi lời mời kết bạn nào.'
                      : 'Không có lời mời nào đang chờ đối phương xác nhận.'}
                  </p>
                ) : (
                  <div className="divide-y divide-[#EFEAE2] bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
                    {outgoingRequests.map((req) => (
                      <div
                        key={req.id}
                        className="p-3.5 flex items-start justify-between gap-2.5"
                      >
                        <div className="min-w-0 space-y-1">
                          <p className="text-sm font-extrabold text-[#231F1C] truncate">
                            {req.displayName}
                          </p>
                          <p className="text-xs text-[#615A52] tabular-nums">
                            {req.relationLabel} · {formatChannelLabel(req.connectionChannel)}
                          </p>
                          {req.introGreeting && (
                            <p className="text-[11px] text-[#4A433C] italic">
                              “{req.introGreeting}”
                            </p>
                          )}
                          <p className="text-[11px] text-[#B08347] font-semibold">
                            Đang chờ đồng ý · {req.createdAtLabel}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={respondingId === req.id}
                          onClick={() => void handleRespond(req.id, 'cancel')}
                          className="min-h-[38px] px-3 rounded-xl bg-[#F3EFE8] hover:bg-[#EAE2D6] text-xs font-bold text-[#615A52] whitespace-nowrap shrink-0"
                        >
                          Hủy lời mời
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* =============================================================== */}
          {/* TAB 3: ACCEPTED FRIENDS & FAMILY                                */}
          {/* =============================================================== */}
          {tab === 'friends' && (
            <div className="space-y-3">
              {friends.length === 0 ? (
                <div className="bg-white rounded-2xl border border-[#E6DDD0] p-6 text-center space-y-2">
                  <Users className="w-8 h-8 text-[#B08347] mx-auto" />
                  <p className="text-sm font-extrabold text-[#231F1C]">
                    Chưa có kết nối gia đình & bạn bè
                  </p>
                  <p className="text-xs text-[#615A52]">
                    Nhập số điện thoại hoặc mở danh bạ để kết nối với người thân đang dùng An Niên.
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('discover')}
                    className="min-h-[42px] px-4 rounded-xl bg-[#231F1C] text-white text-xs font-extrabold mt-1"
                  >
                    Tìm bằng số điện thoại
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#EFEAE2] bg-white rounded-2xl border border-[#E6DDD0] overflow-hidden">
                  {friends.map((friend) => {
                    const cleanDigits = friend.phoneNumber.replace(/\D/g, '');
                    const isConfirming = confirmRemoveId === friend.id;
                    return (
                      <div key={friend.id} className="p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="min-w-0">
                            <p
                              className={`${
                                isSenior ? 'text-base' : 'text-sm'
                              } font-extrabold text-[#231F1C] truncate`}
                            >
                              {friend.displayName}
                            </p>
                            <p className="text-xs text-[#615A52] mt-0.5">
                              {friend.relationLabel} · {formatRoleLabel(friend.role)} ·{' '}
                              {formatChannelLabel(friend.connectionChannel)}
                            </p>
                            {friend.phoneNumber && (
                              <p className="text-xs font-bold text-[#231F1C] tabular-nums mt-1">
                                {formatPhoneDisplay(friend.phoneNumber)}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {cleanDigits.length >= 9 && (
                              <a
                                href={`tel:${cleanDigits}`}
                                className="min-h-[40px] px-3 rounded-xl bg-[#EEF7EF] hover:bg-[#E0F1E2] text-[#2E7D32] text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap"
                              >
                                <Phone className="w-3.5 h-3.5 shrink-0" />
                                <span>Gọi</span>
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmRemoveId(isConfirming ? null : friend.id)
                              }
                              aria-label={`Hủy kết nối với ${friend.displayName}`}
                              className="min-w-[40px] min-h-[40px] rounded-xl bg-[#F5F0E8] hover:bg-[#FDECEC] text-[#615A52] hover:text-[#D32F2F] flex items-center justify-center transition-colors"
                            >
                              <UserMinus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {isConfirming && (
                          <div className="rounded-xl bg-[#FDF2F2] border border-[#D32F2F]/20 p-2.5 flex items-center justify-between gap-2">
                            <p className="text-xs font-semibold text-[#A62121]">
                              Hủy kết nối với {friend.displayName}?
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(null)}
                                className="min-h-[34px] px-2.5 rounded-lg bg-white text-xs font-bold text-[#5A5248]"
                              >
                                Giữ lại
                              </button>
                              <button
                                type="button"
                                disabled={respondingId === friend.id}
                                onClick={() => void handleRespond(friend.id, 'remove')}
                                className="min-h-[34px] px-2.5 rounded-lg bg-[#D32F2F] text-white text-xs font-extrabold"
                              >
                                Hủy kết nối
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </AnimatedTabPanel>
      </div>
    </AnimatedBottomSheet>
  );
};
