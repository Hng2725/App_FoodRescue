import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import ChevronRight from '@frc-icons/chevron-right';
import Clock3 from '@frc-icons/clock-3';
import Flag from '@frc-icons/flag';
import Store from '@frc-icons/store';
import type {RootParamList} from '../../app/navigation/route-types';
import {errorMessage} from '../../shared/api/envelope';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {useSession} from '../../shared/session/session-store';
import {Button, ErrorState, LoadingState, Screen, typography} from '../../shared/ui/components';
import {colors, radii} from '../../shared/theme/tokens';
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
  const pct = offer.originalPriceVnd > offer.rescuePriceVnd && offer.originalPriceVnd > 0
    ? Math.round(((offer.originalPriceVnd - offer.rescuePriceVnd) / offer.originalPriceVnd) * 100)
    : null;

  return (
    <Screen scroll={false} padding={false}>
      <ScrollView style={styles.whiteBg} contentContainerStyle={[styles.scrollContent, !showAction && {paddingBottom: insets.bottom + 18}]}>
        <View style={styles.heroWrap}>
          <OfferPhoto offer={offer} style={styles.photo} />
          {pct ? (
            <View style={styles.discountBadge}>
              <Text style={styles.discountText}>-{pct}%</Text>
            </View>
          ) : null}
          <View style={styles.floatingActions}>
            <View style={styles.floatCircle}>
              <FavoriteButton target={{offerId}} onLogin={() => navigation.navigate('Login')} />
            </View>
            <View style={styles.floatCircle}>
              <ShareCatalogButton offerId={offerId} />
            </View>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.toolbar}>
            <View style={[styles.stockPill, !hasStock && styles.soldOutPill]}>
              <Text style={[styles.stock, !hasStock && styles.soldOut]}>
                {hasStock ? `Còn ${offer.availableQuantity} suất` : 'Đã hết suất'}
              </Text>
            </View>
            <View style={styles.timePill}>
              <Clock3 size={13} color={colors.notification} />
              <Text style={styles.timePillText}>{pickupHours(offer)}</Text>
            </View>
          </View>

          <Text accessibilityRole="header" style={typography.heading}>{offer.title}</Text>

          <View style={styles.prices}>
            <Text style={styles.price}>{formatPrice(offer.rescuePriceVnd)}</Text>
            {offer.originalPriceVnd > offer.rescuePriceVnd ? (
              <Text style={styles.oldPrice}>{formatPrice(offer.originalPriceVnd)}</Text>
            ) : null}
          </View>

          {offer.description ? <Text style={typography.body}>{offer.description}</Text> : null}

          {offer.allergens?.length ? (
            <View style={styles.allergenRow}>
              <Text style={styles.allergenLabel}>Dị nguyên:</Text>
              {offer.allergens.map(item => (
                <View key={item.allergen.id} style={styles.allergenChip}>
                  <Text style={styles.allergenChipText}>{item.allergen.name}</Text>
                </View>
              ))}
            </View>
          ) : null}

          <View style={styles.hairline} />

          <Pressable
            accessibilityRole="button"
            onPress={() => navigation.navigate('StoreDetail', {storeId: offer.store.id})}
            style={styles.storeRow}>
            <View style={styles.storeIconWrap}>
              <Store size={19} color={colors.success} />
            </View>
            <View style={styles.pickupCopy}>
              <Text style={styles.pickupTitle}>{offer.store.name}</Text>
              {offer.store.addressLine ? <Text style={typography.body}>{offer.store.addressLine}</Text> : null}
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>

          {user ? (
            <Button
              label="Báo cáo phần ăn"
              variant="plain"
              icon={<Flag size={16} color={colors.rose} />}
              onPress={() => navigation.navigate('ReportForm', {offerId, targetLabel: offer.title})}
            />
          ) : null}
        </View>
      </ScrollView>

      {showAction ? (
        <View style={[styles.actions, {paddingBottom: insets.bottom + 12}]}>
          <View style={styles.footerPriceCol}>
            <Text style={styles.footerLabel}>Giá ưu đãi</Text>
            <Text style={styles.footerPrice}>{formatPrice(offer.rescuePriceVnd)}</Text>
          </View>
          <View style={styles.footerCtaWrap}>
            <Button
              label={canBuy ? 'Thêm vào giỏ' : 'Đăng nhập để đặt suất'}
              onPress={() => canBuy ? navigation.navigate('Main', {screen: 'Cart', params: {offerId}}) : navigation.navigate('Login')}
            />
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  whiteBg: {backgroundColor: colors.surface},
  scrollContent: {paddingBottom: 24},
  heroWrap: {position: 'relative'},
  photo: {height: 246, borderRadius: 0},
  discountBadge: {
    position: 'absolute',
    left: 16,
    bottom: 14,
    backgroundColor: colors.rose,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  discountText: {color: colors.surface, fontSize: 13, fontWeight: '800'},
  floatingActions: {position: 'absolute', right: 14, top: 14, flexDirection: 'row', gap: 8},
  floatCircle: {backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 22},
  body: {padding: 18, gap: 12},
  toolbar: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8},
  stockPill: {backgroundColor: colors.successSurface, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 5},
  soldOutPill: {backgroundColor: colors.background},
  stock: {color: colors.success, fontSize: 12, fontWeight: '800'},
  soldOut: {color: colors.muted},
  timePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.warningSurface,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  timePillText: {color: colors.warning, fontSize: 12, fontWeight: '700'},
  prices: {flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 9},
  price: {color: colors.primary, fontSize: 26, fontWeight: '800'},
  oldPrice: {color: colors.muted, textDecorationLine: 'line-through', fontSize: 15},
  allergenRow: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6},
  allergenLabel: {fontSize: 13, fontWeight: '700', color: colors.warning},
  allergenChip: {backgroundColor: colors.warningSurface, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4},
  allergenChipText: {fontSize: 12, fontWeight: '700', color: colors.warning},
  hairline: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  storeRow: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 4},
  storeIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.successSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickupCopy: {flex: 1, gap: 2},
  pickupTitle: {color: colors.text, fontSize: 15, fontWeight: '700'},
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  footerPriceCol: {flex: 1},
  footerLabel: {fontSize: 12, color: colors.muted},
  footerPrice: {fontSize: 20, fontWeight: '800', color: colors.brand},
  footerCtaWrap: {flex: 1.4},
});
