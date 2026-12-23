import {useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  typography,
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

const OFFER_FILTERS: Array<{label: string; value?: OfferStatus}> = [
  {label: 'Tất cả', value: undefined},
  {label: 'Đang bán', value: 'PUBLISHED'},
  {label: 'Nháp', value: 'DRAFT'},
  {label: 'Đã ẩn / hủy', value: 'CANCELLED'},
];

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
      <Text style={typography.section}>Kiểm duyệt cửa hàng & suất ăn</Text>

      <View style={styles.tabRow}>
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
            style={[styles.chip, subTab === id && styles.activeChip]}>
            <Text style={[styles.chipText, subTab === id && styles.activeChipText]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {notice ? (
        <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.success}>
          {notice.text}
        </Text>
      ) : null}

      {confirmTarget ? (
        <Card style={styles.confirmCard}>
          <Text style={styles.blockTitle}>
            Xác nhận {confirmTarget.action === 'SUSPEND' ? 'tạm ngưng / ẩn' : 'khôi phục'}:{' '}
            {confirmTarget.name}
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
          <View style={styles.actions}>
            <Button label="Xác nhận thực hiện" onPress={applyModeration} busy={busy} />
            <Button
              label="Hủy"
              variant="plain"
              disabled={busy}
              onPress={() => {
                setConfirmTarget(undefined);
                setReason('');
              }}
            />
          </View>
        </Card>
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
          merchantsQuery.data.items.map(item => (
            <Card key={item.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.info}>
                  <Text style={styles.blockTitle}>{item.displayName}</Text>
                  <Text style={styles.meta}>{item.legalName}</Text>
                  <Text style={styles.meta}>{item.contactEmail}</Text>
                </View>
                <StatusBadge label={item.verification} />
              </View>
            </Card>
          ))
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
          storesQuery.data.items.map(store => (
            <Card key={store.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.info}>
                  <Text style={styles.blockTitle}>{store.name}</Text>
                  <Text style={styles.meta}>
                    {store.merchant?.displayName ?? store.merchantId} · {store.city}
                  </Text>
                </View>
                <StatusBadge label={store.status} />
              </View>
              <Button
                label={store.status === 'SUSPENDED' ? 'Mở lại chi nhánh' : 'Tạm ngưng chi nhánh'}
                variant="secondary"
                onPress={() => {
                  setReason('');
                  setConfirmTarget({
                    kind: 'store',
                    id: store.id,
                    name: store.name,
                    action: store.status === 'SUSPENDED' ? 'REACTIVATE' : 'SUSPEND',
                  });
                }}
              />
            </Card>
          ))
        )
      ) : (
        <View style={styles.offerSection}>
          <View style={styles.tabRow}>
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
              renderItem={({item}: {item: AdminOfferItem}) => (
                <Card style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={styles.info}>
                      <Text style={styles.blockTitle}>{item.title}</Text>
                      <Text style={styles.meta}>
                        {item.store?.name ?? item.storeId} · {vnd.format(item.rescuePriceVnd)} đ
                      </Text>
                    </View>
                    <StatusBadge label={item.status} />
                  </View>
                  <Button
                    label={item.status === 'CANCELLED' ? 'Khôi phục nháp' : 'Ẩn / Hủy suất ăn'}
                    variant="secondary"
                    onPress={() => {
                      setReason('');
                      setConfirmTarget({
                        kind: 'offer',
                        id: item.id,
                        name: item.title,
                        action: item.status === 'CANCELLED' ? 'REACTIVATE' : 'SUSPEND',
                      });
                    }}
                  />
                </Card>
              )}
              ListEmptyComponent={
                <EmptyState title="Không có suất ăn phù hợp" message="Thử đổi bộ lọc trạng thái." />
              }
              ListFooterComponent={
                offersQuery.hasNextPage ? (
                  <Button
                    label="Tải thêm suất ăn"
                    variant="plain"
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
  container: {gap: spacing.md, padding: spacing.md},
  tabRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activeChip: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.text, fontSize: 13, fontWeight: '700'},
  activeChipText: {color: colors.surface},
  card: {gap: spacing.sm, marginBottom: spacing.sm},
  confirmCard: {gap: spacing.sm, borderColor: colors.primary, borderWidth: 1.5},
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm},
  info: {flex: 1, gap: 2},
  blockTitle: {color: colors.text, fontSize: 16, fontWeight: '800'},
  meta: {color: colors.muted, fontSize: 13},
  actions: {gap: spacing.xs},
  offerSection: {gap: spacing.sm},
  error: {color: colors.danger, fontSize: 14},
  success: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});
