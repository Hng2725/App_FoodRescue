import {request} from '../../../shared/api/client';
import type {components} from '../../../shared/api/generated';

type Schema = components['schemas'];

export type Review = Schema['ReviewDto'];
export type StoreReviewItem = Schema['StoreReviewItemDto'];
export type StoreReviewsPage = Schema['StoreReviewsPageDto'];
export type Report = Schema['ReportDto'];
export type ReportPage = Schema['ReportPageDto'];
export type ReportStatus = Schema['ReportStatus'];
export type AdminReport = Schema['AdminReportDto'];
export type AdminReportsPage = Schema['AdminReportsDto'];
export type ReportDecision = Schema['ReportDecision'];

export type CreateReportInput =
  | {reportedUserId: string; category: string; description: string}
  | {storeId: string; category: string; description: string}
  | {offerId: string; category: string; description: string}
  | {orderId: string; category: string; description: string}
  | {reviewId: string; category: string; description: string};

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = {
  OPEN: 'Đang mở',
  IN_REVIEW: 'Đang xem xét',
  RESOLVED: 'Đã xử lý',
  DISMISSED: 'Đã từ chối',
};

export const REPORT_CATEGORIES = [
  {code: 'QUALITY', label: 'Chất lượng suất ăn'},
  {code: 'MISLEADING', label: 'Thông tin sai lệch'},
  {code: 'CONTENT', label: 'Nội dung không phù hợp'},
  {code: 'SERVICE', label: 'Thái độ / giao nhận'},
  {code: 'OTHER', label: 'Lý do khác'},
] as const;

export const engagementKeys = {
  storeReviews: (storeId: string) => ['store-reviews', storeId] as const,
  myReports: (userId: string | undefined) => ['my-reports', userId] as const,
  adminReports: (userId: string | undefined) => ['admin', userId, 'reports'] as const,
};

function pageQuery(cursor?: string, limit = 20) {
  const params = new URLSearchParams({limit: String(limit)});
  if (cursor) params.set('cursor', cursor);
  return `?${params.toString()}`;
}

export const engagementApi = {
  createReview: (orderId: string, body: {rating: number; comment?: string}) =>
    request<Review>(`/orders/${encodeURIComponent(orderId)}/review`, {method: 'POST', body}),
  updateReview: (reviewId: string, body: {rating: number; comment?: string}) =>
    request<Review>(`/reviews/${encodeURIComponent(reviewId)}`, {method: 'PATCH', body}),
  listStoreReviews: (storeId: string, cursor?: string, signal?: AbortSignal) =>
    request<StoreReviewsPage>(`/stores/${encodeURIComponent(storeId)}/reviews${pageQuery(cursor)}`, {
      signal,
      auth: false,
    }),
  createReport: (body: CreateReportInput) =>
    request<Report>('/reports', {method: 'POST', body}),
  listMyReports: (cursor?: string, signal?: AbortSignal) =>
    request<ReportPage>(`/me/reports${pageQuery(cursor)}`, {signal}),
  listAdminReports: (cursor?: string, signal?: AbortSignal) =>
    request<AdminReportsPage>(`/admin/reports${pageQuery(cursor)}`, {signal}),
  moderateReport: (id: string, body: {decision: ReportDecision; resolutionNote: string; hideTarget?: boolean}) =>
    request<AdminReport>(`/admin/reports/${encodeURIComponent(id)}/moderate`, {method: 'POST', body}),
};

export function describeReportTarget(report: Pick<Report, 'reportedUserId' | 'storeId' | 'offerId' | 'orderId' | 'reviewId'>): string {
  if (report.reviewId) return 'Đánh giá';
  if (report.offerId) return 'Phần ăn';
  if (report.orderId) return 'Đơn hàng';
  if (report.storeId) return 'Cửa hàng';
  if (report.reportedUserId) return 'Tài khoản';
  return 'Nội dung';
}
