import {ScrollView, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Clock3 from '@frc-icons/clock-3';
import MapPin from '@frc-icons/map-pin';
import type {RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {useSession} from '../../shared/session/session-store';
import {Button, Card, ErrorState, LoadingState, Screen, StatusBadge, typography} from '../../shared/ui/components';
import {colors} from '../../shared/theme/tokens';
import {formatPrice, pickupHours, type PublicOffer} from './discovery-api';
import {OfferPhoto} from './OfferPhoto';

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
  const showAction = !user && offer.availableQuantity > 0;

  return (
    <Screen scroll={false} padding={false}>
      <ScrollView contentContainerStyle={[styles.content, !showAction && {paddingBottom: insets.bottom + 18}]}>
        <OfferPhoto offer={offer} style={styles.photo} />
        <Card style={styles.headline}>
          <StatusBadge label={offer.availableQuantity > 0 ? 'Còn ' + offer.availableQuantity + ' suất' : 'Đã hết suất'} />
          <Text accessibilityRole="header" style={typography.heading}>{offer.title}</Text>
          <View style={styles.prices}>
            <Text style={styles.price}>{formatPrice(offer.rescuePriceVnd)}</Text>
            {offer.originalPriceVnd > offer.rescuePriceVnd ? (
              <Text style={styles.oldPrice}>{formatPrice(offer.originalPriceVnd)}</Text>
            ) : null}
          </View>
          {offer.description ? <Text style={typography.body}>{offer.description}</Text> : null}
        </Card>
        <Card style={styles.pickup}>
          <View style={styles.pickupRow}>
            <View style={styles.icon}><MapPin size={18} color={colors.primary} /></View>
            <View style={styles.pickupCopy}>
              <Text style={styles.pickupTitle}>{offer.store.name}</Text>
              {offer.store.addressLine ? <Text style={typography.body}>{offer.store.addressLine}</Text> : null}
            </View>
          </View>
          <View style={styles.pickupRow}>
            <View style={styles.icon}><Clock3 size={18} color={colors.primary} /></View>
            <View style={styles.pickupCopy}>
              <Text style={styles.pickupTitle}>Giờ nhận</Text>
              <Text style={typography.body}>{pickupHours(offer)}</Text>
            </View>
          </View>
        </Card>
      </ScrollView>
      {showAction ? (
        <View style={[styles.actions, {paddingBottom: insets.bottom + 10}]}>
          <Button label="Đăng nhập để đặt suất" onPress={() => navigation.navigate('Login')} />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {padding: 18, paddingBottom: 24, gap: 12},
  photo: {height: 210, borderRadius: 17},
  headline: {gap: 8},
  prices: {flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 9},
  price: {color: colors.primary, fontSize: 25, fontWeight: '800'},
  oldPrice: {color: colors.muted, textDecorationLine: 'line-through', fontSize: 14},
  pickup: {gap: 12},
  pickupRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  icon: {height: 36, width: 36, borderRadius: 10, backgroundColor: colors.tint,
    alignItems: 'center', justifyContent: 'center'},
  pickupCopy: {flex: 1, gap: 2},
  pickupTitle: {color: colors.text, fontSize: 14, fontWeight: '700'},
  actions: {backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border,
    paddingHorizontal: 18, paddingVertical: 12},
});
