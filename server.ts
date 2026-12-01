import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { Type } from '@google/genai';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  claimAdminPinHashDb,
  completeReminderDb,
  createFamilyPeerSuggestionDb,
  createFriendRequestDb,
  createRatingDisputeDb,
  createSafetyReportDb,
  getAdminSecuritySettingsDb,
  getFriendConnectionsOverviewDb,
  getFullUserState,
  getOrCreateUser,
  getSafePeerOverviewDb,
  getUserWeeklyStateDb,
  getVolunteerAvailableBalanceDb,
  getVolunteerTierMetricsDb,
  getVolunteerWalletSummaryDb,
  incrementWeeklyFreeHoursDb,
  insertLocketPostDb,
  insertLocketReplyDb,
  insertPaymentTransactionDb,
  insertPayoutRequestDb,
  insertReminderDb,
  insertReportAndIncrementHoursDb,
  insertShiftDb,
  listRatingDisputesDb,
  lookupUserByInviteCodeDb,
  lookupUserByPhoneDb,
  matchContactsByPhonesDb,
  pairPeerByQrDb,
  resetUserDataDb,
  resolveRatingDisputeByAdminDb,
  resolveSafetyReportByAdminDb,
  respondPeerSuggestionDb,
  respondToFriendConnectionDb,
  reviewPeerFriendByFamilyDb,
  rotateFriendInviteCodeDb,
  saveChatMessageDb,
  saveReportReviewDb,
  saveSleepDataDb,
  saveWeeklySummaryDb,
  sendPeerMessageDb,
  submitCtvRecheckDb,
  submitFamilyRecheckDb,
  triggerDisputeTwoWayRecheckDb,
  updateAccountRoleDb,
  updateConnectionPrivacyModeDb,
  updateEmergencyDb,
  updatePayoutStatusDb,
  updatePeerPrivacyDb,
  updatePeerVerificationByAdminDb,
  updateShiftDb,
  updateUserPhoneDb,
  updateUserProfileDb,
  verifyPaymentTransactionDb,
} from './src/db/repository.ts';
import { normalizeVietnamesePhone } from './src/lib/phoneContacts.ts';
import {
  calculateSessionPricing,
  getCompanionTierEvaluation,
  normalizeSessionDuration,
  PRICING_CONFIG,
} from './src/data/initialData.ts';
import {
  AN_NHIEN_SYSTEM_INSTRUCTION,
  extractMapsGroundingLinks,
  getGeminiClient,
} from './src/lib/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_ONG_BA_COORDS = {
  latitude: 10.7758,
  longitude: 106.6889,
};

// Server-only signing key for in-memory Admin unlock tokens (never exposed to client)
const ADMIN_TOKEN_SECRET =
  process.env.ADMIN_SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ADMIN_TOKEN_TTL_MS = 8 * 60 * 60 * 1000; // 8 hours

const pinAttempts = new Map<string, { count: number; blockedUntil: number }>();

function signAdminToken(uid: string): string {
  const exp = Date.now() + ADMIN_TOKEN_TTL_MS;
  const payload = `${uid}.${exp}`;
  const sig = crypto
    .createHmac('sha256', ADMIN_TOKEN_SECRET)
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

function verifyAdminToken(token: string | undefined, expectedUid: string): boolean {
  if (!token || typeof token !== 'string') return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [uid, expStr, sig] = parts;
  if (uid !== expectedUid) return false;
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  const expectedSig = crypto
    .createHmac('sha256', ADMIN_TOKEN_SECRET)
    .update(`${uid}.${expStr}`)
    .digest('hex');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expectedBuf);
}

function hashPinScrypt(pin: string, salt: string): string {
  return crypto.scryptSync(pin, salt, 64).toString('hex');
}

function safeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Authenticated Cloud SQL State & Persistence Routes
  // ---------------------------------------------------------------------------
  app.get('/api/state', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@annhien.app`;
      await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);
      const state = await getFullUserState(uid);
      res.json(state);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Không thể tải dữ liệu.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Family & Senior Phone Friend Discovery & Contact Matching Routes
  // ---------------------------------------------------------------------------
  app.put('/api/profile/phone', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@annhien.app`;
      await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);

      const rawPhone = String(req.body?.phoneNumber ?? '').trim();
      if (!rawPhone) {
        const cleared = await updateUserPhoneDb(uid, null);
        return res.json({ ok: true, phoneNumber: cleared.phoneNumber });
      }

      const normalized = normalizeVietnamesePhone(rawPhone);
      if (!normalized) {
        return res.status(400).json({
          error: 'Số điện thoại Việt Nam chưa hợp lệ (ví dụ: 0909 123 456).',
        });
      }

      const result = await updateUserPhoneDb(uid, normalized);
      if (!result.ok && result.conflict) {
        return res.status(409).json({
          error: 'Số điện thoại này đã được liên kết với một tài khoản An Niên khác.',
        });
      }

      return res.json({ ok: true, phoneNumber: result.phoneNumber });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể cập nhật số điện thoại.';
      return res.status(500).json({ error: message });
    }
  });

  app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@annhien.app`;
      await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);

      const body = (req.body ?? {}) as {
        displayName?: unknown;
        photoUrl?: unknown;
      };

      let nextDisplayName: string | undefined;
      if (body.displayName !== undefined) {
        if (typeof body.displayName !== 'string') {
          return res.status(400).json({ error: 'Tên hiển thị không hợp lệ.' });
        }
        const trimmed = body.displayName.trim().replace(/\s+/g, ' ');
        if (trimmed.length < 2 || trimmed.length > 60) {
          return res.status(400).json({
            error: 'Tên hiển thị cần từ 2 đến 60 ký tự.',
          });
        }
        nextDisplayName = trimmed;
      }

      let nextPhotoUrl: string | null | undefined;
      if (body.photoUrl !== undefined) {
        if (body.photoUrl === null || body.photoUrl === '') {
          nextPhotoUrl = '';
        } else if (typeof body.photoUrl === 'string') {
          const candidate = body.photoUrl.trim();
          const isCuratedToken = /^photo:\/\/[a-z0-9-]+$/i.test(candidate);
          const isHttpsUrl =
            candidate.startsWith('https://') &&
            candidate.length <= 1024 &&
            !candidate.includes(' ') &&
            !/[<>"'`]/.test(candidate);
          const isSafeDataImage =
            /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(candidate) &&
            candidate.length <= 450000;

          if (!isCuratedToken && !isHttpsUrl && !isSafeDataImage) {
            return res.status(400).json({
              error:
                'Ảnh đại diện chưa hợp lệ hoặc dung lượng quá lớn. Vui lòng chọn ảnh JPEG, PNG hoặc WebP.',
            });
          }
          nextPhotoUrl = candidate;
        } else {
          return res.status(400).json({ error: 'Định dạng ảnh đại diện không hợp lệ.' });
        }
      }

      const result = await updateUserProfileDb(uid, {
        displayName: nextDisplayName,
        photoUrl: nextPhotoUrl,
      });

      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể lưu hồ sơ cá nhân.';
      return res.status(500).json({ error: message });
    }
  });

  app.get('/api/friends', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@annhien.app`;
      await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);
      const overview = await getFriendConnectionsOverviewDb(uid);
      return res.json(overview);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tải danh sách kết nối.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/friends/lookup-phone', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const rawPhone = String(req.body?.phoneNumber ?? '').trim();
      const normalized = normalizeVietnamesePhone(rawPhone);
      if (!normalized) {
        return res.status(400).json({
          error: 'Vui lòng nhập đúng số điện thoại Việt Nam (10 chữ số).',
        });
      }

      const result = await lookupUserByPhoneDb(uid, normalized);
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tra cứu số điện thoại.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/friends/match-contacts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const rawList = Array.isArray(req.body?.phones) ? req.body.phones : [];
      if (rawList.length > 250) {
        return res.status(400).json({
          error: 'Vui lòng chọn tối đa 200 liên hệ mỗi lượt đối chiếu.',
        });
      }

      const normalizedPhones: string[] = [];
      for (const item of rawList) {
        if (typeof item !== 'string') continue;
        const normalized = normalizeVietnamesePhone(item);
        if (normalized) normalizedPhones.push(normalized);
      }

      const matchedUsers = await matchContactsByPhonesDb(uid, normalizedPhones);
      return res.json({ matches: matchedUsers });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể đối chiếu danh bạ.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/friends/lookup-invite', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const rawCode = String(req.body?.inviteCode ?? '').trim();
      if (!rawCode || rawCode.length < 4 || rawCode.length > 48) {
        return res.status(400).json({
          error: 'Vui lòng nhập Mã mời An Niên hợp lệ (ví dụ: AN-LAN82).',
        });
      }

      const result = await lookupUserByInviteCodeDb(uid, rawCode);
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tra cứu mã mời lúc này.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/friends/invite-code/rotate', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const result = await rotateFriendInviteCodeDb(uid);
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể đổi mã mời mới.';
      return res.status(500).json({ error: message });
    }
  });

  app.patch('/api/friends/privacy-mode', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const mode = String(req.body?.mode ?? '');
      if (
        !['balanced_greeting', 'invite_qr_only', 'family_verified_only'].includes(mode)
      ) {
        return res.status(400).json({ error: 'Mức riêng tư kết nối không hợp lệ.' });
      }
      const result = await updateConnectionPrivacyModeDb(
        uid,
        mode as 'balanced_greeting' | 'invite_qr_only' | 'family_verified_only'
      );
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể cập nhật mức riêng tư.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/friends/request', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const targetUid = String(req.body?.targetUid ?? '').trim();
      const relationLabel = String(req.body?.relationLabel ?? 'Người thân').trim();
      const introGreeting = String(req.body?.introGreeting ?? '').trim().slice(0, 180);
      const rawChannel = String(req.body?.connectionChannel ?? 'phone_greeting');
      const connectionChannel = (
        ['invite_code', 'qr_scan', 'phone_greeting'].includes(rawChannel)
          ? rawChannel
          : 'phone_greeting'
      ) as 'invite_code' | 'qr_scan' | 'phone_greeting';

      if (!targetUid) {
        return res.status(400).json({ error: 'Thiếu thông tin người nhận lời mời.' });
      }

      const result = await createFriendRequestDb(
        uid,
        targetUid,
        relationLabel,
        introGreeting,
        connectionChannel
      );
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      const overview = await getFriendConnectionsOverviewDb(uid);
      return res.json({ ...result, overview });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể gửi lời mời kết bạn.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/friends/:id/respond', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const connectionId = Number(req.params.id);
      const action = String(req.body?.action ?? '');
      if (
        !Number.isInteger(connectionId) ||
        connectionId <= 0 ||
        !['accept', 'decline', 'cancel', 'remove'].includes(action)
      ) {
        return res.status(400).json({ error: 'Yêu cầu cập nhật kết nối không hợp lệ.' });
      }

      const result = await respondToFriendConnectionDb(
        uid,
        connectionId,
        action as 'accept' | 'decline' | 'cancel' | 'remove'
      );
      if (!result.ok) {
        return res.status(403).json({ error: result.error });
      }
      const overview = await getFriendConnectionsOverviewDb(uid);
      return res.json({ ok: true, overview });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể cập nhật kết nối.';
      return res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Safe Same-Age Peer Connections (Ẩn tìm kiếm lạ · QR · Family · Admin)
  // ---------------------------------------------------------------------------
  app.get('/api/peers', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@annhien.app`;
      await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);
      const overview = await getSafePeerOverviewDb(uid);
      return res.json(overview);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tải danh sách Bạn đồng niên.';
      return res.status(500).json({ error: message });
    }
  });

  app.patch('/api/peers/privacy', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body ?? {};
      const overview = await updatePeerPrivacyDb(uid, {
        hideFromStrangerSearch:
          typeof body.hideFromStrangerSearch === 'boolean'
            ? body.hideFromStrangerSearch
            : undefined,
        peerArea: typeof body.peerArea === 'string' ? body.peerArea : undefined,
        peerHobbies: Array.isArray(body.peerHobbies) ? body.peerHobbies : undefined,
        rotateQrCode: Boolean(body.rotateQrCode),
      });
      return res.json({ ok: true, overview });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể cập nhật chế độ riêng tư.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/peers/pair-qr', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const qrCode = String(req.body?.qrCode ?? '').trim();
      if (!qrCode) {
        return res.status(400).json({ error: 'Vui lòng quét hoặc nhập mã QR gặp mặt.' });
      }
      const result = await pairPeerByQrDb(uid, qrCode);
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể ghép bạn bằng mã QR.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/peers/:id/messages', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body ?? {};
      const result = await sendPeerMessageDb(uid, String(req.params.id), {
        senderName: String(body.senderName || req.user!.name || 'Người cao tuổi'),
        textContent: String(body.textContent || ''),
        isVoice: body.isVoice !== false,
        voiceDurationSec: Number(body.voiceDurationSec || 4),
      });
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể gửi lời chào thoại.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/peers/suggestions', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body ?? {};
      const peerId = String(body.peerId ?? '').trim();
      const name = String(body.name ?? '').trim();
      if (!peerId || !name) {
        return res.status(400).json({ error: 'Thiếu thông tin bạn đồng niên gợi ý.' });
      }
      const result = await createFamilyPeerSuggestionDb(uid, {
        peerId,
        name,
        age: Number(body.age || 72),
        area: String(body.area || 'Quận 3, TP.HCM'),
        hobbies: Array.isArray(body.hobbies) ? body.hobbies : ['Cờ tướng', 'Dưỡng sinh'],
        suggestedByName: String(body.suggestedByName || req.user!.name || 'Gia đình'),
        note: String(body.note || ''),
      });
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể gửi gợi ý bạn đồng niên.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/peers/suggestions/:id/respond', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const idNum = Number(req.params.id);
      const action = String(req.body?.action ?? '');
      if (!Number.isInteger(idNum) || idNum <= 0 || !['accept', 'dismiss'].includes(action)) {
        return res.status(400).json({ error: 'Thao tác gợi ý không hợp lệ.' });
      }
      const result = await respondPeerSuggestionDb(
        uid,
        idNum,
        action as 'accept' | 'dismiss'
      );
      if (!result.ok) {
        return res.status(404).json({ error: result.error });
      }
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể xử lý gợi ý bạn đồng niên.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/peers/:id/family-review', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const idNum = Number(req.params.id);
      const decision = String(req.body?.decision ?? '');
      if (
        !Number.isInteger(idNum) ||
        idNum <= 0 ||
        !['family_verified', 'blocked'].includes(decision)
      ) {
        return res.status(400).json({ error: 'Trạng thái bảo vệ gia đình không hợp lệ.' });
      }
      const result = await reviewPeerFriendByFamilyDb(
        uid,
        idNum,
        decision as 'family_verified' | 'blocked'
      );
      if (!result.ok) {
        return res.status(404).json({ error: result.error });
      }
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể cập nhật trạng thái bảo vệ.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/safety-reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const body = req.body ?? {};
      const targetPeerId = String(body.targetPeerId ?? '').trim();
      const targetName = String(body.targetName ?? '').trim();
      const reason = String(body.reason ?? '').trim();
      if (!targetPeerId || !targetName || !reason) {
        return res.status(400).json({ error: 'Vui lòng chọn đầy đủ lý do báo cáo bất thường.' });
      }
      const result = await createSafetyReportDb(uid, {
        targetPeerId,
        targetName,
        targetArea: typeof body.targetArea === 'string' ? body.targetArea : 'TP.HCM',
        reportedByRole: body.reportedByRole === 'senior' ? 'senior' : 'family',
        reportedByName: String(body.reportedByName || 'Thành viên gia đình'),
        reason,
        details: String(body.details || reason),
        blockImmediately: body.blockImmediately !== false,
      });
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể gửi báo cáo bất thường.';
      return res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/admin/safety-reports/:id/resolve',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const uid = req.user!.uid;
        const idNum = Number(req.params.id);
        const decision = String(req.body?.decision ?? '');
        if (
          !Number.isInteger(idNum) ||
          idNum <= 0 ||
          !['blocked', 'dismissed'].includes(decision)
        ) {
          return res.status(400).json({ error: 'Quyết định xử lý báo cáo không hợp lệ.' });
        }
        const result = await resolveSafetyReportByAdminDb(
          uid,
          idNum,
          decision as 'blocked' | 'dismissed',
          typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined
        );
        if (!result.ok) {
          return res.status(404).json({ error: result.error });
        }
        return res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Không thể xử lý báo cáo bất thường.';
        return res.status(500).json({ error: message });
      }
    }
  );

  app.patch(
    '/api/admin/peer-verification/:peerId',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const uid = req.user!.uid;
        const peerId = String(req.params.peerId ?? '').trim();
        const status = String(req.body?.status ?? '');
        if (!peerId || !['verified', 'pending', 'blocked'].includes(status)) {
          return res.status(400).json({ error: 'Trạng thái xác minh không hợp lệ.' });
        }
        const result = await updatePeerVerificationByAdminDb(
          uid,
          peerId,
          status as 'verified' | 'pending' | 'blocked'
        );
        return res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error
            ? error.message
            : 'Không thể cập nhật trạng thái xác minh.';
        return res.status(500).json({ error: message });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Real-User Account Role & Server-Verified Admin PIN Routes
  // ---------------------------------------------------------------------------
  app.get('/api/admin/pin-status', async (_req, res) => {
    try {
      const settings = await getAdminSecuritySettingsDb();
      if (settings?.adminPinHash && settings?.adminPinSalt) {
        return res.json({ configured: true, source: 'db' });
      }
      const envPin = (process.env.ADMIN_PIN || '').trim();
      if (envPin.length > 0) {
        return res.json({ configured: true, source: 'env' });
      }
      return res.json({ configured: false, source: 'none' });
    } catch (error) {
      console.error('Admin pin-status error:', error);
      return res.status(500).json({ error: 'Không thể kiểm tra trạng thái mã PIN Quản trị.' });
    }
  });

  app.post('/api/admin/pin-setup', requireAuth, async (req: AuthRequest, res) => {
    try {
      const existing = await getAdminSecuritySettingsDb();
      if (existing?.adminPinHash) {
        return res.status(409).json({
          error: 'Mã PIN Quản trị đã được thiết lập trước đó. Vui lòng nhập mã PIN để mở khóa.',
        });
      }
      const envPin = (process.env.ADMIN_PIN || '').trim();
      if (envPin.length > 0) {
        return res.status(409).json({
          error: 'Mã PIN Quản trị đã được thiết lập từ cấu hình bảo mật máy chủ.',
        });
      }

      const pin = String(req.body?.pin || '').trim();
      if (!/^\d{6}$/.test(pin)) {
        return res.status(400).json({ error: 'Mã PIN Quản trị phải gồm đúng 6 chữ số.' });
      }

      const salt = crypto.randomBytes(16).toString('hex');
      const hash = hashPinScrypt(pin, salt);
      const claimed = await claimAdminPinHashDb(
        hash,
        salt,
        req.user!.email || req.user!.uid
      );
      if (!claimed) {
        return res.status(409).json({
          error: 'Mã PIN Quản trị vừa được thiết lập. Vui lòng nhập mã PIN để xác thực.',
        });
      }

      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@annhien.app`;
      await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);
      await updateAccountRoleDb(uid, 'admin');
      const adminToken = signAdminToken(uid);
      return res.json({ ok: true, adminToken, accountRole: 'admin' });
    } catch (error: unknown) {
      console.error('Admin pin-setup error:', error);
      const message =
        error instanceof Error ? error.message : 'Không thể thiết lập mã PIN Quản trị.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/admin/pin-verify', requireAuth, async (req: AuthRequest, res) => {
    try {
      const uid = req.user!.uid;
      const now = Date.now();
      const attempt = pinAttempts.get(uid);
      if (attempt && attempt.blockedUntil > now) {
        const waitSec = Math.ceil((attempt.blockedUntil - now) / 1000);
        return res.status(429).json({
          error: `Nhập sai quá nhiều lần. Vui lòng thử lại sau ${waitSec} giây.`,
        });
      }

      const pin = String(req.body?.pin || '').trim();
      if (!/^\d{6}$/.test(pin)) {
        return res.status(400).json({ error: 'Vui lòng nhập đủ 6 chữ số mã PIN.' });
      }

      let valid = false;
      const settings = await getAdminSecuritySettingsDb();
      if (settings?.adminPinHash && settings?.adminPinSalt) {
        const computed = hashPinScrypt(pin, settings.adminPinSalt);
        const bufA = Buffer.from(computed, 'hex');
        const bufB = Buffer.from(settings.adminPinHash, 'hex');
        valid = bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
      } else {
        const envPin = (process.env.ADMIN_PIN || '').trim();
        if (envPin.length > 0) {
          valid = safeCompareStrings(pin, envPin);
        } else {
          return res.status(400).json({
            error: 'Chưa có mã PIN Quản trị nào được thiết lập. Vui lòng tạo mã PIN lần đầu.',
            needsSetup: true,
          });
        }
      }

      if (!valid) {
        const nextCount = (attempt?.count ?? 0) + 1;
        pinAttempts.set(uid, {
          count: nextCount,
          blockedUntil: nextCount >= 5 ? now + 10 * 60 * 1000 : 0,
        });
        return res.status(401).json({
          error:
            nextCount >= 5
              ? 'Mã PIN không đúng (đã khóa tạm 10 phút để bảo vệ tài khoản).'
              : `Mã PIN Quản trị không chính xác (còn ${5 - nextCount} lần thử).`,
        });
      }

      pinAttempts.delete(uid);
      if (req.body?.persistRole !== false) {
        const email = req.user!.email || `${uid}@annhien.app`;
        await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);
        await updateAccountRoleDb(uid, 'admin');
      }
      const adminToken = signAdminToken(uid);
      return res.json({ ok: true, adminToken, accountRole: 'admin' });
    } catch (error) {
      console.error('Admin pin-verify error:', error);
      return res.status(500).json({ error: 'Lỗi xác thực mã PIN Quản trị. Vui lòng thử lại.' });
    }
  });

  app.patch('/api/account/role', requireAuth, async (req: AuthRequest, res) => {
    try {
      const role = String(req.body?.role || '');
      if (!['senior', 'family', 'volunteer', 'admin'].includes(role)) {
        return res.status(400).json({ error: 'Vai trò tài khoản không hợp lệ.' });
      }
      const uid = req.user!.uid;
      const email = req.user!.email || `${uid}@annhien.app`;
      await getOrCreateUser(uid, email, req.user!.name, req.user!.picture);
      await updateAccountRoleDb(uid, role);
      return res.json({ ok: true, accountRole: role });
    } catch (error: unknown) {
      console.error('Update account role error:', error);
      const message =
        error instanceof Error ? error.message : 'Không thể cập nhật vai trò tài khoản.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/locket', requireAuth, async (req: AuthRequest, res) => {
    try {
      const {
        imageUrl,
        caption,
        senderName,
        senderRelation,
        senderAvatar,
        createdAtLabel,
        voiceAudioDataUrl,
        voiceDurationSec,
      } = req.body ?? {};
      const safeVoiceAudio =
        typeof voiceAudioDataUrl === 'string' &&
        voiceAudioDataUrl.startsWith('data:audio/') &&
        voiceAudioDataUrl.length <= 4_500_000
          ? voiceAudioDataUrl
          : null;
      const safeVoiceDuration = safeVoiceAudio
        ? Math.max(1, Math.min(180, Math.round(Number(voiceDurationSec || 3))))
        : null;
      const fallbackSenderName = req.user!.name || 'Thành viên gia đình';
      const cleanCaption =
        typeof caption === 'string' && caption.trim()
          ? caption.trim().slice(0, 600)
          : safeVoiceAudio
            ? `Lời nhắn thoại từ ${String(senderName || fallbackSenderName).slice(0, 80)}`
            : '';

      if (!cleanCaption) {
        return res.status(400).json({ error: 'Thiếu nội dung lời nhắn hoặc voice Locket.' });
      }
      const row = await insertLocketPostDb(req.user!.uid, {
        imageUrl: String(imageUrl || ''),
        caption: cleanCaption,
        senderName: String(senderName || fallbackSenderName).slice(0, 80),
        senderRelation: String(senderRelation || 'Gia đình').slice(0, 80),
        senderAvatar: String(senderAvatar || ''),
        createdAtLabel: String(createdAtLabel || 'Vừa xong').slice(0, 40),
        voiceAudioDataUrl: safeVoiceAudio,
        voiceDurationSec: safeVoiceDuration,
      });
      res.json({ id: String(row.id) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi lưu Locket.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/locket-replies', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { locketPostId, senderName, transcript, durationSec, createdAtLabel } =
        req.body ?? {};
      if (!locketPostId || !transcript || typeof transcript !== 'string') {
        return res.status(400).json({ error: 'Thiếu nội dung tin nhắn thoại.' });
      }
      const row = await insertLocketReplyDb(req.user!.uid, {
        locketPostId: String(locketPostId),
        senderName: String(senderName || req.user!.name || 'Người cao tuổi').slice(0, 60),
        transcript: transcript.trim().slice(0, 600),
        durationSec: Math.max(1, Math.min(120, Number(durationSec || 4))),
        createdAtLabel: String(createdAtLabel || 'Vừa xong').slice(0, 40),
      });
      res.json({ id: String(row.id) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi lưu phản hồi thoại.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/reminders', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { time, title, note, category, addedBy } = req.body ?? {};
      if (!title || typeof title !== 'string') {
        return res.status(400).json({ error: 'Thiếu nội dung lịch nhắc.' });
      }
      const row = await insertReminderDb(req.user!.uid, {
        time: String(time || '14:00').slice(0, 10),
        title: title.trim().slice(0, 200),
        note: note ? String(note).trim().slice(0, 240) : undefined,
        category: String(category || 'medicine'),
        addedBy: String(addedBy || req.user!.name || 'Gia đình'),
      });
      res.json({ id: String(row.id) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi thêm lịch nhắc.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/reminders/:id/complete', requireAuth, async (req: AuthRequest, res) => {
    try {
      const idNum = Number(req.params.id);
      if (Number.isNaN(idNum)) {
        return res.status(400).json({ error: 'Mã lịch nhắc không hợp lệ.' });
      }
      const completedAt = String(req.body?.completedAt || 'Vừa xong').slice(0, 20);
      await completeReminderDb(req.user!.uid, idNum, completedAt);
      res.json({ ok: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi cập nhật nhắc việc.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/shifts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const durationHours = normalizeSessionDuration(body.durationHours);
      const isFreeQuota = Boolean(body.isFreeWeeklyQuota);

      if (isFreeQuota) {
        if (durationHours > PRICING_CONFIG.weeklyFreeSeniorHours) {
          return res.status(400).json({
            error: `Suất ưu đãi miễn phí tuần tối đa ${PRICING_CONFIG.weeklyFreeSeniorHours} giờ. Vui lòng chọn 1 giờ hoặc 2 giờ.`,
          });
        }
        const weeklyState = await getUserWeeklyStateDb(req.user!.uid);
        if (
          weeklyState.weeklyFreeHoursUsed + durationHours >
          PRICING_CONFIG.weeklyFreeSeniorHours
        ) {
          const remaining = Math.max(
            0,
            PRICING_CONFIG.weeklyFreeSeniorHours - weeklyState.weeklyFreeHoursUsed
          );
          return res.status(400).json({
            error:
              remaining > 0
                ? `Gia đình chỉ còn ${remaining} giờ miễn phí trong tuần này. Vui lòng chọn ca ${remaining} giờ hoặc chuyển sang ca trả phí.`
                : 'Gia đình đã sử dụng hết suất ưu đãi 2 giờ miễn phí trong tuần này.',
          });
        }
      }

      // Authoritative server-side pricing calculation (120k/h · 5-tier CTV commission: Bronze 60% -> Diamond 30% · +2k BH/buổi)
      const bookedCompanionId = String(body.companionId || 'ctv-minh-anh').slice(0, 60);
      const companionTier =
        bookedCompanionId === 'ctv-minh-anh'
          ? await getVolunteerTierMetricsDb(req.user!.uid)
          : getCompanionTierEvaluation(bookedCompanionId);
      const pricing = calculateSessionPricing(
        durationHours,
        1,
        isFreeQuota,
        companionTier.currentTier.platformCommissionRate
      );

      const row = await insertShiftDb(req.user!.uid, {
        elderName: String(body.elderName || 'Người thân trong gia đình').slice(0, 80),
        elderAge: Number(body.elderAge || 72),
        district: String(body.district || 'TP.HCM').slice(0, 80),
        address: String(body.address || 'Địa chỉ gia đình').slice(0, 180),
        dateLabel: String(body.dateLabel || 'Ngày mai').slice(0, 40),
        timeRange: String(body.timeRange || '15:00 - 17:00').slice(0, 40),
        compensation: pricing.companionPayoutPerSession,
        activities: Array.isArray(body.activities)
          ? body.activities.slice(0, 10).map((a: unknown) => String(a).slice(0, 80))
          : ['Trò chuyện'],
        notes: String(body.notes || '').slice(0, 400),
        companionId: String(body.companionId || 'ctv-minh-anh').slice(0, 60),
        status: String(body.status || 'upcoming').slice(0, 30),
        shiftType: isFreeQuota ? 'community' : 'paid',
        isFreeWeeklyQuota: isFreeQuota,
        durationHours: pricing.durationHours,
        packageName: isFreeQuota
          ? `Suất ưu đãi ${pricing.durationHours}h miễn phí/tuần`
          : body.packageName
            ? String(body.packageName).slice(0, 80)
            : undefined,
        insuranceFee: pricing.insuranceFeePerSession,
        familyTotalPaid: pricing.familyTotalPerSession,
        platformCommission: pricing.platformCommissionPerSession,
        familyPolicyAccepted: Boolean(body.familyPolicyAccepted ?? true),
        volunteerPolicyAccepted: Boolean(body.volunteerPolicyAccepted ?? false),
        paymentStatus: isFreeQuota
          ? 'verified'
          : body.paymentStatus === 'verified'
            ? 'verified'
            : 'pending_verification',
        paymentCode: body.paymentCode ? String(body.paymentCode).slice(0, 40) : undefined,
      });

      if (isFreeQuota) {
        await incrementWeeklyFreeHoursDb(req.user!.uid, pricing.durationHours);
      }

      res.json({ id: String(row.id) });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi đặt lịch Bạn đồng hành.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/shifts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const idNum = Number(req.params.id);
      if (Number.isNaN(idNum)) {
        return res.status(400).json({ error: 'Mã ca đồng hành không hợp lệ.' });
      }
      const {
        status,
        checkedInAt,
        checkedOutAt,
        checkinLat,
        checkinLng,
        checkinAccuracyM,
        checkinDistanceM,
        volunteerPolicyAccepted,
        paymentStatus,
      } = req.body ?? {};

      // Equal-treatment policy: CTVs accept any available shift freely without seeing free/paid tags.
      // The first 3 hours completed each week are automatically allocated to weekly community hours on report submission.

      const latNum = Number(checkinLat);
      const lngNum = Number(checkinLng);
      const hasValidCoords =
        checkinLat !== undefined &&
        checkinLng !== undefined &&
        Number.isFinite(latNum) &&
        Number.isFinite(lngNum) &&
        latNum >= -90 &&
        latNum <= 90 &&
        lngNum >= -180 &&
        lngNum <= 180;

      const accNum = Number(checkinAccuracyM);
      const distNum = Number(checkinDistanceM);

      await updateShiftDb(req.user!.uid, idNum, {
        ...(status ? { status: String(status).slice(0, 30) } : {}),
        ...(checkedInAt ? { checkedInAt: String(checkedInAt).slice(0, 40) } : {}),
        ...(checkedOutAt ? { checkedOutAt: String(checkedOutAt).slice(0, 40) } : {}),
        ...(hasValidCoords
          ? {
              checkinLat: latNum.toFixed(6),
              checkinLng: lngNum.toFixed(6),
              ...(Number.isFinite(accNum) && accNum >= 0 && accNum <= 50000
                ? { checkinAccuracyM: Math.round(accNum) }
                : {}),
              ...(Number.isFinite(distNum) && distNum >= 0 && distNum <= 500000
                ? { checkinDistanceM: Math.round(distNum) }
                : {}),
            }
          : {}),
        ...(typeof volunteerPolicyAccepted === 'boolean'
          ? { volunteerPolicyAccepted }
          : {}),
        ...(paymentStatus === 'verified' || paymentStatus === 'pending_verification'
          ? { paymentStatus }
          : {}),
      });
      res.json({ ok: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi cập nhật ca.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/payments', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const isFreeQuota =
        body.paymentMode === 'free_weekly_quota' ||
        body.method === 'free_weekly_quota';
      const paymentMode = isFreeQuota
        ? 'free_weekly_quota'
        : body.paymentMode === 'monthly_package'
          ? 'monthly_package'
          : 'single_session';
      const rawSessions = Number(body.sessionsCount || 1);
      const sessionsCount =
        paymentMode === 'monthly_package'
          ? rawSessions === 12
            ? 12
            : 8
          : 1;
      const requestedDuration = normalizeSessionDuration(body.durationHours);
      const durationHours =
        isFreeQuota && requestedDuration > PRICING_CONFIG.weeklyFreeSeniorHours
          ? (PRICING_CONFIG.weeklyFreeSeniorHours as 1 | 2 | 3)
          : requestedDuration;

      // Authoritative server-side pricing calculation (120k/h × 1h|2h|3h, 5-tier CTV split 60%->30%, +2k mini insurance/session)
      // Free weekly quota: 0đ family payment, platform sponsors 2.000đ mini insurance
      const payCompanionId = String(body.companionId || 'ctv-minh-anh').slice(0, 60);
      const payCompanionTier =
        payCompanionId === 'ctv-minh-anh'
          ? await getVolunteerTierMetricsDb(req.user!.uid)
          : getCompanionTierEvaluation(payCompanionId);
      const pricing = calculateSessionPricing(
        durationHours,
        sessionsCount,
        isFreeQuota,
        payCompanionTier.currentTier.platformCommissionRate
      );

      const paymentCode = String(
        body.paymentCode ||
          `${isFreeQuota ? 'FREE' : 'AN26'}-${Date.now().toString().slice(-4)}`
      )
        .replace(/[^A-Za-z0-9-]/g, '')
        .slice(0, 24);
      if (!paymentCode) {
        return res.status(400).json({ error: 'Mã giao dịch thanh toán không hợp lệ.' });
      }

      const createdAtLabel = String(body.createdAt || 'Vừa xong').slice(0, 40);
      const row = await insertPaymentTransactionDb(req.user!.uid, {
        paymentCode,
        shiftId: body.shiftId ? String(body.shiftId).slice(0, 60) : undefined,
        elderName: String(body.elderName || 'Ông Mai Thái Sơn').slice(0, 80),
        companionId: String(body.companionId || 'ctv-minh-anh').slice(0, 60),
        companionName: String(body.companionName || 'Nguyễn Minh Anh').slice(0, 80),
        packageName: isFreeQuota
          ? `Suất ưu đãi ${pricing.durationHours}h miễn phí/tuần`
          : String(body.packageName || 'Combo 8 buổi/tháng').slice(0, 80),
        paymentMode,
        sessionsCount,
        serviceAmount: pricing.serviceAmount,
        insuranceAmount: pricing.insuranceAmount,
        platformCommission: pricing.platformCommission,
        companionPayout: pricing.companionPayout,
        totalAmount: pricing.totalAmount,
        method: isFreeQuota ? 'free_weekly_quota' : 'vietqr',
        status: isFreeQuota ? 'verified' : 'pending_verification',
        verifiedAtLabel: isFreeQuota ? createdAtLabel : undefined,
        createdAtLabel,
      });

      res.json({ id: String(row.id) });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể lưu giao dịch thanh toán QR.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/payments/:id/verify', requireAuth, async (req: AuthRequest, res) => {
    try {
      const idNum = Number(req.params.id);
      if (Number.isNaN(idNum)) {
        return res.status(400).json({ error: 'Mã giao dịch không hợp lệ.' });
      }
      const verifiedAtLabel = String(req.body?.verifiedAt || 'Vừa xong').slice(0, 40);
      const updated = await verifyPaymentTransactionDb(
        req.user!.uid,
        idNum,
        verifiedAtLabel
      );
      if (!updated) {
        return res.status(404).json({ error: 'Không tìm thấy giao dịch cần đối soát.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Lỗi xác nhận đối soát thanh toán.';
      res.status(500).json({ error: message });
    }
  });

  app.get('/api/wallet/summary', requireAuth, async (req: AuthRequest, res) => {
    try {
      const summary = await getVolunteerWalletSummaryDb(req.user!.uid);
      res.json(summary);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tải thông tin ví thu nhập.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/payouts', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const amount = Math.round(Number(body.amount || 0));
      const bankName = String(body.bankName || '').trim().slice(0, 60);
      const accountNumber = String(body.accountNumber || '')
        .replace(/\s+/g, '')
        .slice(0, 24);
      const accountHolder = String(body.accountHolder || '')
        .trim()
        .toUpperCase()
        .slice(0, 80);

      if (
        !bankName ||
        !/^\d{6,24}$/.test(accountNumber) ||
        accountHolder.length < 2
      ) {
        return res
          .status(400)
          .json({
            error:
              'Vui lòng nhập đầy đủ ngân hàng, số tài khoản hợp lệ (6-24 chữ số) và tên chủ tài khoản.',
          });
      }
      if (!Number.isFinite(amount) || amount < 50_000) {
        return res
          .status(400)
          .json({ error: 'Số tiền rút tối thiểu là 50.000đ.' });
      }

      const availableBalance = await getVolunteerAvailableBalanceDb(req.user!.uid);
      if (amount > availableBalance) {
        return res
          .status(400)
          .json({ error: 'Số tiền yêu cầu vượt quá số dư khả dụng trong ví.' });
      }

      const now = new Date();
      const yyyymmdd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
        now.getDate()
      ).padStart(2, '0')}`;
      const randSuffix = String(Math.floor(1000 + Math.random() * 9000));
      const referenceCode = `ANP-${yyyymmdd}-${randSuffix}`;

      const row = await insertPayoutRequestDb(req.user!.uid, {
        companionId: String(body.companionId || 'ctv-minh-anh').slice(0, 60),
        companionName: String(body.companionName || 'Nguyễn Minh Anh').slice(0, 80),
        bankName,
        accountNumber,
        accountHolder,
        amount,
        referenceCode,
        createdAtLabel: String(body.createdAt || 'Vừa xong').slice(0, 40),
      });

      res.json({
        id: String(row.id),
        referenceCode,
        status: 'pending',
        remainingBalance: Math.max(0, availableBalance - amount),
      });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tạo yêu cầu rút tiền.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/payouts/:id/status', requireAuth, async (req: AuthRequest, res) => {
    try {
      const idNum = Number(req.params.id);
      if (Number.isNaN(idNum)) {
        return res.status(400).json({ error: 'Mã yêu cầu rút tiền không hợp lệ.' });
      }
      const { status, referenceCode, note, processedAt } = req.body ?? {};
      if (status !== 'paid' && status !== 'rejected') {
        return res.status(400).json({ error: 'Trạng thái duyệt chi không hợp lệ.' });
      }

      const updated = await updatePayoutStatusDb(req.user!.uid, idNum, {
        status,
        referenceCode: referenceCode ? String(referenceCode).slice(0, 40) : undefined,
        note: note ? String(note).trim().slice(0, 240) : undefined,
        processedAtLabel: String(processedAt || 'Vừa xong').slice(0, 40),
      });
      if (!updated) {
        return res.status(404).json({ error: 'Không tìm thấy yêu cầu rút tiền.' });
      }
      res.json({ ok: true });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể xử lý yêu cầu rút tiền.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/reports', requireAuth, async (req: AuthRequest, res) => {
    try {
      const body = req.body ?? {};
      const result = await insertReportAndIncrementHoursDb(req.user!.uid, {
        shiftId: String(body.shiftId || ''),
        companionName: String(body.companionName || 'Nguyễn Minh Anh'),
        companionAvatar: String(body.companionAvatar || ''),
        elderName: String(body.elderName || 'Ông Mai Thái Sơn'),
        mood: String(body.mood || 'happy'),
        completedActivities: Array.isArray(body.completedActivities)
          ? body.completedActivities
          : [],
        note: String(body.note || '').slice(0, 1000),
        submittedAt: String(body.submittedAt || 'Vừa xong'),
        durationHours: Number(body.durationHours || 2),
        newTotalHours: Number(body.newTotalHours || 48),
        shiftType: body.shiftType === 'community' ? 'community' : 'paid',
      });
      res.json({
        id: String(result.row.id),
        weeklyCommunityHours: result.weeklyCommunityHours,
        creditedCommunityHours: result.creditedCommunityHours,
        creditedPaidHours: result.creditedPaidHours,
        settledCompensation: result.settledCompensation,
      });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi lưu báo cáo.';
      res.status(500).json({ error: message });
    }
  });

  app.patch('/api/reports/:id/review', requireAuth, async (req: AuthRequest, res) => {
    try {
      const idNum = Number(req.params.id);
      if (Number.isNaN(idNum)) {
        return res.status(400).json({ error: 'Mã báo cáo không hợp lệ.' });
      }
      const {
        familyRating,
        familyThankYou,
        familyRatingReason,
        preferredRebook,
        preferredCompanionId,
      } = req.body ?? {};
      const ratingNum = Math.max(1, Math.min(5, Number(familyRating || 5)));
      const cleanReason = familyRatingReason
        ? String(familyRatingReason).trim().slice(0, 180)
        : '';
      if (ratingNum <= 3 && !cleanReason) {
        return res.status(400).json({
          error: 'Vui lòng chọn lý do cụ thể khi đánh giá từ 1 đến 3 sao để hệ thống hỗ trợ công bằng.',
        });
      }
      await saveReportReviewDb(req.user!.uid, idNum, {
        familyRating: ratingNum,
        familyThankYou: familyThankYou
          ? String(familyThankYou).trim().slice(0, 400)
          : undefined,
        familyRatingReason: cleanReason || undefined,
        preferredRebook: Boolean(preferredRebook),
        preferredCompanionId: preferredCompanionId
          ? String(preferredCompanionId)
          : undefined,
      });
      res.json({ ok: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi lưu đánh giá.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // CTV Fair-Rating Protection & Two-Way Recheck Routes (CTV · Family · Admin)
  // ---------------------------------------------------------------------------
  app.get('/api/rating-disputes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const items = await listRatingDisputesDb(req.user!.uid);
      return res.json({ ratingDisputes: items });
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể tải danh sách rà soát đánh giá.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/rating-disputes', requireAuth, async (req: AuthRequest, res) => {
    try {
      const reportId = String(req.body?.reportId ?? '').trim();
      const ctvExplanation = String(req.body?.ctvExplanation ?? '').trim();
      if (!reportId || ctvExplanation.length < 8) {
        return res.status(400).json({
          error: 'Vui lòng nhập giải trình ngắn gọn (tối thiểu 8 ký tự) để Admin đối chiếu.',
        });
      }
      const additionalEvidenceTypes = Array.isArray(req.body?.additionalEvidenceTypes)
        ? req.body.additionalEvidenceTypes
            .map((v: unknown) => String(v ?? '').trim().slice(0, 80))
            .filter(Boolean)
            .slice(0, 4)
        : undefined;
      const additionalEvidenceNote =
        typeof req.body?.additionalEvidenceNote === 'string'
          ? req.body.additionalEvidenceNote.trim().slice(0, 300)
          : undefined;
      const rawPhoto =
        typeof req.body?.evidencePhotoUrl === 'string'
          ? req.body.evidencePhotoUrl.trim()
          : '';
      if (
        rawPhoto &&
        (rawPhoto.length > 450000 ||
          !/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rawPhoto))
      ) {
        return res.status(400).json({
          error: 'Ảnh bằng chứng không hợp lệ hoặc vượt quá dung lượng cho phép.',
        });
      }
      const evidencePhotoCaption =
        rawPhoto && typeof req.body?.evidencePhotoCaption === 'string'
          ? req.body.evidencePhotoCaption.trim().slice(0, 120)
          : undefined;

      const result = await createRatingDisputeDb(req.user!.uid, {
        reportId,
        ctvExplanation,
        additionalEvidenceTypes,
        additionalEvidenceNote,
        evidencePhotoUrl: rawPhoto || undefined,
        evidencePhotoCaption,
      });
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      return res.json(result);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Không thể gửi yêu cầu xem xét lại đánh giá.';
      return res.status(500).json({ error: message });
    }
  });

  app.post(
    '/api/rating-disputes/:id/recheck',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const idNum = Number(req.params.id);
        if (!Number.isInteger(idNum) || idNum <= 0) {
          return res.status(400).json({ error: 'Mã hồ sơ không hợp lệ.' });
        }
        const adminNote =
          typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined;
        const result = await triggerDisputeTwoWayRecheckDb(
          req.user!.uid,
          idNum,
          adminNote
        );
        if (!result.ok) {
          return res.status(404).json({ error: result.error });
        }
        return res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Không thể mở bước xác minh lại 2 chiều.';
        return res.status(500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/rating-disputes/:id/family-recheck',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const idNum = Number(req.params.id);
        const decision = String(req.body?.decision ?? '');
        if (
          !Number.isInteger(idNum) ||
          idNum <= 0 ||
          !['adjusted_mistake', 'confirmed_original'].includes(decision)
        ) {
          return res.status(400).json({ error: 'Lựa chọn xác minh từ gia đình không hợp lệ.' });
        }
        const proposedRating =
          req.body?.proposedRating != null ? Number(req.body.proposedRating) : undefined;
        const result = await submitFamilyRecheckDb(req.user!.uid, idNum, {
          decision: decision as 'adjusted_mistake' | 'confirmed_original',
          proposedRating,
          note: typeof req.body?.note === 'string' ? req.body.note : undefined,
        });
        if (!result.ok) {
          return res.status(404).json({ error: result.error });
        }
        return res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Không thể gửi phản hồi xác minh gia đình.';
        return res.status(500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/rating-disputes/:id/ctv-recheck',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const idNum = Number(req.params.id);
        if (!Number.isInteger(idNum) || idNum <= 0) {
          return res.status(400).json({ error: 'Mã hồ sơ không hợp lệ.' });
        }
        const note = String(req.body?.note ?? '').trim();
        const result = await submitCtvRecheckDb(req.user!.uid, idNum, note);
        if (!result.ok) {
          return res.status(404).json({ error: result.error });
        }
        return res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Không thể gửi xác nhận lại từ CTV.';
        return res.status(500).json({ error: message });
      }
    }
  );

  app.post(
    '/api/rating-disputes/:id/resolve',
    requireAuth,
    async (req: AuthRequest, res) => {
      try {
        const idNum = Number(req.params.id);
        const decision = String(req.body?.decision ?? '');
        if (
          !Number.isInteger(idNum) ||
          idNum <= 0 ||
          !['restored', 'adjusted', 'upheld'].includes(decision)
        ) {
          return res.status(400).json({ error: 'Quyết định chốt của Admin không hợp lệ.' });
        }
        const finalRating =
          req.body?.finalRating != null ? Number(req.body.finalRating) : undefined;
        const result = await resolveRatingDisputeByAdminDb(req.user!.uid, idNum, {
          decision: decision as 'restored' | 'adjusted' | 'upheld',
          finalRating,
          adminNote:
            typeof req.body?.adminNote === 'string' ? req.body.adminNote : undefined,
        });
        if (!result.ok) {
          return res.status(404).json({ error: result.error });
        }
        return res.json(result);
      } catch (error: unknown) {
        const message =
          error instanceof Error ? error.message : 'Không thể chốt kết quả rà soát đánh giá.';
        return res.status(500).json({ error: message });
      }
    }
  );

  app.post('/api/emergency', requireAuth, async (req: AuthRequest, res) => {
    try {
      const { active, triggeredAt, triggeredBy } = req.body ?? {};
      await updateEmergencyDb(
        req.user!.uid,
        Boolean(active),
        triggeredAt ? String(triggeredAt) : undefined,
        triggeredBy ? String(triggeredBy) : undefined
      );
      res.json({ ok: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi cập nhật SOS.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/sleep', requireAuth, async (req: AuthRequest, res) => {
    try {
      const sleepTracker = req.body?.sleepTracker;
      if (!sleepTracker || !Array.isArray(sleepTracker.history)) {
        return res.status(400).json({ error: 'Dữ liệu giấc ngủ không hợp lệ.' });
      }
      await saveSleepDataDb(req.user!.uid, sleepTracker);
      res.json({ ok: true });
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi lưu dữ liệu giấc ngủ.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/reset', requireAuth, async (req: AuthRequest, res) => {
    try {
      await resetUserDataDb(req.user!.uid);
      const state = await getFullUserState(req.user!.uid);
      res.json(state);
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Lỗi khôi phục dữ liệu mẫu.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Server-Side Gemini AI Weekly Summary for Family (gemini-4-hydrogen)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/weekly-summary', async (req, res) => {
    try {
      const { reminders, reports, locketPosts, sleepTracker } = req.body ?? {};
      const ai = getGeminiClient();

      const remList = Array.isArray(reminders) ? reminders : [];
      const repList = Array.isArray(reports) ? reports : [];
      const locketList = Array.isArray(locketPosts) ? locketPosts : [];
      const sleepHistory = Array.isArray(sleepTracker?.history) ? sleepTracker.history : [];
      const avgSleepMin =
        sleepHistory.length > 0
          ? Math.round(
              sleepHistory.reduce(
                (acc: number, item: { durationMinutes?: number }) =>
                  acc + Number(item?.durationMinutes || 0),
                0
              ) / sleepHistory.length
            )
          : 452;
      const avgSleepLabel = `${Math.floor(avgSleepMin / 60)} giờ ${avgSleepMin % 60} phút`;
      const sleepStatusText = sleepTracker?.isSleeping
        ? 'hiện đang ngủ'
        : 'đã thức dậy';

      const completedCount = remList.filter((r: { completed?: boolean }) => r?.completed).length;
      const adherencePct =
        remList.length > 0 ? Math.round((completedCount / remList.length) * 100) : 100;

      const replyCount = locketList.reduce(
        (sum: number, p: { replies?: unknown[] }) =>
          sum + (Array.isArray(p?.replies) ? p.replies.length : 0),
        0
      );

      const prompt = `Tổng hợp bản tin Tóm tắt tuần ngắn gọn, ấm áp dành cho Anh Bửu về tình hình của Ông Mai Thái Sơn (74 tuổi, cao huyết áp nhẹ, sống tại Quận 3, TP.HCM) dựa trên dữ liệu thực tế sau:
- Tỷ lệ hoàn thành lịch uống thuốc & nhắc việc: ${completedCount}/${remList.length} (${adherencePct}%). Chi tiết: ${remList
        .map(
          (r: { time: string; title: string; completed: boolean; completedAt?: string }) =>
            `${r.time} ${r.title} (${r.completed ? `đã xong lúc ${r.completedAt || 'hôm nay'}` : 'chưa xong'})`
        )
        .join('; ')}.
- Báo cáo tinh thần từ Bạn đồng hành (${repList.length} buổi): ${repList
        .slice(0, 3)
        .map(
          (r: { companionName: string; mood: string; note: string; familyRating?: number }) =>
            `[${r.companionName} - Tâm trạng: ${r.mood}${r.familyRating ? ` - Đánh giá ${r.familyRating}★` : ''}] ${r.note}`
        )
        .join(' | ')}.
- Tương tác gia đình Locket: ${locketList.length} khoảnh khắc, Ông Sơn đã gửi ${replyCount} lời nhắn thoại phản hồi.
- Thời gian giấc ngủ 7 ngày gần nhất: trung bình ${avgSleepLabel}/đêm (trạng thái hiện tại: ${sleepStatusText}).

Hãy viết ngắn gọn, nhân văn, cụ thể theo đúng cấu trúc JSON.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Bạn là trợ lý chăm sóc gia đình của An Niên. Viết tiếng Việt tự nhiên, ấm áp, sang trọng, súc tích để hiển thị gọn đẹp trên màn hình điện thoại.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'Một câu tiêu đề ấm áp tóm tắt tuần của Ông Sơn (tối đa 14 từ).',
              },
              adherenceSummary: {
                type: Type.STRING,
                description: 'Nhận xét ngắn gọn về tỷ lệ uống thuốc và thói quen sinh hoạt (1-2 câu).',
              },
              moodHighlight: {
                type: Type.STRING,
                description: 'Điểm sáng về tinh thần qua các buổi đồng hành và kết nối Locket (1-2 câu).',
              },
              nextWeekTips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Đúng 3 gợi ý lịch sinh hoạt hoặc chăm sóc thực tế cho tuần tới (mỗi mục tối đa 18 từ).',
              },
            },
            required: ['headline', 'adherenceSummary', 'moodHighlight', 'nextWeekTips'],
          },
        },
      });

      const parsed = JSON.parse((response.text ?? '{}').trim());
      const generatedAt = new Date().toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });

      const summaryData = {
        headline: parsed.headline || 'Tuần an yên của Ông Sơn cùng gia đình',
        adherenceSummary:
          parsed.adherenceSummary ||
          `Ông Sơn đã hoàn thành ${completedCount}/${remList.length} lịch nhắc (${adherencePct}%).`,
        moodHighlight:
          parsed.moodHighlight ||
          'Tinh thần Ông ổn định, vui vẻ khi đi dạo và xem ảnh Locket của con cháu.',
        nextWeekTips:
          Array.isArray(parsed.nextWeekTips) && parsed.nextWeekTips.length > 0
            ? parsed.nextWeekTips.slice(0, 3)
            : [
                'Duy trì 2 buổi đi dạo nhẹ buổi chiều cùng Minh Anh tại công viên Tao Đàn.',
                'Gửi thêm 1 ảnh Locket buổi sáng để Ông nghe giọng và nhắn thoại lại.',
                'Nhắc Ông đo huyết áp đều vào 07:30 trước bữa sáng.',
              ],
        generatedAt: `Cập nhật lúc ${generatedAt}`,
      };

      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        try {
          const decoded = await adminAuth.verifyIdToken(authHeader.split('Bearer ')[1]);
          await saveWeeklySummaryDb(decoded.uid, summaryData);
        } catch {
          // ignore
        }
      }

      res.json(summaryData);
    } catch (error: unknown) {
      console.error('Gemini weekly summary error:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể tạo Tóm tắt tuần lúc này.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Server-Side Vietnamese Real TTS (gemini-3.8-flash-lite-tts)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/tts', async (req, res) => {
    try {
      const { text, senderName } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Thiếu nội dung lời nhắn cần đọc.' });
      }

      const ai = getGeminiClient();
      const lowerSender = typeof senderName === 'string' ? senderName.toLowerCase() : '';
      const isChild = lowerSender.includes('ân') || lowerSender.includes('an');
      const isMaleFamily = lowerSender.includes('bửu') || lowerSender.includes('buu') || lowerSender.includes('ông');
      const voiceName = isChild ? 'Puck' : isMaleFamily ? 'Fenrir' : 'Kore';
      const style = isChild
        ? 'Bright, affectionate, gentle Vietnamese young child voice reading clearly and slowly to grandfather'
        : isMaleFamily
          ? 'Warm, respectful, affectionate Vietnamese man voice speaking clearly and slowly to his elderly father'
          : 'Warm, affectionate, gentle Vietnamese voice speaking clearly and slowly to an elderly family member';

      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-lite-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim().slice(0, 500),
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          },
        },
      });

      const base64Audio =
        response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

      if (!base64Audio) {
        return res
          .status(502)
          .json({ error: 'Không nhận được dữ liệu âm thanh từ máy chủ.' });
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: 'audio/wav',
      });
    } catch (error: unknown) {
      console.error('Gemini TTS error:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể tạo giọng đọc tiếng Việt lúc này.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Server-Side Vietnamese Audio Transcription (gemini-3.5-transcribe)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/transcribe', async (req, res) => {
    try {
      const { audioBase64, mimeType } = req.body ?? {};
      if (!audioBase64 || typeof audioBase64 !== 'string') {
        return res.status(400).json({ error: 'Thiếu dữ liệu ghi âm.' });
      }

      const ai = getGeminiClient();
      const safeMime =
        typeof mimeType === 'string' && mimeType.startsWith('audio/')
          ? mimeType.split(';')[0]
          : 'audio/webm';

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-transcribe',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: safeMime,
                data: audioBase64,
              },
            },
            {
              text: 'Hãy chép lại chính xác lời nói tiếng Việt trong đoạn ghi âm này của một người cao tuổi gửi cho con cháu. Chỉ trả về đúng câu chữ tiếng Việt tự nhiên, không thêm tiêu đề hay ghi chú.',
            },
          ],
        },
      });

      const transcript = (response.text ?? '').trim();
      res.json({
        transcript:
          transcript || 'Bố nhận được hình rồi, cảm ơn hai cha con nhiều lắm nha!',
      });
    } catch (error: unknown) {
      console.error('Gemini transcribe error:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể chuyển giọng nói thành văn bản lúc này.';
      res.status(500).json({ error: message });
    }
  });

  // ---------------------------------------------------------------------------
  // Server-Side Gemini Chatbot (Multi-Turn + Optional Maps Grounding)
  // ---------------------------------------------------------------------------
  app.post('/api/ai/chat', async (req, res) => {
    try {
      const { message, history, roleContext, useMapsGrounding, latLng } = req.body ?? {};
      if (!message || typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ error: 'Vui lòng nhập nội dung cần hỏi.' });
      }

      const ai = getGeminiClient();
      const roleHint =
        roleContext === 'senior'
          ? 'Người đang trò chuyện là Ông Mai Thái Sơn (74 tuổi). Hãy trả lời thật dịu dàng, chữ nghĩa dễ hiểu, câu ngắn gọn, ấm áp như con cháu.'
          : roleContext === 'volunteer'
            ? 'Người đang trò chuyện là sinh viên cộng tác viên Nguyễn Minh Anh (ĐH KHXH&NV). Hãy gợi ý cách giao tiếp tinh tế, hoạt động vui cùng cụ và tuân thủ ranh giới công việc.'
            : roleContext === 'admin'
              ? 'Người đang trò chuyện là Quản trị viên (Admin) điều hành nền tảng An Niên tại TP.HCM (giá dịch vụ 120.000đ/giờ, hoa hồng nền tảng 20%, CTV thực nhận 80% = 96.000đ/giờ, bảo hiểm mini 2.000đ/buổi; người cao tuổi được ưu đãi 2 giờ miễn phí mỗi tuần do nền tảng tài trợ bảo hiểm; 3 giờ đồng hành đầu tiên mỗi tuần của CTV tự động tính công ích tích điểm CTXH, ẩn nhãn công ích và thù lao trên thẻ ca để mọi người cao tuổi được đối đãi bình đẳng, chỉ tổng kết ở Ví Thu Nhập). Hãy phân tích gọn gàng, thực tế về tài chính, vận hành và an toàn.'
              : 'Người đang trò chuyện là Anh Bửu (con trai Ông Mai Thái Sơn). Hãy tư vấn tận tâm giúp anh chăm sóc sức khỏe và tinh thần cho bố.';

      const systemInstruction = `${AN_NHIEN_SYSTEM_INSTRUCTION}\n\nNgữ cảnh vai trò hiện tại: ${roleHint}`;

      const safeHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> =
        Array.isArray(history)
          ? history
              .slice(-12)
              .filter(
                (item): item is { sender: string; content: string } =>
                  item &&
                  typeof item.content === 'string' &&
                  item.content.trim().length > 0 &&
                  (item.sender === 'user' || item.sender === 'model')
              )
              .map((item) => ({
                role: item.sender === 'user' ? 'user' : 'model',
                parts: [{ text: item.content }],
              }))
          : [];

      const coords =
        latLng &&
        typeof latLng.latitude === 'number' &&
        typeof latLng.longitude === 'number'
          ? latLng
          : DEFAULT_ONG_BA_COORDS;

      let replyText = '';
      let groundingLinks: Array<{ title: string; uri: string; snippet?: string }> = [];

      if (useMapsGrounding) {
        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            ...safeHistory,
            { role: 'user', parts: [{ text: message.trim() }] },
          ],
          config: {
            systemInstruction,
            tools: [{ googleMaps: {} }],
            toolConfig: {
              retrievalConfig: {
                latLng: coords,
              },
            },
          },
        });
        replyText =
          response.text?.trim() ||
          'Mình chưa tìm thấy thông tin địa điểm phù hợp, bạn thử mô tả cụ thể hơn nhé.';
        groundingLinks = extractMapsGroundingLinks(response);
      } else {
        const chat = ai.chats.create({
          model: 'gemini-4-hydrogen',
          history: safeHistory,
          config: {
            systemInstruction,
          },
        });
        const response = await chat.sendMessage({
          message: message.trim(),
        });
        replyText =
          response.text?.trim() ||
          'Mình đang lắng nghe bạn đây, bạn có thể chia sẻ thêm một chút không?';
      }

      const authHeader = req.headers.authorization;
      if (authHeader?.startsWith('Bearer ')) {
        try {
          const decoded = await adminAuth.verifyIdToken(authHeader.split('Bearer ')[1]);
          await saveChatMessageDb(decoded.uid, 'user', message.trim());
          await saveChatMessageDb(
            decoded.uid,
            'model',
            replyText,
            groundingLinks.length > 0 ? groundingLinks : undefined
          );
        } catch {
          // ignore
        }
      }

      res.json({
        reply: replyText,
        groundingLinks,
      });
    } catch (error: unknown) {
      console.error('Gemini chat error:', error);
      const message =
        error instanceof Error
          ? error.message
          : 'Không thể kết nối Trợ lý An Niên lúc này.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, ws: false, hmr: false },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const transformed = await vite.transformRequest('/@vite/client');
        if (!transformed) return next();
        const patched = transformed.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */'
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;'
          )
          .replace(
            'else throw new SendBeforeConnectError("invoke was called before connect");',
            'else return;'
          );
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`An Nien full-stack server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
