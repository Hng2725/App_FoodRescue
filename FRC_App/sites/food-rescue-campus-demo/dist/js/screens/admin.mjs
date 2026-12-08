import {routeFor} from '../core/router.mjs';
import {appHeader, button, emptyState, escapeHtml, formatCurrency, screenFrame, statusChip} from '../ui/components.mjs';
import {icon} from '../assets.mjs';

const metric = (value, label, tone = '') => `<article class="admin-metric ${tone}"><b>${value}</b><span>${label}</span></article>`;
const queueRow = (iconName, title, count, href, tone = '') => `<a class="queue-row" href="${href}"><span class="queue-row__icon ${tone}">${icon(iconName)}</span><div><b>${title}</b><small>${count} hồ sơ đang chờ</small></div><em>${count}</em>${icon('arrow')}</a>`;

function dashboard(state) {
  const pendingStudents = state.studentVerifications.filter(item => item.status === 'PENDING').length; const pendingStores = state.storeVerifications.filter(item => item.status === 'PENDING').length; const pendingSubs = state.subscriptions.filter(item => item.status === 'PENDING').length;
  return screenFrame({role: 'admin', active: 'admin-dashboard', className: 'admin-dashboard', content: `<header class="home-header"><div><small>Xin chào</small><h1>Quản trị FRC</h1></div><a class="icon-button" href="${routeFor('shared', 'notifications')}">${icon('bell')}<i></i></a></header><div class="admin-metrics">${metric(state.users.length, 'Người dùng')}${metric(state.storeProfiles.length, 'Cửa hàng', 'blue')}${metric(state.offers.length, 'Offer')}${metric(state.orders.length, 'Đơn hàng', 'blue')}${metric(state.subscriptions.filter(item => item.status === 'ACTIVE').length, 'Gói hoạt động', 'wide')}</div><div class="section-title"><h2>Chờ phê duyệt</h2><a href="${routeFor('admin', 'admin-approvals')}">Xem tất cả</a></div><div class="queue-list">${queueRow('user', 'Sinh viên', pendingStudents, routeFor('admin', 'admin-approvals'))}${queueRow('store', 'Cửa hàng chờ duyệt', pendingStores, routeFor('admin', 'admin-approvals'), 'green')}${queueRow('shield', 'Gói đăng ký', pendingSubs, routeFor('admin', 'admin-approvals'), 'orange')}</div><div class="section-title"><h2>Cần chú ý</h2></div><a class="attention-summary" href="${routeFor('admin', 'admin-reports')}"><span>!</span><div><b>${state.reports.filter(item => item.status === 'OPEN').length} báo cáo mới</b><small>Chờ kiểm tra nội dung</small></div>${icon('arrow')}</a>`});
}

function approvals(state) {
  const student = state.studentVerifications.find(item => item.status === 'PENDING'); const store = state.storeVerifications.find(item => item.status === 'PENDING'); const sub = state.subscriptions.find(item => item.status === 'PENDING');
  return screenFrame({role: 'admin', active: 'admin-approvals', content: `${appHeader({title: 'Hàng đợi duyệt'})}<div class="segmented"><button class="is-active">Tất cả</button><button>Sinh viên</button><button>Cửa hàng</button></div><div class="content-stack">${student ? approvalCard('Sinh viên', 'Thu Hà', 'Đại học Sài Gòn', routeFor('admin', 'admin-student-review', {id: student.id}), student.status) : ''}${store ? approvalCard('Cửa hàng', 'Tiệm Nhà Mây', 'Quận 5, TP.HCM', routeFor('admin', 'admin-store-review', {id: store.id}), store.status) : ''}${sub ? approvalCard('Gói đăng ký', 'Tiệm Nhà Mây', formatCurrency(sub.price), routeFor('admin', 'admin-subscription-review', {id: sub.id}), sub.status) : ''}</div>`});
}
const approvalCard = (kind, title, subtitle, href, status) => `<a class="approval-card" href="${href}"><span>${kind}</span><div><h3>${escapeHtml(title)}</h3><p>${escapeHtml(subtitle)}</p>${statusChip(status)}</div>${icon('arrow')}</a>`;

