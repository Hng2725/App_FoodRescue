# FoodRescue Campus Shared Database Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Xây dựng PostgreSQL database và tầng truy cập dữ liệu dùng chung cho React Native, website Next.js và NestJS API, bảo đảm đồng bộ danh tính, tồn kho, đơn hàng, nhiều chi nhánh, nhân viên và subscription.

**Architecture:** Chỉ NestJS được truy cập PostgreSQL; mobile và Next.js gọi REST API, còn NextAuth trao đổi danh tính với NestJS thay vì ghi database trực tiếp. Prisma quản lý model/migration thông thường; raw SQL migration được dùng cho extension, partial/exclusion index và trigger mà Prisma chưa biểu đạt đủ. Supabase Free cung cấp PostgreSQL và Storage cho demo; local/test dùng PostgreSQL Docker cùng major version.

**Tech Stack:** PostgreSQL, Prisma ORM, NestJS, TypeScript, Docker Compose, Supabase Free PostgreSQL/Storage, Vitest hoặc Jest integration tests, `pg_dump`.

**Spec:** `docs/plans/food-rescue-campus-mobile-plan.md` và `docs/plans/food-rescue-campus-nextjs-website-plan.md`.

## Global Constraints

- PostgreSQL là source of truth duy nhất; không tạo database riêng cho mobile, website hoặc NextAuth.
- ID dùng UUID; timestamp dùng `timestamptz` UTC; timezone hiển thị được lấy từ chi nhánh/IANA timezone.
- Tiền dùng số nguyên VND (`integer` hoặc `bigint`), không dùng floating point.
- Email được chuẩn hóa lowercase và unique không phân biệt hoa thường; phone lưu dạng E.164 khi có thể.
- Một user có thể có nhiều global role qua `user_roles`; phiên chọn một `activeRole` nhưng không làm mất các role khác.
- Quyền merchant lấy từ membership và branch assignment, không suy ra chỉ từ global role.
- Mật khẩu chỉ lưu Argon2id hash; refresh token/invitation/reset token chỉ lưu hash.
- NextAuth không dùng database adapter; `oauth_accounts` do NestJS quản lý cho Google và provider tương lai.
- Ảnh món có thể public; thẻ sinh viên, giấy tờ cửa hàng và minh chứng chuyển khoản phải private, chỉ cấp signed URL ngắn hạn.
- Mọi mutation tồn kho và chuyển trạng thái đơn quan trọng chạy trong transaction; không tin tổng tiền/số lượng do client gửi.
- Dùng soft delete cho user, merchant, store và offer; order, payment, audit log và status history không hard-delete.
- Free-tier Supabase giới hạn 500 MB database, 1 GB storage và 5 GB egress; phải có quota monitor và quy trình export thủ công.

## Review Focus

- Hai transaction cùng mua suất cuối: atomic decrement chỉ cho một transaction commit.
- OAuth Google có email trùng user hiện hữu: liên kết đúng user sau khi xác minh, không vi phạm unique constraint hay takeover tài khoản.
- Một nhân viên thuộc nhiều merchant/chi nhánh: mọi query phải scope bằng `merchant_id` và branch assignment.
- Subscription mới chồng thời gian subscription active: exclusion/transaction constraint phải từ chối hoặc nối tiếp đúng quy tắc.
- Xóa/ẩn dữ liệu nhạy cảm: record nghiệp vụ và audit được giữ, object private phải bị xóa theo retention job.

---

## Mô hình dữ liệu quyết định

### Identity và phân quyền

| Bảng | Trách nhiệm chính |
|---|---|
| `users` | Danh tính chung: email, phone, password hash, trạng thái, email verification, last login |
| `roles` | Danh mục `STUDENT`, `MERCHANT`, `ADMIN` |
| `user_roles` | Quan hệ nhiều-nhiều giữa user và global role |
| `oauth_accounts` | Liên kết Google bằng `(provider, provider_account_id)` |
| `refresh_sessions` | Phiên mobile và token NestJS do web BFF giữ; lưu token hash, device, expiry, revoked time |
| `password_reset_tokens` | Token reset hash, expiry và used time |

