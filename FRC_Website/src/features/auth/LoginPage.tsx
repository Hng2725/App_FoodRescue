import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthForm, fieldValue, SubmitArea, TextField, useAuthForm } from "./AuthForm";
import { useSession } from "./session-store";
import { emailError, safeReturnPath } from "./validation";

export default function LoginPage() {
  const form = useAuthForm();
  const login = useSession((session) => session.login);
  const navigate = useNavigate();
  const location = useLocation();
  const from: unknown = location.state?.from;

  return (
    <AuthForm title="Đăng nhập" footer={<p>Chưa có tài khoản? <Link to="/register">Đăng ký</Link></p>}>
      <form noValidate onSubmit={(event) => void form.submit(event,
        (data) => ({
          email: emailError(fieldValue(data, "email").trim()),
          password: fieldValue(data, "password") ? undefined : "Nhập mật khẩu.",
        }),
        async (data) => {
          await login({ email: fieldValue(data, "email").trim(), password: fieldValue(data, "password") });
          await navigate(safeReturnPath(from), { replace: true });
        },
      )}>
        <fieldset disabled={form.pending}>
          <TextField label="Email" name="email" type="email" autoComplete="email" maxLength={320} required error={form.issues.email} />
          <TextField label="Mật khẩu" name="password" type="password" autoComplete="current-password" maxLength={72} required error={form.issues.password} />
        </fieldset>
        <Link className="form-link" to="/forgot-password">Quên mật khẩu?</Link>
        <SubmitArea label="Đăng nhập" pending={form.pending} error={form.error} />
      </form>
    </AuthForm>
  );
}
