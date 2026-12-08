import {ROLES, screensForRole} from '../core/screens.mjs';
import {routeFor} from '../core/router.mjs';
import {SCENARIOS} from '../core/scenarios.mjs';

const roleLabels = {student: 'Sinh viên', store: 'Cửa hàng', admin: 'Admin'};
const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));

export function renderDemoController({state, route}) {
  const activeRole = state.session.activeRole;
  const available = [...screensForRole(activeRole), ...screensForRole('shared')];
  const groups = available.reduce((result, item) => { const name = item.role === 'shared' ? `Chung · ${item.nav}` : item.nav; (result[name] ??= []).push(item); return result; }, {});
  return `<div class="demo-brand"><span class="demo-brand__mark" aria-hidden="true">F</span><div><strong>FoodRescue</strong><small>Campus · Demo</small></div></div>
    <p class="demo-intro">Đổi vai trò hoặc mở nhanh một màn hình.</p>
    <div class="role-switcher" role="group" aria-label="Chọn vai trò">${ROLES.map(role => `<button type="button" class="role-switcher__button ${activeRole === role ? 'is-active' : ''}" data-role="${role}">${roleLabels[role]}</button>`).join('')}</div>
    <label class="demo-search"><span class="sr-only">Tìm màn hình</span><input type="search" data-screen-search placeholder="Tìm màn hình…" /></label>
    <nav class="screen-directory" aria-label="Danh mục màn hình">${Object.entries(groups).map(([group, items]) => `<section class="screen-group"><h2>${escapeHtml(group)}</h2>${items.map(item => `<a href="${routeFor(item.role, item.id)}" data-screen-name="${escapeHtml(item.title.toLowerCase())}" class="screen-link ${route.screen === item.id ? 'is-active' : ''}">${escapeHtml(item.title)}</a>`).join('')}</section>`).join('')}</nav>
    <div class="demo-actions"><label class="scenario-select">Kịch bản<select data-scenario>${SCENARIOS.map(item => `<option value="${item.id}" ${state.meta.scenario === item.id ? 'selected' : ''}>${escapeHtml(item.label)}</option>`).join('')}</select></label><button type="button" class="reset-button" data-action="reset-demo">Đặt lại demo</button></div>
    <p class="demo-state-note">${state.ui.offline ? 'Đang mô phỏng mất mạng' : 'Dữ liệu được lưu trên trình duyệt này'}</p>`;
}
