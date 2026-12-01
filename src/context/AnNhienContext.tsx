import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  calculateSessionPricing,
  COMPANION_PROFILES,
  DEFAULT_SENIOR_DISPLAY_SETTINGS,
  DEMO_APP_PHONE_DIRECTORY,
  getCompanionTierEvaluation,
  INITIAL_DEMO_CONNECTIONS,
  INITIAL_LOCKET_POSTS,
  INITIAL_MEDICATION_SLOTS,
  INITIAL_PAYMENTS,
  INITIAL_PAYOUTS,
  INITIAL_PEER_FRIENDS,
  INITIAL_PEER_MESSAGES,
  INITIAL_PEER_PRIVACY_PROFILE,
  INITIAL_PEER_SUGGESTIONS,
  INITIAL_RATING_DISPUTES,
  INITIAL_REMINDERS,
  INITIAL_REPORTS,
  INITIAL_SAFETY_REPORTS,
  INITIAL_SHIFTS,
  INITIAL_SLEEP_TRACKER,
  INITIAL_VOLUNTEER_PROFILE,
  normalizeSessionDuration,
  PRICING_CONFIG,
  VERIFIED_PEER_QR_DIRECTORY,
  VOLUNTEER_BASE_COMPLETED_EARNINGS,
} from '../data/initialData';
import {
  calculateEffectiveCtvRating,
  evaluateCtvTier,
  type CtvTierEvaluation,
} from '../lib/ctvTiers';
import {
  formatPhoneDisplay,
  maskPhoneNumber,
  normalizeVietnamesePhone,
  ParsedPhoneContact,
} from '../lib/phoneContacts';
import { formatFriendlyFirestoreError } from '../lib/firebase';
import {
  acceptShiftFs,
  bookShiftAndPaymentFs,
  bootstrapUserWorkspaceFs,
  checkInShiftFs,
  checkIsVerifiedAdminFs,
  checkOutShiftFs,
  clearChatMessagesFs,
  completeReminderFs,
  createPayoutRequestFs,
  createPeerSuggestionFs,
  createRatingDisputeFs,
  createReminderFs,
  createSafetyReportFs,
  generatePeerQrCode,
  lookupInviteCodeFs,
  pairPeerByQrFs,
  processPayoutRequestFs,
  resetOrSeedWorkspaceFs,
  resolveRatingDisputeFs,
  resolveSafetyReportFs,
  respondFriendConnectionFs,
  respondPeerSuggestionFs,
  reviewPeerFriendFs,
  reviewShiftReportFs,
  rotateInviteCodeFs,
  saveChatMessageFs,
  sendFriendRequestFs,
  sendPeerGreetingFs,
  submitCtvRecheckFs,
  submitFamilyRecheckFs,
  submitShiftReportFs,
  subscribeUserWorkspaceFs,
  toggleLegacyLocketFavoriteFs,
  triggerDisputeRecheckFs,
  updateAccountRoleFs,
  updateConnectionPrivacyModeFs,
  updateEmergencyFs,
  updateLocketRepliesFs,
  updateMedicationSlotFs,
  updatePeerPrivacyFs,
  updatePhoneNumberFs,
  updateSeniorSettingsFs,
  updateSleepTrackerFs,
  updateUserDisplayProfileFs,
  updateWeeklySummaryFs,
  verifyPaymentAndShiftFs,
  type StarterDataMode,
} from '../lib/firestoreRepo';
import {
  getOrCreateDeviceId,
  getSavedSharedPersona,
  registerMyContactLookupFs,
  subscribeMyConversationsFs,
} from '../lib/directChatRepo';
import {
  appendLiveLocketVoiceReplyFs,
  markLiveLocketSeenFs,
  playGentleLocketChime,
  publishLiveLocketPostFs,
  subscribeLiveLocketPostsFs,
  toggleLiveLocketFavoriteFs,
} from '../lib/liveLocketRepo';
import {
  AppMode,
  ChatMessage,
  CompanionProfile,
  CompanionShift,
  ConnectionPrivacyMode,
  ContactMatchItem,
  DirectConversation,
  ElderMood,
  EmergencyState,
  FriendConnection,
  FriendConnectionChannel,
  FriendConnectionStatus,
  GroundingPlaceLink,
  LocketFavoriteActorRole,
  LocketPost,
  LocketRecipientTarget,
  LocketVoiceReply,
  MedicationPill,
  MedicationSessionId,
  MedicationSlot,
  PaymentMode,
  PaymentTransaction,
  PayoutRequest,
  PeerDirectoryProfile,
  PeerFriend,
  PeerMessage,
  SeniorDisplaySettings,
  PeerPrivacyProfile,
  PeerSuggestion,
  PeerVerificationStatus,
  PhoneLookupUser,
  RatingDispute,
  Reminder,
  ReminderCategory,
  SafetyReport,
  SessionDurationHours,
  ShiftReport,
  SleepQuality,
  SleepTrackerState,
  UserProfileState,
  UserRole,
  ViewLayoutMode,
  VolunteerProfile,
  WeeklyQuotaState,
  WeeklySummaryData,
} from '../types/annhien';
import { useAuth } from './AuthContext';

interface ToastMessage {
  id: number;
  text: string;
  tone: 'default' | 'safe' | 'sos';
}

interface AnNhienContextValue {
  appMode: AppMode;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  viewLayout: ViewLayoutMode;
  canUseDesktopLayout: boolean;
  isDesktopLayout: boolean;
  setViewLayout: (mode: ViewLayoutMode) => void;
  toggleViewLayout: () => void;
  accountRole: UserRole | null;
  cloudStateLoaded: boolean;
  isVerifiedAdmin: boolean;
  starterMode: StarterDataMode;
  firestoreError: Error | null;
  adminUnlocked: boolean;
  unlockAdminWithToken: (adminToken: string) => void;
  selectAccountRole: (role: UserRole, starterMode?: StarterDataMode) => Promise<boolean>;
  seedRealAccountWithSampleData: () => Promise<boolean>;
  accountSheetOpen: boolean;
  setAccountSheetOpen: (open: boolean) => void;
  connectionsSheetOpen: boolean;
  setConnectionsSheetOpen: (open: boolean) => void;
  adminPinOpen: boolean;
  setAdminPinOpen: (open: boolean) => void;
  activeRole: UserRole;
  setActiveRole: (role: UserRole) => void;
  userProfile: UserProfileState;
  updateUserProfile: (patch: {
    displayName?: string;
    photoUrl?: string | null;
  }) => Promise<{ ok: boolean; error?: string }>;
  resetUserProfileToGoogle: () => Promise<{ ok: boolean; error?: string }>;
  locketPosts: LocketPost[];
  favoriteLocketPosts: LocketPost[];
  reminders: Reminder[];
  companions: CompanionProfile[];
  shifts: CompanionShift[];
  activeShiftId: string;
  setActiveShiftId: (id: string) => void;
  reports: ShiftReport[];
  payments: PaymentTransaction[];
  payouts: PayoutRequest[];
  volunteerWallet: {
    availableBalance: number;
    pendingHoldings: number;
    pendingWithdrawals: number;
    totalWithdrawn: number;
    totalLifetimeEarned: number;
  };
  weeklyQuota: WeeklyQuotaState;
  emergency: EmergencyState;
  volunteer: VolunteerProfile;
  volunteerTier: CtvTierEvaluation;
  preferredCompanionId: string | null;
  elderBattery: number;
  elderLocationText: string;
  toast: ToastMessage | null;
  unreadBadges: Record<UserRole, number>;

  // Unified Data Sync & Refresh state for skeleton loaders
  isSyncingData: boolean;
  syncingScope: 'all' | 'dashboard' | 'schedule' | null;
  refreshAppData: (scope?: 'all' | 'dashboard' | 'schedule') => Promise<void>;

  // Widgetable-style Sleep Tracker
  sleepTracker: SleepTrackerState;
  toggleElderSleep: () => void;
  updateTodaySleepLog: (bedTime: string, wakeTime: string) => void;

  // Weekly AI Summary
  weeklySummary: WeeklySummaryData | null;
  weeklySummaryLoading: boolean;
  weeklySummaryError: string | null;
  generateWeeklySummary: () => Promise<void>;

  // Gemini Chat state
  chatOpen: boolean;
  setChatOpen: (open: boolean) => void;
  chatMessages: ChatMessage[];
  chatLoading: boolean;
  sendChatMessage: (
    text: string,
    options?: { useMapsGrounding?: boolean; latLng?: { latitude: number; longitude: number } }
  ) => Promise<void>;
  clearChatHistory: () => void;

  // Real-Time Direct Messaging (2 Accounts & Shared 1 Account)
  directConversations: DirectConversation[];
  unreadDirectChatCount: number;
  markDirectConversationSeen: (conversationId: string, seenAtMs?: number) => void;

