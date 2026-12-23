import {useState} from 'react';
import {ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {SafeAreaView} from 'react-native-safe-area-context';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '../../../shared/ui/components';
import {SubscriptionPanel} from '../../subscriptions/screens/SubscriptionScreen';
import {
  merchantApi,
  merchantKeys,
  type MerchantRecord,
  type MerchantSubscriptionSummary,
  type StoreRecord,
} from '../api/merchant-api';
import {
  AntCheckCircleFilled,
  AntClockCircleFilled,
  AntCrownFilled,
  AntEditOutlined,
  AntEnvironmentFilled,
  AntExclamationCircleFilled,
  AntPlusCircleFilled,
  AntProfileFilled,
  AntSafetyCertificateFilled,
  AntShopFilled,
  AntShoppingFilled,
  AntTeamOutlined,
} from '../components/MerchantAntIcons';
import {StaffManagementSection} from '../components/StaffManagementSection';
import {StoreFormSection} from '../components/StoreFormSection';
import {MerchantCancellationPoliciesScreen} from './MerchantCancellationPoliciesScreen';

type Props = NativeStackScreenProps<RootParamList, 'Merchant'>;
type MerchantTab = 'stores' | 'staff' | 'subscription' | 'policies';

const BRANCH_COLOR = '#B8561B';
const BRANCH_BG = '#FDF1E8';

const VERIFICATION_LABEL: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
};

const ROLE_TAG_STYLES: Record<
  string,
  {color: string; backgroundColor: string; borderColor: string}
