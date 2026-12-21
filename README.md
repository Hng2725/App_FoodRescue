# FoodRescue Campus

Ứng dụng React Native cho Android và iOS giúp mọi người tìm suất ăn quanh khuôn viên, đặt trước và đến nhận tại cửa hàng. Merchant quản lý chi nhánh, offer, đơn và gói dịch vụ. Admin xử lý việc duyệt và kiểm duyệt trong app.

| Thư mục | Nội dung |
| --- | --- |
| `FRC_App/` | App React Native CLI + TypeScript. |
| `BackEndFRC/` | NestJS REST API `/api/v1`, Prisma và PostgreSQL. |

Xem [kế hoạch mobile và phân công](FRC_App/docs/plans/README.md). Phần nền của Hưng phục vụ các luồng khám phá, xác thực, hồ sơ và tệp để ba nhóm còn lại tích hợp tính năng theo phân công.

## Chạy backend cục bộ

Cần Node.js 22.16 trở lên, npm và Docker Compose. Từ thư mục gốc, mở terminal PowerShell cho backend.

```powershell
Set-Location BackEndFRC
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm ci
docker compose up -d --wait
npm run prisma:generate
npm run db:deploy
npm run db:seed
npm run start:dev
```

Backend mặc định chạy cổng `3000`, REST ở `/api/v1`, Swagger ở `/docs` và JSON OpenAPI ở `/docs-json`. Dùng `npm run openapi:export` khi cần sinh lại hợp đồng để tạo kiểu client.

## Chạy app cục bộ

Trên Windows, xem [các lệnh PowerShell để chạy backend và mở app trên máy ảo Android](FRC_App/README.md#chạy-android).

Android cần Android Studio, Android SDK, JDK và máy ảo hoặc thiết bị có ADB. Build iOS cần macOS, Xcode và CocoaPods. Xem [hướng dẫn React Native CLI của app](FRC_App/README.md).

Ở terminal thứ hai, từ thư mục gốc, cài thư viện và chạy Metro.

```powershell
Set-Location FRC_App
npm ci
npm start
```

Mở thêm terminal trong `FRC_App/` và chạy `npm run android`. Trên macOS đã cài Pods theo hướng dẫn app, chạy `npm run ios`.

Đặt `API_BASE_URL` theo môi trường khi cần đổi URL debug mặc định. HTTP client tự nối `/api/v1`.

| Môi trường | URL gốc backend với cổng mặc định |
| --- | --- |
| Android Emulator | `http://10.0.2.2:3000` |
| iOS Simulator | `http://localhost:3000` |
| Thiết bị thật | `http://<IP-LAN-cua-may-chay-API>:3000` trên cùng mạng |
| Phát hành | URL HTTPS của backend |

App dùng các route JWT mobile dưới `/api/v1/auth/`. Khi thử email local với `EMAIL_PROVIDER=local` và `LOCAL_EMAIL_LINKS=true`, lấy liên kết xác minh/đặt lại mật khẩu từ terminal backend. `APP_PUBLIC_URL` là gốc liên kết email và cần khớp cấu hình Android App Links/iOS Universal Links của môi trường khi tích hợp luồng đó. Google native, upload Supabase và push Firebase cần cấu hình tương ứng. Các khóa dịch vụ, JWT secret và thông tin DB thuộc môi trường backend.

## Tài khoản demo

| Email | Vai trò |
| --- | --- |
| `buyer@example.com` | `BUYER` |
| `merchant@foodrescue.local` | `MERCHANT`, `BUYER` |
| `admin@foodrescue.local` | `ADMIN`, `BUYER` |

Các tài khoản seed local dùng mật khẩu `Demo@123`. Seed cũng tạo chi nhánh, gói và phần ăn có khung nhận. Chạy lại seed local khi cần làm mới dữ liệu demo.

## Kiểm thử và bàn giao

Backend integration và E2E cần PostgreSQL riêng có tên kết thúc bằng `_test`. Khi Docker Compose đã chạy, tạo DB test một lần bằng `docker compose exec postgres createdb -U foodrescue foodrescue_test` trong `BackEndFRC/`. Mở terminal riêng ở cùng thư mục, trỏ tất cả biến kết nối của suite vào DB test và chạy:

```powershell
$env:TEST_DATABASE_URL = 'postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test'
$env:DATABASE_URL = $env:TEST_DATABASE_URL
$env:DIRECT_URL = $env:TEST_DATABASE_URL
npm run db:deploy
npm run typecheck
npm run lint
npm run build
npm run test:all
```

Trong `FRC_App/`, chạy `npm run typecheck`, `npm run lint`, `npm.cmd test -- --runInBand` và `npm.cmd test -- --coverage --runInBand` trên PowerShell. Kiểm tra các luồng trên thiết bị hoặc simulator và ghi kết quả theo [cổng nghiệm thu mobile](FRC_App/docs/plans/README.md#4-nghiệm-thu-tích-hợp).