### Sinh viên và xác minh

| Bảng | Trách nhiệm chính |
|---|---|
| `student_profiles` | Trường, mã sinh viên, verification status hiện hành |
| `student_verifications` | Mỗi lần nộp hồ sơ, file thẻ, trạng thái, lý do, reviewer và thời điểm duyệt |

### Merchant, chi nhánh và nhân viên

| Bảng | Trách nhiệm chính |
|---|---|
| `merchants` | Pháp nhân/nhóm cửa hàng, chủ sở hữu logic và trạng thái xác minh |
| `merchant_memberships` | User thuộc merchant với role `OWNER`, `MANAGER`, `ORDER_STAFF`, `CONTENT_STAFF` |
| `membership_stores` | Giới hạn nhân viên vào một hoặc nhiều chi nhánh; OWNER có scope toàn merchant |
| `staff_invitations` | Email mời, role, token hash, expiry, inviter và trạng thái |
| `stores` | Chi nhánh, địa chỉ, timezone, tọa độ, giờ hoạt động và trạng thái |
| `store_business_hours` | Giờ mở/đóng theo thứ trong tuần và exception date |
| `store_verifications` | Hồ sơ/giấy tờ xác minh merchant hoặc chi nhánh |

### Subscription

| Bảng | Trách nhiệm chính |
|---|---|
| `subscription_plans` | Giá VND, duration, max branches, max staff, feature flags và active status |
| `merchant_subscriptions` | Plan của merchant, start/end, trạng thái và reviewer |
| `subscription_payments` | Chuyển khoản thủ công, minh chứng, amount, reference, review status |

### Catalog và tồn kho

| Bảng | Trách nhiệm chính |
|---|---|
| `offers` | Suất ăn theo chi nhánh, giá, quantity, sale/pickup window, status và version |
| `offer_images` | Ảnh theo thứ tự hiển thị |
| `allergens` | Danh mục dị ứng chuẩn |
| `offer_allergens` | Quan hệ offer–allergen |
| `favorites` | Sinh viên lưu offer hoặc store |

### Giỏ hàng và đơn

| Bảng | Trách nhiệm chính |
|---|---|
| `carts` | Giỏ active của sinh viên, luôn gắn một store |
| `cart_items` | Offer và số lượng tạm; checkout vẫn phải kiểm tra lại tồn/giá |
| `orders` | Sinh viên, store, mã đơn, trạng thái, tổng tiền, pickup/cancel snapshot và idempotency key |
| `order_items` | Snapshot tên món, giá, quantity, subtotal tại thời điểm đặt |
| `order_status_history` | Lịch sử append-only cho mọi chuyển trạng thái |

### Engagement, vận hành và bảo mật

| Bảng | Trách nhiệm chính |
|---|---|
| `reviews` | Một review trên mỗi order đã `PICKED_UP` |
| `reports` | Báo cáo user/store/offer/review và cách xử lý |
| `notifications` | Inbox đa kênh, trạng thái đọc/gửi |
| `device_tokens` | FCM token theo user/device/platform |
| `files` | Metadata object storage, bucket, key, visibility, checksum, retention |
| `audit_logs` | Ai làm gì, trên entity nào, request/IP/user-agent và metadata đã sanitize |
| `outbox_events` | Event đáng tin cậy cho notification/email và retry |
| `system_settings` | Cấu hình không nhạy cảm có version; secret luôn nằm trong environment |

## Enum và trạng thái chuẩn

