import {useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import Building2 from '@frc-icons/building-2';
import ShieldCheck from '@frc-icons/shield-check';
import Store from '@frc-icons/store';
import Utensils from '@frc-icons/utensils';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  typography,
  type BadgeTone,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  adminMerchantApi,
  adminMerchantKeys,
  type AdminOfferItem,
  type AdminStoreItem,
} from '../api/admin-merchant-api';
import type {MerchantRecord} from '../api/merchant-api';
import type {OfferStatus} from '../api/offers-api';

const BRANCH_COLOR = '#B8561B';
const BRANCH_BG = '#FDF1E8';

const OFFER_FILTERS: Array<{label: string; value?: OfferStatus}> = [
  {label: 'Tất cả', value: undefined},
  {label: 'Đang bán', value: 'PUBLISHED'},
  {label: 'Nháp', value: 'DRAFT'},
  {label: 'Đã ẩn / hủy', value: 'CANCELLED'},
];

const STATUS_BADGE: Record<string, {label: string; tone: BadgeTone; bar: string}> = {
  APPROVED: {label: 'Đã duyệt', tone: 'success', bar: colors.success},
  ACTIVE: {label: 'Đang hoạt động', tone: 'success', bar: colors.success},
  PUBLISHED: {label: 'Đang bán', tone: 'success', bar: colors.success},
  PENDING: {label: 'Chờ duyệt', tone: 'warning', bar: '#D99A2B'},
  PENDING_APPROVAL: {label: 'Chờ duyệt', tone: 'warning', bar: '#D99A2B'},
  SOLD_OUT: {label: 'Hết suất', tone: 'warning', bar: '#D99A2B'},
  SCHEDULED: {label: 'Đã lên lịch', tone: 'primary', bar: colors.primary},
  REJECTED: {label: 'Bị từ chối', tone: 'danger', bar: colors.danger},
  SUSPENDED: {label: 'Đã tạm ngưng', tone: 'danger', bar: colors.danger},
  CANCELLED: {label: 'Đã ẩn / hủy', tone: 'danger', bar: colors.danger},
  DRAFT: {label: 'Bản nháp', tone: 'muted', bar: colors.muted},
  ENDED: {label: 'Đã kết thúc', tone: 'muted', bar: colors.muted},
  CLOSED: {label: 'Đã đóng', tone: 'muted', bar: colors.muted},
};

function badgeFor(status: string) {
  return STATUS_BADGE[status] ?? {label: status, tone: 'muted' as BadgeTone, bar: colors.border};
}

const vnd = new Intl.NumberFormat('vi-VN');

