# Lâm — Cửa hàng, offer và gói dịch vụ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chủ cửa hàng đăng ký, quản lý chi nhánh và offer, mua gói thủ công, xem/xử lý đơn trong phạm vi được giao; khách và buyer tìm được offer công khai thật.

**Architecture:** FE `features/merchant` dùng shell/session/upload của Hưng. BE sở hữu `merchants`, `offers`, `subscriptions`; offer đọc công khai phục vụ FE buyer của Hiếu. Xử lý trạng thái đơn được gọi qua API `orders` do Hiếu sở hữu, không sửa service đơn.

**Tech Stack:** React/Vite/React Router, TypeScript strict, Vitest + RTL; NestJS, Prisma/PostgreSQL, Swagger/OpenAPI.

**Spec:** `AGENTS.md`; `reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf` mục 2 và 4; hợp đồng API của Hưng/Hiếu/Dương.

## Global Constraints

- Sở hữu BE `BackEndFRC/src/merchants/**`, `src/offers/**`, `src/subscriptions/**`, **bao gồm** `src/subscriptions/admin-subscriptions.controller.ts`. Dương chỉ làm màn hình FE duyệt thanh toán và gọi API này.
- Không sửa `BackEndFRC/src/orders/**`; dùng `GET /stores/:storeId/orders` và `POST /stores/:storeId/orders/:orderId/status` từ Hiếu.
- Kiểm tra quyền ở Guard và Service/Repository: OWNER/MANAGER/STAFF theo `merchant_memberships`/`membership_stores`, không tin `merchantId`/`storeId` từ URL nếu không xác nhận sở hữu.
- Giá nguyên VND, thời gian pickup ISO UTC, ảnh qua API files của Hưng; không dùng ảnh/offer giả làm dữ liệu chính.

## Review Focus

- Người mua thường không tạo/sửa/publish offer của merchant; nhân viên chi nhánh A không sửa offer chi nhánh B.
- Offer chỉ publish khi cửa hàng đã được duyệt, gói còn hiệu lực, giá cứu hộ thấp hơn giá gốc, tồn dương và thời gian lấy hợp lệ.
- Buyer chỉ thấy offer công khai còn hiệu lực; bản nháp/đã xóa không rò qua tìm kiếm/chi tiết.
- Thanh toán gói thủ công được duyệt một lần, không kích hoạt trùng; chỉ admin có quyền duyệt.
- Cửa hàng xem đơn chi nhánh đúng quyền; mã nhận sai không thể hoàn tất đơn.

---

### Task 1: Merchant, chi nhánh và phân quyền nhân viên

**Files:** `BackEndFRC/src/merchants/**`, `test/unit/merchants/**`, `test/integration/merchants/**`, `test/e2e/merchants/**`; FE `FRC_Website/src/features/merchant/profile/**`, `stores/**`, `staff/**`.

**Endpoints:** `POST /merchants`, `POST /merchants/:merchantId/verifications`, `GET|POST /merchants/:merchantId/stores`, `PATCH /stores/:storeId`, `POST /stores/:storeId/verifications`; API staff/invitation hiện có dưới `/merchants/:merchantId/staff` và `/staff-invitations`.

- [ ] Viết test 401/403/404 cho thao tác sai vai trò, merchant khác, chi nhánh chưa được gán; owner tạo merchant, **chỉ tạo chi nhánh sau khi gói hoạt động**, manager/staff theo quyền hiện có. Kiểm tra chủ sở hữu cuối cùng không thể bị xóa/chuyển quyền sai.
- [ ] Rà soát DTO và Service hiện có, sửa phần sai/thiếu theo schema thay vì viết lại toàn bộ. Merchant tạo từ tài khoản BUYER thì giữ vai trò BUYER và thêm MERCHANT/membership, để cùng tài khoản vẫn mua được.
- [ ] FE có onboarding merchant theo thứ tự tạo merchant → thanh toán/được duyệt gói → tạo chi nhánh → gửi duyệt chi nhánh; khi gói chưa hoạt động, hiển thị bước cần làm thay vì mở form tạo chi nhánh. Có danh sách/biểu mẫu chi nhánh, giờ mở cửa, trạng thái duyệt và màn hình phân quyền nhân viên theo vai trò. Dùng component upload của Hưng cho logo/cover; hiển thị lỗi server và trạng thái chờ duyệt.
- [ ] Chạy unit/integration/E2E merchant và FE form tests. Bàn giao cho Dương `merchantId`, `storeId`, status/verification queue phục vụ admin.

### Task 2: Offer, khám phá công khai và favorites

**Files:** `BackEndFRC/src/offers/**`, `test/unit/offers/**`, `test/integration/offers/**`, `test/e2e/offers/**`; FE `FRC_Website/src/features/merchant/offers/**`.

