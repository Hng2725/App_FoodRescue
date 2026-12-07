# FoodRescue Campus API Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the versioned NestJS REST and Socket.IO API used by the FoodRescue Campus React Native app and Next.js website, with complete Student, Merchant and Admin workflows on the existing PostgreSQL database.

**Architecture:** Keep one modular NestJS application as the only database boundary. REST performs every business mutation; Prisma transactions protect durable state; outbox workers publish Socket.IO, FCM and email events after commit. The demo runs as one Render Free instance connected to Supabase Free PostgreSQL/Storage and recovers from sleep or restarts through durable database state.

**Tech Stack:** Node.js 24, TypeScript 6, NestJS 11, Prisma ORM 7, PostgreSQL 17, Vitest, Supertest, Swagger/OpenAPI, Socket.IO, Supabase Storage, Firebase Admin/FCM, Resend, Render Free.

**Spec:** `docs/superpowers/specs/2026-10-19-food-rescue-campus-api-design.md`

## Global Constraints

- Only NestJS may access PostgreSQL with service credentials; mobile, Next.js and NextAuth call the API.
- REST prefix is `/api/v1`; Socket.IO namespace is `/realtime`; OpenAPI is exposed at `/docs` and `/docs-json`.
- Keep the applied initial migration immutable. Add only forward migrations for API protocol needs.
- Use integer VND, UUID resource IDs and ISO 8601 UTC timestamps.
- Access JWT lifetime is 15 minutes; refresh lifetime is 30 days; refresh tokens are hashed and rotated.
- Every tenant operation checks global role, merchant membership and branch scope as applicable.
- Every order mutation is idempotent/transactional; WebSocket never performs business mutations.
- Private student/payment files never receive permanent public URLs.
- Use only free-tier services in the demo: one Render instance, Supabase PostgreSQL/Storage, FCM and Resend Free; do not add Redis or a paid gateway.
- Use TDD for each behavior: observe the focused test fail before production implementation, then make it pass.
- The backend directory currently has no Git repository. Commit steps are checkpoints; execute them only after the user initializes Git or explicitly authorizes `git init`. Otherwise record the checkpoint in the execution ledger.

## Review Focus

- Refresh-token replay: reusing a rotated token must revoke its session family without leaking the account. Covered in Task 2.
- Cross-tenant identifiers: a staff member must not read or mutate another merchant/store even with a valid UUID. Covered in Task 4 and rechecked in Tasks 7, 9 and 12.
- Final-unit concurrency: two checkout transactions must produce exactly one order and never negative inventory. Covered in Task 11.
- Delivery retry: worker restart must not lose outbox events or create duplicate user-visible notifications. Covered in Task 15.
- Free-tier sleep/reconnect: delayed jobs catch up and Socket.IO clients recover authoritative state through REST. Covered in Task 16.

---

## Delivery order

1. Platform/test foundation.
2. Credentials sessions, Google/NextAuth exchange and authorization guards.
3. Files, Student, Merchant/Store/Staff and Subscription APIs.
4. Offer discovery, favorites, cart and transactional ordering.
5. Reviews, reports, Admin, notifications, outbox and realtime.
6. OpenAPI contract, CI, free-tier deployment and final verification.

## Target source structure

```text
src/
├─ common/                 # envelopes, errors, decorators, guards, pagination, logging
├─ config/                 # validated environment and service configuration
├─ auth/                   # credentials, Google, JWT, refresh sessions, reset/verify
├─ access/                 # roles, membership and branch authorization policies
├─ users/                  # authenticated user's common profile
├─ files/                  # Supabase Storage signed upload/download
├─ students/               # profile, verification and impact summary
├─ merchants/              # merchant, branches, staff and invitations
├─ subscriptions/          # plans, manual payments and entitlements
├─ offers/                 # catalog, discovery, images, allergens and favorites
├─ carts/                  # active cart and preview totals
├─ orders/                 # checkout, status transitions and pickup code
├─ engagement/             # reviews and reports
├─ admin/                  # approval/moderation queues and settings
├─ notifications/          # inbox, devices, outbox, FCM and email
├─ realtime/               # Socket.IO authentication, rooms and event publisher
├─ jobs/                   # expiry, retry, retention and startup catch-up
├─ database/               # existing Prisma service and focused repositories
└─ generated/prisma/       # generated only; never edit manually

test/
├─ unit/
├─ integration/
├─ e2e/
├─ contract/
└─ helpers/
```

### Task 1: HTTP platform, test database and API conventions

**Files:**
- Modify: `package.json`
- Modify: `.env.example`
- Modify: `src/config/environment.ts`
- Modify: `src/main.ts`
- Modify: `src/app.module.ts`
- Create: `src/common/contracts/api-envelope.ts`
- Create: `src/common/errors/app-error.ts`
- Create: `src/common/errors/error-codes.ts`
- Create: `src/common/filters/api-exception.filter.ts`
- Create: `src/common/interceptors/request-context.interceptor.ts`
- Create: `src/common/interceptors/response-envelope.interceptor.ts`
- Create: `src/common/dto/cursor-page.dto.ts`
- Create: `src/health/health.controller.ts`
- Create: `src/health/health.module.ts`
- Create: `test/helpers/create-test-app.ts`
- Create: `test/helpers/test-database.ts`
- Create: `test/e2e/platform.e2e-spec.ts`
- Create: `vitest.e2e.config.ts`

**Interfaces:**
- Produces: `AppError(code, status, message, details?)`, `ApiSuccess<T>`, `ApiFailure`, `CursorPageDto`, `createTestApp()` and guarded `resetTestDatabase()`.
- Produces endpoints: `GET /api/v1/health/live`, `GET /api/v1/health/ready`, `/docs`, `/docs-json`.
- Consumes: existing `DatabaseHealthService` and `parseEnvironment`.

- [ ] **Step 1: Install platform and test dependencies**

Add runtime packages `@nestjs/platform-express`, `@nestjs/swagger`, `class-transformer`, `class-validator`, `helmet`, `@nestjs/throttler`, `nestjs-pino`, `pino`, `pino-http`; add dev packages `supertest`, `@types/supertest`. Add scripts `test:unit`, `test:integration`, `test:e2e`, `test:contract`, `test:all` and `openapi:export` without removing existing scripts.

- [ ] **Step 2: Write the failing platform E2E tests**

In `platform.e2e-spec.ts`, assert: liveness returns `{ data: { status: "up" }, meta.requestId }`; readiness reports `503` when its mocked database is down; validation rejects an unknown/invalid query; an unexpected exception returns generic `INTERNAL_ERROR` and never includes a stack or connection string.

