import { Link } from "react-router-dom";
import { PageHeading } from "../shared/components/PageHeading";

export default function NotFoundPage() {
  return (
    <section className="page error-page">
      <PageHeading title="Không tìm thấy trang" />
      <p>Kiểm tra lại đường dẫn hoặc quay về trang chủ.</p>
      <Link to="/" className="button primary">Về trang chủ</Link>
    </section>
  );
}
