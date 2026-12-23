import {useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import Building2 from '@frc-icons/building-2';
import ChevronDown from '@frc-icons/chevron-down';
import ChevronRight from '@frc-icons/chevron-right';
import ClipboardList from '@frc-icons/clipboard-list';
import CreditCard from '@frc-icons/credit-card';
import ScrollText from '@frc-icons/scroll-text';
import Settings from '@frc-icons/settings';
import ShieldCheck from '@frc-icons/shield-check';
import UsersRound from '@frc-icons/users-round';
import {isRecord} from '../../../shared/api/envelope';
import {colors} from '../../../shared/theme/tokens';
import {EmptyState, LoadingState} from '../../../shared/ui/components';
import {adminApi, adminKeys, type AdminAuditLog} from '../api/admin-api';
import {
  AdminLoadError, AdminLoadMore, AdminSectionTitle, adminDate, adminStyles, settingLabels, statusLabels, useAdminListPadding,
} from '../components/admin-shared';

const vnd = new Intl.NumberFormat('vi-VN');
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

const actionLabels: Record<string, string> = {
  'user.status.changed': 'Đổi trạng thái tài khoản',
  'system.setting.updated': 'Cập nhật cấu hình',
  'student.verification.reviewed': 'Duyệt hồ sơ sinh viên',
  'store.verification.reviewed': 'Duyệt hồ sơ chi nhánh',
  'report.moderated': 'Xử lý báo cáo',
  'store.status.changed': 'Đổi trạng thái chi nhánh',
  'offer.status.changed': 'Đổi trạng thái phần ăn',
  'subscription.plan.created': 'Tạo gói dịch vụ',
  'subscription.payment.approved': 'Duyệt thanh toán gói',
  'subscription.payment.rejected': 'Từ chối thanh toán gói',
};

const entityLabels: Record<string, string> = {
  User: 'Tài khoản',
  SystemSetting: 'Cấu hình',
  StudentVerification: 'Hồ sơ sinh viên',
  StoreVerification: 'Hồ sơ chi nhánh',
  Report: 'Báo cáo',
  Store: 'Chi nhánh',
  Offer: 'Phần ăn',
  SubscriptionPlan: 'Gói dịch vụ',
  SubscriptionPayment: 'Thanh toán gói',
};

const statusTranslations: Record<string, string> = {
  ...statusLabels,
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  OPEN: 'Đang mở',
  IN_REVIEW: 'Đang xem xét',
  RESOLVED: 'Đã xử lý',
  DISMISSED: 'Đã bỏ qua',
  DRAFT: 'Bản nháp',
  PUBLISHED: 'Đang mở bán',
  CANCELLED: 'Đã ẩn / hủy',
  PENDING_APPROVAL: 'Chờ duyệt',
  CLOSED: 'Đã đóng',
};

const fieldLabels: Record<string, string> = {
  code: 'Mã gói',
  name: 'Tên gói',
  priceVnd: 'Giá gói',
  durationDays: 'Thời hạn',
  branchLimit: 'Giới hạn chi nhánh',
  offerLimitPerDay: 'Giới hạn suất/ngày',
  isActive: 'Trạng thái mở bán',
  endsAt: 'Hiệu lực đến',
  startsAt: 'Bắt đầu từ',
  subscriptionId: 'Mã đăng ký gói',
  status: 'Trạng thái',
  resolutionNote: 'Ghi chú xử lý',
  rejectionReason: 'Lý do từ chối',
  hideTarget: 'Ẩn nội dung vi phạm',
  value: 'Giá trị mới',
  description: 'Mô tả',
};

const IGNORED_FIELDS = new Set(['id', 'createdAt', 'updatedAt', 'staffLimit', 'reason']);

function shortId(id: string | null | undefined): string {
  if (!id) return '—';
  if (UUID_RE.test(id)) return `#${id.slice(0, 8)}`;
  return id;
}

function translateStatus(val: string): string {
  return statusTranslations[val] ?? val;
}

function formatFieldValue(key: string, value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') {
    if (Array.isArray(value)) return value.length ? value.join(', ') : null;
    if (Object.keys(value).length === 0) return null;
    return null;
  }
  if (typeof value === 'boolean') {
    if (key === 'isActive') return value ? 'Đang mở bán' : 'Tạm ẩn';
    return value ? 'Có' : 'Không';
  }
  if (typeof value === 'number') {
    if (key === 'priceVnd' || key === 'amountVnd') return `${vnd.format(value)} đ`;
    if (key === 'durationDays') return `${value} ngày`;
    return vnd.format(value);
  }
  if (typeof value === 'string') {
    if (key === 'status') return translateStatus(value);
    if (ISO_RE.test(value)) return adminDate(value);
    if (UUID_RE.test(value)) return shortId(value);
    return value;
  }
  return String(value);
}

