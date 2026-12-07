# FoodRescue Campus Backend

Backend NestJS, Prisma ORM 7 và PostgreSQL phục vụ ứng dụng React Native qua REST API. Xem [kế hoạch mobile và phân công](../FRC_App/docs/plans/README.md).

## Cấu trúc

```text
BackEndFRC/
├─ docs/database/                    # Tài liệu về schema và migration
├─ prisma/
│  ├─ migrations/                    # Lịch sử thay đổi PostgreSQL
│  ├─ schema.prisma                  # Nguồn sự thật của mô hình dữ liệu
│  └─ seed.ts                        # Dữ liệu demo có thể chạy nhiều lần
├─ src/
│  ├─ common/errors/                 # Lỗi dùng chung
│  ├─ config/                        # Kiểm tra biến môi trường bằng Zod
│  ├─ database/
│  │  ├─ repositories/               # Thao tác dữ liệu có quy tắc nghiệp vụ
│  │  ├─ types/                      # State machine và kiểu database
│  │  ├─ database.module.ts          # Module database toàn cục của NestJS
│  │  ├─ database-health.service.ts  # Health check không làm lộ bí mật
│  │  └─ prisma.service.ts           # Kết nối Prisma/PostgreSQL
│  ├─ generated/prisma/              # Prisma Client tự sinh, không sửa tay
│  ├─ app.module.ts
│  └─ main.ts
├─ test/database/                    # Unit/contract tests cho database
├─ docker-compose.yml                # PostgreSQL 17 chạy local
├─ prisma.config.ts                  # Cấu hình Prisma 7
└─ .env.example
```

## Phạm vi dữ liệu

Schema hỗ trợ các vai trò tài khoản sau:

- Người mua (`BUYER`) dùng email hợp lệ, đã xác minh và có tài khoản hoạt động.
- Sinh viên (`STUDENT`) giữ quyền và dữ liệu hồ sơ/xác minh từ hệ thống cũ.
- Cửa hàng: doanh nghiệp, nhiều chi nhánh, chủ/manager/nhân viên, phân quyền theo chi nhánh, món cứu trợ và gói đăng ký.
- Quản trị viên: duyệt hồ sơ, duyệt cửa hàng/thanh toán, audit log, báo cáo vi phạm và cấu hình hệ thống.

Các phần dùng chung gồm đăng nhập local/Google, refresh session, file metadata, thông báo, device token và transactional outbox.

## Chạy local

Yêu cầu Node.js 22+ và Docker Desktop.

```bash
cp .env.example .env
npm install
docker compose up -d --wait
npm run prisma:generate
npm run db:deploy
npm run db:seed
npm run start:dev
```

Trên PowerShell, có thể dùng:

```powershell
Copy-Item .env.example .env
```

Database local lắng nghe ở `localhost:5432`. Không commit file `.env` hoặc service-role key.

## Tài khoản demo

Seed tạo các tài khoản sau với mật khẩu `Demo@123`:

- `buyer@example.com`
- `student@foodrescue.local`
- `pending.student@foodrescue.local`
- `merchant@foodrescue.local`
- `manager@foodrescue.local`
- `staff@foodrescue.local`
- `admin@foodrescue.local`

Seed còn tạo hai chi nhánh, phân quyền owner/manager/staff theo chi nhánh, gói đăng ký đang hoạt động và hai offer. Chỉ dùng dữ liệu này trong môi trường local/demo. Seed dùng Argon2id và có tính idempotent.

## Lệnh thường dùng

```bash
npm run prisma:validate   # Kiểm tra schema
npm run prisma:generate   # Sinh typed Prisma Client
npm run db:migrate        # Tạo migration mới khi phát triển
npm run db:deploy         # Áp dụng migration có sẵn
npm run db:seed           # Nạp dữ liệu demo
npm test                  # Chạy test
npm run typecheck         # Kiểm tra type cả source, seed và test
npm run lint              # Kiểm tra style/type rules
npm run build             # Compile TypeScript
```

Khi sửa database: cập nhật `schema.prisma`, chạy `npm run db:migrate -- --name ten_thay_doi`, xem lại SQL được sinh, bổ sung constraint SQL nếu Prisma chưa biểu diễn được, rồi chạy test và build.

## Phiên mobile

App gọi `POST /api/v1/auth/login`, `POST /api/v1/auth/refresh` và `POST /api/v1/auth/logout`. Login và refresh trả `user` và `tokens` trong envelope. Các request xác thực gửi `Authorization: Bearer <access_token>`. Backend xuất hợp đồng Swagger bằng `npm run openapi:export`.

Để thử link email trên Android/iOS debug, dùng `APP_PUBLIC_URL=foodrescue://link` với mail adapter local. Môi trường phát hành dùng domain HTTPS gắn với App Links/Universal Links. Xem [cấu hình mobile](../FRC_App/README.md#cấu-hình-xác-thực-và-tệp).

Khi dùng Supabase, đặt `DATABASE_URL` là pooled connection cho runtime và `DIRECT_URL` là direct connection cho migration. Lưu tất cả khóa dịch vụ và thông tin kết nối PostgreSQL trong môi trường backend.
