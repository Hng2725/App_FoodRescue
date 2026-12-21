import {FlatList, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {colors} from '../../shared/theme/tokens';
import {EmptyState, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';

interface StoreReview {
  id: string;
  rating: number;
  comment: string | null;
  author: {displayName: string};
}

export function StoreReviewsScreen({route}: NativeStackScreenProps<RootParamList, 'StoreReviews'>) {
  const {storeId} = route.params;
  const reviews = useApiResource<{items: StoreReview[]}>(['store-reviews', storeId], '/stores/' + encodeURIComponent(storeId) + '/reviews', {auth: false});
  if (reviews.isPending) return <Screen><LoadingState /></Screen>;
  if (reviews.isError) return <Screen><ErrorState title="Chưa tải được đánh giá" message={errorMessage(reviews.error)}
    actionLabel="Thử lại" onAction={() => {reviews.refetch();}} /></Screen>;
  return <Screen scroll={false} padding={false}>
    <FlatList data={reviews.data.items} keyExtractor={item => item.id} contentContainerStyle={styles.list}
      ListEmptyComponent={<EmptyState title="Cửa hàng chưa có đánh giá" />}
      refreshing={reviews.isRefetching} onRefresh={() => {reviews.refetch();}}
      renderItem={({item}) => <View style={styles.row}>
        <View style={styles.line}>
          <Text style={styles.name}>{item.author.displayName}</Text>
          <Text style={styles.rating}>{item.rating}/5</Text>
        </View>
        {item.comment ? <Text style={typography.body}>{item.comment}</Text> : null}
      </View>} />
  </Screen>;
}
const styles = StyleSheet.create({
  list: {paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24},
  row: {gap: 6, paddingVertical: 14, borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth},
  line: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10},
  name: {flex: 1, fontSize: 15, fontWeight: '700', color: colors.text},
  rating: {fontWeight: '700', color: colors.primary},
});
