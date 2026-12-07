# Hưng — Xác thực và nền website Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bàn giao đầu tiên một website React + Vite responsive có đăng ký/đăng nhập cho mọi người, điều hướng theo vai trò và API client chung để ba module còn lại triển khai.

**Architecture:** `FRC_Website/` là SPA chỉ gọi NestJS qua `/api/v1`. NestJS cấp JWT; browser giữ access token trong bộ nhớ và nhận refresh token qua cookie HttpOnly của các endpoint web, trong khi endpoint token hiện có tiếp tục phục vụ client tương lai. Prisma/PostgreSQL vẫn là nguồn dữ liệu duy nhất.

**Tech Stack:** React, Vite, React Router, TypeScript strict, Zustand, React Context, Vitest, React Testing Library; NestJS 11, Prisma 7, PostgreSQL.

**Spec:** `AGENTS.md`; `reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf` mục 1, 2, 4.

## Global Constraints

- Đây là module **làm trước**. Bàn giao giao diện nền và hợp đồng API trước khi Hiếu/Lâm/Dương sửa code.
- Người mua là tất cả mọi người có tài khoản hoạt động; không yêu cầu email trường, `STUDENT` hay xác minh sinh viên. Giữ bảng và API sinh viên cũ.
- Website không dùng Next.js/Auth.js, không truy cập DB trực tiếp, không thêm dữ liệu giả cứng cho chức năng chính.
- Không chỉnh backend module `carts`, `orders`, `merchants`, `offers`, `subscriptions`, `engagement`, `admin`, `notifications` ngoài cập nhật import/hợp đồng thật sự cần cho nền.
- Lưu commit theo tính năng. Không commit `.env` hoặc khóa dịch vụ; cập nhật `.env.example`.

## Review Focus

- Email ngoài miền trường đăng ký và xác minh được; đăng ký không tạo `StudentProfile`.
- Tài khoản `STUDENT`, `MERCHANT`, `ADMIN` cũ nhận thêm `BUYER` nhưng không mất vai trò cũ hoặc dữ liệu.
- Browser reload khôi phục phiên bằng refresh cookie; token đã logout/thu hồi không dùng lại được.
- Route admin/merchant chặn người mua ở UI; API vẫn từ chối request giả mạo ở Guard/Service.
- Upload tệp riêng tư không trả URL công khai lâu dài và không cho người khác tải.

---

### Task 1: Làm bộ kiểm tra backend chạy được và chuẩn bị Git

**Files:** `BackEndFRC/package.json`, `BackEndFRC/package-lock.json`, `BackEndFRC/vitest.config.mts`, `BackEndFRC/vitest.e2e.config.mts`, `BackEndFRC/scripts/export-openapi.ts` (tạo), README/.gitignore ở root khi triển khai.

**Produces:** `npm run typecheck`, `npm run test:unit`, `npm run openapi:export` chạy được; OpenAPI dùng để sinh kiểu FE.

- [ ] Ghi nhận lỗi nền hiện có bằng `npm run typecheck` và `npm run test:unit`; không quy lỗi cho code người khác. Dùng phiên bản `@nestjs/schedule` tương thích NestJS 11/CommonJS (pin nhánh 6.1.x, kiểm tra runtime), đổi Vitest config không có cú pháp TS sang `.mjs` hoặc bỏ native loader, cập nhật scripts đồng bộ.
- [ ] Tạo `scripts/export-openapi.ts` từ `bootstrapApplication`/Swagger hiện có; xuất JSON machine readable mà không cần chạy server ngoài. Thêm kiểm tra file JSON hợp lệ và có paths `/api/v1/auth/register`, `/api/v1/orders`.
- [ ] Chuẩn bị một Git root cho website + backend; repo gốc hiện chưa có `.git`, còn `FRC_App/` có Git riêng. Không xóa Git metadata của app. Root README ghi lệnh chạy DB/backend/website, seed và tài khoản demo theo vai trò.
- [ ] Chạy lại typecheck, unit test và OpenAPI export; chỉ bàn giao khi lệnh thực sự qua. Ghi rõ test nào cần PostgreSQL để chạy ở bước tích hợp.

### Task 2: Vai trò người mua và đăng ký chung

**Files:** `BackEndFRC/prisma/schema.prisma`, migration mới dưới `prisma/migrations/`, `prisma/seed.ts`, `src/auth/auth.service.ts`, `src/auth/repositories/auth.repository.ts`, test auth/database liên quan.

**Produces:** `GlobalRole.BUYER`; tài khoản mới có BUYER; tài khoản hiện có được backfill BUYER, không xóa `STUDENT`.

- [ ] Viết test thất bại cho đăng ký `buyer@example.com`: chuẩn hóa email, tạo `BUYER`, **không** tạo `StudentProfile`; Google identity mới cũng tạo BUYER. Thêm test tài khoản cũ giữ vai trò/dữ liệu và tài khoản suspended vẫn bị chặn.
- [ ] Thêm enum `BUYER` và migration chỉ tiến: `INSERT` thiếu `(userId, BUYER)` vào `user_roles` cho tài khoản hiện có, giữ nguyên role khác; migration phải chạy được trên DB đã có đơn. Đổi helper `createPendingStudent` thành `createPendingBuyer` và cập nhật caller/test. Không thay bảng `StudentProfile`/`StudentVerification`.
- [ ] Seed tạo buyer demo không có hồ sơ sinh viên; merchant/admin demo có thêm BUYER để kiểm tra họ có thể mua bằng chính tài khoản. Giữ tài khoản sinh viên demo cũ nếu test legacy cần.
- [ ] Chạy `npm run prisma:validate`, `npm run prisma:generate`, auth/database tests và typecheck. Kiểm tra migration trên DB có dữ liệu, seed chạy hai lần không nhân bản vai trò.

