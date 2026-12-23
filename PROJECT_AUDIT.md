# Comprehensive Project Audit — FoodRescue Campus

- **Ngày kiểm toán:** 2026-12-23
- **Nhánh / Commit kiểm toán:** `feat/cart-orders` @ `d88a948` (`Merge pull request #25 from Hng2725/fix/UI-UX`)
- **Phạm vi:** Toàn bộ monorepo gồm ứng dụng di động `FRC_App/` (React Native 0.87 + TypeScript) và backend `BackEndFRC/` (NestJS 11 + Prisma 7 + PostgreSQL 17), đối chiếu với `AGENTS.md`, `FRC_App/docs/plans/*.md` và đề bài gốc `reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf`.
- **Chế độ kiểm toán:** Chỉ đọc mã nguồn, cấu hình và chạy kiểm thử tự động không phá hủy; **không sửa đổi source code, database hay cấu hình**.

---

## 1. Executive Summary

### Nhận định tổng quan
**FoodRescue Campus** đã triển khai đầy đủ khung nghiệp vụ 4 vai trò (**Guest, BUYER, MERCHANT, ADMIN**) trên cả 10 feature của React Native (`auth`, `account`, `discovery`, `cart`, `orders`, `engagement`, `notifications`, `merchant`, `subscriptions`, `admin`) và 16 module NestJS với nền tảng kỹ thuật đáng ghi nhận ở các điểm khó: JWT HS256 + refresh token rotation có phát hiện tái sử dụng theo `familyId`, transaction trừ tồn kho nguyên tử chống bán âm suất, checkout idempotent với `Idempotency-Key` + `requestFingerprint`, transactional outbox `FOR UPDATE SKIP LOCKED`, và lưu refresh token trong Keychain/Keystore.

Tuy nhiên, kiểm toán toàn diện phát hiện **nhiều lỗi nghiệp vụ nghiêm trọng, lỗ hổng bảo mật, lỗi tương thích sau merge và thiếu hụt hạ tầng triển khai** khiến dự án **CHƯA SẴN SÀNG CHO PRODUCTION (NO-GO)** ở trạng thái hiện tại.

### Thống kê vấn đề theo mức độ

| Mức độ | Số lượng | Nhóm vấn đề nổi bật |
| --- | ---: | --- |
| **Critical** | **8** | Quotas gói dịch vụ bị lỗi/vô hiệu (`dailyOffers` chặn đăng suất thứ N, `staffLimit` không kiểm tra & crash DB 500 khi tạo gói); lời mời nhân viên hết hạn khóa vĩnh viễn email; chi nhánh bị đình chỉ có thể tự gửi duyệt lại; Android release ký bằng `debug.keystore`; không có `Dockerfile`/CI/CD; `seed.ts` không chặn production và tạo tài khoản `ADMIN` mật khẩu `Demo@123`. |
| **High** | **18** | Bypass cách ly bucket public khi upload file; ghi đè file & Stored XSS ở `LocalStorageGateway`; không có rate limit toàn cục; email squatting khóa vĩnh viễn tài khoản do thiếu resend verification; WebSocket mở `cors: { origin: true, credentials: true }`; thiếu `ParseUUIDPipe` trên 18+ route gây 500; cursor không tồn tại gây 500; file IDOR trên `logoFileId`/`coverFileId`; lộ `tokenHash` lời mời; 6 lỗi TOCTOU; `RetentionJobsService` xóa DB nhưng không xóa file vật lý; `reports` `ON DELETE SET NULL` xung đột CHECK constraint; `FlatList` lồng trong `ScrollView` ở Admin; N+1 gọi `/files/:id/download` theo từng dòng; ô giá rỗng gửi `0 VND`; `BackEndFRC` build/typecheck fail do Prisma Client stale & unit test `admin-repository.spec.ts` fail sau PR #25. |
| **Medium** | **16** | Localhost CORS/`APP_PUBLIC_URL` mặc định ở prod; `AccessPolicyService` bỏ qua `deletedAt`; `Offer.status` không chuyển `SOLD_OUT` & `reservedQuantity` không giảm khi `COMPLETED`; lộ `idempotencyKey`/`requestFingerprint` sang merchant; `PATCH /stores/:storeId` bắt gửi đủ field; thiếu xác nhận trước chuyển `OWNER`/xóa nhân viên; singleton `queryClient` & thiếu invalidation; thiếu `RefreshControl` ở Merchant/Admin; lọc client-side trên danh sách phân trang; thiếu bottom safe-area & `KeyboardAvoidingView` iOS; thiếu backup/PITR và timeout health check. |
| **Low** | **8** | Dead code (`MerchantAccessGuard`, `OfferInventoryRepository`, `publishToMerchant`), `AuthAccessGuard` trùng lặp, `sanitizeAuditValue` làm hỏng `Date` thành `{}`, `ApiExceptionFilter` bỏ stack trace khi log 500, HTTP 201 cho action mutation, `toSlug` mất chữ `đ`, thiếu `publishAt`/`SCHEDULED`, thiếu tap handler cho `subscription.activated`. |

### Phân loại trạng thái bằng chứng
- **Lỗi đã xác minh trực tiếp (Confirmed):** Toàn bộ 50 vấn đề (8 Critical, 18 High, 16 Medium, 8 Low) đều được xác minh trực tiếp từ mã nguồn, schema/migration và kết quả chạy thực tế `tsc`, `eslint`, `vitest`, `jest`.
- **Rủi ro tiềm ẩn (Risks):** Chưa kiểm thử tải thực tế (load test) trên PostgreSQL/WebSocket; auto-link Google OAuth cho tài khoản `ADMIN`/`MERCHANT` hiện hữu; suy luận chủ tệp private bằng `objectKey.split("/")[1]`; mở rộng nhiều replica (in-memory throttler & Socket.IO không có Redis adapter).
- **Nội dung chưa thể kiểm chứng (Unverified):**
  1. `BackEndFRC` `npm run test:integration` và `npm run test:e2e`: **không chạy được trong phiên audit này** vì Docker daemon trên máy đang tắt (`failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`).
  2. Smoke test trực tiếp trên thiết bị/máy ảo Android & iOS (chưa chạy Metro/Gradle/Xcode runtime; chỉ xác minh bằng chứng ảnh/báo cáo của Hưng tại `FRC_App/docs/verification/hung/README.md`).
  3. Tích hợp dịch vụ thật bên ngoài: Google Sign-In native OAuth, Supabase Storage thật, Resend API thật, Firebase FCM push thật.

---

## 2. Tổng quan kiến trúc hiện tại

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ FRC_App (React Native 0.87 + TypeScript strict)                         │
│ ├── src/app/        AppRoot, AppProviders, RootNavigator, linking.ts    │
│ ├── src/shared/     API client (JWT + single-flight refresh), envelope, │
│ │                   Zustand session + Keychain, TanStack Query,         │
│ │                   ThemeProvider (Context), FormField, UploadField     │
│ └── src/features/   account | admin | auth | cart | discovery |         │
│                     engagement | merchant | notifications | orders |    │
│                     subscriptions                                       │
└─────────────────────────────┬───────────────────────────────────────────┘
                              │ HTTPS/REST /api/v1 + Socket.IO /realtime
                              ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ BackEndFRC (NestJS 11 Modular Monolith + TypeScript strict)             │
│ Global: Helmet, CORS, ValidationPipe, RequestContextInterceptor,        │
│         ResponseEnvelopeInterceptor, ApiExceptionFilter, Swagger /docs  │
│ Modules: auth, access, users, students, merchants, subscriptions,       │
│          offers, carts, orders, engagement, files, notifications,       │
│          realtime, admin, jobs, health, database                        │
└───────────────┬───────────────────────────────┬─────────────────────────┘
                │ Prisma 7 + @prisma/adapter-pg │ External Adapters
                ▼                               ▼
