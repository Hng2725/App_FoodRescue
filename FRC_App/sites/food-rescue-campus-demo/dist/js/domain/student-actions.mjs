const ok = value => ({ok: true, value});
const fail = (code, message) => ({ok: false, code, message});
const iso = value => new Date(value).toISOString();

const findApprovedStudent = (state, studentId) => {
  const profile = state.studentProfiles.find(item => item.id === studentId);
  const verification = state.studentVerifications.find(item => item.id === profile?.verificationId);
  return verification?.status === 'APPROVED' ? profile : null;
};

export function filterOffers(state, filters = {}) {
  const targetMinutes = filters.pickup ? Number(filters.pickup.split(':')[0]) * 60 + Number(filters.pickup.split(':')[1]) : null;
  return state.offers.filter(offer => {
    if (offer.status !== 'PUBLISHED') return false;
    if (filters.distanceKm != null && offer.distanceKm > Number(filters.distanceKm)) return false;
    if (filters.maxPrice != null && offer.price > Number(filters.maxPrice)) return false;
    if (filters.inStock && offer.remaining <= 0) return false;
    if (targetMinutes != null) {
      const start = new Date(offer.pickupStartAt);
      const end = new Date(offer.pickupEndAt);
      const startMinutes = start.getUTCHours() * 60 + start.getUTCMinutes();
      const endMinutes = end.getUTCHours() * 60 + end.getUTCMinutes();
      if (targetMinutes < startMinutes || targetMinutes > endMinutes) return false;
    }
    return true;
  });
}

export function quoteReservation(state, offerId, quantity) {
  const offer = state.offers.find(item => item.id === offerId);
  const count = Number(quantity);
  if (!offer) return fail('OFFER_NOT_FOUND', 'Không tìm thấy suất ăn.');
  if (!Number.isInteger(count) || count < 1) return fail('INVALID_QUANTITY', 'Số lượng chưa hợp lệ.');
  if (offer.status !== 'PUBLISHED' || offer.remaining < count) return fail('OUT_OF_STOCK', 'Suất ăn vừa hết hoặc không đủ số lượng.');
  return ok({offer, quantity: count, total: offer.price * count});
}

export function createReservation(state, {offerId, studentId, quantity, now}) {
  if (!findApprovedStudent(state, studentId)) return fail('VERIFICATION_REQUIRED', 'Bạn cần xác minh sinh viên trước khi đặt món.');
  const quote = quoteReservation(state, offerId, quantity);
  if (!quote.ok) return quote;
  const {offer, total} = quote.value;
  const timestamp = iso(now);
  const sequence = state.orders.length + 1;
  const order = {
    id: `order-demo-${sequence}`,
    code: `FRC-${1100 + sequence}`,
    offerId,
    studentId,
    storeId: offer.storeId,
    quantity: Number(quantity),
    total,
    status: 'RESERVED',
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  offer.remaining -= Number(quantity);
  offer.reserved += Number(quantity);
  if (offer.remaining === 0) offer.status = 'SOLD_OUT';
  state.orders.push(order);
  const student = state.studentProfiles.find(item => item.id === studentId);
  state.notifications.push({id: `notification-${state.notifications.length + 1}`, userId: state.storeProfiles.find(item => item.id === offer.storeId)?.userId, type: 'NEW_ORDER', title: 'Có đơn mới', body: `${state.users.find(item => item.id === student?.userId)?.name ?? 'Sinh viên'} vừa đặt ${quantity} suất.`, read: false, createdAt: timestamp, orderId: order.id});
  return ok(order);
}

export function cancelReservation(state, orderId, now) {
  const order = state.orders.find(item => item.id === orderId);
  if (!order || order.status !== 'RESERVED') return fail('CANNOT_CANCEL', 'Đơn này không thể hủy.');
  const offer = state.offers.find(item => item.id === order.offerId);
  const deadline = new Date(offer.pickupEndAt).getTime() - 2 * 60 * 60 * 1000;
  if (new Date(now).getTime() >= deadline) return fail('CANCEL_DEADLINE_PASSED', 'Đã quá hạn hủy đơn.');
  order.status = 'CANCELLED_BY_STUDENT';
  order.updatedAt = iso(now);
  offer.remaining += order.quantity;
  offer.reserved = Math.max(0, offer.reserved - order.quantity);
  if (offer.status === 'SOLD_OUT' && offer.remaining > 0) offer.status = 'PUBLISHED';
  return ok(order);
}

export function confirmPickup(state, orderId, now) {
  const order = state.orders.find(item => item.id === orderId);
  if (!order || !['RESERVED', 'READY'].includes(order.status)) return fail('CANNOT_PICKUP', 'Đơn này không thể xác nhận.');
  const offer = state.offers.find(item => item.id === order.offerId);
  const time = new Date(now).getTime();
  if (time < new Date(offer.pickupStartAt).getTime() || time > new Date(offer.pickupEndAt).getTime()) {
    return fail('OUTSIDE_PICKUP_WINDOW', 'Chỉ xác nhận trong khung giờ nhận món.');
  }
  order.status = 'PICKED_UP';
  order.updatedAt = iso(now);
  return ok(order);
}

export function submitReview(state, {orderId, rating, comment = ''}) {
  const order = state.orders.find(item => item.id === orderId);
  if (!order || order.status !== 'PICKED_UP') return fail('ORDER_NOT_COMPLETED', 'Chỉ đánh giá sau khi đã nhận món.');
  if (state.reviews.some(item => item.orderId === orderId)) return fail('ALREADY_REVIEWED', 'Bạn đã đánh giá đơn này.');
  const score = Number(rating);
  if (!Number.isInteger(score) || score < 1 || score > 5) return fail('INVALID_RATING', 'Hãy chọn từ 1 đến 5 sao.');
  const review = {id: `review-${state.reviews.length + 1}`, orderId, studentId: order.studentId, storeId: order.storeId, rating: score, comment: String(comment).trim()};
  state.reviews.push(review);
  return ok(review);
}

export function submitReport(state, {reporterUserId, offerId, storeId, reason, detail = ''}) {
  if (!String(reason || '').trim()) return fail('REASON_REQUIRED', 'Hãy chọn lý do báo cáo.');
  const offer = state.offers.find(item => item.id === offerId);
  const report = {id: `report-${state.reports.length + 1}`, reporterUserId, offerId: offerId ?? null, storeId: storeId ?? offer?.storeId ?? null, reason: String(reason).trim(), detail: String(detail).trim(), status: 'OPEN', createdAt: new Date(Date.UTC(2026, 9, 12, 10, 0, state.reports.length)).toISOString()};
  state.reports.push(report);
  return ok(report);
}
