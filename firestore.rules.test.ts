/**
 * Phase 0 Payload-First Security TDD Suite for Golf Discovery Studio
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected by firestore.rules.
 */
export interface DirtyDozenCase {
  id: string;
  name: string;
  path: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    name: 'Unverified Admin Email Spoof',
    path: '/studies/golf-discovery-2026',
    operation: 'get',
    auth: { uid: 'spoof-uid', email: 'mlfdavis42@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'PII Cross-User Profile Read',
    path: '/users/uid-interviewer/private/profile',
    operation: 'get',
    auth: { uid: 'uid-analyst', email: 'analyst@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Self-Assigned Admin Role Escalation',
    path: '/studies/golf-discovery-2026/members/uid-attacker',
    operation: 'create',
    auth: { uid: 'uid-attacker', email: 'attacker@example.com', email_verified: true },
    payload: {
      uid: 'uid-attacker',
      studyId: 'golf-discovery-2026',
      displayName: 'Attacker',
      role: 'admin',
      active: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Shadow Ghost Field on Session Create',
    path: '/studies/golf-discovery-2026/sessions/sess-ghost-1',
    operation: 'create',
    auth: { uid: 'uid-interviewer', email: 'int@example.com', email_verified: true },
    payload: {
      id: 'sess-ghost-1',
      studyId: 'golf-discovery-2026',
      ownerId: 'uid-interviewer',
      isApprovedBypass: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Shadow Ghost Field on Session Update',
    path: '/studies/golf-discovery-2026/sessions/sess-1',
    operation: 'update',
    auth: { uid: 'uid-analyst', email: 'analyst@example.com', email_verified: true },
    payload: {
      workflowStatus: 'verified',
      bypassAudit: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Identity Spoofing on Session Create',
    path: '/studies/golf-discovery-2026/sessions/sess-spoof',
    operation: 'create',
    auth: { uid: 'uid-interviewer', email: 'int@example.com', email_verified: true },
    payload: {
      id: 'sess-spoof',
      studyId: 'golf-discovery-2026',
      ownerId: 'uid-victim',
      participantName: 'Victim',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'Orphaned Session Without Parent Study',
    path: '/studies/missing-study/sessions/sess-orphan',
    operation: 'create',
    auth: { uid: 'uid-interviewer', email: 'int@example.com', email_verified: true },
    payload: {
      id: 'sess-orphan',
      studyId: 'missing-study',
      ownerId: 'uid-interviewer',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Backdated Client Timestamp Injection',
    path: '/studies/golf-discovery-2026/sessions/sess-1/messages/msg-backdated',
    operation: 'create',
    auth: { uid: 'uid-analyst', email: 'analyst@example.com', email_verified: true },
    payload: {
      id: 'msg-backdated',
      studyId: 'golf-discovery-2026',
      sessionId: 'sess-1',
      authorId: 'uid-analyst',
      createdAt: '2020-01-01T00:00:00Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Path ID Poisoning',
    path: '/studies/golf-discovery-2026/sessions/bad$id!chars',
    operation: 'create',
    auth: { uid: 'uid-interviewer', email: 'int@example.com', email_verified: true },
    payload: { id: 'bad$id!chars' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'Value Poisoning Oversized Analyst Summary',
    path: '/studies/golf-discovery-2026/sessions/sess-1',
    operation: 'update',
    auth: { uid: 'uid-analyst', email: 'analyst@example.com', email_verified: true },
    payload: {
      analystSummary: 'A'.repeat(10000),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Terminal Verified State Mutation by Non-Admin',
    path: '/studies/golf-discovery-2026/sessions/sess-verified',
    operation: 'update',
    auth: { uid: 'uid-interviewer', email: 'int@example.com', email_verified: true },
    payload: {
      workflowStatus: 'recorded',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Unscoped List Scraping by Outsider',
    path: '/studies/golf-discovery-2026/sessions',
    operation: 'list',
    auth: { uid: 'uid-outsider', email: 'outsider@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];
