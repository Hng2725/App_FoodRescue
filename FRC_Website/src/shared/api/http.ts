import { isApiFailure, isApiSuccess, type ApiFailure, type ApiSuccess } from "./envelope";

export class ApiError extends Error {
  constructor(readonly status: number, readonly failure?: ApiFailure) {
    super(failure?.error.message ?? "Phản hồi API không hợp lệ.");
    this.name = "ApiError";
  }

  get code() {
    return this.failure?.error.code;
  }
}

export type ApiPath = `/${string}`;
export interface ApiOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  signal?: AbortSignal;
  headers?: HeadersInit;
}

export async function request<T>(path: ApiPath, options: ApiOptions = {}, token?: string): Promise<ApiSuccess<T>> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  if (token !== undefined) headers.set("Authorization", "Bearer " + token);
  const response = await fetch("/api/v1" + path, {
    method: options.method ?? "GET",
    credentials: "include",
    cache: token === undefined ? "default" : "no-store",
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    signal: options.signal,
    headers,
  });
  const value: unknown = await response.json().catch(() => undefined);
  if (!response.ok || !isApiSuccess(value)) {
    throw new ApiError(response.status, isApiFailure(value) ? value : undefined);
  }
  return value as ApiSuccess<T>;
}

const messages: Record<string, string> = {
  EMAIL_ALREADY_EXISTS: "Email này đã được đăng ký.",
  AUTH_INVALID_CREDENTIALS: "Email hoặc mật khẩu chưa đúng.",
  AUTH_ACCOUNT_INACTIVE: "Tài khoản cần được xác minh email và đang hoạt động.",
  AUTH_SESSION_REVOKED: "Phiên đã hết hạn. Vui lòng đăng nhập lại.",
  STORAGE_NOT_CONFIGURED: "Máy chủ chưa cấu hình lưu trữ tệp.",
  STORAGE_UNAVAILABLE: "Dịch vụ lưu trữ tạm thời gián đoạn.",
  FILE_TYPE_NOT_ALLOWED: "Định dạng tệp chưa được hỗ trợ.",
  FILE_TOO_LARGE: "Tệp vượt quá giới hạn dung lượng.",
  RATE_LIMITED: "Bạn đã gửi quá nhiều yêu cầu. Vui lòng thử lại sau.",
};

export function apiErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Không thể hoàn tất yêu cầu. Vui lòng thử lại.";
  }
  if (error.code && Object.hasOwn(messages, error.code)) return messages[error.code];
  if (error.status === 401) return "Vui lòng đăng nhập để tiếp tục.";
  if (error.status === 403) return "Bạn không có quyền thực hiện thao tác này.";
  if (error.status === 404) return "Không tìm thấy dữ liệu yêu cầu.";
  return error.message;
}
