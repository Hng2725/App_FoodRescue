# Hiếu — Người mua và đơn hàng Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bất kỳ tài khoản BUYER đang hoạt động nào cũng tìm món, tạo giỏ, đặt suất, nhận/hủy và xem đơn của chính mình; cửa hàng có API xử lý đơn theo chi nhánh.

**Architecture:** FE nằm trong `features/buyer`, dùng shell/session/API client của Hưng và API offer của Lâm. BE sở hữu `carts` + `orders`; checkout chạy transaction PostgreSQL, giữ nguyên dữ liệu cũ khi đổi tên trường miền từ `studentId` sang `buyerId`.

**Tech Stack:** React/Vite/React Router, TypeScript strict, Zustand, Vitest + React Testing Library; NestJS, Prisma/PostgreSQL, Supertest/Vitest integration.

**Spec:** `AGENTS.md`; `reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf` mục 2 và 4; plan Hưng/Lâm cho hợp đồng chéo.

## Global Constraints

- Chỉ bắt đầu chỉnh schema sau migration `BUYER` và API client của Hưng. Không yêu cầu `STUDENT`, email trường, hồ sơ hay xác minh sinh viên ở checkout.
- Sở hữu BE `BackEndFRC/src/carts/**`, `src/orders/**`; được sửa `src/students/repositories/student.repository.ts` **chỉ** để giữ khả năng biên dịch/thống kê legacy sau đổi `Order.buyerId`. Không sửa `src/offers/**` hoặc `src/engagement/**`.
- Lâm sở hữu BE offer/favorites; Hiếu làm FE khám phá/favorites và gọi hợp đồng Lâm. Lâm làm FE đơn cửa hàng, Hiếu cung cấp BE của hai endpoint đó.
- Tiền nguyên VND; giờ lấy món UTC ở API, hiển thị theo locale; API chung `/api/v1` và envelope trong `AGENTS.md`.

## Review Focus

- Người không phải sinh viên nhưng có BUYER mua được; tài khoản chưa xác minh email hoặc bị đình chỉ không mua được.
- Hai người cùng đặt suất cuối: một thành công, một 409; không có tồn âm/đơn mồ côi.
- Retry cùng `Idempotency-Key` và cùng giỏ trả đúng đơn cũ; cùng key nhưng payload khác trả 409.
- Người dùng khác không xem/hủy/tạo lại mã nhận món của đơn; nhân viên chi nhánh khác không xử lý đơn.
- Hủy sát mốc cutoff và chuyển trạng thái sai bị chặn; hủy hợp lệ hoàn tồn đúng một lần.

---

### Task 1: Hợp đồng buyer/order và tương thích dữ liệu cũ

**Files:** `BackEndFRC/prisma/schema.prisma`, `src/orders/contracts/order-view.ts`, `src/orders/repositories/order.repository.ts`, `src/orders/orders.service.ts`, `src/students/repositories/student.repository.ts`, test schema/order/student liên quan.

**Produces:** `Order.buyerId`/`Order.buyer` ở Prisma và API; DB cũ vẫn giữ dữ liệu.

- [ ] Viết test hợp đồng thất bại: đơn đã có trong DB vẫn truy vấn theo chủ đơn; JSON đơn không còn `studentId` mà có `buyerId`; thống kê sinh viên legacy vẫn query đúng.
- [ ] Trong Prisma đổi thuộc tính `Order.studentId` thành `buyerId @map("studentId")`, relation `student` thành `buyer`, sửa `@@unique`/index theo thuộc tính mới. **Không đổi cột vật lý hoặc xóa đơn cũ**; xem SQL diff trước khi áp migration. Cập nhật toàn bộ code `orders` và chỗ đọc Order ở `students` để biên dịch. Không đổi `StudentVerification.studentId`.
- [ ] Đổi tên biến/hàm `studentId`, `listForStudent`, `getForStudent`, `cancelByStudent`, `assertStudentCanCancel` trong miền order thành tên buyer tương ứng; outbox event mới phát `buyerId` (Dương giữ đọc event cũ). OpenAPI và typed client phải thể hiện `buyerId`.
- [ ] Chạy Prisma validate/generate, schema contract tests và typecheck. Kiểm thử với bản sao DB có đơn cũ trước khi đổi kiểu và sau khi đổi kiểu.

### Task 2: Giỏ của mọi người mua

**Files:** `BackEndFRC/src/carts/**`, `BackEndFRC/test/unit/carts/**`, `test/e2e/carts/**`; FE `FRC_Website/src/features/buyer/cart/**`.

**Endpoints:** `GET /me/cart`, `PUT /me/cart/items/:offerId` body `{ quantity }`, `DELETE /me/cart/items/:offerId`, `DELETE /me/cart`.

