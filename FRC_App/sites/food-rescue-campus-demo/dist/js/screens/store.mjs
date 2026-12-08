import {routeFor} from '../core/router.mjs';
import {appHeader, button, emptyState, escapeHtml, field, formatCurrency, screenFrame, statusChip} from '../ui/components.mjs';
import {icon} from '../assets.mjs';

const clock = value => new Intl.DateTimeFormat('vi-VN', {hour: '2-digit', minute: '2-digit', timeZone: 'UTC'}).format(new Date(value));
const currentStore = state => state.storeProfiles.find(item => item.userId === state.session.userId) ?? state.storeProfiles[0];
const metric = (iconName, value, label, tone = '') => `<article class="metric-card ${tone}">${icon(iconName)}<b>${value}</b><span>${label}</span></article>`;
const heading = (title, action = '') => `<div class="section-title"><h2>${title}</h2>${action}</div>`;

function verificationScreen(state) {
  const store = currentStore(state); const verification = state.storeVerifications.find(item => item.id === store.verificationId);
  const variants = {
    DRAFT: `<form class="content-stack" data-form="store-verification">${field({label: 'Tên cửa hàng', name: 'name', value: store.name, required: true})}${field({label: 'Số điện thoại', name: 'phone', value: store.phone, required: true})}${field({label: 'Địa chỉ', name: 'address', value: store.address, required: true})}<label class="field"><span>Mô tả</span><textarea name="description">${escapeHtml(store.description)}</textarea></label><button class="upload-zone" type="button" data-action="choose-store-proof">${icon('camera')}<b>Thêm giấy tờ cửa hàng</b><small>Ảnh mẫu dùng trong demo</small></button>${button('Gửi xác minh', {type: 'submit'})}</form>`,
    PENDING: `<div class="status-view status-view--warning"><span>◷</span><h2>Đang chờ duyệt</h2><p>Hồ sơ cửa hàng đang được kiểm tra.</p>${statusChip('PENDING')}</div>`,
    APPROVED: `<div class="status-view status-view--success"><span>✓</span><h2>Cửa hàng đã được duyệt</h2><p>Bạn có thể đăng offer khi gói còn hiệu lực.</p>${statusChip('APPROVED')}</div>`,
    REJECTED: `<div class="status-view status-view--danger"><span>!</span><h2>Cần bổ sung hồ sơ</h2><p>${escapeHtml(verification.reason)}</p>${statusChip('REJECTED')}</div>${button('Gửi lại hồ sơ', {action: 'resubmit-store'})}`,
  };
  return screenFrame({role: 'store', content: `${appHeader({title: 'Xác minh cửa hàng', back: routeFor('store', 'store-more')})}<div class="content-stack">${variants[verification.status]}</div>`});
}

function subscriptionScreen(state) {
  const store = currentStore(state); const subscription = state.subscriptions.find(item => item.storeId === store.id) ?? state.subscriptions[0];
  return screenFrame({role: 'store', content: `${appHeader({title: 'Gói cửa hàng', back: routeFor('store', 'store-more')})}<div class="plan-card"><span class="plan-card__tag">Gói duy nhất</span><h2>Đồng hành 30 ngày</h2><b>${formatCurrency(199000)}<small>/ 30 ngày</small></b><ul><li>Đăng offer không giới hạn</li><li>Quản lý đơn theo thời gian thực</li><li>Thống kê hoạt động cơ bản</li></ul></div><div class="subscription-status"><div><small>Trạng thái hiện tại</small>${statusChip(subscription.status)}</div>${subscription.endAt ? `<p>Còn hiệu lực đến <b>${new Intl.DateTimeFormat('vi-VN').format(new Date(subscription.endAt))}</b></p>` : '<p>Gửi minh chứng để admin kích hoạt.</p>'}</div><a class="button button--primary" href="${routeFor('store', 'store-payment-proof')}">${subscription.status === 'ACTIVE' ? 'Gia hạn gói' : 'Đăng ký gói'}</a>`});
}