- `AccountStatus`: `ACTIVE`, `SUSPENDED`, `DELETED`.
- `VerificationStatus`: `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`.
- `MembershipRole`: `OWNER`, `MANAGER`, `ORDER_STAFF`, `CONTENT_STAFF`.
- `OfferStatus`: `DRAFT`, `PUBLISHED`, `SOLD_OUT`, `EXPIRED`, `CANCELLED`, `HIDDEN`.
- `OrderStatus`: `RESERVED`, `READY`, `PICKED_UP`, `CANCELLED_BY_STUDENT`, `CANCELLED_BY_STORE`, `NO_SHOW`.
- `SubscriptionStatus`: `PENDING`, `ACTIVE`, `REJECTED`, `EXPIRED`, `CANCELLED`.
- `ReportStatus`: `OPEN`, `IN_REVIEW`, `RESOLVED`, `DISMISSED`.
- `FileVisibility`: `PUBLIC`, `PRIVATE`.
- `OutboxStatus`: `PENDING`, `PROCESSING`, `PROCESSED`, `FAILED`.

## Constraint và index bắt buộc

- Unique case-insensitive `users.email`; partial unique phone khi phone khác null.
- Unique `(provider, provider_account_id)` và `(user_id, provider)` trong `oauth_accounts`.
- Unique `(user_id, role_id)` trong `user_roles`.
- Unique active membership `(merchant_id, user_id)` và assignment `(membership_id, store_id)`.
- Store coordinate hợp lệ; GiST index nếu dùng PostGIS, hoặc bounding-box indexes nếu fallback latitude/longitude.
- Offer: `sale_price_vnd > 0`, `original_price_vnd >= sale_price_vnd`, quantity không âm, `pickup_start_at < pickup_end_at`.
- Partial index offer công khai theo `(store_id, pickup_end_at)` khi status `PUBLISHED`.
- Unique `(student_id, idempotency_key)` cho order; unique order code.
- Order item: quantity > 0, unit/subtotal không âm; tổng order bằng tổng snapshot item do service tính.
- Unique review theo `order_id`.
- Partial/exclusion constraint ngăn hai `ACTIVE` subscription chồng khoảng thời gian của cùng merchant.
- Index notification `(user_id, read_at, created_at desc)`, order `(store_id, status, pickup_end_at)`, outbox `(status, available_at)`.

---

### Task 1: PostgreSQL, Prisma và môi trường local/test

**Files:**
- Create: `server/package.json`
- Create: `server/prisma/schema.prisma`
- Create: `server/docker-compose.yml`
- Create: `server/.env.example`
- Create: `server/src/database/prisma.service.ts`
- Create: `server/test/database/database-health.spec.ts`

**Interfaces:**
- Consumes: `DATABASE_URL` pooled runtime và `DIRECT_URL` cho migration.
- Produces: `PrismaService`, `db:migrate`, `db:reset`, `db:seed`, `test:db`.

- [ ] Viết integration test kết nối, transaction rollback và timezone UTC.
- [ ] Chạy `npm run test:db -w server`; xác nhận fail khi database layer chưa có.
- [ ] Khởi tạo NestJS/Prisma, PostgreSQL Docker và test database tách biệt; local version phải khớp Supabase major version.
- [ ] Bật extension cần thiết bằng migration SQL: `pgcrypto`, `citext`, `btree_gist`; bật PostGIS chỉ khi chọn geo point.
- [ ] Chạy migrate/reset/test và commit `chore(db): bootstrap shared postgres and prisma`.

### Task 2: Identity, multi-role, OAuth và session

**Files:**
- Modify: `server/prisma/schema.prisma`
- Create: `server/prisma/migrations/*_identity/migration.sql`
- Create: `server/src/auth/repositories/identity.repository.ts`
- Test: `server/test/database/identity.spec.ts`

**Interfaces:**
- Produces: `findUserByIdentifier`, `linkOAuthAccount`, `createRefreshSession`, `revokeSessionFamily`, `listUserRoles`.
- Consumes: normalized email/phone, Argon2id hash và Google identity đã được NestJS xác minh.

