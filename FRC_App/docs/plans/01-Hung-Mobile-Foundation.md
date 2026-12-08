# 01. Hưng — Nền app, xác thực, hồ sơ và tệp

> Cho coding agent. Triển khai theo thứ tự, kiểm tra hành vi trước/sau từng task và bàn giao commit nền trước các nhánh chức năng.

**Mục tiêu.** App mở được trên thiết bị, có giao diện nền và luồng xác thực/hồ sơ/tệp hoàn chỉnh từ UI đến API. Hiếu, Lâm, Dương dùng chung session, điều hướng và client HTTP.

**Kiến trúc và công nghệ.** React Native CLI + TypeScript strict, React Navigation, Zustand, TanStack Query, Keychain/Keystore, Jest + React Native Testing Library. NestJS quản lý JWT, quyền và file metadata. [Phạm vi và hợp đồng chung](README.md).

**Phạm vi sở hữu.** App `App.tsx`, `src/app/`, `src/shared/`, `src/features/{auth,account}/`, cấu hình và toolchain mobile. Backend `src/{auth,access,users,files,common,config}/`, bootstrap, kiểm thử liên quan và OpenAPI. Giữ nguyên điểm kết nối của các API đang có khi đáp ứng luồng mobile.

## H1. Baseline, giao diện và điều hướng

**File.** `FRC_App/App.tsx`, `src/app/AppRoot.tsx`, `src/app/providers/AppProviders.tsx`, `src/app/navigation/{RootNavigator.tsx,route-types.ts}`, `src/shared/theme/{tokens.ts,ThemeProvider.tsx}`, `src/shared/ui/`, `package.json`, `tsconfig.json`, `jest.config.js`. Test `__tests__/App.test.tsx`.

- [ ] Chạy baseline lint, test, typecheck của app và backend. Ghi điểm lỗi thực tế. Thêm script app `typecheck` với `tsc --noEmit`, thiết lập Jest + React Native Testing Library và coverage cho logic app.
- [ ] Tạo `Screen`, `Button`, `Card`, `FormField` với `.Label`, `.Control`, `.Error`, `StatusBadge`, `LoadingState`, `EmptyState`, `ErrorState`. Dùng token màu, chữ, khoảng cách và bán kính. Hỗ trợ safe area, bàn phím, cỡ chữ hệ thống, focus và accessibility label.
- [ ] Dựng shell có header, nút back, tab Khám phá/Giỏ/Đơn/Tài khoản và điểm vào merchant/admin. Cho tài khoản đủ điều kiện mở màn đăng ký merchant từ Tài khoản. Chỉ mở màn quản lý merchant sau khi đã cấp quyền. Cung cấp màn tài khoản thật và một màn khám phá nền đọc danh sách thật từ `GET /offers`. Lâm thay màn catalog nền qua navigator khi tích hợp. Định nghĩa typed route params tối thiểu cho `OfferDetail({ offerId })`, `OrderDetail({ orderId })`, `StoreOrders({ storeId })` và entry point admin.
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
- [ ] Test cấu hình API, lỗi envelope, 401 đồng thời, lỗi upload và điều hướng sai vai trò. Tối thiểu 4 case app và chạy thêm auth/files E2E, contract OpenAPI, backend typecheck.
- [ ] Bàn giao commit ở mỗi repo liên quan, lệnh startup, tài khoản demo lấy từ seed, danh sách route exports, ví dụ gọi API và output typecheck/lint/test, backend build và OpenAPI export. Xác nhận app khởi động và đăng nhập qua dev API trên Android. Ghi trạng thái kiểm tra iOS và cấu hình ngoài repo. Sau khi app đọc được cấu hình API, cập nhật README từ trạng thái mẫu sang các bước đã kiểm chứng.