**Endpoints merchant:** `POST /merchants/:merchantId/stores/:storeId/offers`, `PATCH .../:offerId`, `POST .../:offerId/publish`, `DELETE .../:offerId`.

**Endpoints công khai/Hiếu dùng:** `GET /offers`, `GET /offers/:offerId`, `GET /stores`, `GET /stores/:storeId`, `GET|POST /me/favorites`, `DELETE /me/favorites/:favoriteId`.

- [ ] Chốt query `GET /offers` với Hiếu theo DTO hiện có: `query`, `city`, `minPriceVnd`, `maxPriceVnd`, `latitude`, `longitude`, `radiusKm`, `excludeAllergenIds`, `cursor`, `limit`. Kết quả ổn định, mặc định 20/tối đa 100; chi tiết chỉ trả offer public. Cập nhật OpenAPI để FE typed client sinh đúng.
- [ ] Test publish khi giá cứu hộ ≥ giá gốc, tồn ≤0, pickup sai, cửa hàng chưa duyệt hoặc gói hết hạn; test quyền chi nhánh và file ảnh không thuộc người upload. Ở Service kiểm lại dù nút FE đã ẩn.
- [ ] FE có tạo/sửa/bản nháp/đăng/hủy offer, ảnh và dị nguyên, lịch lấy và cảnh báo giới hạn gói. Danh sách offer merchant phân trang khi ≥200 dòng; form validate ở client để hướng dẫn người dùng và server vẫn là quyết định cuối.
- [ ] Test favorites thuộc user hiện tại, input chỉ chọn đúng một `offerId` hoặc `storeId`, target không public trả 404. Bàn giao response thực cho Hiếu; không chỉnh UI khám phá của Hiếu.

### Task 3: Gói dịch vụ và thanh toán thủ công

**Files:** `BackEndFRC/src/subscriptions/**`, `test/unit/subscriptions/**`, `test/integration/subscriptions/**`, `test/e2e/subscriptions/**`; FE `FRC_Website/src/features/merchant/subscription/**`.

**Endpoints:** `GET /subscription-plans`, `GET /merchants/:merchantId/subscription`, `POST /merchants/:merchantId/subscription-payments`; admin `GET /admin/subscription-payments`, `POST /admin/subscription-payments/:paymentId/review`.

- [ ] Viết test owner nộp proof thuộc mình, người lạ bị chặn, admin duyệt/từ chối, duyệt lại trả 409, ngày hiệu lực và limit chi nhánh/nhân viên/offer được áp dụng đúng. Chỉ có admin thật được gọi review, dù controller nằm trong module của Lâm.
- [ ] FE merchant xem gói/trạng thái, nộp minh chứng qua API files, theo dõi duyệt; không tích hợp cổng thanh toán trực tuyến. Bàn giao cho Dương DTO review, status và error code để làm trang admin.
- [ ] Chạy integration payment activation và E2E subscriptions; kiểm tra dữ liệu gói thật từ DB/seed.

### Task 4: Vận hành đơn ở cửa hàng và nghiệm thu FE

**Files:** `FRC_Website/src/features/merchant/orders/**`, routes/tests của `features/merchant`.

**Consumes:** API đơn cửa hàng của Hiếu, typed order status và pickup code validation.

- [ ] Dựng danh sách đơn theo chi nhánh được gán và luồng `PENDING → CONFIRMED → READY_FOR_PICKUP → COMPLETED`; gửi action `CONFIRM`, `READY`, `COMPLETE` (kèm pickup code), `CANCEL` (kèm reason) đúng DTO. Không tự cập nhật DB/order status trong FE.
- [ ] UI phản ánh 401/403/404/409, không cho người dùng bấm chuyển sai trạng thái; sau thao tác tải lại từ server. Route merchant lazy load, title động, responsive.
- [ ] Viết **ít nhất 4 FE test case**: tạo store/form validate, publish offer lỗi gói, chuyển trạng thái đơn async mock API, nhân viên không được xem chi nhánh khác, phân trang. Có test component tương tác bằng RTL/userEvent.
- [ ] Đo Profiler/Lighthouse trước/sau trên danh sách offer/đơn nhiều bản ghi; chỉ giữ memoization có tác dụng. Chạy FE typecheck/lint/test/build, BE typecheck/lint/test liên quan.

## Bàn giao

Hiếu nhận hợp đồng `GET /offers` và favorites; Dương nhận hợp đồng admin duyệt thanh toán/cửa hàng. Lâm chỉ đánh dấu xong khi một merchant mới đi qua tạo merchant → nộp và được duyệt gói → tạo và được duyệt chi nhánh → đăng offer → xử lý đơn bằng API thật, với test quyền chi nhánh và thanh toán không duyệt trùng.
