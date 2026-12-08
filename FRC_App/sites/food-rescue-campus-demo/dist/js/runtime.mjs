import {createDemoStore} from './core/store.mjs';
import {HOME_BY_ROLE, screenById} from './core/screens.mjs';
import {parseRoute, routeFor} from './core/router.mjs';
import {renderDemoController} from './ui/controller.mjs';
import {renderSharedScreen} from './screens/shared.mjs';
import {renderStudentScreen} from './screens/student.mjs';
import {renderStoreScreen} from './screens/store.mjs';
import {renderAdminScreen} from './screens/admin.mjs';
import {cancelReservation, confirmPickup, createReservation, submitReport, submitReview} from './domain/student-actions.mjs';
import {cancelOffer, markOrderReady, publishOffer, saveOfferDraft} from './domain/store-actions.mjs';
import {decideSubscription, decideVerification, hideOffer, resolveReport, setAccountSuspended} from './domain/admin-actions.mjs';
import {closeOverlay, openDialog, showToast} from './ui/overlays.mjs';

const roleUsers = {student: 'user-student-approved', store: 'user-store-active', admin: 'user-admin'};
const roleLabels = {student: 'Sinh viên', store: 'Cửa hàng', admin: 'Quản trị'};
const NOW = '2026-10-12T16:30:00.000Z';
const styleSheets = ['./controller.css', './app-ui.css', './student.css', './management.css'];

const splitList = value => String(value ?? '').split(',').map(item => item.trim()).filter(Boolean);
const renderByRole = (route, state) => route.role === 'shared' ? renderSharedScreen({screen: route.screen, state, params: route.params}) : route.role === 'student' ? renderStudentScreen({screen: route.screen, state, params: route.params}) : route.role === 'store' ? renderStoreScreen({screen: route.screen, state, params: route.params}) : route.role === 'admin' ? renderAdminScreen({screen: route.screen, state, params: route.params}) : '';

