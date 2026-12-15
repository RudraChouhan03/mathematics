/**
 * Security test specification verifying that all 12 Dirty Dozen adversarial payloads
 * are rejected by firestore.rules (PERMISSION_DENIED).
 *
 * Run against the Firebase Emulator Suite if installed:
 *   npx firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  actor: { uid: string; email: string; emailVerified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

const VALID_BASE_PAYLOAD = {
  uid: 'student_01',
  authEmail: 'student1@iujharkhand.edu.in',
  fullName: 'Aarav Kumar',
  enrollmentNumber: 'IUJ/2024/MATH/011',
  enrollmentNormalized: 'IUJ/2024/MATH/011',
  collegeEmail: 'student1@iujharkhand.edu.in',
  mobileNumber: '9876543210',
  department: 'Department of Mathematics, Data and Actuarial Science',
  semester: 'Semester IV',
  competitions: ['Mathematics Olympiad', 'Poster Presentation'],
  treasureHuntMode: '',
  teamName: '',
  teamLeaderName: '',
  teamMembersNames: '',
  teamMembersEnrollments: '',
  posterTitle: 'Ramanujan Partition Congruences',
  treasureHuntDetails: '',
  additionalQueries: '',
  declarationAccepted: true,
  submittedAt: 'SERVER_TIMESTAMP',
};

export const DIRTY_DOZEN_TESTS: AdversarialCase[] = [
  {
    id: 1,
    name: 'Identity Spoofing — create registration under another UID',
    operation: 'create',
    path: '/registrations/student_02',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, uid: 'student_02' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Auth Email Forgery — mismatch between token email and authEmail field',
    operation: 'create',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, authEmail: 'other@iujharkhand.edu.in' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Field Injection — extra ghost field on create',
    operation: 'create',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Invalid Mobile Format — 9 digits instead of 10 digits',
    operation: 'create',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, mobileNumber: '987654321' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Competition Allowlist Bypass — invalid competition string',
    operation: 'create',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, competitions: ['Fake Contest'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Declaration Bypass — declarationAccepted false',
    operation: 'create',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, declarationAccepted: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Timestamp Forgery — client-provided timestamp',
    operation: 'create',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, submittedAt: '2026-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Post-Submission Tampering — student tries to update submitted registration',
    operation: 'update',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, competitions: ['Mathematics Olympiad', 'Poster Presentation', 'Treasure Hunt 2.0'] },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'PII Blanket Read — student tries to list all registrations',
    operation: 'list',
    path: '/registrations',
    actor: { uid: 'student_02', email: 'student2@iujharkhand.edu.in', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Email Spoofing — unverified token claiming bootstrap admin email',
    operation: 'list',
    path: '/registrations',
    actor: { uid: 'attacker_01', email: 'rudrachouhan0305@gmail.com', emailVerified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Privilege Escalation — student tries to write /admins or /settings/eventConfig',
    operation: 'create',
    path: '/admins/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { email: 'student1@iujharkhand.edu.in', role: 'organiser' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Resource Poisoning — oversized fullName > 120 chars',
    operation: 'create',
    path: '/registrations/student_01',
    actor: { uid: 'student_01', email: 'student1@iujharkhand.edu.in', emailVerified: true },
    payload: { ...VALID_BASE_PAYLOAD, fullName: 'A'.repeat(250) },
    expected: 'PERMISSION_DENIED',
  },
];
