const ok = value => ({ok: true, value});
const fail = (code, message) => ({ok: false, code, message});

function audit(state, action, target, now) {
  const entry = {id: `audit-${state.auditLogs.length + 1}`, action, actor: 'Quản trị FRC', target, createdAt: new Date(now).toISOString()};
  state.auditLogs.push(entry);
  return entry;
}

export function decideVerification(state, {kind, id, decision, reason = '', now}) {
  if (decision === 'REJECTED' && !String(reason).trim()) return fail('REASON_REQUIRED', 'Cần nhập lý do từ chối.');
  const list = kind === 'student' ? state.studentVerifications : state.storeVerifications;
  const record = list.find(item => item.id === id);
  if (!record) return fail('VERIFICATION_NOT_FOUND', 'Không tìm thấy hồ sơ.');
  record.status = decision; record.reason = decision === 'REJECTED' ? String(reason).trim() : ''; record.decidedAt = new Date(now).toISOString();
  audit(state, `${kind.toUpperCase()}_${decision}`, id, now);
  return ok(record);
}

export function decideSubscription(state, {id, decision, reason = '', now}) {
  if (decision === 'REJECTED' && !String(reason).trim()) return fail('REASON_REQUIRED', 'Cần nhập lý do từ chối.');
  const record = state.subscriptions.find(item => item.id === id);
  if (!record) return fail('SUBSCRIPTION_NOT_FOUND', 'Không tìm thấy yêu cầu gói.');
  if (decision === 'ACTIVE' && state.subscriptions.some(item => item.id !== id && item.storeId === record.storeId && item.status === 'ACTIVE')) return fail('ACTIVE_SUBSCRIPTION_EXISTS', 'Cửa hàng đã có gói đang hoạt động.');
  record.status = decision; record.reason = decision === 'REJECTED' ? String(reason).trim() : '';
  if (decision === 'ACTIVE') { record.startAt = new Date(now).toISOString(); record.endAt = new Date(new Date(now).getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(); }
  audit(state, `SUBSCRIPTION_${decision}`, id, now);
  return ok(record);
}

export function setAccountSuspended(state, userId, suspended, now) {
  const user = state.users.find(item => item.id === userId);
  if (!user) return fail('USER_NOT_FOUND', 'Không tìm thấy tài khoản.');
  user.status = suspended ? 'SUSPENDED' : 'ACTIVE';
  audit(state, suspended ? 'ACCOUNT_SUSPENDED' : 'ACCOUNT_RESTORED', user.name, now);
  return ok(user);
}

export function hideOffer(state, offerId, now) {
  const offer = state.offers.find(item => item.id === offerId);
  if (!offer) return fail('OFFER_NOT_FOUND', 'Không tìm thấy offer.');
  offer.hidden = true;
  audit(state, 'OFFER_HIDDEN', offer.title, now);
  return ok(offer);
}

export function resolveReport(state, reportId, decision = 'RESOLVED', now) {
  const report = state.reports.find(item => item.id === reportId);
  if (!report) return fail('REPORT_NOT_FOUND', 'Không tìm thấy báo cáo.');
  report.status = decision;
  audit(state, `REPORT_${decision}`, reportId, now);
  return ok(report);
}
