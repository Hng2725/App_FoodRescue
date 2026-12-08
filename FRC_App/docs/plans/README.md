# Kế hoạch triển khai FoodRescue Campus Mobile

FoodRescue Campus là app React Native cho Android và iOS để tìm, đặt và đến nhận suất ăn còn tốt. Cửa hàng đăng suất và xử lý đơn. Quản trị viên duyệt hồ sơ cửa hàng, duyệt thanh toán gói và xử lý vi phạm. Toàn bộ luồng nghiệp vụ chạy qua NestJS REST `/api/v1` và PostgreSQL. Chỉ triển khai dưới `FRC_App/` và `BackEndFRC/`.

## 1. Giao việc theo chức năng

Mỗi hàng là một phạm vi sở hữu từ màn hình app, client tích hợp API, hợp đồng HTTP, nghiệp vụ, dữ liệu đến test. Mỗi owner tự hoàn thiện cả hai đầu của chức năng mình nhận.

| Thứ tự | Owner và kế hoạch | Chức năng trọn luồng | Module NestJS |
| --- | --- | --- | --- |
| 1 | [Hưng](01-Hung-Mobile-Foundation.md) | Nền giao diện và điều hướng, xác thực, hồ sơ chung, upload/download | `auth`, `access`, `users`, `files` và hạ tầng chung |
| 2 | [Hiếu](02-Hieu-Cart-Orders.md) | Giỏ, đặt và theo dõi đơn, hủy đơn, mã nhận món, màn xử lý đơn của cửa hàng | `carts`, `orders`, tương thích tối thiểu ở `students` |
| 2 | [Lâm](03-Lam-Catalog-Merchant.md) | Catalog công khai, yêu thích, merchant/chi nhánh/nhân viên, offer, gói và duyệt thanh toán gói trong app admin | `merchants`, `offers`, `subscriptions` gồm `/admin/subscription-payments` |
| 2 | [Dương](04-Duong-Trust-Admin.md) | Đánh giá, báo cáo, thông báo, duyệt hồ sơ chi nhánh, kiểm duyệt, tạo gói dịch vụ, cấu hình và audit | `engagement`, `notifications`, `realtime`, `admin` |

### Thứ tự bàn giao

1. **Hưng làm trước.** Bàn giao commit app có UI nền, navigator theo vai trò, client typed, quản lý phiên, màn hình xác thực và ít nhất một luồng đọc API thật. Chạy được Android với backend local. Ghi lệnh setup, đường dẫn API, test và cách đăng ký thêm màn hình trong plan của Hưng.
2. **Hiếu, Lâm, Dương bắt đầu trên commit nền.** Hiếu và Lâm chốt dữ liệu cần từ catalog để thêm vào giỏ. Lâm và Dương chốt trạng thái hồ sơ chi nhánh để giao diện merchant phản ánh kết quả duyệt. Lâm tự làm từ endpoint duyệt thanh toán gói đến màn hình admin của chính luồng đó.
3. **Hiếu chốt hợp đồng đơn trước tích hợp của Dương.** Cả hai phối hợp một lần đổi Prisma `Order.buyerId` và các call site chịu ảnh hưởng để typecheck trên commit tích hợp. Dương cập nhật review/report, notification và outbox theo hợp đồng đó. Hưng tổng hợp đăng ký route, dependency hoặc schema OpenAPI nếu các nhánh đụng file chung.
4. **Tích hợp theo luồng thật.** Dùng dữ liệu seed chạy mua → xử lý ở đúng chi nhánh → nhận món → review/notification. Chạy thêm onboarding merchant từ tạo tài khoản đến đăng offer. Mỗi thay đổi đã kiểm tra được commit theo tính năng, trong repo tương ứng.

## 2. Cấu trúc mã đích

