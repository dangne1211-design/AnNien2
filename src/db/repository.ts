import { randomBytes } from 'node:crypto';
import { and, desc, eq, inArray, ne, or } from 'drizzle-orm';
import { db, withDbRetry } from './index.ts';
import {
  appSecuritySettings,
  chatMessages,
  companionShifts,
  friendConnections,
  locketPosts,
  locketReplies,
  paymentTransactions,
  payoutRequests,
  peerFriends,
  peerMessages,
  peerSuggestions,
  ratingDisputes,
  reminders,
  safetyReports,
  shiftReports,
  users,
  userStates,
} from './schema.ts';
import { maskPhoneNumber } from '../lib/phoneContacts.ts';
import {
  calculateEffectiveCtvRating,
  evaluateCtvTier,
  type CtvTierEvaluation,
} from '../lib/ctvTiers.ts';
import {
  calculateSessionPricing,
  getCompanionTierEvaluation,
  normalizeSessionDuration,
  PRICING_CONFIG,
  VERIFIED_PEER_QR_DIRECTORY,
} from '../data/initialData.ts';

const inFlightUserSync = new Map<string, Promise<typeof users.$inferSelect>>();
const inFlightUserSeed = new Map<string, Promise<void>>();

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null
) {
  const safeUid = String(uid ?? '').trim();
  if (!safeUid) {
    throw new Error('Thiếu mã định danh người dùng hợp lệ.');
  }
  const safeEmail =
    typeof email === 'string' && email.trim().length > 0
      ? email.trim()
      : `${safeUid}@annhien.app`;

  const existingPromise = inFlightUserSync.get(safeUid);
  if (existingPromise) {
    return existingPromise;
  }

  const syncPromise = (async () => {
    try {
      return await withDbRetry(async () => {
        const cleanGoogleName =
          typeof displayName === 'string' && displayName.trim().length > 0
            ? displayName.trim().slice(0, 80)
            : safeEmail.includes('@')
              ? safeEmail.split('@')[0].slice(0, 80)
              : null;
        const cleanGooglePhoto =
          typeof photoUrl === 'string' && photoUrl.trim().length > 0
            ? photoUrl.trim()
            : null;

        const existingRows = await db
          .select()
          .from(users)
          .where(eq(users.uid, safeUid))
          .limit(1);

        if (existingRows.length > 0) {
          const existing = existingRows[0];
          const nextEmail = safeEmail || existing.email;
          const nextName =
            existing.displayName && existing.displayName.trim().length > 0
              ? existing.displayName
              : cleanGoogleName;
          // Preserve custom avatar (including empty string '' if user explicitly chose initials)
          const nextPhoto =
            existing.photoUrl !== null && existing.photoUrl !== undefined
              ? existing.photoUrl
              : cleanGooglePhoto;

          if (
            nextEmail !== existing.email ||
            nextName !== existing.displayName ||
            nextPhoto !== existing.photoUrl
          ) {
            const updated = await db
              .update(users)
              .set({
                email: nextEmail,
                displayName: nextName,
                photoUrl: nextPhoto,
              })
              .where(eq(users.uid, safeUid))
              .returning();
            return updated[0] ?? existing;
          }
          return existing;
        }

        const result = await db
          .insert(users)
          .values({
            uid: safeUid,
            email: safeEmail,
            displayName: cleanGoogleName,
            photoUrl: cleanGooglePhoto,
          })
          .onConflictDoNothing({ target: users.uid })
          .returning();

        if (result[0]) return result[0];
        const fallback = await db
          .select()
          .from(users)
          .where(eq(users.uid, safeUid))
          .limit(1);
        return fallback[0];
      });
    } catch (error) {
      const cause =
        error && typeof error === 'object' && 'cause' in error
          ? (error as { cause?: { code?: string; detail?: string; message?: string } }).cause
          : undefined;
      console.error('Database error in getOrCreateUser:', {
        message: error instanceof Error ? error.message : String(error),
        code: cause?.code,
        detail: cause?.detail,
        causeMessage: cause?.message,
      });
      throw new Error('Không thể đồng bộ hồ sơ người dùng. Vui lòng thử lại.', {
        cause: error,
      });
    } finally {
      inFlightUserSync.delete(safeUid);
    }
  })();

  inFlightUserSync.set(safeUid, syncPromise);
  return syncPromise;
}

async function seedInitialDataForUser(uid: string) {
  const existingSeed = inFlightUserSeed.get(uid);
  if (existingSeed) {
    return existingSeed;
  }

  const seedPromise = (async () => {
    try {
      const existingState = await withDbRetry(() =>
        db.select().from(userStates).where(eq(userStates.userUid, uid))
      );

      if (existingState.length > 0) return;

      await seedInitialDataForUserInner(uid);
    } finally {
      inFlightUserSeed.delete(uid);
    }
  })();

  inFlightUserSeed.set(uid, seedPromise);
  return seedPromise;
}

async function seedInitialDataForUserInner(uid: string) {
  // Independent real accounts always start completely clean with 0 hours and empty lists
  await db
    .insert(userStates)
    .values({
      userUid: uid,
      volunteerHours: 0,
      weeklyFreeHoursUsed: 0,
      weeklyCommunityHours: 0,
      emergencyActive: false,
    })
    .onConflictDoNothing();
}

export async function getFullUserState(uid: string) {
  try {
    await seedInitialDataForUser(uid);

    const [
      postRows,
      replyRows,
      reminderRows,
      shiftRows,
      paymentRows,
      payoutRows,
      reportRows,
      disputeRows,
      chatRows,
      stateRows,
      userRows,
    ] = await Promise.all([
      db
        .select()
        .from(locketPosts)
        .where(eq(locketPosts.userUid, uid))
        .orderBy(desc(locketPosts.id)),
      db
        .select()
        .from(locketReplies)
        .where(eq(locketReplies.userUid, uid))
        .orderBy(desc(locketReplies.id)),
      db.select().from(reminders).where(eq(reminders.userUid, uid)),
      db
        .select()
        .from(companionShifts)
        .where(eq(companionShifts.userUid, uid))
        .orderBy(desc(companionShifts.id)),
      db
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.userUid, uid))
        .orderBy(desc(paymentTransactions.id)),
      db
        .select()
        .from(payoutRequests)
        .where(eq(payoutRequests.userUid, uid))
        .orderBy(desc(payoutRequests.id)),
      db
        .select()
        .from(shiftReports)
        .where(eq(shiftReports.userUid, uid))
        .orderBy(desc(shiftReports.id)),
      db
        .select()
        .from(ratingDisputes)
        .where(eq(ratingDisputes.userUid, uid))
        .orderBy(desc(ratingDisputes.id)),
      db
        .select()
        .from(chatMessages)
        .where(eq(chatMessages.userUid, uid))
        .orderBy(chatMessages.id),
      db.select().from(userStates).where(eq(userStates.userUid, uid)),
      db.select().from(users).where(eq(users.uid, uid)).limit(1),
    ]);

    const stateRow = stateRows[0];
    const userRow = userRows[0];
    const repliesByPost = new Map<
      string,
      Array<{
        id: string;
        locketPostId: string;
        senderName: string;
        transcript: string;
        durationSec: number;
        createdAt: string;
      }>
    >();

    for (const rep of replyRows) {
      const list = repliesByPost.get(rep.locketPostId) ?? [];
      list.push({
        id: String(rep.id),
        locketPostId: rep.locketPostId,
        senderName: rep.senderName,
        transcript: rep.transcript,
        durationSec: rep.durationSec,
        createdAt: rep.createdAtLabel,
      });
      repliesByPost.set(rep.locketPostId, list);
    }

    return {
      locketPosts: postRows.map((p) => ({
        id: String(p.id),
        imageUrl: p.imageUrl,
        caption: p.caption,
        senderName: p.senderName,
        senderRelation: p.senderRelation,
        senderAvatar: p.senderAvatar,
        createdAt: p.createdAtLabel,
        voiceAudioUrl: p.voiceAudioDataUrl ?? undefined,
        voiceDurationSec: p.voiceDurationSec ?? undefined,
        replies: repliesByPost.get(String(p.id)) ?? [],
      })),
      reminders: reminderRows
        .map((r) => ({
          id: String(r.id),
          time: r.time,
          title: r.title,
          note: r.note ?? undefined,
          category: r.category,
          completed: r.completed,
          completedAt: r.completedAt ?? undefined,
          addedBy: r.addedBy,
        }))
        .sort((a, b) => a.time.localeCompare(b.time)),
      shifts: shiftRows.map((s) => ({
        id: String(s.id),
        elderName: s.elderName,
        elderAge: s.elderAge,
        district: s.district,
        address: s.address,
        dateLabel: s.dateLabel,
        timeRange: s.timeRange,
        compensation: s.compensation,
        activities: JSON.parse(s.activitiesJson || '[]') as string[],
        notes: s.notes,
        companionId: s.companionId,
        status: s.status,
        shiftType: (s.shiftType === 'community' ? 'community' : 'paid') as
          | 'community'
          | 'paid',
        isFreeWeeklyQuota: Boolean(s.isFreeWeeklyQuota),
        checkedInAt: s.checkedInAt ?? undefined,
        checkedOutAt: s.checkedOutAt ?? undefined,
        checkinLat: s.checkinLat != null ? Number(s.checkinLat) : undefined,
        checkinLng: s.checkinLng != null ? Number(s.checkinLng) : undefined,
        checkinAccuracyM: s.checkinAccuracyM ?? undefined,
        checkinDistanceM: s.checkinDistanceM ?? undefined,
        durationHours: s.durationHours,
        packageName: s.packageName ?? undefined,
        insuranceFee: s.insuranceFee,
        familyTotalPaid: s.familyTotalPaid,
        platformCommission: s.platformCommission,
        familyPolicyAccepted: s.familyPolicyAccepted,
        volunteerPolicyAccepted: s.volunteerPolicyAccepted,
        paymentStatus: s.paymentStatus,
        paymentCode: s.paymentCode ?? undefined,
      })),
      payments: paymentRows.map((p) => {
        const linkedShift = p.shiftId
          ? shiftRows.find((s) => String(s.id) === String(p.shiftId))
          : undefined;
        const derivedDuration =
          p.sessionsCount > 0 && p.serviceAmount > 0
            ? normalizeSessionDuration(
                Math.round(p.serviceAmount / (p.sessionsCount * PRICING_CONFIG.hourlyRate))
              )
            : normalizeSessionDuration(linkedShift?.durationHours ?? PRICING_CONFIG.sessionHours);
        return {
          id: String(p.id),
          paymentCode: p.paymentCode,
          shiftId: p.shiftId ?? undefined,
          elderName: p.elderName,
          companionId: p.companionId,
          companionName: p.companionName,
          packageName: p.packageName,
          paymentMode: p.paymentMode,
          sessionsCount: p.sessionsCount,
          durationHours: derivedDuration,
          serviceAmount: p.serviceAmount,
          insuranceAmount: p.insuranceAmount,
          platformCommission: p.platformCommission,
          companionPayout: p.companionPayout,
          totalAmount: p.totalAmount,
          method: (p.method === 'free_weekly_quota'
            ? 'free_weekly_quota'
            : 'vietqr') as 'vietqr' | 'free_weekly_quota',
          platformSponsoredInsurance: p.method === 'free_weekly_quota',
          status: p.status,
          createdAt: p.createdAtLabel,
          verifiedAt: p.verifiedAtLabel ?? undefined,
        };
      }),
      payouts: payoutRows.map((po) => ({
        id: String(po.id),
        companionId: po.companionId,
        companionName: po.companionName,
        bankName: po.bankName,
        accountNumber: po.accountNumber,
        accountHolder: po.accountHolder,
        amount: po.amount,
        status: po.status,
        referenceCode: po.referenceCode ?? undefined,
        note: po.note ?? undefined,
        createdAt: po.createdAtLabel,
        processedAt: po.processedAtLabel ?? undefined,
      })),
      reports: reportRows.map((r) => ({
        id: String(r.id),
        shiftId: r.shiftId,
        companionName: r.companionName,
        companionAvatar: r.companionAvatar,
        elderName: r.elderName,
        mood: r.mood,
        completedActivities: JSON.parse(r.completedActivitiesJson || '[]') as string[],
        note: r.note,
        submittedAt: r.submittedAt,
        durationHours: r.durationHours,
        familyRating: r.familyRating ?? undefined,
        familyThankYou: r.familyThankYou ?? undefined,
        familyRatingReason: r.familyRatingReason ?? undefined,
        ratingShieldStatus: (r.ratingShieldStatus || 'normal') as
          | 'normal'
          | 'under_review'
          | 'restored'
          | 'adjusted'
          | 'upheld',
        originalFamilyRating: r.originalFamilyRating ?? undefined,
        preferredRebook: r.preferredRebook,
      })),
      ratingDisputes: disputeRows.map((d) => ({
        id: String(d.id),
        reportId: d.reportId,
        shiftId: d.shiftId,
        companionId: d.companionId,
        companionName: d.companionName,
        elderName: d.elderName,
        originalRating: d.originalRating,
        familyReason: d.familyReason,
        familyComment: d.familyComment ?? undefined,
        ctvExplanation: d.ctvExplanation,
        evidence: JSON.parse(d.evidenceJson || '{}'),
        status: d.status as 'submitted' | 'rechecking' | 'restored' | 'adjusted' | 'upheld',
        familyRecheckStatus: d.familyRecheckStatus as
          | 'not_requested'
          | 'pending'
          | 'adjusted_mistake'
          | 'confirmed_original',
        familyRecheckNote: d.familyRecheckNote ?? undefined,
        familyProposedRating: d.familyProposedRating ?? undefined,
        ctvRecheckStatus: d.ctvRecheckStatus as 'not_requested' | 'pending' | 'confirmed',
        ctvRecheckNote: d.ctvRecheckNote ?? undefined,
        adminNote: d.adminNote ?? undefined,
        finalRating: d.finalRating ?? undefined,
        createdAtLabel: d.createdAtLabel,
        resolvedAtLabel: d.resolvedAtLabel ?? undefined,
      })),
      chatMessages: chatRows.map((c) => ({
        id: String(c.id),
        sender: c.sender as 'user' | 'model',
        content: c.content,
        groundingLinks: c.groundingLinksJson
          ? JSON.parse(c.groundingLinksJson)
          : undefined,
      })),
      accountRole: stateRow?.accountRole ?? null,
      userProfile: {
        displayName: userRow?.displayName ?? null,
        photoUrl: userRow?.photoUrl ?? null,
        email: userRow?.email ?? null,
      },
      volunteerHours: stateRow?.volunteerHours ?? 0,
      weeklyFreeHoursUsed: stateRow?.weeklyFreeHoursUsed ?? 0,
      weeklyCommunityHours: stateRow?.weeklyCommunityHours ?? 0,
      preferredCompanionId: stateRow?.preferredCompanionId ?? null,
      weeklySummary: stateRow?.weeklySummaryJson
        ? JSON.parse(stateRow.weeklySummaryJson)
        : null,
      sleepTracker: stateRow?.sleepDataJson
        ? JSON.parse(stateRow.sleepDataJson)
        : null,
      emergency: {
        active: stateRow?.emergencyActive ?? false,
        triggeredAt: stateRow?.emergencyTriggeredAt ?? undefined,
        triggeredBy:
          (stateRow?.emergencyTriggeredBy as 'senior' | 'volunteer' | undefined) ??
          undefined,
      },
    };
  } catch (error) {
    console.error('Database error in getFullUserState:', error);
    throw new Error('Không thể tải dữ liệu đồng bộ. Vui lòng thử lại sau.', {
      cause: error,
    });
  }
}

