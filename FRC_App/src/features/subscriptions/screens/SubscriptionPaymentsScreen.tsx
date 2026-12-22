import {useState} from 'react';
import {Linking, StyleSheet, Text, View} from 'react-native';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {getDownloadUrl} from '../../../shared/files/download-file';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  typography,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  subscriptionKeys,
  subscriptionsApi,
  type SubscriptionPaymentRecord,
} from '../api/subscriptions-api';

const vnd = new Intl.NumberFormat('vi-VN');

export function SubscriptionPaymentsScreen({userId}: {userId: string}) {
  const paymentsQuery = useApiResource<{items: SubscriptionPaymentRecord[]}>(
    subscriptionKeys.adminPayments(userId),
    '/admin/subscription-payments',
  );

  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string}>();

  const [showPlanForm, setShowPlanForm] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [priceVnd, setPriceVnd] = useState('199000');
  const [durationDays, setDurationDays] = useState('30');
  const [branchLimit, setBranchLimit] = useState('3');
  const [staffLimit, setStaffLimit] = useState('5');
  const [offerLimitPerDay, setOfferLimitPerDay] = useState('20');

  async function viewProof(fileId: string) {
    setBusyKey(`proof-${fileId}`);
    setNotice(undefined);
    try {
      const signed = await getDownloadUrl(fileId);
      await Linking.openURL(signed.url);
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyKey('');
    }
  }

  async function review(paymentId: string, decision: 'APPROVED' | 'REJECTED') {
    if (busyKey) return;
    const rejectionReason = (reasons[paymentId] ?? '').trim();
    if (decision === 'REJECTED' && !rejectionReason) {
      setNotice({error: true, text: 'Cần nhập lý do khi từ chối thanh toán.'});
      return;
    }

    setBusyKey(`${decision}-${paymentId}`);
    setNotice(undefined);
    const owner = currentApiSession();
    try {
      await subscriptionsApi.reviewPayment(paymentId, {
        decision,
        ...(decision === 'REJECTED' ? {rejectionReason} : {}),
      });
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: subscriptionKeys.adminPayments(userId)});
      setNotice({
        error: false,
        text: decision === 'APPROVED' ? 'Đã duyệt và kích hoạt gói cho merchant.' : 'Đã từ chối yêu cầu thanh toán.',
      });
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyKey('');
    }
  }

  async function createPlan() {
    if (busyKey) return;
    const price = Number(priceVnd);
    const days = Number(durationDays);
    const branches = Number(branchLimit);
    const staff = Number(staffLimit);
    const offers = Number(offerLimitPerDay);

    if (!code.trim() || !name.trim() || !Number.isInteger(price) || price < 0 || !Number.isInteger(days) || days < 1 || !Number.isInteger(branches) || branches < 1 || !Number.isInteger(staff) || staff < 0 || !Number.isInteger(offers) || offers < 1) {
      setNotice({error: true, text: 'Thông tin gói chưa hợp lệ. Kiểm tra mã, tên và các giới hạn số nguyên.'});
      return;
    }

    setBusyKey('create-plan');
    setNotice(undefined);
    const owner = currentApiSession();
    try {
      const created = await subscriptionsApi.createPlan({
        code: code.trim().toUpperCase(),
        name: name.trim(),
        priceVnd: price,
        durationDays: days,
        branchLimit: branches,
        staffLimit: staff,
        offerLimitPerDay: offers,
        isActive: true,
      });
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: subscriptionKeys.plans});
      setCode('');
      setName('');
      setShowPlanForm(false);
      setNotice({error: false, text: `Đã tạo gói ${created.code} (${created.name}).`});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyKey('');
    }
  }

  const items = paymentsQuery.data?.items ?? [];

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={typography.section}>Gói & Duyệt thanh toán</Text>
        <Button
          label={showPlanForm ? 'Đóng form gói' : 'Tạo gói mới'}
          variant="secondary"
          onPress={() => setShowPlanForm(v => !v)}
        />
      </View>

      {notice ? (
        <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.success}>
          {notice.text}
        </Text>
      ) : null}

      {showPlanForm ? (
        <Card style={styles.card}>
          <Text style={styles.blockTitle}>Tạo gói đăng ký mới</Text>
          <FormField label="Mã gói">
            <FormField.Label />
            <FormField.Control value={code} onChangeText={setCode} placeholder="PRO-30D" autoCapitalize="characters" maxLength={40} />
          </FormField>
          <FormField label="Tên gói">
            <FormField.Label />
            <FormField.Control value={name} onChangeText={setName} placeholder="Gói Chuyên Nghiệp" maxLength={100} />
          </FormField>
          <FormField label="Giá gói (VND)">
            <FormField.Label />
            <FormField.Control value={priceVnd} onChangeText={setPriceVnd} keyboardType="numeric" />
          </FormField>
          <FormField label="Thời hạn (ngày)">
            <FormField.Label />
            <FormField.Control value={durationDays} onChangeText={setDurationDays} keyboardType="numeric" />
          </FormField>
          <FormField label="Giới hạn chi nhánh">
            <FormField.Label />
            <FormField.Control value={branchLimit} onChangeText={setBranchLimit} keyboardType="numeric" />
          </FormField>
          <FormField label="Giới hạn nhân viên">
            <FormField.Label />
            <FormField.Control value={staffLimit} onChangeText={setStaffLimit} keyboardType="numeric" />
          </FormField>
          <FormField label="Giới hạn suất ăn/ngày">
            <FormField.Label />
            <FormField.Control value={offerLimitPerDay} onChangeText={setOfferLimitPerDay} keyboardType="numeric" />
          </FormField>
          <Button label="Lưu gói đăng ký" onPress={createPlan} busy={busyKey === 'create-plan'} />
        </Card>
      ) : null}

      {paymentsQuery.isPending ? (
        <LoadingState label="Đang tải yêu cầu thanh toán…" />
      ) : paymentsQuery.isError ? (
        <ErrorState
          title="Không tải được thanh toán chờ duyệt"
          message={errorMessage(paymentsQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {
            paymentsQuery.refetch();
          }}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Không có thanh toán chờ duyệt"
          message="Mọi yêu cầu thanh toán gói đã được xử lý."
        />
      ) : (
        items.map(payment => (
          <Card key={payment.id} style={styles.card}>
            <View style={styles.headerRow}>
              <View style={styles.info}>
                <Text style={styles.blockTitle}>
                  {payment.merchant?.displayName ?? payment.merchantId}
                </Text>
                <Text style={styles.meta}>
                  Gói: {payment.plan?.name ?? payment.planId} ({vnd.format(payment.amountVnd)} đ)
                </Text>
                <Text style={styles.meta}>
                  Phương thức: {payment.provider}
                  {payment.transactionRef ? ` · Ref: ${payment.transactionRef}` : ''}
                </Text>
              </View>
              <StatusBadge label={payment.status} />
            </View>

            {payment.proofFileId ? (
              <Button
                label="Xem minh chứng (signed URL)"
                variant="secondary"
                busy={busyKey === `proof-${payment.proofFileId}`}
                onPress={() => viewProof(payment.proofFileId!)}
              />
            ) : null}

            <FormField label="Lý do từ chối (nếu từ chối)">
              <FormField.Label />
              <FormField.Control
                value={reasons[payment.id] ?? ''}
                onChangeText={val => setReasons(prev => ({...prev, [payment.id]: val}))}
                placeholder="Nhập lý do từ chối…"
                maxLength={500}
              />
            </FormField>

            <View style={styles.actions}>
              <Button
                label="Duyệt & kích hoạt gói"
                busy={busyKey === `APPROVED-${payment.id}`}
                onPress={() => review(payment.id, 'APPROVED')}
              />
              <Button
                label="Từ chối thanh toán"
                variant="secondary"
                busy={busyKey === `REJECTED-${payment.id}`}
                onPress={() => review(payment.id, 'REJECTED')}
              />
            </View>
          </Card>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md, padding: spacing.md},
  headerRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm},
  info: {flex: 1, gap: 2},
  card: {gap: spacing.sm},
  blockTitle: {color: colors.text, fontSize: 16, fontWeight: '800'},
  meta: {color: colors.muted, fontSize: 13},
  actions: {gap: spacing.xs},
  error: {color: colors.danger, fontSize: 14},
  success: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});
