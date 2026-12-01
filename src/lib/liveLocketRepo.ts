import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  LiveLocketDeliveryMode,
  LocketFavoriteActorRole,
  LocketPost,
  LocketVoiceReply,
} from '../types/annhien';
import { db, handleFirestoreError, OperationType } from './firebase';
import { formatShortClock, getOrCreateDeviceId } from './directChatRepo';

const LOCKET_CHIME_MUTED_KEY = 'annhien_locket_chime_muted_v1';

function clampStr(val: unknown, maxLen: number, fallback = ''): string {
  const s = typeof val === 'string' ? val.trim() : fallback;
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

export function isLocketChimeMuted(): boolean {
  try {
    return window.localStorage.getItem(LOCKET_CHIME_MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocketChimeMuted(muted: boolean): void {
  try {
    window.localStorage.setItem(LOCKET_CHIME_MUTED_KEY, muted ? '1' : '0');
  } catch {
    // ignore
  }
}

/**
 * Plays a warm, gentle 2-note pentatonic bell chime via Web Audio API.
 * Safe against browser autoplay policies (silently skips if locked).
 */
export function playGentleLocketChime(force = false): void {
  if (!force && isLocketChimeMuted()) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0, duration: 0.45, peak: 0.14 }, // C5
      { freq: 659.25, start: 0.16, duration: 0.65, peak: 0.16 }, // E5
      { freq: 783.99, start: 0.32, duration: 0.85, peak: 0.12 }, // G5
    ];

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(note.freq, now + note.start);

      gain.gain.setValueAtTime(0.0001, now + note.start);
      gain.gain.exponentialRampToValueAtTime(note.peak, now + note.start + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.start);
      osc.stop(now + note.start + note.duration + 0.05);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1400);
  } catch {
    // Non-fatal if AudioContext unavailable or autoplay blocked
  }
}

/**
 * High-speed adaptive image compressor for instant Locket delivery.
 * Scales longest side to <= 760px and prefers WebP (fallback JPEG) targeting <= 175KB
 * so Firestore real-time write & onSnapshot delivery completes in ~200-400ms.
 */
export function compressLocketPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh vừa chọn.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Ảnh không hợp lệ, vui lòng chọn ảnh khác.'));
      img.onload = () => {
        const maxDim = 760;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Trình duyệt không hỗ trợ xử lý ảnh.'));
          return;
        }
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // Prefer WebP when supported for ~30% faster transfer & smaller payload
        let mime = 'image/webp';
        let probe = canvas.toDataURL('image/webp', 0.78);
        if (!probe.startsWith('data:image/webp')) {
          mime = 'image/jpeg';
          probe = canvas.toDataURL('image/jpeg', 0.78);
        }

        let quality = 0.78;
        let dataUrl = probe;
        // Target <= 175KB dataUrl for near-instant real-time push
        while (dataUrl.length > 175_000 && quality > 0.36) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL(mime, quality);
        }

        // If still large (very detailed photo), downscale slightly further
        if (dataUrl.length > 340_000) {
          const smallCanvas = document.createElement('canvas');
          smallCanvas.width = Math.max(1, Math.round(width * 0.72));
          smallCanvas.height = Math.max(1, Math.round(height * 0.72));
          const sCtx = smallCanvas.getContext('2d');
          if (sCtx) {
            sCtx.drawImage(canvas, 0, 0, smallCanvas.width, smallCanvas.height);
            dataUrl = smallCanvas.toDataURL(mime, 0.65);
          }
        }

        if (dataUrl.length > 420_000) {
          reject(new Error('Ảnh dung lượng quá lớn, vui lòng chọn ảnh nhẹ hơn.'));
          return;
        }

        resolve(dataUrl);
      };
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.readAsDataURL(file);
  });
}

export function blobToLiveLocketAudioDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc đoạn ghi âm.'));
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result || result.length > 320_000) {
        reject(new Error('Đoạn ghi âm hơi dài, vui lòng nói ngắn dưới 25 giây để gửi tức thì nhé.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(blob);
  });
}

