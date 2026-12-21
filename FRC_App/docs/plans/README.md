# Kế hoạch triển khai FoodRescue Campus Mobile

FoodRescue Campus là app React Native cho Android và iOS để tìm, đặt và đến nhận suất ăn còn tốt. Cửa hàng đăng suất và xử lý đơn. Quản trị viên xử lý các bước duyệt và kiểm duyệt ngay trong app. Nghiệp vụ chạy qua NestJS REST `/api/v1` và PostgreSQL. Mã triển khai nằm trong `FRC_App/` và `BackEndFRC/`.

## 1. Phân công cho ba người

Mỗi người sở hữu trọn luồng được giao, từ màn hình và client API React Native đến endpoint, DTO, quyền, nghiệp vụ, Prisma/PostgreSQL, migration, seed/fixture, kiểm thử và tích hợp đi cùng. Một luồng có thể có màn ở nhiều vai trò.

| Thứ tự | Người phụ trách | Luồng trọn chức năng | App, API và dữ liệu chính |
| --- | --- | --- | --- |
| 1 | [Hưng](01-Hung-Mobile-Foundation.md) | Nền, khám phá và yêu thích, tài khoản/hồ sơ/tệp, thông báo, điều hành app | `auth`, `access`, `users`, `files`, `notifications`, `realtime`. API catalog công khai và favorites. Admin dashboard, tài khoản, cấu hình và audit. |
| 2 | [Hiếu](02-Hieu-Cart-Orders.md) | Giỏ, checkout, xử lý đơn ở chi nhánh, đánh giá sau khi nhận, báo cáo và xử lý báo cáo | `carts`, `orders`, `engagement`, `/admin/reports`. Dữ liệu giỏ, đơn, lịch sử, đánh giá và báo cáo. |
| 2 | [Lâm](03-Lam-Catalog-Merchant.md) | Vận hành cửa hàng và mở bán, gồm gói, thanh toán, duyệt chi nhánh và kiểm duyệt nội dung bán | `offers`, `merchants`, `subscriptions`. Admin duyệt chi nhánh/thanh toán, tạo gói và quản lý tài nguyên bán. |

### Thứ tự bàn giao

1. **Hưng bàn giao nền trước.** Chạy Android với backend local, thử đăng nhập và đọc danh sách thật. Ghi commit nền, lệnh chạy, route, API client, theme và cách sinh kiểu. Sau mốc này, Hưng hoàn thiện khám phá, yêu thích, thông báo và trang quản trị.
2. **Hiếu và Lâm làm song song trên commit nền.** Hưng chốt `offerId`/`storeId` từ khám phá cho Hiếu. Lâm chuyển `storeId` từ quản lý chi nhánh sang màn đơn cửa hàng. Hiếu chốt `orderId`/`buyerId`/`OrderStatus` và event đơn cho Hưng, đồng thời cung cấp điểm mở danh sách đánh giá từ trang cửa hàng.
3. **Tích hợp theo luồng.** Chạy khám phá → giỏ → đặt → xử lý đúng chi nhánh → nhận → đánh giá/báo cáo. Chạy thêm tạo merchant → nộp và duyệt gói → tạo, nộp và duyệt chi nhánh → đăng offer. Xác minh thông báo theo phiên và số liệu quản trị từ API thật.

## 2. Cấu trúc mã

```text
FRC_App/
├── App.tsx
├── android/ và ios/                    # Native
├── src/
│   ├── app/                            # Root, providers và navigation chung
│   ├── features/
│   │   ├── auth/, account/             # Hưng
│   │   ├── discovery/, notifications/  # Hưng
│   │   ├── admin/                      # Shell và dashboard/settings/audit/users của Hưng
│   │   ├── cart/, orders/, engagement/ # Hiếu, gồm màn admin xử lý báo cáo
│   │   ├── merchant/                   # Lâm, gồm màn admin duyệt/kiểm duyệt cửa hàng
│   │   └── subscriptions/              # Lâm, gồm màn admin tạo gói và duyệt thanh toán
│   └── shared/                         # API, config, files, hooks, session, theme, UI
└── __tests__/                          # Smoke test tích hợp app

BackEndFRC/
├── src/<module>/                       # Controller, DTO, Service, Repository
├── prisma/schema.prisma
├── prisma/migrations/
└── test/{unit,integration,e2e,contract,database}/
```

Dùng `screens/`, `api/`, `components/` và `hooks/` trong feature khi có mã tương ứng. `app` lắp ghép feature, feature dùng `shared` và trao đổi qua route typed hoặc export công khai. Dùng TanStack Query cho server state (gồm giỏ), Zustand cho session/UI cục bộ và Context cho theme. Đặt test gần mã hoặc trong thư mục suite hiện có.

## 3. Hợp đồng và bàn giao giữa các luồng

