# FoodRescue Campus API Design

> Tài liệu lịch sử. Xem [kế hoạch app React Native](../../../../FRC_App/docs/plans/README.md) để biết phạm vi triển khai hiện tại và hợp đồng bàn giao.

**Status:** Approved by the user on 2026-10-19.

## Goal

Build one NestJS REST and WebSocket API for the React Native app and Next.js website. The API must support Student, Merchant and Admin workflows, enforce multi-branch staff access, protect order inventory with database transactions, and remain deployable with free-tier services for the demo.

## Existing foundation

- NestJS 11, Prisma ORM 7, PostgreSQL 17 and TypeScript 6 are already configured in `BackEndFRC`.
- `prisma/schema.prisma` and the initial migration are the current database source of truth.
- The database already models identities, roles, student verification, merchants, branch-scoped staff, subscriptions, offers, carts, orders, reviews, reports, notifications, audit logs and outbox events.
- API implementation may add forward-only migrations for missing protocol data such as refresh-token families, email-verification tokens or notification deduplication. It must not edit the applied initial migration or replace existing domain tables.
- Mobile uses React Native CLI. Website uses Next.js App Router and NextAuth/Auth.js.
- Only NestJS accesses PostgreSQL with the service credentials. Mobile, Next.js and NextAuth never write to PostgreSQL directly.

## Free-tier architecture

```text
React Native --- REST /api/v1 -----+
                                    +--> NestJS + Prisma --> Supabase PostgreSQL
Next.js -------- REST /api/v1 -----+          |
                  Socket.IO /realtime <-------+
                                               +--> Supabase Storage
                                               +--> Firebase Cloud Messaging
                                               +--> Resend HTTP API
```

- Run REST, Socket.IO, scheduled catch-up jobs and the outbox worker in one NestJS process on one Render Free web-service instance.
- Use Supabase Free for PostgreSQL and Storage. Runtime uses its pooled database connection; migrations use the direct connection.
- Use FCM for background mobile push and Resend's HTTP API for transactional email.
- Do not add Redis, a message broker, Supabase Realtime, paid monitoring or a separate worker for the demo.
- The design must tolerate Render restarts and idle sleep. Durable work stays in PostgreSQL; clients reconnect and recover state through REST.
- A future multi-instance deployment must add a shared Socket.IO adapter and separate worker, but those are not demo requirements.

## Public interfaces

- REST prefix: `/api/v1`.
- OpenAPI UI: `/docs`; machine-readable contract: `/docs-json`.
- Socket.IO namespace: `/realtime`, on the same public port as REST.
- Liveness: `/api/v1/health/live`; readiness: `/api/v1/health/ready`.
- JSON success envelope: `{ data, meta: { requestId, cursor? } }`.
- JSON error envelope: `{ error: { code, message, details? }, meta: { requestId } }`.
- Cursor pagination is required for offers, orders, notifications, reports and audit logs. Page size defaults to 20 and is capped at 100.
- All timestamps use ISO 8601 UTC. All monetary values use integer VND.
- DTO classes, validation pipes and Swagger decorators define the REST contract. Mobile and web typed clients are generated from OpenAPI.

## Authentication and sessions

### Credentials

- Registration normalizes email and creates a Student role by default.
- Passwords use Argon2id. The API never returns password hashes or OAuth provider tokens.
- An access JWT lasts 15 minutes and carries only user ID, session ID and global roles.
- A refresh token lasts 30 days. Only its hash is stored in `refresh_sessions`.
- Refresh rotates the token in a transaction: revoke the old session and create the replacement before returning it.
- Logout revokes the current refresh session; logout-all revokes every live session for the user.
- Password reset tokens are hashed, single-use and expire after 15 minutes.

### Google and NextAuth

