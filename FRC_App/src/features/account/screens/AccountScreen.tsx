import {useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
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
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen} from '../../../shared/ui/components';
import {updateProfile, useProfile, type Profile} from '../api/account-api';
import {ProfileAvatar} from '../components/ProfileAvatar';

const ROLE_META: Record<string, {label: string; bg: string; text: string}> = {
  BUYER: {label: 'Người mua', bg: colors.tint, text: colors.primary},
  MERCHANT: {label: 'Cửa hàng', bg: colors.successSurface, text: colors.success},
  ADMIN: {label: 'Quản trị', bg: colors.violetSurface, text: colors.violet},
};

function ProfileOverview({profile, roles, onEdit}: {profile: Profile; roles: string[]; onEdit(): void}) {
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

  return (
    <>
      <View style={styles.profileCard}>
        <View style={styles.profileRow}>
          <ProfileAvatar profile={profile} busy={busy} onChange={changeAvatar} />
          <View style={styles.details}>
            <Text accessibilityRole="header" style={styles.nameBig}>{profile.displayName}</Text>
            {profile.emailVerifiedAt ? (
              <View style={styles.verified}>
                <BadgeCheck size={15} color={colors.success} />
                <Text style={styles.verifiedText}>Email đã xác minh</Text>
              </View>
            ) : null}
            <View style={styles.rolesRow}>
              {roles.map(role => {
                const meta = ROLE_META[role] ?? {label: role, bg: colors.background, text: colors.muted};
                return (
                  <View key={role} style={[styles.roleChip, {backgroundColor: meta.bg}]}>
                    <Text style={[styles.roleChipText, {color: meta.text}]}>{meta.label}</Text>
                  </View>
                );
              })}
            </View>
          </View>
        </View>
        {notice ? (
          <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.verifiedText}>
            {notice.text}
          </Text>
        ) : null}
        <Button
          label="Chỉnh sửa hồ sơ"
          variant="secondary"
          icon={<Pencil size={16} color={colors.primary} />}
          onPress={onEdit}
          disabled={busy}
        />
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionHeading}>Thông tin liên hệ</Text>
        <Card style={styles.contacts}>
          <View style={styles.contactRow}>
            <View style={[styles.contactIcon, styles.roseTile]}>
              <Mail size={18} color={colors.rose} />
            </View>
            <View style={styles.details}>
              <Text style={styles.contactLabel}>Email</Text>
              <Text style={styles.contactValue}>{profile.email}</Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.contactRow}>
            <View style={[styles.contactIcon, styles.amberTile]}>
              <Phone size={18} color={colors.notification} />
            </View>
            <View style={styles.details}>
              <Text style={styles.contactLabel}>Số điện thoại</Text>
              <Text style={profile.phone?.trim() ? styles.contactValue : styles.contactLabel}>
                {profile.phone?.trim() || 'Chưa cập nhật'}
              </Text>
            </View>
          </View>
        </Card>
      </View>
    </>
  );
}

export function AccountScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const user = useSession(state => state.user);
  const logout = useSession(state => state.logout);
  const profile = useProfile(user?.id);

  if (!user) {
    return (
      <Screen style={styles.content}>
        <EmptyState
          title="Tài khoản của bạn"
          message="Đăng nhập để đặt phần ăn và theo dõi đơn."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
        <Button label="Tạo tài khoản" variant="secondary" onPress={() => navigation.navigate('Register')} />
      </Screen>
    );
  }

  return (
    <Screen style={styles.content}>
      {profile.data ? (
        <ProfileOverview
          key={user.id}
          profile={profile.data.user}
          roles={user.roles}
          onEdit={() => navigation.navigate('EditProfile')}
        />
      ) : profile.isPending ? (
        <LoadingState label="Đang tải hồ sơ…" />
      ) : (
        <ErrorState
          title="Chưa tải được hồ sơ"
          message={errorMessage(profile.error)}
          actionLabel="Thử lại"
          onAction={() => {profile.refetch();}}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Đăng xuất"
        onPress={() => {logout().catch(() => undefined);}}
        style={({pressed}) => [styles.logoutBtn, pressed && styles.pressed]}>
        <LogOut size={18} color={colors.danger} />
        <Text style={styles.logoutText}>Đăng xuất</Text>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {gap: spacing.lg},
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  profileRow: {flexDirection: 'row', alignItems: 'center', gap: 14},
  details: {flex: 1, gap: 3},
  nameBig: {fontSize: 20, fontWeight: '800', color: colors.brand},
  verified: {flexDirection: 'row', alignItems: 'center', gap: 5},
  verifiedText: {color: colors.success, fontSize: 13, fontWeight: '600', flexShrink: 1},
  rolesRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4},
  roleChip: {borderRadius: radii.pill, paddingHorizontal: 9, paddingVertical: 3},
  roleChipText: {fontSize: 11, fontWeight: '800'},
  section: {gap: spacing.sm},
  sectionHeading: {color: colors.brand, fontWeight: '800', fontSize: 16},
  contacts: {borderRadius: 16, paddingVertical: 4},
  contactRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: 12},
  contactIcon: {width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  roseTile: {backgroundColor: colors.roseSurface},
  amberTile: {backgroundColor: colors.warningSurface},
  contactLabel: {color: colors.muted, fontSize: 13},
  contactValue: {color: colors.text, fontSize: 15, fontWeight: '700'},
  divider: {height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: 50},
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.dangerSurface,
    borderRadius: 14,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: '#F2C9C3',
  },
  logoutText: {color: colors.danger, fontSize: 15, fontWeight: '700'},
  pressed: {opacity: 0.72},
  error: {color: colors.danger, fontSize: 13},
});
