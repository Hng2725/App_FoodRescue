import {FlatList, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useInfiniteQuery} from '@tanstack/react-query';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, StatusBadge, typography} from '../../../shared/ui/components';
import {formatDateTime} from '../../orders/api/orders-api';
import {
  describeReportTarget,
  engagementApi,
  engagementKeys,
  REPORT_STATUS_LABELS,
} from '../api/engagement-api';

type Props = NativeStackScreenProps<RootParamList, 'MyReports'>;

export function MyReportsScreen({navigation}: Props) {
  const user = useSession(state => state.user);

  const reports = useInfiniteQuery({
    queryKey: engagementKeys.myReports(user?.id),
    enabled: Boolean(user),
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam, signal}) => engagementApi.listMyReports(pageParam, signal),
    getNextPageParam: last => last.nextCursor ?? undefined,
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Báo cáo của bạn"
          message="Đăng nhập để theo dõi trạng thái xử lý báo cáo."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (reports.isPending && !reports.data) {
    return <Screen><LoadingState label="Đang tải báo cáo…" /></Screen>;
  }

  if (reports.isError && !reports.data) {
    return (
      <Screen>
        <ErrorState
          title="Không tải được lịch sử báo cáo"
          message={errorMessage(reports.error)}
          actionLabel="Thử lại"
          onAction={() => {reports.refetch();}}
        />
      </Screen>
    );
  }

  const items = reports.data?.pages.flatMap(page => page.items) ?? [];

  return (
    <Screen scroll={false} padding={false}>
      <FlatList
        data={items}
        keyExtractor={item => item.id}
        contentContainerStyle={[styles.list, items.length === 0 && styles.emptyList]}
        refreshing={reports.isRefetching && !reports.isFetchingNextPage}
        onRefresh={() => {reports.refetch();}}
        onEndReached={() => {
          if (reports.hasNextPage && !reports.isFetching) {
            reports.fetchNextPage({cancelRefetch: false});
          }
        }}
        ListEmptyComponent={<EmptyState title="Bạn chưa gửi báo cáo nào" />}
        ListFooterComponent={
          reports.isFetchingNextPage ? (
            <LoadingState label="Đang tải thêm…" />
          ) : reports.isFetchNextPageError ? (
            <Button label="Thử tải thêm" variant="secondary" onPress={() => {reports.fetchNextPage();}} />
          ) : reports.hasNextPage ? (
            <Button label="Tải thêm" variant="secondary" onPress={() => {reports.fetchNextPage();}} />
          ) : undefined
        }
        renderItem={({item}) => (
          <Card style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.title}>{describeReportTarget(item)} · {item.category}</Text>
              <StatusBadge label={REPORT_STATUS_LABELS[item.status]} />
            </View>
            <Text style={typography.body}>{item.description}</Text>
            <Text style={styles.meta}>Gửi lúc: {formatDateTime(item.createdAt)}</Text>
            {item.resolutionNote ? (
              <Text style={styles.resolution}>Kết quả xử lý: {item.resolutionNote}</Text>
            ) : null}
          </Card>
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl},
  emptyList: {flexGrow: 1, justifyContent: 'center'},
  card: {gap: spacing.xs},
  topRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  title: {flex: 1, fontSize: 15, fontWeight: '700', color: colors.text},
  meta: {fontSize: 12, color: colors.muted},
  resolution: {fontSize: 13, fontWeight: '600', color: colors.primary, marginTop: spacing.xs},
});
