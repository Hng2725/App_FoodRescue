# 01. Hưng — Nền app, khám phá, tài khoản và thông báo

> Cho coding agent. Triển khai theo thứ tự, kiểm tra hành vi trước/sau từng task và bàn giao commit nền trước các nhánh chức năng.

**Mục tiêu.** Bàn giao nền chạy trên Android cho Hiếu và Lâm. Hoàn thiện khám phá/yêu thích, xác thực/hồ sơ, thông báo và điều hành từ app đến API và PostgreSQL. H1–H4 là mốc nền, H5–H7 có thể chạy song song với phần việc của Hiếu và Lâm sau mốc này.

**Kiến trúc và công nghệ.** React Native CLI + TypeScript strict, React Navigation, Zustand, TanStack Query, Keychain/Keystore, Jest + React Native Testing Library. NestJS quản lý JWT, quyền và file metadata. [Phạm vi và hợp đồng chung](README.md).

**Phạm vi sở hữu.** App `App.tsx`, `src/app/`, `src/shared/`, `src/features/{auth,account,discovery,notifications,admin}/`. Backend `src/{auth,access,users,files,common,config,notifications,realtime}/` các route công khai của `offers`/`stores`, API favorites và các route admin dashboard, users, settings, audit. Prisma sở hữu `User`, `UserRole`, token xác thực, `RefreshSession`, `OAuthAccount`, `StoredFile`, `Favorite`, `Notification`, `DeviceToken`, `OutboxEvent`, `SystemSetting` và `AuditLog`, cùng migration, fixture và test tương ứng.

## H1. Baseline, giao diện và điều hướng

**File.** `FRC_App/App.tsx`, `src/app/AppRoot.tsx`, `src/app/providers/AppProviders.tsx`, `src/app/navigation/{RootNavigator.tsx,route-types.ts}`, `src/shared/theme/{tokens.ts,ThemeProvider.tsx}`, `src/shared/ui/`, `package.json`, `tsconfig.json`, `jest.config.js`. Test `__tests__/App.test.tsx`.

- [ ] Chạy baseline lint, test, typecheck của app và backend. Ghi điểm lỗi thực tế. Thêm script app `typecheck` với `tsc --noEmit`, thiết lập Jest + React Native Testing Library và coverage cho logic app.
- [ ] Tạo `Screen`, `Button`, `Card`, `FormField` với `.Label`, `.Control`, `.Error`, `StatusBadge`, `LoadingState`, `EmptyState`, `ErrorState`. Dùng token màu, chữ, khoảng cách và bán kính. Hỗ trợ safe area, bàn phím, cỡ chữ hệ thống, focus và accessibility label.
- [ ] Dựng shell có header, nút back và thanh dưới gồm Khám phá, Giỏ, Đơn, Tài khoản và Cài đặt. Tài khoản chứa hồ sơ và đăng xuất. Cài đặt mở Thông báo, Yêu thích, đăng ký hoặc quản lý cửa hàng và Mở quản trị theo quyền. Cung cấp màn hồ sơ thật và một màn khám phá nền đọc `GET /offers`. Hưng hoàn thiện khám phá trong H7 sau khi bàn giao nền. Định nghĩa typed route params tối thiểu cho `OfferDetail({ offerId })`, `OrderDetail({ orderId })`, `StoreOrders({ storeId })` và route `Admin`.
- [ ] Bàn giao error boundary có nút thử lại, màn đích không tồn tại cho link không hợp lệ và tiêu đề header theo màn hiện tại. Các nhánh điều hướng chưa triển khai hiển thị trạng thái bàn giao rõ ràng. Mount màn khi mở lần đầu ở các navigator hỗ trợ lazy. Bàn giao bộ phân tích link cho xác minh email, đặt lại mật khẩu, lời mời nhân viên và các đích chia sẻ catalog.
- [ ] Test app khởi động, khách thấy nội dung công khai, route riêng yêu cầu session và role. Kiểm tra màn hình chật với cỡ chữ lớn trên thiết bị.

## H2. HTTP, session và OpenAPI

**File.** App `src/shared/api/{client.ts,envelope.ts,generated.ts}`, `src/shared/config/env.ts`, `src/shared/session/{session-store.ts,secure-storage.ts}`, `src/shared/hooks/{useApiResource.ts,useDebouncedValue.ts}`, `.env.example`. Backend `src/auth/auth.controller.ts`, `src/auth/dto/auth-responses.dto.ts`, `scripts/export-openapi.ts`. Test `src/shared/api/__tests__/client.test.ts` và backend `test/contract/openapi.spec.ts`.