- [ ] **Step 3: Run the focused test and verify RED**

Run: `npm run test:e2e -- test/e2e/platform.e2e-spec.ts`

Expected: FAIL because the global filter/interceptors and health HTTP module do not exist.

- [ ] **Step 4: Implement platform bootstrap and safe test harness**

Implement `bootstrapApplication(app)` configuration shared by production and `createTestApp()`: global prefix, URI versioning, validation whitelist/transform, Helmet, explicit CORS, request IDs, response envelope, exception filter, Swagger and shutdown hooks. `resetTestDatabase()` must refuse any URL whose database name does not end with `_test` before it truncates data or applies migrations.

- [ ] **Step 5: Run platform verification**

Run: `npm run test:e2e -- test/e2e/platform.e2e-spec.ts && npm run typecheck && npm run lint`

Expected: focused tests PASS; typecheck and lint exit 0.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(api): establish http platform and test harness`

### Task 2: Credentials authentication and rotating sessions

**Files:**
- Modify: `.env.example`
- Modify: `src/config/environment.ts`
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/*_auth_protocol/migration.sql`
- Create: `src/auth/auth.module.ts`
- Create: `src/auth/auth.controller.ts`
- Create: `src/auth/auth.service.ts`
- Create: `src/auth/token.service.ts`
- Create: `src/auth/password.service.ts`
- Create: `src/auth/repositories/auth.repository.ts`
- Create: `src/auth/dto/register.dto.ts`
- Create: `src/auth/dto/login.dto.ts`
- Create: `src/auth/dto/refresh.dto.ts`
- Create: `src/auth/contracts/auth-session.ts`
- Create: `test/unit/auth/auth.service.spec.ts`
- Create: `test/integration/auth/auth.repository.spec.ts`
- Create: `test/e2e/auth/auth.e2e-spec.ts`

**Interfaces:**
- Produces: `AuthService.register(input)`, `login(input, context)`, `refresh(rawToken, context)`, `logout(sessionId)`, `logoutAll(userId)`.
- Produces: `TokenService.issueAccessToken(subject)`, `verifyAccessToken(token)`, `generateRefreshToken()` and `hashOpaqueToken(token)`.
- Produces endpoints: `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `GET /auth/me`.
- Database addition: refresh-session family/replacement/reuse fields and case-insensitive email uniqueness; do not alter the initial migration.

- [ ] **Step 1: Write failing unit and repository tests**

Cover normalized email, Argon2id password verification, registration creating a `PENDING` account without a session, constant `AUTH_INVALID_CREDENTIALS`, inactive/unverified account rejection, 15-minute access expiry, 30-day refresh expiry, refresh rotation, revoked session, logout-all and replay of a rotated token revoking the whole family.

Before the RED run, install `@nestjs/jwt` and add validated `JWT_ACCESS_SECRET` configuration. Refresh tokens remain opaque random values, not JWTs.

- [ ] **Step 2: Run auth tests and verify RED**

Run: `npm run test:unit -- test/unit/auth/auth.service.spec.ts && npm run test:integration -- test/integration/auth/auth.repository.spec.ts`

Expected: FAIL because auth contracts/repository and protocol migration are absent.

- [ ] **Step 3: Add the forward auth migration**

Add only fields/indexes required for refresh families, replacement/reuse detection and lower-cased email uniqueness. Generate and review the Prisma client; migration must apply to both existing local data and an empty test database.

- [ ] **Step 4: Implement credentials and session services**

`register` creates a `PENDING` User, Student role and StudentProfile transactionally and does not issue a session until email verification activates the account. `refresh` locks the current session, rejects expired/revoked records, rotates once, and treats reuse as a family compromise. Controllers return tokens only through the defined DTO contract; never include hashes.

- [ ] **Step 5: Add failing then passing E2E coverage**

Assert registration/login/me/refresh/logout response envelopes; duplicate email returns `409`; unverified login is denied; bad password returns the same public shape as an unknown email; replayed refresh token returns `401 AUTH_SESSION_REVOKED`; auth throttling returns the standard `429 RATE_LIMITED` envelope.

Run: `npm run test:e2e -- test/e2e/auth/auth.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(auth): add credentials and rotating sessions`

### Task 3: Google identity, NextAuth exchange and account recovery

**Files:**
- Modify: `.env.example`
- Modify: `src/config/environment.ts`
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/*_identity_tokens/migration.sql`
- Modify: `src/auth/auth.controller.ts`
- Modify: `src/auth/auth.service.ts`
- Create: `src/auth/google-identity.service.ts`
- Create: `src/auth/repositories/recovery-token.repository.ts`
- Create: `src/auth/dto/google-login.dto.ts`
- Create: `src/auth/dto/forgot-password.dto.ts`
- Create: `src/auth/dto/reset-password.dto.ts`
- Create: `src/auth/dto/verify-email.dto.ts`
- Create: `src/notifications/ports/transactional-email.port.ts`
- Create: `test/unit/auth/google-identity.service.spec.ts`
- Create: `test/integration/auth/oauth-linking.spec.ts`
- Create: `test/e2e/auth/recovery.e2e-spec.ts`

**Interfaces:**
- Produces: `GoogleIdentityService.verify(idToken): Promise<VerifiedGoogleIdentity>`.
- Produces: `TransactionalEmailPort.sendVerification`, `sendPasswordReset`, `sendStaffInvitation`; Task 15 supplies the Resend adapter.
- Produces endpoints: `POST /auth/google`, `/auth/email/verify`, `/auth/password/forgot`, `/auth/password/reset`.
- Consumes: Task 2 session issuance and current `oauth_accounts`/password-reset tables.

- [ ] **Step 1: Write failing identity and recovery tests**

Cover wrong Google audience/issuer, unverified Google email, provider account already linked, a second Google account for the same user/provider being rejected, verified matching email linking safely, Google-only user with null password, email verification activating exactly once, single-use reset token, expired token and generic forgot-password response for unknown email.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/auth/google-identity.service.spec.ts && npm run test:integration -- test/integration/auth/oauth-linking.spec.ts`

Expected: FAIL because Google verification and recovery interfaces are absent.

- [ ] **Step 3: Add email-verification persistence and implement identity flows**

Install `google-auth-library`; add validated web/Android/iOS Google client-ID allowlists. Add a hashed, expiring, single-use email-verification token model and a `(userId, provider)` uniqueness constraint if the schema lacks them. Verification sets `emailVerifiedAt` and activates the pending account atomically. Wrap Google verification behind `GoogleIdentityService` so tests never call Google. Link provider identity in a transaction only after verified-email checks. Register a local/test email adapter so the application remains bootable before Task 15 replaces it with Resend; production configuration must fail closed when no real email adapter is configured.

- [ ] **Step 4: Implement recovery endpoints through the email port**

Forgot-password always returns `202`; successful reset revokes every refresh session. Verification/reset raw tokens exist only in the outgoing email command and are never logged.

- [ ] **Step 5: Run focused and regression tests**

Run: `npm run test:e2e -- test/e2e/auth/recovery.e2e-spec.ts && npm run test:unit && npm run test:integration`

Expected: all auth tests PASS.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(auth): add google identity and account recovery`

