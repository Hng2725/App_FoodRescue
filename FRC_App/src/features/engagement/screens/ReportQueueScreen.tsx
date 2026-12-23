import {useState} from 'react';
import {FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Clock3 from '@frc-icons/clock-3';
import Flag from '@frc-icons/flag';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  StatusBadge,
  typography,
  type BadgeTone,
} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {adminKeys} from '../../admin/api/admin-api';
import {formatDateTime} from '../../orders/api/orders-api';
import {
  describeReportTarget,
  engagementApi,
  engagementKeys,
  REPORT_STATUS_LABELS,
  type AdminReport,
  type ReportDecision,
  type ReportStatus,
} from '../api/engagement-api';

const REPORT_TONES: Record<ReportStatus, BadgeTone> = {
  OPEN: 'warning',
  IN_REVIEW: 'primary',
  RESOLVED: 'success',
  DISMISSED: 'muted',
};

const CATEGORY_LABELS: Record<string, string> = {
  QUALITY: 'Chất lượng',
  MISLEADING: 'Thông tin sai lệch',
  CONTENT: 'Nội dung',
  HYGIENE: 'An toàn TP',
  SERVICE: 'Dịch vụ',
  FRAUD: 'Gian lận',
  OTHER: 'Khác',
};

function canHideTarget(report: AdminReport): boolean {
  return Boolean(report.reviewId || report.offerId);
}

function hideLabel(report: AdminReport): string {
  if (report.reviewId) return 'Ẩn đánh giá bị báo cáo';
  if (report.offerId) return 'Ẩn phần ăn bị báo cáo';
  return 'Ẩn nội dung';
}

