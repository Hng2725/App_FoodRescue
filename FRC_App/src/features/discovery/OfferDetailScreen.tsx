import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Clock3 from '@frc-icons/clock-3';
import Flag from '@frc-icons/flag';
import MapPin from '@frc-icons/map-pin';
import ChevronRight from '@frc-icons/chevron-right';
import type {RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {useSession} from '../../shared/session/session-store';
import {Button, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';
import {colors} from '../../shared/theme/tokens';
import {formatPrice, pickupHours, type PublicOffer} from './discovery-api';
import {OfferPhoto} from './OfferPhoto';
import {FavoriteButton, ShareCatalogButton} from './CatalogActions';

export function OfferDetailScreen({route, navigation}: NativeStackScreenProps<RootParamList, 'OfferDetail'>) {
  const user = useSession(state => state.user);
  const insets = useSafeAreaInsets();
  const {offerId} = route.params;
  const result = useApiResource<PublicOffer | null>(['public-offer', offerId], '/offers/' + encodeURIComponent(offerId), {auth: false});

  if (result.isPending) return <Screen><LoadingState /></Screen>;
  if (result.isError) {
    return <Screen><ErrorState title="Không mở được phần ăn" message={errorMessage(result.error)}
      actionLabel="Thử lại" onAction={() => {result.refetch();}} /></Screen>;
  }
  const offer = result.data;
  if (!offer) {
    return <Screen><ErrorState title="Phần ăn không còn hiển thị"
      actionLabel="Quay lại" onAction={() => navigation.goBack()} /></Screen>;
  }
  const canBuy = user?.status === 'ACTIVE' && Boolean(user.emailVerifiedAt) && user.roles.includes('BUYER');
  const hasStock = offer.availableQuantity > 0;
  const showAction = hasStock && (!user || canBuy);

  return (
    <Screen scroll={false} padding={false}>
      <ScrollView contentContainerStyle={[styles.content, !showAction && {paddingBottom: insets.bottom + 18}]}>
        <OfferPhoto offer={offer} style={styles.photo} />
        <View style={styles.headline}>
          <View style={styles.toolbar}>
            <Text style={[styles.stock, !hasStock && styles.soldOut]}>
              {hasStock ? 'Còn ' + offer.availableQuantity + ' suất' : 'Đã hết suất'}
            </Text>
            <FavoriteButton target={{offerId}} onLogin={() => navigation.navigate('Login')} />
            <ShareCatalogButton offerId={offerId} />
          </View>
          <Text accessibilityRole="header" style={typography.heading}>{offer.title}</Text>
          <View style={styles.prices}>
            <Text style={styles.price}>{formatPrice(offer.rescuePriceVnd)}</Text>
            {offer.originalPriceVnd > offer.rescuePriceVnd ? (
              <Text style={styles.oldPrice}>{formatPrice(offer.originalPriceVnd)}</Text>
            ) : null}
          </View>
          {offer.description ? <Text style={typography.body}>{offer.description}</Text> : null}
          {offer.allergens?.length ? <Text style={typography.body}>
            Dị nguyên: {offer.allergens.map(item => item.allergen.name).join(', ')}
          </Text> : null}
        </View>
        <View style={styles.pickup}>
          <Pressable accessibilityRole="button" onPress={() => navigation.navigate('StoreDetail', {storeId: offer.store.id})}
            style={styles.pickupRow}>
            <MapPin size={19} color={colors.primary} />
            <View style={styles.pickupCopy}>
              <Text style={styles.pickupTitle}>{offer.store.name}</Text>
              {offer.store.addressLine ? <Text style={typography.body}>{offer.store.addressLine}</Text> : null}
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>
          <View style={styles.pickupRow}>
            <Clock3 size={19} color={colors.primary} />
            <View style={styles.pickupCopy}>
              <Text style={styles.pickupTitle}>Giờ nhận</Text>
              <Text style={typography.body}>{pickupHours(offer)}</Text>
            </View>
          </View>
        </View>
        {user ? (
          <Button
            label="Báo cáo phần ăn"
            variant="plain"
            icon={<Flag size={16} color={colors.primary} />}
            onPress={() => navigation.navigate('ReportForm', {offerId, targetLabel: offer.title})}
          />
        ) : null}
      </ScrollView>
      {showAction ? (
        <View style={[styles.actions, {paddingBottom: insets.bottom + 10}]}>
          <Button label={canBuy ? 'Thêm vào giỏ' : 'Đăng nhập để đặt suất'}
            onPress={() => canBuy ? navigation.navigate('Main', {screen: 'Cart', params: {offerId}}) : navigation.navigate('Login')} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {padding: 18, paddingBottom: 24, gap: 12},
  photo: {height: 222, borderRadius: 10},
  headline: {gap: 8},
  toolbar: {flexDirection: 'row', alignItems: 'center'},
  stock: {flex: 1, color: colors.success, fontSize: 14, fontWeight: '600'},
  soldOut: {color: colors.muted},
  prices: {flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 9},
  price: {color: colors.primary, fontSize: 25, fontWeight: '800'},
  oldPrice: {color: colors.muted, textDecorationLine: 'line-through', fontSize: 14},
  pickup: {marginTop: 6, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  pickupRow: {flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12},
  pickupCopy: {flex: 1, gap: 2},
  pickupTitle: {color: colors.text, fontSize: 14, fontWeight: '700'},
  actions: {backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
    paddingHorizontal: 18, paddingVertical: 12},
});