- [ ] Viết test 401 khi chưa login, 403 khi không có BUYER, buyer thêm/sửa/xóa món thành công, giỏ từ hai cửa hàng trả 409. Guard dùng `BUYER`; Service/Repository lọc `userId` từ token, không nhận buyer ID từ body.
- [ ] Giữ một giỏ ACTIVE/buyer, tất cả item thuộc một cửa hàng; preview tổng tiền không được coi là giá checkout. UI giỏ dùng Zustand để giữ trạng thái tương tác giữa route nhưng luôn đồng bộ lại từ API sau login/reload.
- [ ] Component giỏ hiển thị ảnh/tên/giá/số lượng, trạng thái hết suất/lỗi mạng và nút đặt món. Không tạo dữ liệu cứng khi API chưa có offer. Chạy unit/E2E cart và FE interaction test.

### Task 3: Checkout, vòng đời và API đơn cửa hàng

**Files:** `BackEndFRC/src/orders/**`, `BackEndFRC/test/integration/orders/**`, `test/e2e/orders/**`; FE `FRC_Website/src/features/buyer/orders/**`.

**Endpoints buyer:** `POST /orders` body `{ cartId }` + header `Idempotency-Key`; `GET /orders`, `GET /orders/:orderId`, `POST /orders/:orderId/cancel`, `POST /orders/:orderId/pickup-code/regenerate`.

**Endpoints cửa hàng bàn giao Lâm:** `GET /stores/:storeId/orders`; `POST /stores/:storeId/orders/:orderId/status` body `{ action: CONFIRM|READY|COMPLETE|CANCEL, pickupCode?, reason? }`.

- [ ] Viết integration test trên DB cho checkout BUYER không có `StudentProfile`, giá tính lại ở server, giỏ sai chủ, pickup window không giao nhau, tranh suất cuối, rollback khi lỗi, retry/idempotency conflict. Giữ transaction và cập nhật số lượng có điều kiện ở `OrderRepository`.
- [ ] Guard buyer cho API buyer; tra cứu/hủy/tạo lại mã theo `buyerId` từ token, trả 404 cho đơn của người khác. Kiểm tra cutoff và máy trạng thái ở Service; mã pickup chỉ trả lúc tạo/tạo lại, không lộ hash. API cửa hàng vẫn kiểm `requireStoreAccess` và order thuộc đúng store.
- [ ] Trang checkout tạo một UUID key cho **một lần định đặt**; nếu timeout, retry cùng key/cart. Khi người dùng đổi giỏ, tạo key mới. Trang chi tiết thể hiện mã nhận, khung giờ, trạng thái và chỉ cho hủy khi server cho phép.
- [ ] Danh sách đơn có cursor pagination (mặc định 20, tối đa 100) để đáp ứng danh sách ≥200 dòng; FE tải trang tiếp theo, không render toàn bộ một lần. Lâm dùng cùng kiểu order và trạng thái từ OpenAPI.
- [ ] Chạy order unit/integration/E2E, gồm lỗi 400/401/403/404/409; cập nhật test cũ từ `studentId` sang `buyerId` nhưng giữ ca dữ liệu cũ.

### Task 4: Khám phá offer và trải nghiệm buyer

**Files:** `FRC_Website/src/features/buyer/discovery/**`, `favorites/**`, `src/features/buyer/**` tests. BE offer/favorites do Lâm sở hữu.

**Consumes:** `GET /offers` (query/city/giá/tọa độ/radius/allergen/cursor/limit), `GET /offers/:offerId`, `GET /stores/:storeId`, `GET|POST|DELETE /me/favorites`.

- [ ] Dùng typed API client của Hưng và thống nhất query/response với Lâm; filter đồng bộ URL để chia sẻ kết quả, debounce ô tìm, phân trang, hiển thị empty/loading/error. Khách xem offer không cần login; nút yêu thích/đặt món yêu cầu BUYER.
- [ ] Dùng lazy route; tối ưu card danh sách bằng `memo`/`useMemo`/`useCallback` **chỉ** ở chỗ Profiler cho thấy lợi ích. Chụp số đo trước/sau trên danh sách có ≥200 offer (seed/test data, không hardcode trong UI).
- [ ] Viết **ít nhất 6 FE test case**: tìm/lọc async mock API, filter URL, khách xem chi tiết, khách bị yêu cầu login khi đặt, đổi số lượng giỏ, checkout retry cùng key, người khác không thấy thao tác đơn, phân trang. Dùng RTL/userEvent cho tương tác; kiểm coverage logic buyer.

## Bàn giao

Đưa Lâm hợp đồng hai endpoint đơn cửa hàng và mẫu trạng thái/loại lỗi. Đưa Dương tên `buyerId` mới và ví dụ event mới/cũ. Chỉ đánh dấu xong khi buyer email thường đặt được, test tranh suất cuối/idempotency qua DB và typecheck/lint/build của cả phần mình đều qua.
