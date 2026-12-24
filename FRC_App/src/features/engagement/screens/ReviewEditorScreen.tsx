import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import {useMutation, useQueryClient} from '@tanstack/react-query';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Star from '@frc-icons/star';
import type {RootParamList} from '../../../app/navigation/route-types';
import {errorMessage} from '../../../shared/api/envelope';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, ErrorState, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {canUseBuyerCart} from '../../cart/api/cart-api';
import {ordersKeys} from '../../orders/api/orders-api';
import {engagementApi, engagementKeys} from '../api/engagement-api';

type Props = NativeStackScreenProps<RootParamList, 'ReviewEditor'>;

const RATINGS = [1, 2, 3, 4, 5] as const;

export function ReviewEditorScreen({route, navigation}: Props) {
  const {orderId, storeId, reviewId, initialRating, initialComment} = route.params;
  const user = useSession(state => state.user);
  const queryClient = useQueryClient();
  const insets = useSafeAreaInsets();
  const isEditing = Boolean(reviewId);
  const canSubmit = isEditing ? Boolean(user) : canUseBuyerCart(user);

  const [rating, setRating] = useState<number>(initialRating ?? 5);
  const [comment, setComment] = useState<string>(initialComment ?? '');
  const [notice, setNotice] = useState<{error: boolean; text: string} | null>(null);

  const mutation = useMutation({
    mutationFn: () => {
      const payload = {rating, comment: comment.trim() || undefined};
      return reviewId
        ? engagementApi.updateReview(reviewId, payload)
        : engagementApi.createReview(orderId, payload);
    },
    onSuccess: saved => {
      setNotice({error: false, text: isEditing ? 'Đã cập nhật đánh giá.' : 'Đã gửi đánh giá thành công.'});
      queryClient.invalidateQueries({queryKey: ordersKeys.detail(user?.id, orderId)});
      queryClient.invalidateQueries({queryKey: ordersKeys.list(user?.id)});
      const targetStoreId = storeId ?? saved.storeId;
      if (targetStoreId) {
        queryClient.invalidateQueries({queryKey: engagementKeys.storeReviews(targetStoreId)});
      }
    },
    onError: err => setNotice({error: true, text: errorMessage(err)}),
  });

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đánh giá suất ăn"
          message="Đăng nhập để viết đánh giá cho đơn hàng đã nhận."
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  if (!canSubmit) {
    return (
      <Screen>
        <ErrorState
          title="Chưa đủ quyền đánh giá"
          message="Chỉ tài khoản người mua (BUYER) đang hoạt động mới có thể gửi đánh giá mới."
        />
      </Screen>
    );
  }

  return (
    <Screen keyboard style={[styles.container, {paddingBottom: insets.bottom + spacing.xl}]}>
      <Card style={styles.card}>
        <Text accessibilityRole="header" style={typography.section}>
          {isEditing ? 'Chỉnh sửa đánh giá' : 'Đánh giá suất ăn'}
        </Text>
        <Text style={typography.body}>Chọn mức độ hài lòng của bạn (1 đến 5 sao):</Text>
        <View style={styles.starsRow} accessibilityRole="radiogroup" accessibilityLabel="Số sao đánh giá">
          {RATINGS.map(value => {
            const selected = value === rating;
            const active = value <= rating;
            return (
              <Pressable
                key={value}
                accessibilityRole="radio"
                accessibilityLabel={`${value} sao`}
                accessibilityState={{selected}}
                onPress={() => setRating(value)}
                style={[styles.starChip, active && styles.starChipActive]}>
                <Star size={18} color={active ? colors.surface : colors.primary} />
                <Text style={[styles.starText, active && styles.starTextActive]}>{value}</Text>
              </Pressable>
            );
          })}
        </View>
        <FormField label="Nhận xét (không bắt buộc)">
          <FormField.Label />
          <FormField.Control
            value={comment}
            onChangeText={setComment}
            placeholder="Chất lượng món ăn, đóng gói, trải nghiệm nhận hàng…"
            multiline
            numberOfLines={4}
            maxLength={1000}
            style={styles.textarea}
          />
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
        label={isEditing ? 'Lưu đánh giá' : 'Gửi đánh giá'}
        busy={mutation.isPending}
        disabled={mutation.isPending}
        onPress={() => {
          if (mutation.isPending) return;
          setNotice(null);
          mutation.mutate();
        }}
      />
      {notice && !notice.error ? (
        <Button label="Quay lại đơn hàng" variant="secondary" onPress={() => navigation.goBack()} />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.md},
  starsRow: {flexDirection: 'row', gap: spacing.sm, justifyContent: 'space-between'},
  starChip: {
    flex: 1,
    minHeight: 46,
    borderRadius: radii.small,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.tint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  starChipActive: {backgroundColor: colors.primary, borderColor: colors.primary},
  starText: {fontSize: 14, fontWeight: '700', color: colors.primary},
  starTextActive: {color: colors.surface},
  textarea: {minHeight: 100, textAlignVertical: 'top'},
  errorBanner: {backgroundColor: colors.dangerSurface, borderColor: colors.danger},
  errorText: {color: colors.danger, fontSize: 14, fontWeight: '600'},
  successBanner: {backgroundColor: colors.tint, borderColor: colors.primary},
  successText: {color: colors.primary, fontSize: 14, fontWeight: '600'},
});
