import {useState} from 'react';
import {ActivityIndicator, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import MailCheck from '@frc-icons/mail-check';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage, validationFields} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors} from '../../../shared/theme/tokens';
import {Button, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {authApi} from '../api/auth-api';
import {getGoogleIdToken, googleConfigured} from '../api/google-native';
import {validateAuthForm, type AuthMode, type AuthValues} from '../validation';

const appLogo = require('../../../shared/assets/app-logo.png');

const copy: Record<AuthMode, {title: string; subtitle: string; submit: string}> = {
  login: {title: 'Đăng nhập', subtitle: '', submit: 'Đăng nhập'},
  register: {title: 'Tạo tài khoản', subtitle: 'Dùng email cá nhân hoặc email trường.', submit: 'Tạo tài khoản'},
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

const DEMO_STYLES = [
  {bg: colors.tint, text: colors.primary},
  {bg: colors.successSurface, text: colors.success},
  {bg: colors.violetSurface, text: colors.violet},
];

function apiFieldErrors(failure: unknown): AuthValues {
  const fields = new Set(validationFields(failure));
  if (fields.has('newPassword')) fields.add('password');
  return Object.fromEntries(Object.entries(invalidField).filter(([field]) => fields.has(field)));
}

export function AuthScreen({mode, token, navigation}: {
  mode: AuthMode; token?: string;
  navigation: Pick<NativeStackNavigationProp<RootParamList>, 'navigate' | 'goBack'>
    & Partial<Pick<NativeStackNavigationProp<RootParamList>, 'replace' | 'canGoBack'>>;
}) {
  const signIn = useSession(state => state.signIn);
  const signInWithGoogle = useSession(state => state.signInWithGoogle);
  const [values, setValues] = useState<Required<AuthValues>>({email: '', password: '', displayName: '', token: token ?? ''});
  const [errors, setErrors] = useState<AuthValues>({});
  const [error, setError] = useState('');
  const [pending, setPending] = useState<string>();
  const [done, setDone] = useState(false);
  const current = copy[mode];
  const demoAccounts = __DEV__ ? [
    {label: 'Người mua', email: 'buyer@example.com'},
    {label: 'Cửa hàng', email: 'merchant@foodrescue.local'},
    {label: 'Quản trị viên', email: 'admin@foodrescue.local'},
  ] : [];

  const setValue = (key: keyof AuthValues, value: string) => {
    setValues(previous => ({...previous, [key]: value}));
    setErrors(previous => ({...previous, [key]: undefined}));
    if (error) setError('');
  };

  const switchAuthScreen = (target: 'Login' | 'Register' | 'Verification' | 'ForgotPassword') => {
    if (navigation.replace) {
      navigation.replace(target);
      return;
    }
    navigation.navigate(target);
  };

  const finishLogin = () => {
    if (navigation.canGoBack ? navigation.canGoBack() : true) {
      navigation.goBack();
      return;
    }
    navigation.navigate('Main', {screen: 'Explore'});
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
          finishLogin();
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
        finishLogin();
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

  return (
    <Screen keyboard style={styles.screen}>
      <View style={styles.hero}>
        <View style={styles.brandRow}>
          <Image source={appLogo} style={styles.logo} resizeMode="cover" accessibilityLabel="Logo FoodRescue" />
          <Text style={styles.brandName}>FoodRescue</Text>
        </View>
        <Text style={styles.brandTag}>Tiết kiệm chi phí · Giảm lãng phí thực phẩm</Text>
      </View>

      {done ? (
        <View style={styles.card}>
          <View style={styles.doneIcon}>
            <MailCheck size={24} color={colors.success} />
          </View>
          <Text accessibilityRole="header" style={typography.section}>{current.title}</Text>
          <Text accessibilityLiveRegion="polite" style={typography.body}>{success[mode]}</Text>
          <Button label="Về đăng nhập" onPress={() => switchAuthScreen('Login')} />
          {mode === 'register' ? (
            <Button label="Nhập mã xác minh" variant="secondary" onPress={() => switchAuthScreen('Verification')} />
          ) : null}
        </View>
      ) : (
        <>
          <View style={styles.card}>
            {mode === 'login' || mode === 'register' ? (
              <View style={styles.segWrap}>
                <View style={styles.segRow} accessibilityRole="tablist">
                  <Pressable
                    accessibilityRole="tab"
                    accessibilityState={{selected: mode === 'login'}}
                    disabled={Boolean(pending)}
                    onPress={() => {
                      if (mode !== 'login') switchAuthScreen('Login');
                    }}
                    style={[styles.segTab, mode === 'login' && styles.segActive]}>
                    <Text style={[styles.segText, mode === 'login' && styles.segTextActive]}>Đăng nhập</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="tab"
                    accessibilityState={{selected: mode === 'register'}}
                    disabled={Boolean(pending)}
                    onPress={() => {
                      if (mode !== 'register') switchAuthScreen('Register');
                    }}
                    style={[styles.segTab, mode === 'register' && styles.segActive]}>
                    <Text style={[styles.segText, mode === 'register' && styles.segTextActive]}>Đăng ký</Text>
                  </Pressable>
                </View>
                <Text accessibilityRole="header" style={styles.cardTitle}>{current.title}</Text>
                {current.subtitle ? <Text style={typography.body}>{current.subtitle}</Text> : null}
              </View>
            ) : (
              <View style={styles.heading}>
                <Text accessibilityRole="header" style={typography.section}>{current.title}</Text>
                {current.subtitle ? <Text style={typography.body}>{current.subtitle}</Text> : null}
              </View>
            )}

            {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text> : null}

            <View style={styles.form}>
              {mode === 'register' ? (
                <FormField label="Tên hiển thị" error={errors.displayName}>
                  <FormField.Label />
                  <FormField.Control
                    autoCapitalize="words"
                    autoComplete="name"
                    value={values.displayName}
                    onChangeText={value => setValue('displayName', value)}
                  />
                  <FormField.Error />
                </FormField>
              ) : null}
              {usesEmail ? (
                <FormField label="Email" error={errors.email}>
                  <FormField.Label />
                  <FormField.Control
                    placeholder="ban@example.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    autoComplete="email"
                    value={values.email}
                    onChangeText={value => setValue('email', value)}
                  />
                  <FormField.Error />
                </FormField>
              ) : null}
              {usesToken ? (
                <FormField label="Mã từ email" error={errors.token}>
                  <FormField.Label />
                  <FormField.Control
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={values.token}
                    onChangeText={value => setValue('token', value)}
                  />
                  <FormField.Error />
                </FormField>
              ) : null}
              {usesPassword ? (
                <FormField label={mode === 'reset' ? 'Mật khẩu mới' : 'Mật khẩu'} error={errors.password}>
                  <FormField.Label />
                  <FormField.Control
                    secureTextEntry
                    autoCapitalize="none"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={values.password}
                    onChangeText={value => setValue('password', value)}
                    onSubmitEditing={submitForm}
                  />
                  <FormField.Error />
                </FormField>
              ) : null}
              <Button
                label={current.submit}
                onPress={submitForm}
                busy={pending === 'form'}
                disabled={Boolean(pending && pending !== 'form')}
              />
            </View>

            {mode === 'login' ? (
              <View style={styles.links}>
                {googleConfigured ? (
                  <Button
                    label="Đăng nhập bằng Google"
                    variant="secondary"
                    onPress={google}
                    busy={pending === 'google'}
                    disabled={Boolean(pending && pending !== 'google')}
                  />
                ) : null}
                <Button
                  label="Quên mật khẩu"
                  variant="plain"
                  disabled={Boolean(pending)}
                  onPress={() => navigation.navigate('ForgotPassword')}
                />
              </View>
            ) : null}
          </View>

          {__DEV__ && mode === 'login' ? (
            <View style={styles.demo}>
              <Text style={styles.demoTitle}>Tài khoản demo</Text>
              <View style={styles.demoChoices}>
                {demoAccounts.map((account, idx) => {
                  const palette = DEMO_STYLES[idx % DEMO_STYLES.length];
                  return (
                    <Pressable
                      key={account.email}
                      accessibilityRole="button"
                      accessibilityLabel={account.label}
                      accessibilityState={{busy: pending === account.email, disabled: Boolean(pending)}}
                      disabled={Boolean(pending)}
                      onPress={() => submit({...values, email: account.email, password: 'Demo@123'}, account.email)}
                      style={({pressed}) => [
                        styles.demoChoice,
                        {backgroundColor: palette.bg},
                        pressed && styles.demoChoicePressed,
                      ]}>
                      <Text style={[styles.demoLabel, {color: palette.text}]}>{account.label}</Text>
                      {pending === account.email ? <ActivityIndicator size="small" color={palette.text} /> : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {backgroundColor: '#EDF6FB', gap: 16},
  hero: {alignItems: 'center', gap: 6, paddingTop: 8},
  brandRow: {flexDirection: 'row', alignItems: 'center', gap: 10},
  logo: {width: 44, height: 44, borderRadius: 12},
  brandName: {fontSize: 26, fontWeight: '800', color: colors.brand, letterSpacing: -0.8},
  brandTag: {fontSize: 13, color: colors.muted},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    gap: 14,
    borderWidth: 1,
    borderColor: colors.border,
  },
  doneIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.successSurface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: {gap: 6},
  segWrap: {gap: 10},
  cardTitle: {fontSize: 20, fontWeight: '800', color: colors.brand},
  segRow: {flexDirection: 'row', backgroundColor: colors.background, borderRadius: 12, padding: 4},
  segTab: {flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center'},
  segActive: {backgroundColor: colors.surface},
  segText: {fontSize: 14, fontWeight: '700', color: colors.muted},
  segTextActive: {color: colors.primary},
  form: {gap: 14},
  links: {gap: 6},
  demo: {gap: 8, paddingTop: 4},
  demoTitle: {color: colors.muted, fontSize: 13, fontWeight: '700', textAlign: 'center'},
  demoChoices: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  demoChoice: {
    flexGrow: 1,
    minHeight: 44,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 5,
    borderRadius: 10,
  },
  demoChoicePressed: {opacity: 0.74},
  demoLabel: {fontSize: 13, fontWeight: '800', textAlign: 'center'},
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerSurface,
    padding: 10,
    borderRadius: 10,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 20,
  },
});
