# 02. Hiếu — Giỏ và vòng đời đơn hàng

> Cho coding agent. Bắt đầu sau commit nền của Hưng. Triển khai màn người mua, màn xử lý đơn của cửa hàng và toàn bộ API đơn trong cùng phạm vi chức năng.

**Mục tiêu.** Người mua hợp lệ đặt và nhận suất ăn. Nhân viên đúng chi nhánh xử lý đơn qua app. Mỗi giao dịch giữ đúng chủ đơn, tồn kho, trạng thái và tính idempotent.

**Kiến trúc và công nghệ.** React Native + TanStack Query cho UI và cache API. NestJS + Prisma/PostgreSQL cho quyền, checkout, trạng thái và outbox. [Phạm vi và hợp đồng chung](README.md).

**Phạm vi sở hữu.** App `src/features/cart/`, `src/features/orders/`. Backend `src/carts/`, `src/orders/` gồm merchant controller, phần `Order` trong schema, test tương ứng và call site tương thích tối thiểu ở `students`/job. Dương sở hữu review và tiêu thụ event.

## I1. Giỏ cho người mua

**File.** App `src/features/cart/api/cart-api.ts`, `src/features/cart/screens/CartScreen.tsx`, `src/features/cart/__tests__/CartScreen.test.tsx`. Backend `src/carts/{carts.controller.ts,carts.service.ts,repositories/cart.repository.ts}`, `test/e2e/carts/carts.e2e-spec.ts`.

- [ ] Kiểm tra `GET|DELETE /me/cart`, `PUT|DELETE /me/cart/items/:offerId`. Đổi guard cũ sang `BUYER`, xác nhận principal còn hoạt động và email verified. Backend lấy chủ giỏ từ JWT. UI dùng dữ liệu `CartView` có `id`, `storeId`, `items`, `previewTotalVnd` và cảnh báo từng dòng.
- [ ] Làm thêm/xóa/sửa số lượng. Giữ một giỏ `ACTIVE` cho mỗi buyer, chỉ chứa offer của một cửa hàng. UI hiện ảnh khi có, tên, giá VND, số lượng, hết suất và lỗi mạng. Khi API trả `CART_STORE_CONFLICT` 409, cho giữ giỏ hoặc xác nhận xóa để đổi. Hiện tổng tiền tạm tính và nút đặt món. Dùng query theo account, nạp lại sau đăng nhập/khởi động và invalidation sau mutation. Nếu cần giữ tương tác giữa màn, Zustand chỉ giữ UI cục bộ.
- [ ] Test khách/sai role, email hợp lệ ngoài trường, thay số lượng, lỗi khác cửa hàng và hủy hộp thoại mà giỏ còn nguyên.

## I2. Checkout, quyền chủ đơn và dữ liệu cũ

**File.** App `src/features/orders/api/orders-api.ts`, `src/features/orders/screens/CheckoutScreen.tsx`, `src/features/orders/checkout-attempt.ts` và test gần mã. Backend `src/orders/{orders.controller.ts,orders.service.ts,repositories/order.repository.ts,contracts/order-view.ts}`, `prisma/schema.prisma`, `test/integration/orders/{checkout.spec.ts,checkout-concurrency.spec.ts}`, `test/e2e/orders/checkout.e2e-spec.ts`.