- React Native sends a Google ID token to `POST /api/v1/auth/google`; NestJS verifies issuer, audience, signature and verified email before linking an OAuth account.
- The NextAuth Google provider sends the same verified identity to the backend exchange endpoint. NextAuth does not use a database adapter.
- The NextAuth Credentials provider calls the backend credentials endpoint and stores the resulting backend identity in its server-side session flow.
- NextAuth uses its encrypted JWT session strategy. The backend refresh token remains server-only; the browser may receive only a short-lived access token when direct REST or Socket.IO access is required.
- An OAuth account is never linked solely because an unverified email string matches an existing user.

### WebSocket authentication

- Socket.IO receives the access JWT in the handshake auth object.
- Connection middleware authenticates before application events are accepted. Expired or revoked sessions are disconnected.
- The server derives rooms from database authorization: `user:{userId}`, `merchant:{merchantId}` and `store:{storeId}`.
- Clients cannot request arbitrary merchant or store rooms.

## Authorization

Authorization has three layers:

1. Global role guard for `STUDENT`, `MERCHANT` and `ADMIN`.
2. Merchant membership guard for `OWNER`, `MANAGER` and `STAFF`.
3. Branch-access guard using `membership_stores` for store-scoped operations.

Rules:

- Public users may view active stores, published offers and subscription-plan marketing information.
- Students manage only their own profile, verification, favorites, cart, orders, reviews, reports, notifications and devices.
- Staff manage offers and order fulfillment only for assigned branches.
- Managers have staff permissions and may manage branch information and assignments allowed by the merchant owner.
- Owners manage the merchant, branches, staff invitations, assignments, subscription and payment proofs.
- Admins moderate users, verifications, stores, payments, reports, plans and system settings.
- A forbidden cross-tenant resource is returned as `404` when exposing its existence would leak tenant data; otherwise the API returns `403`.

## Modules and responsibilities

### System

- `health`: liveness, database readiness and dependency-safe status without secrets or versions.
- `common`: request ID, response envelope, exception mapping, pagination, audit context, validation and rate limiting.

### Auth and users

- Register, credentials login, Google exchange, refresh, logout, logout-all, password reset and `/auth/me`.
- User profile, avatar, account status and device-token management.

### Students

- Student profile and verification submission/history.
- Private student-card upload and admin decision.
- Impact summary: completed rescue orders, items rescued and VND saved.

### Merchants and stores

- Merchant creation/update and verification submission.
- Store CRUD, business hours and cover image.
- Staff invitation, acceptance, revocation, role update and store assignment.
- The last active owner cannot be removed. Ownership transfer is transactional.

### Subscriptions

- Public plan listing, payment-proof submission and merchant subscription status.
- Admin approval/rejection activates or extends a subscription transactionally.
- Entitlements enforce active timestamps and plan branch/staff/daily-offer limits.
- Demo payment is manual bank transfer; no paid payment gateway is integrated.

### Files

- Issue signed upload intents only after authorization, MIME and size validation.
- Register uploaded object metadata only after verifying the object exists.
- Offer images use a public bucket. Student documents and payment proofs use private buckets.
- Private downloads require a fresh authorization check and a five-minute signed URL.
- Default limits: offer image 5 MB; avatar 2 MB; student document and payment proof 10 MB.

### Offers and discovery

- Offer CRUD, image order, allergens, scheduling, publish, cancel and soft delete.
- Public search filters by text, branch, price, pickup window, allergen and coordinates/radius.
- Search ordering is stable: business sort key followed by offer ID.
- Publishing checks store approval, membership scope, pickup window, inventory and subscription entitlements.

### Favorites and cart

- Favorite/unfavorite an offer or store.
- One active cart per student. Every item in a cart must belong to one store.
- Cart totals are previews only; checkout recalculates price and availability on the server.

### Orders

