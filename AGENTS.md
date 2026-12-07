# FoodRescue Campus — hướng dẫn chung cho coding agent

## Đọc trước khi làm

1. Đọc `reports/DeTai_BTL_CuoiKy_LTWNC_v2.pdf`, **mục 1, 2 và 4**. Mục 3 chỉ là đề gợi ý, không áp dụng. Đề tài tự chọn FoodRescue Campus đã được giảng viên duyệt và được nhóm xác nhận không trùng bài thực hành/ví dụ giỏ hàng trên lớp.
2. Đọc đúng file của người nhận việc trong `reports/plans/` trước khi sửa mã. Bốn file là kế hoạch triển khai, không phải mô tả những tính năng đã hoàn thành.
3. Đợt này chỉ làm **website**. `FRC_App/` là React Native làm sau; `FRC_App/sites/food-rescue-campus-demo/` là bản demo tĩnh để tham khảo giao diện, không phải website React + Vite. `FRC_Website/` hiện trống.
4. Không giao việc viết báo cáo cuối kỳ hoặc quay video demo. Vẫn phải thực hiện các yêu cầu **kiểm thử và hiệu năng** của mục 2 PDF.

## Sản phẩm và kiến trúc

FoodRescue Campus giúp cửa hàng quanh khuôn viên bán phần ăn còn tốt với giá ưu đãi để giảm lãng phí. **Người mua là mọi người**, không giới hạn sinh viên hoặc email trường. Khách chưa đăng nhập xem cửa hàng và món công khai; bất kỳ ai đăng ký, xác minh email và có tài khoản đang hoạt động đều có thể mua. Không có checkout khách. Hồ sơ/xác minh sinh viên cũ được giữ để không mất dữ liệu, nhưng không có màn hình tương ứng trong website và không quyết định quyền mua.

Kiến trúc B của PDF: React + Vite + React Router + TypeScript ở `FRC_Website/`; một NestJS REST API + Prisma + PostgreSQL ở `BackEndFRC/`. Frontend chỉ gọi `/api/v1`, không truy cập PostgreSQL trực tiếp. Không tách microservices theo tài liệu `reports/bao-cao-gioi-thieu-foodrescue-microservices.docx`; tài liệu đó mô tả kiến trúc mục tiêu cho việc khác. Auth của web là JWT do NestJS cấp, **không dùng Auth.js/Next.js**.

```
FRC_Website (SPA) -- /api/v1 --> BackEndFRC (NestJS) -- Prisma --> PostgreSQL
```

`BackEndFRC/prisma/schema.prisma` và migrations là nguồn chuẩn dữ liệu. `BackEndFRC/src/` chia theo module; DTO ở `dto/`, nghiệp vụ ở Service, truy cập DB ở Repository. `BackEndFRC/test/` có unit, integration, E2E và database tests. `BackEndFRC/src/bootstrap.ts` đã gắn `ValidationPipe`, Interceptor, Exception Filter; API có Swagger `/docs` và `/docs-json`. Success: `{ data, meta: { requestId, cursor? } }`; lỗi: `{ error: { code, message, details? }, meta: { requestId } }`. Thời gian ISO 8601 UTC; tiền là số nguyên VND. Giữ endpoint hiện có khi hợp lý, sửa/hoàn thiện theo hợp đồng; không thay cả module chỉ để đổi tên hiển thị.

## Đối chiếu mục 4 — đề tài tự chọn

| Điều kiện PDF | Thiết kế và cách chứng minh |
| --- | --- |
| Đủ 8 nhóm kỹ thuật chung | Bảng ở phần dưới giao từng yêu cầu và phép kiểm tra cụ thể. |
| Ít nhất 3 vai trò, tính cả khách | Khách, `BUYER`, `MERCHANT` và `ADMIN`. Tài khoản có thể có nhiều vai trò; chủ/manager/staff còn được giới hạn theo cửa hàng/chi nhánh. |
| Ít nhất 5 thực thể có quan hệ | `User → Cart → Order → OrderItem → Offer → Store → Merchant`; `Review` liên kết `Order`/`Store`, `Report` liên kết người gửi và đối tượng bị báo cáo. |
| Nghiệp vụ khó ngoài CRUD | Checkout cập nhật tồn có điều kiện trong transaction để không bán vượt số lượng; `Idempotency-Key` chống đơn trùng; máy trạng thái đơn và kiểm tra chủ đơn/chi nhánh ở server. |
| Không trùng bài thực hành | Đề tài đã được giảng viên duyệt theo xác nhận của nhóm. Giỏ chỉ là bước chuẩn bị đặt suất trong quy trình cứu hộ thực phẩm nhiều vai trò. |

