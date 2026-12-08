# 03. Lâm — Catalog, cửa hàng và gói đăng ký

> Cho coding agent. Bắt đầu sau commit nền của Hưng. Sở hữu màn public, màn merchant và màn admin duyệt thanh toán cùng API tương ứng.

**Mục tiêu.** Khách khám phá suất ăn. Merchant tạo tổ chức, thanh toán gói, mở chi nhánh và quản lý offer. Quản trị viên duyệt khoản thanh toán gói ngay trong app.

**Kiến trúc và công nghệ.** React Native + TanStack Query + component nền. NestJS modules `merchants`, `offers` và `subscriptions` với RBAC và Prisma. [Phạm vi và hợp đồng chung](README.md).

**Phạm vi sở hữu.** App `src/features/{catalog,merchant,subscriptions}/`. Backend `src/{merchants,offers,subscriptions}/` và test tương ứng. Hiếu sở hữu màn xử lý đơn của cửa hàng. Dương sở hữu tác vụ duyệt hồ sơ chi nhánh từ app admin đến API.

## L1. Catalog và yêu thích

**File.** App `src/features/catalog/api/catalog-api.ts`, `src/features/catalog/screens/{ExploreScreen,OfferDetailScreen,StoreDetailScreen,FavoritesScreen}.tsx`, `src/features/catalog/__tests__/`. Backend `src/offers/{offers.controller.ts,offer-search.service.ts,favorites.controller.ts}`, `test/integration/offers/offer-search.spec.ts`, `test/e2e/offers/offers.e2e-spec.ts`.

- [ ] Làm danh sách với `GET /offers`, chi tiết bằng `GET /offers/:offerId` và cửa hàng qua `GET /stores`, `GET /stores/:storeId`. Chốt query typed và OpenAPI theo DTO: `query`, `city`, `minPriceVnd`, `maxPriceVnd`, `latitude`, `longitude`, `radiusKm`, `excludeAllergenIds`, `cursor`, `limit` (mặc định 20, tối đa 100). Debounce và tải thêm qua `nextCursor`, có loading/empty/error. Chỉ trả dữ liệu công khai theo chính sách backend; test draft, đã xóa hoặc bị ẩn không xuất hiện ở danh sách hay chi tiết.
- [ ] Dùng typed route params để giữ bộ lọc khi quay lại và chức năng Share của hệ điều hành để chia sẻ bộ lọc hoặc chi tiết offer qua deep link đã đăng ký. Link chỉ mang bộ lọc công khai, danh sách dị nguyên chọn và ID offer khi cần; vị trí GPS chính xác chỉ dùng khi được cấp quyền và không đưa vào link. Khi từ chối GPS vẫn tìm bằng thành phố/từ khóa. Test mở link phục hồi bộ lọc và loại giá trị sai.
- [ ] Dùng `GET|POST /me/favorites`, `DELETE /me/favorites/:favoriteId`. Giữ cơ chế chủ tài nguyên và kiểm `BUYER` cho thao tác yêu thích. Target gồm đúng một `offerId` hoặc `storeId`. Catalog gửi `offerId` sang màn của Hiếu và `storeId` sang màn review của Dương.
- [ ] Test khách xem được chi tiết, nút đặt/yêu thích hướng sang đăng nhập, lọc async, cursor ổn định, favorite thuộc user hiện tại và target không công khai trả 404. Đo danh sách ≥200 offer lúc lọc/cuộn bằng dữ liệu seed hoặc fixture test. Chỉ giữ memoization đã đo được lợi ích.

## L2. Merchant, chi nhánh và nhân viên

**File.** App `src/features/merchant/{screens,api}/`. Backend `src/merchants/{merchants.controller.ts,merchants.service.ts,stores.controller.ts,staff.controller.ts,repositories/merchant.repository.ts}`, `test/integration/merchants/multi-branch.spec.ts`, `test/e2e/merchants/merchants.e2e-spec.ts`.

