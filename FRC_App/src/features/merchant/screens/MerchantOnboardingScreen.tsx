import {useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage, validationFields} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {UploadField} from '../../../shared/ui/UploadField';
import {merchantApi, merchantKeys} from '../api/merchant-api';

type Props = NativeStackScreenProps<RootParamList, 'MerchantOnboarding'>;

export function MerchantOnboardingScreen({navigation}: Props) {
  const user = useSession(state => state.user);
  const reloadUser = useSession(state => state.reloadUser);
  const [legalName, setLegalName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email ?? '');
  const [contactPhone, setContactPhone] = useState('');
  const [taxCode, setTaxCode] = useState('');
  const [logoFileId, setLogoFileId] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    legalName?: string;
    displayName?: string;
    contactEmail?: string;
  }>({});

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để đăng ký cửa hàng"
          message="Bạn cần đăng nhập tài khoản trước khi mở đơn vị kinh doanh."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  async function submit() {
    if (busy || !user) return;
    const errors: typeof fieldErrors = {};
    if (legalName.trim().length < 2) errors.legalName = 'Tên pháp lý cần ít nhất 2 ký tự.';
    if (displayName.trim().length < 2) errors.displayName = 'Tên hiển thị cần ít nhất 2 ký tự.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      errors.contactEmail = 'Email liên hệ chưa hợp lệ.';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setNotice('Vui lòng kiểm tra lại các trường thông tin.');
      return;
    }

    setFieldErrors({});
    setNotice('');
    setBusy(true);
    const owner = currentApiSession();
    try {
      await merchantApi.createMerchant({
        legalName: legalName.trim(),
        displayName: displayName.trim(),
        contactEmail: contactEmail.trim().toLowerCase(),
        ...(contactPhone.trim() ? {contactPhone: contactPhone.trim()} : {}),
        ...(taxCode.trim() ? {taxCode: taxCode.trim()} : {}),
        ...(logoFileId ? {logoFileId} : {}),
      });
      assertApiSession(owner);
      await reloadUser();
      await queryClient.invalidateQueries({queryKey: merchantKeys(user.id).all});
      navigation.replace('Merchant');
    } catch (error) {
      const fields = validationFields(error);
      setFieldErrors({
        legalName: fields.includes('legalName') ? 'Tên pháp lý chưa hợp lệ.' : undefined,
        displayName: fields.includes('displayName') ? 'Tên hiển thị chưa hợp lệ.' : undefined,
        contactEmail: fields.includes('contactEmail') ? 'Email liên hệ chưa hợp lệ.' : undefined,
      });
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen keyboard style={styles.container}>
      <View style={styles.header}>
        <Text style={typography.heading}>Đăng ký cửa hàng</Text>
        <Text style={typography.body}>
          Tạo hồ sơ đơn vị kinh doanh để nhận quyền chủ sở hữu (OWNER), đăng ký gói và mở chi nhánh bán suất ăn.
        </Text>
      </View>

      <Card style={styles.form}>
        <FormField label="Tên pháp lý" error={fieldErrors.legalName}>
          <FormField.Label />
          <FormField.Control
            value={legalName}
            onChangeText={setLegalName}
            placeholder="Ví dụ: Công ty TNHH Bếp Xanh"
            maxLength={200}
          />
          <FormField.Error />
        </FormField>

        <FormField label="Tên hiển thị" error={fieldErrors.displayName}>
          <FormField.Label />
          <FormField.Control
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Ví dụ: Bếp Xanh Campus"
            maxLength={150}
          />
          <FormField.Error />
        </FormField>

        <FormField label="Email liên hệ" error={fieldErrors.contactEmail}>
          <FormField.Label />
          <FormField.Control
            value={contactEmail}
            onChangeText={setContactEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            maxLength={320}
          />
          <FormField.Error />
        </FormField>

        <FormField label="Số điện thoại liên hệ (tuỳ chọn)">
          <FormField.Label />
          <FormField.Control
            value={contactPhone}
            onChangeText={setContactPhone}
            keyboardType="phone-pad"
            maxLength={30}
          />
        </FormField>

        <FormField label="Mã số thuế (tuỳ chọn)">
          <FormField.Label />
          <FormField.Control value={taxCode} onChangeText={setTaxCode} maxLength={50} />
        </FormField>

        <UploadField
          label={logoFileId ? 'Đổi logo cửa hàng' : 'Tải logo cửa hàng (tuỳ chọn)'}
          category="MERCHANT_LOGO"
          onUploaded={file => setLogoFileId(file.id)}
        />

        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {notice}
          </Text>
        ) : null}

        <Button label="Tạo đơn vị kinh doanh" onPress={submit} busy={busy} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.lg},
  header: {gap: spacing.xs},
  form: {gap: spacing.md},
  error: {color: colors.danger, fontSize: 14},
});
