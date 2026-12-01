# An Niên — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Default Deny**: Every unmatched path is denied (`allow read, write: if false;`).
2. **PII Isolation**: `/users/{userId}` holds private PII (`email`, `phoneNumber`, display preferences) and is readable/writable ONLY by `isOwner(userId)` or `isAdmin()`. Public discovery uses `/publicProfiles/{userId}` and `/inviteCodes/{code}` with ZERO `email` or `phoneNumber` fields and NO blanket `list`.
3. **Zero Privilege Escalation**: Non-admin users can NEVER create or update `accountRole == 'admin'` on `/users/{userId}`, nor write to `/admins/{userId}`. Admin status requires `email_verified == true` and either the bootstrapped admin email (`dangne1211@gmail.com`) or an existing `/admins/{uid}` document.
4. **Master Gate & Parent Existence**: Every subcollection under `/users/{userId}/...` verifies `exists(/databases/$(database)/documents/users/$(userId))` and `ownerId == userId`. Every `/shiftReports/{reportId}` and `/payments/{paymentId}` verifies `exists(/databases/$(database)/documents/shifts/$(incoming().shiftId))` on create, and every `/ratingDisputes/{disputeId}` verifies `exists(/databases/$(database)/documents/shiftReports/$(incoming().reportId))` on create.
5. **Temporal Integrity**: `createdAt == request.time` on create (immutable thereafter) and `updatedAt == request.time` on create and update.
6. **Terminal State Locking**:
   - `/shifts/{shiftId}` cannot be modified by non-admins once `status in ['completed', 'cancelled']`.
   - `/payments/{paymentId}` cannot be modified by non-admins once `status in ['verified', 'refunded']`.
   - `/payouts/{payoutId}` cannot be modified by non-admins once `status in ['paid', 'rejected']`, and only Admins can move a payout from `'pending'` to `'paid'` or `'rejected'`.
   - `/ratingDisputes/{disputeId}` cannot be modified by non-admins once `status in ['restored', 'adjusted', 'upheld']`, and only Admins can resolve disputes.
   - `/users/{userId}/safetyReports/{reportId}` cannot be modified by non-admins once `status in ['blocked', 'dismissed']`.
7. **Verified Users & Path Hardening**: Every write requires `request.auth != null && request.auth.token.email_verified == true`, every single-document ID passes `isValidId(id)`, and every `allow list` strictly evaluates `resource.data` against `request.auth.uid` or `isAdmin()` with zero `get()`/`exists()` calls inside `list`.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **DD-01 Self-Assigned Admin Role Escalation** (`CREATE /users/attackerUid`):
   `{ "uid": "attackerUid", "accountRole": "admin", "email": "attacker@evil.com", ... }` -> Denied because non-admin cannot set `accountRole == 'admin'`.
2. **DD-02 Shadow / Ghost Field Injection** (`CREATE /users/user1/reminders/rem1`):
   `{ "id": "rem1", "ownerId": "user1", ..., "isVerifiedBySystem": true }` -> Denied by strict `keys().hasOnly(...)` schema gate.
3. **DD-03 Identity Spoofing on Create** (`CREATE /shifts/shift1` as `userA`):
   `{ "id": "shift1", "ownerId": "userB", ... }` -> Denied because `incoming().ownerId == request.auth.uid` fails.
4. **DD-04 Unverified Email Spoof of Admin** (`GET /users/victimUid` with `email: "dangne1211@gmail.com"`, `email_verified: false`):
   -> Denied because `isAdmin()` mandates `request.auth.token.email_verified == true`.
5. **DD-05 PII Blanket Read by Non-Owner** (`GET /users/victimUid` as `otherUser`):
   -> Denied because `/users/{userId}` restricts `get` strictly to `isOwner(userId) || isAdmin()`.
6. **DD-06 Unauthorized List Scraping** (`LIST /shifts` without `where('ownerId', '==', uid)` as `otherUser`):
   -> Denied because `allow list` enforces `resource.data.ownerId == request.auth.uid || isAdmin()`.
7. **DD-07 Path Variable ID Poisoning** (`CREATE /users/user1/reminders/..bad$id!`):
   -> Denied by `isValidId(reminderId)` regex `^[a-zA-Z0-9_\-]+$` and `size() <= 128`.
8. **DD-08 Client-Forged Timestamp** (`CREATE /users/user1/reminders/rem2` with `createdAt: "2020-01-01T00:00:00Z"`):
   -> Denied because `incoming().createdAt == request.time` fails.
