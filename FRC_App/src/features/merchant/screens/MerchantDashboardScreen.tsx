import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusBadge,
  typography,
} from '../../../shared/ui/components';
import {
  merchantApi,
  merchantKeys,
  type MerchantRecord,
  type MerchantSubscriptionSummary,
  type StoreRecord,
} from '../api/merchant-api';
import {StaffManagementSection} from '../components/StaffManagementSection';
import {StoreFormSection} from '../components/StoreFormSection';

type Props = NativeStackScreenProps<RootParamList, 'Merchant'>;

const VERIFICATION_LABEL: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
};

const STORE_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Bản nháp',
  PENDING_APPROVAL: 'Chờ duyệt chi nhánh',
  ACTIVE: 'Đang hoạt động',
  SUSPENDED: 'Tạm ngưng',
  CLOSED: 'Đã đóng',
};

function MerchantWorkspace({
  userId,
  merchants,
  navigation,
}: {
  userId: string;
  merchants: MerchantRecord[];
  navigation: Props['navigation'];
}) {
  const [selectedMerchantId, setSelectedMerchantId] = useState(merchants[0]!.id);
  const merchant = merchants.find(item => item.id === selectedMerchantId) ?? merchants[0]!;
  const myRole = merchant.membership.role;
  const isOwner = myRole === 'OWNER';
  const canManageStores = myRole === 'OWNER' || myRole === 'MANAGER';

  const [tab, setTab] = useState<'stores' | 'staff'>('stores');
  const [editingStore, setEditingStore] = useState<StoreRecord | 'new' | undefined>();
  const [busyAction, setBusyAction] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string}>();

  const storesQuery = useApiResource<{items: StoreRecord[]}>(
    merchantKeys(userId).stores(merchant.id),
    `/merchants/${merchant.id}/stores`,
  );
  const subscriptionQuery = useApiResource<MerchantSubscriptionSummary>(
    merchantKeys(userId).subscription(merchant.id),
    `/merchants/${merchant.id}/subscription`,
  );

  const stores = storesQuery.data?.items ?? [];
  const subscription = subscriptionQuery.data;
  const hasActivePlan = Boolean(subscription?.active);
  const canAddStoreByPlan =
    hasActivePlan && (subscription?.usage.branches ?? 0) < (subscription?.limits.branches ?? 0);
  const hasActiveStore = stores.some(store => store.status === 'ACTIVE');

  async function submitMerchantVerification() {
    if (busyAction) return;
    setNotice(undefined);
    setBusyAction('merchant-verify');
    const owner = currentApiSession();
    try {
      await merchantApi.submitMerchantVerification(merchant.id);
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: merchantKeys(userId).all});
      setNotice({error: false, text: 'Đã gửi hồ sơ đơn vị kinh doanh để duyệt.'});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyAction('');
    }
  }

  async function submitStoreVerification(storeId: string) {
    if (busyAction) return;
    setNotice(undefined);
    setBusyAction(`store-verify-${storeId}`);
    const owner = currentApiSession();
    try {
      await merchantApi.submitStoreVerification(storeId);
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: merchantKeys(userId).stores(merchant.id)});
      setNotice({error: false, text: 'Đã gửi hồ sơ chi nhánh để admin duyệt.'});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyAction('');
    }
  }

  function promptSubscriptionFlow() {
    setNotice({
      error: true,
      text: 'Cần có gói đăng ký đang hoạt động và còn hạn mức chi nhánh. Hãy mở mục Gói đăng ký (L3) để nộp thanh toán và chờ admin duyệt.',
    });
  }

  return (
    <Screen style={styles.container}>
      {merchants.length > 1 ? (
        <View style={styles.selectorRow}>
          {merchants.map(item => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              onPress={() => {
                setSelectedMerchantId(item.id);
                setEditingStore(undefined);
                setNotice(undefined);
              }}
              style={[styles.chip, item.id === merchant.id && styles.activeChip]}>
              <Text style={[styles.chipText, item.id === merchant.id && styles.activeChipText]}>
                {item.displayName} ({item.membership.role})
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}

      <Card style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={typography.section}>{merchant.displayName}</Text>
            <Text style={typography.body}>{merchant.legalName}</Text>
            <Text style={styles.meta}>{merchant.contactEmail}</Text>
          </View>
          <StatusBadge label={myRole} />
        </View>

        <Text style={styles.meta}>
          Hồ sơ doanh nghiệp: {VERIFICATION_LABEL[merchant.verification] ?? merchant.verification}
        </Text>

        {isOwner && merchant.verification !== 'APPROVED' ? (
          <Button
            label="Gửi duyệt hồ sơ doanh nghiệp"
            variant="secondary"
            busy={busyAction === 'merchant-verify'}
            onPress={submitMerchantVerification}
          />
        ) : null}
      </Card>

      <Card style={styles.card}>
        <Text style={styles.blockTitle}>Tiến trình mở bán</Text>
        <Text style={styles.stepDone}>1. Đã tạo đơn vị kinh doanh</Text>
        <Text style={hasActivePlan ? styles.stepDone : styles.stepBlocked}>
          2. Gói đăng ký: {hasActivePlan ? `Đang hoạt động (${subscription?.planCode})` : 'Chưa kích hoạt gói'}
        </Text>
        <Text style={hasActiveStore ? styles.stepDone : styles.stepPending}>
          3. Chi nhánh: {hasActiveStore ? 'Đã có chi nhánh hoạt động' : 'Cần tạo & được duyệt chi nhánh'}
        </Text>
        <Text style={hasActivePlan && hasActiveStore ? styles.stepDone : styles.stepPending}>
          4. Đăng suất ăn: {hasActivePlan && hasActiveStore ? 'Sẵn sàng mở bán' : 'Chờ hoàn thành bước 2 & 3'}
        </Text>
        {!hasActivePlan ? (
          <Button label="Hướng dẫn đăng ký gói" variant="secondary" onPress={promptSubscriptionFlow} />
        ) : null}
      </Card>

      {notice ? (
        <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.success}>
          {notice.text}
        </Text>
      ) : null}

      <View style={styles.tabs}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{selected: tab === 'stores'}}
          onPress={() => {
            setTab('stores');
            setEditingStore(undefined);
          }}
          style={[styles.tab, tab === 'stores' && styles.activeTab]}>
          <Text style={[styles.tabText, tab === 'stores' && styles.activeTabText]}>Chi nhánh</Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{selected: tab === 'staff'}}
          onPress={() => {
            setTab('staff');
            setEditingStore(undefined);
          }}
          style={[styles.tab, tab === 'staff' && styles.activeTab]}>
          <Text style={[styles.tabText, tab === 'staff' && styles.activeTabText]}>Nhân viên</Text>
        </Pressable>
      </View>

      {tab === 'staff' ? (
        <StaffManagementSection
          userId={userId}
          merchantId={merchant.id}
          myRole={myRole}
          stores={stores}
        />
      ) : editingStore ? (
        <StoreFormSection
          userId={userId}
          merchantId={merchant.id}
          store={editingStore === 'new' ? undefined : editingStore}
          onDone={() => {
            setEditingStore(undefined);
            setNotice({error: false, text: 'Đã lưu thông tin chi nhánh.'});
          }}
          onCancel={() => setEditingStore(undefined)}
          onPlanLimitReached={promptSubscriptionFlow}
        />
      ) : (
        <View style={styles.list}>
          {isOwner ? (
            <Button
              label="Tạo chi nhánh mới"
              onPress={() => {
                if (!canAddStoreByPlan && subscription) {
                  promptSubscriptionFlow();
                  return;
                }
                setEditingStore('new');
              }}
            />
          ) : null}

          {storesQuery.isPending ? (
            <LoadingState label="Đang tải chi nhánh…" />
          ) : storesQuery.isError ? (
            <ErrorState
              title="Không tải được chi nhánh"
              message={errorMessage(storesQuery.error)}
              actionLabel="Thử lại"
              onAction={() => {
                storesQuery.refetch();
              }}
            />
          ) : stores.length === 0 ? (
            <EmptyState
              title="Chưa có chi nhánh nào"
              message={
                isOwner
                  ? 'Tạo chi nhánh đầu tiên và gửi duyệt để bắt đầu đăng suất ăn.'
                  : 'Chủ sở hữu chưa gán chi nhánh nào cho tài khoản của bạn.'
              }
            />
          ) : (
            stores.map(store => {
              const latestVerification = store.verifications?.[0];
              const canSubmitVerify =
                canManageStores &&
                (store.status === 'DRAFT' || latestVerification?.status === 'REJECTED');
              return (
                <Card key={store.id} style={styles.card}>
                  <View style={styles.headerRow}>
                    <View style={styles.headerText}>
                      <Text style={styles.storeName}>{store.name}</Text>
                      <Text style={styles.meta}>Mã: {store.code}</Text>
                      <Text style={typography.body}>
                        {store.addressLine}, {store.city}
                      </Text>
                    </View>
                    <StatusBadge label={STORE_STATUS_LABEL[store.status] ?? store.status} />
                  </View>

                  {latestVerification ? (
                    <Text style={styles.meta}>
                      Trạng thái duyệt: {VERIFICATION_LABEL[latestVerification.status] ?? latestVerification.status}
                      {latestVerification.notes ? ` — Lý do: ${latestVerification.notes}` : ''}
                    </Text>
                  ) : null}

                  <View style={styles.storeActions}>
                    <Button
                      label="Quản lý suất ăn"
                      onPress={() =>
                        navigation.navigate('MerchantOffers', {
                          merchantId: merchant.id,
                          storeId: store.id,
                          storeName: store.name,
                        })
                      }
                    />
                    <Button
                      label="Mở đơn chi nhánh"
                      variant="secondary"
                      onPress={() => navigation.navigate('StoreOrders', {storeId: store.id})}
                    />
                    {canManageStores ? (
                      <Button
                        label="Sửa thông tin chi nhánh"
                        variant="secondary"
                        onPress={() => setEditingStore(store)}
                      />
                    ) : null}
                    {canSubmitVerify ? (
                      <Button
                        label="Gửi duyệt chi nhánh"
                        variant="secondary"
                        busy={busyAction === `store-verify-${store.id}`}
                        onPress={() => submitStoreVerification(store.id)}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })
          )}
        </View>
      )}
    </Screen>
  );
}

export function MerchantDashboardScreen({navigation}: Props) {
  const user = useSession(state => state.user);
  const merchantsQuery = useApiResource<{items: MerchantRecord[]}>(
    merchantKeys(user?.id ?? 'guest').all,
    '/merchants',
    {enabled: Boolean(user)},
  );

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để quản lý cửa hàng"
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (merchantsQuery.isPending) {
    return (
      <Screen>
        <LoadingState label="Đang tải đơn vị kinh doanh…" />
      </Screen>
    );
  }

  if (merchantsQuery.isError) {
    return (
      <Screen>
        <ErrorState
          title="Chưa tải được dữ liệu cửa hàng"
          message={errorMessage(merchantsQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {
            merchantsQuery.refetch();
          }}
        />
      </Screen>
    );
  }

  if (merchantsQuery.data.items.length === 0) {
    return (
      <Screen>
        <EmptyState
          title="Bạn chưa thuộc đơn vị kinh doanh nào"
          message="Đăng ký đơn vị kinh doanh mới hoặc chấp nhận lời mời nhân viên để bắt đầu."
          actionLabel="Đăng ký cửa hàng"
          onAction={() => navigation.navigate('MerchantOnboarding')}
        />
      </Screen>
    );
  }

  return (
    <MerchantWorkspace
      key={user.id}
      userId={user.id}
      merchants={merchantsQuery.data.items}
      navigation={navigation}
    />
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  selectorRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  activeChip: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.text, fontSize: 13, fontWeight: '700'},
  activeChipText: {color: colors.surface},
  card: {gap: spacing.sm},
  headerRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm},
  headerText: {flex: 1, gap: 2},
  meta: {color: colors.muted, fontSize: 13},
  blockTitle: {color: colors.text, fontSize: 16, fontWeight: '800'},
  stepDone: {color: colors.primary, fontSize: 14, fontWeight: '700'},
  stepBlocked: {color: colors.danger, fontSize: 14, fontWeight: '700'},
  stepPending: {color: colors.muted, fontSize: 14},
  tabs: {flexDirection: 'row', gap: spacing.sm},
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radii.medium,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  activeTab: {backgroundColor: colors.tint, borderColor: colors.primary},
  tabText: {color: colors.muted, fontWeight: '700'},
  activeTabText: {color: colors.primary},
  list: {gap: spacing.md},
  storeName: {color: colors.text, fontSize: 17, fontWeight: '800'},
  storeActions: {gap: spacing.xs, paddingTop: spacing.xs},
  error: {color: colors.danger, fontSize: 14},
  success: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});
