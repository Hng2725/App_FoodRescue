import {useState} from 'react';
import {Pressable, RefreshControl, ScrollView, StyleSheet, Text, View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import Building2 from '@frc-icons/building-2';
import ChevronRight from '@frc-icons/chevron-right';
import ClipboardList from '@frc-icons/clipboard-list';
import CreditCard from '@frc-icons/credit-card';
import History from '@frc-icons/history';
import LayoutDashboard from '@frc-icons/layout-dashboard';
import Settings from '@frc-icons/settings';
import ShieldCheck from '@frc-icons/shield-check';
import ShoppingBag from '@frc-icons/shopping-bag';
import Store from '@frc-icons/store';
import UsersRound from '@frc-icons/users-round';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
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

const BRANCH_COLOR = '#B8561B';
const BRANCH_BG = '#FDF1E8';

const sections = [
  {id: 'dashboard', label: 'Tổng quan', Icon: LayoutDashboard, color: colors.primary, bg: colors.tint},
  {id: 'reports', label: 'Báo cáo', Icon: ClipboardList, color: colors.warning, bg: colors.warningSurface},
  {id: 'payments', label: 'Thanh toán', Icon: CreditCard, color: colors.success, bg: colors.successSurface},
  {id: 'storeVerify', label: 'Chi nhánh', Icon: Building2, color: BRANCH_COLOR, bg: BRANCH_BG},
  {id: 'moderation', label: 'Kiểm duyệt', Icon: ShieldCheck, color: colors.rose, bg: colors.roseSurface},
  {id: 'users', label: 'Tài khoản', Icon: UsersRound, color: colors.primary, bg: colors.tint},
  {id: 'settings', label: 'Cấu hình', Icon: Settings, color: colors.muted, bg: colors.background},
  {id: 'audit', label: 'Nhật ký', Icon: History, color: colors.brand, bg: colors.tint},
] as const;

type SectionId = (typeof sections)[number]['id'];

const metrics = [
  {key: 'users', label: 'Tài khoản', Icon: UsersRound, color: colors.primary, backgroundColor: colors.tint, target: 'users' as SectionId},
  {key: 'merchants', label: 'Đơn vị kinh doanh', Icon: Store, color: colors.success, backgroundColor: colors.successSurface, target: 'moderation' as SectionId},
  {key: 'stores', label: 'Chi nhánh', Icon: Building2, color: BRANCH_COLOR, backgroundColor: BRANCH_BG, target: 'storeVerify' as SectionId},
  {key: 'orders', label: 'Đơn hàng', Icon: ShoppingBag, color: colors.rose, backgroundColor: colors.roseSurface, target: 'audit' as SectionId},
] as const;

const count = new Intl.NumberFormat('vi-VN');

function AdminDashboardScreen({
  userId,
  onSelectSection,
}: {
  userId: string;
  onSelectSection(section: SectionId): void;
}) {
  const dashboard = useApiResource<AdminDashboard>(adminKeys(userId).dashboard, adminDashboardPath);
  const padding = useAdminListPadding();
  const data = dashboard.data;

  return (
    <ScrollView
      contentContainerStyle={[adminStyles.section, padding]}
      refreshControl={
        <RefreshControl refreshing={dashboard.isRefetching} onRefresh={() => {dashboard.refetch();}} tintColor={colors.primary} />
      }>
      <AdminSectionTitle>Tổng quan hoạt động</AdminSectionTitle>
      {dashboard.isPending ? (
        <LoadingState />
      ) : !data ? (
        <AdminLoadError title="Chưa tải được số liệu" error={dashboard.error} onRetry={() => {dashboard.refetch();}} />
      ) : (
        <>
          <View style={styles.metrics}>
            {metrics.map(({key, label, Icon, color, backgroundColor, target}) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                onPress={() => onSelectSection(target)}
                style={styles.metric}>
                <View style={[styles.metricIcon, {backgroundColor}]}>
                  <Icon size={20} color={color} />
                </View>
                <Text style={styles.count}>{count.format(data[key])}</Text>
                <Text style={adminStyles.supporting}>{label}</Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={() => onSelectSection('reports')}
            style={[styles.calloutRow, styles.calloutWarn]}>
            <View style={styles.calloutIcon}>
              <ClipboardList size={19} color={colors.warning} />
            </View>
            <View style={styles.calloutCopy}>
              <Text style={styles.calloutTitle}>Báo cáo chờ xử lý</Text>
              <Text style={styles.calloutSub}>Xem và xử lý các phản ánh mới</Text>
            </View>
            <Text style={styles.reportCount}>{count.format(data.openReports)}</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={() => onSelectSection('payments')}
            style={[styles.calloutRow, styles.calloutSuccess]}>
            <View style={styles.calloutIcon}>
              <CreditCard size={19} color={colors.success} />
            </View>
            <View style={styles.calloutCopy}>
              <Text style={styles.calloutTitle}>Gói & Duyệt thanh toán</Text>
              <Text style={styles.calloutSub}>Tạo gói mới và duyệt minh chứng chuyển khoản</Text>
            </View>
            <ChevronRight size={18} color={colors.success} />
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
  const [section, setSection] = useState<SectionId>('dashboard');

  return (
    <Screen scroll={false} padding={false}>
      <View style={styles.content}>
        {section === 'dashboard' ? <AdminDashboardScreen userId={userId} onSelectSection={setSection} />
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
          {sections.map(({id, label, Icon, color, bg}) => {
            const selected = id === section;
            return (
              <Pressable
                key={id}
                accessibilityRole="tab"
                accessibilityState={{selected}}
                accessibilityLabel={label}
                onPress={() => setSection(id)}
                style={styles.tab}>
                <View style={[styles.tabIcon, selected && {backgroundColor: bg}]}>
                  <Icon size={20} color={selected ? color : colors.muted} />
                </View>
                <Text style={[styles.tabLabel, selected && styles.selectedLabel, selected && {color}]}>{label}</Text>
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
    minWidth: 74,
    minHeight: 58,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabIcon: {width: 42, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
  tabLabel: {color: colors.muted, fontSize: 12, fontWeight: '600', textAlign: 'center'},
  selectedLabel: {fontWeight: '800'},
  metrics: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.md},
  metric: {
    width: '48%',
    backgroundColor: colors.surface,
    padding: 15,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 4,
  },
  metricIcon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  count: {color: colors.brand, fontSize: 28, fontWeight: '800', marginTop: 6},
  calloutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  calloutWarn: {backgroundColor: colors.warningSurface, borderColor: '#F1DFAF'},
  calloutSuccess: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  calloutIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calloutCopy: {flex: 1, gap: 2},
  calloutTitle: {fontSize: 15, fontWeight: '800', color: colors.text},
  calloutSub: {fontSize: 12, color: colors.muted},
  reportCount: {color: colors.warning, fontSize: 22, fontWeight: '800'},
});
