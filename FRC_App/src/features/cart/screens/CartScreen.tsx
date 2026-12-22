import {useCallback, useEffect, useRef, useState} from 'react';
import {FlatList, Image, Pressable, StyleSheet, Text, View} from 'react-native';
import type {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import type {CompositeScreenProps} from '@react-navigation/native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useMutation, useQuery, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Minus from '@frc-icons/minus';
import Plus from '@frc-icons/plus';
import Trash2 from '@frc-icons/trash-2';
import Utensils from '@frc-icons/utensils';
import type {MainTabsParamList, RootParamList} from '../../../app/navigation/route-types';
import {ApiError, errorMessage} from '../../../shared/api/envelope';
import type {SignedDownload} from '../../../shared/files/download-file';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, LoadingState, Screen, StatusBadge, typography} from '../../../shared/ui/components';
import {formatPrice} from '../../discovery/discovery-api';
import {canUseBuyerCart, cartApi, cartKey, type CartItem, type CartView} from '../api/cart-api';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabsParamList, 'Cart'>,
  NativeStackScreenProps<RootParamList>
>;

function CartItemPhoto({fileId}: {fileId: string | null}) {
  const [failed, setFailed] = useState(false);
  const {data} = useApiResource<SignedDownload>(
    ['cart-item-photo', fileId],
    `/files/${encodeURIComponent(fileId ?? '')}/download`,
    {enabled: Boolean(fileId), auth: false},
  );
  const uri = data?.url;
  return (
    <View style={styles.thumb}>
      {uri && !failed ? (
        <Image source={{uri}} style={styles.thumbImage} resizeMode="cover" onError={() => setFailed(true)} />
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
      queryClient.invalidateQueries({queryKey: cartKey(userId)});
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
    onError: err => setActionError(errorMessage(err)),
  });

  useEffect(() => {
    if (!canBuy || !incomingOfferId || cartQuery.isPending) return;
    if (handledOfferRef.current === incomingOfferId) return;
    handledOfferRef.current = incomingOfferId;
    const existing = cartQuery.data?.items.find(item => item.offerId === incomingOfferId);
    const nextQty = (existing?.quantity ?? 0) + 1;
    setItemMutation.mutate({offerId: incomingOfferId, quantity: nextQty});
    navigation.setParams({offerId: undefined});
  }, [canBuy, incomingOfferId, cartQuery.isPending, cartQuery.data, navigation, setItemMutation]);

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
              <View style={styles.storeRow}>
                <Text style={styles.storeName}>{cart.storeName}</Text>
                <StatusBadge label="1 cửa hàng / giỏ" />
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
            <Card style={styles.itemCard}>
              <View style={styles.itemTop}>
                <CartItemPhoto fileId={item.imageFileId} />
                <View style={styles.itemInfo}>
                  <Text style={styles.itemTitle} numberOfLines={2}>{item.title}</Text>
                  <Text style={styles.itemPrice}>{formatPrice(item.unitPriceVnd)} / suất</Text>
                  <Text style={styles.itemTotal}>Tạm tính: {formatPrice(item.lineTotalVnd)}</Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xóa ${item.title}`}
                  disabled={busy}
                  onPress={() => removeItemMutation.mutate(item.offerId)}
                  style={styles.iconButton}>
                  <Trash2 size={18} color={colors.danger} />
                </Pressable>
              </View>
              {warn ? <Text style={styles.warningText}>{warn}</Text> : null}
              <View style={styles.qtyRow}>
                <Text style={styles.stockText}>Còn {item.availableQuantity} suất</Text>
                <View style={styles.stepper}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Giảm số lượng ${item.title}`}
                    disabled={busy}
                    onPress={() => {
                      if (item.quantity <= 1) removeItemMutation.mutate(item.offerId);
                      else setItemMutation.mutate({offerId: item.offerId, quantity: item.quantity - 1});
                    }}
                    style={styles.stepButton}>
                    <Minus size={16} color={colors.text} />
                  </Pressable>
                  <Text style={styles.qtyValue}>{item.quantity}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Tăng số lượng ${item.title}`}
                    disabled={busy || item.warnings.includes('UNAVAILABLE')}
                    onPress={() => setItemMutation.mutate({offerId: item.offerId, quantity: item.quantity + 1})}
                    style={styles.stepButton}>
                    <Plus size={16} color={colors.text} />
                  </Pressable>
                </View>
              </View>
            </Card>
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
  storeRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  storeName: {flex: 1, fontSize: 16, fontWeight: '800', color: colors.text},
  conflictCard: {backgroundColor: colors.tint, borderColor: colors.primary, gap: spacing.sm},
  conflictTitle: {fontSize: 16, fontWeight: '800', color: colors.brand},
  conflictActions: {gap: spacing.sm, marginTop: spacing.xs},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  itemCard: {gap: spacing.sm},
  itemTop: {flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md},
  thumb: {width: 60, height: 60, borderRadius: radii.small, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center', overflow: 'hidden'},
  thumbImage: {width: '100%', height: '100%'},
  itemInfo: {flex: 1, gap: 2},
  itemTitle: {fontSize: 15, fontWeight: '700', color: colors.text},
  itemPrice: {fontSize: 13, color: colors.muted},
  itemTotal: {fontSize: 14, fontWeight: '700', color: colors.primary},
  iconButton: {padding: spacing.xs},
  warningText: {color: colors.danger, fontSize: 13, fontWeight: '600'},
  qtyRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border, paddingTop: spacing.sm},
  stockText: {fontSize: 13, color: colors.muted},
  stepper: {flexDirection: 'row', alignItems: 'center', gap: spacing.md},
  stepButton: {width: 34, height: 34, borderRadius: radii.small, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background},
  qtyValue: {minWidth: 24, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.text},
  footer: {backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingHorizontal: spacing.lg, paddingTop: spacing.md, gap: spacing.md},
  summaryRow: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm},
  summaryLabel: {fontSize: 14, fontWeight: '700', color: colors.text},
  summaryHint: {fontSize: 12, color: colors.muted},
  summaryValue: {fontSize: 20, fontWeight: '800', color: colors.primary},
  footerButtons: {flexDirection: 'row', gap: spacing.sm},
  primaryWrap: {flex: 1},
});