- [ ] Viết test email case-insensitive, Google link không trùng, Google-only user không có password, multi-role và token hash/revocation.
- [ ] Tạo bảng identity và migration constraint/index.
- [ ] Implement repository transaction cho create/link account; không auto-link provider nếu email chưa verified.
- [ ] Chạy tests và commit `feat(db): add shared identity and oauth schema`.

### Task 3: Student profile, merchant, nhiều chi nhánh và nhân viên

**Files:**
- Modify: `server/prisma/schema.prisma`
- Create: `server/prisma/migrations/*_profiles_merchants/migration.sql`
- Create: `server/src/merchants/repositories/merchant.repository.ts`
- Test: `server/test/database/merchant-tenancy.spec.ts`

**Interfaces:**
- Produces: `getMerchantAccess(userId, merchantId, storeId)`, membership và branch scope authoritative.

- [ ] Test một user vừa là Student vừa là Owner, nhân viên nhiều merchant, branch assignment, invitation expiry và cross-tenant denial.
- [ ] Tạo student verification history, merchant, membership, store, business hours, invitation và verification tables.
- [ ] Bắt buộc merchant luôn còn ít nhất một OWNER; chuyển owner phải là transaction.
- [ ] Chạy tests và commit `feat(db): model students merchants branches and staff`.

### Task 4: Subscription plan, payment proof và entitlement

**Files:**
- Modify: `server/prisma/schema.prisma`
- Create: `server/prisma/migrations/*_subscriptions/migration.sql`
- Create: `server/src/subscriptions/repositories/subscription.repository.ts`
- Test: `server/test/database/subscription.spec.ts`

**Interfaces:**
- Produces: `getMerchantEntitlements(merchantId, at)`, `activateSubscription(paymentId, reviewerId)`.

- [ ] Test plan inactive, payment duplicate, active overlap, giới hạn branch/staff, expiration boundary và offer đang có đơn khi gói hết hạn.
- [ ] Tạo plan/subscription/payment schema; dùng raw SQL exclusion constraint cho active time range.
- [ ] Activation phải khóa merchant/payment row, xác nhận payment pending và tạo khoảng 30 ngày theo plan seed.
- [ ] Chạy tests và commit `feat(db): add subscription and entitlement model`.

### Task 5: Store location, catalog, offer và file metadata

**Files:**
- Modify: `server/prisma/schema.prisma`
- Create: `server/prisma/migrations/*_catalog_files/migration.sql`
- Create: `server/src/offers/repositories/offer.repository.ts`
- Create: `server/src/files/repositories/file.repository.ts`
- Test: `server/test/database/catalog.spec.ts`

**Interfaces:**
- Produces: `searchNearbyOffers(query)`, `publishOffer(offerId, actor)`, `createSignedFileReference`.

- [ ] Test geo radius, price/time constraints, publish entitlement, image ordering và private/public file visibility.
- [ ] Tạo offer/images/allergens/favorites/files; lưu storage object key thay vì public URL cho file private.
- [ ] Nearby query phải paginate ổn định theo distance rồi ID; test điểm biên bán kính.
- [ ] Chạy tests và commit `feat(db): add geospatial offer catalog and files`.

### Task 6: Cart, order snapshot và transaction chống oversell

**Files:**
- Modify: `server/prisma/schema.prisma`
- Create: `server/prisma/migrations/*_orders/migration.sql`
- Create: `server/src/orders/repositories/order.repository.ts`
- Create: `server/src/orders/order-state-machine.ts`
- Test: `server/test/database/order-concurrency.spec.ts`

**Interfaces:**
- Produces: `placeOrder(command)`, `cancelOrder`, `markReady`, `confirmPickedUp`, `markNoShow`.
- `placeOrder` nhận `{ studentId, storeId, items, idempotencyKey }` và trả order snapshot authoritative.

