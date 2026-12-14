import {Pressable, StyleSheet, Text, View} from 'react-native';
import {colors} from '../../shared/theme/tokens';
import {OfferPhoto} from './OfferPhoto';
import {formatPrice, pickupHours, type PublicOffer} from './discovery-api';

export function OfferRow({offer, onPress}: {offer: PublicOffer; onPress(): void}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={offer.title}
      accessibilityHint={formatPrice(offer.rescuePriceVnd) + ', nhận lúc ' + pickupHours(offer)} onPress={onPress}
      style={({pressed}) => [styles.row, pressed && styles.pressed]}>
      <OfferPhoto offer={offer} style={styles.thumbnail} />
      <View style={styles.copy}>
        <Text style={styles.name} numberOfLines={2}>{offer.title}</Text>
        <Text style={styles.caption} numberOfLines={1}>{offer.store.name}</Text>
        <Text style={styles.caption}>{pickupHours(offer)}
          {offer.distanceKm == null ? '' : '  ·  ' + offer.distanceKm.toFixed(1) + ' km'}
        </Text>
        <View style={styles.prices}>
          <Text style={styles.price}>{formatPrice(offer.rescuePriceVnd)}</Text>
          {offer.originalPriceVnd > offer.rescuePriceVnd ? <Text style={styles.oldPrice}>{formatPrice(offer.originalPriceVnd)}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {flexDirection: 'row', alignItems: 'center', gap: 13, paddingVertical: 13},
  pressed: {backgroundColor: colors.tint},
  thumbnail: {width: 94, height: 86, borderRadius: 9},
  copy: {flex: 1, gap: 4},
  name: {color: colors.text, fontSize: 16, fontWeight: '700'},
  caption: {color: colors.muted, fontSize: 13},
  prices: {flexDirection: 'row', gap: 8, alignItems: 'baseline', flexWrap: 'wrap'},
  price: {color: colors.primary, fontWeight: '700', fontSize: 16},
  oldPrice: {color: colors.muted, textDecorationLine: 'line-through', fontSize: 12},
});
