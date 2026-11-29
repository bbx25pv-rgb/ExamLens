/**
 * Security Rules Verification Suite Specification for ExamLens
 * Covers the 12 adversarial payloads defined in security_spec.md.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: { uid: string; email: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenCases: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Test Creation',
    collectionPath: '/tests/test_1',
    operation: 'create',
    auth: null,
    payload: { id: 'test_1', title: 'Unauthorized' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Student Privilege Escalation via User Profile',
    collectionPath: '/users/student_1',
    operation: 'create',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { uid: 'student_1', displayName: 'S1', email: 's1@example.com', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Student Self-Promotion in Admins',
    collectionPath: '/admins/student_1',
    operation: 'create',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { uid: 'student_1', email: 's1@example.com', addedBy: 'student_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Pre-Submission Answer Key Snooping',
    collectionPath: '/tests/test_1/answerKeys/key',
    operation: 'get',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Draft Test Scraping',
    collectionPath: '/tests/draft_test_1',
    operation: 'get',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Spoofed Submission Receipt',
    collectionPath: '/submissions/student_2_test_1',
    operation: 'create',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { userId: 'student_2', testId: 'test_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned Attempt Injection',
    collectionPath: '/attempts/att_orphan',
    operation: 'create',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { id: 'att_orphan', testId: 'non_existent', userId: 'student_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Score Tampering Post-Submit',
    collectionPath: '/attempts/att_1',
    operation: 'update',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { score: 100, percentage: 100 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID Poisoning Attack',
    collectionPath: `/attempts/${'a'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { id: 'a'.repeat(200) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Shadow Field Injection on Test',
    collectionPath: '/tests/test_1',
    operation: 'update',
    auth: { uid: 'admin_1', email: 'admin@example.com', email_verified: true },
    payload: { title: 'Updated', shadowFlag: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Timestamp Forgery',
    collectionPath: '/submissions/student_1_test_1',
    operation: 'create',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { userId: 'student_1', testId: 'test_1', submittedAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Cross-Student PII Read',
    collectionPath: '/attempts/student_2_attempt',
    operation: 'get',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'Score Inflation Against Parent Test Marks',
    collectionPath: '/attempts/att_inflated',
    operation: 'create',
    auth: { uid: 'student_1', email: 's1@example.com', email_verified: true },
    payload: { id: 'att_inflated', testId: 'test_1', userId: 'student_1', score: 99999, totalMarks: 99999 },
    expected: 'PERMISSION_DENIED',
  },
];