- [ ] Viết test hai transaction tranh suất cuối, idempotency retry, cart khác store, giá thay đổi, deadline đúng biên 2 giờ và invalid state transition.
- [ ] Tạo cart/order/item/history tables với snapshot và indexes.
- [ ] Trong transaction: khóa/atomic decrement offer, kiểm tra student/store/offer/subscription, tính total server-side, tạo order/items/history/outbox và clear cart.
- [ ] Cancellation hoàn tồn đúng một lần; state machine cấm đảo ngược trạng thái terminal.
- [ ] Chạy concurrency suite nhiều lần và commit `feat(db): add transactional ordering and inventory`.

### Task 7: Review, report, notification và outbox

**Files:**
- Modify: `server/prisma/schema.prisma`
- Create: `server/prisma/migrations/*_engagement_outbox/migration.sql`
- Create: `server/src/notifications/repositories/outbox.repository.ts`
- Test: `server/test/database/engagement-outbox.spec.ts`

**Interfaces:**
- Produces: `createReview`, `createReport`, `claimOutboxBatch`, `markOutboxProcessed`, `upsertDeviceToken`.

- [ ] Test review chỉ sau PICKED_UP và một lần/order; report target hợp lệ; device token chuyển owner; outbox retry/claim không gửi trùng.
- [ ] Tạo review/report/notification/device/audit/outbox tables.
- [ ] Outbox claim dùng row lock/skip locked hoặc atomic update; handler phải idempotent.
- [ ] Chạy tests và commit `feat(db): add engagement notifications and audit outbox`.

### Task 8: Audit, retention và privacy jobs

**Files:**
- Create: `server/src/jobs/data-retention.job.ts`
- Create: `server/src/jobs/status-normalization.job.ts`
- Create: `server/src/audit/audit.service.ts`
- Test: `server/test/database/retention.spec.ts`

**Interfaces:**
- Produces: `purgeExpiredPrivateFiles(now)`, `normalizeTemporalStatuses(now)`, `writeAuditEntry`.

- [ ] Test thẻ sinh viên bị xóa object sau 30 ngày kể từ quyết định nhưng verification result còn; token hết hạn bị purge; order/audit không bị xóa.
- [ ] Job status chuyển offer/subscription/no-show theo timestamp nhưng mọi query nghiệp vụ vẫn đánh giá timestamp trực tiếp khi job chưa chạy.
- [ ] Audit metadata whitelist field an toàn; không lưu password, token, full document URL hoặc file content.
- [ ] Chạy tests và commit `feat(db): add privacy retention and temporal jobs`.

### Task 9: Seed dữ liệu và fixtures dùng chung

**Files:**
- Create: `server/prisma/seed.ts`
- Create: `server/test/fixtures/*`
- Create: `server/prisma/seed-data/*`
- Test: `server/test/database/seed.spec.ts`

**Interfaces:**
- Produces: account demo có credential được đọc từ environment và dataset deterministic.

- [ ] Seed một admin, một student approved/pending, một merchant owner, ba staff role, hai chi nhánh, plan 30 ngày, subscription active, offer/order ở mọi trạng thái.
- [ ] Seed phải idempotent theo stable key và không chứa secret production trong Git.
- [ ] Test chạy seed hai lần không nhân đôi dữ liệu và tất cả foreign key hợp lệ.
- [ ] Commit `chore(db): add deterministic demo seed data`.

### Task 10: Hiệu năng, quota và database observability

**Files:**
- Create: `server/test/database/query-performance.spec.ts`
- Create: `server/src/database/health.service.ts`
- Create: `docs/database/indexes.md`

**Interfaces:**
- Produces: `/health/database`, slow-query checklist và quota metrics query.

- [ ] Dùng `EXPLAIN ANALYZE` cho nearby offers, store order board, unread notifications, admin queues và outbox claim trên fixture lớn.
- [ ] Thêm/chỉnh index khi query quan trọng scan không hợp lý; tránh index thừa trên bảng write-heavy.
- [ ] Health check chỉ trả trạng thái/latency, không lộ connection string hoặc version chi tiết ra public.
- [ ] Ghi query kiểm tra database size, storage metadata, orphan files và row growth.
- [ ] Commit `perf(db): validate indexes and database health`.

