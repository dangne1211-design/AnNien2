import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  DEFAULT_SENIOR_DISPLAY_SETTINGS,
  INITIAL_LOCKET_POSTS,
  INITIAL_MEDICATION_SLOTS,
  INITIAL_PAYMENTS,
  INITIAL_PEER_FRIENDS,
  INITIAL_PEER_MESSAGES,
  INITIAL_PEER_PRIVACY_PROFILE,
  INITIAL_REMINDERS,
  INITIAL_REPORTS,
  INITIAL_SHIFTS,
  INITIAL_SLEEP_TRACKER,
  VERIFIED_PEER_QR_DIRECTORY,
} from '../data/initialData';
import { maskPhoneNumber } from './phoneContacts';
import {
  ChatMessage,
  CompanionShift,
  ConnectionPrivacyMode,
  EmergencyState,
  FriendConnection,
  FriendConnectionChannel,
  LocketPost,
  LocketVoiceReply,
  MedicationPill,
  MedicationSessionId,
  MedicationSlot,
  PaymentTransaction,
  PayoutRequest,
  PeerFriend,
  PeerMessage,
  PeerPrivacyProfile,
  PeerSuggestion,
  PhoneLookupUser,
  RatingDispute,
  Reminder,
  SafetyReport,
  SeniorDisplaySettings,
  ShiftReport,
  SleepTrackerState,
  UserRole,
  WeeklySummaryData,
} from '../types/annhien';
import {
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';

export type StarterDataMode = 'blank' | 'starter_sample';

// ---------------------------------------------------------------------------
// Schema-Synchronized Sanitization Helpers (mirrors firebase-blueprint.json)
// ---------------------------------------------------------------------------
const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
const INVITE_CODE_PATTERN = /^[A-Z0-9\-]{4,24}$/;

export function sanitizeId(raw: string, fallbackPrefix = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '-').slice(0, 128);
  if (cleaned.length >= 1 && ID_PATTERN.test(cleaned)) {
    return cleaned;
  }
  return `${fallbackPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback.slice(0, maxLen);
  return val.slice(0, maxLen);
}

export function clampNum(val: unknown, min: number, max: number, fallback = min): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

export function clampStringList(val: unknown, maxItems: number, maxItemLen = 120): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .slice(0, maxItems)
    .map((item) => item.trim().slice(0, maxItemLen));
}

export function generateSafeInviteCode(prefix = 'AN'): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let part = '';
  for (let i = 0; i < 6; i += 1) {
    part += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}-${part}`;
}

export function generatePeerQrCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `AN-PEER-${digits}`;
}

export function createEmptyMedicationSlotsFs(): MedicationSlot[] {
  return [
    { id: 'morning', label: 'Buổi Sáng', time: '07:30', taken: false, pills: [] },
    { id: 'noon', label: 'Buổi Trưa', time: '12:00', taken: false, pills: [] },
    { id: 'afternoon', label: 'Buổi Chiều', time: '16:30', taken: false, pills: [] },
    { id: 'evening', label: 'Buổi Tối', time: '20:30', taken: false, pills: [] },
  ];
}

export function createEmptySleepTrackerFs(): SleepTrackerState {
  return {
    isSleeping: false,
    sleepStartedAt: null,
    goalHours: 7.5,
    history: [],
  };
}

export function sanitizeSeniorSettings(
  input?: Partial<SeniorDisplaySettings> | null
): SeniorDisplaySettings {
  const fontScale =
    input?.fontScale === 'large' || input?.fontScale === 'xlarge' ? input.fontScale : 'normal';
  const themeMode =
    input?.themeMode === 'contrast' || input?.themeMode === 'night' ? input.themeMode : 'warm';
  const voiceSpeed =
    input?.voiceSpeed === 'slow' || input?.voiceSpeed === 'fast' ? input.voiceSpeed : 'normal';
  return { fontScale, themeMode, voiceSpeed };
}

export function sanitizePeerPrivacy(
  input?: Partial<PeerPrivacyProfile> | null
): PeerPrivacyProfile {
  const verificationStatus =
    input?.verificationStatus === 'pending' || input?.verificationStatus === 'blocked'
      ? input.verificationStatus
      : 'verified';
  return {
    hideFromStrangerSearch:
      typeof input?.hideFromStrangerSearch === 'boolean' ? input.hideFromStrangerSearch : true,
    verificationStatus,
    peerArea: clampStr(input?.peerArea, 80, 'TP.HCM'),
    peerHobbies: clampStringList(input?.peerHobbies, 10, 40),
    qrPairCode: clampStr(input?.qrPairCode, 32, generatePeerQrCode()),
  };
}

export function sanitizeSleepTracker(
  input?: Partial<SleepTrackerState> | null
): SleepTrackerState {
  const history = Array.isArray(input?.history)
    ? input.history.slice(0, 14).map((h, idx) => ({
        id: clampStr(h.id, 64, `sleep-${idx}`),
        dayLabel: clampStr(h.dayLabel, 24, 'Hôm nay'),
        dateShort: clampStr(h.dateShort, 24, ''),
        bedTime: clampStr(h.bedTime, 16, '22:00'),
        wakeTime: clampStr(h.wakeTime, 16, '05:30'),
        durationMinutes: clampNum(h.durationMinutes, 60, 840, 450),
        quality:
          h.quality === 'good' || h.quality === 'fair' || h.quality === 'short'
            ? h.quality
            : ('good' as const),
      }))
    : [];
  return {
    isSleeping: Boolean(input?.isSleeping),
    sleepStartedAt:
      typeof input?.sleepStartedAt === 'string' && input.sleepStartedAt.trim()
        ? clampStr(input.sleepStartedAt, 32)
        : null,
    goalHours: clampNum(input?.goalHours, 4, 12, 7.5),
    history,
  };
}

function sanitizePills(pills: MedicationPill[]): MedicationPill[] {
  return pills.slice(0, 20).map((p, idx) => ({
    id: sanitizeId(p.id || `pill-${idx}`, 'pill'),
    name: clampStr(p.name, 80, 'Thuốc hằng ngày'),
    dosage: clampStr(p.dosage, 40, '1 viên'),
    timingNote: clampStr(p.timingNote, 120, 'Uống cùng nước ấm'),
    shape: p.shape === 'capsule' || p.shape === 'oval' ? p.shape : 'round',
    color:
      p.color === 'yellow' ||
      p.color === 'green' ||
      p.color === 'blue' ||
      p.color === 'pink' ||
      p.color === 'orange'
        ? p.color
        : 'white',
  }));
}

function sortByCreatedAtDesc<T extends { _ts?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (b._ts ?? 0) - (a._ts ?? 0));
}

function sortByCreatedAtAsc<T extends { _ts?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a._ts ?? 0) - (b._ts ?? 0));
}