export function bootstrapApp(documentRef = document, windowRef = window) {
  const root = documentRef.getElementById('app-root');
  if (!root) throw new Error('Không tìm thấy vùng hiển thị ứng dụng.');
  const controller = documentRef.getElementById('demo-controller');
  const overlayRoot = documentRef.getElementById('overlay-root');
  const store = createDemoStore({storage: windowRef.localStorage});
  styleSheets.forEach(href => { if (!documentRef.querySelector(`link[href="${href}"]`)) { const link = documentRef.createElement('link'); link.rel = 'stylesheet'; link.href = href; documentRef.head.append(link); } });

  const render = () => {
    const state = store.getState(); const route = parseRoute(windowRef.location.hash, state.session.activeRole); const entry = screenById(route.role, route.screen);
    root.innerHTML = renderByRole(route, state) || `<section class="screen-placeholder"><span class="eyebrow">${roleLabels[route.role]}</span><h1>${entry?.title ?? 'FoodRescue Campus'}</h1></section>`;
    if (controller) controller.innerHTML = renderDemoController({state, route});
    root.dataset.ready = 'true'; root.scrollTop = 0;
  };
  const go = hash => { windowRef.location.hash = hash; };
  const home = role => { store.update(draft => { draft.session.activeRole = role; draft.session.userId = roleUsers[role]; }); go(routeFor(role, HOME_BY_ROLE[role])); };
  const perform = (mutation, message, destination) => {
    const result = store.update(mutation);
    if (!result?.ok) { openDialog(documentRef, {title: 'Chưa thể thực hiện', content: `<p>${result?.message ?? 'Vui lòng thử lại.'}</p>`}); return result; }
    if (destination) go(typeof destination === 'function' ? destination(result.value) : destination);
    showToast(documentRef, message); return result;
  };

  controller?.addEventListener('click', event => {
    const role = event.target.closest('[data-role]')?.dataset.role; if (role) home(role);
    if (event.target.closest('[data-action="reset-demo"]')) { const state = store.reset(); go(routeFor(state.session.activeRole, HOME_BY_ROLE[state.session.activeRole])); showToast(documentRef, 'Đã đặt lại dữ liệu demo'); }
  });
  controller?.addEventListener('input', event => { if (event.target.matches('[data-screen-search]')) { const needle = event.target.value.trim().toLowerCase(); controller.querySelectorAll('[data-screen-name]').forEach(link => { link.hidden = Boolean(needle && !link.dataset.screenName.includes(needle)); }); } });

  root.addEventListener('click', event => {
    const nav = event.target.closest('[data-navigate]'); if (nav) go(nav.dataset.navigate);
    const demoRole = event.target.closest('[data-demo-role]')?.dataset.demoRole; if (demoRole) home(demoRole);
    const target = event.target.closest('[data-action]'); const action = target?.dataset.action; if (!action) return;
    if (action === 'read-all') store.update(draft => draft.notifications.forEach(item => { if (item.userId === draft.session.userId) item.read = true; }));
    else if (action === 'toggle-permission') { target.classList.toggle('is-on'); target.setAttribute('aria-pressed', String(target.classList.contains('is-on'))); }
    else if (action === 'retry') showToast(documentRef, 'Đã kết nối lại');
    else if (action === 'sign-out') go(routeFor('shared', 'sign-in'));
    else if (action === 'reserve-offer') go(routeFor('student', 'student-checkout', {id: target.dataset.offerId}));
    else if (action === 'open-filters') go(routeFor('student', 'student-filters'));
    else if (['choose-student-card','choose-store-proof','choose-payment-proof','choose-offer-images'].includes(action)) showToast(documentRef, 'Đã chọn ảnh mẫu');
    else if (action === 'resubmit-student') store.update(draft => { const profile = draft.studentProfiles.find(item => item.userId === draft.session.userId); draft.studentVerifications.find(item => item.id === profile.verificationId).status = 'DRAFT'; });
    else if (action === 'resubmit-store') store.update(draft => { const profile = draft.storeProfiles.find(item => item.userId === draft.session.userId); draft.storeVerifications.find(item => item.id === profile.verificationId).status = 'DRAFT'; });
    else if (action === 'share') showToast(documentRef, 'Đã sao chép liên kết');
    else if (action === 'report-store') go(routeFor('student', 'student-report', {id: 'offer-rice'}));
    else if (['quantity-up','quantity-down'].includes(action)) { const form = target.closest('form'); const input = form.querySelector('[name="quantity"]'); const offer = store.getState().offers.find(item => item.id === form.dataset.offerId); input.value = String(Math.max(1, Math.min(offer.remaining, Number(input.value || 1) + (action === 'quantity-up' ? 1 : -1)))); form.querySelector('[data-order-total]').textContent = new Intl.NumberFormat('vi-VN',{style:'currency',currency:'VND'}).format(offer.price * Number(input.value)); }
    else if (action === 'cancel-order') openDialog(documentRef, {title:'Hủy đơn này?',content:'<p>Suất ăn sẽ được trả lại cho cửa hàng.</p>',actions:`<button class="button button--secondary" data-close-overlay>Giữ đơn</button><button class="button button--danger" data-confirm-cancel data-order-id="${target.dataset.orderId}">Hủy đơn</button>`});
    else if (action === 'confirm-pickup') perform(draft => confirmPickup(draft,target.dataset.orderId,NOW),'Đã xác nhận nhận món',routeFor('student','student-order-detail',{orderId:target.dataset.orderId}));
    else if (action === 'publish-offer') perform(draft => publishOffer(draft,target.dataset.offerId),'Đã đăng offer',routeFor('store','store-offers'));
    else if (action === 'cancel-offer') openDialog(documentRef,{title:'Hủy offer?',content:'<p>Các đơn chưa nhận cũng sẽ bị hủy.</p>',actions:`<button class="button button--secondary" data-close-overlay>Giữ offer</button><button class="button button--danger" data-confirm-offer-cancel data-offer-id="${target.dataset.offerId}">Hủy offer</button>`});
    else if (action === 'mark-ready') perform(draft => markOrderReady(draft,target.dataset.orderId,NOW),'Đã báo món sẵn sàng',routeFor('store','store-orders'));
    else if (/^(approve|reject)-(student|store|subscription)$/.test(action)) { const [,decision,kind] = action.match(/^(approve|reject)-(student|store|subscription)$/); if (decision === 'approve') perform(draft => kind === 'subscription' ? decideSubscription(draft,{id:target.dataset.recordId,decision:'ACTIVE',now:NOW}) : decideVerification(draft,{kind,id:target.dataset.recordId,decision:'APPROVED',now:NOW}),'Đã phê duyệt',routeFor('admin','admin-approvals')); else openDialog(documentRef,{title:'Lý do từ chối',content:'<label class="field"><span>Lý do</span><textarea data-rejection-reason required placeholder="Nhập lý do rõ ràng…"></textarea></label>',actions:`<button class="button button--secondary" data-close-overlay>Quay lại</button><button class="button button--danger" data-confirm-reject data-kind="${kind}" data-record-id="${target.dataset.recordId}">Từ chối</button>`}); }
    else if (action === 'suspend-account' || action === 'restore-account') perform(draft => setAccountSuspended(draft,target.dataset.userId,action === 'suspend-account',NOW),action === 'suspend-account' ? 'Đã tạm khóa tài khoản' : 'Đã mở khóa tài khoản',routeFor('admin','admin-users'));
    else if (action === 'hide-offer') perform(draft => hideOffer(draft,target.dataset.offerId,NOW),'Đã ẩn offer',routeFor('admin','admin-reports'));
    else if (action === 'resolve-report' || action === 'dismiss-report') perform(draft => resolveReport(draft,target.dataset.reportId,action === 'resolve-report' ? 'RESOLVED' : 'DISMISSED',NOW),'Đã cập nhật báo cáo',routeFor('admin','admin-reports'));
  });

  overlayRoot?.addEventListener('click', event => {
    const cancel = event.target.closest('[data-confirm-cancel]'); if (cancel) { const id=cancel.dataset.orderId; closeOverlay(documentRef); perform(draft => cancelReservation(draft,id,NOW),'Đã hủy đơn',routeFor('student','student-orders')); }
    const cancelOfferButton = event.target.closest('[data-confirm-offer-cancel]'); if (cancelOfferButton) { const id=cancelOfferButton.dataset.offerId; closeOverlay(documentRef); perform(draft => cancelOffer(draft,id,NOW),'Đã hủy offer',routeFor('store','store-offers')); }
    const reject = event.target.closest('[data-confirm-reject]'); if (reject) { const reason=overlayRoot.querySelector('[data-rejection-reason]')?.value ?? ''; const {kind,recordId}=reject.dataset; const result=store.update(draft => kind === 'subscription' ? decideSubscription(draft,{id:recordId,decision:'REJECTED',reason,now:NOW}) : decideVerification(draft,{kind,id:recordId,decision:'REJECTED',reason,now:NOW})); if (!result.ok) showToast(documentRef,result.message,'danger'); else { closeOverlay(documentRef); go(routeFor('admin','admin-approvals')); showToast(documentRef,'Đã từ chối hồ sơ'); } }
  });

  root.addEventListener('submit', event => {
    event.preventDefault(); const form=event.target; if (!form.reportValidity()) return; const data=Object.fromEntries(new FormData(form)); const kind=form.dataset.form;
    if (kind === 'sign-in') home(store.getState().session.activeRole);
    else if (kind === 'forgot') go(routeFor('shared','reset-confirmation'));
    else if (['profile','password'].includes(kind)) showToast(documentRef,kind === 'profile' ? 'Đã lưu hồ sơ' : 'Đã đổi mật khẩu');
    else if (kind === 'location') { showToast(documentRef,'Đã chọn khu vực'); go(routeFor('student','student-home')); }
    else if (kind === 'filters') { showToast(documentRef,'Đã áp dụng bộ lọc'); go(routeFor('student','student-search')); }
    else if (kind === 'student-verification') { store.update(draft => { const p=draft.studentProfiles.find(item=>item.userId===draft.session.userId); Object.assign(p,{school:data.school,studentCode:data.studentCode}); draft.studentVerifications.find(item=>item.id===p.verificationId).status='PENDING'; }); showToast(documentRef,'Đã gửi hồ sơ'); }
    else if (kind === 'store-verification') { store.update(draft => { const p=draft.storeProfiles.find(item=>item.userId===draft.session.userId); Object.assign(p,{name:data.name,phone:data.phone,address:data.address,description:data.description}); draft.storeVerifications.find(item=>item.id===p.verificationId).status='PENDING'; }); showToast(documentRef,'Đã gửi hồ sơ cửa hàng'); }
    else if (kind === 'payment-proof') { store.update(draft => { const s=draft.storeProfiles.find(item=>item.userId===draft.session.userId); let sub=draft.subscriptions.find(item=>item.storeId===s.id); if(sub) sub.status='PENDING'; }); showToast(documentRef,'Đã gửi minh chứng'); go(routeFor('store','store-subscription')); }
    else if (kind === 'reservation') { const state=store.getState(); const profile=state.studentProfiles.find(item=>item.userId===state.session.userId); perform(draft=>createReservation(draft,{offerId:form.dataset.offerId,studentId:profile.id,quantity:Number(data.quantity),now:'2026-10-12T10:00:00.000Z'}),'Đặt món thành công',order=>routeFor('student','student-reservation-success',{orderId:order.id})); }
    else if (kind === 'rating') perform(draft=>submitReview(draft,{orderId:form.dataset.orderId,rating:Number(data.rating),comment:data.comment}),'Cảm ơn đánh giá của bạn',routeFor('student','student-orders'));
    else if (kind === 'report') perform(draft=>submitReport(draft,{reporterUserId:draft.session.userId,offerId:form.dataset.offerId,reason:data.reason,detail:data.detail}),'Đã gửi báo cáo',routeFor('student','student-home'));
    else if (kind === 'offer') { const state=store.getState(); const s=state.storeProfiles.find(item=>item.userId===state.session.userId); perform(draft=>saveOfferDraft(draft,{id:form.dataset.offerId||undefined,storeId:s.id,title:data.title,description:data.description,ingredients:splitList(data.ingredients),allergens:splitList(data.allergens),originalPrice:Number(data.originalPrice),price:Number(data.price),quantity:Number(data.quantity),saleStartAt:data.saleStartAt,pickupStartAt:data.pickupStartAt,pickupEndAt:data.pickupEndAt}),'Đã lưu bản nháp',offer=>routeFor('store','store-offer-preview',{id:offer.id})); }
    else openDialog(documentRef,{title:'Đã ghi nhận',content:'<p>Thông tin demo đã được lưu.</p>'});
  });

  windowRef.addEventListener('hashchange',render); store.subscribe(render); if(!windowRef.location.hash) go(routeFor('student',HOME_BY_ROLE.student)); render();
  return {document:documentRef,window:windowRef,root,store,render};
}
