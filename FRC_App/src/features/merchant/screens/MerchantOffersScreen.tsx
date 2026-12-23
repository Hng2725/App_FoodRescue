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

const BRANCH_COLOR = '#B8561B';
const BRANCH_BG = '#FDF1E8';

const STATUS_META: Record<OfferStatus, {label: string; dot: string; text: string}> = {
  DRAFT: {label: 'Nháp', dot: colors.muted, text: colors.muted},
  SCHEDULED: {label: 'Lên lịch', dot: colors.primary, text: colors.primary},
  PUBLISHED: {label: 'Đang bán', dot: colors.success, text: colors.success},
  SOLD_OUT: {label: 'Hết suất', dot: colors.notification, text: colors.warning},
  ENDED: {label: 'Kết thúc', dot: colors.muted, text: colors.muted},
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
          {discountPct > 0 ? (
            <View style={styles.discountPill}>
              <Text style={styles.discountText}>-{discountPct}%</Text>
            </View>
          ) : null}
          <Text style={styles.stockText}>
            Còn {item.availableQuantity}/{item.initialQuantity}
          </Text>
        </View>

        <View style={styles.metaRow}>
          <AntClockCircleFilled size={13} color={colors.notification} />
          <Text style={styles.meta}>{formatPickupRange(item.pickupStartAt, item.pickupEndAt)}</Text>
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
                  <AntThunderboltFilled size={14} color={colors.surface} />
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
                  <Text style={styles.outlineBtnText}>Sửa</Text>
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
                  {busyId === `cancel-${item.id}` ? 'Đang hủy…' : 'Hủy'}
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
          <View style={styles.branchIcon}>
            <AntShopFilled size={17} color={BRANCH_COLOR} />
          </View>
          <View style={styles.storeInfo}>
            {storeName ? (
              <Text style={styles.storeTitle} numberOfLines={1}>
                {storeName}
              </Text>
            ) : null}
            <Text style={styles.countSummary}>
              {publishedCount} đang bán · {draftCount} nháp
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tạo suất ăn mới"
            onPress={() => navigation.navigate('EditOffer', {merchantId, storeId})}
            style={({pressed}) => [styles.createBtn, pressed && styles.pressed]}>
            <AntPlusCircleFilled size={15} color={colors.surface} />
            <Text style={styles.createBtnText}>Tạo món</Text>
          </Pressable>
        </View>

        {notice ? (
          <View style={[styles.noticeBox, notice.error ? styles.noticeError : styles.noticeSuccess]}>
            <Text accessibilityLiveRegion="polite" style={notice.error ? styles.errorText : styles.successText}>
              {notice.text}
            </Text>
          </View>
        ) : null}
      </View>

      {offersQuery.isPending ? (
        <LoadingState label="Đang tải suất ăn…" />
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
              message="Nhấn Tạo món để đăng phần ăn ưu đãi cho chi nhánh này."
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
    paddingVertical: 12,
    gap: spacing.sm,
  },
  topRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  branchIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: BRANCH_BG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeInfo: {flex: 1, gap: 2},
  storeTitle: {color: colors.brand, fontSize: 15, fontWeight: '800'},
  countSummary: {color: colors.muted, fontSize: 12},
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primary,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  createBtnText: {color: colors.surface, fontSize: 13, fontWeight: '700'},

  noticeBox: {padding: 10, borderRadius: 10, borderWidth: 1},
  noticeError: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  noticeSuccess: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  errorText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  successText: {color: colors.success, fontSize: 13, fontWeight: '600'},

  list: {padding: spacing.lg, gap: 12, paddingBottom: spacing.xxl},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  headerRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm},
  title: {flex: 1, color: colors.brand, fontSize: 15, fontWeight: '800', lineHeight: 20},
  statusInline: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2},
  statusDot: {width: 7, height: 7, borderRadius: 4},
  statusText: {fontSize: 12, fontWeight: '700'},

  priceRow: {flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8},
  price: {color: colors.primary, fontSize: 17, fontWeight: '800'},
  originalPrice: {color: colors.muted, fontSize: 13, textDecorationLine: 'line-through'},
  discountPill: {backgroundColor: colors.roseSurface, borderRadius: radii.pill, paddingHorizontal: 7, paddingVertical: 2},
  discountText: {color: colors.rose, fontSize: 11, fontWeight: '800'},
  stockText: {marginLeft: 'auto', color: colors.success, fontSize: 12, fontWeight: '700'},

  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 5},
  meta: {color: colors.muted, fontSize: 12},

  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  primaryBtn: {
    flex: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: colors.success,
  },
  primaryBtnText: {color: colors.surface, fontSize: 13, fontWeight: '700'},
  outlineBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 10,
    borderRadius: 9,
    backgroundColor: colors.tint,
  },
  outlineBtnText: {color: colors.primary, fontSize: 13, fontWeight: '700'},
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 10,
  },
  cancelBtnText: {color: colors.danger, fontSize: 13, fontWeight: '700'},
});