export function ReportQueueScreen({userId: propUserId}: {userId?: string} = {}) {
  const user = useSession(state => state.user);
  const userId = propUserId ?? user?.id;
  const isAdmin = Boolean(user?.roles.includes('ADMIN'));
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [decision, setDecision] = useState<ReportDecision>('RESOLVED');
  const [note, setNote] = useState('');
  const [hideTarget, setHideTarget] = useState(false);
  const [noteError, setNoteError] = useState('');
  const [feedback, setFeedback] = useState<{error: boolean; text: string} | null>(null);

  const reportsQuery = useInfiniteQuery({
    queryKey: engagementKeys.adminReports(userId),
    enabled: isAdmin && Boolean(userId),
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => engagementApi.listAdminReports(pageParam, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });

  const moderateMutation = useMutation({
    mutationFn: (input: {id: string; decision: ReportDecision; resolutionNote: string; hideTarget: boolean}) =>
      engagementApi.moderateReport(input.id, {
        decision: input.decision,
        resolutionNote: input.resolutionNote,
        hideTarget: input.hideTarget,
      }),
    onSuccess: updated => {
      setSelectedId(null);
      setNote('');
      setHideTarget(false);
      setNoteError('');
      setFeedback({error: false, text: `Đã xử lý báo cáo (${REPORT_STATUS_LABELS[updated.status]}).`});
      queryClient.invalidateQueries({queryKey: engagementKeys.adminReports(userId)});
      if (userId) {
        queryClient.invalidateQueries({queryKey: adminKeys(userId).dashboard});
        queryClient.invalidateQueries({queryKey: adminKeys(userId).audit});
      }
      if (updated.storeId) {
        queryClient.invalidateQueries({queryKey: engagementKeys.storeReviews(updated.storeId)});
      }
      if (updated.reviewId) {
        queryClient.invalidateQueries({queryKey: ['store-reviews']});
      }
      if (updated.offerId) {
        queryClient.invalidateQueries({queryKey: ['public-offers']});
        queryClient.invalidateQueries({queryKey: ['public-offer', updated.offerId]});
        queryClient.invalidateQueries({queryKey: ['public-store-offers']});
      }
    },
    onError: err => {
      const text = err instanceof ApiError && err.status === 409
        ? 'Báo cáo này đã được xử lý trước đó. Tải lại danh sách.'
        : errorMessage(err);
      setFeedback({error: true, text});
      if (err instanceof ApiError && err.status === 409) {
        queryClient.invalidateQueries({queryKey: engagementKeys.adminReports(userId)});
      }
    },
  });

  if (!user || !isAdmin) {
    return <ErrorState title="Bạn không có quyền xử lý báo cáo" />;
  }

  if (reportsQuery.isPending && !reportsQuery.data) {
    return <LoadingState label="Đang tải hàng đợi báo cáo…" />;
  }

  if (reportsQuery.isError && !reportsQuery.data) {
    return (
      <ErrorState
        title="Không tải được hàng đợi báo cáo"
        message={errorMessage(reportsQuery.error)}
        actionLabel="Thử lại"
        onAction={() => {reportsQuery.refetch();}}
      />
    );
  }

  const items = reportsQuery.data?.pages.flatMap(page => page.items) ?? [];

  function openReport(report: AdminReport) {
    setSelectedId(report.id);
    setDecision('RESOLVED');
    setNote('');
    setHideTarget(false);
    setNoteError('');
    setFeedback(null);
  }

  function submitModeration(report: AdminReport) {
    if (moderateMutation.isPending) return;
    const trimmed = note.trim();
    if (!trimmed) {
      setNoteError('Nhập lý do xử lý trước khi xác nhận.');
      return;
    }
    setNoteError('');
    setFeedback(null);
    moderateMutation.mutate({
      id: report.id,
      decision,
      resolutionNote: trimmed,
      hideTarget: decision === 'RESOLVED' && canHideTarget(report) ? hideTarget : false,
    });
  }

  return (
    <KeyboardAvoidingView style={styles.flexOne} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FlatList
        data={items}
        keyExtractor={item => item.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.list, {paddingBottom: insets.bottom + spacing.xxl}]}
      refreshing={reportsQuery.isRefetching && !reportsQuery.isFetchingNextPage}
      onRefresh={() => {reportsQuery.refetch();}}
      onEndReached={() => {
        if (reportsQuery.hasNextPage && !reportsQuery.isFetching) {
          reportsQuery.fetchNextPage({cancelRefetch: false});
        }
      }}
      ListHeaderComponent={
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <View style={styles.headIcon}>
              <Flag size={18} color={colors.warning} />
            </View>
            <View style={styles.flexOne}>
              <Text accessibilityRole="header" style={typography.section}>Báo cáo chờ xử lý</Text>
              <Text style={styles.subtitle}>Kiểm tra phản ánh từ người mua và xử lý nội dung vi phạm</Text>
            </View>
          </View>
          {feedback ? (
            <View style={[styles.banner, feedback.error ? styles.errorBanner : styles.successBanner]}>
              <Text accessibilityLiveRegion="polite" style={feedback.error ? styles.errorText : styles.successText}>
                {feedback.text}
              </Text>
            </View>
          ) : null}
        </View>
      }
      ListEmptyComponent={<EmptyState title="Không còn báo cáo chờ xử lý" message="Tất cả phản ánh đã được xem xét." />}
      ListFooterComponent={
        reportsQuery.isFetchingNextPage ? (
          <LoadingState label="Đang tải thêm…" />
        ) : reportsQuery.isFetchNextPageError ? (
          <Button label="Thử tải thêm" variant="secondary" onPress={() => {reportsQuery.fetchNextPage();}} />
        ) : reportsQuery.hasNextPage ? (
          <Button label="Tải thêm" variant="secondary" onPress={() => {reportsQuery.fetchNextPage();}} />
        ) : undefined
      }
      renderItem={({item}) => {
        const expanded = selectedId === item.id;
        return (
          <View style={styles.card}>
            <View style={styles.topRow}>
              <View style={styles.categoryPill}>
                <Text style={styles.categoryText}>{CATEGORY_LABELS[item.category] ?? item.category}</Text>
              </View>
              <StatusBadge label={REPORT_STATUS_LABELS[item.status]} tone={REPORT_TONES[item.status]} />
            </View>

            <Text style={styles.title}>{describeReportTarget(item)}</Text>
            <Text style={styles.desc}>{item.description}</Text>

            <View style={styles.metaRow}>
              <Clock3 size={13} color={colors.notification} />
              <Text style={styles.meta}>Tạo lúc: {formatDateTime(item.createdAt)}</Text>
            </View>

            {expanded ? (
              <View style={styles.form}>
                <View style={styles.decisionRow}>
                  {(['RESOLVED', 'DISMISSED'] as const).map(option => {
                    const selected = decision === option;
                    return (
                      <Pressable
                        key={option}
                        accessibilityRole="button"
                        accessibilityState={{selected}}
                        onPress={() => {
                          setDecision(option);
                          if (option === 'DISMISSED') setHideTarget(false);
                        }}
                        style={[
                          styles.decisionChip,
                          selected && (option === 'RESOLVED' ? styles.decisionResolve : styles.decisionDismiss),
                        ]}>
                        <Text style={[styles.decisionText, selected && styles.decisionTextSelected]}>
                          {option === 'RESOLVED' ? 'Chấp nhận xử lý' : 'Từ chối báo cáo'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {decision === 'RESOLVED' && canHideTarget(item) ? (
                  <Pressable
                    accessibilityRole="checkbox"
                    accessibilityState={{checked: hideTarget}}
                    onPress={() => setHideTarget(prev => !prev)}
                    style={[styles.toggleRow, hideTarget && styles.toggleActive]}>
                    <Text style={styles.toggleLabel}>{hideLabel(item)}</Text>
                    <View style={[styles.togglePill, hideTarget && styles.togglePillActive]}>
                      <Text style={[styles.toggleValue, hideTarget && styles.toggleValueActive]}>
                        {hideTarget ? 'Có' : 'Không'}
                      </Text>
                    </View>
                  </Pressable>
                ) : null}

                <FormField label="Lý do quyết định" error={noteError}>
                  <FormField.Label />
                  <FormField.Control
                    value={note}
                    onChangeText={value => {
                      setNote(value);
                      if (noteError) setNoteError('');
                    }}
                    placeholder="Nhập ghi chú xử lý cho báo cáo này"
                    maxLength={1000}
                  />
                  <FormField.Error />
                </FormField>

                <View style={styles.actionRow}>
                  <Button label="Đóng" variant="secondary" disabled={moderateMutation.isPending} onPress={() => setSelectedId(null)} />
                  <View style={styles.flexOne}>
                    <Button label="Xác nhận quyết định" busy={moderateMutation.isPending} onPress={() => submitModeration(item)} />
                  </View>
                </View>
              </View>
            ) : (
              <Button label="Xử lý báo cáo" variant="secondary" onPress={() => openReport(item)} />
            )}
          </View>
        );
      }}
    />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flexOne: {flex: 1},
  list: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl},
  header: {gap: spacing.sm},
  titleRow: {flexDirection: 'row', alignItems: 'center', gap: 12},
  headIcon: {width: 40, height: 40, borderRadius: 12, backgroundColor: colors.warningSurface, alignItems: 'center', justifyContent: 'center'},
  subtitle: {fontSize: 13, color: colors.muted, marginTop: 1},
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 15,
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4,
    borderLeftColor: '#D99A2B',
  },
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  categoryPill: {backgroundColor: colors.roseSurface, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 4},
  categoryText: {fontSize: 12, fontWeight: '800', color: colors.rose},
  title: {fontSize: 15, fontWeight: '800', color: colors.brand},
  desc: {fontSize: 14, color: colors.text, lineHeight: 20},
  metaRow: {flexDirection: 'row', alignItems: 'center', gap: 5},
  meta: {fontSize: 12, color: colors.muted},
  form: {gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: 12, marginTop: 4},
  decisionRow: {flexDirection: 'row', gap: spacing.sm},
  decisionChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  decisionResolve: {backgroundColor: colors.success, borderColor: colors.success},
  decisionDismiss: {backgroundColor: colors.rose, borderColor: colors.rose},
  decisionText: {fontSize: 13, fontWeight: '700', color: colors.muted, textAlign: 'center'},
  decisionTextSelected: {color: colors.surface},
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  toggleActive: {borderColor: '#F2C9C3', backgroundColor: colors.dangerSurface},
  toggleLabel: {fontSize: 13, fontWeight: '700', color: colors.text},
  togglePill: {backgroundColor: colors.surface, borderRadius: radii.pill, paddingHorizontal: 10, paddingVertical: 3},
  togglePillActive: {backgroundColor: colors.danger},
  toggleValue: {fontSize: 12, fontWeight: '800', color: colors.muted},
  toggleValueActive: {color: colors.surface},
  actionRow: {flexDirection: 'row', gap: spacing.sm},
  banner: {borderRadius: 12, padding: 12, borderWidth: 1},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  errorText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  successBanner: {backgroundColor: colors.successSurface, borderColor: '#C5E6DA'},
  successText: {color: colors.success, fontSize: 13, fontWeight: '600'},
});
