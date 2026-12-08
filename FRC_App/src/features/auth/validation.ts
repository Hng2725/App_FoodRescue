export type AuthMode = 'login' | 'register' | 'forgot' | 'verify' | 'reset';
export type AuthValues = {email?: string; password?: string; displayName?: string; token?: string};

export function validateAuthForm(mode: AuthMode, values: AuthValues): AuthValues {
  const errors: AuthValues = {};
  if (mode === 'login' || mode === 'register' || mode === 'forgot') {
    const email = values.email?.trim() ?? '';
    if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Nhập địa chỉ email hợp lệ.';
  }
  if (mode === 'login' && !values.password) errors.password = 'Nhập mật khẩu.';
  if (mode === 'register' || mode === 'reset') {
    const password = values.password ?? '';
    if (password.length < 8 || password.length > 72 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
      errors.password = 'Mật khẩu cần 8–72 ký tự, gồm chữ hoa, chữ thường và số.';
    }
  }
  if (mode === 'register' && ((values.displayName?.trim().length ?? 0) < 2 || (values.displayName?.trim().length ?? 0) > 120)) {
    errors.displayName = 'Tên hiển thị cần từ 2 đến 120 ký tự.';
  }
  if ((mode === 'verify' || mode === 'reset') && !/^[\w-]{32,512}$/.test(values.token?.trim() ?? '')) {
    errors.token = 'Mở liên kết trong email hoặc nhập mã hợp lệ.';
  }
  return errors;
}
