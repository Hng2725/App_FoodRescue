export const SCENARIOS = [
  {id: 'happy-path', label: 'Luồng hoàn chỉnh'},
  {id: 'pending-verification', label: 'Chờ xác minh'},
  {id: 'rejected-verification', label: 'Xác minh bị từ chối'},
  {id: 'expired-subscription', label: 'Gói hết hạn'},
  {id: 'sold-out', label: 'Món hết hàng'},
  {id: 'late-cancellation', label: 'Hủy quá hạn'},
  {id: 'no-show', label: 'Không đến nhận'},
  {id: 'offline', label: 'Mất mạng'},
  {id: 'server-error', label: 'Lỗi máy chủ'},
];

export function applyScenario(state, scenarioId) {
  state.ui.offline = false; state.ui.serverError = false; state.meta.scenario = scenarioId;
  switch (scenarioId) {
    case 'pending-verification':
      state.session = {activeRole: 'student', userId: 'user-student-pending'};
      state.studentVerifications.find(item => item.id === 'sv-pending').status = 'PENDING';
      return {role: 'student', screen: 'student-verification', params: {}};
    case 'rejected-verification':
      state.session = {activeRole: 'student', userId: 'user-student-rejected'};
      state.studentVerifications.find(item => item.id === 'sv-rejected').status = 'REJECTED';
      return {role: 'student', screen: 'student-verification', params: {}};
    case 'expired-subscription':
      state.session = {activeRole: 'store', userId: 'user-store-active'};
      state.subscriptions.find(item => item.storeId === 'store-active').status = 'EXPIRED';
      return {role: 'store', screen: 'store-subscription', params: {}};
    case 'sold-out': {
      state.session = {activeRole: 'student', userId: 'user-student-approved'};
      const offer = state.offers.find(item => item.id === 'offer-rice'); offer.remaining = 0; offer.status = 'SOLD_OUT';
      return {role: 'student', screen: 'student-offer-detail', params: {id: offer.id}};
    }
    case 'late-cancellation':
      state.session = {activeRole: 'student', userId: 'user-student-approved'};
      state.offers.find(item => item.id === 'offer-rice').pickupEndAt = '2026-10-12T18:00:00.000Z';
      return {role: 'student', screen: 'student-order-detail', params: {orderId: 'order-reserved'}};
    case 'no-show':
      state.session = {activeRole: 'student', userId: 'user-student-approved'};
      state.orders.find(item => item.id === 'order-reserved').status = 'NO_SHOW';
      return {role: 'student', screen: 'student-order-detail', params: {orderId: 'order-reserved'}};
    case 'offline':
      state.ui.offline = true;
      return {role: 'shared', screen: 'system-states', params: {mode: 'offline'}};
    case 'server-error':
      state.ui.serverError = true;
      return {role: 'shared', screen: 'system-states', params: {mode: 'server-error'}};
    case 'happy-path':
    default:
      state.session = {activeRole: 'student', userId: 'user-student-approved'};
      return {role: 'student', screen: 'student-home', params: {}};
  }
}