function evidenceReview({title, kind, id, name, subtitle, details, asset = '▣'}) {
  return screenFrame({role: 'admin', content: `${appHeader({title, back: routeFor('admin', 'admin-approvals')})}<div class="content-stack"><div class="evidence-preview"><span>${asset}</span><small>Ảnh minh chứng demo · URL tạm thời</small></div><section class="review-profile"><span class="avatar">${escapeHtml(name.slice(0,1))}</span><h2>${escapeHtml(name)}</h2><p>${escapeHtml(subtitle)}</p>${details}</section><div class="decision-bar"><button class="button button--danger" data-action="reject-${kind}" data-record-id="${id}">Từ chối</button><button class="button button--primary" data-action="approve-${kind}" data-record-id="${id}">Duyệt</button></div></div>`});
}

function studentReview(state, params) {
  const record = state.studentVerifications.find(item => item.id === params.id) ?? state.studentVerifications.find(item => item.status === 'PENDING'); const profile = state.studentProfiles.find(item => item.id === record.profileId); const user = state.users.find(item => item.id === profile.userId);
  return evidenceReview({title: 'Duyệt sinh viên', kind: 'student', id: record.id, name: user.name, subtitle: profile.school, details: `<div class="info-card"><span>Mã sinh viên</span><b>${escapeHtml(profile.studentCode)}</b><span>Ngày gửi</span><b>11/10/2026</b></div>`, asset: '🎓'});
}
function storeReview(state, params) {
  const record = state.storeVerifications.find(item => item.id === params.id) ?? state.storeVerifications.find(item => item.status === 'PENDING'); const store = state.storeProfiles.find(item => item.id === record.storeId);
  return evidenceReview({title: 'Duyệt cửa hàng', kind: 'store', id: record.id, name: store.name, subtitle: store.address, details: `<div class="info-card"><span>Điện thoại</span><b>${escapeHtml(store.phone)}</b><span>Mô tả</span><b>${escapeHtml(store.description)}</b></div>`, asset: '🏪'});
}
function subscriptionReview(state, params) {
  const record = state.subscriptions.find(item => item.id === params.id) ?? state.subscriptions.find(item => item.status === 'PENDING'); const store = state.storeProfiles.find(item => item.id === record.storeId);
  return evidenceReview({title: 'Duyệt gói', kind: 'subscription', id: record.id, name: store.name, subtitle: record.planName, details: `<div class="info-card"><span>Số tiền</span><b>${formatCurrency(record.price)}</b><span>Thời hạn</span><b>30 ngày từ lúc duyệt</b></div>`, asset: '₫'});
}

function usersScreen(state) {
  return screenFrame({role: 'admin', active: 'admin-users', content: `${appHeader({title: 'Tài khoản'})}<div class="search-bar">${icon('search')}<input placeholder="Tìm người dùng hoặc cửa hàng" /></div><div class="filter-row"><button>Tất cả</button><button>Đang hoạt động</button><button>Tạm khóa</button></div><div class="content-stack">${state.users.slice(0,8).map(user => `<a class="user-row" href="${routeFor('admin', 'admin-user-detail', {userId: user.id})}"><span class="avatar avatar--small">${escapeHtml(user.name.slice(0,1))}</span><div><b>${escapeHtml(user.name)}</b><small>${user.role === 'student' ? 'Sinh viên' : user.role === 'store' ? 'Cửa hàng' : 'Admin'}</small></div>${statusChip(user.status)}${icon('arrow')}</a>`).join('')}</div>`});
}
function userDetail(state, params) {
  const user = state.users.find(item => item.id === params.userId) ?? state.users.find(item => item.status === 'SUSPENDED') ?? state.users[0];
  return screenFrame({role: 'admin', content: `${appHeader({title: 'Chi tiết tài khoản', back: routeFor('admin', 'admin-users')})}<div class="content-stack"><section class="profile-hero"><div class="avatar">${escapeHtml(user.name.slice(0,1))}</div><h2>${escapeHtml(user.name)}</h2><p>${escapeHtml(user.email)}</p>${statusChip(user.status)}</section><div class="info-card"><span>Vai trò</span><b>${user.role}</b><span>Điện thoại</span><b>${escapeHtml(user.phone || '—')}</b></div>${user.status === 'SUSPENDED' ? button('Mở khóa tài khoản', {action: 'restore-account', attributes: `data-user-id="${user.id}"`}) : button('Tạm khóa tài khoản', {action: 'suspend-account', kind: 'danger', attributes: `data-user-id="${user.id}"`})}</div>`});
}