### Task 11: Migration CI, backup và Supabase Free deployment

**Files:**
- Create: `.github/workflows/database-ci.yml`
- Create: `docs/runbooks/database-migration.md`
- Create: `docs/runbooks/database-backup-restore.md`
- Create: `server/scripts/check-migration.ts`
- Test: clean-database migration và restore rehearsal.

**Interfaces:**
- Consumes: Supabase pooled `DATABASE_URL`, direct `DIRECT_URL`, private/public Storage buckets.
- Produces: repeatable migration, manual `pg_dump` backup và restore procedure.

- [ ] CI tạo PostgreSQL sạch, chạy toàn bộ migrations, seed và database tests; fail nếu schema drift.
- [ ] Tạo Supabase project Free, public bucket `offer-images`, private bucket `verification-documents` và `payment-proofs`; service key chỉ ở NestJS.
- [ ] Chạy production migration bằng direct connection, sau đó dùng pooled connection cho runtime.
- [ ] Trước mỗi demo milestone chạy `pg_dump --format=custom`; kiểm tra restore vào local database và checksum số row chính.
- [ ] Ghi rõ giới hạn 500 MB DB/1 GB storage/5 GB egress, project có thể pause khi ít hoạt động và không có PITR miễn phí.
- [ ] Commit `docs(db): add migration backup and free-tier runbooks`.

## Thứ tự migration bắt buộc

1. Extensions và base conventions.
2. Identity, roles, OAuth, sessions.
3. Student profile/verifications.
4. Merchant, membership, branch và invitation.
5. Files và store verification.
6. Subscription plan/payment/entitlement.
7. Offer, images, allergens và favorites.
8. Cart, order, items và status history.
9. Review, report, notification, audit và outbox.
10. Index, exclusion constraint, retention metadata và seed.

Không squash hoặc sửa migration đã chạy trên shared demo database; tạo migration mới để thay đổi. Destructive migration phải có bước backfill/dual-read hoặc export dữ liệu trước khi drop/rename.

## Tác động cần cập nhật trong mobile plan hiện tại

- DTO `/me` đổi từ một `role` thành `roles[]`, `activeRole` và danh sách merchant membership; app thêm role switcher khi user có nhiều vai trò.
- Store portal trên mobile thêm branch switcher và luôn gửi `storeId`; nhân viên chỉ thấy chi nhánh trong `membership_stores`.
- Giả định “một tài khoản cửa hàng quản lý một cửa hàng” trong mobile plan được thay thế bằng merchant nhiều chi nhánh.
- Mobile Google Sign-In trao Google ID token cho `POST /auth/google`; không dùng NextAuth trên React Native.
- Order/offer/subscription types của mobile phải sinh lại từ cùng OpenAPI contracts sau mỗi thay đổi schema/API.
- Các thay đổi trên là cập nhật contract mobile; không tạo bảng hoặc database riêng cho app.

## Acceptance Criteria

- Cùng một user đăng nhập mobile, website Credentials và website Google mà không tạo tài khoản trùng.
- User có thể đồng thời là Student và Merchant; nhân viên chỉ thấy merchant/branch được gán.
- Một merchant có nhiều chi nhánh và nhiều nhân viên với quyền khác nhau.
- Subscription kiểm soát publish offer và giới hạn branch/staff nhưng không phá vỡ đơn hiện hữu khi hết hạn.
- Checkout nhiều item cùng một chi nhánh không oversell, retry idempotent và lưu đúng snapshot giá.
- Student card/payment proof không có URL public; signed URL hết hạn và retention job xóa đúng hạn.
- Migration chạy được từ database trống; seed chạy lặp; backup restore được xác minh.
- Query chính có index và nằm trong ngưỡng hợp lý trên demo fixture.
- Database plan dùng được cho cả React Native và Next.js mà không có bảng dữ liệu trùng theo nền tảng.
