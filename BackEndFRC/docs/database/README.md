# Database rules

- ID nghiệp vụ dùng UUID; `audit_logs` dùng `BIGINT` tăng dần để ghi log hiệu quả.
- Tiền lưu bằng `Int` theo đơn vị VND, không dùng số thực.
- Thời gian nghiệp vụ lưu `timestamptz` theo UTC; client tự đổi múi giờ hiển thị.
- Xóa mềm dùng `deletedAt` cho tài khoản, doanh nghiệp, chi nhánh và offer quan trọng.
- Snapshot tên/giá được lưu trong `order_items`, vì offer có thể thay đổi sau khi đặt.
- Trừ tồn kho dùng một câu `UPDATE ... WHERE availableQuantity >= quantity`; không đọc rồi trừ ở hai câu riêng.
- `orders.idempotencyKey` chống tạo đơn trùng khi app gửi lại yêu cầu.
- Sự kiện gửi email/push đi qua `outbox_events`, được tạo cùng transaction với thay đổi nghiệp vụ.
- Migration chứa CHECK/partial unique index cho các quy tắc mà Prisma schema chưa biểu diễn được.

## Quan hệ chính

```mermaid
erDiagram
  USER ||--o| STUDENT_PROFILE : has
  USER ||--o{ MERCHANT_MEMBERSHIP : joins
  MERCHANT ||--o{ MERCHANT_MEMBERSHIP : employs
  MERCHANT ||--o{ STORE : owns
  MERCHANT_MEMBERSHIP ||--o{ MEMBERSHIP_STORE : accesses
  STORE ||--o{ MEMBERSHIP_STORE : scopes
  MERCHANT ||--o{ MERCHANT_SUBSCRIPTION : subscribes
  SUBSCRIPTION_PLAN ||--o{ MERCHANT_SUBSCRIPTION : defines
  STORE ||--o{ OFFER : publishes
  USER ||--o{ ORDER : places
  STORE ||--o{ ORDER : receives
  ORDER ||--|{ ORDER_ITEM : contains
  OFFER ||--o{ ORDER_ITEM : snapshots
  ORDER ||--o| REVIEW : receives
```