function mapLiveLocketDoc(d: Record<string, unknown>, id: string): LocketPost {
  const rawReplies = Array.isArray(d.replies) ? d.replies : [];
  const replies: LocketVoiceReply[] = rawReplies.map((r: Record<string, unknown>, idx) => ({
    id: String(r.id || `reply-${idx}`),
    locketPostId: String(r.locketPostId || id),
    senderName: String(r.senderName || 'Ông Bà'),
    transcript: String(r.transcript || ''),
    durationSec: Number(r.durationSec || 0),
    audioUrl: typeof r.audioUrl === 'string' && r.audioUrl ? r.audioUrl : undefined,
    createdAt: String(r.createdAt || ''),
  }));

  const deliveryMode: LiveLocketDeliveryMode =
    d.deliveryMode === 'two_accounts' ? 'two_accounts' : 'shared_account';

  return {
    id,
    imageUrl: String(d.imageUrl || ''),
    caption: String(d.caption || ''),
    senderName: String(d.senderName || 'Gia đình'),
    senderRelation: String(d.senderRelation || 'Gia đình'),
    senderAvatar: String(d.senderAvatar || ''),
    createdAt: String(d.createdAtLabel || ''),
    voiceAudioUrl: typeof d.voiceAudioUrl === 'string' && d.voiceAudioUrl ? d.voiceAudioUrl : undefined,
    voiceDurationSec: Number(d.voiceDurationSec || 0) || undefined,
    replies,
    isLiveSync: true,
    deliveryMode,
    participantUids: Array.isArray(d.participantUids)
      ? d.participantUids.map((u) => String(u))
      : [],
    senderUid: String(d.senderUid || ''),
    senderDeviceId: String(d.senderDeviceId || ''),
    recipientUid: String(d.recipientUid || ''),
    recipientName: String(d.recipientName || ''),
    seenByRecipientAtMs: Number(d.seenByRecipientAtMs || 0),
    seenByRecipientLabel: String(d.seenByRecipientLabel || ''),
    createdAtMs: Number(d.createdAtMs || 0),
    isFavorite: Boolean(d.isFavorite),
    favoritedAtMs: Number(d.favoritedAtMs || 0),
    favoritedAtLabel: String(d.favoritedAtLabel || ''),
    favoritedByRole:
      d.favoritedByRole === 'senior' || d.favoritedByRole === 'family'
        ? d.favoritedByRole
        : '',
    favoritedByName: String(d.favoritedByName || ''),
  };
}

/**
 * Subscribes in real time to all live Locket posts involving `uid`
 * (both 1-account shared household posts and 2-account cross-Google posts).
 * Uses a single zero-composite-index query for fastest possible delivery.
 */
