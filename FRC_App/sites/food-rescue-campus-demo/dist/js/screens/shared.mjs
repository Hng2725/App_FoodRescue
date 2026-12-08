import {routeFor} from '../core/router.mjs';
import {appHeader, button, emptyState, escapeHtml, field, screenFrame, statusChip} from '../ui/components.mjs';
import {icon} from '../assets.mjs';

const authBrand = `<div class="auth-brand"><span class="auth-brand__logo">F</span><div><b>FoodRescue</b><small>Campus</small></div></div>`;
const roleCard = (role, iconName, title, copy) => `<button class="role-card" type="button" data-demo-role="${role}">${icon(iconName)}<span><b>${title}</b><small>${copy}</small></span>${icon('arrow')}</button>`;

function authScreen(content, className = '') {
  return screenFrame({nav: false, className: `auth-screen ${className}`, content});
}

function renderNotifications(state) {
  const userId = state.session.userId;
  const items = state.notifications.filter(item => item.userId === userId);
  return screenFrame({role: state.session.activeRole, active: 'notifications', content: `${appHeader({title: 'Thông báo', action: '<button class="text-button" data-action="read-all">Đọc tất cả</button>'})}<div class="content-stack">${items.length ? items.map(item => `<article class="notification-card ${item.read ? '' : 'is-unread'}"><span class="notification-card__icon">${icon(item.type === 'ORDER_READY' ? 'bag' : 'bell')}</span><div><h2>${escapeHtml(item.title)}</h2><p>${escapeHtml(item.body)}</p><small>${item.read ? 'Đã đọc' : 'Vừa nhận'}</small></div></article>`).join('') : emptyState({iconName: 'bell', title: 'Chưa có thông báo', message: 'Tin mới sẽ xuất hiện tại đây.'})}</div>`});
}

function renderProfile(state, editing = false) {
  const user = state.users.find(item => item.id === state.session.userId) ?? state.users[0];
  const content = `${appHeader({title: editing ? 'Sửa hồ sơ' : 'Hồ sơ'})}<div class="content-stack">${editing ? `<form data-form="profile">${field({label: 'Họ và tên', name: 'name', value: user.name, required: true})}${field({label: 'Email', name: 'email', type: 'email', value: user.email, required: true})}${field({label: 'Số điện thoại', name: 'phone', value: user.phone})}${button('Lưu thay đổi', {type: 'submit'})}</form>` : `<section class="profile-hero"><div class="avatar">${escapeHtml(user.name.slice(0, 1))}</div><h2>${escapeHtml(user.name)}</h2><p>${escapeHtml(user.email)}</p>${statusChip(user.status)}</section><div class="settings-list"><a href="${routeFor('shared', 'profile-edit')}">Sửa hồ sơ ${icon('arrow')}</a><a href="${routeFor('shared', 'change-password')}">Đổi mật khẩu ${icon('arrow')}</a><a href="${routeFor('shared', 'permissions')}">Quyền ứng dụng ${icon('arrow')}</a><button data-action="sign-out">Đăng xuất ${icon('arrow')}</button></div>`}</div>`;
  return screenFrame({role: state.session.activeRole, active: 'profile', content});
}

const systemContent = mode => ({
  loading: `<section class="system-state" data-state="loading"><span class="spinner"></span><h2>Đang tải dữ liệu</h2><p>Một chút thôi nhé…</p></section>`,
  empty: `<section class="system-state" data-state="empty">${emptyState({title: 'Chưa có dữ liệu', message: 'Nội dung mới sẽ xuất hiện tại đây.'})}</section>`,
  offline: `<section class="system-state" data-state="offline"><div class="state-art">↯</div><h2>Bạn đang mất mạng</h2><p>Kiểm tra kết nối rồi thử lại.</p>${button('Thử lại', {action: 'retry'})}</section>`,
  'server-error': `<section class="system-state" data-state="server-error"><div class="state-art">!</div><h2>Không tải được dữ liệu</h2><p>Máy chủ đang bận. Hãy thử lại sau.</p>${button('Thử lại', {action: 'retry'})}</section>`,
}[mode] ?? '');

