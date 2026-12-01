import {
  collection,
  doc,
  getDoc,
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
  DirectConversation,
  DirectMessage,
  DirectMessageType,
  DirectPresence,
  GoogleContactEntry,
  MatchedGoogleContact,
  UserRole,
} from '../types/annhien';
import { db, handleFirestoreError, OperationType } from './firebase';
import { hashEmailLookupKey, hashPhoneLookupKey } from './googleContacts';

const DEVICE_ID_STORAGE_KEY = 'annhien_chat_device_id_v1';
const SHARED_PERSONA_STORAGE_KEY = 'annhien_shared_chat_persona_v1';

export type SharedDevicePersona = 'senior' | 'family';

export function getOrCreateDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function getSavedSharedPersona(fallback: UserRole): SharedDevicePersona {
  try {
    const saved = window.localStorage.getItem(SHARED_PERSONA_STORAGE_KEY);
    if (saved === 'senior' || saved === 'family') return saved;
  } catch {
    // ignore
  }
  return fallback === 'senior' ? 'senior' : 'family';
}

export function saveSharedPersona(persona: SharedDevicePersona): void {
  try {
    window.localStorage.setItem(SHARED_PERSONA_STORAGE_KEY, persona);
  } catch {
    // ignore
  }
}

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function safeRole(val: unknown, fallback: UserRole = 'family'): UserRole {
  return val === 'senior' || val === 'family' || val === 'volunteer' || val === 'admin'
    ? val
    : fallback;
}