```text
FRC_App/
├── App.tsx                         # Entry point, chuyển vào src/app
├── android/ và ios/                # Cấu hình native
├── src/
│   ├── app/
│   │   ├── AppRoot.tsx
│   │   ├── providers/              # Safe area, theme, query client, session bootstrap
│   │   └── navigation/             # Root, auth, buyer, merchant, admin; route params
│   ├── features/
│   │   ├── auth/ và account/        # Hưng
│   │   ├── cart/ và orders/         # Hiếu, gồm màn xử lý đơn cửa hàng
│   │   ├── catalog/ và merchant/    # Lâm
│   │   ├── subscriptions/          # Lâm, gồm màn duyệt thanh toán gói
│   │   ├── engagement/             # Dương
│   │   ├── notifications/          # Dương
│   │   └── admin/                  # Dương
│   └── shared/
│       ├── api/                    # Request, envelope, generated types
│       ├── config/                 # URL/cấu hình có thể công khai trong bundle
│       ├── files/                  # Upload/download dùng lại
│       ├── hooks/                  # Hook generic dùng chung
│       ├── session/                # Zustand, secure storage
│       ├── theme/                  # Token giao diện, ThemeProvider
│       └── ui/                     # Thành phần native dùng chung
└── __tests__/                      # Smoke test lắp ghép app

BackEndFRC/
├── src/<module>/
│   ├── *.module.ts
│   ├── *.controller.ts             # Route, Guard, DTO, Swagger
│   ├── *.service.ts                # Nghiệp vụ
│   ├── dto/ và contracts/
│   └── repositories/             # Prisma, transaction và truy vấn theo phạm vi
├── prisma/schema.prisma và prisma/migrations/
└── test/{unit,integration,e2e,contract,database}/
```

Mỗi feature tạo `screens/`, `api/`, `components/`, `hooks/` hoặc `__tests__/` khi có mã tương ứng. `app` lắp ghép feature, mỗi feature dùng `shared`, và `shared` độc lập với feature. Trao đổi qua typed route params hoặc các export công khai. Test đặt gần mã được kiểm thử, với smoke test toàn app ở `__tests__/`. Dùng React Native CLI và React Navigation. Dùng TanStack Query cho dữ liệu server, Zustand cho session/UI cục bộ và Context cho theme. Cache giỏ hàng lấy server làm chuẩn.

## 3. Hợp đồng và ranh giới

- **Danh tính.** Khách xem catalog công khai. Tài khoản `ACTIVE`, đã xác minh email và có `BUYER` được mua, kể cả người dùng email ngoài trường hoặc tài khoản có thêm `MERCHANT`/`ADMIN`. Giữ dữ liệu hồ sơ sinh viên cũ. Quyền mua dựa vào trạng thái tài khoản, email và role, dùng cùng tiêu chí ở app và API. Backend đã có migration và logic cấp `BUYER`; Hiếu còn phải cập nhật guard/owner của giỏ và đơn.
- **Phạm vi cửa hàng.** `MERCHANT` dùng membership còn hiệu lực và phạm vi chi nhánh. Vai trò chọn trên app chỉ đổi điều hướng. `ADMIN` được backend kiểm tra riêng. Giữ transaction cho checkout, chuyển trạng thái, gửi event và các thao tác có thể bị retry.
- **REST.** Dùng URL gốc theo môi trường và prefix `/api/v1`. API trả `{ data, meta: { requestId } }` hoặc `{ error: { code, message, details? }, meta: { requestId } }`. Danh sách cursor dùng `data.items` và `data.nextCursor` theo endpoint. Đọc DTO/Swagger của chính endpoint và giữ tương thích khi bổ sung phân trang. Thời gian ISO 8601 UTC, tiền nguyên VND.
- **Catalog → giỏ.** Lâm cung cấp `offerId`, `storeId`, giá VND, tồn và khung nhận từ API công khai. Catalog điều hướng sang luồng giỏ bằng `offerId`; Hiếu gọi API giỏ để kiểm tra và trả dữ liệu có thẩm quyền. `GET /offers` phục vụ khách.
- **Đơn cửa hàng.** Hiếu sở hữu `/stores/:storeId/orders` cùng toàn bộ màn xử lý đơn. Navigator merchant mở màn bằng `storeId` mà Lâm đã chọn. Hiếu chốt `buyerId`, `OrderStatus` và event payload cho Dương.
- **Duyệt và tệp.** Lâm sở hữu nộp hồ sơ chi nhánh, Dương sở hữu tác vụ duyệt hồ sơ chi nhánh từ app admin đến API. Lâm sở hữu cả nộp lẫn duyệt thanh toán gói. Dùng upload chung của Hưng và URL ký ngắn hạn cho tài liệu private.
- **Cấu hình gói.** Dương sở hữu màn và API admin tạo định nghĩa gói/cấu hình hệ thống. Lâm dùng định nghĩa gói và entitlement khi bán gói, duyệt thanh toán và áp dụng giới hạn. Thống nhất DTO về thời hạn và giới hạn chi nhánh, nhân viên, offer trước khi tích hợp.
- **Cấu hình và Git.** Giá trị trong app bundle phải có thể công khai. Secret, thông tin DB và credential dịch vụ nằm ở backend. Giữ metadata Git riêng của app, dùng `git -C FRC_App` cho app và Git root cho backend. Mỗi owner stage đường dẫn được giao.

