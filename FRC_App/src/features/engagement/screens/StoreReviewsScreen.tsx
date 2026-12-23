import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useInfiniteQuery} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Flag from '@frc-icons/flag';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../../shared/ui/components';
import {formatDateTime} from '../../orders/api/orders-api';
import {engagementApi, engagementKeys} from '../api/engagement-api';

type Props = NativeStackScreenProps<RootParamList, 'StoreReviews'>;

export function StoreReviewsScreen({route, navigation}: Props) {
  const {storeId} = route.params;
  const user = useSession(state => state.user);
  const insets = useSafeAreaInsets();

  const reviews = useInfiniteQuery({
    queryKey: engagementKeys.storeReviews(storeId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => engagementApi.listStoreReviews(storeId, pageParam, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });

  if (reviews.isPending && !reviews.data) {
    return <Screen><LoadingState label="Đang tải đánh giá…" /></Screen>;
  }

  if (reviews.isError && !reviews.data) {
    return (
      <Screen>
        <ErrorState
          title="Chưa tải được đánh giá"
          message={errorMessage(reviews.error)}
          actionLabel="Thử lại"
          onAction={() => {reviews.refetch();}}
        />
      </Screen>
    );
  }

  const items = reviews.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <Screen scroll={false} padding={false}>
      <FlatList
        data={items}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.list, {paddingBottom: insets.bottom + 24}, items.length === 0 && styles.emptyList]}
        refreshing={reviews.isRefetching && !reviews.isFetchingNextPage}
        onRefresh={() => {reviews.refetch();}}
        onEndReached={() => {
          if (reviews.hasNextPage && !reviews.isFetching) {
            reviews.fetchNextPage({cancelRefetch: false});
          }
        }}
        ListEmptyComponent={<EmptyState title="Cửa hàng chưa có đánh giá" />}
        ListFooterComponent={
          reviews.isFetchingNextPage ? (
            <LoadingState label="Đang tải thêm…" />
          ) : reviews.isFetchNextPageError ? (
            <Button label="Thử tải thêm" variant="secondary" onPress={() => {reviews.fetchNextPage();}} />
          ) : reviews.hasNextPage ? (
            <Button label="Tải thêm" variant="secondary" onPress={() => {reviews.fetchNextPage();}} />
          ) : undefined
        }
        renderItem={({item}) => (
          <View style={styles.row}>
            <View style={styles.line}>
              <Text style={styles.name}>{item.author.displayName}</Text>
              <Text style={styles.rating}>{item.rating}/5</Text>
            </View>
            <Text style={styles.date}>{formatDateTime(item.createdAt)}</Text>
            {item.comment ? <Text style={typography.body}>{item.comment}</Text> : null}
            {user ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Báo cáo đánh giá của ${item.author.displayName}`}
                hitSlop={10}
                onPress={() => navigation.navigate('ReportForm', {
                  reviewId: item.id,
                  targetLabel: `Đánh giá của ${item.author.displayName}`,
                })}
                style={styles.reportButton}>
                <Flag size={14} color={colors.muted} />
                <Text style={styles.reportText}>Báo cáo</Text>
              </Pressable>
            ) : null}
          </View>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24},
  emptyList: {flexGrow: 1, justifyContent: 'center'},
  row: {gap: 6, paddingVertical: 14, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth},
  line: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  name: {flex: 1, fontSize: 15, fontWeight: '700', color: colors.text},
  rating: {fontWeight: '700', color: colors.primary},
  date: {fontSize: 12, color: colors.muted},
  reportButton: {flexDirection: 'row', alignItems: 'center', gap: spacing.xs, alignSelf: 'flex-start', paddingTop: 4},
  reportText: {fontSize: 12, fontWeight: '600', color: colors.muted},
});