> = {
  OWNER: {color: colors.success, backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  MANAGER: {color: colors.warning, backgroundColor: colors.warningSurface, borderColor: '#F1DFAF'},
  STAFF: {color: colors.muted, backgroundColor: colors.background, borderColor: colors.border},
};

const STORE_STATUS_META: Record<string, {label: string; dot: string; text: string}> = {
  DRAFT: {label: 'Nháp', dot: colors.muted, text: colors.muted},
  PENDING_APPROVAL: {label: 'Chờ duyệt', dot: colors.notification, text: colors.warning},
  ACTIVE: {label: 'Hoạt động', dot: colors.success, text: colors.success},
  SUSPENDED: {label: 'Tạm ngưng', dot: colors.danger, text: colors.danger},
  CLOSED: {label: 'Đã đóng', dot: colors.muted, text: colors.muted},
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

  const [activeTab, setActiveTab] = useState<MerchantTab>('stores');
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
    {enabled: isOwner},
  );

  const stores = storesQuery.data?.items ?? [];
  const subscription = subscriptionQuery.data;
  const hasActivePlan = Boolean(subscription?.active);
  const canAddStoreByPlan =
    hasActivePlan && (subscription?.usage.branches ?? 0) < (subscription?.limits.branches ?? 0);
  const activeStoreCount = stores.filter(store => store.status === 'ACTIVE').length;
  const hasActiveStore = activeStoreCount > 0;
  const readyToSell = hasActivePlan && hasActiveStore;

  const tabs: Array<{
    id: MerchantTab;
    label: string;
    Icon: typeof AntShopFilled;
    color: string;
    bg: string;
  }> = [
    {id: 'stores', label: 'Chi nhánh', Icon: AntShopFilled, color: BRANCH_COLOR, bg: BRANCH_BG},
    ...(myRole !== 'STAFF'
      ? [{id: 'staff' as const, label: 'Nhân viên', Icon: AntTeamOutlined, color: colors.primary, bg: colors.tint}]
      : []),
    ...(isOwner
      ? [
          {id: 'subscription' as const, label: 'Gói', Icon: AntCrownFilled, color: colors.success, bg: colors.successSurface},
          {id: 'policies' as const, label: 'Hạn hủy', Icon: AntClockCircleFilled, color: colors.notification, bg: colors.warningSurface},
        ]
      : []),
  ];

  const resolvedTab: MerchantTab = tabs.some(item => item.id === activeTab) ? activeTab : 'stores';

  async function submitMerchantVerification() {
    if (busyAction) return;
    setNotice(undefined);
    setBusyAction('merchant-verify');
    const owner = currentApiSession();
    try {
      await merchantApi.submitMerchantVerification(merchant.id);
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: merchantKeys(userId).all});
      setNotice({error: false, text: 'Đã gửi duyệt hồ sơ doanh nghiệp.'});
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
      setNotice({error: false, text: 'Đã gửi duyệt chi nhánh.'});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyAction('');
    }
  }

  function openSubscriptionTab() {
    if (isOwner) {
      setEditingStore(undefined);
      setActiveTab('subscription');
      return;
    }
    navigation.navigate('Subscription', {
      merchantId: merchant.id,
      merchantName: merchant.displayName,
    });
  }

  return (
    <Screen scroll={false} padding={false}>
      <View style={styles.body}>
        {resolvedTab === 'policies' ? (
          <MerchantCancellationPoliciesScreen
            onLogin={() => navigation.navigate('Login')}
            onOpenOrders={storeId => navigation.navigate('StoreOrders', {storeId})}
          />
        ) : (
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}>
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
                      {item.displayName}
                    </Text>
                  </Pressable>
                ))}
              </View>
            ) : null}

            {resolvedTab === 'stores' ? (
              <>
                {/* Compact Brand Header */}
                <View style={styles.surface}>
                  <View style={styles.brandRow}>
                    <View style={styles.brandMark}>
                      <AntShopFilled size={21} color={BRANCH_COLOR} />
                    </View>
                    <View style={styles.brandInfo}>
                      <View style={styles.brandTitleLine}>
                        <Text style={styles.brandName} numberOfLines={1}>
                          {merchant.displayName}
                        </Text>
                        <Text style={[styles.roleTag, ROLE_TAG_STYLES[myRole]]}>{myRole}</Text>
                      </View>
                      <Text style={styles.brandSub} numberOfLines={1}>
                        {merchant.contactEmail}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.summaryStrip}>
                    <View style={styles.summaryItem}>
                      <Text style={styles.summaryValue}>
                        {isOwner && subscription
                          ? `${stores.length}/${subscription.limits.branches}`
                          : String(stores.length)}
                      </Text>
                      <Text style={styles.summaryLabel}>Chi nhánh</Text>
                    </View>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryItem}>
                      <Text style={[styles.summaryValue, styles.textSuccess]}>{activeStoreCount}</Text>
                      <Text style={styles.summaryLabel}>Hoạt động</Text>
                    </View>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryItem}>
                      <Text
                        style={[
                          styles.summaryValue,
                          merchant.verification === 'APPROVED'
                            ? styles.textSuccess
                            : merchant.verification === 'REJECTED'
                              ? styles.textDanger
                              : styles.textWarning,
                        ]}>
                        {VERIFICATION_LABEL[merchant.verification] ?? merchant.verification}
                      </Text>
                      <Text style={styles.summaryLabel}>Hồ sơ DN</Text>
                    </View>
                  </View>

                  {isOwner && merchant.verification !== 'APPROVED' ? (
                    <Button
                      label="Gửi duyệt hồ sơ DN"
                      variant="secondary"
                      busy={busyAction === 'merchant-verify'}
                      onPress={submitMerchantVerification}
                    />
                  ) : null}
                </View>

                {/* Show setup banner ONLY when something still blocks selling */}
                {isOwner && !readyToSell ? (
                  <View style={styles.setupBanner}>
                    <View style={styles.setupHead}>
                      <AntExclamationCircleFilled size={16} color={colors.warning} />
                      <Text style={styles.setupTitle}>Cần hoàn tất để mở bán</Text>
                    </View>
                    <View style={styles.stepList}>
                      <StepRow
                        done={hasActivePlan}
                        label={hasActivePlan ? `Gói ${subscription?.planCode} đang hoạt động` : 'Chưa kích hoạt gói đăng ký'}
                      />
                      <StepRow
                        done={hasActiveStore}
                        label={hasActiveStore ? 'Đã có chi nhánh hoạt động' : 'Cần duyệt ít nhất 1 chi nhánh'}
                      />
                    </View>
                    {!hasActivePlan ? (
                      <Button label="Chọn gói ngay" variant="secondary" onPress={openSubscriptionTab} />
                    ) : null}
                  </View>
                ) : null}

                {notice ? (
                  <View style={[styles.noticeBox, notice.error ? styles.noticeError : styles.noticeSuccess]}>
                    <Text accessibilityLiveRegion="polite" style={notice.error ? styles.textDanger : styles.textSuccess}>
                      {notice.text}
                    </Text>
                  </View>
                ) : null}

                {editingStore ? (
                  <StoreFormSection
                    userId={userId}
                    merchantId={merchant.id}
                    store={editingStore === 'new' ? undefined : editingStore}
                    onDone={() => {
                      setEditingStore(undefined);
                      setNotice({error: false, text: 'Đã lưu chi nhánh.'});
                    }}
                    onCancel={() => setEditingStore(undefined)}
                    onPlanLimitReached={openSubscriptionTab}
                  />
                ) : (
                  <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <Text style={styles.sectionTitle}>Chi nhánh ({stores.length})</Text>
                      {isOwner ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Tạo chi nhánh mới"
                          onPress={() => {
                            if (!canAddStoreByPlan && subscription) {
                              openSubscriptionTab();
                              return;
                            }
                            setEditingStore('new');
                          }}
                          style={({pressed}) => [styles.addLink, pressed && styles.pressed]}>
                          <AntPlusCircleFilled size={15} color={BRANCH_COLOR} />
                          <Text style={styles.addLinkText}>Thêm mới</Text>
                        </Pressable>
                      ) : null}
                    </View>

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
                        title="Chưa có chi nhánh"
                        message={
                          isOwner
                            ? 'Tạo chi nhánh đầu tiên để bắt đầu bán suất ăn.'
                            : 'Chưa có chi nhánh nào được gán cho bạn.'
                        }
                      />
                    ) : (
                      stores.map(store => {
                        const latestVerification = store.verifications?.[0];
                        const canSubmitVerify =
                          canManageStores &&
                          (store.status === 'DRAFT' || latestVerification?.status === 'REJECTED');
                        const statusMeta = STORE_STATUS_META[store.status] ?? {
                          label: store.status,
                          dot: colors.muted,
                          text: colors.muted,
                        };
                        const isVerifying = busyAction === `store-verify-${store.id}`;

                        return (
                          <View key={store.id} style={styles.storeCard}>
                            <View style={styles.storeHead}>
                              <View style={styles.storeIconTile}>
                                <AntShopFilled size={17} color={BRANCH_COLOR} />
                              </View>
                              <View style={styles.storeTitleBlock}>
                                <Text style={styles.storeName} numberOfLines={2}>{store.name}</Text>
                                <View style={styles.storeMetaLine}>
                                  <AntEnvironmentFilled size={12} color={colors.rose} />
                                  <Text style={styles.storeAddress} numberOfLines={1}>
                                    {store.code} · {store.addressLine}
                                  </Text>
                                </View>
                              </View>
                              <View style={styles.statusInline}>
                                <View style={[styles.statusDot, {backgroundColor: statusMeta.dot}]} />
                                <Text style={[styles.statusText, {color: statusMeta.text}]}>
                                  {statusMeta.label}
                                </Text>
                              </View>
                            </View>

                            {latestVerification &&
                            (latestVerification.status !== 'APPROVED' || Boolean(latestVerification.notes)) ? (
                              <View style={styles.verifyNoteRow}>
                                <AntExclamationCircleFilled
                                  size={14}
                                  color={latestVerification.status === 'REJECTED' ? colors.danger : colors.warning}
                                />
                                <Text
                                  style={[
                                    styles.verifyNoteText,
                                    latestVerification.status === 'REJECTED' ? styles.textDanger : styles.textWarning,
                                  ]}>
                                  {VERIFICATION_LABEL[latestVerification.status] ?? latestVerification.status}
                                  {latestVerification.notes ? `: ${latestVerification.notes}` : ''}
                                </Text>
                              </View>
                            ) : null}

                            <View style={styles.storePrimaryRow}>
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Quản lý suất ăn"
                                onPress={() =>
                                  navigation.navigate('MerchantOffers', {
                                    merchantId: merchant.id,
                                    storeId: store.id,
                                    storeName: store.name,
                                  })
                                }
                                style={({pressed}) => [styles.primaryBtn, pressed && styles.pressed]}>
                                <AntShoppingFilled size={15} color={colors.surface} />
                                <Text style={styles.primaryBtnText}>Suất ăn</Text>
                              </Pressable>

                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Mở đơn chi nhánh"
                                onPress={() => navigation.navigate('StoreOrders', {storeId: store.id})}
                                style={({pressed}) => [styles.outlineBtn, pressed && styles.pressed]}>
                                <AntProfileFilled size={15} color={colors.primary} />
                                <Text style={styles.outlineBtnText}>Đơn hàng</Text>
                              </Pressable>
                            </View>

                            {canManageStores || canSubmitVerify ? (
                              <View style={styles.storeFooterRow}>
                                {canManageStores ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Sửa thông tin chi nhánh"
                                    onPress={() => setEditingStore(store)}
                                    style={({pressed}) => [styles.textAction, pressed && styles.pressed]}>
                                    <AntEditOutlined size={13} color={colors.muted} />
                                    <Text style={styles.textActionLabel}>Sửa</Text>
                                  </Pressable>
                                ) : null}
                                {canSubmitVerify ? (
                                  <Pressable
                                    accessibilityRole="button"
                                    accessibilityLabel="Gửi duyệt chi nhánh"
                                    disabled={Boolean(busyAction)}
                                    onPress={() => submitStoreVerification(store.id)}
                                    style={({pressed}) => [
                                      styles.textAction,
                                      (pressed || Boolean(busyAction)) && styles.pressed,
                                    ]}>
                                    {isVerifying ? (
                                      <ActivityIndicator size="small" color={colors.primary} />
                                    ) : (
                                      <AntSafetyCertificateFilled size={13} color={colors.primary} />
                                    )}
                                    <Text style={[styles.textActionLabel, styles.textPrimary]}>Gửi duyệt</Text>
                                  </Pressable>
                                ) : null}
                              </View>
                            ) : null}
                          </View>
                        );
                      })
                    )}
                  </View>
                )}
              </>
            ) : resolvedTab === 'staff' ? (
              <StaffManagementSection
                userId={userId}
                merchantId={merchant.id}
                myRole={myRole}
                stores={stores}
              />
            ) : (
              <SubscriptionPanel
                merchantId={merchant.id}
                merchantName={merchant.displayName}
                onLogin={() => navigation.navigate('Login')}
                onSelectPlan={plan =>
                  navigation.navigate('SubmitSubscriptionPayment', {
                    merchantId: merchant.id,
                    plan,
                  })
                }
              />
            )}
          </ScrollView>
        )}
      </View>

      {tabs.length > 1 ? (
        <SafeAreaView edges={['bottom']} style={styles.tabBar}>
          <View style={styles.tabRow} accessibilityRole="tablist">
            {tabs.map(({id, label, Icon, color, bg}) => {
              const selected = id === resolvedTab;
              return (
                <Pressable
                  key={id}
                  accessibilityRole="tab"
                  accessibilityState={{selected}}
                  accessibilityLabel={label}
                  onPress={() => {
                    setActiveTab(id);
                    setEditingStore(undefined);
                  }}
                  style={styles.tabItem}>
                  <View style={[styles.tabIcon, selected && {backgroundColor: bg}]}>
                    <Icon size={19} color={selected ? color : colors.muted} />
                  </View>
                  <Text style={[styles.tabLabel, selected && styles.tabLabelActive, selected && {color}]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </SafeAreaView>
      ) : null}
    </Screen>
  );
}

function StepRow({done, label}: {done: boolean; label: string}) {
  return (
    <View style={styles.stepRow}>
      {done ? (
        <AntCheckCircleFilled size={14} color={colors.success} />
      ) : (
        <AntClockCircleFilled size={14} color={colors.warning} />
      )}
      <Text style={[styles.stepLabel, done ? styles.stepDone : styles.textWarning]}>{label}</Text>
    </View>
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
        <LoadingState label="Đang tải cửa hàng…" />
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
          title="Bạn chưa có cửa hàng"
          message="Đăng ký đơn vị kinh doanh hoặc chấp nhận lời mời nhân viên."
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
  body: {flex: 1},
  scrollContent: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl},
  pressed: {opacity: 0.7},

  selectorRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  activeChip: {backgroundColor: colors.tint, borderColor: colors.tint},
  chipText: {color: colors.muted, fontSize: 13, fontWeight: '600'},
  activeChipText: {color: colors.primary, fontWeight: '700'},

  surface: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    gap: 14,
  },
  brandRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: BRANCH_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandInfo: {flex: 1, gap: 2},
  brandTitleLine: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  brandName: {flex: 1, color: colors.brand, fontSize: 18, fontWeight: '800', letterSpacing: -0.3},
  roleTag: {
    fontSize: 11,
    fontWeight: '700',
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.small,
    overflow: 'hidden',
  },
  brandSub: {color: colors.muted, fontSize: 13},

  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  summaryItem: {flex: 1, alignItems: 'center', gap: 2},
  summaryDivider: {width: StyleSheet.hairlineWidth, height: 28, backgroundColor: colors.border},
  summaryLabel: {color: colors.muted, fontSize: 12},
  summaryValue: {color: colors.brand, fontSize: 17, fontWeight: '800'},

  setupBanner: {
    backgroundColor: colors.warningSurface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F1DFAF',
    padding: 14,
    gap: 10,
  },
  setupHead: {flexDirection: 'row', alignItems: 'center', gap: 8},
  setupTitle: {color: colors.warning, fontSize: 14, fontWeight: '800'},
  stepList: {gap: 6},
  stepRow: {flexDirection: 'row', alignItems: 'center', gap: 8},
  stepLabel: {flex: 1, fontSize: 13, fontWeight: '600'},
  stepDone: {color: colors.success},

  noticeBox: {padding: 12, borderRadius: 12, borderWidth: 1},
  noticeError: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  noticeSuccess: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  textSuccess: {color: colors.success, fontWeight: '700'},
  textDanger: {color: colors.danger, fontWeight: '700'},
  textWarning: {color: colors.warning, fontWeight: '700'},
  textPrimary: {color: colors.primary},

  section: {gap: 10},
  sectionHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 2},
  sectionTitle: {color: colors.brand, fontSize: 17, fontWeight: '800'},
  addLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: BRANCH_BG,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 9,
  },
  addLinkText: {color: BRANCH_COLOR, fontSize: 13, fontWeight: '700'},

  storeCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  storeHead: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  storeIconTile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: BRANCH_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeTitleBlock: {flex: 1, gap: 3},
  storeName: {color: colors.brand, fontSize: 15, fontWeight: '800', lineHeight: 20},
  storeMetaLine: {flexDirection: 'row', alignItems: 'center', gap: 4},
  storeAddress: {flex: 1, color: colors.muted, fontSize: 12},
  statusInline: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2},
  statusDot: {width: 7, height: 7, borderRadius: 4},
  statusText: {fontSize: 12, fontWeight: '700'},

  verifyNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.warningSurface,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
  },
  verifyNoteText: {flex: 1, fontSize: 12, fontWeight: '600'},

  storePrimaryRow: {flexDirection: 'row', gap: 8},
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: colors.primary,
  },
  primaryBtnText: {color: colors.surface, fontSize: 14, fontWeight: '700'},
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    borderRadius: 10,
    backgroundColor: colors.tint,
  },
  outlineBtnText: {color: colors.primary, fontSize: 14, fontWeight: '700'},

  storeFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 16,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  textAction: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 2},
  textActionLabel: {color: colors.muted, fontSize: 13, fontWeight: '700'},

  tabBar: {backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  tabRow: {flexDirection: 'row', paddingHorizontal: spacing.xs},
  tabItem: {flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingVertical: 5, gap: 2},
  tabIcon: {width: 42, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center'},
  tabLabel: {color: colors.muted, fontSize: 11, fontWeight: '600'},
  tabLabelActive: {fontWeight: '800'},
});
