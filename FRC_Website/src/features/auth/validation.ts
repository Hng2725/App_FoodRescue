const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function emailError(value: string): string | undefined {
  return value.length > 320 || !emailPattern.test(value)
    ? "Nhập địa chỉ email hợp lệ."
    : undefined;
}

export function passwordError(value: string): string | undefined {
  return value.length < 8 || value.length > 72 || !/[a-z]/.test(value) || !/[A-Z]/.test(value) || !/\d/.test(value)
    ? "Dùng 8–72 ký tự, có chữ hoa, chữ thường và số."
    : undefined;
}

export function nameError(name: string): string | undefined {
  return name.length < 2 || name.length > 120 ? "Nhập tên từ 2 đến 120 ký tự." : undefined;
}

export function tokenError(token: string): string | undefined {
  return token.length < 32 || token.length > 512 ? "Mã trong liên kết email không hợp lệ." : undefined;
}

export function safeReturnPath(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//")
    && !value.includes("\\") && !Array.from(value).some((character) => character.charCodeAt(0) < 32)
    ? value : "/account";
}
