# 03. Lâm — Vận hành cửa hàng và mở bán

> Cho coding agent. Bắt đầu sau commit nền của Hưng. Sở hữu luồng vận hành cửa hàng từ app merchant đến app admin, API và PostgreSQL.

**Mục tiêu.** Merchant tạo tổ chức, thanh toán gói, mở chi nhánh và đăng suất ăn. Admin tạo gói, duyệt thanh toán, duyệt chi nhánh và quản lý nội dung bán ngay trong app.

**Kiến trúc và công nghệ.** React Native + TanStack Query + component nền. NestJS modules `merchants`, `offers` và `subscriptions` với RBAC và Prisma. [Phạm vi và hợp đồng chung](README.md).

**Phạm vi sở hữu.** App `src/features/{merchant,subscriptions}/` gồm màn merchant và các màn admin của luồng mở bán. Backend `src/{merchants,offers,subscriptions}/` cho vận hành và các route admin liên quan. Prisma sở hữu `Merchant`, membership/nhân viên, `Store`/`StoreVerification`, `Offer`/ảnh/dị nguyên và dữ liệu gói/thanh toán, cùng migration, fixture và test. Hưng sở hữu khám phá và yêu thích. Hiếu sở hữu xử lý đơn.

## L1. Merchant, chi nhánh và nhân viên

- Chủ cửa hàng vào **Cài đặt → Quản lý cửa hàng**, đọc các chi nhánh mình sở hữu qua `GET /me/store-cancellation-policies` và đặt hạn người mua được hủy qua `PUT /stores/:storeId/cancellation-policy`. Số phút được tính lùi từ đầu khung nhận, mặc định 30 nếu chi nhánh chưa có giá trị. Đơn mới lưu hạn riêng ở thời điểm đặt.

**File.** App `src/features/merchant/{screens,api}/`. Backend `src/merchants/{merchants.controller.ts,merchants.service.ts,stores.controller.ts,staff.controller.ts,repositories/merchant.repository.ts}`, `test/integration/merchants/multi-branch.spec.ts`, `test/e2e/merchants/merchants.e2e-spec.ts`.

- [ ] Tài khoản đủ điều kiện vào **Cài đặt → Đăng ký cửa hàng** và gọi `POST /merchants` để mở merchant và nhận quyền owner. Dùng `GET /auth/me` qua session của Hưng để nạp lại role sau tạo. Để app tìm lại merchant khi mở lại, bổ sung `GET /merchants` có auth nếu chưa có tương đương. Response danh sách gồm merchant ID/tên và membership đang hoạt động của chính người gọi. Test owner/manager/staff và user ngoài tổ chức.
- [ ] Hiển thị hồ sơ merchant và thao tác gửi qua `POST /merchants/:merchantId/verifications` theo trạng thái API hiện có. Dùng `GET|POST /merchants/:merchantId/stores`, `PATCH /stores/:storeId`, `POST /stores/:storeId/verifications` cho chi nhánh. Có danh sách, form địa chỉ, giờ mở cửa, logo/cover qua upload của Hưng, trạng thái chờ duyệt và lý do từ server. Việc gửi hồ sơ merchant và việc duyệt chi nhánh là hai nghiệp vụ riêng.
- [ ] Luồng mở bán gồm tạo merchant → nộp và được duyệt gói → tạo chi nhánh → nộp và được duyệt hồ sơ chi nhánh → đăng offer. Khi chưa đủ điều kiện tạo chi nhánh, hiển thị bước cần hoàn thành và đường dẫn tới màn gói; xử lý thêm `PLAN_LIMIT_REACHED` khi dữ liệu trên máy đã cũ. Dùng chung `merchantId`, `storeId` và trạng thái hồ sơ với hàng đợi duyệt trong L4.
- [ ] Dùng nhóm `/merchants/:merchantId/staff` cho mời, đổi vai trò, gán chi nhánh, thu hồi và chuyển owner. Dùng `POST /staff-invitations/accept` theo DTO và xử lý link mời qua hạ tầng linking của Hưng. Kiểm quyền theo `OWNER/MANAGER/STAFF`, membership và chi nhánh ở cả truy vấn và mutation. Test 401/403/404, tài khoản giữ `BUYER` sau tạo merchant và chủ sở hữu cuối không bị xóa hoặc chuyển quyền sai. Mở màn đơn của Hiếu bằng `storeId`.

## L2. Offer của chi nhánh

**File.** App `src/features/merchant/screens/{MerchantOffersScreen,EditOfferScreen}.tsx`, client ở `src/features/merchant/api/offers-api.ts`. Backend `src/offers/{merchant-offers.controller.ts,offers.service.ts,repositories/offer.repository.ts}`, `test/unit/offers/offers.service.spec.ts`.

