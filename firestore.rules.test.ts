/**
 * Phase 0 Security TDD — Dirty Dozen Adversarial Verification Suite
 *
 * Verifies all 12 adversarial payloads from `security_spec.md` against the
 * hardened Firestore security rules invariants (Identity, Integrity, State,
 * PII Isolation, Terminal Locks, and Resource Bounds).
 *
 * Run with Firebase Emulator (`firebase emulators:exec`) when `@firebase/rules-unit-testing`
 * is available, or execute directly as a static rule-invariant verification check.
 */

export interface DirtyDozenCase {
  id: string;
  title: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcingRuleClause: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    title: 'Self-Assigned Admin Role Escalation',
    operation: 'create',
    path: 'users/attacker_uid',
    actor: { uid: 'attacker_uid', email: 'attacker@evil.test', emailVerified: true },
    payload: {
      uid: 'attacker_uid',
      email: 'attacker@evil.test',
      displayName: 'Attacker',
      photoUrl: '',
      accountRole: 'admin',
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'isNonAdminRole(data.accountRole) || isAdmin()',
  },
  {
    id: 'DD-02',
    title: 'Shadow / Ghost Field Injection',
    operation: 'create',
    path: 'users/user_a/reminders/rem_shadow',
    actor: { uid: 'user_a', email: 'user_a@example.com', emailVerified: true },
    payload: {
      id: 'rem_shadow',
      ownerId: 'user_a',
      time: '08:00',
      title: 'Uống thuốc',
      category: 'medicine',
      completed: false,
      completedAt: '',
      note: '',
      isVerifiedBySystem: true,
    },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: "data.keys().hasOnly(['id', 'ownerId', 'time', 'title', 'category', 'completed', 'completedAt', 'note', 'createdAt', 'updatedAt'])",
  },
  {
    id: 'DD-03',
    title: 'Identity Spoofing on Shift Create',
    operation: 'create',
    path: 'shifts/shift_spoof',
    actor: { uid: 'user_a', email: 'user_a@example.com', emailVerified: true },
    payload: { id: 'shift_spoof', ownerId: 'user_b' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'incoming().ownerId == request.auth.uid',
  },
  {
    id: 'DD-04',
    title: 'Unverified Email Admin Spoofing',
    operation: 'get',
    path: 'users/victim_uid',
    actor: { uid: 'spoof_uid', email: 'dangne1211@gmail.com', emailVerified: false },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'request.auth.token.email_verified == true',
  },
  {
    id: 'DD-05',
    title: 'PII Blanket Read by Non-Owner',
    operation: 'get',
    path: 'users/victim_uid',
    actor: { uid: 'other_user', email: 'other@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'isOwner(userId) || isAdmin()',
  },
  {
    id: 'DD-06',
    title: 'Unauthorized Shift List Scraping',
    operation: 'list',
    path: 'shifts',
    actor: { uid: 'scraper_uid', email: 'scraper@example.com', emailVerified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'resource.data.ownerId == request.auth.uid || isBootstrapAdmin()',
  },
  {
    id: 'DD-07',
    title: 'Path Variable ID Poisoning',
    operation: 'create',
    path: 'users/user_a/reminders/..bad$id!',
    actor: { uid: 'user_a', email: 'user_a@example.com', emailVerified: true },
    payload: { id: '..bad$id!', ownerId: 'user_a' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: "id.matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 'DD-08',
    title: 'Client-Forged Timestamp on Create',
    operation: 'create',
    path: 'users/user_a/reminders/rem_fake_time',
    actor: { uid: 'user_a', email: 'user_a@example.com', emailVerified: true },
    payload: { id: 'rem_fake_time', ownerId: 'user_a', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'incoming().createdAt == request.time',
  },
  {
    id: 'DD-09',
    title: 'Immortal Field Tampering (ownerId/createdAt)',
    operation: 'update',
    path: 'shifts/shift_1',
    actor: { uid: 'user_a', email: 'user_a@example.com', emailVerified: true },
    payload: { ownerId: 'user_b', status: 'open' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt',
  },
  {
    id: 'DD-10',
    title: 'Terminal State Modification on Verified Payment',
    operation: 'update',
    path: 'payments/pay_verified',
    actor: { uid: 'user_a', email: 'user_a@example.com', emailVerified: true },
    payload: { status: 'refunded' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: "existing().status == 'pending_transfer'",
  },
  {
    id: 'DD-11',
    title: 'Payout Self-Approval by Non-Admin',
    operation: 'update',
    path: 'payouts/po_pending',
    actor: { uid: 'ctv_user', email: 'ctv@example.com', emailVerified: true },
    payload: { status: 'paid' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: "isAdmin() && existing().status == 'pending'",
  },
  {
    id: 'DD-12',
    title: 'Orphaned Shift Report & Oversized String Payload',
    operation: 'create',
    path: 'shiftReports/rep_orphan',
    actor: { uid: 'user_a', email: 'user_a@example.com', emailVerified: true },
    payload: { id: 'rep_orphan', ownerId: 'user_a', shiftId: 'ghost_shift', note: 'x'.repeat(2000) },
    expectedResult: 'PERMISSION_DENIED',
    enforcingRuleClause: 'shiftExistsOrCreated(incoming().shiftId) && isBoundedString(data.note, 0, 1000)',
  },
];