function paymentScreen() {
  return screenFrame({role: 'store', content: `${appHeader({title: 'Chuyển khoản', back: routeFor('store', 'store-subscription')})}<form class="content-stack" data-form="payment-proof"><div class="bank-card"><span>FRC</span><small>Ngân hàng</small><b>Vietcombank</b><small>Số tài khoản</small><b>0123 456 789</b><small>Nội dung</small><b>BEPXANH FRC30</b></div><div class="total-row"><span>Số tiền</span><b>${formatCurrency(199000)}</b></div><button class="upload-zone" type="button" data-action="choose-payment-proof">${icon('camera')}<b>Tải minh chứng</b><small>Chọn ảnh biên lai chuyển khoản</small></button>${button('Gửi yêu cầu', {type: 'submit'})}</form>`});
}

function dashboard(state) {
  const store = currentStore(state); const offers = state.offers.filter(item => item.storeId === store.id); const orders = state.orders.filter(item => item.storeId === store.id);
  const active = offers.filter(item => item.status === 'PUBLISHED').length; const reserved = orders.filter(item => ['RESERVED','READY'].includes(item.status)).reduce((sum, item) => sum + item.quantity, 0);
  return screenFrame({role: 'store', active: 'store-dashboard', className: 'store-dashboard', content: `<header class="home-header"><div><small>Hôm nay tại</small><h1>${escapeHtml(store.name)}</h1></div><a class="icon-button" href="${routeFor('store', 'store-notifications')}">${icon('bell')}<i></i></a></header><div class="metrics-grid">${metric('store', active, 'Offer đang bán')}${metric('bag', orders.length, 'Đơn hôm nay', 'metric-card--blue')}${metric('grid', reserved, 'Suất đã đặt')}${metric('user', orders.filter(item => item.status === 'NO_SHOW').length, 'No-show', 'metric-card--warning')}</div><a class="quick-create" href="${routeFor('store', 'store-offer-form')}"><span>＋</span><div><b>Tạo offer mới</b><small>Đăng suất ăn còn lại hôm nay</small></div>${icon('arrow')}</a>${heading('Cần xử lý', `<a href="${routeFor('store', 'store-orders')}">Xem tất cả</a>`)}<div class="attention-list"><a href="${routeFor('store', 'store-orders')}"><span class="attention-icon">${icon('bag')}</span><div><b>${orders.filter(item => item.status === 'RESERVED').length} đơn mới</b><small>Đang chờ xác nhận sẵn sàng</small></div>${icon('arrow')}</a><a href="${routeFor('store', 'store-offers')}"><span class="attention-icon attention-icon--warning">!</span><div><b>Salad chỉ còn 1 suất</b><small>Cập nhật nếu cần</small></div>${icon('arrow')}</a></div>${heading('Đơn gần đây')}<div class="mini-orders">${orders.slice(0,3).map(item => `<a href="${routeFor('store', 'store-order-detail', {orderId: item.id})}"><span>${escapeHtml(item.code)}</span>${statusChip(item.status)}<b>${formatCurrency(item.total)}</b></a>`).join('')}</div>`});
}

function offerRow(state, offer) {
  return `<article class="manager-offer"><img src="./assets/${offer.image}" alt="" /><div><span>${statusChip(offer.status)}</span><h3>${escapeHtml(offer.title)}</h3><p>${formatCurrency(offer.price)} · Còn ${offer.remaining}/${offer.quantity}</p></div><a href="${routeFor('store', 'store-offer-preview', {id: offer.id})}" aria-label="Xem ${escapeHtml(offer.title)}">${icon('arrow')}</a></article>`;
}

function offersScreen(state) {
  const store = currentStore(state); const offers = state.offers.filter(item => item.storeId === store.id);
  return screenFrame({role: 'store', active: 'store-offers', content: `${appHeader({title: 'Suất ăn', action: `<a class="icon-button icon-button--primary" href="${routeFor('store', 'store-offer-form')}" aria-label="Tạo offer">＋</a>`})}<div class="segmented"><button class="is-active">Đang bán</button><button>Bản nháp</button><button>Đã kết thúc</button></div><div class="content-stack">${offers.map(item => offerRow(state, item)).join('')}</div>`});
}

