import { useState } from "react";
import { Link } from "react-router-dom";
import { Status } from "../../shared/components/Status";
import { authApi } from "./auth-api";
import { AuthForm, fieldValue, SubmitArea, TextField, useAuthForm } from "./AuthForm";
import { emailError, nameError, passwordError } from "./validation";

export default function RegisterPage() {
  const form = useAuthForm();
  const [sentTo, setSentTo] = useState("");

  return (
    <AuthForm title="Tạo tài khoản" summary="Đăng ký bằng email để sử dụng FoodRescue Campus."
      footer={<p>Đã có tài khoản? <Link to="/login">Đăng nhập</Link></p>}>
      {sentTo ? (
        <Status>Đã gửi liên kết xác minh đến <strong>{sentTo}</strong>. Mở email để kích hoạt tài khoản.</Status>
      ) : (
        <form noValidate onSubmit={(event) => void form.submit(event,
          (data) => ({
            displayName: nameError(fieldValue(data, "displayName").trim()),
            email: emailError(fieldValue(data, "email").trim()),
            password: passwordError(fieldValue(data, "password")),
          }),
          async (data) => {
            const { data: registered } = await authApi.register({
              displayName: fieldValue(data, "displayName").trim(),
              email: fieldValue(data, "email").trim(),
              password: fieldValue(data, "password"),
            });
            setSentTo(registered.user.email);
          },
        )}>
          <fieldset disabled={form.pending}>
            <TextField label="Tên hiển thị" name="displayName" autoComplete="name" maxLength={120} required error={form.issues.displayName} />
            <TextField label="Email" name="email" type="email" autoComplete="email" maxLength={320} required error={form.issues.email} />
            <TextField label="Mật khẩu" name="password" type="password" autoComplete="new-password" maxLength={72} required error={form.issues.password} />
          </fieldset>
          <p className="field-hint">Mật khẩu dài 8–72 ký tự và có chữ hoa, chữ thường, số.</p>
          <SubmitArea label="Đăng ký" pending={form.pending} error={form.error} />
        </form>
      )}
    </AuthForm>
  );
}
