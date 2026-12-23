import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import type {RootParamList} from '../../../app/navigation/route-types';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, StatusBadge, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {formatPrice} from '../../discovery/discovery-api';
import {
  formatDateTime,
  formatPickupWindow,
  ORDER_STATUS_LABELS,
  ORDER_STATUS_TONES,
  ordersApi,
  ordersKeys,
  type MerchantOrderAction,
} from '../api/orders-api';

type Props = NativeStackScreenProps<RootParamList, 'StoreOrderDetail'>;

function merchantErrorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403 && err.message.toLowerCase().includes('pickup code')) {
      return 'Mã nhận món không đúng. Kiểm tra lại với khách hàng.';
    }
    if (err.status === 409) {
      return 'Trạng thái đơn đã thay đổi hoặc thao tác không hợp lệ. Tải lại đơn rồi thử tiếp.';
    }
  }
  return errorMessage(err);
}

export function StoreOrderDetailScreen({route, navigation}: Props) {
  const {storeId, orderId} = route.params;
  const user = useSession(state => state.user);
  const queryClient = useQueryClient();
  const canOperate = Boolean(user && (user.roles.includes('MERCHANT') || user.roles.includes('ADMIN')));
  const userId = user?.id;

  const [pickupCode, setPickupCode] = useState('');
  const [pickupError, setPickupError] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [feedback, setFeedback] = useState<{error: boolean; text: string} | null>(null);

  const orderQuery = useQuery({
    queryKey: ordersKeys.storeDetail(userId, storeId, orderId),
    enabled: canOperate,
    queryFn: ({signal}) => ordersApi.getStoreOrder(storeId, orderId, signal),
  });

  const statusMutation = useMutation({
    mutationFn: (payload: {action: MerchantOrderAction; pickupCode?: string; reason?: string}) =>
      ordersApi.changeStoreOrderStatus(storeId, orderId, payload),
    onSuccess: updated => {
      setPickupCode('');
      setPickupError('');
      setCancelReason('');
      setCancelError('');
      setShowCancelForm(false);
      setFeedback({error: false, text: `Đã cập nhật đơn sang trạng thái "${ORDER_STATUS_LABELS[updated.status]}".`});
      queryClient.setQueryData(ordersKeys.storeDetail(userId, storeId, orderId), updated);
      queryClient.invalidateQueries({queryKey: ordersKeys.storeDetail(userId, storeId, orderId)});
      queryClient.invalidateQueries({queryKey: ordersKeys.storeList(userId, storeId)});
    },
    onError: err => {
      setFeedback({error: true, text: merchantErrorText(err)});
    },
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Xử lý đơn chi nhánh"
          message="Đăng nhập tài khoản cửa hàng để tiếp tục."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (!canOperate) {
    return (
      <Screen>
        <ErrorState title="Không có quyền xử lý đơn chi nhánh" />
      </Screen>
    );
  }

  if (orderQuery.isPending && !orderQuery.data) {
    return <Screen><LoadingState label="Đang tải đơn…" /></Screen>;
  }

  if (orderQuery.isError && !orderQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Không mở được đơn chi nhánh"
          message={errorMessage(orderQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {orderQuery.refetch();}}
        />
      </Screen>
    );
  }

  const order = orderQuery.data!;
  const canCancel = ['PENDING', 'CONFIRMED', 'READY_FOR_PICKUP'].includes(order.status);

  function submitComplete() {
    const trimmed = pickupCode.trim();
    if (trimmed.length < 6 || trimmed.length > 12) {
      setPickupError('Nhập mã nhận món hợp lệ (6–12 ký tự).');
      return;
    }
    setPickupError('');
    setFeedback(null);
    statusMutation.mutate({action: 'COMPLETE', pickupCode: trimmed});
  }

  function submitCancel() {
    const trimmed = cancelReason.trim();
    if (!trimmed) {
      setCancelError('Nhập lý do hủy đơn trước khi xác nhận.');
      return;
    }
    setCancelError('');
    setFeedback(null);
    statusMutation.mutate({action: 'CANCEL', reason: trimmed});
  }

  return (
    <Screen keyboard style={styles.container}>
      <Card style={styles.card}>
        <View style={styles.topRow}>
          <Text accessibilityRole="header" style={styles.orderNumber}>{order.orderNumber}</Text>
          <StatusBadge label={ORDER_STATUS_LABELS[order.status]} tone={ORDER_STATUS_TONES[order.status]} />
        </View>
        <Text style={typography.body}>Khung nhận: {formatPickupWindow(order.pickupWindowStartAt, order.pickupWindowEndAt)}</Text>
        <Text style={typography.body}>Mã đuôi xác nhận: •••• {order.pickupCodeLast4}</Text>
        <Text style={styles.total}>Tổng đơn: {formatPrice(order.totalVnd)}</Text>
      </Card>

      <Card style={styles.card}>
        <Text style={typography.section}>Danh sách phần ăn</Text>
        {order.items.map(item => (
          <View key={item.id} style={styles.lineRow}>
            <Text style={styles.itemTitle}>{item.offerTitleSnapshot} × {item.quantity}</Text>
            <Text style={styles.itemTotal}>{formatPrice(item.lineTotalVnd)}</Text>
          </View>
        ))}
      </Card>

      {feedback ? (
        <Card style={feedback.error ? styles.errorBanner : styles.successBanner}>
          <Text accessibilityLiveRegion="polite" style={feedback.error ? styles.errorText : styles.successText}>
            {feedback.text}
          </Text>
        </Card>
      ) : null}

      {order.status === 'PENDING' ? (
        <Button
          label="Xác nhận đơn"
          busy={statusMutation.isPending}
          onPress={() => {
            setFeedback(null);
            statusMutation.mutate({action: 'CONFIRM'});
          }}
        />
      ) : null}

      {order.status === 'CONFIRMED' ? (
        <Button
          label="Đánh dấu sẵn sàng nhận"
          busy={statusMutation.isPending}
          onPress={() => {
            setFeedback(null);
            statusMutation.mutate({action: 'READY'});
          }}
        />
      ) : null}

      {order.status === 'READY_FOR_PICKUP' ? (
        <Card style={styles.card}>
          <Text style={typography.section}>Xác thực mã nhận món</Text>
          <FormField label="Mã nhận món" error={pickupError}>
            <FormField.Label />
            <FormField.Control
              value={pickupCode}
              onChangeText={value => {
                setPickupCode(value);
                if (pickupError) setPickupError('');
              }}
              placeholder="Nhập mã 6 chữ số của khách"
              keyboardType="number-pad"
              maxLength={12}
            />
            <FormField.Error />
          </FormField>
          <Button label="Hoàn tất giao món" busy={statusMutation.isPending} onPress={submitComplete} />
        </Card>
      ) : null}

      {canCancel ? (
        <Card style={styles.card}>
          {showCancelForm ? (
            <>
              <FormField label="Lý do hủy đơn" error={cancelError}>
                <FormField.Label />
                <FormField.Control
                  value={cancelReason}
                  onChangeText={value => {
                    setCancelReason(value);
                    if (cancelError) setCancelError('');
                  }}
                  placeholder="Nhập lý do hủy bắt buộc"
                  maxLength={500}
                />
                <FormField.Error />
              </FormField>
              <View style={styles.actionRow}>
                <Button label="Đóng" variant="secondary" disabled={statusMutation.isPending} onPress={() => setShowCancelForm(false)} />
                <View style={styles.flexOne}>
                  <Button label="Xác nhận hủy" busy={statusMutation.isPending} onPress={submitCancel} />
                </View>
              </View>
            </>
          ) : (
            <Button label="Hủy đơn phía cửa hàng" variant="secondary" disabled={statusMutation.isPending} onPress={() => setShowCancelForm(true)} />
          )}
        </Card>
      ) : null}

      <Card style={styles.card}>
        <Text style={typography.section}>Lịch sử xử lý</Text>
        {order.statusHistory.map(entry => (
          <View key={entry.id} style={styles.historyRow}>
            <Text style={styles.historyStatus}>{ORDER_STATUS_LABELS[entry.toStatus]}</Text>
            <Text style={styles.historyTime}>{formatDateTime(entry.createdAt)}</Text>
            {entry.reason ? <Text style={styles.historyReason}>{entry.reason}</Text> : null}
          </View>
        ))}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.sm},
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  orderNumber: {fontSize: 18, fontWeight: '800', color: colors.text},
  total: {fontSize: 18, fontWeight: '800', color: colors.primary},
  lineRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  itemTitle: {flex: 1, fontSize: 15, fontWeight: '600', color: colors.text},
  itemTotal: {fontSize: 15, fontWeight: '700', color: colors.text},
  actionRow: {flexDirection: 'row', gap: spacing.sm},
  flexOne: {flex: 1},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  successBanner: {backgroundColor: colors.tint, borderColor: colors.primary},
  successText: {color: colors.primary, fontSize: 14, fontWeight: '600'},
  historyRow: {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.xs, gap: 2},
  historyStatus: {fontSize: 14, fontWeight: '700', color: colors.text},
  historyTime: {fontSize: 12, color: colors.muted},
  historyReason: {fontSize: 13, color: colors.muted},
});
