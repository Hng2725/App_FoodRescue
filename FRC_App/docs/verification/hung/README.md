# Kiểm thử nền mobile của Hưng

## Medium Phone 2

Đã cài bản debug bằng `npx react-native run-android --active-arch-only --no-packager` với Metro đang chạy. AVD là `Medium_Phone_2`, mã thiết bị `emulator-5554`, Android 17 x86_64. Backend NestJS chạy với PostgreSQL local và dữ liệu seed, đi qua `adb reverse tcp:3000 tcp:3000`.

- Màn Khám phá hiển thị hai suất ăn từ API thật. [Ảnh chụp trên Medium Phone 2](medium-phone-2-blue.png)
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

## Kiểm thử ngày 14/12/2026

Máy ảo Medium Phone 2, `emulator-5554`, Android 17 x86_64. Bản debug được cài bằng `npx react-native run-android --active-arch-only --no-packager`. Metro chạy trên cổng 8081. App gọi NestJS và PostgreSQL local qua `adb reverse tcp:3000 tcp:3100`.

| Luồng trên máy ảo | Kết quả |
| --- | --- |
| Khám phá | Hai suất từ seed hiển thị với ảnh, giá và giờ nhận. Lọc dưới 25.000 đ chỉ giữ suất giá 20.000 đ. Mở được bộ lọc chi tiết. [Ảnh danh mục](hung-android-catalog.png) |
| Đăng nhập và yêu thích | Tài khoản Người mua đăng nhập. Thêm một suất từ chi tiết, thấy suất trong Yêu thích rồi bỏ lưu. [Ảnh chi tiết](hung-android-offer.png) |
| Cửa hàng | Mở danh sách cửa hàng, chi tiết chi nhánh và danh sách đánh giá công khai. |
| Thông báo | Hộp thư nhận thông báo thử từ API. **Đọc tất cả** đổi số chưa đọc từ 1 về 0. [Ảnh hộp thư](hung-android-inbox.png) |
| Quản trị | Đổi sang tài khoản Quản trị viên, mở tổng quan và chuyển tới Cấu hình. [Ảnh tổng quan](hung-android-admin.png) |
| Khởi động lạnh và deep link | Bản Android không có Firebase vẫn mở được app. Liên kết `foodrescue://link/offers?q=FRCBenchA659` mở danh mục với từ khóa đã áp dụng. |

App qua TypeScript, ESLint và 38 ca Jest. Coverage statements là 77,64% trên logic API, session, validation và deep link được cấu hình đo. Backend qua TypeScript, ESLint, build, test unit/integration/E2E/contract/database trên PostgreSQL test. Các luồng danh mục, quản trị và thông báo cũng được chạy lại riêng sau tích hợp.

Xác nhận hộp thư qua REST trên Android. Push Firebase thực tế, Google Sign-In native, upload Supabase thật và iOS cần môi trường tương ứng để kiểm tra.

### Danh sách 201 suất ăn

Chạy cùng bộ dữ liệu PostgreSQL local trên Medium Phone 2. Sau khi tải danh sách qua deep link, đặt lại bộ đếm bằng `adb shell dumpsys gfxinfo com.frc reset` và thực hiện 15 lượt vuốt. Backend E2E đi hết 201 suất qua cursor và kiểm tra trang tìm gần vẫn mở được khi suất tại mốc đã hết.

| Cấu hình thử | Số frame | Frame giật | P95 |
| --- | ---: | ---: | ---: |
| `FlatList` và cursor 20 suất | 355 | 29,58% | 61 ms |
| Cửa sổ ảo hóa nhỏ hơn và memo hóa | 200 | 53,00% | 117 ms |
| Thiết lập cửa sổ mặc định và memo hóa | 304 | 32,24% | 65 ms |

Bản bàn giao dùng `FlatList` với thiết lập cửa sổ mặc định và cursor 20 suất. Kết quả đo trên emulator bản debug. [Ảnh lần đo đầu](hung-android-catalog-201-before.png) · [Ảnh lần thử memo hóa](hung-android-catalog-201-after.png)