export function AdminCatalogModerationScreen({userId}: {userId: string}) {
  const [subTab, setSubTab] = useState<'merchants' | 'stores' | 'offers'>('stores');
  const [offerStatus, setOfferStatus] = useState<OfferStatus | undefined>(undefined);
  const [confirmTarget, setConfirmTarget] = useState<{
    kind: 'store' | 'offer';
    id: string;
    name: string;
    action: 'SUSPEND' | 'REACTIVATE';
  }>();
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{error: boolean; text: string}>();

  const merchantsQuery = useApiResource<{items: Array<Omit<MerchantRecord, 'membership'>>}>(
    adminMerchantKeys(userId).merchants,
    '/admin/merchants',
    {enabled: subTab === 'merchants'},
  );
  const storesQuery = useApiResource<{items: AdminStoreItem[]}>(
    adminMerchantKeys(userId).stores,
    '/admin/stores',
    {enabled: subTab === 'stores'},
  );
  const offersQuery = useInfiniteQuery({
    queryKey: adminMerchantKeys(userId).offers(offerStatus),
    enabled: subTab === 'offers',
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam}) =>
      adminMerchantApi.listOffers({cursor: pageParam, limit: 20, status: offerStatus}),
    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
  });

  async function applyModeration() {
    if (!confirmTarget || busy) return;
    setNotice(undefined);
    setBusy(true);
    const owner = currentApiSession();
    try {
      const payload = {
        action: confirmTarget.action,
        ...(reason.trim() ? {reason: reason.trim()} : {}),
      };
      if (confirmTarget.kind === 'store') {
        await adminMerchantApi.moderateStore(confirmTarget.id, payload);
        assertApiSession(owner);
        await queryClient.invalidateQueries({queryKey: adminMerchantKeys(userId).stores});
      } else {
        await adminMerchantApi.moderateOffer(confirmTarget.id, payload);
        assertApiSession(owner);
        await queryClient.invalidateQueries({
          queryKey: ['admin', userId, 'offers'],
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({queryKey: ['public-offers']}),
        queryClient.invalidateQueries({queryKey: ['public-offer']}),
        queryClient.invalidateQueries({queryKey: ['public-stores']}),
        queryClient.invalidateQueries({queryKey: ['public-store']}),
        queryClient.invalidateQueries({queryKey: ['public-store-offers']}),
      ]);
      setConfirmTarget(undefined);
      setReason('');
      setNotice({error: false, text: 'Đã cập nhật trạng thái kiểm duyệt.'});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusy(false);
    }
  }

  const offers = offersQuery.data?.pages.flatMap(p => p.items) ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.titleRow}>
        <View style={styles.headIcon}>
          <ShieldCheck size={19} color={colors.rose} />
        </View>
        <View style={styles.flexOne}>
          <Text style={typography.section}>Kiểm duyệt danh mục</Text>
          <Text style={styles.subtitle}>Quản lý trạng thái đơn vị kinh doanh, chi nhánh và suất ăn</Text>
        </View>
      </View>

      <View style={styles.segRow} accessibilityRole="tablist">
        {([
          ['merchants', 'Merchant'],
          ['stores', 'Chi nhánh'],
          ['offers', 'Suất ăn'],
        ] as const).map(([id, label]) => (
          <Pressable
            key={id}
            accessibilityRole="tab"
            accessibilityState={{selected: subTab === id}}
            onPress={() => {
              setSubTab(id);
              setConfirmTarget(undefined);
              setNotice(undefined);
            }}
            style={[styles.segTab, subTab === id && styles.segActive]}>
            <Text style={[styles.segText, subTab === id && styles.segTextActive]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {notice ? (
        <View style={[styles.banner, notice.error ? styles.errorBanner : styles.successBanner]}>
          <Text accessibilityLiveRegion="polite" style={notice.error ? styles.errorText : styles.successText}>
            {notice.text}
          </Text>
        </View>
      ) : null}

      {confirmTarget ? (
        <View style={styles.confirmCard}>
          <Text style={styles.confirmTitle}>
            Xác nhận {confirmTarget.action === 'SUSPEND' ? 'tạm ngưng / ẩn' : 'khôi phục'}: {confirmTarget.name}
          </Text>
          <FormField label="Lý do kiểm duyệt">
            <FormField.Label />
            <FormField.Control
              value={reason}
              onChangeText={setReason}
              placeholder="Nhập lý do kiểm duyệt…"
              maxLength={500}
            />
          </FormField>
          <View style={styles.confirmActions}>
            <Button
              label="Hủy"
              variant="secondary"
              disabled={busy}
              onPress={() => {
                setConfirmTarget(undefined);
                setReason('');
              }}
            />
            <View style={styles.flexOne}>
              <Button label="Xác nhận thực hiện" onPress={applyModeration} busy={busy} />
            </View>
          </View>
        </View>
      ) : null}

      {subTab === 'merchants' ? (
        merchantsQuery.isPending ? (
          <LoadingState />
        ) : merchantsQuery.isError ? (
          <ErrorState
            title="Không tải được merchant"
            message={errorMessage(merchantsQuery.error)}
            actionLabel="Thử lại"
            onAction={() => {
              merchantsQuery.refetch();
            }}
          />
        ) : (
          merchantsQuery.data.items.map(item => {
            const badge = badgeFor(item.verification);
            return (
              <View key={item.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={[styles.itemIcon, styles.greenTile]}>
                    <Store size={17} color={colors.success} />
                  </View>
                  <View style={styles.info}>
                    <Text style={styles.blockTitle}>{item.displayName}</Text>
                    <Text style={styles.meta}>{item.legalName}</Text>
                    <Text style={styles.meta}>{item.contactEmail}</Text>
                  </View>
                  <StatusBadge label={badge.label} tone={badge.tone} />
                </View>
              </View>
            );
          })
        )
      ) : subTab === 'stores' ? (
        storesQuery.isPending ? (
          <LoadingState />
        ) : storesQuery.isError ? (
          <ErrorState
            title="Không tải được chi nhánh"
            message={errorMessage(storesQuery.error)}
            actionLabel="Thử lại"
            onAction={() => {
              storesQuery.refetch();
            }}
          />
        ) : (
          storesQuery.data.items.map(store => {
            const badge = badgeFor(store.status);
            const isSuspended = store.status === 'SUSPENDED';
            return (
              <View key={store.id} style={styles.card}>
                <View style={styles.rowBetween}>
                  <View style={[styles.itemIcon, styles.branchTile]}>
                    <Building2 size={17} color={BRANCH_COLOR} />
                  </View>
                  <View style={styles.info}>
                    <Text style={styles.blockTitle}>{store.name}</Text>
                    <Text style={styles.meta}>
                      {store.merchant?.displayName ?? store.merchantId} · {store.city}
                    </Text>
                  </View>
                  <StatusBadge label={badge.label} tone={badge.tone} />
                </View>
                <Button
                  label={isSuspended ? 'Mở lại chi nhánh' : 'Tạm ngưng chi nhánh'}
                  variant={isSuspended ? 'secondary' : 'destructive'}
                  onPress={() => {
                    setReason('');
                    setConfirmTarget({
                      kind: 'store',
                      id: store.id,
                      name: store.name,
                      action: isSuspended ? 'REACTIVATE' : 'SUSPEND',
                    });
                  }}
                />
              </View>
            );
          })
        )
      ) : (
        <View style={styles.offerSection}>
          <View style={styles.filterRow}>
            {OFFER_FILTERS.map(filter => {
              const selected = offerStatus === filter.value;
              return (
                <Pressable
                  key={filter.label}
                  accessibilityRole="button"
                  onPress={() => setOfferStatus(filter.value)}
                  style={[styles.chip, selected && styles.activeChip]}>
                  <Text style={[styles.chipText, selected && styles.activeChipText]}>
                    {filter.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {offersQuery.isPending ? (
            <LoadingState />
          ) : offersQuery.isError ? (
            <ErrorState
              title="Không tải được danh sách suất ăn"
              message={errorMessage(offersQuery.error)}
              actionLabel="Thử lại"
              onAction={() => {
                offersQuery.refetch();
              }}
            />
          ) : (
            <FlatList
              data={offers}
              scrollEnabled={false}
              keyExtractor={item => item.id}
              renderItem={({item}: {item: AdminOfferItem}) => {
                const badge = badgeFor(item.status);
                const isCancelled = item.status === 'CANCELLED';
                return (
                  <View style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={[styles.itemIcon, styles.roseTile]}>
                        <Utensils size={17} color={colors.rose} />
                      </View>
                      <View style={styles.info}>
                        <Text style={styles.blockTitle}>{item.title}</Text>
                        <Text style={styles.meta}>{item.store?.name ?? item.storeId}</Text>
                        <Text style={styles.price}>{vnd.format(item.rescuePriceVnd)} đ</Text>
                      </View>
                      <StatusBadge label={badge.label} tone={badge.tone} />
                    </View>
                    <Button
                      label={isCancelled ? 'Khôi phục nháp' : 'Ẩn / Hủy suất ăn'}
                      variant={isCancelled ? 'secondary' : 'destructive'}
                      onPress={() => {
                        setReason('');
                        setConfirmTarget({
                          kind: 'offer',
                          id: item.id,
                          name: item.title,
                          action: isCancelled ? 'REACTIVATE' : 'SUSPEND',
                        });
                      }}
                    />
                  </View>
                );
              }}
              ListEmptyComponent={
                <EmptyState title="Không có suất ăn phù hợp" message="Thử đổi bộ lọc trạng thái." />
              }
              ListFooterComponent={
                offersQuery.hasNextPage ? (
                  <Button
                    label="Tải thêm suất ăn"
                    variant="secondary"
                    busy={offersQuery.isFetchingNextPage}
                    onPress={() => {
                      offersQuery.fetchNextPage();
                    }}
                  />
                ) : undefined
              }
            />
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1},
  container: {gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl},
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  headIcon: {width: 40, height: 40, borderRadius: 12, backgroundColor: colors.roseSurface, alignItems: 'center', justifyContent: 'center'},
  subtitle: {fontSize: 13, color: colors.muted, marginTop: 1},
  segRow: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  segTab: {flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center'},
  segActive: {backgroundColor: colors.tint},
  segText: {fontSize: 13, fontWeight: '700', color: colors.muted},
  segTextActive: {color: colors.primary, fontWeight: '800'},
  filterRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  activeChip: {backgroundColor: colors.tint, borderColor: colors.tint},
  chipText: {color: colors.muted, fontSize: 13, fontWeight: '600'},
  activeChipText: {color: colors.primary, fontWeight: '800'},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    gap: 10,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  itemIcon: {width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  greenTile: {backgroundColor: colors.successSurface},
  branchTile: {backgroundColor: BRANCH_BG},
  roseTile: {backgroundColor: colors.roseSurface},
  confirmCard: {
    backgroundColor: colors.warningSurface,
    borderRadius: 14,
    padding: 15,
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: '#F1DFAF',
  },
  confirmTitle: {fontSize: 15, fontWeight: '800', color: colors.warning},
  confirmActions: {flexDirection: 'row', gap: spacing.sm},
  rowBetween: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  info: {flex: 1, gap: 2},
  blockTitle: {color: colors.brand, fontSize: 15, fontWeight: '800'},
  meta: {color: colors.muted, fontSize: 13},
  price: {color: colors.primary, fontSize: 14, fontWeight: '800', marginTop: 2},
  offerSection: {gap: spacing.sm},
  banner: {borderRadius: 12, padding: 12, borderWidth: 1},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  errorText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  successBanner: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  successText: {color: colors.success, fontSize: 13, fontWeight: '600'},
});