### Task 4: Global-role, merchant and branch authorization

**Files:**
- Create: `src/access/access.module.ts`
- Create: `src/access/access-policy.service.ts`
- Create: `src/access/decorators/current-user.decorator.ts`
- Create: `src/access/decorators/require-roles.decorator.ts`
- Create: `src/access/decorators/require-membership.decorator.ts`
- Create: `src/access/guards/access-token.guard.ts`
- Create: `src/access/guards/global-role.guard.ts`
- Create: `src/access/guards/merchant-access.guard.ts`
- Create: `src/access/contracts/authenticated-principal.ts`
- Create: `test/unit/access/access-policy.service.spec.ts`
- Create: `test/integration/access/tenant-isolation.spec.ts`
- Create: `test/e2e/access/access.e2e-spec.ts`

**Interfaces:**
- Produces: `AuthenticatedPrincipal { userId, sessionId, roles }`.
- Produces: `AccessPolicyService.requireMerchantAccess(userId, merchantId, minimumRole?)` and `requireStoreAccess(userId, storeId, minimumRole?)`.
- Produces decorators: `@CurrentUser()`, `@RequireRoles(...)`, `@RequireMerchantAccess(...)`.
- Consumes: Task 2 token verification and Prisma merchant memberships/store assignments.

- [ ] **Step 1: Write failing policy tests**

Assert Admin override, Student denial, inactive membership denial, Owner access to every branch, Manager/Staff access only to assigned stores, staff from merchant A denied for merchant B, and hidden cross-tenant resources mapped to `404`.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/access/access-policy.service.spec.ts && npm run test:integration -- test/integration/access/tenant-isolation.spec.ts`

Expected: FAIL because the access policy and guards do not exist.

- [ ] **Step 3: Implement policies and guards**

Resolve membership and branch assignments from the database on every sensitive command; do not trust merchant/store IDs carried in JWT claims. Store only the authenticated principal on the request.

- [ ] **Step 4: Add E2E guard probes**

Add minimal protected probe routes in the test module and assert `401`, `403`, tenant-hidden `404` and successful Owner/assigned-Staff access.

Run: `npm run test:e2e -- test/e2e/access/access.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 5: Checkpoint**

Suggested commit: `feat(access): enforce role and branch isolation`

### Task 5: Supabase Storage and file authorization

**Files:**
- Modify: `.env.example`
- Modify: `src/config/environment.ts`
- Create: `src/files/files.module.ts`
- Create: `src/files/files.controller.ts`
- Create: `src/files/files.service.ts`
- Create: `src/files/storage/supabase-storage.gateway.ts`
- Create: `src/files/storage/storage.gateway.ts`
- Create: `src/files/repositories/file.repository.ts`
- Create: `src/files/dto/create-upload-intent.dto.ts`
- Create: `src/files/dto/complete-upload.dto.ts`
- Create: `test/unit/files/files.service.spec.ts`
- Create: `test/integration/files/file.repository.spec.ts`
- Create: `test/e2e/files/files.e2e-spec.ts`

**Interfaces:**
- Produces: `StorageGateway.createSignedUpload`, `headObject`, `createSignedDownload`, `deleteObject`.
- Produces: `FilesService.createUploadIntent(principal, input)`, `completeUpload(principal, input)`, `createDownloadUrl(principal, fileId)`.
- Produces endpoints: `POST /files/upload-intents`, `POST /files/complete`, `GET /files/:id/download`.
- Limits: avatar 2 MB, offer image 5 MB, private verification/payment document 10 MB; private signed download lasts five minutes.

- [ ] **Step 1: Write failing file-policy tests**

Cover MIME/category mismatch, oversized file, object-key path traversal, registering an object that does not exist, checksum/size mismatch, unauthorized private download, expired signed URL parameters and public offer-image behavior.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/files/files.service.spec.ts`

Expected: FAIL because the gateway/service is absent.

- [ ] **Step 3: Implement the gateway port and service**

Install `@supabase/supabase-js`. Build object keys on the server from owner/category/UUID; never accept an arbitrary bucket or final object key from clients. Mock the port in unit tests and use a fake storage adapter in E2E.

- [ ] **Step 4: Implement persistence and endpoints**

Only create `stored_files` after `headObject` confirms bucket, key, size and MIME. Authorization branches by file category and related entity ownership.

- [ ] **Step 5: Run focused verification**

Run: `npm run test:unit -- test/unit/files/files.service.spec.ts && npm run test:integration -- test/integration/files/file.repository.spec.ts && npm run test:e2e -- test/e2e/files/files.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(files): add authorized supabase storage flows`

### Task 6: User/Student profile, verification and rescue impact

**Files:**
- Create: `src/users/users.module.ts`
- Create: `src/users/users.controller.ts`
- Create: `src/users/users.service.ts`
- Create: `src/users/dto/update-my-profile.dto.ts`
- Create: `src/students/students.module.ts`
- Create: `src/students/students.controller.ts`
- Create: `src/students/students.service.ts`
- Create: `src/students/repositories/student.repository.ts`
- Create: `src/students/dto/update-student-profile.dto.ts`
- Create: `src/students/dto/submit-verification.dto.ts`
- Create: `src/students/contracts/student-impact.ts`
- Create: `test/unit/students/students.service.spec.ts`
- Create: `test/unit/users/users.service.spec.ts`
- Create: `test/integration/students/student.repository.spec.ts`
- Create: `test/e2e/students/students.e2e-spec.ts`

**Interfaces:**
- Produces endpoints: `GET/PATCH /users/me`, `GET/PATCH /students/me`, `POST /students/me/verifications`, `GET /students/me/verifications`, `GET /students/me/impact`.
- Produces: `StudentImpact { completedOrders, rescuedItems, savedVnd }` calculated from completed order snapshots.
- Consumes: Task 4 Student authorization and Task 5 private `STUDENT_DOCUMENT` file references.

- [ ] **Step 1: Write failing Student tests**

Assert any authenticated user can update only their own display name/phone/avatar; only the owning Student can update Student fields; one pending verification at a time; document must be private and owned by the Student; rejected users may resubmit; approved impact counts only `COMPLETED` orders and uses snapshot price savings.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/users/users.service.spec.ts test/unit/students/students.service.spec.ts && npm run test:integration -- test/integration/students/student.repository.spec.ts`

