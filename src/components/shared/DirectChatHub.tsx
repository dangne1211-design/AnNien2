import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCheck,
  ChevronLeft,
  Copy,
  ImagePlus,
  Loader2,
  MessageCircle,
  Mic,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Smartphone,
  Square,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useAnNhien } from '../../context/AnNhienContext';
import { ASSETS } from '../../data/initialData';
import {
  blobToChatAudioDataUrl,
  compressChatImageFile,
  ensureSharedAccountConversationFs,
  ensureTwoAccountConversationFs,
  formatShortClock,
  getOrCreateDeviceId,
  getSavedSharedPersona,
  isPresenceCurrentlyOnline,
  lookupChatUserFs,
  matchGoogleContactsFs,
  saveSharedPersona,
  sendDirectMessageFs,
  subscribeConversationMessagesFs,
  subscribeConversationPresenceFs,
  upsertDirectPresenceFs,
  type SharedDevicePersona,
} from '../../lib/directChatRepo';
import { formatFriendlyFirestoreError } from '../../lib/firebase';
import { fetchGoogleContacts } from '../../lib/googleContacts';
import {
  DirectConversation,
  DirectMessage,
  DirectPresence,
  MatchedGoogleContact,
  UserRole,
} from '../../types/annhien';
import { SafeImage } from '../SafeImage';
import { AnimatedBottomSheet, MotionWaveBars } from './AnNienMotion';
import { getNameInitials } from './AvatarEditorPanel';

interface DirectChatHubProps {
  currentRole: UserRole;
  /** Optional override for senior night theme */
  isNightTheme?: boolean;
}

const SENIOR_QUICK_REPLIES = [
  'Ông/Bà uống thuốc rồi',
  'Con ăn cơm chưa?',
  'Gọi lại cho ông/bà nhé',
  'Hôm nay ông/bà khỏe lắm',
];

const ROLE_LABELS: Record<UserRole, string> = {
  senior: 'Người cao tuổi',
  family: 'Con cháu',
  volunteer: 'CTV Đồng hành',
  admin: 'Quản trị viên',
};

function formatSecClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(safe / 60)).padStart(2, '0');
  const ss = String(safe % 60).padStart(2, '0');
  return `${mm}:${ss}`;
}

function buildDemoConversations(): DirectConversation[] {
  const now = Date.now();
  return [
    {
      id: 'demo_shared_family',
      kind: 'shared_account',
      ownerId: 'demo_user',
      participantUids: ['demo_user'],
      title: 'Phòng Gia đình (Chung 1 tài khoản)',
      participantAUid: 'demo_user',
      participantAName: 'Gia đình Ông Sơn',
      participantAAvatar: ASSETS.avatarBuu,
      participantARole: 'family',
      participantBUid: '',
      participantBName: '',
      participantBAvatar: '',
      participantBRole: '',
      lastMessageText: 'Bố ơi hôm nay bố nhớ uống thuốc huyết áp buổi sáng nha!',
      lastMessageType: 'text',
      lastMessageSenderUid: 'demo_user',
      lastMessageSenderPersona: 'family',
      lastMessageSenderName: 'Con cháu (Anh Bửu)',
      lastMessageAtLabel: formatShortClock(new Date(now - 5 * 60_000)),
      lastMessageAtMs: now - 5 * 60_000,
    },
    {
      id: 'demo_pair_ctv',
      kind: 'two_accounts',
      ownerId: 'demo_user',
      participantUids: ['demo_user', 'demo_ctv_minhanh'],
      title: 'Nguyễn Minh Anh',
      participantAUid: 'demo_user',
      participantAName: 'Gia đình Ông Sơn',
      participantAAvatar: ASSETS.avatarBuu,
      participantARole: 'family',
      participantBUid: 'demo_ctv_minhanh',
      participantBName: 'Nguyễn Minh Anh (CTV)',
      participantBAvatar: ASSETS.companionMinhAnh,
      participantBRole: 'volunteer',
      lastMessageText: 'Cháu đã tới công viên Tao Đàn cùng Ông, tinh thần Ông rất vui ạ.',
      lastMessageType: 'text',
      lastMessageSenderUid: 'demo_ctv_minhanh',
      lastMessageSenderPersona: 'volunteer',
      lastMessageSenderName: 'Nguyễn Minh Anh',
      lastMessageAtLabel: formatShortClock(new Date(now - 24 * 60_000)),
      lastMessageAtMs: now - 24 * 60_000,
    },
  ];
}

function buildDemoMessages(): Record<string, DirectMessage[]> {
  const now = Date.now();
  return {
    demo_shared_family: [
      {
        id: 'demo_m1',
        conversationId: 'demo_shared_family',
        participantUids: ['demo_user'],
        senderUid: 'demo_user',
        senderPersona: 'family',
        senderName: 'Con cháu (Anh Bửu)',
        senderAvatar: ASSETS.avatarBuu,
        senderDeviceId: 'dev_family_demo',
        messageType: 'text',
        textContent: 'Chào buổi sáng bố! Hôm nay trời mát, bố đã ăn sáng chưa ạ?',
        imageUrl: '',
        audioUrl: '',
        voiceDurationSec: 0,
        createdAtLabel: formatShortClock(new Date(now - 18 * 60_000)),
        createdAtMs: now - 18 * 60_000,
      },
      {
        id: 'demo_m2',
        conversationId: 'demo_shared_family',
        participantUids: ['demo_user'],
        senderUid: 'demo_user',
        senderPersona: 'senior',
        senderName: 'Ông Bà (Ông Sơn)',
        senderAvatar: ASSETS.avatarElder,
        senderDeviceId: 'dev_senior_demo',
        messageType: 'text',
        textContent: 'Bố ăn phở gà rồi, uống ấm trà sen ngoài hiên mát lắm con.',
        imageUrl: '',
        audioUrl: '',
        voiceDurationSec: 0,
        createdAtLabel: formatShortClock(new Date(now - 11 * 60_000)),
        createdAtMs: now - 11 * 60_000,
      },
      {
        id: 'demo_m3',
        conversationId: 'demo_shared_family',
        participantUids: ['demo_user'],
        senderUid: 'demo_user',
        senderPersona: 'family',
        senderName: 'Con cháu (Anh Bửu)',
        senderAvatar: ASSETS.avatarBuu,
        senderDeviceId: 'dev_family_demo',
        messageType: 'text',
        textContent: 'Bố ơi hôm nay bố nhớ uống thuốc huyết áp buổi sáng nha!',
        imageUrl: '',
        audioUrl: '',
        voiceDurationSec: 0,
        createdAtLabel: formatShortClock(new Date(now - 5 * 60_000)),
        createdAtMs: now - 5 * 60_000,
      },
    ],
    demo_pair_ctv: [
      {
        id: 'demo_c1',
        conversationId: 'demo_pair_ctv',
        participantUids: ['demo_user', 'demo_ctv_minhanh'],
        senderUid: 'demo_ctv_minhanh',
        senderPersona: 'volunteer',
        senderName: 'Nguyễn Minh Anh',
        senderAvatar: ASSETS.companionMinhAnh,
        senderDeviceId: 'dev_ctv_demo',
        messageType: 'text',
        textContent: 'Cháu đã tới công viên Tao Đàn cùng Ông, tinh thần Ông rất vui ạ.',
        imageUrl: '',
        audioUrl: '',
        voiceDurationSec: 0,
        createdAtLabel: formatShortClock(new Date(now - 24 * 60_000)),
        createdAtMs: now - 24 * 60_000,
      },
    ],
  };
}

const GoogleGIcon: React.FC = () => (
  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"
    />
    <path
      fill="#34A853"
      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.1A11.99 11.99 0 0 0 12 24z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.28A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.28V6.62H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1z"
    />
    <path
      fill="#EA4335"
      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.29 6.62l3.99 3.1c.95-2.85 3.6-4.97 6.72-4.97z"
    />
  </svg>
);

