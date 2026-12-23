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
  AntDownOutlined,
  AntEditOutlined,
  AntEnvironmentFilled,
  AntExclamationCircleFilled,
  AntPlusCircleFilled,
  AntProfileFilled,
  AntRightOutlined,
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

const VERIFICATION_LABEL: Record<string, string> = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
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
  DRAFT: {label: 'Bản nháp', dot: colors.muted, text: colors.muted},
  PENDING_APPROVAL: {label: 'Chờ duyệt', dot: colors.warning, text: colors.warning},
  ACTIVE: {label: 'Đang hoạt động', dot: colors.success, text: colors.success},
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
  const [showChecklist, setShowChecklist] = useState<boolean | undefined>(undefined);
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
  const doneCount =
    1 + (hasActivePlan ? 1 : 0) + (hasActiveStore ? 1 : 0) + (hasActivePlan && hasActiveStore ? 1 : 0);
  const readyToSell = doneCount === 4;
  const checklistOpen = showChecklist ?? !readyToSell;

  const tabs: Array<{
    id: MerchantTab;
    label: string;
    Icon: typeof AntShopFilled;
  }> = [
    {id: 'stores', label: 'Chi nhánh', Icon: AntShopFilled},
    ...(myRole !== 'STAFF' ? [{id: 'staff' as const, label: 'Nhân viên', Icon: AntTeamOutlined}] : []),
    ...(isOwner
      ? [
          {id: 'subscription' as const, label: 'Gói', Icon: AntCrownFilled},
          {id: 'policies' as const, label: 'Hạn hủy', Icon: AntClockCircleFilled},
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
                      setShowChecklist(undefined);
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

            {resolvedTab === 'stores' ? (
              <>
                {/* Clean Merchant Header */}
                <View style={styles.surface}>
                  <View style={styles.brandRow}>
                    <View style={styles.brandMark}>
                      <AntShopFilled size={22} color={colors.primary} />
                    </View>
                    <View style={styles.brandInfo}>
                      <View style={styles.brandTitleLine}>
                        <Text style={styles.brandName} numberOfLines={1}>
                          {merchant.displayName}
                        </Text>
                        <Text style={[styles.roleTag, ROLE_TAG_STYLES[myRole]]}>{myRole}</Text>
                      </View>
                      <Text style={styles.brandSub} numberOfLines={1}>
                        {merchant.legalName} · {merchant.contactEmail}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.summaryStrip}>
                    <View style={styles.summaryItem}>
                      <Text style={styles.summaryLabel}>Chi nhánh</Text>
                      <Text style={styles.summaryValue}>
                        {isOwner && subscription
                          ? `${stores.length}/${subscription.limits.branches}`
                          : String(stores.length)}
                      </Text>
                    </View>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryItem}>
                      <Text style={styles.summaryLabel}>Hoạt động</Text>
                      <Text style={styles.summaryValue}>{activeStoreCount}</Text>
                    </View>
                    <View style={styles.summaryDivider} />
                    <View style={styles.summaryItem}>
                      <Text style={styles.summaryLabel}>Hồ sơ DN</Text>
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
                    </View>
                  </View>

                  {isOwner && merchant.verification !== 'APPROVED' ? (
                    <View style={styles.inlineFooter}>
                      <Button
                        label="Gửi duyệt hồ sơ doanh nghiệp"
                        variant="secondary"
                        busy={busyAction === 'merchant-verify'}
                        onPress={submitMerchantVerification}
                      />
                    </View>
                  ) : null}
                </View>

                {/* Onboarding Progress — Compact when complete, expanded when action needed */}
                {isOwner ? (
                  <View style={styles.surface}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{expanded: checklistOpen}}
                      onPress={() => setShowChecklist(!checklistOpen)}
                      style={styles.checklistHeader}>
                      <View style={styles.checklistTitleRow}>
                        {readyToSell ? (
                          <AntCheckCircleFilled size={16} color={colors.success} />
                        ) : (
                          <AntExclamationCircleFilled size={16} color={colors.warning} />
                        )}
                        <Text style={styles.cardHeading}>Tiến trình mở bán</Text>
                        <Text style={styles.stepFraction}>{doneCount}/4</Text>
                      </View>
                      {checklistOpen ? (
                        <AntDownOutlined size={12} color={colors.muted} />
                      ) : (
                        <AntRightOutlined size={12} color={colors.muted} />
                      )}
                    </Pressable>

                    {checklistOpen ? (
                      <View style={styles.stepList}>
                        <StepItem done label="1. Đã tạo đơn vị kinh doanh" />
                        <StepItem
                          done={hasActivePlan}
                          blocked={!hasActivePlan}
                          label={`2. Gói đăng ký: ${hasActivePlan ? `Đang hoạt động (${subscription?.planCode})` : 'Chưa kích hoạt gói'}`}
                        />
                        <StepItem
                          done={hasActiveStore}
                          label={`3. Chi nhánh: ${hasActiveStore ? 'Đã có chi nhánh hoạt động' : 'Cần tạo & được duyệt chi nhánh'}`}
                        />
                        <StepItem
                          done={readyToSell}
                          label={`4. Đăng suất ăn: ${readyToSell ? 'Sẵn sàng mở bán' : 'Chờ hoàn thành bước 2 & 3'}`}
                        />
                        {!hasActivePlan ? (
                          <View style={styles.stepCta}>
                            <Button
                              label="Đăng ký gói ngay"
                              variant="secondary"
                              onPress={openSubscriptionTab}
                            />
                          </View>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                ) : null}

                {notice ? (
                  <View
                    style={[
                      styles.noticeBox,
                      notice.error ? styles.noticeError : styles.noticeSuccess,
                    ]}>
                    <Text
                      accessibilityLiveRegion="polite"
                      style={notice.error ? styles.textDanger : styles.textSuccess}>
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
                      setNotice({error: false, text: 'Đã lưu thông tin chi nhánh.'});
                    }}
                    onCancel={() => setEditingStore(undefined)}
                    onPlanLimitReached={openSubscriptionTab}
                  />
                ) : (
                  <View style={styles.section}>
                    <View style={styles.sectionHeader}>
                      <Text style={styles.sectionTitle}>Danh sách chi nhánh</Text>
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
                          <AntPlusCircleFilled size={16} color={colors.primary} />
                          <Text style={styles.addLinkText}>Thêm chi nhánh</Text>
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
                        const statusMeta = STORE_STATUS_META[store.status] ?? {
                          label: store.status,
                          dot: colors.muted,
                          text: colors.muted,
                        };
                        const isVerifying = busyAction === `store-verify-${store.id}`;

                        return (
                          <View key={store.id} style={styles.storeCard}>
                            <View style={styles.storeHead}>
                              <View style={styles.storeTitleBlock}>
                                <Text style={styles.storeName}>{store.name}</Text>
                                <View style={styles.storeMetaLine}>
                                  <Text style={styles.storeCode}>{store.code}</Text>
                                  <Text style={styles.metaDot}>·</Text>
                                  <AntEnvironmentFilled size={12} color={colors.muted} />
                                  <Text style={styles.storeAddress} numberOfLines={1}>
                                    {store.addressLine}, {store.city}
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
                            (latestVerification.status !== 'APPROVED' ||
                              Boolean(latestVerification.notes)) ? (
                              <View style={styles.verifyNoteRow}>
                                <AntExclamationCircleFilled
                                  size={14}
                                  color={
                                    latestVerification.status === 'REJECTED'
                                      ? colors.danger
                                      : colors.warning
                                  }
                                />
                                <Text
                                  style={[
                                    styles.verifyNoteText,
                                    latestVerification.status === 'REJECTED'
                                      ? styles.textDanger
                                      : styles.textWarning,
                                  ]}>
                                  Trạng thái duyệt:{' '}
                                  {VERIFICATION_LABEL[latestVerification.status] ??
                                    latestVerification.status}
                                  {latestVerification.notes
                                    ? ` — Lý do: ${latestVerification.notes}`
                                    : ''}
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
                                <AntShoppingFilled size={16} color={colors.surface} />
                                <Text style={styles.primaryBtnText}>Quản lý suất ăn</Text>
                              </Pressable>

                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel="Mở đơn chi nhánh"
                                onPress={() =>
                                  navigation.navigate('StoreOrders', {storeId: store.id})
                                }
                                style={({pressed}) => [styles.outlineBtn, pressed && styles.pressed]}>
                                <AntProfileFilled size={16} color={colors.primary} />
                                <Text style={styles.outlineBtnText}>Mở đơn chi nhánh</Text>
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
                                    <AntEditOutlined size={14} color={colors.muted} />
                                    <Text style={styles.textActionLabel}>Sửa chi nhánh</Text>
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
                                      <AntSafetyCertificateFilled size={14} color={colors.primary} />
                                    )}
                                    <Text style={[styles.textActionLabel, styles.textPrimary]}>
                                      Gửi duyệt chi nhánh
                                    </Text>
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
            {tabs.map(({id, label, Icon}) => {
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
                  <View style={[styles.tabIcon, selected && styles.tabIconActive]}>
                    <Icon size={19} color={selected ? colors.primary : colors.muted} />
                  </View>
                  <Text style={[styles.tabLabel, selected && styles.tabLabelActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </SafeAreaView>
      ) : null}
    </Screen>
  );
}

function StepItem({
  done,
  blocked,
  label,
}: {
  done: boolean;
  blocked?: boolean;
  label: string;
}) {
  return (
    <View style={styles.stepRow}>
      {done ? (
        <AntCheckCircleFilled size={15} color={colors.success} />
      ) : blocked ? (
        <AntExclamationCircleFilled size={15} color={colors.danger} />
      ) : (
        <AntClockCircleFilled size={15} color={colors.muted} />
      )}
      <Text
        style={[
          styles.stepLabel,
          done ? styles.stepDone : blocked ? styles.textDanger : styles.stepMuted,
        ]}>
        {label}
      </Text>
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
  body: {flex: 1},
  scrollContent: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xl},
  pressed: {opacity: 0.7},

  selectorRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activeChip: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.text, fontSize: 13, fontWeight: '600'},
  activeChipText: {color: colors.surface},

  surface: {
    backgroundColor: colors.surface,
    borderRadius: radii.medium,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  brandRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  brandMark: {
    width: 44,
    height: 44,
    borderRadius: radii.medium,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandInfo: {flex: 1, gap: 3},
  brandTitleLine: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  brandName: {flex: 1, color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3},
  roleTag: {
    color: colors.muted,
    fontSize: 11,
    fontWeight: '700',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.small,
    overflow: 'hidden',
  },
  brandSub: {color: colors.muted, fontSize: 13},

  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  summaryItem: {flex: 1, gap: 2},
  summaryDivider: {width: StyleSheet.hairlineWidth, height: 28, backgroundColor: colors.border, marginHorizontal: spacing.sm},
  summaryLabel: {color: colors.muted, fontSize: 12},
  summaryValue: {color: colors.text, fontSize: 16, fontWeight: '700'},
  inlineFooter: {paddingTop: spacing.xs},

  checklistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  checklistTitleRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  cardHeading: {color: colors.text, fontSize: 15, fontWeight: '700'},
  stepFraction: {color: colors.muted, fontSize: 13, fontWeight: '700'},
  stepList: {
    gap: 8,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  stepRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  stepLabel: {flex: 1, fontSize: 13, lineHeight: 19},
  stepDone: {color: colors.text},
  stepMuted: {color: colors.muted},
  stepCta: {paddingTop: spacing.xs},

  noticeBox: {
    padding: spacing.md,
    borderRadius: radii.medium,
    borderWidth: 1,
  },
  noticeError: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  noticeSuccess: {backgroundColor: colors.successSurface, borderColor: colors.success},
  textSuccess: {color: colors.success, fontWeight: '700'},
  textDanger: {color: colors.danger, fontWeight: '700'},
  textWarning: {color: colors.warning, fontWeight: '700'},
  textPrimary: {color: colors.primary},

  section: {gap: spacing.sm},
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
  },
  sectionTitle: {color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.2},
  addLink: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 6},
  addLinkText: {color: colors.primary, fontSize: 14, fontWeight: '700'},

  storeCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.medium,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  storeHead: {flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm},
  storeTitleBlock: {flex: 1, gap: 4},
  storeName: {color: colors.text, fontSize: 16, fontWeight: '700', lineHeight: 21},
  storeMetaLine: {flexDirection: 'row', alignItems: 'center', gap: 5},
  storeCode: {color: colors.text, fontSize: 12, fontWeight: '700'},
  metaDot: {color: colors.muted, fontSize: 12},
  storeAddress: {flex: 1, color: colors.muted, fontSize: 13},
  statusInline: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2},
  statusDot: {width: 7, height: 7, borderRadius: 4},
  statusText: {fontSize: 12, fontWeight: '700'},

  verifyNoteRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    padding: spacing.sm,
    borderRadius: radii.small,
    backgroundColor: colors.background,
  },
  verifyNoteText: {flex: 1, fontSize: 12, lineHeight: 18},

  storePrimaryRow: {flexDirection: 'row', gap: spacing.sm},
  primaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: radii.small,
    backgroundColor: colors.primary,
  },
  primaryBtnText: {color: colors.surface, fontSize: 13, fontWeight: '700'},
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  outlineBtnText: {color: colors.primary, fontSize: 13, fontWeight: '700'},

  storeFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  textAction: {flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 2},
  textActionLabel: {color: colors.muted, fontSize: 13, fontWeight: '600'},

  /* Bottom Navigation Bar (matches MainTabs / AdminScreen) */
  tabBar: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  tabRow: {flexDirection: 'row'},
  tabItem: {
    flex: 1,
    minHeight: 56,
    paddingVertical: spacing.xs,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  tabIcon: {
    width: 42,
    height: 27,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconActive: {backgroundColor: colors.tint},
  tabLabel: {color: colors.muted, fontSize: 11, fontWeight: '600'},
  tabLabelActive: {color: colors.primary, fontWeight: '700'},
});
