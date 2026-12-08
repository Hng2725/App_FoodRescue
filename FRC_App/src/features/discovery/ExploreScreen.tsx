import {useEffect, useState} from 'react';
import {FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import {useInfiniteQuery} from '@tanstack/react-query';
import ChevronRight from '@frc-icons/chevron-right';
import Clock3 from '@frc-icons/clock-3';
import Leaf from '@frc-icons/leaf';
import MapPin from '@frc-icons/map-pin';
import Search from '@frc-icons/search';
import UserRound from '@frc-icons/user-round';
import X from '@frc-icons/x';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {MainTabsParamList, RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useDebouncedValue} from '../../shared/hooks/useDebouncedValue';
import {useSession} from '../../shared/session/session-store';
import {colors} from '../../shared/theme/tokens';
import {Button, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';
import {OfferPhoto} from './OfferPhoto';
import {formatPrice, getOffers, pickupHours, type PublicOffer} from './discovery-api';

const priceFilters = [
  {label: 'Tất cả', maxPrice: undefined},
  {label: 'Dưới 25.000 đ', maxPrice: 24_999},
  {label: 'Dưới 40.000 đ', maxPrice: 39_999},
] as const;

function ExploreHeader({query, setQuery, city, onAccount}: {
  query: string; setQuery(value: string): void; city?: string; onAccount(): void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, {paddingTop: insets.top + 10}]}>
      <View style={styles.topBar}>
        <View style={styles.brand}>
          <View style={styles.brandMark}><Leaf size={20} color={colors.surface} /></View>
          <View style={styles.brandCopy}>
            <Text accessibilityRole="header" style={styles.brandName}>FoodRescue</Text>
            <View style={styles.pickupLabel}>
              <MapPin size={12} color={colors.primary} />
              <Text style={styles.pickupText} numberOfLines={1}>{city ?? 'Nhận tại cửa hàng'}</Text>
            </View>
          </View>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Mở tài khoản" onPress={onAccount} style={styles.account}>
          <UserRound size={21} color={colors.primary} />
        </Pressable>
      </View>
      <View style={styles.search}>
        <Search size={20} color={colors.primary} />
        <TextInput accessibilityLabel="Tìm phần ăn" value={query} onChangeText={setQuery}
          placeholder="Tìm món ăn" placeholderTextColor={colors.muted} returnKeyType="search" style={styles.searchInput} />
        {query.length > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Xóa từ khóa" onPress={() => setQuery('')} style={styles.clear}>
            <X size={17} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function OfferRow({offer, onPress}: {offer: PublicOffer; onPress(): void}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={offer.title} onPress={onPress}
      style={({pressed}) => [styles.row, pressed && styles.pressedRow]}>
      <OfferPhoto offer={offer} style={styles.thumbnail} />
      <View style={styles.offerCopy}>
        <Text style={styles.offerName} numberOfLines={2}>{offer.title}</Text>
        <Text style={styles.storeName} numberOfLines={1}>{offer.store.name}</Text>
        <View style={styles.meta}>
          <Clock3 size={13} color={colors.muted} />
          <Text style={styles.caption}>{pickupHours(offer)}</Text>
        </View>
        <View style={styles.prices}>
          <Text style={styles.price}>{formatPrice(offer.rescuePriceVnd)}</Text>
          {offer.originalPriceVnd > offer.rescuePriceVnd ? (
            <Text style={styles.oldPrice}>{formatPrice(offer.originalPriceVnd)}</Text>
          ) : null}
        </View>
      </View>
      <ChevronRight size={17} color={colors.muted} style={styles.rowArrow} />
    </Pressable>
  );
}

export function ExploreScreen({route, navigation}: BottomTabScreenProps<MainTabsParamList, 'Explore'>) {
  const root = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const user = useSession(state => state.user);
  const [query, setQuery] = useState(route.params?.query ?? '');
  const [maxPrice, setMaxPrice] = useState<number>();
  const city = route.params?.city;
  useEffect(() => {setQuery(route.params?.query ?? '');}, [route.params?.query]);
  const debounced = useDebouncedValue(query.trim());

  const result = useInfiniteQuery({
    queryKey: ['public-offers', debounced, city, maxPrice],
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => getOffers({query: debounced, city, maxPrice, cursor: pageParam}, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });
  const offers = result.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <Screen scroll={false} padding={false}>
      <ExploreHeader query={query} setQuery={setQuery} city={city}
        onAccount={() => user ? navigation.navigate('Account') : root.navigate('Login')} />
      <FlatList
        data={offers}
        keyExtractor={offer => offer.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled" contentContainerStyle={styles.filters}>
              {priceFilters.map(filter => {
                const selected = maxPrice === filter.maxPrice;
                return (
                  <Pressable key={filter.label} accessibilityRole="button"
                    accessibilityState={{selected}} onPress={() => setMaxPrice(filter.maxPrice)}
                    style={[styles.filter, selected && styles.selectedFilter]}>
                    <Text style={[styles.filterText, selected && styles.selectedFilterText]}>{filter.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text accessibilityRole="header" style={typography.section}>Phần ăn hôm nay</Text>
          </View>
        }
        ListEmptyComponent={result.isPending ? <LoadingState label="Đang tìm phần ăn…" />
          : result.isError ? <ErrorState title="Chưa tải được phần ăn" message={errorMessage(result.error)}
            actionLabel="Thử lại" onAction={() => {result.refetch();}} />
            : <EmptyState title="Chưa có phần ăn phù hợp" message="Thử từ khóa hoặc mức giá khác." />}
        ListFooterComponent={result.hasNextPage ? (
          <View style={styles.footer}>
            <Button label="Xem thêm" variant="secondary" busy={result.isFetchingNextPage}
              onPress={() => {result.fetchNextPage();}} />
          </View>
        ) : undefined}
        ItemSeparatorComponent={RowSeparator}
        renderItem={({item}) => <OfferRow offer={item} onPress={() => root.navigate('OfferDetail', {offerId: item.id})} />}
      />
    </Screen>
  );
}

function RowSeparator() {return <View style={styles.separator} />;}

const styles = StyleSheet.create({
  header: {backgroundColor: colors.sky, paddingHorizontal: 18, paddingBottom: 16, gap: 14,
    borderBottomLeftRadius: 22, borderBottomRightRadius: 22},
  topBar: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10},
  brand: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10},
  brandMark: {width: 40, height: 40, borderRadius: 12, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center'},
  brandCopy: {flexShrink: 1, gap: 1},
  brandName: {color: colors.brand, fontSize: 23, fontWeight: '800', letterSpacing: -0.8},
  pickupLabel: {flexDirection: 'row', alignItems: 'center', gap: 3},
  pickupText: {flexShrink: 1, color: colors.muted, fontSize: 12},
  account: {height: 44, width: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderRadius: 22},
  search: {minHeight: 48, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingLeft: 13, borderRadius: 12},
  searchInput: {flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10, paddingRight: 10},
  clear: {width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center'},
  list: {paddingHorizontal: 18, paddingTop: 14, paddingBottom: 24},
  listHeader: {gap: 18, marginBottom: 12},
  filters: {gap: 7, alignItems: 'center'},
  filter: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 16,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface},
  selectedFilter: {borderColor: colors.primary, backgroundColor: colors.tint},
  filterText: {fontSize: 13, fontWeight: '600', color: colors.muted},
  selectedFilterText: {color: colors.primary, fontWeight: '800'},
  separator: {height: 10},
  footer: {marginTop: 12},
  row: {flexDirection: 'row', alignItems: 'center', gap: 10, padding: 9, borderRadius: 16,
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border},
  pressedRow: {backgroundColor: colors.tint},
  thumbnail: {width: 96, height: 96, borderRadius: 11},
  offerCopy: {flex: 1, gap: 3, paddingVertical: 1},
  offerName: {color: colors.text, fontSize: 16, fontWeight: '800', letterSpacing: -0.2},
  storeName: {color: colors.muted, fontSize: 12},
  meta: {flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2},
  caption: {color: colors.muted, fontSize: 12, flexShrink: 1},
  prices: {flexDirection: 'row', gap: 7, alignItems: 'baseline', flexWrap: 'wrap', marginTop: 2},
  price: {color: colors.primary, fontWeight: '800', fontSize: 16},
  oldPrice: {color: colors.muted, textDecorationLine: 'line-through', fontSize: 12},
  rowArrow: {marginRight: 1},
});
