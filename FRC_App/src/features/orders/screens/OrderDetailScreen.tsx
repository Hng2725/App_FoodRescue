import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Clock3 from '@frc-icons/clock-3';
import Flag from '@frc-icons/flag';
import MapPin from '@frc-icons/map-pin';
import RefreshCw from '@frc-icons/refresh-cw';
import Star from '@frc-icons/star';
import type {RootParamList} from '../../../app/navigation/route-types';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, StatusBadge, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {canUseBuyerCart} from '../../cart/api/cart-api';
import {formatPrice} from '../../discovery/discovery-api';
import {formatDateTime, formatPickupWindow, ORDER_STATUS_LABELS, ORDER_STATUS_TONES, ordersApi, ordersKeys} from '../api/orders-api';

type Props = NativeStackScreenProps<RootParamList, 'OrderDetail'>;

const ACTIVE_STATUSES = new Set(['PENDING', 'CONFIRMED', 'READY_FOR_PICKUP']);

export function OrderDetailScreen({route, navigation}: Props) {
  const {orderId, initialPickupCode} = route.params;
  const user = useSession(state => state.user);
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const canBuy = canUseBuyerCart(user);
  const userId = user?.id;
  const [revealedCode, setRevealedCode] = useState<string | undefined>(initialPickupCode);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [feedback, setFeedback] = useState<{error: boolean; text: string} | null>(null);

  const orderQuery = useQuery({
    queryKey: ordersKeys.detail(userId, orderId),
    enabled: canBuy,
    queryFn: ({signal}) => ordersApi.getMine(orderId, signal),
  });

  const cancelMutation = useMutation({
    mutationFn: () => ordersApi.cancelMine(orderId, cancelReason),
    onSuccess: updated => {
      setShowCancelForm(false);
      setCancelReason('');
      setRevealedCode(undefined);
      setFeedback({error: false, text: 'Đã hủy đơn hàng.'});
      queryClient.setQueryData(ordersKeys.detail(userId, orderId), updated);
      queryClient.invalidateQueries({queryKey: ordersKeys.list(userId)});
    },
    onError: err => {
      const text = err instanceof ApiError && err.status === 403 && /cutoff|deadline/i.test(err.message)
        ? 'Đã quá thời hạn hủy đơn theo quy định của cửa hàng.'
        : errorMessage(err);
      setFeedback({error: true, text});
    },
  });

  const regenerateMutation = useMutation({
    mutationFn: () => ordersApi.regeneratePickupCode(orderId),
    onSuccess: result => {
      setRevealedCode(result.pickupCode);
      setFeedback({error: false, text: 'Đã tạo mã nhận món mới.'});
      queryClient.invalidateQueries({queryKey: ordersKeys.detail(userId, orderId)});
    },
    onError: err => {
      setFeedback({error: true, text: errorMessage(err)});
    },
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Chi tiết đơn hàng"
          message="Đăng nhập để xem thông tin đơn hàng của bạn."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (!canBuy) {
    return (
      <Screen>
        <ErrorState title="Bạn không có quyền xem đơn này" />
      </Screen>
    );
  }

  if (orderQuery.isPending && !orderQuery.data) {
    return <Screen><LoadingState label="Đang tải chi tiết đơn…" /></Screen>;
  }

  if (orderQuery.isError && !orderQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Không mở được đơn hàng"
          message={errorMessage(orderQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {orderQuery.refetch();}}
        />
      </Screen>
    );
  }

  const order = orderQuery.data!;
  const isActive = ACTIVE_STATUSES.has(order.status);
  const isReady = order.status === 'READY_FOR_PICKUP';
  const deadline = order.buyerCancellationDeadlineAt;
  const canCancel = isActive && (!deadline || Date.now() <= Date.parse(deadline));
  const busy = cancelMutation.isPending || regenerateMutation.isPending;

  const activeRevealedCode = isActive ? revealedCode : undefined;

  return (
    <Screen keyboard style={[styles.container, {paddingBottom: insets.bottom + spacing.xl}]}>
      <View style={styles.heroCard}>
        <View style={styles.topRow}>
          <Text accessibilityRole="header" style={styles.orderNumber}>{order.orderNumber}</Text>
          <StatusBadge label={ORDER_STATUS_LABELS[order.status]} tone={ORDER_STATUS_TONES[order.status]} />
        </View>
        <View style={styles.infoRow}>
          <View style={[styles.miniIcon, styles.roseTile]}>
            <MapPin size={16} color={colors.rose} />
          </View>
          <View style={styles.infoCopy}>
            <Text style={styles.infoTitle}>{order.store.name}</Text>
            <Text style={typography.body}>{order.store.addressLine}</Text>
          </View>
        </View>
        <View style={styles.infoRow}>
          <View style={[styles.miniIcon, styles.amberTile]}>
            <Clock3 size={16} color={colors.notification} />
          </View>
          <View style={styles.infoCopy}>
            <Text style={styles.infoTitle}>Khung giờ nhận</Text>
            <Text style={typography.body}>{formatPickupWindow(order.pickupWindowStartAt, order.pickupWindowEndAt)}</Text>
          </View>
        </View>
        {isActive && deadline ? (
          <Text style={styles.deadlineText}>Hạn hủy đơn: {formatDateTime(deadline)}</Text>
        ) : null}
        {order.cancellationReason ? (
          <Text style={styles.cancelNote}>Lý do hủy: {order.cancellationReason}</Text>
        ) : null}
      </View>

      <View style={[styles.codeStrip, isReady && styles.codeStripGreen]}>
        <View style={styles.codeHeader}>
          <Text style={[styles.codeLabel, isReady && styles.codeLabelGreen]}>MÃ NHẬN MÓN</Text>
          <Text style={[styles.codeValue, isReady && styles.codeValueGreen]}>
            {activeRevealedCode ?? `•••• ${order.pickupCodeLast4}`}
          </Text>
          <Text style={styles.codeHint}>
            {!isActive
              ? 'Đơn hàng đã kết thúc, mã nhận không còn hiệu lực.'
              : activeRevealedCode
                ? 'Cung cấp mã này cho nhân viên khi nhận món.'
                : 'Mã cũ được che để bảo mật. Tạo mã mới nếu bạn cần mã hiển thị đầy đủ.'}
          </Text>
        </View>
        {isActive ? (
          <Button
            label="Tạo mã nhận mới"
            variant="secondary"
            icon={<RefreshCw size={15} color={colors.primary} />}
            busy={regenerateMutation.isPending}
            disabled={busy}
            onPress={() => {
              setFeedback(null);
              regenerateMutation.mutate();
            }}
          />
        ) : null}
      </View>

      <Card style={styles.card}>
        <Text style={styles.secTitle}>Phần ăn trong đơn</Text>
        {order.items.map(item => (
          <View key={item.id} style={styles.lineRow}>
            <View style={styles.infoCopy}>
              <Text style={styles.itemTitle}>{item.offerTitleSnapshot}</Text>
              <Text style={styles.itemMeta}>{item.quantity} × {formatPrice(item.unitPriceVnd)}</Text>
            </View>
            <Text style={styles.itemTotal}>{formatPrice(item.lineTotalVnd)}</Text>
          </View>
        ))}
        <View style={styles.divider} />
        <View style={styles.lineRow}>
          <Text style={styles.totalLabel}>Tổng thanh toán</Text>
          <Text style={styles.totalValue}>{formatPrice(order.totalVnd)}</Text>
        </View>
      </Card>

      {feedback ? (
        <View style={[styles.feedbackBox, feedback.error ? styles.errorBanner : styles.successBanner]}>
          <Text accessibilityLiveRegion="polite" style={feedback.error ? styles.errorText : styles.successText}>
            {feedback.text}
          </Text>
        </View>
      ) : null}

      {canCancel ? (
        <Card style={styles.card}>
          {showCancelForm ? (
            <>
              <FormField label="Lý do hủy (không bắt buộc)">
                <FormField.Label />
                <FormField.Control
                  value={cancelReason}
                  onChangeText={setCancelReason}
                  placeholder="Ví dụ: Đổi kế hoạch nhận món"
                  maxLength={500}
                />
              </FormField>
              <View style={styles.actionRow}>
                <Button label="Đóng" variant="secondary" disabled={busy} onPress={() => setShowCancelForm(false)} />
                <View style={styles.flexOne}>
                  <Button
                    label="Xác nhận hủy đơn"
                    busy={cancelMutation.isPending}
                    disabled={busy}
                    onPress={() => {
                      setFeedback(null);
                      cancelMutation.mutate();
                    }}
                  />
                </View>
              </View>
            </>
          ) : (
            <Button
              label="Hủy đơn hàng"
              variant="destructive"
              disabled={busy}
              onPress={() => setShowCancelForm(true)}
            />
          )}
        </Card>
      ) : null}

      {order.status === 'COMPLETED' ? (
        <View style={styles.reviewBox}>
          <View style={styles.reviewHead}>
            <View style={styles.starCircle}>
              <Star size={18} color={colors.notification} />
            </View>
            <View style={styles.infoCopy}>
              <Text style={styles.secTitle}>Đánh giá suất ăn</Text>
              <Text style={typography.body}>
                {order.review
                  ? `Bạn đã đánh giá ${order.review.rating}/5${order.review.comment ? ` · "${order.review.comment}"` : ''}.`
                  : 'Chia sẻ trải nghiệm nhận món của bạn với cửa hàng.'}
              </Text>
            </View>
          </View>
          <Button
            label={order.review ? 'Sửa đánh giá' : 'Đánh giá đơn hàng'}
            icon={<Star size={17} color={colors.surface} />}
            onPress={() => navigation.navigate('ReviewEditor', {
              orderId: order.id,
              storeId: order.storeId,
              reviewId: order.review?.id,
              initialRating: order.review?.rating,
              initialComment: order.review?.comment,
            })}
          />
        </View>
      ) : null}

      <Card style={styles.card}>
        <Text style={styles.secTitle}>Hành trình đơn hàng</Text>
        {order.statusHistory.map((entry, idx) => {
          const isLatest = idx === order.statusHistory.length - 1;
          const dotColor = entry.toStatus === 'READY_FOR_PICKUP' || entry.toStatus === 'COMPLETED'
            ? colors.success
            : entry.toStatus === 'CANCELLED' ? colors.danger : colors.primary;
          return (
            <View key={entry.id} style={styles.timelineRow}>
              <View style={styles.timelineRail}>
                <View style={[styles.timelineDot, {backgroundColor: dotColor}, isLatest && styles.timelineDotActive]} />
                {idx < order.statusHistory.length - 1 ? <View style={styles.timelineLine} /> : null}
              </View>
              <View style={styles.timelineBody}>
                <Text style={styles.historyStatus}>{ORDER_STATUS_LABELS[entry.toStatus]}</Text>
                <Text style={styles.historyTime}>{formatDateTime(entry.createdAt)}</Text>
                {entry.reason ? <Text style={styles.historyReason}>{entry.reason}</Text> : null}
              </View>
            </View>
          );
        })}
      </Card>

      <Button
        label="Báo cáo vấn đề đơn hàng"
        variant="plain"
        icon={<Flag size={16} color={colors.rose} />}
        onPress={() => navigation.navigate('ReportForm', {
          orderId: order.id,
          targetLabel: `Đơn ${order.orderNumber}`,
        })}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  card: {gap: spacing.sm, borderRadius: 14},
  secTitle: {fontSize: 16, fontWeight: '800', color: colors.brand},
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  orderNumber: {fontSize: 17, fontWeight: '800', color: colors.brand},
  infoRow: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  miniIcon: {width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  roseTile: {backgroundColor: colors.roseSurface},
  amberTile: {backgroundColor: colors.warningSurface},
  infoCopy: {flex: 1, gap: 2},
  infoTitle: {fontSize: 14, fontWeight: '700', color: colors.text},
  deadlineText: {fontSize: 13, color: colors.muted},
  cancelNote: {fontSize: 13, color: colors.danger, fontWeight: '600'},
  codeStrip: {
    backgroundColor: colors.tint,
    borderRadius: 14,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.sky,
  },
  codeStripGreen: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  codeHeader: {alignItems: 'center', gap: 4},
  codeLabel: {fontSize: 11, fontWeight: '800', letterSpacing: 0.8, color: colors.primary},
  codeLabelGreen: {color: colors.success},
  codeValue: {fontSize: 26, fontWeight: '800', letterSpacing: 4, color: colors.brand},
  codeValueGreen: {color: colors.success},
  codeHint: {fontSize: 13, color: colors.muted, textAlign: 'center'},
  lineRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  itemTitle: {fontSize: 15, fontWeight: '600', color: colors.text},
  itemMeta: {fontSize: 13, color: colors.muted},
  itemTotal: {fontSize: 15, fontWeight: '700', color: colors.text},
  divider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border},
  totalLabel: {fontSize: 15, fontWeight: '700', color: colors.text},
  totalValue: {fontSize: 19, fontWeight: '800', color: colors.primary},
  actionRow: {flexDirection: 'row', gap: spacing.sm},
  flexOne: {flex: 1},
  feedbackBox: {borderRadius: 12, padding: 12, borderWidth: 1},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  successBanner: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  successText: {color: colors.success, fontSize: 14, fontWeight: '600'},
  reviewBox: {
    backgroundColor: colors.warningSurface,
    borderRadius: 14,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#F1DFAF',
  },
  reviewHead: {flexDirection: 'row', alignItems: 'flex-start', gap: 10},
  starCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timelineRow: {flexDirection: 'row', gap: 12},
  timelineRail: {alignItems: 'center', width: 16},
  timelineDot: {width: 10, height: 10, borderRadius: 5, marginTop: 4},
  timelineDotActive: {width: 12, height: 12, borderRadius: 6},
  timelineLine: {flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 3},
  timelineBody: {flex: 1, paddingBottom: 12, gap: 2},
  historyStatus: {fontSize: 14, fontWeight: '700', color: colors.text},
  historyTime: {fontSize: 12, color: colors.muted},
  historyReason: {fontSize: 13, color: colors.muted},
});
