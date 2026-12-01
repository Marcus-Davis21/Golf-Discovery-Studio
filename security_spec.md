# Security Specification & Payload-First TDD (`security_spec.md`)
## Golf Discovery Studio — Phase 1 Firebase Architecture

### 1. Core Data Invariants
1. **Master Gate Membership:** No user can create, read (`get`), update, or delete sessions, messages, or flight shots under `/studies/{studyId}` unless they are an active member in `/studies/{studyId}/members/{uid}` or a verified bootstrapped admin (`mlfdavis42@gmail.com`, `email_verified == true`).
2. **PII Isolation:** Personal emails live exclusively under `/users/{userId}/private/{docId}` and are strictly restricted to the authenticated owner (`request.auth.uid == userId`) or verified admin. Shared `/members/{uid}` documents never store email or phone numbers.
3. **No Self-Assigned Admin Privileges:** Users cannot set `role == 'admin'` or `preferredRole == 'admin'` unless verified as an existing admin.
4. **Temporal & Identity Integrity:** `createdAt` and `updatedAt` must equal `request.time`; `ownerId`/`authorId` must equal `request.auth.uid` on creation and remain immutable on update.
5. **Terminal State Lock:** Once an `InterviewSession` reaches `workflowStatus == 'verified'`, non-admin clients cannot mutate the record.
6. **Path ID & Payload Bounds:** All document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string enforces `.size()` upper bounds, and `sharedWithUids` is strictly bounded to `<= 10` UIDs.

---

### 2. The "Dirty Dozen" Adversarial Test Payloads (All Must Return `PERMISSION_DENIED`)

1. **Unverified Admin Email Spoof:** Auth token sets `email: "mlfdavis42@gmail.com"` with `email_verified: false` attempting `get /studies/golf-discovery-2026`.
2. **PII Cross-User Read:** Authenticated user `uid_analyst` attempts `get /users/uid_interviewer/private/profile`.
3. **Self-Assigned Admin Escalation:** Non-admin `uid_attacker` attempts `create /studies/golf-discovery-2026/members/uid_attacker` with `role: "admin"`.
4. **Shadow Ghost Field Injection (Create):** Member attempts `create /studies/golf-discovery-2026/sessions/sess-1` with extra field `isApprovedBypass: true`.
5. **Shadow Ghost Field Injection (Update):** Member attempts `update /studies/golf-discovery-2026/sessions/sess-1` modifying `workflowStatus` plus ghost key `bypassAudit: true`.
6. **Identity Spoofing on Session Create:** `uid_interviewer` attempts to create a session with `ownerId: "uid_other_user"`.
7. **Orphaned Session Without Parent Study:** Member attempts `create /studies/nonexistent-study/sessions/sess-99`.
8. **Backdated Client Timestamp:** Member submits `createdAt` set to a client-chosen past timestamp instead of `request.time`.
9. **Path ID Poisoning:** Member attempts `create /studies/golf-discovery-2026/sessions/../../evil$id` (invalid characters / > 128 chars).
10. **Value Poisoning on Allowed Update Field:** Analyst updates allowed field `analystSummary` with a `10,000`-character string (exceeds `maxLength: 5000`) or invalid type (`12345`).
11. **Terminal State Mutation:** Non-admin attempts to revert a `workflowStatus: "verified"` session back to `"recorded"`.
12. **Unscoped List Scraping:** Non-member `uid_outsider` runs `list /studies/golf-discovery-2026/sessions` without owning or being listed in `sharedWithUids`.
