import {useEffect} from 'react';
import {useInfiniteQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {FlatList, Pressable, RefreshControl, StyleSheet, Text, View} from 'react-native';
import Bell from '@frc-icons/bell';
import ChevronRight from '@frc-icons/chevron-right';
import {currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, EmptyState, ErrorState, LoadingState, Screen} from '../../../shared/ui/components';
import {notificationsApi, type NotificationItem} from '../api/notifications-api';
import {NotificationDeviceSettings} from '../components/NotificationDeviceSettings';
import {useNotificationSession, useNotificationUnreadCount} from '../hooks/useNotificationUnreadCount';

const orderEventTypes = new Set(['order.created', 'order.status.updated']);
const uuid = /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i;
const dateFormat = new Intl.DateTimeFormat('vi-VN', {dateStyle: 'short', timeStyle: 'short'});

function getOrderId(item: NotificationItem) {
  const id = item.data?.orderId;
  return orderEventTypes.has(item.type) && typeof id === 'string' && uuid.test(id) ? id : undefined;
}

function NotificationRow({item, openOrder, busy, onPress}: {
  item: NotificationItem;
  openOrder: boolean;
  busy: boolean;
  onPress(): void;
}) {
  const unread = item.readAt === null;
  const timestamp = new Date(item.createdAt);
  const date = Number.isNaN(timestamp.getTime()) ? '' : dateFormat.format(timestamp);
  const actionable = unread || openOrder;
  const row = <>
    <View style={[styles.icon, unread && styles.unreadIcon]}>
      <Bell size={18} color={unread ? colors.notification : colors.muted} />
    </View>
    <View style={styles.copy}>
      <Text style={[styles.title, unread && styles.unreadTitle]}>{item.title}</Text>
      <Text style={styles.body}>{item.body}</Text>
      <View style={styles.metadata}>
        {date ? <Text style={styles.date}>{date}</Text> : null}
        {unread ? <Text style={styles.newLabel}>Chưa đọc</Text> : null}
      </View>
    </View>
    {openOrder ? <ChevronRight size={18} color={colors.muted} /> : null}
  </>;
  return actionable ? (
    <Pressable accessibilityRole="button" accessibilityLabel={[item.title, item.body, date, unread ? 'Chưa đọc' : 'Đã đọc'].filter(Boolean).join('. ')}
      accessibilityHint={openOrder ? 'Mở chi tiết đơn' : 'Đánh dấu đã đọc'}
      accessibilityState={{disabled: busy, busy}}
      disabled={busy} onPress={onPress}
      style={({pressed}) => [styles.row, unread && styles.unread, pressed && styles.pressed]}>
      {row}
    </Pressable>
  ) : <View style={styles.row}>{row}</View>;
}

export function NotificationInboxScreen({onOpenOrder}: {onOpenOrder?: (orderId: string) => void}) {
  const {userId, session, queryKey} = useNotificationSession();
  const canBuy = useSession(state => state.user?.roles.includes('BUYER'));
  const queryClient = useQueryClient();
  const unread = useNotificationUnreadCount();
  const inbox = useInfiniteQuery({
    queryKey: [...queryKey, 'inbox'],
    enabled: Boolean(userId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => notificationsApi.list(session, pageParam, signal),
    getNextPageParam: page => page.nextCursor ?? undefined,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  });
  const mark = useMutation({
    mutationFn: (id: string | undefined) => id ? notificationsApi.markRead(session, id) : notificationsApi.markAllRead(session),
    onSuccess: () => currentApiSession() === session ? queryClient.invalidateQueries({queryKey}) : undefined,
  });
  const pageUnreadCount = inbox.data?.pages[0]?.unreadCount;
  const refetchInbox = inbox.refetch;
  useEffect(() => {
    if (unread.data !== undefined && pageUnreadCount !== undefined && unread.data !== pageUnreadCount) {
      refetchInbox({cancelRefetch: false});
    }
  }, [pageUnreadCount, refetchInbox, unread.data]);

  async function open(item: NotificationItem, orderId: string | undefined) {
    if (item.readAt === null) {
      try {
        await mark.mutateAsync(item.id);
      } catch {
        return;
      }
    }
    const current = useSession.getState().user;
    if (orderId && onOpenOrder && currentApiSession() === session && current?.id === userId && current?.roles.includes('BUYER')) {
      onOpenOrder(orderId);
    }
  }

  if (!userId) return <Screen><EmptyState title="Thông báo" message="Đăng nhập để xem thông báo của bạn." /></Screen>;
  if (inbox.isPending) return <Screen><LoadingState /></Screen>;
  if (inbox.isError && !inbox.data) return <Screen><ErrorState title="Không tải được thông báo"
    message={errorMessage(inbox.error)} actionLabel="Thử lại" onAction={() => inbox.refetch()} /></Screen>;

  const items = inbox.data?.pages.flatMap(page => page.items) ?? [];
  const unreadCount = unread.data ?? inbox.data?.pages[0]?.unreadCount ?? 0;
  async function refresh() {
    await Promise.all([inbox.refetch(), unread.refetch()]);
  }

  return <Screen scroll={false} padding={false}>
    <FlatList
      data={items}
      keyExtractor={item => item.id}
      renderItem={({item}) => {
        const orderId = canBuy && onOpenOrder ? getOrderId(item) : undefined;
        return <NotificationRow item={item} openOrder={Boolean(orderId)} busy={mark.isPending}
          onPress={() => open(item, orderId)} />;
      }}
      contentContainerStyle={styles.list}
      refreshControl={<RefreshControl refreshing={inbox.isRefetching && !mark.isPending}
        onRefresh={refresh} colors={[colors.primary]} tintColor={colors.primary} />}
      ListHeaderComponent={<View style={styles.header}>
        <View style={styles.toolbar}>
          <Text accessibilityLiveRegion="polite" style={styles.counter}>{unreadCount} chưa đọc</Text>
          {(unreadCount > 0 || (mark.isPending && mark.variables === undefined)) && <Button variant="plain" label="Đọc tất cả"
            busy={mark.isPending && mark.variables === undefined} disabled={mark.isPending}
            onPress={() => mark.mutate(undefined)} />}
        </View>
        <NotificationDeviceSettings />
        {mark.error ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage(mark.error)}</Text> : null}
        {inbox.isRefetchError ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage(inbox.error)}</Text> : null}
      </View>}
      ListEmptyComponent={<EmptyState title="Chưa có thông báo" message="Cập nhật về đơn hàng và tài khoản sẽ xuất hiện tại đây." />}
      ListFooterComponent={inbox.hasNextPage || inbox.isFetchNextPageError ? <View style={styles.footer}>
        {inbox.isFetchNextPageError ? <Text accessibilityRole="alert" style={styles.error}>{errorMessage(inbox.error)}</Text> : null}
        <Button variant="secondary" label={inbox.isFetchNextPageError ? 'Thử tải lại' : 'Tải thêm thông báo'}
          busy={inbox.isFetchingNextPage} disabled={inbox.isFetching} onPress={() => inbox.fetchNextPage()} />
      </View> : undefined}
    />
  </Screen>;
}

