import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, Screen, StatusBadge, typography} from '../../../shared/ui/components';
import {merchantApi, merchantKeys} from '../api/merchant-api';

type Props = NativeStackScreenProps<RootParamList, 'StaffInvitation'>;

export function StaffInvitationScreen({navigation, route}: Props) {
  const token = route.params?.token;
  const user = useSession(state => state.user);
  const reloadUser = useSession(state => state.reloadUser);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [acceptedRole, setAcceptedRole] = useState<string>();

  if (!token) {
    return (
      <Screen>
        <EmptyState
          title="Thiếu mã lời mời"
          message="Liên kết lời mời nhân viên không chứa mã xác nhận."
          actionLabel="Về Khám phá"
          onAction={() => navigation.popTo('Main', {screen: 'Explore'})}
        />
      </Screen>
    );
  }

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để nhận lời mời"
          message="Vui lòng đăng nhập bằng đúng email được mời để tham gia quản lý cửa hàng."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  async function accept() {
    if (busy || !token) return;
    setError('');
    setBusy(true);
    const owner = currentApiSession();
    try {
      const membership = await merchantApi.acceptInvitation(token);
      assertApiSession(owner);
      await reloadUser();
      await queryClient.invalidateQueries({queryKey: merchantKeys(user!.id).all});
      setAcceptedRole(membership.role);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen style={styles.container}>
      <Card style={styles.card}>
        <StatusBadge label="Lời mời nhân viên" />
        <Text style={typography.section}>Tham gia đơn vị kinh doanh</Text>
        <Text style={typography.body}>
          Tài khoản hiện tại: {user.email}
        </Text>
        {acceptedRole ? (
          <View style={styles.successBox}>
            <Text style={styles.successText}>
              Bạn đã tham gia với vai trò {acceptedRole}.
            </Text>
            <Button
              label="Mở quản lý cửa hàng"
              onPress={() => navigation.replace('Merchant')}
            />
          </View>
        ) : (
          <>
            {error ? (
              <Text accessibilityLiveRegion="polite" style={styles.errorText}>
                {error}
              </Text>
            ) : null}
            <Button label="Chấp nhận lời mời" onPress={accept} busy={busy} />
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.md},
  successBox: {gap: spacing.sm},
  successText: {color: colors.primary, fontWeight: '700', fontSize: 15},
  errorText: {color: colors.danger, fontSize: 14},
});