export function formatShortClock(date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function buildSharedConversationId(uid: string): string {
  return `shared_${uid}`;
}

export function buildPairConversationId(uid1: string, uid2: string): {
  conversationId: string;
  sortedA: string;
  sortedB: string;
} {
  const [sortedA, sortedB] = uid1 < uid2 ? [uid1, uid2] : [uid2, uid1];
  return {
    conversationId: `pair_${sortedA}_${sortedB}`,
    sortedA,
    sortedB,
  };
}

export function buildPresenceKey(
  kind: 'shared_account' | 'two_accounts',
  uid: string,
  persona: UserRole
): string {
  return kind === 'shared_account' ? `${uid}_${persona}` : uid;
}

export function isPresenceCurrentlyOnline(
  presence: DirectPresence | undefined,
  nowMs = Date.now()
): boolean {
  if (!presence || !presence.online) return false;
  // Consider stale heartbeats older than 65 seconds offline
  return nowMs - presence.lastSeenMs <= 65_000;
}

/**
 * Registers PII-free SHA-256 hash lookup records for the signed-in user's email
 * and optional phone number so family members can match them from Google Contacts.
 */
export async function registerMyContactLookupFs(
  uid: string,
  params: {
    email?: string | null;
    phoneNumber?: string | null;
    displayName: string;
    photoUrl: string;
    role: UserRole;
  }
): Promise<void> {
  const hashes: string[] = [];
  if (params.email) {
    const emailHash = await hashEmailLookupKey(params.email);
    if (emailHash) hashes.push(emailHash);
  }
  if (params.phoneNumber) {
    const phoneHash = await hashPhoneLookupKey(params.phoneNumber);
    if (phoneHash) hashes.push(phoneHash);
  }
  if (hashes.length === 0) return;

  const cleanName = clampStr(params.displayName, 60, 'Thành viên An Niên') || 'Thành viên An Niên';
  const cleanPhoto = clampStr(params.photoUrl, 450000);
  const role = safeRole(params.role, 'family');

  for (const hash of hashes) {
    const path = `contactLookup/${hash}`;
    try {
      const ref = doc(db, 'contactLookup', hash);
      const snap = await getDoc(ref);
      if (snap.exists()) {
        if (snap.data()?.ownerId === uid) {
          await updateDoc(ref, {
            displayName: cleanName,
            photoUrl: cleanPhoto,
            role,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(ref, {
          hash,
          ownerId: uid,
          displayName: cleanName,
          photoUrl: cleanPhoto,
          role,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-blocking background indexing
    }
  }
}

export interface FoundChatUser {
  uid: string;
  displayName: string;
  photoUrl: string;
  role: UserRole;
  matchedVia: 'email' | 'phone' | 'invite_code';
}

/**
 * Looks up another An Niên user by email, Vietnamese phone number, or AN-XXXXXX invite code.
 */
export async function lookupChatUserFs(
  myUid: string,
  rawQuery: string
): Promise<{ ok: boolean; user?: FoundChatUser; error?: string }> {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { ok: false, error: 'Vui lòng nhập email, số điện thoại hoặc mã mời An Niên.' };
  }

  // 1. Invite code lookup (AN-XXXXXX)
  const upperCode = trimmed.toUpperCase();
  if (/^[A-Z0-9-]{4,24}$/.test(upperCode) && !trimmed.includes('@') && !/^0\d{9}$/.test(trimmed.replace(/\s+/g, ''))) {
    try {
      const snap = await getDoc(doc(db, 'inviteCodes', upperCode));
      if (snap.exists()) {
        const d = snap.data();
        const ownerId = String(d.ownerId || '');
        if (ownerId === myUid) {
          return { ok: false, error: 'Đây là mã mời của chính tài khoản bạn. Hãy dùng "Phòng Gia đình (Chung tài khoản)" ở trên!' };
        }
        return {
          ok: true,
          user: {
            uid: ownerId,
            displayName: clampStr(d.displayName, 60, 'Người dùng An Niên'),
            photoUrl: clampStr(d.photoUrl, 450000),
            role: safeRole(d.role, 'family'),
            matchedVia: 'invite_code',
          },
        };
      }
    } catch {
      // fall through
    }
  }

  // 2. Email hash lookup
  const emailHash = await hashEmailLookupKey(trimmed);
  if (emailHash) {
    try {
      const snap = await getDoc(doc(db, 'contactLookup', emailHash));
      if (snap.exists()) {
        const d = snap.data();
        const ownerId = String(d.ownerId || '');
        if (ownerId === myUid) {
          return { ok: false, error: 'Email này thuộc chính bạn. Hãy mở "Phòng Gia đình (Chung tài khoản)" để nhắn giữa 2 máy dùng chung tài khoản.' };
        }
        return {
          ok: true,
          user: {
            uid: ownerId,
            displayName: clampStr(d.displayName, 60, 'Người dùng An Niên'),
            photoUrl: clampStr(d.photoUrl, 450000),
            role: safeRole(d.role, 'family'),
            matchedVia: 'email',
          },
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `contactLookup/${emailHash}`);
    }
  }

  // 3. Vietnamese phone hash lookup
  const phoneHash = await hashPhoneLookupKey(trimmed);
  if (phoneHash) {
    try {
      const snap = await getDoc(doc(db, 'contactLookup', phoneHash));
      if (snap.exists()) {
        const d = snap.data();
        const ownerId = String(d.ownerId || '');
        if (ownerId === myUid) {
          return { ok: false, error: 'Số điện thoại này thuộc chính tài khoản của bạn.' };
        }
        return {
          ok: true,
          user: {
            uid: ownerId,
            displayName: clampStr(d.displayName, 60, 'Người dùng An Niên'),
            photoUrl: clampStr(d.photoUrl, 450000),
            role: safeRole(d.role, 'family'),
            matchedVia: 'phone',
          },
        };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `contactLookup/${phoneHash}`);
    }
  }

  return {
    ok: false,
    error: 'Chưa tìm thấy tài khoản An Niên khớp với email, SĐT hoặc mã mời này. Hãy đảm bảo người thân đã đăng nhập An Niên ít nhất 1 lần.',
  };
}

/**
 * Matches a list of Google Contacts against PII-free /contactLookup/{hash} entries.
 * Batches lookups cleanly to stay well within Firestore read budgets.
 */
export async function matchGoogleContactsFs(
  myUid: string,
  contacts: GoogleContactEntry[]
): Promise<MatchedGoogleContact[]> {
  // Check up to 60 contacts with email/phone to keep reads fast and frugal
  const candidates = contacts.slice(0, 60);
  const hashTasks: Array<{
    contactIdx: number;
    hash: string;
    via: 'email' | 'phone';
  }> = [];

  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    if (c.emails[0]) {
      const h = await hashEmailLookupKey(c.emails[0]);
      if (h) hashTasks.push({ contactIdx: i, hash: h, via: 'email' });
    }
    if (c.phones[0]) {
      const h = await hashPhoneLookupKey(c.phones[0]);
      if (h) hashTasks.push({ contactIdx: i, hash: h, via: 'phone' });
    }
  }

  const matchedMap = new Map<number, MatchedGoogleContact['matchedUser']>();

  // Process in chunks of 12 parallel getDoc calls
  for (let i = 0; i < hashTasks.length; i += 12) {
    const chunk = hashTasks.slice(i, i + 12);
    await Promise.all(
      chunk.map(async (task) => {
        if (matchedMap.has(task.contactIdx)) return;
        try {
          const snap = await getDoc(doc(db, 'contactLookup', task.hash));
          if (!snap.exists()) return;
          const d = snap.data();
          const ownerId = String(d.ownerId || '');
          if (!ownerId || ownerId === myUid) return;
          matchedMap.set(task.contactIdx, {
            uid: ownerId,
            displayName: clampStr(d.displayName, 60, 'Thành viên An Niên'),
            photoUrl: clampStr(d.photoUrl, 450000),
            role: safeRole(d.role, 'family'),
            matchedVia: task.via,
          });
        } catch {
          // Ignore individual miss
        }
      })
    );
  }

  const merged: MatchedGoogleContact[] = contacts.map((c, idx) => ({
    ...c,
    matchedUser: matchedMap.get(idx),
  }));

  // Sort matched An Niên users to the top!
  merged.sort((a, b) => {
    const aMatched = a.matchedUser ? 1 : 0;
    const bMatched = b.matchedUser ? 1 : 0;
    if (aMatched !== bMatched) return bMatched - aMatched;
    return a.displayName.localeCompare(b.displayName, 'vi');
  });

  return merged;
}

function mapConversationDoc(d: Record<string, unknown>, id: string): DirectConversation {
  return {
    id,
    kind: d.kind === 'shared_account' ? 'shared_account' : 'two_accounts',
    ownerId: String(d.ownerId || ''),
    participantUids: Array.isArray(d.participantUids)
      ? d.participantUids.map((u) => String(u))
      : [],
    title: String(d.title || 'Cuộc trò chuyện'),
    participantAUid: String(d.participantAUid || ''),
    participantAName: String(d.participantAName || 'Thành viên'),
    participantAAvatar: String(d.participantAAvatar || ''),
    participantARole: safeRole(d.participantARole, 'family'),
    participantBUid: String(d.participantBUid || ''),
    participantBName: String(d.participantBName || ''),
    participantBAvatar: String(d.participantBAvatar || ''),
    participantBRole:
      d.participantBRole === 'senior' ||
      d.participantBRole === 'family' ||
      d.participantBRole === 'volunteer' ||
      d.participantBRole === 'admin'
        ? d.participantBRole
        : '',
    lastMessageText: String(d.lastMessageText || ''),
    lastMessageType:
      d.lastMessageType === 'text' ||
      d.lastMessageType === 'voice' ||
      d.lastMessageType === 'image'
        ? d.lastMessageType
        : '',
    lastMessageSenderUid: String(d.lastMessageSenderUid || ''),
    lastMessageSenderPersona:
      d.lastMessageSenderPersona === 'senior' ||
      d.lastMessageSenderPersona === 'family' ||
      d.lastMessageSenderPersona === 'volunteer' ||
      d.lastMessageSenderPersona === 'admin'
        ? d.lastMessageSenderPersona
        : '',
    lastMessageSenderName: String(d.lastMessageSenderName || ''),
    lastMessageAtLabel: String(d.lastMessageAtLabel || ''),
    lastMessageAtMs: Number(d.lastMessageAtMs || 0),
  };
}

export async function ensureSharedAccountConversationFs(
  uid: string,
  profile: { displayName: string; photoUrl: string; role: UserRole }
): Promise<DirectConversation> {
  const conversationId = buildSharedConversationId(uid);
  const path = `directConversations/${conversationId}`;
  try {
    const ref = doc(db, 'directConversations', conversationId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return mapConversationDoc(snap.data() as Record<string, unknown>, conversationId);
    }

    const nowMs = Date.now();
    const payload = {
      id: conversationId,
      kind: 'shared_account' as const,
      ownerId: uid,
      participantUids: [uid],
      title: 'Phòng Gia đình (Chung 1 tài khoản)',
      participantAUid: uid,
      participantAName: clampStr(profile.displayName, 60, 'Gia đình An Niên') || 'Gia đình An Niên',
      participantAAvatar: clampStr(profile.photoUrl, 450000),
      participantARole: safeRole(profile.role, 'family'),
      participantBUid: '',
      participantBName: '',
      participantBAvatar: '',
      participantBRole: '' as const,
      lastMessageText: 'Chọn "Ông Bà" trên 1 máy và "Con cháu" trên máy còn lại để nhắn tin ngay.',
      lastMessageType: '' as const,
      lastMessageSenderUid: '',
      lastMessageSenderPersona: '' as const,
      lastMessageSenderName: '',
      lastMessageAtLabel: formatShortClock(),
      lastMessageAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    return mapConversationDoc(payload as unknown as Record<string, unknown>, conversationId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function ensureTwoAccountConversationFs(
  myProfile: { uid: string; displayName: string; photoUrl: string; role: UserRole },
  peerProfile: { uid: string; displayName: string; photoUrl: string; role: UserRole }
): Promise<DirectConversation> {
  const { conversationId, sortedA, sortedB } = buildPairConversationId(
    myProfile.uid,
    peerProfile.uid
  );
  const path = `directConversations/${conversationId}`;
  try {
    const ref = doc(db, 'directConversations', conversationId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return mapConversationDoc(snap.data() as Record<string, unknown>, conversationId);
    }

    const aIsMe = sortedA === myProfile.uid;
    const pA = aIsMe ? myProfile : peerProfile;
    const pB = aIsMe ? peerProfile : myProfile;
    const nowMs = Date.now();

    const payload = {
      id: conversationId,
      kind: 'two_accounts' as const,
      ownerId: myProfile.uid,
      participantUids: [sortedA, sortedB],
      title: clampStr(`${pA.displayName} & ${pB.displayName}`, 80, 'Trò chuyện An Niên'),
      participantAUid: pA.uid,
      participantAName: clampStr(pA.displayName, 60, 'Thành viên A') || 'Thành viên A',
      participantAAvatar: clampStr(pA.photoUrl, 450000),
      participantARole: safeRole(pA.role, 'family'),
      participantBUid: pB.uid,
      participantBName: clampStr(pB.displayName, 60, 'Thành viên B') || 'Thành viên B',
      participantBAvatar: clampStr(pB.photoUrl, 450000),
      participantBRole: safeRole(pB.role, 'family'),
      lastMessageText: 'Cuộc trò chuyện đã sẵn sàng — gửi lời chào ngay nhé!',
      lastMessageType: '' as const,
      lastMessageSenderUid: '',
      lastMessageSenderPersona: '' as const,
      lastMessageSenderName: '',
      lastMessageAtLabel: formatShortClock(),
      lastMessageAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, payload);
    return mapConversationDoc(payload as unknown as Record<string, unknown>, conversationId);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMyConversationsFs(
  uid: string,
  onUpdate: (conversations: DirectConversation[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'directConversations'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapConversationDoc(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => {
          // Always pin shared_account room near top if no recent messages, otherwise sort by latest message
          if (b.lastMessageAtMs !== a.lastMessageAtMs) {
            return b.lastMessageAtMs - a.lastMessageAtMs;
          }
          return a.kind === 'shared_account' ? -1 : 1;
        });
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'directConversations');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeConversationMessagesFs(
  uid: string,
  conversationId: string,
  onUpdate: (messages: DirectMessage[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `directConversations/${conversationId}/messages`;
  const q = query(
    collection(db, 'directConversations', conversationId, 'messages'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DirectMessage[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            conversationId: String(data.conversationId || conversationId),
            participantUids: Array.isArray(data.participantUids)
              ? data.participantUids.map((u: unknown) => String(u))
              : [],
            senderUid: String(data.senderUid || ''),
            senderPersona: safeRole(data.senderPersona, 'family'),
            senderName: String(data.senderName || 'Thành viên'),
            senderAvatar: String(data.senderAvatar || ''),
            senderDeviceId: String(data.senderDeviceId || ''),
            messageType:
              data.messageType === 'voice' || data.messageType === 'image'
                ? data.messageType
                : 'text',
            textContent: String(data.textContent || ''),
            imageUrl: String(data.imageUrl || ''),
            audioUrl: String(data.audioUrl || ''),
            voiceDurationSec: Number(data.voiceDurationSec || 0),
            createdAtLabel: String(data.createdAtLabel || ''),
            createdAtMs: Number(data.createdAtMs || 0),
          };
        })
        .sort((a, b) => a.createdAtMs - b.createdAtMs);
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeConversationPresenceFs(
  uid: string,
  conversationId: string,
  onUpdate: (presenceList: DirectPresence[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const path = `directConversations/${conversationId}/presence`;
  const q = query(
    collection(db, 'directConversations', conversationId, 'presence'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list: DirectPresence[] = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          conversationId: String(data.conversationId || conversationId),
          participantUids: Array.isArray(data.participantUids)
            ? data.participantUids.map((u: unknown) => String(u))
            : [],
          uid: String(data.uid || ''),
          persona: safeRole(data.persona, 'family'),
          displayName: String(data.displayName || 'Thành viên'),
          deviceId: String(data.deviceId || ''),
          online: Boolean(data.online),
          lastSeenMs: Number(data.lastSeenMs || 0),
          lastReadMessageId: String(data.lastReadMessageId || ''),
          lastReadAtMs: Number(data.lastReadAtMs || 0),
        };
      });
      onUpdate(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function sendDirectMessageFs(
  conversation: DirectConversation,
  params: {
    id: string;
    senderUid: string;
    senderPersona: UserRole;
    senderName: string;
    senderAvatar: string;
    senderDeviceId: string;
    messageType: DirectMessageType;
    textContent: string;
    imageUrl?: string;
    audioUrl?: string;
    voiceDurationSec?: number;
  }
): Promise<void> {
  const msgPath = `directConversations/${conversation.id}/messages/${params.id}`;
  try {
    const nowMs = Date.now();
    const timeLabel = formatShortClock();
    const cleanText = clampStr(params.textContent, 1000);
    const cleanImage = clampStr(params.imageUrl || '', 450000);
    const cleanAudio = clampStr(params.audioUrl || '', 450000);
    const cleanDuration = Math.max(0, Math.min(300, Math.round(params.voiceDurationSec || 0)));
    const cleanSenderName = clampStr(params.senderName, 60, 'Thành viên') || 'Thành viên';

    const previewText =
      params.messageType === 'voice'
        ? `Tin nhắn thoại (${cleanDuration || 1} giây)`
        : params.messageType === 'image'
          ? cleanText || 'Đã gửi một hình ảnh'
          : clampStr(cleanText, 300);

    const batch = writeBatch(db);
    batch.set(doc(db, 'directConversations', conversation.id, 'messages', params.id), {
      id: params.id,
      conversationId: conversation.id,
      participantUids: conversation.participantUids,
      senderUid: params.senderUid,
      senderPersona: params.senderPersona,
      senderName: cleanSenderName,
      senderAvatar: clampStr(params.senderAvatar, 450000),
      senderDeviceId: clampStr(params.senderDeviceId, 64, 'dev_local') || 'dev_local',
      messageType: params.messageType,
      textContent: cleanText,
      imageUrl: cleanImage,
      audioUrl: cleanAudio,
      voiceDurationSec: cleanDuration,
      createdAtLabel: timeLabel,
      createdAtMs: nowMs,
      createdAt: serverTimestamp(),
    });

    batch.update(doc(db, 'directConversations', conversation.id), {
      lastMessageText: clampStr(previewText, 300),
      lastMessageType: params.messageType,
      lastMessageSenderUid: params.senderUid,
      lastMessageSenderPersona: params.senderPersona,
      lastMessageSenderName: cleanSenderName,
      lastMessageAtLabel: timeLabel,
      lastMessageAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, msgPath);
  }
}

export async function upsertDirectPresenceFs(
  conversation: DirectConversation,
  params: {
    uid: string;
    persona: UserRole;
    displayName: string;
    deviceId: string;
    online: boolean;
    lastReadMessageId?: string;
    lastReadAtMs?: number;
  }
): Promise<void> {
  const presenceKey = buildPresenceKey(conversation.kind, params.uid, params.persona);
  const path = `directConversations/${conversation.id}/presence/${presenceKey}`;
  try {
    const ref = doc(db, 'directConversations', conversation.id, 'presence', presenceKey);
    const snap = await getDoc(ref);
    const nowMs = Date.now();
    const cleanName = clampStr(params.displayName, 60, 'Thành viên') || 'Thành viên';
    const cleanDevice = clampStr(params.deviceId, 64, 'dev_local') || 'dev_local';

    if (snap.exists()) {
      const existingData = snap.data();
      const nextReadId =
        params.lastReadMessageId !== undefined
          ? clampStr(params.lastReadMessageId, 128)
          : String(existingData.lastReadMessageId || '');
      const nextReadAtMs =
        params.lastReadAtMs !== undefined
          ? Math.max(Number(existingData.lastReadAtMs || 0), params.lastReadAtMs)
          : Number(existingData.lastReadAtMs || 0);

      await updateDoc(ref, {
        persona: params.persona,
        displayName: cleanName,
        deviceId: cleanDevice,
        online: params.online,
        lastSeenMs: nowMs,
        lastReadMessageId: nextReadId,
        lastReadAtMs: nextReadAtMs,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: presenceKey,
        conversationId: conversation.id,
        participantUids: conversation.participantUids,
        uid: params.uid,
        persona: params.persona,
        displayName: cleanName,
        deviceId: cleanDevice,
        online: params.online,
        lastSeenMs: nowMs,
        lastReadMessageId: clampStr(params.lastReadMessageId || '', 128),
        lastReadAtMs: params.lastReadAtMs || 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Presence heartbeat failures should remain non-fatal to messaging
  }
}

/**
 * Compresses a selected image file into a compact JPEG data URL <= 380KB for Firestore safety.
 */
export function compressChatImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Hình ảnh không hợp lệ.'));
      img.onload = () => {
        const maxDim = 840;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ nén ảnh.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let quality = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 380_000 && quality > 0.35) {
          quality -= 0.12;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 430_000) {
          reject(new Error('Ảnh quá lớn, vui lòng chọn ảnh nhẹ hơn.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

export function blobToChatAudioDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc đoạn ghi âm.'));
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result || result.length > 430_000) {
        reject(new Error('Đoạn ghi âm hơi dài, bạn hãy ghi ngắn dưới 25 giây để gửi nhanh nhé.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(blob);
  });
}