function reportsScreen(state) {
  return screenFrame({role: 'admin', active: 'admin-reports', content: `${appHeader({title: 'Báo cáo vi phạm'})}<div class="segmented"><button class="is-active">Chờ xử lý</button><button>Đã xử lý</button></div><div class="content-stack">${state.reports.map(report => `<a class="report-row" href="${routeFor('admin', 'admin-report-detail', {reportId: report.id})}"><span class="report-row__flag">!</span><div><b>${escapeHtml(report.reason)}</b><small>${report.offerId ?? report.storeId}</small>${statusChip(report.status)}</div>${icon('arrow')}</a>`).join('')}</div>`});
}
function reportDetail(state, params) {
  const report = state.reports.find(item => item.id === params.reportId) ?? state.reports[0]; const offer = state.offers.find(item => item.id === report.offerId);
  return screenFrame({role: 'admin', content: `${appHeader({title: 'Xử lý báo cáo', back: routeFor('admin', 'admin-reports')})}<div class="content-stack"><section class="report-detail"><span>${statusChip(report.status)}</span><h2>${escapeHtml(report.reason)}</h2><p>${escapeHtml(report.detail || 'Không có mô tả thêm.')}</p></section>${offer ? `<article class="manager-offer"><img src="./assets/${offer.image}" alt=""/><div><h3>${escapeHtml(offer.title)}</h3><p>${formatCurrency(offer.price)}</p></div></article>` : ''}<button class="button button--danger" data-action="hide-offer" data-offer-id="${offer?.id}">Ẩn offer vi phạm</button><button class="button button--primary" data-action="resolve-report" data-report-id="${report.id}">Đánh dấu đã xử lý</button><button class="button button--secondary" data-action="dismiss-report" data-report-id="${report.id}">Bỏ qua báo cáo</button></div>`});
}

function moderation(state) {
  const flagged = state.offers.filter(item => state.reports.some(report => report.offerId === item.id));
  return screenFrame({role: 'admin', content: `${appHeader({title: 'Kiểm duyệt offer', back: routeFor('admin', 'admin-more')})}<div class="content-stack">${flagged.map(offer => `<article class="manager-offer"><img src="./assets/${offer.image}" alt=""/><div><h3>${escapeHtml(offer.title)}</h3><p>${offer.hidden ? 'Đã ẩn' : 'Đang hiển thị'}</p></div><button class="mini-danger" data-action="hide-offer" data-offer-id="${offer.id}">Ẩn</button></article>`).join('')}</div>`});
}

function auditScreen(state) {
  return screenFrame({role: 'admin', content: `${appHeader({title: 'Nhật ký quản trị', back: routeFor('admin', 'admin-more')})}<div class="audit-list">${state.auditLogs.slice().reverse().map(log => `<article><span></span><div><b>${escapeHtml(log.action.replaceAll('_', ' '))}</b><p>${escapeHtml(log.target)} · ${escapeHtml(log.actor)}</p><small>${new Intl.DateTimeFormat('vi-VN', {dateStyle: 'short', timeStyle: 'short'}).format(new Date(log.createdAt))}</small></div></article>`).join('')}</div>`});
}
function moreScreen() { return screenFrame({role: 'admin', active: 'admin-more', content: `${appHeader({title: 'Thêm'})}<div class="settings-list"><a href="${routeFor('admin', 'admin-moderation')}">Kiểm duyệt offer ${icon('arrow')}</a><a href="${routeFor('admin', 'admin-audit')}">Nhật ký quản trị ${icon('arrow')}</a><a href="${routeFor('shared', 'permissions')}">Quyền ứng dụng ${icon('arrow')}</a><a href="${routeFor('shared', 'profile')}">Tài khoản ${icon('arrow')}</a></div>`}); }

export function renderAdminScreen({screen, state, params = {}}) {
  switch (screen) {
    case 'admin-dashboard': return dashboard(state); case 'admin-approvals': return approvals(state); case 'admin-student-review': return studentReview(state, params); case 'admin-store-review': return storeReview(state, params); case 'admin-subscription-review': return subscriptionReview(state, params); case 'admin-users': return usersScreen(state); case 'admin-user-detail': return userDetail(state, params); case 'admin-reports': return reportsScreen(state); case 'admin-report-detail': return reportDetail(state, params); case 'admin-moderation': return moderation(state); case 'admin-audit': return auditScreen(state); case 'admin-more': return moreScreen();
    default: return screenFrame({role: 'admin', content: emptyState({title: 'Không tìm thấy', message: 'Màn hình quản trị chưa tồn tại.'})});
  }
}