## Vai trò và quyền tối thiểu

| Hành động | Khách | BUYER | MERCHANT | ADMIN |
| --- | --- | --- | --- | --- |
| Xem offer/cửa hàng công khai | Có | Có | Có | Có |
| Xem/sửa hồ sơ của chính mình | Không | Có | Có | Có |
| Yêu thích, giỏ, đặt/xem/hủy/đánh giá **đơn của mình** | Không | Có | Có nếu cũng có `BUYER` | Có nếu cũng có `BUYER` |
| Quản lý chi nhánh/offer và xử lý đơn của chi nhánh được giao | Không | Không | Theo membership và chi nhánh | Theo quyền admin hiện có |
| Duyệt cửa hàng/thanh toán, xử lý báo cáo và vi phạm | Không | Không | Không | Có |

`BUYER` là quyền mua; mỗi tài khoản hiện có được bổ sung quyền này bằng migration không xóa dữ liệu. Đăng ký mới, gồm tài khoản Google mới, nhận `BUYER`. Người bị đình chỉ/không còn phiên hợp lệ không được thực hiện thao tác có xác thực. FE ẩn/chặn route theo vai trò; Guard và Service/Repository **phải kiểm tra lại** quyền, chủ đơn và phạm vi chi nhánh. Không dùng `StudentProfile.verification` để chặn checkout.

## Hợp đồng chéo và quyền sở hữu

| Chủ sở hữu BE | Module/API | FE sử dụng từ người khác |
| --- | --- | --- |
| Hưng | `auth`, `access`, `users`, `files`; auth web, hồ sơ chung, upload/download; nền Swagger/OpenAPI | Cả nhóm dùng session, API client, upload và route guard. |
| Hiếu | `carts`, `orders` gồm `/orders` và `/stores/:storeId/orders`; chỉnh tương thích tối thiểu `students` khi đổi trường Order | Lâm dùng API đơn cửa hàng; Dương dùng `buyerId` và trạng thái đơn. |
| Lâm | `merchants`, `offers` gồm API offer/cửa hàng công khai và favorites, `subscriptions` **kể cả** `/admin/subscription-payments` | Hiếu dùng offer/favorites; Dương dùng API duyệt thanh toán. |
| Dương | `engagement`, `admin` (trừ API thanh toán của Lâm), `notifications` và outbox consumer | Dùng đơn của Hiếu, cửa hàng/offer của Lâm. |

Không đồng thời chỉnh cùng một module BE. `schema.prisma` là ngoại lệ có thứ tự: Hưng thêm `BUYER` trước; Hiếu sau đó ánh xạ `Order.buyerId` tới cột vật lý `studentId` hiện có bằng `@map`, giữ dữ liệu cũ. Các consumer của Dương cập nhật sau khi kiểu của Hiếu ổn định. Event mới phát `buyerId`; outbox vẫn đọc `studentId` của event cũ. Lâm sở hữu API duyệt thanh toán dù màn hình admin do Dương làm. `BackEndFRC/src/app.module.ts`, `bootstrap.ts`, package scripts và API client dùng chung do Hưng điều phối; người khác đề xuất thay đổi qua hợp đồng chung trước khi sửa.

Luồng merchant mới phải đúng thứ tự hiện có của backend: tạo merchant → nộp minh chứng và được admin duyệt gói (vì `createStore` kiểm giới hạn gói) → tạo chi nhánh → nộp và được duyệt chi nhánh → tạo/đăng offer. UI cần giải thích bước đang chặn thay vì cho gửi form sẽ luôn nhận `PLAN_LIMIT_REACHED`.

API web dùng prefix `/api/v1`; Vite dev proxy `/api` tới NestJS. Hưng cung cấp typed client đọc envelope và OpenAPI; hai custom hook generic `useApiResource<T>` và `useDebouncedValue<T>`; `FormField` dạng Compound Component (`FormField.Label`, `.Control`, `.Error`) dùng cho các form. Chọn Compound Component để label, control và lỗi dùng chung ngữ nghĩa truy cập nhưng mỗi màn hình vẫn ghép được kiểu input khác nhau. Frontend tổ chức theo `features/auth`, `features/buyer`, `features/merchant`, `features/trust-admin`, và `shared`. Zustand giữ session/giỏ; Context giữ theme. Route công khai, buyer, merchant, admin được lazy load; có error boundary/404 và `document.title` theo route. API và schema phải là dữ liệu thật; seed chỉ dành cho local/demo.