## 4. Nghiệm thu tích hợp

- App chạy `npm run typecheck`, `npm run lint`, `npm test -- --runInBand` và `npm test -- --coverage --runInBand` sau khi Hưng bổ sung script còn thiếu. Mục tiêu ít nhất 18 test app, lần lượt Hưng 4, Hiếu 6, Lâm 4, Dương 4. Coverage statements của logic app ít nhất 50% trên API/session, hook nghiệp vụ và logic thuần. Chạy Android trên máy ảo/thiết bị và xác minh iOS trên macOS có Xcode.
- Backend chạy `npm run typecheck`, `npm run lint`, `npm run build`, `npm run test:all` với PostgreSQL test riêng và `npm run openapi:export` khi đổi hợp đồng. Chỉ ghi đạt sau khi đã chạy lệnh.
- Chứng minh checkout với email đã xác minh, merchant có thêm `BUYER`, hai người tranh suất cuối, retry cùng khóa, và người ngoài không xem/hủy/đánh giá đơn. Đối chiếu log migration và event cũ.
- Xác minh phép thử từ chối khách, sai role, sai chi nhánh và tài nguyên private. Ghi màn hình, thiết bị, bước tái hiện và kết quả thực tế.
- Dùng `FlatList`/danh sách ảo hóa và cursor cho dữ liệu lớn. Đo một danh sách ít nhất 200 dòng với cùng thiết bị và dữ liệu trước/sau tối ưu. Lưu ảnh React Native DevTools Performance/React Profiler cùng các bước đo ở thư mục của app, hoặc ghi rõ phép đo đang thiếu.

## 5. Đối chiếu bốn bản phân công trước đây

| Tài liệu gốc | Công việc tương ứng trong app |
| --- | --- |
| [Hưng — Xác thực và nền](../../../reports/plans/01-Hung-Auth-Foundation.md) | H1–H4. Shell, xác thực, hồ sơ, upload, kiểu API và quyền buyer. App dùng secure storage, màn lỗi/đích rỗng, header và deep link. |
| [Hiếu — Người mua và đơn hàng](../../../reports/plans/02-Hieu-Buyer-Order.md) | Hiếu I1–I3 làm giỏ, checkout, đơn và vận hành đơn tại cửa hàng. Lâm L1 phụ trách trọn luồng khám phá, chia sẻ bộ lọc và yêu thích. |
| [Lâm — Cửa hàng, offer và gói](../../../reports/plans/03-Lam-Merchant-Catalog.md) | Lâm L1–L4 làm catalog, onboarding, nhân viên, offer và thanh toán gói. Hiếu I3 sở hữu màn và API đơn cửa hàng. |
| [Dương — Đánh giá, báo cáo và quản trị](../../../reports/plans/04-Duong-Trust-Admin.md) | Dương D1–D3 làm review, report, dashboard, kiểm duyệt, cấu hình, audit và thông báo. Lâm L4 sở hữu màn và API duyệt thanh toán gói. |

Tài liệu kỹ thuật về [luồng xác thực React Navigation](https://reactnavigation.org/docs/auth-flow/), [lưu trữ nhạy cảm](https://reactnative.dev/docs/security) và [kiểm thử React Native](https://reactnative.dev/docs/testing-overview).
