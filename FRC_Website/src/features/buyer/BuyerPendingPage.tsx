import { Link, useLocation } from "react-router-dom";
import { PageHeading } from "../../shared/components/PageHeading";

export default function BuyerPendingPage() {
  const { pathname } = useLocation();
  return (
    <section className="page">
      <PageHeading title={pathname === "/cart" ? "Giỏ hàng" : "Đơn của tôi"} />
      <p>Tính năng đặt phần ăn đang được phát triển.</p>
      <Link to="/offers" className="button primary">Xem phần ăn</Link>
    </section>
  );
}
