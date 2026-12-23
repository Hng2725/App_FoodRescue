import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
} from '../../../shared/ui/components';
import {
  AntCheckCircleFilled,
  AntClockCircleFilled,
  AntCrownFilled,
  AntExclamationCircleFilled,
  AntShopFilled,
  AntShoppingFilled,
} from '../../merchant/components/MerchantAntIcons';
import {
  subscriptionKeys,
  type MerchantEntitlements,
  type SubscriptionPaymentRecord,
  type SubscriptionPlan,
} from '../api/subscriptions-api';

type Props = NativeStackScreenProps<RootParamList, 'Subscription'>;

const BRANCH_COLOR = '#B8561B';
const vnd = new Intl.NumberFormat('vi-VN');

const PAYMENT_STATUS_META: Record<
  SubscriptionPaymentRecord['status'],
  {label: string; dot: string; text: string}
> = {
  PENDING: {label: 'Chờ duyệt', dot: colors.notification, text: colors.warning},
  APPROVED: {label: 'Đã duyệt', dot: colors.success, text: colors.success},
  REJECTED: {label: 'Từ chối', dot: colors.danger, text: colors.danger},
};

function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

function UsageRow({
  label,
  used,
  limit,
  barColor,
  icon,
}: {
  label: string;
  used: number;
  limit: number;
  barColor: string;
  icon: React.ReactNode;
}) {
  const ratio = limit > 0 ? Math.min(1, used / limit) : 0;
  return (
    <View style={styles.usageRow}>
      <View style={styles.usageHeader}>
        <View style={styles.usageLabelWrap}>
          {icon}
          <Text style={styles.usageLabel}>{label}</Text>
        </View>
        <Text style={styles.usageCount}>
          {used}/{limit}
        </Text>
      </View>
      <View style={styles.usageTrack}>
        <View style={[styles.usageFill, {width: `${Math.round(ratio * 100)}%`, backgroundColor: barColor}]} />
      </View>
    </View>
  );
}

