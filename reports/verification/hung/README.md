# Kiểm thử phần Hưng

Ngày 07/12/2026, Node.js 22.16.0, PostgreSQL 19 cục bộ. Backend ở commit `5cf8748`, website ở commit `4cc5d5e` trên nhánh `hung/auth-foundation`.

| Kiểm tra | Kết quả |
| --- | --- |
| Backend `prisma:validate`, `prisma:generate`, `typecheck`, `lint`, `build`, `openapi:export` | Qua |
| Backend `test:all` | 155 ca qua gồm 55 unit, 26 integration, 38 E2E, 1 contract và 35 database |
| Website `typecheck`, `lint`, `build`, `api:generate` | Qua |
| Website `test:coverage` | 22 ca qua. Logic auth, API client và hai hook đạt 93,33% dòng, 88,42% nhánh |
| Dữ liệu cũ | Áp dụng hai migration trên DB có đơn và hồ sơ sinh viên. Dữ liệu giữ nguyên, ba tài khoản giữ vai trò cũ và nhận thêm BUYER |
| Seed | Chạy hai lần. Buyer demo chỉ có BUYER, merchant/admin demo có thêm BUYER và mỗi quyền chỉ xuất hiện một lần |
| Website ở chiều rộng 390 px | Xác nhận trang chủ, danh mục và chi tiết dùng API thật, đăng nhập buyer demo, reload hồ sơ, chặn route admin và đăng xuất |
| Android Medium Phone | `npx react-native run-android` build, cài và mở `com.frc`. Metro qua ADB reverse, cài debug host `127.0.0.1:8081`. Activity hiển thị màn hình mẫu React Native 0.87.1 của `FRC_App` |

Ảnh [Medium Phone chạy ứng dụng React Native](android-medium-phone.png). Các luồng xác thực email và tệp kiểm tra bằng adapter local hoặc mock. Resend, Google Identity và Supabase thật cần cấu hình dịch vụ.

## Hiệu năng trang chủ

Lighthouse 12.8.2, mô phỏng thiết bị di động, hai production build chạy cục bộ. Bản mốc tải tất cả route ngay khi khởi động. Bản triển khai dùng lazy route, chỉ tải bundle của trang chủ. Hai bản cùng mã giao diện, ảnh và phản hồi phiên khách.

| Chỉ số | [Tải route ngay](lighthouse-before.png) | [Lazy route](lighthouse-after.png) |
| --- | ---: | ---: |
| Performance | 73 | 84 |
| Accessibility | 100 | 100 |
| SEO | 100 | 100 |
| JS khởi động trước nén | 346.246 byte | 331.345 byte |
| LCP | 3,65 giây | 3,93 giây |
| Total Blocking Time | 516 ms | 0 ms |

JavaScript khởi động giảm 14.901 byte, khoảng 4,3%. Các số đo thời gian là kết quả của một lượt chạy mỗi bản. Danh mục giới hạn 20 phần ăn mỗi trang và dùng cursor của API khi chuyển trang.
