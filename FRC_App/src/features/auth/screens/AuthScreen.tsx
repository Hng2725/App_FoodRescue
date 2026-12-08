import {useState} from 'react';
import {ActivityIndicator, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import ArrowRight from '@frc-icons/arrow-right';
import Leaf from '@frc-icons/leaf';
import MailCheck from '@frc-icons/mail-check';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage, validationFields} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors} from '../../../shared/theme/tokens';
import {Button, Card, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {authApi} from '../api/auth-api';
import {getGoogleIdToken, googleConfigured} from '../api/google-native';
import {validateAuthForm, type AuthMode, type AuthValues} from '../validation';

const copy: Record<AuthMode, {title: string; subtitle: string; submit: string}> = {
  login: {title: 'Đăng nhập', subtitle: 'Đặt phần ăn và theo dõi đơn của bạn.', submit: 'Đăng nhập'},
  register: {title: 'Tạo tài khoản', subtitle: 'Bạn có thể đăng ký bằng email cá nhân hoặc email trường.', submit: 'Tạo tài khoản'},
  forgot: {title: 'Quên mật khẩu?', subtitle: 'Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.', submit: 'Gửi liên kết'},
  verify: {title: 'Xác minh email', subtitle: 'Mở liên kết trong email hoặc nhập mã xác minh để kích hoạt tài khoản.', submit: 'Xác minh email'},
  reset: {title: 'Đặt lại mật khẩu', subtitle: 'Nhập mã từ liên kết email và chọn mật khẩu mới.', submit: 'Lưu mật khẩu mới'},
};
const success: Partial<Record<AuthMode, string>> = {
  register: 'Kiểm tra hộp thư để xác minh email và kích hoạt tài khoản.',
  forgot: 'Nếu email có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu.',
  verify: 'Email đã được xác minh. Bạn có thể đăng nhập.',
  reset: 'Mật khẩu đã được cập nhật. Hãy đăng nhập bằng mật khẩu mới.',
};
const invalidField: Record<keyof AuthValues, string> = {
  email: 'Kiểm tra lại địa chỉ email.',
  password: 'Kiểm tra yêu cầu về mật khẩu.',
  displayName: 'Kiểm tra lại tên hiển thị.',
  token: 'Kiểm tra lại mã từ email.',
};
const demoAccounts = __DEV__ ? [
  {label: 'Người mua', email: 'buyer@example.com'},
  {label: 'Cửa hàng', email: 'merchant@foodrescue.local'},
  {label: 'Quản trị viên', email: 'admin@foodrescue.local'},
] : [];

function apiFieldErrors(failure: unknown): AuthValues {
  const fields = new Set(validationFields(failure));
  if (fields.has('newPassword')) fields.add('password');
  return Object.fromEntries(Object.entries(invalidField).filter(([field]) => fields.has(field)));
}

export function AuthScreen({mode, token, navigation}: {
  mode: AuthMode; token?: string;
  navigation: Pick<NativeStackNavigationProp<RootParamList>, 'navigate' | 'goBack'>;
}) {
  const signIn = useSession(state => state.signIn);
  const signInWithGoogle = useSession(state => state.signInWithGoogle);
  const [values, setValues] = useState<Required<AuthValues>>({email: '', password: '', displayName: '', token: token ?? ''});
  const [errors, setErrors] = useState<AuthValues>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState<string>();
  const [done, setDone] = useState(false);
  const current = copy[mode];
  const setValue = (key: keyof AuthValues, value: string) => {
    setValues(previous => ({...previous, [key]: value}));
    setErrors(previous => ({...previous, [key]: undefined}));
    if (error) setError('');
  };

  async function submit(input = values, action = 'form') {
    if (pending) return;
    const errorsFound = validateAuthForm(mode, input);
    setErrors(errorsFound);
    if (Object.keys(errorsFound).length) return;
    setError('');
    setPending(action);
    const email = input.email.trim();
    const password = input.password;
    const code = input.token.trim();
    try {
      switch (mode) {
        case 'login':
          await signIn({email, password});
          navigation.goBack();
          return;
        case 'register':
          await authApi.register({email, password, displayName: input.displayName.trim()});
          break;
        case 'forgot': await authApi.forgot(email); break;
        case 'verify': await authApi.verify(code); break;
        case 'reset': await authApi.reset(code, password); break;
      }
      setDone(true);
    } catch (failure) {
      setErrors(apiFieldErrors(failure));
      setError(errorMessage(failure));
    } finally {
      setPending(undefined);
    }
  }

  const submitForm = () => submit();

  async function google() {
    if (pending) return;
    setError('');
    setPending('google');
    try {
      const idToken = await getGoogleIdToken();
      if (idToken) {
        await signInWithGoogle(idToken);
        navigation.goBack();
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setPending(undefined);
    }
  }

  const usesEmail = mode === 'login' || mode === 'register' || mode === 'forgot';
  const usesPassword = mode === 'login' || mode === 'register' || mode === 'reset';
  const usesToken = mode === 'verify' || mode === 'reset';

  return <Screen keyboard style={styles.screen}>
    <View style={styles.heading}>
      <View style={styles.mark}><Leaf size={24} color={colors.tint} /></View>
      <Text accessibilityRole="header" style={typography.heading}>{current.title}</Text>
      <Text style={typography.body}>{current.subtitle}</Text>
    </View>
    {done ? <Card style={styles.form}>
      <MailCheck size={25} color={colors.primary} />
      <Text accessibilityLiveRegion="polite" style={typography.body}>{success[mode]}</Text>
      <Button label="Về đăng nhập" onPress={() => navigation.navigate('Login')} />
      {mode === 'register' ? <Button label="Nhập mã xác minh" variant="secondary" onPress={() => navigation.navigate('Verification')} /> : null}
    </Card> : <>
      {__DEV__ && mode === 'login' ? (
        <Card style={styles.demo}>
          <Text style={styles.demoTitle}>Tài khoản demo</Text>
          <View style={styles.demoChoices}>
            {demoAccounts.map(account => (
              <Pressable key={account.email} accessibilityRole="button" accessibilityLabel={account.label}
                accessibilityState={{busy: pending === account.email, disabled: Boolean(pending)}}
                disabled={Boolean(pending)}
                onPress={() => submit({...values, email: account.email, password: 'Demo@123'}, account.email)}
                style={({pressed}) => [styles.demoChoice, pressed && styles.demoChoicePressed]}>
                <Text style={styles.demoLabel}>{account.label}</Text>
                {pending === account.email ? <ActivityIndicator size="small" color={colors.primary} /> : null}
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
      {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}
      <Card style={styles.form}>
        {mode === 'register' && <FormField label="Tên hiển thị" error={errors.displayName}>
          <FormField.Label /><FormField.Control autoCapitalize="words" autoComplete="name" value={values.displayName}
            onChangeText={value => setValue('displayName', value)} /><FormField.Error />
        </FormField>}
        {usesEmail && <FormField label="Email" error={errors.email}>
          <FormField.Label /><FormField.Control placeholder="ban@example.com" autoCapitalize="none" autoCorrect={false}
            keyboardType="email-address" autoComplete="email" value={values.email}
            onChangeText={value => setValue('email', value)} /><FormField.Error />
        </FormField>}
        {usesToken && <FormField label="Mã từ email" error={errors.token}>
          <FormField.Label /><FormField.Control autoCapitalize="none" autoCorrect={false}
            value={values.token} onChangeText={value => setValue('token', value)} /><FormField.Error />
        </FormField>}
        {usesPassword && <FormField label={mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'} error={errors.password}>
          <FormField.Label /><FormField.Control secureTextEntry autoCapitalize="none"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            value={values.password} onChangeText={value => setValue('password', value)}
            onSubmitEditing={submitForm} /><FormField.Error />
        </FormField>}
        <Button label={current.submit} icon={<ArrowRight color={colors.surface} size={17} />} onPress={submitForm}
          busy={pending === 'form'} disabled={Boolean(pending && pending !== 'form')} />
      </Card>
      {mode === 'login' && <View style={styles.links}>
        {googleConfigured ? <Button label="Đăng nhập bằng Google" variant="secondary" onPress={google}
          busy={pending === 'google'} disabled={Boolean(pending && pending !== 'google')} /> : null}
        <Button label="Quên mật khẩu" variant="plain" disabled={Boolean(pending)} onPress={() => navigation.navigate('ForgotPassword')} />
        <Button label="Tạo tài khoản" variant="secondary" disabled={Boolean(pending)} onPress={() => navigation.navigate('Register')} />
      </View>}
    </>}
  </Screen>;
}
const styles = StyleSheet.create({
  screen: {gap: 18},
  heading: {gap: 8, padding: 18, borderRadius: 16, backgroundColor: colors.sky},
  mark: {width: 48, height: 48, borderRadius: 17, backgroundColor: colors.brand, alignItems: 'center', justifyContent: 'center', marginBottom: 4},
  form: {gap: 13},
  demo: {gap: 8},
  demoTitle: {color: colors.text, fontSize: 14, fontWeight: '700'},
  demoChoices: {flexDirection: 'row', flexWrap: 'wrap', gap: 7},
  demoChoice: {flexGrow: 1, minHeight: 44, paddingHorizontal: 9, paddingVertical: 8,
    alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 11, backgroundColor: colors.tint},
  demoChoicePressed: {opacity: 0.74},
  demoLabel: {color: colors.primary, fontSize: 13, fontWeight: '700', textAlign: 'center'},
  links: {gap: 7},
  error: {color: colors.danger, lineHeight: 20},
});
