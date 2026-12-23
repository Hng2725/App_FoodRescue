import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useInfiniteQuery} from '@tanstack/react-query';
import ChevronRight from '@frc-icons/chevron-right';
import Clock3 from '@frc-icons/clock-3';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, StatusBadge} from '../../../shared/ui/components';
import {formatPrice} from '../../discovery/discovery-api';
import {formatPickupWindow, ORDER_STATUS_LABELS, ORDER_STATUS_TONES, ordersApi, ordersKeys} from '../api/orders-api';

type Props = NativeStackScreenProps<RootParamList, 'StoreOrders'>;

export function StoreOrdersScreen({route, navigation}: Props) {
  const {storeId} = route.params;
  const user = useSession(state => state.user);
  const canOperate = Boolean(user && (user.roles.includes('MERCHANT') || user.roles.includes('ADMIN')));

  const ordersQuery = useInfiniteQuery({
    queryKey: ordersKeys.storeList(user?.id, storeId),
    enabled: canOperate,
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => ordersApi.listStore(storeId, pageParam, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đơn của chi nhánh"
          message="Đăng nhập tài khoản cửa hàng để xử lý đơn."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (!canOperate) {
    return (
      <Screen>
        <ErrorState
          title="Không có quyền xử lý đơn chi nhánh"
          message="Cần vai trò MERCHANT có quyền truy cập chi nhánh này."
        />
      </Screen>
    );
  }

  if (ordersQuery.isPending && !ordersQuery.data) {
    return <Screen><LoadingState label="Đang tải đơn chi nhánh…" /></Screen>;
  }

  if (ordersQuery.isError && !ordersQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Không tải được đơn chi nhánh"
          message={errorMessage(ordersQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {ordersQuery.refetch();}}
        />
      </Screen>
    );
  }

  const items = ordersQuery.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <Screen scroll={false} padding={false}>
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
          <EmptyState title="Chi nhánh chưa có đơn nào" message="Đơn mới của khách sẽ hiển thị tại đây theo giờ nhận." />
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
            accessibilityLabel={`Xử lý đơn ${item.orderNumber}`}
            onPress={() => navigation.navigate('StoreOrderDetail', {storeId, orderId: item.id})}>
            <Card style={styles.card}>
              <View style={styles.topRow}>
                <Text style={styles.orderNumber}>{item.orderNumber}</Text>
                <StatusBadge label={ORDER_STATUS_LABELS[item.status]} tone={ORDER_STATUS_TONES[item.status]} />
              </View>
              <View style={styles.metaRow}>
                <Clock3 size={15} color={colors.primary} />
                <Text style={styles.metaText}>{formatPickupWindow(item.pickupWindowStartAt, item.pickupWindowEndAt)}</Text>
              </View>
              <Text style={styles.metaText}>
                {item.items.reduce((sum, line) => sum + line.quantity, 0)} suất · Mã đuôi ••••{item.pickupCodeLast4}
              </Text>
              <View style={styles.bottomRow}>
                <Text style={styles.total}>{formatPrice(item.totalVnd)}</Text>
                <View style={styles.detailLink}>
                  <Text style={styles.detailLinkText}>Xử lý</Text>
                  <ChevronRight size={16} color={colors.primary} />
                </View>
              </View>
            </Card>
          </Pressable>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl},
  emptyList: {flexGrow: 1, justifyContent: 'center'},
  card: {gap: spacing.sm},
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  orderNumber: {fontSize: 15, fontWeight: '800', color: colors.text},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.xs},
  metaText: {fontSize: 13, color: colors.muted},
  bottomRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.sm},
  total: {fontSize: 17, fontWeight: '800', color: colors.primary},
  detailLink: {flexDirection: 'row', alignItems: 'center', gap: 2},
  detailLinkText: {fontSize: 13, fontWeight: '700', color: colors.primary},
});
