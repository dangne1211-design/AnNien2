import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  phoneNumber: text('phone_number'),
  hideFromStrangerSearch: boolean('hide_from_stranger_search').default(true).notNull(),
  verificationStatus: text('verification_status').default('verified').notNull(), // 'verified' | 'pending' | 'blocked'
  peerArea: text('peer_area').default('Quận 3, TP.HCM').notNull(),
  peerHobbiesJson: text('peer_hobbies_json').default('["Cờ tướng","Dưỡng sinh"]').notNull(),
  qrPairCode: text('qr_pair_code'),
  friendInviteCode: text('friend_invite_code'),
  connectionPrivacyMode: text('connection_privacy_mode').default('balanced_greeting').notNull(), // 'balanced_greeting' | 'invite_qr_only' | 'family_verified_only'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const locketPosts = pgTable('locket_posts', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  imageUrl: text('image_url').notNull(),
  caption: text('caption').notNull(),
  senderName: text('sender_name').notNull(),
  senderRelation: text('sender_relation').notNull(),
  senderAvatar: text('sender_avatar').notNull(),
  createdAtLabel: text('created_at_label').notNull(),
  voiceAudioDataUrl: text('voice_audio_data_url'),
  voiceDurationSec: integer('voice_duration_sec'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const locketReplies = pgTable('locket_replies', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  locketPostId: text('locket_post_id').notNull(),
  senderName: text('sender_name').notNull(),
  transcript: text('transcript').notNull(),
  durationSec: integer('duration_sec').default(4).notNull(),
  createdAtLabel: text('created_at_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reminders = pgTable('reminders', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  time: text('time').notNull(),
  title: text('title').notNull(),
  note: text('note'),
  category: text('category').notNull(),
  completed: boolean('completed').default(false).notNull(),
  completedAt: text('completed_at'),
  addedBy: text('added_by').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const companionShifts = pgTable('companion_shifts', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  elderName: text('elder_name').notNull(),
  elderAge: integer('elder_age').notNull(),
  district: text('district').notNull(),
  address: text('address').notNull(),
  dateLabel: text('date_label').notNull(),
  timeRange: text('time_range').notNull(),
  compensation: integer('compensation').notNull(),
  activitiesJson: text('activities_json').notNull(),
  notes: text('notes').notNull(),
  companionId: text('companion_id').notNull(),
  status: text('status').notNull(),
  shiftType: text('shift_type').default('paid').notNull(),
  isFreeWeeklyQuota: boolean('is_free_weekly_quota').default(false).notNull(),
  checkedInAt: text('checked_in_at'),
  checkedOutAt: text('checked_out_at'),
  checkinLat: text('checkin_lat'),
  checkinLng: text('checkin_lng'),
  checkinAccuracyM: integer('checkin_accuracy_m'),
  checkinDistanceM: integer('checkin_distance_m'),
  durationHours: integer('duration_hours').default(2).notNull(),
  packageName: text('package_name'),
  insuranceFee: integer('insurance_fee').default(2000).notNull(),
  familyTotalPaid: integer('family_total_paid').default(242000).notNull(),
  platformCommission: integer('platform_commission').default(48000).notNull(),
  familyPolicyAccepted: boolean('family_policy_accepted').default(true).notNull(),
  volunteerPolicyAccepted: boolean('volunteer_policy_accepted').default(false).notNull(),
  paymentStatus: text('payment_status').default('verified').notNull(),
  paymentCode: text('payment_code'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const paymentTransactions = pgTable('payment_transactions', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  paymentCode: text('payment_code').notNull(),
  shiftId: text('shift_id'),
  elderName: text('elder_name').notNull(),
  companionId: text('companion_id').notNull(),
  companionName: text('companion_name').notNull(),
  packageName: text('package_name').notNull(),
  paymentMode: text('payment_mode').default('single_session').notNull(),
  sessionsCount: integer('sessions_count').default(1).notNull(),
  serviceAmount: integer('service_amount').notNull(),
  insuranceAmount: integer('insurance_amount').notNull(),
  platformCommission: integer('platform_commission').notNull(),
  companionPayout: integer('companion_payout').notNull(),
  totalAmount: integer('total_amount').notNull(),
  method: text('method').default('vietqr').notNull(),
  status: text('status').default('pending_verification').notNull(),
  createdAtLabel: text('created_at_label').notNull(),
  verifiedAtLabel: text('verified_at_label'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payoutRequests = pgTable('payout_requests', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  companionId: text('companion_id').notNull(),
  companionName: text('companion_name').notNull(),
  bankName: text('bank_name').notNull(),
  accountNumber: text('account_number').notNull(),
  accountHolder: text('account_holder').notNull(),
  amount: integer('amount').notNull(),
  status: text('status').default('pending').notNull(),
  referenceCode: text('reference_code'),
  note: text('note'),
  createdAtLabel: text('created_at_label').notNull(),
  processedAtLabel: text('processed_at_label'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const shiftReports = pgTable('shift_reports', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  shiftId: text('shift_id').notNull(),
  companionName: text('companion_name').notNull(),
  companionAvatar: text('companion_avatar').notNull(),
  elderName: text('elder_name').notNull(),
  mood: text('mood').notNull(),
  completedActivitiesJson: text('completed_activities_json').notNull(),
  note: text('note').notNull(),
  submittedAt: text('submitted_at').notNull(),
  durationHours: integer('duration_hours').default(2).notNull(),
  familyRating: integer('family_rating'),
  familyThankYou: text('family_thank_you'),
  familyRatingReason: text('family_rating_reason'),
  ratingShieldStatus: text('rating_shield_status').default('normal').notNull(), // 'normal' | 'under_review' | 'restored' | 'adjusted' | 'upheld'
  originalFamilyRating: integer('original_family_rating'),
  preferredRebook: boolean('preferred_rebook').default(false).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const chatMessages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  sender: text('sender').notNull(),
  content: text('content').notNull(),
  groundingLinksJson: text('grounding_links_json'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const userStates = pgTable('user_states', {
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .primaryKey(),
  accountRole: text('account_role'),
  volunteerHours: integer('volunteer_hours').default(46).notNull(),
  weeklyFreeHoursUsed: integer('weekly_free_hours_used').default(0).notNull(),
  weeklyCommunityHours: integer('weekly_community_hours').default(0).notNull(),
  emergencyActive: boolean('emergency_active').default(false).notNull(),
  emergencyTriggeredAt: text('emergency_triggered_at'),
  emergencyTriggeredBy: text('emergency_triggered_by'),
  preferredCompanionId: text('preferred_companion_id'),
  weeklySummaryJson: text('weekly_summary_json'),
  sleepDataJson: text('sleep_data_json'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appSecuritySettings = pgTable('app_security_settings', {
  id: text('id').primaryKey(),
  adminPinHash: text('admin_pin_hash'),
  adminPinSalt: text('admin_pin_salt'),
  claimedByEmail: text('claimed_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const friendConnections = pgTable('friend_connections', {
  id: serial('id').primaryKey(),
  requesterUid: text('requester_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  recipientUid: text('recipient_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  relationLabel: text('relation_label').default('Người thân').notNull(),
  introGreeting: text('intro_greeting').default('').notNull(),
  connectionChannel: text('connection_channel').default('phone_greeting').notNull(), // 'invite_code' | 'qr_scan' | 'phone_greeting'
  status: text('status').default('pending').notNull(), // 'pending' | 'accepted'
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const peerFriends = pgTable('peer_friends', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  peerId: text('peer_id').notNull(),
  peerName: text('peer_name').notNull(),
  peerAge: integer('peer_age').default(72).notNull(),
  peerArea: text('peer_area').notNull(),
  peerHobbiesJson: text('peer_hobbies_json').default('[]').notNull(),
  connectionSource: text('connection_source').default('qr_in_person').notNull(), // 'qr_in_person' | 'family_suggested'
  suggestedByName: text('suggested_by_name'),
  familyReviewStatus: text('family_review_status').default('unreviewed').notNull(), // 'unreviewed' | 'family_verified' | 'blocked'
  verificationStatus: text('verification_status').default('verified').notNull(), // 'verified' | 'pending' | 'blocked'
  lastGreetingText: text('last_greeting_text'),
  lastGreetingAt: text('last_greeting_at'),
  connectedAtLabel: text('connected_at_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const peerMessages = pgTable('peer_messages', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  peerFriendId: text('peer_friend_id').notNull(),
  senderType: text('sender_type').notNull(), // 'senior' | 'peer'
  senderName: text('sender_name').notNull(),
  textContent: text('text_content').notNull(),
  isVoice: boolean('is_voice').default(true).notNull(),
  voiceDurationSec: integer('voice_duration_sec').default(4).notNull(),
  createdAtLabel: text('created_at_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const peerSuggestions = pgTable('peer_suggestions', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  peerId: text('peer_id').notNull(),
  peerName: text('peer_name').notNull(),
  peerAge: integer('peer_age').default(71).notNull(),
  peerArea: text('peer_area').notNull(),
  peerHobbiesJson: text('peer_hobbies_json').default('[]').notNull(),
  suggestedByName: text('suggested_by_name').notNull(),
  note: text('note').notNull(),
  status: text('status').default('pending').notNull(), // 'pending' | 'accepted' | 'dismissed'
  createdAtLabel: text('created_at_label').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const safetyReports = pgTable('safety_reports', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  targetPeerId: text('target_peer_id').notNull(),
  targetName: text('target_name').notNull(),
  targetArea: text('target_area').default('TP.HCM').notNull(),
  reportedByRole: text('reported_by_role').notNull(), // 'senior' | 'family'
  reportedByName: text('reported_by_name').notNull(),
  reason: text('reason').notNull(),
  details: text('details').notNull(),
  status: text('status').default('open').notNull(), // 'open' | 'blocked' | 'dismissed'
  adminNote: text('admin_note'),
  createdAtLabel: text('created_at_label').notNull(),
  resolvedAtLabel: text('resolved_at_label'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const ratingDisputes = pgTable('rating_disputes', {
  id: serial('id').primaryKey(),
  userUid: text('user_uid')
    .references(() => users.uid, { onDelete: 'cascade' })
    .notNull(),
  reportId: text('report_id').notNull(),
  shiftId: text('shift_id').notNull(),
  companionId: text('companion_id').notNull(),
  companionName: text('companion_name').notNull(),
  elderName: text('elder_name').notNull(),
  originalRating: integer('original_rating').notNull(),
  familyReason: text('family_reason').notNull(),
  familyComment: text('family_comment'),
  ctvExplanation: text('ctv_explanation').notNull(),
  evidenceJson: text('evidence_json').default('{}').notNull(),
  status: text('status').default('submitted').notNull(), // 'submitted' | 'rechecking' | 'restored' | 'adjusted' | 'upheld'
  familyRecheckStatus: text('family_recheck_status').default('not_requested').notNull(), // 'not_requested' | 'pending' | 'adjusted_mistake' | 'confirmed_original'
  familyRecheckNote: text('family_recheck_note'),
  familyProposedRating: integer('family_proposed_rating'),
  ctvRecheckStatus: text('ctv_recheck_status').default('not_requested').notNull(), // 'not_requested' | 'pending' | 'confirmed'
  ctvRecheckNote: text('ctv_recheck_note'),
  adminNote: text('admin_note'),
  finalRating: integer('final_rating'),
  createdAtLabel: text('created_at_label').notNull(),
  resolvedAtLabel: text('resolved_at_label'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
