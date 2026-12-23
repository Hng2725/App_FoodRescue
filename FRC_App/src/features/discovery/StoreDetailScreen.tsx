import {FlatList, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useInfiniteQuery} from '@tanstack/react-query';
import Flag from '@frc-icons/flag';
import MapPin from '@frc-icons/map-pin';
import type {RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {useSession} from '../../shared/session/session-store';
import {colors} from '../../shared/theme/tokens';
import {Button, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';
import {FavoriteButton} from './CatalogActions';
import {getOffers, type PublicStore} from './discovery-api';
import {OfferRow} from './OfferRow';

export function StoreDetailScreen({route, navigation}: NativeStackScreenProps<RootParamList, 'StoreDetail'>) {
  const user = useSession(state => state.user);
  const {storeId} = route.params;
  const result = useApiResource<PublicStore | null>(['public-store', storeId], '/stores/' + encodeURIComponent(storeId), {auth: false});
  const offers = useInfiniteQuery({
    queryKey: ['public-store-offers', storeId], enabled: Boolean(result.data),
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => getOffers({storeId, cursor: pageParam}, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });
  if (result.isPending) return <Screen><LoadingState /></Screen>;
  if (result.isError) return <Screen><ErrorState title="Chưa mở được cửa hàng" message={errorMessage(result.error)}
    actionLabel="Thử lại" onAction={() => {result.refetch();}} /></Screen>;
  if (!result.data) return <Screen><EmptyState title="Cửa hàng không còn hiển thị" /></Screen>;
  const store = result.data;

  return <Screen scroll={false} padding={false}>
    <FlatList data={offers.data?.pages.flatMap(page => page.items) ?? []} keyExtractor={item => item.id}
      contentContainerStyle={styles.content}
      onEndReached={() => {
        if (offers.hasNextPage && !offers.isFetching) offers.fetchNextPage({cancelRefetch: false});
      }}
      ListHeaderComponent={<View style={styles.header}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={[typography.heading, styles.title]}>{store.name}</Text>
          <FavoriteButton target={{storeId}} onLogin={() => navigation.navigate('Login')} />
        </View>
        <View style={styles.address}><MapPin size={17} color={colors.primary} />
          <Text style={[typography.body, styles.title]}>{[store.addressLine, store.city].filter(Boolean).join(', ')}</Text>
        </View>
        {store.description ? <Text style={typography.body}>{store.description}</Text> : null}
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={[typography.section, styles.title]}>Phần ăn đang bán</Text>
          <Button label="Đánh giá" variant="plain" onPress={() => navigation.navigate('StoreReviews', {storeId})} />
          {user ? (
            <Button
              label="Báo cáo"
              variant="plain"
              icon={<Flag size={15} color={colors.primary} />}
              onPress={() => navigation.navigate('ReportForm', {storeId, targetLabel: store.name})}
            />
          ) : null}
        </View>
      </View>}
      ListEmptyComponent={offers.isPending ? <LoadingState />
        : offers.isError ? <ErrorState title="Chưa tải được phần ăn" message={errorMessage(offers.error)}
          actionLabel="Thử lại" onAction={() => {offers.refetch();}} />
          : <EmptyState title="Cửa hàng chưa có phần ăn" />}
      ListFooterComponent={offers.isFetchingNextPage ? <LoadingState />
        : offers.isFetchNextPageError ? <Button label="Thử tải thêm" variant="secondary"
          onPress={() => {offers.fetchNextPage();}} /> : undefined}
      renderItem={({item}) => <OfferRow offer={item} onPress={() => navigation.push('OfferDetail', {offerId: item.id})} />} />
  </Screen>;
}

const styles = StyleSheet.create({
  content: {paddingHorizontal: 18, paddingTop: 12, paddingBottom: 24},
  header: {gap: 12, paddingBottom: 10},
  titleRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 8},
  title: {flex: 1},
  address: {flexDirection: 'row', alignItems: 'center', gap: 8},
});