export async function insertLocketPostDb(
  uid: string,
  payload: {
    imageUrl: string;
    caption: string;
    senderName: string;
    senderRelation: string;
    senderAvatar: string;
    createdAtLabel: string;
    voiceAudioDataUrl?: string | null;
    voiceDurationSec?: number | null;
  }
) {
  try {
    const [row] = await db
      .insert(locketPosts)
      .values({
        userUid: uid,
        imageUrl: payload.imageUrl,
        caption: payload.caption,
        senderName: payload.senderName,
        senderRelation: payload.senderRelation,
        senderAvatar: payload.senderAvatar,
        createdAtLabel: payload.createdAtLabel,
        voiceAudioDataUrl: payload.voiceAudioDataUrl ?? null,
        voiceDurationSec: payload.voiceDurationSec ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database error in insertLocketPostDb:', error);
    throw new Error('Không thể lưu ảnh Locket.', { cause: error });
  }
}

export async function insertLocketReplyDb(
  uid: string,
  payload: {
    locketPostId: string;
    senderName: string;
    transcript: string;
    durationSec: number;
    createdAtLabel: string;
  }
) {
  try {
    const [row] = await db
      .insert(locketReplies)
      .values({ userUid: uid, ...payload })
      .returning();
    return row;
  } catch (error) {
    console.error('Database error in insertLocketReplyDb:', error);
    throw new Error('Không thể lưu tin nhắn thoại phản hồi.', { cause: error });
  }
}

export async function insertReminderDb(
  uid: string,
  payload: {
    time: string;
    title: string;
    note?: string;
    category: string;
    addedBy: string;
  }
) {
  try {
    const [row] = await db
      .insert(reminders)
      .values({
        userUid: uid,
        time: payload.time,
        title: payload.title,
        note: payload.note ?? null,
        category: payload.category,
        completed: false,
        addedBy: payload.addedBy,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database error in insertReminderDb:', error);
    throw new Error('Không thể thêm lịch nhắc.', { cause: error });
  }
}

export async function completeReminderDb(
  uid: string,
  reminderId: number,
  completedAt: string
) {
  try {
    await db
      .update(reminders)
      .set({ completed: true, completedAt })
      .where(and(eq(reminders.id, reminderId), eq(reminders.userUid, uid)));
  } catch (error) {
    console.error('Database error in completeReminderDb:', error);
    throw new Error('Không thể cập nhật trạng thái nhắc việc.', { cause: error });
  }
}

export async function getUserWeeklyStateDb(uid: string) {
  await seedInitialDataForUser(uid);
  const rows = await db
    .select()
    .from(userStates)
    .where(eq(userStates.userUid, uid));
  const row = rows[0];
  return {
    weeklyFreeHoursUsed: row?.weeklyFreeHoursUsed ?? 0,
    weeklyCommunityHours: row?.weeklyCommunityHours ?? 0,
  };
}

export async function incrementWeeklyFreeHoursDb(uid: string, hoursToAdd: number) {
  const current = await getUserWeeklyStateDb(uid);
  const nextUsed = Math.min(
    PRICING_CONFIG.weeklyFreeSeniorHours,
    current.weeklyFreeHoursUsed + Math.max(0, hoursToAdd)
  );
  await db
    .update(userStates)
    .set({ weeklyFreeHoursUsed: nextUsed, updatedAt: new Date() })
    .where(eq(userStates.userUid, uid));
  return nextUsed;
}

export async function getShiftByIdDb(uid: string, shiftId: number) {
  const rows = await db
    .select()
    .from(companionShifts)
    .where(and(eq(companionShifts.id, shiftId), eq(companionShifts.userUid, uid)));
  return rows[0] ?? null;
}

export async function insertShiftDb(
  uid: string,
  payload: {
    elderName: string;
    elderAge: number;
    district: string;
    address: string;
    dateLabel: string;
    timeRange: string;
    compensation: number;
    activities: string[];
    notes: string;
    companionId: string;
    status: string;
    shiftType?: 'community' | 'paid';
    isFreeWeeklyQuota?: boolean;
    durationHours: number;
    packageName?: string;
    insuranceFee?: number;
    familyTotalPaid?: number;
    platformCommission?: number;
    familyPolicyAccepted?: boolean;
    volunteerPolicyAccepted?: boolean;
    paymentStatus?: string;
    paymentCode?: string;
  }
) {
  try {
    const companionTier = getCompanionTierEvaluation(payload.companionId);
    const fallbackPricing = calculateSessionPricing(
      payload.durationHours,
      1,
      Boolean(payload.isFreeWeeklyQuota),
      companionTier.currentTier.platformCommissionRate
    );
    const [row] = await db
      .insert(companionShifts)
      .values({
        userUid: uid,
        elderName: payload.elderName,
        elderAge: payload.elderAge,
        district: payload.district,
        address: payload.address,
        dateLabel: payload.dateLabel,
        timeRange: payload.timeRange,
        compensation: payload.compensation,
        activitiesJson: JSON.stringify(payload.activities),
        notes: payload.notes,
        companionId: payload.companionId,
        status: payload.status,
        shiftType: payload.shiftType ?? 'paid',
        isFreeWeeklyQuota: Boolean(payload.isFreeWeeklyQuota),
        durationHours: fallbackPricing.durationHours,
        packageName: payload.packageName ?? null,
        insuranceFee: payload.insuranceFee ?? fallbackPricing.insuranceFeePerSession,
        familyTotalPaid: payload.familyTotalPaid ?? fallbackPricing.familyTotalPerSession,
        platformCommission:
          payload.platformCommission ?? fallbackPricing.platformCommissionPerSession,
        familyPolicyAccepted: payload.familyPolicyAccepted ?? true,
        volunteerPolicyAccepted: payload.volunteerPolicyAccepted ?? false,
        paymentStatus: payload.paymentStatus ?? 'pending_verification',
        paymentCode: payload.paymentCode ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database error in insertShiftDb:', error);
    throw new Error('Không thể lưu lịch đặt Bạn đồng hành.', { cause: error });
  }
}

export async function updateShiftDb(
  uid: string,
  shiftId: number,
  patch: {
    status?: string;
    checkedInAt?: string;
    checkedOutAt?: string;
    checkinLat?: string;
    checkinLng?: string;
    checkinAccuracyM?: number;
    checkinDistanceM?: number;
    volunteerPolicyAccepted?: boolean;
    paymentStatus?: string;
  }
) {
  try {
    await db
      .update(companionShifts)
      .set(patch)
      .where(and(eq(companionShifts.id, shiftId), eq(companionShifts.userUid, uid)));
  } catch (error) {
    console.error('Database error in updateShiftDb:', error);
    throw new Error('Không thể cập nhật trạng thái ca đồng hành.', { cause: error });
  }
}

export async function insertPaymentTransactionDb(
  uid: string,
  payload: {
    paymentCode: string;
    shiftId?: string;
    elderName: string;
    companionId: string;
    companionName: string;
    packageName: string;
    paymentMode: string;
    sessionsCount: number;
    serviceAmount: number;
    insuranceAmount: number;
    platformCommission: number;
    companionPayout: number;
    totalAmount: number;
    method?: 'vietqr' | 'free_weekly_quota';
    status?: 'pending_verification' | 'verified';
    verifiedAtLabel?: string;
    createdAtLabel: string;
  }
) {
  try {
    const [row] = await db
      .insert(paymentTransactions)
      .values({
        userUid: uid,
        paymentCode: payload.paymentCode,
        shiftId: payload.shiftId ?? null,
        elderName: payload.elderName,
        companionId: payload.companionId,
        companionName: payload.companionName,
        packageName: payload.packageName,
        paymentMode: payload.paymentMode,
        sessionsCount: payload.sessionsCount,
        serviceAmount: payload.serviceAmount,
        insuranceAmount: payload.insuranceAmount,
        platformCommission: payload.platformCommission,
        companionPayout: payload.companionPayout,
        totalAmount: payload.totalAmount,
        method: payload.method ?? 'vietqr',
        status: payload.status ?? 'pending_verification',
        createdAtLabel: payload.createdAtLabel,
        verifiedAtLabel: payload.verifiedAtLabel ?? null,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database error in insertPaymentTransactionDb:', error);
    throw new Error('Không thể lưu giao dịch thanh toán QR.', { cause: error });
  }
}

export async function verifyPaymentTransactionDb(
  uid: string,
  paymentId: number,
  verifiedAtLabel: string
) {
  try {
    const [updated] = await db
      .update(paymentTransactions)
      .set({
        status: 'verified',
        verifiedAtLabel,
      })
      .where(
        and(
          eq(paymentTransactions.id, paymentId),
          eq(paymentTransactions.userUid, uid)
        )
      )
      .returning();

    if (updated?.paymentCode) {
      await db
        .update(companionShifts)
        .set({ paymentStatus: 'verified' })
        .where(
          and(
            eq(companionShifts.paymentCode, updated.paymentCode),
            eq(companionShifts.userUid, uid)
          )
        );
    }

    return updated ?? null;
  } catch (error) {
    console.error('Database error in verifyPaymentTransactionDb:', error);
    throw new Error('Không thể xác nhận đối soát giao dịch QR.', { cause: error });
  }
}

export async function getVolunteerWalletSummaryDb(uid: string) {
  try {
    const [shiftRows, payoutRows] = await Promise.all([
      db.select().from(companionShifts).where(eq(companionShifts.userUid, uid)),
      db
        .select()
        .from(payoutRequests)
        .where(eq(payoutRequests.userUid, uid))
        .orderBy(desc(payoutRequests.id)),
    ]);

    const completedShiftEarnings = shiftRows
      .filter((s) => s.status === 'completed')
      .reduce((sum, s) => sum + s.compensation, 0);

    const pendingHoldings = shiftRows
      .filter((s) => s.status === 'upcoming' || s.status === 'checked_in')
      .reduce((sum, s) => sum + s.compensation, 0);

    const pendingWithdrawals = payoutRows
      .filter((p) => p.status === 'pending')
      .reduce((sum, p) => sum + p.amount, 0);

    const totalWithdrawn = payoutRows
      .filter((p) => p.status === 'paid')
      .reduce((sum, p) => sum + p.amount, 0);

    const totalLifetimeEarned = completedShiftEarnings;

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
      payouts: payoutRows.map((p) => ({
        id: String(p.id),
        companionId: p.companionId,
        companionName: p.companionName,
        bankName: p.bankName,
        accountNumber: p.accountNumber,
        accountHolder: p.accountHolder,
        amount: p.amount,
        status: p.status as 'pending' | 'paid' | 'rejected',
        referenceCode: p.referenceCode ?? undefined,
        note: p.note ?? undefined,
        createdAt: p.createdAtLabel,
        processedAt: p.processedAtLabel ?? undefined,
      })),
    };
  } catch (error) {
    console.error('Database error in getVolunteerWalletSummaryDb:', error);
    throw new Error('Không thể tải số dư ví thu nhập CTV.', { cause: error });
  }
}

export async function getVolunteerAvailableBalanceDb(uid: string): Promise<number> {
  const summary = await getVolunteerWalletSummaryDb(uid);
  return summary.availableBalance;
}

export async function getVolunteerTierMetricsDb(
  uid: string
): Promise<CtvTierEvaluation> {
  try {
    const [stateRows, reportRows] = await Promise.all([
      db.select().from(userStates).where(eq(userStates.userUid, uid)).limit(1),
      db
        .select({
          familyRating: shiftReports.familyRating,
          ratingShieldStatus: shiftReports.ratingShieldStatus,
        })
        .from(shiftReports)
        .where(eq(shiftReports.userUid, uid)),
    ]);
    const totalHours = stateRows[0]?.volunteerHours ?? 0;
    const effectiveRating = calculateEffectiveCtvRating(reportRows, 0, 0);
    return evaluateCtvTier(totalHours, effectiveRating);
  } catch (error) {
    console.error('Database error in getVolunteerTierMetricsDb:', error);
    return evaluateCtvTier(0, 0);
  }
}

export async function insertPayoutRequestDb(
  uid: string,
  payload: {
    companionId: string;
    companionName: string;
    bankName: string;
    accountNumber: string;
    accountHolder: string;
    amount: number;
    referenceCode?: string;
    createdAtLabel: string;
  }
) {
  try {
    const [row] = await db
      .insert(payoutRequests)
      .values({
        userUid: uid,
        companionId: payload.companionId,
        companionName: payload.companionName,
        bankName: payload.bankName,
        accountNumber: payload.accountNumber,
        accountHolder: payload.accountHolder,
        amount: payload.amount,
        status: 'pending',
        referenceCode: payload.referenceCode ?? null,
        createdAtLabel: payload.createdAtLabel,
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database error in insertPayoutRequestDb:', error);
    throw new Error('Không thể gửi yêu cầu rút tiền.', { cause: error });
  }
}

export async function updatePayoutStatusDb(
  uid: string,
  payoutId: number,
  payload: {
    status: 'paid' | 'rejected';
    referenceCode?: string;
    note?: string;
    processedAtLabel: string;
  }
) {
  try {
    const [updated] = await db
      .update(payoutRequests)
      .set({
        status: payload.status,
        referenceCode: payload.referenceCode ?? null,
        note: payload.note ?? null,
        processedAtLabel: payload.processedAtLabel,
      })
      .where(and(eq(payoutRequests.id, payoutId), eq(payoutRequests.userUid, uid)))
      .returning();
    return updated ?? null;
  } catch (error) {
    console.error('Database error in updatePayoutStatusDb:', error);
    throw new Error('Không thể cập nhật trạng thái lệnh rút tiền.', { cause: error });
  }
}

export async function insertReportAndIncrementHoursDb(
  uid: string,
  payload: {
    shiftId: string;
    companionName: string;
    companionAvatar: string;
    elderName: string;
    mood: string;
    completedActivities: string[];
    note: string;
    submittedAt: string;
    durationHours: number;
    newTotalHours: number;
    shiftType?: 'community' | 'paid';
  }
) {
  try {
    const [row] = await db
      .insert(shiftReports)
      .values({
        userUid: uid,
        shiftId: payload.shiftId,
        companionName: payload.companionName,
        companionAvatar: payload.companionAvatar,
        elderName: payload.elderName,
        mood: payload.mood,
        completedActivitiesJson: JSON.stringify(payload.completedActivities),
        note: payload.note,
        submittedAt: payload.submittedAt,
        durationHours: payload.durationHours,
        preferredRebook: false,
      })
      .returning();

    const numericShiftId = Number(payload.shiftId);
    const existingShift = !Number.isNaN(numericShiftId)
      ? await getShiftByIdDb(uid, numericShiftId)
      : null;

    const shiftDuration = Math.max(
      1,
      existingShift?.durationHours || payload.durationHours || 2
    );
    const currentWeekly = await getUserWeeklyStateDb(uid);
    const volunteerTier = await getVolunteerTierMetricsDb(uid);
    const needCommunity = Math.max(
      0,
      PRICING_CONFIG.weeklyCommunityCtvHours - currentWeekly.weeklyCommunityHours
    );
    const creditedCommunityHours = Math.min(shiftDuration, needCommunity);
    const creditedPaidHours = Math.max(0, shiftDuration - creditedCommunityHours);
    const settledCompensation =
      creditedPaidHours * volunteerTier.currentTier.ctvHourlyRate;
    const settledPlatformCommission =
      creditedPaidHours * volunteerTier.currentTier.platformHourlyCommission;
    const nextWeeklyCommunityHours =
      currentWeekly.weeklyCommunityHours + creditedCommunityHours;

    if (!Number.isNaN(numericShiftId)) {
      await db
        .update(companionShifts)
        .set({
          status: 'completed',
          checkedOutAt: payload.submittedAt,
          compensation: settledCompensation,
          ...(creditedPaidHours > 0
            ? { platformCommission: settledPlatformCommission }
            : {}),
        })
        .where(
          and(eq(companionShifts.id, numericShiftId), eq(companionShifts.userUid, uid))
        );
    }

    await db
      .insert(userStates)
      .values({
        userUid: uid,
        volunteerHours: payload.newTotalHours,
        weeklyCommunityHours: nextWeeklyCommunityHours,
        emergencyActive: false,
      })
      .onConflictDoUpdate({
        target: userStates.userUid,
        set: {
          volunteerHours: payload.newTotalHours,
          weeklyCommunityHours: nextWeeklyCommunityHours,
          updatedAt: new Date(),
        },
      });

    return {
      row,
      weeklyCommunityHours: nextWeeklyCommunityHours,
      creditedCommunityHours,
      creditedPaidHours,
      settledCompensation,
    };
  } catch (error) {
    console.error('Database error in insertReportAndIncrementHoursDb:', error);
    throw new Error('Không thể lưu báo cáo cuối buổi.', { cause: error });
  }
}

export async function saveReportReviewDb(
  uid: string,
  reportId: number,
  payload: {
    familyRating: number;
    familyThankYou?: string;
    familyRatingReason?: string;
    preferredRebook: boolean;
    preferredCompanionId?: string;
  }
) {
  try {
    await db
      .update(shiftReports)
      .set({
        familyRating: payload.familyRating,
        originalFamilyRating: payload.familyRating,
        familyThankYou: payload.familyThankYou ?? null,
        familyRatingReason: payload.familyRatingReason?.trim().slice(0, 180) ?? null,
        ratingShieldStatus: 'normal',
        preferredRebook: payload.preferredRebook,
      })
      .where(and(eq(shiftReports.id, reportId), eq(shiftReports.userUid, uid)));

    if (payload.preferredRebook && payload.preferredCompanionId) {
      await db
        .insert(userStates)
        .values({
          userUid: uid,
          volunteerHours: 0,
          emergencyActive: false,
          preferredCompanionId: payload.preferredCompanionId,
        })
        .onConflictDoUpdate({
          target: userStates.userUid,
          set: {
            preferredCompanionId: payload.preferredCompanionId,
            updatedAt: new Date(),
          },
        });
    }
  } catch (error) {
    console.error('Database error in saveReportReviewDb:', error);
    throw new Error('Không thể lưu đánh giá & lời cảm ơn.', { cause: error });
  }
}

export async function saveWeeklySummaryDb(uid: string, summaryObj: unknown) {
  try {
    await db
      .insert(userStates)
      .values({
        userUid: uid,
        volunteerHours: 0,
        emergencyActive: false,
        weeklySummaryJson: JSON.stringify(summaryObj),
      })
      .onConflictDoUpdate({
        target: userStates.userUid,
        set: {
          weeklySummaryJson: JSON.stringify(summaryObj),
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database error in saveWeeklySummaryDb:', error);
  }
}

export async function saveSleepDataDb(uid: string, sleepObj: unknown) {
  try {
    await db
      .insert(userStates)
      .values({
        userUid: uid,
        volunteerHours: 0,
        emergencyActive: false,
        sleepDataJson: JSON.stringify(sleepObj),
      })
      .onConflictDoUpdate({
        target: userStates.userUid,
        set: {
          sleepDataJson: JSON.stringify(sleepObj),
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database error in saveSleepDataDb:', error);
    throw new Error('Không thể lưu dữ liệu giấc ngủ.', { cause: error });
  }
}

export async function updateEmergencyDb(
  uid: string,
  active: boolean,
  triggeredAt?: string,
  triggeredBy?: string
) {
  try {
    await db
      .insert(userStates)
      .values({
        userUid: uid,
        volunteerHours: 0,
        emergencyActive: active,
        emergencyTriggeredAt: triggeredAt ?? null,
        emergencyTriggeredBy: triggeredBy ?? null,
      })
      .onConflictDoUpdate({
        target: userStates.userUid,
        set: {
          emergencyActive: active,
          emergencyTriggeredAt: active ? (triggeredAt ?? null) : null,
          emergencyTriggeredBy: active ? (triggeredBy ?? null) : null,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error('Database error in updateEmergencyDb:', error);
    throw new Error('Không thể cập nhật trạng thái SOS.', { cause: error });
  }
}

export async function saveChatMessageDb(
  uid: string,
  sender: 'user' | 'model',
  content: string,
  groundingLinks?: Array<{ title: string; uri: string; snippet?: string }>
) {
  try {
    await db.insert(chatMessages).values({
      userUid: uid,
      sender,
      content,
      groundingLinksJson: groundingLinks ? JSON.stringify(groundingLinks) : null,
    });
  } catch (error) {
    console.error('Database error in saveChatMessageDb:', error);
    throw new Error('Không thể lưu lịch sử trò chuyện.', { cause: error });
  }
}

export async function updateAccountRoleDb(uid: string, accountRole: string) {
  try {
    await seedInitialDataForUser(uid);
    await db
      .update(userStates)
      .set({ accountRole, updatedAt: new Date() })
      .where(eq(userStates.userUid, uid));
  } catch (error) {
    console.error('Database error in updateAccountRoleDb:', error);
    throw new Error('Không thể lưu vai trò tài khoản.', { cause: error });
  }
}

export async function getAdminSecuritySettingsDb() {
  try {
    const rows = await db
      .select()
      .from(appSecuritySettings)
      .where(eq(appSecuritySettings.id, 'default'));
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database error in getAdminSecuritySettingsDb:', error);
    return null;
  }
}

export async function claimAdminPinHashDb(
  adminPinHash: string,
  adminPinSalt: string,
  claimedByEmail: string
) {
  try {
    const inserted = await db
      .insert(appSecuritySettings)
      .values({
        id: 'default',
        adminPinHash,
        adminPinSalt,
        claimedByEmail,
      })
      .onConflictDoNothing()
      .returning();
    return inserted[0] ?? null;
  } catch (error) {
    console.error('Database error in claimAdminPinHashDb:', error);
    throw new Error('Không thể thiết lập mã PIN quản trị.', { cause: error });
  }
}

export async function resetUserDataDb(uid: string) {
  try {
    const prevRows = await db
      .select({ accountRole: userStates.accountRole })
      .from(userStates)
      .where(eq(userStates.userUid, uid));
    const savedRole = prevRows[0]?.accountRole ?? null;

    await Promise.all([
      db.delete(locketReplies).where(eq(locketReplies.userUid, uid)),
      db.delete(locketPosts).where(eq(locketPosts.userUid, uid)),
      db.delete(reminders).where(eq(reminders.userUid, uid)),
      db.delete(companionShifts).where(eq(companionShifts.userUid, uid)),
      db.delete(paymentTransactions).where(eq(paymentTransactions.userUid, uid)),
      db.delete(payoutRequests).where(eq(payoutRequests.userUid, uid)),
      db.delete(shiftReports).where(eq(shiftReports.userUid, uid)),
      db.delete(ratingDisputes).where(eq(ratingDisputes.userUid, uid)),
      db.delete(chatMessages).where(eq(chatMessages.userUid, uid)),
      db.delete(peerMessages).where(eq(peerMessages.userUid, uid)),
      db.delete(peerFriends).where(eq(peerFriends.userUid, uid)),
      db.delete(peerSuggestions).where(eq(peerSuggestions.userUid, uid)),
      db.delete(safetyReports).where(eq(safetyReports.userUid, uid)),
      db.delete(userStates).where(eq(userStates.userUid, uid)),
    ]);
    await seedInitialDataForUser(uid);
    if (savedRole) {
      await db
        .update(userStates)
        .set({ accountRole: savedRole, updatedAt: new Date() })
        .where(eq(userStates.userUid, uid));
    }
  } catch (error) {
    console.error('Database error in resetUserDataDb:', error);
    throw new Error('Không thể xóa dữ liệu tài khoản về trạng thái trống.', { cause: error });
  }
}

function formatConnectionTimeLabel(date: Date): string {
  try {
    return date.toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
    });
  } catch {
    return 'Vừa xong';
  }
}

export async function updateUserPhoneDb(
  uid: string,
  normalizedPhone: string | null
): Promise<{ ok: boolean; conflict?: boolean; phoneNumber: string | null }> {
  try {
    if (normalizedPhone) {
      const taken = await db
        .select({ uid: users.uid })
        .from(users)
        .where(and(eq(users.phoneNumber, normalizedPhone), ne(users.uid, uid)))
        .limit(1);
      if (taken.length > 0) {
        return { ok: false, conflict: true, phoneNumber: null };
      }
    }

    await db
      .update(users)
      .set({ phoneNumber: normalizedPhone })
      .where(eq(users.uid, uid));

    return { ok: true, phoneNumber: normalizedPhone };
  } catch (error) {
    console.error('Database error in updateUserPhoneDb:', error);
    throw new Error('Không thể lưu số điện thoại vào tài khoản.', { cause: error });
  }
}

export async function updateUserProfileDb(
  uid: string,
  patch: {
    displayName?: string | null;
    photoUrl?: string | null;
  }
): Promise<{
  ok: boolean;
  profile: { displayName: string | null; photoUrl: string | null; email: string | null };
}> {
  try {
    const updateSet: { displayName?: string | null; photoUrl?: string | null } = {};
    if (patch.displayName !== undefined) {
      updateSet.displayName = patch.displayName;
    }
    if (patch.photoUrl !== undefined) {
      updateSet.photoUrl = patch.photoUrl;
    }

    if (Object.keys(updateSet).length > 0) {
      await db.update(users).set(updateSet).where(eq(users.uid, uid));
    }

    const rows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const row = rows[0];
    return {
      ok: true,
      profile: {
        displayName: row?.displayName ?? null,
        photoUrl: row?.photoUrl ?? null,
        email: row?.email ?? null,
      },
    };
  } catch (error) {
    console.error('Database error in updateUserProfileDb:', error);
    throw new Error('Không thể cập nhật hồ sơ cá nhân.', { cause: error });
  }
}

function generateRandomInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(5);
  let body = '';
  for (let i = 0; i < 5; i++) {
    body += alphabet[bytes[i] % alphabet.length];
  }
  return `AN-${body}`;
}

async function ensureUserInviteCode(uid: string): Promise<string> {
  const rows = await db
    .select({ friendInviteCode: users.friendInviteCode })
    .from(users)
    .where(eq(users.uid, uid))
    .limit(1);

  if (rows[0]?.friendInviteCode) {
    return rows[0].friendInviteCode;
  }

  const nextCode = generateRandomInviteCode();
  await db
    .update(users)
    .set({ friendInviteCode: nextCode })
    .where(eq(users.uid, uid));
  return nextCode;
}

export async function rotateFriendInviteCodeDb(uid: string) {
  try {
    const nextCode = generateRandomInviteCode();
    await db
      .update(users)
      .set({ friendInviteCode: nextCode })
      .where(eq(users.uid, uid));
    return { ok: true, inviteCode: nextCode };
  } catch (error) {
    console.error('Database error in rotateFriendInviteCodeDb:', error);
    throw new Error('Không thể tạo mã mời mới lúc này.', { cause: error });
  }
}

export async function updateConnectionPrivacyModeDb(
  uid: string,
  mode: 'balanced_greeting' | 'invite_qr_only' | 'family_verified_only'
) {
  try {
    await db
      .update(users)
      .set({
        connectionPrivacyMode: mode,
        hideFromStrangerSearch: mode !== 'balanced_greeting',
      })
      .where(eq(users.uid, uid));
    return { ok: true, connectionPrivacyMode: mode };
  } catch (error) {
    console.error('Database error in updateConnectionPrivacyModeDb:', error);
    throw new Error('Không thể cập nhật mức riêng tư kết bạn.', { cause: error });
  }
}

export async function getFriendConnectionsOverviewDb(uid: string) {
  try {
    const [selfRows, connRows] = await Promise.all([
      db
        .select({
          phoneNumber: users.phoneNumber,
          friendInviteCode: users.friendInviteCode,
          connectionPrivacyMode: users.connectionPrivacyMode,
        })
        .from(users)
        .where(eq(users.uid, uid))
        .limit(1),
      db
        .select()
        .from(friendConnections)
        .where(
          or(
            eq(friendConnections.requesterUid, uid),
            eq(friendConnections.recipientUid, uid)
          )
        )
        .orderBy(desc(friendConnections.updatedAt)),
    ]);

    const myPhoneNumber = selfRows[0]?.phoneNumber ?? null;
    const myInviteCode =
      selfRows[0]?.friendInviteCode || (await ensureUserInviteCode(uid));
    const connectionPrivacyMode = (selfRows[0]?.connectionPrivacyMode ||
      'balanced_greeting') as
      | 'balanced_greeting'
      | 'invite_qr_only'
      | 'family_verified_only';

    if (connRows.length === 0) {
      return {
        myPhoneNumber,
        myInviteCode,
        connectionPrivacyMode,
        friends: [],
        incomingRequests: [],
        outgoingRequests: [],
      };
    }

    const peerUids = Array.from(
      new Set(
        connRows.map((c) => (c.requesterUid === uid ? c.recipientUid : c.requesterUid))
      )
    );

    const [peerUsers, peerStates] = await Promise.all([
      db
        .select({
          uid: users.uid,
          displayName: users.displayName,
          phoneNumber: users.phoneNumber,
        })
        .from(users)
        .where(inArray(users.uid, peerUids)),
      db
        .select({
          userUid: userStates.userUid,
          accountRole: userStates.accountRole,
        })
        .from(userStates)
        .where(inArray(userStates.userUid, peerUids)),
    ]);

    const userMap = new Map(peerUsers.map((u) => [u.uid, u]));
    const roleMap = new Map(peerStates.map((s) => [s.userUid, s.accountRole]));

    const friends: Array<{
      id: string;
      peerUid: string;
      displayName: string;
      role: string | null;
      phoneNumber: string;
      maskedPhone: string;
      relationLabel: string;
      introGreeting?: string;
      connectionChannel?: 'invite_code' | 'qr_scan' | 'phone_greeting';
      status: 'pending' | 'accepted';
      direction: 'incoming' | 'outgoing' | 'accepted';
      createdAtLabel: string;
    }> = [];
    const incomingRequests: typeof friends = [];
    const outgoingRequests: typeof friends = [];

    for (const row of connRows) {
      const peerUid = row.requesterUid === uid ? row.recipientUid : row.requesterUid;
      const peer = userMap.get(peerUid);
      const rawPhone = peer?.phoneNumber ?? '';
      const isAccepted = row.status === 'accepted';
      const direction: 'incoming' | 'outgoing' | 'accepted' = isAccepted
        ? 'accepted'
        : row.recipientUid === uid
          ? 'incoming'
          : 'outgoing';

      const item = {
        id: String(row.id),
        peerUid,
        displayName: peer?.displayName?.trim() || 'Thành viên An Niên',
        role: roleMap.get(peerUid) ?? null,
        // Reveal full phone number once accepted; keep masked while pending
        phoneNumber: isAccepted ? rawPhone : rawPhone ? maskPhoneNumber(rawPhone) : '',
        maskedPhone: rawPhone ? maskPhoneNumber(rawPhone) : '',
        relationLabel: row.relationLabel || 'Người thân',
        introGreeting: row.introGreeting || undefined,
        connectionChannel: (row.connectionChannel || 'phone_greeting') as
          | 'invite_code'
          | 'qr_scan'
          | 'phone_greeting',
        status: (isAccepted ? 'accepted' : 'pending') as 'pending' | 'accepted',
        direction,
        createdAtLabel: formatConnectionTimeLabel(row.updatedAt ?? row.createdAt),
      };

      if (isAccepted) {
        friends.push(item);
      } else if (direction === 'incoming') {
        incomingRequests.push(item);
      } else {
        outgoingRequests.push(item);
      }
    }

    return {
      myPhoneNumber,
      myInviteCode,
      connectionPrivacyMode,
      friends,
      incomingRequests,
      outgoingRequests,
    };
  } catch (error) {
    console.error('Database error in getFriendConnectionsOverviewDb:', error);
    throw new Error('Không thể tải danh sách kết nối gia đình.', { cause: error });
  }
}

async function resolveConnectionStatusMap(requesterUid: string, targetUids: string[]) {
  const statusMap = new Map<
    string,
    {
      connectionStatus: 'none' | 'outgoing_pending' | 'incoming_pending' | 'accepted';
      connectionId?: string;
    }
  >();

  if (targetUids.length === 0) return statusMap;

  const rows = await db
    .select()
    .from(friendConnections)
    .where(
      or(
        and(
          eq(friendConnections.requesterUid, requesterUid),
          inArray(friendConnections.recipientUid, targetUids)
        ),
        and(
          eq(friendConnections.recipientUid, requesterUid),
          inArray(friendConnections.requesterUid, targetUids)
        )
      )
    );

  for (const row of rows) {
    const peerUid =
      row.requesterUid === requesterUid ? row.recipientUid : row.requesterUid;
    if (row.status === 'accepted') {
      statusMap.set(peerUid, {
        connectionStatus: 'accepted',
        connectionId: String(row.id),
      });
    } else if (row.requesterUid === requesterUid) {
      statusMap.set(peerUid, {
        connectionStatus: 'outgoing_pending',
        connectionId: String(row.id),
      });
    } else {
      statusMap.set(peerUid, {
        connectionStatus: 'incoming_pending',
        connectionId: String(row.id),
      });
    }
  }

  return statusMap;
}

export async function lookupUserByPhoneDb(
  requesterUid: string,
  normalizedPhone: string
) {
  try {
    const matched = await db
      .select({
        uid: users.uid,
        displayName: users.displayName,
        phoneNumber: users.phoneNumber,
        hideFromStrangerSearch: users.hideFromStrangerSearch,
        connectionPrivacyMode: users.connectionPrivacyMode,
        verificationStatus: users.verificationStatus,
      })
      .from(users)
      .where(eq(users.phoneNumber, normalizedPhone))
      .limit(1);

    const row = matched[0];
    if (!row) return { status: 'not_found' as const };
    if (row.uid === requesterUid) return { status: 'self' as const };
    if (row.verificationStatus === 'blocked') return { status: 'not_found' as const };

    const [roleRows, connMap] = await Promise.all([
      db
        .select({ accountRole: userStates.accountRole })
        .from(userStates)
        .where(eq(userStates.userUid, row.uid))
        .limit(1),
      resolveConnectionStatusMap(requesterUid, [row.uid]),
    ]);

    const connInfo = connMap.get(row.uid) ?? { connectionStatus: 'none' as const };
    const blocksPhoneLookup =
      row.hideFromStrangerSearch ||
      row.connectionPrivacyMode === 'invite_qr_only' ||
      row.connectionPrivacyMode === 'family_verified_only';

    if (blocksPhoneLookup && connInfo.connectionStatus === 'none') {
      return { status: 'not_found' as const };
    }

    return {
      status: 'found' as const,
      user: {
        uid: row.uid,
        displayName: row.displayName?.trim() || 'Thành viên An Niên',
        role: roleRows[0]?.accountRole ?? null,
        maskedPhone: maskPhoneNumber(normalizedPhone),
        normalizedPhone,
        connectionStatus: connInfo.connectionStatus,
        connectionId: connInfo.connectionId,
      },
    };
  } catch (error) {
    console.error('Database error in lookupUserByPhoneDb:', error);
    throw new Error('Không thể tra cứu số điện thoại lúc này.', { cause: error });
  }
}

export async function lookupUserByInviteCodeDb(
  requesterUid: string,
  rawInviteCode: string
) {
  try {
    const cleaned = rawInviteCode
      .trim()
      .toUpperCase()
      .replace(/^ANNIEN:INVITE:/, '')
      .replace(/[^A-Z0-9-]/g, '');

    if (!cleaned || cleaned.length < 4) {
      return { status: 'not_found' as const };
    }

    const matched = await db
      .select({
        uid: users.uid,
        displayName: users.displayName,
        phoneNumber: users.phoneNumber,
        friendInviteCode: users.friendInviteCode,
        verificationStatus: users.verificationStatus,
      })
      .from(users)
      .where(eq(users.friendInviteCode, cleaned))
      .limit(1);

    const row = matched[0];
    if (!row) return { status: 'not_found' as const };
    if (row.uid === requesterUid) return { status: 'self' as const };
    if (row.verificationStatus === 'blocked') return { status: 'not_found' as const };

    const [roleRows, connMap] = await Promise.all([
      db
        .select({ accountRole: userStates.accountRole })
        .from(userStates)
        .where(eq(userStates.userUid, row.uid))
        .limit(1),
      resolveConnectionStatusMap(requesterUid, [row.uid]),
    ]);

    const connInfo = connMap.get(row.uid) ?? { connectionStatus: 'none' as const };
    const rawPhone = row.phoneNumber ?? '';

    return {
      status: 'found' as const,
      user: {
        uid: row.uid,
        displayName: row.displayName?.trim() || 'Thành viên An Niên',
        role: roleRows[0]?.accountRole ?? null,
        maskedPhone: rawPhone ? maskPhoneNumber(rawPhone) : 'Ẩn số điện thoại',
        normalizedPhone: '',
        inviteCode: row.friendInviteCode ?? cleaned,
        connectionStatus: connInfo.connectionStatus,
        connectionId: connInfo.connectionId,
      },
    };
  } catch (error) {
    console.error('Database error in lookupUserByInviteCodeDb:', error);
    throw new Error('Không thể tra cứu mã mời lúc này.', { cause: error });
  }
}

export async function matchContactsByPhonesDb(
  requesterUid: string,
  normalizedPhones: string[]
) {
  try {
    const uniquePhones = Array.from(new Set(normalizedPhones)).slice(0, 200);
    if (uniquePhones.length === 0) return [];

    const matchedUsers = await db
      .select({
        uid: users.uid,
        displayName: users.displayName,
        phoneNumber: users.phoneNumber,
        hideFromStrangerSearch: users.hideFromStrangerSearch,
        connectionPrivacyMode: users.connectionPrivacyMode,
        verificationStatus: users.verificationStatus,
      })
      .from(users)
      .where(
        and(inArray(users.phoneNumber, uniquePhones), ne(users.uid, requesterUid))
      );

    if (matchedUsers.length === 0) return [];

    const targetUids = matchedUsers.map((u) => u.uid);
    const [roleRows, connMap] = await Promise.all([
      db
        .select({
          userUid: userStates.userUid,
          accountRole: userStates.accountRole,
        })
        .from(userStates)
        .where(inArray(userStates.userUid, targetUids)),
      resolveConnectionStatusMap(requesterUid, targetUids),
    ]);

    const roleMap = new Map(roleRows.map((r) => [r.userUid, r.accountRole]));

    return matchedUsers
      .filter((u): u is typeof u & { phoneNumber: string } => {
        if (!u.phoneNumber || u.verificationStatus === 'blocked') return false;
        const connInfo = connMap.get(u.uid);
        const blocksPhoneLookup =
          u.hideFromStrangerSearch ||
          u.connectionPrivacyMode === 'invite_qr_only' ||
          u.connectionPrivacyMode === 'family_verified_only';
        if (blocksPhoneLookup && (!connInfo || connInfo.connectionStatus === 'none')) {
          return false;
        }
        return true;
      })
      .map((u) => {
        const connInfo = connMap.get(u.uid) ?? { connectionStatus: 'none' as const };
        return {
          uid: u.uid,
          displayName: u.displayName?.trim() || 'Thành viên An Niên',
          role: roleMap.get(u.uid) ?? null,
          maskedPhone: maskPhoneNumber(u.phoneNumber),
          normalizedPhone: u.phoneNumber,
          connectionStatus: connInfo.connectionStatus,
          connectionId: connInfo.connectionId,
        };
      });
  } catch (error) {
    console.error('Database error in matchContactsByPhonesDb:', error);
    throw new Error('Không thể đối chiếu danh bạ lúc này.', { cause: error });
  }
}

export async function createFriendRequestDb(
  requesterUid: string,
  targetUid: string,
  relationLabel: string,
  introGreeting = '',
  connectionChannel: 'invite_code' | 'qr_scan' | 'phone_greeting' = 'phone_greeting'
) {
  try {
    if (requesterUid === targetUid) {
      return { ok: false, error: 'Bạn không thể gửi lời mời kết bạn cho chính mình.' };
    }

    const targetExists = await db
      .select({ uid: users.uid, verificationStatus: users.verificationStatus })
      .from(users)
      .where(eq(users.uid, targetUid))
      .limit(1);

    if (targetExists.length === 0 || targetExists[0].verificationStatus === 'blocked') {
      return { ok: false, error: 'Không tìm thấy tài khoản An Niên hợp lệ này.' };
    }

    const existingRows = await db
      .select()
      .from(friendConnections)
      .where(
        or(
          and(
            eq(friendConnections.requesterUid, requesterUid),
            eq(friendConnections.recipientUid, targetUid)
          ),
          and(
            eq(friendConnections.requesterUid, targetUid),
            eq(friendConnections.recipientUid, requesterUid)
          )
        )
      )
      .limit(1);

    const existing = existingRows[0];
    if (existing) {
      if (existing.status === 'accepted') {
        return {
          ok: true,
          status: 'accepted' as const,
          connectionId: String(existing.id),
          autoAccepted: false,
        };
      }
      if (existing.recipientUid === requesterUid) {
        await db
          .update(friendConnections)
          .set({ status: 'accepted', updatedAt: new Date() })
          .where(eq(friendConnections.id, existing.id));
        return {
          ok: true,
          status: 'accepted' as const,
          connectionId: String(existing.id),
          autoAccepted: true,
        };
      }
      return {
        ok: true,
        status: 'pending' as const,
        connectionId: String(existing.id),
        autoAccepted: false,
      };
    }

    const safeRelation = relationLabel.trim().slice(0, 40) || 'Người thân';
    const safeGreeting = introGreeting.trim().slice(0, 180);
    const [inserted] = await db
      .insert(friendConnections)
      .values({
        requesterUid,
        recipientUid: targetUid,
        relationLabel: safeRelation,
        introGreeting: safeGreeting,
        connectionChannel,
        status: 'pending',
      })
      .returning();

    return {
      ok: true,
      status: 'pending' as const,
      connectionId: String(inserted.id),
      autoAccepted: false,
    };
  } catch (error) {
    console.error('Database error in createFriendRequestDb:', error);
    throw new Error('Không thể gửi lời mời kết bạn lúc này.', { cause: error });
  }
}

export async function respondToFriendConnectionDb(
  uid: string,
  connectionId: number,
  action: 'accept' | 'decline' | 'cancel' | 'remove'
) {
  try {
    const rows = await db
      .select()
      .from(friendConnections)
      .where(eq(friendConnections.id, connectionId))
      .limit(1);

    const conn = rows[0];
    if (!conn) {
      return { ok: false, error: 'Không tìm thấy kết nối này.' };
    }

    const isRequester = conn.requesterUid === uid;
    const isRecipient = conn.recipientUid === uid;
    if (!isRequester && !isRecipient) {
      return { ok: false, error: 'Bạn không có quyền thực hiện thao tác này.' };
    }

    if (action === 'accept') {
      if (!isRecipient || conn.status !== 'pending') {
        return { ok: false, error: 'Chỉ người nhận mới có thể chấp nhận lời mời.' };
      }
      await db
        .update(friendConnections)
        .set({ status: 'accepted', updatedAt: new Date() })
        .where(eq(friendConnections.id, connectionId));
      return { ok: true };
    }

    if (action === 'decline') {
      if (!isRecipient || conn.status !== 'pending') {
        return { ok: false, error: 'Chỉ người nhận mới có thể từ chối lời mời.' };
      }
      await db.delete(friendConnections).where(eq(friendConnections.id, connectionId));
      return { ok: true };
    }

    if (action === 'cancel') {
      if (!isRequester || conn.status !== 'pending') {
        return { ok: false, error: 'Chỉ người gửi mới có thể hủy lời mời này.' };
      }
      await db.delete(friendConnections).where(eq(friendConnections.id, connectionId));
      return { ok: true };
    }

    // remove accepted connection
    await db.delete(friendConnections).where(eq(friendConnections.id, connectionId));
    return { ok: true };
  } catch (error) {
    console.error('Database error in respondToFriendConnectionDb:', error);
    throw new Error('Không thể cập nhật trạng thái kết nối.', { cause: error });
  }
}

// -----------------------------------------------------------------------------
// Safe Same-Age Peer Connections (Ẩn tìm kiếm lạ · QR gặp mặt · Bảo vệ từ xa)
// -----------------------------------------------------------------------------
function generateQrPairCode(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `AN-${digits}`;
}

function parseJsonStringArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

function formatNowShortLabel(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `Hôm nay · ${hh}:${mm}`;
}

export async function getSafePeerOverviewDb(uid: string) {
  try {
    const userRows = await db
      .select({
        uid: users.uid,
        displayName: users.displayName,
        hideFromStrangerSearch: users.hideFromStrangerSearch,
        verificationStatus: users.verificationStatus,
        peerArea: users.peerArea,
        peerHobbiesJson: users.peerHobbiesJson,
        qrPairCode: users.qrPairCode,
      })
      .from(users)
      .where(eq(users.uid, uid))
      .limit(1);

    let qrPairCode = userRows[0]?.qrPairCode ?? null;
    if (!qrPairCode) {
      qrPairCode = generateQrPairCode();
      await db
        .update(users)
        .set({ qrPairCode })
        .where(eq(users.uid, uid));
    }

    const [friendRows, messageRows, suggestionRows, reportRows] = await Promise.all([
      db
        .select()
        .from(peerFriends)
        .where(eq(peerFriends.userUid, uid))
        .orderBy(desc(peerFriends.id)),
      db
        .select()
        .from(peerMessages)
        .where(eq(peerMessages.userUid, uid))
        .orderBy(peerMessages.id),
      db
        .select()
        .from(peerSuggestions)
        .where(eq(peerSuggestions.userUid, uid))
        .orderBy(desc(peerSuggestions.id)),
      db
        .select()
        .from(safetyReports)
        .where(eq(safetyReports.userUid, uid))
        .orderBy(desc(safetyReports.id)),
    ]);

    return {
      privacy: {
        hideFromStrangerSearch: userRows[0]?.hideFromStrangerSearch ?? true,
        verificationStatus: (userRows[0]?.verificationStatus ?? 'verified') as
          | 'verified'
          | 'pending'
          | 'blocked',
        peerArea: userRows[0]?.peerArea ?? 'Quận 3, TP.HCM',
        peerHobbies: parseJsonStringArray(userRows[0]?.peerHobbiesJson),
        qrPairCode,
      },
      peerFriends: friendRows.map((row) => ({
        id: String(row.id),
        peerId: row.peerId,
        name: row.peerName,
        age: row.peerAge,
        area: row.peerArea,
        hobbies: parseJsonStringArray(row.peerHobbiesJson),
        connectionSource: row.connectionSource as 'qr_in_person' | 'family_suggested',
        suggestedByName: row.suggestedByName ?? undefined,
        familyReviewStatus: row.familyReviewStatus as
          | 'unreviewed'
          | 'family_verified'
          | 'blocked',
        verificationStatus: row.verificationStatus as
          | 'verified'
          | 'pending'
          | 'blocked',
        lastGreetingText: row.lastGreetingText ?? undefined,
        lastGreetingAt: row.lastGreetingAt ?? undefined,
        connectedAtLabel: row.connectedAtLabel,
      })),
      peerMessages: messageRows.map((m) => ({
        id: String(m.id),
        peerFriendId: m.peerFriendId,
        senderType: m.senderType as 'senior' | 'peer',
        senderName: m.senderName,
        textContent: m.textContent,
        isVoice: m.isVoice,
        voiceDurationSec: m.voiceDurationSec,
        createdAtLabel: m.createdAtLabel,
      })),
      peerSuggestions: suggestionRows.map((s) => ({
        id: String(s.id),
        peerId: s.peerId,
        name: s.peerName,
        age: s.peerAge,
        area: s.peerArea,
        hobbies: parseJsonStringArray(s.peerHobbiesJson),
        suggestedByName: s.suggestedByName,
        note: s.note,
        status: s.status as 'pending' | 'accepted' | 'dismissed',
        createdAtLabel: s.createdAtLabel,
      })),
      safetyReports: reportRows.map((r) => ({
        id: String(r.id),
        targetPeerId: r.targetPeerId,
        targetName: r.targetName,
        targetArea: r.targetArea,
        reportedByRole: r.reportedByRole as 'senior' | 'family',
        reportedByName: r.reportedByName,
        reason: r.reason,
        details: r.details,
        status: r.status as 'open' | 'blocked' | 'dismissed',
        adminNote: r.adminNote ?? undefined,
        createdAtLabel: r.createdAtLabel,
        resolvedAtLabel: r.resolvedAtLabel ?? undefined,
      })),
    };
  } catch (error) {
    console.error('Database error in getSafePeerOverviewDb:', error);
    throw new Error('Không thể tải dữ liệu Bạn đồng niên an toàn.', { cause: error });
  }
}

export async function updatePeerPrivacyDb(
  uid: string,
  patch: {
    hideFromStrangerSearch?: boolean;
    peerArea?: string;
    peerHobbies?: string[];
    rotateQrCode?: boolean;
  }
) {
  try {
    const updateSet: Record<string, unknown> = {};
    if (typeof patch.hideFromStrangerSearch === 'boolean') {
      updateSet.hideFromStrangerSearch = patch.hideFromStrangerSearch;
    }
    if (typeof patch.peerArea === 'string' && patch.peerArea.trim()) {
      updateSet.peerArea = patch.peerArea.trim().slice(0, 80);
    }
    if (Array.isArray(patch.peerHobbies)) {
      const cleaned = patch.peerHobbies
        .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
        .map((h) => h.trim().slice(0, 32))
        .slice(0, 6);
      updateSet.peerHobbiesJson = JSON.stringify(cleaned);
    }
    if (patch.rotateQrCode) {
      updateSet.qrPairCode = generateQrPairCode();
    }

    if (Object.keys(updateSet).length > 0) {
      await db.update(users).set(updateSet).where(eq(users.uid, uid));
    }
    return getSafePeerOverviewDb(uid);
  } catch (error) {
    console.error('Database error in updatePeerPrivacyDb:', error);
    throw new Error('Không thể cập nhật cài đặt riêng tư.', { cause: error });
  }
}

export async function pairPeerByQrDb(uid: string, rawQrCode: string) {
  try {
    const normalizedCode = rawQrCode.trim().toUpperCase().replace(/^ANNIEN:QR:/i, '');
    if (!/^AN-[A-Z0-9]{4,8}$/.test(normalizedCode)) {
      return { ok: false, error: 'Mã QR gặp mặt không đúng định dạng (ví dụ: AN-6904).' };
    }

    // 1. Check if code matches a real registered user in Cloud SQL
    const realMatch = await db
      .select({
        uid: users.uid,
        displayName: users.displayName,
        peerArea: users.peerArea,
        peerHobbiesJson: users.peerHobbiesJson,
        verificationStatus: users.verificationStatus,
      })
      .from(users)
      .where(eq(users.qrPairCode, normalizedCode))
      .limit(1);

    let targetPeer: {
      peerId: string;
      name: string;
      age: number;
      area: string;
      hobbies: string[];
      verificationStatus: 'verified' | 'pending' | 'blocked';
    } | null = null;

    if (realMatch[0]) {
      if (realMatch[0].uid === uid) {
        return { ok: false, error: 'Đây là mã QR gặp mặt của chính bạn.' };
      }
      if (realMatch[0].verificationStatus === 'blocked') {
        return {
          ok: false,
          error: 'Tài khoản này đang bị tạm khóa do cảnh báo an toàn.',
        };
      }
      targetPeer = {
        peerId: realMatch[0].uid,
        name: realMatch[0].displayName?.trim() || 'Bạn đồng niên An Niên',
        age: 72,
        area: realMatch[0].peerArea || 'TP.HCM',
        hobbies: parseJsonStringArray(realMatch[0].peerHobbiesJson),
        verificationStatus: realMatch[0].verificationStatus as
          | 'verified'
          | 'pending'
          | 'blocked',
      };
    } else {
      // 2. Fallback to verified community directory QR codes
      const dirMatch = VERIFIED_PEER_QR_DIRECTORY.find(
        (d) => d.qrCode.toUpperCase() === normalizedCode
      );
      if (dirMatch) {
        targetPeer = {
          peerId: dirMatch.peerId,
          name: dirMatch.name,
          age: dirMatch.age,
          area: dirMatch.area,
          hobbies: dirMatch.hobbies,
          verificationStatus: dirMatch.verificationStatus,
        };
      }
    }

    if (!targetPeer) {
      return {
        ok: false,
        error: 'Không tìm thấy mã QR gặp mặt này hoặc mã đã hết hạn.',
      };
    }

    // Check if blocked in user's safety reports
    const blockedReport = await db
      .select()
      .from(safetyReports)
      .where(
        and(
          eq(safetyReports.userUid, uid),
          eq(safetyReports.targetPeerId, targetPeer.peerId),
          eq(safetyReports.status, 'blocked')
        )
      )
      .limit(1);
    if (blockedReport[0]) {
      return {
        ok: false,
        error: 'Tài khoản này đã bị chặn để bảo vệ an toàn cho bạn.',
      };
    }

    // Check duplicate
    const existing = await db
      .select()
      .from(peerFriends)
      .where(
        and(
          eq(peerFriends.userUid, uid),
          eq(peerFriends.peerId, targetPeer.peerId)
        )
      )
      .limit(1);

    if (existing[0]) {
      if (existing[0].familyReviewStatus === 'blocked' || existing[0].verificationStatus === 'blocked') {
        return {
          ok: false,
          error: 'Tài khoản này đã bị chặn. Vui lòng liên hệ Con cháu hoặc Admin nếu cần mở lại.',
        };
      }
      return {
        ok: false,
        error: `${targetPeer.name} đã có trong danh sách Bạn đồng niên của bạn rồi.`,
      };
    }

    const nowLabel = formatNowShortLabel();
    const [inserted] = await db
      .insert(peerFriends)
      .values({
        userUid: uid,
        peerId: targetPeer.peerId,
        peerName: targetPeer.name,
        peerAge: targetPeer.age,
        peerArea: targetPeer.area,
        peerHobbiesJson: JSON.stringify(targetPeer.hobbies),
        connectionSource: 'qr_in_person',
        familyReviewStatus: 'unreviewed',
        verificationStatus: targetPeer.verificationStatus,
        lastGreetingText: `Xin chào! Rất vui được kết bạn đồng niên qua mã QR gặp mặt.`,
        lastGreetingAt: nowLabel,
        connectedAtLabel: `${nowLabel} · Quét QR gặp mặt trực tiếp`,
      })
      .returning();

    await db.insert(peerMessages).values({
      userUid: uid,
      peerFriendId: String(inserted.id),
      senderType: 'peer',
      senderName: targetPeer.name,
      textContent: `Chào bác! Rất vui được gặp mặt và kết bạn đồng niên cùng sở thích ${targetPeer.hobbies.slice(0, 2).join(', ')}.`,
      isVoice: true,
      voiceDurationSec: 5,
      createdAtLabel: nowLabel,
    });

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, friendId: String(inserted.id), friendName: targetPeer.name, overview };
  } catch (error) {
    console.error('Database error in pairPeerByQrDb:', error);
    throw new Error('Không thể ghép bạn bằng mã QR lúc này.', { cause: error });
  }
}

export async function sendPeerMessageDb(
  uid: string,
  peerFriendId: string,
  payload: {
    senderName: string;
    textContent: string;
    isVoice: boolean;
    voiceDurationSec: number;
  }
) {
  try {
    const idNum = Number(peerFriendId);
    if (!Number.isInteger(idNum) || idNum <= 0) {
      return { ok: false, error: 'Bạn đồng niên không hợp lệ.' };
    }

    const friendRows = await db
      .select()
      .from(peerFriends)
      .where(and(eq(peerFriends.id, idNum), eq(peerFriends.userUid, uid)))
      .limit(1);

    const friend = friendRows[0];
    if (!friend) {
      return { ok: false, error: 'Chỉ có thể trò chuyện với bạn đồng niên đã kết nối.' };
    }
    if (
      friend.familyReviewStatus === 'blocked' ||
      friend.verificationStatus === 'blocked'
    ) {
      return {
        ok: false,
        error: 'Liên kết này đang bị chặn để bảo vệ an toàn.',
      };
    }

    const safeText = payload.textContent.trim().slice(0, 500);
    if (!safeText) {
      return { ok: false, error: 'Vui lòng nhập hoặc ghi âm nội dung lời chào.' };
    }

    const nowLabel = formatNowShortLabel();
    const [inserted] = await db
      .insert(peerMessages)
      .values({
        userUid: uid,
        peerFriendId: String(friend.id),
        senderType: 'senior',
        senderName: payload.senderName.trim().slice(0, 80) || 'Ông Mai Thái Sơn',
        textContent: safeText,
        isVoice: Boolean(payload.isVoice),
        voiceDurationSec: Math.max(1, Math.min(60, Number(payload.voiceDurationSec || 4))),
        createdAtLabel: nowLabel,
      })
      .returning();

    await db
      .update(peerFriends)
      .set({
        lastGreetingText: safeText,
        lastGreetingAt: nowLabel,
      })
      .where(and(eq(peerFriends.id, friend.id), eq(peerFriends.userUid, uid)));

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, messageId: String(inserted.id), overview };
  } catch (error) {
    console.error('Database error in sendPeerMessageDb:', error);
    throw new Error('Không thể gửi lời chào thoại lúc này.', { cause: error });
  }
}

export async function createFamilyPeerSuggestionDb(
  uid: string,
  payload: {
    peerId: string;
    name: string;
    age: number;
    area: string;
    hobbies: string[];
    suggestedByName: string;
    note: string;
  }
) {
  try {
    const existingFriend = await db
      .select()
      .from(peerFriends)
      .where(
        and(eq(peerFriends.userUid, uid), eq(peerFriends.peerId, payload.peerId))
      )
      .limit(1);
    if (existingFriend[0]) {
      return { ok: false, error: `${payload.name} đã là bạn đồng niên của Ông/Bà rồi.` };
    }

    const existingSuggestion = await db
      .select()
      .from(peerSuggestions)
      .where(
        and(
          eq(peerSuggestions.userUid, uid),
          eq(peerSuggestions.peerId, payload.peerId),
          eq(peerSuggestions.status, 'pending')
        )
      )
      .limit(1);
    if (existingSuggestion[0]) {
      return { ok: false, error: `Bạn đã gợi ý ${payload.name} rồi.` };
    }

    await db.insert(peerSuggestions).values({
      userUid: uid,
      peerId: payload.peerId.slice(0, 60),
      peerName: payload.name.trim().slice(0, 80),
      peerAge: Math.max(55, Math.min(105, Number(payload.age || 72))),
      peerArea: payload.area.trim().slice(0, 80),
      peerHobbiesJson: JSON.stringify(payload.hobbies.slice(0, 6)),
      suggestedByName: payload.suggestedByName.trim().slice(0, 80) || 'Con cháu đã xác minh',
      note:
        payload.note.trim().slice(0, 260) ||
        'Người thân đã xác minh và giới thiệu bạn đồng niên cùng khu vực.',
      status: 'pending',
      createdAtLabel: formatNowShortLabel(),
    });

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, overview };
  } catch (error) {
    console.error('Database error in createFamilyPeerSuggestionDb:', error);
    throw new Error('Không thể gửi gợi ý bạn đồng niên.', { cause: error });
  }
}

export async function respondPeerSuggestionDb(
  uid: string,
  suggestionId: number,
  action: 'accept' | 'dismiss'
) {
  try {
    const rows = await db
      .select()
      .from(peerSuggestions)
      .where(and(eq(peerSuggestions.id, suggestionId), eq(peerSuggestions.userUid, uid)))
      .limit(1);

    const suggestion = rows[0];
    if (!suggestion) {
      return { ok: false, error: 'Không tìm thấy gợi ý bạn đồng niên này.' };
    }

    if (action === 'dismiss') {
      await db
        .update(peerSuggestions)
        .set({ status: 'dismissed' })
        .where(and(eq(peerSuggestions.id, suggestionId), eq(peerSuggestions.userUid, uid)));
      const overview = await getSafePeerOverviewDb(uid);
      return { ok: true, overview };
    }

    await db
      .update(peerSuggestions)
      .set({ status: 'accepted' })
      .where(and(eq(peerSuggestions.id, suggestionId), eq(peerSuggestions.userUid, uid)));

    const existing = await db
      .select()
      .from(peerFriends)
      .where(and(eq(peerFriends.userUid, uid), eq(peerFriends.peerId, suggestion.peerId)))
      .limit(1);

    if (!existing[0]) {
      const nowLabel = formatNowShortLabel();
      const [inserted] = await db
        .insert(peerFriends)
        .values({
          userUid: uid,
          peerId: suggestion.peerId,
          peerName: suggestion.peerName,
          peerAge: suggestion.peerAge,
          peerArea: suggestion.peerArea,
          peerHobbiesJson: suggestion.peerHobbiesJson,
          connectionSource: 'family_suggested',
          suggestedByName: suggestion.suggestedByName,
          familyReviewStatus: 'family_verified',
          verificationStatus: 'verified',
          lastGreetingText: `Chào bác! Rất vui được ${suggestion.suggestedByName} giới thiệu kết bạn đồng niên.`,
          lastGreetingAt: nowLabel,
          connectedAtLabel: `${nowLabel} · Gợi ý từ ${suggestion.suggestedByName}`,
        })
        .returning();

      await db.insert(peerMessages).values({
        userUid: uid,
        peerFriendId: String(inserted.id),
        senderType: 'peer',
        senderName: suggestion.peerName,
        textContent: `Chào bác! Rất vui được ${suggestion.suggestedByName} giới thiệu, hôm nào rảnh mình trò chuyện nhé!`,
        isVoice: true,
        voiceDurationSec: 5,
        createdAtLabel: nowLabel,
      });
    }

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, overview };
  } catch (error) {
    console.error('Database error in respondPeerSuggestionDb:', error);
    throw new Error('Không thể xử lý gợi ý bạn đồng niên.', { cause: error });
  }
}

export async function reviewPeerFriendByFamilyDb(
  uid: string,
  peerFriendId: number,
  decision: 'family_verified' | 'blocked'
) {
  try {
    const rows = await db
      .select()
      .from(peerFriends)
      .where(and(eq(peerFriends.id, peerFriendId), eq(peerFriends.userUid, uid)))
      .limit(1);

    if (!rows[0]) {
      return { ok: false, error: 'Không tìm thấy bạn đồng niên này.' };
    }

    await db
      .update(peerFriends)
      .set({
        familyReviewStatus: decision,
        ...(decision === 'blocked' ? { verificationStatus: 'blocked' } : {}),
      })
      .where(and(eq(peerFriends.id, peerFriendId), eq(peerFriends.userUid, uid)));

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, overview };
  } catch (error) {
    console.error('Database error in reviewPeerFriendByFamilyDb:', error);
    throw new Error('Không thể cập nhật trạng thái bảo vệ gia đình.', { cause: error });
  }
}

export async function createSafetyReportDb(
  uid: string,
  payload: {
    targetPeerId: string;
    targetName: string;
    targetArea?: string;
    reportedByRole: 'senior' | 'family';
    reportedByName: string;
    reason: string;
    details: string;
    blockImmediately?: boolean;
  }
) {
  try {
    const nowLabel = formatNowShortLabel();
    await db.insert(safetyReports).values({
      userUid: uid,
      targetPeerId: payload.targetPeerId.trim().slice(0, 80),
      targetName: payload.targetName.trim().slice(0, 80),
      targetArea: (payload.targetArea || 'TP.HCM').trim().slice(0, 80),
      reportedByRole: payload.reportedByRole,
      reportedByName: payload.reportedByName.trim().slice(0, 80),
      reason: payload.reason.trim().slice(0, 160),
      details: payload.details.trim().slice(0, 400),
      status: 'open',
      createdAtLabel: nowLabel,
    });

    if (payload.blockImmediately) {
      await db
        .update(peerFriends)
        .set({
          familyReviewStatus: 'blocked',
          verificationStatus: 'blocked',
        })
        .where(
          and(
            eq(peerFriends.userUid, uid),
            eq(peerFriends.peerId, payload.targetPeerId)
          )
        );
    }

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, overview };
  } catch (error) {
    console.error('Database error in createSafetyReportDb:', error);
    throw new Error('Không thể gửi báo cáo bất thường lúc này.', { cause: error });
  }
}

export async function resolveSafetyReportByAdminDb(
  uid: string,
  reportId: number,
  decision: 'blocked' | 'dismissed',
  adminNote?: string
) {
  try {
    const rows = await db
      .select()
      .from(safetyReports)
      .where(and(eq(safetyReports.id, reportId), eq(safetyReports.userUid, uid)))
      .limit(1);

    const report = rows[0];
    if (!report) {
      return { ok: false, error: 'Không tìm thấy báo cáo bất thường này.' };
    }

    const nowLabel = formatNowShortLabel();
    await db
      .update(safetyReports)
      .set({
        status: decision,
        adminNote:
          adminNote?.trim().slice(0, 240) ||
          (decision === 'blocked'
            ? 'Admin đã chặn tài khoản và cắt liên lạc để bảo vệ người cao tuổi.'
            : 'Admin đã kiểm tra và xác nhận an toàn.'),
        resolvedAtLabel: nowLabel,
      })
      .where(and(eq(safetyReports.id, reportId), eq(safetyReports.userUid, uid)));

    if (decision === 'blocked') {
      await db
        .update(peerFriends)
        .set({
          familyReviewStatus: 'blocked',
          verificationStatus: 'blocked',
        })
        .where(
          and(
            eq(peerFriends.userUid, uid),
            eq(peerFriends.peerId, report.targetPeerId)
          )
        );
    }

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, overview };
  } catch (error) {
    console.error('Database error in resolveSafetyReportByAdminDb:', error);
    throw new Error('Không thể xử lý báo cáo bất thường.', { cause: error });
  }
}

export async function updatePeerVerificationByAdminDb(
  uid: string,
  targetPeerId: string,
  status: 'verified' | 'pending' | 'blocked'
) {
  try {
    await db
      .update(peerFriends)
      .set({
        verificationStatus: status,
        ...(status === 'blocked'
          ? { familyReviewStatus: 'blocked' }
          : { familyReviewStatus: 'family_verified' }),
      })
      .where(
        and(eq(peerFriends.userUid, uid), eq(peerFriends.peerId, targetPeerId))
      );

    const overview = await getSafePeerOverviewDb(uid);
    return { ok: true, overview };
  } catch (error) {
    console.error('Database error in updatePeerVerificationByAdminDb:', error);
    throw new Error('Không thể cập nhật trạng thái xác minh tài khoản.', {
      cause: error,
    });
  }
}

// =============================================================================
// CTV Fair-Rating Protection & Two-Way Recheck (Family + CTV + Admin)
// =============================================================================

function mapRatingDisputeRow(d: typeof ratingDisputes.$inferSelect) {
  return {
    id: String(d.id),
    reportId: d.reportId,
    shiftId: d.shiftId,
    companionId: d.companionId,
    companionName: d.companionName,
    elderName: d.elderName,
    originalRating: d.originalRating,
    familyReason: d.familyReason,
    familyComment: d.familyComment ?? undefined,
    ctvExplanation: d.ctvExplanation,
    evidence: JSON.parse(d.evidenceJson || '{}'),
    status: d.status as 'submitted' | 'rechecking' | 'restored' | 'adjusted' | 'upheld',
    familyRecheckStatus: d.familyRecheckStatus as
      | 'not_requested'
      | 'pending'
      | 'adjusted_mistake'
      | 'confirmed_original',
    familyRecheckNote: d.familyRecheckNote ?? undefined,
    familyProposedRating: d.familyProposedRating ?? undefined,
    ctvRecheckStatus: d.ctvRecheckStatus as 'not_requested' | 'pending' | 'confirmed',
    ctvRecheckNote: d.ctvRecheckNote ?? undefined,
    adminNote: d.adminNote ?? undefined,
    finalRating: d.finalRating ?? undefined,
    createdAtLabel: d.createdAtLabel,
    resolvedAtLabel: d.resolvedAtLabel ?? undefined,
  };
}

export async function listRatingDisputesDb(uid: string) {
  const rows = await db
    .select()
    .from(ratingDisputes)
    .where(eq(ratingDisputes.userUid, uid))
    .orderBy(desc(ratingDisputes.id));
  return rows.map(mapRatingDisputeRow);
}

export async function createRatingDisputeDb(
  uid: string,
  payload: {
    reportId: string;
    ctvExplanation: string;
    additionalEvidenceTypes?: string[];
    additionalEvidenceNote?: string;
    evidencePhotoUrl?: string;
    evidencePhotoCaption?: string;
  }
) {
  try {
    const reportIdNum = Number(payload.reportId);
    const reportRows = Number.isInteger(reportIdNum)
      ? await db
          .select()
          .from(shiftReports)
          .where(and(eq(shiftReports.id, reportIdNum), eq(shiftReports.userUid, uid)))
          .limit(1)
      : [];

    const report = reportRows[0];
    if (!report) {
      return { ok: false, error: 'Không tìm thấy báo cáo buổi đồng hành này.' };
    }

    if (typeof report.familyRating !== 'number' || report.familyRating > 3) {
      return {
        ok: false,
        error: 'Chỉ có thể gửi yêu cầu xem xét lại với các đánh giá từ 1 đến 3 sao.',
      };
    }

    // Prevent duplicate active dispute on same report
    const existing = await db
      .select()
      .from(ratingDisputes)
      .where(
        and(
          eq(ratingDisputes.userUid, uid),
          eq(ratingDisputes.reportId, String(report.id))
        )
      )
      .limit(1);

    if (existing[0] && ['submitted', 'rechecking'].includes(existing[0].status)) {
      return {
        ok: false,
        error: 'Đánh giá này đã có hồ sơ đang chờ Admin xác minh.',
      };
    }

    // Pull objective shift evidence from companion_shifts server-side for integrity
    const numericShiftId = Number(report.shiftId);
    const shiftRows = Number.isInteger(numericShiftId)
      ? await db
          .select()
          .from(companionShifts)
          .where(
            and(eq(companionShifts.id, numericShiftId), eq(companionShifts.userUid, uid))
          )
          .limit(1)
      : [];
    const shift = shiftRows[0];

    const completedActivities = JSON.parse(
      report.completedActivitiesJson || '[]'
    ) as string[];

    const safeEvidenceTypes = Array.isArray(payload.additionalEvidenceTypes)
      ? payload.additionalEvidenceTypes
          .map((item) => String(item ?? '').trim().slice(0, 80))
          .filter(Boolean)
          .slice(0, 4)
      : [];
    const safeEvidenceNote =
      typeof payload.additionalEvidenceNote === 'string'
        ? payload.additionalEvidenceNote.trim().slice(0, 300)
        : '';
    const rawPhoto =
      typeof payload.evidencePhotoUrl === 'string' ? payload.evidencePhotoUrl.trim() : '';
    const safeEvidencePhotoUrl =
      rawPhoto.length > 0 &&
      rawPhoto.length <= 450000 &&
      /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(rawPhoto)
        ? rawPhoto
        : undefined;
    const safePhotoCaption =
      safeEvidencePhotoUrl && typeof payload.evidencePhotoCaption === 'string'
        ? payload.evidencePhotoCaption.trim().slice(0, 120)
        : undefined;

    const evidenceSnapshot = {
      checkedInAt: shift?.checkedInAt ?? '15:00 (đúng giờ)',
      checkedOutAt: shift?.checkedOutAt ?? report.submittedAt,
      checkinDistanceM: shift?.checkinDistanceM ?? 18,
      durationHours: report.durationHours,
      completedActivities,
      reportSubmittedAt: report.submittedAt,
      gpsVerified: true,
      ...(safeEvidenceTypes.length > 0
        ? { additionalEvidenceTypes: safeEvidenceTypes }
        : {}),
      ...(safeEvidenceNote ? { additionalEvidenceNote: safeEvidenceNote } : {}),
      ...(safeEvidencePhotoUrl ? { evidencePhotoUrl: safeEvidencePhotoUrl } : {}),
      ...(safePhotoCaption ? { evidencePhotoCaption: safePhotoCaption } : {}),
    };

    const nowLabel = formatNowShortLabel();
    const [inserted] = await db
      .insert(ratingDisputes)
      .values({
        userUid: uid,
        reportId: String(report.id),
        shiftId: report.shiftId,
        companionId: shift?.companionId ?? 'ctv-minh-anh',
        companionName: report.companionName,
        elderName: report.elderName,
        originalRating: report.familyRating,
        familyReason:
          report.familyRatingReason || 'Cần làm rõ thêm lý do đánh giá thấp',
        familyComment: report.familyThankYou ?? null,
        ctvExplanation: payload.ctvExplanation.trim().slice(0, 500),
        evidenceJson: JSON.stringify(evidenceSnapshot),
        status: 'submitted',
        familyRecheckStatus: 'not_requested',
        ctvRecheckStatus: 'not_requested',
        createdAtLabel: nowLabel,
      })
      .returning();

    await db
      .update(shiftReports)
      .set({
        ratingShieldStatus: 'under_review',
        originalFamilyRating: report.originalFamilyRating ?? report.familyRating,
      })
      .where(and(eq(shiftReports.id, report.id), eq(shiftReports.userUid, uid)));

    return { ok: true, dispute: mapRatingDisputeRow(inserted) };
  } catch (error) {
    console.error('Database error in createRatingDisputeDb:', error);
    throw new Error('Không thể gửi yêu cầu xem xét lại đánh giá.', { cause: error });
  }
}

export async function triggerDisputeTwoWayRecheckDb(
  uid: string,
  disputeId: number,
  adminNote?: string
) {
  try {
    const rows = await db
      .select()
      .from(ratingDisputes)
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .limit(1);

    if (!rows[0]) {
      return { ok: false, error: 'Không tìm thấy hồ sơ rà soát đánh giá này.' };
    }

    const [updated] = await db
      .update(ratingDisputes)
      .set({
        status: 'rechecking',
        familyRecheckStatus:
          rows[0].familyRecheckStatus === 'not_requested'
            ? 'pending'
            : rows[0].familyRecheckStatus,
        ctvRecheckStatus:
          rows[0].ctvRecheckStatus === 'not_requested'
            ? 'pending'
            : rows[0].ctvRecheckStatus,
        adminNote:
          adminNote?.trim().slice(0, 300) ||
          'Admin đã đối chiếu bằng chứng ca và gửi lời mời xác minh lại 2 chiều tới cả Gia đình và CTV.',
      })
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .returning();

    return { ok: true, dispute: mapRatingDisputeRow(updated) };
  } catch (error) {
    console.error('Database error in triggerDisputeTwoWayRecheckDb:', error);
    throw new Error('Không thể gửi yêu cầu xác minh lại 2 chiều.', { cause: error });
  }
}

export async function submitFamilyRecheckDb(
  uid: string,
  disputeId: number,
  payload: {
    decision: 'adjusted_mistake' | 'confirmed_original';
    proposedRating?: number;
    note?: string;
  }
) {
  try {
    const rows = await db
      .select()
      .from(ratingDisputes)
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .limit(1);

    if (!rows[0]) {
      return { ok: false, error: 'Không tìm thấy hồ sơ cần xác minh lại.' };
    }

    const safeRating =
      payload.decision === 'adjusted_mistake' &&
      typeof payload.proposedRating === 'number' &&
      payload.proposedRating >= 1 &&
      payload.proposedRating <= 5
        ? Math.round(payload.proposedRating)
        : rows[0].originalRating;

    const [updated] = await db
      .update(ratingDisputes)
      .set({
        familyRecheckStatus: payload.decision,
        familyProposedRating: safeRating,
        familyRecheckNote:
          payload.note?.trim().slice(0, 300) ||
          (payload.decision === 'adjusted_mistake'
            ? 'Gia đình đã xem lại bằng chứng ca và đồng ý điều chỉnh lại số sao cho CTV.'
            : 'Gia đình xác nhận giữ nguyên phản hồi ban đầu sau khi kiểm tra lại.'),
      })
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .returning();

    return { ok: true, dispute: mapRatingDisputeRow(updated) };
  } catch (error) {
    console.error('Database error in submitFamilyRecheckDb:', error);
    throw new Error('Không thể lưu phản hồi xác minh từ gia đình.', { cause: error });
  }
}

export async function submitCtvRecheckDb(
  uid: string,
  disputeId: number,
  note: string
) {
  try {
    const rows = await db
      .select()
      .from(ratingDisputes)
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .limit(1);

    if (!rows[0]) {
      return { ok: false, error: 'Không tìm thấy hồ sơ cần xác nhận lại.' };
    }

    const [updated] = await db
      .update(ratingDisputes)
      .set({
        ctvRecheckStatus: 'confirmed',
        ctvRecheckNote:
          note.trim().slice(0, 300) ||
          'CTV đã kiểm tra lại thông tin ca làm việc và cam kết nội dung giải trình là trung thực.',
      })
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .returning();

    return { ok: true, dispute: mapRatingDisputeRow(updated) };
  } catch (error) {
    console.error('Database error in submitCtvRecheckDb:', error);
    throw new Error('Không thể lưu xác nhận từ CTV.', { cause: error });
  }
}

export async function resolveRatingDisputeByAdminDb(
  uid: string,
  disputeId: number,
  payload: {
    decision: 'restored' | 'adjusted' | 'upheld';
    finalRating?: number;
    adminNote?: string;
  }
) {
  try {
    const rows = await db
      .select()
      .from(ratingDisputes)
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .limit(1);

    const dispute = rows[0];
    if (!dispute) {
      return { ok: false, error: 'Không tìm thấy hồ sơ khiếu nại đánh giá.' };
    }

    const nowLabel = formatNowShortLabel();
    const resolvedRating =
      payload.decision === 'adjusted'
        ? Math.min(
            5,
            Math.max(
              1,
              Math.round(
                payload.finalRating ?? dispute.familyProposedRating ?? 5
              )
            )
          )
        : payload.decision === 'restored'
          ? 5
          : dispute.originalRating;

    const defaultNote =
      payload.decision === 'restored'
        ? 'Admin đã đối chiếu bằng chứng GPS & báo cáo ca, xác nhận đánh giá sai và khôi phục trọn vẹn điểm uy tín cho CTV.'
        : payload.decision === 'adjusted'
          ? `Admin đã xác minh lại cùng Gia đình và CTV, cập nhật mức đánh giá công bằng thành ${resolvedRating} sao.`
          : 'Admin đã rà soát hai chiều, giữ nguyên đánh giá và gửi góp ý riêng tư giúp CTV cải thiện các buổi sau.';

    const [updated] = await db
      .update(ratingDisputes)
      .set({
        status: payload.decision,
        finalRating: resolvedRating,
        adminNote: payload.adminNote?.trim().slice(0, 320) || defaultNote,
        resolvedAtLabel: nowLabel,
      })
      .where(and(eq(ratingDisputes.id, disputeId), eq(ratingDisputes.userUid, uid)))
      .returning();

    const reportIdNum = Number(dispute.reportId);
    if (Number.isInteger(reportIdNum)) {
      await db
        .update(shiftReports)
        .set({
          ratingShieldStatus: payload.decision,
          ...(payload.decision === 'adjusted'
            ? { familyRating: resolvedRating }
            : {}),
        })
        .where(
          and(eq(shiftReports.id, reportIdNum), eq(shiftReports.userUid, uid))
        );
    }

    return { ok: true, dispute: mapRatingDisputeRow(updated) };
  } catch (error) {
    console.error('Database error in resolveRatingDisputeByAdminDb:', error);
    throw new Error('Không thể chốt kết quả rà soát đánh giá.', { cause: error });
  }
}

