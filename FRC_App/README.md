# FoodRescue Campus Mobile

Ứng dụng React Native CLI cho Android và iOS. App dùng NestJS cho danh mục, yêu thích, xác thực, hồ sơ, thông báo và quản trị hệ thống. Xem [phân công và hợp đồng chung](docs/plans/README.md).

## Chạy Android

1. Khởi động [backend và seed dữ liệu demo](../README.md#chạy-backend-cục-bộ).
2. Bật Android Emulator hoặc kết nối thiết bị và kiểm tra bằng `adb devices`.
3. Trong `FRC_App/`, chạy:

```powershell
npm ci
npx react-native run-android
```

Có thể mở Metro trước bằng `npm start` trong terminal riêng. Với một máy ảo x86_64, dùng `npx react-native run-android --active-arch-only` để chỉ build kiến trúc đang chạy. Trên Windows, nếu CLI không tìm thấy Gradle wrapper, thêm thư mục `android` vào PATH của terminal bằng `$env:Path = "$PWD\android;$env:Path"` rồi chạy lại.

Bản debug mặc định gọi `http://10.0.2.2:3000` trên Android Emulator và `http://localhost:3000` trên iOS Simulator. Khi dùng máy thật hoặc backend khác, tạo `.env` từ `.env.example`, đặt `API_BASE_URL` bằng URL gốc và khởi động lại Metro. JS bundle chỉ nhận các biến cấu hình công khai đã liệt kê trong script. Bản phát hành cần URL HTTPS.

Nếu máy ảo Windows gặp lỗi với `10.0.2.2`, chạy `adb reverse tcp:3000 tcp:3000` rồi đặt `API_BASE_URL=http://127.0.0.1:3000` trong `.env` của app và khởi động lại Metro.

Nếu cổng `3000` trên máy chủ đã được dùng, khởi động NestJS với `PORT=3100` và dùng `adb reverse tcp:3000 tcp:3100` với cùng `API_BASE_URL` ở trên.

## Tài khoản demo

Sau khi chạy `npm run db:seed` và khởi động backend local, mở màn đăng nhập. Trong bản debug, chạm một nút trong mục **Tài khoản demo** để đăng nhập ngay, hoặc nhập thông tin bên dưới.

| Vai trò | Email | Mật khẩu local |
| --- | --- | --- |
| Người mua | `buyer@example.com` | `Demo@123` |
| Cửa hàng | `merchant@foodrescue.local` | `Demo@123` |
| Quản trị viên | `admin@foodrescue.local` | `Demo@123` |

Các tài khoản này dành cho backend local đã seed. Tìm phần ăn demo trong tab **Khám phá**. Đổi tài khoản bằng cách đăng xuất trong tab **Tài khoản**, rồi chọn tài khoản tiếp theo ở màn đăng nhập.

## Cấu hình xác thực và tệp

- Email local. Đặt `APP_PUBLIC_URL=foodrescue://link`, `EMAIL_PROVIDER=local` và `LOCAL_EMAIL_LINKS=true` ở backend. Dùng liên kết từ log backend để mở màn xác minh hoặc đặt lại mật khẩu của bản debug. Hai màn cũng nhận mã nhập tay.
- Email phát hành. Đặt `APP_PUBLIC_URL` ở backend và `APP_LINK_ORIGIN` ở app cùng domain HTTPS đã xác minh. Android cần Gradle property `frcAppLinkHost` và Digital Asset Links cho chữ ký app. iOS cần capability Associated Domains và Apple App Site Association. Bản phát hành đọc link xác thực từ domain đã cấu hình.
- Google native. Đặt `GOOGLE_WEB_CLIENT_ID` cho ID token audience, cấu hình OAuth Android với package và chữ ký, thêm audience vào danh sách ID được backend chấp nhận. iOS cần `GOOGLE_IOS_CLIENT_ID` và URL scheme đảo ngược của client ID trong Xcode. Nút Google xuất hiện khi app có cấu hình phù hợp.
- Tệp. Backend cần Supabase Storage cùng bucket public/private. App gửi SHA-256 và metadata qua upload intent, chuyển tệp qua URL ký và nhận `fileId` sau khi hoàn tất. App chỉ nhận URL ký khi đọc tệp riêng tư. Khóa dịch vụ đặt ở backend.

## Khám phá, thông báo và quản trị

- **Khám phá** hỗ trợ tìm món, lọc theo giá, thành phố, dị nguyên và vị trí khi được cấp quyền. Liên kết chia sẻ giữ bộ lọc công khai. Người mua có thể lưu món và cửa hàng.
- **Thông báo** có hộp thư, số chưa đọc và thao tác đánh dấu đã đọc qua REST. Để thử push trên Android, thêm `android/app/google-services.json` từ Firebase vào máy local, chạy `.\gradlew.bat clean` trong thư mục `android/` rồi build lại. Trên iOS, thêm `ios/FRC/GoogleService-Info.plist` vào target FRC, bật Push Notifications, cấu hình APNs và cài lại Pods. Backend dùng `FIREBASE_SERVICE_ACCOUNT_JSON` của cùng dự án Firebase. Các tệp cấu hình này được bỏ qua bởi Git.
- **Quản trị** nằm trong tab Tài khoản của người có quyền admin. Có tổng quan từ dữ liệu thật, quản lý tài khoản, cấu hình và nhật ký thao tác.

## Dùng nền cho các chức năng tiếp theo

- Dùng `src/app/navigation/route-types.ts` cho route params và đăng ký màn trong `RootNavigator.tsx`. Các màn giữ chỗ thể hiện tiến độ của từng chức năng.
- Dùng `request<T>(path, options)` trong `src/shared/api/client.ts`. Path như `/users/me` được nối với `/api/v1` tự động. Dùng `auth: false` cho request công khai.
- Dùng `useSession` cho phiên và `reloadUser()` sau thao tác thay đổi role. Dùng `useApiResource<T>` hoặc TanStack Query cho dữ liệu server, `useDebouncedValue<T>` cho bộ lọc.
- UI dùng `Screen`, `Card`, `Button`, `FormField` và `UploadField` trong `src/shared/ui/`. Dùng `uploadFile` với URI tệp local hoặc `pickAndUpload` để chọn và upload từ thiết bị.
- Khi DTO thay đổi, chạy `npm run openapi:export` ở backend rồi `npm run api:types` ở app để sinh lại `generated.ts`.

## Kiểm thử

```powershell
npm run typecheck
npm run lint
npm.cmd test -- --runInBand
npm.cmd test -- --runInBand --coverage
```

Build iOS cần macOS và Xcode. Cài Pods theo Gemfile/Podfile của repo rồi chạy `npx react-native run-ios`. Các thao tác Google và upload cho môi trường thật cần cấu hình tương ứng trước khi chạy kiểm thử thiết bị.

Xem [kết quả kiểm thử trên Medium Phone 2](docs/verification/hung/README.md).
