import {useState} from 'react';
import {FlatList, Pressable, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery, useMutation, useQueryClient} from '@tanstack/react-query';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, StatusBadge, typography} from '../../../shared/ui/components';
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
} from '../api/engagement-api';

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
    <FlatList
      data={items}
      keyExtractor={item => item.id}
      contentContainerStyle={styles.list}
      refreshing={reportsQuery.isRefetching && !reportsQuery.isFetchingNextPage}
      onRefresh={() => {reportsQuery.refetch();}}
      onEndReached={() => {
        if (reportsQuery.hasNextPage && !reportsQuery.isFetching) {
          reportsQuery.fetchNextPage({cancelRefetch: false});
        }
      }}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text accessibilityRole="header" style={typography.section}>Báo cáo chờ xử lý</Text>
          {feedback ? (
            <Card style={feedback.error ? styles.errorBanner : styles.successBanner}>
              <Text accessibilityLiveRegion="polite" style={feedback.error ? styles.errorText : styles.successText}>
                {feedback.text}
              </Text>
            </Card>
          ) : null}
        </View>
      }
      ListEmptyComponent={<EmptyState title="Không còn báo cáo chờ xử lý" />}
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
          <Card style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.title}>{describeReportTarget(item)} · {item.category}</Text>
              <StatusBadge label={REPORT_STATUS_LABELS[item.status]} />
            </View>
            <Text style={typography.body}>{item.description}</Text>
            <Text style={styles.meta}>Tạo lúc: {formatDateTime(item.createdAt)}</Text>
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
                        style={[styles.decisionChip, selected && styles.decisionSelected]}>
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
                    <Text style={styles.toggleValue}>{hideTarget ? 'Có' : 'Không'}</Text>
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
          </Card>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl},
  header: {gap: spacing.sm},
  card: {gap: spacing.sm},
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  title: {flex: 1, fontSize: 15, fontWeight: '700', color: colors.text},
  meta: {fontSize: 12, color: colors.muted},
  form: {gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.sm},
  decisionRow: {flexDirection: 'row', gap: spacing.sm},
  decisionChip: {
    flex: 1,
    minHeight: 42,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  decisionSelected: {backgroundColor: colors.primary, borderColor: colors.primary},
  decisionText: {fontSize: 13, fontWeight: '700', color: colors.primary, textAlign: 'center'},
  decisionTextSelected: {color: colors.surface},
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.sm,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  toggleActive: {borderColor: colors.primary, backgroundColor: colors.tint},
  toggleLabel: {fontSize: 14, fontWeight: '600', color: colors.text},
  toggleValue: {fontSize: 13, fontWeight: '700', color: colors.primary},
  actionRow: {flexDirection: 'row', gap: spacing.sm},
  flexOne: {flex: 1},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  successBanner: {backgroundColor: colors.tint, borderColor: colors.primary},
  successText: {color: colors.primary, fontSize: 14, fontWeight: '600'},
});
