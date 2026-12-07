export interface ApiMeta {
  requestId: string;
  cursor?: string;
}

export interface ApiSuccess<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiFailure {
  error: { code: string; message: string; details?: unknown };
  meta: ApiMeta;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isApiMeta(value: unknown): value is ApiMeta {
  return isObject(value) && typeof value.requestId === "string"
    && (value.cursor === undefined || typeof value.cursor === "string");
}

export function isApiFailure(value: unknown): value is ApiFailure {
  return isObject(value) && isApiMeta(value.meta) && isObject(value.error)
    && typeof value.error.code === "string" && typeof value.error.message === "string";
}

export function isApiSuccess(value: unknown): value is ApiSuccess<unknown> {
  return isObject(value) && "data" in value && isApiMeta(value.meta);
}