- [ ] Bàn giao `request<T>(path: string, options?: ApiRequestOptions): Promise<T>`, `ApiError` có `status/code/requestId`, `isApiFailure(value: unknown): value is ApiFailure` và hai hook generic `useApiResource<T>`, `useDebouncedValue<T>`. Path bắt đầu bằng `/` và client tự thêm prefix cho REST. Chỉ gắn Bearer vào API của app, xử lý các lỗi mạng, validation và phân quyền riêng.
- [ ] Định nghĩa `ApiSuccess<T>` và `ApiFailure`. Dùng `Pick`/`Omit`/`Record` ở kiểu thực tế. `useApiResource<T>` chuẩn hóa data/loading/error trên query, truyền `AbortSignal` cho request và hủy/cô lập kết quả khi bỏ màn hoặc đổi query. Map lỗi 400/401/403/404 và field errors từ server vào UI.
- [ ] Xuất schema với `npm run openapi:export` mà không cần chạy server bên ngoài. Kiểm tra file JSON hợp lệ có `/api/v1/auth/register`, `/api/v1/orders`. Bổ sung Swagger response cho native login/refresh/Google nếu thiếu kiểu, dùng client types sinh trong app. Các feature thêm DTO thiếu tại backend của mình và thống nhất thời điểm sinh lại với Hưng.
- [ ] Refresh xoay vòng. Access token trong bộ nhớ, refresh token trong Keychain/Keystore. Gộp các request gặp 401 vào một refresh đang chạy, thử lại mỗi request tối đa một lần. Refresh bị từ chối hoặc logout thì xóa phiên, secure storage và cache theo tài khoản. Lỗi mạng tạm thời có trạng thái thử lại. Một request có `Idempotency-Key` giữ nguyên header sau refresh. Kiểm tra session mới không nhận kết quả refresh hoặc dữ liệu thuộc phiên cũ.
- [ ] Dùng `API_BASE_URL` trong cấu hình app và `.env.example`, với URL gốc chưa có `/api/v1`. Ghi cách đặt URL cho Android emulator (`http://10.0.2.2:3000`), thiết bị thật (IP LAN) và iOS Simulator (`http://localhost:3000`). Giới hạn HTTP local vào cấu hình debug và dùng HTTPS khi phát hành. Kiểm tra dev server từ Android trước bàn giao.

## H3. Xác thực và hồ sơ từ UI đến NestJS

**File.** App `src/features/auth/{screens,api}/`, `src/features/account/{screens,api}/`, `src/app/navigation/linking.ts` và cấu hình link trong `android/`, `ios/`. Backend `src/auth/`, `src/users/`, `src/access/`, `.env.example`. Test `src/features/auth/__tests__/auth-flow.test.tsx`, `test/e2e/auth/{auth.e2e-spec.ts,recovery.e2e-spec.ts}`.

- [ ] Dùng `POST /auth/register`, `/login`, `/google`, `/refresh`, `/logout`, `GET /auth/me` và `GET|PATCH /users/me`. Backend trả `{ user, tokens }` cho login/Google/refresh theo hợp đồng hiện hành. Kiểm tra role được cấp và tải lại principal sau khi user tạo merchant hoặc đổi phiên.
- [ ] Xác minh các migration `BUYER` có sẵn trên DB test có dữ liệu trước đợt đổi role. Đăng ký email ngoài trường chuẩn hóa email và tạo `BUYER` mà không tạo `StudentProfile`. Google mới cũng nhận `BUYER`. Kiểm thử backfill giữ các role và dữ liệu cũ, seed chạy hai lần không nhân bản role. Giữ model/API sinh viên legacy.
- [ ] Hoàn thiện đăng ký, thông báo chờ xác minh, đăng nhập, Google native với OAuth client ID phù hợp nền tảng và backend xác minh ID token, cập nhật hồ sơ và đăng xuất. App nhận luồng quên mật khẩu bằng `/auth/password/forgot`, `/auth/password/reset` và xác minh qua `/auth/email/verify`. Cấu hình URL email thành Android App Links/iOS Universal Links cho domain đã cấu hình hoặc đường dẫn backend tối giản để mở app. Môi trường dev có luồng thử token kiểm soát được, dùng mail adapter local. Chỉ nhận đúng link/path đã đăng ký và để server xác minh token.
- [ ] Test form đăng ký với email ngoài trường và email lỗi, login async đúng/sai, tài khoản pending/suspended, link hết hạn/dùng lại, cold start khôi phục phiên và logout rồi refresh bị 401. Test buyer mở link admin/merchant khi thiếu quyền và gọi API trực tiếp trả 403. Xác minh login native thật ở môi trường có cấu hình Google trước khi ghi đạt mục đó.

