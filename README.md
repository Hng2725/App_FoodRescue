# FoodRescue Campus

Website giúp mọi người tìm phần ăn còn tốt quanh khuôn viên với giá ưu đãi. Kiến trúc hiện tại gồm SPA React + Vite trong `FRC_Website/`, NestJS REST API trong `BackEndFRC/` và PostgreSQL qua Prisma. Website gọi `/api/v1` qua cùng origin. Ứng dụng React Native và demo tĩnh nằm trong `FRC_App/`.

## Chạy cục bộ

Cần Node.js 22.16 trở lên, npm và Docker Compose. Chạy backend trong một terminal PowerShell.

```powershell
cd BackEndFRC
Copy-Item .env.example .env
npm ci
docker compose up -d --wait
npm run prisma:generate
npm run db:deploy
npm run db:seed
npm run start:dev
```

Trong terminal thứ hai, từ Git root:

```powershell
cd FRC_Website
Copy-Item .env.example .env
npm ci
npm run dev
```

Website mở tại **http://localhost:5173**. Swagger và JSON OpenAPI tại **http://localhost:3000/docs** và **http://localhost:3000/docs-json**. Nếu đổi cổng, cập nhật `BACKEND_PROXY_TARGET`, `APP_PUBLIC_URL` và `CORS_ORIGINS` tương ứng.

| Tài khoản local | Vai trò |
| --- | --- |
| `buyer@example.com` | BUYER |
| `merchant@foodrescue.local` | MERCHANT, BUYER |
| `admin@foodrescue.local` | ADMIN, BUYER |

Các tài khoản demo dùng mật khẩu `Demo@123`. Seed cũng tạo dữ liệu chi nhánh, gói và phần ăn có khung giờ nhận trong ngày. Chạy lại seed local khi phần ăn demo đã hết hạn.

Khi dùng `EMAIL_PROVIDER=local` cùng `LOCAL_EMAIL_LINKS=true`, lấy liên kết xác minh hoặc đặt lại mật khẩu từ terminal backend. Để thử tải tệp, cấu hình Supabase URL, service-role key, một bucket public tối đa 5 MB và một bucket private tối đa 10 MB. Website dùng bucket private để nhận tệp trước khi backend kiểm tra và chuyển ảnh hợp lệ vào bucket public. Khi triển khai, cấu hình Resend, reverse proxy HTTPS cùng origin cho SPA và `/api/v1`, và danh sách IP hoặc CIDR của proxy qua `TRUSTED_PROXIES`. Các khóa dịch vụ và JWT secret chỉ đặt ở backend.

## Kiểm thử và bàn giao

Backend integration và E2E cần một PostgreSQL riêng có tên kết thúc bằng `_test`. Với Docker Compose đang chạy, tạo một lần bằng `docker compose exec postgres createdb -U foodrescue foodrescue_test`. Từ `BackEndFRC/`, áp dụng migration cho DB test rồi chạy các suite:

```powershell
$env:DIRECT_URL = 'postgresql://foodrescue:foodrescue@localhost:5432/foodrescue_test'
npm run db:deploy
Remove-Item Env:DIRECT_URL
npm run typecheck
npm run lint
npm run build
npm run test:all
```

Từ `FRC_Website/`, chạy `npm run typecheck`, `npm run lint`, `npm run test:coverage` và `npm run build`. Hợp đồng và ví dụ dùng thư viện chung nằm trong [README website](FRC_Website/README.md).
