import {useState} from 'react';
import {Pressable, RefreshControl, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Building2 from '@frc-icons/building-2';
import ClipboardList from '@frc-icons/clipboard-list';
import History from '@frc-icons/history';
import LayoutDashboard from '@frc-icons/layout-dashboard';
import Settings from '@frc-icons/settings';
import ShoppingBag from '@frc-icons/shopping-bag';
import Store from '@frc-icons/store';
import UsersRound from '@frc-icons/users-round';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {EmptyState, ErrorState, LoadingState, Screen} from '../../../shared/ui/components';
import {adminDashboardPath, adminKeys, type AdminDashboard} from '../api/admin-api';
import {AdminLoadError, AdminSectionTitle, adminStyles, useAdminListPadding} from '../components/admin-shared';
import {AdminAuditScreen} from './AdminAuditScreen';
import {AdminSettingsScreen} from './AdminSettingsScreen';
import {AdminUsersScreen} from './AdminUsersScreen';
import {ReportQueueScreen} from '../../engagement/screens/ReportQueueScreen';
import {AdminCatalogModerationScreen} from '../../merchant/screens/AdminCatalogModerationScreen';
import {StoreVerificationQueueScreen} from '../../merchant/screens/StoreVerificationQueueScreen';
import {SubscriptionPaymentsScreen} from '../../subscriptions/screens/SubscriptionPaymentsScreen';

const sections = [
  {id: 'dashboard', label: 'Tổng quan', Icon: LayoutDashboard},
  {id: 'reports', label: 'Báo cáo', Icon: ClipboardList},
  {id: 'payments', label: 'Thanh toán', Icon: ClipboardList},
  {id: 'storeVerify', label: 'Duyệt CN', Icon: Building2},
  {id: 'moderation', label: 'Kiểm duyệt', Icon: Store},
  {id: 'users', label: 'Tài khoản', Icon: UsersRound},
  {id: 'settings', label: 'Cấu hình', Icon: Settings},
  {id: 'audit', label: 'Nhật ký', Icon: History},
] as const;

const metrics = [
  {key: 'users', label: 'Tài khoản', Icon: UsersRound, color: colors.primary, backgroundColor: colors.tint},
  {
    key: 'merchants', label: 'Đơn vị kinh doanh', Icon: Store, color: colors.success, backgroundColor: colors.successSurface,
  },
  {key: 'stores', label: 'Chi nhánh', Icon: Building2, color: colors.violet, backgroundColor: colors.violetSurface},
  {key: 'orders', label: 'Đơn hàng', Icon: ShoppingBag, color: colors.rose, backgroundColor: colors.roseSurface},
] as const;

const count = new Intl.NumberFormat('vi-VN');

function AdminDashboardScreen({userId, onOpenReports}: {userId: string; onOpenReports?(): void}) {
  const dashboard = useApiResource<AdminDashboard>(adminKeys(userId).dashboard, adminDashboardPath);
  const padding = useAdminListPadding();
  const data = dashboard.data;

  return (
    <ScrollView contentContainerStyle={[adminStyles.section, padding]} refreshControl={
      <RefreshControl refreshing={dashboard.isRefetching} onRefresh={() => {dashboard.refetch();}} tintColor={colors.primary} />
    }>
      <AdminSectionTitle>Tổng quan hoạt động</AdminSectionTitle>
      {dashboard.isPending ? <LoadingState />
        : !data ? <AdminLoadError title="Chưa tải được số liệu" error={dashboard.error} onRetry={() => {dashboard.refetch();}} />
          : (
            <>
              <View style={styles.metrics}>
                {metrics.map(({key, label, Icon, color, backgroundColor}) => (
                  <View key={key} style={styles.metric}>
                    <View style={[styles.metricIcon, {backgroundColor}]}>
                      <Icon size={20} color={color} />
                    </View>
                    <Text style={styles.count}>{count.format(data[key])}</Text>
                    <Text style={adminStyles.supporting}>{label}</Text>
                  </View>
                ))}
              </View>
              <Pressable accessibilityRole="button" onPress={onOpenReports} style={styles.reports}>
                <ClipboardList size={22} color={colors.warning} />
                <Text style={[adminStyles.title, styles.reportLabel]}>Báo cáo chờ xử lý</Text>
                <Text style={styles.reportCount}>{count.format(data.openReports)}</Text>
              </Pressable>
              {dashboard.isRefetchError ? (
                <AdminLoadError title="Chưa cập nhật được số liệu" error={dashboard.error} onRetry={() => {dashboard.refetch();}} />
              ) : null}
            </>
          )}
    </ScrollView>
  );
}

function ScrollPayments({userId}: {userId: string}) {
  return <ScrollView keyboardShouldPersistTaps="handled"><SubscriptionPaymentsScreen userId={userId} /></ScrollView>;
}
function ScrollStoreVerify({userId}: {userId: string}) {
  return <ScrollView keyboardShouldPersistTaps="handled"><StoreVerificationQueueScreen userId={userId} /></ScrollView>;
}
function ScrollModeration({userId}: {userId: string}) {
  return <ScrollView keyboardShouldPersistTaps="handled"><AdminCatalogModerationScreen userId={userId} /></ScrollView>;
}

function AdminWorkspace({userId}: {userId: string}) {
  const [section, setSection] = useState<(typeof sections)[number]['id']>('dashboard');

  return (
    <Screen scroll={false} padding={false}>
      <View style={styles.content}>
        {section === 'dashboard' ? <AdminDashboardScreen userId={userId} onOpenReports={() => setSection('reports')} />
          : section === 'reports' ? <ReportQueueScreen userId={userId} />
          : section === 'payments' ? <ScrollPayments userId={userId} />
          : section === 'storeVerify' ? <ScrollStoreVerify userId={userId} />
          : section === 'moderation' ? <ScrollModeration userId={userId} />
          : section === 'users' ? <AdminUsersScreen userId={userId} />
          : section === 'settings' ? <AdminSettingsScreen userId={userId} />
          : <AdminAuditScreen userId={userId} />}
      </View>
      <SafeAreaView edges={['bottom']} style={styles.tabBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
          {sections.map(({id, label, Icon}) => {
            const selected = id === section;
            return (
              <Pressable key={id} accessibilityRole="tab" accessibilityState={{selected}} accessibilityLabel={label}
                onPress={() => setSection(id)} style={styles.tab}>
                <View style={[styles.tabIcon, selected && styles.selectedIcon]}>
                  <Icon size={20} color={selected ? colors.primary : colors.muted} />
                </View>
                <Text style={[styles.tabLabel, selected && styles.selectedLabel]}>{label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </SafeAreaView>
    </Screen>
  );
}

export function AdminScreen({onLogin}: {onLogin?(): void} = {}) {
  const user = useSession(state => state.user);
  if (!user) {
    return (
      <Screen>
        <EmptyState title="Đăng nhập để quản trị" actionLabel={onLogin ? 'Đăng nhập' : undefined} onAction={onLogin} />
      </Screen>
    );
  }
  if (!user.roles.includes('ADMIN')) {
    return <Screen><ErrorState title="Bạn không có quyền quản trị" /></Screen>;
  }
  return <AdminWorkspace key={user.id} userId={user.id} />;
}

const styles = StyleSheet.create({
  content: {flex: 1},
  tabBar: {backgroundColor: colors.surface, borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth},
  tabs: {flexDirection: 'row', paddingHorizontal: spacing.sm},
  tab: {
    minWidth: 74, minHeight: 56, paddingVertical: spacing.xs, paddingHorizontal: spacing.sm,
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  tabIcon: {width: 42, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
  selectedIcon: {backgroundColor: colors.tint},
  tabLabel: {color: colors.muted, fontSize: 12, fontWeight: '600', textAlign: 'center'},
  selectedLabel: {color: colors.primary, fontWeight: '800'},
  metrics: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md},
  metric: {
    width: '48%', backgroundColor: colors.surface, padding: spacing.lg, borderRadius: radii.medium,
    borderWidth: 1, borderColor: colors.border, gap: spacing.xs,
  },
  metricIcon: {width: 36, height: 36, borderRadius: radii.small, alignItems: 'center', justifyContent: 'center'},
  count: {color: colors.brand, fontSize: 30, fontWeight: '800', marginTop: spacing.sm},
  reports: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg,
    backgroundColor: colors.warningSurface, borderRadius: radii.medium,
  },
  reportLabel: {flex: 1},
  reportCount: {color: colors.warning, fontSize: 22, fontWeight: '800'},
});