export const DirectChatHub: React.FC<DirectChatHubProps> = ({
  currentRole,
  isNightTheme = false,
}) => {
  const {
    user,
    contactsAccessToken,
    connectGoogleContacts,
    clearContactsAccessToken,
  } = useAuth();
  const {
    appMode,
    isDesktopLayout,
    accountRole,
    userProfile,
    myInviteCode,
    friends,
    directConversations,
    markDirectConversationSeen,
    showToast,
  } = useAnNhien();

  const isRealMode = appMode === 'real' && Boolean(user?.uid);
  const myUid = user?.uid ?? 'demo_user';
  const myRole: UserRole = accountRole ?? currentRole;
  const deviceId = useMemo(() => getOrCreateDeviceId(), []);

  // Local device persona for shared 1-account room
  const [sharedPersona, setSharedPersona] = useState<SharedDevicePersona>(() =>
    getSavedSharedPersona(currentRole)
  );

  const handleSelectSharedPersona = (persona: SharedDevicePersona) => {
    setSharedPersona(persona);
    saveSharedPersona(persona);
    showToast(
      persona === 'senior'
        ? 'Máy này đang dùng vai Ông Bà trong Phòng Gia đình'
        : 'Máy này đang dùng vai Con cháu trong Phòng Gia đình',
      'safe'
    );
  };

  // Demo mode local state (strictly isolated from Firestore)
  const [demoConversations, setDemoConversations] = useState<DirectConversation[]>(() =>
    buildDemoConversations()
  );
  const [demoMessagesByConv, setDemoMessagesByConv] = useState<
    Record<string, DirectMessage[]>
  >(() => buildDemoMessages());

  const conversations = isRealMode ? directConversations : demoConversations;

  const [selectedConvId, setSelectedConvId] = useState<string | null>(() =>
    isDesktopLayout ? (isRealMode ? null : 'demo_shared_family') : null
  );
  const [openingSharedRoom, setOpeningSharedRoom] = useState(false);

  // Lookup by email / phone / invite code
  const [lookupInput, setLookupInput] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Google Contacts picker sheet
  const [contactsSheetOpen, setContactsSheetOpen] = useState(false);
  const [contactsLoading, setContactsLoading] = useState(false);
  const [contactsError, setContactsError] = useState<string | null>(null);
  const [matchedContacts, setMatchedContacts] = useState<MatchedGoogleContact[]>([]);
  const [contactsSearch, setContactsSearch] = useState('');
  const [startingChatUid, setStartingChatUid] = useState<string | null>(null);

  // Active room real-time messages & presence
  const [realMessages, setRealMessages] = useState<DirectMessage[]>([]);
  const [realPresence, setRealPresence] = useState<DirectPresence[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Composer state
  const [textDraft, setTextDraft] = useState('');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [pendingImageUrl, setPendingImageUrl] = useState<string | null>(null);
  const [compressingImage, setCompressingImage] = useState(false);
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  // Voice recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSec, setRecordingSec] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const recordTimerRef = useRef<number | null>(null);
  const recordCancelledRef = useRef(false);

  // Audio playback state
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const playbackAudioRef = useRef<HTMLAudioElement | null>(null);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Tick every 20s to re-evaluate presence freshness
  useEffect(() => {
    const timer = window.setInterval(() => setNowTick(Date.now()), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  // Ensure shared-account room exists in real mode so users always have 1-tap access
  useEffect(() => {
    if (!isRealMode || !user?.uid) return;
    const sharedId = `shared_${user.uid}`;
    const alreadyExists = directConversations.some((c) => c.id === sharedId);
    if (alreadyExists) return;
    let cancelled = false;
    setOpeningSharedRoom(true);
    void ensureSharedAccountConversationFs(user.uid, {
      displayName: userProfile.displayName || user.displayName || 'Gia đình An Niên',
      photoUrl: userProfile.photoUrl || '',
      role: myRole,
    })
      .catch(() => {
        // Non-fatal: user can still tap to create on demand
      })
      .finally(() => {
        if (!cancelled) setOpeningSharedRoom(false);
      });
    return () => {
      cancelled = true;
    };
  }, [isRealMode, user?.uid, user?.displayName, userProfile.displayName, userProfile.photoUrl, myRole, directConversations]);

  // Auto-select first conversation on desktop layout
  useEffect(() => {
    if (isDesktopLayout && !selectedConvId && conversations.length > 0) {
      setSelectedConvId(conversations[0].id);
    }
  }, [isDesktopLayout, selectedConvId, conversations]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) ?? null,
    [conversations, selectedConvId]
  );

  const activeMessages = isRealMode
    ? realMessages
    : activeConversation
      ? (demoMessagesByConv[activeConversation.id] ?? [])
      : [];

  // Determine effective sender persona for the currently open conversation
  const effectivePersona: UserRole =
    activeConversation?.kind === 'shared_account' ? sharedPersona : myRole;

  const isSeniorUi = currentRole === 'senior' || effectivePersona === 'senior';

  const getConversationDisplay = useCallback(
    (conv: DirectConversation) => {
      if (conv.kind === 'shared_account') {
        const otherPersonaLabel =
          sharedPersona === 'senior' ? 'Con cháu' : 'Ông Bà';
        return {
          title: 'Phòng Gia đình',
          subtitle: `Chung 1 tài khoản · Nhắn với ${otherPersonaLabel}`,
          avatar: conv.participantAAvatar || '',
          badgeText: 'Chung 1 tài khoản',
        };
      }
      const isA = conv.participantAUid === myUid;
      const peerName = isA
        ? conv.participantBName || conv.title
        : conv.participantAName || conv.title;
      const peerAvatar = isA ? conv.participantBAvatar : conv.participantAAvatar;
      const peerRole = (isA ? conv.participantBRole : conv.participantARole) || 'family';
      return {
        title: peerName,
        subtitle: ROLE_LABELS[peerRole as UserRole] || 'Thành viên An Niên',
        avatar: peerAvatar,
        badgeText: '2 tài khoản',
      };
    },
    [myUid, sharedPersona]
  );

  // Subscribe to real-time messages & presence for active conversation
  useEffect(() => {
    if (!isRealMode || !activeConversation) {
      setRealMessages([]);
      setRealPresence([]);
      setMessagesLoading(false);
      return;
    }

    setMessagesLoading(true);
    const unsubMsgs = subscribeConversationMessagesFs(
      myUid,
      activeConversation.id,
      (list) => {
        setRealMessages(list);
        setMessagesLoading(false);
      },
      (err) => {
        setMessagesLoading(false);
        showToast(formatFriendlyFirestoreError(err).message, 'sos');
      }
    );

    const unsubPres = subscribeConversationPresenceFs(
      myUid,
      activeConversation.id,
      (list) => {
        setRealPresence(list);
      }
    );

    return () => {
      unsubMsgs();
      unsubPres();
    };
  }, [isRealMode, myUid, activeConversation?.id, showToast]);

  // Mark conversation seen + live online presence heartbeat + read receipt sync
  const latestMessage = activeMessages[activeMessages.length - 1] ?? null;
  const latestIncomingMessage = useMemo(() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      const m = activeMessages[i];
      const mine =
        activeConversation?.kind === 'shared_account'
          ? m.senderPersona === sharedPersona
          : m.senderUid === myUid;
      if (!mine) return m;
    }
    return null;
  }, [activeMessages, activeConversation?.kind, sharedPersona, myUid]);

  useEffect(() => {
    if (!activeConversation) return;
    const seenTs = Math.max(
      Date.now(),
      latestMessage?.createdAtMs ?? 0,
      activeConversation.lastMessageAtMs ?? 0
    );
    markDirectConversationSeen(activeConversation.id, seenTs);
  }, [activeConversation?.id, latestMessage?.id, markDirectConversationSeen]);

  useEffect(() => {
    if (!isRealMode || !activeConversation) return;

    const myDisplayName =
      activeConversation.kind === 'shared_account'
        ? sharedPersona === 'senior'
          ? `Ông Bà (${userProfile.displayName || 'Gia đình'})`
          : `Con cháu (${userProfile.displayName || 'Gia đình'})`
        : userProfile.displayName || user?.displayName || 'Thành viên An Niên';

    const pushPresence = (online: boolean) => {
      void upsertDirectPresenceFs(activeConversation, {
        uid: myUid,
        persona: effectivePersona,
        displayName: myDisplayName,
        deviceId,
        online,
        lastReadMessageId: latestIncomingMessage?.id ?? latestMessage?.id ?? '',
        lastReadAtMs: latestIncomingMessage?.createdAtMs ?? latestMessage?.createdAtMs ?? Date.now(),
      });
    };

    pushPresence(true);
    const heartbeat = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        pushPresence(true);
      }
    }, 25_000);

    const handleVisibility = () => {
      pushPresence(document.visibilityState === 'visible');
    };
    const handleUnload = () => {
      pushPresence(false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      window.clearInterval(heartbeat);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
      pushPresence(false);
    };
  }, [
    isRealMode,
    activeConversation?.id,
    activeConversation?.kind,
    myUid,
    effectivePersona,
    sharedPersona,
    userProfile.displayName,
    user?.displayName,
    deviceId,
    latestIncomingMessage?.id,
    latestIncomingMessage?.createdAtMs,
    latestMessage?.id,
    latestMessage?.createdAtMs,
  ]);

  // Peer presence lookup
  const peerPresence = useMemo<DirectPresence | undefined>(() => {
    if (!activeConversation) return undefined;
    if (!isRealMode) {
      return {
        id: 'demo_peer',
        conversationId: activeConversation.id,
        participantUids: activeConversation.participantUids,
        uid: 'demo_peer',
        persona: sharedPersona === 'senior' ? 'family' : 'senior',
        displayName: activeConversation.kind === 'shared_account' ? 'Máy còn lại' : 'Nguyễn Minh Anh',
        deviceId: 'demo_peer_dev',
        online: true,
        lastSeenMs: nowTick,
        lastReadMessageId: latestMessage?.id ?? '',
        lastReadAtMs: nowTick,
      };
    }
    if (activeConversation.kind === 'shared_account') {
      const otherPersona: UserRole = sharedPersona === 'senior' ? 'family' : 'senior';
      return realPresence.find((p) => p.uid === myUid && p.persona === otherPersona);
    }
    return realPresence.find((p) => p.uid !== myUid);
  }, [
    activeConversation,
    isRealMode,
    sharedPersona,
    nowTick,
    latestMessage?.id,
    realPresence,
    myUid,
  ]);

  const isPeerOnline = isPresenceCurrentlyOnline(peerPresence, nowTick);

  // Scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [activeMessages.length, activeConversation?.id]);

  // Cleanup recording & audio playback on unmount
  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      playbackAudioRef.current?.pause();
    };
  }, []);

  // Open Shared Account Room explicitly
  const handleOpenSharedRoom = async () => {
    if (!isRealMode) {
      setSelectedConvId('demo_shared_family');
      return;
    }
    const existing = conversations.find((c) => c.kind === 'shared_account');
    if (existing) {
      setSelectedConvId(existing.id);
      return;
    }
    setOpeningSharedRoom(true);
    try {
      const conv = await ensureSharedAccountConversationFs(myUid, {
        displayName: userProfile.displayName || user?.displayName || 'Gia đình An Niên',
        photoUrl: userProfile.photoUrl || '',
        role: myRole,
      });
      setSelectedConvId(conv.id);
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err).message, 'sos');
    } finally {
      setOpeningSharedRoom(false);
    }
  };

  // Start or open a 2-account chat with a specific peer user
  const handleStartTwoAccountChat = async (peer: {
    uid: string;
    displayName: string;
    photoUrl: string;
    role: UserRole;
  }) => {
    if (!isRealMode) {
      showToast('Hãy đăng nhập tài khoản Google để nhắn tin thật giữa 2 tài khoản', 'default');
      return;
    }
    if (peer.uid === myUid) {
      await handleOpenSharedRoom();
      return;
    }
    setStartingChatUid(peer.uid);
    try {
      const conv = await ensureTwoAccountConversationFs(
        {
          uid: myUid,
          displayName: userProfile.displayName || user?.displayName || 'Thành viên An Niên',
          photoUrl: userProfile.photoUrl || '',
          role: myRole,
        },
        peer
      );
      setSelectedConvId(conv.id);
      setContactsSheetOpen(false);
      showToast(`Đã mở phòng trò chuyện với ${peer.displayName}`, 'safe');
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err).message, 'sos');
    } finally {
      setStartingChatUid(null);
    }
  };

  // Lookup by Email / Phone / Invite code
  const handleLookupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupInput.trim();
    if (!q) return;
    setLookupError(null);

    if (!isRealMode) {
      setLookupError('Chế độ Xem thử chỉ hỗ trợ phòng chat mẫu. Hãy đăng nhập Google để tìm người thật.');
      return;
    }

    setLookupLoading(true);
    try {
      const res = await lookupChatUserFs(myUid, q);
      if (!res.ok || !res.user) {
        setLookupError(res.error || 'Chưa tìm thấy tài khoản An Niên phù hợp.');
        return;
      }
      setLookupInput('');
      await handleStartTwoAccountChat(res.user);
    } catch (err) {
      setLookupError(formatFriendlyFirestoreError(err).message);
    } finally {
      setLookupLoading(false);
    }
  };

  // Load & match Google Contacts via real Google People API
  const loadGoogleContacts = async (tokenOverride?: string) => {
    const token = tokenOverride || contactsAccessToken;
    if (!token) return;
    setContactsLoading(true);
    setContactsError(null);
    try {
      const result = await fetchGoogleContacts(token);
      if (result.tokenExpired) {
        clearContactsAccessToken();
        setContactsError('Phiên đọc Danh bạ Google đã hết hạn. Vui lòng bấm kết nối lại.');
        setMatchedContacts([]);
        return;
      }
      if (result.error) {
        setContactsError(result.error);
        return;
      }
      const matched = await matchGoogleContactsFs(myUid, result.contacts);
      setMatchedContacts(matched);
    } catch (err) {
      setContactsError(
        err instanceof Error ? err.message : 'Không thể đối chiếu danh bạ lúc này.'
      );
    } finally {
      setContactsLoading(false);
    }
  };

  const handleOpenGoogleContactsPicker = async () => {
    setContactsSheetOpen(true);
    setContactsError(null);
    if (!isRealMode) return;
    if (contactsAccessToken) {
      await loadGoogleContacts(contactsAccessToken);
    }
  };

  const handleConnectGoogleContacts = async () => {
    if (!isRealMode) {
      showToast('Hãy đăng nhập tài khoản Google để kết nối Danh bạ Google thật', 'default');
      return;
    }
    setContactsLoading(true);
    setContactsError(null);
    const token = await connectGoogleContacts();
    if (!token) {
      setContactsLoading(false);
      setContactsError('Chưa được cấp quyền đọc Danh bạ Google. Bạn có thể bấm thử lại.');
      return;
    }
    await loadGoogleContacts(token);
  };

  const handleCopyInviteForContact = async (contactName: string) => {
    const codeText = myInviteCode
      ? `Chào ${contactName}, tải/mở An Niên và nhập mã kết nối ${myInviteCode} (hoặc email ${user?.email || ''}) để nhắn tin cùng gia đình nhé!`
      : `Chào ${contactName}, mở An Niên và tìm email ${user?.email || ''} để nhắn tin cùng gia đình nhé!`;
    try {
      await navigator.clipboard.writeText(codeText);
      showToast(`Đã sao chép lời mời gửi ${contactName}`, 'safe');
    } catch {
      showToast('Đã tạo lời mời — bạn có thể chia sẻ mã mời trong mục Kết nối', 'default');
    }
  };

  // Send message (text / image / voice)
  const dispatchMessage = async (payload: {
    messageType: 'text' | 'image' | 'voice';
    textContent: string;
    imageUrl?: string;
    audioUrl?: string;
    voiceDurationSec?: number;
  }) => {
    if (!activeConversation) return;
    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const senderName =
      activeConversation.kind === 'shared_account'
        ? sharedPersona === 'senior'
          ? `Ông Bà${userProfile.displayName ? ` · ${userProfile.displayName}` : ''}`
          : `Con cháu${userProfile.displayName ? ` · ${userProfile.displayName}` : ''}`
        : userProfile.displayName || user?.displayName || 'Thành viên An Niên';

    const senderAvatar =
      activeConversation.kind === 'shared_account'
        ? sharedPersona === 'senior'
          ? appMode === 'demo'
            ? ASSETS.avatarElder
            : userProfile.photoUrl || ''
          : appMode === 'demo'
            ? ASSETS.avatarBuu
            : userProfile.photoUrl || ''
        : userProfile.photoUrl || '';

    if (!isRealMode) {
      const nowMs = Date.now();
      const newMsg: DirectMessage = {
        id: msgId,
        conversationId: activeConversation.id,
        participantUids: activeConversation.participantUids,
        senderUid: myUid,
        senderPersona: effectivePersona,
        senderName,
        senderAvatar,
        senderDeviceId: deviceId,
        messageType: payload.messageType,
        textContent: payload.textContent,
        imageUrl: payload.imageUrl || '',
        audioUrl: payload.audioUrl || '',
        voiceDurationSec: payload.voiceDurationSec || 0,
        createdAtLabel: formatShortClock(),
        createdAtMs: nowMs,
      };
      setDemoMessagesByConv((prev) => ({
        ...prev,
        [activeConversation.id]: [...(prev[activeConversation.id] ?? []), newMsg],
      }));
      const preview =
        payload.messageType === 'voice'
          ? `Tin nhắn thoại (${payload.voiceDurationSec || 1} giây)`
          : payload.messageType === 'image'
            ? payload.textContent || 'Đã gửi một hình ảnh'
            : payload.textContent;
      setDemoConversations((prev) =>
        prev.map((c) =>
          c.id === activeConversation.id
            ? {
                ...c,
                lastMessageText: preview,
                lastMessageType: payload.messageType,
                lastMessageSenderUid: myUid,
                lastMessageSenderPersona: effectivePersona,
                lastMessageSenderName: senderName,
                lastMessageAtLabel: newMsg.createdAtLabel,
                lastMessageAtMs: nowMs,
              }
            : c
        )
      );
      markDirectConversationSeen(activeConversation.id, nowMs);
      return;
    }

    setSendingMessage(true);
    try {
      await sendDirectMessageFs(activeConversation, {
        id: msgId,
        senderUid: myUid,
        senderPersona: effectivePersona,
        senderName,
        senderAvatar,
        senderDeviceId: deviceId,
        messageType: payload.messageType,
        textContent: payload.textContent,
        imageUrl: payload.imageUrl,
        audioUrl: payload.audioUrl,
        voiceDurationSec: payload.voiceDurationSec,
      });
      markDirectConversationSeen(activeConversation.id, Date.now());
    } catch (err) {
      showToast(formatFriendlyFirestoreError(err).message, 'sos');
    } finally {
      setSendingMessage(false);
    }
  };

  const handleSendTextOrImage = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (sendingMessage || compressingImage) return;
    const trimmed = textDraft.trim();
    if (!trimmed && !pendingImageUrl) return;

    const img = pendingImageUrl;
    setTextDraft('');
    setPendingImageUrl(null);

    if (img) {
      await dispatchMessage({
        messageType: 'image',
        textContent: trimmed,
        imageUrl: img,
      });
    } else {
      await dispatchMessage({
        messageType: 'text',
        textContent: trimmed,
      });
    }
  };

  const handleSelectImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCompressingImage(true);
    try {
      const dataUrl = await compressChatImageFile(file);
      setPendingImageUrl(dataUrl);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xử lý hình ảnh này.',
        'sos'
      );
    } finally {
      setCompressingImage(false);
    }
  };

  // Voice recording controls
  const startVoiceRecording = async () => {
    if (isRecording || sendingMessage) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showToast('Thiết bị hiện chưa hỗ trợ ghi âm micro.', 'default');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      recordCancelledRef.current = false;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported('audio/mp4')
            ? 'audio/mp4'
            : '';

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24000 })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        mediaStreamRef.current = null;
        if (recordCancelledRef.current) {
          recordCancelledRef.current = false;
          return;
        }
        const durationSec = Math.max(
          1,
          Math.round((Date.now() - recordStartRef.current) / 1000)
        );
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (blob.size < 350) {
          showToast('Đoạn ghi âm quá ngắn, bạn hãy nói lâu hơn 1 giây nhé.', 'default');
          return;
        }
        try {
          const audioDataUrl = await blobToChatAudioDataUrl(blob);
          await dispatchMessage({
            messageType: 'voice',
            textContent: '',
            audioUrl: audioDataUrl,
            voiceDurationSec: durationSec,
          });
        } catch (err) {
          showToast(
            err instanceof Error ? err.message : 'Không thể gửi tin nhắn thoại.',
            'sos'
          );
        }
      };

      recordStartRef.current = Date.now();
      setRecordingSec(0);
      setIsRecording(true);
      recorder.start();
      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - recordStartRef.current) / 1000);
        setRecordingSec(elapsed);
        if (elapsed >= 25 && mediaRecorderRef.current?.state === 'recording') {
          stopAndSendVoiceRecording();
        }
      }, 250);
    } catch {
      showToast('Chưa cấp quyền micro để ghi âm tin nhắn thoại.', 'default');
    }
  };

  const stopAndSendVoiceRecording = () => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current?.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const cancelVoiceRecording = () => {
    recordCancelledRef.current = true;
    stopAndSendVoiceRecording();
    setRecordingSec(0);
  };

  const handleToggleVoicePlayback = async (msg: DirectMessage) => {
    if (!msg.audioUrl) return;
    if (playingMsgId === msg.id) {
      playbackAudioRef.current?.pause();
      setPlayingMsgId(null);
      return;
    }
    playbackAudioRef.current?.pause();
    try {
      const audio = new Audio(msg.audioUrl);
      playbackAudioRef.current = audio;
      setPlayingMsgId(msg.id);
      audio.onended = () => setPlayingMsgId(null);
      audio.onerror = () => setPlayingMsgId(null);
      await audio.play();
    } catch {
      setPlayingMsgId(null);
      showToast('Không thể phát đoạn ghi âm trên thiết bị này.', 'default');
    }
  };

  // Friends without an existing 2-account room yet (for 1-tap chat start)
  const unstartedFriends = useMemo(() => {
    if (!isRealMode) return [];
    const existingPeerUids = new Set(
      conversations
        .filter((c) => c.kind === 'two_accounts')
        .flatMap((c) => c.participantUids)
    );
    return friends.filter((f) => f.peerUid && f.peerUid !== myUid && !existingPeerUids.has(f.peerUid));
  }, [isRealMode, conversations, friends, myUid]);

  // Filtered Google Contacts for search input
  const filteredContacts = useMemo(() => {
    const q = contactsSearch.trim().toLowerCase();
    if (!q) return matchedContacts;
    return matchedContacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.emails.some((em) => em.toLowerCase().includes(q)) ||
        c.phones.some((ph) => ph.toLowerCase().includes(q))
    );
  }, [matchedContacts, contactsSearch]);

  const matchedContactsCount = useMemo(
    () => matchedContacts.filter((c) => Boolean(c.matchedUser)).length,
    [matchedContacts]
  );

  // Latest outgoing message id (to show Đã xem / Đã gửi underneath)
  const latestOutgoingMsgId = useMemo(() => {
    for (let i = activeMessages.length - 1; i >= 0; i--) {
      const m = activeMessages[i];
      const isMine =
        activeConversation?.kind === 'shared_account'
          ? m.senderPersona === sharedPersona
          : m.senderUid === myUid;
      if (isMine) return m.id;
    }
    return null;
  }, [activeMessages, activeConversation?.kind, sharedPersona, myUid]);

  const surfaceBg = isNightTheme ? 'bg-[#26211D] border-[#3F3730] text-[#F6F0E6]' : 'bg-[#FFFDFA] border-[#E5DDD0] text-[#1F1C19]';
  const mutedText = isNightTheme ? 'text-[#C4B8A8]' : 'text-[#5A534B]';
  const subSurfaceBg = isNightTheme ? 'bg-[#1D1916] border-[#3B332C]' : 'bg-[#F8F4EC] border-[#E5DDD0]';

  // ---- RENDER: CONVERSATION DIRECTORY PANEL ----
  const renderDirectoryPanel = () => (
    <div className="flex flex-col h-full min-h-0">
      {/* Header & Quick Actions */}
      <div className={`p-4 border-b space-y-3 shrink-0 ${isNightTheme ? 'border-[#3B332C]' : 'border-[#EFE9DF]'}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#8B7355]">
              Nhắn tin thời gian thực
            </p>
            <h2 className={`font-serif-editorial font-bold leading-snug mt-0.5 ${isSeniorUi ? 'text-xl' : 'text-[18px]'}`}>
              Trò chuyện Gia đình
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void handleOpenGoogleContactsPicker()}
            className="min-h-[44px] px-3 rounded-xl bg-[#FAF6EE] hover:bg-[#F1E8DA] border border-[#DDD4C6] text-[#1F1C19] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <GoogleGIcon />
            <span>Danh bạ Google</span>
          </button>
        </div>

        {/* Shared 1-Account Quick Device Persona Card */}
        <div className={`rounded-2xl border p-3 space-y-2.5 ${subSurfaceBg}`}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Smartphone className="w-4 h-4 text-[#B85A32] shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-extrabold leading-tight truncate">
                  Chung 1 tài khoản · Chọn hồ sơ máy này
                </p>
                <p className={`text-[11px] leading-snug mt-0.5 ${mutedText}`}>
                  2 máy dùng chung 1 email vẫn nhắn tin riêng cho nhau
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => handleSelectSharedPersona('senior')}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
                sharedPersona === 'senior'
                  ? 'bg-[#B85A32] text-white shadow-2xs'
                  : isNightTheme
                    ? 'bg-[#2C2621] text-[#DED4C8] border border-[#443B33]'
                    : 'bg-[#FFFDFA] text-[#4A433D] border border-[#E5DDD0] hover:bg-[#F5EFE6]'
              }`}
            >
              Máy Ông Bà
            </button>
            <button
              type="button"
              onClick={() => handleSelectSharedPersona('family')}
              className={`min-h-[44px] px-3 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
                sharedPersona === 'family'
                  ? 'bg-[#1F1C19] text-[#FFFDFA] shadow-2xs'
                  : isNightTheme
                    ? 'bg-[#2C2621] text-[#DED4C8] border border-[#443B33]'
                    : 'bg-[#FFFDFA] text-[#4A433D] border border-[#E5DDD0] hover:bg-[#F5EFE6]'
              }`}
            >
              Máy Con cháu
            </button>
          </div>
        </div>

        {/* Direct 2-Account Lookup Input */}
        <form onSubmit={(e) => void handleLookupSubmit(e)} className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#8B7355] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={lookupInput}
                onChange={(e) => {
                  setLookupInput(e.target.value);
                  if (lookupError) setLookupError(null);
                }}
                placeholder="Nhập email, SĐT hoặc mã AN-..."
                className={`w-full min-h-[44px] pl-9 pr-3 rounded-xl border text-xs font-medium outline-none focus:border-[#B85A32] transition-colors ${
                  isNightTheme
                    ? 'bg-[#1D1916] border-[#453C34] text-[#F6F0E6] placeholder:text-[#9A8F82]'
                    : 'bg-[#FAF8F4] border-[#DDD4C6] text-[#1F1C19] placeholder:text-[#8A8075]'
                }`}
              />
            </div>
            <button
              type="submit"
              disabled={lookupLoading || !lookupInput.trim()}
              className="min-h-[44px] px-3.5 rounded-xl bg-[#3D6B59] hover:bg-[#2F5747] disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 transition-colors"
            >
              {lookupLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <UserPlus className="w-3.5 h-3.5" />
              )}
              <span>Nhắn</span>
            </button>
          </div>
          {lookupError && (
            <p className="text-[11px] font-semibold text-[#B92B27] leading-snug px-1">
              {lookupError}
            </p>
          )}
        </form>
      </div>

      {/* Scrollable Conversations & Quick Friends List */}
      <div className="flex-1 overflow-y-auto no-scrollbar divide-y divide-[#EFE9DF]/70">
        {conversations.length === 0 && (
          <div className="p-5 text-center space-y-3">
            <MessageCircle className="w-8 h-8 text-[#B85A32] mx-auto stroke-[1.6]" />
            <p className="text-sm font-bold">Chưa có cuộc trò chuyện nào</p>
            <button
              type="button"
              onClick={() => void handleOpenSharedRoom()}
              disabled={openingSharedRoom}
              className="min-h-[44px] px-4 rounded-xl bg-[#B85A32] text-white text-xs font-bold inline-flex items-center gap-2"
            >
              {openingSharedRoom ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Users className="w-4 h-4" />
              )}
              <span>Mở Phòng Gia đình (Chung tài khoản)</span>
            </button>
          </div>
        )}

        {conversations.map((conv) => {
          const meta = getConversationDisplay(conv);
          const isActive = selectedConvId === conv.id;
          return (
            <button
              key={conv.id}
              type="button"
              onClick={() => setSelectedConvId(conv.id)}
              className={`w-full p-3.5 text-left flex items-start gap-3 transition-colors min-h-[72px] ${
                isActive
                  ? isNightTheme
                    ? 'bg-[#362C24]'
                    : 'bg-[#F5ECE0]'
                  : isNightTheme
                    ? 'hover:bg-[#2F2823]'
                    : 'hover:bg-[#FAF6EE]'
              }`}
            >
              <div className="w-11 h-11 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#F3E7DA] flex items-center justify-center shrink-0">
                {conv.kind === 'shared_account' ? (
                  <Users className="w-5 h-5 text-[#B85A32]" />
                ) : meta.avatar ? (
                  <SafeImage
                    src={meta.avatar}
                    alt={meta.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-extrabold text-[#B85A32]">
                    {getNameInitials(meta.title)}
                  </span>
                )}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between gap-2">
                  <p className={`font-extrabold truncate leading-snug ${isSeniorUi ? 'text-base' : 'text-sm'}`}>
                    {meta.title}
                  </p>
                  <span className={`text-[11px] tabular-nums shrink-0 ${mutedText}`}>
                    {conv.lastMessageAtLabel}
                  </span>
                </div>
                <p className="text-[11px] font-semibold text-[#8B7355] truncate mt-0.5">
                  {meta.subtitle}
                </p>
                <p className={`text-xs truncate mt-1 ${mutedText}`}>
                  {conv.lastMessageSenderName ? `${conv.lastMessageSenderName}: ` : ''}
                  {conv.lastMessageText || 'Bắt đầu cuộc trò chuyện ngay'}
                </p>
              </div>
            </button>
          );
        })}

        {/* Accepted Friends Ready to Start 2-Account Chat */}
        {unstartedFriends.length > 0 && (
          <div className="p-3.5 space-y-2">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.07em] text-[#8B7355] px-1">
              Người thân đã kết nối · Bấm để nhắn ngay
            </p>
            {unstartedFriends.map((f) => {
              const friendRole: UserRole = f.role ?? 'family';
              return (
              <div
                key={f.id}
                className={`rounded-xl border p-2.5 flex items-center justify-between gap-2.5 ${subSurfaceBg}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-full bg-[#EFE3D5] text-[#B85A32] font-extrabold text-xs flex items-center justify-center shrink-0">
                    {getNameInitials(f.displayName)}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold truncate">{f.displayName}</p>
                    <p className={`text-[11px] truncate ${mutedText}`}>
                      {f.relationLabel || ROLE_LABELS[friendRole]}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={startingChatUid === f.peerUid}
                  onClick={() =>
                    void handleStartTwoAccountChat({
                      uid: f.peerUid,
                      displayName: f.displayName,
                      photoUrl: '',
                      role: friendRole,
                    })
                  }
                  className="min-h-[38px] px-3 rounded-lg bg-[#1F1C19] hover:bg-[#342E29] text-white text-xs font-bold whitespace-nowrap shrink-0"
                >
                  {startingChatUid === f.peerUid ? 'Đang mở...' : 'Nhắn tin'}
                </button>
              </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  // ---- RENDER: ACTIVE CHAT ROOM PANEL ----
  const renderChatRoomPanel = () => {
    if (!activeConversation) {
      return (
        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#F5ECE0] text-[#B85A32] flex items-center justify-center">
            <MessageCircle className="w-7 h-7" />
          </div>
          <h3 className="font-serif-editorial text-xl font-bold">
            Chọn một cuộc trò chuyện
          </h3>
          <p className={`text-sm max-w-sm leading-relaxed ${mutedText}`}>
            Bạn có thể nhắn tin giữa 2 tài khoản Google riêng biệt (tìm từ Danh bạ Google) hoặc mở Phòng Gia đình khi 2 máy dùng chung 1 tài khoản.
          </p>
        </div>
      );
    }

    const meta = getConversationDisplay(activeConversation);
    const lastSeenClock =
      peerPresence && peerPresence.lastSeenMs > 0
        ? formatShortClock(new Date(peerPresence.lastSeenMs))
        : null;

    return (
      <div className="flex flex-col h-full min-h-0">
        {/* Room Header */}
        <div
          className={`px-3.5 py-3 border-b flex items-center justify-between gap-2 shrink-0 ${
            isNightTheme ? 'border-[#3B332C] bg-[#211C18]' : 'border-[#EFE9DF] bg-[#FFFDFA]'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {!isDesktopLayout && (
              <button
                type="button"
                onClick={() => setSelectedConvId(null)}
                aria-label="Quay lại danh sách cuộc trò chuyện"
                className={`min-w-[44px] min-h-[44px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  isNightTheme
                    ? 'bg-[#2E2823] text-[#F6F0E6]'
                    : 'bg-[#F5EFE6] text-[#1F1C19] hover:bg-[#EAE1D3]'
                }`}
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <div className="w-10 h-10 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#F3E7DA] flex items-center justify-center shrink-0">
              {activeConversation.kind === 'shared_account' ? (
                <Users className="w-5 h-5 text-[#B85A32]" />
              ) : meta.avatar ? (
                <SafeImage
                  src={meta.avatar}
                  alt={meta.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs font-extrabold text-[#B85A32]">
                  {getNameInitials(meta.title)}
                </span>
              )}
            </div>

            <div className="min-w-0">
              <p className={`font-extrabold truncate leading-tight ${isSeniorUi ? 'text-base' : 'text-sm'}`}>
                {meta.title}
              </p>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isPeerOnline ? 'bg-[#2E7D32]' : 'bg-[#B5ABA0]'
                  }`}
                />
                <span className={`text-[11px] font-semibold truncate tabular-nums ${isPeerOnline ? 'text-[#2E7D32]' : mutedText}`}>
                  {isPeerOnline
                    ? 'Đang trực tuyến'
                    : lastSeenClock
                      ? `Ngoại tuyến · Hoạt động ${lastSeenClock}`
                      : 'Ngoại tuyến'}
                </span>
              </div>
            </div>
          </div>

          {/* Inline Shared-Account Persona Switcher inside Room Header */}
          {activeConversation.kind === 'shared_account' && (
            <div className="flex items-center rounded-xl p-0.5 border border-[#DDD4C6] bg-[#F5EFE6] shrink-0">
              <button
                type="button"
                onClick={() => handleSelectSharedPersona('senior')}
                className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                  sharedPersona === 'senior'
                    ? 'bg-[#B85A32] text-white'
                    : 'text-[#5A534B] hover:text-[#1F1C19]'
                }`}
              >
                Ông Bà
              </button>
              <button
                type="button"
                onClick={() => handleSelectSharedPersona('family')}
                className={`min-h-[36px] px-2.5 rounded-lg text-[11px] font-extrabold transition-colors whitespace-nowrap ${
                  sharedPersona === 'family'
                    ? 'bg-[#1F1C19] text-white'
                    : 'text-[#5A534B] hover:text-[#1F1C19]'
                }`}
              >
                Con cháu
              </button>
            </div>
          )}
        </div>

        {/* Message Stream */}
        <div
          className={`flex-1 overflow-y-auto no-scrollbar px-3.5 py-4 space-y-3 ${
            isNightTheme ? 'bg-[#1B1714]' : 'bg-[#F6F2EA]/75'
          }`}
        >
          {messagesLoading && activeMessages.length === 0 ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[#8B7355]">
              <Loader2 className="w-5 h-5 animate-spin text-[#B85A32]" />
              <span>Đang tải tin nhắn thời gian thực...</span>
            </div>
          ) : activeMessages.length === 0 ? (
            <div className={`rounded-2xl border p-5 text-center space-y-2 ${surfaceBg}`}>
              <p className="text-sm font-extrabold">
                {activeConversation.kind === 'shared_account'
                  ? 'Phòng Gia đình (Chung 1 tài khoản) đã sẵn sàng'
                  : `Bắt đầu trò chuyện cùng ${meta.title}`}
              </p>
              <p className={`text-xs leading-relaxed ${mutedText}`}>
                {activeConversation.kind === 'shared_account'
                  ? 'Trên máy của Ông/Bà chọn "Ông Bà", trên máy của con cháu chọn "Con cháu" — tin nhắn chữ, hình ảnh và ghi âm thoại sẽ đồng bộ ngay lập tức.'
                  : 'Mọi tin nhắn chữ, ảnh chụp và tin nhắn thoại được đồng bộ thời gian thực giữa hai tài khoản.'}
              </p>
            </div>
          ) : (
            activeMessages.map((msg) => {
              const isMine =
                activeConversation.kind === 'shared_account'
                  ? msg.senderPersona === sharedPersona
                  : msg.senderUid === myUid;
              const isLatestMine = isMine && msg.id === latestOutgoingMsgId;
              const isReadByPeer = Boolean(
                isLatestMine &&
                  peerPresence &&
                  peerPresence.lastReadAtMs >= msg.createdAtMs
              );

              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  {!isMine && (
                    <span className={`text-[11px] font-bold mb-1 px-1 ${mutedText}`}>
                      {msg.senderName}
                    </span>
                  )}

                  <div
                    className={`max-w-[84%] sm:max-w-[76%] rounded-2xl px-3.5 py-2.5 space-y-2 ${
                      isMine
                        ? 'bg-[#1F1C19] text-[#FFFDFA] rounded-br-md'
                        : isNightTheme
                          ? 'bg-[#2B2520] text-[#F6F0E6] border border-[#443B33] rounded-bl-md'
                          : 'bg-[#FFFDFA] text-[#1F1C19] border border-[#E5DDD0] rounded-bl-md shadow-2xs'
                    }`}
                  >
                    {/* Image Attachment */}
                    {msg.messageType === 'image' && msg.imageUrl && (
                      <button
                        type="button"
                        onClick={() => setLightboxImageUrl(msg.imageUrl)}
                        className="block rounded-xl overflow-hidden border border-black/10 max-w-full focus:outline-none"
                        aria-label="Xem ảnh toàn màn hình"
                      >
                        <img
                          src={msg.imageUrl}
                          alt={msg.textContent || 'Hình ảnh đính kèm'}
                          className="max-h-[240px] w-auto object-cover rounded-xl"
                        />
                      </button>
                    )}

                    {/* Voice Attachment */}
                    {msg.messageType === 'voice' && (
                      <div className="flex items-center gap-2.5 min-w-[180px]">
                        <button
                          type="button"
                          onClick={() => void handleToggleVoicePlayback(msg)}
                          aria-label={playingMsgId === msg.id ? 'Tạm dừng thoại' : 'Nghe tin nhắn thoại'}
                          className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 transition-colors ${
                            isMine
                              ? 'bg-[#B85A32] hover:bg-[#9E4B28] text-white'
                              : 'bg-[#3D6B59] hover:bg-[#2E5445] text-white'
                          }`}
                        >
                          {playingMsgId === msg.id ? (
                            <Pause className="w-4 h-4" />
                          ) : (
                            <Play className="w-4 h-4 ml-0.5" />
                          )}
                        </button>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            {playingMsgId === msg.id ? (
                              <MotionWaveBars variant="warm" className="h-4" />
                            ) : (
                              <span className="text-xs font-bold">Tin nhắn thoại</span>
                            )}
                          </div>
                          <span
                            className={`text-[11px] tabular-nums ${
                              isMine ? 'text-[#CFC6B8]' : mutedText
                            }`}
                          >
                            {formatSecClock(msg.voiceDurationSec || 1)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Text Body */}
                    {msg.textContent && (
                      <p
                        className={`leading-relaxed break-words whitespace-pre-wrap ${
                          isSeniorUi ? 'text-[17px] font-medium' : 'text-[14px]'
                        }`}
                      >
                        {msg.textContent}
                      </p>
                    )}

                    <div
                      className={`text-[10.5px] tabular-nums flex items-center justify-end gap-1 ${
                        isMine ? 'text-[#C6BCB0]' : mutedText
                      }`}
                    >
                      <span>{msg.createdAtLabel}</span>
                    </div>
                  </div>

                  {/* Read Receipt under latest outgoing message */}
                  {isLatestMine && (
                    <div className="mt-1 px-1 flex items-center gap-1 text-[11px] font-bold">
                      {isReadByPeer ? (
                        <>
                          <CheckCheck className="w-3.5 h-3.5 text-[#3D6B59]" />
                          <span className="text-[#3D6B59]">Đã xem</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#8B7355]" />
                          <span className="text-[#8B7355]">Đã gửi</span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Large-Font Quick Replies Strip for Seniors */}
        {isSeniorUi && !isRecording && (
          <div
            className={`px-3 py-2 border-t flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0 ${
              isNightTheme ? 'bg-[#211C18] border-[#3B332C]' : 'bg-[#FAF6EE] border-[#EFE9DF]'
            }`}
          >
            {SENIOR_QUICK_REPLIES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                disabled={sendingMessage}
                onClick={() =>
                  void dispatchMessage({
                    messageType: 'text',
                    textContent: phrase,
                  })
                }
                className={`min-h-[44px] px-3.5 rounded-xl border text-[14px] font-extrabold whitespace-nowrap shrink-0 transition-colors active:scale-[0.98] ${
                  isNightTheme
                    ? 'bg-[#2E2823] hover:bg-[#3A322B] border-[#4B4138] text-[#F6F0E6]'
                    : 'bg-[#FFFDFA] hover:bg-[#F5E8DC] border-[#E0D4C3] text-[#1F1C19]'
                }`}
              >
                {phrase}
              </button>
            ))}
          </div>
        )}

        {/* Pending Image Preview Bar */}
        {pendingImageUrl && (
          <div
            className={`px-3.5 py-2 border-t flex items-center justify-between gap-3 shrink-0 ${
              isNightTheme ? 'bg-[#26211D] border-[#3B332C]' : 'bg-[#FAF6EE] border-[#E5DDD0]'
            }`}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src={pendingImageUrl}
                alt="Ảnh chuẩn bị gửi"
                className="w-12 h-12 rounded-xl object-cover border border-[#DDD4C6] shrink-0"
              />
              <span className="text-xs font-bold truncate">
                Ảnh sẵn sàng gửi · Thêm chú thích hoặc bấm gửi
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPendingImageUrl(null)}
              aria-label="Bỏ ảnh đính kèm"
              className="min-w-[36px] min-h-[36px] rounded-lg bg-[#EFE9DF] text-[#1F1C19] flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Thumb-Zone Composer Bar */}
        <div
          className={`p-2.5 border-t shrink-0 ${
            isNightTheme ? 'bg-[#211C18] border-[#3B332C]' : 'bg-[#FFFDFA] border-[#E5DDD0]'
          }`}
        >
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={(e) => void handleSelectImageFile(e)}
            className="hidden"
          />

          {isRecording ? (
            <div className="flex items-center justify-between gap-2 min-h-[48px] px-2 rounded-xl bg-[#FDF2F0] border border-[#EBC7C2]">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#B92B27] animate-pulse shrink-0" />
                <span className="text-xs font-extrabold text-[#B92B27] tabular-nums">
                  Đang ghi âm · {formatSecClock(recordingSec)}
                </span>
                <MotionWaveBars variant="recording" className="h-4" />
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={cancelVoiceRecording}
                  aria-label="Hủy đoạn ghi âm"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-[#E5DDD0] text-[#5A534B] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={stopAndSendVoiceRecording}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[#B85A32] hover:bg-[#9C4A27] text-white text-xs font-extrabold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Gửi thoại</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handleSendTextOrImage(e)}
              className="flex items-center gap-1.5"
            >
              <button
                type="button"
                disabled={compressingImage || sendingMessage}
                onClick={() => imageInputRef.current?.click()}
                aria-label="Gửi hình ảnh"
                title="Gửi hình ảnh"
                className={`min-w-[46px] min-h-[46px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                  isNightTheme
                    ? 'bg-[#2E2823] border-[#453C34] text-[#DED4C8]'
                    : 'bg-[#FAF6EE] hover:bg-[#EFE9DF] border-[#DDD4C6] text-[#5A534B]'
                }`}
              >
                {compressingImage ? (
                  <Loader2 className="w-5 h-5 animate-spin text-[#B85A32]" />
                ) : (
                  <ImagePlus className="w-5 h-5" />
                )}
              </button>

              <button
                type="button"
                disabled={sendingMessage}
                onClick={() => void startVoiceRecording()}
                aria-label="Ghi âm tin nhắn thoại"
                title="Ghi âm tin nhắn thoại"
                className={`min-w-[46px] min-h-[46px] rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                  isNightTheme
                    ? 'bg-[#2E2823] border-[#453C34] text-[#FF9E75]'
                    : 'bg-[#FAF6EE] hover:bg-[#EFE9DF] border-[#DDD4C6] text-[#B85A32]'
                }`}
              >
                <Mic className="w-5 h-5" />
              </button>

              <input
                type="text"
                value={textDraft}
                onChange={(e) => setTextDraft(e.target.value)}
                placeholder={
                  isSeniorUi ? 'Nhắn cho con cháu...' : 'Nhập tin nhắn...'
                }
                className={`flex-1 min-w-0 min-h-[46px] px-3.5 rounded-xl border outline-none focus:border-[#B85A32] transition-colors ${
                  isSeniorUi ? 'text-base' : 'text-sm'
                } ${
                  isNightTheme
                    ? 'bg-[#1D1916] border-[#453C34] text-[#F6F0E6] placeholder:text-[#9A8F82]'
                    : 'bg-[#FAF8F4] border-[#DDD4C6] text-[#1F1C19] placeholder:text-[#8A8075]'
                }`}
              />

              <button
                type="submit"
                disabled={sendingMessage || (!textDraft.trim() && !pendingImageUrl)}
                aria-label="Gửi tin nhắn"
                className="min-w-[48px] min-h-[46px] px-3.5 rounded-xl bg-[#B85A32] hover:bg-[#9C4A27] disabled:opacity-45 text-white font-bold flex items-center justify-center shrink-0 transition-colors"
              >
                {sendingMessage ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <section
        className={`rounded-[24px] border overflow-hidden flex ${surfaceBg} ${
          isDesktopLayout
            ? 'h-[calc(100vh-140px)] min-h-[560px] max-h-[820px] flex-row'
            : 'h-[calc(100vh-220px)] min-h-[470px] flex-col'
        }`}
      >
        {isDesktopLayout ? (
          <>
            <div
              className={`w-[340px] xl:w-[370px] shrink-0 h-full border-r ${
                isNightTheme ? 'border-[#3B332C]' : 'border-[#E5DDD0]'
              }`}
            >
              {renderDirectoryPanel()}
            </div>
            <div className="flex-1 min-w-0 h-full">{renderChatRoomPanel()}</div>
          </>
        ) : selectedConvId && activeConversation ? (
          <div className="flex-1 min-h-0 h-full">{renderChatRoomPanel()}</div>
        ) : (
          <div className="flex-1 min-h-0 h-full">{renderDirectoryPanel()}</div>
        )}
      </section>

      {/* Google Contacts Picker Sheet */}
      <AnimatedBottomSheet
        open={contactsSheetOpen}
        onClose={() => setContactsSheetOpen(false)}
        ariaLabel="Chọn người từ Danh bạ Google"
        zIndexClass="z-50"
        backdropClass="bg-black/50 backdrop-blur-xs"
        sheetClassName="w-full max-w-[540px] mx-auto bg-[#FFFDFA] text-[#1F1C19] rounded-t-3xl p-5 space-y-4 shadow-2xl border-t border-[#E5DDD0] max-h-[85vh] flex flex-col"
      >
        <div className="flex items-start justify-between gap-2 shrink-0">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#8B7355]">
              Google Contacts · Chỉ đọc &amp; chọn người thân
            </p>
            <h3 className="font-serif-editorial text-lg font-bold text-[#1F1C19] mt-0.5">
              Chọn người từ Danh bạ Google
            </h3>
          </div>
          <button
            type="button"
            onClick={() => setContactsSheetOpen(false)}
            aria-label="Đóng bảng Danh bạ Google"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#EFE9DF] hover:bg-[#E5DDD0] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!isRealMode ? (
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5DDD0] p-4 space-y-2 text-xs text-[#5A534B]">
            <p className="font-extrabold text-[#1F1C19]">
              Tính năng Danh bạ Google dành cho tài khoản đã đăng nhập
            </p>
            <p className="leading-relaxed">
              Hãy thoát chế độ Xem thử và đăng nhập bằng tài khoản Google để đối chiếu người thân trong Danh bạ Google và bắt đầu nhắn tin trực tiếp.
            </p>
          </div>
        ) : !contactsAccessToken ? (
          <div className="rounded-2xl bg-[#FAF6EE] border border-[#E5DDD0] p-5 space-y-4 text-center">
            <p className="text-sm font-bold text-[#1F1C19]">
              Tìm nhanh gia đình &amp; bạn bè đã dùng An Niên
            </p>
            <p className="text-xs text-[#5A534B] leading-relaxed">
              An Niên chỉ đọc tên, email và số điện thoại từ Danh bạ Google để tìm tài khoản khớp và mở phòng chat — không chỉnh sửa hay lưu danh bạ của bạn.
            </p>
            {contactsError && (
              <p className="text-xs font-bold text-[#B92B27]">{contactsError}</p>
            )}
            <button
              type="button"
              disabled={contactsLoading}
              onClick={() => void handleConnectGoogleContacts()}
              className="w-full min-h-[48px] px-4 rounded-xl bg-white hover:bg-[#F5F2EC] border border-[#DADCE0] text-[#1F1C19] text-sm font-bold flex items-center justify-center gap-2.5 shadow-2xs transition-colors"
            >
              {contactsLoading ? (
                <Loader2 className="w-4 h-4 animate-spin text-[#B85A32]" />
              ) : (
                <GoogleGIcon />
              )}
              <span>Kết nối Danh bạ Google</span>
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col space-y-3">
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[#8B7355] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={contactsSearch}
                  onChange={(e) => setContactsSearch(e.target.value)}
                  placeholder="Tìm tên, email hoặc SĐT trong danh bạ..."
                  className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#FAF8F4] border border-[#DDD4C6] text-xs font-medium text-[#1F1C19] outline-none focus:border-[#B85A32]"
                />
              </div>
              <button
                type="button"
                disabled={contactsLoading}
                onClick={() => void loadGoogleContacts()}
                aria-label="Làm mới danh bạ Google"
                className="min-w-[44px] min-h-[44px] rounded-xl bg-[#FAF6EE] hover:bg-[#EFE9DF] border border-[#DDD4C6] flex items-center justify-center shrink-0"
              >
                <RefreshCw className={`w-4 h-4 text-[#B85A32] ${contactsLoading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {contactsError && (
              <div className="rounded-xl bg-[#FBF0EF] border border-[#E5B8B6] p-3 flex items-center justify-between gap-2 text-xs text-[#99211E] shrink-0">
                <span className="font-semibold">{contactsError}</span>
                <button
                  type="button"
                  onClick={() => void handleConnectGoogleContacts()}
                  className="px-2.5 py-1.5 rounded-lg bg-[#B92B27] text-white font-bold whitespace-nowrap shrink-0"
                >
                  Kết nối lại
                </button>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px] font-bold text-[#6A6258] px-1 shrink-0 tabular-nums">
              <span>Tổng {matchedContacts.length} liên hệ Google</span>
              <span className="text-[#3D6B59]">
                {matchedContactsCount} người đang dùng An Niên
              </span>
            </div>

            <div className="flex-1 overflow-y-auto no-scrollbar space-y-2 pr-0.5">
              {contactsLoading ? (
                <div className="py-10 flex flex-col items-center justify-center gap-2 text-xs text-[#8B7355]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#B85A32]" />
                  <span>Đang đọc và đối chiếu Danh bạ Google...</span>
                </div>
              ) : filteredContacts.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#6A6258]">
                  Không tìm thấy liên hệ phù hợp.
                </p>
              ) : (
                filteredContacts.map((contact) => (
                  <div
                    key={contact.resourceName}
                    className={`rounded-2xl border p-3 flex items-center justify-between gap-3 ${
                      contact.matchedUser
                        ? 'bg-[#F4FAF6] border-[#C9DDD3]'
                        : 'bg-[#FAF8F4] border-[#E5DDD0]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-10 h-10 rounded-full overflow-hidden border border-[#DDD4C6] bg-[#EFE3D5] flex items-center justify-center shrink-0">
                        {contact.matchedUser?.photoUrl || contact.photoUrl ? (
                          <SafeImage
                            src={contact.matchedUser?.photoUrl || contact.photoUrl}
                            alt={contact.displayName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-extrabold text-[#B85A32]">
                            {getNameInitials(contact.displayName)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-[#1F1C19] truncate">
                          {contact.displayName}
                        </p>
                        <p className="text-[11px] text-[#5A534B] truncate">
                          {contact.emails[0] || contact.phones[0] || 'Liên hệ Google'}
                        </p>
                        {contact.matchedUser && (
                          <p className="text-[10.5px] font-bold text-[#3D6B59] mt-0.5">
                            Đang dùng An Niên · {ROLE_LABELS[contact.matchedUser.role]}
                          </p>
                        )}
                      </div>
                    </div>

                    {contact.matchedUser ? (
                      <button
                        type="button"
                        disabled={startingChatUid === contact.matchedUser.uid}
                        onClick={() => void handleStartTwoAccountChat(contact.matchedUser!)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#3D6B59] hover:bg-[#2E5445] text-white text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
                      >
                        {startingChatUid === contact.matchedUser.uid
                          ? 'Đang mở...'
                          : 'Nhắn tin ngay'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleCopyInviteForContact(contact.displayName)}
                        className="min-h-[40px] px-3 rounded-xl bg-[#FFFDFA] hover:bg-[#EFE9DF] border border-[#DDD4C6] text-[#5A534B] text-xs font-bold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>Mời</span>
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </AnimatedBottomSheet>

      {/* Full-Screen Image Lightbox */}
      {lightboxImageUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Xem hình ảnh đính kèm"
          onClick={() => setLightboxImageUrl(null)}
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            aria-label="Đóng xem ảnh"
            className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="Hình ảnh trò chuyện"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </>
  );
};
