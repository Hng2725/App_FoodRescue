# FoodRescue Campus — hướng dẫn chung cho coding agent

## Phạm vi và tài liệu triển khai

- Sản phẩm là app React Native cho Android và iOS trong `FRC_App/`, dùng API NestJS trong `BackEndFRC/`. Các chức năng cho khách, người mua, merchant và admin đều được triển khai trong app.
- Bắt đầu tại [kế hoạch mobile](FRC_App/docs/plans/README.md) và đọc đúng file phân công trước khi sửa. Hưng bàn giao nền trước, sau đó Hiếu, Lâm và Dương tích hợp theo hợp đồng chung. Các kế hoạch mô tả phần việc cần làm.
- Dùng [đề bài gốc](reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf) mục 1, 2 và 4 làm tham chiếu cho nghiệp vụ, kiểm thử và hiệu năng. Với app native, kiểm tra điều hướng, tiêu đề màn, xử lý lỗi và deep link. Giữ phạm vi bàn giao ở mã nguồn và bằng chứng kiểm thử/hiệu năng.
- Mã sản phẩm nằm trong `FRC_App/` và `BackEndFRC/`. `FRC_App/` có Git riêng, backend dùng Git root của workspace. Commit theo người và tính năng, stage đúng file phụ trách ở mỗi repo. Giữ file môi trường và khóa dịch vụ khỏi Git.

## Sản phẩm và quyền

FoodRescue Campus giúp cửa hàng quanh khuôn viên bán phần ăn còn tốt với giá ưu đãi. Khách xem offer và cửa hàng công khai. Người có `BUYER`, đã xác minh email và có tài khoản đang hoạt động mới được mua. Email ngoài trường hợp lệ. Đăng ký mới bằng email hoặc Google cấp `BUYER`. Migration bổ sung `BUYER` cho tài khoản cũ, giữ vai trò và hồ sơ sinh viên legacy. Quyền mua độc lập với hồ sơ sinh viên.

| Hành động | Khách | BUYER | MERCHANT | ADMIN |
| --- | --- | --- | --- | --- |
| Xem offer/cửa hàng công khai | Có | Có | Có | Có |
| Xem/sửa hồ sơ của mình | Không | Có | Có | Có |
| Yêu thích, giỏ, đặt/xem/hủy/đánh giá đơn của mình | Không | Có | Có nếu có thêm `BUYER` | Có nếu có thêm `BUYER` |
| Quản lý chi nhánh/offer và xử lý đơn chi nhánh | Không | Không | Theo membership và chi nhánh | Theo quyền admin hiện có |
| Duyệt hồ sơ chi nhánh/gói, kiểm duyệt và cấu hình | Không | Không | Không | Có |

Điều hướng kiểm tra session và vai trò. Backend kiểm tra lại phiên, role, chủ tài nguyên và chi nhánh ở Guard và Service/Repository. Quyền merchant dựa trên membership `OWNER`/`MANAGER`/`STAFF` và phạm vi chi nhánh. Các thao tác có xác thực từ chối tài khoản đình chỉ, chưa xác minh hoặc đã mất phiên.

## Kiến trúc và hợp đồng

```text
FRC_App (React Native + TypeScript) → REST /api/v1 → BackEndFRC (NestJS) → Prisma → PostgreSQL
```

