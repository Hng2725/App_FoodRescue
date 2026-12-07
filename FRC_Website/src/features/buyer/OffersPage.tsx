import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { apiErrorMessage } from "../../shared/api/http";
import { PageHeading } from "../../shared/components/PageHeading";
import { Status } from "../../shared/components/Status";
import { useApiResource } from "../../shared/hooks/useApiResource";
import { useDebouncedValue } from "../../shared/hooks/useDebouncedValue";
import { listOffers, money, pickupTime } from "./catalog-api";

export default function OffersPage() {
  const [search, setSearch] = useState("");
  const query = useDebouncedValue(search.trim());
  const [pages, setPages] = useState<string[]>([]);
  const cursor = pages.at(-1) ?? null;
  const load = useCallback((signal: AbortSignal) => listOffers(query, cursor, signal), [query, cursor]);
  const offers = useApiResource(load);

  return (
    <section className="page">
      <PageHeading title="Khám phá phần ăn"><p>Xem giá, cửa hàng và khung giờ nhận.</p></PageHeading>
      <div className="search-field">
        <label htmlFor="offer-search">Tìm món</label>
        <input type="search" id="offer-search" value={search} placeholder="Tên món hoặc mô tả"
          onChange={(event) => { setSearch(event.target.value); setPages([]); }} />
      </div>
      {offers.status === "loading" && <Status>Đang tải phần ăn…</Status>}
      {offers.status === "error" && <Status error>{apiErrorMessage(offers.error)}</Status>}
      {offers.data && (offers.data.items.length === 0 ? <Status>Chưa có phần ăn phù hợp.</Status> : (
        <ul className="offer-list">
          {offers.data.items.map((offer) => (
            <li className="surface offer-card" key={offer.id}>
              <p className="eyebrow">{offer.store.name}</p>
              <h2><Link to={`/offers/${offer.id}`}>{offer.title}</Link></h2>
              <p className="offer-prices"><strong>{money.format(offer.rescuePriceVnd)}</strong> <del>{money.format(offer.originalPriceVnd)}</del></p>
              <p>Nhận từ {pickupTime.format(new Date(offer.pickupStartAt))}</p>
              <p>Còn {offer.availableQuantity} suất</p>
            </li>
          ))}
        </ul>
      ))}
      {(cursor !== null || offers.data?.nextCursor) && (
        <nav className="pagination" aria-label="Trang kết quả">
          <button type="button" className="button secondary" disabled={cursor === null}
            onClick={() => setPages((previous) => previous.slice(0, -1))}>Trang trước</button>
          <button type="button" className="button secondary" disabled={!offers.data?.nextCursor}
            onClick={() => {
              const next = offers.data?.nextCursor;
              if (next) setPages((previous) => [...previous, next]);
            }}>Trang sau</button>
        </nav>
      )}
    </section>
  );
}
