# 04. Dương — Đánh giá, báo cáo, thông báo và quản trị

> Cho coding agent. Bắt đầu phần nền UI của các chức năng sau commit Hưng. Tích hợp review và notification sau khi Hiếu chốt hợp đồng đơn.

**Mục tiêu.** Người mua đánh giá đơn đã nhận, tài khoản hợp lệ báo cáo vi phạm và đọc thông báo. Admin duyệt hồ sơ chi nhánh, xử lý báo cáo và quản trị nội dung từ app.

**Kiến trúc và công nghệ.** React Native + TanStack Query cho màn hình và cache. NestJS + Prisma cho dữ liệu, audit và outbox. Firebase/Socket.IO dùng theo adapter hiện có khi cấu hình được. [Phạm vi và hợp đồng chung](README.md).

**Phạm vi sở hữu.** App `src/features/{engagement,notifications,admin}/`. Backend `src/{engagement,notifications,realtime,admin}/` và test tương ứng. Lâm phụ trách riêng API và màn admin duyệt thanh toán gói.

## D1. Đánh giá và báo cáo

**File.** App `src/features/engagement/api/engagement-api.ts`, `src/features/engagement/screens/{ReviewEditorScreen,StoreReviewsScreen,ReportFormScreen,MyReportsScreen}.tsx`. Backend `src/engagement/{reviews.controller.ts,reviews.service.ts,reports.controller.ts,reports.service.ts,repositories/engagement.repository.ts}`, `test/e2e/engagement/engagement.e2e-spec.ts`.

- [ ] Dùng `POST /orders/:orderId/review`, `PATCH /reviews/:reviewId` và `GET /stores/:storeId/reviews`. Rating 1–5, mỗi đơn một review, chỉ chủ đơn có `BUYER` được tạo khi `COMPLETED`, chỉ chủ review được sửa. Backend đọc `Order.buyerId` sau đổi schema và giữ review lịch sử. Màn editor dùng `FormField` của Hưng và nhận `orderId` từ Hiếu hoặc `reviewId` khi sửa. Hiển thị review công khai từ trang chi tiết cửa hàng của Lâm.
- [ ] Dùng `POST /reports` và `GET /me/reports`. Màn báo cáo nhận target được định kiểu (user/store/offer/order/review), lý do, mô tả và trạng thái. Backend lấy reporter từ principal, kiểm đối tượng tồn tại và người báo có quyền truy cập, đặc biệt với đơn của chính họ. Phân trang review và lịch sử báo cáo.
- [ ] Test ẩn affordance đánh giá trước khi hoàn thành, chặn review đơn người khác, review trùng, report bấm lại khi đang gửi và lỗi async có retry rõ ràng.

## D2. Quản trị, duyệt chi nhánh và audit

**File.** App `src/features/admin/api/admin-api.ts`, `src/features/admin/screens/{AdminDashboardScreen,StoreVerificationQueueScreen,ReportQueueScreen,ResourceModerationScreen,AdminPlanEditorScreen,AdminSettingsScreen,AuditLogScreen}.tsx`. Backend `src/admin/{admin.controller.ts,admin.service.ts,admin-query.service.ts,repositories/admin.repository.ts}`, `test/e2e/admin/admin.e2e-spec.ts`, `test/integration/admin/admin-queues.spec.ts`.