Expected: FAIL because the Student module is absent.

- [ ] **Step 3: Implement Student repository/service/controller**

Keep verification history append-only. Return the current aggregate status from `student_profiles`, but expose submission history as a separate paginated response.

- [ ] **Step 4: Run E2E and regression tests**

Run: `npm run test:e2e -- test/e2e/students/students.e2e-spec.ts && npm run test:unit && npm run test:integration`

Expected: PASS.

- [ ] **Step 5: Checkpoint**

Suggested commit: `feat(students): add profile verification and impact api`

### Task 7: Merchant, branches, staff and invitations

**Files:**
- Create: `src/merchants/merchants.module.ts`
- Create: `src/merchants/merchants.controller.ts`
- Create: `src/merchants/stores.controller.ts`
- Create: `src/merchants/staff.controller.ts`
- Create: `src/merchants/merchants.service.ts`
- Create: `src/merchants/staff.service.ts`
- Create: `src/merchants/repositories/merchant.repository.ts`
- Create: `src/merchants/dto/create-merchant.dto.ts`
- Create: `src/merchants/dto/create-store.dto.ts`
- Create: `src/merchants/dto/invite-staff.dto.ts`
- Create: `src/merchants/dto/assign-stores.dto.ts`
- Create: `test/unit/merchants/merchants.service.spec.ts`
- Create: `test/integration/merchants/multi-branch.spec.ts`
- Create: `test/e2e/merchants/merchants.e2e-spec.ts`

**Interfaces:**
- Produces endpoints under `/merchants`, `/merchants/:merchantId/verifications`, `/merchants/:merchantId/stores`, `/stores/:storeId/verifications`, `/merchants/:merchantId/staff` and `/staff-invitations/:token/accept`.
- Produces: `MerchantService.createMerchant(ownerId, input)`, `createStore`, `updateStore`, `StaffService.invite`, `acceptInvitation`, `changeRole`, `assignStores`, `removeMember`, `transferOwnership`.
- Consumes: Task 3 email port, Task 4 tenant policies, Task 5 logo/cover files.

- [ ] **Step 1: Write failing merchant tests**

Cover merchant creation granting MERCHANT + OWNER, normalized pending invitation uniqueness, invitation expiry/revocation, existing-user acceptance, manager/store assignment, unauthorized cross-tenant store ID, last-owner removal denial and transactional ownership transfer.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/merchants/merchants.service.spec.ts && npm run test:integration -- test/integration/merchants/multi-branch.spec.ts`

Expected: FAIL because merchant application services/controllers are absent.

- [ ] **Step 3: Implement merchant/store commands**

Creating a merchant, owner membership and MERCHANT role is one transaction. Store hours validate day uniqueness and open-before-close. Soft-delete stores only when active orders are unaffected.

- [ ] **Step 4: Implement invitation and staff commands**

Invitation raw token is emailed once and only its hash is stored. Task 7 proves tenant/role behavior with seeded capacity below plan limits; Task 8 then wires real staff/branch entitlement checks and reruns this E2E suite. Do not add a temporary permissive production adapter.

- [ ] **Step 5: Run E2E tenant matrix**

Run: `npm run test:e2e -- test/e2e/merchants/merchants.e2e-spec.ts`

Expected: Owner succeeds; assigned Manager/Staff are limited; cross-tenant cases return the specified `403/404` envelopes.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(merchants): add branches staff and invitations`

### Task 8: Subscription plans, manual payment and entitlements

**Files:**
- Create: `src/subscriptions/subscriptions.module.ts`
- Create: `src/subscriptions/subscriptions.controller.ts`
- Create: `src/subscriptions/admin-subscriptions.controller.ts`
- Create: `src/subscriptions/subscriptions.service.ts`
- Create: `src/subscriptions/entitlement.service.ts`
- Create: `src/subscriptions/repositories/subscription.repository.ts`
- Create: `src/subscriptions/dto/submit-payment.dto.ts`
- Create: `src/subscriptions/dto/review-payment.dto.ts`
- Create: `src/subscriptions/contracts/merchant-entitlements.ts`
- Create: `test/unit/subscriptions/entitlement.service.spec.ts`
- Create: `test/integration/subscriptions/subscription-activation.spec.ts`
- Create: `test/e2e/subscriptions/subscriptions.e2e-spec.ts`

**Interfaces:**
- Produces: `EntitlementService.get(merchantId, at)`, `assertCanAddStore`, `assertCanAddStaff`, `assertCanPublishOffer`.
- Produces endpoints: `GET /subscription-plans`, `GET /merchants/:id/subscription`, `POST /merchants/:id/subscription-payments`, Admin list/review payment endpoints.
- Consumes: Task 4 Owner/Admin guards and Task 5 private `PAYMENT_PROOF` files.

- [ ] **Step 1: Write failing entitlement and activation tests**

Assert inactive plan cannot be purchased, proof ownership/category, transaction-reference duplicate, active boundary at exact `endsAt`, branch/staff/daily-offer limits, rejection reason requirement and two Admin approvals racing on the same payment.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/subscriptions/entitlement.service.spec.ts && npm run test:integration -- test/integration/subscriptions/subscription-activation.spec.ts`

Expected: FAIL because the entitlement/activation services are absent.

- [ ] **Step 3: Implement entitlement reads**

Compute entitlement against timestamps on every protected write; never rely only on an expiry job. Return limits and current usage in `MerchantEntitlements` so merchant UI can explain denials.

- [ ] **Step 4: Implement payment review transaction**

Lock the pending payment, reject repeated decisions, close/extend according to the approved plan without overlapping active subscriptions, write audit/outbox records and return the active subscription.

- [ ] **Step 5: Replace Task 7 permissive checks and run E2E**

Wire `EntitlementService` into store/staff creation. Run: `npm run test:e2e -- test/e2e/subscriptions/subscriptions.e2e-spec.ts test/e2e/merchants/merchants.e2e-spec.ts`

Expected: plan limits return `409 PLAN_LIMIT_REACHED`; valid approval returns active dates.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(subscriptions): add manual payments and entitlements`

### Task 9: Offer catalog, discovery and favorites

