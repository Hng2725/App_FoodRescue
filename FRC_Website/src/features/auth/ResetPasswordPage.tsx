import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Status } from "../../shared/components/Status";
import { authApi } from "./auth-api";
import { AuthForm, fieldValue, SubmitArea, TextField, useAuthForm } from "./AuthForm";
import { passwordError, tokenError } from "./validation";

export default function ResetPasswordPage() {
  const [params, setParams] = useSearchParams();
  const token = params.get("token");
  const form = useAuthForm();
  const [reset, setReset] = useState(false);

  return (
    <AuthForm title="Đặt lại mật khẩu" footer={<Link to="/login">Quay lại đăng nhập</Link>}>
      {reset ? (
        <Status>Mật khẩu đã được cập nhật. Bạn có thể đăng nhập bằng mật khẩu mới.</Status>
      ) : (
        <form noValidate onSubmit={(event) => void form.submit(event,
          (data) => ({
            token: tokenError(fieldValue(data, "token").trim()),
            newPassword: passwordError(fieldValue(data, "newPassword")),
          }),
          async (data) => {
            await authApi.resetPassword({
              token: fieldValue(data, "token").trim(),
              newPassword: fieldValue(data, "newPassword"),
            });
            setReset(true);
            setParams({}, { replace: true });
          },
        )}>
          <fieldset disabled={form.pending}>
            {token === null ? (
              <TextField label="Mã đặt lại mật khẩu" name="token" autoComplete="off" maxLength={512} required error={form.issues.token} />
            ) : (
              <input type="hidden" name="token" value={token} />
            )}
            <TextField label="Mật khẩu mới" name="newPassword" type="password" autoComplete="new-password" maxLength={72} required error={form.issues.newPassword} />
          </fieldset>
          {token !== null && form.issues.token && <Status error>{form.issues.token}</Status>}
          <SubmitArea label="Đổi mật khẩu" pending={form.pending} error={form.error} />
        </form>
      )}
    </AuthForm>
  );
}