  completeReminder: (id: string) => void;
  addReminder: (time: string, title: string, category: ReminderCategory, note?: string) => void;
  medicationSlots: MedicationSlot[];
  toggleMedicationSlotTaken: (sessionId: MedicationSessionId) => void;
  addMedicationPill: (
    sessionId: MedicationSessionId,
    pill: Omit<MedicationPill, 'id'>
  ) => void;
  updateMedicationPill: (
    sessionId: MedicationSessionId,
    pillId: string,
    updates: Partial<Omit<MedicationPill, 'id'>>
  ) => void;
  removeMedicationPill: (sessionId: MedicationSessionId, pillId: string) => void;
  updateMedicationSlotTime: (sessionId: MedicationSessionId, time: string) => void;
  seniorSettings: SeniorDisplaySettings;
  updateSeniorSettings: (patch: Partial<SeniorDisplaySettings>) => void;
  // High-Speed Real-Time Locket Showcase (Auto full-screen + chime on Elder's UI)
  incomingLiveLocket: LocketPost | null;
  dismissIncomingLiveLocket: () => void;
  openLiveLocketShowcase: (post: LocketPost) => void;
  addLocketPost: (
    imageUrl: string,
    caption: string,
    senderName: string,
    senderRelation: string,
    senderAvatar: string,
    voice?: { audioUrl: string; durationSec: number },
    target?: LocketRecipientTarget,
    options?: { markAsFavorite?: boolean }
  ) => void;
  toggleLocketFavorite: (
    postId: string,
    actorRole?: LocketFavoriteActorRole,
    actorNameOverride?: string
  ) => void;
  addLocketVoiceReply: (params: {
    locketPostId: string;
    transcript: string;
    durationSec: number;
    audioUrl?: string;
  }) => void;
  reviewShiftReport: (params: {
    reportId: string;
    rating: number;
    thankYou: string;
    ratingReason?: string;
    preferredRebook: boolean;
    companionId?: string;
  }) => void;
  ratingDisputes: RatingDispute[];
  submitRatingDispute: (params: {
    reportId: string;
    ctvExplanation: string;
    additionalEvidenceTypes?: string[];
    additionalEvidenceNote?: string;
    evidencePhotoUrl?: string;
    evidencePhotoCaption?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  triggerDisputeTwoWayRecheck: (
    disputeId: string,
    adminNote?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  submitFamilyRecheck: (params: {
    disputeId: string;
    decision: 'adjusted_mistake' | 'confirmed_original';
    proposedRating?: number;
    note?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  submitCtvRecheck: (params: {
    disputeId: string;
    note: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  resolveRatingDisputeByAdmin: (params: {
    disputeId: string;
    decision: 'restored' | 'adjusted' | 'upheld';
    finalRating?: number;
    adminNote?: string;
  }) => Promise<{ ok: boolean; error?: string }>;
  bookCompanion: (params: {
    companionId: string;
    packageName: string;
    activities: string[];
    dateLabel: string;
    timeRange: string;
    durationHours?: SessionDurationHours;
    note?: string;
    familyPolicyAccepted?: boolean;
    paymentMode?: PaymentMode;
    sessionsCount?: number;
    paymentCode?: string;
    useFreeWeeklyQuota?: boolean;
  }) => PaymentTransaction;
  verifyPayment: (paymentId: string) => void;
  requestVolunteerPayout: (params: {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    amount: number;
  }) => Promise<{
    ok: boolean;
    error?: string;
    referenceCode?: string;
    payoutId?: string;
  }>;
  refreshVolunteerWallet: () => Promise<boolean>;
  processPayoutRequest: (params: {
    payoutId: string;
    decision: 'paid' | 'rejected';
    note?: string;
  }) => void;
  acceptShift: (shiftId: string) => boolean;
  checkInShift: (
    shiftId: string,
    gps?: { lat: number; lng: number; accuracyM?: number; distanceM?: number }
  ) => void;
  checkOutShift: (shiftId: string) => void;
  submitShiftReport: (params: {
    shiftId: string;
    mood: ElderMood;
    completedActivities: string[];
    note: string;
  }) => void;
  triggerSOS: (by: 'senior' | 'volunteer', discreet?: boolean) => void;
  cancelSOS: () => void;
  wordExportOpen: boolean;
  setWordExportOpen: (open: boolean) => void;

  // Family & Friend Safe Connections (Invite Code / QR · Greeting · Privacy Mode · Phone)
  myPhoneNumber: string | null;
  myInviteCode: string;
  connectionPrivacyMode: ConnectionPrivacyMode;
  friends: FriendConnection[];
  incomingRequests: FriendConnection[];
  outgoingRequests: FriendConnection[];
  connectionsLoading: boolean;
  refreshConnections: () => Promise<void>;
  saveMyPhoneNumber: (
    phoneInput: string
  ) => Promise<{ ok: boolean; error?: string; phoneNumber?: string | null }>;
  rotateMyInviteCode: () => Promise<{ ok: boolean; inviteCode?: string; error?: string }>;
  updateConnectionPrivacyMode: (
    mode: ConnectionPrivacyMode
  ) => Promise<{ ok: boolean; error?: string }>;
  lookupPhoneUser: (phoneInput: string) => Promise<{
    ok: boolean;
    status?: 'found' | 'not_found' | 'self';
    user?: PhoneLookupUser;
    error?: string;
  }>;
  lookupInviteCodeUser: (inviteCode: string) => Promise<{
    ok: boolean;
    status?: 'found' | 'not_found' | 'self';
    user?: PhoneLookupUser;
    error?: string;
  }>;
  matchPhoneContacts: (contacts: ParsedPhoneContact[]) => Promise<{
    ok: boolean;
    items: ContactMatchItem[];
    error?: string;
  }>;
  sendFriendRequest: (
    targetUser: PhoneLookupUser,
    relationLabel: string,
    options?: {
      introGreeting?: string;
      connectionChannel?: FriendConnectionChannel;
    }
  ) => Promise<{ ok: boolean; autoAccepted?: boolean; error?: string }>;
  respondFriendConnection: (
    connectionId: string,
    action: 'accept' | 'decline' | 'cancel' | 'remove'
  ) => Promise<{ ok: boolean; error?: string }>;

  // Safe Same-Age Peer Connections (Ẩn tìm kiếm lạ · QR gặp mặt · Bảo vệ gia đình & Admin)
  peerPrivacy: PeerPrivacyProfile;
  peerDirectory: PeerDirectoryProfile[];
  peerFriends: PeerFriend[];
  peerMessages: PeerMessage[];
  peerSuggestions: PeerSuggestion[];
  safetyReports: SafetyReport[];
  refreshSafePeers: () => Promise<void>;
  updatePeerPrivacy: (patch: {
    hideFromStrangerSearch?: boolean;
    peerArea?: string;
    peerHobbies?: string[];
    rotateQrCode?: boolean;
  }) => Promise<boolean>;
  pairPeerByQr: (
    qrCode: string
  ) => Promise<{ ok: boolean; friendName?: string; error?: string }>;
  sendPeerGreeting: (
    peerFriendId: string,
    textContent: string,
    options?: { isVoice?: boolean; voiceDurationSec?: number; audioUrl?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  suggestPeerToSenior: (
    peer: PeerDirectoryProfile,
    note: string
  ) => Promise<{ ok: boolean; error?: string }>;
  respondPeerSuggestion: (
    suggestionId: string,
    action: 'accept' | 'dismiss'
  ) => Promise<{ ok: boolean; error?: string }>;
  reviewPeerFriendByFamily: (
    peerFriendId: string,
    decision: 'family_verified' | 'blocked'
  ) => Promise<{ ok: boolean; error?: string }>;
  reportSuspiciousPeer: (params: {
    targetPeerId: string;
    targetName: string;
    targetArea?: string;
    reportedByRole: 'senior' | 'family';
    reason: string;
    details?: string;
    blockImmediately?: boolean;
  }) => Promise<{ ok: boolean; error?: string }>;
  resolveSafetyReportByAdmin: (
    reportId: string,
    decision: 'blocked' | 'dismissed',
    adminNote?: string
  ) => Promise<{ ok: boolean; error?: string }>;
  updatePeerVerificationByAdmin: (
    peerId: string,
    status: PeerVerificationStatus
  ) => Promise<{ ok: boolean; error?: string }>;

  showToast: (text: string, tone?: 'default' | 'safe' | 'sos') => void;
  dismissToast: () => void;
  resetDemo: () => void;
}

const STORAGE_KEY = 'annhien_app_state_v9';
const VIEW_LAYOUT_STORAGE_KEY = 'annhien_view_layout_v1';
const DESKTOP_LAYOUT_MIN_WIDTH = 768;

const DEFAULT_WELCOME_CHAT: ChatMessage = {
  id: 'welcome-1',
  sender: 'model',
  content:
    'Chào bạn! Mình là Trợ lý Chăm sóc Tinh thần An Niên. Mình có thể gợi ý thực đơn cho người cao huyết áp, cách trò chuyện gần gũi cùng Ông Sơn, hoặc tìm công viên, nhà thuốc uy tín quanh Quận 3 bằng dữ liệu Google Maps thực tế.',
};

const REAL_WELCOME_CHAT: ChatMessage = {
  id: 'welcome-real-1',
  sender: 'model',
  content:
    'Chào bạn! Mình là Góc hỏi đáp An Niên. Bạn có thể hỏi về chăm sóc sức khỏe người cao tuổi, gợi ý bữa ăn nhẹ, cách trò chuyện gần gũi hoặc tìm nhà thuốc, công viên uy tín gần nhà.',
};

const createEmptyMedicationSlots = (): MedicationSlot[] => [
  { id: 'morning', label: 'Buổi Sáng', time: '07:30', taken: false, pills: [] },
  { id: 'noon', label: 'Buổi Trưa', time: '12:00', taken: false, pills: [] },
  { id: 'afternoon', label: 'Buổi Chiều', time: '16:30', taken: false, pills: [] },
  { id: 'evening', label: 'Buổi Tối', time: '20:30', taken: false, pills: [] },
];

const createEmptySleepTracker = (): SleepTrackerState => ({
  isSleeping: false,
  sleepStartedAt: null,
  goalHours: 7.5,
  history: [],
});

const EMPTY_REAL_PEER_PRIVACY: PeerPrivacyProfile = {
  hideFromStrangerSearch: true,
  verificationStatus: 'verified',
  peerArea: 'TP.HCM',
  peerHobbies: [],
  qrPairCode: '',
};

const getCurrentTimeHHMM = () => {
  const now = new Date();
  return now.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
};

const computeSleepQuality = (minutes: number): SleepQuality => {
  if (minutes >= 450) return 'good';
  if (minutes >= 420) return 'fair';
  return 'short';
};

const computeOvernightMinutes = (bedTime: string, wakeTime: string): number => {
  const [bh, bm] = bedTime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  if ([bh, bm, wh, wm].some((n) => Number.isNaN(n))) return 450;
  const start = bh * 60 + bm;
  const end = wh * 60 + wm;
  let diff = end - start;
  if (diff <= 0) diff += 24 * 60;
  return Math.max(60, Math.min(14 * 60, diff));
};

interface PersistedState {
  locketPosts: LocketPost[];
  reminders: Reminder[];
  medicationSlots?: MedicationSlot[];
  seniorSettings?: SeniorDisplaySettings;
  shifts: CompanionShift[];
  activeShiftId: string;
  reports: ShiftReport[];
  ratingDisputes?: RatingDispute[];
  payments?: PaymentTransaction[];
  payouts?: PayoutRequest[];
  emergency: EmergencyState;
  volunteer: VolunteerProfile;
  preferredCompanionId: string | null;
  weeklySummary: WeeklySummaryData | null;
  sleepTracker?: SleepTrackerState;
  weeklyFreeHoursUsed?: number;
  weeklyCommunityHours?: number;
  chatMessages: ChatMessage[];
  demoConnections?: {
    myPhoneNumber: string | null;
    myInviteCode?: string;
    connectionPrivacyMode?: ConnectionPrivacyMode;
    friends: FriendConnection[];
    incomingRequests: FriendConnection[];
    outgoingRequests: FriendConnection[];
  };
  demoSafePeers?: {
    peerPrivacy: PeerPrivacyProfile;
    peerDirectory: PeerDirectoryProfile[];
    peerFriends: PeerFriend[];
    peerMessages: PeerMessage[];
    peerSuggestions: PeerSuggestion[];
    safetyReports: SafetyReport[];
  };
}

const loadPersistedState = (): PersistedState | null => {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PersistedState;
  } catch {
    return null;
  }
};

const computeVolunteerProfile = (
  hours: number,
  effectiveRating = 4.75
): VolunteerProfile => {
  const evalResult = evaluateCtvTier(hours, effectiveRating);
  const { currentTier, nextTier } = evalResult;
  return {
    ...INITIAL_VOLUNTEER_PROFILE,
    totalHours: evalResult.totalHours,
    effectiveRating: evalResult.effectiveRating,
    tierId: currentTier.id,
    platformCommissionPct: currentTier.platformCommissionPct,
    ctvSharePct: currentTier.ctvSharePct,
    ctvHourlyRate: currentTier.ctvHourlyRate,
    rankTitle: `${currentTier.name} (${currentTier.title})`,
    nextRankHours: nextTier ? nextTier.minHours : currentTier.minHours,
    nextRankTitle: nextTier
      ? `${nextTier.name} (${nextTier.ctvSharePct}% CTV)`
      : 'Đã đạt hạng cao nhất (Kim Cương)',
  };
};

const AnNhienContext = createContext<AnNhienContextValue | null>(null);

export const AnNhienProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, getIdToken, updateAuthDisplayProfile } = useAuth();
  const saved = useMemo(() => loadPersistedState(), []);

  const [appMode, setAppMode] = useState<AppMode>('real');
  const [viewLayout, setViewLayoutState] = useState<ViewLayoutMode>(() => {
    try {
      const stored = window.localStorage.getItem(VIEW_LAYOUT_STORAGE_KEY);
      return stored === 'desktop' ? 'desktop' : 'phone';
    } catch {
      return 'phone';
    }
  });
  const [canUseDesktopLayout, setCanUseDesktopLayout] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= DESKTOP_LAYOUT_MIN_WIDTH : true
  );
  const [accountRole, setAccountRole] = useState<UserRole | null>(null);
  const [hasProfileDoc, setHasProfileDoc] = useState<boolean>(false);
  const [isVerifiedAdmin, setIsVerifiedAdmin] = useState<boolean>(false);
  const [starterMode, setStarterMode] = useState<StarterDataMode>('blank');
  const [firestoreError, setFirestoreError] = useState<Error | null>(null);
  const [cloudStateLoaded, setCloudStateLoaded] = useState<boolean>(false);
  const [manualSyncScope, setManualSyncScope] = useState<
    'all' | 'dashboard' | 'schedule' | null
  >(null);
  const [accountSheetOpen, setAccountSheetOpen] = useState<boolean>(false);
  const [connectionsSheetOpen, setConnectionsSheetOpen] = useState<boolean>(false);
  const [adminPinOpen, setAdminPinOpen] = useState<boolean>(false);
  const [activeRole, setActiveRoleState] = useState<UserRole>('senior');

  // Synced User Profile (Google Account defaults + custom Display Name & Avatar)
  const [savedProfileName, setSavedProfileName] = useState<string | null>(() => {
    try {
      const raw = window.localStorage.getItem('annhien_demo_profile_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { displayName?: string };
      return typeof parsed.displayName === 'string' && parsed.displayName.trim()
        ? parsed.displayName.trim()
        : null;
    } catch {
      return null;
    }
  });
  const [savedProfilePhoto, setSavedProfilePhoto] = useState<string | null>(() => {
    try {
      const raw = window.localStorage.getItem('annhien_demo_profile_v1');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { photoUrl?: string | null };
      return typeof parsed.photoUrl === 'string' ? parsed.photoUrl : null;
    } catch {
      return null;
    }
  });

  // Family & Friend Safe Connections state
  const [myPhoneNumber, setMyPhoneNumber] = useState<string | null>(
    saved?.demoConnections?.myPhoneNumber ?? INITIAL_DEMO_CONNECTIONS.myPhoneNumber
  );
  const [myInviteCode, setMyInviteCode] = useState<string>(
    saved?.demoConnections?.myInviteCode ?? INITIAL_DEMO_CONNECTIONS.myInviteCode
  );
  const [connectionPrivacyMode, setConnectionPrivacyMode] =
    useState<ConnectionPrivacyMode>(
      saved?.demoConnections?.connectionPrivacyMode ??
        INITIAL_DEMO_CONNECTIONS.connectionPrivacyMode
    );
  const [friends, setFriends] = useState<FriendConnection[]>(
    saved?.demoConnections?.friends ?? INITIAL_DEMO_CONNECTIONS.friends
  );
  const [incomingRequests, setIncomingRequests] = useState<FriendConnection[]>(
    saved?.demoConnections?.incomingRequests ?? INITIAL_DEMO_CONNECTIONS.incomingRequests
  );
  const [outgoingRequests, setOutgoingRequests] = useState<FriendConnection[]>(
    saved?.demoConnections?.outgoingRequests ?? INITIAL_DEMO_CONNECTIONS.outgoingRequests
  );
  const [connectionsLoading, setConnectionsLoading] = useState<boolean>(false);

  // Safe Same-Age Peer Connections state
  const [peerPrivacy, setPeerPrivacy] = useState<PeerPrivacyProfile>(
    saved?.demoSafePeers?.peerPrivacy ?? INITIAL_PEER_PRIVACY_PROFILE
  );
  const [peerDirectory, setPeerDirectory] = useState<PeerDirectoryProfile[]>(
    saved?.demoSafePeers?.peerDirectory ?? VERIFIED_PEER_QR_DIRECTORY
  );
  const [peerFriends, setPeerFriends] = useState<PeerFriend[]>(
    saved?.demoSafePeers?.peerFriends ?? INITIAL_PEER_FRIENDS
  );
  const [peerMessages, setPeerMessages] = useState<PeerMessage[]>(
    saved?.demoSafePeers?.peerMessages ?? INITIAL_PEER_MESSAGES
  );
  const [peerSuggestions, setPeerSuggestions] = useState<PeerSuggestion[]>(
    saved?.demoSafePeers?.peerSuggestions ?? INITIAL_PEER_SUGGESTIONS
  );
  const [safetyReports, setSafetyReports] = useState<SafetyReport[]>(
    saved?.demoSafePeers?.safetyReports ?? INITIAL_SAFETY_REPORTS
  );
  const [locketPosts, setLocketPosts] = useState<LocketPost[]>(
    saved?.locketPosts ?? INITIAL_LOCKET_POSTS
  );
  const [reminders, setReminders] = useState<Reminder[]>(saved?.reminders ?? INITIAL_REMINDERS);
  const [medicationSlots, setMedicationSlots] = useState<MedicationSlot[]>(
    saved?.medicationSlots && saved.medicationSlots.length === 4
      ? saved.medicationSlots
      : INITIAL_MEDICATION_SLOTS
  );
  const [seniorSettings, setSeniorSettings] = useState<SeniorDisplaySettings>(
    saved?.seniorSettings
      ? { ...DEFAULT_SENIOR_DISPLAY_SETTINGS, ...saved.seniorSettings }
      : DEFAULT_SENIOR_DISPLAY_SETTINGS
  );
  const [shifts, setShifts] = useState<CompanionShift[]>(saved?.shifts ?? INITIAL_SHIFTS);
  const [activeShiftId, setActiveShiftId] = useState<string>(
    saved?.activeShiftId ?? INITIAL_SHIFTS[0].id
  );
  const [reports, setReports] = useState<ShiftReport[]>(saved?.reports ?? INITIAL_REPORTS);
  const [ratingDisputes, setRatingDisputes] = useState<RatingDispute[]>(
    saved?.ratingDisputes ?? INITIAL_RATING_DISPUTES
  );
  const [payments, setPayments] = useState<PaymentTransaction[]>(
    saved?.payments && saved.payments.length > 0 ? saved.payments : INITIAL_PAYMENTS
  );
  const [payouts, setPayouts] = useState<PayoutRequest[]>(
    saved?.payouts && saved.payouts.length > 0 ? saved.payouts : INITIAL_PAYOUTS
  );
  const [emergency, setEmergency] = useState<EmergencyState>(
    saved?.emergency ?? { active: false }
  );
  const [volunteer, setVolunteer] = useState<VolunteerProfile>(
    saved?.volunteer ?? INITIAL_VOLUNTEER_PROFILE
  );
  const [preferredCompanionId, setPreferredCompanionId] = useState<string | null>(
    saved?.preferredCompanionId ?? null
  );
  const [weeklySummary, setWeeklySummary] = useState<WeeklySummaryData | null>(
    saved?.weeklySummary ?? null
  );
  const [sleepTracker, setSleepTracker] = useState<SleepTrackerState>(
    saved?.sleepTracker && Array.isArray(saved.sleepTracker.history)
      ? saved.sleepTracker
      : INITIAL_SLEEP_TRACKER
  );
  const [weeklyFreeHoursUsed, setWeeklyFreeHoursUsed] = useState<number>(
    typeof saved?.weeklyFreeHoursUsed === 'number' ? saved.weeklyFreeHoursUsed : 0
  );
  const [weeklyCommunityHours, setWeeklyCommunityHours] = useState<number>(
    typeof saved?.weeklyCommunityHours === 'number' ? saved.weeklyCommunityHours : 0
  );
  const [weeklySummaryLoading, setWeeklySummaryLoading] = useState(false);
  const [weeklySummaryError, setWeeklySummaryError] = useState<string | null>(null);

  const [chatOpen, setChatOpen] = useState(false);
  const [wordExportOpen, setWordExportOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    saved?.chatMessages && saved.chatMessages.length > 0
      ? saved.chatMessages.map((m) =>
          m.id === 'welcome-1' ? DEFAULT_WELCOME_CHAT : m
        )
      : [DEFAULT_WELCOME_CHAT]
  );
  const [chatLoading, setChatLoading] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [unreadBadges, setUnreadBadges] = useState<Record<UserRole, number>>({
    senior: 0,
    family: 0,
    volunteer: 0,
    admin: 0,
  });
  const [directConversations, setDirectConversations] = useState<DirectConversation[]>([]);
  const [liveLocketPosts, setLiveLocketPosts] = useState<LocketPost[]>([]);
  const [incomingLiveLocket, setIncomingLiveLocket] = useState<LocketPost | null>(null);
  const [pendingDemoIncomingLocket, setPendingDemoIncomingLocket] = useState<LocketPost | null>(
    null
  );
  const liveLocketHydratedRef = useRef(false);
  const liveLocketWatermarkRef = useRef(0);
  const localDeviceIdRef = useRef<string>(getOrCreateDeviceId());
  const activeRoleRef = useRef<UserRole>(activeRole);
  useEffect(() => {
    activeRoleRef.current = activeRole;
  }, [activeRole]);
  const [directChatSeenMap, setDirectChatSeenMap] = useState<Record<string, number>>(() => {
    try {
      const raw = window.localStorage.getItem('annhien_direct_chat_seen_v1');
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  const showToast = useCallback(
    (text: string, tone: 'default' | 'safe' | 'sos' = 'default') => {
      const id = Date.now();
      setToast({ id, text, tone });
      window.setTimeout(() => {
        setToast((prev) => (prev && prev.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const handleFsMutationError = useCallback(
    (err: unknown) => {
      const friendly = formatFriendlyFirestoreError(err);
      showToast(friendly.message, 'sos');
      if (friendly.upgradeUrl) {
        setFirestoreError(err instanceof Error ? err : new Error(String(err)));
      }
    },
    [showToast]
  );

  // Reset cloud role & Firestore subscription when user signs out
  const userUid = user?.uid ?? null;
  const userDisplayName = user?.displayName ?? null;
  const isRealAuthed = appMode === 'real' && Boolean(userUid);

  const applyConnectionsOverview = useCallback(
    (overview: {
      myPhoneNumber?: string | null;
      myInviteCode?: string;
      connectionPrivacyMode?: ConnectionPrivacyMode;
      friends?: FriendConnection[];
      incomingRequests?: FriendConnection[];
      outgoingRequests?: FriendConnection[];
    }) => {
      setMyPhoneNumber(overview.myPhoneNumber ?? null);
      if (overview.myInviteCode) setMyInviteCode(overview.myInviteCode);
      if (overview.connectionPrivacyMode) {
        setConnectionPrivacyMode(overview.connectionPrivacyMode);
      }
      setFriends(Array.isArray(overview.friends) ? overview.friends : []);
      setIncomingRequests(
        Array.isArray(overview.incomingRequests) ? overview.incomingRequests : []
      );
      setOutgoingRequests(
        Array.isArray(overview.outgoingRequests) ? overview.outgoingRequests : []
      );
    },
    []
  );

  const refreshConnections = useCallback(async () => {
    if (!isRealAuthed) return;
    // Live Firestore onSnapshot keeps friendConnections & inviteCode continuously synced
    setConnectionsLoading(false);
  }, [isRealAuthed]);

  const refreshSafePeers = useCallback(async () => {
    if (!isRealAuthed) return;
    // Live Firestore onSnapshot keeps peerFriends, peerMessages, peerSuggestions & safetyReports synced
  }, [isRealAuthed]);

  const resetStateToEmptyReal = useCallback(() => {
    setLocketPosts([]);
    setReminders([]);
    setMedicationSlots(createEmptyMedicationSlots());
    setSeniorSettings(DEFAULT_SENIOR_DISPLAY_SETTINGS);
    setShifts([]);
    setActiveShiftId('');
    setReports([]);
    setRatingDisputes([]);
    setPayments([]);
    setPayouts([]);
    setEmergency({ active: false });
    setVolunteer(computeVolunteerProfile(0, 0));
    setPreferredCompanionId(null);
    setWeeklySummary(null);
    setSleepTracker(createEmptySleepTracker());
    setWeeklyFreeHoursUsed(0);
    setWeeklyCommunityHours(0);
    setChatMessages([REAL_WELCOME_CHAT]);
    setUnreadBadges({ senior: 0, family: 0, volunteer: 0, admin: 0 });
    setMyPhoneNumber(null);
    setMyInviteCode('');
    setConnectionPrivacyMode('balanced_greeting');
    setFriends([]);
    setIncomingRequests([]);
    setOutgoingRequests([]);
    setPeerPrivacy(EMPTY_REAL_PEER_PRIVACY);
    setPeerDirectory(VERIFIED_PEER_QR_DIRECTORY);
    setPeerFriends([]);
    setPeerMessages([]);
    setPeerSuggestions([]);
    setSafetyReports([]);
  }, []);

  const hydrateDemoStateFromStorage = useCallback(() => {
    const localSaved = loadPersistedState();
    setLocketPosts(localSaved?.locketPosts ?? INITIAL_LOCKET_POSTS);
    setReminders(localSaved?.reminders ?? INITIAL_REMINDERS);
    setMedicationSlots(
      localSaved?.medicationSlots && localSaved.medicationSlots.length === 4
        ? localSaved.medicationSlots
        : INITIAL_MEDICATION_SLOTS
    );
    setSeniorSettings(
      localSaved?.seniorSettings
        ? { ...DEFAULT_SENIOR_DISPLAY_SETTINGS, ...localSaved.seniorSettings }
        : DEFAULT_SENIOR_DISPLAY_SETTINGS
    );
    const demoShifts = localSaved?.shifts ?? INITIAL_SHIFTS;
    setShifts(demoShifts);
    setActiveShiftId(localSaved?.activeShiftId ?? demoShifts[0]?.id ?? '');
    setReports(localSaved?.reports ?? INITIAL_REPORTS);
    setRatingDisputes(localSaved?.ratingDisputes ?? INITIAL_RATING_DISPUTES);
    setPayments(
      localSaved?.payments && localSaved.payments.length > 0
        ? localSaved.payments
        : INITIAL_PAYMENTS
    );
    setPayouts(
      localSaved?.payouts && localSaved.payouts.length > 0
        ? localSaved.payouts
        : INITIAL_PAYOUTS
    );
    setEmergency(localSaved?.emergency ?? { active: false });
    setVolunteer(localSaved?.volunteer ?? INITIAL_VOLUNTEER_PROFILE);
    setPreferredCompanionId(localSaved?.preferredCompanionId ?? null);
    setWeeklySummary(localSaved?.weeklySummary ?? null);
    setSleepTracker(
      localSaved?.sleepTracker && Array.isArray(localSaved.sleepTracker.history)
        ? localSaved.sleepTracker
        : INITIAL_SLEEP_TRACKER
    );
    setWeeklyFreeHoursUsed(
      typeof localSaved?.weeklyFreeHoursUsed === 'number'
        ? localSaved.weeklyFreeHoursUsed
        : 0
    );
    setWeeklyCommunityHours(
      typeof localSaved?.weeklyCommunityHours === 'number'
        ? localSaved.weeklyCommunityHours
        : 0
    );
    setChatMessages(
      localSaved?.chatMessages && localSaved.chatMessages.length > 0
        ? localSaved.chatMessages.map((m) =>
            m.id === 'welcome-1' ? DEFAULT_WELCOME_CHAT : m
          )
        : [DEFAULT_WELCOME_CHAT]
    );
    applyConnectionsOverview(localSaved?.demoConnections ?? INITIAL_DEMO_CONNECTIONS);
    if (localSaved?.demoSafePeers) {
      setPeerPrivacy(localSaved.demoSafePeers.peerPrivacy);
      setPeerDirectory(localSaved.demoSafePeers.peerDirectory);
      setPeerFriends(localSaved.demoSafePeers.peerFriends);
      setPeerMessages(localSaved.demoSafePeers.peerMessages);
      setPeerSuggestions(localSaved.demoSafePeers.peerSuggestions);
      setSafetyReports(localSaved.demoSafePeers.safetyReports);
    } else {
      setPeerPrivacy(INITIAL_PEER_PRIVACY_PROFILE);
      setPeerDirectory(VERIFIED_PEER_QR_DIRECTORY);
      setPeerFriends(INITIAL_PEER_FRIENDS);
      setPeerMessages(INITIAL_PEER_MESSAGES);
      setPeerSuggestions(INITIAL_PEER_SUGGESTIONS);
      setSafetyReports(INITIAL_SAFETY_REPORTS);
    }
  }, [applyConnectionsOverview]);

  const isInitialCloudHydrating = appMode === 'real' && Boolean(userUid) && !cloudStateLoaded;
  const isSyncingData = isInitialCloudHydrating || manualSyncScope !== null;
  const syncingScope: 'all' | 'dashboard' | 'schedule' | null = isInitialCloudHydrating
    ? 'all'
    : manualSyncScope;

  const refreshAppData = useCallback(
    async (scope: 'all' | 'dashboard' | 'schedule' = 'all') => {
      if (manualSyncScope !== null) return;
      setManualSyncScope(scope);
      const minShimmerMs = isRealAuthed ? 420 : 520;
      const minDelay = new Promise<void>((resolve) => {
        window.setTimeout(resolve, minShimmerMs);
      });
      const scopeLabel =
        scope === 'dashboard'
          ? 'tổng quan'
          : scope === 'schedule'
            ? 'lịch đồng hành'
            : 'hệ thống';

      try {
        if (isRealAuthed && user) {
          const [verified] = await Promise.all([checkIsVerifiedAdminFs(user), minDelay]);
          setIsVerifiedAdmin(verified);
          showToast(`Đã đồng bộ thời gian thực ${scopeLabel} với Cloud Firestore`, 'safe');
        } else {
          await minDelay;
          showToast(`Đã cập nhật dữ liệu ${scopeLabel} mới nhất`, 'safe');
        }
      } catch (err) {
        handleFsMutationError(err);
      } finally {
        setManualSyncScope(null);
      }
    },
    [manualSyncScope, isRealAuthed, user, showToast, handleFsMutationError]
  );

  // Switch back to Real mode automatically when a Google account signs in
  useEffect(() => {
    if (userUid) {
      setAppMode('real');
    }
  }, [userUid]);

  // Real-Time Cloud Firestore Workspace Subscription (Strict Isolation from Demo Mode)
  useEffect(() => {
    if (!userUid) {
      setAccountRole(null);
      setHasProfileDoc(false);
      setIsVerifiedAdmin(false);
      setCloudStateLoaded(false);
      setFirestoreError(null);
      try {
        const raw = window.localStorage.getItem('annhien_demo_profile_v1');
        if (raw) {
          const parsed = JSON.parse(raw) as {
            displayName?: string | null;
            photoUrl?: string | null;
          };
          setSavedProfileName(
            typeof parsed.displayName === 'string' && parsed.displayName.trim()
              ? parsed.displayName.trim()
              : null
          );
          setSavedProfilePhoto(
            typeof parsed.photoUrl === 'string' ? parsed.photoUrl : null
          );
        } else {
          setSavedProfileName(null);
          setSavedProfilePhoto(null);
        }
      } catch {
        setSavedProfileName(null);
        setSavedProfilePhoto(null);
      }
      hydrateDemoStateFromStorage();
      return;
    }

    if (appMode === 'demo') {
      return;
    }

    // Independent Google account in Real mode: wipe any prior Demo/previous-account state immediately
    setAccountRole(null);
    setHasProfileDoc(false);
    setSavedProfileName(null);
    setSavedProfilePhoto(null);
    setFirestoreError(null);
    resetStateToEmptyReal();

    let cancelled = false;
    let didGreet = false;
    setCloudStateLoaded(false);

    const hydrationTimeout = window.setTimeout(() => {
      if (!cancelled) setCloudStateLoaded(true);
    }, 6000);

    if (user) {
      void checkIsVerifiedAdminFs(user).then((verified) => {
        if (!cancelled) setIsVerifiedAdmin(verified);
      });
    }

    const unsubscribe = subscribeUserWorkspaceFs(
      userUid,
      {
        onProfile: (profile) => {
          if (cancelled) return;
          if (!profile) {
            setHasProfileDoc(false);
            setAccountRole(null);
            return;
          }
          setHasProfileDoc(true);
          setAccountRole(profile.accountRole);
          setActiveRoleState(profile.accountRole);
          setSavedProfileName(profile.displayName || null);
          setSavedProfilePhoto(profile.photoUrl);
          setMyPhoneNumber(profile.phoneNumber || null);
          setMyInviteCode(profile.inviteCode || '');
          setConnectionPrivacyMode(profile.connectionPrivacyMode);
          setSeniorSettings(profile.seniorSettings);
          setPeerPrivacy(profile.peerPrivacy);
          setSleepTracker(profile.sleepTracker);
          setWeeklyFreeHoursUsed(profile.weeklyFreeHoursUsed);
          setWeeklyCommunityHours(profile.weeklyCommunityHours);
          setVolunteer((prev) =>
            computeVolunteerProfile(profile.volunteerHours, prev.effectiveRating)
          );
          setPreferredCompanionId(profile.preferredCompanionId || null);
          setWeeklySummary(profile.weeklySummary);
          setStarterMode(profile.starterMode);

          if (!didGreet) {
            didGreet = true;
            const greetedName = profile.displayName?.trim() || userDisplayName || 'bạn';
            showToast(`Xin chào ${greetedName} · Đã đồng bộ Cloud Firestore`, 'safe');
          }
        },
        onMedications: (slots) => {
          if (!cancelled) setMedicationSlots(slots);
        },
        onReminders: (list) => {
          if (!cancelled) setReminders(list);
        },
        onLocketPosts: (list) => {
          if (!cancelled) setLocketPosts(list);
        },
        onChatMessages: (list) => {
          if (!cancelled) {
            setChatMessages(
              list.length > 0 ? [REAL_WELCOME_CHAT, ...list] : [REAL_WELCOME_CHAT]
            );
          }
        },
        onPeerFriends: (list) => {
          if (!cancelled) setPeerFriends(list);
        },
        onPeerMessages: (list) => {
          if (!cancelled) setPeerMessages(list);
        },
        onPeerSuggestions: (list) => {
          if (!cancelled) setPeerSuggestions(list);
        },
        onSafetyReports: (list) => {
          if (!cancelled) setSafetyReports(list);
        },
        onShifts: (list) => {
          if (!cancelled) {
            setShifts(list);
            setActiveShiftId((prev) =>
              list.some((s) => s.id === prev) ? prev : (list[0]?.id ?? '')
            );
          }
        },
        onShiftReports: (list) => {
          if (!cancelled) setReports(list);
        },
        onRatingDisputes: (list) => {
          if (!cancelled) setRatingDisputes(list);
        },
        onPayments: (list) => {
          if (!cancelled) setPayments(list);
        },
        onPayouts: (list) => {
          if (!cancelled) setPayouts(list);
        },
        onEmergency: (em) => {
          if (!cancelled) setEmergency(em);
        },
        onFriendConnections: (conns) => {
          if (!cancelled) {
            setFriends(conns.friends);
            setIncomingRequests(conns.incomingRequests);
            setOutgoingRequests(conns.outgoingRequests);
          }
        },
        onInitialReady: () => {
          if (!cancelled) {
            setCloudStateLoaded(true);
            window.clearTimeout(hydrationTimeout);
          }
        },
      },
      (err) => {
        if (cancelled) return;
        setCloudStateLoaded(true);
        window.clearTimeout(hydrationTimeout);
        handleFsMutationError(err);
      }
    );

    return () => {
      cancelled = true;
      window.clearTimeout(hydrationTimeout);
      unsubscribe();
    };
  }, [
    userUid,
    user,
    userDisplayName,
    appMode,
    showToast,
    resetStateToEmptyReal,
    hydrateDemoStateFromStorage,
    handleFsMutationError,
  ]);

  // Persist Demo cache ONLY in Demo mode (Real mode persists 100% in Cloud Firestore)
  useEffect(() => {
    if (appMode === 'real') {
      return;
    }

    const buildPayload = (includePostVoice: boolean): PersistedState => {
      const sanitizedPosts = locketPosts.map((p) => {
        const keepVoice =
          includePostVoice &&
          typeof p.voiceAudioUrl === 'string' &&
          p.voiceAudioUrl.startsWith('data:audio/') &&
          p.voiceAudioUrl.length <= 900_000;
        return {
          ...p,
          voiceAudioUrl: keepVoice ? p.voiceAudioUrl : undefined,
          replies: p.replies?.map(({ audioUrl: _drop, ...rest }) => rest),
        };
      });
      return {
        locketPosts: sanitizedPosts,
        reminders,
        medicationSlots,
        seniorSettings,
        shifts,
        activeShiftId,
        reports,
        ratingDisputes,
        payments,
        payouts,
        emergency,
        volunteer,
        preferredCompanionId,
        weeklySummary,
        sleepTracker,
        weeklyFreeHoursUsed,
        weeklyCommunityHours,
        chatMessages,
        demoConnections: {
          myPhoneNumber,
          myInviteCode,
          connectionPrivacyMode,
          friends,
          incomingRequests,
          outgoingRequests,
        },
        demoSafePeers: {
          peerPrivacy,
          peerDirectory,
          peerFriends,
          peerMessages: peerMessages.map(({ audioUrl: _drop, ...rest }) => rest),
          peerSuggestions,
          safetyReports,
        },
      };
    };

    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(buildPayload(true)));
    } catch {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(buildPayload(false)));
      } catch {
        // ignore
      }
    }
  }, [
    appMode,
    userUid,
    cloudStateLoaded,
    locketPosts,
    reminders,
    medicationSlots,
    seniorSettings,
    shifts,
    activeShiftId,
    reports,
    ratingDisputes,
    payments,
    payouts,
    emergency,
    volunteer,
    preferredCompanionId,
    weeklySummary,
    sleepTracker,
    weeklyFreeHoursUsed,
    weeklyCommunityHours,
    chatMessages,
    myPhoneNumber,
    myInviteCode,
    connectionPrivacyMode,
    friends,
    incomingRequests,
    outgoingRequests,
    peerPrivacy,
    peerDirectory,
    peerFriends,
    peerMessages,
    peerSuggestions,
    safetyReports,
  ]);

  const volunteerWallet = useMemo(() => {
    const completedShiftEarnings = shifts
      .filter((s) => s.status === 'completed')
      .reduce((sum, s) => sum + s.compensation, 0);
    const pendingHoldings = shifts
      .filter((s) => s.status === 'upcoming' || s.status === 'checked_in')
      .reduce((sum, s) => sum + s.compensation, 0);
    const pendingWithdrawals = payouts
      .filter((p) => p.status === 'pending')
      .reduce((sum, p) => sum + p.amount, 0);
    const totalWithdrawn = payouts
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + p.amount, 0);
    const baseEarnings = appMode === 'demo' ? VOLUNTEER_BASE_COMPLETED_EARNINGS : 0;
    const totalLifetimeEarned = baseEarnings + completedShiftEarnings;
    const availableBalance = Math.max(
      0,
      totalLifetimeEarned - pendingWithdrawals - totalWithdrawn
    );
    return {
      availableBalance,
      pendingHoldings,
      pendingWithdrawals,
      totalWithdrawn,
      totalLifetimeEarned,
    };
  }, [appMode, shifts, payouts]);

  const volunteerEffectiveRating = useMemo(
    () =>
      appMode === 'demo'
        ? calculateEffectiveCtvRating(reports)
        : calculateEffectiveCtvRating(reports, 0, 0),
    [appMode, reports]
  );

  const volunteerTier = useMemo<CtvTierEvaluation>(
    () => evaluateCtvTier(volunteer.totalHours, volunteerEffectiveRating),
    [volunteer.totalHours, volunteerEffectiveRating]
  );

  const userProfile = useMemo<UserProfileState>(() => {
    const rawGoogleName =
      user?.displayName?.trim() ||
      (user?.email && user.email.includes('@') ? user.email.split('@')[0] : null);
    const rawGooglePhoto = user?.photoURL?.trim() || null;

    if (user) {
      const resolvedName = savedProfileName?.trim() || rawGoogleName || 'Người dùng An Niên';
      const resolvedPhoto =
        savedProfilePhoto !== null ? savedProfilePhoto : (rawGooglePhoto ?? '');
      return {
        displayName: resolvedName,
        photoUrl: resolvedPhoto,
        email: user.email || '',
        googleDisplayName: rawGoogleName,
        googlePhotoUrl: rawGooglePhoto,
        isCustomName: Boolean(rawGoogleName && resolvedName !== rawGoogleName),
        isCustomPhoto: Boolean(
          savedProfilePhoto !== null && savedProfilePhoto !== (rawGooglePhoto ?? '')
        ),
        isSignedIn: true,
      };
    }

    return {
      displayName: savedProfileName?.trim() || '',
      photoUrl: savedProfilePhoto ?? '',
      email: '',
      googleDisplayName: null,
      googlePhotoUrl: null,
      isCustomName: Boolean(savedProfileName?.trim()),
      isCustomPhoto: Boolean(savedProfilePhoto !== null && savedProfilePhoto !== ''),
      isSignedIn: false,
    };
  }, [user, savedProfileName, savedProfilePhoto]);

  const markDirectConversationSeen = useCallback(
    (conversationId: string, seenAtMs = Date.now()) => {
      setDirectChatSeenMap((prev) => {
        const current = prev[conversationId] ?? 0;
        if (seenAtMs <= current) return prev;
        const next = { ...prev, [conversationId]: seenAtMs };
        try {
          window.localStorage.setItem('annhien_direct_chat_seen_v1', JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    },
    []
  );

  // Real-time direct chat conversation list subscription
  useEffect(() => {
    if (appMode !== 'real' || !userUid) {
      setDirectConversations([]);
      return;
    }
    const unsub = subscribeMyConversationsFs(userUid, (list) => {
      setDirectConversations(list);
    });
    return () => unsub();
  }, [appMode, userUid]);

  // High-speed real-time Family Locket subscription (1 shared account & 2 Google accounts)
  useEffect(() => {
    if (appMode !== 'real' || !userUid) {
      setLiveLocketPosts([]);
      setIncomingLiveLocket(null);
      liveLocketHydratedRef.current = false;
      liveLocketWatermarkRef.current = 0;
      return;
    }

    liveLocketHydratedRef.current = false;
    liveLocketWatermarkRef.current = 0;

    const unsub = subscribeLiveLocketPostsFs(userUid, (list) => {
      setLiveLocketPosts(list);

      const maxMs = list.reduce((acc, item) => Math.max(acc, item.createdAtMs ?? 0), 0);
      if (!liveLocketHydratedRef.current) {
        // First snapshot initializes watermark only — never trigger an arrival popup on cold load
        liveLocketHydratedRef.current = true;
        liveLocketWatermarkRef.current = Math.max(maxMs, Date.now() - 2000);
        return;
      }

      const myDeviceId = localDeviceIdRef.current;
      const newestArrival = list.find((item) => {
        const ts = item.createdAtMs ?? 0;
        if (ts <= liveLocketWatermarkRef.current) return false;
        // Never pop up over the sending device itself
        if (item.senderDeviceId && item.senderDeviceId === myDeviceId) return false;
        // In 2-account mode, only pop up on the recipient account
        if (item.deliveryMode === 'two_accounts' && item.recipientUid !== userUid) {
          return false;
        }
        return true;
      });

      if (maxMs > liveLocketWatermarkRef.current) {
        liveLocketWatermarkRef.current = maxMs;
      }

      if (newestArrival) {
        if (activeRoleRef.current === 'senior') {
          setIncomingLiveLocket(newestArrival);
          playGentleLocketChime();
          void markLiveLocketSeenFs(newestArrival.id);
        } else {
          showToast(`Ảnh Locket mới từ ${newestArrival.senderName} đã đồng bộ`, 'safe');
        }
      }
    });

    return () => unsub();
  }, [appMode, userUid]);

  // In Demo mode, if Family just sent a Locket and user switches to Senior role, show the live popup!
  useEffect(() => {
    if (appMode === 'demo' && activeRole === 'senior' && pendingDemoIncomingLocket) {
      setIncomingLiveLocket(pendingDemoIncomingLocket);
      setPendingDemoIncomingLocket(null);
      playGentleLocketChime();
    }
  }, [appMode, activeRole, pendingDemoIncomingLocket]);

  // Unified Locket feed (Real-time liveLocketPosts merged ahead of legacy posts)
  const mergedLocketPosts = useMemo(() => {
    if (appMode !== 'real') return locketPosts;
    const seenIds = new Set<string>();
    const combined: LocketPost[] = [];
    for (const p of liveLocketPosts) {
      if (!seenIds.has(p.id)) {
        seenIds.add(p.id);
        combined.push(p);
      }
    }
    for (const p of locketPosts) {
      if (!seenIds.has(p.id)) {
        seenIds.add(p.id);
        combined.push(p);
      }
    }
    return combined;
  }, [appMode, liveLocketPosts, locketPosts]);

  // Favorite keepsake vault sorted newest-favorited first
  const favoriteLocketPosts = useMemo(() => {
    return mergedLocketPosts
      .filter((p) => Boolean(p.isFavorite))
      .sort(
        (a, b) =>
          (b.favoritedAtMs ?? b.createdAtMs ?? 0) - (a.favoritedAtMs ?? a.createdAtMs ?? 0)
      );
  }, [mergedLocketPosts]);

  // Keep incomingLiveLocket synced with live replies & favorite toggles while overlay is open
  useEffect(() => {
    if (!incomingLiveLocket) return;
    const latest = mergedLocketPosts.find((p) => p.id === incomingLiveLocket.id);
    if (latest && latest !== incomingLiveLocket) {
      setIncomingLiveLocket(latest);
    }
  }, [mergedLocketPosts, incomingLiveLocket]);

  const dismissIncomingLiveLocket = useCallback(() => {
    setIncomingLiveLocket(null);
  }, []);

  const openLiveLocketShowcase = useCallback(
    (post: LocketPost) => {
      setIncomingLiveLocket(post);
      if (appMode === 'real' && post.isLiveSync && !post.seenByRecipientAtMs) {
        void markLiveLocketSeenFs(post.id);
      }
    },
    [appMode]
  );

  // Automatically index signed-in user's email & phone hashes for Google Contacts & direct lookup
  useEffect(() => {
    if (appMode !== 'real' || !userUid || !cloudStateLoaded || !accountRole) {
      return;
    }
    void registerMyContactLookupFs(userUid, {
      email: user?.email ?? null,
      phoneNumber: myPhoneNumber,
      displayName: userProfile.displayName || user?.displayName || 'Thành viên An Niên',
      photoUrl: userProfile.photoUrl || '',
      role: accountRole,
    });
  }, [
    appMode,
    userUid,
    cloudStateLoaded,
    accountRole,
    user?.email,
    user?.displayName,
    myPhoneNumber,
    userProfile.displayName,
    userProfile.photoUrl,
  ]);

  const unreadDirectChatCount = useMemo(() => {
    if (appMode === 'demo') {
      return directChatSeenMap['demo_shared_family'] ? 0 : 1;
    }
    if (!userUid) return 0;
    const mySharedPersona = getSavedSharedPersona(accountRole ?? activeRole);
    return directConversations.reduce((count, conv) => {
      if (!conv.lastMessageType || !conv.lastMessageAtMs) return count;
      const seenAt = directChatSeenMap[conv.id] ?? 0;
      if (conv.lastMessageAtMs <= seenAt) return count;
      const sentByMe =
        conv.kind === 'shared_account'
          ? conv.lastMessageSenderPersona === mySharedPersona
          : conv.lastMessageSenderUid === userUid;
      return sentByMe ? count : count + 1;
    }, 0);
  }, [appMode, userUid, accountRole, activeRole, directConversations, directChatSeenMap]);

  const updateUserProfile: AnNhienContextValue['updateUserProfile'] = useCallback(
    async (patch) => {
      let nextName = savedProfileName;
      if (patch.displayName !== undefined) {
        const cleaned = patch.displayName.trim().replace(/\s+/g, ' ');
        if (cleaned.length < 2 || cleaned.length > 60) {
          return { ok: false, error: 'Tên hiển thị cần từ 2 đến 60 ký tự.' };
        }
        nextName = cleaned;
      }

      let nextPhoto = savedProfilePhoto;
      if (patch.photoUrl !== undefined) {
        nextPhoto = patch.photoUrl === null ? '' : patch.photoUrl.trim();
      }

      if (user && appMode === 'real') {
        try {
          const resolvedName =
            nextName ||
            user.displayName?.trim() ||
            (user.email?.includes('@') ? user.email.split('@')[0] : 'Người dùng An Niên');
          const resolvedPhoto = nextPhoto !== null ? nextPhoto : (user.photoURL?.trim() || '');
          if (hasProfileDoc) {
            await updateUserDisplayProfileFs(user.uid, myInviteCode, {
              displayName: resolvedName,
              photoUrl: resolvedPhoto,
            });
          }
          if (patch.displayName !== undefined) setSavedProfileName(resolvedName);
          if (patch.photoUrl !== undefined) setSavedProfilePhoto(resolvedPhoto);

          await updateAuthDisplayProfile({
            displayName: patch.displayName !== undefined ? resolvedName : undefined,
            photoURL:
              patch.photoUrl !== undefined && resolvedPhoto.startsWith('https://')
                ? resolvedPhoto
                : undefined,
          });
          showToast('Đã cập nhật ảnh đại diện và hồ sơ lên Cloud Firestore', 'safe');
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          const friendly = formatFriendlyFirestoreError(err);
          return { ok: false, error: friendly.message };
        }
      }

      // Demo mode local persistence
      if (patch.displayName !== undefined) setSavedProfileName(nextName);
      if (patch.photoUrl !== undefined) setSavedProfilePhoto(nextPhoto);
      try {
        window.localStorage.setItem(
          'annhien_demo_profile_v1',
          JSON.stringify({ displayName: nextName, photoUrl: nextPhoto })
        );
      } catch {
        // ignore quota errors
      }
      showToast('Đã cập nhật ảnh đại diện và tên hiển thị', 'safe');
      return { ok: true };
    },
    [
      user,
      appMode,
      hasProfileDoc,
      myInviteCode,
      savedProfileName,
      savedProfilePhoto,
      updateAuthDisplayProfile,
      showToast,
      handleFsMutationError,
    ]
  );

  const resetUserProfileToGoogle: AnNhienContextValue['resetUserProfileToGoogle'] =
    useCallback(async () => {
      if (!user) {
        setSavedProfileName(null);
        setSavedProfilePhoto(null);
        try {
          window.localStorage.removeItem('annhien_demo_profile_v1');
        } catch {
          // ignore
        }
        showToast('Đã khôi phục hồ sơ mặc định', 'safe');
        return { ok: true };
      }

      const googleName =
        user.displayName?.trim() ||
        (user.email && user.email.includes('@') ? user.email.split('@')[0] : 'Người dùng An Niên');
      const googlePhoto = user.photoURL?.trim() || '';
      return updateUserProfile({
        displayName: googleName,
        photoUrl: googlePhoto,
      });
    }, [user, updateUserProfile, showToast]);

  const resolvedVolunteer = useMemo<VolunteerProfile>(() => {
    const base = computeVolunteerProfile(volunteer.totalHours, volunteerEffectiveRating);
    if (userProfile.isSignedIn || userProfile.isCustomName || userProfile.isCustomPhoto) {
      return {
        ...base,
        name: userProfile.displayName || base.name,
        avatar: userProfile.photoUrl || base.avatar,
      };
    }
    return base;
  }, [volunteer.totalHours, volunteerEffectiveRating, userProfile]);

  const liveCompanions = useMemo<CompanionProfile[]>(
    () =>
      COMPANION_PROFILES.map((comp) =>
        comp.id === 'ctv-minh-anh'
          ? {
              ...comp,
              totalHours: resolvedVolunteer.totalHours,
              rating: resolvedVolunteer.effectiveRating,
            }
          : comp
      ),
    [resolvedVolunteer.totalHours, resolvedVolunteer.effectiveRating]
  );

  const weeklyQuota = useMemo<WeeklyQuotaState>(() => {
    const seniorLimit = PRICING_CONFIG.weeklyFreeSeniorHours;
    const seniorUsed = Math.min(seniorLimit, Math.max(0, weeklyFreeHoursUsed));
    const ctvTarget = PRICING_CONFIG.weeklyCommunityCtvHours;
    const ctvDone = Math.max(0, weeklyCommunityHours);
    return {
      seniorFreeHoursLimit: seniorLimit,
      seniorFreeHoursUsed: seniorUsed,
      seniorFreeHoursRemaining: Math.max(0, seniorLimit - seniorUsed),
      ctvCommunityHoursTarget: ctvTarget,
      ctvCommunityHoursDone: ctvDone,
      ctvCommunityHoursRemaining: Math.max(0, ctvTarget - ctvDone),
      ctvPaidShiftsUnlocked: ctvDone >= ctvTarget,
    };
  }, [weeklyFreeHoursUsed, weeklyCommunityHours]);

  const bumpBadge = (roles: UserRole[]) => {
    setUnreadBadges((prev) => {
      const next = { ...prev };
      roles.forEach((r) => {
        if (r !== activeRole) {
          next[r] = next[r] + 1;
        }
      });
      return next;
    });
  };

  const setActiveRole = (role: UserRole) => {
    setActiveRoleState(role);
    setUnreadBadges((prev) => ({ ...prev, [role]: 0 }));
  };

  const enterDemoMode = () => {
    setAppMode('demo');
    hydrateDemoStateFromStorage();
    showToast('Đang mở Chế độ Xem thử Demo (tách biệt với tài khoản thật)', 'default');
  };

  const exitDemoMode = () => {
    setAppMode('real');
    if (accountRole) {
      setActiveRoleState(accountRole);
    }
    showToast('Đã quay về tài khoản độc lập trên Cloud Firestore', 'safe');
  };

  const unlockAdminWithToken = (_token: string) => {
    if (isRealAuthed && !isVerifiedAdmin) {
      setAdminPinOpen(false);
      showToast(
        'Tài khoản Google này chưa được cấp quyền Quản trị trên Firestore. Hãy xem thử trong chế độ Demo.',
        'sos'
      );
      return;
    }
    setAccountRole('admin');
    setActiveRoleState('admin');
    setAdminPinOpen(false);
    setUnreadBadges((prev) => ({ ...prev, admin: 0 }));
    if (isRealAuthed && userUid && hasProfileDoc) {
      void updateAccountRoleFs(userUid, 'admin', myInviteCode).catch(handleFsMutationError);
    }
    showToast('Chào mừng Quản trị viên đã xác minh', 'safe');
  };

  const selectAccountRole = async (
    role: UserRole,
    chosenStarterMode: StarterDataMode = 'blank'
  ): Promise<boolean> => {
    if (appMode === 'demo' || !user) {
      setActiveRole(role);
      return true;
    }

    if (role === 'admin' && !isVerifiedAdmin) {
      showToast(
        'Chỉ tài khoản Quản trị được cấp quyền mới truy cập được vai trò Admin. Bạn có thể trải nghiệm Quản trị ở chế độ Demo.',
        'sos'
      );
      return false;
    }

    try {
      if (!hasProfileDoc) {
        const res = await bootstrapUserWorkspaceFs(user, role, chosenStarterMode);
        setHasProfileDoc(true);
        setStarterMode(chosenStarterMode);
        setMyInviteCode(res.inviteCode);
      } else {
        await updateAccountRoleFs(user.uid, role, myInviteCode);
      }
      setAccountRole(role);
      setActiveRole(role);
      const roleNames: Record<UserRole, string> = {
        senior: 'Người cao tuổi',
        family: 'Con cháu (Gia đình)',
        volunteer: 'Cộng tác viên Sinh viên',
        admin: 'Quản trị viên (Admin)',
      };
      showToast(`Đã lưu vai trò tài khoản: ${roleNames[role]}`, 'safe');
      return true;
    } catch (err) {
      handleFsMutationError(err);
      return false;
    }
  };

  const completeReminder = (id: string) => {
    const nowStr = getCurrentTimeHHMM();
    setReminders((prev) =>
      prev.map((rem) =>
        rem.id === id ? { ...rem, completed: true, completedAt: nowStr } : rem
      )
    );
    bumpBadge(['family']);
    showToast(
      appMode === 'demo'
        ? `Đã ghi nhận lúc ${nowStr} và báo cho Anh Bửu`
        : `Đã ghi nhận hoàn thành lúc ${nowStr} · Đồng bộ Cloud Firestore`,
      'safe'
    );

    if (isRealAuthed && userUid) {
      void completeReminderFs(userUid, id, nowStr).catch(handleFsMutationError);
    }
  };

  const toggleMedicationSlotTaken = (sessionId: MedicationSessionId) => {
    const nowStr = getCurrentTimeHHMM();
    const targetSlot = medicationSlots.find((s) => s.id === sessionId);
    if (!targetSlot) return;
    const nextTaken = !targetSlot.taken;
    setMedicationSlots((prev) =>
      prev.map((slot) =>
        slot.id === sessionId
          ? {
              ...slot,
              taken: nextTaken,
              takenAt: nextTaken ? nowStr : undefined,
            }
          : slot
      )
    );
    if (isRealAuthed && userUid) {
      void updateMedicationSlotFs(userUid, sessionId, {
        taken: nextTaken,
        takenAt: nextTaken ? nowStr : '',
      }).catch(handleFsMutationError);
    }
    if (nextTaken) {
      bumpBadge(['family']);
      showToast(
        appMode === 'demo'
          ? `Đã xác nhận uống thuốc ${targetSlot.label} lúc ${nowStr} & báo cho Anh Bửu`
          : `Đã lưu uống thuốc ${targetSlot.label} lúc ${nowStr} lên Cloud Firestore`,
        'safe'
      );
    } else {
      showToast(`Đã hủy đánh dấu ${targetSlot.label}`, 'default');
    }
  };

  const addMedicationPill = (
    sessionId: MedicationSessionId,
    pill: Omit<MedicationPill, 'id'>
  ) => {
    const cleanName = pill.name.trim();
    if (!cleanName) return;
    const newPill: MedicationPill = {
      id: `pill-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: cleanName,
      dosage: pill.dosage.trim() || '1 viên',
      timingNote: pill.timingNote.trim() || 'Uống cùng nước ấm',
      shape: pill.shape,
      color: pill.color,
    };
    const targetSlot = medicationSlots.find((s) => s.id === sessionId);
    const nextPills = targetSlot ? [...targetSlot.pills, newPill] : [newPill];
    setMedicationSlots((prev) =>
      prev.map((slot) =>
        slot.id === sessionId ? { ...slot, pills: nextPills } : slot
      )
    );
    if (isRealAuthed && userUid) {
      void updateMedicationSlotFs(userUid, sessionId, { pills: nextPills }).catch(
        handleFsMutationError
      );
    }
    bumpBadge(['senior']);
    showToast(
      appMode === 'demo'
        ? 'Đã cập nhật đơn thuốc lên Hộp Thuốc máy Ông Sơn'
        : 'Đã lưu đơn thuốc vào Hộp Thuốc trên Cloud Firestore',
      'safe'
    );
  };

  const updateMedicationPill = (
    sessionId: MedicationSessionId,
    pillId: string,
    updates: Partial<Omit<MedicationPill, 'id'>>
  ) => {
    const targetSlot = medicationSlots.find((s) => s.id === sessionId);
    if (!targetSlot) return;
    const nextPills = targetSlot.pills.map((p) =>
      p.id === pillId
        ? {
            ...p,
            ...updates,
            name: updates.name !== undefined ? updates.name.trim() || p.name : p.name,
            dosage:
              updates.dosage !== undefined ? updates.dosage.trim() || p.dosage : p.dosage,
            timingNote:
              updates.timingNote !== undefined
                ? updates.timingNote.trim() || p.timingNote
                : p.timingNote,
          }
        : p
    );
    setMedicationSlots((prev) =>
      prev.map((slot) =>
        slot.id === sessionId ? { ...slot, pills: nextPills } : slot
      )
    );
    if (isRealAuthed && userUid) {
      void updateMedicationSlotFs(userUid, sessionId, { pills: nextPills }).catch(
        handleFsMutationError
      );
    }
    bumpBadge(['senior']);
    showToast(
      appMode === 'demo'
        ? 'Đã lưu thay đổi viên thuốc sang máy Ông Sơn'
        : 'Đã đồng bộ thay đổi viên thuốc lên Cloud Firestore',
      'safe'
    );
  };

  const removeMedicationPill = (sessionId: MedicationSessionId, pillId: string) => {
    const targetSlot = medicationSlots.find((s) => s.id === sessionId);
    if (!targetSlot) return;
    const nextPills = targetSlot.pills.filter((p) => p.id !== pillId);
    setMedicationSlots((prev) =>
      prev.map((slot) =>
        slot.id === sessionId ? { ...slot, pills: nextPills } : slot
      )
    );
    if (isRealAuthed && userUid) {
      void updateMedicationSlotFs(userUid, sessionId, { pills: nextPills }).catch(
        handleFsMutationError
      );
    }
    bumpBadge(['senior']);
    showToast('Đã gỡ thuốc khỏi khay uống', 'default');
  };

  const updateMedicationSlotTime = (sessionId: MedicationSessionId, time: string) => {
    const cleanTime = time.trim();
    if (!cleanTime) return;
    setMedicationSlots((prev) =>
      prev.map((slot) => (slot.id === sessionId ? { ...slot, time: cleanTime } : slot))
    );
    if (isRealAuthed && userUid) {
      void updateMedicationSlotFs(userUid, sessionId, { time: cleanTime }).catch(
        handleFsMutationError
      );
    }
  };

  const updateSeniorSettings = (patch: Partial<SeniorDisplaySettings>) => {
    const nextSettings: SeniorDisplaySettings = { ...seniorSettings, ...patch };
    setSeniorSettings(nextSettings);
    if (isRealAuthed && userUid) {
      void updateSeniorSettingsFs(userUid, nextSettings).catch(handleFsMutationError);
    }
  };

  const addReminder = (
    time: string,
    title: string,
    category: ReminderCategory,
    note?: string
  ) => {
    const cleanTime = time.trim() || '14:00';
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    const creatorName =
      appMode === 'demo' ? 'Anh Bửu' : userProfile.displayName || 'Gia đình';
    const newId = `rem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newItem: Reminder = {
      id: newId,
      time: cleanTime,
      title: cleanTitle,
      note: note?.trim() || undefined,
      category,
      completed: false,
      addedBy: creatorName,
    };
    setReminders((prev) =>
      [...prev, newItem].sort((a, b) => a.time.localeCompare(b.time))
    );
    bumpBadge(['senior']);
    showToast(
      appMode === 'demo'
        ? 'Đã thêm lịch nhắc lên máy Ông Sơn'
        : 'Đã lưu lịch nhắc mới lên Cloud Firestore',
      'safe'
    );

    if (isRealAuthed && userUid) {
      void createReminderFs(userUid, newItem).catch(handleFsMutationError);
    }
  };

  const addLocketPost: AnNhienContextValue['addLocketPost'] = (
    imageUrl,
    caption,
    senderName,
    senderRelation,
    senderAvatar,
    voice,
    target,
    options
  ) => {
    const cleanCaption =
      caption.trim() ||
      (voice
        ? `Lời nhắn thoại từ ${senderName}`
        : imageUrl
          ? `Khoảnh khắc mới từ ${senderName}`
          : '');
    if (!cleanCaption && !imageUrl) return;

    const nowMs = Date.now();
    const createdAtLabel = `${getCurrentTimeHHMM()} hôm nay`;
    const newId = `locket_${nowMs}_${Math.random().toString(36).slice(2, 6)}`;
    const initialFavorite = Boolean(options?.markAsFavorite);

    const isTwoAccounts =
      isRealAuthed &&
      Boolean(userUid) &&
      target?.mode === 'two_accounts' &&
      Boolean(target.recipientUid) &&
      target.recipientUid !== userUid;

    const resolvedRecipientUid =
      isTwoAccounts && target?.recipientUid ? target.recipientUid : (userUid ?? '');
    const resolvedRecipientName = isTwoAccounts
      ? target?.recipientName || 'Ông Bà'
      : 'Máy Ông Bà (Chung tài khoản)';

    const newPost: LocketPost = {
      id: newId,
      imageUrl,
      caption: cleanCaption,
      senderName,
      senderRelation,
      senderAvatar,
      createdAt: createdAtLabel,
      voiceAudioUrl: voice?.audioUrl,
      voiceDurationSec: voice ? Math.max(1, Math.round(voice.durationSec)) : undefined,
      replies: [],
      isLiveSync: isRealAuthed,
      deliveryMode: isTwoAccounts ? 'two_accounts' : 'shared_account',
      participantUids: isRealAuthed && userUid
        ? isTwoAccounts
          ? [userUid, resolvedRecipientUid]
          : [userUid]
        : undefined,
      senderUid: userUid ?? undefined,
      senderDeviceId: localDeviceIdRef.current,
      recipientUid: resolvedRecipientUid || undefined,
      recipientName: resolvedRecipientName,
      seenByRecipientAtMs: 0,
      seenByRecipientLabel: '',
      createdAtMs: nowMs,
      isFavorite: initialFavorite,
      favoritedAtMs: initialFavorite ? nowMs : 0,
      favoritedAtLabel: initialFavorite ? createdAtLabel : '',
      favoritedByRole: initialFavorite ? 'family' : '',
      favoritedByName: initialFavorite ? senderName : '',
    };

    if (isRealAuthed && userUid) {
      // Optimistic prepend to liveLocketPosts for zero-lag sender feedback
      setLiveLocketPosts((prev) => [newPost, ...prev]);
      liveLocketWatermarkRef.current = Math.max(liveLocketWatermarkRef.current, nowMs);
      bumpBadge(['senior']);
      showToast(
        initialFavorite
          ? `Đã đẩy ảnh & tự động lưu vào Kỷ niệm yêu thích của ${resolvedRecipientName}!`
          : isTwoAccounts
            ? `Đang gửi ảnh Locket tức thì tới ${resolvedRecipientName}...`
            : 'Đã đẩy ảnh Locket thời gian thực sang máy Ông Bà!',
        'safe'
      );

      void publishLiveLocketPostFs({
        id: newId,
        deliveryMode: isTwoAccounts ? 'two_accounts' : 'shared_account',
        senderUid: userUid,
        senderName,
        senderRelation,
        senderAvatar,
        recipientUid: resolvedRecipientUid,
        recipientName: resolvedRecipientName,
        imageUrl,
        caption: cleanCaption,
        voiceAudioUrl: voice?.audioUrl,
        voiceDurationSec: voice?.durationSec,
        createdAtLabel,
        createdAtMs: nowMs,
        initialFavorite,
      }).catch(handleFsMutationError);
      return;
    }

    // Demo mode
    setLocketPosts((prev) => [newPost, ...prev]);
    setPendingDemoIncomingLocket(newPost);
    bumpBadge(['senior']);
    showToast(
      initialFavorite
        ? `Đã gửi & ghim vào Kỷ niệm yêu thích của Ông Sơn (chuyển sang Ông Bà để xem ngay)`
        : voice
          ? `Đã gửi ảnh & voice của ${senderName} lên Locket Ông Sơn (chuyển sang giao diện Ông Bà để xem bật toàn màn hình)`
          : 'Đã gửi ảnh & lời nhắn tới Locket Ông Sơn (chuyển sang Ông Bà để xem bật toàn màn hình)',
      'safe'
    );
  };

  const toggleLocketFavorite: AnNhienContextValue['toggleLocketFavorite'] = (
    postId,
    actorRole,
    actorNameOverride
  ) => {
    const target = mergedLocketPosts.find((p) => p.id === postId);
    if (!target) return;

    const nextFav = !Boolean(target.isFavorite);
    const resolvedRole: LocketFavoriteActorRole =
      actorRole ?? (activeRole === 'senior' ? 'senior' : 'family');
    const defaultActorName =
      resolvedRole === 'senior'
        ? userProfile.isSignedIn || userProfile.isCustomName
          ? userProfile.displayName || 'Ông Bà'
          : 'Ông Sơn'
        : userProfile.isSignedIn || userProfile.isCustomName
          ? userProfile.displayName || 'Gia đình'
          : 'Anh Bửu';
    const resolvedActorName = actorNameOverride?.trim() || defaultActorName;
    const nowMs = Date.now();
    const nowLabel = `${getCurrentTimeHHMM()} hôm nay`;

    const applyPatch = (post: LocketPost, isFav: boolean): LocketPost => ({
      ...post,
      isFavorite: isFav,
      favoritedAtMs: isFav ? nowMs : 0,
      favoritedAtLabel: isFav ? nowLabel : '',
      favoritedByRole: isFav ? resolvedRole : '',
      favoritedByName: isFav ? resolvedActorName : '',
      ...(isFav && resolvedRole === 'senior' && post.isLiveSync && !post.seenByRecipientAtMs
        ? {
            seenByRecipientAtMs: nowMs,
            seenByRecipientLabel: getCurrentTimeHHMM(),
          }
        : {}),
    });

    const previousSnapshot: LocketPost = { ...target };
    const isLive = Boolean(target.isLiveSync) && liveLocketPosts.some((p) => p.id === postId);

    if (isLive) {
      setLiveLocketPosts((prev) =>
        prev.map((p) => (p.id === postId ? applyPatch(p, nextFav) : p))
      );
    } else {
      setLocketPosts((prev) =>
        prev.map((p) => (p.id === postId ? applyPatch(p, nextFav) : p))
      );
    }

    if (nextFav) {
      showToast(
        resolvedRole === 'senior'
          ? 'Đã thả tim & tự động lưu vào mục Kỷ niệm đã lưu!'
          : 'Đã đánh dấu ảnh đẹp vào Kỷ niệm yêu thích của Ông Bà!',
        'safe'
      );
      if (resolvedRole === 'senior') {
        bumpBadge(['family']);
      }
    } else {
      showToast('Đã gỡ khỏi Kỷ niệm đã lưu (ảnh vẫn giữ nguyên ở mục Ảnh mới)', 'default');
    }

    if (isRealAuthed && userUid) {
      const rollback = (err: unknown) => {
        if (isLive) {
          setLiveLocketPosts((prev) =>
            prev.map((p) => (p.id === postId ? previousSnapshot : p))
          );
        } else {
          setLocketPosts((prev) =>
            prev.map((p) => (p.id === postId ? previousSnapshot : p))
          );
        }
        handleFsMutationError(err);
      };

      if (isLive) {
        void toggleLiveLocketFavoriteFs({
          postId,
          isFavorite: nextFav,
          actorRole: resolvedRole,
          actorName: resolvedActorName,
          favoritedAtMs: nowMs,
          favoritedAtLabel: nowLabel,
          markSeenAlso:
            nextFav && resolvedRole === 'senior' && !target.seenByRecipientAtMs,
        }).catch(rollback);
      } else {
        void toggleLegacyLocketFavoriteFs(userUid, postId, {
          isFavorite: nextFav,
          actorRole: resolvedRole,
          actorName: resolvedActorName,
          favoritedAtMs: nowMs,
          favoritedAtLabel: nowLabel,
        }).catch(rollback);
      }
    }
  };

  const addLocketVoiceReply: AnNhienContextValue['addLocketVoiceReply'] = ({
    locketPostId,
    transcript,
    durationSec,
    audioUrl,
  }) => {
    const cleanTranscript = transcript.trim();
    if (!cleanTranscript) return;
    const createdAtLabel = `${getCurrentTimeHHMM()} hôm nay`;
    const resolvedSeniorSender =
      userProfile.isSignedIn || userProfile.isCustomName
        ? userProfile.displayName
        : 'Ông Sơn';
    const newReply: LocketVoiceReply = {
      id: `reply_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      locketPostId,
      senderName: resolvedSeniorSender,
      transcript: cleanTranscript,
      durationSec: Math.max(1, Math.round(durationSec)),
      audioUrl,
      createdAt: createdAtLabel,
    };

    const liveTarget = liveLocketPosts.find((p) => p.id === locketPostId);
    if (isRealAuthed && userUid && liveTarget) {
      const nextReplies = [newReply, ...(liveTarget.replies ?? [])];
      setLiveLocketPosts((prev) =>
        prev.map((post) =>
          post.id === locketPostId
            ? {
                ...post,
                replies: nextReplies,
                seenByRecipientAtMs: post.seenByRecipientAtMs || Date.now(),
                seenByRecipientLabel: post.seenByRecipientLabel || getCurrentTimeHHMM(),
              }
            : post
        )
      );
      bumpBadge(['family']);
      showToast(`Đã gửi giọng nói trả lời của ${resolvedSeniorSender} về cho gia đình!`, 'safe');

      void appendLiveLocketVoiceReplyFs(
        locketPostId,
        liveTarget.replies ?? [],
        newReply,
        true
      ).catch(handleFsMutationError);
      return;
    }

    const targetPost = locketPosts.find((p) => p.id === locketPostId);
    const nextReplies = [newReply, ...(targetPost?.replies ?? [])];

    setLocketPosts((prev) =>
      prev.map((post) =>
        post.id === locketPostId ? { ...post, replies: nextReplies } : post
      )
    );
    bumpBadge(['family']);
    showToast(`Đã gửi lời nhắn thoại của ${resolvedSeniorSender} tới gia đình`, 'safe');

    if (isRealAuthed && userUid) {
      const firestoreReplies = nextReplies.map(({ audioUrl: _dropAudio, ...rest }) => rest);
      void updateLocketRepliesFs(userUid, locketPostId, firestoreReplies).catch(
        handleFsMutationError
      );
    }
  };

  const reviewShiftReport: AnNhienContextValue['reviewShiftReport'] = ({
    reportId,
    rating,
    thankYou,
    ratingReason,
    preferredRebook,
    companionId,
  }) => {
    const resolvedCompanionId = companionId || 'ctv-minh-anh';
    const cleanReason = rating <= 3 ? ratingReason?.trim() || 'Cần trao đổi thêm' : undefined;
    setReports((prev) =>
      prev.map((rep) =>
        rep.id === reportId
          ? {
              ...rep,
              familyRating: rating,
              originalFamilyRating: rating,
              familyThankYou: thankYou.trim() || undefined,
              familyRatingReason: cleanReason,
              ratingShieldStatus: 'normal',
              preferredRebook,
            }
          : rep
      )
    );

    if (preferredRebook) {
      setPreferredCompanionId(resolvedCompanionId);
    }
    bumpBadge(['volunteer']);
    showToast(
      rating <= 3
        ? 'Đã gửi đánh giá kèm lý do. Hệ thống sẽ hỗ trợ rà soát công bằng cùng CTV nếu có khiếu nại.'
        : preferredRebook
          ? 'Đã gửi đánh giá, lời cảm ơn & đánh dấu ưu tiên đặt lại!'
          : 'Đã gửi đánh giá & lời cảm ơn tới Bạn đồng hành!',
      'safe'
    );

    if (isRealAuthed && userUid) {
      void reviewShiftReportFs({
        uid: userUid,
        reportId,
        rating,
        thankYou: thankYou.trim(),
        ratingReason: cleanReason,
        preferredRebook,
        preferredCompanionId: resolvedCompanionId,
      }).catch(handleFsMutationError);
    }
  };

  const submitRatingDispute: AnNhienContextValue['submitRatingDispute'] = useCallback(
    async ({
      reportId,
      ctvExplanation,
      additionalEvidenceTypes,
      additionalEvidenceNote,
      evidencePhotoUrl,
      evidencePhotoCaption,
    }) => {
      const cleanExplanation = ctvExplanation.trim();
      if (cleanExplanation.length < 8) {
        return {
          ok: false,
          error: 'Vui lòng nhập giải trình ngắn gọn (tối thiểu 8 ký tự) để Admin đối chiếu.',
        };
      }

      const cleanEvidenceTypes = Array.isArray(additionalEvidenceTypes)
        ? additionalEvidenceTypes.map((s) => s.trim()).filter(Boolean).slice(0, 4)
        : [];
      const cleanEvidenceNote = additionalEvidenceNote?.trim() || undefined;
      const cleanPhotoUrl = evidencePhotoUrl?.trim() || undefined;
      const cleanPhotoCaption = evidencePhotoCaption?.trim() || undefined;

      const targetReport = reports.find((r) => r.id === reportId);
      if (!targetReport || typeof targetReport.familyRating !== 'number') {
        return { ok: false, error: 'Không tìm thấy đánh giá tương ứng.' };
      }

      const matchingShift = shifts.find((s) => s.id === targetReport.shiftId);
      const newDispute: RatingDispute = {
        id: `dispute-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        reportId: targetReport.id,
        shiftId: targetReport.shiftId,
        companionId: targetReport.companionId || 'ctv-minh-anh',
        companionName: targetReport.companionName,
        elderName: targetReport.elderName,
        originalRating: targetReport.familyRating,
        familyReason:
          targetReport.familyRatingReason || 'Cần làm rõ thêm lý do đánh giá thấp',
        familyComment: targetReport.familyThankYou,
        ctvExplanation: cleanExplanation,
        evidence: {
          checkedInAt: matchingShift?.checkedInAt || '15:00 (đúng giờ)',
          checkedOutAt: matchingShift?.checkedOutAt || targetReport.submittedAt,
          checkinDistanceM: matchingShift?.checkinDistanceM ?? 14,
          durationHours: targetReport.durationHours,
          completedActivities: targetReport.completedActivities,
          reportSubmittedAt: targetReport.submittedAt,
          gpsVerified: true,
          ...(cleanEvidenceTypes.length > 0
            ? { additionalEvidenceTypes: cleanEvidenceTypes }
            : {}),
          ...(cleanEvidenceNote ? { additionalEvidenceNote: cleanEvidenceNote } : {}),
          ...(cleanPhotoUrl ? { evidencePhotoUrl: cleanPhotoUrl } : {}),
          ...(cleanPhotoCaption ? { evidencePhotoCaption: cleanPhotoCaption } : {}),
        },
        status: 'submitted',
        familyRecheckStatus: 'not_requested',
        ctvRecheckStatus: 'not_requested',
        createdAtLabel: `Hôm nay · ${getCurrentTimeHHMM()}`,
      };

      if (isRealAuthed && userUid) {
        try {
          await createRatingDisputeFs(userUid, newDispute);
          bumpBadge(['admin']);
          showToast(
            'Đã gửi yêu cầu Xem xét lại lên Cloud Firestore · Đang chờ Admin xác minh!',
            'safe'
          );
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      setRatingDisputes((prev) => [newDispute, ...prev]);
      setReports((prev) =>
        prev.map((rep) =>
          rep.id === reportId
            ? {
                ...rep,
                ratingShieldStatus: 'under_review',
                originalFamilyRating: rep.originalFamilyRating ?? rep.familyRating,
              }
            : rep
        )
      );
      bumpBadge(['admin']);
      showToast(
        'Đã gửi yêu cầu Xem xét lại · Trạng thái: Đang chờ Admin xác minh!',
        'safe'
      );
      return { ok: true };
    },
    [reports, shifts, isRealAuthed, userUid, bumpBadge, showToast, handleFsMutationError]
  );

  const triggerDisputeTwoWayRecheck: AnNhienContextValue['triggerDisputeTwoWayRecheck'] =
    useCallback(
      async (disputeId, adminNote) => {
        const defaultPrompt =
          adminNote?.trim() ||
          'Admin đã đối chiếu bằng chứng GPS & báo cáo ca, mời Gia đình và CTV kiểm tra xác nhận lại 1 lần nữa trước khi chốt điểm.';

        if (isRealAuthed) {
          try {
            await triggerDisputeRecheckFs(disputeId, defaultPrompt);
            bumpBadge(['family', 'volunteer']);
            showToast('Đã gửi yêu cầu xác minh lại 2 chiều tới Gia đình & CTV!', 'safe');
            return { ok: true };
          } catch (err) {
            handleFsMutationError(err);
            return { ok: false, error: formatFriendlyFirestoreError(err).message };
          }
        }

        setRatingDisputes((prev) =>
          prev.map((d) =>
            d.id === disputeId
              ? {
                  ...d,
                  status: 'rechecking',
                  familyRecheckStatus:
                    d.familyRecheckStatus === 'not_requested'
                      ? 'pending'
                      : d.familyRecheckStatus,
                  ctvRecheckStatus:
                    d.ctvRecheckStatus === 'not_requested'
                      ? 'pending'
                      : d.ctvRecheckStatus,
                  adminNote: defaultPrompt,
                }
              : d
          )
        );
        bumpBadge(['family', 'volunteer']);
        showToast('Đã gửi thẻ xác minh lại tới Gia đình và CTV!', 'safe');
        return { ok: true };
      },
      [isRealAuthed, bumpBadge, showToast, handleFsMutationError]
    );

  const submitFamilyRecheck: AnNhienContextValue['submitFamilyRecheck'] = useCallback(
    async ({ disputeId, decision, proposedRating, note }) => {
      const resolvedNote =
        note?.trim() ||
        (decision === 'adjusted_mistake'
          ? 'Gia đình đã xem lại bằng chứng ca, đúng là hôm đó trời mưa lớn nên hiểu lầm. Xin điều chỉnh lại sao cho bạn CTV.'
          : 'Gia đình giữ nguyên phản hồi ban đầu sau khi xem lại.');

      if (isRealAuthed) {
        try {
          await submitFamilyRecheckFs({
            disputeId,
            decision,
            proposedRating: decision === 'adjusted_mistake' ? (proposedRating ?? 5) : 0,
            note: resolvedNote,
          });
          bumpBadge(['admin', 'volunteer']);
          showToast(
            decision === 'adjusted_mistake'
              ? `Gia đình đã đồng ý điều chỉnh thành ${proposedRating ?? 5} sao để Admin chốt!`
              : 'Đã gửi xác nhận phản hồi từ gia đình tới Admin.',
            'safe'
          );
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      setRatingDisputes((prev) =>
        prev.map((d) =>
          d.id === disputeId
            ? {
                ...d,
                familyRecheckStatus: decision,
                familyProposedRating:
                  decision === 'adjusted_mistake'
                    ? proposedRating ?? 5
                    : d.originalRating,
                familyRecheckNote: resolvedNote,
              }
            : d
        )
      );
      bumpBadge(['admin', 'volunteer']);
      showToast(
        decision === 'adjusted_mistake'
          ? `Đã gửi đề xuất điều chỉnh ${proposedRating ?? 5} sao về Admin để hoàn tất!`
          : 'Đã gửi xác nhận lại từ Gia đình tới Admin.',
        'safe'
      );
      return { ok: true };
    },
    [isRealAuthed, bumpBadge, showToast, handleFsMutationError]
  );

  const submitCtvRecheck: AnNhienContextValue['submitCtvRecheck'] = useCallback(
    async ({ disputeId, note }) => {
      const cleanNote =
        note.trim() ||
        'Em đã kiểm tra lại giờ Check-in GPS và báo cáo buổi hôm đó, xác nhận thông tin hoàn toàn trung thực.';

      if (isRealAuthed) {
        try {
          await submitCtvRecheckFs(disputeId, cleanNote);
          bumpBadge(['admin']);
          showToast('Đã gửi xác nhận lần cuối của CTV tới Admin!', 'safe');
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      setRatingDisputes((prev) =>
        prev.map((d) =>
          d.id === disputeId
            ? {
                ...d,
                ctvRecheckStatus: 'confirmed',
                ctvRecheckNote: cleanNote,
              }
            : d
        )
      );
      bumpBadge(['admin']);
      showToast('Đã gửi xác nhận lần cuối của CTV tới Admin!', 'safe');
      return { ok: true };
    },
    [isRealAuthed, bumpBadge, showToast, handleFsMutationError]
  );

  const resolveRatingDisputeByAdmin: AnNhienContextValue['resolveRatingDisputeByAdmin'] =
    useCallback(
      async ({ disputeId, decision, finalRating, adminNote }) => {
        const target = ratingDisputes.find((d) => d.id === disputeId);
        if (!target) {
          return { ok: false, error: 'Không tìm thấy hồ sơ khiếu nại đánh giá.' };
        }

        const resolvedStars =
          decision === 'adjusted'
            ? Math.min(5, Math.max(1, Math.round(finalRating ?? target.familyProposedRating ?? 5)))
            : decision === 'restored'
              ? 5
              : target.originalRating;

        const defaultNote =
          adminNote?.trim() ||
          (decision === 'restored'
            ? 'Admin đã đối chiếu bằng chứng GPS & báo cáo ca, xác nhận đánh giá sai và khôi phục trọn vẹn điểm uy tín cho CTV.'
            : decision === 'adjusted'
              ? `Admin đã xác minh lại 2 chiều cùng Gia đình và CTV, cập nhật điểm công bằng thành ${resolvedStars} sao.`
              : 'Admin đã rà soát kỹ 2 chiều, giữ nguyên đánh giá kèm góp ý riêng tư mang tính xây dựng cho CTV.');
        const resolvedAtLabel = `Hôm nay · ${getCurrentTimeHHMM()}`;

        if (isRealAuthed) {
          try {
            await resolveRatingDisputeFs({
              disputeId,
              reportId: target.reportId,
              decision,
              finalRating: resolvedStars,
              adminNote: defaultNote,
              resolvedAtLabel,
            });
          } catch (err) {
            handleFsMutationError(err);
            return { ok: false, error: formatFriendlyFirestoreError(err).message };
          }
        } else {
          setRatingDisputes((prev) =>
            prev.map((d) =>
              d.id === disputeId
                ? {
                    ...d,
                    status: decision,
                    finalRating: resolvedStars,
                    adminNote: defaultNote,
                    resolvedAtLabel,
                  }
                : d
            )
          );
          setReports((prev) =>
            prev.map((rep) =>
              rep.id === target.reportId
                ? {
                    ...rep,
                    ratingShieldStatus: decision,
                    ...(decision === 'adjusted' ? { familyRating: resolvedStars } : {}),
                  }
                : rep
            )
          );
        }

        bumpBadge(['volunteer', 'family']);
        showToast(
          decision === 'restored'
            ? 'Đã gỡ đánh giá sai & khôi phục trọn vẹn điểm uy tín cho CTV!'
            : decision === 'adjusted'
              ? `Đã cập nhật đánh giá công bằng thành ${resolvedStars} sao sau xác minh 2 chiều!`
              : 'Đã chốt giữ nguyên đánh giá kèm góp ý riêng tư tới CTV.',
          'safe'
        );
        return { ok: true };
      },
      [ratingDisputes, isRealAuthed, bumpBadge, showToast, handleFsMutationError]
    );

  const persistSleepTracker = (nextState: SleepTrackerState) => {
    setSleepTracker(nextState);
    if (isRealAuthed && userUid) {
      void updateSleepTrackerFs(userUid, nextState).catch(handleFsMutationError);
    }
  };

  const buildTodayDateShort = () => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${dd}/${mm}`;
  };

  const toggleElderSleep = () => {
    const nowTime = getCurrentTimeHHMM();
    if (!sleepTracker.isSleeping) {
      const next: SleepTrackerState = {
        ...sleepTracker,
        isSleeping: true,
        sleepStartedAt: new Date().toISOString(),
      };
      persistSleepTracker(next);
      showToast(
        appMode === 'demo'
          ? `Đã ghi nhận Ông Sơn bắt đầu ngủ lúc ${nowTime}`
          : `Đã ghi nhận giờ bắt đầu ngủ lúc ${nowTime}`,
        'safe'
      );
    } else {
      const started = sleepTracker.sleepStartedAt
        ? new Date(sleepTracker.sleepStartedAt)
        : null;
      const bedStr = started
        ? started.toLocaleTimeString('vi-VN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          })
        : sleepTracker.history[sleepTracker.history.length - 1]?.bedTime || '21:45';
      const elapsedMin = started
        ? Math.max(1, Math.round((Date.now() - started.getTime()) / 60000))
        : 450;
      const lastEntry = sleepTracker.history[sleepTracker.history.length - 1];
      const nextMinutes =
        elapsedMin >= 30
          ? Math.min(14 * 60, elapsedMin)
          : lastEntry?.durationMinutes ?? Math.max(30, elapsedMin);

      const updatedHistory =
        sleepTracker.history.length > 0
          ? sleepTracker.history.map((item, idx) =>
              idx === sleepTracker.history.length - 1
                ? {
                    ...item,
                    bedTime: elapsedMin >= 30 ? bedStr : item.bedTime,
                    wakeTime: nowTime,
                    durationMinutes: nextMinutes,
                    quality: computeSleepQuality(nextMinutes),
                  }
                : item
            )
          : [
              {
                id: `sleep-${Date.now()}`,
                dayLabel: 'Hôm nay',
                dateShort: buildTodayDateShort(),
                bedTime: bedStr,
                wakeTime: nowTime,
                durationMinutes: nextMinutes,
                quality: computeSleepQuality(nextMinutes),
              },
            ];

      const next: SleepTrackerState = {
        ...sleepTracker,
        isSleeping: false,
        sleepStartedAt: null,
        history: updatedHistory,
      };
      persistSleepTracker(next);
      showToast(
        appMode === 'demo'
          ? `Đã cập nhật Ông Sơn thức dậy lúc ${nowTime}`
          : `Đã ghi nhận thức dậy lúc ${nowTime}`,
        'safe'
      );
    }
  };

  const updateTodaySleepLog = (bedTime: string, wakeTime: string) => {
    const cleanBed = bedTime.trim() || '21:45';
    const cleanWake = wakeTime.trim() || '05:30';
    const durationMinutes = computeOvernightMinutes(cleanBed, cleanWake);
    const updatedHistory =
      sleepTracker.history.length > 0
        ? sleepTracker.history.map((item, idx) =>
            idx === sleepTracker.history.length - 1
              ? {
                  ...item,
                  bedTime: cleanBed,
                  wakeTime: cleanWake,
                  durationMinutes,
                  quality: computeSleepQuality(durationMinutes),
                }
              : item
          )
        : [
            {
              id: `sleep-${Date.now()}`,
              dayLabel: 'Hôm nay',
              dateShort: buildTodayDateShort(),
              bedTime: cleanBed,
              wakeTime: cleanWake,
              durationMinutes,
              quality: computeSleepQuality(durationMinutes),
            },
          ];
    const next: SleepTrackerState = {
      ...sleepTracker,
      isSleeping: false,
      sleepStartedAt: null,
      history: updatedHistory,
    };
    persistSleepTracker(next);
    const hrs = Math.floor(durationMinutes / 60);
    const mins = durationMinutes % 60;
    showToast(`Đã lưu giấc ngủ hôm nay: ${hrs}g ${mins}p`, 'safe');
  };

  const generateWeeklySummary = async () => {
    if (weeklySummaryLoading) return;
    setWeeklySummaryLoading(true);
    setWeeklySummaryError(null);

    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/weekly-summary', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          reminders,
          reports,
          sleepTracker,
          locketPosts: locketPosts.map((p) => ({
            id: p.id,
            senderName: p.senderName,
            replies: p.replies ?? [],
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể tạo tóm tắt tuần lúc này.');
      }
      const nextSummary = data as WeeklySummaryData;
      setWeeklySummary(nextSummary);
      if (isRealAuthed && userUid) {
        void updateWeeklySummaryFs(userUid, nextSummary).catch(handleFsMutationError);
      }
      showToast('Đã cập nhật Tóm tắt tuần bằng AI', 'safe');
    } catch (err: unknown) {
      setWeeklySummaryError(
        err instanceof Error ? err.message : 'Lỗi kết nối Trợ lý tóm tắt tuần.'
      );
    } finally {
      setWeeklySummaryLoading(false);
    }
  };

  const bookCompanion: AnNhienContextValue['bookCompanion'] = ({
    companionId,
    packageName,
    activities,
    dateLabel,
    timeRange,
    durationHours: rawDurationHours = PRICING_CONFIG.sessionHours,
    note,
    familyPolicyAccepted,
    paymentMode = 'single_session',
    sessionsCount = 1,
    paymentCode,
    useFreeWeeklyQuota = false,
  }) => {
    const comp =
      liveCompanions.find((c) => c.id === companionId) ?? liveCompanions[0];
    const requestedDuration = normalizeSessionDuration(rawDurationHours);
    const isFreeQuota =
      useFreeWeeklyQuota &&
      requestedDuration <= PRICING_CONFIG.weeklyFreeSeniorHours &&
      requestedDuration <= weeklyQuota.seniorFreeHoursRemaining;
    const durationHours = requestedDuration;
    const resolvedMode: PaymentMode = isFreeQuota ? 'free_weekly_quota' : paymentMode;
    const resolvedSessions =
      resolvedMode === 'monthly_package' ? (sessionsCount === 12 ? 12 : 8) : 1;
    const resolvedCode =
      paymentCode?.trim() ||
      `${isFreeQuota ? 'FREE' : 'AN26'}-${String(Date.now()).slice(-4)}`;
    const nowLabel = `${getCurrentTimeHHMM()} hôm nay`;

    const companionTierEval = getCompanionTierEvaluation(
      comp.id,
      comp.totalHours,
      comp.rating
    );
    const tierCommissionRate = companionTierEval.currentTier.platformCommissionRate;

    const shiftPricing = calculateSessionPricing(
      durationHours,
      1,
      isFreeQuota,
      tierCommissionRate
    );
    const paymentPricing = calculateSessionPricing(
      durationHours,
      resolvedSessions,
      isFreeQuota,
      tierCommissionRate
    );

    const resolvedPackageName = isFreeQuota
      ? `Suất ưu đãi ${durationHours}h miễn phí/tuần`
      : packageName;

    const resolvedElderName =
      appMode === 'demo' ? 'Ông Mai Thái Sơn' : 'Người thân trong gia đình';
    const resolvedDistrict = appMode === 'demo' ? 'Quận 3, TP.HCM' : 'TP.HCM';
    const resolvedAddress =
      appMode === 'demo' ? '142/8 Võ Văn Tần, P.6, Quận 3' : 'Địa chỉ gia đình';

    const tempShiftId = `shift-${Date.now()}`;
    const newShift: CompanionShift = {
      id: tempShiftId,
      elderName: resolvedElderName,
      elderAge: 74,
      district: resolvedDistrict,
      address: resolvedAddress,
      dateLabel,
      timeRange,
      compensation: shiftPricing.companionPayoutPerSession,
      activities: activities.length > 0 ? activities : ['Trò chuyện', 'Đi dạo công viên'],
      notes:
        note?.trim() ||
        (isFreeQuota
          ? `Suất ưu đãi ${durationHours} giờ miễn phí tuần này · An Niên tài trợ bảo hiểm mini 2.000đ.`
          : 'Trò chuyện vui vẻ, đi bộ nhẹ nhàng và nhắc uống đủ nước ấm.'),
      companionId: comp.id,
      status: 'upcoming',
      shiftType: isFreeQuota ? 'community' : 'paid',
      isFreeWeeklyQuota: isFreeQuota,
      durationHours: shiftPricing.durationHours,
      packageName: resolvedPackageName,
      insuranceFee: shiftPricing.insuranceFeePerSession,
      familyTotalPaid: shiftPricing.familyTotalPerSession,
      platformCommission: shiftPricing.platformCommissionPerSession,
      familyPolicyAccepted: familyPolicyAccepted ?? true,
      volunteerPolicyAccepted: false,
      paymentStatus: isFreeQuota ? 'verified' : 'pending_verification',
      paymentCode: resolvedCode,
    };

    const tempPaymentId = `pay-${Date.now()}`;
    const newPayment: PaymentTransaction = {
      id: tempPaymentId,
      paymentCode: resolvedCode,
      shiftId: tempShiftId,
      elderName: resolvedElderName,
      companionId: comp.id,
      companionName: comp.name,
      packageName: resolvedPackageName,
      paymentMode: resolvedMode,
      sessionsCount: resolvedSessions,
      durationHours: paymentPricing.durationHours,
      serviceAmount: paymentPricing.serviceAmount,
      insuranceAmount: paymentPricing.insuranceAmount,
      platformCommission: paymentPricing.platformCommission,
      companionPayout: paymentPricing.companionPayout,
      totalAmount: paymentPricing.totalAmount,
      method: isFreeQuota ? 'free_weekly_quota' : 'vietqr',
      platformSponsoredInsurance: isFreeQuota,
      status: isFreeQuota ? 'verified' : 'pending_verification',
      createdAt: nowLabel,
      verifiedAt: isFreeQuota ? nowLabel : undefined,
    };

    setShifts((prev) => [newShift, ...prev]);
    setPayments((prev) => [newPayment, ...prev]);
    setActiveShiftId(tempShiftId);
    if (isFreeQuota) {
      setWeeklyFreeHoursUsed((prev) =>
        Math.min(PRICING_CONFIG.weeklyFreeSeniorHours, prev + durationHours)
      );
    }
    bumpBadge(['senior', 'volunteer', 'admin']);
    showToast(
      isFreeQuota
        ? `Đã đặt suất ưu đãi ${durationHours}h miễn phí (0đ) với ${comp.name} · An Niên tài trợ BH 2.000đ`
        : `Đã ghi nhận chuyển khoản QR ${resolvedCode} (${durationHours}h/buổi) · Đã đặt ${comp.name}`,
      'safe'
    );

    if (isRealAuthed && userUid) {
      const nextUsed = isFreeQuota
        ? Math.min(PRICING_CONFIG.weeklyFreeSeniorHours, weeklyFreeHoursUsed + durationHours)
        : undefined;
      void bookShiftAndPaymentFs(userUid, newShift, newPayment, nextUsed).catch(
        handleFsMutationError
      );
    }

    return newPayment;
  };

  const verifyPayment = (paymentId: string) => {
    const verifiedAt = `${getCurrentTimeHHMM()} hôm nay`;
    const target = payments.find((p) => p.id === paymentId);
    if (!target || target.status === 'verified') return;

    setPayments((prev) =>
      prev.map((p) =>
        p.id === paymentId ? { ...p, status: 'verified', verifiedAt } : p
      )
    );
    setShifts((prev) =>
      prev.map((s) =>
        s.paymentCode === target.paymentCode || s.id === target.shiftId
          ? { ...s, paymentStatus: 'verified' }
          : s
      )
    );
    bumpBadge(['family', 'senior']);
    showToast(`Đã đối soát thành công giao dịch ${target.paymentCode}`, 'safe');

    if (isRealAuthed) {
      void verifyPaymentAndShiftFs(paymentId, target.shiftId, verifiedAt).catch(
        handleFsMutationError
      );
    }
  };

  const refreshVolunteerWallet = async (): Promise<boolean> => {
    showToast(
      isRealAuthed
        ? 'Số dư ví & lịch sử rút tiền đang đồng bộ thời gian thực trên Cloud Firestore'
        : 'Số dư ví đã được cập nhật mới nhất',
      'safe'
    );
    return true;
  };

  const requestVolunteerPayout: AnNhienContextValue['requestVolunteerPayout'] = async ({
    bankName,
    accountNumber,
    accountHolder,
    amount,
  }) => {
    const cleanAmount = Math.round(amount);
    const cleanBank = bankName.trim();
    const cleanAcc = accountNumber.replace(/\s+/g, '');
    const cleanHolder = accountHolder.trim().toUpperCase();

    if (!cleanBank || !/^\d{6,24}$/.test(cleanAcc) || cleanHolder.length < 2) {
      const err = 'Vui lòng nhập đầy đủ ngân hàng, số tài khoản (6-24 chữ số) và chủ tài khoản.';
      showToast(err, 'default');
      return { ok: false, error: err };
    }
    if (cleanAmount < 50_000) {
      const err = 'Số tiền rút tối thiểu là 50.000đ.';
      showToast(err, 'default');
      return { ok: false, error: err };
    }
    if (cleanAmount > volunteerWallet.availableBalance) {
      const err = 'Số tiền rút vượt quá số dư khả dụng trong ví.';
      showToast(err, 'default');
      return { ok: false, error: err };
    }

    const tempId = `payout-${Date.now()}`;
    const createdAt = `${getCurrentTimeHHMM()} hôm nay`;
    const now = new Date();
    const localRefCode = `ANP-${now.getFullYear()}${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}${String(now.getDate()).padStart(2, '0')}-${String(
      Math.floor(1000 + Math.random() * 9000)
    )}`;

    const newPayout: PayoutRequest = {
      id: tempId,
      companionId: volunteer.id,
      companionName: volunteer.name,
      bankName: cleanBank,
      accountNumber: cleanAcc,
      accountHolder: cleanHolder,
      amount: cleanAmount,
      status: 'pending',
      referenceCode: localRefCode,
      createdAt,
    };

    if (isRealAuthed && userUid) {
      try {
        await createPayoutRequestFs(userUid, newPayout);
        bumpBadge(['admin']);
        showToast(
          `Đã gửi lệnh rút ${cleanAmount.toLocaleString('vi-VN')}đ (${localRefCode}) lên Cloud Firestore`,
          'safe'
        );
        return {
          ok: true,
          payoutId: tempId,
          referenceCode: localRefCode,
        };
      } catch (err) {
        handleFsMutationError(err);
        return { ok: false, error: formatFriendlyFirestoreError(err).message };
      }
    }

    setPayouts((prev) => [newPayout, ...prev]);
    bumpBadge(['admin']);
    showToast(
      `Đã gửi yêu cầu rút ${cleanAmount.toLocaleString('vi-VN')}đ (${localRefCode})`,
      'safe'
    );
    return { ok: true, payoutId: tempId, referenceCode: localRefCode };
  };

  const processPayoutRequest: AnNhienContextValue['processPayoutRequest'] = ({
    payoutId,
    decision,
    note,
  }) => {
    const target = payouts.find((p) => p.id === payoutId);
    if (!target || target.status !== 'pending') return;

    const processedAt = `${getCurrentTimeHHMM()} hôm nay`;
    const referenceCode =
      decision === 'paid'
        ? `FT26${String(Date.now()).slice(-8)}`
        : undefined;
    const cleanNote =
      decision === 'rejected'
        ? note?.trim() || 'Thông tin tài khoản cần kiểm tra lại — đã hoàn số dư vào ví.'
        : undefined;

    if (isRealAuthed) {
      void processPayoutRequestFs({
        payoutId,
        decision,
        referenceCode,
        note: cleanNote,
        processedAtLabel: processedAt,
      })
        .then(() => {
          bumpBadge(['volunteer']);
          showToast(
            decision === 'paid'
              ? `Đã chi trả ${target.amount.toLocaleString('vi-VN')}đ cho ${target.companionName} (${referenceCode})`
              : `Đã hoàn ${target.amount.toLocaleString('vi-VN')}đ về số dư khả dụng của CTV`,
            decision === 'paid' ? 'safe' : 'default'
          );
        })
        .catch(handleFsMutationError);
      return;
    }

    setPayouts((prev) =>
      prev.map((p) =>
        p.id === payoutId
          ? {
              ...p,
              status: decision,
              referenceCode,
              note: cleanNote,
              processedAt,
            }
          : p
      )
    );
    bumpBadge(['volunteer']);
    showToast(
      decision === 'paid'
        ? `Đã chi trả ${target.amount.toLocaleString('vi-VN')}đ cho ${target.companionName} (${referenceCode})`
        : `Đã hoàn ${target.amount.toLocaleString('vi-VN')}đ về số dư khả dụng của CTV`,
      decision === 'paid' ? 'safe' : 'default'
    );
  };

  const acceptShift = (shiftId: string): boolean => {
    setShifts((prev) =>
      prev.map((s) =>
        s.id === shiftId
          ? { ...s, status: 'upcoming', volunteerPolicyAccepted: true }
          : s
      )
    );
    setActiveShiftId(shiftId);
    bumpBadge(['admin']);
    showToast('Đã xác nhận quy định & nhận ca đồng hành thành công', 'safe');

    if (isRealAuthed) {
      void acceptShiftFs(shiftId).catch(handleFsMutationError);
    }
    return true;
  };

  const checkInShift: AnNhienContextValue['checkInShift'] = (shiftId, gps) => {
    const nowStr = getCurrentTimeHHMM();
    setShifts((prev) =>
      prev.map((s) =>
        s.id === shiftId
          ? {
              ...s,
              status: 'checked_in',
              checkedInAt: nowStr,
              checkinLat: gps?.lat,
              checkinLng: gps?.lng,
              checkinAccuracyM: gps?.accuracyM,
              checkinDistanceM: gps?.distanceM,
              volunteerPolicyAccepted: true,
            }
          : s
      )
    );
    setActiveShiftId(shiftId);
    bumpBadge(['senior', 'family', 'admin']);
    showToast(
      gps
        ? `Check-in GPS thật thành công lúc ${nowStr} (±${gps.accuracyM ?? 15}m) · Đã bật bảo hiểm mini`
        : `Check-in thành công lúc ${nowStr} · Đã bật bảo vệ bảo hiểm mini 2.000đ`,
      'safe'
    );

    if (isRealAuthed) {
      void checkInShiftFs(shiftId, nowStr, gps).catch(handleFsMutationError);
    }
  };

  const checkOutShift = (shiftId: string) => {
    const nowStr = getCurrentTimeHHMM();
    setShifts((prev) =>
      prev.map((s) => (s.id === shiftId ? { ...s, checkedOutAt: nowStr } : s))
    );
    showToast(`Đã ghi nhận Check-out lúc ${nowStr}. Hãy gửi báo cáo cuối buổi!`, 'default');

    if (isRealAuthed) {
      void checkOutShiftFs(shiftId, nowStr).catch(handleFsMutationError);
    }
  };

  const submitShiftReport: AnNhienContextValue['submitShiftReport'] = ({
    shiftId,
    mood,
    completedActivities,
    note,
  }) => {
    const shift = shifts.find((s) => s.id === shiftId);
    if (!shift) return;
    const nowStr = getCurrentTimeHHMM();
    const hoursEarned = shift.durationHours || 2;
    const newTotalHours = volunteer.totalHours + hoursEarned;
    const tempId = `rep-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const newReport: ShiftReport = {
      id: tempId,
      shiftId,
      companionId: volunteer.id,
      companionName: volunteer.name,
      companionAvatar: volunteer.avatar,
      elderName: shift.elderName,
      mood,
      completedActivities,
      note:
        note.trim() ||
        'Buổi đồng hành diễn ra ấm áp, tinh thần cụ ổn định và vui vẻ.',
      submittedAt: `${nowStr} hôm nay`,
      durationHours: hoursEarned,
    };

    const needCommunity = Math.max(
      0,
      PRICING_CONFIG.weeklyCommunityCtvHours - weeklyCommunityHours
    );
    const creditedCommunityHours = Math.min(hoursEarned, needCommunity);
    const creditedPaidHours = Math.max(0, hoursEarned - creditedCommunityHours);
    const activeTierBefore = volunteerTier.currentTier;
    const settledCompensation = creditedPaidHours * activeTierBefore.ctvHourlyRate;
    const settledPlatformCommission =
      creditedPaidHours * activeTierBefore.platformHourlyCommission;
    const nextWeeklyCommunityHours = weeklyCommunityHours + creditedCommunityHours;
    const tierAfter = evaluateCtvTier(newTotalHours, volunteerEffectiveRating);
    const promotedToNewTier = tierAfter.currentTier.order > activeTierBefore.order;

    setReports((prev) => [newReport, ...prev]);
    setShifts((prev) =>
      prev.map((s) =>
        s.id === shiftId
          ? {
              ...s,
              status: 'completed',
              checkedOutAt: s.checkedOutAt ?? nowStr,
              compensation: settledCompensation,
              ...(creditedPaidHours > 0
                ? { platformCommission: settledPlatformCommission }
                : {}),
            }
          : s
      )
    );
    setVolunteer(computeVolunteerProfile(newTotalHours, volunteerEffectiveRating));
    if (creditedCommunityHours > 0) {
      setWeeklyCommunityHours(nextWeeklyCommunityHours);
    }
    bumpBadge(['family']);

    let toastMsg = `Đã gửi báo cáo · Tổng kết +${settledCompensation.toLocaleString('vi-VN')}đ (${activeTierBefore.name} · ${activeTierBefore.ctvSharePct}%) trong Ví Thu Nhập`;
    if (creditedCommunityHours > 0 && creditedPaidHours > 0) {
      toastMsg = `Đã hoàn thành ca · Tự động ghi nhận +${creditedCommunityHours}h công ích (đủ ${nextWeeklyCommunityHours}/${PRICING_CONFIG.weeklyCommunityCtvHours}h) & +${settledCompensation.toLocaleString('vi-VN')}đ (${activeTierBefore.shortName}) vào Ví!`;
    } else if (creditedCommunityHours > 0) {
      toastMsg =
        nextWeeklyCommunityHours >= PRICING_CONFIG.weeklyCommunityCtvHours
          ? `Đã hoàn thành ca · Đủ ${nextWeeklyCommunityHours}/${PRICING_CONFIG.weeklyCommunityCtvHours}h công ích tuần! Các giờ tiếp theo tính ${(tierAfter.currentTier.ctvHourlyRate / 1000).toLocaleString('vi-VN')}k/giờ (${tierAfter.currentTier.name}).`
          : `Đã hoàn thành ca · Tự động ghi nhận +${creditedCommunityHours}h công ích tuần (${nextWeeklyCommunityHours}/${PRICING_CONFIG.weeklyCommunityCtvHours}h) trong Ví.`;
    }
    if (promotedToNewTier) {
      toastMsg = `Chúc mừng thăng ${tierAfter.currentTier.name}! Thu nhập mới tăng lên ${tierAfter.currentTier.ctvHourlyRate.toLocaleString('vi-VN')}đ/giờ (${tierAfter.currentTier.ctvSharePct}% CTV).`;
    }
    showToast(toastMsg, 'safe');

    if (isRealAuthed && userUid) {
      void submitShiftReportFs({
        uid: userUid,
        report: newReport,
        checkedOutAt: shift.checkedOutAt ?? nowStr,
        settledCompensation,
        settledPlatformCommission: creditedPaidHours > 0 ? settledPlatformCommission : undefined,
        newTotalHours,
        nextWeeklyCommunityHours,
      }).catch(handleFsMutationError);
    }
  };

  const triggerSOS = (by: 'senior' | 'volunteer', discreet = false) => {
    const nowStr = getCurrentTimeHHMM();
    setEmergency({
      active: true,
      triggeredAt: nowStr,
      triggeredBy: by,
      discreet,
    });
    bumpBadge(['family', 'admin']);
    if (!discreet) {
      showToast('ĐÃ KÍCH HOẠT TÍN HIỆU KHẨN CẤP SOS', 'sos');
    } else {
      showToast('Đã gửi tín hiệu hỗ trợ kín đáo tới tổng đài An Niên', 'sos');
    }

    if (isRealAuthed && userUid) {
      void updateEmergencyFs(userUid, {
        active: true,
        triggeredBy: by,
        discreet,
        triggeredAtLabel: nowStr,
      }).catch(handleFsMutationError);
    }
  };

  const cancelSOS = () => {
    setEmergency({ active: false });
    showToast('Đã hủy báo động khẩn cấp — Mọi người đã an toàn', 'safe');

    if (isRealAuthed && userUid) {
      void updateEmergencyFs(userUid, { active: false }).catch(handleFsMutationError);
    }
  };

  const sendChatMessage: AnNhienContextValue['sendChatMessage'] = async (
    text,
    options
  ) => {
    const trimmed = text.trim();
    if (!trimmed || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: 'user',
      content: trimmed,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatLoading(true);

    if (isRealAuthed && userUid) {
      void saveChatMessageFs(userUid, userMsg).catch(handleFsMutationError);
    }

    try {
      const token = await getIdToken();
      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          message: trimmed,
          history: chatMessages
            .filter((m) => m.id !== 'welcome-1' && m.id !== 'welcome-real-1')
            .map((m) => ({ sender: m.sender, content: m.content })),
          roleContext: activeRole,
          useMapsGrounding: Boolean(options?.useMapsGrounding),
          latLng: options?.latLng,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Không thể kết nối Trợ lý An Niên.');
      }

      const modelMsg: ChatMessage = {
        id: `model-${Date.now()}`,
        sender: 'model',
        content: data.reply,
        groundingLinks:
          Array.isArray(data.groundingLinks) && data.groundingLinks.length > 0
            ? (data.groundingLinks as GroundingPlaceLink[])
            : undefined,
      };
      setChatMessages((prev) => [...prev, modelMsg]);
      if (isRealAuthed && userUid) {
        void saveChatMessageFs(userUid, modelMsg).catch(handleFsMutationError);
      }
    } catch (error: unknown) {
      const errMsg =
        error instanceof Error
          ? error.message
          : 'Không thể kết nối Trợ lý An Niên lúc này.';
      setChatMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'model',
          content: `Xin lỗi, hiện chưa thể phản hồi: ${errMsg}`,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const clearChatHistory = () => {
    setChatMessages([appMode === 'real' ? REAL_WELCOME_CHAT : DEFAULT_WELCOME_CHAT]);
    if (isRealAuthed && userUid) {
      void clearChatMessagesFs(userUid).catch(handleFsMutationError);
    }
  };

  // ---------------------------------------------------------------------------
  // Family & Friend Phone Connections (Real Cloud SQL + Demo Mode)
  // ---------------------------------------------------------------------------
  const getDemoConnectionStatus = useCallback(
    (peerUid: string): { status: FriendConnectionStatus; connectionId?: string } => {
      const friend = friends.find((f) => f.peerUid === peerUid);
      if (friend) return { status: 'accepted', connectionId: friend.id };
      const incoming = incomingRequests.find((f) => f.peerUid === peerUid);
      if (incoming) return { status: 'incoming_pending', connectionId: incoming.id };
      const outgoing = outgoingRequests.find((f) => f.peerUid === peerUid);
      if (outgoing) return { status: 'outgoing_pending', connectionId: outgoing.id };
      return { status: 'none' };
    },
    [friends, incomingRequests, outgoingRequests]
  );

  const saveMyPhoneNumber = useCallback(
    async (
      phoneInput: string
    ): Promise<{ ok: boolean; error?: string; phoneNumber?: string | null }> => {
      const trimmed = phoneInput.trim();
      const normalized = trimmed ? normalizeVietnamesePhone(trimmed) : null;
      if (trimmed && !normalized) {
        return {
          ok: false,
          error: 'Số điện thoại Việt Nam chưa hợp lệ (ví dụ: 0909 123 456).',
        };
      }

      if (isRealAuthed && userUid) {
        try {
          await updatePhoneNumberFs(userUid, normalized ?? '');
          setMyPhoneNumber(normalized);
          showToast(
            normalized
              ? `Đã lưu riêng tư SĐT ${formatPhoneDisplay(normalized)} trong hồ sơ của bạn`
              : 'Đã xóa số điện thoại khỏi hồ sơ',
            'safe'
          );
          return { ok: true, phoneNumber: normalized };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      setMyPhoneNumber(normalized);
      showToast(
        normalized
          ? `Đã lưu SĐT ${formatPhoneDisplay(normalized)} (Chế độ Demo)`
          : 'Đã xóa số điện thoại (Chế độ Demo)',
        'safe'
      );
      return { ok: true, phoneNumber: normalized };
    },
    [isRealAuthed, userUid, showToast, handleFsMutationError]
  );

  const rotateMyInviteCode = useCallback(async (): Promise<{
    ok: boolean;
    inviteCode?: string;
    error?: string;
  }> => {
    if (isRealAuthed && userUid) {
      try {
        const nextCode = await rotateInviteCodeFs(userUid, myInviteCode, {
          displayName: userProfile.displayName || 'Người dùng An Niên',
          photoUrl: userProfile.photoUrl || '',
          role: accountRole ?? activeRole,
        });
        setMyInviteCode(nextCode);
        showToast(`Đã tạo mã mời mới ${nextCode} · Mã cũ đã hết hiệu lực`, 'safe');
        return { ok: true, inviteCode: nextCode };
      } catch (err) {
        handleFsMutationError(err);
        return { ok: false, error: formatFriendlyFirestoreError(err).message };
      }
    }

    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let suffix = '';
    for (let i = 0; i < 5; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const nextCode = `AN-${suffix}`;
    setMyInviteCode(nextCode);
    showToast(`Đã tạo mã mời mới ${nextCode} · Mã cũ đã vô hiệu hóa`, 'safe');
    return { ok: true, inviteCode: nextCode };
  }, [
    isRealAuthed,
    userUid,
    myInviteCode,
    userProfile.displayName,
    userProfile.photoUrl,
    accountRole,
    activeRole,
    showToast,
    handleFsMutationError,
  ]);

  const updateConnectionPrivacyMode = useCallback(
    async (mode: ConnectionPrivacyMode): Promise<{ ok: boolean; error?: string }> => {
      if (isRealAuthed && userUid) {
        try {
          await updateConnectionPrivacyModeFs(userUid, mode);
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }
      setConnectionPrivacyMode(mode);
      setPeerPrivacy((prev) => ({
        ...prev,
        hideFromStrangerSearch: mode !== 'balanced_greeting',
      }));
      const msg =
        mode === 'balanced_greeting'
          ? 'Đã bật chế độ Thoải mái an toàn · Ẩn số giữa & yêu cầu lời chào quan hệ'
          : mode === 'invite_qr_only'
            ? 'Đã bật chế độ Chỉ Mã mời & QR · Chặn tìm kiếm qua số điện thoại'
            : 'Đã bật mức bảo vệ cao nhất · Chỉ kết bạn qua QR gặp mặt hoặc người thân';
      showToast(msg, 'safe');
      return { ok: true };
    },
    [isRealAuthed, userUid, showToast, handleFsMutationError]
  );

  const lookupInviteCodeUser = useCallback(
    async (
      inviteCodeInput: string
    ): Promise<{
      ok: boolean;
      status?: 'found' | 'not_found' | 'self';
      user?: PhoneLookupUser;
      error?: string;
    }> => {
      const cleaned = inviteCodeInput
        .trim()
        .toUpperCase()
        .replace(/^ANNIEN:INVITE:/, '')
        .replace(/[^A-Z0-9-]/g, '');

      if (cleaned.length < 4) {
        return {
          ok: false,
          error: 'Vui lòng nhập đúng Mã mời An Niên (ví dụ: AN-HOA77 hoặc AN-LAN82).',
        };
      }

      if (isRealAuthed && userUid) {
        try {
          return await lookupInviteCodeFs(userUid, cleaned, getDemoConnectionStatus);
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      if (cleaned === myInviteCode.toUpperCase()) {
        return { ok: true, status: 'self' };
      }

      const match = DEMO_APP_PHONE_DIRECTORY.find(
        (u) => u.inviteCode.toUpperCase() === cleaned
      );
      if (!match) {
        return { ok: true, status: 'not_found' };
      }
      const rel = getDemoConnectionStatus(match.uid);
      return {
        ok: true,
        status: 'found',
        user: {
          uid: match.uid,
          displayName: match.displayName,
          role: match.role,
          maskedPhone: maskPhoneNumber(match.normalizedPhone),
          normalizedPhone: '',
          inviteCode: match.inviteCode,
          connectionStatus: rel.status,
          connectionId: rel.connectionId,
        },
      };
    },
    [isRealAuthed, userUid, myInviteCode, getDemoConnectionStatus, handleFsMutationError]
  );

  const lookupPhoneUser = useCallback(
    async (
      phoneInput: string
    ): Promise<{
      ok: boolean;
      status?: 'found' | 'not_found' | 'self';
      user?: PhoneLookupUser;
      error?: string;
    }> => {
      const normalized = normalizeVietnamesePhone(phoneInput);
      if (!normalized) {
        return {
          ok: false,
          error: 'Vui lòng nhập đúng số điện thoại Việt Nam (10 chữ số).',
        };
      }

      if (isRealAuthed) {
        return {
          ok: false,
          error:
            'Để bảo vệ tuyệt đối quyền riêng tư số điện thoại trên Cloud Firestore, hãy kết nối người thân bằng Mã mời An Niên (AN-...) hoặc mã QR.',
        };
      }

      // Demo mode lookup (honors privacyMode: invite_qr_only / family_verified_only hides from stranger phone search)
      if (myPhoneNumber && normalized === myPhoneNumber) {
        return { ok: true, status: 'self' };
      }
      const match = DEMO_APP_PHONE_DIRECTORY.find((u) => u.normalizedPhone === normalized);
      if (!match) {
        return { ok: true, status: 'not_found' };
      }
      const rel = getDemoConnectionStatus(match.uid);
      if (match.privacyMode !== 'balanced_greeting' && rel.status === 'none') {
        return { ok: true, status: 'not_found' };
      }
      return {
        ok: true,
        status: 'found',
        user: {
          uid: match.uid,
          displayName: match.displayName,
          role: match.role,
          maskedPhone: maskPhoneNumber(match.normalizedPhone),
          normalizedPhone: match.normalizedPhone,
          inviteCode: match.inviteCode,
          connectionStatus: rel.status,
          connectionId: rel.connectionId,
        },
      };
    },
    [isRealAuthed, myPhoneNumber, getDemoConnectionStatus]
  );

  const matchPhoneContacts = useCallback(
    async (
      contacts: ParsedPhoneContact[]
    ): Promise<{ ok: boolean; items: ContactMatchItem[]; error?: string }> => {
      const uniqueContacts: ParsedPhoneContact[] = [];
      const seen = new Set<string>();
      for (const c of contacts) {
        const normalized = normalizeVietnamesePhone(c.normalizedPhone || c.phone);
        if (!normalized || seen.has(normalized)) continue;
        if (myPhoneNumber && normalized === myPhoneNumber) continue;
        seen.add(normalized);
        uniqueContacts.push({
          name: c.name?.trim() || formatPhoneDisplay(normalized),
          phone: formatPhoneDisplay(normalized),
          normalizedPhone: normalized,
        });
        if (uniqueContacts.length >= 200) break;
      }

      if (uniqueContacts.length === 0) {
        return {
          ok: false,
          items: [],
          error: 'Chưa có số điện thoại Việt Nam hợp lệ nào để đối chiếu.',
        };
      }

      if (isRealAuthed) {
        return {
          ok: false,
          items: [],
          error:
            'Để bảo mật số điện thoại người dùng trên Cloud Firestore, hãy chia sẻ Mã mời An Niên (AN-...) hoặc mã QR để kết nối trực tiếp với người thân.',
        };
      }

      // Demo mode matching (respects privacyMode)
      const demoMap = new Map(
        DEMO_APP_PHONE_DIRECTORY.map((u) => [u.normalizedPhone, u])
      );
      const items: ContactMatchItem[] = uniqueContacts.map((c) => {
        const found = demoMap.get(c.normalizedPhone);
        if (!found) {
          return {
            contactName: c.name,
            normalizedPhone: c.normalizedPhone,
            formattedPhone: c.phone,
            isOnApp: false,
          };
        }
        const rel = getDemoConnectionStatus(found.uid);
        if (found.privacyMode !== 'balanced_greeting' && rel.status === 'none') {
          return {
            contactName: c.name,
            normalizedPhone: c.normalizedPhone,
            formattedPhone: c.phone,
            isOnApp: false,
          };
        }
        return {
          contactName: c.name,
          normalizedPhone: c.normalizedPhone,
          formattedPhone: c.phone,
          isOnApp: true,
          appUser: {
            uid: found.uid,
            displayName: found.displayName,
            role: found.role,
            maskedPhone: maskPhoneNumber(found.normalizedPhone),
            normalizedPhone: found.normalizedPhone,
            inviteCode: found.inviteCode,
            connectionStatus: rel.status,
            connectionId: rel.connectionId,
          },
        };
      });
      items.sort((a, b) => Number(b.isOnApp) - Number(a.isOnApp));
      return { ok: true, items };
    },
    [isRealAuthed, myPhoneNumber, getDemoConnectionStatus]
  );

  const sendFriendRequest = useCallback(
    async (
      targetUser: PhoneLookupUser,
      relationLabel: string,
      options?: {
        introGreeting?: string;
        connectionChannel?: FriendConnectionChannel;
      }
    ): Promise<{ ok: boolean; autoAccepted?: boolean; error?: string }> => {
      const safeRelation = relationLabel.trim().slice(0, 40) || 'Người thân';
      const safeGreeting = options?.introGreeting?.trim().slice(0, 180) || '';
      const channel: FriendConnectionChannel =
        options?.connectionChannel ?? 'invite_code';

      if (isRealAuthed && userUid) {
        const existingFriend = friends.find((f) => f.peerUid === targetUser.uid);
        if (existingFriend) {
          return { ok: false, error: 'Hai bạn đã kết nối trên An Niên rồi.' };
        }
        const existingOutgoing = outgoingRequests.find((f) => f.peerUid === targetUser.uid);
        if (existingOutgoing) {
          return { ok: false, error: 'Bạn đã gửi lời mời cho người này rồi.' };
        }
        try {
          await sendFriendRequestFs({
            requesterUid: userUid,
            requesterName: userProfile.displayName || 'Thành viên An Niên',
            requesterAvatar: userProfile.photoUrl || '',
            requesterRole: accountRole ?? activeRole,
            targetUser,
            relationLabel: safeRelation,
            introGreeting: safeGreeting,
            connectionChannel: channel,
            createdAtLabel: `Hôm nay · ${getCurrentTimeHHMM()}`,
          });
          showToast(
            `Đã gửi lời mời kết nối tới ${targetUser.displayName} qua Cloud Firestore`,
            'safe'
          );
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      const existingFriend = friends.find((f) => f.peerUid === targetUser.uid);
      if (existingFriend) {
        return { ok: false, error: 'Hai bạn đã kết nối trên An Niên rồi.' };
      }
      const existingIncoming = incomingRequests.find((f) => f.peerUid === targetUser.uid);
      if (existingIncoming) {
        setIncomingRequests((prev) => prev.filter((r) => r.id !== existingIncoming.id));
        setFriends((prev) => [
          {
            ...existingIncoming,
            phoneNumber: targetUser.normalizedPhone || existingIncoming.phoneNumber,
            status: 'accepted',
            direction: 'accepted',
            createdAtLabel: `Hôm nay · ${getCurrentTimeHHMM()}`,
          },
          ...prev,
        ]);
        showToast(`Đã đồng ý kết bạn với ${targetUser.displayName}`, 'safe');
        return { ok: true, autoAccepted: true };
      }
      const existingOutgoing = outgoingRequests.find((f) => f.peerUid === targetUser.uid);
      if (existingOutgoing) {
        return { ok: false, error: 'Bạn đã gửi lời mời cho người này rồi.' };
      }

      const newReq: FriendConnection = {
        id: `demo-conn-${Date.now()}`,
        peerUid: targetUser.uid,
        displayName: targetUser.displayName,
        role: targetUser.role,
        phoneNumber: targetUser.maskedPhone,
        maskedPhone: targetUser.maskedPhone,
        relationLabel: safeRelation,
        introGreeting: safeGreeting || undefined,
        connectionChannel: channel,
        status: 'pending',
        direction: 'outgoing',
        createdAtLabel: `Hôm nay · ${getCurrentTimeHHMM()}`,
      };
      setOutgoingRequests((prev) => [newReq, ...prev]);
      showToast(
        channel === 'invite_code' || channel === 'qr_scan'
          ? `Đã gửi lời mời an toàn qua Mã mời tới ${targetUser.displayName}`
          : `Đã gửi lời mời kèm lời chào tới ${targetUser.displayName}`,
        'safe'
      );
      return { ok: true };
    },
    [
      isRealAuthed,
      userUid,
      userProfile.displayName,
      userProfile.photoUrl,
      accountRole,
      activeRole,
      friends,
      incomingRequests,
      outgoingRequests,
      showToast,
      handleFsMutationError,
    ]
  );

  const respondFriendConnection = useCallback(
    async (
      connectionId: string,
      action: 'accept' | 'decline' | 'cancel' | 'remove'
    ): Promise<{ ok: boolean; error?: string }> => {
      if (isRealAuthed) {
        try {
          await respondFriendConnectionFs(connectionId, action);
          const msgMap = {
            accept: 'Đã chấp nhận lời mời kết bạn An Niên',
            decline: 'Đã từ chối lời mời kết bạn',
            cancel: 'Đã hủy lời mời đã gửi',
            remove: 'Đã hủy kết nối khỏi danh sách bạn bè',
          };
          showToast(msgMap[action], action === 'accept' ? 'safe' : 'default');
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      if (action === 'accept') {
        const req = incomingRequests.find((r) => r.id === connectionId);
        if (!req) return { ok: false, error: 'Không tìm thấy lời mời.' };
        const dirEntry = DEMO_APP_PHONE_DIRECTORY.find((d) => d.uid === req.peerUid);
        setIncomingRequests((prev) => prev.filter((r) => r.id !== connectionId));
        setFriends((prev) => [
          {
            ...req,
            phoneNumber: dirEntry?.normalizedPhone ?? req.phoneNumber,
            status: 'accepted',
            direction: 'accepted',
            createdAtLabel: `Hôm nay · ${getCurrentTimeHHMM()}`,
          },
          ...prev,
        ]);
        showToast(`Đã kết nối với ${req.displayName}`, 'safe');
        return { ok: true };
      }

      if (action === 'decline') {
        setIncomingRequests((prev) => prev.filter((r) => r.id !== connectionId));
        showToast('Đã từ chối lời mời kết bạn', 'default');
        return { ok: true };
      }

      if (action === 'cancel') {
        setOutgoingRequests((prev) => prev.filter((r) => r.id !== connectionId));
        showToast('Đã hủy lời mời đã gửi', 'default');
        return { ok: true };
      }

      setFriends((prev) => prev.filter((f) => f.id !== connectionId));
      showToast('Đã hủy kết nối bạn bè', 'default');
      return { ok: true };
    },
    [isRealAuthed, incomingRequests, showToast, handleFsMutationError]
  );

  // ---------------------------------------------------------------------------
  // Safe Same-Age Peer Connections Actions (Cloud Firestore + Demo Mode)
  // ---------------------------------------------------------------------------
  const updatePeerPrivacy = useCallback(
    async (patch: {
      hideFromStrangerSearch?: boolean;
      peerArea?: string;
      peerHobbies?: string[];
      rotateQrCode?: boolean;
    }): Promise<boolean> => {
      const nextPrivacy: PeerPrivacyProfile = {
        ...peerPrivacy,
        ...(typeof patch.hideFromStrangerSearch === 'boolean'
          ? { hideFromStrangerSearch: patch.hideFromStrangerSearch }
          : {}),
        ...(typeof patch.peerArea === 'string' && patch.peerArea.trim()
          ? { peerArea: patch.peerArea.trim() }
          : {}),
        ...(Array.isArray(patch.peerHobbies) ? { peerHobbies: patch.peerHobbies } : {}),
        ...(patch.rotateQrCode ? { qrPairCode: generatePeerQrCode() } : {}),
      };

      if (isRealAuthed && userUid) {
        try {
          await updatePeerPrivacyFs(userUid, nextPrivacy);
          setPeerPrivacy(nextPrivacy);
          showToast(
            patch.rotateQrCode
              ? 'Đã tạo mã QR gặp mặt mới an toàn'
              : patch.hideFromStrangerSearch === true
                ? 'Đã bật chế độ Ẩn tìm kiếm lạ'
                : 'Đã cập nhật cài đặt riêng tư lên Cloud Firestore',
            'safe'
          );
          return true;
        } catch (err) {
          handleFsMutationError(err);
          return false;
        }
      }

      // Demo mode
      setPeerPrivacy(nextPrivacy);
      showToast(
        patch.rotateQrCode
          ? 'Đã tạo mã QR gặp mặt mới'
          : patch.hideFromStrangerSearch === true
            ? 'Đã bật chế độ Ẩn tìm kiếm lạ'
            : 'Đã cập nhật cài đặt riêng tư',
        'safe'
      );
      return true;
    },
    [isRealAuthed, userUid, peerPrivacy, showToast, handleFsMutationError]
  );

  const pairPeerByQr = useCallback(
    async (
      qrCode: string
    ): Promise<{ ok: boolean; friendName?: string; error?: string }> => {
      const cleaned = qrCode.trim().toUpperCase().replace(/^ANNIEN:QR:/i, '');
      if (!/^AN-[A-Z0-9-]{4,14}$/.test(cleaned)) {
        return {
          ok: false,
          error: 'Mã QR gặp mặt chưa đúng định dạng (ví dụ: AN-6904).',
        };
      }

      if (isRealAuthed && userUid) {
        try {
          const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;
          const res = await pairPeerByQrFs(userUid, cleaned, `${nowStr} · Quét QR gặp mặt trực tiếp`);
          if (!res.ok) return res;
          bumpBadge(['family']);
          showToast(
            `Đã kết bạn đồng niên với ${res.friendName} · Đã lưu lên Cloud Firestore`,
            'safe'
          );
          return res;
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      if (cleaned === peerPrivacy.qrPairCode.toUpperCase()) {
        return { ok: false, error: 'Đây là mã QR gặp mặt của chính bạn.' };
      }
      const match = peerDirectory.find((p) => p.qrCode.toUpperCase() === cleaned);
      if (!match) {
        return {
          ok: false,
          error: 'Không tìm thấy mã QR gặp mặt này (thử AN-6904 hoặc AN-8312).',
        };
      }
      if (match.verificationStatus === 'blocked') {
        return {
          ok: false,
          error: 'Tài khoản này đang bị khóa bởi Admin để bảo vệ an toàn.',
        };
      }
      const existing = peerFriends.find((pf) => pf.peerId === match.peerId);
      if (existing) {
        if (existing.familyReviewStatus === 'blocked') {
          return { ok: false, error: 'Tài khoản này đã bị chặn.' };
        }
        return { ok: false, error: `${match.name} đã có trong danh sách Bạn đồng niên.` };
      }

      const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;
      const newFriendId = `pf-${Date.now()}`;
      const newFriend: PeerFriend = {
        id: newFriendId,
        peerId: match.peerId,
        name: match.name,
        age: match.age,
        area: match.area,
        hobbies: match.hobbies,
        connectionSource: 'qr_in_person',
        familyReviewStatus: 'unreviewed',
        verificationStatus: match.verificationStatus,
        lastGreetingText: `Chào bác! Rất vui được gặp mặt và kết bạn đồng niên qua mã QR.`,
        lastGreetingAt: nowStr,
        connectedAtLabel: `${nowStr} · Quét QR gặp mặt trực tiếp`,
      };
      setPeerFriends((prev) => [newFriend, ...prev]);
      setPeerMessages((prev) => [
        ...prev,
        {
          id: `pm-${Date.now()}`,
          peerFriendId: newFriendId,
          senderType: 'peer',
          senderName: match.name,
          textContent: `Chào bác! Rất vui được gặp mặt và kết bạn đồng niên cùng sở thích ${match.hobbies.slice(0, 2).join(', ')}.`,
          isVoice: true,
          voiceDurationSec: 5,
          createdAtLabel: nowStr,
        },
      ]);
      bumpBadge(['family']);
      showToast(
        `Đã kết bạn đồng niên với ${match.name} · Đã báo an toàn cho Anh Bửu`,
        'safe'
      );
      return { ok: true, friendName: match.name };
    },
    [
      isRealAuthed,
      userUid,
      peerPrivacy.qrPairCode,
      peerDirectory,
      peerFriends,
      showToast,
      handleFsMutationError,
    ]
  );

  const sendPeerGreeting = useCallback(
    async (
      peerFriendId: string,
      textContent: string,
      options?: { isVoice?: boolean; voiceDurationSec?: number; audioUrl?: string }
    ): Promise<{ ok: boolean; error?: string }> => {
      const cleanText = textContent.trim().slice(0, 500);
      if (!cleanText) {
        return { ok: false, error: 'Vui lòng nói hoặc chọn một lời chào.' };
      }
      const targetFriend = peerFriends.find((pf) => pf.id === peerFriendId);
      if (!targetFriend) {
        return { ok: false, error: 'Không tìm thấy bạn đồng niên này.' };
      }
      if (
        targetFriend.familyReviewStatus === 'blocked' ||
        targetFriend.verificationStatus === 'blocked'
      ) {
        return { ok: false, error: 'Tài khoản này đang bị chặn để bảo vệ an toàn.' };
      }

      const isVoice = options?.isVoice !== false;
      const durationSec = Math.max(1, Math.min(60, options?.voiceDurationSec ?? 4));
      const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;

      if (isRealAuthed && userUid) {
        try {
          await sendPeerGreetingFs({
            uid: userUid,
            peerFriendId,
            senderName: userProfile.displayName || 'Ông Bà',
            textContent: cleanText,
            isVoice,
            voiceDurationSec: durationSec,
            audioUrl: options?.audioUrl,
            createdAtLabel: nowStr,
          });
          showToast(`Đã gửi lời chào tới ${targetFriend.name}`, 'safe');
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      setPeerMessages((prev) => [
        ...prev,
        {
          id: `pm-${Date.now()}`,
          peerFriendId,
          senderType: 'senior',
          senderName: 'Ông Mai Thái Sơn',
          textContent: cleanText,
          isVoice,
          voiceDurationSec: durationSec,
          audioUrl: options?.audioUrl,
          createdAtLabel: nowStr,
        },
      ]);
      setPeerFriends((prev) =>
        prev.map((pf) =>
          pf.id === peerFriendId
            ? { ...pf, lastGreetingText: cleanText, lastGreetingAt: nowStr }
            : pf
        )
      );
      showToast(`Đã gửi lời chào thoại tới ${targetFriend.name}`, 'safe');
      return { ok: true };
    },
    [isRealAuthed, userUid, userProfile.displayName, peerFriends, showToast, handleFsMutationError]
  );

  const suggestPeerToSenior = useCallback(
    async (
      peer: PeerDirectoryProfile,
      note: string
    ): Promise<{ ok: boolean; error?: string }> => {
      if (peer.verificationStatus === 'blocked') {
        return { ok: false, error: 'Không thể gợi ý tài khoản đã bị chặn.' };
      }
      if (peerFriends.some((pf) => pf.peerId === peer.peerId)) {
        return { ok: false, error: `${peer.name} đã có trong danh sách Bạn đồng niên.` };
      }
      if (peerSuggestions.some((ps) => ps.peerId === peer.peerId && ps.status === 'pending')) {
        return { ok: false, error: `Bạn đã gửi gợi ý ${peer.name} rồi.` };
      }

      const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;
      const newSug: PeerSuggestion = {
        id: `ps-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        peerId: peer.peerId,
        name: peer.name,
        age: peer.age,
        area: peer.area,
        hobbies: peer.hobbies,
        suggestedByName: appMode === 'demo' ? 'Anh Bửu (Con trai)' : userProfile.displayName || 'Gia đình',
        note:
          note.trim() ||
          `Bố ơi, con đã xác minh ${peer.name} (${peer.clubLabel}), bố kết bạn trò chuyện cho vui nhé!`,
        status: 'pending',
        createdAtLabel: nowStr,
      };

      if (isRealAuthed && userUid) {
        try {
          await createPeerSuggestionFs(userUid, newSug);
          bumpBadge(['senior']);
          showToast(`Đã gửi gợi ý ${peer.name} lên Cloud Firestore`, 'safe');
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      setPeerSuggestions((prev) => [newSug, ...prev]);
      bumpBadge(['senior']);
      showToast(`Đã gửi gợi ý ${peer.name} sang máy của Ông Sơn`, 'safe');
      return { ok: true };
    },
    [
      isRealAuthed,
      userUid,
      appMode,
      userProfile.displayName,
      peerFriends,
      peerSuggestions,
      showToast,
      handleFsMutationError,
    ]
  );

  const respondPeerSuggestion = useCallback(
    async (
      suggestionId: string,
      action: 'accept' | 'dismiss'
    ): Promise<{ ok: boolean; error?: string }> => {
      const target = peerSuggestions.find((s) => s.id === suggestionId);
      if (!target) return { ok: false, error: 'Không tìm thấy gợi ý.' };

      if (isRealAuthed && userUid) {
        try {
          const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;
          await respondPeerSuggestionFs(
            userUid,
            target,
            action,
            `${nowStr} · Gợi ý từ ${target.suggestedByName}`
          );
          showToast(
            action === 'accept'
              ? 'Đã kết bạn đồng niên từ gợi ý của người thân'
              : 'Đã ẩn gợi ý kết bạn',
            action === 'accept' ? 'safe' : 'default'
          );
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      setPeerSuggestions((prev) =>
        prev.map((s) =>
          s.id === suggestionId
            ? { ...s, status: action === 'accept' ? 'accepted' : 'dismissed' }
            : s
        )
      );
      if (action === 'accept' && !peerFriends.some((f) => f.peerId === target.peerId)) {
        const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;
        const newFriendId = `pf-${Date.now()}`;
        setPeerFriends((prev) => [
          {
            id: newFriendId,
            peerId: target.peerId,
            name: target.name,
            age: target.age,
            area: target.area,
            hobbies: target.hobbies,
            connectionSource: 'family_suggested',
            suggestedByName: target.suggestedByName,
            familyReviewStatus: 'family_verified',
            verificationStatus: 'verified',
            lastGreetingText: `Chào bác! Rất vui được ${target.suggestedByName} giới thiệu kết bạn đồng niên.`,
            lastGreetingAt: nowStr,
            connectedAtLabel: `${nowStr} · Gợi ý từ ${target.suggestedByName}`,
          },
          ...prev,
        ]);
        setPeerMessages((prev) => [
          ...prev,
          {
            id: `pm-${Date.now()}`,
            peerFriendId: newFriendId,
            senderType: 'peer',
            senderName: target.name,
            textContent: `Chào bác Sơn! Rất vui được ${target.suggestedByName} giới thiệu, hôm nào rảnh mình giao lưu nhé!`,
            isVoice: true,
            voiceDurationSec: 5,
            createdAtLabel: nowStr,
          },
        ]);
        bumpBadge(['family']);
      }
      showToast(
        action === 'accept'
          ? `Đã kết bạn đồng niên với ${target.name}`
          : 'Đã ẩn gợi ý bạn đồng niên',
        action === 'accept' ? 'safe' : 'default'
      );
      return { ok: true };
    },
    [isRealAuthed, userUid, peerSuggestions, peerFriends, showToast, handleFsMutationError]
  );

  const reviewPeerFriendByFamily = useCallback(
    async (
      peerFriendId: string,
      decision: 'family_verified' | 'blocked'
    ): Promise<{ ok: boolean; error?: string }> => {
      if (isRealAuthed && userUid) {
        try {
          await reviewPeerFriendFs(userUid, peerFriendId, decision);
          showToast(
            decision === 'family_verified'
              ? 'Đã xác nhận bạn đồng niên an toàn trên Cloud Firestore'
              : 'Đã chặn kết nối này từ xa để bảo vệ an toàn',
            decision === 'family_verified' ? 'safe' : 'default'
          );
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      setPeerFriends((prev) =>
        prev.map((pf) =>
          pf.id === peerFriendId
            ? {
                ...pf,
                familyReviewStatus: decision,
                ...(decision === 'blocked' ? { verificationStatus: 'blocked' } : {}),
              }
            : pf
        )
      );
      showToast(
        decision === 'family_verified'
          ? 'Đã gắn dấu xác nhận an toàn từ gia đình'
          : 'Đã chặn kết nối này từ xa để bảo vệ Ông Sơn',
        decision === 'family_verified' ? 'safe' : 'default'
      );
      return { ok: true };
    },
    [isRealAuthed, userUid, showToast, handleFsMutationError]
  );

  const reportSuspiciousPeer = useCallback(
    async (params: {
      targetPeerId: string;
      targetName: string;
      targetArea?: string;
      reportedByRole: 'senior' | 'family';
      reason: string;
      details?: string;
      blockImmediately?: boolean;
    }): Promise<{ ok: boolean; error?: string }> => {
      const reporterName =
        appMode === 'demo'
          ? params.reportedByRole === 'senior'
            ? 'Ông Mai Thái Sơn (Người cao tuổi)'
            : 'Anh Bửu (Gia đình Ông Sơn)'
          : userProfile.displayName || 'Thành viên An Niên';

      const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;
      const newReport: SafetyReport = {
        id: `sr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        targetPeerId: params.targetPeerId,
        targetName: params.targetName,
        targetArea: params.targetArea || 'TP.HCM',
        reportedByRole: params.reportedByRole,
        reportedByName: reporterName,
        reason: params.reason,
        details: params.details?.trim() || params.reason,
        status: 'open',
        createdAtLabel: nowStr,
      };

      if (isRealAuthed && userUid) {
        try {
          const matchingFriend =
            params.blockImmediately !== false
              ? peerFriends.find((pf) => pf.peerId === params.targetPeerId)
              : undefined;
          await createSafetyReportFs(userUid, newReport, matchingFriend?.id);
          bumpBadge(['admin', 'family']);
          showToast(
            `Đã chặn tạm thời ${params.targetName} và gửi báo cáo khẩn lên Cloud Firestore`,
            'sos'
          );
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      setSafetyReports((prev) => [newReport, ...prev]);
      if (params.blockImmediately !== false) {
        setPeerFriends((prev) =>
          prev.map((pf) =>
            pf.peerId === params.targetPeerId
              ? { ...pf, familyReviewStatus: 'blocked', verificationStatus: 'blocked' }
              : pf
          )
        );
      }
      bumpBadge(['admin', 'family']);
      showToast(
        `Đã chặn ${params.targetName} và chuyển báo cáo lên Admin xử lý ngay`,
        'sos'
      );
      return { ok: true };
    },
    [
      isRealAuthed,
      userUid,
      appMode,
      userProfile.displayName,
      peerFriends,
      showToast,
      handleFsMutationError,
    ]
  );

  const resolveSafetyReportByAdmin = useCallback(
    async (
      reportId: string,
      decision: 'blocked' | 'dismissed',
      adminNote?: string
    ): Promise<{ ok: boolean; error?: string }> => {
      const targetReport = safetyReports.find((r) => r.id === reportId);
      const nowStr = `Hôm nay · ${getCurrentTimeHHMM()}`;
      const resolvedNote =
        adminNote?.trim() ||
        (decision === 'blocked'
          ? 'Admin đã chặn vĩnh viễn tài khoản và ngắt kết nối toàn hệ thống.'
          : 'Admin đã rà soát và đánh dấu an toàn.');

      if (isRealAuthed && userUid) {
        try {
          await resolveSafetyReportFs({
            uid: userUid,
            reportId,
            decision,
            adminNote: resolvedNote,
            resolvedAtLabel: nowStr,
          });
          if (targetReport && decision === 'blocked') {
            setPeerDirectory((prev) =>
              prev.map((d) =>
                d.peerId === targetReport.targetPeerId
                  ? { ...d, verificationStatus: 'blocked' }
                  : d
              )
            );
          }
          showToast(
            decision === 'blocked'
              ? 'Admin đã chặn vĩnh viễn tài khoản vi phạm'
              : 'Admin đã xác minh an toàn & đóng báo cáo',
            'safe'
          );
          return { ok: true };
        } catch (err) {
          handleFsMutationError(err);
          return { ok: false, error: formatFriendlyFirestoreError(err).message };
        }
      }

      // Demo mode
      setSafetyReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: decision,
                adminNote: resolvedNote,
                resolvedAtLabel: nowStr,
              }
            : r
        )
      );
      if (targetReport && decision === 'blocked') {
        setPeerDirectory((prev) =>
          prev.map((d) =>
            d.peerId === targetReport.targetPeerId
              ? { ...d, verificationStatus: 'blocked' }
              : d
          )
        );
        setPeerFriends((prev) =>
          prev.map((pf) =>
            pf.peerId === targetReport.targetPeerId
              ? { ...pf, familyReviewStatus: 'blocked', verificationStatus: 'blocked' }
              : pf
          )
        );
      }
      showToast(
        decision === 'blocked'
          ? 'Admin đã chặn tài khoản và khóa toàn bộ liên lạc'
          : 'Admin đã đóng báo cáo bất thường',
        'safe'
      );
      return { ok: true };
    },
    [isRealAuthed, userUid, safetyReports, showToast, handleFsMutationError]
  );

  const updatePeerVerificationByAdmin = useCallback(
    async (
      peerId: string,
      status: PeerVerificationStatus
    ): Promise<{ ok: boolean; error?: string }> => {
      if (isRealAuthed && !isVerifiedAdmin) {
        const msg = 'Chỉ tài khoản Quản trị được xác minh mới có thể đổi trạng thái xác minh.';
        showToast(msg, 'sos');
        return { ok: false, error: msg };
      }

      if (isRealAuthed && userUid) {
        const matchingFriend = peerFriends.find((pf) => pf.peerId === peerId);
        if (matchingFriend) {
          try {
            await reviewPeerFriendFs(
              userUid,
              matchingFriend.id,
              status === 'blocked' ? 'blocked' : 'family_verified'
            );
          } catch (err) {
            handleFsMutationError(err);
            return { ok: false, error: formatFriendlyFirestoreError(err).message };
          }
        }
      }

      setPeerDirectory((prev) =>
        prev.map((d) => (d.peerId === peerId ? { ...d, verificationStatus: status } : d))
      );
      setPeerFriends((prev) =>
        prev.map((pf) =>
          pf.peerId === peerId
            ? {
                ...pf,
                verificationStatus: status,
                ...(status === 'blocked'
                  ? { familyReviewStatus: 'blocked' }
                  : pf.familyReviewStatus === 'blocked'
                    ? { familyReviewStatus: 'family_verified' }
                    : {}),
              }
            : pf
        )
      );
      const labelMap: Record<PeerVerificationStatus, string> = {
        verified: 'Đã xác minh danh tính tài khoản',
        pending: 'Đã chuyển về trạng thái chờ xác minh',
        blocked: 'Đã khóa tài khoản để bảo vệ cộng đồng',
      };
      showToast(labelMap[status], status === 'blocked' ? 'sos' : 'safe');
      return { ok: true };
    },
    [isRealAuthed, isVerifiedAdmin, userUid, peerFriends, showToast, handleFsMutationError]
  );

  const seedRealAccountWithSampleData = useCallback(async (): Promise<boolean> => {
    if (!isRealAuthed || !user) return false;
    try {
      await resetOrSeedWorkspaceFs(user, 'starter_sample');
      setStarterMode('starter_sample');
      showToast('Đã nạp bộ dữ liệu khởi đầu mẫu lên Cloud Firestore', 'safe');
      return true;
    } catch (err) {
      handleFsMutationError(err);
      return false;
    }
  }, [isRealAuthed, user, showToast, handleFsMutationError]);

  const resetDemo = () => {
    if (isRealAuthed && user) {
      resetStateToEmptyReal();
      void resetOrSeedWorkspaceFs(user, 'blank')
        .then(() => {
          setStarterMode('blank');
          showToast(
            'Đã xóa sạch dữ liệu tài khoản trên Cloud Firestore về trạng thái trống',
            'default'
          );
        })
        .catch(handleFsMutationError);
      return;
    }

    setLocketPosts(INITIAL_LOCKET_POSTS);
    setReminders(INITIAL_REMINDERS);
    setMedicationSlots(INITIAL_MEDICATION_SLOTS);
    setSeniorSettings(DEFAULT_SENIOR_DISPLAY_SETTINGS);
    setShifts(INITIAL_SHIFTS);
    setActiveShiftId(INITIAL_SHIFTS[0].id);
    setReports(INITIAL_REPORTS);
    setRatingDisputes(INITIAL_RATING_DISPUTES);
    setPayments(INITIAL_PAYMENTS);
    setPayouts(INITIAL_PAYOUTS);
    setEmergency({ active: false });
    setVolunteer(INITIAL_VOLUNTEER_PROFILE);
    setPreferredCompanionId(null);
    setWeeklySummary(null);
    setSleepTracker(INITIAL_SLEEP_TRACKER);
    setWeeklyFreeHoursUsed(0);
    setWeeklyCommunityHours(0);
    setChatMessages([DEFAULT_WELCOME_CHAT]);
    setUnreadBadges({ senior: 0, family: 0, volunteer: 0, admin: 0 });
    applyConnectionsOverview(INITIAL_DEMO_CONNECTIONS);
    setPeerPrivacy(INITIAL_PEER_PRIVACY_PROFILE);
    setPeerDirectory(VERIFIED_PEER_QR_DIRECTORY);
    setPeerFriends(INITIAL_PEER_FRIENDS);
    setPeerMessages(INITIAL_PEER_MESSAGES);
    setPeerSuggestions(INITIAL_PEER_SUGGESTIONS);
    setSafetyReports(INITIAL_SAFETY_REPORTS);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    showToast('Đã khôi phục dữ liệu mẫu Demo ban đầu', 'default');
  };

  useEffect(() => {
    const handleViewportResize = () => {
      setCanUseDesktopLayout(window.innerWidth >= DESKTOP_LAYOUT_MIN_WIDTH);
    };
    handleViewportResize();
    window.addEventListener('resize', handleViewportResize);
    return () => window.removeEventListener('resize', handleViewportResize);
  }, []);

  const isDesktopLayout = viewLayout === 'desktop' && canUseDesktopLayout;

  const setViewLayout = useCallback((mode: ViewLayoutMode) => {
    setViewLayoutState(mode);
    try {
      window.localStorage.setItem(VIEW_LAYOUT_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
    showToast(
      mode === 'desktop'
        ? 'Đã chuyển sang Giao diện Máy tính toàn màn hình'
        : 'Đã quay về Giao diện Điện thoại',
      'default'
    );
  }, []);

  const toggleViewLayout = useCallback(() => {
    setViewLayoutState((prev) => {
      const next: ViewLayoutMode = prev === 'desktop' ? 'phone' : 'desktop';
      try {
        window.localStorage.setItem(VIEW_LAYOUT_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      showToast(
        next === 'desktop'
          ? 'Đã chuyển sang Giao diện Máy tính toàn màn hình'
          : 'Đã quay về Giao diện Điện thoại',
        'default'
      );
      return next;
    });
  }, []);

  return (
    <AnNhienContext.Provider
      value={{
        appMode,
        enterDemoMode,
        exitDemoMode,
        viewLayout,
        canUseDesktopLayout,
        isDesktopLayout,
        setViewLayout,
        toggleViewLayout,
        accountRole,
        cloudStateLoaded,
        isVerifiedAdmin,
        starterMode,
        firestoreError,
        adminUnlocked: isVerifiedAdmin || appMode === 'demo',
        unlockAdminWithToken,
        selectAccountRole,
        seedRealAccountWithSampleData,
        accountSheetOpen,
        setAccountSheetOpen,
        connectionsSheetOpen,
        setConnectionsSheetOpen,
        adminPinOpen,
        setAdminPinOpen,
        activeRole,
        setActiveRole,
        userProfile,
        updateUserProfile,
        resetUserProfileToGoogle,
        locketPosts: mergedLocketPosts,
        favoriteLocketPosts,
        reminders,
        companions: liveCompanions,
        shifts,
        activeShiftId,
        setActiveShiftId,
        reports,
        payments,
        payouts,
        volunteerWallet,
        weeklyQuota,
        emergency,
        volunteer: resolvedVolunteer,
        volunteerTier,
        preferredCompanionId,
        elderBattery: appMode === 'demo' ? 82 : 0,
        elderLocationText:
          appMode === 'demo'
            ? 'Nhà riêng · Võ Văn Tần, Quận 3'
            : friends.length > 0
              ? `Đã kết nối ${friends.length} người thân`
              : 'Chưa liên kết thiết bị người thân (tùy chọn)',
        toast,
        unreadBadges,
        isSyncingData,
        syncingScope,
        refreshAppData,
        sleepTracker,
        toggleElderSleep,
        updateTodaySleepLog,
        weeklySummary,
        weeklySummaryLoading,
        weeklySummaryError,
        generateWeeklySummary,
        chatOpen,
        setChatOpen,
        chatMessages,
        chatLoading,
        sendChatMessage,
        clearChatHistory,
        directConversations,
        unreadDirectChatCount,
        markDirectConversationSeen,
        completeReminder,
        addReminder,
        medicationSlots,
        toggleMedicationSlotTaken,
        addMedicationPill,
        updateMedicationPill,
        removeMedicationPill,
        updateMedicationSlotTime,
        seniorSettings,
        updateSeniorSettings,
        incomingLiveLocket,
        dismissIncomingLiveLocket,
        openLiveLocketShowcase,
        addLocketPost,
        toggleLocketFavorite,
        addLocketVoiceReply,
        reviewShiftReport,
        ratingDisputes,
        submitRatingDispute,
        triggerDisputeTwoWayRecheck,
        submitFamilyRecheck,
        submitCtvRecheck,
        resolveRatingDisputeByAdmin,
        bookCompanion,
        verifyPayment,
        requestVolunteerPayout,
        refreshVolunteerWallet,
        processPayoutRequest,
        acceptShift,
        checkInShift,
        checkOutShift,
        submitShiftReport,
        triggerSOS,
        cancelSOS,
        wordExportOpen,
        setWordExportOpen,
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
        peerPrivacy,
        peerDirectory,
        peerFriends,
        peerMessages,
        peerSuggestions,
        safetyReports,
        refreshSafePeers,
        updatePeerPrivacy,
        pairPeerByQr,
        sendPeerGreeting,
        suggestPeerToSenior,
        respondPeerSuggestion,
        reviewPeerFriendByFamily,
        reportSuspiciousPeer,
        resolveSafetyReportByAdmin,
        updatePeerVerificationByAdmin,
        showToast,
        dismissToast,
        resetDemo,
      }}
    >
      {children}
    </AnNhienContext.Provider>
  );
};

export const useAnNhien = () => {
  const ctx = useContext(AnNhienContext);
  if (!ctx) {
    throw new Error('useAnNhien phải được dùng bên trong AnNhienProvider');
  }
  return ctx;
};
