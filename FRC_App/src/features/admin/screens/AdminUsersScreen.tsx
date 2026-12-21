import {useState} from 'react';
import {FlatList, KeyboardAvoidingView, Modal, Platform, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery, useMutation, useQueryClient, type InfiniteData} from '@tanstack/react-query';
import {errorMessage} from '../../../shared/api/envelope';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, EmptyState, LoadingState} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {adminApi, adminKeys, type AdminUser, type AdminUsers, type UserAction} from '../api/admin-api';
import {
  AdminLoadError, AdminLoadMore, AdminSectionTitle, adminStyles, roleLabels, statusLabels, useAdminListPadding,
} from '../components/admin-shared';

type StatusChange = {account: AdminUser; action: UserAction};

function StatusDialog({account, action, userId, onClose, onComplete}: StatusChange & {
  userId: string; onClose(): void; onComplete(message: string): void;
}) {
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const client = useQueryClient();
  const keys = adminKeys(userId);
  const suspend = action === 'SUSPEND';
  const change = useMutation({
    mutationFn: () => adminApi.changeUserStatus(account.id, {action, reason: reason.trim()}),
    onSuccess: async updated => {
      client.setQueryData<InfiniteData<AdminUsers>>(keys.users, previous => previous && ({
        ...previous,
        pages: previous.pages.map(page => ({
          ...page,
          items: page.items.map(item => item.id === updated.id ? updated : item),
        })),
      }));
      onComplete(`Đã cập nhật trạng thái của ${account.displayName}.`);
      await Promise.all([
        client.invalidateQueries({queryKey: keys.users}),
        client.invalidateQueries({queryKey: keys.audit}),
      ]);
    },
  });
  const invalid = submitted && reason.trim().length === 0;
  const cancel = () => {if (!change.isPending) onClose();};
  function confirm() {
    setSubmitted(true);
    if (reason.trim()) change.mutate();
  }

  return (
    <Modal transparent animationType="fade" onRequestClose={cancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.dialog}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.dialogContent}>
            <AdminSectionTitle>{suspend ? 'Đình chỉ tài khoản' : 'Kích hoạt lại tài khoản'}</AdminSectionTitle>
            <View style={styles.account}>
              <Text style={adminStyles.title}>{account.displayName}</Text>
              <Text style={adminStyles.supporting}>{account.email}</Text>
            </View>
            <Text style={adminStyles.supporting}>{suspend
              ? 'Tài khoản sẽ bị đăng xuất trên mọi thiết bị.'
              : 'Tài khoản đã xác minh email có thể đăng nhập lại.'}</Text>
            <FormField label="Lý do thay đổi" error={invalid ? 'Nhập lý do trước khi xác nhận.' : undefined}>
              <FormField.Label />
              <FormField.Control value={reason} onChangeText={setReason} editable={!change.isPending} maxLength={500} multiline />
              <FormField.Error />
            </FormField>
            {change.isError ? (
              <Text accessibilityLiveRegion="polite" style={adminStyles.error}>{errorMessage(change.error)}</Text>
            ) : null}
            <View style={adminStyles.actions}>
              <Button label="Hủy" variant="plain" onPress={cancel} disabled={change.isPending} />
              <Button label={suspend ? 'Xác nhận đình chỉ' : 'Xác nhận kích hoạt'} onPress={confirm} busy={change.isPending} />
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function UserRow({account, onChange}: {account: AdminUser; onChange(change: StatusChange): void}) {
  const suspend = account.status === 'ACTIVE' || account.status === 'PENDING';
  const action = suspend ? 'SUSPEND' : 'REACTIVATE';
  return (
    <View style={styles.userRow}>
      <View style={styles.account}>
        <Text style={adminStyles.title}>{account.displayName}</Text>
        <Text style={adminStyles.supporting}>{account.email}</Text>
        {account.roles.length > 0 ? (
          <Text style={adminStyles.caption}>{account.roles.map(({role}) => roleLabels[role]).join(' · ')}</Text>
        ) : null}
      </View>
      <View style={styles.userActions}>
        <Text style={[styles.status, styles[account.status]]}>{statusLabels[account.status]}</Text>
        {account.status === 'DELETED' ? null : (
          <Button label={suspend ? 'Đình chỉ' : 'Kích hoạt lại'} variant="plain" onPress={() => onChange({account, action})} />
        )}
      </View>
    </View>
  );
}

export function AdminUsersScreen({userId}: {userId: string}) {
  const [selected, setSelected] = useState<StatusChange>();
  const [notice, setNotice] = useState('');
  const users = useInfiniteQuery({
    queryKey: adminKeys(userId).users,
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => adminApi.users(pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
  });
  const padding = useAdminListPadding();
  const items = users.data?.pages.flatMap(page => page.items) ?? [];
  return (
    <>
      <FlatList data={items} keyExtractor={account => account.id} contentContainerStyle={[adminStyles.list, padding]}
        refreshing={users.isRefetching} onRefresh={() => {users.refetch();}}
        ListHeaderComponent={<View style={styles.account}>
          <AdminSectionTitle>Quản lý tài khoản</AdminSectionTitle>
          {notice ? <Text accessibilityLiveRegion="polite" style={adminStyles.success}>{notice}</Text> : null}
          {users.isRefetchError ? <AdminLoadError title="Chưa cập nhật được tài khoản" error={users.error} onRetry={() => {users.refetch();}} /> : null}
        </View>}
        ListEmptyComponent={users.isPending ? <LoadingState />
          : users.isError ? <AdminLoadError title="Chưa tải được tài khoản" error={users.error} onRetry={() => {users.refetch();}} />
            : <EmptyState title="Chưa có tài khoản" />}
        ListFooterComponent={users.hasNextPage ? <AdminLoadMore failed={users.isFetchNextPageError}
          busy={users.isFetchingNextPage} onLoad={() => {users.fetchNextPage();}} /> : undefined}
        renderItem={({item}) => <UserRow account={item} onChange={change => {setNotice(''); setSelected(change);}} />} />
      {selected ? (
        <StatusDialog {...selected} userId={userId} onClose={() => setSelected(undefined)}
          onComplete={message => {setNotice(message); setSelected(undefined);}} />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  userRow: {
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium,
    paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.sm,
  },
  account: {gap: spacing.xs},
  userActions: {flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between'},
  status: {fontSize: 13, fontWeight: '700', padding: spacing.sm, borderRadius: radii.small},
  ACTIVE: {color: colors.success, backgroundColor: colors.successSurface},
  PENDING: {color: colors.warning, backgroundColor: colors.warningSurface},
  SUSPENDED: {color: colors.danger, backgroundColor: colors.dangerSurface},
  DELETED: {color: colors.muted, backgroundColor: colors.background},
  overlay: {
    flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(21, 45, 66, 0.48)', padding: spacing.lg,
  },
  dialog: {width: '100%', maxWidth: 440, maxHeight: '94%', backgroundColor: colors.surface, borderRadius: radii.medium},
  dialogContent: {padding: spacing.lg, gap: spacing.lg},
});