## H4. Tệp và bàn giao

**File.** App `src/shared/files/{upload-file.ts,download-file.ts}`. Backend `src/files/files.controller.ts`, DTO và `test/e2e/files/files.e2e-spec.ts`. Sửa README app/backend để ghi các lệnh đã chứng minh.

- [ ] Cung cấp `uploadFile(input: UploadFileInput): Promise<UploadedFile>`, `getDownloadUrl(fileId: string): Promise<SignedDownload>` và component chọn tệp dùng lại cho logo, cover, ảnh món và minh chứng. Luồng là `POST /files/upload-intents` → upload qua signed URL → `POST /files/complete`; tải qua `GET /files/:id/download`. Dùng MIME, size, checksum và purpose theo DTO. Server kiểm metadata/quyền và chỉ cấp signed URL ngắn hạn cho tài liệu riêng tư. Test MIME/size bị từ chối và user khác không tải được tệp private.
- [ ] Test cấu hình API, lỗi envelope, 401 đồng thời, lỗi upload và điều hướng sai vai trò. Chạy auth/files E2E, contract OpenAPI, backend typecheck.
- [ ] Bàn giao commit từ repo gốc, lệnh startup, tài khoản demo lấy từ seed, danh sách route exports, ví dụ gọi API và output typecheck/lint/test, backend build và OpenAPI export. Xác nhận app khởi động và đăng nhập qua dev API trên Android. Ghi trạng thái kiểm tra iOS và cấu hình ngoài repo. Sau khi app đọc được cấu hình API, cập nhật README từ trạng thái mẫu sang các bước đã kiểm chứng.
## H5. Hộp thư, thiết bị và outbox

**File.** App `src/features/notifications/{api/notifications-api.ts,screens/NotificationInboxScreen.tsx,device-registration.ts}`. Backend `src/notifications/{notifications.controller.ts,notifications.service.ts,repositories/notification.repository.ts,outbox/}` và `src/realtime/`. Test inbox app, backend `test/integration/notifications/` và `test/e2e/notifications/`.

- [ ] Làm hộp thư, số chưa đọc và phân trang qua `GET /me/notifications`, đọc từng mục qua `PATCH /me/notifications/:id/read` và đọc tất cả qua `PATCH /me/notifications/read-all`. Khi mở lại app hoặc kết nối lại, nạp dữ liệu qua REST. Điều hướng từ thông báo theo session/role. Test tài khoản khác không thể đánh dấu thông báo không thuộc họ, cache được xóa khi đổi phiên.
- [ ] Consumer xác định người nhận theo `userId` → `buyerId` → `studentId` với event cũ. Hiếu cung cấp event đơn, Lâm cung cấp event kích hoạt gói. Giữ dedupe theo event/người nhận, kiểm quyền khi đăng ký realtime của chi nhánh và không gửi khi thiếu người nhận hợp lệ. Test retry, không giao trùng và event mới/cũ trên PostgreSQL test.
- [ ] Khi có Firebase, xin quyền khi bật thông báo, đăng ký `POST /me/devices` với `IOS|ANDROID`, xử lý token rotate và ngắt bằng `DELETE /me/devices/:id` khi đăng xuất. Test quyền bị từ chối, token lỗi, thiết bị đổi tài khoản và logout. Ghi kết quả push theo môi trường đã chạy.

## H6. Điều hành app và quản lý tài khoản

**File.** App `src/features/admin/{api/admin-api.ts,screens/}` cho dashboard, người dùng, cấu hình và nhật ký. Backend `src/admin/{admin.controller.ts,admin.service.ts,admin-query.service.ts,repositories/admin.repository.ts}` và `src/common/audit/`. Chỉ sửa các method của H6 trong file dùng chung. Test `test/e2e/admin/` và `test/integration/admin/`.

