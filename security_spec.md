# AP Chilli Storage Network — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **No Self-Assigned Admin**: Users may only register in `/users/{uid}` with `role` in `['farmer', 'owner']`. Admin privileges are verified exclusively via `/admins/{uid}` or verified bootstrapped admin email (`email_verified == true`).
2. **PII Isolation**: `/users`, `/farmers`, and `/storage_owners` contain mobile numbers, email addresses, and street addresses; read access is strictly limited to the document owner (`uid == request.auth.uid`) or a verified admin.
3. **Public Approval Gate**: Documents in `/chilli_storages` are publicly readable ONLY when `approvalStatus == 'approved'`. Pending or rejected facilities are readable only by their `ownerId` or an admin. Owners can never self-approve (`approvalStatus` must be `'pending'` on create and immutable by non-admins on update).
4. **Live Availability Math Invariant**: Every write to `/chilli_storages` and `/storage_availability` MUST satisfy `availableBags == totalCapacity - occupiedBags - reservedBags`, `totalCapacity >= 0`, `occupiedBags >= 0`, `reservedBags >= 0`, `availableBags >= 0`.
5. **Booking Integrity & Terminal State Locking**: Bookings in `/storage_bookings` must reference an existing `/chilli_storages/{storageId}`, begin in `status == 'Pending'` with `actualBagsArrived == 0`, and once in a terminal status (`Rejected`, `Completed`, `Cancelled`, `Expired`) cannot be mutated by non-admins.
6. **Temporal Integrity**: All `createdAt` (on create) and `updatedAt` (on create/update) fields MUST equal `request.time`.
7. **Immutable Audit Trail**: `/audit_logs` is strictly append-only (`actorId == request.auth.uid`), readable only by admins, and forbids updates or deletes.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Admin Role Escalation**: Non-admin creates `/users/{uid}` with `role: "admin"`.
2. **Self-Admin Injection**: Non-admin creates `/admins/{uid}`.
3. **Unverified Email Admin Spoof**: Token has admin email but `email_verified: false`.
4. **PII Blanket Read**: Farmer A attempts `get` or `list` on `/farmers/{farmerB}` or `/users/{ownerA}`.
5. **Shadow Ghost Field Injection**: Owner updates `/chilli_storages/{id}` adding an unexpected field `isGovernmentCertified: true`.
6. **Owner Self-Approval Bypass**: Owner creates `/chilli_storages/{id}` with `approvalStatus: "approved"`.
7. **Negative / Overbooked Availability Math**: Owner writes `totalCapacity: 500, occupiedBags: 450, reservedBags: 100, availableBags: -50` or mismatched `availableBags: 200`.
8. **Orphan Booking Creation**: Farmer creates `/storage_bookings/{id}` referencing nonexistent `storageId: "fake_id_999"`.
9. **Booking State Shortcutting**: Farmer creates booking directly with `status: "Confirmed"` instead of `"Pending"`.
10. **Terminal Booking Tampering**: Owner or Farmer attempts to mutate a booking whose status is already `"Completed"` or `"Cancelled"`.
11. **Path ID Poisoning**: Client writes to `/chilli_storages/../../../etc/passwd` or a 200-character invalid ID.
12. **Client-Forged Timestamp**: Client submits `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` (`request.time`).
