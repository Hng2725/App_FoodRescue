import { useEffect, useState } from "react";
import { Link, NavLink, Outlet } from "react-router-dom";
import { useSession } from "../features/auth/session-store";
import { apiErrorMessage } from "../shared/api/http";
import { Status } from "../shared/components/Status";
import { useTheme } from "../shared/theme/ThemeContext";

export function AppLayout() {
  const restore = useSession((state) => state.restore);
  const logout = useSession((state) => state.logout);
  const user = useSession((state) => state.user);
  const status = useSession((state) => state.status);
  const { theme, toggle } = useTheme();
  const [pending, setPending] = useState(false);
  const [logoutError, setLogoutError] = useState("");

  useEffect(() => { void restore(); }, [restore]);

  async function handleLogout() {
    setPending(true);
    setLogoutError("");
    try { await logout(); }
    catch (error) { setLogoutError(apiErrorMessage(error)); }
    finally { setPending(false); }
  }

  return (
    <>
      <a className="skip-link" href="#main">Đến nội dung chính</a>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/" className="brand"><span className="brand-mark" aria-hidden="true">F</span><span>FoodRescue<span> Campus</span></span></Link>
          <nav className="site-nav" aria-label="Điều hướng chính">
            <NavLink to="/offers">Khám phá</NavLink>
            {user?.roles.includes("BUYER") && <><NavLink to="/cart">Giỏ hàng</NavLink><NavLink to="/orders">Đơn của tôi</NavLink></>}
            {user?.roles.includes("MERCHANT") && <NavLink to="/merchant">Cửa hàng</NavLink>}
            {user?.roles.includes("ADMIN") && <NavLink to="/admin">Quản trị</NavLink>}
          </nav>
          <div className="header-actions">
            <button type="button" className="theme-toggle" onClick={toggle}
              aria-label={theme === "light" ? "Bật giao diện tối" : "Bật giao diện sáng"}>
              <span aria-hidden="true">{theme === "light" ? "☾" : "☀"}</span>
            </button>
            {user ? (
              <>
                <NavLink to="/account" className="account-link">Hồ sơ</NavLink>
                <button type="button" className="button secondary compact" disabled={pending}
                  onClick={() => void handleLogout()}>{pending ? "Đang đăng xuất…" : "Đăng xuất"}</button>
              </>
            ) : status !== "loading" && <Link to="/login" className="button secondary compact">Đăng nhập</Link>}
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1}>
        {logoutError && <div className="page page-message"><Status error>{logoutError}</Status></div>}
        <Outlet />
      </main>
      <footer className="site-footer"><span>FoodRescue Campus</span><Link to="/offers">Khám phá phần ăn</Link></footer>
    </>
  );
}
