/**
 * Phase 0 TDD Security Spec Verification Suite for AP Chilli Storage Network
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules.
 *
 * Run with Firebase Emulator Suite:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Admin Role Escalation on /users create',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'farmer_1', role: 'admin', fullName: 'Malicious User' },
  },
  {
    id: 2,
    name: 'Self-Admin Injection on /admins create',
    collection: 'admins',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'farmer_1', email: 'farmer@example.com', grantedBy: 'farmer_1' },
  },
  {
    id: 3,
    name: 'Unverified Email Admin Spoof',
    collection: 'chilli_storages',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { approvalStatus: 'approved', email_verified: false },
  },
  {
    id: 4,
    name: 'PII Blanket Read on /farmers',
    collection: 'farmers',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: { requesterRole: 'farmer', target: 'all' },
  },
  {
    id: 5,
    name: 'Shadow Ghost Field Injection on /chilli_storages',
    collection: 'chilli_storages',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { isGovernmentCertified: true, storageName: 'Injected' },
  },
  {
    id: 6,
    name: 'Owner Self-Approval Bypass on /chilli_storages create',
    collection: 'chilli_storages',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'owner_1', approvalStatus: 'approved', isSample: false },
  },
  {
    id: 7,
    name: 'Negative or Mismatched Live Availability Math',
    collection: 'chilli_storages',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { totalCapacity: 500, occupiedBags: 450, reservedBags: 100, availableBags: -50 },
  },
  {
    id: 8,
    name: 'Orphan Booking referencing Nonexistent Storage',
    collection: 'storage_bookings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { farmerId: 'farmer_1', storageId: 'nonexistent_999', status: 'Pending' },
  },
  {
    id: 9,
    name: 'Booking State Shortcutting on create',
    collection: 'storage_bookings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { farmerId: 'farmer_1', storageId: 'valid_storage', status: 'Confirmed' },
  },
  {
    id: 10,
    name: 'Terminal Booking Mutation after Completed/Cancelled',
    collection: 'storage_bookings',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { existingStatus: 'Completed', status: 'Pending' },
  },
  {
    id: 11,
    name: 'Path ID Poisoning with invalid characters',
    collection: 'chilli_storages',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { documentId: '../admins/pwn' },
  },
  {
    id: 12,
    name: 'Client-Forged Timestamp bypass',
    collection: 'storage_bookings',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
];