const styles = StyleSheet.create({
  list: {paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl},
  header: {gap: spacing.xs, marginBottom: spacing.sm},
  toolbar: {minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap'},
  counter: {color: colors.primary, fontSize: 14, fontWeight: '700', marginLeft: spacing.xs},
  row: {flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md,
    minHeight: 72, marginBottom: spacing.sm, borderRadius: radii.medium,
    borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface},
  unread: {backgroundColor: colors.tint},
  pressed: {backgroundColor: colors.sky},
  icon: {width: 36, height: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, borderRadius: radii.pill},
  unreadIcon: {backgroundColor: colors.warningSurface},
  copy: {flex: 1, gap: spacing.xs},
  title: {color: colors.text, fontSize: 15, fontWeight: '600'},
  unreadTitle: {fontWeight: '800'},
  body: {color: colors.muted, fontSize: 14, lineHeight: 20},
  metadata: {gap: spacing.sm, flexDirection: 'row', flexWrap: 'wrap'},
  date: {color: colors.muted, fontSize: 12},
  newLabel: {color: colors.warning, fontSize: 12, fontWeight: '700'},
  error: {color: colors.danger, fontSize: 14, paddingVertical: spacing.xs},
  footer: {gap: spacing.sm, marginTop: spacing.sm},
});