- [ ] Làm dashboard đọc số liệu thật từ `GET /admin/dashboard`, hàng đợi duyệt chi nhánh (`GET /admin/store-verifications`, `POST /admin/store-verifications/:id/review`) và hàng đợi báo cáo (`GET /admin/reports`, `POST /admin/reports/:id/moderate`). Xem giấy tờ qua signed download của Hưng. Khi duyệt/từ chối, gửi quyết định/lý do theo DTO và phản ánh trạng thái mới ở app merchant. API và dữ liệu xác minh sinh viên cũ được giữ để tương thích.
- [ ] Làm màn danh sách người dùng, merchant, cửa hàng và offer cho kiểm duyệt. Dùng `GET /admin/users`, `GET /admin/merchants`, `GET /admin/stores` và các mutation `PATCH /admin/{users,stores,offers}/:id/status` tương ứng. Nếu thiếu API danh sách offer admin, thêm `GET /admin/offers` có kiểm `ADMIN`, filter trạng thái và phân trang, gồm offer ẩn cần xử lý. Màn hiện target, lý do và xác nhận trước thao tác đình chỉ/kích hoạt hoặc ẩn. Khi lỗi mạng giữ nội dung đang nhập để thử lại.
- [ ] Bổ sung màn tạo gói dịch vụ bằng `POST /admin/subscription-plans` và màn cấu hình theo khóa bằng `PUT /admin/settings/:key`. Hiển thị dữ liệu/giá trị hiện tại từ API đọc; nếu thiếu API đọc cấu hình, thêm `GET /admin/settings` chỉ trả cấu hình nghiệp vụ được phép chỉnh. Validate từng khóa đã hỗ trợ. Thống nhất giới hạn gói và tác động tới app merchant với Lâm. Màn và API duyệt thanh toán gói vẫn thuộc Lâm.
- [ ] Thêm `GET /admin/audit-logs` vào UI và bổ sung cursor cho danh sách dài, mặc định 20 và tối đa 100. Kiểm quyền admin ở Guard và tầng nghiệp vụ. Quyết định đã chốt trả 409 nếu xử lý lặp; lưu audit actor, target, thời gian và dữ liệu trước/sau phù hợp mà không lộ thông tin nhạy cảm.
- [ ] Test 401/403, tài nguyên thiếu 404, payload sai 400, xử lý lặp 409, đình chỉ/kích hoạt và thay đổi audit tương ứng. Test cập nhật cấu hình sai bị từ chối và hồ sơ đã được người khác duyệt hiện trạng thái đúng sau tải lại.

## D3. Hộp thư, thiết bị và outbox

**File.** App `src/features/notifications/api/notifications-api.ts`, `src/features/notifications/screens/NotificationInboxScreen.tsx`, `src/features/notifications/device-registration.ts`. Backend `src/notifications/{notifications.controller.ts,notifications.service.ts,outbox/outbox-handler.registry.ts,repositories/notification.repository.ts}`, `src/realtime/`, `test/integration/notifications/outbox-delivery.spec.ts`, `test/e2e/notifications/notifications.e2e-spec.ts`.

- [ ] Dùng `GET /me/notifications` với cursor và unread count, `PATCH /me/notifications/:id/read`, `PATCH /me/notifications/read-all`. Có điểm vào hộp thư với số chưa đọc, phục hồi từ REST khi mở lại app hoặc kết nối lại. Test người khác không thể đánh dấu đã đọc bằng ID của thông báo không thuộc họ. Deep link chỉ mở route được phép.
- [ ] Đọc recipient theo thứ tự `userId` → `buyerId` → `studentId` đối với event cũ. Giữ dedupe key theo event/recipient, xử lý thiếu recipient an toàn và kiểm tra đăng ký realtime theo quyền của đúng chi nhánh. REST là đường cập nhật dữ liệu có thẩm quyền; notification chỉ kích hoạt tải lại dữ liệu.
- [ ] Khi có cấu hình Firebase, xin quyền hệ điều hành lúc người dùng bật thông báo, gọi `POST /me/devices` để đăng ký với platform `IOS|ANDROID`, `DELETE /me/devices/:id` để ngắt cho phiên/tài khoản, và hỗ trợ token rotation. Phối hợp callback logout với Hưng. Test token lỗi, từ chối quyền, logout/đổi tài khoản và outbox retry với event mới/cũ.

## Bàn giao

- [ ] Tối thiểu 4 case app về review, report, inbox và admin. Chạy unit/integration/E2E của từng module. Test luồng nhận món → review/báo cáo → admin xử lý → thông báo đúng người, và nộp hồ sơ chi nhánh → admin quyết định → merchant thấy trạng thái. Đo danh sách admin ≥200 bản ghi, lưu kết quả trước/sau và chỉ giữ memoization có lợi ích.
- [ ] Bàn giao `orderId`/`storeId` route exports cho Hiếu/Lâm, đăng ký kết nối điểm vào chung với Hưng. Ghi phần push đã kiểm tra trên thiết bị và các giới hạn cấu hình thực tế. Commit theo chức năng đã được kiểm tra.
