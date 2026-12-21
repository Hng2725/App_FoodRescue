import {useState} from 'react';
import {RefreshControl, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {errorMessage} from '../../../shared/api/envelope';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, LoadingState} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {adminApi, adminKeys, adminSettingsPath, type AdminSetting, type AdminSettings} from '../api/admin-api';
import {
  AdminLoadError, AdminSectionTitle, adminDate, adminStyles, settingLabels, useAdminListPadding,
} from '../components/admin-shared';

const retentionKey = 'private_file.retention_days';

function SettingForm({setting, userId}: {setting: AdminSetting; userId: string}) {
  const [draft, setDraft] = useState<string>();
  const [attempted, setAttempted] = useState(false);
  const client = useQueryClient();
  const keys = adminKeys(userId);
  const {title, unit, help} = settingLabels[retentionKey];
  const text = draft ?? String(setting.value);
  const numeric = Number(text);
  const valid = /^\d+$/.test(text.trim()) && Number.isInteger(numeric) &&
    numeric >= setting.minimum && numeric <= setting.maximum;
  const mutation = useMutation({
    mutationFn: (value: number) => adminApi.updateSetting(retentionKey, value),
    onSuccess: async saved => {
      client.setQueryData<AdminSettings>(keys.settings, previous => previous && ({
        items: previous.items.map(current => current.key === saved.key ? saved : current),
      }));
      setAttempted(false);
      setDraft(undefined);
      await client.invalidateQueries({queryKey: keys.audit});
    },
  });
  function save() {
    setAttempted(true);
    if (valid) mutation.mutate(numeric);
  }
  function edit(value: string) {
    setDraft(value);
    if (!mutation.isIdle) mutation.reset();
  }

  return (
    <Card style={styles.setting}>
      <View style={styles.description}>
        <Text accessibilityRole="header" style={adminStyles.title}>{title}</Text>
        <Text style={adminStyles.supporting}>{help}</Text>
      </View>
      <FormField label={`Số ${unit}`} error={attempted && !valid
        ? `Nhập số nguyên từ ${setting.minimum} đến ${setting.maximum}.` : undefined}>
        <FormField.Label />
        <FormField.Control value={text} onChangeText={edit} keyboardType="number-pad" editable={!mutation.isPending} maxLength={8} />
        <FormField.Error />
      </FormField>
      {setting.updatedAt ? <Text style={adminStyles.caption}>Cập nhật {adminDate(setting.updatedAt)}</Text> : null}
      {mutation.isError ? <Text accessibilityLiveRegion="polite" style={adminStyles.error}>{errorMessage(mutation.error)}</Text> : null}
      {mutation.isSuccess ? <Text accessibilityLiveRegion="polite" style={adminStyles.success}>Đã lưu cấu hình.</Text> : null}
      <View style={adminStyles.actions}>
        <Button label="Lưu thay đổi" onPress={save} busy={mutation.isPending} disabled={valid && numeric === setting.value} />
      </View>
    </Card>
  );
}

export function AdminSettingsScreen({userId}: {userId: string}) {
  const settings = useApiResource<AdminSettings>(adminKeys(userId).settings, adminSettingsPath);
  const retention = settings.data?.items.find(setting => setting.key === retentionKey);
  const padding = useAdminListPadding();
  return (
    <ScrollView contentContainerStyle={[adminStyles.section, padding]} keyboardShouldPersistTaps="handled" refreshControl={
      <RefreshControl refreshing={settings.isRefetching} onRefresh={() => {settings.refetch();}} tintColor={colors.primary} />
    }>
      <AdminSectionTitle>Cấu hình hệ thống</AdminSectionTitle>
      {settings.isPending ? <LoadingState />
        : !settings.data ? <AdminLoadError title="Chưa tải được cấu hình" error={settings.error} onRetry={() => {settings.refetch();}} />
          : retention ? <SettingForm setting={retention} userId={userId} />
            : <EmptyState title="Chưa có cấu hình" />}
      {settings.isRefetchError ? (
        <AdminLoadError title="Chưa cập nhật được cấu hình" error={settings.error} onRetry={() => {settings.refetch();}} />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  setting: {gap: spacing.md},
  description: {gap: spacing.xs},
});
