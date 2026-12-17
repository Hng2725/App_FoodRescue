import {useState} from 'react';
import {Image, Pressable, StyleSheet, Text, View} from 'react-native';
import Bell from '@frc-icons/bell';
import ChevronRight from '@frc-icons/chevron-right';
import Flag from '@frc-icons/flag';
import Heart from '@frc-icons/heart';
import ShieldCheck from '@frc-icons/shield-check';
import Store from '@frc-icons/store';
import UserRound from '@frc-icons/user-round';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import {useQuery} from '@tanstack/react-query';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage, validationFields} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {getDownloadUrl} from '../../../shared/files/download-file';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors} from '../../../shared/theme/tokens';
import type {ReactNode} from 'react';
import {Button, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {UploadField} from '../../../shared/ui/UploadField';
import {updateProfile, type Profile, type ProfileResponse} from '../api/account-api';

function ProfileForm({profile}: {profile: Profile}) {
  const updateUser = useSession(state => state.updateUser);
  const [name, setName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [avatarFileId, setAvatar] = useState(profile.avatarFileId);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{error: boolean; text: string}>();
  const [fieldErrors, setFieldErrors] = useState<{displayName?: string; phone?: string}>({});
  const avatar = useQuery({
    queryKey: ['account-avatar', profile.id, avatarFileId],
    enabled: Boolean(avatarFileId),
    queryFn: () => getDownloadUrl(avatarFileId!),
    retry: false,
  });

  async function save() {
    if (saving) return;
    if (name.trim().length < 2 || name.trim().length > 120) {
      setNotice({error: true, text: 'Tên hiển thị cần từ 2 đến 120 ký tự.'});
      return;
    }
    setNotice(undefined);
    setFieldErrors({});
    setSaving(true);
    const owner = currentApiSession();
    try {
      const result = await updateProfile({displayName: name.trim(), phone: phone.trim(), avatarFileId: avatarFileId ?? undefined});
      assertApiSession(owner);
      updateUser(result.user);
      queryClient.setQueryData(['account', profile.id], result);
      setNotice({error: false, text: 'Đã lưu hồ sơ.'});
    } catch (failure) {
      const fields = validationFields(failure);
      setFieldErrors({
        displayName: fields.includes('displayName') ? 'Kiểm tra lại tên hiển thị.' : undefined,
        phone: fields.includes('phone') ? 'Kiểm tra lại số điện thoại.' : undefined,
      });
      setNotice({error: true, text: errorMessage(failure)});
    } finally {
      setSaving(false);
    }
  }
  return <View style={styles.form}>
    <View style={styles.profile}>
      {avatar.data ? <Image accessibilityLabel="Ảnh đại diện" source={{uri: avatar.data.url}} style={styles.avatar} />
        : <View style={styles.avatar}><UserRound color={colors.primary} size={27} /></View>}
      <View style={styles.person}>
        <Text style={typography.section}>{profile.displayName}</Text>
        <Text style={typography.body}>{profile.email}</Text>
      </View>
    </View>
    <FormField label="Tên hiển thị" error={fieldErrors.displayName}><FormField.Label /><FormField.Control
      value={name} onChangeText={setName} maxLength={120} /><FormField.Error /></FormField>
    <FormField label="Số điện thoại" error={fieldErrors.phone}><FormField.Label /><FormField.Control
      value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={30} /><FormField.Error /></FormField>
    <UploadField label="Chọn ảnh đại diện" category="AVATAR" onUploaded={file => setAvatar(file.id)} />
    {notice ? <Text accessibilityLiveRegion="polite" style={notice.error ? styles.error : styles.success}>{notice.text}</Text> : null}
    <Button label="Lưu hồ sơ" onPress={save} busy={saving} />
  </View>;
}

function AccountLink({label, icon, onPress}: {label: string; icon: ReactNode; onPress(): void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({pressed}) => [styles.link, pressed && styles.linkPressed]}>
    {icon}<Text style={styles.linkLabel}>{label}</Text><ChevronRight color={colors.muted} size={16} />
  </Pressable>;
}

export function AccountScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const user = useSession(state => state.user);
  const logout = useSession(state => state.logout);
  const profile = useApiResource<ProfileResponse>(['account', user?.id], '/users/me', {enabled: Boolean(user)});
  if (!user) return <Screen style={styles.content}>
    <EmptyState title="Tài khoản của bạn" message="Đăng nhập để đặt phần ăn và theo dõi đơn." actionLabel="Đăng nhập" onAction={() => navigation.navigate('Login')} />
    <Button label="Tạo tài khoản" variant="secondary" onPress={() => navigation.navigate('Register')} />
  </Screen>;

  return <Screen keyboard style={styles.content}>
    <View style={styles.links}>
      <AccountLink label="Thông báo" icon={<Bell size={19} color={colors.primary} />}
        onPress={() => navigation.navigate('Notifications')} />
      <AccountLink label="Báo cáo của tôi" icon={<Flag size={19} color={colors.primary} />}
        onPress={() => navigation.navigate('MyReports')} />
      {user.roles.includes('BUYER') ? <AccountLink label="Yêu thích" icon={<Heart size={19} color={colors.primary} />}
        onPress={() => navigation.navigate('Favorites')} /> : null}
      {user.roles.includes('MERCHANT') ? <AccountLink label="Quản lý cửa hàng" icon={<Store size={19} color={colors.primary} />}
        onPress={() => navigation.navigate('Merchant')} /> : user.roles.includes('BUYER') && !user.roles.includes('ADMIN') ? <AccountLink label="Đăng ký cửa hàng"
        icon={<Store size={19} color={colors.primary} />} onPress={() => navigation.navigate('MerchantOnboarding')} /> : null}
      {user.roles.includes('ADMIN') ? <AccountLink label="Mở quản trị" icon={<ShieldCheck size={19} color={colors.primary} />}
        onPress={() => navigation.navigate('Admin')} /> : null}
    </View>
    {profile.isPending ? <LoadingState label="Đang tải hồ sơ…" />
      : profile.isError ? <ErrorState title="Chưa tải được hồ sơ" message={errorMessage(profile.error)} actionLabel="Thử lại" onAction={() => {profile.refetch();}} />
        : <ProfileForm key={user.id} profile={profile.data.user} />}
    <Button label="Đăng xuất" variant="plain" onPress={() => {logout().catch(() => undefined);}} />
  </Screen>;
}

const styles = StyleSheet.create({
  content: {gap: 15},
  form: {gap: 13},
  links: {marginBottom: 6},
  link: {minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
  linkPressed: {backgroundColor: colors.tint},
  linkLabel: {flex: 1, color: colors.text, fontSize: 15, fontWeight: '600'},
  profile: {flexDirection: 'row', alignItems: 'center', gap: 12},
  avatar: {width: 54, height: 54, borderRadius: 27, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center'},
  person: {flex: 1},
  error: {color: colors.danger}, success: {color: colors.primary},
});