**Files:**
- Create: `src/offers/offers.module.ts`
- Create: `src/offers/offers.controller.ts`
- Create: `src/offers/merchant-offers.controller.ts`
- Create: `src/offers/favorites.controller.ts`
- Create: `src/offers/offers.service.ts`
- Create: `src/offers/offer-search.service.ts`
- Create: `src/offers/repositories/offer.repository.ts`
- Create: `src/offers/dto/create-offer.dto.ts`
- Create: `src/offers/dto/update-offer.dto.ts`
- Create: `src/offers/dto/search-offers.dto.ts`
- Create: `test/unit/offers/offers.service.spec.ts`
- Create: `test/integration/offers/offer-search.spec.ts`
- Create: `test/e2e/offers/offers.e2e-spec.ts`

**Interfaces:**
- Produces public endpoints: `GET /offers`, `GET /offers/:id`, `GET /stores`, `GET /stores/:id`.
- Produces merchant endpoints: CRUD/publish/cancel offers beneath `/merchants/:merchantId/stores/:storeId/offers`.
- Produces favorite endpoints: `GET/POST/DELETE /me/favorites`.
- Produces: `OfferSearchService.search(query): CursorPage<OfferSummary>` ordered by distance/pickup/ID.
- Consumes: Task 4 branch access, Task 5 offer images, Task 8 publish entitlement and existing atomic inventory repository.

- [ ] **Step 1: Write failing catalog tests**

Cover rescue price constraints, pickup window, initial quantity, image ownership/order, allergen IDs, draft visibility, unauthorized store, publish entitlement, cancel behavior, favorite single-target rule and soft-deleted records.

- [ ] **Step 2: Write failing search integration tests**

Seed offers inside/outside a radius and assert bounding-box + Haversine distance, stable cursor ordering at equal distance, active/published/pickup filters, price range, allergen exclusion and max page size.

- [ ] **Step 3: Run and verify RED**

Run: `npm run test:unit -- test/unit/offers/offers.service.spec.ts && npm run test:integration -- test/integration/offers/offer-search.spec.ts`

Expected: FAIL because offer application/search services are absent.

- [ ] **Step 4: Implement catalog and discovery**

Use parameterized Prisma raw SQL only for the distance expression; whitelist all sort/filter inputs. Do not add PostGIS for the demo. Publishing sets status/timestamp only after store and subscription checks.

- [ ] **Step 5: Run endpoint and tenant tests**

Run: `npm run test:e2e -- test/e2e/offers/offers.e2e-spec.ts && npm run test:integration -- test/integration/access/tenant-isolation.spec.ts`

Expected: PASS, including cross-tenant offer UUIDs.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(offers): add catalog discovery and favorites`

### Task 10: Store-scoped active cart

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/*_cart_store_scope/migration.sql`
- Create: `src/carts/carts.module.ts`
- Create: `src/carts/carts.controller.ts`
- Create: `src/carts/carts.service.ts`
- Create: `src/carts/repositories/cart.repository.ts`
- Create: `src/carts/dto/set-cart-item.dto.ts`
- Create: `src/carts/contracts/cart-view.ts`
- Create: `test/unit/carts/carts.service.spec.ts`
- Create: `test/integration/carts/cart.repository.spec.ts`
- Create: `test/e2e/carts/carts.e2e-spec.ts`

**Interfaces:**
- Produces: `CartService.getActive(userId)`, `setItem(userId, offerId, quantity)`, `removeItem`, `clear`.
- Produces endpoints: `GET /me/cart`, `PUT /me/cart/items/:offerId`, `DELETE /me/cart/items/:offerId`, `DELETE /me/cart`.
- Produces `CartView` with preview totals and per-item availability warnings; totals are explicitly non-authoritative until checkout.
- Consumes: Task 4 Student guard and Task 9 public offer reads.

- [ ] **Step 1: Write failing cart tests**

Cover one active cart, positive integer quantity, published/active offer, expired pickup, switching to a different store, unavailable quantity warning, removed offer and concurrent first-item creation.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/carts/carts.service.spec.ts && npm run test:integration -- test/integration/carts/cart.repository.spec.ts`

Expected: FAIL because cart service/store scope are absent.

- [ ] **Step 3: Add explicit cart store scope**

Add nullable `storeId` for legacy/empty carts, backfill from existing items, then enforce consistency for active non-empty carts through repository transactions and the final migration constraint/index that PostgreSQL can express safely.

- [ ] **Step 4: Implement cart endpoints**

Use upsert for cart items and calculate preview prices from current offers. A store switch requires explicit cart clear; never silently discard items.

- [ ] **Step 5: Run E2E**

Run: `npm run test:e2e -- test/e2e/carts/carts.e2e-spec.ts`

Expected: PASS; a mixed-store item returns `409 CART_STORE_CONFLICT`.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(carts): enforce one store per active cart`

### Task 11: Transactional checkout and oversell protection

