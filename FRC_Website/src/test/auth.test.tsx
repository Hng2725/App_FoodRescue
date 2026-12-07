import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { routes } from "../app/routes";
import { useSession } from "../features/auth/session-store";
import { ThemeProvider } from "../shared/theme/ThemeContext";
import { failure, success, user, webSession } from "./fixtures";

function visit(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(<ThemeProvider><RouterProvider router={router} /></ThemeProvider>);
  return router;
}

beforeEach(() => {
  useSession.setState({ status: "anonymous", accessToken: null, user: null });
});

describe("auth routes", () => {
  it("validates an email and connects the input with its error", async () => {
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    visit("/register");
    const actions = userEvent.setup();
    const email = await screen.findByLabelText("Email");
    await actions.type(email, "invalid");
    await actions.click(screen.getByRole("button", { name: "Đăng ký" }));
    expect(email).toHaveAccessibleDescription("Nhập địa chỉ email hợp lệ.");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("registers a non-campus email and shows the verification step", async () => {
    const fetch = vi.fn().mockResolvedValue(success({ user: user() }));
    vi.stubGlobal("fetch", fetch);
    visit("/register");
    const actions = userEvent.setup();
    await actions.type(await screen.findByLabelText("Tên hiển thị"), "Demo Buyer");
    await actions.type(screen.getByLabelText("Email"), "buyer@example.com");
    await actions.type(screen.getByLabelText("Mật khẩu"), "Strong123");
    await actions.click(screen.getByRole("button", { name: "Đăng ký" }));
    expect(await screen.findByText("buyer@example.com")).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/v1/auth/register", expect.objectContaining({ method: "POST" }));
  });

  it("shows the server credential error after a failed login", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(failure(401, "AUTH_INVALID_CREDENTIALS")));
    visit("/login");
    const actions = userEvent.setup();
    await actions.type(await screen.findByLabelText("Email"), "buyer@example.com");
    await actions.type(screen.getByLabelText("Mật khẩu"), "WrongPass123");
    await actions.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email hoặc mật khẩu chưa đúng.");
  });

  it("signs in through the web endpoint and loads the profile", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(success(webSession()))
      .mockResolvedValueOnce(success({ user: { ...user(), phone: null, avatarFileId: null } }));
    vi.stubGlobal("fetch", fetch);
    const router = visit("/login");
    const actions = userEvent.setup();
    await actions.type(await screen.findByLabelText("Email"), "buyer@example.com");
    await actions.type(screen.getByLabelText("Mật khẩu"), "Strong123");
    await actions.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByRole("heading", { name: "Hồ sơ của tôi" })).toBeInTheDocument();
    expect(await screen.findByDisplayValue("buyer@example.com")).toBeInTheDocument();
    expect(router.state.location.pathname).toBe("/account");
    expect(fetch).toHaveBeenCalledWith("/api/v1/auth/web/login", expect.objectContaining({ credentials: "include" }));
    expect(useSession.getState().accessToken).toBe("test-access-token");
  });

  it("submits the verification link token and removes it from the URL", async () => {
    const token = "x".repeat(64);
    const fetch = vi.fn().mockResolvedValue(success({ verified: true }));
    vi.stubGlobal("fetch", fetch);
    const router = visit("/verify-email?token=" + token);
    await userEvent.click(await screen.findByRole("button", { name: "Xác minh email" }));
    expect(await screen.findByText(/Email đã được xác minh/)).toBeInTheDocument();
    expect(router.state.location.search).toBe("");
    expect(fetch).toHaveBeenCalledWith("/api/v1/auth/email/verify", expect.objectContaining({ body: JSON.stringify({ token }) }));
  });

  it("shows a neutral acknowledgement for password recovery", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(success({ accepted: true })));
    visit("/forgot-password");
    const actions = userEvent.setup();
    await actions.type(await screen.findByLabelText("Email"), "unknown@example.com");
    await actions.click(screen.getByRole("button", { name: "Gửi liên kết" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Nếu email này có tài khoản");
  });

  it("redirects a guest visiting a buyer route", async () => {
    const router = visit("/cart");
    expect(await screen.findByRole("heading", { name: "Đăng nhập" })).toBeInTheDocument();
    expect(router.state.location.state).toEqual({ from: "/cart" });
  });

  it.each(["/admin", "/merchant"])("denies a buyer access to %s", async (path) => {
    useSession.setState({ status: "authenticated", user: user(), accessToken: "test-access-token" });
    visit(path);
    expect(await screen.findByRole("heading", { name: "Không có quyền truy cập" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Quản trị" })).not.toBeInTheDocument();
  });

  it("shows the admin route and both menu roles for a multirole account", async () => {
    useSession.setState({ status: "authenticated", user: user(["BUYER", "ADMIN"]), accessToken: "test-access-token" });
    visit("/admin");
    expect(await screen.findByRole("heading", { name: "Quản trị" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Giỏ hàng" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Quản trị" })).toBeInTheDocument();
  });

  it("restores a session on page load and clears it after logout", async () => {
    useSession.setState({ status: "loading" });
    const fetch = vi.fn().mockResolvedValueOnce(success(webSession()))
      .mockResolvedValueOnce(success({ loggedOut: true }));
    vi.stubGlobal("fetch", fetch);
    visit("/cart");
    expect(await screen.findByRole("heading", { name: "Giỏ hàng" })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/v1/auth/web/refresh", expect.objectContaining({ credentials: "include" }));
    await userEvent.click(screen.getByRole("button", { name: "Đăng xuất" }));
    expect(await screen.findByRole("heading", { name: "Đăng nhập" })).toBeInTheDocument();
    expect(fetch).toHaveBeenCalledWith("/api/v1/auth/web/logout", expect.objectContaining({ method: "POST" }));
    expect(useSession.getState().accessToken).toBeNull();
  });

  it("renders a 404 page with its own title", async () => {
    visit("/unknown");
    expect(await screen.findByRole("heading", { name: "Không tìm thấy trang" })).toBeInTheDocument();
    expect(document.title).toBe("Không tìm thấy trang | FoodRescue Campus");
  });
});