- **Phiên và quyền.** Khách đọc catalog công khai. Tài khoản `ACTIVE`, đã xác minh email và có `BUYER` được mua, kể cả người dùng email ngoài trường hoặc có thêm `MERCHANT`/`ADMIN`. Giữ hồ sơ sinh viên cũ. Backend kiểm tra phiên, role, chủ tài nguyên và membership của đúng chi nhánh. Vai trò chọn trên app điều khiển điều hướng.
- **HTTP.** REST `/api/v1` trả `{ data, meta: { requestId } }` hoặc `{ error: { code, message, details? }, meta: { requestId } }`. Danh sách cursor dùng `data.items` và `data.nextCursor` theo endpoint. Ghi thời gian ISO 8601 UTC, tiền nguyên VND. Đọc DTO/Swagger hiện có trước khi đổi hợp đồng.
- **Catalog → đơn → đánh giá.** Hưng đọc `offerId`, `storeId`, tồn, giá và khung nhận từ catalog do dữ liệu mở bán của Lâm cung cấp. Hiếu dùng API giỏ và checkout để kiểm lại điều kiện, cung cấp route `StoreOrders({ storeId })` cho merchant và `StoreReviews({ storeId })` cho catalog. Hiếu sở hữu quyền đánh giá theo chủ đơn và kết quả `COMPLETED`.
- **Đơn → thông báo.** Hiếu phát `order.created` và `order.status.updated` cùng transaction của đơn, payload mới có `orderId`, `storeId`, `buyerId` và `from`/`to` với event đổi trạng thái. Hưng xử lý delivery, tiếp tục đọc event cũ có `studentId`. Lâm phát event nghiệp vụ mở bán/gói theo hợp đồng đã dùng trong backend nếu luồng có thông báo. REST giữ dữ liệu có thẩm quyền.
- **Admin theo nghiệp vụ.** Hưng sở hữu shell, dashboard, tài khoản, cấu hình hệ thống và audit. Hiếu làm cả khâu gửi lẫn xử lý báo cáo. Lâm làm cả khâu nộp lẫn duyệt hồ sơ chi nhánh và thanh toán gói, tạo định nghĩa gói và kiểm duyệt cửa hàng/offer. Hưng cung cấp API client, quyền admin, audit và upload/download dùng chung. Các quyết định gọi lại nghiệp vụ của tài nguyên tương ứng khi cần đổi trạng thái, giữ hiệu ứng của quyết định và audit nhất quán trong transaction.
- **Điều hướng.** Thanh dưới của app có Khám phá, Giỏ, Đơn, Tài khoản và Cài đặt. Tài khoản chứa hồ sơ và đăng xuất. Cài đặt mở Thông báo, Yêu thích, Đăng ký cửa hàng, Quản lý cửa hàng và Mở quản trị theo quyền của tài khoản. Thanh dưới của Quản trị có Tổng quan, Tài khoản, Cấu hình và Nhật ký. Các màn nghiệp vụ admin của Hiếu và Lâm dùng điểm mở trong khu Quản trị theo shell của Hưng.
- **Hạn người mua được hủy.** Lâm sở hữu cấu hình của chủ cửa hàng theo chi nhánh tại **Cài đặt → Quản lý cửa hàng**. Hiếu dùng `buyerCancellationDeadlineAt` lưu lúc checkout để hiển thị và kiểm tra khi người mua bấm hủy. Cấu hình mới áp dụng cho đơn đặt sau đó.
- **Prisma và file chung.** Mỗi người cập nhật model, migration, fixture và test cho luồng của mình. Phối hợp khi cùng sửa `schema.prisma`, seed, `admin.controller.ts`, `admin.service.ts` hoặc repository dùng chung. Hiếu đổi `Order.buyerId` trong cùng đợt với các call site đọc đơn, giữ cột vật lý `studentId`. Sau khi tích hợp, chạy Prisma validate/generate và migration trên PostgreSQL test. Hưng điều phối navigation, `app.module.ts`, cấu hình chung và sinh lại OpenAPI/types. Dùng signed URL ngắn hạn cho tài liệu private, secret nằm ở backend.

## 4. Nghiệm thu tích hợp

- Mỗi người bàn giao tối thiểu 6 ca Jest/React Native Testing Library theo luồng mình phụ trách. Toàn app tối thiểu 18 ca, coverage statements của logic ít nhất 50%. Chạy `npm run typecheck`, `npm run lint`, `npm.cmd test -- --runInBand` và `npm.cmd test -- --coverage --runInBand`.
- Backend chạy `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:all` với PostgreSQL test riêng. Khi đổi hợp đồng chạy `npm run openapi:export` ở backend rồi `npm run api:types` ở app.
- Kiểm tra email ngoài trường, merchant có thêm `BUYER`, hai người tranh suất cuối, retry cùng khóa và người ngoài không xem/hủy/đánh giá đơn. Kiểm tra sai vai trò, sai chi nhánh, truy cập tệp riêng tư, quyết định admin lặp và tương thích dữ liệu/event cũ.
- Smoke test Android, kiểm tra iOS khi có macOS và Xcode. Đo danh sách ít nhất 200 dòng trên cùng thiết bị và bộ dữ liệu trước/sau tối ưu. Dùng `FlatList` và phân trang cursor cho danh sách dài. Ghi lệnh, môi trường, dữ liệu và kết quả thực tế trong tài liệu kiểm thử của app.

Tham chiếu [đề bài gốc](../../../reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf) mục 1, 2 và 4, [cách chạy app và tài khoản demo](../../README.md#tài-khoản-demo) và [cách chạy backend local](../../../README.md#chạy-backend-cục-bộ).
