export type UserRole = 'senior' | 'family' | 'volunteer' | 'admin';
export type AppMode = 'real' | 'demo';
export type ViewLayoutMode = 'phone' | 'desktop';

export interface LocketVoiceReply {
  id: string;
  locketPostId: string;
  senderName: string;
  transcript: string;
  durationSec: number;
  audioUrl?: string;
  createdAt: string;
}

export type LiveLocketDeliveryMode = 'shared_account' | 'two_accounts';

export interface LocketRecipientTarget {
  mode: LiveLocketDeliveryMode;
  recipientUid?: string;
  recipientName?: string;
  recipientAvatar?: string;
}

export type LocketFavoriteActorRole = 'senior' | 'family';

export interface LocketLikedBy {
  uid: string;
  displayName: string;
  role: LocketFavoriteActorRole;
}

export interface LocketPost {
  id: string;
  imageUrl: string;
  caption: string;
  senderName: string;
  senderRelation: string;
  senderAvatar: string;
  createdAt: string;
  voiceAudioUrl?: string;
  voiceDurationSec?: number;
  replies?: LocketVoiceReply[];
  // Real-time high-speed Locket metadata (optional for legacy/demo posts)
  isLiveSync?: boolean;
  deliveryMode?: LiveLocketDeliveryMode;
  participantUids?: string[];
  senderUid?: string;
  senderDeviceId?: string;
  recipientUid?: string;
  recipientName?: string;
  seenByRecipientAtMs?: number;
  seenByRecipientLabel?: string;
  createdAtMs?: number;
  // Canonical Firestore real-time heart / like state
  liked?: boolean;
  likedBy?: LocketLikedBy | null;
  likedAtMs?: number | null;
  // Real-time favorite keepsake vault metadata (kept synced with liked/likedBy/likedAt)
  isFavorite?: boolean;
  favoritedAtMs?: number;
  favoritedAtLabel?: string;
  favoritedByRole?: LocketFavoriteActorRole | '';
  favoritedByName?: string;
}

export type ReminderCategory = 'medicine' | 'activity' | 'meal';

export interface Reminder {
  id: string;
  time: string;
  title: string;
  note?: string;
  category: ReminderCategory;
  completed: boolean;
  completedAt?: string;
  addedBy: string;
}

export type MedicationSessionId = 'morning' | 'noon' | 'afternoon' | 'evening';
export type PillShape = 'round' | 'capsule' | 'oval';
export type PillColor = 'white' | 'yellow' | 'green' | 'blue' | 'pink' | 'orange';

export interface MedicationPill {
  id: string;
  name: string;
  dosage: string;
  timingNote: string;
  shape: PillShape;
  color: PillColor;
}

export interface MedicationSlot {
  id: MedicationSessionId;
  label: string;
  time: string;
  pills: MedicationPill[];
  taken: boolean;
  takenAt?: string;
}

export type SeniorFontScale = 'normal' | 'large' | 'xlarge';
export type SeniorThemeMode = 'warm' | 'contrast' | 'night';
export type SeniorVoiceSpeed = 'slow' | 'normal' | 'fast';

export interface SeniorDisplaySettings {
  fontScale: SeniorFontScale;
  themeMode: SeniorThemeMode;
  voiceSpeed: SeniorVoiceSpeed;
}

export interface CompanionProfile {
  id: string;
  name: string;
  university: string;
  major: string;
  year: string;
  avatar: string;
  rating: number;
  reviewCount: number;
  completedShifts: number;
  totalHours: number;
  verifiedDocs: string[];
  specialties: string[];
  bio: string;
  phone: string;
}

export type ShiftStatus = 'available' | 'upcoming' | 'checked_in' | 'completed';
export type ShiftType = 'community' | 'paid';
export type SessionDurationHours = 1 | 2 | 3;
export type PaymentVerificationStatus = 'pending_verification' | 'verified';
export type PaymentMode = 'single_session' | 'monthly_package' | 'free_weekly_quota';
export type PaymentMethod = 'vietqr' | 'free_weekly_quota';
export type PayoutStatus = 'pending' | 'paid' | 'rejected';

export interface WeeklyQuotaState {
  seniorFreeHoursLimit: number;
  seniorFreeHoursUsed: number;
  seniorFreeHoursRemaining: number;
  ctvCommunityHoursTarget: number;
  ctvCommunityHoursDone: number;
  ctvCommunityHoursRemaining: number;
  ctvPaidShiftsUnlocked: boolean;
}

export interface CompanionShift {
  id: string;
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
  status: ShiftStatus;
  shiftType?: ShiftType;
  isFreeWeeklyQuota?: boolean;
  checkedInAt?: string;
  checkedOutAt?: string;
  checkinLat?: number;
  checkinLng?: number;
  checkinAccuracyM?: number;
  checkinDistanceM?: number;
  durationHours: number;
  packageName?: string;
  insuranceFee?: number;
  familyTotalPaid?: number;
  platformCommission?: number;
  familyPolicyAccepted?: boolean;
  volunteerPolicyAccepted?: boolean;
  paymentStatus?: PaymentVerificationStatus;
  paymentCode?: string;
}