export function subscribeLiveLocketPostsFs(
  uid: string,
  onUpdate: (posts: LocketPost[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'liveLocketPosts'),
    where('participantUids', 'array-contains', uid)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => mapLiveLocketDoc(d.data() as Record<string, unknown>, d.id))
        .sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
      onUpdate(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'liveLocketPosts');
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

/**
 * Publishes a live Locket moment in a single atomic Firestore write.
 * Supports both shared 1-account mode (2 devices) and 2 separate Google accounts.
 */
export async function publishLiveLocketPostFs(params: {
  id: string;
  deliveryMode: LiveLocketDeliveryMode;
  senderUid: string;
  senderName: string;
  senderRelation: string;
  senderAvatar: string;
  recipientUid: string;
  recipientName: string;
  imageUrl: string;
  caption: string;
  voiceAudioUrl?: string;
  voiceDurationSec?: number;
  createdAtLabel: string;
  createdAtMs: number;
  initialFavorite?: boolean;
}): Promise<LocketPost> {
  const path = `liveLocketPosts/${params.id}`;
  try {
    const senderDeviceId = getOrCreateDeviceId();
    const isTwoAccounts =
      params.deliveryMode === 'two_accounts' &&
      Boolean(params.recipientUid) &&
      params.recipientUid !== params.senderUid;

    const resolvedMode: LiveLocketDeliveryMode = isTwoAccounts
      ? 'two_accounts'
      : 'shared_account';
    const resolvedRecipientUid = isTwoAccounts ? params.recipientUid : params.senderUid;
    const participantUids = isTwoAccounts
      ? [params.senderUid, resolvedRecipientUid]
      : [params.senderUid];

    const cleanImage = clampStr(params.imageUrl, 440000);
    const cleanVoice = clampStr(params.voiceAudioUrl || '', 320000);
    const cleanCaption = clampStr(params.caption, 300);
    const cleanSenderName = clampStr(params.senderName, 60, 'Gia đình') || 'Gia đình';
    const cleanRelation = clampStr(params.senderRelation, 40, 'Gia đình');
    const cleanAvatar = clampStr(params.senderAvatar, 440000);
    const cleanRecipientName = clampStr(
      params.recipientName,
      60,
      isTwoAccounts ? 'Ông Bà' : 'Máy Ông Bà (Chung tài khoản)'
    );
    const cleanDuration = Math.max(0, Math.min(300, Math.round(params.voiceDurationSec || 0)));

    const payload = {
      id: params.id,
      deliveryMode: resolvedMode,
      participantUids,
      senderUid: params.senderUid,
      senderDeviceId: clampStr(senderDeviceId, 64, 'dev_local') || 'dev_local',
      senderName: cleanSenderName,
      senderRelation: cleanRelation,
      senderAvatar: cleanAvatar,
      recipientUid: resolvedRecipientUid,
      recipientName: cleanRecipientName,
      imageUrl: cleanImage,
      caption: cleanCaption,
      voiceAudioUrl: cleanVoice,
      voiceDurationSec: cleanDuration,
      replies: [] as LocketVoiceReply[],
      seenByRecipientAtMs: 0,
      seenByRecipientLabel: '',
      isFavorite: Boolean(params.initialFavorite),
      favoritedAtMs: params.initialFavorite ? params.createdAtMs : 0,
      favoritedAtLabel: params.initialFavorite
        ? clampStr(params.createdAtLabel, 40, `${formatShortClock()} hôm nay`)
        : '',
      favoritedByRole: params.initialFavorite ? ('family' as const) : ('' as const),
      favoritedByName: params.initialFavorite ? cleanSenderName : '',
      createdAtLabel: clampStr(params.createdAtLabel, 40, `${formatShortClock()} hôm nay`),
      createdAtMs: params.createdAtMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(doc(db, 'liveLocketPosts', params.id), payload);
    return mapLiveLocketDoc(payload as unknown as Record<string, unknown>, params.id);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Marks a live Locket post as seen on the Elder's device so Family sees real-time confirmation.
 */
export async function markLiveLocketSeenFs(postId: string): Promise<void> {
  const path = `liveLocketPosts/${postId}`;
  try {
    await updateDoc(doc(db, 'liveLocketPosts', postId), {
      seenByRecipientAtMs: Date.now(),
      seenByRecipientLabel: formatShortClock(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal read-receipt update
  }
}

/**
 * Appends a quick voice reply from Ông Bà directly onto the live Locket post
 * so Con cháu can hear Ông Bà's voice immediately in real time.
 */
export async function appendLiveLocketVoiceReplyFs(
  postId: string,
  existingReplies: LocketVoiceReply[],
  newReply: LocketVoiceReply,
  markSeenAlso = true
): Promise<void> {
  const path = `liveLocketPosts/${postId}`;
  try {
    const merged = [newReply, ...existingReplies].slice(0, 20).map((r, idx) => {
      // Preserve compact audio data URL on the 2 most recent replies so total doc stays well < 1MB
      const keepAudio =
        idx < 2 &&
        typeof r.audioUrl === 'string' &&
        r.audioUrl.startsWith('data:audio/') &&
        r.audioUrl.length <= 290_000;
      return {
        id: clampStr(r.id, 80, `reply-${idx}`),
        locketPostId: postId,
        senderName: clampStr(r.senderName, 60, 'Ông Bà') || 'Ông Bà',
        transcript: clampStr(r.transcript, 300),
        durationSec: Math.max(0, Math.min(300, Math.round(r.durationSec || 0))),
        audioUrl: keepAudio ? r.audioUrl! : '',
        createdAt: clampStr(r.createdAt, 40),
      };
    });

    if (markSeenAlso) {
      await updateDoc(doc(db, 'liveLocketPosts', postId), {
        replies: merged,
        seenByRecipientAtMs: Date.now(),
        seenByRecipientLabel: formatShortClock(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'liveLocketPosts', postId), {
        replies: merged,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Toggles the real-time favorite keepsake status on a live Locket post so
 * both Ông Bà and Con cháu see the saved keepsake status immediately.
 */
export async function toggleLiveLocketFavoriteFs(params: {
  postId: string;
  isFavorite: boolean;
  actorRole: LocketFavoriteActorRole;
  actorName: string;
  favoritedAtMs: number;
  favoritedAtLabel: string;
  markSeenAlso?: boolean;
}): Promise<void> {
  const path = `liveLocketPosts/${params.postId}`;
  try {
    const cleanActorName = params.isFavorite
      ? clampStr(params.actorName, 60, params.actorRole === 'senior' ? 'Ông Bà' : 'Gia đình')
      : '';
    const basePatch = {
      isFavorite: Boolean(params.isFavorite),
      favoritedAtMs: params.isFavorite ? Math.max(0, Math.round(params.favoritedAtMs)) : 0,
      favoritedAtLabel: params.isFavorite ? clampStr(params.favoritedAtLabel, 40) : '',
      favoritedByRole: params.isFavorite ? params.actorRole : '',
      favoritedByName: cleanActorName,
      updatedAt: serverTimestamp(),
    };

    if (params.markSeenAlso) {
      await updateDoc(doc(db, 'liveLocketPosts', params.postId), {
        ...basePatch,
        seenByRecipientAtMs: Date.now(),
        seenByRecipientLabel: formatShortClock(),
      });
    } else {
      await updateDoc(doc(db, 'liveLocketPosts', params.postId), basePatch);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