function toMillis(ts: unknown): number {
  if (ts && typeof ts === 'object' && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

// ---------------------------------------------------------------------------
// Admin Check
// ---------------------------------------------------------------------------
export async function checkIsVerifiedAdminFs(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// User Profile & Workspace Snapshot Types
// ---------------------------------------------------------------------------
export interface UserProfileRecord {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string;
  accountRole: UserRole;
  phoneNumber: string;
  inviteCode: string;
  connectionPrivacyMode: ConnectionPrivacyMode;
  seniorSettings: SeniorDisplaySettings;
  peerPrivacy: PeerPrivacyProfile;
  sleepTracker: SleepTrackerState;
  weeklyFreeHoursUsed: number;
  weeklyCommunityHours: number;
  volunteerHours: number;
  preferredCompanionId: string;
  weeklySummary: WeeklySummaryData | null;
  starterMode: StarterDataMode;
}

export interface WorkspaceSnapshotCallbacks {
  onProfile: (profile: UserProfileRecord | null) => void;
  onMedications: (slots: MedicationSlot[]) => void;
  onReminders: (reminders: Reminder[]) => void;
  onLocketPosts: (posts: LocketPost[]) => void;
  onChatMessages: (messages: ChatMessage[]) => void;
  onPeerFriends: (friends: PeerFriend[]) => void;
  onPeerMessages: (messages: PeerMessage[]) => void;
  onPeerSuggestions: (suggestions: PeerSuggestion[]) => void;
  onSafetyReports: (reports: SafetyReport[]) => void;
  onShifts: (shifts: CompanionShift[]) => void;
  onShiftReports: (reports: ShiftReport[]) => void;
  onRatingDisputes: (disputes: RatingDispute[]) => void;
  onPayments: (payments: PaymentTransaction[]) => void;
  onPayouts: (payouts: PayoutRequest[]) => void;
  onEmergency: (emergency: EmergencyState) => void;
  onFriendConnections: (connections: {
    friends: FriendConnection[];
    incomingRequests: FriendConnection[];
    outgoingRequests: FriendConnection[];
  }) => void;
  onInitialReady: () => void;
}

// ---------------------------------------------------------------------------
// Real-Time Workspace Subscriptions (onSnapshot)
// ---------------------------------------------------------------------------
export function subscribeUserWorkspaceFs(
  uid: string,
  callbacks: WorkspaceSnapshotCallbacks,
  onError: (err: Error) => void
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  let profileSettled = false;

  const markReady = () => {
    if (!profileSettled) {
      profileSettled = true;
      callbacks.onInitialReady();
    }
  };

  const wrapSnapshotError = (op: OperationType, path: string) => (err: unknown) => {
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
    }
  };

  // 1. Private User Profile
  const userPath = `users/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'users', uid),
      (snap) => {
        if (!snap.exists()) {
          callbacks.onProfile(null);
          markReady();
          return;
        }
        const d = snap.data();
        const role: UserRole =
          d.accountRole === 'senior' ||
          d.accountRole === 'family' ||
          d.accountRole === 'volunteer' ||
          d.accountRole === 'admin'
            ? d.accountRole
            : 'senior';
        callbacks.onProfile({
          uid: clampStr(d.uid, 128, uid),
          email: clampStr(d.email, 160),
          displayName: clampStr(d.displayName, 60, 'Người dùng An Niên'),
          photoUrl: clampStr(d.photoUrl, 450000),
          accountRole: role,
          phoneNumber: clampStr(d.phoneNumber, 20),
          inviteCode: clampStr(d.inviteCode, 24),
          connectionPrivacyMode:
            d.connectionPrivacyMode === 'invite_qr_only' ||
            d.connectionPrivacyMode === 'family_verified_only'
              ? d.connectionPrivacyMode
              : 'balanced_greeting',
          seniorSettings: sanitizeSeniorSettings(d.seniorSettings),
          peerPrivacy: sanitizePeerPrivacy(d.peerPrivacy),
          sleepTracker: sanitizeSleepTracker(d.sleepTracker),
          weeklyFreeHoursUsed: clampNum(d.weeklyFreeHoursUsed, 0, 100, 0),
          weeklyCommunityHours: clampNum(d.weeklyCommunityHours, 0, 100, 0),
          volunteerHours: clampNum(d.volunteerHours, 0, 50000, 0),
          preferredCompanionId: clampStr(d.preferredCompanionId, 64),
          weeklySummary: d.weeklySummary && typeof d.weeklySummary === 'object' ? (d.weeklySummary as WeeklySummaryData) : null,
          starterMode: d.starterMode === 'starter_sample' ? 'starter_sample' : 'blank',
        });
        markReady();
      },
      wrapSnapshotError(OperationType.GET, userPath)
    )
  );

  // 2. 4-Session Pillbox
  const medsPath = `users/${uid}/medications`;
  const slotOrder: MedicationSessionId[] = ['morning', 'noon', 'afternoon', 'evening'];
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'medications'), where('ownerId', '==', uid)),
      (snap) => {
        if (snap.empty) {
          callbacks.onMedications(createEmptyMedicationSlotsFs());
          return;
        }
        const byId = new Map<MedicationSessionId, MedicationSlot>();
        snap.docs.forEach((docSnap) => {
          const d = docSnap.data();
          const id = d.id as MedicationSessionId;
          if (slotOrder.includes(id)) {
            byId.set(id, {
              id,
              label: clampStr(d.label, 40, 'Buổi Sáng'),
              time: clampStr(d.time, 16, '07:30'),
              taken: Boolean(d.taken),
              takenAt: typeof d.takenAt === 'string' && d.takenAt ? d.takenAt : undefined,
              pills: Array.isArray(d.pills) ? (d.pills as MedicationPill[]) : [],
            });
          }
        });
        const defaults = createEmptyMedicationSlotsFs();
        callbacks.onMedications(defaults.map((def) => byId.get(def.id) ?? def));
      },
      wrapSnapshotError(OperationType.LIST, medsPath)
    )
  );

  // 3. Daily Reminders
  const remindersPath = `users/${uid}/reminders`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'reminders'), where('ownerId', '==', uid)),
      (snap) => {
        const list: Reminder[] = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              time: clampStr(d.time, 16, '08:00'),
              title: clampStr(d.title, 120),
              note: typeof d.note === 'string' && d.note ? d.note : undefined,
              category:
                d.category === 'activity' || d.category === 'meal' ? d.category : 'medicine',
              completed: Boolean(d.completed),
              completedAt:
                typeof d.completedAt === 'string' && d.completedAt ? d.completedAt : undefined,
              addedBy: clampStr(d.addedBy, 60, 'Gia đình'),
            };
          })
          .sort((a, b) => a.time.localeCompare(b.time));
        callbacks.onReminders(list);
      },
      wrapSnapshotError(OperationType.LIST, remindersPath)
    )
  );

  // 4. Locket Posts
  const locketPath = `users/${uid}/locketPosts`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'locketPosts'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              imageUrl: clampStr(d.imageUrl, 450000),
              caption: clampStr(d.caption, 300),
              senderName: clampStr(d.senderName, 60, 'Gia đình'),
              senderRelation: clampStr(d.senderRelation, 40),
              senderAvatar: clampStr(d.senderAvatar, 450000),
              createdAt: clampStr(d.createdAtLabel, 40, 'Vừa xong'),
              voiceAudioUrl:
                typeof d.voiceAudioUrl === 'string' && d.voiceAudioUrl
                  ? d.voiceAudioUrl
                  : undefined,
              voiceDurationSec:
                typeof d.voiceDurationSec === 'number' && d.voiceDurationSec > 0
                  ? d.voiceDurationSec
                  : undefined,
              replies: Array.isArray(d.replies) ? (d.replies as LocketVoiceReply[]) : [],
              liked: typeof d.liked === 'boolean' ? d.liked : Boolean(d.isFavorite),
              likedBy:
                (typeof d.liked === 'boolean' ? d.liked : Boolean(d.isFavorite)) &&
                d.likedBy &&
                typeof d.likedBy === 'object' &&
                typeof (d.likedBy as Record<string, unknown>).uid === 'string' &&
                typeof (d.likedBy as Record<string, unknown>).displayName === 'string' &&
                ((d.likedBy as Record<string, unknown>).role === 'senior' ||
                  (d.likedBy as Record<string, unknown>).role === 'family')
                  ? {
                      uid: String((d.likedBy as Record<string, unknown>).uid),
                      displayName: String((d.likedBy as Record<string, unknown>).displayName),
                      role: (d.likedBy as Record<string, unknown>).role as 'senior' | 'family',
                    }
                  : null,
              likedAtMs:
                (typeof d.liked === 'boolean' ? d.liked : Boolean(d.isFavorite))
                  ? toMillis(d.likedAt) || Number(d.favoritedAtMs || 0) || null
                  : null,
              isFavorite: typeof d.liked === 'boolean' ? d.liked : Boolean(d.isFavorite),
              favoritedAtMs:
                (typeof d.liked === 'boolean' ? d.liked : Boolean(d.isFavorite))
                  ? toMillis(d.likedAt) || Number(d.favoritedAtMs || 0)
                  : 0,
              favoritedAtLabel: clampStr(d.favoritedAtLabel, 40),
              favoritedByRole:
                d.favoritedByRole === 'senior' || d.favoritedByRole === 'family'
                  ? d.favoritedByRole
                  : '',
              favoritedByName: clampStr(d.favoritedByName, 60),
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onLocketPosts(list);
      },
      wrapSnapshotError(OperationType.LIST, locketPath)
    )
  );

  // 5. Chat Messages
  const chatPath = `users/${uid}/chatMessages`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'chatMessages'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtAsc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              sender: d.sender === 'user' ? ('user' as const) : ('model' as const),
              content: clampStr(d.content, 4000),
              groundingLinks:
                Array.isArray(d.groundingLinks) && d.groundingLinks.length > 0
                  ? d.groundingLinks
                  : undefined,
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onChatMessages(list);
      },
      wrapSnapshotError(OperationType.LIST, chatPath)
    )
  );

  // 6. Peer Friends
  const peerFriendsPath = `users/${uid}/peerFriends`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'peerFriends'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              peerId: clampStr(d.peerId, 128),
              name: clampStr(d.name, 60),
              age: clampNum(d.age, 18, 120, 70),
              area: clampStr(d.area, 80),
              hobbies: Array.isArray(d.hobbies) ? (d.hobbies as string[]) : [],
              connectionSource:
                d.connectionSource === 'family_suggested'
                  ? ('family_suggested' as const)
                  : ('qr_in_person' as const),
              suggestedByName:
                typeof d.suggestedByName === 'string' && d.suggestedByName
                  ? d.suggestedByName
                  : undefined,
              familyReviewStatus:
                d.familyReviewStatus === 'family_verified' || d.familyReviewStatus === 'blocked'
                  ? d.familyReviewStatus
                  : ('unreviewed' as const),
              verificationStatus:
                d.verificationStatus === 'pending' || d.verificationStatus === 'blocked'
                  ? d.verificationStatus
                  : ('verified' as const),
              lastGreetingText:
                typeof d.lastGreetingText === 'string' && d.lastGreetingText
                  ? d.lastGreetingText
                  : undefined,
              lastGreetingAt:
                typeof d.lastGreetingAt === 'string' && d.lastGreetingAt
                  ? d.lastGreetingAt
                  : undefined,
              connectedAtLabel: clampStr(d.connectedAtLabel, 40, 'Hôm nay'),
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onPeerFriends(list);
      },
      wrapSnapshotError(OperationType.LIST, peerFriendsPath)
    )
  );

  // 7. Peer Messages
  const peerMsgPath = `users/${uid}/peerMessages`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'peerMessages'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtAsc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              peerFriendId: clampStr(d.peerFriendId, 128),
              senderType: d.senderType === 'peer' ? ('peer' as const) : ('senior' as const),
              senderName: clampStr(d.senderName, 60),
              textContent: clampStr(d.textContent, 500),
              isVoice: Boolean(d.isVoice),
              voiceDurationSec: clampNum(d.voiceDurationSec, 0, 300, 0),
              audioUrl: typeof d.audioUrl === 'string' && d.audioUrl ? d.audioUrl : undefined,
              createdAtLabel: clampStr(d.createdAtLabel, 40, 'Vừa xong'),
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onPeerMessages(list);
      },
      wrapSnapshotError(OperationType.LIST, peerMsgPath)
    )
  );

  // 8. Peer Suggestions
  const peerSugPath = `users/${uid}/peerSuggestions`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'peerSuggestions'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              peerId: clampStr(d.peerId, 128),
              name: clampStr(d.name, 60),
              age: clampNum(d.age, 18, 120, 70),
              area: clampStr(d.area, 80),
              hobbies: Array.isArray(d.hobbies) ? (d.hobbies as string[]) : [],
              suggestedByName: clampStr(d.suggestedByName, 60, 'Gia đình'),
              note: clampStr(d.note, 300),
              status:
                d.status === 'accepted' || d.status === 'dismissed'
                  ? d.status
                  : ('pending' as const),
              createdAtLabel: clampStr(d.createdAtLabel, 40, 'Hôm nay'),
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onPeerSuggestions(list);
      },
      wrapSnapshotError(OperationType.LIST, peerSugPath)
    )
  );

  // 9. Safety Reports
  const safetyPath = `users/${uid}/safetyReports`;
  unsubs.push(
    onSnapshot(
      query(collection(db, 'users', uid, 'safetyReports'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              targetPeerId: clampStr(d.targetPeerId, 128),
              targetName: clampStr(d.targetName, 60),
              targetArea: clampStr(d.targetArea, 80),
              reportedByRole: d.reportedByRole === 'family' ? ('family' as const) : ('senior' as const),
              reportedByName: clampStr(d.reportedByName, 60),
              reason: clampStr(d.reason, 200),
              details: clampStr(d.details, 500),
              status:
                d.status === 'blocked' || d.status === 'dismissed' ? d.status : ('open' as const),
              adminNote: typeof d.adminNote === 'string' && d.adminNote ? d.adminNote : undefined,
              createdAtLabel: clampStr(d.createdAtLabel, 40, 'Hôm nay'),
              resolvedAtLabel:
                typeof d.resolvedAtLabel === 'string' && d.resolvedAtLabel
                  ? d.resolvedAtLabel
                  : undefined,
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onSafetyReports(list);
      },
      wrapSnapshotError(OperationType.LIST, safetyPath)
    )
  );

  // 10. Shifts
  unsubs.push(
    onSnapshot(
      query(collection(db, 'shifts'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              elderName: clampStr(d.elderName, 80),
              elderAge: clampNum(d.elderAge, 18, 120, 74),
              district: clampStr(d.district, 80),
              address: clampStr(d.address, 200),
              dateLabel: clampStr(d.dateLabel, 40),
              timeRange: clampStr(d.timeRange, 40),
              compensation: clampNum(d.compensation, 0, 100000000, 0),
              activities: Array.isArray(d.activities) ? (d.activities as string[]) : [],
              notes: clampStr(d.notes, 400),
              companionId: clampStr(d.companionId, 64),
              status:
                d.status === 'available' ||
                d.status === 'checked_in' ||
                d.status === 'completed'
                  ? d.status
                  : ('upcoming' as const),
              shiftType: d.shiftType === 'community' ? ('community' as const) : ('paid' as const),
              isFreeWeeklyQuota: Boolean(d.isFreeWeeklyQuota),
              checkedInAt:
                typeof d.checkedInAt === 'string' && d.checkedInAt ? d.checkedInAt : undefined,
              checkedOutAt:
                typeof d.checkedOutAt === 'string' && d.checkedOutAt ? d.checkedOutAt : undefined,
              checkinLat: typeof d.checkinLat === 'number' ? d.checkinLat : undefined,
              checkinLng: typeof d.checkinLng === 'number' ? d.checkinLng : undefined,
              checkinAccuracyM:
                typeof d.checkinAccuracyM === 'number' ? d.checkinAccuracyM : undefined,
              checkinDistanceM:
                typeof d.checkinDistanceM === 'number' ? d.checkinDistanceM : undefined,
              durationHours: clampNum(d.durationHours, 1, 12, 2),
              packageName: clampStr(d.packageName, 120),
              insuranceFee: clampNum(d.insuranceFee, 0, 1000000, 2000),
              familyTotalPaid: clampNum(d.familyTotalPaid, 0, 100000000, 0),
              platformCommission: clampNum(d.platformCommission, 0, 100000000, 0),
              familyPolicyAccepted: Boolean(d.familyPolicyAccepted),
              volunteerPolicyAccepted: Boolean(d.volunteerPolicyAccepted),
              paymentStatus:
                d.paymentStatus === 'verified' ? ('verified' as const) : ('pending_verification' as const),
              paymentCode: clampStr(d.paymentCode, 40),
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onShifts(list);
      },
      wrapSnapshotError(OperationType.LIST, 'shifts')
    )
  );

  // 11. Shift Reports
  unsubs.push(
    onSnapshot(
      query(collection(db, 'shiftReports'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              shiftId: clampStr(d.shiftId, 128),
              companionId: clampStr(d.companionId, 64),
              companionName: clampStr(d.companionName, 80),
              companionAvatar: clampStr(d.companionAvatar, 450000),
              elderName: clampStr(d.elderName, 80),
              mood: d.mood === 'calm' || d.mood === 'tired' ? d.mood : ('happy' as const),
              completedActivities: Array.isArray(d.completedActivities)
                ? (d.completedActivities as string[])
                : [],
              note: clampStr(d.note, 1000),
              submittedAt: clampStr(d.submittedAt, 40),
              durationHours: clampNum(d.durationHours, 1, 12, 2),
              familyRating:
                typeof d.familyRating === 'number' && d.familyRating > 0
                  ? d.familyRating
                  : undefined,
              originalFamilyRating:
                typeof d.originalFamilyRating === 'number' && d.originalFamilyRating > 0
                  ? d.originalFamilyRating
                  : undefined,
              familyThankYou:
                typeof d.familyThankYou === 'string' && d.familyThankYou
                  ? d.familyThankYou
                  : undefined,
              familyRatingReason:
                typeof d.familyRatingReason === 'string' && d.familyRatingReason
                  ? d.familyRatingReason
                  : undefined,
              ratingShieldStatus:
                d.ratingShieldStatus === 'under_review' ||
                d.ratingShieldStatus === 'restored' ||
                d.ratingShieldStatus === 'adjusted' ||
                d.ratingShieldStatus === 'upheld'
                  ? d.ratingShieldStatus
                  : ('normal' as const),
              preferredRebook: Boolean(d.preferredRebook),
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onShiftReports(list);
      },
      wrapSnapshotError(OperationType.LIST, 'shiftReports')
    )
  );

  // 12. Rating Disputes
  unsubs.push(
    onSnapshot(
      query(collection(db, 'ratingDisputes'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              reportId: clampStr(d.reportId, 128),
              shiftId: clampStr(d.shiftId, 128),
              companionId: clampStr(d.companionId, 64),
              companionName: clampStr(d.companionName, 80),
              elderName: clampStr(d.elderName, 80),
              originalRating: clampNum(d.originalRating, 1, 5, 3),
              familyReason: clampStr(d.familyReason, 300),
              familyComment:
                typeof d.familyComment === 'string' && d.familyComment
                  ? d.familyComment
                  : undefined,
              ctvExplanation: clampStr(d.ctvExplanation, 800),
              evidence: d.evidence,
              status:
                d.status === 'rechecking' ||
                d.status === 'restored' ||
                d.status === 'adjusted' ||
                d.status === 'upheld'
                  ? d.status
                  : ('submitted' as const),
              familyRecheckStatus:
                d.familyRecheckStatus === 'pending' ||
                d.familyRecheckStatus === 'adjusted_mistake' ||
                d.familyRecheckStatus === 'confirmed_original'
                  ? d.familyRecheckStatus
                  : ('not_requested' as const),
              familyRecheckNote:
                typeof d.familyRecheckNote === 'string' && d.familyRecheckNote
                  ? d.familyRecheckNote
                  : undefined,
              familyProposedRating:
                typeof d.familyProposedRating === 'number' && d.familyProposedRating > 0
                  ? d.familyProposedRating
                  : undefined,
              ctvRecheckStatus:
                d.ctvRecheckStatus === 'pending' || d.ctvRecheckStatus === 'confirmed'
                  ? d.ctvRecheckStatus
                  : ('not_requested' as const),
              ctvRecheckNote:
                typeof d.ctvRecheckNote === 'string' && d.ctvRecheckNote
                  ? d.ctvRecheckNote
                  : undefined,
              adminNote: typeof d.adminNote === 'string' && d.adminNote ? d.adminNote : undefined,
              finalRating:
                typeof d.finalRating === 'number' && d.finalRating > 0 ? d.finalRating : undefined,
              createdAtLabel: clampStr(d.createdAtLabel, 40),
              resolvedAtLabel:
                typeof d.resolvedAtLabel === 'string' && d.resolvedAtLabel
                  ? d.resolvedAtLabel
                  : undefined,
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onRatingDisputes(list);
      },
      wrapSnapshotError(OperationType.LIST, 'ratingDisputes')
    )
  );

  // 13. Payments
  unsubs.push(
    onSnapshot(
      query(collection(db, 'payments'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              paymentCode: clampStr(d.paymentCode, 40),
              shiftId: clampStr(d.shiftId, 128),
              elderName: clampStr(d.elderName, 80),
              companionId: clampStr(d.companionId, 64),
              companionName: clampStr(d.companionName, 80),
              packageName: clampStr(d.packageName, 120),
              paymentMode:
                d.paymentMode === 'monthly_package' || d.paymentMode === 'free_weekly_quota'
                  ? d.paymentMode
                  : ('single_session' as const),
              sessionsCount: clampNum(d.sessionsCount, 1, 30, 1),
              durationHours: clampNum(d.durationHours, 1, 12, 2),
              serviceAmount: clampNum(d.serviceAmount, 0, 100000000, 0),
              insuranceAmount: clampNum(d.insuranceAmount, 0, 10000000, 0),
              platformCommission: clampNum(d.platformCommission, 0, 100000000, 0),
              companionPayout: clampNum(d.companionPayout, 0, 100000000, 0),
              totalAmount: clampNum(d.totalAmount, 0, 100000000, 0),
              method: d.method === 'free_weekly_quota' ? ('free_weekly_quota' as const) : ('vietqr' as const),
              platformSponsoredInsurance: Boolean(d.platformSponsoredInsurance),
              status:
                d.status === 'verified' ? ('verified' as const) : ('pending_verification' as const),
              createdAt: clampStr(d.createdAtLabel, 40, 'Vừa xong'),
              verifiedAt:
                typeof d.verifiedAtLabel === 'string' && d.verifiedAtLabel
                  ? d.verifiedAtLabel
                  : undefined,
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onPayments(list);
      },
      wrapSnapshotError(OperationType.LIST, 'payments')
    )
  );

  // 14. Payouts
  unsubs.push(
    onSnapshot(
      query(collection(db, 'payouts'), where('ownerId', '==', uid)),
      (snap) => {
        const list = sortByCreatedAtDesc(
          snap.docs.map((docSnap) => {
            const d = docSnap.data();
            return {
              id: docSnap.id,
              companionId: clampStr(d.companionId, 64),
              companionName: clampStr(d.companionName, 80),
              bankName: clampStr(d.bankName, 80),
              accountNumber: clampStr(d.accountNumber, 40),
              accountHolder: clampStr(d.accountHolder, 80),
              amount: clampNum(d.amount, 50000, 50000000, 50000),
              status:
                d.status === 'paid' || d.status === 'rejected' ? d.status : ('pending' as const),
              referenceCode: clampStr(d.referenceCode, 40),
              note: typeof d.note === 'string' && d.note ? d.note : undefined,
              createdAt: clampStr(d.createdAtLabel, 40, 'Hôm nay'),
              processedAt:
                typeof d.processedAtLabel === 'string' && d.processedAtLabel
                  ? d.processedAtLabel
                  : undefined,
              _ts: toMillis(d.createdAt),
            };
          })
        ).map(({ _ts: _unused, ...rest }) => rest);
        callbacks.onPayouts(list);
      },
      wrapSnapshotError(OperationType.LIST, 'payouts')
    )
  );

  // 15. Emergency SOS
  const emergencyPath = `emergencies/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'emergencies', uid),
      (snap) => {
        if (!snap.exists()) {
          callbacks.onEmergency({ active: false });
          return;
        }
        const d = snap.data();
        callbacks.onEmergency({
          active: Boolean(d.active),
          triggeredAt:
            typeof d.triggeredAtLabel === 'string' && d.triggeredAtLabel
              ? d.triggeredAtLabel
              : undefined,
          triggeredBy:
            d.triggeredBy === 'senior' || d.triggeredBy === 'volunteer'
              ? d.triggeredBy
              : undefined,
          discreet: Boolean(d.discreet),
        });
      },
      wrapSnapshotError(OperationType.GET, emergencyPath)
    )
  );

  // 16. Two-way Friend Connections (requester + recipient queries merged)
  let outgoingDocs: FriendConnection[] = [];
  let incomingDocs: FriendConnection[] = [];
  const emitMergedConnections = () => {
    const friendsList: FriendConnection[] = [];
    const incomingList: FriendConnection[] = [];
    const outgoingList: FriendConnection[] = [];
    const seen = new Set<string>();
    for (const item of [...outgoingDocs, ...incomingDocs]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      if (item.status === 'accepted') {
        friendsList.push({ ...item, direction: 'accepted' });
      } else if (item.direction === 'incoming') {
        incomingList.push(item);
      } else {
        outgoingList.push(item);
      }
    }
    callbacks.onFriendConnections({
      friends: friendsList,
      incomingRequests: incomingList,
      outgoingRequests: outgoingList,
    });
  };

  unsubs.push(
    onSnapshot(
      query(collection(db, 'friendConnections'), where('requesterUid', '==', uid)),
      (snap) => {
        outgoingDocs = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            if (d.status !== 'pending' && d.status !== 'accepted') return null;
            return {
              id: docSnap.id,
              peerUid: clampStr(d.recipientUid, 128),
              displayName: clampStr(d.recipientName, 60, 'Thành viên'),
              role: (d.recipientRole as UserRole) || null,
              phoneNumber: '',
              maskedPhone: 'Kết nối bằng mã mời',
              relationLabel: clampStr(d.relationLabel, 40, 'Người thân'),
              introGreeting: clampStr(d.introGreeting, 240) || undefined,
              connectionChannel: (d.connectionChannel as FriendConnectionChannel) || 'invite_code',
              status: d.status as 'pending' | 'accepted',
              direction: d.status === 'accepted' ? ('accepted' as const) : ('outgoing' as const),
              createdAtLabel: clampStr(d.createdAtLabel, 40, 'Hôm nay'),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        emitMergedConnections();
      },
      wrapSnapshotError(OperationType.LIST, 'friendConnections')
    )
  );

  unsubs.push(
    onSnapshot(
      query(collection(db, 'friendConnections'), where('recipientUid', '==', uid)),
      (snap) => {
        incomingDocs = snap.docs
          .map((docSnap) => {
            const d = docSnap.data();
            if (d.status !== 'pending' && d.status !== 'accepted') return null;
            return {
              id: docSnap.id,
              peerUid: clampStr(d.requesterUid, 128),
              displayName: clampStr(d.requesterName, 60, 'Thành viên'),
              role: (d.requesterRole as UserRole) || null,
              phoneNumber: '',
              maskedPhone: 'Kết nối bằng mã mời',
              relationLabel: clampStr(d.relationLabel, 40, 'Người thân'),
              introGreeting: clampStr(d.introGreeting, 240) || undefined,
              connectionChannel: (d.connectionChannel as FriendConnectionChannel) || 'invite_code',
              status: d.status as 'pending' | 'accepted',
              direction: d.status === 'accepted' ? ('accepted' as const) : ('incoming' as const),
              createdAtLabel: clampStr(d.createdAtLabel, 40, 'Hôm nay'),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        emitMergedConnections();
      },
      wrapSnapshotError(OperationType.LIST, 'friendConnections')
    )
  );

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

// ---------------------------------------------------------------------------
// Atomic Onboarding & Starter Mode Seeding (Blank vs Starter Sample)
// ---------------------------------------------------------------------------
export async function bootstrapUserWorkspaceFs(
  user: User,
  role: UserRole,
  starterMode: StarterDataMode
): Promise<{ inviteCode: string }> {
  const uid = user.uid;
  const email = clampStr(user.email || '', 160);
  const displayName = clampStr(
    user.displayName?.trim() || (email.includes('@') ? email.split('@')[0] : 'Người dùng An Niên'),
    60,
    'Người dùng An Niên'
  );
  const photoUrl = clampStr(user.photoURL?.trim() || '', 450000);
  const inviteCode = generateSafeInviteCode('AN');
  const qrPairCode = generatePeerQrCode();

  const isSample = starterMode === 'starter_sample';
  const baseMedSlots = isSample ? INITIAL_MEDICATION_SLOTS : createEmptyMedicationSlotsFs();
  const baseSleep = isSample ? INITIAL_SLEEP_TRACKER : createEmptySleepTrackerFs();
  const basePeerPrivacy = sanitizePeerPrivacy({
    ...(isSample ? INITIAL_PEER_PRIVACY_PROFILE : {}),
    qrPairCode,
  });

  const batch = writeBatch(db);

  // 1. Private User Profile
  batch.set(doc(db, 'users', uid), {
    uid,
    email,
    displayName,
    photoUrl,
    accountRole: role,
    phoneNumber: '',
    inviteCode,
    connectionPrivacyMode: 'balanced_greeting',
    seniorSettings: sanitizeSeniorSettings(DEFAULT_SENIOR_DISPLAY_SETTINGS),
    peerPrivacy: basePeerPrivacy,
    sleepTracker: sanitizeSleepTracker(baseSleep),
    weeklyFreeHoursUsed: 0,
    weeklyCommunityHours: isSample ? 2 : 0,
    volunteerHours: isSample ? 18 : 0,
    preferredCompanionId: '',
    weeklySummary: null,
    starterMode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 2. PII-Free Public Profile
  batch.set(doc(db, 'publicProfiles', uid), {
    uid,
    displayName,
    photoUrl,
    role,
    inviteCode,
    peerArea: basePeerPrivacy.peerArea,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 3. Direct Invite Code Lookup
  batch.set(doc(db, 'inviteCodes', inviteCode), {
    code: inviteCode,
    ownerId: uid,
    displayName,
    photoUrl,
    role,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 4. Emergency Document
  batch.set(doc(db, 'emergencies', uid), {
    ownerId: uid,
    active: false,
    triggeredBy: '',
    discreet: false,
    triggeredAtLabel: '',
    locationText: 'TP. Hồ Chí Minh',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // 5. 4-Session Pillbox
  for (const slot of baseMedSlots) {
    batch.set(doc(db, 'users', uid, 'medications', slot.id), {
      id: slot.id,
      ownerId: uid,
      label: clampStr(slot.label, 40),
      time: clampStr(slot.time, 16),
      taken: Boolean(slot.taken),
      takenAt: clampStr(slot.takenAt || '', 32),
      pills: sanitizePills(slot.pills),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  // 6. Optional Starter Sample Data (Reminders, Locket, Peer, Shift, Payment, Report)
  if (isSample) {
    for (const rem of INITIAL_REMINDERS.slice(0, 4)) {
      const remId = sanitizeId(`starter-${rem.id}`, 'rem');
      batch.set(doc(db, 'users', uid, 'reminders', remId), {
        id: remId,
        ownerId: uid,
        time: clampStr(rem.time, 16, '08:00'),
        title: clampStr(rem.title, 120),
        category: rem.category,
        completed: Boolean(rem.completed),
        completedAt: clampStr(rem.completedAt || '', 32),
        note: clampStr(rem.note || '', 300),
        addedBy: clampStr(rem.addedBy || displayName, 60),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const post of INITIAL_LOCKET_POSTS.slice(0, 2)) {
      const postId = sanitizeId(`starter-${post.id}`, 'locket');
      batch.set(doc(db, 'users', uid, 'locketPosts', postId), {
        id: postId,
        ownerId: uid,
        imageUrl: clampStr(post.imageUrl, 450000),
        caption: clampStr(post.caption, 300),
        senderName: clampStr(post.senderName, 60),
        senderRelation: clampStr(post.senderRelation, 40),
        senderAvatar: clampStr(post.senderAvatar, 450000),
        createdAtLabel: clampStr(post.createdAt, 40, 'Hôm nay'),
        voiceAudioUrl: clampStr(post.voiceAudioUrl || '', 450000),
        voiceDurationSec: clampNum(post.voiceDurationSec, 0, 300, 0),
        replies: Array.isArray(post.replies) ? post.replies.slice(0, 30) : [],
        isFavorite: Boolean(post.isFavorite),
        favoritedAtMs: post.isFavorite ? Number(post.favoritedAtMs || Date.now()) : 0,
        favoritedAtLabel: post.isFavorite ? clampStr(post.favoritedAtLabel || 'Hôm nay', 40) : '',
        favoritedByRole: post.isFavorite ? (post.favoritedByRole || 'senior') : '',
        favoritedByName: post.isFavorite ? clampStr(post.favoritedByName || 'Ông Bà', 60) : '',
        liked: Boolean(post.isFavorite),
        likedBy: post.isFavorite
          ? {
              uid,
              displayName: clampStr(post.favoritedByName || 'Ông Bà', 60) || 'Ông Bà',
              role: post.favoritedByRole === 'family' ? ('family' as const) : ('senior' as const),
            }
          : null,
        likedAt: post.isFavorite ? serverTimestamp() : null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const firstPeer = INITIAL_PEER_FRIENDS[0];
    if (firstPeer) {
      const pfId = sanitizeId(`starter-${firstPeer.id}`, 'peer');
      batch.set(doc(db, 'users', uid, 'peerFriends', pfId), {
        id: pfId,
        ownerId: uid,
        peerId: sanitizeId(firstPeer.peerId, 'peer'),
        name: clampStr(firstPeer.name, 60),
        age: clampNum(firstPeer.age, 18, 120, 72),
        area: clampStr(firstPeer.area, 80),
        hobbies: clampStringList(firstPeer.hobbies, 10, 40),
        connectionSource: firstPeer.connectionSource,
        suggestedByName: clampStr(firstPeer.suggestedByName || '', 60),
        familyReviewStatus: firstPeer.familyReviewStatus,
        verificationStatus: firstPeer.verificationStatus,
        lastGreetingText: clampStr(firstPeer.lastGreetingText || '', 300),
        lastGreetingAt: clampStr(firstPeer.lastGreetingAt || '', 40),
        connectedAtLabel: clampStr(firstPeer.connectedAtLabel, 40, 'Hôm nay'),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const firstPeerMsg: PeerMessage | undefined = INITIAL_PEER_MESSAGES[0];
      if (firstPeerMsg) {
        const pmId = sanitizeId(`starter-${firstPeerMsg.id}`, 'pmsg');
        batch.set(doc(db, 'users', uid, 'peerMessages', pmId), {
          id: pmId,
          ownerId: uid,
          peerFriendId: pfId,
          senderType: firstPeerMsg.senderType,
          senderName: clampStr(firstPeerMsg.senderName, 60),
          textContent: clampStr(firstPeerMsg.textContent, 500),
          isVoice: Boolean(firstPeerMsg.isVoice),
          voiceDurationSec: clampNum(firstPeerMsg.voiceDurationSec, 0, 300, 0),
          audioUrl: clampStr(firstPeerMsg.audioUrl || '', 450000),
          createdAtLabel: clampStr(firstPeerMsg.createdAtLabel, 40, 'Hôm nay'),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    const sampleShift = INITIAL_SHIFTS[0];
    if (sampleShift) {
      const shiftId = sanitizeId(`shift-${uid.slice(0, 8)}-1`, 'shift');
      batch.set(doc(db, 'shifts', shiftId), buildShiftFirestorePayload(uid, { ...sampleShift, id: shiftId }));

      const samplePayment = INITIAL_PAYMENTS[0];
      if (samplePayment) {
        const payId = sanitizeId(`pay-${uid.slice(0, 8)}-1`, 'pay');
        batch.set(
          doc(db, 'payments', payId),
          buildPaymentFirestorePayload(uid, { ...samplePayment, id: payId, shiftId })
        );
      }

      const sampleReport = INITIAL_REPORTS[0];
      if (sampleReport) {
        const repId = sanitizeId(`rep-${uid.slice(0, 8)}-1`, 'rep');
        batch.set(
          doc(db, 'shiftReports', repId),
          buildShiftReportFirestorePayload(uid, { ...sampleReport, id: repId, shiftId })
        );
      }
    }
  }

  try {
    await batch.commit();
    return { inviteCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function resetOrSeedWorkspaceFs(
  user: User,
  starterMode: StarterDataMode
): Promise<void> {
  const uid = user.uid;
  const subcollections = [
    'reminders',
    'locketPosts',
    'chatMessages',
    'peerFriends',
    'peerMessages',
    'peerSuggestions',
    'safetyReports',
  ];

  try {
    // 1. Delete subcollection records
    for (const sub of subcollections) {
      const snap = await getDocs(
        query(collection(db, 'users', uid, sub), where('ownerId', '==', uid))
      );
      if (!snap.empty) {
        const delBatch = writeBatch(db);
        snap.docs.forEach((d) => delBatch.delete(d.ref));
        await delBatch.commit();
      }
    }

    // 2. Delete user-owned operational docs (disputes -> reports/payments -> shifts, payouts)
    for (const colName of ['ratingDisputes', 'shiftReports', 'payments', 'payouts', 'shifts']) {
      const snap = await getDocs(
        query(collection(db, colName), where('ownerId', '==', uid))
      );
      if (!snap.empty) {
        const delBatch = writeBatch(db);
        snap.docs.forEach((d) => delBatch.delete(d.ref));
        await delBatch.commit();
      }
    }

    // 3. Update profile, emergency, 4 pillbox slots, and optionally reseed sample items
    const isSample = starterMode === 'starter_sample';
    const nextSlots = isSample ? INITIAL_MEDICATION_SLOTS : createEmptyMedicationSlotsFs();
    const nextSleep = isSample ? INITIAL_SLEEP_TRACKER : createEmptySleepTrackerFs();

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      seniorSettings: sanitizeSeniorSettings(DEFAULT_SENIOR_DISPLAY_SETTINGS),
      peerPrivacy: sanitizePeerPrivacy({
        ...(isSample ? INITIAL_PEER_PRIVACY_PROFILE : {}),
        qrPairCode: generatePeerQrCode(),
      }),
      sleepTracker: sanitizeSleepTracker(nextSleep),
      weeklyFreeHoursUsed: 0,
      weeklyCommunityHours: isSample ? 2 : 0,
      volunteerHours: isSample ? 18 : 0,
      preferredCompanionId: '',
      weeklySummary: null,
      starterMode,
      updatedAt: serverTimestamp(),
    });

    batch.update(doc(db, 'emergencies', uid), {
      active: false,
      triggeredBy: '',
      discreet: false,
      triggeredAtLabel: '',
      locationText: 'TP. Hồ Chí Minh',
      updatedAt: serverTimestamp(),
    });

    for (const slot of nextSlots) {
      const slotRef = doc(db, 'users', uid, 'medications', slot.id);
      batch.update(slotRef, {
        label: clampStr(slot.label, 40),
        time: clampStr(slot.time, 16),
        taken: Boolean(slot.taken),
        takenAt: clampStr(slot.takenAt || '', 32),
        pills: sanitizePills(slot.pills),
        updatedAt: serverTimestamp(),
      });
    }

    if (isSample) {
      for (const rem of INITIAL_REMINDERS.slice(0, 4)) {
        const remId = sanitizeId(`seed-${rem.id}-${Date.now().toString(36)}`, 'rem');
        batch.set(doc(db, 'users', uid, 'reminders', remId), {
          id: remId,
          ownerId: uid,
          time: clampStr(rem.time, 16, '08:00'),
          title: clampStr(rem.title, 120),
          category: rem.category,
          completed: Boolean(rem.completed),
          completedAt: clampStr(rem.completedAt || '', 32),
          note: clampStr(rem.note || '', 300),
          addedBy: clampStr(rem.addedBy || 'Gia đình', 60),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const post of INITIAL_LOCKET_POSTS.slice(0, 2)) {
        const postId = sanitizeId(`seed-${post.id}-${Date.now().toString(36)}`, 'locket');
        batch.set(doc(db, 'users', uid, 'locketPosts', postId), {
          id: postId,
          ownerId: uid,
          imageUrl: clampStr(post.imageUrl, 450000),
          caption: clampStr(post.caption, 300),
          senderName: clampStr(post.senderName, 60),
          senderRelation: clampStr(post.senderRelation, 40),
          senderAvatar: clampStr(post.senderAvatar, 450000),
          createdAtLabel: clampStr(post.createdAt, 40, 'Hôm nay'),
          voiceAudioUrl: clampStr(post.voiceAudioUrl || '', 450000),
          voiceDurationSec: clampNum(post.voiceDurationSec, 0, 300, 0),
          replies: Array.isArray(post.replies) ? post.replies.slice(0, 30) : [],
          isFavorite: Boolean(post.isFavorite),
          favoritedAtMs: post.isFavorite ? Number(post.favoritedAtMs || Date.now()) : 0,
          favoritedAtLabel: post.isFavorite ? clampStr(post.favoritedAtLabel || 'Hôm nay', 40) : '',
          favoritedByRole: post.isFavorite ? (post.favoritedByRole || 'senior') : '',
          favoritedByName: post.isFavorite ? clampStr(post.favoritedByName || 'Ông Bà', 60) : '',
          liked: Boolean(post.isFavorite),
          likedBy: post.isFavorite
            ? {
                uid,
                displayName: clampStr(post.favoritedByName || 'Ông Bà', 60) || 'Ông Bà',
                role: post.favoritedByRole === 'family' ? ('family' as const) : ('senior' as const),
              }
            : null,
          likedAt: post.isFavorite ? serverTimestamp() : null,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const sampleShift = INITIAL_SHIFTS[0];
      if (sampleShift) {
        const shiftId = sanitizeId(`shift-${Date.now().toString(36)}`, 'shift');
        batch.set(
          doc(db, 'shifts', shiftId),
          buildShiftFirestorePayload(uid, { ...sampleShift, id: shiftId })
        );
        const samplePayment = INITIAL_PAYMENTS[0];
        if (samplePayment) {
          const payId = sanitizeId(`pay-${Date.now().toString(36)}`, 'pay');
          batch.set(
            doc(db, 'payments', payId),
            buildPaymentFirestorePayload(uid, { ...samplePayment, id: payId, shiftId })
          );
        }
        const sampleReport = INITIAL_REPORTS[0];
        if (sampleReport) {
          const repId = sanitizeId(`rep-${Date.now().toString(36)}`, 'rep');
          batch.set(
            doc(db, 'shiftReports', repId),
            buildShiftReportFirestorePayload(uid, { ...sampleReport, id: repId, shiftId })
          );
        }
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

// ---------------------------------------------------------------------------
// Profile, Role, Settings, Sleep, Pillbox Mutations
// ---------------------------------------------------------------------------
export async function updateUserDisplayProfileFs(
  uid: string,
  inviteCode: string,
  patch: { displayName: string; photoUrl: string }
): Promise<void> {
  const cleanName = clampStr(patch.displayName.trim(), 60, 'Người dùng An Niên');
  const cleanPhoto = clampStr(patch.photoUrl.trim(), 450000);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    displayName: cleanName,
    photoUrl: cleanPhoto,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicProfiles', uid), {
    displayName: cleanName,
    photoUrl: cleanPhoto,
    updatedAt: serverTimestamp(),
  });
  if (inviteCode && INVITE_CODE_PATTERN.test(inviteCode)) {
    batch.update(doc(db, 'inviteCodes', inviteCode), {
      displayName: cleanName,
      photoUrl: cleanPhoto,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateAccountRoleFs(
  uid: string,
  role: UserRole,
  inviteCode: string
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    accountRole: role,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicProfiles', uid), {
    role,
    updatedAt: serverTimestamp(),
  });
  if (inviteCode && INVITE_CODE_PATTERN.test(inviteCode)) {
    batch.update(doc(db, 'inviteCodes', inviteCode), {
      role,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateSeniorSettingsFs(
  uid: string,
  settings: SeniorDisplaySettings
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      seniorSettings: sanitizeSeniorSettings(settings),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateSleepTrackerFs(
  uid: string,
  tracker: SleepTrackerState
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      sleepTracker: sanitizeSleepTracker(tracker),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateWeeklySummaryFs(
  uid: string,
  summary: WeeklySummaryData
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      weeklySummary: summary,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updatePhoneNumberFs(uid: string, phoneNumber: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      phoneNumber: clampStr(phoneNumber, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updateConnectionPrivacyModeFs(
  uid: string,
  mode: ConnectionPrivacyMode
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      connectionPrivacyMode: mode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function rotateInviteCodeFs(
  uid: string,
  oldCode: string,
  profile: { displayName: string; photoUrl: string; role: UserRole }
): Promise<string> {
  const newCode = generateSafeInviteCode('AN');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicProfiles', uid), {
    inviteCode: newCode,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'inviteCodes', newCode), {
    code: newCode,
    ownerId: uid,
    displayName: clampStr(profile.displayName, 60, 'Người dùng An Niên'),
    photoUrl: clampStr(profile.photoUrl, 450000),
    role: profile.role,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (oldCode && INVITE_CODE_PATTERN.test(oldCode) && oldCode !== newCode) {
    batch.delete(doc(db, 'inviteCodes', oldCode));
  }
  try {
    await batch.commit();
    return newCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `inviteCodes/${newCode}`);
  }
}

export async function updateMedicationSlotFs(
  uid: string,
  slotId: MedicationSessionId,
  patch: Partial<Pick<MedicationSlot, 'taken' | 'takenAt' | 'pills' | 'time'>>
): Promise<void> {
  const path = `users/${uid}/medications/${slotId}`;
  const updatePayload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.taken !== undefined) {
    updatePayload.taken = Boolean(patch.taken);
    updatePayload.takenAt = clampStr(patch.takenAt || '', 32);
  }
  if (patch.pills !== undefined) {
    updatePayload.pills = sanitizePills(patch.pills);
  }
  if (patch.time !== undefined) {
    updatePayload.time = clampStr(patch.time, 16, '07:30');
  }
  try {
    await updateDoc(doc(db, 'users', uid, 'medications', slotId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Reminders, Locket & Chat Mutations
// ---------------------------------------------------------------------------
export async function createReminderFs(uid: string, rem: Reminder): Promise<void> {
  const id = sanitizeId(rem.id, 'rem');
  const path = `users/${uid}/reminders/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reminders', id), {
      id,
      ownerId: uid,
      time: clampStr(rem.time, 16, '08:00'),
      title: clampStr(rem.title, 120),
      category: rem.category,
      completed: Boolean(rem.completed),
      completedAt: clampStr(rem.completedAt || '', 32),
      note: clampStr(rem.note || '', 300),
      addedBy: clampStr(rem.addedBy, 60, 'Gia đình'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function completeReminderFs(
  uid: string,
  reminderId: string,
  completedAt: string
): Promise<void> {
  const id = sanitizeId(reminderId, 'rem');
  const path = `users/${uid}/reminders/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', id), {
      completed: true,
      completedAt: clampStr(completedAt, 32),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createLocketPostFs(uid: string, post: LocketPost): Promise<void> {
  const id = sanitizeId(post.id, 'locket');
  const path = `users/${uid}/locketPosts/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'locketPosts', id), {
      id,
      ownerId: uid,
      imageUrl: clampStr(post.imageUrl, 450000),
      caption: clampStr(post.caption, 300),
      senderName: clampStr(post.senderName, 60, 'Gia đình'),
      senderRelation: clampStr(post.senderRelation, 40),
      senderAvatar: clampStr(post.senderAvatar, 450000),
      createdAtLabel: clampStr(post.createdAt, 40, 'Vừa xong'),
      voiceAudioUrl: clampStr(post.voiceAudioUrl || '', 450000),
      voiceDurationSec: clampNum(post.voiceDurationSec, 0, 300, 0),
      replies: Array.isArray(post.replies) ? post.replies.slice(0, 30) : [],
      liked: Boolean(post.liked ?? post.isFavorite),
      likedBy:
        post.liked ?? post.isFavorite
          ? {
              uid,
              displayName: clampStr(post.favoritedByName || post.senderName, 60, 'Gia đình') || 'Gia đình',
              role: post.favoritedByRole === 'senior' ? ('senior' as const) : ('family' as const),
            }
          : null,
      likedAt: post.liked ?? post.isFavorite ? serverTimestamp() : null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateLocketRepliesFs(
  uid: string,
  postId: string,
  replies: LocketVoiceReply[]
): Promise<void> {
  const id = sanitizeId(postId, 'locket');
  const path = `users/${uid}/locketPosts/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'locketPosts', id), {
      replies: replies.slice(0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleLegacyLocketFavoriteFs(
  uid: string,
  postId: string,
  params: {
    isFavorite: boolean;
    actorRole: 'senior' | 'family';
    actorName: string;
    favoritedAtMs: number;
    favoritedAtLabel: string;
  }
): Promise<void> {
  const id = sanitizeId(postId, 'locket');
  const path = `users/${uid}/locketPosts/${id}`;
  const nextLiked = Boolean(params.isFavorite);
  const cleanActorName = nextLiked
    ? clampStr(params.actorName, 60, params.actorRole === 'senior' ? 'Ông Bà' : 'Gia đình') ||
      (params.actorRole === 'senior' ? 'Ông Bà' : 'Gia đình')
    : '';
  try {
    await updateDoc(doc(db, 'users', uid, 'locketPosts', id), {
      isFavorite: nextLiked,
      favoritedAtMs: nextLiked ? Math.max(0, Math.round(params.favoritedAtMs)) : 0,
      favoritedAtLabel: nextLiked ? clampStr(params.favoritedAtLabel, 40) : '',
      favoritedByRole: nextLiked ? params.actorRole : '',
      favoritedByName: cleanActorName,
      liked: nextLiked,
      likedBy: nextLiked
        ? {
            uid,
            displayName: cleanActorName,
            role: params.actorRole,
          }
        : null,
      likedAt: nextLiked ? serverTimestamp() : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveChatMessageFs(uid: string, msg: ChatMessage): Promise<void> {
  const id = sanitizeId(msg.id, 'chat');
  const path = `users/${uid}/chatMessages/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'chatMessages', id), {
      id,
      ownerId: uid,
      sender: msg.sender,
      content: clampStr(msg.content, 4000, '...'),
      groundingLinks: Array.isArray(msg.groundingLinks) ? msg.groundingLinks.slice(0, 10) : [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function clearChatMessagesFs(uid: string): Promise<void> {
  const path = `users/${uid}/chatMessages`;
  try {
    const snap = await getDocs(query(collection(db, 'users', uid, 'chatMessages'), where('ownerId', '==', uid)));
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Shifts, Payments, Reports, Disputes & Payouts
// ---------------------------------------------------------------------------
function buildShiftFirestorePayload(uid: string, shift: CompanionShift) {
  return {
    id: sanitizeId(shift.id, 'shift'),
    ownerId: uid,
    elderName: clampStr(shift.elderName, 80, 'Ông Bà'),
    elderAge: clampNum(shift.elderAge, 18, 120, 74),
    district: clampStr(shift.district, 80),
    address: clampStr(shift.address, 200),
    dateLabel: clampStr(shift.dateLabel, 40, 'Hôm nay'),
    timeRange: clampStr(shift.timeRange, 40, '08:00 - 10:00'),
    compensation: clampNum(shift.compensation, 0, 100000000, 0),
    activities: clampStringList(shift.activities, 12, 80),
    notes: clampStr(shift.notes, 400),
    companionId: clampStr(shift.companionId, 64, 'ctv-minh-anh'),
    status: shift.status,
    shiftType: shift.shiftType === 'community' ? 'community' : 'paid',
    isFreeWeeklyQuota: Boolean(shift.isFreeWeeklyQuota),
    checkedInAt: clampStr(shift.checkedInAt || '', 40),
    checkedOutAt: clampStr(shift.checkedOutAt || '', 40),
    ...(typeof shift.checkinLat === 'number' ? { checkinLat: shift.checkinLat } : {}),
    ...(typeof shift.checkinLng === 'number' ? { checkinLng: shift.checkinLng } : {}),
    ...(typeof shift.checkinAccuracyM === 'number'
      ? { checkinAccuracyM: shift.checkinAccuracyM }
      : {}),
    ...(typeof shift.checkinDistanceM === 'number'
      ? { checkinDistanceM: shift.checkinDistanceM }
      : {}),
    durationHours: clampNum(shift.durationHours, 1, 12, 2),
    packageName: clampStr(shift.packageName || '', 120),
    insuranceFee: clampNum(shift.insuranceFee, 0, 1000000, 2000),
    familyTotalPaid: clampNum(shift.familyTotalPaid, 0, 100000000, 0),
    platformCommission: clampNum(shift.platformCommission, 0, 100000000, 0),
    familyPolicyAccepted: Boolean(shift.familyPolicyAccepted),
    volunteerPolicyAccepted: Boolean(shift.volunteerPolicyAccepted),
    paymentStatus: shift.paymentStatus === 'verified' ? 'verified' : 'pending_verification',
    paymentCode: clampStr(shift.paymentCode || '', 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildPaymentFirestorePayload(uid: string, payment: PaymentTransaction) {
  return {
    id: sanitizeId(payment.id, 'pay'),
    ownerId: uid,
    shiftId: sanitizeId(payment.shiftId || '', 'shift'),
    paymentCode: clampStr(payment.paymentCode, 40, 'ANQR'),
    elderName: clampStr(payment.elderName, 80),
    companionId: clampStr(payment.companionId, 64),
    companionName: clampStr(payment.companionName, 80),
    packageName: clampStr(payment.packageName, 120, 'Gói đồng hành'),
    paymentMode: payment.paymentMode,
    sessionsCount: clampNum(payment.sessionsCount, 1, 30, 1),
    durationHours: clampNum(payment.durationHours, 1, 12, 2),
    serviceAmount: clampNum(payment.serviceAmount, 0, 100000000, 0),
    insuranceAmount: clampNum(payment.insuranceAmount, 0, 10000000, 0),
    platformCommission: clampNum(payment.platformCommission, 0, 100000000, 0),
    companionPayout: clampNum(payment.companionPayout, 0, 100000000, 0),
    totalAmount: clampNum(payment.totalAmount, 0, 100000000, 0),
    method: payment.method,
    platformSponsoredInsurance: Boolean(payment.platformSponsoredInsurance),
    status: payment.status,
    createdAtLabel: clampStr(payment.createdAt, 40, 'Vừa xong'),
    verifiedAtLabel: clampStr(payment.verifiedAt || '', 40),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function buildShiftReportFirestorePayload(uid: string, report: ShiftReport) {
  return {
    id: sanitizeId(report.id, 'rep'),
    ownerId: uid,
    shiftId: sanitizeId(report.shiftId, 'shift'),
    companionId: clampStr(report.companionId || '', 64),
    companionName: clampStr(report.companionName, 80, 'Bạn đồng hành'),
    companionAvatar: clampStr(report.companionAvatar, 450000),
    elderName: clampStr(report.elderName, 80, 'Ông Bà'),
    mood: report.mood,
    completedActivities: clampStringList(report.completedActivities, 12, 80),
    note: clampStr(report.note, 1000),
    submittedAt: clampStr(report.submittedAt, 40, 'Hôm nay'),
    durationHours: clampNum(report.durationHours, 1, 12, 2),
    familyRating: clampNum(report.familyRating, 0, 5, 0),
    originalFamilyRating: clampNum(report.originalFamilyRating ?? report.familyRating, 0, 5, 0),
    familyThankYou: clampStr(report.familyThankYou || '', 500),
    familyRatingReason: clampStr(report.familyRatingReason || '', 300),
    ratingShieldStatus: report.ratingShieldStatus || 'normal',
    preferredRebook: Boolean(report.preferredRebook),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function bookShiftAndPaymentFs(
  uid: string,
  shift: CompanionShift,
  payment: PaymentTransaction,
  nextWeeklyFreeHoursUsed?: number
): Promise<void> {
  const shiftId = sanitizeId(shift.id, 'shift');
  const payId = sanitizeId(payment.id, 'pay');
  const batch = writeBatch(db);
  batch.set(doc(db, 'shifts', shiftId), buildShiftFirestorePayload(uid, { ...shift, id: shiftId }));
  batch.set(
    doc(db, 'payments', payId),
    buildPaymentFirestorePayload(uid, { ...payment, id: payId, shiftId })
  );
  if (typeof nextWeeklyFreeHoursUsed === 'number') {
    batch.update(doc(db, 'users', uid), {
      weeklyFreeHoursUsed: clampNum(nextWeeklyFreeHoursUsed, 0, 100, 0),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shifts/${shiftId}`);
  }
}

export async function verifyPaymentAndShiftFs(
  paymentId: string,
  shiftId: string | undefined,
  verifiedAtLabel: string
): Promise<void> {
  const pId = sanitizeId(paymentId, 'pay');
  const batch = writeBatch(db);
  batch.update(doc(db, 'payments', pId), {
    status: 'verified',
    verifiedAtLabel: clampStr(verifiedAtLabel, 40),
    updatedAt: serverTimestamp(),
  });
  if (shiftId) {
    const sId = sanitizeId(shiftId, 'shift');
    batch.update(doc(db, 'shifts', sId), {
      paymentStatus: 'verified',
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payments/${pId}`);
  }
}

export async function acceptShiftFs(shiftId: string): Promise<void> {
  const id = sanitizeId(shiftId, 'shift');
  try {
    await updateDoc(doc(db, 'shifts', id), {
      status: 'upcoming',
      volunteerPolicyAccepted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shifts/${id}`);
  }
}

export async function checkInShiftFs(
  shiftId: string,
  checkedInAt: string,
  gps?: { lat: number; lng: number; accuracyM?: number; distanceM?: number }
): Promise<void> {
  const id = sanitizeId(shiftId, 'shift');
  try {
    await updateDoc(doc(db, 'shifts', id), {
      status: 'checked_in',
      checkedInAt: clampStr(checkedInAt, 40),
      volunteerPolicyAccepted: true,
      ...(gps
        ? {
            checkinLat: gps.lat,
            checkinLng: gps.lng,
            ...(typeof gps.accuracyM === 'number' ? { checkinAccuracyM: gps.accuracyM } : {}),
            ...(typeof gps.distanceM === 'number' ? { checkinDistanceM: gps.distanceM } : {}),
          }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shifts/${id}`);
  }
}

export async function checkOutShiftFs(shiftId: string, checkedOutAt: string): Promise<void> {
  const id = sanitizeId(shiftId, 'shift');
  try {
    await updateDoc(doc(db, 'shifts', id), {
      checkedOutAt: clampStr(checkedOutAt, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shifts/${id}`);
  }
}

export async function submitShiftReportFs(params: {
  uid: string;
  report: ShiftReport;
  checkedOutAt: string;
  settledCompensation: number;
  settledPlatformCommission?: number;
  newTotalHours: number;
  nextWeeklyCommunityHours: number;
}): Promise<void> {
  const shiftId = sanitizeId(params.report.shiftId, 'shift');
  const repId = sanitizeId(params.report.id, 'rep');
  const batch = writeBatch(db);

  batch.set(
    doc(db, 'shiftReports', repId),
    buildShiftReportFirestorePayload(params.uid, { ...params.report, id: repId, shiftId })
  );

  batch.update(doc(db, 'shifts', shiftId), {
    status: 'completed',
    checkedOutAt: clampStr(params.checkedOutAt, 40),
    compensation: clampNum(params.settledCompensation, 0, 100000000, 0),
    ...(typeof params.settledPlatformCommission === 'number'
      ? { platformCommission: clampNum(params.settledPlatformCommission, 0, 100000000, 0) }
      : {}),
    updatedAt: serverTimestamp(),
  });

  batch.update(doc(db, 'users', params.uid), {
    volunteerHours: clampNum(params.newTotalHours, 0, 50000, 0),
    weeklyCommunityHours: clampNum(params.nextWeeklyCommunityHours, 0, 100, 0),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shiftReports/${repId}`);
  }
}

export async function reviewShiftReportFs(params: {
  uid: string;
  reportId: string;
  rating: number;
  thankYou: string;
  ratingReason?: string;
  preferredRebook: boolean;
  preferredCompanionId?: string;
}): Promise<void> {
  const id = sanitizeId(params.reportId, 'rep');
  const batch = writeBatch(db);
  batch.update(doc(db, 'shiftReports', id), {
    familyRating: clampNum(params.rating, 1, 5, 5),
    originalFamilyRating: clampNum(params.rating, 1, 5, 5),
    familyThankYou: clampStr(params.thankYou, 500),
    familyRatingReason: clampStr(params.ratingReason || '', 300),
    ratingShieldStatus: 'normal',
    preferredRebook: Boolean(params.preferredRebook),
    updatedAt: serverTimestamp(),
  });
  if (params.preferredRebook && params.preferredCompanionId) {
    batch.update(doc(db, 'users', params.uid), {
      preferredCompanionId: clampStr(params.preferredCompanionId, 64),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shiftReports/${id}`);
  }
}

export async function createRatingDisputeFs(
  uid: string,
  dispute: RatingDispute
): Promise<void> {
  const id = sanitizeId(dispute.id, 'dispute');
  const repId = sanitizeId(dispute.reportId, 'rep');
  const batch = writeBatch(db);
  batch.set(doc(db, 'ratingDisputes', id), {
    id,
    ownerId: uid,
    reportId: repId,
    shiftId: clampStr(dispute.shiftId, 128),
    companionId: clampStr(dispute.companionId, 64),
    companionName: clampStr(dispute.companionName, 80, 'Bạn đồng hành'),
    elderName: clampStr(dispute.elderName, 80),
    originalRating: clampNum(dispute.originalRating, 1, 5, 3),
    familyReason: clampStr(dispute.familyReason, 300),
    familyComment: clampStr(dispute.familyComment || '', 500),
    ctvExplanation: clampStr(dispute.ctvExplanation, 800, 'Cần rà soát thêm'),
    evidence: dispute.evidence,
    status: 'submitted',
    familyRecheckStatus: 'not_requested',
    familyRecheckNote: '',
    familyProposedRating: 0,
    ctvRecheckStatus: 'not_requested',
    ctvRecheckNote: '',
    adminNote: '',
    finalRating: 0,
    createdAtLabel: clampStr(dispute.createdAtLabel, 40, 'Vừa xong'),
    resolvedAtLabel: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'shiftReports', repId), {
    ratingShieldStatus: 'under_review',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `ratingDisputes/${id}`);
  }
}

export async function triggerDisputeRecheckFs(
  disputeId: string,
  adminNote: string
): Promise<void> {
  const id = sanitizeId(disputeId, 'dispute');
  try {
    await updateDoc(doc(db, 'ratingDisputes', id), {
      status: 'rechecking',
      familyRecheckStatus: 'pending',
      ctvRecheckStatus: 'pending',
      adminNote: clampStr(adminNote, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ratingDisputes/${id}`);
  }
}

export async function submitFamilyRecheckFs(params: {
  disputeId: string;
  decision: 'adjusted_mistake' | 'confirmed_original';
  proposedRating?: number;
  note?: string;
}): Promise<void> {
  const id = sanitizeId(params.disputeId, 'dispute');
  try {
    await updateDoc(doc(db, 'ratingDisputes', id), {
      familyRecheckStatus: params.decision,
      familyProposedRating: clampNum(params.proposedRating, 0, 5, 0),
      familyRecheckNote: clampStr(params.note || '', 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ratingDisputes/${id}`);
  }
}

export async function submitCtvRecheckFs(disputeId: string, note: string): Promise<void> {
  const id = sanitizeId(disputeId, 'dispute');
  try {
    await updateDoc(doc(db, 'ratingDisputes', id), {
      ctvRecheckStatus: 'confirmed',
      ctvRecheckNote: clampStr(note, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ratingDisputes/${id}`);
  }
}

export async function resolveRatingDisputeFs(params: {
  disputeId: string;
  reportId: string;
  decision: 'restored' | 'adjusted' | 'upheld';
  finalRating: number;
  adminNote: string;
  resolvedAtLabel: string;
}): Promise<void> {
  const dId = sanitizeId(params.disputeId, 'dispute');
  const rId = sanitizeId(params.reportId, 'rep');
  const batch = writeBatch(db);
  batch.update(doc(db, 'ratingDisputes', dId), {
    status: params.decision,
    finalRating: clampNum(params.finalRating, 1, 5, 5),
    adminNote: clampStr(params.adminNote, 500),
    resolvedAtLabel: clampStr(params.resolvedAtLabel, 40),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'shiftReports', rId), {
    familyRating: clampNum(params.finalRating, 1, 5, 5),
    ratingShieldStatus: params.decision,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `ratingDisputes/${dId}`);
  }
}

export async function createPayoutRequestFs(
  uid: string,
  payout: PayoutRequest
): Promise<void> {
  const id = sanitizeId(payout.id, 'payout');
  try {
    await setDoc(doc(db, 'payouts', id), {
      id,
      ownerId: uid,
      companionId: clampStr(payout.companionId, 64),
      companionName: clampStr(payout.companionName, 80, 'CTV An Niên'),
      referenceCode: clampStr(payout.referenceCode || `ANP-${Date.now().toString().slice(-6)}`, 40),
      bankName: clampStr(payout.bankName, 80),
      accountNumber: clampStr(payout.accountNumber, 40),
      accountHolder: clampStr(payout.accountHolder, 80),
      amount: clampNum(payout.amount, 50000, 50000000, 50000),
      status: 'pending',
      note: '',
      createdAtLabel: clampStr(payout.createdAt, 40, 'Vừa xong'),
      processedAtLabel: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payouts/${id}`);
  }
}

export async function processPayoutRequestFs(params: {
  payoutId: string;
  decision: 'paid' | 'rejected';
  referenceCode?: string;
  note?: string;
  processedAtLabel: string;
}): Promise<void> {
  const id = sanitizeId(params.payoutId, 'payout');
  try {
    await updateDoc(doc(db, 'payouts', id), {
      status: params.decision,
      ...(params.referenceCode ? { referenceCode: clampStr(params.referenceCode, 40) } : {}),
      note: clampStr(params.note || '', 300),
      processedAtLabel: clampStr(params.processedAtLabel, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payouts/${id}`);
  }
}

// ---------------------------------------------------------------------------
// Emergency SOS
// ---------------------------------------------------------------------------
export async function updateEmergencyFs(
  uid: string,
  state: {
    active: boolean;
    triggeredBy?: 'senior' | 'volunteer';
    discreet?: boolean;
    triggeredAtLabel?: string;
    locationText?: string;
  }
): Promise<void> {
  const path = `emergencies/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'emergencies', uid));
    if (!snap.exists()) {
      await setDoc(doc(db, 'emergencies', uid), {
        ownerId: uid,
        active: Boolean(state.active),
        triggeredBy: state.active ? (state.triggeredBy ?? 'senior') : '',
        discreet: Boolean(state.discreet),
        triggeredAtLabel: clampStr(state.triggeredAtLabel || '', 40),
        locationText: clampStr(state.locationText || 'TP. Hồ Chí Minh', 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'emergencies', uid), {
        active: Boolean(state.active),
        triggeredBy: state.active ? (state.triggeredBy ?? 'senior') : '',
        discreet: Boolean(state.discreet),
        triggeredAtLabel: clampStr(state.triggeredAtLabel || '', 40),
        locationText: clampStr(state.locationText || 'TP. Hồ Chí Minh', 200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ---------------------------------------------------------------------------
// Family & Friend Invite Code Connections (PII-Safe)
// ---------------------------------------------------------------------------
export async function lookupInviteCodeFs(
  myUid: string,
  rawCode: string,
  existingStatusFn: (peerUid: string) => { status: PhoneLookupUser['connectionStatus']; connectionId?: string }
): Promise<{
  ok: boolean;
  status?: 'found' | 'not_found' | 'self';
  user?: PhoneLookupUser;
  error?: string;
}> {
  const normalized = rawCode.trim().toUpperCase();
  if (!INVITE_CODE_PATTERN.test(normalized)) {
    return { ok: false, error: 'Mã mời chưa đúng định dạng (ví dụ: AN-8K4P2M).' };
  }
  const path = `inviteCodes/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'inviteCodes', normalized));
    if (!snap.exists()) {
      return { ok: true, status: 'not_found' };
    }
    const d = snap.data();
    const peerUid = clampStr(d.ownerId, 128);
    if (peerUid === myUid) {
      return { ok: true, status: 'self' };
    }
    const rel = existingStatusFn(peerUid);
    return {
      ok: true,
      status: 'found',
      user: {
        uid: peerUid,
        displayName: clampStr(d.displayName, 60, 'Thành viên An Niên'),
        role: (d.role as UserRole) || null,
        maskedPhone: maskPhoneNumber(''),
        normalizedPhone: '',
        inviteCode: normalized,
        connectionStatus: rel.status,
        connectionId: rel.connectionId,
      },
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function sendFriendRequestFs(params: {
  requesterUid: string;
  requesterName: string;
  requesterAvatar: string;
  requesterRole: UserRole;
  targetUser: PhoneLookupUser;
  relationLabel: string;
  introGreeting?: string;
  connectionChannel?: FriendConnectionChannel;
  createdAtLabel: string;
}): Promise<string> {
  const id = sanitizeId(
    `conn-${params.requesterUid.slice(0, 8)}-${params.targetUser.uid.slice(0, 8)}-${Date.now().toString(36)}`,
    'conn'
  );
  const path = `friendConnections/${id}`;
  try {
    await setDoc(doc(db, 'friendConnections', id), {
      id,
      requesterUid: params.requesterUid,
      recipientUid: sanitizeId(params.targetUser.uid, 'user'),
      requesterName: clampStr(params.requesterName, 60, 'Thành viên'),
      requesterAvatar: clampStr(params.requesterAvatar, 450000),
      requesterRole: params.requesterRole,
      recipientName: clampStr(params.targetUser.displayName, 60, 'Thành viên'),
      recipientAvatar: '',
      recipientRole: params.targetUser.role || 'family',
      relationLabel: clampStr(params.relationLabel, 40, 'Người thân'),
      introGreeting: clampStr(params.introGreeting || '', 240),
      connectionChannel: params.connectionChannel || 'invite_code',
      status: 'pending',
      createdAtLabel: clampStr(params.createdAtLabel, 40, 'Hôm nay'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondFriendConnectionFs(
  connectionId: string,
  action: 'accept' | 'decline' | 'cancel' | 'remove'
): Promise<void> {
  const id = sanitizeId(connectionId, 'conn');
  const path = `friendConnections/${id}`;
  try {
    if (action === 'remove') {
      await deleteDoc(doc(db, 'friendConnections', id));
      return;
    }
    const nextStatus =
      action === 'accept' ? 'accepted' : action === 'decline' ? 'declined' : 'cancelled';
    await updateDoc(doc(db, 'friendConnections', id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------------------------------------------------------------------------
// Safe Same-Age Peer Connections (Firestore-backed)
// ---------------------------------------------------------------------------
export async function updatePeerPrivacyFs(
  uid: string,
  nextPrivacy: PeerPrivacyProfile
): Promise<void> {
  const clean = sanitizePeerPrivacy(nextPrivacy);
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid), {
    peerPrivacy: clean,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'publicProfiles', uid), {
    peerArea: clean.peerArea,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function pairPeerByQrFs(
  uid: string,
  qrCode: string,
  connectedAtLabel: string
): Promise<{ ok: boolean; friendName?: string; error?: string }> {
  const normalized = qrCode.trim().toUpperCase();
  const match = VERIFIED_PEER_QR_DIRECTORY.find(
    (p) => p.qrCode.toUpperCase() === normalized || p.peerId.toUpperCase() === normalized
  );
  if (!match) {
    return { ok: false, error: 'Không tìm thấy mã QR bạn đồng niên đã xác minh.' };
  }
  const docId = sanitizeId(`pf-${match.peerId}`, 'pf');
  const path = `users/${uid}/peerFriends/${docId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'peerFriends', docId), {
      id: docId,
      ownerId: uid,
      peerId: sanitizeId(match.peerId, 'peer'),
      name: clampStr(match.name, 60),
      age: clampNum(match.age, 18, 120, 72),
      area: clampStr(match.area, 80),
      hobbies: clampStringList(match.hobbies, 10, 40),
      connectionSource: 'qr_in_person',
      suggestedByName: '',
      familyReviewStatus: 'unreviewed',
      verificationStatus: match.verificationStatus,
      lastGreetingText: '',
      lastGreetingAt: '',
      connectedAtLabel: clampStr(connectedAtLabel, 40, 'Hôm nay'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { ok: true, friendName: match.name };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendPeerGreetingFs(params: {
  uid: string;
  peerFriendId: string;
  senderName: string;
  textContent: string;
  isVoice: boolean;
  voiceDurationSec: number;
  audioUrl?: string;
  createdAtLabel: string;
}): Promise<void> {
  const msgId = sanitizeId(`pmsg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, 'pmsg');
  const pfId = sanitizeId(params.peerFriendId, 'pf');
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', params.uid, 'peerMessages', msgId), {
    id: msgId,
    ownerId: params.uid,
    peerFriendId: pfId,
    senderType: 'senior',
    senderName: clampStr(params.senderName, 60, 'Ông Bà'),
    textContent: clampStr(params.textContent, 500),
    isVoice: Boolean(params.isVoice),
    voiceDurationSec: clampNum(params.voiceDurationSec, 0, 300, 0),
    audioUrl: clampStr(params.audioUrl || '', 450000),
    createdAtLabel: clampStr(params.createdAtLabel, 40, 'Vừa xong'),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', params.uid, 'peerFriends', pfId), {
    lastGreetingText: clampStr(params.textContent, 300),
    lastGreetingAt: clampStr(params.createdAtLabel, 40, 'Vừa xong'),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}/peerMessages/${msgId}`);
  }
}

export async function createPeerSuggestionFs(
  uid: string,
  suggestion: PeerSuggestion
): Promise<void> {
  const id = sanitizeId(suggestion.id, 'psug');
  const path = `users/${uid}/peerSuggestions/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'peerSuggestions', id), {
      id,
      ownerId: uid,
      peerId: sanitizeId(suggestion.peerId, 'peer'),
      name: clampStr(suggestion.name, 60),
      age: clampNum(suggestion.age, 18, 120, 72),
      area: clampStr(suggestion.area, 80),
      hobbies: clampStringList(suggestion.hobbies, 10, 40),
      suggestedByName: clampStr(suggestion.suggestedByName, 60, 'Gia đình'),
      note: clampStr(suggestion.note, 300),
      status: 'pending',
      createdAtLabel: clampStr(suggestion.createdAtLabel, 40, 'Hôm nay'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function respondPeerSuggestionFs(
  uid: string,
  suggestion: PeerSuggestion,
  action: 'accept' | 'dismiss',
  connectedAtLabel: string
): Promise<void> {
  const sugId = sanitizeId(suggestion.id, 'psug');
  const batch = writeBatch(db);
  batch.update(doc(db, 'users', uid, 'peerSuggestions', sugId), {
    status: action === 'accept' ? 'accepted' : 'dismissed',
    updatedAt: serverTimestamp(),
  });
  if (action === 'accept') {
    const pfId = sanitizeId(`pf-${suggestion.peerId}`, 'pf');
    batch.set(doc(db, 'users', uid, 'peerFriends', pfId), {
      id: pfId,
      ownerId: uid,
      peerId: sanitizeId(suggestion.peerId, 'peer'),
      name: clampStr(suggestion.name, 60),
      age: clampNum(suggestion.age, 18, 120, 72),
      area: clampStr(suggestion.area, 80),
      hobbies: clampStringList(suggestion.hobbies, 10, 40),
      connectionSource: 'family_suggested',
      suggestedByName: clampStr(suggestion.suggestedByName, 60, 'Gia đình'),
      familyReviewStatus: 'family_verified',
      verificationStatus: 'verified',
      lastGreetingText: '',
      lastGreetingAt: '',
      connectedAtLabel: clampStr(connectedAtLabel, 40, 'Hôm nay'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/peerSuggestions/${sugId}`);
  }
}

export async function reviewPeerFriendFs(
  uid: string,
  peerFriendId: string,
  decision: 'family_verified' | 'blocked'
): Promise<void> {
  const id = sanitizeId(peerFriendId, 'pf');
  const path = `users/${uid}/peerFriends/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'peerFriends', id), {
      familyReviewStatus: decision,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSafetyReportFs(
  uid: string,
  report: SafetyReport,
  blockFriendDocId?: string
): Promise<void> {
  const id = sanitizeId(report.id, 'srep');
  const batch = writeBatch(db);
  batch.set(doc(db, 'users', uid, 'safetyReports', id), {
    id,
    ownerId: uid,
    targetPeerId: sanitizeId(report.targetPeerId, 'peer'),
    targetName: clampStr(report.targetName, 60),
    targetArea: clampStr(report.targetArea, 80),
    reportedByRole: report.reportedByRole,
    reportedByName: clampStr(report.reportedByName, 60),
    reason: clampStr(report.reason, 200),
    details: clampStr(report.details, 500),
    status: 'open',
    adminNote: '',
    createdAtLabel: clampStr(report.createdAtLabel, 40, 'Vừa xong'),
    resolvedAtLabel: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  if (blockFriendDocId) {
    batch.update(doc(db, 'users', uid, 'peerFriends', sanitizeId(blockFriendDocId, 'pf')), {
      familyReviewStatus: 'blocked',
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/safetyReports/${id}`);
  }
}

export async function resolveSafetyReportFs(params: {
  uid: string;
  reportId: string;
  decision: 'blocked' | 'dismissed';
  adminNote: string;
  resolvedAtLabel: string;
}): Promise<void> {
  const id = sanitizeId(params.reportId, 'srep');
  const path = `users/${params.uid}/safetyReports/${id}`;
  try {
    await updateDoc(doc(db, 'users', params.uid, 'safetyReports', id), {
      status: params.decision,
      adminNote: clampStr(params.adminNote, 300),
      resolvedAtLabel: clampStr(params.resolvedAtLabel, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