- [ ] Đổi field Prisma thành `Order.buyerId @map("studentId")` và relation thành `Order.buyer`. Cập nhật thuộc tính chỉ mục trong schema, giữ nguyên cột vật lý, chỉ mục và khóa ngoại hiện có. So sánh SQL diff với DB đã migrate, chạy Prisma validate/generate, đổi tên API/query/hàm policy sang buyer trong miền đơn và cập nhật fixture/call site tối thiểu trong cùng đợt tích hợp. Response/OpenAPI có `buyerId`; event mới có `buyerId`. Test đọc đơn lịch sử, thống kê sinh viên cũ, schema contract và typecheck.
- [ ] `POST /orders` gửi `{ cartId }` và `Idempotency-Key`. Tạo UUID một lần cho từng ý định mua; retry sau timeout giữ khóa và giỏ, đổi nội dung giỏ tạo ý định mới. Giữ nút pending và transaction hiện có cho điều kiện tồn, tính lại giá trên server, lưu snapshot, khung nhận giao nhau, đơn và outbox. Cùng khóa/cùng request trả đơn cũ; cùng khóa/khác request trả 409.
- [ ] Áp dụng `BUYER`, trạng thái hoạt động và email verified cho các route mua. Quyền mua độc lập với hồ sơ sinh viên. Truy vấn đọc/hủy/đổi mã theo chủ; user khác nhận 404. Test buyer email ngoài trường, merchant kiêm buyer, giỏ sai chủ, giá thay đổi sau preview, khung nhận không giao, rollback khi lỗi sau cập nhật tồn, tranh suất cuối một thành công/một 409 và retry giữ đúng đơn cũ.

## I3. Trạng thái đơn và mã nhận món

**File.** App `src/features/orders/screens/{OrderListScreen,OrderDetailScreen,StoreOrdersScreen,StoreOrderDetailScreen}.tsx`. Backend `src/orders/{orders.controller.ts,merchant-orders.controller.ts,order-policy.service.ts}`, `test/integration/orders/order-lifecycle.spec.ts`, `test/e2e/orders/order-lifecycle.e2e-spec.ts`.

- [ ] Làm lịch sử/chi tiết qua `GET /orders`, `GET /orders/:orderId`, hủy qua `POST /orders/:orderId/cancel`. Hiển thị khung nhận theo locale và trạng thái từ server. Server kiểm cutoff từ giờ bắt đầu nhận và cấu hình hiện hành. Test sát mốc cutoff và hủy hợp lệ hoàn tồn đúng một lần. UI lấy mã từ checkout thành công hoặc `POST /orders/:orderId/pickup-code/regenerate`; lịch sử trả phần che và response không lộ hash.
- [ ] Nhận `storeId` từ navigator merchant. Làm danh sách và thao tác theo `GET /stores/:storeId/orders`, `POST /stores/:storeId/orders/:orderId/status` với action `CONFIRM|READY|COMPLETE|CANCEL`. Xác minh đúng membership và chi nhánh trước mỗi lần đọc/đổi trạng thái. `COMPLETE` kiểm mã tại server. Trạng thái chuẩn gồm `PENDING`, `CONFIRMED`, `READY_FOR_PICKUP`, `COMPLETED`, `CANCELLED`, `EXPIRED`. Mở luồng review của Dương bằng `orderId` khi hoàn tất.
- [ ] Thêm cursor ổn định cho danh sách đơn của buyer và chi nhánh nếu API chưa giới hạn, mặc định 20 và tối đa 100. Giữ `data.items`, bổ sung `data.nextCursor` và dùng `FlatList`. Test mã sai, quá hạn hủy, thao tác sai trạng thái/sai chi nhánh và hoàn tất với mã hợp lệ. Màn cửa hàng hiển thị lỗi 400/401/403/404/409, hỗ trợ nhập lý do hủy theo DTO và tải lại đơn sau thao tác.

## Bàn giao

- [ ] Tối thiểu 6 case app gồm giỏ trống, đổi số lượng, xung đột cửa hàng, retry checkout cùng khóa, mã nhận/replay và xử lý đơn cửa hàng. Chạy `npm test -- --runInBand` theo đường dẫn feature, và backend test unit/integration/E2E tương ứng; ghi output.
- [ ] Bàn giao route/màn hình cho Hưng, điều hướng từ catalog và merchant cho Lâm, `buyerId` cùng event `order.created`/`order.status.updated` cho Dương. Commit phần app và API của mỗi task đã kiểm tra.
