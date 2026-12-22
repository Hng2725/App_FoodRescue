import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusBadge,
  typography,
} from '../../../shared/ui/components';
import {
  subscriptionKeys,
  type MerchantEntitlements,
  type SubscriptionPlan,
} from '../api/subscriptions-api';

type Props = NativeStackScreenProps<RootParamList, 'Subscription'>;

const vnd = new Intl.NumberFormat('vi-VN');

export function SubscriptionScreen({navigation, route}: Props) {
  const {merchantId, merchantName} = route.params;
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

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để xem gói đăng ký"
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  const ent = subQuery.data;
  const plans = plansQuery.data?.items ?? [];

  return (
    <Screen style={styles.container}>
      {merchantName ? <Text style={typography.heading}>{merchantName}</Text> : null}

      <Card style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={typography.section}>Gói hiện tại</Text>
          {ent ? (
            <StatusBadge label={ent.active ? `Đang hoạt động (${ent.planCode})` : 'Chưa kích hoạt'} />
          ) : null}
        </View>

        {subQuery.isPending ? (
          <LoadingState label="Đang tải trạng thái gói…" />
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
          <View style={styles.metaGroup}>
            <Text style={styles.meta}>Hiệu lực: {ent.startsAt} → {ent.endsAt}</Text>
            <Text style={styles.meta}>
              Chi nhánh: {ent.usage.branches}/{ent.limits.branches}
            </Text>
            <Text style={styles.meta}>
              Nhân viên: {ent.usage.staff}/{ent.limits.staff}
            </Text>
            <Text style={styles.meta}>
              Suất ăn/ngày: {ent.usage.dailyOffers}/{ent.limits.dailyOffers}
            </Text>
          </View>
        ) : (
          <Text style={typography.body}>
            Chưa có gói hoạt động. Hãy chọn một gói bên dưới, thanh toán thủ công và tải lên minh chứng để admin duyệt kích hoạt.
          </Text>
        )}
      </Card>

      <Text style={typography.section}>Các gói khả dụng</Text>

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
          title="Chưa có gói đăng ký nào"
          message="Admin chưa tạo gói dịch vụ đang mở bán."
        />
      ) : (
        plans.map(plan => (
          <Card key={plan.id} style={styles.card}>
            <View style={styles.rowBetween}>
              <View style={styles.planInfo}>
                <Text style={styles.planName}>{plan.name}</Text>
                <Text style={styles.meta}>Mã gói: {plan.code}</Text>
              </View>
              <Text style={styles.price}>{vnd.format(plan.priceVnd)} đ</Text>
            </View>
            {plan.description ? <Text style={typography.body}>{plan.description}</Text> : null}
            <Text style={styles.meta}>
              Thời hạn: {plan.durationDays} ngày · Chi nhánh: {plan.branchLimit} · Nhân viên: {plan.staffLimit} · Suất/ngày: {plan.offerLimitPerDay}
            </Text>
            <Button
              label="Chọn gói & nộp minh chứng"
              onPress={() =>
                navigation.navigate('SubmitSubscriptionPayment', {
                  merchantId,
                  plan,
                })
              }
            />
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.sm},
  rowBetween: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm},
  planInfo: {flex: 1, gap: 2},
  planName: {color: colors.text, fontSize: 17, fontWeight: '800'},
  price: {color: colors.primary, fontSize: 16, fontWeight: '800'},
  metaGroup: {gap: 4},
  meta: {color: colors.muted, fontSize: 13},
});

