import {useState} from 'react';
import {FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Store from '@frc-icons/store';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  cancellationPoliciesPath, updateStoreCancellationPolicy, type StoreCancellationPolicies, type StoreCancellationPolicy,
} from '../api/cancellation-policy-api';

const maximumCutoff = 1440;
const policiesKey = (userId: string) => ['merchant', userId, 'store-cancellation-policies'] as const;
const ownerRequired = 'Chỉ chủ sở hữu cửa hàng mới có thể chỉnh hạn hủy đơn.';

function EditPolicy({store, userId, onClose, onSaved}: {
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
  const valid = /^\d+$/.test(draft.trim()) && Number.isInteger(cutoffMinutes) && cutoffMinutes <= maximumCutoff;
  const mutation = useMutation({
    mutationFn: ({minutes, generation}: {minutes: number; generation?: number}) =>
      updateStoreCancellationPolicy(store.storeId, minutes, generation),
    onSuccess: async (saved, {generation}) => {
      assertApiSession(generation);
      await client.cancelQueries({queryKey});
      assertApiSession(generation);
      client.setQueryData<StoreCancellationPolicies>(queryKey, previous => previous && ({
        items: previous.items.map(policy => policy.storeId === saved.storeId ? saved : policy),
      }));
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
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.dialogContent}>
            <Text accessibilityRole="header" style={typography.section}>{store.storeName}</Text>
            <FormField label="Số phút trước giờ nhận" error={submitted && !valid
              ? `Nhập số nguyên từ 0 đến ${maximumCutoff}.` : undefined}>
              <FormField.Label />
              <FormField.Control value={draft} onChangeText={setDraft} keyboardType="number-pad" editable={!mutation.isPending} />
              <FormField.Error />
            </FormField>
            <Text style={typography.body}>Với 0 phút, người mua có thể hủy đến giờ bắt đầu nhận.</Text>
            {mutation.isError ? (
              <Text accessibilityLiveRegion="polite" style={styles.error}>{errorMessage(mutation.error)}</Text>
            ) : null}
            <View style={styles.actions}>
              <Button label="Hủy" variant="plain" onPress={close} disabled={mutation.isPending} />
              <Button label="Lưu thay đổi" onPress={save} busy={mutation.isPending}
                disabled={valid && cutoffMinutes === store.cutoffMinutes} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function PolicyList({userId, onOpenOrders}: {userId: string; onOpenOrders?(storeId: string): void}) {
  const query = useApiResource<StoreCancellationPolicies>(policiesKey(userId), cancellationPoliciesPath);
  const [selectedId, setSelectedId] = useState<string>();
  const [notice, setNotice] = useState('');
  const {bottom} = useSafeAreaInsets();
  const errorStatus = query.error instanceof ApiError ? query.error.status : undefined;
  const denied = errorStatus === 403;
  const policies = denied || errorStatus === 401 ? [] : query.data?.items ?? [];
  const selected = policies.find(policy => policy.storeId === selectedId);
  function refresh() {query.refetch();}

  return (
    <Screen scroll={false} padding={false}>
      <FlatList data={policies} keyExtractor={policy => policy.storeId}
        contentContainerStyle={[styles.list, {paddingBottom: bottom + spacing.xl}]}
        refreshing={query.isRefetching} onRefresh={refresh}
        ListHeaderComponent={
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={typography.section}>Hạn người mua được hủy đơn</Text>
            <Text style={typography.body}>
              Chọn số phút trước giờ bắt đầu nhận mà người mua còn có thể hủy đơn. Thay đổi áp dụng cho đơn mới.
            </Text>
            {notice && !denied ? <Text accessibilityLiveRegion="polite" style={styles.success}>{notice}</Text> : null}
            {query.isError && policies.length > 0 ? (
              <ErrorState title="Chưa cập nhật được chi nhánh" message={errorMessage(query.error)} actionLabel="Thử lại" onAction={refresh} />
            ) : null}
          </View>
        }
        ListEmptyComponent={query.isPending ? <LoadingState label="Đang tải chi nhánh…" />
          : denied ? <ErrorState title="Bạn chưa có quyền chỉnh hạn hủy đơn" message={ownerRequired} />
            : query.isError ? <ErrorState title="Chưa tải được chi nhánh" message={errorMessage(query.error)} actionLabel="Thử lại" onAction={refresh} />
              : <EmptyState title="Chưa có chi nhánh" />}
        renderItem={({item}) => (
          <Card style={styles.policy}>
            <View style={styles.store}>
              <Store size={21} color={colors.primary} />
              <View style={styles.storeName}>
                <Text accessibilityRole="header" style={styles.title}>{item.storeName}</Text>
                <Text style={typography.body}>{item.merchantName}</Text>
              </View>
            </View>
            <View style={styles.policyFooter}>
              <Text style={styles.minutes}>{item.cutoffMinutes} phút trước giờ nhận</Text>
              <Button label="Chỉnh sửa" variant="secondary" onPress={() => {setNotice(''); setSelectedId(item.storeId);}} />
            </View>
            {onOpenOrders ? <Button label="Xem đơn chi nhánh" variant="plain" onPress={() => onOpenOrders(item.storeId)} /> : null}
          </Card>
        )} />
      {selected ? (
        <EditPolicy key={selected.storeId} store={selected} userId={userId} onClose={() => setSelectedId(undefined)}
          onSaved={saved => {setNotice(`Đã lưu hạn hủy đơn cho ${saved.storeName}.`); setSelectedId(undefined);}} />
      ) : null}
    </Screen>
  );
}

export function MerchantCancellationPoliciesScreen({onLogin, onOpenOrders}: {onLogin(): void; onOpenOrders?(storeId: string): void}) {
  const user = useSession(state => state.user);
  if (!user) return <Screen><EmptyState title="Đăng nhập để quản lý chi nhánh" actionLabel="Đăng nhập" onAction={onLogin} /></Screen>;
  if (!user.roles.includes('MERCHANT')) {
    return <Screen><ErrorState title="Bạn chưa có quyền chỉnh hạn hủy đơn" message={ownerRequired} /></Screen>;
  }
  return <PolicyList key={user.id} userId={user.id} onOpenOrders={onOpenOrders} />;
}

const styles = StyleSheet.create({
  list: {gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.lg},
  heading: {gap: spacing.sm},
  policy: {gap: spacing.md},
  store: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  storeName: {flex: 1},
  title: {color: colors.text, fontSize: 16, fontWeight: '700'},
  policyFooter: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm},
  minutes: {color: colors.primary, fontSize: 15, fontWeight: '700'},
  error: {color: colors.danger, fontSize: 14, lineHeight: 20},
  success: {color: colors.primary, fontSize: 14, lineHeight: 20},
  overlay: {flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(21, 45, 66, 0.48)', padding: spacing.lg},
  dialog: {width: '100%', maxWidth: 440, maxHeight: '94%', backgroundColor: colors.surface, borderRadius: radii.medium},
  dialogContent: {gap: spacing.lg, padding: spacing.lg},
  actions: {flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', gap: spacing.sm},
});
