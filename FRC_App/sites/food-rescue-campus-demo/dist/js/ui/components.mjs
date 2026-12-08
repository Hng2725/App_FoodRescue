import {icon} from '../assets.mjs';
import {routeFor} from '../core/router.mjs';

export const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));

export const formatCurrency = value => new Intl.NumberFormat('vi-VN', {style: 'currency', currency: 'VND', maximumFractionDigits: 0}).format(value);

export function appHeader({title, subtitle = '', back = '', action = ''}) {
  return `<header class="app-header">${back ? `<a class="icon-button" href="${back}" aria-label="Quay lại">${icon('back')}</a>` : '<span class="header-spacer"></span>'}<div class="app-header__copy"><h1>${escapeHtml(title)}</h1>${subtitle ? `<p>${escapeHtml(subtitle)}</p>` : ''}</div>${action || '<span class="header-spacer"></span>'}</header>`;
}

const navItems = {
  student: [
    ['student-home', 'home', 'Trang chủ'], ['student-search', 'search', 'Tìm kiếm'], ['student-orders', 'bag', 'Đơn hàng'], ['notifications', 'bell', 'Thông báo'], ['profile', 'user', 'Hồ sơ'],
  ],
  store: [
    ['store-dashboard', 'grid', 'Tổng quan'], ['store-offers', 'store', 'Suất ăn'], ['store-orders', 'bag', 'Đơn hàng'], ['store-notifications', 'bell', 'Thông báo'], ['store-more', 'more', 'Thêm'],
  ],
  admin: [
    ['admin-dashboard', 'grid', 'Tổng quan'], ['admin-approvals', 'shield', 'Phê duyệt'], ['admin-reports', 'bell', 'Báo cáo'], ['admin-users', 'user', 'Tài khoản'], ['admin-more', 'more', 'Thêm'],
  ],
};

export function bottomNav(role, active) {
  const items = navItems[role] ?? navItems.student;
  return `<nav class="bottom-nav" aria-label="Điều hướng chính">${items.map(([screen, iconName, label]) => {
    const targetRole = ['notifications', 'profile'].includes(screen) ? 'shared' : role;
    return `<a href="${routeFor(targetRole, screen)}" class="bottom-nav__item ${active === screen ? 'is-active' : ''}" aria-label="${label}">${icon(iconName)}<span>${label}</span></a>`;
  }).join('')}</nav>`;
}

const statuses = {
  DRAFT: ['Bản nháp', 'neutral'], PENDING: ['Chờ duyệt', 'warning'], APPROVED: ['Đã duyệt', 'success'], REJECTED: ['Bị từ chối', 'danger'],
  ACTIVE: ['Đang hoạt động', 'success'], EXPIRED: ['Đã hết hạn', 'neutral'], PUBLISHED: ['Đang bán', 'success'], SOLD_OUT: ['Hết suất', 'danger'], CANCELLED: ['Đã hủy', 'neutral'],
  RESERVED: ['Đã đặt', 'blue'], READY: ['Sẵn sàng', 'success'], PICKED_UP: ['Đã nhận', 'success'], CANCELLED_BY_STUDENT: ['Bạn đã hủy', 'neutral'], CANCELLED_BY_STORE: ['Cửa hàng hủy', 'danger'], NO_SHOW: ['Không đến nhận', 'danger'],
  OPEN: ['Chờ xử lý', 'warning'], RESOLVED: ['Đã xử lý', 'success'], SUSPENDED: ['Tạm khóa', 'danger'],
};

export function statusChip(status) {
  const [label, tone] = statuses[status] ?? [String(status), 'neutral'];
  return `<span class="status-chip status-chip--${tone}"><span aria-hidden="true"></span>${escapeHtml(label)}</span>`;
}

export function button(label, {action = '', kind = 'primary', type = 'button', attributes = ''} = {}) {
  return `<button type="${type}" class="button button--${kind}" ${action ? `data-action="${action}"` : ''} ${attributes}>${escapeHtml(label)}</button>`;
}

export function field({label, name, type = 'text', value = '', placeholder = '', required = false, hint = ''}) {
  return `<label class="field"><span>${escapeHtml(label)}${required ? '<b aria-hidden="true">*</b>' : ''}</span><input type="${type}" name="${escapeHtml(name)}" value="${escapeHtml(value)}" placeholder="${escapeHtml(placeholder)}" ${required ? 'required' : ''} />${hint ? `<small>${escapeHtml(hint)}</small>` : ''}</label>`;
}

export function emptyState({iconName = 'bag', title, message, action = ''}) {
  return `<section class="empty-state">${icon(iconName)}<h2>${escapeHtml(title)}</h2><p>${escapeHtml(message)}</p>${action}</section>`;
}

export function screenFrame({role = 'student', active = '', content, nav = true, className = ''}) {
  return `<section class="app-screen ${escapeHtml(className)}"><div class="screen-scroll">${content}</div>${nav ? bottomNav(role, active) : ''}</section>`;
}
