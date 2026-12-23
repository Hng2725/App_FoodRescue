import {useMemo, useState} from 'react';
import {FlatList, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import type {CompositeScreenProps} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useInfiniteQuery} from '@tanstack/react-query';
import ChevronRight from '@frc-icons/chevron-right';
import Clock3 from '@frc-icons/clock-3';
import Store from '@frc-icons/store';
import type {MainTabsParamList, RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, EmptyState, ErrorState, LoadingState, Screen, StatusBadge} from '../../../shared/ui/components';
import {canUseBuyerCart} from '../../cart/api/cart-api';
import {formatPrice} from '../../discovery/discovery-api';
import {formatPickupWindow, ORDER_STATUS_LABELS, ORDER_STATUS_TONES, ordersApi, ordersKeys, type OrderStatus} from '../api/orders-api';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabsParamList, 'Orders'>,
  NativeStackScreenProps<RootParamList>
>;

type FilterKey = 'ALL' | 'ACTIVE' | 'READY' | 'DONE';

const ACTIVE_STATUSES = new Set<OrderStatus>(['PENDING', 'CONFIRMED', 'READY_FOR_PICKUP']);

const FILTER_CHIPS: readonly {key: FilterKey; label: string}[] = [
  {key: 'ALL', label: 'Tất cả'},
  {key: 'ACTIVE', label: 'Đang xử lý'},
  {key: 'READY', label: 'Sẵn sàng nhận'},
  {key: 'DONE', label: 'Hoàn tất / Hủy'},
];

const BAR_COLOR: Record<OrderStatus, string> = {
  PENDING: '#D99A2B',
  CONFIRMED: colors.primary,
  READY_FOR_PICKUP: colors.success,
  COMPLETED: colors.success,
  CANCELLED: colors.danger,
  EXPIRED: colors.muted,
};

export function OrderListScreen({navigation}: Props) {
  const user = useSession(state => state.user);
  const canBuy = canUseBuyerCart(user);
  const userId = user?.id;
  const [filter, setFilter] = useState<FilterKey>('ALL');

  const ordersQuery = useInfiniteQuery({
    queryKey: ordersKeys.list(userId),
    enabled: canBuy,
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => ordersApi.listMine(pageParam, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });

  const allItems = useMemo(
    () => ordersQuery.data?.pages.flatMap(page => page.items) ?? [],
    [ordersQuery.data],
  );

  const items = useMemo(() => {
    if (filter === 'ALL') return allItems;
    if (filter === 'ACTIVE') return allItems.filter(i => ACTIVE_STATUSES.has(i.status));
    if (filter === 'READY') return allItems.filter(i => i.status === 'READY_FOR_PICKUP');
    return allItems.filter(i => !ACTIVE_STATUSES.has(i.status));
  }, [allItems, filter]);

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đơn của bạn"
          message="Đăng nhập để theo dõi trạng thái đơn và mã nhận món."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (!canBuy) {
    return (
      <Screen>
        <ErrorState
          title="Chưa đủ quyền xem đơn mua"
          message="Tài khoản cần vai trò người mua (BUYER), đang hoạt động và đã xác minh email."
        />
      </Screen>
    );
  }

  if (ordersQuery.isPending && !ordersQuery.data) {
    return <Screen><LoadingState label="Đang tải danh sách đơn…" /></Screen>;
  }

  if (ordersQuery.isError && !ordersQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Không tải được đơn hàng"
          message={errorMessage(ordersQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {ordersQuery.refetch();}}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll={false} padding={false}>
      <View style={styles.chipBarWrap}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {FILTER_CHIPS.map(chip => {
            const active = chip.key === filter;
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{selected: active}}
                onPress={() => setFilter(chip.key)}
                style={[styles.chip, active && styles.chipActive]}>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{chip.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <FlatList
        data={items}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.list, items.length === 0 && styles.emptyList]}
        refreshing={ordersQuery.isRefetching && !ordersQuery.isFetchingNextPage}
        onRefresh={() => {ordersQuery.refetch();}}
        onEndReached={() => {
          if (ordersQuery.hasNextPage && !ordersQuery.isFetching) {
            ordersQuery.fetchNextPage({cancelRefetch: false});
          }
        }}
        ListEmptyComponent={
          <EmptyState
            title={filter === 'ALL' ? 'Chưa có đơn hàng nào' : 'Không có đơn trong mục này'}
            message="Các phần ăn bạn đặt sẽ xuất hiện tại đây."
            actionLabel="Khám phá phần ăn"
            onAction={() => navigation.navigate('Main', {screen: 'Explore'})}
          />
        }
        ListFooterComponent={
          ordersQuery.isFetchingNextPage ? (
            <LoadingState label="Đang tải thêm…" />
          ) : ordersQuery.isFetchNextPageError ? (
            <Button label="Thử tải thêm" variant="secondary" onPress={() => {ordersQuery.fetchNextPage();}} />
          ) : ordersQuery.hasNextPage ? (
            <Button label="Tải thêm" variant="secondary" onPress={() => {ordersQuery.fetchNextPage();}} />
          ) : undefined
        }
        renderItem={({item}) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Đơn ${item.orderNumber}`}
            onPress={() => navigation.navigate('OrderDetail', {orderId: item.id})}
            style={[styles.card, {borderLeftColor: BAR_COLOR[item.status]}]}>
            <View style={styles.topRow}>
              <Text style={styles.orderNumber}>{item.orderNumber}</Text>
              <StatusBadge label={ORDER_STATUS_LABELS[item.status]} tone={ORDER_STATUS_TONES[item.status]} />
            </View>
            <View style={styles.metaRow}>
              <Store size={15} color={colors.rose} />
              <Text style={styles.storeName} numberOfLines={1}>{item.store.name}</Text>
            </View>
            <View style={styles.metaRow}>
              <Clock3 size={15} color={colors.notification} />
              <Text style={styles.metaText}>{formatPickupWindow(item.pickupWindowStartAt, item.pickupWindowEndAt)}</Text>
            </View>
            <View style={styles.bottomRow}>
              <Text style={styles.total}>{formatPrice(item.totalVnd)}</Text>
              <View style={styles.detailLink}>
                <Text style={styles.detailLinkText}>Xem chi tiết</Text>
                <ChevronRight size={16} color={colors.primary} />
              </View>
            </View>
          </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  chipBarWrap: {
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  chipRow: {paddingHorizontal: spacing.lg, paddingVertical: 10, gap: 8},
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: {backgroundColor: colors.tint, borderColor: colors.tint},
  chipText: {fontSize: 13, fontWeight: '600', color: colors.muted},
  chipTextActive: {color: colors.primary, fontWeight: '700'},
  list: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl},
  emptyList: {flexGrow: 1, justifyContent: 'center'},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    padding: 14,
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
  },
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  orderNumber: {fontSize: 14, fontWeight: '800', color: colors.brand},
  storeName: {flex: 1, fontSize: 15, fontWeight: '700', color: colors.text},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  metaText: {flex: 1, fontSize: 13, color: colors.muted},
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: spacing.sm,
  },
  total: {fontSize: 17, fontWeight: '800', color: colors.primary},
  detailLink: {flexDirection: 'row', alignItems: 'center', gap: 2},
  detailLinkText: {fontSize: 13, fontWeight: '700', color: colors.primary},
});