function extractReadableFields(obj: unknown): Array<{label: string; value: string}> {
  if (!isRecord(obj)) return [];
  const rows: Array<{label: string; value: string}> = [];
  for (const [key, raw] of Object.entries(obj)) {
    if (IGNORED_FIELDS.has(key)) continue;
    const formatted = formatFieldValue(key, raw);
    if (formatted === null) continue;
    rows.push({label: fieldLabels[key] ?? key, value: formatted});
  }
  return rows;
}

function actionVisual(action: string) {
  if (action === 'subscription.payment.approved' || action === 'subscription.plan.created') {
    return {Icon: CreditCard, color: colors.success, bg: colors.successSurface};
  }
  if (action === 'subscription.payment.rejected') {
    return {Icon: CreditCard, color: colors.danger, bg: colors.dangerSurface};
  }
  if (action === 'report.moderated') {
    return {Icon: ClipboardList, color: colors.warning, bg: colors.warningSurface};
  }
  if (action === 'store.verification.reviewed' || action === 'store.status.changed') {
    return {Icon: Building2, color: '#B8561B', bg: '#FDF1E8'};
  }
  if (action === 'offer.status.changed') {
    return {Icon: ShieldCheck, color: colors.rose, bg: colors.roseSurface};
  }
  if (action === 'system.setting.updated') {
    return {Icon: Settings, color: colors.notification, bg: colors.warningSurface};
  }
  if (action === 'user.status.changed') {
    return {Icon: UsersRound, color: colors.primary, bg: colors.tint};
  }
  return {Icon: ScrollText, color: colors.primary, bg: colors.tint};
}

function auditSummary(item: AdminAuditLog): string | undefined {
  const {action, before, after, entityId} = item;
  if (action === 'subscription.plan.created' && isRecord(after)) {
    const name = typeof after.name === 'string' ? after.name : '';
    const code = typeof after.code === 'string' ? ` (${after.code})` : '';
    const price = typeof after.priceVnd === 'number' ? `${vnd.format(after.priceVnd)} đ` : '';
    const days = typeof after.durationDays === 'number' ? `${after.durationDays} ngày` : '';
    return [name + code, price, days].filter(Boolean).join(' · ') || undefined;
  }
  if (action === 'subscription.payment.approved' && isRecord(after)) {
    const ends = typeof after.endsAt === 'string' ? `Hiệu lực đến ${adminDate(after.endsAt)}` : 'Đã kích hoạt gói';
    return item.merchantName ? `${item.merchantName} · ${ends}` : ends;
  }
  if (action === 'subscription.payment.rejected') {
    const reason = isRecord(after) && typeof after.rejectionReason === 'string' ? after.rejectionReason : undefined;
    return [item.merchantName, reason].filter(Boolean).join(' · ') || 'Từ chối thanh toán';
  }
  if (isRecord(before) && isRecord(after)) {
    if (
      (action === 'user.status.changed' || action === 'store.status.changed' || action === 'offer.status.changed' ||
        action === 'store.verification.reviewed' || action === 'student.verification.reviewed' || action === 'report.moderated') &&
      typeof before.status === 'string' && typeof after.status === 'string'
    ) {
      return `${translateStatus(before.status)} → ${translateStatus(after.status)}`;
    }
    if (
      action === 'system.setting.updated' && entityId && Object.hasOwn(settingLabels, entityId) &&
      typeof before.value === 'number' && typeof after.value === 'number'
    ) {
      const setting = settingLabels[entityId as keyof typeof settingLabels];
      return `${setting.title} · ${before.value} → ${after.value} ${setting.unit}`;
    }
  }
  return undefined;
}

