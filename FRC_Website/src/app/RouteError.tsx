import { isRouteErrorResponse, Link, useRouteError } from "react-router-dom";
import { PageHeading } from "../shared/components/PageHeading";

export function RouteError() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  return (
    <section className="page error-page">
      <PageHeading title={missing ? "Không tìm thấy trang" : "Không thể hiển thị trang"} />
      <p>{missing ? "Kiểm tra lại đường dẫn hoặc quay về trang chủ." : "Tải lại trang để thử lại."}</p>
      <div className="actions">
        <Link to="/" className="button primary">Về trang chủ</Link>
        {!missing && <button type="button" className="button secondary" onClick={() => window.location.reload()}>Tải lại</button>}
      </div>
    </section>
  );
}
