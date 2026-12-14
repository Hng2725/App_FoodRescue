import {useEffect} from 'react';
import {AppState} from 'react-native';
import {useQueryClient} from '@tanstack/react-query';
import {currentApiSession} from '../../../shared/api/client';
import {notificationDeviceEnabled, syncNotificationDevice} from '../device-registration';
import {configuredMessaging} from '../firebase-messaging';
import {notificationKeys, useNotificationSession} from './useNotificationUnreadCount';

export function useNotificationDeviceSync(onOpenInbox?: () => void) {
  const {userId, session} = useNotificationSession();
  const queryClient = useQueryClient();
  useEffect(() => {
    const firebase = configuredMessaging();
    if (!userId || !firebase) return;
    const {sdk, messaging} = firebase;
    let active = true;
    const isCurrent = () => active && currentApiSession() === session;
    const refreshInbox = () => {
      if (isCurrent()) queryClient.invalidateQueries({queryKey: notificationKeys(userId, session)});
    };
    const onTap = (message: {data?: Record<string, unknown>} | null) => {
      if (message?.data?.screen !== 'notifications') return;
      refreshInbox();
      notificationDeviceEnabled(userId).then(enabled => {
        if (enabled && isCurrent()) onOpenInbox?.();
      }).catch(() => undefined);
    };
    const sync = (token?: string) => {
      if (isCurrent()) syncNotificationDevice(userId, session, token).catch(() => undefined);
    };
    const appState = AppState.addEventListener('change', state => {if (state === 'active') sync();});
    const stopRefresh = sdk.onTokenRefresh(messaging, sync);
    const stopMessage = sdk.onMessage(messaging, refreshInbox);
    const stopOpen = sdk.onNotificationOpenedApp(messaging, onTap);
    sdk.getInitialNotification(messaging).then(onTap).catch(() => undefined);
    sync();
    return () => {
      active = false;
      appState.remove();
      stopRefresh();
      stopMessage();
      stopOpen();
    };
  }, [onOpenInbox, queryClient, session, userId]);
}