function AuditRow({item}: {item: AdminAuditLog}) {
  const [expanded, setExpanded] = useState(false);
  const title = actionLabels[item.action] ?? item.action;
  const summary = auditSummary(item);
  const {Icon, color, bg} = actionVisual(item.action);
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const reason = isRecord(item.after) && typeof item.after.reason === 'string' && item.after.reason.trim()
    ? item.after.reason.trim()
    : undefined;
  const afterFields = extractReadableFields(item.after);
  const actorLabel = item.actorName
    ? (item.actorEmail ? `${item.actorName} (${item.actorEmail})` : item.actorName)
    : item.actorUserId ? `Quản trị viên ${shortId(item.actorUserId)}` : 'Hệ thống';

  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{expanded}}
        onPress={() => setExpanded(value => !value)}
        style={({pressed}) => [styles.rowButton, pressed && styles.pressed]}>
        <View style={[styles.icon, {backgroundColor: bg}]}>
          <Icon color={color} size={18} />
        </View>
        <View style={styles.summary}>
          <Text style={styles.title}>{title}</Text>
          {summary ? <Text style={styles.summaryText}>{summary}</Text> : null}
          <Text style={adminStyles.caption}>{adminDate(item.createdAt)}</Text>
        </View>
        <Chevron color={colors.muted} size={18} />
      </Pressable>

      {expanded ? (
        <View style={styles.details}>
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>Người thực hiện</Text>
            <Text style={styles.kvValue}>{actorLabel}</Text>
          </View>
          {item.merchantName ? (
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Cửa hàng</Text>
              <Text style={styles.kvValue}>{item.merchantName}</Text>
            </View>
          ) : null}
          {item.storeName ? (
            <View style={styles.kvRow}>
              <Text style={styles.kvLabel}>Chi nhánh</Text>
              <Text style={styles.kvValue}>{item.storeName}</Text>
            </View>
          ) : null}
          <View style={styles.kvRow}>
            <Text style={styles.kvLabel}>{entityLabels[item.entityType] ?? item.entityType}</Text>
            <Text style={styles.kvValue}>{shortId(item.entityId)}</Text>
          </View>
          {reason ? (
            <View style={styles.reasonBox}>
              <Text style={styles.reasonText}>Lý do · {reason}</Text>
            </View>
          ) : null}
          {afterFields.length > 0 ? (
            <View style={styles.changeBox}>
              <Text style={styles.changeHeading}>Chi tiết cập nhật</Text>
              {afterFields.map(field => (
                <View key={field.label} style={styles.kvRow}>
                  <Text style={styles.kvLabel}>{field.label}</Text>
                  <Text style={styles.kvValue}>{field.value}</Text>
                </View>
              ))}
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export function AdminAuditScreen({userId}: {userId: string}) {
  const audits = useInfiniteQuery({
    queryKey: adminKeys(userId).audit,
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => adminApi.audit(pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
  });
  const padding = useAdminListPadding();
  return (
    <FlatList
      data={audits.data?.pages.flatMap(page => page.items) ?? []}
      keyExtractor={item => item.id}
      contentContainerStyle={[adminStyles.list, padding]}
      refreshing={audits.isRefetching}
      onRefresh={() => {audits.refetch();}}
      ListHeaderComponent={
        <View style={styles.summary}>
          <AdminSectionTitle>Nhật ký quản trị</AdminSectionTitle>
          {audits.isRefetchError ? (
            <AdminLoadError title="Chưa cập nhật được nhật ký" error={audits.error} onRetry={() => {audits.refetch();}} />
          ) : null}
        </View>
      }
      ListEmptyComponent={
        audits.isPending ? <LoadingState />
          : audits.isError ? <AdminLoadError title="Chưa tải được nhật ký" error={audits.error} onRetry={() => {audits.refetch();}} />
            : <EmptyState title="Chưa có hoạt động quản trị" />
      }
      ListFooterComponent={
        audits.hasNextPage ? (
          <AdminLoadMore failed={audits.isFetchNextPageError} busy={audits.isFetchingNextPage} onLoad={() => {audits.fetchNextPage();}} />
        ) : undefined
      }
      renderItem={({item}) => <AuditRow item={item} />}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 14,
  },
  rowButton: {padding: 14, flexDirection: 'row', alignItems: 'flex-start', gap: 12},
  pressed: {backgroundColor: colors.background, borderRadius: 14},
  summary: {flex: 1, gap: 3},
  icon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  title: {fontSize: 15, fontWeight: '800', color: colors.text},
  summaryText: {fontSize: 13, fontWeight: '600', color: colors.primary},
  details: {
    gap: 8,
    padding: 14,
    backgroundColor: '#FAFCFE',
    borderBottomLeftRadius: 14,
    borderBottomRightRadius: 14,
    borderTopColor: colors.border,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  kvRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12},
  kvLabel: {fontSize: 12, color: colors.muted, fontWeight: '600'},
  kvValue: {flex: 1, fontSize: 13, color: colors.text, fontWeight: '700', textAlign: 'right'},
  reasonBox: {backgroundColor: colors.warningSurface, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8},
  reasonText: {fontSize: 13, color: colors.warning, fontWeight: '600'},
  changeBox: {
    marginTop: 2,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    gap: 6,
  },
  changeHeading: {fontSize: 11, fontWeight: '800', letterSpacing: 0.6, color: colors.muted, textTransform: 'uppercase'},
});