- [ ] `POST /merchants` cho tài khoản đủ điều kiện mở merchant và nhận quyền owner. Dùng `GET /auth/me` qua session của Hưng để nạp lại role sau tạo. Để app tìm lại merchant khi mở lại, bổ sung `GET /merchants` có auth nếu chưa có tương đương. Response danh sách gồm merchant ID/tên và membership đang hoạt động của chính người gọi. Test owner/manager/staff và user ngoài tổ chức.
- [ ] Hiển thị hồ sơ merchant và thao tác gửi qua `POST /merchants/:merchantId/verifications` theo trạng thái API hiện có. Dùng `GET|POST /merchants/:merchantId/stores`, `PATCH /stores/:storeId`, `POST /stores/:storeId/verifications` cho chi nhánh. Có danh sách, form địa chỉ, giờ mở cửa, logo/cover qua upload của Hưng, trạng thái chờ duyệt và lý do từ server. Việc gửi hồ sơ merchant và việc duyệt chi nhánh là hai nghiệp vụ riêng.
- [ ] Luồng mở bán gồm tạo merchant → nộp và được duyệt gói → tạo chi nhánh → nộp và được duyệt hồ sơ chi nhánh → đăng offer. Khi chưa đủ điều kiện tạo chi nhánh, hiển thị bước cần hoàn thành và đường dẫn tới màn gói; xử lý thêm `PLAN_LIMIT_REACHED` khi dữ liệu trên máy đã cũ. Chốt `merchantId`, `storeId` và trạng thái hàng đợi chi nhánh với Dương.
- [ ] Dùng nhóm `/merchants/:merchantId/staff` cho mời, đổi vai trò, gán chi nhánh, thu hồi và chuyển owner. Dùng `POST /staff-invitations/accept` theo DTO và xử lý link mời qua hạ tầng linking của Hưng. Kiểm quyền theo `OWNER/MANAGER/STAFF`, membership và chi nhánh ở cả truy vấn và mutation. Test 401/403/404, tài khoản giữ `BUYER` sau tạo merchant và chủ sở hữu cuối không bị xóa hoặc chuyển quyền sai. Mở màn đơn của Hiếu bằng `storeId`.

## L3. Offer của chi nhánh

**File.** App `src/features/merchant/screens/{MerchantOffersScreen,EditOfferScreen}.tsx`, client ở `src/features/merchant/api/offers-api.ts`. Backend `src/offers/{merchant-offers.controller.ts,offers.service.ts,repositories/offer.repository.ts}`, `test/unit/offers/offers.service.spec.ts`.

- [ ] Dùng nhóm `/merchants/:merchantId/stores/:storeId/offers` cho tạo, sửa, publish, hủy. Bổ sung GET theo chi nhánh nếu chưa có endpoint phù hợp để liệt kê cả draft/scheduled, trả `items/nextCursor`. Form có ảnh, dị nguyên, giá gốc/giá cứu hộ VND nguyên, tồn, thời điểm bán và khung nhận. Server kiểm quyền với file ảnh và xác thực lại trước publish.
- [ ] Test chi nhánh chưa duyệt, gói hết hạn, staff ngoài chi nhánh, giá cứu hộ ≥ giá gốc, tồn ≤0, khung nhận sai và ảnh thiếu quyền. Sau publish/hủy, nạp lại danh sách quản lý/công khai. Đo danh sách dài bằng React Native DevTools hoặc React Profiler.

## L4. Gói đăng ký và duyệt thanh toán

**File.** App `src/features/subscriptions/api/subscriptions-api.ts`, `src/features/subscriptions/screens/{SubscriptionScreen,SubmitSubscriptionPaymentScreen,SubscriptionPaymentsScreen}.tsx`. Backend `src/subscriptions/{subscriptions.controller.ts,admin-subscriptions.controller.ts,subscriptions.service.ts,entitlement.service.ts,repositories/subscription.repository.ts}`, `test/e2e/subscriptions/subscriptions.e2e-spec.ts`, `test/integration/subscriptions/subscription-activation.spec.ts`.

- [ ] Merchant đọc `GET /subscription-plans`, `GET /merchants/:merchantId/subscription`, thanh toán thủ công và nộp qua `POST /merchants/:merchantId/subscription-payments`. Minh chứng private phải thuộc quyền nộp và dùng upload/download của Hưng. Hiển thị trạng thái đang chờ, đã duyệt hoặc bị từ chối cùng lý do và ngày hiệu lực.
- [ ] Tự làm màn admin gọi `GET /admin/subscription-payments` và `POST /admin/subscription-payments/:paymentId/review`. Kiểm tra `ADMIN` và quyền tệp, kích hoạt entitlement trong transaction và cập nhật UI theo kết quả server. Sau duyệt, merchant nạp lại gói và được mở tạo chi nhánh nếu còn hạn mức.
- [ ] Test màn chặn khi chưa có gói, nộp minh chứng, duyệt/từ chối, sai vai trò, sai tổ chức và duyệt lại trả 409 mà không kích hoạt lặp. Kiểm ngày hiệu lực và giới hạn chi nhánh, nhân viên, offer theo gói. Tối thiểu 4 case app, chạy test module và luồng thật merchant → gói → chi nhánh → offer. Ghi output và commit theo task.
