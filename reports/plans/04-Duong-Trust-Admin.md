# Dương — Đánh giá, báo cáo, thông báo và quản trị Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buyer đánh giá đơn hoàn tất và báo cáo vi phạm; admin duyệt cửa hàng, xử lý báo cáo/tài khoản/offer, xem số liệu và nhật ký; người dùng nhận thông báo đúng tài khoản.

**Architecture:** FE `features/trust-admin` dùng shell/session/API client của Hưng, đơn có `buyerId` từ Hiếu, merchant/offer và API thanh toán từ Lâm. BE sở hữu `engagement`, `admin` trừ payment API, và `notifications`/outbox consumer. Quyết định admin kiểm ở Guard lẫn Service/Repository, lưu audit.

**Tech Stack:** React/Vite/React Router, TypeScript strict, Vitest + RTL; NestJS, Prisma/PostgreSQL, Supertest/Vitest.

**Spec:** `AGENTS.md`; `reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf` mục 2 và 4; plan Hiếu/Lâm cho hợp đồng chéo.

## Global Constraints

- Sở hữu BE `BackEndFRC/src/engagement/**`, `src/admin/**`, `src/notifications/**`. Không sửa `src/subscriptions/admin-subscriptions.controller.ts` hoặc `src/orders/**`; duyệt thanh toán BE do Lâm sở hữu.
- Chỉ làm FE admin cho hàng chờ **cửa hàng và thanh toán**. `StudentVerification`/hàng chờ duyệt sinh viên và API cũ vẫn tồn tại, nhưng không xuất hiện trên website, không liên quan quyền mua.
- Người dùng có thể mua không cần là sinh viên; mọi điều kiện chủ đơn/đánh giá/báo cáo dựa trên `Order.buyerId`. Quyền admin không được suy từ việc menu hiển thị.
- Không tự thêm cơ chế push ngoài phạm vi; thông báo trong web dùng API hiện có và có thể bổ sung realtime nếu sẵn, nhưng REST luôn là nguồn phục hồi trạng thái.

## Review Focus

- Chỉ chủ đơn đã COMPLETED đánh giá được; đánh giá trùng hoặc của người khác bị từ chối.
- Chỉ chủ đơn báo cáo theo `orderId` của mình; báo cáo target khác phải được kiểm tra tồn tại và quyền.
- Buyer/merchant không gọi được API admin dù thay URL hoặc giả body; admin không xử lý lặp quyết định đã chốt.
- Event mới có `buyerId` và event cũ có `studentId` đều gửi đúng người, không gửi trùng khi retry outbox.
- Danh sách admin ≥200 dòng không render một lượt; lỗi mạng không làm mất quyết định chưa lưu.

---

### Task 1: Đánh giá và báo cáo của người mua

**Files:** `BackEndFRC/src/engagement/**`, `test/unit/engagement/**`, `test/integration/engagement/**`, `test/e2e/engagement/**`; FE `FRC_Website/src/features/trust-admin/reviews/**`, `reports/**`.

**Endpoints:** `POST /orders/:orderId/review`, `PATCH /reviews/:reviewId`, `GET /stores/:storeId/reviews`, `POST /reports`, `GET /me/reports`.

- [ ] Viết test thất bại cho order `buyerId`: chỉ chủ đơn COMPLETED tạo review; rating 1–5; một đơn chỉ một review; người khác đọc/sửa review riêng trái quyền bị 404/403 theo contract. Đổi `studentId` ở repository/service thành `buyerId` sau bàn giao schema Hiếu.
- [ ] Với report `orderId`, Service/Repository kiểm `buyerId` bằng principal từ token; báo cáo store/offer/review chỉ tạo khi target hợp lệ. Body không được chọn `reporterId`. Rà soát status lỗi và DTO hiện có; không viết lại API nếu đã đúng.
- [ ] FE có form đánh giá trong đơn hoàn tất, đánh giá công khai ở trang cửa hàng, form báo cáo và lịch sử báo cáo của mình. Dùng `FormField` của Hưng và API thật; không hiển thị form đánh giá cho trạng thái chưa hoàn tất.
- [ ] Chạy engagement unit/integration/E2E và FE interaction tests cho rating/form, lỗi API và chủ đơn.

### Task 2: Admin RBAC, duyệt và kiểm duyệt

**Files:** `BackEndFRC/src/admin/**`, `test/unit/admin/**`, `test/integration/admin/**`, `test/e2e/admin/**`; FE `FRC_Website/src/features/trust-admin/admin/**`.

