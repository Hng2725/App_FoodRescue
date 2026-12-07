import { useState } from "react";
import { Link } from "react-router-dom";
import { Status } from "../../shared/components/Status";
import { authApi } from "./auth-api";
import { AuthForm, fieldValue, SubmitArea, TextField, useAuthForm } from "./AuthForm";
import { emailError } from "./validation";

export default function ForgotPasswordPage() {
  const form = useAuthForm();
  const [sent, setSent] = useState(false);

  return (
    <AuthForm title="Quên mật khẩu" summary="Nhập email bạn dùng để đăng ký."
      footer={<Link to="/login">Quay lại đăng nhập</Link>}>
      {sent ? (
        <Status>Nếu email này có tài khoản dùng mật khẩu, bạn sẽ nhận được liên kết đặt lại.</Status>
      ) : (
        <form noValidate onSubmit={(event) => void form.submit(event,
          (data) => ({ email: emailError(fieldValue(data, "email").trim()) }),
          async (data) => {
            await authApi.forgotPassword({ email: fieldValue(data, "email").trim() });
            setSent(true);
          },
        )}>
          <TextField label="Email" name="email" type="email" autoComplete="email" maxLength={320} required disabled={form.pending} error={form.issues.email} />
          <SubmitArea label="Gửi liên kết" pending={form.pending} error={form.error} />
        </form>
      )}
    </AuthForm>
  );
}