- App tổ chức theo feature trong `src/features/`, điều hướng/providers dưới `src/app/` và hạ tầng tái sử dụng ở `src/shared/`. TanStack Query quản lý dữ liệu từ server, gồm giỏ. Zustand quản lý session và UI cục bộ cần chia sẻ. Context giữ theme. Hưng cung cấp `FormField` dạng Compound Component, `useApiResource<T>` và `useDebouncedValue<T>`.
- Backend là modular monolith. `BackEndFRC/prisma/schema.prisma` và migrations là chuẩn lưu trữ. DTO kiểm input, Service xử lý nghiệp vụ, Repository đọc/ghi DB. Giữ ValidationPipe, Interceptor, Exception Filter và Swagger `/docs`, `/docs-json`. Sinh lại Prisma Client và OpenAPI khi thay đổi hợp đồng.
- Thành công trả `{ data, meta: { requestId } }`, lỗi trả `{ error: { code, message, details? }, meta: { requestId } }`. Danh sách dùng cursor trả `data.items` và `data.nextCursor` theo hợp đồng endpoint. Thời gian ISO 8601 UTC, tiền nguyên VND. Dùng dữ liệu thật qua API. Seed dành cho local/test theo mục đích tương ứng.
- JWT do NestJS cấp. App gửi Bearer, giữ access token trong bộ nhớ và refresh token trong Keychain/Keystore. Backend là thành phần truy cập DB và giữ các secret. Dùng signed URL ngắn hạn cho tệp riêng tư.
- Nghiệp vụ chính nối `User → Cart → Order → OrderItem → Offer → Store → Merchant`. Checkout giữ transaction cập nhật tồn có điều kiện, tính lại giá trên server, `Idempotency-Key` và máy trạng thái đơn. Ánh xạ `Order.buyerId` tới cột vật lý `studentId` để giữ dữ liệu. Event mới dùng `buyerId`, consumer đọc được event legacy có `studentId`.
- Merchant mở bán theo thứ tự tạo merchant → nộp minh chứng và được duyệt gói → tạo chi nhánh → gửi và được duyệt hồ sơ chi nhánh → tạo/đăng offer. UI hướng dẫn bước đang chặn và xử lý `PLAN_LIMIT_REACHED`.

## Phân công trọn chức năng

Mỗi owner làm màn hình, client API, endpoint, nghiệp vụ và test của chức năng được giao. Hưng điều phối file chung như app navigation, API client, `app.module.ts`, `bootstrap.ts`, schema xuất OpenAPI và package scripts.

| Owner | Phạm vi app và backend |
| --- | --- |
| [Hưng](FRC_App/docs/plans/01-Hung-Mobile-Foundation.md) | Nền UI và điều hướng, `auth`, `access`, `users`, `files`. Bàn giao trước cùng lệnh chạy và ví dụ gọi API. |
| [Hiếu](FRC_App/docs/plans/02-Hieu-Cart-Orders.md) | `carts`, `orders`, gồm màn và API xử lý đơn cửa hàng. Chốt `buyerId` và event đơn với Dương. |
| [Lâm](FRC_App/docs/plans/03-Lam-Catalog-Merchant.md) | `merchants`, `offers`, favorites và `subscriptions`, gồm màn và API duyệt thanh toán gói. |
| [Dương](FRC_App/docs/plans/04-Duong-Trust-Admin.md) | `engagement`, `admin`, `notifications`, outbox/realtime. Sở hữu luồng duyệt hồ sơ chi nhánh và màn cấu hình admin. |

## Kiểm thử và nghiệm thu

| Nhóm | Tiêu chí mobile |
| --- | --- |
| TypeScript | Strict ở app/API. Có generic, utility type và type guard đọc envelope. Chạy typecheck cả hai dự án. |
| React và pattern | Cấu trúc theo feature, hai hook generic và `FormField` dùng trong màn thật. |
| State | Zustand cho session/UI cục bộ, TanStack Query cho server state và Context cho theme. |
| Hiệu năng | Mount màn khi cần, `FlatList` và cursor cho danh sách dài. Đo danh sách ≥200 dòng, ghi thiết bị/dữ liệu và lưu ảnh trước/sau. Chỉ giữ memoization nếu có lợi ích đo được. |
| Kiểm thử | Jest + React Native Testing Library, tối thiểu 18 case app (Hưng 4, Hiếu 6, Lâm 4, Dương 4), coverage logic ≥50%. Backend chạy unit, integration, E2E, contract và database test. |
| Auth/RBAC | Test 401/403/404, chủ tài nguyên, chi nhánh và dữ liệu tài khoản khi chuyển phiên. |
| API | Kiểm DTO, Guard, transaction, envelope và 400/409 qua HTTP. |
| Điều hướng native | Header theo màn, điều hướng theo vai trò, safe area, lỗi và đích deep link không hợp lệ. Smoke test Android và iOS trong môi trường phù hợp. |

Cổng tích hợp bao gồm email ngoài trường đặt thành công, merchant có thêm `BUYER` mua được, người khác không xem/hủy/đánh giá đơn, tranh suất cuối chỉ tạo một đơn, retry không tạo trùng và dữ liệu/event cũ vẫn đọc được. Ghi lệnh, môi trường và kết quả thực tế trước khi đánh dấu đạt. Xem [README chạy local](README.md) và [cổng nghiệm thu chi tiết](FRC_App/docs/plans/README.md#4-nghiệm-thu-tích-hợp).
