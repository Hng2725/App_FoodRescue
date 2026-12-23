import {useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '../../../shared/ui/components';
import {
  merchantOfferKeys,
  merchantOffersApi,
  type ManagedOffer,
  type OfferStatus,
} from '../api/offers-api';
import {
  AntClockCircleFilled,
  AntDeleteOutlined,
  AntEditOutlined,
  AntPlusCircleFilled,
  AntShopFilled,
  AntThunderboltFilled,
} from '../components/MerchantAntIcons';

type Props = NativeStackScreenProps<RootParamList, 'MerchantOffers'>;

const STATUS_META: Record<OfferStatus, {label: string; dot: string; text: string}> = {
  DRAFT: {label: 'Bản nháp', dot: colors.muted, text: colors.muted},
  SCHEDULED: {label: 'Đã lên lịch', dot: colors.primary, text: colors.primary},
  PUBLISHED: {label: 'Đang mở bán', dot: colors.success, text: colors.success},
  SOLD_OUT: {label: 'Hết suất', dot: colors.warning, text: colors.warning},
  ENDED: {label: 'Đã kết thúc', dot: colors.muted, text: colors.muted},
  CANCELLED: {label: 'Đã hủy', dot: colors.danger, text: colors.danger},
};

const vnd = new Intl.NumberFormat('vi-VN');

function formatPickupRange(startIso: string, endIso: string): string {
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return `${startIso} → ${endIso}`;
  }
  const timeFmt = new Intl.DateTimeFormat('vi-VN', {hour: '2-digit', minute: '2-digit'});
  const dateFmt = new Intl.DateTimeFormat('vi-VN', {day: '2-digit', month: '2-digit'});
  return `${timeFmt.format(start)} – ${timeFmt.format(end)} · ${dateFmt.format(start)}`;
}

