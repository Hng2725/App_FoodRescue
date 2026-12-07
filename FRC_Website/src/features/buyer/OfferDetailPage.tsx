import { useCallback } from "react";
import { Link, useParams } from "react-router-dom";
import { downloadFile } from "../../shared/api/files";
import { ApiError, apiErrorMessage } from "../../shared/api/http";
import { PageHeading } from "../../shared/components/PageHeading";
import { Status } from "../../shared/components/Status";
import { useApiResource } from "../../shared/hooks/useApiResource";
import { getOffer, money, pickupTime } from "./catalog-api";

function OfferImage({ id, alt }: { id: string; alt: string }) {
  const load = useCallback((signal: AbortSignal) => downloadFile(id, { signal }), [id]);
  const image = useApiResource(load);
  return image.data ? <img className="offer-photo" src={image.data.url} alt={alt} width={640} height={426} /> : null;
}

export default function OfferDetailPage() {
  const { offerId = "" } = useParams();
  const load = useCallback((signal: AbortSignal) => getOffer(offerId, signal), [offerId]);
  const offer = useApiResource(load);
  const missing = offer.error instanceof ApiError && offer.error.status === 404;
  const data = offer.data;

  return (
    <section className="page offer-detail">
      <Link className="back-link" to="/offers">← Tất cả phần ăn</Link>
      <PageHeading title={data?.title ?? (missing ? "Không tìm thấy phần ăn" : "Chi tiết phần ăn")} />
      {offer.status === "loading" && <Status>Đang tải phần ăn…</Status>}
      {offer.status === "error" && <Status error>{apiErrorMessage(offer.error)}</Status>}
      {data && (
        <div className="surface">
          {data.images[0] && <OfferImage id={data.images[0].file.id} alt={data.title} />}
          <p className="offer-prices"><strong>{money.format(data.rescuePriceVnd)}</strong> <del>{money.format(data.originalPriceVnd)}</del></p>
          {data.description && <p>{data.description}</p>}
          <dl>
            <dt>Nhận tại {data.store.name}</dt><dd>{data.store.addressLine}, {data.store.city}</dd>
            <dt>Khung giờ nhận</dt><dd>{pickupTime.formatRange(new Date(data.pickupStartAt), new Date(data.pickupEndAt))}</dd>
            <dt>Số lượng</dt><dd>Còn {data.availableQuantity} suất</dd>
            {data.allergens.length > 0 && <><dt>Chất gây dị ứng</dt><dd>{data.allergens.map(({ allergen }) => allergen.name).join(", ")}</dd></>}
          </dl>
        </div>
      )}
    </section>
  );
}
