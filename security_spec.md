# Global Touchline — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Zero-Trust Ownership**: Every `/users/{userId}`, `/users/{userId}/cloudSaveMeta/{slotId}`, and `/users/{userId}/cloudSaves/{slotId}` document can ONLY be read, listed, created, updated, or deleted by the authenticated owner (`request.auth.uid == userId`). All write operations require `request.auth.token.email_verified == true`.
2. **Strict 3-Slot Cap**: `slotId` on both `cloudSaveMeta` and `cloudSaves` MUST be one of `slot_1`, `slot_2`, or `slot_3`. Arbitrary slot IDs are rejected to prevent storage spam.
3. **Master Gate Relational Integrity**: Writing to `cloudSaveMeta/{slotId}` or `cloudSaves/{slotId}` requires the parent `/users/{userId}` document to exist with `uid == request.auth.uid`.
4. **Atomic Split-Collection Sync (Pillar 7)**:
   - Creating or updating `cloudSaves/{slotId}` requires an atomic write to `cloudSaveMeta/{slotId}` with matching `ownerId`, `slotId`, `season`, `currentWeek`, and `updatedAt` (`getAfter` / `existsAfter`).
   - Creating `cloudSaveMeta/{slotId}` requires either a matching atomic `cloudSaves/{slotId}` write (`getAfter`) OR an existing legacy `cloudSaves/{slotId}` owned by the caller (`exists` + `get`, enabling one-time automatic backfill).
   - Deleting either `cloudSaveMeta/{slotId}` or `cloudSaves/{slotId}` requires deleting the sibling atomically (`!existsAfter`).
5. **Immutable Provenance & Temporal Integrity**: `uid`, `ownerId`, `slotId`, and `createdAt` can NEVER change after creation. `createdAt` on create and `updatedAt` on create/update MUST equal server `request.time`.
6. **Strict Envelope & Key Bounds**: No shadow fields are permitted. New/updated `careerData` writes must match the bounded `gzip_b64_v1` envelope (`data.size() <= 920000`). Legacy uncompressed maps remain readable only for migration.
7. **Zero PII Storage**: None of the three collections store emails, phone numbers, or addresses.

## 2. The Dirty Dozen Adversarial Payloads (Must ALL return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous client calls `get(/users/u1/cloudSaveMeta/slot_1)` or `get(/users/u1/cloudSaves/slot_1)`.
2. **Cross-Tenant Read/List**: User `u2` calls `get` or `list` on `/users/u1/cloudSaveMeta` or `/users/u1/cloudSaves`.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` writes to `/users/u1`, `cloudSaveMeta`, or `cloudSaves`.
4. **Arbitrary Slot Spam**: User `u1` writes to `/users/u1/cloudSaveMeta/slot_99` or `/users/u1/cloudSaves/custom_backup`.
5. **Identity Spoofing**: User `u1` creates `/users/u1/cloudSaveMeta/slot_1` with `{ ownerId: "u2" }`.
6. **Shadow Field Injection**: User `u1` creates `/users/u1` with an extra `isAdmin: true` field.
7. **Orphaned Save Write**: User `u1` creates `cloudSaveMeta/slot_1` + `cloudSaves/slot_1` before `/users/u1` exists.
8. **Non-Atomic Partial Write**: User `u1` writes `cloudSaves/slot_1` without updating `cloudSaveMeta/slot_1` in the same batch (or writes mismatched `season` / `currentWeek`).
9. **Non-Atomic Partial Delete**: User `u1` deletes `cloudSaves/slot_1` while leaving `cloudSaveMeta/slot_1` behind.
10. **Client Timestamp Forgery**: User `u1` submits a backdated client timestamp for `updatedAt` instead of `request.time`.
11. **Malformed/Oversized Envelope**: User `u1` writes `careerData` as an arbitrary map or with `data` exceeding `920000` chars or missing `__encoding: "gzip_b64_v1"`.
12. **Immutable Field / Type Tampering**: User `u1` updates `cloudSaveMeta/slot_1` changing `createdAt`, `slotId`, or setting `season: "2"` (string instead of number).