- `POST /orders` requires an `Idempotency-Key` header unique per student.
- Checkout validates the student, offers, store, pickup window and current entitlement.
- One database transaction performs guarded stock reservation, server-side totals, order/item snapshots, initial status history, cart conversion and outbox insertion.
- The pickup code is returned only to the student; the database stores its Argon2id hash and last four characters.
- Before a terminal state, the owning Student may request a rate-limited pickup-code regeneration. It replaces the hash transactionally, invalidates the previous code and returns the new raw code once.
- Status transitions use the implemented state machine: `PENDING -> CONFIRMED -> READY_FOR_PICKUP -> COMPLETED`, with valid paths to `CANCELLED` or `EXPIRED`.
- Cancellation cutoff comes from `system_settings`; the demo default is 30 minutes before pickup.
- Cancellation/expiry releases reserved stock in the same transaction and only once.

### Reviews and reports

- One review per completed order, authored by the student who placed it.
- Reports target exactly one user, store, offer, order or review.
- Admin moderation can resolve/dismiss reports and hide or suspend the affected resource through an audited command.

### Notifications, realtime and outbox

- Every durable notification is first stored in `notifications` and/or `outbox_events` in the same transaction as the business change.
- The outbox worker claims events atomically, retries with bounded backoff and records final errors without blocking the user request.
- Server-to-client Socket.IO events are `order.created`, `order.status.updated`, `offer.stock.updated`, `offer.cancelled`, `notification.created` and `subscription.status.updated`.
- Business mutations remain REST-only. WebSocket carries presence and server events, avoiding a second mutation protocol.
- FCM is used when the mobile app is backgrounded. A reconnect always refreshes authoritative state through REST.

### Admin and audit

- Queues for student verification, merchant/store verification, subscription payments and reports.
- User, merchant, store, offer and review moderation.
- Subscription-plan and non-secret system-setting management.
- Append-only audit records for administrative and sensitive merchant/order actions. Audit metadata is allowlisted and excludes credentials, file contents and signed URLs.

## Critical flows

### Place order

1. Authenticate Student and validate the idempotency key.
2. Return the existing order if that key already succeeded.
3. Start a database transaction.
4. Validate all offers belong to one active store and pickup window.
5. Reserve each quantity with a guarded atomic update.
6. Calculate item snapshots and totals from database values.
7. Create order, items, status history and outbox events; convert the cart.
8. Commit, then let the worker emit Socket.IO/FCM notifications.

Any failure rolls back every stock change. Concurrent requests competing for the final item yield one success and one `409 OFFER_OUT_OF_STOCK`.

### Update order status

1. Authorize the student or branch member for the requested transition.
2. Lock/read the current order inside a transaction.
3. Validate the state-machine transition and time rule.
4. Update the order and append history.
5. Release stock if this is the first cancellation/expiry.
6. Insert the outbox event and commit.

### Upload private document

1. Authorize the owner of the document workflow.
2. Validate declared MIME type and size, then issue a short-lived signed upload intent.
3. Client uploads directly to Supabase Storage.
4. Completion endpoint verifies object metadata, stores `stored_files`, and attaches it to the verification/payment submission.
5. Read endpoint rechecks authorization before issuing a five-minute signed download URL.

## Error model

- `400`: malformed request or invalid query syntax.
- `401`: absent, invalid, expired or revoked authentication.
- `403`: authenticated but action is forbidden.
- `404`: resource missing or tenant-hidden.
- `409`: duplicate, stale state, idempotency conflict or insufficient stock.
- `422`: syntactically valid request violates a business rule.
- `429`: rate limit exceeded.
- `500`: unexpected error with a public generic message and internal request-correlated log.

Stable error codes include `AUTH_INVALID_CREDENTIALS`, `AUTH_SESSION_REVOKED`, `FORBIDDEN_BRANCH`, `SUBSCRIPTION_REQUIRED`, `PLAN_LIMIT_REACHED`, `OFFER_OUT_OF_STOCK`, `ORDER_INVALID_TRANSITION`, `IDEMPOTENCY_CONFLICT`, `FILE_TYPE_NOT_ALLOWED` and `RATE_LIMITED`.

## Security and privacy