- [ ] Dùng nhóm `/merchants/:merchantId/stores/:storeId/offers` cho tạo, sửa, publish, hủy. Bổ sung GET theo chi nhánh nếu chưa có endpoint phù hợp để liệt kê cả draft/scheduled, trả `items/nextCursor`. Form có ảnh, dị nguyên, giá gốc/giá cứu hộ VND nguyên, tồn, thời điểm bán và khung nhận. Server kiểm quyền với file ảnh và xác thực lại trước publish.
- [ ] Test chi nhánh chưa duyệt, gói hết hạn, staff ngoài chi nhánh, giá cứu hộ ≥ giá gốc, tồn ≤0, khung nhận sai và ảnh thiếu quyền. Sau publish/hủy, nạp lại danh sách quản lý/công khai. Đo danh sách dài bằng React Native DevTools hoặc React Profiler.

## L3. Gói đăng ký và duyệt thanh toán

**File.** App `src/features/subscriptions/api/subscriptions-api.ts`, `src/features/subscriptions/screens/{SubscriptionScreen,SubmitSubscriptionPaymentScreen,SubscriptionPaymentsScreen}.tsx`. Backend `src/subscriptions/{subscriptions.controller.ts,admin-subscriptions.controller.ts,subscriptions.service.ts,entitlement.service.ts,repositories/subscription.repository.ts}`, `test/e2e/subscriptions/subscriptions.e2e-spec.ts`, `test/integration/subscriptions/subscription-activation.spec.ts`.

- [ ] Merchant đọc `GET /subscription-plans`, `GET /merchants/:merchantId/subscription`, thanh toán thủ công và nộp qua `POST /merchants/:merchantId/subscription-payments`. Minh chứng private phải thuộc quyền nộp và dùng upload/download của Hưng. Hiển thị trạng thái đang chờ, đã duyệt hoặc bị từ chối cùng lý do và ngày hiệu lực.
- [ ] Tự làm màn admin gọi `GET /admin/subscription-payments` và `POST /admin/subscription-payments/:paymentId/review`. Kiểm tra `ADMIN` và quyền tệp, kích hoạt entitlement trong transaction và cập nhật UI theo kết quả server. Sau duyệt, merchant nạp lại gói và được mở tạo chi nhánh nếu còn hạn mức.
- [ ] Thêm màn tạo gói dùng `POST /admin/subscription-plans`. Kiểm quyền `ADMIN`, giá VND, thời hạn và giới hạn chi nhánh/nhân viên/offer theo DTO, cùng dữ liệu `SubscriptionPlan` sau tạo. Dùng cùng định nghĩa cho `GET /subscription-plans` và entitlement.
- [ ] Test chặn khi chưa có gói, nộp minh chứng, duyệt/từ chối, sai tổ chức/sai vai trò và duyệt lại trả 409. Kiểm ngày hiệu lực, hạn mức và việc phát `subscription.activated` theo contract của Hưng. Bảo đảm retry giữ một lần kích hoạt.

## L4. Duyệt chi nhánh và kiểm duyệt nội dung bán

Nối các màn duyệt chi nhánh, gói và kiểm duyệt vào khu Quản trị của Hưng, vào từ **Cài đặt → Mở quản trị**.

**File.** App `src/features/merchant/{api,screens}/` với `StoreVerificationQueueScreen` và màn quản lý merchant/cửa hàng/offer của admin. Backend `src/admin/{admin.controller.ts,admin.service.ts,admin-query.service.ts,repositories/admin.repository.ts}`, các phần tương ứng trong `src/merchants/` và `src/offers/`. Test `test/e2e/admin/` và `test/integration/admin/`.

- [ ] Hoàn thiện phía admin của hồ sơ nộp trong L1 qua `GET /admin/store-verifications` và `POST /admin/store-verifications/:id/review`. Tải giấy tờ private bằng signed URL của Hưng. Ghi quyết định và lý do từ DTO, cập nhật hồ sơ/chi nhánh và audit trong transaction, phản ánh kết quả sau khi merchant tải lại. Test 401/403, sai hồ sơ 404, hồ sơ đã duyệt trả 409 và merchant đúng chi nhánh mới thấy kết quả.
- [ ] Dùng `GET /admin/merchants`, `GET /admin/stores`, `PATCH /admin/stores/:id/status` và `PATCH /admin/offers/:id/status`. Bổ sung `GET /admin/offers` nếu thiếu, gồm offer ẩn, filter và cursor. Màn xác nhận target và lý do trước thay đổi, giữ dữ liệu nhập nếu lỗi. Test trạng thái và audit sau thay đổi, đồng thời bảo đảm catalog của Hưng loại tài nguyên bị ẩn.

## Bàn giao

- [ ] Tối thiểu 6 ca app bao phủ tạo merchant, quyền nhân viên/chi nhánh, offer bị chặn, nộp/dịch chuyển trạng thái thanh toán, duyệt chi nhánh và kiểm duyệt. Chạy test backend unit/integration/E2E/database của các luồng này.
- [ ] Chạy luồng merchant → nộp gói → admin duyệt → tạo/nộp chi nhánh → admin duyệt → đăng offer → catalog thấy offer. Xác minh offer đã ẩn biến mất khỏi catalog và `StoreOrders({ storeId })` mở đúng chi nhánh. Đo danh sách quản lý từ 200 dòng và ghi kết quả theo [cổng nghiệm thu](README.md#4-nghiệm-thu-tích-hợp).
