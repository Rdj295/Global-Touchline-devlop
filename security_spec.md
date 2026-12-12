# Garuda Touchline 2.0 — Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Zero-Trust Ownership**: Every `/users/{userId}` document and `/users/{userId}/cloudSaves/{slotId}` document can ONLY be read, listed, created, updated, or deleted by the verified authenticated user whose `request.auth.uid == userId`.
2. **Master Gate Relational Integrity**: A `cloudSaves/{slotId}` document can only be created or updated if the parent `/users/{userId}` document exists and its `uid == request.auth.uid`.
3. **Immutable Provenance**: `uid`, `ownerId`, `slotId`, and `createdAt` can NEVER be altered after creation.
4. **Strict Temporal Integrity**: `createdAt` on create and `updatedAt` on create/update MUST equal server `request.time`.
5. **Strict Key Allowlist & Type/Size Bounds**: No shadow fields (`isAdmin`, `role`, `email`, etc.) are permitted on either collection. All strings enforce strict `.size()` limits and IDs enforce `^[a-zA-Z0-9_\-]+$`.
6. **Zero PII Storage**: Neither `UserProfile` nor `CloudCareerSave` stores emails, phone numbers, or addresses.

## 2. The Dirty Dozen Adversarial Payloads (Must ALL return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous client calls `get(/users/u1/cloudSaves/slot_1)`.
2. **Cross-Tenant Read**: User `u2` calls `get(/users/u1/cloudSaves/slot_1)`.
3. **Cross-Tenant List**: User `u2` calls `list(/users/u1/cloudSaves)`.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` writes to `/users/u1`.
5. **Identity Spoofing on Create**: User `u1` creates `/users/u1/cloudSaves/slot_1` with `{ ownerId: "u2" }`.
6. **Shadow Field Injection**: User `u1` creates `/users/u1` with `{ uid: "u1", displayName: "Boss", isAdmin: true, createdAt: serverTime, updatedAt: serverTime }`.
7. **Orphaned Save Write**: User `u1` creates `/users/u1/cloudSaves/slot_1` before `/users/u1` exists.
8. **ID Poisoning**: User `u1` writes to `/users/u1/cloudSaves/bad$slot#id` or >32-char slot ID.
9. **Client Timestamp Forgery**: User `u1` writes `updatedAt` with a backdated client timestamp instead of `request.time`.
10. **Immutable Field Tampering**: User `u1` updates `/users/u1/cloudSaves/slot_1` modifying `createdAt` or `ownerId`.
11. **Value Poisoning (Oversized String)**: User `u1` updates `managerName` to a 500-char string (exceeds `maxLength: 64`).
12. **Type Poisoning**: User `u1` updates `season` to `"999"` (string instead of int/number) or `careerData` to a string instead of a native map.