export function MerchantOffersScreen({navigation, route}: Props) {
  const {merchantId, storeId, storeName} = route.params;
  const user = useSession(state => state.user);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string}>();

  const offersQuery = useInfiniteQuery({
    queryKey: merchantOfferKeys(user?.id ?? 'guest', merchantId, storeId).all,
    enabled: Boolean(user),
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam}) =>
      merchantOffersApi.listBranchOffers(merchantId, storeId, pageParam),
    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để quản lý suất ăn"
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  const items = offersQuery.data?.pages.flatMap(page => page.items) ?? [];
  const publishedCount = items.filter(item => item.status === 'PUBLISHED').length;
  const draftCount = items.filter(item => item.status === 'DRAFT').length;

  async function runOfferAction(
    key: string,
    action: () => Promise<unknown>,
    successText: string,
  ) {
    if (busyId || !user) return;
    setNotice(undefined);
    setBusyId(key);
    const owner = currentApiSession();
    try {
      await action();
      assertApiSession(owner);
      await queryClient.invalidateQueries({
        queryKey: merchantOfferKeys(user.id, merchantId, storeId).all,
      });
      await Promise.all([
        queryClient.invalidateQueries({queryKey: ['public-offers']}),
        queryClient.invalidateQueries({queryKey: ['public-offer']}),
        queryClient.invalidateQueries({queryKey: ['public-store-offers']}),
      ]);
      setNotice({error: false, text: successText});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyId('');
    }
  }

  function renderOffer({item}: {item: ManagedOffer}) {
    const canEdit = item.status === 'DRAFT' || item.status === 'SCHEDULED';
    const canCancel =
      item.status === 'DRAFT' ||
      item.status === 'SCHEDULED' ||
      item.status === 'PUBLISHED';
    const status = STATUS_META[item.status] ?? {
      label: item.status,
      dot: colors.muted,
      text: colors.muted,
    };
    const discountPct =
      item.originalPriceVnd > item.rescuePriceVnd
        ? Math.round(((item.originalPriceVnd - item.rescuePriceVnd) / item.originalPriceVnd) * 100)
        : 0;

    return (
      <View style={styles.card}>
        <View style={styles.headerRow}>
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
          <View style={styles.statusInline}>
            <View style={[styles.statusDot, {backgroundColor: status.dot}]} />
            <Text style={[styles.statusText, {color: status.text}]}>{status.label}</Text>
          </View>
        </View>

        <View style={styles.priceRow}>
          <Text style={styles.price}>{vnd.format(item.rescuePriceVnd)} đ</Text>
          {item.originalPriceVnd > item.rescuePriceVnd ? (
            <Text style={styles.originalPrice}>{vnd.format(item.originalPriceVnd)} đ</Text>
          ) : null}
          {discountPct > 0 ? <Text style={styles.discountText}>-{discountPct}%</Text> : null}
          <Text style={styles.stockText}>
            Còn {item.availableQuantity}/{item.initialQuantity} suất
          </Text>
        </View>

        <View style={styles.metaRow}>
          <AntClockCircleFilled size={13} color={colors.muted} />
          <Text style={styles.meta}>Nhận: {formatPickupRange(item.pickupStartAt, item.pickupEndAt)}</Text>
        </View>

        {canEdit || canCancel ? (
          <View style={styles.actions}>
            {canEdit ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đăng bán"
                  disabled={Boolean(busyId)}
                  onPress={() =>
                    runOfferAction(
                      `publish-${item.id}`,
                      () => merchantOffersApi.publishOffer(merchantId, storeId, item.id),
                      'Đã đăng bán suất ăn.',
                    )
                  }
                  style={({pressed}) => [
                    styles.primaryBtn,
                    (pressed || Boolean(busyId)) && styles.pressed,
                  ]}>
                  <AntThunderboltFilled size={15} color={colors.surface} />
                  <Text style={styles.primaryBtnText}>
                    {busyId === `publish-${item.id}` ? 'Đang đăng…' : 'Đăng bán'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Sửa suất ăn"
                  onPress={() =>
                    navigation.navigate('EditOffer', {
                      merchantId,
                      storeId,
                      offer: item,
                    })
                  }
                  style={({pressed}) => [styles.outlineBtn, pressed && styles.pressed]}>
                  <AntEditOutlined size={14} color={colors.primary} />
                  <Text style={styles.outlineBtnText}>Sửa suất ăn</Text>
                </Pressable>
              </>
            ) : null}

            {canCancel ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Hủy suất ăn"
                disabled={Boolean(busyId)}
                onPress={() =>
                  runOfferAction(
                    `cancel-${item.id}`,
                    () => merchantOffersApi.cancelOffer(merchantId, storeId, item.id),
                    'Đã hủy suất ăn.',
                  )
                }
                style={({pressed}) => [
                  styles.cancelBtn,
                  (pressed || Boolean(busyId)) && styles.pressed,
                ]}>
                <AntDeleteOutlined size={14} color={colors.danger} />
                <Text style={styles.cancelBtnText}>
                  {busyId === `cancel-${item.id}` ? 'Đang hủy…' : 'Hủy suất ăn'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <Screen scroll={false} padding={false}>
      <View style={styles.topHeader}>
        <View style={styles.topRow}>
          <View style={styles.storeInfo}>
            {storeName ? (
              <View style={styles.storeLine}>
                <AntShopFilled size={16} color={colors.primary} />
                <Text style={styles.storeTitle} numberOfLines={1}>
                  {storeName}
                </Text>
              </View>
            ) : null}
            <Text style={styles.countSummary}>
              {publishedCount} đang bán · {draftCount} bản nháp
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tạo suất ăn mới"
            onPress={() => navigation.navigate('EditOffer', {merchantId, storeId})}
            style={({pressed}) => [styles.createBtn, pressed && styles.pressed]}>
            <AntPlusCircleFilled size={15} color={colors.surface} />
            <Text style={styles.createBtnText}>Tạo suất ăn</Text>
          </Pressable>
        </View>

        {notice ? (
          <View
            style={[
              styles.noticeBox,
              notice.error ? styles.noticeError : styles.noticeSuccess,
            ]}>
            <Text
              accessibilityLiveRegion="polite"
              style={notice.error ? styles.errorText : styles.successText}>
              {notice.text}
            </Text>
          </View>
        ) : null}
      </View>

      {offersQuery.isPending ? (
        <LoadingState label="Đang tải danh sách suất ăn…" />
      ) : offersQuery.isError ? (
        <ErrorState
          title="Không tải được suất ăn"
          message={errorMessage(offersQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {
            offersQuery.refetch();
          }}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          renderItem={renderOffer}
          contentContainerStyle={styles.list}
          onRefresh={() => {
            offersQuery.refetch();
          }}
          refreshing={offersQuery.isRefetching}
          onEndReached={() => {
            if (offersQuery.hasNextPage && !offersQuery.isFetchingNextPage) {
              offersQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyState
              title="Chưa có suất ăn nào"
              message="Tạo suất ăn mới để chuẩn bị mở bán cho chi nhánh này."
            />
          }
          ListFooterComponent={
            offersQuery.isFetchingNextPage ? (
              <LoadingState label="Đang tải thêm…" />
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pressed: {opacity: 0.7},
  topHeader: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    gap: spacing.sm,
  },
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  storeInfo: {flex: 1, gap: 2},
  storeLine: {flexDirection: 'row', alignItems: 'center', gap: 6},
  storeTitle: {flex: 1, color: colors.text, fontSize: 16, fontWeight: '700'},
  countSummary: {color: colors.muted, fontSize: 12},
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primary,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: radii.small,
  },
  createBtnText: {color: colors.surface, fontSize: 13, fontWeight: '700'},

  noticeBox: {padding: spacing.sm, borderRadius: radii.small, borderWidth: 1},
  noticeError: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  noticeSuccess: {backgroundColor: colors.successSurface, borderColor: colors.success},
  errorText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  successText: {color: colors.success, fontSize: 13, fontWeight: '600'},

  list: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl},
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.medium,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  headerRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm},
  title: {flex: 1, color: colors.text, fontSize: 16, fontWeight: '700', lineHeight: 21},
  statusInline: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2},
  statusDot: {width: 7, height: 7, borderRadius: 4},
  statusText: {fontSize: 12, fontWeight: '700'},

  priceRow: {flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: spacing.sm},
  price: {color: colors.primary, fontSize: 17, fontWeight: '800'},
  originalPrice: {color: colors.muted, fontSize: 13, textDecorationLine: 'line-through'},
  discountText: {color: colors.success, fontSize: 12, fontWeight: '700'},
  stockText: {marginLeft: 'auto', color: colors.text, fontSize: 13, fontWeight: '600'},

  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  meta: {color: colors.muted, fontSize: 13},

  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  primaryBtn: {
    flex: 1,
    minWidth: 110,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: radii.small,
    backgroundColor: colors.primary,
  },
  primaryBtnText: {color: colors.surface, fontSize: 13, fontWeight: '700'},
  outlineBtn: {
    flex: 1,
    minWidth: 110,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 10,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  outlineBtnText: {color: colors.primary, fontSize: 13, fontWeight: '700'},
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: radii.small,
    backgroundColor: colors.background,
  },
  cancelBtnText: {color: colors.danger, fontSize: 13, fontWeight: '700'},
});
