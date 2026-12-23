import {useMemo, useState} from 'react';
import {FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery, useMutation, useQueryClient, type InfiniteData} from '@tanstack/react-query';
import {errorMessage} from '../../../shared/api/envelope';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, EmptyState, LoadingState} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {adminApi, adminKeys, type AdminUser, type AdminUsers, type UserAction} from '../api/admin-api';
import {
  AdminLoadError, AdminLoadMore, AdminSectionTitle, adminStyles, roleLabels, statusLabels, useAdminListPadding,
} from '../components/admin-shared';

type StatusChange = {account: AdminUser; action: UserAction};
type StatusFilter = 'ALL' | 'ACTIVE' | 'SUSPENDED' | 'PENDING';

const STATUS_FILTERS: readonly {key: StatusFilter; label: string}[] = [
  {key: 'ALL', label: 'Tất cả'},
  {key: 'ACTIVE', label: 'Hoạt động'},
  {key: 'SUSPENDED', label: 'Bị đình chỉ'},
  {key: 'PENDING', label: 'Chờ xác minh'},
];

const STATUS_DOT: Record<AdminUser['status'], string> = {
  ACTIVE: colors.success,
  PENDING: colors.notification,
  SUSPENDED: colors.danger,
  DELETED: colors.muted,
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
            <View style={styles.dialogUser}>
              <Text style={styles.userName}>{account.displayName}</Text>
              <Text style={styles.userEmail}>{account.email}</Text>
            </View>
            <Text style={adminStyles.supporting}>
              {suspend
                ? 'Tài khoản sẽ bị đăng xuất trên mọi thiết bị.'
                : 'Tài khoản đã xác minh email có thể đăng nhập lại.'}
            </Text>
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
  const dotColor = STATUS_DOT[account.status];
  const roleText = account.roles.map(({role}) => roleLabels[role]).join(' · ');

  return (
    <View style={styles.userRow}>
      <View style={styles.avatar}>
        <Text style={styles.avatarText}>{initials(account.displayName)}</Text>
      </View>

      <View style={styles.info}>
        <Text style={styles.userName} numberOfLines={1}>{account.displayName}</Text>
        <Text style={styles.userEmail} numberOfLines={1}>{account.email}</Text>
        <View style={styles.metaRow}>
          <View style={[styles.statusDot, {backgroundColor: dotColor}]} />
          <Text style={[styles.statusText, {color: dotColor}]}>{statusLabels[account.status]}</Text>
          {roleText ? <Text style={styles.roleSep}>·</Text> : null}
          {roleText ? <Text style={styles.roleText} numberOfLines={1}>{roleText}</Text> : null}
        </View>
      </View>

      {account.status === 'DELETED' ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={suspend ? 'Đình chỉ' : 'Kích hoạt lại'}
          onPress={() => onChange({account, action})}
          hitSlop={8}
          style={({pressed}) => [styles.actionBtn, pressed && styles.pressed]}>
          <Text style={[styles.actionText, suspend ? styles.suspendText : styles.reactivateText]}>
            {suspend ? 'Đình chỉ' : 'Kích hoạt lại'}
          </Text>
        </Pressable>
      )}
    </View>
  );
}

function RowDivider() {
  return <View style={styles.divider} />;
}

export function AdminUsersScreen({userId}: {userId: string}) {
  const [selected, setSelected] = useState<StatusChange>();
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState<StatusFilter>('ALL');

  const users = useInfiniteQuery({
    queryKey: adminKeys(userId).users,
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => adminApi.users(pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
  });
  const padding = useAdminListPadding();
  const allItems = useMemo(
    () => users.data?.pages.flatMap(page => page.items) ?? [],
    [users.data],
  );
  const items = useMemo(
    () => (filter === 'ALL' ? allItems : allItems.filter(u => u.status === filter)),
    [allItems, filter],
  );

  return (
    <>
      <FlatList
        data={items}
        keyExtractor={account => account.id}
        style={styles.canvas}
        contentContainerStyle={[styles.list, padding]}
        ItemSeparatorComponent={RowDivider}
        refreshing={users.isRefetching}
        onRefresh={() => {users.refetch();}}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            <AdminSectionTitle>Quản lý tài khoản</AdminSectionTitle>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {STATUS_FILTERS.map(f => {
                const active = filter === f.key;
                return (
                  <Pressable
                    key={f.key}
                    accessibilityRole="tab"
                    accessibilityState={{selected: active}}
                    onPress={() => setFilter(f.key)}
                    style={[styles.filterChip, active && styles.filterChipActive]}>
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {notice ? (
              <Text accessibilityLiveRegion="polite" style={styles.successText}>{notice}</Text>
            ) : null}
            {users.isRefetchError ? (
              <AdminLoadError title="Chưa cập nhật được tài khoản" error={users.error} onRetry={() => {users.refetch();}} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          users.isPending ? <LoadingState />
            : users.isError ? <AdminLoadError title="Chưa tải được tài khoản" error={users.error} onRetry={() => {users.refetch();}} />
              : <EmptyState title="Chưa có tài khoản phù hợp" />
        }
        ListFooterComponent={
          users.hasNextPage ? (
            <AdminLoadMore failed={users.isFetchNextPageError} busy={users.isFetchingNextPage} onLoad={() => {users.fetchNextPage();}} />
          ) : undefined
        }
        renderItem={({item}) => (
          <UserRow account={item} onChange={change => {setNotice(''); setSelected(change);}} />
        )}
      />
      {selected ? (
        <StatusDialog
          {...selected}
          userId={userId}
          onClose={() => setSelected(undefined)}
          onComplete={message => {setNotice(message); setSelected(undefined);}}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  canvas: {backgroundColor: colors.surface},
  list: {paddingHorizontal: 18, paddingTop: 14},
  headerBlock: {gap: 12, paddingBottom: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
  filterRow: {gap: 8},
  filterChip: {
    minHeight: 38,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterChipActive: {backgroundColor: colors.tint, borderColor: colors.tint},
  filterText: {fontSize: 13, fontWeight: '500', color: colors.muted},
  filterTextActive: {color: colors.primary, fontWeight: '700'},
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
  },
  divider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 52},
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#EEF3F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {fontSize: 13, fontWeight: '700', color: colors.brand},
  info: {flex: 1, gap: 2},
  userName: {fontSize: 15, fontWeight: '700', color: colors.text},
  userEmail: {fontSize: 13, color: colors.muted},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2},
  statusDot: {width: 7, height: 7, borderRadius: 4},
  statusText: {fontSize: 12, fontWeight: '700'},
  roleSep: {fontSize: 12, color: colors.muted},
  roleText: {flex: 1, fontSize: 12, color: colors.muted},
  actionBtn: {paddingHorizontal: 6, paddingVertical: 8},
  pressed: {opacity: 0.6},
  actionText: {fontSize: 13, fontWeight: '700'},
  suspendText: {color: colors.danger},
  reactivateText: {color: colors.primary},
  successText: {color: colors.success, fontSize: 13, fontWeight: '600'},
  dialogUser: {gap: 2, backgroundColor: colors.background, borderRadius: 10, padding: 12},
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(21, 45, 66, 0.48)',
    padding: spacing.lg,
  },
  dialog: {width: '100%', maxWidth: 440, maxHeight: '94%', backgroundColor: colors.surface, borderRadius: 14},
  dialogContent: {padding: spacing.lg, gap: spacing.md},
});
