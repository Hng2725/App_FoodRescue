import {useEffect, useState} from 'react';
import {FlatList, Pressable, ScrollView, StyleSheet, Text, TextInput, View} from 'react-native';
import {useIsFocused, useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import {useInfiniteQuery} from '@tanstack/react-query';
import Bell from '@frc-icons/bell';
import Heart from '@frc-icons/heart';
import Search from '@frc-icons/search';
import SlidersHorizontal from '@frc-icons/sliders-horizontal';
import UserRound from '@frc-icons/user-round';
import X from '@frc-icons/x';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {MainTabsParamList, RootParamList} from '../../app/navigation/route-types';
import {useNotificationUnreadCount} from '../notifications/hooks/useNotificationUnreadCount';
import {errorMessage} from '../../shared/api/envelope';
import {useDebouncedValue} from '../../shared/hooks/useDebouncedValue';
import {useSession} from '../../shared/session/session-store';
import {colors} from '../../shared/theme/tokens';
import {Button, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';
import {CatalogIcon, ShareCatalogButton} from './CatalogActions';
import {CatalogFiltersPanel} from './CatalogFiltersPanel';
import {FoodBanner} from './FoodBanner';
import {OfferRow} from './OfferRow';
import {getOffers, type CatalogFilters, type DeviceLocation} from './discovery-api';

const priceFilters = [
  {label: 'Tất cả', maxPriceVnd: undefined},
  {label: 'Dưới 25.000 đ', maxPriceVnd: 24_999},
  {label: 'Dưới 40.000 đ', maxPriceVnd: 39_999},
];

export function ExploreScreen({route, navigation}: BottomTabScreenProps<MainTabsParamList, 'Explore'>) {
  const root = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const focused = useIsFocused();
  const user = useSession(state => state.user);
  const unread = useNotificationUnreadCount();
  const insets = useSafeAreaInsets();
  const [filters, setFilters] = useState<CatalogFilters>(route.params ?? {});
  const [location, setLocation] = useState<DeviceLocation>();
  const [showFilters, setShowFilters] = useState(false);
  const search = useDebouncedValue(filters.query?.trim() ?? '');

  useEffect(() => {
    if (route.params) {
      setFilters(route.params);
      setLocation(undefined);
    }
  }, [route.params]);

  const searchFilters = {...filters, query: search};
  const result = useInfiniteQuery({
    queryKey: ['public-offers', searchFilters, location],
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => getOffers({...searchFilters, location, cursor: pageParam}, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });
  const offers = result.data?.pages.flatMap(page => page.items) ?? [];
  const loadMore = () => {
    if (result.hasNextPage && !result.isFetching) result.fetchNextPage({cancelRefetch: false});
  };
  const hasFilters = Boolean(filters.city || filters.minPriceVnd !== undefined || filters.excludeAllergenIds?.length || location);

  return (
    <Screen scroll={false} padding={false}>
      <View style={[styles.header, {paddingTop: insets.top + 8}]}>
        <View style={styles.topBar}>
          <Text accessibilityRole="header" style={styles.brand}>FoodRescue</Text>
          <CatalogIcon label="Yêu thích" onPress={() => root.navigate(user ? 'Favorites' : 'Login')}>
            <Heart size={21} color={colors.rose} />
          </CatalogIcon>
          <CatalogIcon label={unread.data ? 'Thông báo, ' + unread.data + ' chưa đọc' : 'Thông báo'}
            onPress={() => root.navigate(user ? 'Notifications' : 'Login')}>
            <Bell size={21} color={colors.notification} />
            {unread.data ? <View style={styles.unreadDot} /> : null}
          </CatalogIcon>
          <CatalogIcon label="Mở tài khoản" onPress={() => user ? navigation.navigate('Account') : root.navigate('Login')}>
            <UserRound size={21} color={colors.primary} />
          </CatalogIcon>
        </View>
        <View style={styles.searchRow}>
          <View style={styles.search}>
            <Search size={19} color={colors.muted} />
            <TextInput accessibilityLabel="Tìm phần ăn" value={filters.query ?? ''}
              onChangeText={query => setFilters(current => ({...current, query}))}
              placeholder="Tìm món hoặc phần ăn" placeholderTextColor={colors.muted}
              maxLength={160} returnKeyType="search" style={styles.searchInput} />
            {filters.query ? <CatalogIcon label="Xóa từ khóa" onPress={() => setFilters(current => ({...current, query: ''}))}>
              <X size={17} color={colors.muted} />
            </CatalogIcon> : null}
          </View>
          <View style={[styles.filterButton, hasFilters && styles.selectedFilter]}>
            <CatalogIcon label="Bộ lọc" selected={hasFilters} onPress={() => setShowFilters(true)}>
              <SlidersHorizontal size={20} color={colors.primary} />
            </CatalogIcon>
          </View>
        </View>
      </View>
      <FlatList
        data={offers}
        keyExtractor={offer => offer.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={styles.list}
        onEndReached={loadMore}
        onEndReachedThreshold={0.3}
        refreshing={result.isRefetching && !result.isFetchingNextPage}
        onRefresh={() => {result.refetch();}}
        ListHeaderComponent={
          <View style={styles.listHeader}>
            <FoodBanner active={focused && !showFilters} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              {priceFilters.map(filter => {
                const selected = filters.maxPriceVnd === filter.maxPriceVnd && filters.minPriceVnd === undefined;
                return <Pressable key={filter.label} accessibilityRole="button" accessibilityState={{selected}}
                  onPress={() => setFilters(current => ({...current, minPriceVnd: undefined, maxPriceVnd: filter.maxPriceVnd}))}
                  style={[styles.filter, selected && styles.selectedFilter]}>
                  <Text style={[styles.filterText, selected && styles.selectedFilterText]}>{filter.label}</Text>
                </Pressable>;
              })}
            </ScrollView>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionCopy}>
                <Text accessibilityRole="header" style={typography.section}>{search ? 'Kết quả tìm kiếm' : 'Phần ăn hôm nay'}</Text>
                {location || filters.city ? <Text style={styles.location}>{location ? 'Trong bán kính 5 km' : filters.city}</Text> : null}
              </View>
              <Pressable accessibilityRole="button" onPress={() => root.navigate('Stores')} style={styles.storeLink}>
                <Text style={styles.selectedFilterText}>Cửa hàng</Text>
              </Pressable>
              <ShareCatalogButton filters={searchFilters} />
            </View>
          </View>
        }
        ListEmptyComponent={result.isPending ? <LoadingState label="Đang tìm phần ăn…" />
          : result.isError ? <ErrorState title="Chưa tải được phần ăn" message={errorMessage(result.error)}
            actionLabel="Thử lại" onAction={() => {result.refetch();}} />
            : <EmptyState title="Chưa có phần ăn phù hợp" message="Thử từ khóa hoặc bộ lọc khác." />}
        ListFooterComponent={result.isFetchingNextPage ? <LoadingState />
          : result.isFetchNextPageError ? <Button label="Thử tải thêm" variant="secondary"
            onPress={() => {result.fetchNextPage({cancelRefetch: false});}} /> : undefined}
        ItemSeparatorComponent={RowSeparator}
        renderItem={({item}) => <OfferRow offer={item} onPress={() => root.navigate('OfferDetail', {offerId: item.id})} />}
      />
      {showFilters ? <CatalogFiltersPanel current={filters} location={location}
        onClose={() => setShowFilters(false)}
        onApply={(next, coords) => {setFilters(next); setLocation(coords); setShowFilters(false);}} /> : null}
    </Screen>
  );
}

function RowSeparator() {
  return <View style={styles.separator} />;
}

const styles = StyleSheet.create({
  header: {backgroundColor: colors.surface, paddingHorizontal: 18, paddingBottom: 14, gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
  topBar: {flexDirection: 'row', alignItems: 'center'},
  brand: {flex: 1, color: colors.brand, fontSize: 25, fontWeight: '800', letterSpacing: -0.9},
  searchRow: {flexDirection: 'row', gap: 8, alignItems: 'center'},
  search: {flex: 1, minHeight: 48, backgroundColor: colors.background, flexDirection: 'row', alignItems: 'center',
    gap: 8, paddingLeft: 12, borderRadius: 9},
  searchInput: {flex: 1, fontSize: 15, color: colors.text, paddingVertical: 10},
  filterButton: {borderRadius: 9, borderWidth: 1, borderColor: colors.border},
  list: {paddingHorizontal: 18, paddingBottom: 24},
  listHeader: {gap: 10, paddingTop: 12},
  filters: {gap: 8},
  filter: {minHeight: 40, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 9,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface},
  selectedFilter: {borderColor: colors.tint, backgroundColor: colors.tint},
  filterText: {fontSize: 13, fontWeight: '500', color: colors.muted},
  selectedFilterText: {color: colors.primary, fontWeight: '700'},
  sectionHeader: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  sectionCopy: {flex: 1, gap: 3},
  storeLink: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 7},
  location: {fontSize: 13, color: colors.muted},
  separator: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  unreadDot: {position: 'absolute', top: 9, right: 10, width: 8, height: 8, borderRadius: 4,
    backgroundColor: colors.notification, borderWidth: 1, borderColor: colors.surface},
});
