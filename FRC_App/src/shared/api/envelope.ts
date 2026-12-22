export interface ApiSuccess<T> {
  data: T;
  meta: {requestId: string};
}

export interface ApiFailure {
  error: {code: string; message: string; details?: unknown};
  meta: ApiSuccess<unknown>['meta'];
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isApiFailure(value: unknown): value is ApiFailure {
  return isRecord(value) && isRecord(value.error) &&
    typeof value.error.code === 'string' && typeof value.error.message === 'string' &&
    isRecord(value.meta) && typeof value.meta.requestId === 'string';
}

export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string, message: string,
    readonly requestId?: string, readonly details?: unknown) {
    super(message);
    this.name = 'ApiError';
  }
}

const messages: Record<string, string> = {
  AUTH_INVALID_CREDENTIALS: 'Email hoặc mật khẩu chưa đúng.',
  AUTH_ACCOUNT_INACTIVE: 'Tài khoản chưa hoạt động. Hãy kiểm tra email xác minh hoặc liên hệ hỗ trợ.',
  AUTH_GOOGLE_ACCOUNT_CONFLICT: 'Tài khoản Google này chưa thể liên kết với tài khoản hiện tại.',
  AUTH_GOOGLE_EMAIL_UNVERIFIED: 'Hãy xác minh email trên tài khoản Google trước khi đăng nhập.',
  EMAIL_ALREADY_EXISTS: 'Địa chỉ email này đã được đăng ký.',
  STORAGE_NOT_CONFIGURED: 'Máy chủ chưa cấu hình lưu trữ tệp.',
  AUTH_TOKEN_INVALID: 'Mã xác minh không hợp lệ.',
  AUTH_TOKEN_EXPIRED: 'Liên kết email đã hết hạn.',
  AUTH_TOKEN_ALREADY_USED: 'Liên kết email này đã được sử dụng.',
  FILE_TYPE_NOT_ALLOWED: 'Loại tệp này không được hỗ trợ.',
  FILE_TOO_LARGE: 'Tệp lớn hơn giới hạn cho phép.',
  FILE_UPLOAD_FAILED: 'Không tải được tệp. Vui lòng thử lại.',
  PLAN_LIMIT_REACHED: 'Gói đăng ký hiện tại chưa đủ hạn mức hoặc đã hết hạn. Vui lòng nâng cấp hoặc gia hạn gói.',
  STORE_NOT_ACTIVE: 'Chi nhánh chưa được duyệt hoạt động nên chưa thể đăng bán suất ăn.',
  PLAN_NOT_AVAILABLE: 'Gói đăng ký hiện không khả dụng.',
  PAYMENT_TRANSACTION_DUPLICATE: 'Mã giao dịch thanh toán đã tồn tại trên hệ thống.',
  PAYMENT_ALREADY_REVIEWED: 'Yêu cầu thanh toán này đã được xử lý trước đó.',
  LAST_OWNER_REQUIRED: 'Tổ chức cần giữ lại ít nhất một chủ sở hữu (OWNER).',
  INVITATION_INVALID: 'Lời mời không hợp lệ hoặc đã được xử lý.',
  INVITATION_EXPIRED: 'Lời mời đã hết hạn.',
  INVITATION_ALREADY_PENDING: 'Email này đã có lời mời đang chờ xác nhận.',
  SESSION_CHANGED: 'Phiên đã thay đổi. Vui lòng thực hiện lại thao tác.',
  INVALID_API_PATH: 'Đường dẫn API không hợp lệ.',
  MISSING_API_URL: 'Ứng dụng chưa có địa chỉ máy chủ.',
  CART_STORE_CONFLICT: 'Giỏ hiện có món từ cửa hàng khác. Xóa giỏ hiện tại để đổi cửa hàng.',
  CART_EMPTY: 'Giỏ hàng đang trống hoặc đã thay đổi.',
  OFFER_OUT_OF_STOCK: 'Một số phần ăn đã hết suất hoặc không còn mở bán.',
  IDEMPOTENCY_CONFLICT: 'Yêu cầu đặt đơn không khớp với giỏ hiện tại. Vui lòng kiểm tra lại.',
  IDEMPOTENCY_KEY_REQUIRED: 'Thiếu mã chống trùng yêu cầu đặt đơn.',
  REVIEW_ALREADY_EXISTS: 'Đơn hàng này đã được đánh giá.',
};

export function errorMessage(error: unknown) {
  if (!(error instanceof ApiError)) return 'Có lỗi xảy ra. Vui lòng thử lại.';
  return messages[error.code] ?? (
    ({
      0: 'Không thể kết nối. Kiểm tra mạng rồi thử lại.',
      400: 'Thông tin chưa hợp lệ. Kiểm tra lại rồi thử tiếp.',
      401: 'Đăng nhập thất bại hoặc phiên đã hết hạn.',
      403: 'Tài khoản hiện tại không có quyền thực hiện thao tác này.',
      404: 'Không tìm thấy dữ liệu yêu cầu.',
      409: 'Dữ liệu đã thay đổi. Tải lại rồi thử tiếp.',
      429: 'Bạn thao tác quá nhanh. Vui lòng thử lại sau.',
    } as Record<number, string>)[error.status] ?? 'Máy chủ chưa thể xử lý yêu cầu. Vui lòng thử lại.'
  );
}

export function validationFields(error: unknown): string[] {
  if (!(error instanceof ApiError) || error.code !== 'VALIDATION_ERROR' || !Array.isArray(error.details)) return [];
  return error.details.flatMap((detail: unknown) => {
    const field = typeof detail === 'string' ? /^([A-Za-z][A-Za-z0-9]*)\b/.exec(detail)?.[1] : undefined;
    return field ? [field] : [];
  });
}
