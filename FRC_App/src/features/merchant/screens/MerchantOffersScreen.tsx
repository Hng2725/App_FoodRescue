import {useState} from 'react';
import {FlatList, StyleSheet, Text, View} from 'react-native';
import {useInfiniteQuery} from '@tanstack/react-query';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Screen,
  StatusBadge,
  typography,
} from '../../../shared/ui/components';
import {
  merchantOfferKeys,
  merchantOffersApi,
  type ManagedOffer,
  type OfferStatus,
} from '../api/offers-api';

type Props = NativeStackScreenProps<RootParamList, 'MerchantOffers'>;

const STATUS_LABEL: Record<OfferStatus, string> = {
  DRAFT: 'Bản nháp',
  SCHEDULED: 'Đã lên lịch',
  PUBLISHED: 'Đang mở bán',
  SOLD_OUT: 'Hết suất',
  ENDED: 'Đã kết thúc',
  CANCELLED: 'Đã hủy',
  HIDDEN: 'Bị ẩn',
};

const vnd = new Intl.NumberFormat('vi-VN');

export function MerchantOffersScreen({navigation, route}: Props) {
  const {merchantId, storeId, storeName} = route.params;
  const user = useSession(state => state.user);
  const [busyId, setBusyId] = useState('');
  const [notice, setNotice] = useState<{error: boolean; text: string}>();

  const offersQuery = useInfiniteQuery({
    queryKey: merchantOfferKeys(user?.id ?? 'guest', merchantId, storeId).all,
    enabled: Boolean(user),
    initialPageParam: undefined as string | undefined,
    queryFn: ({pageParam}) =>
      merchantOffersApi.listBranchOffers(merchantId, storeId, pageParam),
    getNextPageParam: lastPage => lastPage.nextCursor ?? undefined,
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để quản lý suất ăn"
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  const items = offersQuery.data?.pages.flatMap(page => page.items) ?? [];

  async function runOfferAction(
    key: string,
    action: () => Promise<unknown>,
    successText: string,
  ) {
    if (busyId || !user) return;
    setNotice(undefined);
    setBusyId(key);
    const owner = currentApiSession();
    try {
      await action();
      assertApiSession(owner);
      await queryClient.invalidateQueries({
        queryKey: merchantOfferKeys(user.id, merchantId, storeId).all,
      });
      await queryClient.invalidateQueries({queryKey: ['offers']});
      setNotice({error: false, text: successText});
    } catch (error) {
      setNotice({error: true, text: errorMessage(error)});
    } finally {
      setBusyId('');
    }
  }

  function renderOffer({item}: {item: ManagedOffer}) {
    const canEdit = item.status === 'DRAFT' || item.status === 'SCHEDULED';
    const canCancel =
      item.status === 'DRAFT' ||
      item.status === 'SCHEDULED' ||
      item.status === 'PUBLISHED';

    return (
      <Card style={styles.card}>
        <View style={styles.headerRow}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.price}>
              {vnd.format(item.rescuePriceVnd)} đ{' '}
              <Text style={styles.originalPrice}>
                (gốc {vnd.format(item.originalPriceVnd)} đ)
              </Text>
            </Text>
          </View>
          <StatusBadge label={STATUS_LABEL[item.status] ?? item.status} />
        </View>

        <Text style={styles.meta}>
          Còn {item.availableQuantity}/{item.initialQuantity} suất
        </Text>
        <Text style={styles.meta}>
          Nhận: {item.pickupStartAt} → {item.pickupEndAt}
        </Text>

        <View style={styles.actions}>
          {canEdit ? (
            <>
              <Button
                label="Đăng bán"
                busy={busyId === `publish-${item.id}`}
                onPress={() =>
                  runOfferAction(
                    `publish-${item.id}`,
                    () => merchantOffersApi.publishOffer(merchantId, storeId, item.id),
                    'Đã đăng bán suất ăn.',
                  )
                }
              />
              <Button
                label="Sửa suất ăn"
                variant="secondary"
                onPress={() =>
                  navigation.navigate('EditOffer', {
                    merchantId,
                    storeId,
                    offer: item,
                  })
                }
              />
            </>
          ) : null}
          {canCancel ? (
            <Button
              label="Hủy suất ăn"
              variant="plain"
              busy={busyId === `cancel-${item.id}`}
              onPress={() =>
                runOfferAction(
                  `cancel-${item.id}`,
                  () => merchantOffersApi.cancelOffer(merchantId, storeId, item.id),
                  'Đã hủy suất ăn.',
                )
              }
            />
          ) : null}
        </View>
      </Card>
    );
  }

  return (
    <Screen scroll={false} style={styles.screen}>
      <View style={styles.topBar}>
        {storeName ? <Text style={typography.section}>{storeName}</Text> : null}
        <Button
          label="Tạo suất ăn mới"
          onPress={() => navigation.navigate('EditOffer', {merchantId, storeId})}
        />
        {notice ? (
          <Text
            accessibilityLiveRegion="polite"
            style={notice.error ? styles.error : styles.success}>
            {notice.text}
          </Text>
        ) : null}
      </View>

      {offersQuery.isPending ? (
        <LoadingState label="Đang tải danh sách suất ăn…" />
      ) : offersQuery.isError ? (
        <ErrorState
          title="Không tải được suất ăn"
          message={errorMessage(offersQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {
            offersQuery.refetch();
          }}
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => item.id}
          renderItem={renderOffer}
          contentContainerStyle={styles.list}
          onRefresh={() => {
            offersQuery.refetch();
          }}
          refreshing={offersQuery.isRefetching}
          onEndReached={() => {
            if (offersQuery.hasNextPage && !offersQuery.isFetchingNextPage) {
              offersQuery.fetchNextPage();
            }
          }}
          onEndReachedThreshold={0.4}
          ListEmptyComponent={
            <EmptyState
              title="Chưa có suất ăn nào"
              message="Tạo suất ăn mới để chuẩn bị mở bán cho chi nhánh này."
            />
          }
          ListFooterComponent={
            offersQuery.isFetchingNextPage ? (
              <LoadingState label="Đang tải thêm…" />
            ) : undefined
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {gap: spacing.md},
  topBar: {gap: spacing.sm},
  list: {gap: spacing.md, paddingBottom: spacing.xxl},
  card: {gap: spacing.xs},
  headerRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm},
  headerText: {flex: 1, gap: 2},
  title: {color: colors.text, fontSize: 16, fontWeight: '800'},
  price: {color: colors.primary, fontSize: 15, fontWeight: '700'},
  originalPrice: {color: colors.muted, fontWeight: '400', fontSize: 13},
  meta: {color: colors.muted, fontSize: 13},
  actions: {gap: spacing.xs, paddingTop: spacing.xs},
  error: {color: colors.danger, fontSize: 14},
  success: {color: colors.primary, fontSize: 14, fontWeight: '700'},
});
