# FoodRescue Campus API

- API phục vụ ứng dụng React Native theo [kế hoạch mobile](../FRC_App/docs/plans/README.md). Đọc bảng ownership và đúng kế hoạch của người nhận việc trước khi sửa.
- Mỗi owner chịu trách nhiệm hợp đồng HTTP, Controller, DTO, Service, Repository, migration nếu cần, test và phần app sử dụng chức năng tương ứng.
- `prisma/schema.prisma` và migrations là chuẩn lưu trữ. Chỉ thêm migration tiến về trước khi có thay đổi vật lý. Sinh lại Prisma Client bằng script.
- Dùng Guard và Service/Repository để kiểm tra vai trò, chủ tài nguyên và chi nhánh. Dùng ValidationPipe, exception filter và envelope chung. Hưng phối hợp mọi thay đổi ở bootstrap, OpenAPI và hạ tầng dùng chung.
