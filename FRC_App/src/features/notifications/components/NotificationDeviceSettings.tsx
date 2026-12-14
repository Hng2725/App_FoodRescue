import {useEffect, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {errorMessage} from '../../../shared/api/envelope';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button} from '../../../shared/ui/components';
import {notificationDeviceEnabled, setNotificationDeviceEnabled} from '../device-registration';
import {configuredMessaging} from '../firebase-messaging';
import {useNotificationSession} from '../hooks/useNotificationUnreadCount';

export function NotificationDeviceSettings() {
  const {userId, session} = useNotificationSession();
  const [enabled, setEnabled] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const available = Boolean(configuredMessaging());

  useEffect(() => {
    if (!available || !userId) return;
    let active = true;
    notificationDeviceEnabled(userId).then(value => {
      if (active) setEnabled(value);
    }).catch(reason => {
      if (active) {
        setEnabled(false);
        setError(errorMessage(reason));
      }
    });
    return () => {active = false;};
  }, [available, userId]);

  if (!userId || enabled === undefined || !available) return null;
  const owner = userId;

  async function toggle() {
    setBusy(true);
    setError(undefined);
    try {
      const value = await setNotificationDeviceEnabled(owner, session, !enabled);
      if (!enabled && !value) setError('Thiết bị chưa cấp quyền hiển thị thông báo.');
      setEnabled(value);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setBusy(false);
    }
  }

  return <View style={styles.container}>
    <Button variant="secondary" label={enabled ? 'Tắt thông báo trên thiết bị' : 'Bật thông báo trên thiết bị'}
      busy={busy} onPress={toggle} />
    {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  container: {gap: spacing.xs, paddingBottom: spacing.sm},
  error: {color: colors.danger, fontSize: 14},
});
