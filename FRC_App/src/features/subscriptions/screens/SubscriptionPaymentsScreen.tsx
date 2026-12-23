import {useState} from 'react';
import {Linking, Pressable, StyleSheet, Text, View} from 'react-native';
import CreditCard from '@frc-icons/credit-card';
import Plus from '@frc-icons/plus';
import Store from '@frc-icons/store';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {getDownloadUrl} from '../../../shared/files/download-file';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  typography,
  type BadgeTone,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  subscriptionKeys,
  subscriptionsApi,
  type SubscriptionPaymentRecord,
} from '../api/subscriptions-api';

const vnd = new Intl.NumberFormat('vi-VN');

const PAYMENT_STATUS_META: Record<SubscriptionPaymentRecord['status'], {label: string; tone: BadgeTone}> = {
  PENDING: {label: 'Chờ duyệt', tone: 'warning'},
  APPROVED: {label: 'Đã duyệt', tone: 'success'},
  REJECTED: {label: 'Bị từ chối', tone: 'danger'},
};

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
    const offers = Number(offerLimitPerDay);

    if (!code.trim() || !name.trim() || !Number.isInteger(price) || price < 0 || !Number.isInteger(days) || days < 1 || !Number.isInteger(branches) || branches < 1 || !Number.isInteger(offers) || offers < 1) {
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
      <View style={styles.headerBlock}>
        <View style={styles.titleRow}>
          <View style={styles.headIcon}>
            <CreditCard size={19} color={colors.success} />
          </View>
          <View style={styles.flexOne}>
            <Text style={typography.section}>Gói & Duyệt thanh toán</Text>
            <Text style={styles.subtitle}>Quản lý gói mở bán và duyệt minh chứng chuyển khoản</Text>
          </View>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={showPlanForm ? 'Đóng form gói' : 'Tạo gói mới'}
          onPress={() => setShowPlanForm(v => !v)}
          style={[styles.createBtn, showPlanForm && styles.createBtnActive]}>
          <Plus size={16} color={showPlanForm ? colors.muted : colors.success} />
          <Text style={[styles.createBtnText, showPlanForm && styles.createBtnTextMuted]}>
            {showPlanForm ? 'Đóng form gói' : 'Tạo gói mới'}
          </Text>
        </Pressable>
      </View>

      {notice ? (
        <View style={[styles.banner, notice.error ? styles.errorBanner : styles.successBanner]}>
          <Text accessibilityLiveRegion="polite" style={notice.error ? styles.errorText : styles.successText}>
            {notice.text}
          </Text>
        </View>
      ) : null}

      {showPlanForm ? (
        <View style={styles.planFormCard}>
          <Text style={styles.formHeading}>Tạo gói đăng ký mới</Text>
          <FormField label="Mã gói">
            <FormField.Label />
            <FormField.Control value={code} onChangeText={setCode} placeholder="PRO-30D" autoCapitalize="characters" maxLength={40} />
          </FormField>
          <FormField label="Tên gói">
            <FormField.Label />
            <FormField.Control value={name} onChangeText={setName} placeholder="Gói Chuyên Nghiệp" maxLength={100} />
          </FormField>
          <View style={styles.twoCol}>
            <View style={styles.flexOne}>
              <FormField label="Giá gói (VND)">
                <FormField.Label />
                <FormField.Control value={priceVnd} onChangeText={setPriceVnd} keyboardType="numeric" />
              </FormField>
            </View>
            <View style={styles.flexOne}>
              <FormField label="Thời hạn (ngày)">
                <FormField.Label />
                <FormField.Control value={durationDays} onChangeText={setDurationDays} keyboardType="numeric" />
              </FormField>
            </View>
          </View>
          <View style={styles.twoCol}>
            <View style={styles.flexOne}>
              <FormField label="Giới hạn chi nhánh">
                <FormField.Label />
                <FormField.Control value={branchLimit} onChangeText={setBranchLimit} keyboardType="numeric" />
              </FormField>
            </View>
            <View style={styles.flexOne}>
              <FormField label="Giới hạn suất ăn/ngày">
                <FormField.Label />
                <FormField.Control value={offerLimitPerDay} onChangeText={setOfferLimitPerDay} keyboardType="numeric" />
              </FormField>
            </View>
          </View>
          <Button label="Lưu gói đăng ký" onPress={createPlan} busy={busyKey === 'create-plan'} />
        </View>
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
        items.map(payment => {
          const badge = PAYMENT_STATUS_META[payment.status] ?? {label: payment.status, tone: 'muted' as BadgeTone};
          return (
            <View key={payment.id} style={styles.card}>
              <View style={styles.headerRow}>
                <View style={styles.storeIcon}>
                  <Store size={17} color={colors.success} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.blockTitle}>
                    {payment.merchant?.displayName ?? payment.merchantId}
                  </Text>
                  <Text style={styles.meta}>
                    {payment.plan?.name ?? payment.planId}
                  </Text>
                </View>
                <StatusBadge label={badge.label} tone={badge.tone} />
              </View>

              <View style={styles.amountStrip}>
                <View style={styles.flexOne}>
                  <Text style={styles.amountLabel}>Số tiền thanh toán</Text>
                  <Text style={styles.amountValue}>{vnd.format(payment.amountVnd)} đ</Text>
                </View>
                <View style={styles.refCol}>
                  <Text style={styles.amountLabel}>{payment.provider}</Text>
                  <Text style={styles.refValue}>{payment.transactionRef || 'Không có mã'}</Text>
                </View>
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
                  variant="destructive"
                  busy={busyKey === `REJECTED-${payment.id}`}
                  onPress={() => review(payment.id, 'REJECTED')}
                />
              </View>
            </View>
          );
        })
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1},
  container: {gap: spacing.md, padding: spacing.lg, paddingBottom: spacing.xxl},
  headerBlock: {gap: 10},
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  headIcon: {width: 40, height: 40, borderRadius: 12, backgroundColor: colors.successSurface, alignItems: 'center', justifyContent: 'center'},
  subtitle: {fontSize: 13, color: colors.muted, marginTop: 1},
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.successSurface,
    borderWidth: 1,
    borderColor: '#C5E6DA',
    borderRadius: 12,
    paddingVertical: 11,
  },
  createBtnActive: {backgroundColor: colors.surface, borderColor: colors.border},
  createBtnText: {fontSize: 14, fontWeight: '800', color: colors.success},
  createBtnTextMuted: {color: colors.muted},
  planFormCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    gap: spacing.sm,
    borderWidth: 1.5,
    borderColor: '#C5E6DA',
  },
  formHeading: {fontSize: 16, fontWeight: '800', color: colors.brand},
  twoCol: {flexDirection: 'row', gap: 10},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 15,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: colors.success,
  },
  headerRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  storeIcon: {width: 36, height: 36, borderRadius: 10, backgroundColor: colors.successSurface, alignItems: 'center', justifyContent: 'center'},
  info: {flex: 1, gap: 2},
  blockTitle: {color: colors.brand, fontSize: 15, fontWeight: '800'},
  meta: {color: colors.muted, fontSize: 13},
  amountStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#F5FAF8',
    borderRadius: 10,
    padding: 12,
    gap: 10,
  },
  amountLabel: {fontSize: 11, color: colors.muted, fontWeight: '600'},
  amountValue: {fontSize: 19, fontWeight: '800', color: colors.success},
  refCol: {alignItems: 'flex-end'},
  refValue: {fontSize: 13, fontWeight: '700', color: colors.text},
  actions: {gap: spacing.xs},
  banner: {borderRadius: 12, padding: 12, borderWidth: 1},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  errorText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  successBanner: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  successText: {color: colors.success, fontSize: 13, fontWeight: '600'},
});
