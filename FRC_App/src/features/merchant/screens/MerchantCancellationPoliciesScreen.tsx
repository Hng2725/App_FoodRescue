import {useState} from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  typography,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  cancellationPoliciesPath,
  updateStoreCancellationPolicy,
  type StoreCancellationPolicies,
  type StoreCancellationPolicy,
} from '../api/cancellation-policy-api';
import {
  AntClockCircleFilled,
  AntEditOutlined,
  AntProfileFilled,
  AntShopFilled,
} from '../components/MerchantAntIcons';

const maximumCutoff = 1440;
const policiesKey = (userId: string) =>
  ['merchant', userId, 'store-cancellation-policies'] as const;
const ownerRequired = 'Chỉ chủ sở hữu cửa hàng mới có thể chỉnh hạn hủy đơn.';

function EditPolicy({
  store,
  userId,
  onClose,
  onSaved,
}: {
  store: StoreCancellationPolicy;
  userId: string;
  onClose(): void;
  onSaved(policy: StoreCancellationPolicy): void;
}) {
  const [draft, setDraft] = useState(String(store.cutoffMinutes));
  const [submitted, setSubmitted] = useState(false);
  const client = useQueryClient();
  const queryKey = policiesKey(userId);
  const cutoffMinutes = Number(draft);
  const valid =
    /^\d+$/.test(draft.trim()) &&
    Number.isInteger(cutoffMinutes) &&
    cutoffMinutes <= maximumCutoff;
  const mutation = useMutation({
    mutationFn: ({minutes, generation}: {minutes: number; generation?: number}) =>
      updateStoreCancellationPolicy(store.storeId, minutes, generation),
    onSuccess: async (saved, {generation}) => {
      assertApiSession(generation);
      await client.cancelQueries({queryKey});
      assertApiSession(generation);
      client.setQueryData<StoreCancellationPolicies>(
        queryKey,
        previous =>
          previous && {
            items: previous.items.map(policy =>
              policy.storeId === saved.storeId ? saved : policy,
            ),
          },
      );
      onSaved(saved);
    },
  });
  function save() {
    setSubmitted(true);
    if (valid) mutation.mutate({minutes: cutoffMinutes, generation: currentApiSession()});
  }
  function close() {
    if (!mutation.isPending) onClose();
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.dialogContent}>
            <Text accessibilityRole="header" style={typography.section}>
              {store.storeName}
            </Text>
            <FormField
              label="Số phút trước giờ nhận"
              error={
                submitted && !valid
                  ? `Nhập số nguyên từ 0 đến ${maximumCutoff}.`
                  : undefined
              }>
              <FormField.Label />
              <FormField.Control
                value={draft}
                onChangeText={setDraft}
                keyboardType="number-pad"
                editable={!mutation.isPending}
              />
              <FormField.Error />
            </FormField>
            <Text style={typography.body}>
              Với 0 phút, người mua có thể hủy đến giờ bắt đầu nhận.
            </Text>
            {mutation.isError ? (
              <Text accessibilityLiveRegion="polite" style={styles.error}>
                {errorMessage(mutation.error)}
              </Text>
            ) : null}
            <View style={styles.actions}>
              <Button label="Hủy" variant="plain" onPress={close} disabled={mutation.isPending} />
              <Button
                label="Lưu thay đổi"
                onPress={save}
                busy={mutation.isPending}
                disabled={valid && cutoffMinutes === store.cutoffMinutes}
              />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function PolicyList({
  userId,
  onOpenOrders,
}: {
  userId: string;
  onOpenOrders?(storeId: string): void;
}) {
  const query = useApiResource<StoreCancellationPolicies>(
    policiesKey(userId),
    cancellationPoliciesPath,
  );
  const [selectedId, setSelectedId] = useState<string>();
  const [notice, setNotice] = useState('');
  const {bottom} = useSafeAreaInsets();
  const errorStatus = query.error instanceof ApiError ? query.error.status : undefined;
  const denied = errorStatus === 403;
  const policies = denied || errorStatus === 401 ? [] : query.data?.items ?? [];
  const selected = policies.find(policy => policy.storeId === selectedId);
  function refresh() {
    query.refetch();
  }

  return (
    <Screen scroll={false} padding={false}>
      <FlatList
        data={policies}
        keyExtractor={policy => policy.storeId}
        contentContainerStyle={[styles.list, {paddingBottom: bottom + spacing.xl}]}
        refreshing={query.isRefetching}
        onRefresh={refresh}
        ListHeaderComponent={
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={styles.headingTitle}>
              Hạn người mua được hủy đơn
            </Text>
            <Text style={styles.headingDesc}>
              Chọn số phút trước giờ bắt đầu nhận mà người mua còn có thể hủy đơn. Thay đổi áp dụng cho đơn mới.
            </Text>
            {notice && !denied ? (
              <Text accessibilityLiveRegion="polite" style={styles.success}>
                {notice}
              </Text>
            ) : null}
            {query.isError && policies.length > 0 ? (
              <ErrorState
                title="Chưa cập nhật được chi nhánh"
                message={errorMessage(query.error)}
                actionLabel="Thử lại"
                onAction={refresh}
              />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          query.isPending ? (
            <LoadingState label="Đang tải chi nhánh…" />
          ) : denied ? (
            <ErrorState title="Bạn chưa có quyền chỉnh hạn hủy đơn" message={ownerRequired} />
          ) : query.isError ? (
            <ErrorState
              title="Chưa tải được chi nhánh"
              message={errorMessage(query.error)}
              actionLabel="Thử lại"
              onAction={refresh}
            />
          ) : (
            <EmptyState title="Chưa có chi nhánh" />
          )
        }
        renderItem={({item}) => (
          <View style={styles.policyCard}>
            <View style={styles.store}>
              <AntShopFilled size={18} color={colors.primary} />
              <View style={styles.storeName}>
                <Text accessibilityRole="header" style={styles.title}>
                  {item.storeName}
                </Text>
                <Text style={styles.merchantName}>{item.merchantName}</Text>
              </View>
            </View>

            <View style={styles.cutoffRow}>
              <AntClockCircleFilled size={15} color={colors.muted} />
              <Text style={styles.minutes}>{item.cutoffMinutes} phút trước giờ nhận</Text>
            </View>

            <View style={styles.policyActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Chỉnh sửa"
                onPress={() => {
                  setNotice('');
                  setSelectedId(item.storeId);
                }}
                style={({pressed}) => [styles.editBtn, pressed && styles.pressed]}>
                <AntEditOutlined size={14} color={colors.primary} />
                <Text style={styles.editBtnText}>Chỉnh sửa</Text>
              </Pressable>

              {onOpenOrders ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Xem đơn chi nhánh"
                  onPress={() => onOpenOrders(item.storeId)}
                  style={({pressed}) => [styles.ordersBtn, pressed && styles.pressed]}>
                  <AntProfileFilled size={14} color={colors.muted} />
                  <Text style={styles.ordersBtnText}>Xem đơn chi nhánh</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        )}
      />
      {selected ? (
        <EditPolicy
          key={selected.storeId}
          store={selected}
          userId={userId}
          onClose={() => setSelectedId(undefined)}
          onSaved={saved => {
            setNotice(`Đã lưu hạn hủy đơn cho ${saved.storeName}.`);
            setSelectedId(undefined);
          }}
        />
      ) : null}
    </Screen>
  );
}

export function MerchantCancellationPoliciesScreen({
  onLogin,
  onOpenOrders,
}: {
  onLogin(): void;
  onOpenOrders?(storeId: string): void;
}) {
  const user = useSession(state => state.user);
  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để quản lý chi nhánh"
          actionLabel="Đăng nhập"
          onAction={onLogin}
        />
      </Screen>
    );
  }
  if (!user.roles.includes('MERCHANT')) {
    return (
      <Screen>
        <ErrorState title="Bạn chưa có quyền chỉnh hạn hủy đơn" message={ownerRequired} />
      </Screen>
    );
  }
  return <PolicyList key={user.id} userId={user.id} onOpenOrders={onOpenOrders} />;
}

const styles = StyleSheet.create({
  pressed: {opacity: 0.7},
  list: {gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.lg},
  heading: {gap: spacing.xs},
  headingTitle: {color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.2},
  headingDesc: {color: colors.muted, fontSize: 13, lineHeight: 20},

  policyCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.medium,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  store: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  storeName: {flex: 1, gap: 2},
  title: {color: colors.text, fontSize: 16, fontWeight: '700'},
  merchantName: {color: colors.muted, fontSize: 13},
  cutoffRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.xs},
  minutes: {color: colors.primary, fontSize: 15, fontWeight: '700'},

  policyActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: radii.small,
    backgroundColor: colors.tint,
  },
  editBtnText: {color: colors.primary, fontSize: 13, fontWeight: '700'},
  ordersBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: radii.small,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  ordersBtnText: {color: colors.text, fontSize: 13, fontWeight: '600'},

  error: {color: colors.danger, fontSize: 14, lineHeight: 20},
  success: {color: colors.success, fontSize: 14, fontWeight: '600', lineHeight: 20},
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(21, 45, 66, 0.48)',
    padding: spacing.lg,
  },
  dialog: {
    width: '100%',
    maxWidth: 440,
    maxHeight: '94%',
    backgroundColor: colors.surface,
    borderRadius: radii.medium,
  },
  dialogContent: {gap: spacing.lg, padding: spacing.lg},
  actions: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm},
});