export function renderSharedScreen({screen, state, params = {}}) {
  switch (screen) {
    case 'splash': return authScreen(`<div class="splash-content"><span class="auth-brand__logo auth-brand__logo--large">F</span><h1>FoodRescue</h1><p>Cứu món ngon, tiết kiệm mỗi ngày</p><span class="spinner"></span></div>`, 'splash-screen');
    case 'welcome': return authScreen(`<div class="welcome-art"><span>🥗</span><span>♻</span></div>${authBrand}<h1>Món ngon cuối ngày,<br><em>giá nhẹ cho sinh viên.</em></h1><p>Đặt trước · Nhận tại quán · Thanh toán khi nhận</p>${button('Bắt đầu', {attributes: `data-navigate="${routeFor('shared', 'role-select')}"`})}<button class="text-button" data-navigate="${routeFor('shared', 'sign-in')}">Đã có tài khoản? Đăng nhập</button>`);
    case 'role-select': return authScreen(`${appHeader({title: 'Bạn là ai?', back: routeFor('shared', 'welcome')})}<div class="content-stack"><p class="lead">Chọn vai trò để tiếp tục</p>${roleCard('student', 'user', 'Sinh viên', 'Tìm và đặt suất ăn')}${roleCard('store', 'store', 'Cửa hàng', 'Đăng món, quản lý đơn')}</div>`);
    case 'sign-in': return authScreen(`${appHeader({title: 'Đăng nhập', back: routeFor('shared', 'welcome')})}<form class="content-stack" data-form="sign-in">${field({label: 'Email', name: 'email', type: 'email', placeholder: 'ban@truong.edu.vn', required: true})}${field({label: 'Mật khẩu', name: 'password', type: 'password', placeholder: '••••••••', required: true})}<a class="inline-link" href="${routeFor('shared', 'forgot-password')}">Quên mật khẩu?</a>${button('Đăng nhập', {type: 'submit'})}</form><div class="demo-login"><span>Vào nhanh bản demo</span><div>${['student', 'store', 'admin'].map(role => `<button type="button" data-demo-role="${role}">${role === 'student' ? 'Sinh viên' : role === 'store' ? 'Cửa hàng' : 'Admin'}</button>`).join('')}</div></div>`);
    case 'student-register': return authScreen(`${appHeader({title: 'Tạo tài khoản', subtitle: 'Sinh viên', back: routeFor('shared', 'role-select')})}<form class="content-stack" data-form="register">${field({label: 'Họ và tên', name: 'name', required: true})}${field({label: 'Email', name: 'email', type: 'email', required: true})}${field({label: 'Số điện thoại', name: 'phone', required: true})}${field({label: 'Mật khẩu', name: 'password', type: 'password', required: true, hint: 'Tối thiểu 8 ký tự'})}${button('Tiếp tục xác minh', {type: 'submit'})}</form>`);
    case 'store-register': return authScreen(`${appHeader({title: 'Tạo tài khoản', subtitle: 'Cửa hàng', back: routeFor('shared', 'role-select')})}<form class="content-stack" data-form="register">${field({label: 'Tên cửa hàng', name: 'name', required: true})}${field({label: 'Email quản lý', name: 'email', type: 'email', required: true})}${field({label: 'Số điện thoại', name: 'phone', required: true})}${field({label: 'Mật khẩu', name: 'password', type: 'password', required: true})}${button('Tiếp tục thiết lập', {type: 'submit'})}</form>`);
    case 'forgot-password': return authScreen(`${appHeader({title: 'Quên mật khẩu', back: routeFor('shared', 'sign-in')})}<div class="content-stack"><div class="round-illustration">✉</div><p class="lead centered">Nhập email để nhận liên kết đặt lại mật khẩu.</p><form data-form="forgot">${field({label: 'Email', name: 'email', type: 'email', required: true})}${button('Gửi liên kết', {type: 'submit'})}</form></div>`);
    case 'reset-confirmation': return authScreen(`<div class="success-view"><span>✓</span><h1>Đã gửi liên kết</h1><p>Kiểm tra hộp thư của bạn.</p><a class="button button--primary" href="${routeFor('shared', 'sign-in')}">Về đăng nhập</a></div>`);
    case 'notifications': return renderNotifications(state);
    case 'profile': return renderProfile(state, false);
    case 'profile-edit': return renderProfile(state, true);
    case 'change-password': return screenFrame({role: state.session.activeRole, content: `${appHeader({title: 'Đổi mật khẩu', back: routeFor('shared', 'profile')})}<form class="content-stack" data-form="password">${field({label: 'Mật khẩu hiện tại', name: 'current', type: 'password', required: true})}${field({label: 'Mật khẩu mới', name: 'next', type: 'password', required: true})}${field({label: 'Nhập lại mật khẩu', name: 'confirm', type: 'password', required: true})}${button('Cập nhật mật khẩu', {type: 'submit'})}</form>`});
    case 'permissions': return screenFrame({role: state.session.activeRole, content: `${appHeader({title: 'Quyền ứng dụng', back: routeFor('shared', 'profile')})}<div class="content-stack permission-list">${[['location', 'Vị trí', 'Tìm món gần bạn'], ['camera', 'Camera', 'Chụp giấy tờ và món ăn'], ['bell', 'Thông báo', 'Không bỏ lỡ giờ nhận món']].map(([name, title, copy]) => `<article>${icon(name)}<div><h2>${title}</h2><p>${copy}</p></div><button class="switch is-on" data-action="toggle-permission" aria-label="Bật tắt ${title}" aria-pressed="true"><span></span></button></article>`).join('')}</div>`});
    case 'location-fallback': return screenFrame({role: state.session.activeRole, content: `${appHeader({title: 'Chọn khu vực'})}<form class="content-stack" data-form="location"><div class="round-illustration">${icon('location')}</div><p class="lead centered">Bạn vẫn có thể tìm món mà không cần GPS.</p><label class="field"><span>Tỉnh / thành phố</span><select name="city"><option>TP. Hồ Chí Minh</option><option>Hà Nội</option><option>Đà Nẵng</option></select></label><label class="field"><span>Quận / huyện</span><select name="district"><option>Quận 3</option><option>Quận 1</option><option>Bình Thạnh</option></select></label>${button('Dùng khu vực này', {type: 'submit'})}</form>`});
    case 'system-states': return screenFrame({role: state.session.activeRole, nav: false, content: systemContent(params.mode ?? 'offline')});
    default: return screenFrame({role: state.session.activeRole, content: emptyState({title: 'Không tìm thấy màn hình', message: 'Hãy chọn lại từ danh mục demo.'})});
  }
}
