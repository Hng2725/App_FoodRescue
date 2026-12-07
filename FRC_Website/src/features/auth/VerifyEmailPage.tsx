import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Status } from "../../shared/components/Status";
import { authApi } from "./auth-api";
import { AuthForm, fieldValue, SubmitArea, TextField, useAuthForm } from "./AuthForm";
import { tokenError } from "./validation";

export default function VerifyEmailPage() {
  const [params, setParams] = useSearchParams();
  const token = params.get("token");
  const form = useAuthForm();
  const [verified, setVerified] = useState(false);
  const summary = token ? "Xác nhận để kích hoạt tài khoản." : "Nhập mã từ liên kết xác minh trong email.";

  return (
    <AuthForm title="Xác minh email" summary={verified ? undefined : summary}
      footer={<Link to="/login">Quay lại đăng nhập</Link>}>
      {verified ? (
        <Status>Email đã được xác minh. Bạn có thể đăng nhập.</Status>
      ) : (
        <form noValidate onSubmit={(event) => void form.submit(event,
          (data) => ({ token: tokenError(fieldValue(data, "token").trim()) }),
          async (data) => {
            await authApi.verify({ token: fieldValue(data, "token").trim() });
            setVerified(true);
            setParams({}, { replace: true });
          },
        )}>
          {token === null ? (
            <TextField label="Mã xác minh" name="token" autoComplete="off" maxLength={512} required disabled={form.pending} error={form.issues.token} />
          ) : (
            <input type="hidden" name="token" value={token} />
          )}
          {token !== null && form.issues.token && <Status error>{form.issues.token}</Status>}
          <SubmitArea label="Xác minh email" pending={form.pending} error={form.error} />
        </form>
      )}
    </AuthForm>
  );
}
