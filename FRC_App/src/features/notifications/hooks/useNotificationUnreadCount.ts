import {useQuery} from '@tanstack/react-query';
import {currentApiSession} from '../../../shared/api/client';
import {useSession} from '../../../shared/session/session-store';
import {notificationsApi} from '../api/notifications-api';

export const notificationKeys = (userId: string | undefined, session: number | undefined) =>
  ['notifications', userId, session] as const;

export function useNotificationSession() {
  const user = useSession(state => state.user);
  const session = currentApiSession();
  const userId = user?.status === 'ACTIVE' && user.emailVerifiedAt ? user.id : undefined;
  return {userId, session, queryKey: notificationKeys(userId, session)};
}

export function useNotificationUnreadCount() {
  const {userId, session, queryKey} = useNotificationSession();
  return useQuery({
    queryKey: [...queryKey, 'unread-count'],
    enabled: Boolean(userId),
    queryFn: ({signal}) => notificationsApi.unreadCount(session, signal),
    select: result => result.unreadCount,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    refetchInterval: 30_000,
  });
}