function offerForm(state, params) {
  const store = currentStore(state); const offer = state.offers.find(item => item.id === params.id) ?? {storeId: store.id, title: '', description: '', ingredients: [], allergens: [], originalPrice: '', price: '', quantity: 5, saleStartAt: '', pickupStartAt: '', pickupEndAt: ''};
  return screenFrame({role: 'store', content: `${appHeader({title: offer.id ? 'Sửa offer' : 'Tạo offer', back: routeFor('store', 'store-offers')})}<form class="content-stack" data-form="offer" data-offer-id="${offer.id ?? ''}"><button type="button" class="upload-zone upload-zone--food" data-action="choose-offer-images">${icon('camera')}<b>Thêm ảnh món ăn</b><small>Tối đa 5 ảnh</small></button>${field({label: 'Tên món', name: 'title', value: offer.title, required: true})}<label class="field"><span>Mô tả</span><textarea name="description">${escapeHtml(offer.description)}</textarea></label><div class="form-columns">${field({label: 'Giá gốc', name: 'originalPrice', type: 'number', value: offer.originalPrice, required: true})}${field({label: 'Giá ưu đãi', name: 'price', type: 'number', value: offer.price, required: true})}</div>${field({label: 'Số lượng', name: 'quantity', type: 'number', value: offer.quantity, required: true})}${field({label: 'Thành phần', name: 'ingredients', value: offer.ingredients?.join(', '), placeholder: 'Gạo, gà, rau…'})}${field({label: 'Cảnh báo dị ứng', name: 'allergens', value: offer.allergens?.join(', '), placeholder: 'Mè, đậu nành…'})}${field({label: 'Giờ bắt đầu bán', name: 'saleStartAt', type: 'datetime-local', value: offer.saleStartAt?.slice(0,16)})}<div class="form-columns">${field({label: 'Khung giờ nhận từ', name: 'pickupStartAt', type: 'datetime-local', value: offer.pickupStartAt?.slice(0,16), required: true})}${field({label: 'Khung giờ nhận đến', name: 'pickupEndAt', type: 'datetime-local', value: offer.pickupEndAt?.slice(0,16), required: true})}</div>${button('Lưu bản nháp', {type: 'submit'})}</form>`});
}

function offerPreview(state, params) {
  const offer = state.offers.find(item => item.id === params.id) ?? state.offers[0];
  return screenFrame({role: 'store', content: `${appHeader({title: 'Xem trước offer', back: routeFor('store', 'store-offers'), action: `<a class="text-button" href="${routeFor('store', 'store-offer-form', {id: offer.id})}">Sửa</a>`})}<div class="manager-preview"><img src="./assets/${offer.image}" alt="${escapeHtml(offer.title)}"/><span>${statusChip(offer.status)}</span><h1>${escapeHtml(offer.title)}</h1><div class="price-line"><b>${formatCurrency(offer.price)}</b><s>${formatCurrency(offer.originalPrice)}</s></div><p>${escapeHtml(offer.description)}</p><div class="pickup-card"><span>${icon('bag')}</span><div><small>Khung giờ nhận</small><b>${clock(offer.pickupStartAt)} – ${clock(offer.pickupEndAt)}</b><small>Còn ${offer.remaining}/${offer.quantity} suất</small></div></div></div><div class="content-stack"><button class="button button--primary" data-action="publish-offer" data-offer-id="${offer.id}">Đăng offer</button><button class="button button--danger" data-action="cancel-offer" data-offer-id="${offer.id}">Hủy offer</button></div>`});
}

function ordersScreen(state) {
  const store = currentStore(state); const orders = state.orders.filter(item => item.storeId === store.id);
  return screenFrame({role: 'store', active: 'store-orders', content: `${appHeader({title: 'Đơn nhận món'})}<div class="order-filter-scroll">${['RESERVED','READY','PICKED_UP','CANCELLED_BY_STUDENT','NO_SHOW'].map(status => `<button>${statusChip(status)}</button>`).join('')}</div><div class="pickup-window"><b>Hôm nay · 17:00–20:00</b><span>${orders.filter(item => ['RESERVED','READY'].includes(item.status)).length} đơn cần xử lý</span></div><div class="content-stack">${orders.map(item => { const offer = state.offers.find(row => row.id === item.offerId); return `<a class="store-order-row" href="${routeFor('store', 'store-order-detail', {orderId: item.id})}"><div><span>${statusChip(item.status)}</span><h3>${escapeHtml(item.code)} · ${escapeHtml(offer?.title ?? '')}</h3><p>${item.quantity} suất · ${formatCurrency(item.total)}</p></div>${icon('arrow')}</a>`; }).join('')}</div>`});
}