**Endpoints:** `GET /admin/dashboard`, `GET /admin/store-verifications`, `POST /admin/store-verifications/:id/review`, `GET /admin/reports`, `POST /admin/reports/:id/moderate`, `GET /admin/users`, `PATCH /admin/users/:id/status`, `GET /admin/merchants`, `GET /admin/stores`, `PATCH /admin/stores/:id/status`, `PATCH /admin/offers/:id/status`, `POST /admin/subscription-plans`, `PUT /admin/settings/:key`, `GET /admin/audit-logs`.

- [ ] Viết test 401/403 khi không phải admin; test Service chặn quyền kể cả controller bị gọi gián tiếp; test duyệt cửa hàng, xử lý báo cáo, đình chỉ/kích hoạt và audit có actor/time/before/after. Quyết định đã chốt không được xử lý lặp.
- [ ] Rà soát `AdminQueryService`/Repository: dashboard và queue đọc DB thật; danh sách người dùng/cửa hàng/báo cáo/audit có cursor pagination mặc định 20/tối đa 100. Giữ API sinh viên cũ cho tương thích nhưng không tạo UI duyệt sinh viên.
- [ ] FE admin có dashboard, tab duyệt cửa hàng, báo cáo, tài khoản/offer và audit; lazy route, title động, phân trang; xác nhận thao tác nhạy cảm bằng UI có thông tin target, hiển thị lý do lỗi/đã xử lý.
- [ ] Tab thanh toán gọi **API của Lâm**: `GET /admin/subscription-payments` và `POST /admin/subscription-payments/:paymentId/review`. Không sửa BE subscription; nếu contract thiếu, gửi yêu cầu cho Lâm.
- [ ] Chạy admin E2E và FE test chặn route, thao tác duyệt, lỗi 403/409; kiểm tra trên buyer/merchant/admin demo.

### Task 3: Thông báo và outbox tương thích event cũ

**Files:** `BackEndFRC/src/notifications/**`, `test/unit/notifications/**`, `test/integration/notifications/**`, `test/e2e/notifications/**`; FE `FRC_Website/src/features/trust-admin/notifications/**`.

**Endpoints:** `GET /me/notifications`, `PATCH /me/notifications/:id/read`, `PATCH /me/notifications/read-all`; API device token hiện có giữ cho mobile tương lai.

- [ ] Viết test outbox event mới `{ buyerId }` và event cũ `{ studentId }`: cùng hướng tới user đúng, retry không nhân đôi visible notification; event store chỉ tới chi nhánh hợp lệ. Cập nhật `OutboxHandlerRegistry` đọc `buyerId` trước, fallback `studentId` và `userId` hiện có theo hợp đồng.
- [ ] FE có chuông/danh sách thông báo, đánh dấu đã đọc, phân trang và khôi phục qua REST sau reload. Không cho user khác đánh dấu thông báo bằng ID của người khác.
- [ ] Test lỗi worker và retry không làm sai trạng thái đơn; chạy unit/integration/E2E notifications.

### Task 4: FE tests, hiệu năng và ghép luồng

**Files:** FE tests dưới `FRC_Website/src/features/trust-admin/**`; tài liệu hợp đồng tích hợp trong `AGENTS.md` nếu phát sinh thay đổi đã thống nhất.

- [ ] Viết **ít nhất 4 FE test case** bằng RTL/userEvent: đánh giá chỉ hiện khi COMPLETED, form report async mock API, buyer bị chặn admin route, admin duyệt store, admin duyệt payment qua mock API của Lâm, notification read state. Test logic/report state và giữ coverage logic website ≥50% cùng nhóm.
- [ ] Đo Profiler/Lighthouse trước/sau khi phân trang bảng admin nhiều bản ghi; chỉ dùng `memo`/`useMemo`/`useCallback` nếu đo cho thấy giảm render hoặc tính toán.
- [ ] Ghép luồng thật: buyer đặt/nhận món (Hiếu) → đánh giá/báo cáo → admin xử lý → thông báo đúng người; cửa hàng tạo/nộp gói (Lâm) → admin duyệt. Chạy frontend typecheck/lint/test/build và backend typecheck/lint/unit/integration/E2E liên quan.
- [ ] Lưu kết quả kiểm thử và ảnh hiệu năng cùng mã nguồn để nhóm đối chiếu mục 2 PDF. Không tạo nhiệm vụ viết báo cáo cuối kỳ hoặc video.

## Bàn giao

Đối chiếu `AGENTS.md` để xác nhận đủ 8 nhóm kỹ thuật, 4 vai trò, hơn 5 thực thể liên hệ và nghiệp vụ đặt suất khó. Dương chỉ đánh dấu xong khi review/report/admin/notification chạy bằng API thật, người không có quyền bị chặn ở server, và outbox cũ/mới cùng vượt test.