**Files:**
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/*_order_idempotency_fingerprint/migration.sql`
- Create: `src/orders/orders.module.ts`
- Create: `src/orders/orders.controller.ts`
- Create: `src/orders/orders.service.ts`
- Create: `src/orders/order-number.service.ts`
- Create: `src/orders/pickup-code.service.ts`
- Create: `src/orders/repositories/order.repository.ts`
- Create: `src/orders/dto/place-order.dto.ts`
- Create: `src/orders/contracts/order-view.ts`
- Create: `test/unit/orders/order-pricing.spec.ts`
- Create: `test/integration/orders/checkout.spec.ts`
- Create: `test/integration/orders/checkout-concurrency.spec.ts`
- Create: `test/e2e/orders/checkout.e2e-spec.ts`

**Interfaces:**
- Produces: `OrdersService.placeOrder(principal, input, idempotencyKey): Promise<OrderView>`.
- Produces: `OrderRepository.checkout(command, pickupCodeHash)` as the single transaction boundary.
- Produces endpoints: `POST /orders`, `GET /orders`, `GET /orders/:id`; requires `Idempotency-Key` on create.
- Consumes: Task 10 active cart, existing `OfferInventoryRepository`, Task 8 entitlement timestamp check and outbox persistence contract.

- [ ] **Step 1: Write failing pricing/idempotency tests**

Assert the server ignores client prices, snapshots current price/title, sums integer VND, rejects mixed store/expired offer, returns the same order for a repeated successful key and rejects one key reused with a different request fingerprint.

- [ ] **Step 2: Write failing concurrency test**

Create one available unit, start two checkout calls concurrently with different students, and assert exactly one success, one `OFFER_OUT_OF_STOCK`, one reserved unit and no negative quantity. Repeat the scenario at least 20 times.

- [ ] **Step 3: Run and verify RED**

Run: `npm run test:integration -- test/integration/orders/checkout.spec.ts test/integration/orders/checkout-concurrency.spec.ts`

Expected: FAIL because transactional checkout is absent.

- [ ] **Step 4: Implement checkout transaction**

Add a request-fingerprint field/index through a forward migration. Within one Prisma interactive transaction: revalidate Student/cart/store/offers/pickup window, guarded-reserve every offer in deterministic ID order, calculate snapshots/totals, create order/items/history with the idempotency key and canonical request hash, convert cart and insert outbox events. Return the original order only when key and hash both match; roll back all reservations on any failure.

- [ ] **Step 5: Implement pickup code and response**

Generate a cryptographically random code; return it only in the successful create response, store Argon2id hash + last four, and never return the hash. Subsequent order reads expose only the last four and status.

- [ ] **Step 6: Run checkout verification**

Run: `npm run test:unit -- test/unit/orders/order-pricing.spec.ts && npm run test:integration -- test/integration/orders/checkout.spec.ts test/integration/orders/checkout-concurrency.spec.ts && npm run test:e2e -- test/e2e/orders/checkout.e2e-spec.ts`

Expected: all PASS on repeated runs.

- [ ] **Step 7: Checkpoint**

Suggested commit: `feat(orders): add idempotent transactional checkout`

### Task 12: Order fulfillment, cancellation and expiry

**Files:**
- Modify: `src/orders/orders.controller.ts`
- Modify: `src/orders/orders.service.ts`
- Modify: `src/orders/repositories/order.repository.ts`
- Create: `src/orders/merchant-orders.controller.ts`
- Create: `src/orders/dto/change-order-status.dto.ts`
- Create: `src/orders/order-policy.service.ts`
- Create: `test/unit/orders/order-policy.service.spec.ts`
- Create: `test/integration/orders/order-lifecycle.spec.ts`
- Create: `test/e2e/orders/order-lifecycle.e2e-spec.ts`

**Interfaces:**
- Produces: `confirmOrder`, `markReady`, `completeWithPickupCode`, `cancelByStudent`, `cancelByMerchant`, `expireOrder`, `regeneratePickupCode`.
- Produces Student cancel/pickup-code-regeneration endpoints and branch order-board/status endpoints under `/stores/:storeId/orders`.
- Consumes: existing order state machine, Task 4 branch policy, system setting `order.cancellation_cutoff_minutes`, inventory release and outbox contract.

- [ ] **Step 1: Write failing transition/policy tests**

Cover every allowed transition and terminal denial, exact cancellation cutoff boundary, wrong pickup code, Student-only rate-limited pickup-code regeneration invalidating the old code, Staff from another branch, cancel reason requirement, repeated cancel/expire and completed order immutability.

- [ ] **Step 2: Write failing lifecycle integration tests**

Assert every change appends history and outbox in the same transaction; cancellation/expiry restores reserved stock exactly once even under two concurrent requests.

- [ ] **Step 3: Run and verify RED**

Run: `npm run test:unit -- test/unit/orders/order-policy.service.spec.ts && npm run test:integration -- test/integration/orders/order-lifecycle.spec.ts`

Expected: FAIL because lifecycle commands are absent.

- [ ] **Step 4: Implement lifecycle commands**

Lock/update order state atomically, use the shared state machine, verify pickup code with Argon2id, write actor/reason/metadata history and release inventory only on the winning terminal transition.

- [ ] **Step 5: Run branch-board E2E**

Run: `npm run test:e2e -- test/e2e/orders/order-lifecycle.e2e-spec.ts`

Expected: PASS for Student history and authorized store board; cross-branch access is hidden.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(orders): add fulfillment cancellation and expiry`

### Task 13: Reviews and abuse reports

**Files:**
- Create: `src/engagement/engagement.module.ts`
- Create: `src/engagement/reviews.controller.ts`
- Create: `src/engagement/reports.controller.ts`
- Create: `src/engagement/reviews.service.ts`
- Create: `src/engagement/reports.service.ts`
- Create: `src/engagement/repositories/engagement.repository.ts`
- Create: `src/engagement/dto/create-review.dto.ts`
- Create: `src/engagement/dto/create-report.dto.ts`
- Create: `test/unit/engagement/reviews.service.spec.ts`
- Create: `test/integration/engagement/engagement.repository.spec.ts`
- Create: `test/e2e/engagement/engagement.e2e-spec.ts`

**Interfaces:**
- Produces endpoints: create/update own review, store review list, create own report, list own reports.
- Produces: `ReviewsService.create(studentId, orderId, input)` and `ReportsService.create(reporterId, target, input)`.
- Consumes: Task 4 Student access and Task 12 completed authoritative order.

- [ ] **Step 1: Write failing engagement tests**

Assert only the order Student can review, only `COMPLETED`, one review per order, rating 1–5, hidden review excluded publicly, report exactly one target, target existence/visibility and reporter cannot infer a hidden cross-tenant resource.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/engagement/reviews.service.spec.ts && npm run test:integration -- test/integration/engagement/engagement.repository.spec.ts`

Expected: FAIL because the engagement services are absent.

- [ ] **Step 3: Implement review/report services and controllers**

Use database uniqueness as final protection for one review/order and map conflicts to `409 REVIEW_ALREADY_EXISTS`. Sanitize user text length and never render it as trusted HTML.

- [ ] **Step 4: Run E2E**

Run: `npm run test:e2e -- test/e2e/engagement/engagement.e2e-spec.ts`

Expected: PASS.

- [ ] **Step 5: Checkpoint**

Suggested commit: `feat(engagement): add reviews and reports`

### Task 14: Admin approvals, moderation, settings and audit

**Files:**
- Create: `src/admin/admin.module.ts`
- Create: `src/admin/admin.controller.ts`
- Create: `src/admin/admin.service.ts`
- Create: `src/admin/admin-query.service.ts`
- Create: `src/admin/repositories/admin.repository.ts`
- Create: `src/admin/dto/review-verification.dto.ts`
- Create: `src/admin/dto/moderate-report.dto.ts`
- Create: `src/admin/dto/update-system-setting.dto.ts`
- Create: `src/common/audit/audit.service.ts`
- Create: `src/common/audit/audit-sanitizer.ts`
- Modify: `src/merchants/merchants.service.ts`
- Modify: `src/merchants/staff.service.ts`
- Modify: `src/subscriptions/subscriptions.service.ts`
- Modify: `src/orders/orders.service.ts`
- Create: `test/unit/admin/admin.service.spec.ts`
- Create: `test/unit/common/audit-sanitizer.spec.ts`
- Create: `test/integration/admin/admin-queues.spec.ts`
- Create: `test/e2e/admin/admin.e2e-spec.ts`

**Interfaces:**
- Produces Admin queues for Student/store verification, subscription payments, reports, users, merchants, stores and audit logs.
- Produces commands: approve/reject Student/store/payment, resolve/dismiss report, suspend/reactivate user/store/offer, CRUD subscription plans, update non-secret system settings.
- Produces: `AuditService.record(tx, context, change)` usable inside the caller's transaction.
- Consumes: Task 4 Admin guard, Task 6 verification, Task 8 payment activation and Task 13 reports.

- [ ] **Step 1: Write failing Admin/audit tests**

Cover pending-only decisions, required rejection reason, repeated decision conflict, suspension revoking sessions, hiding moderated review/offer, plan-code uniqueness, typed setting validation and audit sanitizer removing password/token/signed URL/document content.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/admin/admin.service.spec.ts test/unit/common/audit-sanitizer.spec.ts && npm run test:integration -- test/integration/admin/admin-queues.spec.ts`

Expected: FAIL because Admin commands and shared audit service are absent.

- [ ] **Step 3: Implement commands with in-transaction audit**

Pass the transaction client into `AuditService.record`; never create audit after the business transaction. Store only allowlisted before/after fields plus actor, request ID, IP and user agent. Retrofit audit calls into ownership/staff changes, subscription decisions and order lifecycle commands, and add one integration assertion for each domain.

- [ ] **Step 4: Implement paginated Admin queries**

Whitelist status/date/entity filters and cap pages at 100. Dashboard counts use direct aggregate queries and must not expose database/service metadata.

- [ ] **Step 5: Run E2E role matrix**

Run: `npm run test:e2e -- test/e2e/admin/admin.e2e-spec.ts`

Expected: Admin succeeds; Merchant/Student receive `403`; every successful sensitive command has one audit entry.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(admin): add moderation approvals and audit`

### Task 15: Notification inbox, outbox delivery, FCM and Resend

**Files:**
- Modify: `.env.example`
- Modify: `src/config/environment.ts`
- Modify: `prisma/schema.prisma`
- Create: `prisma/migrations/*_notification_dedup/migration.sql`
- Modify: `src/notifications/ports/transactional-email.port.ts`
- Create: `src/notifications/notifications.module.ts`
- Create: `src/notifications/notifications.controller.ts`
- Create: `src/notifications/notifications.service.ts`
- Create: `src/notifications/outbox/outbox-worker.service.ts`
- Create: `src/notifications/outbox/outbox-handler.registry.ts`
- Create: `src/notifications/ports/push-notification.port.ts`
- Create: `src/notifications/ports/realtime-publisher.port.ts`
- Create: `src/notifications/ports/delivery-presence.port.ts`
- Create: `src/notifications/adapters/firebase-push.adapter.ts`
- Create: `src/notifications/adapters/resend-email.adapter.ts`
- Create: `src/notifications/repositories/notification.repository.ts`
- Create: `test/unit/notifications/outbox-worker.spec.ts`
- Create: `test/integration/notifications/outbox-delivery.spec.ts`
- Create: `test/e2e/notifications/notifications.e2e-spec.ts`

**Interfaces:**
- Produces endpoints: list/read/read-all notifications and register/deactivate FCM device tokens.
- Produces: `OutboxWorker.claimBatch(limit)`, `dispatch(event)`, `markProcessed`, `reschedule`.
- Produces ports: `PushNotificationPort`, the Task 3 `TransactionalEmailPort`, `RealtimePublisherPort` and `DeliveryPresencePort`; Task 16 provides realtime/presence adapters.
- Consumes outbox events created by earlier tasks.

- [ ] **Step 1: Write failing notification/outbox tests**

Cover user-scoped inbox, unread count, token ownership transfer, disabled token, online-user push suppression, atomic claim, two workers racing, retry backoff, terminal failure, reclaiming a stale `PROCESSING` lease after worker death, worker crash after external send, and dedupe key preventing duplicate visible notification.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:unit -- test/unit/notifications/outbox-worker.spec.ts && npm run test:integration -- test/integration/notifications/outbox-delivery.spec.ts`

Expected: FAIL because delivery worker/ports and dedup persistence are absent.

- [ ] **Step 3: Add dedupe migration and repository**

Add the smallest forward fields/indexes that bind notification delivery to an outbox event/dedupe key and record a bounded processing lease. Claim events with an atomic update or row lock/skip-locked pattern supported by PostgreSQL 17; a later worker may reclaim an expired lease.

- [ ] **Step 4: Implement adapters and failure policy**

Install `firebase-admin` and `resend`; validate their server-only configuration without storing service-account JSON in source. Keep both behind ports; unit/E2E never call external services. Register no-op realtime and conservative offline-presence adapters until Task 16 replaces them. Quota/temporary failures reschedule without rolling back the original business event; permanent invalid FCM token deactivates it.

- [ ] **Step 5: Implement inbox/device endpoints and run tests**

Run: `npm run test:e2e -- test/e2e/notifications/notifications.e2e-spec.ts && npm run test:unit -- test/unit/notifications/outbox-worker.spec.ts && npm run test:integration -- test/integration/notifications/outbox-delivery.spec.ts`

Expected: PASS, including restart/retry simulation with one visible notification.

- [ ] **Step 6: Checkpoint**

Suggested commit: `feat(notifications): add durable outbox push and email`

### Task 16: Socket.IO realtime and restart-safe scheduled jobs

**Files:**
- Modify: `src/main.ts`
- Create: `src/realtime/realtime.module.ts`
- Create: `src/realtime/realtime.gateway.ts`
- Create: `src/realtime/socket-auth.middleware.ts`
- Create: `src/realtime/socket-room.service.ts`
- Create: `src/realtime/socket-realtime.adapter.ts`
- Create: `src/realtime/contracts/realtime-events.ts`
- Create: `src/jobs/jobs.module.ts`
- Create: `src/jobs/temporal-jobs.service.ts`
- Create: `src/jobs/retention-jobs.service.ts`
- Create: `src/jobs/startup-catchup.service.ts`
- Create: `test/unit/realtime/socket-room.service.spec.ts`
- Create: `test/integration/jobs/temporal-jobs.spec.ts`
- Create: `test/e2e/realtime/realtime.e2e-spec.ts`

**Interfaces:**
- Produces Socket.IO namespace `/realtime` and event payload types for `order.created`, `order.status.updated`, `offer.stock.updated`, `offer.cancelled`, `notification.created`, `subscription.status.updated`.
- Produces the `RealtimePublisherPort` and `DeliveryPresencePort` adapters consumed by Task 15.
- Produces bounded jobs: expire orders/offers/subscriptions, retry outbox, purge eligible sessions/tokens/files and startup catch-up.
- Consumes: Task 2 access-token verification, Task 4 authorization, Task 12 lifecycle expiry and Task 15 outbox worker.

- [ ] **Step 1: Write failing Socket.IO tests**

Cover missing/expired/revoked token handshake, room derivation, inability to join arbitrary rooms, online presence, user-only event, assigned-store event, merchant-wide owner event, disconnect/reconnect followed by authoritative `GET /orders/:id` recovery.

- [ ] **Step 2: Write failing job tests**

Freeze time and assert exact expiry boundaries, bounded batch size, idempotent repeated catch-up, timestamp-based reads before catch-up, outbox retry and private-file retention without deleting verification decisions.

- [ ] **Step 3: Run and verify RED**

Run: `npm run test:e2e -- test/e2e/realtime/realtime.e2e-spec.ts && npm run test:integration -- test/integration/jobs/temporal-jobs.spec.ts`

Expected: FAIL because the gateway/jobs are absent.

- [ ] **Step 4: Implement Socket.IO on the HTTP server**

Install `@nestjs/websockets`, `@nestjs/platform-socket.io`, `socket.io`, and dev `socket.io-client`. Authenticate in connection middleware before accepting events; use server-derived rooms and typed publisher methods. Configure client-visible guidance for exponential reconnect and REST resync.

- [ ] **Step 5: Implement scheduler and startup catch-up**

Install `@nestjs/schedule`. Every job claims a bounded database batch and is safe to rerun. Business queries continue checking timestamps directly so sleeping jobs cannot make expired resources valid.

- [ ] **Step 6: Run realtime/job verification**

Run: `npm run test:e2e -- test/e2e/realtime/realtime.e2e-spec.ts && npm run test:integration -- test/integration/jobs/temporal-jobs.spec.ts test/integration/notifications/outbox-delivery.spec.ts`

Expected: PASS after simulated disconnect/restart and repeated catch-up.

- [ ] **Step 7: Checkpoint**

Suggested commit: `feat(realtime): add socket events and restart-safe jobs`

### Task 17: OpenAPI contract, CI, free-tier deployment and release gate

**Files:**
- Modify: `package.json`
- Create: `scripts/export-openapi.ts`
- Create: `contracts/openapi.json`
- Create: `contracts/generated/api.d.ts`
- Create: `test/contract/openapi.contract.spec.ts`
- Create: `.github/workflows/api-ci.yml`
- Create: `Dockerfile`
- Create: `.dockerignore`
- Create: `render.yaml`
- Create: `docs/runbooks/deploy-free-tier.md`
- Create: `docs/runbooks/backup-restore.md`
- Modify: `README.md`

**Interfaces:**
- Produces deterministic `/docs-json`, checked-in `contracts/openapi.json` and TypeScript declarations generated by `openapi-typescript`.
- Produces CI gates and documented Render/Supabase/FCM/Resend environment contract.
- Consumes all modules and tests from Tasks 1–16.

- [ ] **Step 1: Write failing contract tests**

Assert every operation lives under `/api/v1`, has a unique operation ID, declares success/error envelopes, security requirements, pagination where applicable, integer VND fields and ISO date-time fields. Snapshot required paths for Auth, Student, Merchant, Subscription, Offer, Cart, Order, Engagement, Admin, Notification and Health.

- [ ] **Step 2: Run and verify RED**

Run: `npm run test:contract -- test/contract/openapi.contract.spec.ts`

Expected: FAIL until missing decorators/operation metadata are corrected and export exists.

- [ ] **Step 3: Export the deterministic contract**

Install dev `openapi-typescript`. `openapi:export` boots the application without listening, writes sorted OpenAPI JSON, generates `contracts/generated/api.d.ts`, and closes database/resources. Add a CI diff check so contract changes must be committed intentionally.

- [ ] **Step 4: Add clean-database CI**

GitHub Actions starts PostgreSQL 17, installs with `npm ci`, validates/generates Prisma, deploys every migration, seeds twice, runs unit/integration/E2E/contract tests, typecheck, lint and build. Test reset must be guarded by `_test` database naming.

- [ ] **Step 5: Add free-tier deployment artifacts**

Create a multi-stage Node Dockerfile and Render Blueprint for one web service. Document pooled/direct Supabase URLs, three Storage buckets, FCM service account, Resend API key/domain, Google client IDs, CORS origins, migration command, health path and Render sleep/reconnect behavior. Secrets never enter Git or image layers.

- [ ] **Step 6: Add backup/restore and quota runbooks**

Document manual `pg_dump` before demo milestones, restore into an isolated local database, row-count checksum, Supabase 500 MB database/1 GB storage monitoring and a no-cost fallback when email/push quota is unavailable.

- [ ] **Step 7: Run the complete release gate**

Run in this order:

```bash
npm ci
npm run prisma:validate
npm run prisma:generate
npm run db:deploy
npm run db:seed
npm run db:seed
npm run test:all
npm run typecheck
npm run lint
npm run openapi:export
npm run build
npm run db:status
```

Expected: every command exits 0; all tests pass; second seed creates no duplicates; OpenAPI working tree is unchanged after export; migration status is current.

- [ ] **Step 8: Perform manual smoke checks**

Verify credentials and Google login, merchant with two branches/staff scope, Admin approvals, public discovery, final-unit checkout, pickup completion, cancellation restoration, Socket.IO room isolation, FCM/email fake delivery and recovery after backend restart.

- [ ] **Step 9: Checkpoint**

Suggested commit: `chore(api): add contracts ci and free tier deployment`

## Definition of done

- All Task 1–17 checkboxes and TDD RED/GREEN evidence are recorded in the execution ledger.
- Every endpoint is represented in OpenAPI and protected by the intended policy.
- Database migrations apply from empty and from the current initial migration without editing migration history.
- Unit, integration, E2E, Socket.IO, concurrency, contract, typecheck, lint and build gates pass.
- Mobile and website can generate TypeScript API types from `contracts/openapi.json`.
- Local PostgreSQL and the documented Supabase/Render free-tier configuration both work.
- No production secret, raw refresh token, password, Google token or private signed URL is committed or logged.

## Recommended execution checkpoints

- **Checkpoint A — Foundation:** Tasks 1–4; HTTP, Auth and access control are usable.
- **Checkpoint B — Merchant onboarding:** Tasks 5–8; files, Student, Merchant and subscriptions are usable.
- **Checkpoint C — Marketplace:** Tasks 9–12; discovery, cart and full order lifecycle are usable.
- **Checkpoint D — Operations:** Tasks 13–16; moderation, notifications, realtime and jobs are usable.
- **Checkpoint E — Release:** Task 17; contracts, CI, deployment and runbooks are ready.
