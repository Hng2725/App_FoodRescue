import {Alert, Pressable, Share, StyleSheet} from 'react-native';
import Heart from '@frc-icons/heart';
import Share2 from '@frc-icons/share-2';
import type {ReactNode} from 'react';
import {catalogShareLink} from '../../app/navigation/linking';
import {errorMessage} from '../../shared/api/envelope';
import {env} from '../../shared/config/env';
import {useSession} from '../../shared/session/session-store';
import {colors} from '../../shared/theme/tokens';
import type {CatalogFilters, FavoriteTarget} from './discovery-api';
import {useFavorites} from './useFavorites';

export function CatalogIcon({label, onPress, children, selected, disabled}: {
  label: string; onPress(): void; children: ReactNode; selected?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
    accessibilityState={{selected, disabled}} hitSlop={3}
    onPress={onPress} style={({pressed}) => [styles.icon, pressed && styles.pressed]}>
    {children}
  </Pressable>;
}

export function ShareCatalogButton({filters = {}, offerId}: {filters?: CatalogFilters; offerId?: string}) {
  const label = offerId ? 'Chia sẻ món' : 'Chia sẻ kết quả';
  return <CatalogIcon label={label} onPress={() => {
    Share.share({message: catalogShareLink(env.appLinkOrigin, filters, offerId)}).catch(() => {
      Alert.alert('Chưa chia sẻ được', 'Vui lòng thử lại.');
    });
  }}><Share2 color={colors.primary} size={21} /></CatalogIcon>;
}

export function FavoriteButton({target, onLogin}: {target: FavoriteTarget; onLogin(): void}) {
  const user = useSession(state => state.user);
  const {canSave, result, mutation} = useFavorites();
  const favorite = result.data?.items.find(item =>
    target.offerId ? item.offerId === target.offerId : item.storeId === target.storeId);
  return <CatalogIcon label={favorite ? 'Bỏ yêu thích' : 'Thêm vào yêu thích'} selected={Boolean(favorite)}
    disabled={mutation.isPending || (canSave && result.isPending)} onPress={() => {
      if (!user) {onLogin(); return;}
      if (!canSave) {Alert.alert('Cần quyền người mua'); return;}
      if (result.isError) {result.refetch(); return;}
      mutation.mutate({target, favoriteId: favorite?.id}, {onError: error => {
        Alert.alert('Chưa cập nhật được yêu thích', errorMessage(error));
      }});
    }}>
    <Heart size={22} color={colors.primary} fill={favorite ? colors.primary : 'transparent'} />
  </CatalogIcon>;
}

const styles = StyleSheet.create({
  icon: {width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 10},
  pressed: {backgroundColor: colors.tint},
});
