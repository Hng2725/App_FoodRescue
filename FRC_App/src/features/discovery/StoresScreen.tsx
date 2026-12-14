import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useInfiniteQuery} from '@tanstack/react-query';
import ChevronRight from '@frc-icons/chevron-right';
import Store from '@frc-icons/store';
import type {RootParamList} from '../../app/navigation/route-types';
import {request} from '../../shared/api/client';
import {errorMessage} from '../../shared/api/envelope';
import {colors} from '../../shared/theme/tokens';
import {Button, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';
import type {StorePage} from './discovery-api';

export function StoresScreen({navigation}: NativeStackScreenProps<RootParamList, 'Stores'>) {
  const result = useInfiniteQuery({
    queryKey: ['public-stores'],
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => request<StorePage>(
      '/stores' + (pageParam ? '?cursor=' + encodeURIComponent(pageParam) : ''), {signal, auth: false}),
    getNextPageParam: page => page.nextCursor ?? undefined,
  });
  return <Screen scroll={false} padding={false}>
    <FlatList data={result.data?.pages.flatMap(page => page.items) ?? []} keyExtractor={item => item.id}
      contentContainerStyle={styles.list} onEndReached={() => {
        if (result.hasNextPage && !result.isFetching) result.fetchNextPage({cancelRefetch: false});
      }}
      ListEmptyComponent={result.isPending ? <LoadingState />
        : result.isError ? <ErrorState title="Chưa tải được cửa hàng" message={errorMessage(result.error)}
          actionLabel="Thử lại" onAction={() => {result.refetch();}} />
          : <EmptyState title="Chưa có cửa hàng" />}
      ListFooterComponent={result.isFetchingNextPage ? <LoadingState />
        : result.isFetchNextPageError ? <Button label="Thử tải thêm" variant="secondary"
          onPress={() => {result.fetchNextPage();}} /> : undefined}
      renderItem={({item}) => <Pressable accessibilityRole="button"
        onPress={() => navigation.navigate('StoreDetail', {storeId: item.id})} style={styles.row}>
        <Store size={23} color={colors.primary} />
        <View style={styles.copy}>
          <Text style={styles.name}>{item.name}</Text>
          <Text style={typography.body}>{item.addressLine}</Text>
        </View>
        <ChevronRight size={17} color={colors.muted} />
      </Pressable>} />
  </Screen>;
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: 18, paddingTop: 10, paddingBottom: 24},
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
  copy: {flex: 1, gap: 3},
  name: {color: colors.text, fontSize: 16, fontWeight: '700'},
});
