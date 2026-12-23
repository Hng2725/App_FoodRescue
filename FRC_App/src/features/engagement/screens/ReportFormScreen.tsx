import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import type {ReportTargetParams, RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {
  engagementApi,
  engagementKeys,
  REPORT_CATEGORIES,
  type CreateReportInput,
} from '../api/engagement-api';

type Props = NativeStackScreenProps<RootParamList, 'ReportForm'>;

function buildTargetPayload(params: ReportTargetParams, category: string, description: string): CreateReportInput | null {
  if (params.reportedUserId) return {reportedUserId: params.reportedUserId, category, description};
  if (params.storeId) return {storeId: params.storeId, category, description};
  if (params.offerId) return {offerId: params.offerId, category, description};
  if (params.orderId) return {orderId: params.orderId, category, description};
  if (params.reviewId) return {reviewId: params.reviewId, category, description};
  return null;
}

export function ReportFormScreen({route, navigation}: Props) {
  const user = useSession(state => state.user);
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const params = route.params;

  const [category, setCategory] = useState<string>(REPORT_CATEGORIES[0].code);
  const [description, setDescription] = useState('');
  const [categoryError, setCategoryError] = useState('');
  const [descriptionError, setDescriptionError] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string} | null>(null);

  const mutation = useMutation({
    mutationFn: (payload: CreateReportInput) => engagementApi.createReport(payload),
    onSuccess: () => {
      setNotice({error: false, text: 'Đã gửi báo cáo. Quản trị viên sẽ xem xét và phản hồi.'});
      queryClient.invalidateQueries({queryKey: engagementKeys.myReports(user?.id)});
    },
    onError: err => {
      setNotice({error: true, text: errorMessage(err)});
    },
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Gửi báo cáo"
          message="Đăng nhập để gửi báo cáo vi phạm hoặc sự cố đơn hàng."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  function submit() {
    if (mutation.isPending) return;
    const trimmedCategory = category.trim();
    const trimmedDescription = description.trim();
    const nextCatErr = trimmedCategory ? '' : 'Chọn hoặc nhập lý do báo cáo.';
    const nextDescErr = trimmedDescription ? '' : 'Nhập mô tả chi tiết sự việc.';
    setCategoryError(nextCatErr);
    setDescriptionError(nextDescErr);
    if (nextCatErr || nextDescErr) return;

    const payload = buildTargetPayload(params, trimmedCategory, trimmedDescription);
    if (!payload) {
      setNotice({error: true, text: 'Thiếu đối tượng báo cáo hợp lệ.'});
      return;
    }
    setNotice(null);
    mutation.mutate(payload);
  }

  return (
    <Screen keyboard style={[styles.container, {paddingBottom: insets.bottom + spacing.xl}]}>
      <Card style={styles.card}>
        <Text accessibilityRole="header" style={typography.section}>Gửi báo cáo</Text>
        {params.targetLabel ? (
          <Text style={styles.targetText}>Đối tượng: {params.targetLabel}</Text>
        ) : null}
        <Text style={styles.chipHeading}>Chọn nhóm lý do</Text>
        <View style={styles.chips}>
          {REPORT_CATEGORIES.map(item => {
            const selected = category === item.code;
            return (
              <Pressable
                key={item.code}
                accessibilityRole="button"
                accessibilityState={{selected}}
                onPress={() => {
                  setCategory(item.code);
                  if (categoryError) setCategoryError('');
                }}
                style={[styles.chip, selected && styles.chipSelected]}>
                <Text style={[styles.chipText, selected && styles.chipTextSelected]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </View>
        <FormField label="Lý do báo cáo" error={categoryError}>
          <FormField.Label />
          <FormField.Control
            value={category}
            onChangeText={value => {
              setCategory(value);
              if (categoryError) setCategoryError('');
            }}
            maxLength={80}
          />
          <FormField.Error />
        </FormField>
        <FormField label="Mô tả chi tiết" error={descriptionError}>
          <FormField.Label />
          <FormField.Control
            value={description}
            onChangeText={value => {
              setDescription(value);
              if (descriptionError) setDescriptionError('');
            }}
            placeholder="Mô tả rõ vấn đề bạn gặp phải…"
            multiline
            numberOfLines={4}
            maxLength={2000}
            style={styles.textarea}
          />
          <FormField.Error />
        </FormField>
      </Card>

      {notice ? (
        <Card style={notice.error ? styles.errorBanner : styles.successBanner}>
          <Text accessibilityLiveRegion="polite" style={notice.error ? styles.errorText : styles.successText}>
            {notice.text}
          </Text>
        </Card>
      ) : null}

      <Button
        label={notice?.error ? 'Thử gửi lại' : 'Gửi báo cáo'}
        busy={mutation.isPending}
        disabled={mutation.isPending || Boolean(notice && !notice.error)}
        onPress={submit}
      />

      {notice && !notice.error ? (
        <Button label="Xem lịch sử báo cáo" variant="secondary" onPress={() => navigation.replace('MyReports')} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.md},
  targetText: {fontSize: 14, fontWeight: '700', color: colors.primary},
  chipHeading: {fontSize: 14, fontWeight: '700', color: colors.text},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.pill, backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.border},
  chipSelected: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {fontSize: 13, fontWeight: '600', color: colors.primary},
  chipTextSelected: {color: colors.surface},
  textarea: {minHeight: 110, textAlignVertical: 'top'},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  successBanner: {backgroundColor: colors.tint, borderColor: colors.primary},
  successText: {color: colors.primary, fontSize: 14, fontWeight: '600'},
});