- [ ] Dùng `GET /admin/dashboard`, `GET /admin/users` và `PATCH /admin/users/:id/status`. Màn quản lý tài khoản hiện lý do và bước xác nhận trước đình chỉ/kích hoạt. Kiểm `ADMIN` ở backend và hành vi phiên sau khi tài khoản bị đình chỉ. Quản trị mở từ **Cài đặt → Mở quản trị**. Cố định Tổng quan, Tài khoản, Cấu hình và Nhật ký ở thanh dưới trong vùng an toàn. Dùng shell này để mở màn báo cáo của Hiếu và màn duyệt cửa hàng/gói của Lâm.
- [ ] Dùng `PUT /admin/settings/:key` và `GET /admin/settings` cho cấu hình lưu tệp riêng tư. `GET /admin/audit-logs` dùng cursor mặc định 20, tối đa 100. Audit ghi actor, target, thời gian và dữ liệu trước/sau đã lọc thông tin nhạy cảm. Giữ route và dữ liệu xác minh sinh viên legacy.
- [ ] Test 401/403, tài khoản thiếu 404, cấu hình sai 400 và đình chỉ/kích hoạt có audit tương ứng. Bàn giao tối thiểu 6 ca app có xác thực/phiên, phân quyền/tệp, tìm kiếm, yêu thích, hộp thư và admin. Lưu lệnh, môi trường, kết quả theo [cổng nghiệm thu](README.md#4-nghiệm-thu-tích-hợp).

## H7. Khám phá, tìm kiếm và yêu thích

**File.** App `src/features/discovery/{discovery-api.ts,ExploreScreen.tsx,OfferDetailScreen.tsx}`, thêm màn chi tiết cửa hàng và yêu thích cùng feature. Backend `src/offers/{offers.controller.ts,offer-search.service.ts,favorites.controller.ts}`, `test/integration/offers/offer-search.spec.ts`, `test/e2e/offers/offers.e2e-spec.ts`.

- [ ] Làm danh sách với `GET /offers`, chi tiết bằng `GET /offers/:offerId` và cửa hàng qua `GET /stores`, `GET /stores/:storeId`. Chốt query typed và OpenAPI theo DTO: `query`, `city`, `minPriceVnd`, `maxPriceVnd`, `latitude`, `longitude`, `radiusKm`, `excludeAllergenIds`, `cursor`, `limit` (mặc định 20, tối đa 100). Debounce và tải thêm qua `nextCursor`, có loading/empty/error. Chỉ trả dữ liệu công khai theo chính sách backend; test draft, đã xóa hoặc bị ẩn không xuất hiện ở danh sách hay chi tiết.
- [ ] Dùng typed route params để giữ bộ lọc khi quay lại và chức năng Share của hệ điều hành để chia sẻ bộ lọc hoặc chi tiết offer qua deep link đã đăng ký. Link chỉ mang bộ lọc công khai, danh sách dị nguyên chọn và ID offer khi cần; vị trí GPS chính xác chỉ dùng khi được cấp quyền và không đưa vào link. Khi từ chối GPS vẫn tìm bằng thành phố/từ khóa. Test mở link phục hồi bộ lọc và loại giá trị sai.
- [ ] Dùng `GET|POST /me/favorites`, `DELETE /me/favorites/:favoriteId`. Giữ cơ chế chủ tài nguyên và kiểm `BUYER` cho thao tác yêu thích. Target gồm đúng một `offerId` hoặc `storeId`. Catalog gửi `offerId` sang màn của Hiếu và `storeId` sang `StoreReviews` của Hiếu. Lâm cung cấp offer/chi nhánh đã đủ điều kiện mở bán.
- [ ] Test khách xem được chi tiết, nút đặt/yêu thích hướng sang đăng nhập, lọc async, cursor ổn định, favorite thuộc user hiện tại và target không công khai trả 404. Đo danh sách ≥200 offer lúc lọc/cuộn bằng dữ liệu seed hoặc fixture test. Chỉ giữ memoization đã đo được lợi ích.

- [ ] Sở hữu bảng `Favorite`, ràng buộc target, fixture và migration/index cần cho yêu thích hoặc tìm kiếm. Đọc `Offer`/`Store` theo chính sách công khai. Phối hợp với Lâm khi thay đổi chỉ mục hoặc điều kiện hiển thị của chung bảng.
