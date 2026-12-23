import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useInfiniteQuery} from '@tanstack/react-query';
import Flag from '@frc-icons/flag';
import MapPin from '@frc-icons/map-pin';
import Star from '@frc-icons/star';
import Store from '@frc-icons/store';
import type {RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {useSession} from '../../shared/session/session-store';
import {colors, radii} from '../../shared/theme/tokens';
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
  const offerItems = offers.data?.pages.flatMap(page => page.items) ?? [];
  const addressText = [store.addressLine, store.city].filter(Boolean).join(', ');

  return (
    <Screen scroll={false} padding={false}>
      <FlatList
        data={offerItems}
        keyExtractor={item => item.id}
        style={styles.whiteBg}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={Hairline}
        onEndReached={() => {
          if (offers.hasNextPage && !offers.isFetching) offers.fetchNextPage({cancelRefetch: false});
        }}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.topBand}>
              <View style={styles.avatar}>
                <Store size={24} color={colors.success} />
              </View>
              <View style={styles.title}>
                <Text accessibilityRole="header" style={styles.storeName}>{store.name}</Text>
                <View style={styles.address}>
                  <MapPin size={14} color={colors.rose} />
                  <Text style={styles.addressText}>{addressText}</Text>
                </View>
              </View>
              <FavoriteButton target={{storeId}} onLogin={() => navigation.navigate('Login')} />
            </View>

            {store.description ? <Text style={typography.body}>{store.description}</Text> : null}

            <View style={styles.actionRow}>
              <Pressable
                accessibilityRole="button"
                onPress={() => navigation.navigate('StoreReviews', {storeId})}
                style={[styles.actionChip, styles.reviewChip]}>
                <Star size={15} color={colors.notification} />
                <Text style={styles.reviewChipText}>Đánh giá</Text>
              </Pressable>
              {user ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => navigation.navigate('ReportForm', {storeId, targetLabel: store.name})}
                  style={[styles.actionChip, styles.reportChip]}>
                  <Flag size={15} color={colors.rose} />
                  <Text style={styles.reportChipText}>Báo cáo</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.hairline} />
            <Text accessibilityRole="header" style={styles.secHeading}>Phần ăn đang bán</Text>
          </View>
        }
        ListEmptyComponent={
          offers.isPending ? <LoadingState />
            : offers.isError ? <ErrorState title="Chưa tải được phần ăn" message={errorMessage(offers.error)}
              actionLabel="Thử lại" onAction={() => {offers.refetch();}} />
              : <EmptyState title="Cửa hàng chưa có phần ăn" />
        }
        ListFooterComponent={
          offers.isFetchingNextPage ? <LoadingState />
            : offers.isFetchNextPageError ? <Button label="Thử tải thêm" variant="secondary"
              onPress={() => {offers.fetchNextPage();}} /> : undefined
        }
        renderItem={({item}) => <OfferRow offer={item} onPress={() => navigation.push('OfferDetail', {offerId: item.id})} />}
      />
    </Screen>
  );
}

function Hairline() {
  return <View style={styles.hairline} />;
}

const styles = StyleSheet.create({
  whiteBg: {backgroundColor: colors.surface},
  content: {paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24},
  header: {gap: 12, paddingBottom: 6},
  topBand: {flexDirection: 'row', alignItems: 'center', gap: 12},
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.successSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {flex: 1, gap: 3},
  storeName: {fontSize: 21, fontWeight: '800', color: colors.brand},
  address: {flexDirection: 'row', alignItems: 'center', gap: 5},
  addressText: {flex: 1, fontSize: 13, color: colors.muted},
  actionRow: {flexDirection: 'row', gap: 8},
  actionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radii.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  reviewChip: {backgroundColor: colors.warningSurface},
  reviewChipText: {fontSize: 13, fontWeight: '700', color: colors.warning},
  reportChip: {backgroundColor: colors.roseSurface},
  reportChipText: {fontSize: 13, fontWeight: '700', color: colors.rose},
  hairline: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  secHeading: {fontSize: 18, fontWeight: '800', color: colors.brand},
});
