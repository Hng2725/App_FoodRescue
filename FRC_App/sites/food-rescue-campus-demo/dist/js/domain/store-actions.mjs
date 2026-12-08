const ok = value => ({ok: true, value});
const fail = (code, message) => ({ok: false, code, message});

function validateOffer(input, reserved = 0) {
  if (!String(input.title ?? '').trim()) return fail('TITLE_REQUIRED', 'Hãy nhập tên món.');
  if (!(Number(input.originalPrice) > Number(input.price))) return fail('INVALID_PRICE', 'Giá ưu đãi phải thấp hơn giá gốc.');
  if (!Number.isInteger(Number(input.quantity)) || Number(input.quantity) <= 0) return fail('INVALID_QUANTITY', 'Số lượng phải lớn hơn 0.');
  if (Number(input.quantity) < reserved) return fail('BELOW_RESERVED', 'Số lượng không thể thấp hơn số suất đã đặt.');
  if (new Date(input.pickupEndAt).getTime() <= new Date(input.pickupStartAt).getTime()) return fail('INVALID_PICKUP_WINDOW', 'Giờ kết thúc phải sau giờ bắt đầu.');
  return ok(input);
}

export function saveOfferDraft(state, input) {
  const existing = state.offers.find(item => item.id === input.id);
  const valid = validateOffer(input, existing?.reserved ?? 0);
  if (!valid.ok) return valid;
  const record = {
    id: existing?.id ?? `offer-demo-${state.offers.length + 1}`,
    storeId: input.storeId ?? existing?.storeId,
    title: String(input.title).trim(), description: String(input.description ?? '').trim(),
    ingredients: input.ingredients ?? existing?.ingredients ?? [], allergens: input.allergens ?? existing?.allergens ?? [],
    originalPrice: Number(input.originalPrice), price: Number(input.price), quantity: Number(input.quantity),
    remaining: existing ? Number(input.quantity) - existing.reserved : Number(input.quantity), reserved: existing?.reserved ?? 0,
    distanceKm: existing?.distanceKm ?? state.storeProfiles.find(item => item.id === input.storeId)?.distanceKm ?? 0,
    saleStartAt: input.saleStartAt ?? existing?.saleStartAt ?? null, pickupStartAt: input.pickupStartAt, pickupEndAt: input.pickupEndAt,
    status: 'DRAFT', image: existing?.image ?? 'food-rice.svg',
  };
  if (existing) Object.assign(existing, record); else state.offers.push(record);
  return ok(existing ?? record);
}

export function publishOffer(state, offerId) {
  const offer = state.offers.find(item => item.id === offerId);
  if (!offer) return fail('OFFER_NOT_FOUND', 'Không tìm thấy offer.');
  const valid = validateOffer(offer, offer.reserved);
  if (!valid.ok) return valid;
  const store = state.storeProfiles.find(item => item.id === offer.storeId);
  const verification = state.storeVerifications.find(item => item.id === store?.verificationId);
  const subscription = state.subscriptions.find(item => item.storeId === offer.storeId && item.status === 'ACTIVE');
  if (verification?.status !== 'APPROVED') return fail('STORE_NOT_APPROVED', 'Cửa hàng chưa được duyệt.');
  if (!subscription) return fail('SUBSCRIPTION_REQUIRED', 'Cần gói đang hoạt động để đăng offer.');
  offer.status = offer.remaining === 0 ? 'SOLD_OUT' : 'PUBLISHED';
  return ok(offer);
}

export function cancelOffer(state, offerId, now) {
  const offer = state.offers.find(item => item.id === offerId);
  if (!offer || !['PUBLISHED', 'SOLD_OUT'].includes(offer.status)) return fail('CANNOT_CANCEL_OFFER', 'Offer này không thể hủy.');
  offer.status = 'CANCELLED';
  const cancelled = state.orders.filter(order => order.offerId === offerId && ['RESERVED', 'READY'].includes(order.status));
  for (const order of cancelled) {
    order.status = 'CANCELLED_BY_STORE'; order.updatedAt = new Date(now).toISOString();
    const profile = state.studentProfiles.find(item => item.id === order.studentId);
    state.notifications.push({id: `notification-${state.notifications.length + 1}`, userId: profile?.userId, type: 'ORDER_CANCELLED', title: 'Cửa hàng đã hủy đơn', body: `Đơn ${order.code} đã bị hủy.`, read: false, createdAt: new Date(now).toISOString(), orderId: order.id});
  }
  return ok({offer, cancelledOrders: cancelled});
}

export function markOrderReady(state, orderId, now) {
  const order = state.orders.find(item => item.id === orderId);
  if (!order || order.status !== 'RESERVED') return fail('CANNOT_MARK_READY', 'Chỉ đơn đã đặt mới có thể chuyển sẵn sàng.');
  order.status = 'READY'; order.updatedAt = new Date(now).toISOString();
  const profile = state.studentProfiles.find(item => item.id === order.studentId);
  state.notifications.push({id: `notification-${state.notifications.length + 1}`, userId: profile?.userId, type: 'ORDER_READY', title: 'Món đã sẵn sàng', body: `Đơn ${order.code} đang chờ bạn tại cửa hàng.`, read: false, createdAt: new Date(now).toISOString(), orderId});
  return ok(order);
}
