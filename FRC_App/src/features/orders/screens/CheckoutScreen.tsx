import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import ShieldCheck from '@frc-icons/shield-check';
import Store from '@frc-icons/store';
import type {RootParamList} from '../../../app/navigation/route-types';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, StatusBadge, typography} from '../../../shared/ui/components';
import {canUseBuyerCart, cartApi, cartKey, cartSignature} from '../../cart/api/cart-api';
import {formatPrice} from '../../discovery/discovery-api';
import {formatPickupWindow, ORDER_STATUS_LABELS, ORDER_STATUS_TONES, ordersApi, ordersKeys, type OrderDetail} from '../api/orders-api';
import {useCheckoutAttempt} from '../checkout-attempt';

type Props = NativeStackScreenProps<RootParamList, 'Checkout'>;

export function CheckoutScreen({navigation}: Props) {
  const user = useSession(state => state.user);
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const canBuy = canUseBuyerCart(user);
  const userId = user?.id;
  const resolveKey = useCheckoutAttempt(state => state.resolveKey);
  const resetAttempt = useCheckoutAttempt(state => state.reset);
  const [placedOrder, setPlacedOrder] = useState<OrderDetail | null>(null);
  const [submitError, setSubmitError] = useState<{message: string; canRefreshCart: boolean} | null>(null);

  const cartQuery = useQuery({
    queryKey: cartKey(userId),
    enabled: canBuy && !placedOrder,
    queryFn: ({signal}) => cartApi.get(signal),
  });

  const placeMutation = useMutation({
    mutationFn: ({cartId, idempotencyKey}: {cartId: string; idempotencyKey: string}) =>
      ordersApi.placeOrder(cartId, idempotencyKey),
    onSuccess: order => {
      resetAttempt();
      setSubmitError(null);
      setPlacedOrder(order);
      queryClient.setQueryData(ordersKeys.detail(userId, order.id), order);
      queryClient.invalidateQueries({queryKey: cartKey(userId)});
      queryClient.invalidateQueries({queryKey: ordersKeys.list(userId)});
    },
    onError: err => {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        resetAttempt();
      }
      const canRefreshCart =
        err instanceof ApiError && ['OFFER_OUT_OF_STOCK', 'CART_EMPTY', 'IDEMPOTENCY_CONFLICT', 'VALIDATION_ERROR'].includes(err.code);
      setSubmitError({message: errorMessage(err), canRefreshCart});
    },
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đặt phần ăn"
          message="Đăng nhập để hoàn tất đặt đơn."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (!canBuy) {
    return (
      <Screen>
        <ErrorState
          title="Chưa đủ quyền đặt đơn"
          message="Tài khoản cần vai trò người mua (BUYER), đang hoạt động và đã xác minh email."
        />
      </Screen>
    );
  }

  if (placedOrder) {
    return (
      <Screen style={[styles.container, {paddingBottom: insets.bottom + spacing.xl}]}>
        <View style={styles.successCard}>
          <StatusBadge label={ORDER_STATUS_LABELS[placedOrder.status]} tone={ORDER_STATUS_TONES[placedOrder.status]} />
          <Text accessibilityRole="header" style={typography.heading}>Đặt đơn thành công</Text>
          <Text style={typography.body}>Mã đơn: {placedOrder.orderNumber}</Text>
          <Text style={typography.body}>Cửa hàng: {placedOrder.store.name}</Text>
          <Text style={styles.pickupText}>
            Khung nhận: {formatPickupWindow(placedOrder.pickupWindowStartAt, placedOrder.pickupWindowEndAt)}
          </Text>
          <Text style={styles.totalAmount}>Tổng thanh toán: {formatPrice(placedOrder.totalVnd)}</Text>
          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>MÃ NHẬN MÓN CỦA BẠN</Text>
            <Text style={styles.codeValue}>
              {placedOrder.pickupCode ?? `•••• ${placedOrder.pickupCodeLast4}`}
            </Text>
            <Text style={styles.codeHint}>
              {placedOrder.pickupCode
                ? 'Đưa mã này cho nhân viên cửa hàng khi đến nhận món.'
                : 'Nếu cần xem mã mới, hãy tạo lại mã trong chi tiết đơn.'}
            </Text>
          </View>
          <Button
            label="Xem chi tiết đơn"
            onPress={() => navigation.replace('OrderDetail', {
              orderId: placedOrder.id,
              initialPickupCode: placedOrder.pickupCode,
            })}
          />
          <Button
            label="Về danh sách đơn"
            variant="secondary"
            onPress={() => navigation.navigate('Main', {screen: 'Orders'})}
          />
        </View>
      </Screen>
    );
  }

  if (cartQuery.isPending && !cartQuery.data) {
    return <Screen><LoadingState label="Đang tải thông tin giỏ…" /></Screen>;
  }

  if (cartQuery.isError && !cartQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Không tải được giỏ hàng"
          message={errorMessage(cartQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {cartQuery.refetch();}}
        />
      </Screen>
    );
  }

  const cart = cartQuery.data;
  if (!cart?.id || cart.items.length === 0) {
    return (
      <Screen>
        <EmptyState
          title="Giỏ hàng đang trống"
          message="Hãy chọn phần ăn trước khi đặt đơn."
          actionLabel="Về Khám phá"
          onAction={() => navigation.navigate('Main', {screen: 'Explore'})}
        />
      </Screen>
    );
  }

  const hasWarnings = cart.items.some(item => item.warnings.length > 0);
  const signature = cartSignature(cart);

  function submitOrder() {
    if (placeMutation.isPending || !cart?.id || !userId || hasWarnings) return;
    const idempotencyKey = resolveKey(userId, signature);
    setSubmitError(null);
    placeMutation.mutate({cartId: cart.id, idempotencyKey});
  }

  return (
    <Screen style={[styles.container, {paddingBottom: insets.bottom + spacing.xl}]}>
      <View style={styles.trustBanner}>
        <ShieldCheck size={20} color={colors.success} />
        <Text style={styles.trustText}>
          Máy chủ sẽ kiểm tra lại tồn kho, khung giờ nhận giao nhau và chốt giá chính thức khi tạo đơn.
        </Text>
      </View>

      <Card style={styles.section}>
        <Text accessibilityRole="header" style={typography.section}>Tóm tắt đơn hàng</Text>
        {cart.storeName ? (
          <View style={styles.storeRow}>
            <Store size={16} color={colors.success} />
            <Text style={styles.storeLabel}>{cart.storeName}</Text>
          </View>
        ) : null}
        {cart.items.map(item => (
          <View key={item.offerId} style={styles.lineRow}>
            <View style={styles.lineCopy}>
              <Text style={styles.lineTitle}>{item.title}</Text>
              <Text style={styles.lineMeta}>{item.quantity} × {formatPrice(item.unitPriceVnd)}</Text>
            </View>
            <Text style={styles.lineTotal}>{formatPrice(item.lineTotalVnd)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.lineRow}>
          <Text style={styles.totalLabel}>Tổng tạm tính</Text>
          <Text style={styles.totalAmount}>{formatPrice(cart.previewTotalVnd)}</Text>
        </View>
      </Card>

      {hasWarnings ? (
        <Card style={styles.errorCard}>
          <Text style={styles.errorText}>
            Một số phần ăn trong giỏ đã thay đổi trạng thái hoặc vượt quá số lượng còn lại. Hãy cập nhật giỏ trước khi đặt.
          </Text>
          <Button label="Quay lại giỏ hàng" variant="secondary" onPress={() => navigation.goBack()} />
        </Card>
      ) : null}

      {submitError ? (
        <Card style={styles.errorCard}>
          <Text accessibilityLiveRegion="polite" style={styles.errorText}>{submitError.message}</Text>
          {submitError.canRefreshCart ? (
            <Button
              label="Tải lại giỏ hàng"
              variant="secondary"
              onPress={() => {
                setSubmitError(null);
                cartQuery.refetch();
              }}
            />
          ) : null}
        </Card>
      ) : null}

      <Button
        label={submitError ? 'Thử đặt đơn lại' : 'Xác nhận đặt đơn'}
        busy={placeMutation.isPending}
        disabled={placeMutation.isPending || hasWarnings}
        onPress={submitOrder}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  trustBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.successSurface,
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#C5E6DA',
  },
  trustText: {flex: 1, fontSize: 13, color: colors.success, fontWeight: '600', lineHeight: 19},
  section: {gap: spacing.md, borderRadius: 14},
  storeRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  storeLabel: {fontSize: 15, fontWeight: '700', color: colors.brand},
  lineRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  lineCopy: {flex: 1, gap: 2},
  lineTitle: {fontSize: 15, fontWeight: '600', color: colors.text},
  lineMeta: {fontSize: 13, color: colors.muted},
  lineTotal: {fontSize: 15, fontWeight: '700', color: colors.text},
  divider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  totalLabel: {fontSize: 16, fontWeight: '700', color: colors.text},
  totalAmount: {fontSize: 20, fontWeight: '800', color: colors.primary},
  errorCard: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3', gap: spacing.sm},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  successCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 20,
    gap: spacing.md,
    borderWidth: 1,
    borderColor: '#C5E6DA',
  },
  pickupText: {fontSize: 14, fontWeight: '700', color: colors.notification},
  codeBox: {backgroundColor: colors.successSurface, borderRadius: radii.medium, padding: spacing.lg, alignItems: 'center', gap: spacing.xs},
  codeLabel: {fontSize: 11, fontWeight: '800', letterSpacing: 1, color: colors.success},
  codeValue: {fontSize: 28, fontWeight: '800', letterSpacing: 4, color: colors.brand},
  codeHint: {fontSize: 13, color: colors.muted, textAlign: 'center'},
});