export function SubscriptionPanel({
  merchantId,
  merchantName,
  onSelectPlan,
  onLogin,
}: {
  merchantId: string;
  merchantName?: string;
  onSelectPlan(plan: SubscriptionPlan): void;
  onLogin(): void;
}) {
  const user = useSession(state => state.user);

  const subQuery = useApiResource<MerchantEntitlements>(
    subscriptionKeys.merchant(user?.id ?? 'guest', merchantId),
    `/merchants/${merchantId}/subscription`,
    {enabled: Boolean(user)},
  );
  const plansQuery = useApiResource<{items: SubscriptionPlan[]}>(
    subscriptionKeys.plans,
    '/subscription-plans',
    {auth: false},
  );
  const paymentsQuery = useApiResource<{items: SubscriptionPaymentRecord[]}>(
    subscriptionKeys.merchantPayments(user?.id ?? 'guest', merchantId),
    `/merchants/${merchantId}/subscription-payments`,
    {enabled: Boolean(user)},
  );

  if (!user) {
    return (
      <EmptyState
        title="Đăng nhập để xem gói đăng ký"
        actionLabel="Đăng nhập"
        onAction={onLogin}
      />
    );
  }

  const ent = subQuery.data;
  const plans = plansQuery.data?.items ?? [];
  const payments = paymentsQuery.data?.items ?? [];

  return (
    <View style={styles.container}>
      {merchantName ? (
        <View style={styles.merchantHeader}>
          <AntShopFilled size={15} color={BRANCH_COLOR} />
          <Text style={styles.merchantHeaderTitle}>{merchantName}</Text>
        </View>
      ) : null}

      {/* Current Subscription Card */}
      <View style={styles.surface}>
        <View style={styles.rowBetween}>
          <View style={styles.titleBlock}>
            <View style={styles.inlineTitle}>
              <AntCrownFilled size={16} color={colors.success} />
              <Text style={styles.sectionTitle}>Gói hiện tại</Text>
            </View>
            {ent?.active ? (
              <Text style={styles.meta}>
                {formatDate(ent.startsAt)} – {formatDate(ent.endsAt)}
              </Text>
            ) : (
              <Text style={styles.meta}>Chọn gói bên dưới để mở bán</Text>
            )}
          </View>
          {ent ? (
            <View style={styles.statusInline}>
              <View
                style={[
                  styles.statusDot,
                  {backgroundColor: ent.active ? colors.success : colors.danger},
                ]}
              />
              <Text
                style={[
                  styles.statusText,
                  {color: ent.active ? colors.success : colors.danger},
                ]}>
                {ent.active ? ent.planCode : 'Chưa kích hoạt'}
              </Text>
            </View>
          ) : null}
        </View>

        {subQuery.isPending ? (
          <LoadingState label="Đang tải gói…" />
        ) : subQuery.isError ? (
          <ErrorState
            title="Không tải được gói hiện tại"
            message={errorMessage(subQuery.error)}
            actionLabel="Thử lại"
            onAction={() => {
              subQuery.refetch();
            }}
          />
        ) : ent?.active ? (
          <View style={styles.usageGroup}>
            <UsageRow
              label="Chi nhánh"
              used={ent.usage.branches}
              limit={ent.limits.branches}
              barColor={BRANCH_COLOR}
              icon={<AntShopFilled size={14} color={BRANCH_COLOR} />}
            />
            <UsageRow
              label="Suất ăn / ngày"
              used={ent.usage.dailyOffers}
              limit={ent.limits.dailyOffers}
              barColor={colors.success}
              icon={<AntShoppingFilled size={14} color={colors.success} />}
            />
          </View>
        ) : (
          <Text style={styles.mutedBody}>
            Chưa có gói hoạt động. Chọn gói bên dưới và nộp minh chứng để kích hoạt.
          </Text>
        )}
      </View>

      {/* Payment History */}
      {payments.length > 0 ? (
        <View style={styles.sectionGroup}>
          <View style={styles.sectionHeaderRow}>
            <AntClockCircleFilled size={15} color={colors.notification} />
            <Text style={styles.sectionHeading}>Lịch sử thanh toán gói</Text>
          </View>
          <View style={styles.groupedList}>
            {payments.map((payment, index) => {
              const meta = PAYMENT_STATUS_META[payment.status] ?? {
                label: payment.status,
                dot: colors.muted,
                text: colors.muted,
              };
              return (
                <View
                  key={payment.id}
                  style={[styles.paymentRow, index > 0 && styles.rowDivider]}>
                  <View style={styles.rowBetween}>
                    <View style={styles.titleBlock}>
                      <Text style={styles.planName}>
                        {payment.plan?.name ?? payment.planId} · {vnd.format(payment.amountVnd)} đ
                      </Text>
                      <Text style={styles.meta}>
                        {payment.transactionRef || payment.provider}
                        {payment.reviewedAt ? ` · ${formatDate(payment.reviewedAt)}` : ''}
                      </Text>
                    </View>
                    <View style={styles.statusInline}>
                      <View style={[styles.statusDot, {backgroundColor: meta.dot}]} />
                      <Text style={[styles.statusText, {color: meta.text}]}>{meta.label}</Text>
                    </View>
                  </View>
                  {payment.status === 'REJECTED' && payment.rejectionReason ? (
                    <View style={styles.rejectNote}>
                      <AntExclamationCircleFilled size={13} color={colors.danger} />
                      <Text style={styles.rejectionText}>
                        Lý do từ chối: {payment.rejectionReason}
                      </Text>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      {/* Available Plans */}
      <View style={styles.sectionGroup}>
        <Text style={styles.sectionHeading}>Các gói khả dụng</Text>

        {plansQuery.isPending ? (
          <LoadingState label="Đang tải danh sách gói…" />
        ) : plansQuery.isError ? (
          <ErrorState
            title="Không tải được danh sách gói"
            message={errorMessage(plansQuery.error)}
            actionLabel="Thử lại"
            onAction={() => {
              plansQuery.refetch();
            }}
          />
        ) : plans.length === 0 ? (
          <EmptyState
            title="Chưa có gói đăng ký"
            message="Admin chưa mở bán gói dịch vụ nào."
          />
        ) : (
          plans.map(plan => {
            const isCurrent = ent?.active && ent.planCode === plan.code;
            return (
              <View
                key={plan.id}
                style={[styles.surface, isCurrent && styles.currentPlanBorder]}>
                <View style={styles.rowBetween}>
                  <View style={styles.titleBlock}>
                    <View style={styles.inlineTitle}>
                      <Text style={styles.planName}>{plan.name}</Text>
                      {isCurrent ? (
                        <AntCheckCircleFilled size={15} color={colors.success} />
                      ) : null}
                    </View>
                    <Text style={styles.meta}>
                      {plan.durationDays} ngày · {plan.branchLimit} chi nhánh · {plan.offerLimitPerDay} suất/ngày
                    </Text>
                  </View>
                  <Text style={styles.price}>{vnd.format(plan.priceVnd)} đ</Text>
                </View>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Chọn gói & nộp minh chứng"
                  onPress={() => onSelectPlan(plan)}
                  style={({pressed}) => [
                    styles.planBtn,
                    isCurrent ? styles.planBtnSecondary : styles.planBtnPrimary,
                    pressed && styles.pressed,
                  ]}>
                  <Text style={isCurrent ? styles.planBtnSecondaryText : styles.planBtnPrimaryText}>
                    {isCurrent ? 'Gia hạn gói' : 'Chọn gói'}
                  </Text>
                </Pressable>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

export function SubscriptionScreen({navigation, route}: Props) {
  const {merchantId, merchantName} = route.params;
  return (
    <Screen>
      <SubscriptionPanel
        merchantId={merchantId}
        merchantName={merchantName}
        onLogin={() => navigation.navigate('Login')}
        onSelectPlan={plan =>
          navigation.navigate('SubmitSubscriptionPayment', {merchantId, plan})
        }
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: 12},
  pressed: {opacity: 0.7},
  merchantHeader: {flexDirection: 'row', alignItems: 'center', gap: 6},
  merchantHeaderTitle: {color: colors.muted, fontSize: 13, fontWeight: '700'},
  surface: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  currentPlanBorder: {borderColor: '#C5E6DA', backgroundColor: '#FAFDFB'},
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  titleBlock: {flex: 1, gap: 2},
  inlineTitle: {flexDirection: 'row', alignItems: 'center', gap: 6},
  sectionTitle: {color: colors.brand, fontSize: 15, fontWeight: '800'},
  statusInline: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2},
  statusDot: {width: 7, height: 7, borderRadius: 4},
  statusText: {fontSize: 12, fontWeight: '700'},

  usageGroup: {
    gap: 10,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  usageRow: {gap: 5},
  usageHeader: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  usageLabelWrap: {flexDirection: 'row', alignItems: 'center', gap: 6},
  usageLabel: {color: colors.text, fontSize: 13},
  usageCount: {color: colors.brand, fontSize: 13, fontWeight: '800'},
  usageTrack: {
    height: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    overflow: 'hidden',
  },
  usageFill: {height: '100%', borderRadius: radii.pill},

  sectionGroup: {gap: 8},
  sectionHeaderRow: {flexDirection: 'row', alignItems: 'center', gap: 6},
  sectionHeading: {color: colors.brand, fontSize: 16, fontWeight: '800'},
  groupedList: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
  },
  paymentRow: {paddingVertical: 12, gap: 4},
  rowDivider: {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  planName: {color: colors.brand, fontSize: 15, fontWeight: '700'},
  price: {color: colors.success, fontSize: 17, fontWeight: '800'},
  meta: {color: colors.muted, fontSize: 12},
  mutedBody: {color: colors.muted, fontSize: 13, lineHeight: 19},
  rejectNote: {flexDirection: 'row', alignItems: 'center', gap: 5, paddingTop: 2},
  rejectionText: {flex: 1, color: colors.danger, fontSize: 12, fontWeight: '600'},
  planBtn: {minHeight: 40, borderRadius: 10, alignItems: 'center', justifyContent: 'center'},
  planBtnPrimary: {backgroundColor: colors.primary},
  planBtnSecondary: {backgroundColor: colors.tint},
  planBtnPrimaryText: {color: colors.surface, fontSize: 14, fontWeight: '700'},
  planBtnSecondaryText: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});