function orderDetail(state, params) {
  const order = state.orders.find(item => item.id === params.orderId) ?? state.orders[0]; const offer = state.offers.find(item => item.id === order.offerId); const student = state.studentProfiles.find(item => item.id === order.studentId); const user = state.users.find(item => item.id === student?.userId);
  return screenFrame({role: 'store', content: `${appHeader({title: order.code, subtitle: 'Chi tiết đơn', back: routeFor('store', 'store-orders')})}<div class="content-stack"><section class="order-status-hero">${statusChip(order.status)}<h2>${escapeHtml(offer.title)}</h2><p>${order.quantity} suất · ${formatCurrency(order.total)}</p></section><div class="info-card"><span>Khách nhận</span><b>${escapeHtml(user?.name ?? 'Sinh viên')}</b><span>Khung giờ</span><b>${clock(offer.pickupStartAt)}–${clock(offer.pickupEndAt)}</b><span>Thanh toán</span><b>Khi nhận món</b></div>${order.status === 'RESERVED' ? button('Đánh dấu sẵn sàng', {action: 'mark-ready', attributes: `data-order-id="${order.id}"`}) : ''}</div>`});
}

function historyScreen(state) {
  const orders = state.orders.filter(item => item.storeId === currentStore(state).id);
  return screenFrame({role: 'store', content: `${appHeader({title: 'Lịch sử & thống kê', back: routeFor('store', 'store-more')})}<div class="summary-banner"><div><small>Suất đã cứu tháng này</small><b>84</b></div><span>↗ 18%</span></div><div class="metrics-grid metrics-grid--three">${metric('bag', orders.filter(item => item.status === 'PICKED_UP').length, 'Đã nhận')}${metric('user', orders.filter(item => item.status === 'NO_SHOW').length, 'No-show')}${metric('grid', '4.9', 'Đánh giá')}</div>${heading('Lịch sử gần đây')}<div class="mini-orders">${orders.map(item => `<a href="${routeFor('store', 'store-order-detail', {orderId: item.id})}"><span>${item.code}</span>${statusChip(item.status)}<b>${formatCurrency(item.total)}</b></a>`).join('')}</div>`});
}

function notificationsScreen(state) {
  const store = currentStore(state); const items = state.notifications.filter(item => item.userId === store.userId);
  return screenFrame({role: 'store', active: 'store-notifications', content: `${appHeader({title: 'Thông báo'})}<div class="content-stack">${items.map(item => `<article class="notification-card ${item.read ? '' : 'is-unread'}"><span class="notification-card__icon">${icon('bell')}</span><div><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.body)}</p><small>${item.read ? 'Đã đọc' : 'Mới'}</small></div></article>`).join('')}</div>`});
}

function moreScreen() {
  return screenFrame({role: 'store', active: 'store-more', content: `${appHeader({title: 'Thêm'})}<div class="settings-list"><a href="${routeFor('store', 'store-verification')}">Hồ sơ & xác minh ${icon('arrow')}</a><a href="${routeFor('store', 'store-subscription')}">Gói cửa hàng ${icon('arrow')}</a><a href="${routeFor('store', 'store-history')}">Lịch sử & thống kê ${icon('arrow')}</a><a href="${routeFor('shared', 'permissions')}">Quyền ứng dụng ${icon('arrow')}</a><a href="${routeFor('shared', 'profile')}">Tài khoản ${icon('arrow')}</a></div>`});
}

export function renderStoreScreen({screen, state, params = {}}) {
  switch (screen) {
    case 'store-verification': return verificationScreen(state); case 'store-subscription': return subscriptionScreen(state); case 'store-payment-proof': return paymentScreen(); case 'store-dashboard': return dashboard(state); case 'store-offers': return offersScreen(state); case 'store-offer-form': return offerForm(state, params); case 'store-offer-preview': return offerPreview(state, params); case 'store-orders': return ordersScreen(state); case 'store-order-detail': return orderDetail(state, params); case 'store-history': return historyScreen(state); case 'store-notifications': return notificationsScreen(state); case 'store-more': return moreScreen();
    default: return screenFrame({role: 'store', content: emptyState({title: 'Không tìm thấy', message: 'Màn hình cửa hàng chưa tồn tại.'})});
  }
}
