import {useCallback, useEffect, useRef, useState} from 'react';
import {FlatList, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import type {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import type {CompositeScreenProps} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Minus from '@frc-icons/minus';
import Plus from '@frc-icons/plus';
import Store from '@frc-icons/store';
import Trash2 from '@frc-icons/trash-2';
import Utensils from '@frc-icons/utensils';
import type {MainTabsParamList, RootParamList} from '../../../app/navigation/route-types';
import {request} from '../../../shared/api/client';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import type {SignedDownload} from '../../../shared/files/download-file';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, typography} from '../../../shared/ui/components';
import {formatPrice} from '../../discovery/discovery-api';
import {canUseBuyerCart, cartApi, cartKey, type CartItem, type CartView} from '../api/cart-api';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabsParamList, 'Cart'>,
  NativeStackScreenProps<RootParamList>
>;

function CartItemPhoto({fileId}: {fileId: string | null}) {
  const [failedUri, setFailedUri] = useState<string>();
  const {data} = useQuery({
    queryKey: ['offer-photo', fileId],
    enabled: Boolean(fileId),
    staleTime: 50 * 60 * 1000,
    queryFn: ({signal}) => request<SignedDownload>(`/files/${encodeURIComponent(fileId ?? '')}/download`, {auth: false, signal}),
  });
  const uri = data?.url;
  return (
    <View style={styles.thumb}>
      {uri && uri !== failedUri ? (
        <Image source={{uri}} style={styles.thumbImage} resizeMode="cover" onError={() => setFailedUri(uri)} />
      ) : (
        <Utensils size={20} color={colors.primary} />
      )}
    </View>
  );
}

function warningText(item: CartItem): string | null {
  if (item.warnings.includes('UNAVAILABLE')) return 'Phần ăn không còn mở bán.';
  if (item.warnings.includes('INSUFFICIENT_STOCK')) {
    return item.availableQuantity > 0
      ? `Chỉ còn ${item.availableQuantity} suất khả dụng.`
      : 'Phần ăn đã hết suất.';
  }
  return null;
}

export function CartScreen({route, navigation}: Props) {
  const user = useSession(state => state.user);
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const canBuy = canUseBuyerCart(user);
  const userId = user?.id;
  const incomingOfferId = route.params?.offerId;
  const handledOfferRef = useRef<string | undefined>(undefined);
  const [conflictOfferId, setConflictOfferId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const cartQuery = useQuery({
    queryKey: cartKey(userId),
    enabled: canBuy,
    queryFn: ({signal}) => cartApi.get(signal),
  });

  const syncCart = useCallback(
    (next: CartView) => {
      queryClient.setQueryData(cartKey(userId), next);
    },
    [queryClient, userId],
  );

  const setItemMutation = useMutation({
    mutationFn: ({offerId, quantity}: {offerId: string; quantity: number}) => cartApi.setItem(offerId, quantity),
    onSuccess: data => {
      setActionError(null);
      setConflictOfferId(null);
      syncCart(data);
    },
    onError: (err, variables) => {
      if (err instanceof ApiError && err.code === 'CART_STORE_CONFLICT') {
        setActionError(null);
        setConflictOfferId(variables.offerId);
        return;
      }
      setActionError(errorMessage(err));
    },
  });

  const removeItemMutation = useMutation({
    mutationFn: (offerId: string) => cartApi.removeItem(offerId),
    onSuccess: data => {
      setActionError(null);
      syncCart(data);
    },
    onError: err => setActionError(errorMessage(err)),
  });

  const clearMutation = useMutation({
    mutationFn: () => cartApi.clear(),
    onSuccess: data => {
      setActionError(null);
      setConflictOfferId(null);
      syncCart(data);
    },
    onError: err => setActionError(errorMessage(err)),
  });

  const switchStoreMutation = useMutation({
    mutationFn: async (offerId: string) => {
      await cartApi.clear();
      return cartApi.setItem(offerId, 1);
    },
    onSuccess: data => {
      setActionError(null);
      setConflictOfferId(null);
      syncCart(data);
    },
    onError: err => {
      queryClient.invalidateQueries({queryKey: cartKey(userId)});
      setActionError(errorMessage(err));
    },
  });

  useEffect(() => {
    if (!canBuy || !incomingOfferId || !cartQuery.isSuccess) return;
    if (handledOfferRef.current === incomingOfferId) return;
    handledOfferRef.current = incomingOfferId;
    const existing = cartQuery.data?.items.find(item => item.offerId === incomingOfferId);
    const nextQty = (existing?.quantity ?? 0) + 1;
    setItemMutation.mutate({offerId: incomingOfferId, quantity: nextQty});
    navigation.setParams({offerId: undefined});
  }, [canBuy, incomingOfferId, cartQuery.isSuccess, cartQuery.data, navigation, setItemMutation]);

  useEffect(() => {
    if (!incomingOfferId) handledOfferRef.current = undefined;
  }, [incomingOfferId]);

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Giỏ phần ăn"
          message="Đăng nhập tài khoản người mua để thêm món và đặt đơn."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (!canBuy) {
    return (
      <Screen>
        <ErrorState
          title="Chưa đủ quyền mua hàng"
          message="Tài khoản cần vai trò người mua (BUYER), đang hoạt động và đã xác minh email."
        />
      </Screen>
    );
  }

  if (cartQuery.isPending && !cartQuery.data) {
    return <Screen><LoadingState label="Đang tải giỏ hàng…" /></Screen>;
  }

  if (cartQuery.isError && !cartQuery.data) {
    return (
      <Screen>
        <ErrorState
          title="Không tải được giỏ hàng"
          message={errorMessage(cartQuery.error)}
          actionLabel="Thử lại"
          onAction={() => {cartQuery.refetch();}}
        />
      </Screen>
    );
  }

  const cart = cartQuery.data;
  const items = cart?.items ?? [];
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0);
  const busy = setItemMutation.isPending || removeItemMutation.isPending || clearMutation.isPending || switchStoreMutation.isPending;
  const hasBlockingWarning = items.some(item => item.warnings.length > 0);

  return (
    <Screen scroll={false} padding={false}>
      <FlatList
        data={items}
        keyExtractor={item => item.offerId}
        contentContainerStyle={[styles.list, items.length === 0 && styles.emptyList]}
        refreshing={cartQuery.isRefetching}
        onRefresh={() => {cartQuery.refetch();}}
        ListHeaderComponent={
          <View style={styles.headerBlock}>
            {cart?.storeName ? (
              <View style={styles.storeBanner}>
                <View style={styles.storeBadge}>
                  <Store size={14} color={colors.surface} />
                  <Text style={styles.storeBadgeText}>Đặt tại 1 cửa hàng</Text>
                </View>
                <Text style={styles.storeName}>{cart.storeName}</Text>
                <Text style={styles.storeMeta}>Tổng {totalQty} phần ăn giải cứu · Nhận trực tiếp tại quầy</Text>
              </View>
            ) : null}
            {conflictOfferId ? (
              <Card style={styles.conflictCard}>
                <Text style={styles.conflictTitle}>Đổi cửa hàng trong giỏ?</Text>
                <Text style={typography.body}>
                  Giỏ hiện có món từ cửa hàng khác. Xóa giỏ hiện tại để thêm phần ăn mới hoặc giữ nguyên giỏ cũ.
                </Text>
                <View style={styles.conflictActions}>
                  <Button
                    label="Giữ giỏ hiện tại"
                    variant="secondary"
                    disabled={busy}
                    onPress={() => setConflictOfferId(null)}
                  />
                  <Button
                    label="Xóa giỏ và thêm mới"
                    busy={switchStoreMutation.isPending}
                    disabled={busy}
                    onPress={() => switchStoreMutation.mutate(conflictOfferId)}
                  />
                </View>
              </Card>
            ) : null}
            {actionError ? (
              <Card style={styles.errorBanner}>
                <Text accessibilityLiveRegion="polite" style={styles.errorText}>{actionError}</Text>
              </Card>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          <EmptyState
            title="Giỏ hàng đang trống"
            message="Khám phá các phần ăn cứu hộ quanh bạn và thêm vào giỏ."
            actionLabel="Khám phá phần ăn"
            onAction={() => navigation.navigate('Main', {screen: 'Explore'})}
          />
        }
        renderItem={({item}) => {
          const warn = warningText(item);
          return (
            <View style={styles.itemCard}>
              <View style={styles.itemTop}>
                <CartItemPhoto fileId={item.imageFileId} />
                <View style={styles.itemInfo}>
                  <Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text>
                  <View style={styles.priceRow}>
                    <Text style={styles.itemTotal}>{formatPrice(item.lineTotalVnd)}</Text>
                    <Text style={styles.itemPrice}>{formatPrice(item.unitPriceVnd)}/suất</Text>
                  </View>
                  <Text style={styles.stockText}>Còn {item.availableQuantity} suất</Text>
                </View>
              </View>
              {warn ? <Text style={styles.warningText}>{warn}</Text> : null}
              <View style={styles.itemFoot}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xóa ${item.title}`}
                  disabled={busy}
                  onPress={() => removeItemMutation.mutate(item.offerId)}
                  style={styles.removeChip}>
                  <Trash2 size={14} color={colors.danger} />
                  <Text style={styles.removeChipText}>Bỏ món</Text>
                </Pressable>
                <View style={styles.pillStepper}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Giảm số lượng ${item.title}`}
                    disabled={busy}
                    hitSlop={8}
                    onPress={() => {
                      if (item.quantity <= 1) removeItemMutation.mutate(item.offerId);
                      else setItemMutation.mutate({offerId: item.offerId, quantity: item.quantity - 1});
                    }}
                    style={styles.pillStepBtn}>
                    <Minus size={14} color={colors.brand} />
                  </Pressable>
                  <Text style={styles.qtyValue}>{item.quantity}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tăng số lượng ${item.title}`}
                    disabled={busy || item.warnings.includes('UNAVAILABLE')}
                    hitSlop={8}
                    onPress={() => setItemMutation.mutate({offerId: item.offerId, quantity: item.quantity + 1})}
                    style={styles.pillStepBtn}>
                    <Plus size={14} color={colors.brand} />
                  </Pressable>
                </View>
              </View>
            </View>
          );
        }}
      />
      {items.length > 0 ? (
        <View style={[styles.footer, {paddingBottom: insets.bottom + spacing.md}]}>
          <View style={styles.summaryRow}>
            <View>
              <Text style={styles.summaryLabel}>Tổng tạm tính</Text>
              <Text style={styles.summaryHint}>Giá chính thức được tính lại khi đặt đơn</Text>
            </View>
            <Text style={styles.summaryValue}>{formatPrice(cart?.previewTotalVnd ?? 0)}</Text>
          </View>
          <View style={styles.footerButtons}>
            <Button label="Xóa giỏ" variant="secondary" disabled={busy} busy={clearMutation.isPending} onPress={() => clearMutation.mutate()} />
            <View style={styles.primaryWrap}>
              <Button
                label="Đặt món"
                disabled={busy || hasBlockingWarning}
                onPress={() => navigation.navigate('Checkout')}
              />
            </View>
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: {padding: spacing.lg, gap: spacing.md, paddingBottom: spacing.xxl},
  emptyList: {flexGrow: 1, justifyContent: 'center'},
  headerBlock: {gap: spacing.md},
  storeBanner: {
    backgroundColor: '#EAF5F1',
    borderRadius: 16,
    padding: 16,
    gap: 4,
    borderWidth: 1,
    borderColor: '#C5E6DA',
  },
  storeBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.success,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 4,
  },
  storeBadgeText: {color: colors.surface, fontSize: 11, fontWeight: '800'},
  storeName: {fontSize: 18, fontWeight: '800', color: colors.brand},
  storeMeta: {fontSize: 13, color: colors.muted},
  conflictCard: {backgroundColor: colors.warningSurface, borderColor: '#F1DFAF', gap: spacing.sm},
  conflictTitle: {fontSize: 16, fontWeight: '800', color: colors.warning},
  conflictActions: {gap: spacing.sm, marginTop: spacing.xs},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: '#F2C9C3'},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  itemTop: {flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md},
  thumb: {
    width: 66,
    height: 66,
    borderRadius: 10,
    backgroundColor: colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: {width: '100%', height: '100%'},
  itemInfo: {flex: 1, gap: 3},
  itemTitle: {fontSize: 15, fontWeight: '700', color: colors.text},
  priceRow: {flexDirection: 'row', alignItems: 'baseline', gap: 8},
  itemTotal: {fontSize: 16, fontWeight: '800', color: colors.primary},
  itemPrice: {fontSize: 12, color: colors.muted},
  stockText: {fontSize: 12, color: colors.success, fontWeight: '600'},
  warningText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  itemFoot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingTop: 10,
  },
  removeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: colors.dangerSurface,
  },
  removeChipText: {fontSize: 12, fontWeight: '700', color: colors.danger},
  pillStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.tint,
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  pillStepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyValue: {minWidth: 20, textAlign: 'center', fontSize: 15, fontWeight: '800', color: colors.brand},
  footer: {
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.md,
  },
  summaryRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  summaryLabel: {fontSize: 14, fontWeight: '700', color: colors.text},
  summaryHint: {fontSize: 12, color: colors.muted},
  summaryValue: {fontSize: 21, fontWeight: '800', color: colors.primary},
  footerButtons: {flexDirection: 'row', gap: spacing.sm},
  primaryWrap: {flex: 1},
});
