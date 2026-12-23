import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, Screen, StatusBadge, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {UploadField} from '../../../shared/ui/UploadField';
import {subscriptionKeys, subscriptionsApi} from '../api/subscriptions-api';

type Props = NativeStackScreenProps<RootParamList, 'SubmitSubscriptionPayment'>;

const vnd = new Intl.NumberFormat('vi-VN');

export function SubmitSubscriptionPaymentScreen({navigation, route}: Props) {
  const {merchantId, plan} = route.params;
  const user = useSession(state => state.user);

  const [provider, setProvider] = useState('BANK_TRANSFER');
  const [transactionRef, setTransactionRef] = useState('');
  const [proofFileId, setProofFileId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{error: boolean; text: string}>();
  const [submittedStatus, setSubmittedStatus] = useState<string>();

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để nộp thanh toán"
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  async function submit() {
    if (busy || !user) return;
    if (!provider.trim()) {
      setNotice({error: true, text: 'Vui lòng nhập phương thức thanh toán.'});
      return;
    }
    if (!proofFileId) {
      setNotice({error: true, text: 'Vui lòng tải lên tệp minh chứng thanh toán (ảnh hoặc PDF).'});
      return;
    }

    setNotice(undefined);
    setBusy(true);
    const owner = currentApiSession();
    try {
      const payment = await subscriptionsApi.submitPayment(merchantId, {
        planId: plan.id,
        amountVnd: plan.priceVnd,
        provider: provider.trim(),
        ...(transactionRef.trim() ? {transactionRef: transactionRef.trim()} : {}),
        proofFileId,
      });
      assertApiSession(owner);
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: subscriptionKeys.merchant(user.id, merchantId),
        }),
        queryClient.invalidateQueries({
          queryKey: subscriptionKeys.merchantPayments(user.id, merchantId),
        }),
      ]);
      setSubmittedStatus(payment.status);
      setNotice({
        error: false,
        text: 'Đã gửi yêu cầu thanh toán. Vui lòng chờ admin xác nhận và kích hoạt gói.',
      });
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen keyboard style={styles.container}>
      <Card style={styles.card}>
        <Text style={typography.section}>{plan.name}</Text>
        <Text style={styles.price}>Số tiền: {vnd.format(plan.priceVnd)} đ</Text>
        <Text style={styles.meta}>
          Thời hạn: {plan.durationDays} ngày · Chi nhánh: {plan.branchLimit} · Suất/ngày: {plan.offerLimitPerDay}
        </Text>
      </Card>

      <Card style={styles.card}>
        {submittedStatus ? (
          <View style={styles.doneBox}>
            <StatusBadge label={`Trạng thái: ${submittedStatus}`} />
            <Text style={styles.success}>{notice?.text}</Text>
            <Button label="Quay lại gói đăng ký" onPress={() => navigation.goBack()} />
          </View>
        ) : (
          <>
            <FormField label="Phương thức thanh toán">
              <FormField.Label />
              <FormField.Control
                value={provider}
                onChangeText={setProvider}
                placeholder="BANK_TRANSFER"
                maxLength={50}
              />
            </FormField>

            <FormField label="Mã giao dịch tham chiếu (tuỳ chọn)">
              <FormField.Label />
              <FormField.Control
                value={transactionRef}
                onChangeText={setTransactionRef}
                placeholder="FT2612345678"
                maxLength={120}
              />
            </FormField>

            <UploadField
              label={proofFileId ? 'Đổi tệp minh chứng thanh toán' : 'Tải minh chứng thanh toán (riêng tư)'}
              category="PAYMENT_PROOF"
              onUploaded={file => setProofFileId(file.id)}
            />

            {notice ? (
              <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.success}>
                {notice.text}
              </Text>
            ) : null}

            <Button label="Gửi yêu cầu duyệt thanh toán" onPress={submit} busy={busy} />
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.md},
  price: {color: colors.primary, fontSize: 18, fontWeight: '800'},
  meta: {color: colors.muted, fontSize: 13},
  doneBox: {gap: spacing.sm},
  error: {color: colors.danger, fontSize: 14},
  success: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});