9. **DD-09 Immortal Field Tampering** (`UPDATE /shifts/shift1` changing `ownerId` or `createdAt`):
   -> Denied by `incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt` and `affectedKeys().hasOnly(...)`.
10. **DD-10 Terminal State Modification** (`UPDATE /payments/pay1` where `existing().status == 'verified'` as owner):
    -> Denied by terminal state lock (`existing().status == 'pending_transfer'`).
11. **DD-11 Payout Self-Approval by Non-Admin** (`UPDATE /payouts/po1` changing `status` to `'paid'` as `ownerId`):
    -> Denied because payout resolution branch requires `isAdmin()`.
12. **DD-12 Orphaned Shift Report / Resource Exhaustion** (`CREATE /shiftReports/rep99` referencing nonexistent `shiftId: "ghost_shift"` or 1MB `note` string):
    -> Denied by `exists(/databases/$(database)/documents/shifts/$(incoming().shiftId))` and `note.size() <= 1000`.
13. **DD-13 Contact Lookup Enumeration / PII Leak** (`LIST /contactLookup` or `CREATE /contactLookup/<hash>` with `ownerId != request.auth.uid`):
    -> Denied because `/contactLookup` enforces `allow list: if false;` and owner-only writes storing zero raw emails or phone numbers.
14. **DD-14 Unauthorized Conversation Hijack or Cross-Account Eavesdrop** (`GET /directConversations/pair_A_B` or `CREATE /directConversations/pair_A_B/messages/m1` as `attackerC`):
    -> Denied because every conversation, message, and presence rule requires `request.auth.uid in participantUids` and Master Gate parent verification on create.
15. **DD-15 Forged Sender Identity or Message Tampering** (`CREATE /directConversations/pair_A_B/messages/m2` with `senderUid != request.auth.uid` or `UPDATE` an existing message):
    -> Denied because `incoming().senderUid == request.auth.uid` and messages enforce `allow update: if false;`.
16. **DD-16 Cross-Account Locket Eavesdrop or Spoofed Broadcast** (`GET /liveLocketPosts/live_1` as non-participant `attackerC`, or `CREATE /liveLocketPosts/live_2` with `senderUid != request.auth.uid` or pre-populated `seenByRecipientAtMs > 0`):
    -> Denied because `/liveLocketPosts` enforces `request.auth.uid in participantUids`, `incoming().senderUid == request.auth.uid`, and clean initial state (`seenByRecipientAtMs == 0 && replies.size() == 0`).
17. **DD-17 Live Locket Original Photo / Caption Tampering on Update** (`UPDATE /liveLocketPosts/live_1` altering `imageUrl`, `caption`, or `participantUids` during a reply/seen update):
    -> Denied because `allow update` freezes `imageUrl`, `caption`, `voiceAudioUrl`, `senderUid`, `recipientUid`, `participantUids`, and restricts `affectedKeys().hasOnly(...)` strictly to allowed action fields.
18. **DD-18 Favorite Keepsake Value Poisoning or Non-Participant Heart Toggle** (`UPDATE /liveLocketPosts/live_1` setting `favoritedByRole: "admin"` or 500-char `favoritedByName` or updating as non-participant `attackerC`):
    -> Denied because `isValidLiveLocketPost` restricts `isFavorite is bool`, `favoritedAtMs >= 0`, `favoritedAtLabel <= 40`, `favoritedByRole in ['', 'senior', 'family']`, `favoritedByName <= 60`, and `allow update` enforces `request.auth.uid in existing().participantUids`.
19. **DD-19 Spoofed `likedBy.uid` or Client-Forged `likedAt` Timestamp** (`UPDATE /liveLocketPosts/live_1` setting `liked: true`, `likedBy: { uid: "victimUid", displayName: "Fake", role: "senior" }`, or client-provided `likedAt != request.time`):
    -> Denied because `isValidLikedBy` validates exact keys (`uid`, `displayName`, `role`) and bounds, and the like update branch requires `incoming().likedBy.uid == request.auth.uid && incoming().likedAt == request.time`.
20. **DD-20 Inconsistent Unlike Payload or Shadow Field in `likedBy`** (`UPDATE /liveLocketPosts/live_1` setting `liked: false` while leaving `likedBy != null` or injecting extra key inside `likedBy`):
    -> Denied because `isValidLikedBy` enforces `keys().hasOnly(['uid', 'displayName', 'role'])` and the unlike state invariant requires `liked == false ==> (likedBy == null && likedAt == null)`.




