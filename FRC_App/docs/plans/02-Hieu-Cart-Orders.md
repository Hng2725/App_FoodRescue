# 02. Hiếu — Mua hàng, xử lý đơn, đánh giá và báo cáo

> Cho coding agent. Bắt đầu sau commit nền của Hưng. Đi theo thứ tự giỏ → checkout → trạng thái đơn → đánh giá và báo cáo, kiểm thử từ màn đến PostgreSQL.

**Mục tiêu.** Người mua hợp lệ đặt, nhận và đánh giá suất ăn. Nhân viên đúng chi nhánh xử lý đơn. Người dùng gửi báo cáo và admin xử lý kết quả ngay trong app. Giao dịch giữ đúng chủ đơn, tồn kho và tính idempotent.

**Kiến trúc và công nghệ.** React Native + TanStack Query cho UI và cache API. NestJS + Prisma/PostgreSQL cho quyền, checkout, trạng thái và outbox. [Phạm vi và hợp đồng chung](README.md).

**Phạm vi sở hữu.** App `src/features/{cart,orders,engagement}/` gồm màn xử lý đơn cửa hàng và màn admin xử lý báo cáo. Backend `src/{carts,orders,engagement}/` và các method `/admin/reports` trong module admin. Prisma sở hữu `Cart`, `CartItem`, `Order`, `OrderItem`, `OrderStatusHistory`, `Review`, `Report` cùng migration, fixture, test và call site tương thích ở `students`/job. Hưng tiêu thụ event đơn để thông báo.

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

- [ ] Làm lịch sử/chi tiết qua `GET /orders`, `GET /orders/:orderId`, hủy qua `POST /orders/:orderId/cancel`. Hiển thị khung nhận và `buyerCancellationDeadlineAt` theo locale. Checkout lưu hạn theo chính sách chi nhánh tại lúc đặt. Khi người mua bấm hủy, server kiểm hạn đã lưu và trạng thái hiện tại. Test sát mốc hạn và hủy hợp lệ hoàn tồn đúng một lần. UI lấy mã từ checkout thành công hoặc `POST /orders/:orderId/pickup-code/regenerate`. Lịch sử trả phần che mã nhận.
- [ ] Nhận `storeId` từ navigator merchant. Làm danh sách và thao tác theo `GET /stores/:storeId/orders`, `POST /stores/:storeId/orders/:orderId/status` với action `CONFIRM|READY|COMPLETE|CANCEL`. Xác minh đúng membership và chi nhánh trước mỗi lần đọc/đổi trạng thái. `COMPLETE` kiểm mã tại server. Trạng thái chuẩn gồm `PENDING`, `CONFIRMED`, `READY_FOR_PICKUP`, `COMPLETED`, `CANCELLED`, `EXPIRED`. Mở `ReviewEditor({ orderId })` của I4 sau khi hoàn tất.
- [ ] Thêm cursor ổn định cho danh sách đơn của buyer và chi nhánh nếu API chưa giới hạn, mặc định 20 và tối đa 100. Giữ `data.items`, bổ sung `data.nextCursor` và dùng `FlatList`. Test mã sai, quá hạn hủy, thao tác sai trạng thái/sai chi nhánh và hoàn tất với mã hợp lệ. Màn cửa hàng hiển thị lỗi 400/401/403/404/409, hỗ trợ nhập lý do hủy theo DTO và tải lại đơn sau thao tác.

## I4. Đánh giá đơn đã nhận

**File.** App `src/features/engagement/{api/engagement-api.ts,screens/}` với `ReviewEditorScreen` và `StoreReviewsScreen`. Backend `src/engagement/{reviews.controller.ts,reviews.service.ts,repositories/engagement.repository.ts}`. Test `test/e2e/engagement/` và case app tương ứng.

- [ ] Dùng `POST /orders/:orderId/review`, `PATCH /reviews/:reviewId` và `GET /stores/:storeId/reviews` có phân trang. Mỗi đơn tối đa một review, rating 1–5. Lấy tác giả từ principal và dùng `Order.buyerId`. Tạo chỉ khi chủ đơn có `BUYER` và đơn đã `COMPLETED`. Sửa chỉ khi là chủ review. Giữ dữ liệu review cũ.
- [ ] Mở editor từ chi tiết đơn, hỗ trợ sửa qua `reviewId` và xuất `StoreReviews({ storeId })` cho trang cửa hàng của Hưng. Test chưa nhận thì chưa đánh giá được, người ngoài bị chặn, gửi lại hoặc gửi đồng thời giữ một bản ghi và review ẩn không hiện công khai.

## I5. Gửi báo cáo và xử lý từ app admin

**File.** App `src/features/engagement/screens/{ReportFormScreen,MyReportsScreen,ReportQueueScreen}.tsx` và API feature. Backend `src/engagement/{reports.controller.ts,reports.service.ts,repositories/engagement.repository.ts}` và method report ở `src/admin/`. Test `test/e2e/engagement/` và `test/integration/admin/`.

Nối hàng đợi báo cáo vào khu Quản trị của Hưng, vào từ **Cài đặt → Mở quản trị**. Dùng một mục trong khu Quản trị để mở hàng đợi.

- [ ] Dùng `POST /reports` và `GET /me/reports`. Form nhận đúng một loại đích user/store/offer/order/review, lý do và mô tả theo DTO. Backend lấy reporter từ phiên và kiểm tồn tại/quyền truy cập đích, gồm chủ đơn. Lịch sử có cursor và trạng thái. Chặn bấm gửi lặp khi đang chờ và giữ form để thử lại khi lỗi mạng.
- [ ] Tự triển khai màn admin gọi `GET /admin/reports` và `POST /admin/reports/:id/moderate`. Kiểm `ADMIN`, yêu cầu quyết định `RESOLVED|DISMISSED` và lý do. Khóa việc quyết định lặp bằng cập nhật có điều kiện trong transaction. Khi dùng `hideTarget`, áp dụng đúng tác động review/offer theo API, phối hợp chính sách hiển thị offer với Lâm và ghi audit chung của Hưng trong transaction.
- [ ] Test 401/403, báo cáo tài nguyên thiếu hoặc đơn của người khác trả 404, lý do sai 400, quyết định cạnh tranh một thành công và một 409. Kiểm tra lịch sử báo cáo cập nhật đúng trạng thái và nội dung bị ẩn không hiện ở màn công khai.

## Bàn giao

- [ ] Tối thiểu 6 ca app bao phủ giỏ, checkout retry, mã nhận/xử lý đơn, đánh giá, gửi và xử lý báo cáo. Chạy `npm.cmd test -- --runInBand` theo feature và test backend unit/integration/E2E/database tương ứng. Ghi lệnh cùng kết quả.
- [ ] Bàn giao điểm mở giỏ/review cho Hưng, `StoreOrders({ storeId })` cho Lâm, và hợp đồng `buyerId`/`order.created`/`order.status.updated` cho Hưng. Kiểm một luồng xuyên suốt từ giỏ đến đánh giá và xử lý báo cáo rồi bàn giao phần app, API và dữ liệu của từng task.
