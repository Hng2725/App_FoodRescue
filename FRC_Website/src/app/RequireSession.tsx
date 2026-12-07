import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useSession } from "../features/auth/session-store";
import type { Role } from "../shared/api/types";
import { PageHeading } from "../shared/components/PageHeading";
import { Status } from "../shared/components/Status";

export function RequireSession({ role }: { role?: Role }) {
  const { status, user, restore } = useSession();
  const { pathname, search, hash } = useLocation();
  if (status === "loading") return <Status>Đang khôi phục phiên…</Status>;
  if (status === "unavailable") {
    return <section className="page">
      <PageHeading title="Không thể khôi phục phiên" />
      <button className="button secondary" onClick={() => void restore()}>Thử lại</button>
    </section>;
  }
  if (user === null) return <Navigate replace to="/login" state={{ from: pathname + search + hash }} />;
  if (role !== undefined && !user.roles.includes(role)) {
    return <section className="page"><PageHeading title="Không có quyền truy cập" />
      <p>Tài khoản của bạn chưa có quyền mở trang này.</p></section>;
  }
  return <Outlet />;
}