## Đối chiếu 8 nhóm kỹ thuật của mục 2

| Nhóm | Phụ trách và tiêu chí kiểm tra |
| --- | --- |
| 1. TypeScript | Hưng thiết lập `strict: true` cho FE và kiểu API chung; mỗi người giữ strict ở BE/FE, không dùng `any` nếu không có chú thích lý do. Có generic tự viết (`ApiSuccess<T>`/typed request), utility type (`Pick`/`Omit`/`Record`) và type guard `isApiFailure(unknown)`. Typecheck cả hai dự án. |
| 2. React & pattern | Hưng dựng cấu trúc theo feature, hai hook generic và `FormField` Compound Component; Hiếu/Lâm/Dương dùng chúng trong màn hình thật. Kiểm tra imports và tương tác UI. |
| 3. State | Hưng thiết lập Zustand session, Hiếu dùng Zustand cho trạng thái giỏ liên trang; `ThemeContext` chứa trạng thái ít đổi. Ghi lý do ngay trong `AGENTS.md`/README website: Zustand gọn cho session/giỏ, Context đủ cho theme. |
| 4. Hiệu năng | Hưng lazy load route; Hiếu/Lâm/Dương phân trang danh sách khi có thể đạt ≥200 dòng. Dùng `memo`/`useMemo`/`useCallback` ở chỗ đo được lợi ích; lưu ảnh Profiler hoặc Lighthouse trước/sau tối ưu cùng mã nguồn. |
| 5. Kiểm thử | Vitest + React Testing Library: Hưng ≥4, Hiếu ≥6, Lâm ≥4, Dương ≥4 case FE (tổng ≥18), gồm unit logic, tương tác và async mock API. Coverage thư mục logic chính của website ≥50%; BE giữ/bổ sung unit, integration, E2E theo module. |
| 6. Auth/RBAC | Hưng hoàn thiện đăng ký/đăng nhập JWT và route guard; Hiếu kiểm chủ đơn, Lâm kiểm membership/chi nhánh, Dương kiểm admin/chủ review. Test 401/403/404 và thao tác chéo tenant. |
| 7. Backend/API | Mỗi người giữ Module–Controller–Service/DI, DTO/ValidationPipe, status 400/401/403/404 và envelope lỗi chung; Hưng giữ ít nhất một Interceptor và một Exception Filter hoạt động. Test E2E HTTP. |
| 8. Render/SEO với kiến trúc B | Hưng làm lazy route, error page, 404 và title động; các owner cung cấp title cho màn hình của mình. Không áp dụng SSR/SSG/ISR, `loading.tsx`, sitemap hay Metadata API dành cho Next.js. |

Yêu cầu khác của mục 2: Git commit theo tính năng và theo người; `.env.example` cho website/backend, không commit secret; giao diện dùng được trên điện thoại. Repo gốc hiện chưa là Git repository, trong khi `FRC_App/` có `.git` riêng: khi bắt đầu triển khai, lập Git root bao gồm website/backend, xử lý app nằm ngoài phạm vi mà không xóa metadata của app. README hướng dẫn chạy, seed và tài khoản demo cho buyer/merchant/admin.

## Trạng thái nền và cổng nghiệm thu

Tại thời điểm lập plan, `BackEndFRC` đã có nhiều API và 56 file test, nhưng `npm run typecheck` lỗi ở `@nestjs/schedule@12` (ESM trong dự án CommonJS); `npm run test:unit` không nạp được `vitest.config.mts` bằng `--configLoader native` trên Node 22.16.0. Script `openapi:export` trỏ tới file chưa tồn tại. Hưng phải xử lý các điểm này trước khi giao nền; đó là lỗi hiện có, không phải bằng chứng các module khác sai.

Cổng tích hợp: backend typecheck/lint/build/tests; frontend typecheck/lint/build, ≥15 test FE và coverage logic ≥50%; người dùng email ngoài trường đặt được; tài khoản merchant có `BUYER` đặt được; người khác không xem/hủy/đánh giá đơn; hai người tranh suất cuối chỉ một đơn thành công; retry cùng khóa không tạo đơn mới; đơn cũ và event cũ vẫn đọc được. Không tuyên bố đạt cổng nào khi chưa chạy lệnh và lưu kết quả.