- Apply Helmet, explicit CORS origins, global DTO whitelist/transform and request-body limits.
- Rate-limit login, Google exchange, refresh, reset-password, invitations, uploads and order creation more strictly than read endpoints.
- Sanitize logs and audit metadata; never log passwords, JWTs, refresh tokens, Google tokens, service keys or private signed URLs.
- Store all service credentials only in environment variables.
- Use constant-shape login errors to avoid account enumeration.
- Verify file type, extension, size and object key ownership before registration.
- Soft-delete user/merchant/store/offer records; never hard-delete order, payment, audit or status-history records.
- Retention jobs remove expired sessions/reset tokens and private document objects according to policy while preserving the decision record.

## Jobs and free-tier recovery

- One scheduler periodically expires orders/offers/subscriptions, retries outbox events and purges eligible tokens/files.
- Queries enforce timestamps even if a scheduled job did not run while Render slept.
- On startup, the scheduler immediately performs bounded catch-up batches.
- Outbox claims use atomic state transitions so a restart can safely retry unprocessed events.
- No job correctness may depend on local files or process memory.

## Testing strategy

- Unit tests cover services, mappers, permission policies, state machines and error mapping.
- PostgreSQL integration tests cover repositories, constraints, transaction rollback and entitlement boundaries.
- HTTP E2E tests use Supertest with a migrated isolated database.
- Socket.IO integration tests cover handshake authentication, room isolation, event payloads and reconnect recovery.
- Concurrency tests repeatedly run two checkouts for the final quantity and assert exactly one succeeds.
- Security tests cover cross-tenant IDs, revoked tokens, refresh reuse, forbidden files, input stripping and rate limits.
- Contract tests validate the generated OpenAPI document and prevent unreviewed breaking changes.
- Migration verification starts from an empty PostgreSQL database, applies all migrations, seeds twice and checks for schema drift.
- CI runs validate, generate, typecheck, lint, unit/integration/E2E tests and build using GitHub Actions free quota.

## Acceptance criteria

- The same user can authenticate through mobile credentials, mobile Google, website Credentials and website Google without duplicate accounts.
- Every protected endpoint enforces global role plus merchant/branch scope where applicable.
- Two concurrent orders cannot oversell the final unit.
- Retrying a successful order request with the same idempotency key returns the same order.
- Order updates reach authorized Socket.IO rooms only; reconnecting clients recover through REST.
- Private student/payment documents never receive permanent public URLs.
- Manual payment approval activates exactly one non-overlapping merchant subscription.
- Outbox events survive process restarts and do not create duplicate user-visible notifications.
- OpenAPI can generate typed clients for both React Native and Next.js.
- All tests, typecheck, lint, production build and clean-database migration checks pass.

## Explicit non-goals

- Online payment gateway, delivery logistics, chat, AI recommendations and loyalty points.
- Multi-region, horizontal backend scaling, Redis, Kafka/RabbitMQ or a separate worker service.
- Direct database access from mobile, Next.js or NextAuth.
- Production SLA guarantees on free-tier infrastructure.

## Free-tier operating notes

- Supabase Free currently provides a 500 MB database quota and 1 GB file storage; usage must be monitored before demos.
- Render Free supports WebSockets but may sleep after inactivity and restart at any time. Clients must reconnect and the API must catch up durable jobs.
- Firebase Cloud Messaging is used as a no-cost push channel.
- Resend Free is sufficient for demo verification/reset/invitation email volume; the API must handle quota errors without corrupting business state.
- Free tiers are appropriate for demonstration, not an availability guarantee for real production traffic.

## Official service references

- NestJS WebSocket gateways: https://docs.nestjs.com/websockets/gateways
- Render WebSockets and Free limitations: https://render.com/docs/websocket and https://render.com/docs/free
- Supabase Free quotas and Storage pricing: https://supabase.com/pricing and https://supabase.com/docs/guides/storage/pricing
- Firebase no-cost products: https://firebase.google.com/docs/projects/billing/firebase-pricing-plans
- Resend Free limits: https://resend.com/pricing
