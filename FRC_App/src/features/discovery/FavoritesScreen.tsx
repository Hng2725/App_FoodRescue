import {Alert, FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import X from '@frc-icons/x';
import type {RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useSession} from '../../shared/session/session-store';
import {colors} from '../../shared/theme/tokens';
import {EmptyState, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';
import {CatalogIcon} from './CatalogActions';
import type {Favorite} from './discovery-api';
import {OfferRow} from './OfferRow';
import {useFavorites} from './useFavorites';

export function FavoritesScreen({navigation}: NativeStackScreenProps<RootParamList, 'Favorites'>) {
  const user = useSession(state => state.user);
  const {canSave, result, mutation} = useFavorites();
  if (!user) return <Screen><EmptyState title="Đăng nhập để xem yêu thích"
    actionLabel="Đăng nhập" onAction={() => navigation.navigate('Login')} /></Screen>;
  if (!canSave) return <Screen><ErrorState title="Cần quyền người mua" /></Screen>;
  if (result.isPending) return <Screen><LoadingState /></Screen>;
  if (result.isError) return <Screen><ErrorState title="Chưa tải được yêu thích" message={errorMessage(result.error)}
    actionLabel="Thử lại" onAction={() => {result.refetch();}} /></Screen>;

  const remove = (item: Favorite) => {
    const target = item.offerId ? {offerId: item.offerId} : item.storeId ? {storeId: item.storeId} : undefined;
    if (!target) return;
    mutation.mutate({favoriteId: item.id, target}, {onError: error => {
      Alert.alert('Chưa bỏ yêu thích được', errorMessage(error));
    }});
  };

  return <Screen scroll={false} padding={false}>
    <FlatList data={result.data.items} keyExtractor={item => item.id}
      contentContainerStyle={styles.list} refreshing={result.isRefetching}
      onRefresh={() => {result.refetch();}}
      ListEmptyComponent={<EmptyState title="Chưa lưu món hoặc cửa hàng" actionLabel="Khám phá"
        onAction={() => navigation.popTo('Main', {screen: 'Explore'})} />}
      renderItem={({item}) => <View style={styles.row}>
        <View style={styles.target}>
          {item.offer ? <OfferRow offer={item.offer} onPress={() => navigation.navigate('OfferDetail', {offerId: item.offer!.id})} />
            : item.store ? <Pressable accessibilityRole="button" style={styles.store} onPress={() => navigation.navigate('StoreDetail', {storeId: item.store!.id})}>
              <Text style={styles.name}>{item.store.name}</Text>
              <Text style={typography.body}>{item.store.addressLine}</Text>
            </Pressable> : null}
        </View>
        <CatalogIcon label="Bỏ yêu thích" disabled={mutation.isPending} onPress={() => remove(item)}>
          <X size={19} color={colors.muted} />
        </CatalogIcon>
      </View>} />
  </Screen>;
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: 18, paddingTop: 10, paddingBottom: 28},
  row: {flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
  target: {flex: 1},
  store: {paddingVertical: 14, gap: 2},
  name: {color: colors.text, fontSize: 16, fontWeight: '700'},
});