### Task 3: Session web và quyền truy cập

**Files:** `src/auth/` controller/service/DTO cần thiết, `src/access/`, `BackEndFRC/.env.example`, auth/access E2E tests.

**Produces:** Browser có thể login/refresh/logout bằng JWT mà refresh token không nằm trong JavaScript.

- [ ] Thêm web endpoints `POST /api/v1/auth/web/login`, `POST /api/v1/auth/web/refresh`, `POST /api/v1/auth/web/logout`: login nhận `{ email, password }`; login/refresh trả `{ user, accessToken, accessExpiresInSeconds }` trong envelope, đặt cookie `frc_refresh` HttpOnly/SameSite=Lax/Path=`/api/v1/auth/web` (Secure khi production); logout xóa cookie và thu hồi session. Refresh lấy token từ cookie, tái dùng rotation hiện có. Kiểm tra Origin cho request cookie thay đổi trạng thái.
- [ ] Giữ `POST /auth/register`, `/auth/email/verify`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/google`, `/auth/login`, `/auth/refresh`, `/auth/logout` hiện có để không phá client khác. Cập nhật Google account mới nhận BUYER.
- [ ] Viết E2E: login đúng/sai (200/401), pending/suspended bị từ chối, cookie có cờ bảo vệ, reload refresh thành công, logout rồi refresh bị 401, buyer gọi admin/merchant API bị 403. `AccessTokenGuard`/Service tiếp tục kiểm tra phiên và quyền thật từ server.
- [ ] Vite dev proxy `/api` tới backend; backend `.env.example` ghi `http://localhost:5173` cho CORS nếu gọi trực tiếp. Tài liệu production yêu cầu reverse proxy cùng origin cho cookie Lax; không đưa secret vào `VITE_` env.

### Task 4: Website shell, kiểu API và UI xác thực

**Files:** tạo `FRC_Website/package.json`, Vite/TS/Vitest config, `.env.example`, `src/app/`, `src/features/auth/`, `src/shared/api/`, `src/shared/components/FormField/`, `src/shared/hooks/`, `src/shared/theme/`, test tương ứng.

**Produces:** Shell responsive; trang công khai và auth; typed API client dùng được bởi ba người còn lại.

- [ ] Dựng cấu trúc theo feature và Router: `/`, `/offers`, `/offers/:offerId`, `/login`, `/register`, `/verify-email`, `/forgot-password`, `/reset-password`, `/account`, `/cart`, `/orders`, `/merchant/*`, `/admin/*`, `*` 404. Route thật của module sau có lazy placeholder rõ trạng thái bàn giao, không giả dữ liệu nghiệp vụ. Có error boundary và title động; menu đổi theo vai trò.
- [ ] Tạo `ApiSuccess<T>`, `ApiFailure`, `isApiFailure(value: unknown)`; dùng `Pick`/`Omit`/`Record` ở kiểu thực tế. Sinh kiểu OpenAPI từ backend; typed client giải envelope, gắn access token, chỉ refresh một lần khi 401, xử lý lỗi 400/401/403/404. Access token ở memory/Zustand; reload gọi `/auth/web/refresh` với `credentials: include`.
- [ ] Tạo hai hook generic `useApiResource<T>` (loading/error/data/abort khi unmount) và `useDebouncedValue<T>`; `FormField.Label`, `.Control`, `.Error` là Compound Component. `ThemeContext` chỉ giữ theme; Zustand giữ phiên. Nêu lý do lựa chọn state trong website README.
- [ ] Hoàn thiện trang đăng ký, xác minh email, đăng nhập, quên/đặt lại mật khẩu, hồ sơ chung `/users/me`. Responsive ở viewport điện thoại; form có label, thông báo lỗi server và trạng thái loading. Upload widget dùng API `files` hiện có, kiểm MIME/size/quyền ở server; không thêm màn hình xác minh sinh viên.
- [ ] Viết **ít nhất 4 FE test case**: form đăng ký tương tác và lỗi email; login async mock API; route guard buyer/admin; reload refresh và logout; thêm test hook generic/compound form nếu cần. Chạy typecheck, lint, `npm test`, build; bàn giao đường dẫn component/API client và mẫu gọi cho Hiếu/Lâm/Dương.

## Bàn giao

Hưng bàn giao khi website chạy với buyer demo, trang công khai/auth hiển thị tốt trên điện thoại, backend typecheck/unit test chạy, `BUYER` đã có trong schema và OpenAPI export/typed client hoạt động. Gửi cho nhóm bảng endpoint + kiểu response và commit hash; không đánh dấu xong nếu chỉ có giao diện tĩnh.
