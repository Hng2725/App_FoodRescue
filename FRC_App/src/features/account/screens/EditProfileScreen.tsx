import {useRef, useState} from 'react';
import {StyleSheet, Text} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage, validationFields} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {updateProfile, useProfile, type Profile} from '../api/account-api';

function ProfileForm({profile, onSaved}: {profile: Profile; onSaved(): void}) {
  const [name, setName] = useState(profile.displayName);
  const [phone, setPhone] = useState(profile.phone ?? '');
  const [fieldErrors, setFieldErrors] = useState<{displayName?: string; phone?: string}>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const displayName = name.trim();
  const phoneNumber = phone.trim();
  const changed = displayName !== profile.displayName || phoneNumber !== (profile.phone?.trim() ?? '');

  async function save() {
    if (saving.current || !changed) return;
    setMessage('');
    if (displayName.length < 2 || displayName.length > 120) {
      setFieldErrors({displayName: 'Tên hiển thị cần từ 2 đến 120 ký tự.'});
      return;
    }
    setFieldErrors({});
    saving.current = true;
    setBusy(true);
    try {
      await updateProfile(profile.id, {
        displayName: displayName !== profile.displayName ? displayName : undefined,
        phone: phoneNumber !== (profile.phone?.trim() ?? '') ? phoneNumber : undefined,
      });
      onSaved();
    } catch (failure) {
      const fields = validationFields(failure);
      setFieldErrors({
        displayName: fields.includes('displayName') ? 'Kiểm tra lại tên hiển thị.' : undefined,
        phone: fields.includes('phone') ? 'Kiểm tra lại số điện thoại.' : undefined,
      });
      setMessage(errorMessage(failure));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return <>
    <Card style={styles.form}>
      <FormField label="Tên hiển thị" error={fieldErrors.displayName}>
        <FormField.Label />
        <FormField.Control value={name} onChangeText={setName} autoComplete="name" autoCapitalize="words"
          maxLength={120} editable={!busy} />
        <FormField.Error />
      </FormField>
      <FormField label="Số điện thoại" error={fieldErrors.phone}>
        <FormField.Label />
        <FormField.Control value={phone} onChangeText={setPhone} autoComplete="tel" keyboardType="phone-pad"
          placeholder="Nhập số điện thoại" maxLength={30} editable={!busy} />
        <FormField.Error />
      </FormField>
    </Card>
    {message ? <Text accessibilityLiveRegion="polite" style={styles.error}>{message}</Text> : null}
    <Button label="Lưu thay đổi" onPress={save} busy={busy} disabled={!changed} />
  </>;
}

export function EditProfileScreen({navigation}: NativeStackScreenProps<RootParamList, 'EditProfile'>) {
  const user = useSession(state => state.user);
  const profile = useProfile(user?.id);
  return <Screen keyboard style={styles.content}>
    {!user ? <EmptyState title="Bạn chưa đăng nhập" actionLabel="Đăng nhập" onAction={() => navigation.replace('Login')} />
      : profile.data ? <ProfileForm key={user.id} profile={profile.data.user}
        onSaved={() => {if (navigation.isFocused()) navigation.goBack();}} />
        : profile.isPending ? <LoadingState label="Đang tải hồ sơ…" />
          : <ErrorState title="Chưa tải được hồ sơ" message={errorMessage(profile.error)}
            actionLabel="Thử lại" onAction={() => {profile.refetch();}} />}
  </Screen>;
}

const styles = StyleSheet.create({
  content: {gap: spacing.lg},
  form: {gap: spacing.lg, borderRadius: radii.large},
  error: {color: colors.danger, fontSize: 13},
});
