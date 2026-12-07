import type { RouteObject } from "react-router-dom";
import { Status } from "../shared/components/Status";
import { AppLayout } from "./AppLayout";
import { RequireSession } from "./RequireSession";
import { RouteError } from "./RouteError";

export const routes: RouteObject[] = [{
  element: <AppLayout />,
  errorElement: <RouteError />,
  hydrateFallbackElement: <main className="page"><Status>Đang tải FoodRescue Campus…</Status></main>,
  children: [
    {
      // Keep navigation available if a child screen fails to load.
      errorElement: <RouteError />,
      children: [
        { index: true, lazy: async () => ({ Component: (await import("../features/buyer/HomePage")).default }) },
        { path: "offers", lazy: async () => ({ Component: (await import("../features/buyer/OffersPage")).default }) },
        { path: "offers/:offerId", lazy: async () => ({ Component: (await import("../features/buyer/OfferDetailPage")).default }) },
        { path: "login", lazy: async () => ({ Component: (await import("../features/auth/LoginPage")).default }) },
        { path: "register", lazy: async () => ({ Component: (await import("../features/auth/RegisterPage")).default }) },
        { path: "verify-email", lazy: async () => ({ Component: (await import("../features/auth/VerifyEmailPage")).default }) },
        { path: "forgot-password", lazy: async () => ({ Component: (await import("../features/auth/ForgotPasswordPage")).default }) },
        { path: "reset-password", lazy: async () => ({ Component: (await import("../features/auth/ResetPasswordPage")).default }) },
        { element: <RequireSession />, children: [
          { path: "account", lazy: async () => ({ Component: (await import("../features/auth/AccountPage")).default }) },
        ] },
        { element: <RequireSession role="BUYER" />, children: [
          { path: "cart", lazy: async () => ({ Component: (await import("../features/buyer/BuyerPendingPage")).default }) },
          { path: "orders", lazy: async () => ({ Component: (await import("../features/buyer/BuyerPendingPage")).default }) },
        ] },
        { element: <RequireSession role="MERCHANT" />, children: [
          { path: "merchant/*", lazy: async () => ({ Component: (await import("../features/merchant/MerchantPendingPage")).default }) },
        ] },
        { element: <RequireSession role="ADMIN" />, children: [
          { path: "admin/*", lazy: async () => ({ Component: (await import("../features/trust-admin/AdminPendingPage")).default }) },
        ] },
        { path: "*", lazy: async () => ({ Component: (await import("./NotFoundPage")).default }) },
      ],
    },
  ],
}];
