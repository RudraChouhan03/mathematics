# Security Specification — National Mathematics Day 2026 Registration Portal

## 1. Data Invariants

1. **Single Submission Per Student Account**: Each student may create at most one registration document at `/registrations/{uid}` where `{uid} == request.auth.uid`. Once created, response editing is disabled (`allow update: if false`).
2. **PII Isolation**: `/registrations/{uid}` stores student mobile numbers, college emails, and enrollment numbers. `get` is restricted strictly to `isOwner(uid) || isAdmin()`; `list` is restricted strictly to `isAdmin()`.
3. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **Bootstrapped Organiser Access**: Admin privileges are granted only when `request.auth.token.email == 'rudrachouhan0305@gmail.com' && request.auth.token.email_verified == true` or `exists(/databases/$(database)/documents/admins/$(request.auth.uid))`. Client writes to `/admins/{uid}` are denied.
5. **Exact Schema & Volumetric Bounds**: All fields on `Registration`, `EventConfig`, and `PublishingChecklist` must match `firebase-blueprint.json` types, key allowlists (`hasAll` + `hasOnly`), `maxLength`, and regex patterns (including 10-digit mobile number `^[0-9]{10}$`).
6. **Temporal Integrity**: `submittedAt` and `updatedAt` must strictly equal `request.time`.
7. **Deadline Gate**: New registrations are rejected if `/settings/eventConfig` exists with `isRegistrationOpen == false`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Identity Spoofing**: Authenticated user `uidA` tries to `create` `/registrations/uidB` with `uid: "uidB"`.
2. **Auth Email Forgery**: User `uidA` (`a@example.com`) submits `authEmail: "victim@example.com"`.
3. **Shadow Field Injection**: User submits valid registration plus extra ghost field `isAdmin: true` or `verifiedByOrganiser: true`.
4. **Invalid Mobile Format**: User submits `mobileNumber: "987654321"` (9 digits) or `"abcdefghij"`.
5. **Competition Allowlist Bypass**: User submits `competitions: ["Mathematics Olympiad", "Unauthorized Event"]` or empty `competitions: []`.
6. **Declaration Bypass**: User submits `declarationAccepted: false`.
7. **Timestamp Forgery**: User submits a client-supplied past timestamp instead of `serverTimestamp()` (`request.time`).
8. **Post-Submission Tampering**: Student tries to `update` their own submitted registration (editing is disabled).
9. **PII Blanket Read**: Non-admin student `uidB` tries to `get` `/registrations/uidA` or `list` `/registrations`.
10. **Unverified Admin Email Spoofing**: Token has `email: "rudrachouhan0305@gmail.com"` but `email_verified: false`.
11. **Privilege Escalation**: Non-admin user tries to `create` `/admins/{uid}` or `update` `/settings/eventConfig` to reopen registration.
12. **Resource Poisoning**: User injects a 2,000-character string into `fullName` or an invalid path ID containing spaces/symbols.