export interface PaymentTransaction {
  id: string;
  paymentCode: string;
  shiftId?: string;
  elderName: string;
  companionId: string;
  companionName: string;
  packageName: string;
  paymentMode: PaymentMode;
  sessionsCount: number;
  durationHours?: number;
  serviceAmount: number;
  insuranceAmount: number;
  platformCommission: number;
  companionPayout: number;
  totalAmount: number;
  method: PaymentMethod;
  platformSponsoredInsurance?: boolean;
  status: PaymentVerificationStatus;
  createdAt: string;
  verifiedAt?: string;
}

export interface PayoutRequest {
  id: string;
  companionId: string;
  companionName: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  amount: number;
  status: PayoutStatus;
  referenceCode?: string;
  note?: string;
  createdAt: string;
  processedAt?: string;
}

export type ElderMood = 'happy' | 'calm' | 'tired';

export type RatingShieldStatus =
  | 'normal'
  | 'under_review'
  | 'restored'
  | 'adjusted'
  | 'upheld';

export type RatingDisputeStatus =
  | 'submitted'
  | 'rechecking'
  | 'restored'
  | 'adjusted'
  | 'upheld';

export type FamilyRecheckStatus =
  | 'not_requested'
  | 'pending'
  | 'adjusted_mistake'
  | 'confirmed_original';

export type CtvRecheckStatus = 'not_requested' | 'pending' | 'confirmed';

export interface ShiftEvidenceSnapshot {
  checkedInAt?: string;
  checkedOutAt?: string;
  checkinDistanceM?: number;
  durationHours: number;
  completedActivities: string[];
  reportSubmittedAt: string;
  gpsVerified: boolean;
  additionalEvidenceTypes?: string[];
  additionalEvidenceNote?: string;
  evidencePhotoUrl?: string;
  evidencePhotoCaption?: string;
}

export interface RatingDispute {
  id: string;
  reportId: string;
  shiftId: string;
  companionId: string;
  companionName: string;
  elderName: string;
  originalRating: number;
  familyReason: string;
  familyComment?: string;
  ctvExplanation: string;
  evidence: ShiftEvidenceSnapshot;
  status: RatingDisputeStatus;
  familyRecheckStatus: FamilyRecheckStatus;
  familyRecheckNote?: string;
  familyProposedRating?: number;
  ctvRecheckStatus: CtvRecheckStatus;
  ctvRecheckNote?: string;
  adminNote?: string;
  finalRating?: number;
  createdAtLabel: string;
  resolvedAtLabel?: string;
}

export interface ShiftReport {
  id: string;
  shiftId: string;
  companionId?: string;
  companionName: string;
  companionAvatar: string;
  elderName: string;
  mood: ElderMood;
  completedActivities: string[];
  note: string;
  submittedAt: string;
  durationHours: number;
  familyRating?: number;
  familyThankYou?: string;
  familyRatingReason?: string;
  ratingShieldStatus?: RatingShieldStatus;
  originalFamilyRating?: number;
  preferredRebook?: boolean;
}

export interface WeeklySummaryData {
  headline: string;
  adherenceSummary: string;
  moodHighlight: string;
  nextWeekTips: string[];
  generatedAt: string;
}

export type SleepQuality = 'good' | 'fair' | 'short';

export interface SleepDayLog {
  id: string;
  dayLabel: string;
  dateShort: string;
  bedTime: string;
  wakeTime: string;
  durationMinutes: number;
  quality: SleepQuality;
}

export interface SleepTrackerState {
  isSleeping: boolean;
  sleepStartedAt: string | null;
  goalHours: number;
  history: SleepDayLog[];
}

export interface EmergencyState {
  active: boolean;
  triggeredAt?: string;
  triggeredBy?: 'senior' | 'volunteer';
  discreet?: boolean;
}

export interface VolunteerProfile {
  id: string;
  name: string;
  university: string;
  major: string;
  studentId: string;
  avatar: string;
  totalHours: number;
  effectiveRating: number;
  tierId: 'bronze' | 'silver' | 'gold' | 'platinum' | 'diamond';
  platformCommissionPct: number;
  ctvSharePct: number;
  ctvHourlyRate: number;
  nextRankHours: number;
  rankTitle: string;
  nextRankTitle: string;
  certificateCode: string;
  joinedDate: string;
}

export interface MedicalID {
  fullName: string;
  age: number;
  bloodType: string;
  conditions: string;
  allergies: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  address: string;
}

export interface GroundingPlaceLink {
  title: string;
  uri: string;
  snippet?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'model';
  content: string;
  groundingLinks?: GroundingPlaceLink[];
}

export type FriendConnectionStatus = 'none' | 'outgoing_pending' | 'incoming_pending' | 'accepted';
export type ConnectionPrivacyMode =
  | 'balanced_greeting'
  | 'invite_qr_only'
  | 'family_verified_only';
export type FriendConnectionChannel = 'invite_code' | 'qr_scan' | 'phone_greeting';

