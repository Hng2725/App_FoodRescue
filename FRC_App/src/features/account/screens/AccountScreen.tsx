import {useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import type {LucideIcon} from 'lucide-react-native';
import BadgeCheck from '@frc-icons/badge-check';
import LogOut from '@frc-icons/log-out';
import Mail from '@frc-icons/mail';
import Pencil from '@frc-icons/pencil';
import Phone from '@frc-icons/phone';
import type {RootParamList} from '../../../app/navigation/route-types';
import {currentApiSession} from '../../../shared/api/client';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {pickAndUpload} from '../../../shared/files/upload-file';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../../shared/ui/components';
import {updateProfile, useProfile, type Profile} from '../api/account-api';
import {ProfileAvatar} from '../components/ProfileAvatar';

function ContactRow({label, value, Icon}: {label: string; value?: string | null; Icon: LucideIcon}) {
  return <View style={styles.contactRow}>
    <View style={styles.contactIcon}><Icon size={18} color={colors.primary} /></View>
    <View style={styles.details}>
      <Text style={styles.contactLabel}>{label}</Text>
      <Text style={value ? styles.contactValue : styles.contactLabel}>{value || 'Chưa cập nhật'}</Text>
    </View>
  </View>;
}

function ProfileOverview({profile, onEdit}: {profile: Profile; onEdit(): void}) {
  const changing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{error: boolean; text: string}>();

  async function changeAvatar() {
    if (changing.current) return;
    changing.current = true;
    setBusy(true);
    setNotice(undefined);
    const owner = currentApiSession();
    try {
      const file = await pickAndUpload('AVATAR');
      if (!file) return;
      await updateProfile(profile.id, {avatarFileId: file.id}, owner);
      setNotice({error: false, text: 'Đã đổi ảnh đại diện.'});
    } catch (failure) {
      const sizeLimit = failure instanceof ApiError && failure.code === 'FILE_TOO_LARGE';
      setNotice({error: true, text: sizeLimit ? 'Ảnh đại diện cần có dung lượng tối đa 2 MB.' : errorMessage(failure)});
    } finally {
      changing.current = false;
      setBusy(false);
    }
  }

  return <>
    <Card style={styles.profileCard}>
      <View style={styles.profileRow}>
        <ProfileAvatar profile={profile} busy={busy} onChange={changeAvatar} />
        <View style={styles.details}>
          <Text accessibilityRole="header" style={typography.section}>{profile.displayName}</Text>
          {profile.emailVerifiedAt && <View style={styles.verified}>
            <BadgeCheck size={16} color={colors.success} />
            <Text style={styles.verifiedText}>Email đã xác minh</Text>
          </View>}
        </View>
      </View>
      {notice && <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.verifiedText}>
        {notice.text}
      </Text>}
      <Button label="Chỉnh sửa hồ sơ" variant="secondary" icon={<Pencil size={16} color={colors.primary} />}
        onPress={onEdit} disabled={busy} />
    </Card>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionHeading}>Thông tin liên hệ</Text>
      <Card style={styles.contacts}>
        <ContactRow label="Email" value={profile.email} Icon={Mail} />
        <View style={styles.divider} />
        <ContactRow label="Số điện thoại" value={profile.phone?.trim()} Icon={Phone} />
      </Card>
    </View>
  </>;
}

export function AccountScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const user = useSession(state => state.user);
  const logout = useSession(state => state.logout);
  const profile = useProfile(user?.id);

  if (!user) return <Screen style={styles.content}>
    <EmptyState title="Tài khoản của bạn" message="Đăng nhập để đặt phần ăn và theo dõi đơn."
      actionLabel="Đăng nhập" onAction={() => navigation.navigate('Login')} />
    <Button label="Tạo tài khoản" variant="secondary" onPress={() => navigation.navigate('Register')} />
  </Screen>;

  return <Screen style={styles.content}>
    {profile.data ? <ProfileOverview key={user.id} profile={profile.data.user} onEdit={() => navigation.navigate('EditProfile')} />
      : profile.isPending ? <LoadingState label="Đang tải hồ sơ…" />
        : <ErrorState title="Chưa tải được hồ sơ" message={errorMessage(profile.error)}
          actionLabel="Thử lại" onAction={() => {profile.refetch();}} />}
    <Card style={styles.logout}>
      <Button label="Đăng xuất" variant="destructive" icon={<LogOut size={18} color={colors.danger} />}
        onPress={() => {logout().catch(() => undefined);}} />
    </Card>
  </Screen>;
}

const styles = StyleSheet.create({
  content: {gap: spacing.lg},
  profileCard: {gap: spacing.lg, borderRadius: radii.large},
  profileRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  details: {flex: 1, gap: 4},
  verified: {flexDirection: 'row', alignItems: 'center', gap: 5},
  verifiedText: {color: colors.success, fontSize: 13, flexShrink: 1},
  section: {gap: spacing.sm},
  sectionHeading: {color: colors.text, fontWeight: '700', fontSize: 16},
  contacts: {borderRadius: radii.large, paddingVertical: 0},
  contactRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md},
  contactIcon: {
    width: 36, height: 36, borderRadius: 12, backgroundColor: colors.tint,
    alignItems: 'center', justifyContent: 'center',
  },
  contactLabel: {color: colors.muted, fontSize: 13},
  contactValue: {color: colors.text, fontSize: 15, fontWeight: '600'},
  divider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 48},
  logout: {padding: 0, borderRadius: radii.large},
  error: {color: colors.danger, fontSize: 13},
});
