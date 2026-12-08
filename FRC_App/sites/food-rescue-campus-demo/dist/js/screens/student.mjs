import {routeFor} from '../core/router.mjs';
import {filterOffers} from '../domain/student-actions.mjs';
import {appHeader, button, emptyState, escapeHtml, field, formatCurrency, screenFrame, statusChip} from '../ui/components.mjs';
import {icon} from '../assets.mjs';

const time = value => new Intl.DateTimeFormat('vi-VN', {hour: '2-digit', minute: '2-digit', timeZone: 'UTC'}).format(new Date(value));
const date = value => new Intl.DateTimeFormat('vi-VN', {day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC'}).format(new Date(value));

const currentStudent = state => {
  const profile = state.studentProfiles.find(item => item.userId === state.session.userId) ?? state.studentProfiles[0];
  const verification = state.studentVerifications.find(item => item.id === profile.verificationId);
  const user = state.users.find(item => item.id === profile.userId);
  return {profile, verification, user};
};

const offerCard = (state, offer, compact = false) => {
  const store = state.storeProfiles.find(item => item.id === offer.storeId);
  return `<a class="offer-card ${compact ? 'offer-card--compact' : ''}" href="${routeFor('student', 'student-offer-detail', {id: offer.id})}"><div class="offer-card__image"><img src="./assets/${offer.image}" alt="${escapeHtml(offer.title)}" />${offer.remaining <= 2 ? `<span>Còn ${offer.remaining}</span>` : ''}</div><div class="offer-card__body"><small>${escapeHtml(store?.name ?? '')} · ${offer.distanceKm} km</small><h3>${escapeHtml(offer.title)}</h3><div class="offer-card__meta"><b>${formatCurrency(offer.price)}</b><s>${formatCurrency(offer.originalPrice)}</s><span>${time(offer.pickupStartAt)}–${time(offer.pickupEndAt)}</span></div></div></a>`;
};

const sectionTitle = (title, action = '') => `<div class="section-title"><h2>${title}</h2>${action}</div>`;

function renderVerification(state) {
  const {profile, verification} = currentStudent(state);
  const variants = {
    DRAFT: `<div class="verification-hero"><span>${icon('camera')}</span><h2>Xác minh thẻ sinh viên</h2><p>Chụp rõ mặt trước thẻ để bắt đầu đặt món.</p></div><form class="content-stack" data-form="student-verification">${field({label: 'Trường học', name: 'school', value: profile.school, required: true})}${field({label: 'Mã sinh viên', name: 'studentCode', value: profile.studentCode, required: true})}<button type="button" class="upload-zone" data-action="choose-student-card">${icon('camera')}<b>Thêm ảnh thẻ</b><small>JPG, PNG · tối đa 5 MB</small></button>${button('Gửi xác minh', {type: 'submit'})}</form>`,
    PENDING: `<div class="status-view status-view--warning"><span>◷</span><h2>Đang chờ duyệt</h2><p>Hồ sơ thường được xử lý trong 24 giờ.</p>${statusChip('PENDING')}</div><div class="info-card"><span>Trường</span><b>${escapeHtml(profile.school)}</b><span>Mã sinh viên</span><b>${escapeHtml(profile.studentCode)}</b></div>`,
    APPROVED: `<div class="status-view status-view--success"><span>✓</span><h2>Đã xác minh</h2><p>Bạn có thể đặt mọi suất ăn đang bán.</p>${statusChip('APPROVED')}</div><a class="button button--primary" href="${routeFor('student', 'student-home')}">Khám phá món gần bạn</a>`,
    REJECTED: `<div class="status-view status-view--danger"><span>!</span><h2>Cần gửi lại hồ sơ</h2><p>${escapeHtml(verification.reason)}</p>${statusChip('REJECTED')}</div>${button('Gửi lại hồ sơ', {action: 'resubmit-student'})}`,
  };
  return screenFrame({role: 'student', content: `${appHeader({title: 'Xác minh sinh viên', back: routeFor('shared', 'profile')})}<div class="content-stack">${variants[verification.status]}</div>`});
}

function renderHome(state) {
  const {user} = currentStudent(state);
  const offers = filterOffers(state, {distanceKm: 10, inStock: true});
  return screenFrame({role: 'student', active: 'student-home', className: 'student-home', content: `<header class="home-header"><div><small>Chào buổi chiều 👋</small><h1>${escapeHtml(user.name)}</h1></div><a href="${routeFor('shared', 'notifications')}" class="icon-button" aria-label="Thông báo">${icon('bell')}<i></i></a></header><button class="location-pill" data-navigate="${routeFor('shared', 'location-fallback')}">${icon('location')}<span>Quận 3, TP.HCM</span>${icon('arrow')}</button><a class="search-launcher" href="${routeFor('student', 'student-search')}">${icon('search')}<span>Tìm món hoặc cửa hàng</span></a><section class="impact-banner"><div><small>Hôm nay cộng đồng đã cứu</small><b>128 suất ăn</b><span>Ít lãng phí, thêm nhiều sẻ chia.</span></div><div class="impact-banner__art">♻</div></section>${sectionTitle('Gần bạn', `<a href="${routeFor('student', 'student-search')}">Xem tất cả</a>`)}<div class="horizontal-list">${offers.map(item => offerCard(state, item, true)).join('')}</div>${sectionTitle('Sắp hết giờ')}<div class="offer-list">${offers.slice().reverse().map(item => offerCard(state, item)).join('')}</div>${sectionTitle('Giá tốt hôm nay')}<div class="price-picks">${offers.map(item => `<a href="${routeFor('student', 'student-offer-detail', {id: item.id})}"><img src="./assets/${item.image}" alt="" /><span><b>${formatCurrency(item.price)}</b><small>${escapeHtml(item.title)}</small></span></a>`).join('')}</div>${sectionTitle('Cửa hàng nổi bật')}<a class="store-highlight" href="${routeFor('student', 'student-store-detail', {id: 'store-active'})}"><span class="store-highlight__logo">BX</span><div><b>Bếp Xanh</b><small>★ 4.9 · 0,8 km · 2 ưu đãi</small></div>${icon('arrow')}</a>`});
}

function renderSearch(state) {
  const offers = filterOffers(state, {distanceKm: 10, inStock: true});
  return screenFrame({role: 'student', active: 'student-search', content: `${appHeader({title: 'Tìm món'})}<div class="search-bar"><span>${icon('search')}</span><input type="search" placeholder="Cơm, bánh mì, cửa hàng…" data-offer-search /><button data-action="open-filters" aria-label="Bộ lọc">☷</button></div><div class="filter-row"><button data-action="open-filters">Trong 5 km</button><button data-action="open-filters">Dưới 40K</button><button data-action="open-filters">Còn hàng</button><a href="${routeFor('student', 'student-map')}">${icon('location')} Bản đồ</a></div>${sectionTitle(`${offers.length} lựa chọn gần bạn`)}<div class="offer-list" data-search-results>${offers.map(item => offerCard(state, item)).join('')}</div>`});
}

function renderFilters() {
  return screenFrame({role: 'student', nav: false, className: 'filter-screen', content: `${appHeader({title: 'Bộ lọc', back: routeFor('student', 'student-search'), action: '<button class="text-button" data-action="clear-filters">Xóa</button>'})}<form class="content-stack" data-form="filters">${sectionTitle('Khoảng cách')}<div class="choice-grid">${[1, 3, 5, 10].map(value => `<label><input type="radio" name="distance" value="${value}" ${value === 5 ? 'checked' : ''} /><span>${value} km</span></label>`).join('')}</div>${sectionTitle('Mức giá')}<input class="range" type="range" min="10000" max="100000" value="50000" /><div class="range-label"><span>10K</span><b>Tối đa 50K</b><span>100K</span></div>${sectionTitle('Giờ nhận')}<div class="choice-grid choice-grid--three">${['Trước 17:00', '17:00–19:00', 'Sau 19:00'].map((label, index) => `<label><input type="radio" name="pickup" ${index === 1 ? 'checked' : ''}/><span>${label}</span></label>`).join('')}</div><label class="toggle-row"><span><b>Chỉ hiện món còn hàng</b><small>Ẩn các món đã bán hết</small></span><input type="checkbox" checked /></label>${button('Áp dụng bộ lọc', {type: 'submit'})}</form>`});
}

function renderMap(state) {
  const offers = filterOffers(state, {distanceKm: 10, inStock: true});
  return screenFrame({role: 'student', active: 'student-search', className: 'map-screen', content: `<div class="map-toolbar"><a class="icon-button" href="${routeFor('student', 'student-search')}" aria-label="Quay lại">${icon('back')}</a><div class="search-bar">${icon('search')}<span>Món gần bạn</span></div></div><div class="fake-map" aria-label="Bản đồ mô phỏng"><span class="street street--one"></span><span class="street street--two"></span><button class="map-pin map-pin--one">29K</button><button class="map-pin map-pin--two">32K</button><span class="my-location"></span></div><div class="map-card">${offerCard(state, offers[0])}</div>`});
}

function renderStoreDetail(state, params) {
  const store = state.storeProfiles.find(item => item.id === (params.id ?? params.storeId)) ?? state.storeProfiles[0];
  const offers = state.offers.filter(item => item.storeId === store.id && item.status === 'PUBLISHED');
  return screenFrame({role: 'student', content: `<div class="store-cover"><a class="icon-button" href="${routeFor('student', 'student-home')}" aria-label="Quay lại">${icon('back')}</a><span class="store-cover__logo">BX</span></div><section class="store-info"><div><h1>${escapeHtml(store.name)}</h1><p>★ ${store.rating} · ${store.distanceKm} km</p></div>${statusChip('ACTIVE')}<p>${escapeHtml(store.description)}</p><div class="store-actions"><a href="${routeFor('student', 'student-map')}">${icon('location')} Chỉ đường</a><button data-action="report-store">⚑ Báo cáo</button></div></section>${sectionTitle('Ưu đãi đang bán')}<div class="offer-list">${offers.length ? offers.map(item => offerCard(state, item)).join('') : emptyState({title: 'Chưa có món', message: 'Cửa hàng chưa đăng ưu đãi mới.'})}</div>`});
}

function renderOfferDetail(state, params) {
  const offer = state.offers.find(item => item.id === params.id) ?? state.offers.find(item => item.status === 'PUBLISHED');
  const store = state.storeProfiles.find(item => item.id === offer.storeId);
  const {verification} = currentStudent(state);
  const cancelDeadline = new Date(new Date(offer.pickupEndAt).getTime() - 2 * 60 * 60 * 1000).toISOString();
  const reserve = offer.status !== 'PUBLISHED' || offer.remaining <= 0
    ? `<div class="sticky-action"><div><small>T\u00ecnh tr\u1ea1ng</small><b>\u0110\u00e3 h\u1ebft su\u1ea5t</b></div><button type="button" class="button" disabled>H\u1ebft m\u00f3n</button></div>`
    : verification.status === 'APPROVED'
    ? `<div class="sticky-action"><div><small>Gi\u00e1 \u01b0u \u0111\u00e3i</small><b>${formatCurrency(offer.price)}</b></div>${button('\u0110\u1eb7t m\u00f3n', {action: 'reserve-offer', attributes: `data-offer-id="${offer.id}"`})}</div>`
    : `<div class="verification-gate"><div><b>C\u1ea7n x\u00e1c minh sinh vi\u00ean</b><small>Ho\u00e0n t\u1ea5t h\u1ed3 s\u01a1 \u0111\u1ec3 \u0111\u1eb7t m\u00f3n.</small></div><a href="${routeFor('student', 'student-verification')}">X\u00e1c minh</a></div>`;
  return screenFrame({role: 'student', nav: false, className: 'offer-detail-screen', content: `<div class="offer-hero"><img src="./assets/${offer.image}" alt="${escapeHtml(offer.title)}" /><a class="icon-button" href="${routeFor('student', 'student-home')}" aria-label="Quay lại">${icon('back')}</a><button class="icon-button" data-action="share" aria-label="Chia sẻ">↗</button><div class="gallery-dots"><b></b><span></span><span></span></div></div><div class="offer-detail"><div class="offer-detail__store"><span>BX</span><a href="${routeFor('student', 'student-store-detail', {id: store.id})}">${escapeHtml(store.name)} · ★ ${store.rating}</a></div><h1>${escapeHtml(offer.title)}</h1><div class="price-line"><b>${formatCurrency(offer.price)}</b><s>${formatCurrency(offer.originalPrice)}</s><span>-${Math.round((1 - offer.price / offer.originalPrice) * 100)}%</span></div><p class="stock-line">Còn ${offer.remaining} suất</p><p>${escapeHtml(offer.description)}</p><div class="pickup-card"><span>${icon('bag')}</span><div><small>Khung giờ nhận</small><b>${time(offer.pickupStartAt)} – ${time(offer.pickupEndAt)}, ${date(offer.pickupEndAt)}</b><small>Hạn hủy: ${time(cancelDeadline)}</small></div></div>${sectionTitle('Thành phần')}<div class="tag-row">${offer.ingredients.map(item => `<span>${escapeHtml(item)}</span>`).join('')}</div>${sectionTitle('Dị ứng')}<div class="allergy-note">${offer.allergens.length ? `⚠ Có chứa: ${offer.allergens.map(escapeHtml).join(', ')}` : '✓ Không có cảnh báo dị ứng'}</div></div>${reserve}`});
}

function renderCheckout(state, params) {
  const offer = state.offers.find(item => item.id === params.id) ?? state.offers[0];
  const store = state.storeProfiles.find(item => item.id === offer.storeId);
  if (offer.status !== 'PUBLISHED' || offer.remaining <= 0) {
    return screenFrame({role: 'student', nav: false, content: `${appHeader({title: 'X\u00e1c nh\u1eadn \u0111\u1eb7t m\u00f3n', back: routeFor('student', 'student-offer-detail', {id: offer.id})})}<div class="content-stack">${emptyState({title: 'Su\u1ea5t \u0103n \u0111\u00e3 h\u1ebft', message: 'B\u1ea1n c\u00f3 th\u1ec3 quay l\u1ea1i \u0111\u1ec3 ch\u1ecdn \u01b0u \u0111\u00e3i kh\u00e1c.', action: `<a class="button button--primary" href="${routeFor('student', 'student-search')}">T\u00ecm m\u00f3n kh\u00e1c</a>`})}</div>`});
  }
  return screenFrame({role: 'student', nav: false, content: `${appHeader({title: 'Xác nhận đặt món', back: routeFor('student', 'student-offer-detail', {id: offer.id})})}<form class="content-stack" data-form="reservation" data-offer-id="${offer.id}"><article class="checkout-offer"><img src="./assets/${offer.image}" alt="" /><div><small>${escapeHtml(store.name)}</small><h2>${escapeHtml(offer.title)}</h2><b>${formatCurrency(offer.price)}</b></div></article><div class="quantity-row"><span><b>Số lượng</b><small>Còn ${offer.remaining} suất</small></span><div class="stepper"><button type="button" data-action="quantity-down">−</button><input name="quantity" value="1" inputmode="numeric" aria-label="Số lượng" /><button type="button" data-action="quantity-up">+</button></div></div><div class="pickup-card"><span>${icon('location')}</span><div><small>Nhận tại ${escapeHtml(store.name)}</small><b>${time(offer.pickupStartAt)} – ${time(offer.pickupEndAt)}</b><small>${escapeHtml(store.address)}</small></div></div><label class="payment-choice"><span>₫</span><div><b>Thanh toán khi nhận</b><small>Trả trực tiếp tại cửa hàng</small></div><input type="radio" checked /></label><div class="total-row"><span>Tổng cộng</span><b data-order-total>${formatCurrency(offer.price)}</b></div>${button('Xác nhận đặt món', {type: 'submit'})}<p class="fine-print">Bạn có thể hủy trước giờ kết thúc nhận món ít nhất 2 giờ.</p></form>`});
}

function renderSuccess(state, params) {
  const order = state.orders.find(item => item.id === params.orderId) ?? state.orders.at(-1);
  return screenFrame({role: 'student', nav: false, content: `<div class="success-view success-view--order"><span>✓</span><small>Đặt món thành công</small><h1>${escapeHtml(order?.code ?? 'FRC-DEMO')}</h1><p>Cửa hàng sẽ báo khi món sẵn sàng.</p><div class="pickup-ticket"><small>Giờ nhận</small><b>${time(state.offers.find(item => item.id === order?.offerId)?.pickupStartAt)}</b><span>Thanh toán khi nhận</span></div><a class="button button--primary" href="${routeFor('student', 'student-order-detail', {orderId: order?.id})}">Xem đơn hàng</a><a class="text-button" href="${routeFor('student', 'student-home')}">Tiếp tục khám phá</a></div>`});
}

function orderCard(state, order) {
  const offer = state.offers.find(item => item.id === order.offerId);
  return `<a class="order-card" href="${routeFor('student', 'student-order-detail', {orderId: order.id})}"><img src="./assets/${offer?.image ?? 'food-rice.svg'}" alt="" /><div><span>${statusChip(order.status)} <small>${escapeHtml(order.code)}</small></span><h3>${escapeHtml(offer?.title ?? 'Suất ăn')}</h3><p>${order.quantity} suất · ${formatCurrency(order.total)}</p></div>${icon('arrow')}</a>`;
}

function renderOrders(state) {
  const {profile} = currentStudent(state);
  const orders = state.orders.filter(item => item.studentId === profile.id);
  return screenFrame({role: 'student', active: 'student-orders', content: `${appHeader({title: 'Đơn của tôi'})}<div class="segmented"><button class="is-active">Đang nhận</button><button>Đã xong</button><button>Đã hủy</button></div><div class="content-stack">${orders.map(item => orderCard(state, item)).join('')}</div>`});
}

function renderOrderDetail(state, params) {
  const order = state.orders.find(item => item.id === (params.orderId ?? params.id)) ?? state.orders[0];
  const offer = state.offers.find(item => item.id === order.offerId);
  const store = state.storeProfiles.find(item => item.id === order.storeId);
  const steps = [['RESERVED', 'Đã đặt món'], ['READY', 'Sẵn sàng nhận'], ['PICKED_UP', 'Đã nhận món']];
  const rank = {RESERVED: 0, READY: 1, PICKED_UP: 2}[order.status] ?? 0;
  const action = order.status === 'READY' ? button('Tôi đã nhận món', {action: 'confirm-pickup', attributes: `data-order-id="${order.id}"`}) : order.status === 'RESERVED' ? `${button('Hủy đơn', {action: 'cancel-order', kind: 'danger', attributes: `data-order-id="${order.id}"`})}` : order.status === 'PICKED_UP' ? `<a class="button button--primary" href="${routeFor('student', 'student-rating', {orderId: order.id})}">Đánh giá cửa hàng</a>` : '';
  return screenFrame({role: 'student', content: `${appHeader({title: order.code, subtitle: 'Chi tiết đơn', back: routeFor('student', 'student-orders')})}<div class="content-stack"><section class="order-status-hero">${statusChip(order.status)}<h2>${order.status === 'READY' ? 'Món đang chờ bạn!' : order.status === 'PICKED_UP' ? 'Cảm ơn bạn đã cứu món' : 'Cửa hàng đang chuẩn bị'}</h2><p>Nhận từ ${time(offer.pickupStartAt)} đến ${time(offer.pickupEndAt)}</p></section><div class="timeline">${steps.map(([status, label], index) => `<div class="${index <= rank ? 'is-done' : ''}"><span>${index < rank ? '✓' : index + 1}</span><b>${label}</b></div>`).join('')}</div><article class="checkout-offer"><img src="./assets/${offer.image}" alt=""/><div><small>${escapeHtml(store.name)}</small><h2>${escapeHtml(offer.title)}</h2><p>${order.quantity} suất</p><b>${formatCurrency(order.total)}</b></div></article><div class="pickup-card"><span>${icon('location')}</span><div><small>Địa điểm nhận</small><b>${escapeHtml(store.name)}</b><small>${escapeHtml(store.address)}</small></div></div>${action}<a class="text-button" href="${routeFor('student', 'student-report', {id: offer.id})}">Báo cáo vấn đề</a></div>`});
}

function renderRating(state, params) {
  const order = state.orders.find(item => item.id === params.orderId) ?? state.orders.find(item => item.status === 'PICKED_UP');
  const store = state.storeProfiles.find(item => item.id === order?.storeId);
  return screenFrame({role: 'student', content: `${appHeader({title: 'Đánh giá', back: routeFor('student', 'student-order-detail', {orderId: order?.id})})}<form class="rating-form" data-form="rating" data-order-id="${order?.id}"><span class="store-highlight__logo">BX</span><h2>${escapeHtml(store?.name ?? 'Cửa hàng')}</h2><p>Trải nghiệm nhận món của bạn thế nào?</p><div class="stars" role="radiogroup" aria-label="Số sao">${[1,2,3,4,5].map(value => `<label><input type="radio" name="rating" value="${value}" ${value === 5 ? 'checked' : ''}/><span>★</span></label>`).join('')}</div><label class="field"><span>Chia sẻ thêm</span><textarea name="comment" placeholder="Món ngon, nhận nhanh…"></textarea></label>${button('Gửi đánh giá', {type: 'submit'})}</form>`});
}

function renderReport(state, params) {
  const offer = state.offers.find(item => item.id === params.id) ?? state.offers[0];
  return screenFrame({role: 'student', content: `${appHeader({title: 'Báo cáo vấn đề', back: routeFor('student', 'student-offer-detail', {id: offer.id})})}<form class="content-stack" data-form="report" data-offer-id="${offer.id}"><p class="lead">Giúp chúng tôi hiểu vấn đề với “${escapeHtml(offer.title)}”.</p><label class="field"><span>Lý do</span><select name="reason" required><option value="">Chọn lý do</option><option>Thông tin chưa đúng</option><option>Vấn đề an toàn thực phẩm</option><option>Hình ảnh không phù hợp</option><option>Khác</option></select></label><label class="field"><span>Chi tiết</span><textarea name="detail" placeholder="Mô tả ngắn gọn…"></textarea></label>${button('Gửi báo cáo', {type: 'submit'})}</form>`});
}

export function renderStudentScreen({screen, state, params = {}}) {
  switch (screen) {
    case 'student-verification': return renderVerification(state);
    case 'student-home': return renderHome(state);
    case 'student-search': return renderSearch(state);
    case 'student-filters': return renderFilters();
    case 'student-map': return renderMap(state);
    case 'student-store-detail': return renderStoreDetail(state, params);
    case 'student-offer-detail': return renderOfferDetail(state, params);
    case 'student-checkout': return renderCheckout(state, params);
    case 'student-reservation-success': return renderSuccess(state, params);
    case 'student-orders': return renderOrders(state);
    case 'student-order-detail': return renderOrderDetail(state, params);
    case 'student-rating': return renderRating(state, params);
    case 'student-report': return renderReport(state, params);
    default: return screenFrame({role: 'student', content: emptyState({title: 'Không tìm thấy', message: 'Màn hình sinh viên chưa tồn tại.'})});
  }
}
