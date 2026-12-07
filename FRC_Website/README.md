# FoodRescue Campus Website

Xem [hướng dẫn chạy local và dữ liệu demo](../README.md). React Router tách bundle theo trang, giữ shell khi trang con gặp lỗi và cập nhật tiêu đề theo nội dung hiển thị.

## Nền dùng chung

| Điểm tích hợp | Cách dùng |
| --- | --- |
| `src/app/routes.tsx` | Thêm màn hình bằng route `lazy` trong feature tương ứng. Bọc route xác thực bằng `RequireSession` và truyền `role` khi cần. |
| `src/features/auth/session-store.ts` | Chọn trường cần dùng qua `useSession(selector)`. Access token ở bộ nhớ, cookie refresh do backend quản lý. |
| `src/shared/api/api-client.ts` | Dùng `apiRequest<T>(path, options)` với path tương đối bên dưới `/api/v1`. Đặt `auth: true` cho endpoint cần bearer JWT. Hàm trả `{ data, meta }` và ném `ApiError` khi API trả lỗi. |
| `src/shared/hooks/useApiResource.ts` | Truyền loader ổn định có tham số `AbortSignal`. Hook trả `loading`, `success` hoặc `error`, hủy request cũ khi đổi loader hoặc rời trang. |
| `src/shared/hooks/useDebouncedValue.ts` | Dùng cho truy vấn nhập liên tục, ví dụ tìm món. |
| `src/shared/components/FormField/FormField.tsx` | Ghép `FormField.Label`, `.Control` và `.Error` để liên kết label, trường dữ liệu và thông báo lỗi. |
| `src/shared/components/UploadField.tsx` | Truyền loại tệp và callback `onUploaded` để lưu `file.id` vào tài nguyên nghiệp vụ. |
| `src/shared/components/PageHeading.tsx` | Hiển thị heading và đặt `document.title` theo route. |

Zustand phù hợp cho phiên và trạng thái giỏ dùng qua nhiều route nhờ selector. Theme ít thay đổi nên lưu trong Context. `FormField` dùng Compound Component để các trường có cùng ngữ nghĩa truy cập và các màn hình vẫn chọn được input, select hoặc textarea.

```tsx
import { useCallback } from "react";
import { apiRequest } from "./shared/api/api-client";
import type { ProfileResponse } from "./shared/api/types";
import { useApiResource } from "./shared/hooks/useApiResource";

function useMyProfile() {
  const load = useCallback(async (signal: AbortSignal) => {
    const { data } = await apiRequest<ProfileResponse>("/users/me", { signal, auth: true });
    return data.user;
  }, []);
  return useApiResource(load);
}
```

## Hợp đồng API web

Tất cả endpoint bên dưới cùng prefix `/api/v1`. Thành công trả `{ data, meta: { requestId } }`. Lỗi trả `{ error: { code, message, details? }, meta: { requestId } }`.

| Endpoint | Body hoặc thông tin xác thực | `data` |
| --- | --- | --- |
| POST `/auth/register` | `{ email, password, displayName }` | `{ user }`, trạng thái PENDING và vai trò BUYER |
| POST `/auth/email/verify` | `{ token }` | `{ verified: true }` |
| POST `/auth/password/forgot` | `{ email }` | `{ accepted: true }` |
| POST `/auth/password/reset` | `{ token, newPassword }` | `{ reset: true }` |
| POST `/auth/web/login` | `{ email, password }` | `{ user, accessToken, accessExpiresInSeconds }` và cookie refresh |
| POST `/auth/web/refresh` | Cookie refresh | Session mới có cấu trúc như trên và cookie đã xoay |
| POST `/auth/web/logout` | Cookie refresh | `{ loggedOut: true }` và xóa cookie |
| GET/PATCH `/users/me` | Bearer JWT, PATCH nhận `displayName?`, `phone?`, `avatarFileId?` | `{ user }` kèm `phone` và `avatarFileId` |
| POST `/files/upload-intents` | Bearer JWT và thông tin MIME, size, category, checksum | `{ url, bucket, objectKey, token?, expiresAt }` |
| POST `/files/complete` | Bearer JWT, thông tin tệp và `objectKey` | Bản ghi tệp có `id` |
| GET `/files/:id/download` | Bearer JWT cho tệp riêng tư | `{ url, expiresAt }` có thời hạn |

Khi API đổi, chạy `npm run openapi:export` trong `BackEndFRC/`, sau đó chạy `npm run api:generate` trong `FRC_Website/`. Các kiểu dùng ở màn hình Hưng lấy từ `src/shared/api/generated.ts` qua `types.ts`. Backend cần export thêm schema của DTO và envelope nghiệp vụ khi các nhóm khác hoàn thiện endpoint.

Ảnh trang chủ được tạo bằng ImageGen tích hợp, dùng prompt ảnh chụp từ trên cao một hộp cơm gà sả, dưa leo và rau thơm trong hộp giấy tại căng-tin Việt Nam, ánh sáng tự nhiên, nền xanh sage, không có chữ hoặc logo. Ảnh JPEG 640 px và 1100 px nằm trong `public/images/`.
