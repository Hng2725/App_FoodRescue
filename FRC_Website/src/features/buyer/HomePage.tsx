import { useEffect } from "react";
import { Link } from "react-router-dom";

export default function HomePage() {
  useEffect(() => { document.title = "FoodRescue Campus"; }, []);
  return (
    <div className="page home">
      <section className="hero">
        <div className="hero-content">
          <p className="eyebrow">FoodRescue Campus</p>
          <h1>Thêm một bữa ngon.<br />Bớt phần lãng phí.</h1>
          <p>Tìm phần ăn còn tốt quanh khuôn viên với giá ưu đãi và nhận trực tiếp tại cửa hàng.</p>
          <Link className="button primary" to="/offers">Khám phá phần ăn <span aria-hidden="true">→</span></Link>
        </div>
        <img className="hero-image" src="/images/campus-lunch-640.jpg"
          srcSet="/images/campus-lunch-640.jpg 640w, /images/campus-lunch-1100.jpg 1100w"
          sizes="(max-width: 720px) 94vw, 530px" width={640} height={427} fetchPriority="high"
          alt="Cơm gà, dưa leo và rau thơm trong hộp giấy" />
      </section>
      <section className="home-info" aria-labelledby="home-how">
        <h2 id="home-how">Một cách đơn giản để giảm lãng phí</h2>
        <div className="info-grid">
          <div><h3>Tìm phần ăn</h3><p>Xem món và giá ưu đãi từ các cửa hàng quanh khuôn viên.</p></div>
          <div><h3>Chọn giờ phù hợp</h3><p>Kiểm tra khung giờ nhận trên từng phần ăn.</p></div>
          <div><h3>Nhận tại cửa hàng</h3><p>Đến chi nhánh ghi trên phần ăn trong khung giờ nhận.</p></div>
        </div>
      </section>
    </div>
  );
}