export interface FriendConnection {
  id: string;
  peerUid: string;
  displayName: string;
  role: UserRole | null;
  phoneNumber: string;
  maskedPhone: string;
  relationLabel: string;
  introGreeting?: string;
  connectionChannel?: FriendConnectionChannel;
  status: 'pending' | 'accepted';
  direction: 'incoming' | 'outgoing' | 'accepted';
  createdAtLabel: string;
}

export interface PhoneLookupUser {
  uid: string;
  displayName: string;
  role: UserRole | null;
  maskedPhone: string;
  normalizedPhone: string;
  inviteCode?: string;
  connectionStatus: FriendConnectionStatus;
  connectionId?: string;
}

export interface ContactMatchItem {
  contactName: string;
  normalizedPhone: string;
  formattedPhone: string;
  isOnApp: boolean;
  appUser?: PhoneLookupUser;
}

export type PeerVerificationStatus = 'verified' | 'pending' | 'blocked';
export type PeerConnectionSource = 'qr_in_person' | 'family_suggested';
export type FamilyPeerReviewStatus = 'unreviewed' | 'family_verified' | 'blocked';

export interface PeerPrivacyProfile {
  hideFromStrangerSearch: boolean;
  verificationStatus: PeerVerificationStatus;
  peerArea: string;
  peerHobbies: string[];
  qrPairCode: string;
}

export interface PeerDirectoryProfile {
  peerId: string;
  name: string;
  age: number;
  area: string;
  hobbies: string[];
  qrCode: string;
  verificationStatus: PeerVerificationStatus;
  clubLabel: string;
}

export interface PeerFriend {
  id: string;
  peerId: string;
  name: string;
  age: number;
  area: string;
  hobbies: string[];
  connectionSource: PeerConnectionSource;
  suggestedByName?: string;
  familyReviewStatus: FamilyPeerReviewStatus;
  verificationStatus: PeerVerificationStatus;
  lastGreetingText?: string;
  lastGreetingAt?: string;
  connectedAtLabel: string;
}

export interface PeerMessage {
  id: string;
  peerFriendId: string;
  senderType: 'senior' | 'peer';
  senderName: string;
  textContent: string;
  isVoice: boolean;
  voiceDurationSec: number;
  audioUrl?: string;
  createdAtLabel: string;
}

export interface PeerSuggestion {
  id: string;
  peerId: string;
  name: string;
  age: number;
  area: string;
  hobbies: string[];
  suggestedByName: string;
  note: string;
  status: 'pending' | 'accepted' | 'dismissed';
  createdAtLabel: string;
}

export interface SafetyReport {
  id: string;
  targetPeerId: string;
  targetName: string;
  targetArea: string;
  reportedByRole: 'senior' | 'family';
  reportedByName: string;
  reason: string;
  details: string;
  status: 'open' | 'blocked' | 'dismissed';
  adminNote?: string;
  createdAtLabel: string;
  resolvedAtLabel?: string;
}

export interface UserProfileState {
  displayName: string;
  photoUrl: string;
  email: string;
  googleDisplayName: string | null;
  googlePhotoUrl: string | null;
  isCustomName: boolean;
  isCustomPhoto: boolean;
  isSignedIn: boolean;
}

export type DirectConversationKind = 'shared_account' | 'two_accounts';
export type DirectMessageType = 'text' | 'voice' | 'image';

export interface DirectConversation {
  id: string;
  kind: DirectConversationKind;
  ownerId: string;
  participantUids: string[];
  title: string;
  participantAUid: string;
  participantAName: string;
  participantAAvatar: string;
  participantARole: UserRole;
  participantBUid: string;
  participantBName: string;
  participantBAvatar: string;
  participantBRole: UserRole | '';
  lastMessageText: string;
  lastMessageType: DirectMessageType | '';
  lastMessageSenderUid: string;
  lastMessageSenderPersona: UserRole | '';
  lastMessageSenderName: string;
  lastMessageAtLabel: string;
  lastMessageAtMs: number;
}

export interface DirectMessage {
  id: string;
  conversationId: string;
  participantUids: string[];
  senderUid: string;
  senderPersona: UserRole;
  senderName: string;
  senderAvatar: string;
  senderDeviceId: string;
  messageType: DirectMessageType;
  textContent: string;
  imageUrl: string;
  audioUrl: string;
  voiceDurationSec: number;
  createdAtLabel: string;
  createdAtMs: number;
  pending?: boolean;
}

export interface DirectPresence {
  id: string;
  conversationId: string;
  participantUids: string[];
  uid: string;
  persona: UserRole;
  displayName: string;
  deviceId: string;
  online: boolean;
  lastSeenMs: number;
  lastReadMessageId: string;
  lastReadAtMs: number;
}

export interface GoogleContactEntry {
  resourceName: string;
  displayName: string;
  emails: string[];
  phones: string[];
  photoUrl: string;
}

export interface MatchedGoogleContact extends GoogleContactEntry {
  matchedUser?: {
    uid: string;
    displayName: string;
    photoUrl: string;
    role: UserRole;
    matchedVia: 'email' | 'phone';
  };
}


