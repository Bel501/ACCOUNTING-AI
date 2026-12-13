# Security Specification — ACCOUNTING AI AGENT Tunisia

## 1. Data Invariants
1. Every organization-owned record (`/organizations/{orgId}/...`) MUST carry `organizationId == orgId` and is readable/writable ONLY by verified members listed in `/organizations/{orgId}/members/{request.auth.uid}` with `isActive == true`.
2. Users CANNOT self-assign elevated RBAC roles (`cabinet_admin`, `accountant`) on an existing organization; only an existing `cabinet_admin` (or the initial `ownerUid` atomically creating their own organization via `getAfter`) can create a member doc.
3. User PII (`/users/{userId}`) is strictly readable and writable only by `userId == request.auth.uid` (or bootstrapped platform admin).
4. Audit logs (`/organizations/{orgId}/auditLogs/{logId}`) are append-only (`allow update, delete: if false`).
5. Public demo requests (`/demoRequests/{requestId}`) are write-only for visitors (`allow read: if isAdmin()`).
6. All string fields enforce explicit `.size()` bounds; all IDs match `^[a-zA-Z0-9_\-]+$`; `createdAt`/`updatedAt` enforce `request.time`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Yield PERMISSION_DENIED)
1. Cross-tenant read on `/organizations/org_b/invoices/inv_1` by authenticated member of `org_a`.
2. Unverified email write (`email_verified == false`) attempting to create an organization.
3. Privilege escalation: `collaborator` attempting to update `/organizations/org_a/members/uid_1` with `{ role: 'cabinet_admin' }`.
4. Shadow field injection on invoice creation (`{ ..., isVerified: true, adminBypass: true }`).
5. Resource exhaustion: `filename` string of 100KB or ID of 500 characters (`isValidId` reject).
6. Forged audit log deletion (`delete /organizations/org_a/auditLogs/log_1`).
7. Forged `organizationId` mismatch (`orgId == 'org_a'`, `data.organizationId == 'org_b'`).
8. Unauthenticated read on `/demoRequests` list.
9. Read-only user (`role == 'read_only'`) attempting to validate an invoice or upload a document.
10. Timestamp spoofing (`createdAt` forged to past year instead of `request.time`).
11. Cross-user PII read (`/users/other_uid`).
12. `ownerUid` mutation on organization update (`incoming().ownerUid != existing().ownerUid`).
