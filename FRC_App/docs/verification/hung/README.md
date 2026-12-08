# Kiểm thử nền mobile của Hưng

## Medium Phone 2

Đã cài bản debug bằng `npx react-native run-android --active-arch-only --no-packager` với Metro đang chạy. AVD là `Medium_Phone_2`, mã thiết bị `emulator-5554`, Android 17 x86_64. Backend NestJS chạy với PostgreSQL local và dữ liệu seed, đi qua `adb reverse tcp:3000 tcp:3000`.

- Màn Khám phá hiển thị hai suất ăn từ API thật. [Ảnh chụp trên Medium Phone 2](medium-phone-2.png)
- Khách mở chi tiết suất ăn và được dẫn đến màn đăng nhập khi muốn đặt suất.
- Tài khoản buyer demo đăng nhập, thấy quyền Người mua và hồ sơ trả về từ API.
- Dừng tiến trình app và mở lại vẫn khôi phục được phiên. Đăng xuất quay về trạng thái khách.

Trong lần chạy đầu, Android ghi nhận `LOW_MEMORY` và cửa sổ app mất focus. Sau khi thu gọn đồ thị module của Metro và khởi động lại máy ảo, đã chạy lại các bước trên.

## Lệnh và kết quả

| Kiểm tra | Kết quả |
| --- | --- |
| App `npm run typecheck`, `npm run lint` và Jest | Typecheck/lint đạt. 12 test đạt. Coverage statements 76,44% trên logic được đo của API client, session, validation và deep link. |
| Backend `npm run typecheck`, `npm run lint`, `npm run build` | Đạt. |
| Backend `npm run test:all` | 156 test đạt gồm unit, integration, HTTP E2E, OpenAPI contract và database. |
| Luồng auth qua NestJS local | Đăng ký email ngoài trường, xác minh, cập nhật hồ sơ, đặt lại mật khẩu, xoay token và thu hồi phiên đều đạt. |

Google native và upload lên Supabase thật cần cấu hình của môi trường. Kiểm thử iOS cần thiết bị hoặc simulator trên macOS.

## Giao diện xanh nhạt

Trên Medium Phone 2, danh mục hiển thị ảnh, tên món, giá và giờ nhận từ dữ liệu demo. Bộ lọc **Dưới 25.000 đ** gọi API và loại suất 25.000 đ. Mở chi tiết món hiển thị thông tin nhận tại cửa hàng và dẫn khách đến đăng nhập. [Ảnh giao diện mới](medium-phone-2-blue.png)