┌──────────────────────────────┐  ┌───────────────────────────────────────┐
│ PostgreSQL 17                │  │ Supabase Storage / LocalStorage (dev) │
│ 28 models, 9 migrations,     │  │ Resend / LocalAuthEmailAdapter (dev)  │
│ CHECK constraints + partial  │  │ Google Auth Library (ID Token)        │
│ unique indexes + Outbox      │  │ Firebase Admin SDK (FCM / Noop)       │
└──────────────────────────────┘  └───────────────────────────────────────┘
```

### Đánh giá kiến trúc
- **Điểm mạnh:** Phân tách modular monolith rõ ràng theo nghiệp vụ ở backend (`Controller -> Service -> Repository`) và theo feature ở mobile (`api/`, `screens/`, `components/`, `__tests__/`). Phân tầng state hợp lý: TanStack Query cho server state, Zustand cho session/checkout attempt, React Context cho theme.
- **Điểm yếu kiến trúc:**
  - `AdminRepository` ôm trực tiếp truy vấn và cập nhật trạng thái của nhiều domain (`StudentVerification`, `StoreVerification`, `Report`, `User`, `Store`, `Offer`, `SubscriptionPlan`, `SystemSetting`) thay vì gọi qua service nghiệp vụ tương ứng, dẫn đến bỏ qua quy tắc trạng thái (`moderateStore`, `moderateOffer`, `createPlan`).
  - Các ràng buộc nghiệp vụ quan trọng (quota gói, giới hạn chi nhánh/nhân viên/offer, chống duyệt trùng) bị tách giữa tầng Service (kiểm tra ngoài transaction) và Repository (ghi không khóa), tạo ra nhiều lỗi TOCTOU.
  - Hợp đồng OpenAPI bị trôi lệch cục bộ: một số endpoint trả thêm field chưa khai báo DTO (`auditLogs`, `OrdersService.safe`) và nhiều feature mobile (`cart`, `orders`, `merchant`, `subscriptions`) tự viết lại interface tay thay vì dùng `src/shared/api/generated.ts`.

---

## 3. Danh sách vấn đề phát hiện

### A. Mức độ CRITICAL (8 vấn đề)

#### CRIT-01: Quota `offerLimitPerDay` chặn đăng suất thứ N (hỏng 100% khi `offerLimitPerDay = 1`)
- **Mức độ:** Critical
- **File & dòng code:**
  - `BackEndFRC/src/subscriptions/repositories/subscription.repository.ts:38-46`
  - `BackEndFRC/src/subscriptions/entitlement.service.ts:40-53`
  - `BackEndFRC/src/offers/offers.service.ts:30-35, 51-72`
- **Mô tả vấn đề:** Tạo offer mới lưu ở trạng thái `DRAFT` với `createdAt = now`. Khi gọi `publish()`, `assertCanPublishOffer` so sánh `usage.dailyOffers >= limits.dailyOffers`, nhưng `usage.dailyOffers` lại đếm **mọi** bản ghi `Offer` có `createdAt` trong ngày (bao gồm chính bản `DRAFT` vừa tạo, offer đã `CANCELLED` và offer đã xóa mềm `deletedAt != null`).
- **Bằng chứng:** `subscription.repository.ts:38-46` dùng `where: { store: { merchantId }, createdAt: { gte: dayStart, lt: dayEnd } }` không lọc `status` hay `deletedAt`.
- **Nguyên nhân gốc rễ:** Đếm theo `createdAt` của mọi offer thay vì đếm offer đã đăng (`publishAt` trong ngày, `deletedAt: null`, loại `DRAFT`).
- **Mức độ ảnh hưởng:** Với gói có `offerLimitPerDay = 1`, merchant tạo 1 bản nháp thì `dailyOffers = 1`, bấm đăng bán luôn bị chặn `409 PLAN_LIMIT_REACHED`. Với mọi giới hạn `N`, merchant tối đa chỉ đăng được `N - 1` suất/ngày và bản nháp/suất bị hủy làm mất hạn mức vĩnh viễn trong ngày.
- **Giải pháp đề xuất:** Đếm `dailyOffers` dựa trên `publishAt: { gte: dayStart, lt: dayEnd }`, `deletedAt: null`, `status: { not: "DRAFT" }` (loại trừ chính `offerId` đang publish nếu cần), và kiểm tra kèm lock theo `merchantId` trong cùng transaction với thao tác publish.

#### CRIT-02: Tạo gói đăng ký từ màn Admin luôn sập `500` do xung đột `staffLimit` giữa UI, DTO, Repository và DB CHECK constraint
- **Mức độ:** Critical
- **File & dòng code:**
  - `FRC_App/src/features/subscriptions/screens/SubscriptionPaymentsScreen.tsx:48-54, 107-115, 169-203`
  - `BackEndFRC/src/admin/dto/update-system-setting.dto.ts:16`
  - `BackEndFRC/src/admin/repositories/admin.repository.ts:183`
  - `BackEndFRC/prisma/migrations/202610190001_initial/migration.sql:1021-1023`
- **Mô tả vấn đề:** Ràng buộc PostgreSQL `subscription_plans_limits_check` yêu cầu `"staffLimit" > 0`, nhưng `UpsertPlanDto` cho phép bỏ trống hoặc gửi `0` (`@IsOptional() @Min(0)`), `AdminRepository.createPlan` gán mặc định `staffLimit: input.staffLimit ?? 0`, và màn Admin `SubscriptionPaymentsScreen` hoàn toàn không có ô nhập `staffLimit`.
- **Bằng chứng:** `migration.sql:1023`: `CHECK ("durationDays" > 0 AND "branchLimit" > 0 AND "staffLimit" > 0 AND "offerLimitPerDay" > 0)`; `admin.repository.ts:183`: `data: { ...input, staffLimit: input.staffLimit ?? 0 }`.
- **Nguyên nhân gốc rễ:** Lệch đồng bộ giữa thiết kế DB, DTO backend và form mobile.
- **Mức độ ảnh hưởng:** Mọi lần Admin bấm "Tạo gói" trên app di động đều đi qua validation rồi vỡ ở PostgreSQL với lỗi `23514` (`500 INTERNAL_ERROR`).
- **Giải pháp đề xuất:** Sửa `UpsertPlanDto.staffLimit` thành bắt buộc `@IsInt() @Min(1)` (bỏ fallback `?? 0`), thêm trường nhập `staffLimit` trên `SubscriptionPaymentsScreen` và hiển thị hạn mức nhân viên trên `SubscriptionScreen`.

#### CRIT-03: Hạn mức nhân viên (`staffLimit`) của gói đăng ký hoàn toàn không được thực thi
- **Mức độ:** Critical
- **File & dòng code:**
  - `BackEndFRC/src/subscriptions/entitlement.service.ts:31-37`
  - `BackEndFRC/src/merchants/staff.service.ts:26-58`
  - `BackEndFRC/src/merchants/repositories/merchant.repository.ts:187-220`
- **Mô tả vấn đề:** `EntitlementService.assertCanAddStaff` chỉ kiểm tra `!entitlement.active` mà không hề so sánh `entitlement.usage.staff >= entitlement.limits.staff`. Lời mời đang chờ (`PENDING`) cũng không được tính vào quota và `acceptInvitation` không kiểm tra lại `staffLimit`.
- **Bằng chứng:** `entitlement.service.ts:31-37` bỏ qua helper `this.assertBelow(merchantId, "staff", at)` dù `assertBelow` (dòng 44-53) đã định nghĩa sẵn khóa `"staff"`.
- **Nguyên nhân gốc rễ:** Thiếu kiểm tra hạn mức trong `assertCanAddStaff` và thiếu kiểm tra khi chấp nhận lời mời.
- **Mức độ ảnh hưởng:** Merchant có gói giới hạn thấp có thể mời và thêm vô hạn nhân viên/quản lý, phá vỡ mô hình giới hạn gói dịch vụ.
- **Giải pháp đề xuất:** Gọi `this.assertBelow(merchantId, "staff", at)` (tính cả active memberships + pending unexpired invitations) và kiểm tra lại trong transaction có khóa theo `merchantId` ở cả `invite` và `acceptInvitation`.

#### CRIT-04: Lời mời nhân viên hết hạn khóa vĩnh viễn email khỏi tổ chức
- **Mức độ:** Critical
- **File & dòng code:**
  - `BackEndFRC/src/merchants/repositories/merchant.repository.ts:179-203`
  - `BackEndFRC/src/jobs/temporal-jobs.service.ts:8-17`
  - `BackEndFRC/src/merchants/staff.controller.ts:25-134`
- **Mô tả vấn đề:** Khi chấp nhận lời mời đã hết hạn, `acceptInvitation` cập nhật `status: "EXPIRED"` rồi `throw new AppError("INVITATION_EXPIRED", 400, ...)` ngay trong `$transaction`, khiến PostgreSQL rollback bản cập nhật về `PENDING`. Không có job hết hạn `staff_invitations`, không có endpoint thu hồi lời mời, và `createInvitation` chặn mọi bản ghi `status: "PENDING"` bất kể `expiresAt`.
- **Bằng chứng:** `merchant.repository.ts:195-202` ném lỗi bên trong `this.prisma.$transaction(...)`; `temporal-jobs.service.ts:8-17` chỉ xử lý `offer`, `merchantSubscription`, `order`.
- **Nguyên nhân gốc rễ:** Ghi trạng thái hết hạn trong cùng transaction rồi throw exception dẫn đến rollback, đồng thời thiếu cơ chế thu hồi/làm sạch lời mời hết hạn.
- **Mức độ ảnh hưởng:** Bất kỳ email nào để lời mời quá 7 ngày sẽ bị kẹt vĩnh viễn với `409 INVITATION_ALREADY_PENDING` và không thể được mời lại vào merchant đó.
- **Giải pháp đề xuất:** Đánh dấu hết hạn ngoài transaction (hoặc cập nhật trước khi kiểm tra), bổ sung `staffInvitation.updateMany` hết hạn vào `TemporalJobsService`, cho `createInvitation` tự chuyển các lời mời `PENDING` quá hạn sang `EXPIRED`, và bổ sung endpoint thu hồi lời mời `DELETE/POST .../invitations/:id/revoke`.

#### CRIT-05: Chi nhánh bị đình chỉ (`SUSPENDED`) hoặc đang hoạt động (`ACTIVE`) có thể tự ghi đè trạng thái qua `POST /stores/:storeId/verifications`
- **Mức độ:** Critical
- **File & dòng code:**
  - `BackEndFRC/src/merchants/repositories/merchant.repository.ts:160-177`
  - `BackEndFRC/src/merchants/merchants.service.ts:71-79`
  - `FRC_App/src/features/merchant/screens/MerchantDashboardScreen.tsx:351-353`
- **Mô tả vấn đề:** `submitStoreVerification` không kiểm tra trạng thái hiện tại của cửa hàng (`DRAFT` / `PENDING_APPROVAL` / `ACTIVE` / `SUSPENDED` / `CLOSED`), không kiểm tra `deletedAt`, và không chặn tạo nhiều hồ sơ `PENDING` trùng nhau. Tương tự `submitMerchantVerification` không kiểm tra merchant đã `APPROVED` hay đã xóa mềm.
- **Bằng chứng:** `merchant.repository.ts:166-177` trực tiếp tạo `storeVerification` và cập nhật `store.status = "PENDING_APPROVAL"`. Trên app, nếu admin mở khóa cửa hàng từng bị từ chối về `ACTIVE`, điều kiện `latestVerification?.status === 'REJECTED'` vẫn đúng nên hiện nút gửi duyệt lại trên cửa hàng đang bán.
- **Nguyên nhân gốc rễ:** Thiếu state-machine precondition ở backend và thiếu partial unique index cho 1 `store_verifications` `PENDING` mỗi chi nhánh.
- **Mức độ ảnh hưởng:** Merchant có chi nhánh bị Admin đình chỉ (`SUSPENDED`) có thể tự chuyển về `PENDING_APPROVAL` để luồn vào hàng đợi duyệt lại thành `ACTIVE` hoặc spam hàng đợi duyệt; chi nhánh đang bán có thể vô tình bị tắt.
- **Giải pháp đề xuất:** Chỉ cho phép `submitStoreVerification` khi `store.deletedAt === null && store.status === "DRAFT"` và chưa có `StoreVerification` `PENDING` (cập nhật có điều kiện `updateMany` + thêm partial unique index trên `store_verifications(storeId) WHERE status = 'PENDING'`). Sửa `MerchantDashboardScreen.tsx:351` thành `canManageStores && store.status === 'DRAFT'`.

#### CRIT-06: Bản Android `release` đang ký bằng `debug.keystore` đã commit công khai trong Git
- **Mức độ:** Critical
- **File & dòng code:**
  - `FRC_App/android/app/build.gradle:91-110`
  - `FRC_App/android/app/debug.keystore`
- **Mô tả vấn đề:** Cấu hình `buildTypes.release` dùng `signingConfig signingConfigs.debug`, trong khi `debug.keystore` được theo dõi trực tiếp trong repo Git.
- **Bằng chứng:** `build.gradle:107`: `signingConfig signingConfigs.debug`.
- **Nguyên nhân gốc rễ:** Giữ nguyên cấu hình mặc định từ template React Native CLI.
- **Mức độ ảnh hưởng:** Google Play từ chối APK/AAB; bất kỳ ai có repo đều có thể ký giả mạo bản cập nhật ứng dụng.
- **Giải pháp đề xuất:** Cấu hình `signingConfigs.release` đọc keystore path và mật khẩu từ biến môi trường / `gradle.properties` ngoài Git, bật `enableProguardInReleaseBuilds = true`, và chặn build release nếu thiếu keystore thật.

#### CRIT-07: Thiếu hoàn toàn `Dockerfile` cho backend và thiếu pipeline CI/CD
- **Mức độ:** Critical
- **File & dòng code:**
  - Toàn bộ repository: không tồn tại `Dockerfile`, `.dockerignore`, `.github/workflows/*`.
  - `BackEndFRC/docker-compose.yml:1-20`
- **Mô tả vấn đề:** Chỉ có `docker-compose.yml` chạy `postgres:17-alpine` cục bộ với mật khẩu cứng `foodrescue`/`foodrescue`, bind ra `0.0.0.0:5432` (toàn bộ mạng LAN) và không có dịch vụ backend, không có giới hạn tài nguyên hay chính sách restart. Không có CI chạy kiểm thử tự động trên PR/merge — bằng chứng trực tiếp là PR #25 vừa merge vào nhánh đã làm vỡ `test/unit/admin/admin-repository.spec.ts` mà không bị chặn.
- **Nguyên nhân gốc rễ:** Chưa thiết lập đóng gói production và kiểm soát chất lượng tự động (CI).
- **Mức độ ảnh hưởng:** Không thể build/deploy chuẩn hóa, rủi ro cao lọt lỗi compile/test vào `main` và lộ cổng PostgreSQL dev ra mạng nội bộ.
- **Giải pháp đề xuất:** Tạo multi-stage `BackEndFRC/Dockerfile` (non-root user, `prisma generate`, `npm run build`, `HEALTHCHECK`), đổi `docker-compose.yml` sang `127.0.0.1:5432:5432`, và thêm GitHub Actions CI chạy `prisma:validate`, `prisma:generate`, `typecheck`, `lint`, `build`, `test:all` (với service container Postgres 17) và Jest `FRC_App`.

#### CRIT-08: `prisma/seed.ts` không có chốt chặn môi trường `production` và tạo tài khoản `ADMIN` mật khẩu `Demo@123`
- **Mức độ:** Critical
- **File & dòng code:**
  - `BackEndFRC/prisma/seed.ts:6-9, 39-105`
- **Mô tả vấn đề:** Script seed không kiểm tra `process.env.NODE_ENV === "production"`, mặc định fallback về chuỗi kết nối local và thực hiện `upsert` tài khoản `admin@foodrescue.local` (quyền `ADMIN`, `ACTIVE`) cùng các tài khoản demo với mật khẩu công khai `Demo@123`.
- **Bằng chứng:** `seed.ts:35` hash cứng `"Demo@123"`; dòng `50-54, 88-110` upsert user `ADMIN` không có kiểm tra môi trường.
- **Nguyên nhân gốc rễ:** Thiếu environment guard trong script dữ liệu mẫu.
- **Mức độ ảnh hưởng:** Chạy nhầm `npm run db:seed` trên môi trường production sẽ lập tức tạo hoặc đặt lại mật khẩu tài khoản quản trị cấp cao thành `Demo@123`.
- **Giải pháp đề xuất:** Từ chối chạy ngay đầu `seed.ts` nếu `NODE_ENV === "production"` hoặc thiếu cờ tường minh `ALLOW_DEMO_SEED=true`.

---

### B. Mức độ HIGH (18 vấn đề)

#### HIGH-01: `BackEndFRC` thất bại khi `typecheck`/`build` sau pull code và thất bại 1 unit test sau PR #25
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/package.json:10-32`
  - `BackEndFRC/src/admin/repositories/admin.repository.ts:99-125`
  - `BackEndFRC/src/admin/dto/admin-responses.dto.ts:46-57`
  - `BackEndFRC/test/unit/admin/admin-repository.spec.ts:20-33`
- **Mô tả vấn đề:**
  1. `npm run typecheck` và `npm run build` đều thất bại với 6–8 lỗi TS2353/TS2339 vì `schema.prisma` đã thêm `buyerCancellationCutoffMinutes` & `buyerCancellationDeadlineAt` nhưng `package.json` không gắn `prisma:generate` vào `postinstall`/`prebuild`/`pretypecheck`.
  2. `npm run test:unit` thất bại tại `test/unit/admin/admin-repository.spec.ts:26` (67 passed / **1 failed**) do `AdminRepository.auditLogs` trả thêm 4 trường `actorName`, `actorEmail`, `merchantName`, `storeName` nhưng không cập nhật unit test và `AdminAuditLogDto` / `openapi.json`.
- **Bằng chứng:** Kết quả chạy trực tiếp `npm run typecheck`, `npm run build`, `npm run test:unit` ngày 2026-12-23.
- **Nguyên nhân gốc rễ:** Thiếu tự động hóa `prisma generate` và không chạy unit test + `openapi:export` trước khi merge PR #25.
- **Mức độ ảnh hưởng:** Gãy quy trình build cho developer mới/CI và làm lệch hợp đồng OpenAPI của audit logs.
- **Giải pháp đề xuất:** Thêm `postinstall`/`pretypecheck`/`prebuild` cho Prisma hoặc CI step rõ ràng; cập nhật `AdminAuditLogDto`, `openapi.json`, `generated.ts` và `admin-repository.spec.ts`.

#### HIGH-02: Bypass vùng cách ly (quarantine) khi upload vào bucket `public-assets` bằng checksum không có tiền tố `sha256:`
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/files/dto/create-upload-intent.dto.ts:27-31`
  - `BackEndFRC/src/files/files.service.ts:69, 99-107, 183-185`
- **Mô tả vấn đề:** `CreateUploadIntentDto.checksum` chỉ kiểm độ dài 8–128 ký tự. Nếu client gửi checksum không bắt đầu bằng `"sha256:"` (ví dụ `"00000000"`), `uploadBucketFor()` bỏ qua cách ly ở `private-documents` và cấp thẳng signed upload URL (hạn 2 giờ) vào `public-assets`.
- **Bằng chứng:** `files.service.ts:183-185`: `return this.storage.publish && checksum.startsWith("sha256:") ? this.privateBucket : this.bucketFor(visibility);`.
- **Nguyên nhân gốc rễ:** Cơ chế kiểm duyệt quarantine chỉ kích hoạt điều kiện dựa trên tiền tố do client tự chọn.
- **Mức độ ảnh hưởng:** Người dùng bất kỳ có thể đẩy nội dung chưa qua kiểm tra magic-bytes/size (HTML/SVG/polyglot) thẳng lên bucket công khai mà không cần gọi `completeUpload`.
- **Giải pháp đề xuất:** Bắt buộc `checksum` đúng định dạng `^sha256:[a-f0-9]{64}$` trên DTO và luôn upload vào `private-documents` trước khi kiểm tra magic-bytes và `publish` sang `public-assets`.

#### HIGH-03: Ghi đè tệp sau khi hoàn tất và Stored XSS trong `LocalStorageGateway`
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/files/storage/local-storage.gateway.ts:42, 76-92`
  - `BackEndFRC/src/files/files.controller.ts:104-143`
- **Mô tả vấn đề:** Signed upload URL có hiệu lực 2 giờ và `writeObject()` ghi đè vô điều kiện (`writeFile`, không chặn overwrite). `putLocalObject` lưu nguyên `Content-Type` do client gửi mà không đối chiếu whitelist MIME, và `getLocalObject` trả nguyên `Content-Type` đó.
- **Bằng chứng:** `files.controller.ts:116-118` và `139-141`; `local-storage.gateway.ts:84-91`.
- **Nguyên nhân gốc rễ:** Thiếu cờ chống ghi đè (`flag: "wx"`), không vô hiệu hóa upload token sau khi hoàn tất, và thiếu `Content-Disposition: attachment` / `X-Content-Type-Options: nosniff` + ép MIME an toàn.
- **Mức độ ảnh hưởng:** Trong môi trường dùng local storage, attacker có thể nộp ảnh/PDF hợp lệ (`completeUpload`) rồi dùng lại URL upload để tráo bằng tệp giả mạo hoặc `text/html` gây Stored XSS cùng origin khi Admin mở xem minh chứng.
- **Giải pháp đề xuất:** Dùng cờ `wx` từ chối ghi đè đối tượng đã tồn tại, chỉ cho phép MIME đã ký trong token upload, luôn set `X-Content-Type-Options: nosniff` và `Content-Disposition: attachment` cho tải tài liệu.

#### HIGH-04: Không có Rate Limiting toàn cục (chỉ áp dụng ở Auth controllers)
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/app.module.ts:21-45`
  - `BackEndFRC/src/auth/auth.module.ts:29-37`
  - `BackEndFRC/src/auth/auth.controller.ts:60`, `web-auth.controller.ts:42`
- **Mô tả vấn đề:** `ThrottlerModule` chỉ được đăng ký trong `AuthModule` và gắn cục bộ cho 2 controller auth. Toàn bộ các endpoint tốn tài nguyên (`POST /files/upload-intents`, `POST /files/complete` tải toàn bộ file vào RAM tính SHA-256, `GET /offers` nearby, `POST /orders`, `POST /reports`, `/health/ready`) không có bất kỳ giới hạn tần suất nào.
- **Bằng chứng:** Không có provider `APP_GUARD: ThrottlerGuard` trong `app.module.ts`.
- **Nguyên nhân gốc rễ:** Phạm vi áp dụng `ThrottlerGuard` quá hẹp và lưu bộ đếm trong bộ nhớ tiến trình đơn lẻ.
- **Mức độ ảnh hưởng:** Dễ bị lạm dụng spam tạo file/báo cáo/đơn hàng hoặc tấn công cạn kiệt RAM/DB (DoS).
- **Giải pháp đề xuất:** Đăng ký `ThrottlerModule` tại `AppModule` với `APP_GUARD` mặc định hợp lý, bổ sung hạn mức riêng cho upload/checkout/report và dùng Redis storage khi triển khai nhiều replica.

#### HIGH-05: Lỗ hổng chiếm dụng email (Email Squatting) và khóa chết tài khoản `PENDING` do không có resend verification
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/auth/auth.controller.ts:69-77`
  - `BackEndFRC/src/auth/repositories/auth.repository.ts:119-125`
- **Mô tả vấn đề:** `POST /auth/register` tạo user `PENDING` rồi gửi email ngoài transaction; toàn bộ API không có endpoint gửi lại email xác minh. Nếu email tồn tại ở trạng thái `PENDING`, cả đăng ký lại (`409`), đăng nhập mật khẩu (`403`) và đăng nhập Google (`403 AUTH_ACCOUNT_INACTIVE`) đều bị chặn.
- **Bằng chứng:** `auth.repository.ts:119-125` từ chối đăng nhập Google nếu user chưa `ACTIVE`/chưa xác minh email; không có route resend verification trong `auth.controller.ts`.
- **Nguyên nhân gốc rễ:** Thiếu luồng resend verification và không cho phép Google email đã xác minh tiếp quản/kích hoạt tài khoản `PENDING` chưa xác minh.
- **Mức độ ảnh hưởng:** Kẻ tấn công có thể đăng ký trước email của nạn nhân để khóa vĩnh viễn họ khỏi hệ thống (kể cả bằng Google Sign-In); người dùng thật lỡ hết hạn link 24 giờ hoặc lỗi Resend cũng mất tài khoản vĩnh viễn.
- **Giải pháp đề xuất:** Thêm `POST /auth/email/resend` (có rate-limit chặt + response đồng nhất chống enumeration), cho phép thu dọn tài khoản `PENDING` quá hạn chưa xác minh, và cân nhắc luồng kích hoạt an toàn khi Google xác nhận quyền sở hữu email.

#### HIGH-06: WebSocket Gateway mở `cors: { origin: true, credentials: true }`, vô hiệu hóa chính sách `CORS_ORIGINS`
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/realtime/realtime.gateway.ts:8`
  - So sánh với `BackEndFRC/src/bootstrap.ts:21-44`
- **Mô tả vấn đề:** `@WebSocketGateway` khai báo `cors: { origin: true, credentials: true }`, phản chiếu bất kỳ header `Origin` nào kèm cho phép gửi credentials.
- **Bằng chứng:** `realtime.gateway.ts:8`.
- **Nguyên nhân gốc rễ:** Cấu hình cứng bỏ qua danh sách `CORS_ORIGINS` từ `EnvironmentConfig`.
- **Mức độ ảnh hưởng:** Bất kỳ trang web bên thứ ba nào đều có thể khởi tạo handshake Socket.IO polling/WebSocket có kèm cookie/credentials tới `/realtime`.
- **Giải pháp đề xuất:** Nạp danh sách `CORS_ORIGINS` + `APP_PUBLIC_URL` qua custom `IoAdapter` thống nhất với HTTP CORS trong `bootstrap.ts`.

#### HIGH-07: Thiếu `ParseUUIDPipe` / `@IsUUID()` trên 18+ route & DTO gây sập `500 INTERNAL_ERROR`
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/merchants/merchants.controller.ts:34, 45, 53`
  - `BackEndFRC/src/merchants/stores.controller.ts:38, 47`
  - `BackEndFRC/src/merchants/staff.controller.ts:35, 43, 52-53, 66-67, 81-82, 95`
  - `BackEndFRC/src/merchants/dto/staff-actions.dto.ts:15-17`
  - `BackEndFRC/src/subscriptions/subscriptions.controller.ts:27, 36, 47`
  - `BackEndFRC/src/offers/merchant-offers.controller.ts:19, 25, 31, 36, 41` & `offers.service.ts:23`
  - `BackEndFRC/src/admin/admin.controller.ts:29`
- **Mô tả vấn đề:** Tham số đường dẫn/body/query kiểu UUID không được validate bằng `ParseUUIDPipe` / `@IsUUID()`, đi thẳng xuống cột `@db.Uuid` của Prisma gây lỗi `P2023` và bị `ApiExceptionFilter` chuyển thành `500`.
- **Bằng chứng:** Đối chiếu các controller trên với `OrdersController`/`AdminController.userStatus` (đã dùng `ParseUUIDPipe`).
- **Nguyên nhân gốc rễ:** Áp dụng validation tham số không đồng đều giữa các module.
- **Mức độ ảnh hưởng:** Input sai định dạng gây lỗi 500 thay vì 400/404, vi phạm tiêu chí API của đề bài và tạo nhiễu cảnh báo vận hành.
- **Giải pháp đề xuất:** Gắn `new ParseUUIDPipe({ errorHttpStatusCode: 404 })` cho mọi route param UUID, thêm `@IsUUID()` cho `TransferOwnershipDto.targetMembershipId` và `MerchantOffersPageDto.cursor`.

#### HIGH-08: Cursor UUID không tồn tại gây `500` (`P2025`) tại `GET /stores` và `GET /admin/users`
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/offers/repositories/offer.repository.ts:116-119`
  - `BackEndFRC/src/admin/repositories/admin.repository.ts:47-55`
- **Mô tả vấn đề:** Cả hai truy vấn truyền thẳng `cursor: { id: cursor }, skip: 1` vào `prisma.findMany` mà không kiểm tra bản ghi pivot tồn tại trước.
- **Bằng chứng:** Khác với `listManaged`, `listPublic`, `listForBuyer`, `reportQueue`, hai hàm trên không kiểm tra `pivot === null`.
- **Nguyên nhân gốc rễ:** Prisma ném `P2025` khi cursor không khớp bản ghi nào.
- **Mức độ ảnh hưởng:** Cursor cũ (bản ghi vừa bị xóa) hoặc UUID bất kỳ làm endpoint trả `500 INTERNAL_ERROR`.
- **Giải pháp đề xuất:** Dùng keyset pagination có kiểm tra pivot trước (trả `{ items: [], nextCursor: null }` khi không tìm thấy pivot) nhất quán với các repository còn lại.

#### HIGH-09: IDOR gán tệp của người khác/tệp riêng tư qua `logoFileId` và `coverFileId` (+ lỗi `500` khi trùng unique)
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/merchants/merchants.service.ts:21-43`
  - `BackEndFRC/src/merchants/repositories/merchant.repository.ts:57-125`
- **Mô tả vấn đề:** `createMerchantWithOwner`, `createStore`, `updateStore` lưu trực tiếp `logoFileId` / `coverFileId` mà không kiểm tra tệp tồn tại, thuộc `visibility: "PUBLIC"`, đúng `category` (`MERCHANT_LOGO` / `STORE_COVER`) và thuộc `users/${userId}/...`. Đồng thời không bắt Prisma `P2002`/`P2003` (`taxCode`, `slug`, `(merchantId, code)`, khóa ngoại file).
- **Bằng chứng:** Trái ngược với `OffersService.validateInput` (`offers.service.ts:106-111`) và `SubscriptionsService.submitPayment` (`subscriptions.service.ts:44-50`).
- **Nguyên nhân gốc rễ:** Bỏ sót bước xác thực quyền sở hữu tệp và ánh xạ lỗi DB trong `MerchantsService`/`MerchantRepository`.
- **Mức độ ảnh hưởng:** Cho phép gắn UUID tệp riêng tư của user khác vào merchant/store; nhập trùng `taxCode`/`slug`/`code` trả `500` thay vì `409`.
- **Giải pháp đề xuất:** Kiểm tra `FileRepository.findById` (tồn tại + `PUBLIC` + đúng category + đúng owner prefix) trước khi lưu và map `P2002` -> `409`, `P2003` -> `404`.

#### HIGH-10: `StaffService.invite` lộ `tokenHash` trong response, kẹt lời mời khi gửi mail lỗi và nhân viên bị xóa giữ nguyên quyền chi nhánh cũ khi mời lại
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/merchants/repositories/merchant.repository.ts:185, 210-214, 281-298`
  - `BackEndFRC/src/merchants/staff.service.ts:26-49`
- **Mô tả vấn đề:**
  1. `createInvitation` trả nguyên bản ghi `StaffInvitation` gồm cả `tokenHash` ra API response.
  2. Gửi email chạy sau khi đã lưu DB mà không dọn dẹp nếu lỗi -> kẹt `409 INVITATION_ALREADY_PENDING`.
  3. `removeMember` chỉ đổi `status = "REMOVED"` nhưng không xóa `membership_stores`. Khi mời lại cùng người dùng, `upsert` tái sử dụng `membership.id` nên người đó tự động nhận lại toàn bộ quyền truy cập chi nhánh cũ.
- **Bằng chứng:** `merchant.repository.ts:185` không có `select`; dòng `281-298` không gọi `membershipStore.deleteMany`.
- **Nguyên nhân gốc rễ:** Thiếu projection đầu ra và thiếu xóa liên kết phân quyền phụ khi thu hồi membership.
- **Mức độ ảnh hưởng:** Lộ hash bí mật trong API và leo thang đặc quyền ngoài ý muốn (broken access control) khi tái tuyển dụng nhân viên.
- **Giải pháp đề xuất:** Loại bỏ `tokenHash` khỏi projection trả về, xóa toàn bộ `membershipStore` của membership trong transaction `removeMember`, và xử lý cleanup/resend khi gửi email thất bại.

#### HIGH-11: Quản trị viên có thể tự đình chỉ bản thân / khóa Admin cuối cùng, vượt qua duyệt chi nhánh, và `hideTarget` bị bỏ qua với Store/User dù vẫn ghi audit
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/admin/repositories/admin.repository.ts:132-182`
- **Mô tả vấn đề:**
  1. `moderateUser` không chặn `actorUserId === id` và không kiểm tra admin cuối cùng đang hoạt động.
  2. `moderateStore` (`REACTIVATE`) chuyển thẳng bất kỳ cửa hàng nào (kể cả `DRAFT`, `PENDING_APPROVAL`, hoặc `deletedAt != null`) thành `ACTIVE`, bỏ qua quy trình duyệt.
  3. `moderateOffer` (`REACTIVATE`) hồi sinh offer đã xóa mềm hoặc `ENDED` thành `DRAFT`.
  4. `moderateReport` chỉ xử lý `hideTarget` cho `reviewId` và `offerId`, bỏ qua `storeId`/`reportedUserId`, nhưng vẫn ghi `auditLog.after.hideTarget = true`.
- **Bằng chứng:** `admin.repository.ts:138-153, 181-182`.
- **Nguyên nhân gốc rễ:** Thiếu điều kiện bảo vệ chuyển trạng thái và kiểm tra loại đích trong `AdminRepository`.
- **Mức độ ảnh hưởng:** Nguy cơ tự khóa hệ thống (mất admin duy nhất), lách duyệt chi nhánh, và sai lệch nhật ký kiểm toán.
- **Giải pháp đề xuất:** Cấm tự đình chỉ / đình chỉ admin cuối; chỉ cho reactivate từ `SUSPENDED` và `deletedAt === null`; từ chối hoặc áp dụng rõ hành vi `hideTarget` theo từng loại đích và ghi audit phản ánh đúng tác động thực tế.

#### HIGH-12: Nhiều lỗi Race Condition (TOCTOU) trong hạn mức gói, duyệt hồ sơ, thanh toán, chủ sở hữu cuối và giỏ hàng
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/merchants/merchants.service.ts:31-36` (`branchLimit` check ngoài transaction)
  - `BackEndFRC/src/offers/offers.service.ts:51-72` & `offer.repository.ts:84-86` (`dailyOffers` + `publish` không khóa/không kiểm trạng thái nguyên tử)
  - `BackEndFRC/src/admin/repositories/admin.repository.ts:127-128` (`reviewStudent`/`reviewStore` không dùng `updateMany({ where: { id, status: "PENDING" } })`)
  - `BackEndFRC/src/subscriptions/repositories/subscription.repository.ts:137-160` (`reviewPayment` không lock theo `merchantId`, 2 duyệt song song ghi đè thời hạn gói)
  - `BackEndFRC/src/merchants/repositories/merchant.repository.ts:242-255, 281-298` (đếm last `OWNER` không khóa merchant)
  - `BackEndFRC/src/carts/repositories/cart.repository.ts:44-63` (`removeItem`/`clear` không lấy `pg_advisory_xact_lock` như `setItem`)
- **Mô tả vấn đề:** Kiểm tra điều kiện đọc trước rồi mới ghi ở bước tách biệt mà không có khóa hàng/advisory lock hoặc predicate nguyên tử trong `updateMany`.
- **Bằng chứng:** Kiểm tra từng transaction trong 6 file nêu trên.
- **Nguyên nhân gốc rễ:** Áp dụng khóa đồng thời chưa nhất quán (đã làm tốt ở `checkout`, `transition`, `moderateReport`, `setItem` nhưng thiếu ở 6 vị trí còn lại).
- **Mức độ ảnh hưởng:** Vượt hạn mức chi nhánh/offer, duyệt trùng hồ sơ sinh viên/chi nhánh (2 audit log), mất thời hạn gói đã trả tiền, tổ chức mất sạch `OWNER`, hoặc giỏ hàng bị mất `storeId` khi còn món.
- **Giải pháp đề xuất:** Đưa kiểm tra + ghi vào cùng transaction với `pg_advisory_xact_lock` theo `merchantId`/`userId` và dùng conditional `updateMany` kiểm tra `count === 1`.

#### HIGH-13: Xung đột DB constraint ở `reports` (`ON DELETE SET NULL` vs `CHECK`) và `ON DELETE CASCADE` phá hủy dữ liệu tài chính/vận hành
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/prisma/schema.prisma:374, 441, 460, 481, 638, 655, 674, 725-729`
  - `BackEndFRC/prisma/migrations/202610190001_initial/migration.sql:877-993, 1066-1069`
- **Mô tả vấn đề:**
  1. Cả 5 khóa ngoại đích của bảng `reports` đều là `ON DELETE SET NULL`, nhưng `reports_single_target_check` yêu cầu `num_nonnulls(...) = 1`. Xóa cứng bất kỳ đích nào đều làm hỏng constraint `23514`.
  2. `subscription_payments`, `merchant_subscriptions`, `stores`, `offers`, `order_items`, `order_status_history`, `reviews` đều dùng `ON DELETE CASCADE` từ bảng cha.
- **Bằng chứng:** `migration.sql:980-993` và `1066-1069`.
- **Nguyên nhân gốc rễ:** Thiết kế hành vi xóa vật lý chưa thống nhất với chính sách lưu vết tài chính và ràng buộc single-target.
- **Mức độ ảnh hưởng:** Không thể xóa cứng đích có report; xóa nhầm một `Merchant` sẽ âm thầm xóa sạch lịch sử thanh toán gói (`subscription_payments`) và chi nhánh.
- **Giải pháp đề xuất:** Đổi `ON DELETE` của các bảng tài chính/lịch sử (`subscription_payments`, `merchant_subscriptions`, `order_items`, `order_status_history`, `reviews`) sang `RESTRICT`, và nới `reports_single_target_check` (cho phép `<= 1` khi đã resolved/đích bị xóa, hoặc dùng `RESTRICT` + luôn soft-delete).

#### HIGH-14: `RetentionJobsService` xóa metadata `stored_files` mà không xóa tệp vật lý & Outbox poison-pill lặp vô hạn khi worker crash
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/src/jobs/retention-jobs.service.ts:6-19`
  - `BackEndFRC/src/notifications/repositories/notification.repository.ts:70-86`
  - `BackEndFRC/src/jobs/startup-catchup.service.ts:9-15`
- **Mô tả vấn đề:**
  1. `RetentionJobsService` xóa trực tiếp dòng `stored_files` (`PRIVATE`) quá hạn mà không gọi `StorageGateway` xóa tệp thật trên Supabase/ổ đĩa, và bỏ qua quan hệ `offer_images` (`ON DELETE RESTRICT`) có thể làm vỡ batch.
  2. `NotificationRepository.claimBatch` nhận lại event `PROCESSING` hết lease mà không kiểm tra `attempts < 8` -> event gây crash tiến trình sẽ lặp vô hạn.
  3. `StartupCatchupService` chạy 3 `@Interval` không có `try/catch`, không có khóa chống chạy chồng, và không có graceful shutdown drain.
- **Bằng chứng:** `retention-jobs.service.ts:6-19` không inject `STORAGE_GATEWAY`; `notification.repository.ts:78-79` thiếu điều kiện `attempts < 8`.
- **Nguyên nhân gốc rễ:** Thiếu tích hợp xóa object storage và thiếu giới hạn retry tại bước claim.
- **Mức độ ảnh hưởng:** Tệp nhạy cảm (CCCD/thẻ sinh viên, minh chứng chuyển khoản) tồn đọng vĩnh viễn trên storage; rủi ro crash-loop worker và dừng ngang giao dịch khi deploy.
- **Giải pháp đề xuất:** Bổ sung `deleteObject` vào `StorageGateway` và xóa vật lý trước khi xóa DB (kèm lọc `offerImages: { none: {} }`); thêm `AND "attempts" < 8` trong `claimBatch` + đánh dấu `FAILED` cho event quá lượt; bọc `try/catch`, cờ re-entrancy và `BeforeApplicationShutdown` cho `StartupCatchupService`.

#### HIGH-15: Thiếu cấu hình production critical (Logging Pino chưa bật, Env fail-open, `pg` pool không timeout, Nearby Search không giới hạn bản ghi)
- **Mức độ:** High
- **File & dòng code:**
  - `BackEndFRC/package.json:55-58` vs `src/app.module.ts` & `src/common/filters/api-exception.filter.ts:118`
  - `BackEndFRC/src/config/environment.ts:24-89`
  - `BackEndFRC/src/database/prisma.service.ts:15-25`
  - `BackEndFRC/src/offers/offer-search.service.ts:66`
- **Mô tả vấn đề:**
  1. `nestjs-pino` / `pino-http` đã cài nhưng chưa hề đăng ký; lỗi 500 chỉ log `Unexpected API error [requestId=...]` không có message/stack.
  2. Ở `NODE_ENV=production`, `CORS_ORIGINS` và `APP_PUBLIC_URL` vẫn nhận mặc định `localhost`; `SUPABASE_*` không bị bắt buộc; `JWT_ACCESS_SECRET` chấp nhận chuỗi mẫu trong `.env.example`; `FIREBASE_SERVICE_ACCOUNT_JSON` lỗi JSON làm crash boot không báo lỗi sớm.
  3. `PrismaPg` không đặt `max`, `connectionTimeoutMillis`, `statement_timeout`.
  4. `OfferSearchService.search()` khi có `latitude`/`longitude` gọi `listPublic(now, where)` **không có `LIMIT`**, kéo toàn bộ bảng offer công khai vào RAM Node.js.
- **Bằng chứng:** Xem các dòng nêu trên.
- **Nguyên nhân gốc rễ:** Cấu hình còn ở mức phục vụ dev/demo cục bộ.
- **Mức độ ảnh hưởng:** Mù quan sát khi gặp lỗi 500 trên production, gửi email chứa link `localhost`, dễ treo connection pool và nguy cơ OOM/DoS qua endpoint công khai `GET /offers?latitude=10&longitude=106`.
- **Giải pháp đề xuất:** Wire `LoggerModule` của `nestjs-pino` kèm redact `Authorization`/`Cookie`/`password`/tokens và log đủ stack trace ở `ApiExceptionFilter`; siết chặt schema `parseEnvironment` cho `production`; cấu hình pool & timeout trên `PrismaPg`; giới hạn bounding-box cả kinh độ + `take` tối đa hoặc dùng PostGIS/SQL Haversine trong `OfferSearchService`.

#### HIGH-16: Nested `FlatList` (`scrollEnabled={false}`) trong `ScrollView` ở màn Admin & N+1 request ảnh theo từng dòng trên Catalog/Cart
- **Mức độ:** High
- **File & dòng code:**
  - `FRC_App/src/features/admin/screens/AdminScreen.tsx:131-139`
  - `FRC_App/src/features/merchant/screens/AdminCatalogModerationScreen.tsx:180-206, 303-351`
  - `FRC_App/src/features/discovery/OfferPhoto.tsx:15-25`
  - `FRC_App/src/features/cart/screens/CartScreen.tsx:28-44`
- **Mô tả vấn đề:**
  1. `AdminScreen` bọc `AdminCatalogModerationScreen`, `SubscriptionPaymentsScreen`, `StoreVerificationQueueScreen` bằng `<ScrollView>`, trong khi `AdminCatalogModerationScreen` lại render `<FlatList scrollEnabled={false} />` và đặt hộp xác nhận `confirmTarget` ở đầu `ScrollView` (bị khuất ngoài màn hình khi đang cuộn dưới).
  2. Mỗi dòng `OfferPhoto` và `CartItemPhoto` tự bắn 1 request `GET /api/v1/files/:fileId/download` riêng lẻ (lại dùng 2 query key khác nhau `['offer-photo', id]` vs `['cart-item-photo', id]` và `staleTime` chỉ 30 giây dù URL công khai có TTL 1 giờ).
- **Bằng chứng:** `AdminScreen.tsx:137-139`, `AdminCatalogModerationScreen.tsx:303`, `OfferPhoto.tsx:18-22`, `CartScreen.tsx:30-34`.
- **Nguyên nhân gốc rễ:** Ghép layout màn con chưa đồng bộ chuẩn `FlatList` gốc và backend chưa trả sẵn public URL hoặc batch URL cho danh sách offer.
- **Mức độ ảnh hưởng:** Cảnh báo runtime của React Native, vô hiệu hóa virtualization cho danh sách ≥200 dòng (vi phạm tiêu chí hiệu năng), nút duyệt bị tưởng là đơ do hộp xác nhận mở ngoài khung nhìn, và bão HTTP N+1 khi cuộn danh sách món ăn.
- **Giải pháp đề xuất:** Để từng màn Admin tự render `FlatList` gốc (bỏ `ScrollView` bọc ngoài) và chuyển hộp xác nhận sang `Modal`; nâng `staleTime` cho public file URL lên ~50 phút, thống nhất 1 query key dùng chung, và lý tưởng nhất là trả sẵn public URL/cache ở backend catalog.

#### HIGH-17: Lỗi logic & bảo mật phía Mobile (ô giá rỗng gửi `0 VND`, `Linking.openURL` không kiểm URL, kẹt `IDEMPOTENCY_CONFLICT`, `AuthScreen.goBack()`, `write-runtime.cjs` không gắn vào build release)
- **Mức độ:** High
- **File & dòng code:**
  - `FRC_App/src/features/merchant/screens/EditOfferScreen.tsx:86-100` & `SubscriptionPaymentsScreen.tsx:94-99` (`Number("") === 0`)
  - `FRC_App/src/features/subscriptions/screens/SubscriptionPaymentsScreen.tsx:50-58` & `StoreVerificationQueueScreen.tsx:47-56` (`Linking.openURL(signed.url)` không kiểm `https://`)
  - `FRC_App/src/features/orders/screens/CheckoutScreen.tsx:45-50` (`IDEMPOTENCY_CONFLICT` không gọi `resetAttempt()`)
  - `FRC_App/src/features/auth/screens/AuthScreen.tsx:84-87, 111-114` (`navigation.goBack()` đưa user đã đăng nhập ngược về `Register`/`Verification`)
  - `FRC_App/src/app/navigation/linking.ts:39-55` & `RootNavigator.tsx:129` (bản release sinh link `foodrescue://` khi thiếu `APP_LINK_ORIGIN` nhưng `parseAppLink` từ chối về `NotFound`)
  - `FRC_App/package.json:14`, `FRC_App/android/app/build.gradle:61, 90`, `FRC_App/ios/FRC.xcodeproj/project.pbxproj:274, 341` (ProGuard tắt, `appLinkHost` placeholder `mobile.foodrescue.invalid`, iOS bundle ID mẫu `org.reactjs.native.example.*`, thiếu `.entitlements` cho Universal Links & APNs, `write-runtime.cjs` không chạy khi build release Android/iOS).
- **Mô tả vấn đề:** Nhóm lỗi luồng trực tiếp ảnh hưởng người dùng cuối và bản phát hành mobile.
- **Nguyên nhân gốc rễ:** Validation chuỗi số lỏng lẻo, thiếu chuẩn hóa điều hướng auth/checkout, và cấu hình release native chưa hoàn thiện.
- **Mức độ ảnh hưởng:** Tạo suất ăn/gói `0 đ` do bỏ trống ô giá; kẹt màn checkout vĩnh viễn sau 409 `IDEMPOTENCY_CONFLICT`; kẹt trên màn Register sau khi đăng nhập; bản release mobile có `apiBaseUrl: ""` nếu không chạy tay `write-runtime.cjs` trước khi build.
- **Giải pháp đề xuất:** Kiểm tra `value.trim() !== ''` trước `Number(...)`; validate `signed.url` bằng `https://` trước `Linking.openURL`; gọi `resetAttempt()` khi nhận `IDEMPOTENCY_CONFLICT`; dùng `navigation.popTo('Main', ...)` / `reset` khi đăng nhập thành công; móc `write-runtime.cjs` vào Gradle/Xcode build phase và hoàn thiện cấu hình release Android/iOS.

#### HIGH-18: Dùng singleton `queryClient` trong 11 file mới của Merchant/Subscriptions kèm thiếu cache invalidation & thiếu pull-to-refresh
- **Mức độ:** High
- **File & dòng code:**
  - 11 file `MerchantOnboardingScreen`, `MerchantDashboardScreen`, `StoreFormSection`, `StaffManagementSection`, `StaffInvitationScreen`, `MerchantOffersScreen`, `EditOfferScreen`, `StoreVerificationQueueScreen`, `AdminCatalogModerationScreen`, `SubmitSubscriptionPaymentScreen`, `SubscriptionPaymentsScreen`.
- **Mô tả vấn đề:** Import trực tiếp `queryClient` singleton thay vì `useQueryClient()` (khiến toàn bộ unit test không test được cache invalidation), đồng thời bỏ sót invalidation cho `subscription` quota sau khi tạo/hủy offer hoặc xóa nhân viên, bỏ sót `adminKeys.dashboard`/`audit` và `public-stores` sau khi duyệt/kiểm duyệt, và không gắn `RefreshControl` trên `MerchantDashboardScreen`, `SubscriptionScreen`, các tab Admin mới.
- **Bằng chứng:** Đối chiếu trực tiếp các lệnh `invalidateQueries` trong 11 file với `AdminUsersScreen.tsx` & `ReportQueueScreen.tsx`.
- **Nguyên nhân gốc rễ:** Không tuân thủ pattern `useQueryClient()` sẵn có trong project.
- **Mức độ ảnh hưởng:** Người dùng thấy số liệu cũ (trạng thái duyệt, quota, danh mục, nhật ký) trong ít nhất 30 giây và không thể kéo xuống để làm mới.
- **Giải pháp đề xuất:** Đổi toàn bộ 11 file sang `useQueryClient()`, bổ sung đủ `invalidateQueries` liên quan và gắn `RefreshControl`.

---

### C. Mức độ MEDIUM (16 vấn đề)

| ID | Khu vực | File & dòng | Tóm tắt vấn đề & tác động | Đề xuất khắc phục |
| --- | --- | --- | --- | --- |
| **MED-01** | Database / Perf | `schema.prisma`, `offer.repository.ts:104`, `order.repository.ts:91`, `retention-jobs.service.ts:13`, `notification.repository.ts:14` | **Thiếu index trên truy vấn nóng & 14 cột FK chưa có index** (feed `offers`, `listForStore`, `RetentionJobsService` quét tuần tự `expiresAt`/`revokedAt`, `notifications(userId, channel, createdAt)`), đồng thời có **2 index trùng lặp/dư thừa** (`carts_one_active_per_user` vs `carts_one_active_per_user_idx`; `oauth_accounts_userId_idx`). | Tạo migration bổ sung composite/partial index cho các truy vấn nóng và FK hay join/delete; drop 2 index trùng. |
| **MED-02** | Database | `schema.prisma:131,288,361,388` & các migration `202610270001..202612160001` | **Unique constraint toàn bảng xung đột soft-delete `deletedAt`** (email/taxCode/slug/code bị khóa vĩnh viễn sau xóa mềm) + **migration khóa bảng/backfill toàn bảng không theo batch** + rủi ro schema drift cho 20 CHECK/6 custom index. | Chuyển sang partial unique index `WHERE "deletedAt" IS NULL`; chuẩn hóa quy trình migration có `lock_timeout` và ghi chú giữ custom SQL khi dùng `prisma migrate dev`. |
| **MED-03** | Backend / Security | `src/auth/account-recovery.service.ts:46-61`, `src/students/students.service.ts:24-42`, `student.repository.ts:14-39` | **Password reset timing oracle & cho phép đổi mật khẩu tài khoản `SUSPENDED`/`DELETED`/`PENDING`**; **TOCTOU & hạ cấp trạng thái `APPROVED` -> `PENDING`** ở `StudentsService.submitVerification` + lỗi `P2002`/`P2025` chưa bắt (500). | Chỉ reset mật khẩu cho tài khoản `ACTIVE` + đẩy gửi mail async/thời gian chuẩn hóa; khóa kiểm tra `APPROVED`/`PENDING` trong transaction và bắt `P2002`/`P2025`. |
| **MED-04** | Backend / Security | `src/files/files.controller.ts:43-47`, `local-storage.gateway.ts:174-199`, `src/bootstrap.ts:52-56`, `api-exception.filter.ts:89-130` | **Host header injection** vào signed URL của local storage + tái sử dụng `JWT_ACCESS_SECRET` làm khóa HMAC storage; **`RequestContextInterceptor` chạy sau Guard** nên các lỗi 401/403/404/429 mất header `x-request-id` và bỏ qua `x-request-id` client gửi lên. | Dùng `APP_PUBLIC_URL` + secret riêng cho local storage; chuyển gắn `requestId` sang Express middleware chạy trước route/guard. |
| **MED-05** | Backend / Domain | `src/access/access-policy.service.ts:39, 71-75` | `AccessPolicyService` **không kiểm tra `deletedAt === null`** trên `Store`/`Merchant` và không kiểm tra merchant tồn tại khi caller là `ADMIN` (gây `P2025` 500 ở service gọi sau). | Kiểm tra `deletedAt === null` ở `requireStoreAccess`/`requireMerchantAccess` và xác minh merchant tồn tại cho `ADMIN`. |
| **MED-06** | Backend / Domain | `src/orders/repositories/order.repository.ts:43-45, 127-158`, `orders.service.ts:75-101` | 1) `Offer.status` không chuyển `SOLD_OUT` và **`reservedQuantity` không giảm khi đơn `COMPLETED`**.<br>2) Merchant vẫn thao tác được & buyer vẫn đổi mã được trên **đơn đã quá `expiresAt`** (trước nhịp job 60s).<br>3) `transition()` hoàn tồn **không sort `order.items` theo `offerId`** (nguy cơ deadlock với `checkout`).<br>4) **`OrdersService.safe()` làm lộ `idempotencyKey` và `requestFingerprint`** (kể cả sang màn merchant). | Giảm `reservedQuantity` khi `COMPLETED` (hoặc tách cột `completedQuantity`); kiểm `expiresAt > now` ở `changeByMerchant`/`replacePickupCode`; sort `order.items` theo `offerId`; lọc bỏ `idempotencyKey` & `requestFingerprint` trong `safe()`. |
| **MED-07** | Backend / Validation | `src/offers/repositories/offer.repository.ts:37,72`, `src/merchants/stores.controller.ts:34-42`, `carts/offers/subscriptions/admin` DTOs | 1) Trùng UUID trong `imageFileIds`/`allergenIds` gây `500 P2002`.<br>2) `PATCH /stores/:storeId` dùng `CreateStoreDto` bắt gửi đủ mọi trường.<br>3) Thiếu `@Max(2_147_483_647)` & `@IsNotEmpty()` trên nhiều DTO (dễ gây tràn `INT4` -> `500` hoặc lưu chuỗi rỗng).<br>4) `InviteStaffDto` cho phép mời thẳng role `OWNER` và không chặn mời người đã là thành viên. | Deduplicate mảng ID; dùng `PartialType(CreateStoreDto)` cho PATCH; thêm `@Max` và `@IsNotEmpty()`; giới hạn `InviteStaffDto` ở `MANAGER | STAFF`. |
| **MED-08** | Backend / Perf & Reliability | `src/realtime/socket-realtime.adapter.ts:27-44`, `src/offers/offers.service.ts:61,106`, `firebase-push.adapter.ts:22-31`, `temporal-jobs.service.ts:15` | **N+1 DB query** trên mỗi socket emit (chạy lặp 2 lần trong `dispatch` vì gọi `publishToUser` rồi `isOnline`) và lặp `findById` trong vòng `for` của `OffersService`; lỗi giữa batch FCM làm mất danh sách `invalidTokens` và gửi trùng push khi retry; `TemporalJobsService` nuốt sạch mọi exception không log. | Gộp kiểm tra online vào `publishToUser`, dùng `findMany` cho `imageFileIds`, thu gom lỗi từng token FCM thay vì throw sớm, và log lỗi non-409 trong `TemporalJobsService`. |
| **MED-09** | Backend / Scalability | `offer.repository.ts:144`, `merchant.repository.ts:30,127,149,222`, `subscription.repository.ts:86`, `admin.repository.ts:29-30,53-54` | Nhiều truy vấn `findMany` **không giới hạn `take` hoặc cứng `take: 100` không có cursor** (`listFavorites`, `listStores`, `listStaff`, `listPendingPayments`, `studentQueue`, `storeQueue`, `admin.merchants`, `admin.stores`). | Chuẩn hóa cursor pagination (`limit` mặc định 20, tối đa 100) cho các danh sách quản trị/tài nguyên dài. |
| **MED-10** | Backend / Security | `src/engagement/reviews.controller.ts:32-42`, `engagement.repository.ts:17-19, 40-47` | `PATCH /reviews/:reviewId` thiếu `@RequireRoles("BUYER")` và cho sửa cả review đã bị ẩn (`isHidden: true`); `POST /reports` cho phép tự báo cáo chính mình và báo cáo cửa hàng `DRAFT`/`PENDING_APPROVAL` (lộ tồn tại cửa hàng chưa duyệt). | Thêm guard `BUYER`, chặn sửa review đã ẩn, chặn `reportedUserId === reporterId` và yêu cầu `store.status === "ACTIVE"` khi báo cáo cửa hàng. |
| **MED-11** | Frontend / State | `FRC_App/src/features/cart/screens/CartScreen.tsx:71-76, 110-133` | `incomingOfferId` chạy cả khi `cartQuery.isError` (có thể ghi đè số lượng thành 1); `switchStoreMutation` nếu lỗi sau khi `clear()` không invalidate cache; `syncCart` gọi đồng thời `setQueryData` + `invalidateQueries` gây gọi đôi API. | Chỉ chạy `incomingOfferId` khi `cartQuery.isSuccess`; invalidate cart trong `switchStoreMutation.onError`; bỏ `invalidateQueries` thừa sau `setQueryData`. |
| **MED-12** | Frontend / UX & Logic | `OrderListScreen.tsx:55-68`, `AdminUsersScreen.tsx:155-162`, `OrderDetailScreen.tsx:57-70, 144-169` | **Lọc trạng thái ở client trên danh sách phân trang cursor** làm ẩn kết quả ở trang sau; `regenerateMutation.onError` copy nhầm thông báo quá hạn hủy đơn; `revealedCode` không xóa khi đơn đã `CANCELLED`/`COMPLETED`. | Hỗ trợ filter `status` ở backend API hoặc thông báo tải thêm; sửa error handler và chỉ hiện mã nhận cho đơn đang hoạt động. |
| **MED-13** | Frontend / Merchant & Sub | `SubscriptionScreen.tsx:109,155`, `MerchantOffersScreen.tsx:90,329`, `AdminCatalogModerationScreen.tsx:64,99`, `StoreFormSection.tsx:107-145`, `StaffManagementSection.tsx:150-336`, `MerchantDashboardScreen.tsx:93,315`, `RootNavigator.tsx:185` | Nuốt lỗi `paymentsQuery`; non-OWNER vào `SubscriptionScreen` gặp 403; thiếu retry UI khi `isFetchNextPageError` ở `MerchantOffersScreen`/`AdminCatalogModerationScreen`; không có hộp thoại xác nhận trước chuyển `OWNER`/xóa nhân viên; không xóa được trường optional và thiếu validate giờ mở cửa `HH:MM`; `StaffInvitation` không key theo `token`; thiếu `AbortSignal` ở 2 API merchant/admin. | Hiển thị đủ trạng thái lỗi/empty/retry; thêm `Modal` xác nhận cho thao tác phá hủy; hỗ trợ gửi `null` hoặc chuỗi rỗng hợp lệ khi xóa optional field; thêm key theo `token` và truyền `signal`. |
| **MED-14** | Frontend / Layout | `src/shared/ui/components.tsx:20`, `CatalogFiltersPanel.tsx`, `ReportQueueScreen.tsx`, `MerchantDashboardScreen.tsx`, `AdminScreen.tsx` | Nhiều màn stack và modal thiếu bottom safe-area inset (`insets.bottom`) dưới Android edge-to-edge/iOS Home Indicator và thiếu `KeyboardAvoidingView` cho form trên iOS. | Áp dụng `insets.bottom` cho footer/scroll content các màn stack và bọc `KeyboardAvoidingView` cho các form có `TextInput`. |
| **MED-15** | DevOps / Health & Docs | `src/health/health.controller.ts:15-33`, `database-health.service.ts:13-20`, `bootstrap.ts:60-69`, `docker-compose.yml` | `/health/ready` không có query timeout và không đổi sang `503` khi đang drain `SIGTERM`; Swagger `/docs` mở công khai cả ở `production`; chưa có quy trình/script backup & restore PostgreSQL (RPO/RTO). | Thêm `statement_timeout` 2-3s cho health check + cờ `isShuttingDown`; tắt hoặc khóa xác thực Swagger ở prod; lập script/tài liệu backup & khôi phục DB. |
| **MED-16** | DevOps / Mobile Security | `FRC_App/ios/FRC/Info.plist:12-17,36-43`, `AndroidManifest.xml:27-32`, `FRC_App/jest.config.js:13-22` | `NSAllowsLocalNetworking = true` bật trong `Info.plist` bản release (cho phép HTTP không mã hóa tới mạng nội bộ trên iOS); `foodrescue://` hiện diện trong manifest release; `jest.config.js` chưa đưa `merchant/api` và `subscriptions/api` vào `collectCoverageFrom` và còn nhiều lỗ hổng test (`StoreFormSection`, `StaffManagementSection`, `createPlan`, tab mới ở `AdminScreen`). | Tách cấu hình Debug/Release cho `Info.plist` & `AndroidManifest`; bổ sung coverage config và test cho các luồng Merchant/Subscriptions còn thiếu. |

---

### D. Mức độ LOW (8 vấn đề)

1. **LOW-01 (Dead Code & Trùng lặp):** `MerchantAccessGuard` + `RequireMerchantAccess`/`RequireStoreAccess` (`src/access/`), `OfferInventoryRepository` (`src/database/repositories/`), `publishToMerchant` (`src/realtime/`), `realtime-events.ts`, `VerifiedGoogleIdentity.avatarUrl` chưa được dùng; `AuthAccessGuard` trùng lặp gần hoàn toàn `AccessTokenGuard`.
2. **LOW-02 (Audit Sanitizer):** `src/common/audit/audit-sanitizer.ts:3-8` chuyển mọi object `Date` thành `{}` và lỗi khi gặp `BigInt`.
3. **LOW-03 (Unregistered Error Codes & Inconsistent Status):** `"AUTH_ORIGIN_NOT_ALLOWED"` và `"UPLOAD_URL_EXPIRED"` chưa khai báo trong `error-codes.ts`; thiếu Bearer header trả `AUTH_SESSION_REVOKED` thay vì `UNAUTHORIZED`; nhiều action `POST` đổi trạng thái trả `201 Created` thay vì `200 OK`; `NotificationsController.list` tự clamp `limit` thay vì trả `400`.
4. **LOW-04 (Unauthenticated Socket Window):** `RealtimeGateway` xác thực trong `handleConnection()` thay vì middleware `server.use()` trong `afterInit()`.
5. **LOW-05 (DB Types & Minor Consistency):** Tiền VND dùng `INT4` (tràn khi > ~2.14 tỷ VND), `stored_files.sizeBytes` thiếu `CHECK (>= 0)`, `AdminRepository.dashboard` đếm cả user `DELETED`, `SubscriptionPayment.paidAt` không bao giờ được ghi, `transferOwnership` không gán `MembershipStore` cho chủ cũ bị hạ xuống `MANAGER`, `StudentRepository.getImpact` tổng hợp trong bộ nhớ Node.js thay vì SQL `SUM`.
6. **LOW-06 (Frontend UX Polish):** `StoreFormSection.toSlug` làm mất chữ `đ`/`Đ`; nút "Gửi duyệt hồ sơ DN" vẫn hiện lặp khi đang `PENDING`; `EditOfferScreen` dùng chuỗi ISO UTC thô cho giờ nhận; `StoreDetailScreen`/`StoresScreen` chưa hiển thị `coverFileId`; `ReportQueueScreen` thiếu nhãn tiếng Việt cho `MISLEADING`.
7. **LOW-07 (Frontend Navigation & Hygiene):** Thông báo `subscription.activated` chưa có tap handler; `useCheckoutAttempt` không reset khi logout và fallback `Math.random()` trên Hermes; thiếu `encodeURIComponent` ở path động của `merchant`/`subscriptions` API; một số nút stepper/report nhỏ hơn 44dp (`28x28` dp) chưa có `hitSlop`.
8. **LOW-08 (Operational Polish):** `BackEndFRC/src/main.ts` không bind tường minh `"0.0.0.0"` và chưa đặt `keepAliveTimeout`/`headersTimeout`; `FRC_App/android/app/build.gradle` dùng `applicationId "com.frc"` và `versionCode 1` cứng.

---

## 4. Ma trận đối chiếu yêu cầu và chức năng

### A. Đối chiếu 8 yêu cầu kỹ thuật chung (`reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf` mục 2 & `AGENTS.md`)

| # | Nhóm yêu cầu | Trạng thái | Bằng chứng xác minh | Lưu ý / Khoảng trống |
| --- | --- | --- | --- | --- |
| 1 | **TypeScript strict, generic, utility type, type guard, shared types** | **Đạt một phần** | `strict: true` ở cả 2 dự án; `useApiResource<T>`, `useDebouncedValue<T>`, `isApiFailure`, `Pick`/`Omit`/`Record`, `openapi-typescript`. | `BackEndFRC` `tsc` hiện lỗi nếu chưa chạy `prisma:generate`; nhiều feature mobile vẫn viết tay interface thay vì dùng `generated.ts`. |
| 2 | **Kiến trúc feature, ≥2 generic hook, Pattern (Compound Component)** | **Đạt** | 10 feature trong `FRC_App/src/features/`; `useApiResource<T>`, `useDebouncedValue<T>`, `FormField` Compound Component (`.Label`, `.Control`, `.Error`) dùng xuyên suốt các màn thật. | 11 màn mới dùng singleton `queryClient` thay vì `useQueryClient()`. |
| 3 | **Quản lý State (Zustand + TanStack Query + Context)** | **Đạt** | Zustand (`useSession`, `useCheckoutAttempt`), TanStack Query (server state + giỏ), Context (`ThemeProvider`). | Một số mutation thiếu invalidation chéo giữa các tab Admin/Merchant. |
| 4 | **Hiệu năng (lazy mount, FlatList, cursor ≥200 dòng, đo trước/sau)** | **Đạt một phần** | `lazy: true` trên Bottom Tabs; `FlatList` + cursor trên Catalog/Orders/Reviews/Reports; có số liệu đo 201 suất của Hưng tại `FRC_App/docs/verification/hung/README.md`. | **Lỗi:** Admin `AdminCatalogModerationScreen` lồng `FlatList scrollEnabled={false}` trong `ScrollView`; N+1 gọi `/files/:id/download` theo từng dòng; chưa có số liệu đo 200 dòng cho màn quản lý của Lâm (`03-Lam` Bàn giao). |
| 5 | **Kiểm thử (≥18 ca app, coverage ≥50%, unit/integration/E2E backend)** | **Đạt một phần** | `FRC_App`: **19 suite, 78 test PASS**, coverage **77,81%** (vượt ≥18 ca & ≥50%). `BackEndFRC`: `contract` 4/4, `db` 36/36 PASS. | **Lỗi:** `BackEndFRC` `test:unit` fail 1 ca (`admin-repository.spec.ts`); `test:integration` & `test:e2e` chưa chạy được do Docker tắt; thiếu test cho `StoreFormSection`, `StaffManagementSection`, `createPlan`; `jest.config.js` chưa đo coverage của `merchant/api` & `subscriptions/api`. |
| 6 | **Xác thực & Phân quyền đa lớp (JWT + RBAC + sở hữu + chi nhánh)** | **Đạt một phần** | JWT HS256 + refresh rotation + DB session check + `GlobalRoleGuard` + `AccessPolicyService` + `RootNavigator` role guard. | Lỗ hổng `submitStoreVerification` vượt suspension (CRIT-05), removed staff giữ `membershipStore` (HIGH-10), file IDOR trên logo/cover (HIGH-09), thiếu `BUYER` guard ở `PATCH /reviews/:id`. |
| 7 | **Backend & API (DTO + ValidationPipe, HTTP codes, Envelope, Interceptor, Filter, Swagger)** | **Đạt một phần** | Đủ `ValidationPipe`, `RequestContextInterceptor`, `ResponseEnvelopeInterceptor`, `ApiExceptionFilter`, Swagger `/docs` & `/docs-json`. | 18+ route thiếu `ParseUUIDPipe` gây 500; `UpsertPlanDto` gây 500 DB constraint; `PATCH /stores/:id` không hỗ trợ partial; `RequestContextInterceptor` chạy sau Guard. |
| 8 | **Điều hướng native, lỗi/404, deep link, sản phẩm nộp** | **Đạt một phần** | Header theo màn, `AppErrorBoundary`, `NotFound`, `parseAppLink`, `README.md`, `seed.ts`, `.env.example`. | Deep link `foodrescue://` lệch ở release build; lỗi `AuthScreen.goBack()`; chưa thấy quyển báo cáo PDF (mới có các bản `.docx` trong `reports/`) và video demo. |

### B. Đối chiếu phân công 3 luồng (`FRC_App/docs/plans/`)

| Nhóm | Phạm vi | Trạng thái | Ghi chú chính |
| --- | --- | --- | --- |
| **Hưng (H1–H7)** | Nền, Auth, Profile, Files, Discovery, Favorites, Notifications, Admin Shell/Users/Settings/Audit | **Hoàn thiện cao (~90%)** | Còn lỗi upload quarantine bypass (HIGH-02), `LocalStorageGateway` overwrite/XSS (HIGH-03), thiếu resend email verification (HIGH-05), `AuthScreen.goBack()` (HIGH-17), N+1 `OfferPhoto` (HIGH-16), `admin-repository.spec.ts` fail sau PR #25 (HIGH-01). |
| **Hiếu (I1–I5)** | Cart, Checkout (`Order.buyerId`), Orders Lifecycle, Store Orders, Reviews, Reports, Admin Report Queue | **Hoàn thiện cao (~90%)** | Còn kẹt `IDEMPOTENCY_CONFLICT` retry (HIGH-17), `OrdersService.safe()` lộ `idempotencyKey`/`requestFingerprint` (MED-06), `moderateReport` bỏ qua `hideTarget` cho store/user (HIGH-11), `regenerateMutation` copy nhầm thông báo lỗi (MED-12), chưa có báo cáo kiểm thử thiết bị `docs/verification/hieu/`. |
| **Lâm (L1–L4)** | Merchant, Stores, Staff, Offers, Subscriptions, Payments, Admin Store/Payment/Catalog Moderation | **Đã ghép đủ màn nhưng còn lỗi nghiệp vụ nặng (~70%)** | Chứa **4/8 lỗi Critical** (`dailyOffers` chặn đăng suất thứ N, `staffLimit` không thực thi & crash 500 tạo gói, lời mời hết hạn khóa vĩnh viễn, `submitStoreVerification` lách suspension), ô giá rỗng gửi `0 đ`, nested `FlatList`, singleton `queryClient`, thiếu `publishAt`/`SCHEDULED`, và nhiều thiếu sót test UI. |

---

## 5. Các chức năng còn thiếu

1. **Gửi lại email xác minh (`POST /auth/email/resend`)** và cơ chế xử lý tài khoản `PENDING` hết hạn xác minh.
2. **Thu hồi / hủy lời mời nhân viên (`POST/DELETE /merchants/:id/staff/invitations/:id`)** và job tự động chuyển lời mời quá hạn sang `EXPIRED`.
3. **Hỗ trợ đặt lịch mở bán offer (`publishAt` / `SCHEDULED`)** — được nêu trong `03-Lam-Catalog-Merchant.md` L2 nhưng thiếu ở cả `CreateOfferDto` và `EditOfferScreen`.
4. **Cấu hình & hiển thị `staffLimit` trên app** (`SubscriptionPaymentsScreen` tạo gói và `SubscriptionScreen` hiển thị usage/limit nhân viên).
5. **Báo cáo người dùng (`reportedUserId`) từ UI** — backend và `ReportFormScreen` hỗ trợ, nhưng không có màn nào có nút dẫn sang báo cáo tài khoản.
6. **Điều hướng khi nhấn thông báo `subscription.activated`** trong `NotificationInboxScreen`.
7. **Hiển thị ảnh bìa cửa hàng (`coverFileId`)** trên `StoresScreen` và `StoreDetailScreen`.
8. **Nút tạo thêm merchant thứ hai** cho người dùng đã có vai trò `MERCHANT` (hoặc nhân viên được mời muốn tự mở cửa hàng riêng).
9. **Khả năng lọc trạng thái phía server** trên `GET /orders` và `GET /admin/users` (hiện lọc ở client trên trang đã tải).
10. **Hạ tầng phát hành & nghiệm thu:** `Dockerfile`, `.github/workflows` CI/CD, script backup DB, bằng chứng kiểm thử thiết bị/hiệu năng 200 dòng cho phần Hiếu & Lâm, cùng tài liệu PDF/video bàn giao cuối kỳ (nếu nộp theo đề bài).

---

## 6. Đánh giá bảo mật (OWASP Top 10 & Mobile Security)

### Điểm làm tốt (Verified Controls)
- **Mật khẩu & phiên:** `argon2id` + `verifyOrDummy` chống timing attack ở login; JWT ký `HS256` TTL ngắn (15 phút); refresh token opaque lưu SHA-256 hash, xoay vòng nguyên tử bằng `pg_advisory_xact_lock` và phát hiện tái sử dụng toàn bộ `familyId`.
- **Lưu trữ mobile:** Access token chỉ ở RAM; refresh token trong Keychain/Keystore (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`); `followRedirect: false` ngăn rò Bearer token khi redirect; không có secret thật commit trong Git.
- **Bảo vệ ứng dụng cơ bản:** `helmet()`, `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`), `allowBackup="false"` (Android), `NSAllowsArbitraryLoads: false` (iOS), `usesCleartextTraffic` tự tắt ở Android release.

### Lỗ hổng & rủi ro theo OWASP Top 10

| Hạng mục OWASP | Đánh giá | Phát hiện cụ thể trong dự án |
| --- | --- | --- |
| **A01 Broken Access Control** | **Yếu (Critical/High)** | `POST /stores/:id/verifications` cho cửa hàng `SUSPENDED` tự gửi duyệt lại (CRIT-05); nhân viên bị xóa nhận lại quyền chi nhánh cũ khi mời lại (HIGH-10); file IDOR trên `logoFileId`/`coverFileId` (HIGH-09); WebSocket `cors: { origin: true, credentials: true }` (HIGH-06); `PATCH /reviews/:id` thiếu guard `BUYER`; `AccessPolicyService` bỏ qua `deletedAt`; `moderateStore` reactivate bỏ qua duyệt. |
| **A02 Cryptographic Failures** | **Trung bình** | Android release ký bằng `debug.keystore` công khai (CRIT-06); tái sử dụng `JWT_ACCESS_SECRET` cho HMAC `LocalStorageGateway` (MED-04); lộ `tokenHash` trong response `StaffService.invite` (HIGH-10); fallback `Math.random()` cho UUID trên Hermes. |
| **A03 Injection / XSS** | **Khá (1 High cục bộ)** | Prisma parameterized queries chống SQLi tốt (kể cả `$queryRaw` dùng tagged template). **Rủi ro:** Stored XSS cùng origin qua `LocalStorageGateway` cho phép ghi đè + `Content-Type: text/html` (HIGH-03) và Host Header Injection vào signed URL (MED-04). |
| **A04 Insecure Design** | **Yếu (Critical/High)** | Bypass quarantine upload bucket public (HIGH-02); Email squatting khóa vĩnh viễn tài khoản (HIGH-05); vô hiệu hóa `staffLimit` & lỗi `dailyOffers` (CRIT-01, CRIT-03); 6 lỗi TOCTOU race condition (HIGH-12); không chặn admin tự khóa / khóa admin cuối (HIGH-11). |
| **A05 Security Misconfiguration** | **Yếu (Critical/High)** | `seed.ts` không chặn production (CRIT-08); thiếu rate limit toàn cục (HIGH-04); `CORS_ORIGINS`/`APP_PUBLIC_URL` mặc định `localhost` ở production (HIGH-15); Swagger mở ở production (MED-15); iOS `NSAllowsLocalNetworking = true` ở release (MED-16); ProGuard tắt (HIGH-17). |
| **A07 Identification & Auth Failures** | **Khá** | Refresh rotation & Google ID token verify chuẩn; còn thiếu per-account brute-force lockout, thiếu `iss`/`aud` JWT, password reset timing oracle & đổi mật khẩu trên tài khoản bị khóa (MED-03), và rủi ro auto-link Google cho tài khoản `ADMIN`. |
| **A08 Software & Data Integrity** | **Trung bình** | Android release ký bằng khóa debug (CRIT-06); `LocalStorageGateway` cho ghi đè tệp đã qua `completeUpload` (HIGH-03); `Linking.openURL` không kiểm scheme URL (HIGH-17). |
| **A09 Security Logging & Monitoring** | **Yếu (High)** | `nestjs-pino` cài nhưng chưa dùng; `ApiExceptionFilter` bỏ stack trace khi log 500 (HIGH-15); `sanitizeAuditValue` làm mất `Date` (LOW-02); `moderateReport` ghi `hideTarget: true` vào audit dù không áp dụng cho store/user (HIGH-11). |

---

## 7. Đánh giá chất lượng mã nguồn

### Kết quả kiểm tra tự động thực tế (2026-12-23)

| Dự án | Lệnh đã chạy | Kết quả | Chi tiết |
| --- | --- | --- | --- |
| `FRC_App` | `npm run typecheck` | **PASS** | 0 lỗi TypeScript strict |
| `FRC_App` | `npm run lint` | **PASS** | 0 lỗi, 0 cảnh báo ESLint |
| `FRC_App` | `npm.cmd test -- --coverage --runInBand` | **PASS** | **19/19 suite, 78/78 test đạt**, coverage **77,81% statements** (còn nhiều cảnh báo `act(...)` ở `EditOfferScreen`, `BottomTabView`, `VirtualizedList`; chưa đo coverage cho `merchant/api` và `subscriptions/api`) |
| `BackEndFRC` | `npm run lint` | **PASS** | 0 lỗi ESLint |
| `BackEndFRC` | `npm run typecheck` | **FAIL** | 8 lỗi TS do Prisma Client trong workspace chưa sinh lại cho 2 cột hủy đơn mới |
| `BackEndFRC` | `npm run build` | **FAIL** | 6 lỗi TS cùng nguyên nhân trên |
| `BackEndFRC` | `npm run test:unit` | **FAIL** | **19/20 file, 67/68 test đạt — 1 FAIL** tại `test/unit/admin/admin-repository.spec.ts:26` |
| `BackEndFRC` | `npm run test:contract` | **PASS** | 1/1 file, 4/4 test đạt |
| `BackEndFRC` | `npm run test:db` | **PASS** | 5/5 file, 36/36 test đạt |
| `BackEndFRC` | `npm run test:integration` & `test:e2e` | **CHƯA CHẠY ĐƯỢC** | Docker daemon đang tắt nên không kết nối được PostgreSQL test `foodrescue_test` |

### Nhận xét Clean Code, SOLID & Khả năng bảo trì
- **Điểm tốt:** Cấu trúc thư mục rõ ràng, dễ điều hướng; các file trong `auth/`, `orders/`, `carts/`, `engagement/`, `notifications/`, `shared/` ngắn gọn, tách biệt trách nhiệm tốt và tuân thủ TypeScript strict.
- **Điểm cần cải thiện:**
  - `AdminRepository` (213 dòng) và `MerchantDashboardScreen` (~570 dòng) vi phạm Single Responsibility, trộn quá nhiều hành động và sub-view.
  - Tính nhất quán giữa các nhánh sau khi merge 3 thành viên chưa cao: cách dùng `ParseUUIDPipe`, cách gọi `useQueryClient()` vs singleton `queryClient`, cách kiểm tra file ownership, và cách dùng `encodeURIComponent` khác nhau giữa các module.
  - Tồn tại một số dead code (`MerchantAccessGuard`, `OfferInventoryRepository`, `publishToMerchant`, `AuthAccessGuard` trùng lặp) cần dọn dẹp để tránh hiểu nhầm khi bảo trì.

---

## 8. Đánh giá Production Readiness

**Kết luận triển khai:** **NO-GO (Chưa sẵn sàng đưa lên Production).**

| Hạng mục Production | Trạng thái | Tóm tắt thực tế |
| --- | --- | --- |
| **Build & Containerization** | **Không đạt** | Không có `Dockerfile`; `BackEndFRC` build fail nếu chưa chạy tay `prisma:generate`. |
| **CI/CD Quality Gate** | **Không đạt** | Không có GitHub Actions / CI; PR #25 đã lọt lỗi unit test fail vào nhánh. |
| **Environment & Secrets** | **Không đạt** | `parseEnvironment` cho phép `localhost` CORS/`APP_PUBLIC_URL`, thiếu check `SUPABASE_*` và placeholder JWT secret ở `production`; `seed.ts` không chặn production. |
| **Database Operations** | **Không đạt** | `PrismaPg` không cấu hình pool/timeout; thiếu index cho các truy vấn nóng/retention; chưa có backup/PITR; xung đột FK `reports` & `ON DELETE CASCADE` ở bảng tài chính. |
| **Observability & Logging** | **Không đạt** | `nestjs-pino` chưa kích hoạt; lỗi 500 không log stack trace; không có metrics/tracing hay PII log redaction. |
| **Resilience & Scaling** | **Không đạt** | In-memory throttler & Socket.IO không có Redis adapter (chỉ chạy được 1 instance); `StartupCatchupService` thiếu error handling/lock/graceful drain; `/health/ready` không timeout & không nhận biết shutdown; `RetentionJobsService` bỏ rác file trên storage. |
| **Mobile Release Build** | **Không đạt** | Android release ký bằng `debug.keystore`, ProGuard tắt, `appLinkHost` placeholder; iOS giữ bundle ID mẫu và thiếu `.entitlements`; `write-runtime.cjs` không tự chạy khi build release. |

---

## 9. Kế hoạch khắc phục theo mức độ ưu tiên

### Giai đoạn P0 — Chặn phát hành / Lỗi nghiệp vụ & Bảo mật Critical (Làm ngay trước mọi việc khác)
1. **Sửa 4 lỗi nghiệp vụ Critical ở Merchant/Subscriptions (`CRIT-01..05`):**
   - Sửa đếm `dailyOffers` trong `SubscriptionRepository.getEntitlementSnapshot` theo `publishAt` + `deletedAt: null` + `status != DRAFT`.
   - Sửa `UpsertPlanDto.staffLimit` (`@Min(1)`), `AdminRepository.createPlan`, `SubscriptionPaymentsScreen` (thêm input `staffLimit`), `SubscriptionScreen`, và kích hoạt `assertBelow(..., "staff")` trong `EntitlementService.assertCanAddStaff`.
   - Sửa rollback `INVITATION_EXPIRED` trong `acceptInvitation`, bổ sung job hết hạn & endpoint thu hồi lời mời.
   - Siết precondition `submitStoreVerification` (`status === "DRAFT"`, `deletedAt === null`, 1 `PENDING` / store) và sửa `MerchantDashboardScreen`.
2. **Khôi phục xanh 100% Backend Build & Test (`HIGH-01`):**
   - Thêm hook/quy trình `prisma:generate`, đồng bộ `AdminAuditLogDto` + `openapi.json` + `generated.ts`, sửa `test/unit/admin/admin-repository.spec.ts`.
3. **Chốt bảo mật phát hành (`CRIT-06..08`, `HIGH-02`, `HIGH-03`, `HIGH-06`):**
   - Chặn `seed.ts` ở `NODE_ENV=production`.
   - Bắt buộc `sha256:` checksum và luôn quarantine file upload; chặn overwrite + ép MIME/header an toàn ở `LocalStorageGateway`.
   - Sửa WebSocket Gateway CORS dùng đúng `CORS_ORIGINS`.
   - Cấu hình release keystore + ProGuard cho Android và nối `write-runtime.cjs` vào quy trình build release.
   - Tạo `BackEndFRC/Dockerfile` và `.github/workflows/ci.yml` chạy đầy đủ `typecheck`, `lint`, `build`, `test:all`, Jest.

### Giai đoạn P1 — Lỗi High về Bảo mật, Đồng thời, Dữ liệu & Hiệu năng
4. **Harden API & RBAC (`HIGH-04`, `HIGH-05`, `HIGH-07..11`):**
   - Bật `ThrottlerGuard` toàn cục (`APP_GUARD`) + endpoint `POST /auth/email/resend`.
   - Gắn `ParseUUIDPipe` / `@IsUUID()` cho toàn bộ 18+ route/DTO thiếu; kiểm tra pivot cursor cho `GET /stores` và `GET /admin/users`.
   - Kiểm tra quyền sở hữu tệp cho `logoFileId`/`coverFileId` và bắt `P2002`/`P2003`.
   - Ẩn `tokenHash` ở `StaffService.invite`, xóa `membershipStore` trong `removeMember`.
   - Cấm admin tự đình chỉ/khóa admin cuối; siết `moderateStore`/`moderateOffer`; sửa `hideTarget` và audit ở `moderateReport`.
5. **Khắc phục Race Condition, DB & Background Jobs (`HIGH-12..15`):**
   - Bọc lock/conditional `updateMany` cho 6 điểm TOCTOU (`branchLimit`, `publish`, `reviewStudent`/`reviewStore`, `reviewPayment`, last `OWNER`, `cart.removeItem`/`clear`).
   - Migration sửa `ON DELETE` tài chính sang `RESTRICT`, nới/sửa xung đột `reports_single_target_check`, thêm `PrismaPg` pool/timeout.
   - Xóa object vật lý trong `RetentionJobsService`; chặn poison-pill `attempts < 8` trong `claimBatch`; bọc `try/catch` + lock + shutdown drain cho `StartupCatchupService`.
   - Kích hoạt `nestjs-pino` + log stack trace 500; siết `parseEnvironment` cho production; giới hạn truy vấn nearby `OfferSearchService`.
6. **Sửa lỗi High trên Mobile (`HIGH-16..18`):**
   - Bỏ `ScrollView` bọc `FlatList` ở `AdminScreen` / `AdminCatalogModerationScreen` và đưa hộp xác nhận vào `Modal`.
   - Tối ưu N+1 `OfferPhoto`/`CartItemPhoto` (thống nhất cache key, tăng `staleTime`, ưu tiên trả URL từ API).
   - Chặn ô giá rỗng gửi `0 đ` (`EditOfferScreen`, `SubscriptionPaymentsScreen`); validate `https://` trước `Linking.openURL`; `resetAttempt()` khi `IDEMPOTENCY_CONFLICT`; sửa `AuthScreen.goBack()`; đổi 11 file sang `useQueryClient()` + bổ sung `RefreshControl` & invalidation.

### Giai đoạn P2 — Hoàn thiện Medium (Tuần tiếp theo)
7. Tạo migration bổ sung index cho truy vấn nóng + FK, xóa 2 index trùng, chuyển unique soft-delete sang partial unique index (`MED-01`, `MED-02`).
8. Sửa `OrdersService.safe()` (bỏ `idempotencyKey`/`requestFingerprint`), cập nhật `reservedQuantity` khi `COMPLETED`, kiểm `expiresAt`, sort `order.items` khi hoàn tồn (`MED-06`); sửa `PATCH /stores/:storeId` sang `PartialType` & deduplicate mảng ID (`MED-07`).
9. Sửa `AccessPolicyService` (`deletedAt`), `RequestContextInterceptor` -> middleware, password reset oracle, `ReviewsController` guard, và tối ưu N+1 WebSocket (`MED-03..05`, `MED-08..10`).
10. Hoàn thiện UX Mobile: hộp thoại xác nhận chuyển `OWNER`/xóa nhân viên, safe-area & `KeyboardAvoidingView`, phân trang server-side cho filter, sửa `CartScreen` & `OrderDetailScreen`, bổ sung test cho `StoreFormSection`/`StaffManagementSection`/`createPlan` và đưa `merchant/api` + `subscriptions/api` vào `jest.config.js` (`MED-11..16`).

### Giai đoạn P3 — Dọn dẹp & Bổ sung Low
11. Xóa dead code (`MerchantAccessGuard`, `OfferInventoryRepository`, `publishToMerchant`, hợp nhất `AuthAccessGuard`), sửa `sanitizeAuditValue` với `Date`/`BigInt`, chuẩn hóa mã lỗi & HTTP 200 cho action `POST`, bổ sung `publishAt`/`SCHEDULED`, tap handler `subscription.activated`, hiển thị `coverFileId`, và chạy smoke test + đo hiệu năng 200 dòng trên thiết bị thật cho đầy đủ cả 3 thành viên.

---

## 10. Điểm đánh giá từng hạng mục (Thang 100) & Tiêu chí chấm điểm

### Tiêu chí chấm điểm
- **90–100:** Đạt chuẩn production, kiểm thử đầy đủ, không có lỗi Critical/High.
- **75–89:** Triển khai tốt, có nền tảng vững, chỉ còn thiếu sót Medium/Low hoặc vài lỗi High cục bộ.
- **60–74:** Chạy được luồng chính nhưng tồn tại lỗi High/Critical về nghiệp vụ, bảo mật hoặc chất lượng sau tích hợp.
- **40–59:** Thiếu hụt nghiêm trọng về vận hành/bảo mật/kiến trúc, chưa đạt ngưỡng phát hành thực tế.
- **< 40:** Chưa hoàn thiện cơ bản hoặc rủi ro phá hủy/lộ lọt nghiêm trọng.

### Bảng điểm chi tiết

| Hạng mục kiểm toán | Trọng số | Điểm (/100) | Lý do chấm điểm |
| --- | ---: | ---: | --- |
| **1. Business Requirements** | 15% | **72** | Đủ 4 vai trò và gần như trọn luồng H1–H7, I1–I5, L1–L4; bị trừ mạnh do 4 lỗi nghiệp vụ Critical (`dailyOffers`, `staffLimit`, lời mời hết hạn, lách duyệt chi nhánh), ô giá rỗng gửi `0 đ` và thiếu resend verification/`publishAt`. |
| **2. System Architecture** | 15% | **76** | Modular monolith + feature-based mobile sạch, phân tách state/API tốt, outbox & idempotency thiết kế đúng; bị trừ do `AdminRepository` ôm đa domain, lệch OpenAPI cục bộ, và không đồng nhất pattern sau merge 3 thành viên. |
| **3. Backend** | 15% | **64** | Core auth/checkout/order lifecycle vững, nhưng dính nhiều lỗi thực tế: 18+ route thiếu `ParseUUIDPipe`, 6 TOCTOU race condition, nearby search không giới hạn, lỗi 500 trên tạo gói/cursor/trùng unique, và build hiện fail do Prisma Client stale. |
| **4. Frontend (Mobile)** | 15% | **74** | Giao diện gọn, dùng đúng TanStack Query/Zustand/Context/`FormField`, 78/78 test pass; bị trừ do nested `FlatList` ở Admin, N+1 ảnh `OfferPhoto`, singleton `queryClient` ở 11 file, lỗi `AuthScreen.goBack()`, `IDEMPOTENCY_CONFLICT` và thiếu safe-area/confirm ở một số màn. |
| **5. Database** | 10% | **70** | Schema chuẩn hóa tốt, tiền VND nguyên, `Timestamptz`, nhiều CHECK & partial unique index rất tốt; bị trừ do xung đột `reports` FK vs CHECK, `ON DELETE CASCADE` ở bảng tài chính, thiếu `pg` pool/timeout, thiếu index cho truy vấn nóng/retention và 2 index trùng. |
| **6. Security** | 15% | **62** | Nền tảng JWT/Argon2id/Keychain/refresh rotation rất tốt; nhưng bị kéo điểm mạnh bởi quarantine upload bypass, `LocalStorageGateway` overwrite/XSS, WebSocket `origin: true`, thiếu global rate-limit, email squatting, file IDOR logo/cover và Android release ký bằng `debug.keystore`. |
| **7. Testing** | 10% | **73** | Bộ test đồ sộ và có chiều sâu (unit/integration/E2E/contract/DB + 78 ca RNTL, coverage 77,81%); bị trừ do 1 unit test đang fail sau PR #25, thiếu test cho `StoreFormSection`/`StaffManagementSection`/`createPlan`, chưa bật coverage cho `merchant`/`subscriptions`, và chưa chạy được integration/E2E khi Docker tắt. |
| **8. DevOps & Production Readiness** | 5% | **38** | Có `docker-compose` Postgres local, `.env.example`, `/health/live` & `/health/ready`; nhưng thiếu `Dockerfile`, thiếu CI/CD, `nestjs-pino` chưa bật, `seed.ts` không chặn production, env fail-open, không có backup/PITR và cấu hình release Android/iOS chưa sẵn sàng. |
| **TỔNG ĐIỂM TRỌNG SỐ** | **100%** | **69.4 / 100** | **Tốt cho mức đồ án/MVP kỹ thuật; CHƯA ĐẠT chuẩn Production (NO-GO) cho đến khi xử lý xong P0 và P1.** |

---

*Báo cáo kết thúc tại đây. Theo quy tắc kiểm toán, chưa có bất kỳ file mã nguồn, database hay cấu hình nào bị thay đổi. Chờ phê duyệt của bạn trước khi triển khai sửa lỗi theo giai đoạn P0/P1.*
