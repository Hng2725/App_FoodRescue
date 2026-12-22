import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {NativeStackScreenProps} from '@react-navigation/native-stack';
import type {RootParamList} from '../../../app/navigation/route-types';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {errorMessage, validationFields} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {useApiResource} from '../../../shared/hooks/useApiResource';
import {useSession} from '../../../shared/session/session-store';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, EmptyState, Screen, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {UploadField} from '../../../shared/ui/UploadField';
import {
  merchantOfferKeys,
  merchantOffersApi,
  type AllergenOption,
} from '../api/offers-api';

type Props = NativeStackScreenProps<RootParamList, 'EditOffer'>;

function defaultIso(offsetMinutes: number): string {
  return new Date(Date.now() + offsetMinutes * 60_000).toISOString();
}

export function EditOfferScreen({navigation, route}: Props) {
  const {merchantId, storeId, offer} = route.params;
  const user = useSession(state => state.user);

  const [title, setTitle] = useState(offer?.title ?? '');
  const [description, setDescription] = useState(offer?.description ?? '');
  const [originalPrice, setOriginalPrice] = useState(
    offer ? String(offer.originalPriceVnd) : '',
  );
  const [rescuePrice, setRescuePrice] = useState(
    offer ? String(offer.rescuePriceVnd) : '',
  );
  const [quantity, setQuantity] = useState(
    offer ? String(offer.initialQuantity) : '1',
  );
  const [pickupStartAt, setPickupStartAt] = useState(
    offer?.pickupStartAt ?? defaultIso(60),
  );
  const [pickupEndAt, setPickupEndAt] = useState(
    offer?.pickupEndAt ?? defaultIso(180),
  );
  const [imageFileIds, setImageFileIds] = useState<string[]>(
    () => offer?.images.map(img => img.fileId) ?? [],
  );
  const [allergenIds, setAllergenIds] = useState<string[]>(
    () => offer?.allergens.map(item => item.allergenId) ?? [],
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  const allergensQuery = useApiResource<{items: AllergenOption[]}>(
    merchantOfferKeys(user?.id ?? 'guest', merchantId, storeId).allergens,
    '/offers/allergens',
  );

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

  function toggleAllergen(id: string) {
    setAllergenIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id],
    );
  }

  async function save() {
    if (busy || !user) return;
    const orig = Number(originalPrice.trim());
    const rescue = Number(rescuePrice.trim());
    const qty = Number(quantity.trim());
    const startMs = Date.parse(pickupStartAt.trim());
    const endMs = Date.parse(pickupEndAt.trim());

    const errors: Record<string, string> = {};
    if (title.trim().length < 2) errors.title = 'Tên suất ăn cần ít nhất 2 ký tự.';
    if (!Number.isInteger(orig) || orig < 1) errors.originalPriceVnd = 'Giá gốc phải là số nguyên dương (VND).';
    if (!Number.isInteger(rescue) || rescue < 0) errors.rescuePriceVnd = 'Giá cứu hộ phải là số nguyên >= 0 (VND).';
    if (Number.isInteger(orig) && Number.isInteger(rescue) && rescue >= orig) {
      errors.rescuePriceVnd = 'Giá cứu hộ phải nhỏ hơn giá gốc.';
    }
    if (!Number.isInteger(qty) || qty < 1) errors.initialQuantity = 'Số lượng tồn phải là số nguyên >= 1.';
    if (Number.isNaN(startMs)) errors.pickupStartAt = 'Thời gian bắt đầu nhận chưa đúng định dạng ISO.';
    if (Number.isNaN(endMs) || (!Number.isNaN(startMs) && endMs <= startMs)) {
      errors.pickupEndAt = 'Thời gian kết thúc phải sau thời gian bắt đầu.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setNotice('Vui lòng kiểm tra lại thông tin suất ăn.');
      return;
    }

    setFieldErrors({});
    setNotice('');
    setBusy(true);
    const owner = currentApiSession();
    try {
      const payload = {
        title: title.trim(),
        ...(description.trim() ? {description: description.trim()} : {}),
        originalPriceVnd: orig,
        rescuePriceVnd: rescue,
        initialQuantity: qty,
        pickupStartAt: new Date(startMs).toISOString(),
        pickupEndAt: new Date(endMs).toISOString(),
        imageFileIds,
        allergenIds,
      };
      if (offer) {
        await merchantOffersApi.updateOffer(merchantId, storeId, offer.id, payload);
      } else {
        await merchantOffersApi.createOffer(merchantId, storeId, payload);
      }
      assertApiSession(owner);
      await queryClient.invalidateQueries({
        queryKey: merchantOfferKeys(user.id, merchantId, storeId).all,
      });
      await queryClient.invalidateQueries({queryKey: ['offers']});
      navigation.goBack();
    } catch (error) {
      const fields = validationFields(error);
      setFieldErrors({
        title: fields.includes('title') ? 'Tên suất ăn không hợp lệ.' : undefined,
        originalPriceVnd: fields.includes('originalPriceVnd') ? 'Giá gốc không hợp lệ.' : undefined,
        rescuePriceVnd: fields.includes('rescuePriceVnd') ? 'Giá cứu hộ không hợp lệ.' : undefined,
        initialQuantity: fields.includes('initialQuantity') ? 'Số lượng không hợp lệ.' : undefined,
      });
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const allergens = allergensQuery.data?.items ?? [];

  return (
    <Screen keyboard style={styles.container}>
      <Card style={styles.card}>
        <Text style={typography.section}>
          {offer ? 'Cập nhật suất ăn' : 'Tạo suất ăn mới'}
        </Text>

        <FormField label="Tên suất ăn" error={fieldErrors.title}>
          <FormField.Label />
          <FormField.Control
            value={title}
            onChangeText={setTitle}
            placeholder="Ví dụ: Cơm gà xối mỡ"
            maxLength={160}
          />
          <FormField.Error />
        </FormField>

        <FormField label="Mô tả (tuỳ chọn)">
          <FormField.Label />
          <FormField.Control
            value={description}
            onChangeText={setDescription}
            multiline
            maxLength={2000}
          />
        </FormField>

        <FormField label="Giá gốc (VND)" error={fieldErrors.originalPriceVnd}>
          <FormField.Label />
          <FormField.Control
            value={originalPrice}
            onChangeText={setOriginalPrice}
            keyboardType="numeric"
            placeholder="50000"
          />
          <FormField.Error />
        </FormField>

        <FormField label="Giá cứu hộ (VND)" error={fieldErrors.rescuePriceVnd}>
          <FormField.Label />
          <FormField.Control
            value={rescuePrice}
            onChangeText={setRescuePrice}
            keyboardType="numeric"
            placeholder="25000"
          />
          <FormField.Error />
        </FormField>

        <FormField label="Số lượng tồn" error={fieldErrors.initialQuantity}>
          <FormField.Label />
          <FormField.Control
            value={quantity}
            onChangeText={setQuantity}
            keyboardType="numeric"
            placeholder="5"
          />
          <FormField.Error />
        </FormField>

        <FormField label="Bắt đầu nhận (ISO UTC)" error={fieldErrors.pickupStartAt}>
          <FormField.Label />
          <FormField.Control
            value={pickupStartAt}
            onChangeText={setPickupStartAt}
            autoCapitalize="none"
          />
          <FormField.Error />
        </FormField>

        <FormField label="Kết thúc nhận (ISO UTC)" error={fieldErrors.pickupEndAt}>
          <FormField.Label />
          <FormField.Control
            value={pickupEndAt}
            onChangeText={setPickupEndAt}
            autoCapitalize="none"
          />
          <FormField.Error />
        </FormField>

        <View style={styles.section}>
          <Text style={styles.label}>Ảnh suất ăn ({imageFileIds.length}/8)</Text>
          {imageFileIds.length < 8 ? (
            <UploadField
              label="Thêm ảnh suất ăn"
              category="OFFER_IMAGE"
              onUploaded={file => setImageFileIds(prev => [...prev, file.id])}
            />
          ) : null}
          {imageFileIds.map((fileId, index) => (
            <View key={fileId} style={styles.fileRow}>
              <Text style={styles.fileName}>Ảnh #{index + 1}: {fileId.slice(0, 8)}…</Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setImageFileIds(prev => prev.filter(id => id !== fileId))}>
                <Text style={styles.removeText}>Xóa</Text>
              </Pressable>
            </View>
          ))}
        </View>

        {allergens.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.label}>Thành phần gây dị ứng</Text>
            <View style={styles.chipRow}>
              {allergens.map(item => {
                const selected = allergenIds.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    onPress={() => toggleAllergen(item.id)}
                    style={[styles.chip, selected && styles.activeChip]}>
                    <Text style={[styles.chipText, selected && styles.activeChipText]}>
                      {item.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {notice ? (
          <Text accessibilityLiveRegion="polite" style={styles.error}>
            {notice}
          </Text>
        ) : null}

        <Button label={offer ? 'Lưu thay đổi' : 'Lưu bản nháp'} onPress={save} busy={busy} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {gap: spacing.md},
  card: {gap: spacing.md},
  section: {gap: spacing.xs},
  label: {color: colors.text, fontSize: 14, fontWeight: '700'},
  fileRow: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  fileName: {color: colors.muted, fontSize: 13},
  removeText: {color: colors.danger, fontSize: 13, fontWeight: '700'},
  chipRow: {flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs},
  chip: {
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  activeChip: {backgroundColor: colors.primary, borderColor: colors.primary},
  chipText: {color: colors.text, fontSize: 13, fontWeight: '700'},
  activeChipText: {color: colors.surface},
  error: {color: colors.danger, fontSize: 14},
});
