import {useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import ChevronDown from '@frc-icons/chevron-down';
import ChevronRight from '@frc-icons/chevron-right';
import ScrollText from '@frc-icons/scroll-text';
import {isRecord} from '../../../shared/api/envelope';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {EmptyState, LoadingState} from '../../../shared/ui/components';
import {adminApi, adminKeys, type AdminAuditLog, type AdminUser} from '../api/admin-api';
import {
  AdminLoadError, AdminLoadMore, AdminSectionTitle, adminDate, adminStyles, settingLabels, statusLabels, useAdminListPadding,
} from '../components/admin-shared';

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

function auditSummary(item: AdminAuditLog) {
  const {action, before, after, entityId} = item;
  if (!isRecord(before) || !isRecord(after)) return;
  if (action === 'user.status.changed' && typeof before.status === 'string' && typeof after.status === 'string') {
    const label = (status: string) => statusLabels[status as AdminUser['status']] ?? status;
    return `${label(before.status)} → ${label(after.status)}`;
  }
  if (action === 'system.setting.updated' && entityId && Object.hasOwn(settingLabels, entityId) &&
      typeof before.value === 'number' && typeof after.value === 'number') {
    const setting = settingLabels[entityId as keyof typeof settingLabels];
    return `${setting.title} · ${before.value} → ${after.value} ${setting.unit}`;
  }
}

function AuditRow({item}: {item: AdminAuditLog}) {
  const [expanded, setExpanded] = useState(false);
  const title = actionLabels[item.action] ?? item.action;
  const summary = auditSummary(item);
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const reason = isRecord(item.after) && typeof item.after.reason === 'string' ? item.after.reason : undefined;
  return (
    <View style={styles.row}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded}} onPress={() => setExpanded(value => !value)}
        style={({pressed}) => [styles.rowButton, pressed && styles.pressed]}>
        <View style={styles.icon}><ScrollText color={colors.primary} size={18} /></View>
        <View style={styles.summary}>
          <Text style={adminStyles.title}>{title}</Text>
          {summary ? <Text style={adminStyles.supporting}>{summary}</Text> : null}
          <Text style={adminStyles.caption}>{adminDate(item.createdAt)}</Text>
        </View>
        <Chevron color={colors.muted} size={18} />
      </Pressable>
      {expanded ? (
        <View style={styles.details}>
          <Text style={adminStyles.supporting}>Người thực hiện · {item.actorUserId ?? 'Hệ thống'}</Text>
          <Text style={adminStyles.supporting}>{entityLabels[item.entityType] ?? item.entityType} · {item.entityId ?? 'Không có mã'}</Text>
          {reason ? <Text style={adminStyles.supporting}>Lý do · {reason}</Text> : null}
          {!summary && item.before !== null ? <Text style={adminStyles.caption}>Trước thay đổi · {JSON.stringify(item.before)}</Text> : null}
          {!summary && item.after !== null ? <Text style={adminStyles.caption}>Sau thay đổi · {JSON.stringify(item.after)}</Text> : null}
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
    <FlatList data={audits.data?.pages.flatMap(page => page.items) ?? []} keyExtractor={item => item.id}
      contentContainerStyle={[adminStyles.list, padding]} refreshing={audits.isRefetching} onRefresh={() => {audits.refetch();}}
      ListHeaderComponent={<View style={styles.summary}>
        <AdminSectionTitle>Nhật ký quản trị</AdminSectionTitle>
        {audits.isRefetchError ? <AdminLoadError title="Chưa cập nhật được nhật ký" error={audits.error} onRetry={() => {audits.refetch();}} /> : null}
      </View>}
      ListEmptyComponent={audits.isPending ? <LoadingState />
        : audits.isError ? <AdminLoadError title="Chưa tải được nhật ký" error={audits.error} onRetry={() => {audits.refetch();}} />
          : <EmptyState title="Chưa có hoạt động quản trị" />}
      ListFooterComponent={audits.hasNextPage ? <AdminLoadMore failed={audits.isFetchNextPageError}
        busy={audits.isFetchingNextPage} onLoad={() => {audits.fetchNextPage();}} /> : undefined}
      renderItem={({item}) => <AuditRow item={item} />} />
  );
}

const styles = StyleSheet.create({
  row: {backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium},
  rowButton: {padding: spacing.md, flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md},
  pressed: {backgroundColor: colors.tint, borderRadius: radii.medium},
  summary: {flex: 1, gap: spacing.xs},
  icon: {
    width: 36, height: 36, borderRadius: radii.small, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center',
  },
  details: {gap: spacing.sm, padding: spacing.md, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth},
});
