import {StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {errorMessage} from '../../../shared/api/envelope';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, ErrorState, typography} from '../../../shared/ui/components';
import type {AdminSetting, AdminUser} from '../api/admin-api';

export const statusLabels: Record<AdminUser['status'], string> = {
  ACTIVE: 'Đang hoạt động',
  PENDING: 'Chờ xác minh',
  SUSPENDED: 'Đã đình chỉ',
  DELETED: 'Đã xóa',
};

export const roleLabels: Record<AdminUser['roles'][number]['role'], string> = {
  ADMIN: 'Quản trị viên',
  BUYER: 'Người mua',
  MERCHANT: 'Cửa hàng',
  STUDENT: 'Sinh viên',
};

export const settingLabels: Record<AdminSetting['key'], {title: string; unit: string; help: string}> = {
  'order.cancellation_cutoff_minutes': {
    title: 'Thời hạn hủy đơn',
    unit: 'phút',
    help: 'Số phút trước khi bắt đầu khung giờ nhận mà người mua vẫn có thể hủy đơn.',
  },
  'private_file.retention_days': {
    title: 'Thời gian lưu tệp riêng tư',
    unit: 'ngày',
    help: 'Thời hạn dọn dẹp tệp riêng tư chưa gắn với hồ sơ sinh viên hoặc minh chứng thanh toán.',
  },
};

const timestamp = new Intl.DateTimeFormat('vi-VN', {dateStyle: 'medium', timeStyle: 'short'});

export function adminDate(iso: string) {
  return timestamp.format(new Date(iso));
}

export function AdminLoadError({title, error, onRetry}: {title: string; error: unknown; onRetry(): void}) {
  return <ErrorState title={title} message={errorMessage(error)} actionLabel="Thử lại" onAction={onRetry} />;
}

export function AdminLoadMore({failed, busy, onLoad}: {failed: boolean; busy: boolean; onLoad(): void}) {
  return (
    <View style={adminStyles.footer}>
      <Button label={failed ? 'Thử tải thêm' : 'Tải thêm'} onPress={onLoad} variant="secondary" busy={busy} />
    </View>
  );
}

export function useAdminListPadding() {
  const {bottom} = useSafeAreaInsets();
  return {paddingBottom: Math.max(bottom, spacing.lg) + spacing.lg};
}

export function AdminSectionTitle({children}: {children: string}) {
  return <Text accessibilityRole="header" style={typography.section}>{children}</Text>;
}

export const adminStyles = StyleSheet.create({
  list: {paddingHorizontal: spacing.lg, paddingTop: spacing.lg, gap: spacing.md},
  section: {gap: spacing.xl, paddingHorizontal: spacing.lg, paddingTop: spacing.lg},
  footer: {paddingTop: spacing.md},
  title: {color: colors.text, fontSize: 16, fontWeight: '700'},
  supporting: {color: colors.muted, fontSize: 14, lineHeight: 20},
  caption: {color: colors.muted, fontSize: 13, lineHeight: 18},
  error: {color: colors.danger, fontSize: 14, lineHeight: 20},
  success: {color: colors.primary, fontSize: 14, lineHeight: 20},
  actions: {flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm},
});
