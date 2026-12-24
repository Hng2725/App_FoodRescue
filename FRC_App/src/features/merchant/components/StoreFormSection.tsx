import {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {assertApiSession, currentApiSession} from '../../../shared/api/client';
import {ApiError, errorMessage, validationFields} from '../../../shared/api/envelope';
import {queryClient} from '../../../shared/api/query-client';
import {colors, radii, spacing} from '../../../shared/theme/tokens';
import {Button, Card, typography} from '../../../shared/ui/components';
import {FormField} from '../../../shared/ui/FormField';
import {UploadField} from '../../../shared/ui/UploadField';
import {requestCatalogLocation} from '../../discovery/location';
import {
  merchantApi,
  merchantKeys,
  type BusinessHourInput,
  type StoreRecord,
} from '../api/merchant-api';

const DAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

function formatTime(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const match = raw.match(/(\d{2}:\d{2})/);
  return match ? match[1] : fallback;
}

function initialHours(store?: StoreRecord): BusinessHourInput[] {
  const byDay = new Map(store?.businessHours.map(item => [item.dayOfWeek, item]));
  return Array.from({length: 7}, (_, day) => {
    const existing = byDay.get(day);
    return existing
      ? {
          dayOfWeek: day,
          isClosed: existing.isClosed,
          opensAt: existing.isClosed ? undefined : formatTime(existing.opensAt, '08:00'),
          closesAt: existing.isClosed ? undefined : formatTime(existing.closesAt, '20:00'),
        }
      : {dayOfWeek: day, isClosed: false, opensAt: '08:00', closesAt: '20:00'};
  });
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 180);
}

export function StoreFormSection({
  userId,
  merchantId,
  store,
  onDone,
  onCancel,
  onPlanLimitReached,
}: {
  userId: string;
  merchantId: string;
  store?: StoreRecord;
  onDone(): void;
  onCancel(): void;
  onPlanLimitReached(): void;
}) {
  const [code, setCode] = useState(store?.code ?? '');
  const [name, setName] = useState(store?.name ?? '');
  const [slug, setSlug] = useState(store?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(Boolean(store));
  const [phone, setPhone] = useState(store?.phone ?? '');
  const [addressLine, setAddressLine] = useState(store?.addressLine ?? '');
  const [ward, setWard] = useState(store?.ward ?? '');
  const [district, setDistrict] = useState(store?.district ?? '');
  const [city, setCity] = useState(store?.city ?? 'TP. Hồ Chí Minh');
  const [latitude, setLatitude] = useState(store?.latitude != null ? String(store.latitude) : '');
  const [longitude, setLongitude] = useState(store?.longitude != null ? String(store.longitude) : '');
  const [locating, setLocating] = useState(false);
  const [description, setDescription] = useState(store?.description ?? '');
  const [coverFileId, setCoverFileId] = useState<string | undefined>(store?.coverFileId ?? undefined);
  const [hours, setHours] = useState<BusinessHourInput[]>(() => initialHours(store));
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [planBlocked, setPlanBlocked] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string | undefined>>({});

  function updateHour(dayOfWeek: number, patch: Partial<BusinessHourInput>) {
    setHours(prev =>
      prev.map(item => (item.dayOfWeek === dayOfWeek ? {...item, ...patch} : item)),
    );
  }

  async function save() {
    if (busy) return;
    const resolvedSlug = (slug.trim() || toSlug(name)).trim();
    const errors: Record<string, string> = {};
    if (!code.trim()) errors.code = 'Nhập mã chi nhánh.';
    if (name.trim().length < 2) errors.name = 'Tên chi nhánh cần ít nhất 2 ký tự.';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(resolvedSlug)) {
      errors.slug = 'Slug chỉ gồm chữ thường, số và dấu gạch ngang.';
    }
    if (addressLine.trim().length < 2) errors.addressLine = 'Nhập địa chỉ chi nhánh.';
    if (city.trim().length < 2) errors.city = 'Nhập thành phố.';
    const latText = latitude.trim();
    const lngText = longitude.trim();
    const parsedLat = latText ? Number(latText) : undefined;
    const parsedLng = lngText ? Number(lngText) : undefined;
    if ((latText && !lngText) || (!latText && lngText)) {
      errors.coordinates = 'Nhập đủ cả vĩ độ và kinh độ hoặc để trống cả hai.';
    } else if (
      (parsedLat !== undefined && (!Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90)) ||
      (parsedLng !== undefined && (!Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180))
    ) {
      errors.coordinates = 'Tọa độ không hợp lệ (vĩ độ -90..90, kinh độ -180..180).';
    }
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setNotice('Vui lòng kiểm tra lại thông tin chi nhánh.');
      return;
    }

    setFieldErrors({});
    setNotice('');
    setPlanBlocked(false);
    setBusy(true);
    const owner = currentApiSession();
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        slug: resolvedSlug,
        addressLine: addressLine.trim(),
        city: city.trim(),
        ...(parsedLat !== undefined && parsedLng !== undefined ? {latitude: parsedLat, longitude: parsedLng} : {}),
        ...(phone.trim() ? {phone: phone.trim()} : {}),
        ...(ward.trim() ? {ward: ward.trim()} : {}),
        ...(district.trim() ? {district: district.trim()} : {}),
        ...(description.trim() ? {description: description.trim()} : {}),
        ...(coverFileId ? {coverFileId} : {}),
        businessHours: hours.map(hour =>
          hour.isClosed
            ? {dayOfWeek: hour.dayOfWeek, isClosed: true}
            : {
                dayOfWeek: hour.dayOfWeek,
                isClosed: false,
                opensAt: hour.opensAt ?? '08:00',
                closesAt: hour.closesAt ?? '20:00',
              },
        ),
      };
      if (store) {
        await merchantApi.updateStore(store.id, payload);
      } else {
        await merchantApi.createStore(merchantId, payload);
      }
      assertApiSession(owner);
      await queryClient.invalidateQueries({queryKey: merchantKeys(userId).stores(merchantId)});
      await queryClient.invalidateQueries({queryKey: merchantKeys(userId).subscription(merchantId)});
      onDone();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'PLAN_LIMIT_REACHED') {
        setPlanBlocked(true);
      }
      const fields = validationFields(error);
      setFieldErrors({
        code: fields.includes('code') ? 'Mã chi nhánh không hợp lệ.' : undefined,
        name: fields.includes('name') ? 'Tên chi nhánh không hợp lệ.' : undefined,
        slug: fields.includes('slug') ? 'Slug không hợp lệ.' : undefined,
        addressLine: fields.includes('addressLine') ? 'Địa chỉ không hợp lệ.' : undefined,
        city: fields.includes('city') ? 'Thành phố không hợp lệ.' : undefined,
      });
      setNotice(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={styles.card}>
      <Text style={typography.section}>
        {store ? `Cập nhật chi nhánh ${store.name}` : 'Tạo chi nhánh mới'}
      </Text>

      <FormField label="Mã chi nhánh" error={fieldErrors.code}>
        <FormField.Label />
        <FormField.Control value={code} onChangeText={setCode} placeholder="CN01" maxLength={40} />
        <FormField.Error />
      </FormField>

      <FormField label="Tên chi nhánh" error={fieldErrors.name}>
        <FormField.Label />
        <FormField.Control
          value={name}
          onChangeText={val => {
            setName(val);
            if (!slugEdited) setSlug(toSlug(val));
          }}
          placeholder="Bếp Xanh - Cơ sở 1"
          maxLength={150}
        />
        <FormField.Error />
      </FormField>

      <FormField label="Đường dẫn (slug)" error={fieldErrors.slug}>
        <FormField.Label />
        <FormField.Control
          value={slug}
          onChangeText={val => {
            setSlugEdited(val.trim().length > 0);
            setSlug(val);
          }}
          placeholder="bep-xanh-co-so-1"
          autoCapitalize="none"
          maxLength={180}
        />
        <FormField.Error />
      </FormField>

      <FormField label="Địa chỉ" error={fieldErrors.addressLine}>
        <FormField.Label />
        <FormField.Control value={addressLine} onChangeText={setAddressLine} maxLength={255} />
        <FormField.Error />
      </FormField>

      <FormField label="Phường / Xã (tuỳ chọn)">
        <FormField.Label />
        <FormField.Control value={ward} onChangeText={setWard} maxLength={100} />
      </FormField>

      <FormField label="Quận / Huyện (tuỳ chọn)">
        <FormField.Label />
        <FormField.Control value={district} onChangeText={setDistrict} maxLength={100} />
      </FormField>

      <FormField label="Thành phố" error={fieldErrors.city}>
        <FormField.Label />
        <FormField.Control value={city} onChangeText={setCity} maxLength={100} />
        <FormField.Error />
      </FormField>

      <View style={styles.coordSection}>
        <View style={styles.coordRow}>
          <View style={styles.coordInput}>
            <FormField label="Vĩ độ (tuỳ chọn)">
              <FormField.Label />
              <FormField.Control
                value={latitude}
                onChangeText={setLatitude}
                placeholder="10.8708"
                keyboardType="decimal-pad"
              />
            </FormField>
          </View>
          <View style={styles.coordInput}>
            <FormField label="Kinh độ (tuỳ chọn)">
              <FormField.Label />
              <FormField.Control
                value={longitude}
                onChangeText={setLongitude}
                placeholder="106.8032"
                keyboardType="decimal-pad"
              />
            </FormField>
          </View>
        </View>
        <Button
          label="Lấy vị trí hiện tại"
          variant="secondary"
          busy={locating}
          disabled={busy || locating}
          onPress={async () => {
            setLocating(true);
            setFieldErrors(prev => ({...prev, coordinates: undefined}));
            try {
              const pos = await requestCatalogLocation();
              setLatitude(pos.latitude.toFixed(6));
              setLongitude(pos.longitude.toFixed(6));
            } catch (error) {
              setFieldErrors(prev => ({
                ...prev,
                coordinates: error instanceof Error ? error.message : 'Chưa lấy được vị trí.',
              }));
            } finally {
              setLocating(false);
            }
          }}
        />
        {fieldErrors.coordinates ? <Text style={styles.error}>{fieldErrors.coordinates}</Text> : null}
      </View>

      <FormField label="Số điện thoại chi nhánh (tuỳ chọn)">
        <FormField.Label />
        <FormField.Control value={phone} onChangeText={setPhone} keyboardType="phone-pad" maxLength={30} />
      </FormField>

      <FormField label="Mô tả (tuỳ chọn)">
        <FormField.Label />
        <FormField.Control value={description} onChangeText={setDescription} multiline />
      </FormField>

      <UploadField
        label={coverFileId ? 'Đổi ảnh bìa chi nhánh' : 'Tải ảnh bìa chi nhánh (tuỳ chọn)'}
        category="STORE_COVER"
        onUploaded={file => setCoverFileId(file.id)}
      />

      <View style={styles.hoursBlock}>
        <Text style={styles.hoursTitle}>Giờ mở cửa trong tuần</Text>
        {hours.map(hour => (
          <View key={hour.dayOfWeek} style={styles.hourRow}>
            <Text style={styles.dayLabel}>{DAY_LABELS[hour.dayOfWeek]}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => updateHour(hour.dayOfWeek, {isClosed: !hour.isClosed})}
              style={[styles.toggleChip, hour.isClosed && styles.closedChip]}>
              <Text style={styles.toggleText}>{hour.isClosed ? 'Đóng' : 'Mở'}</Text>
            </Pressable>
            {!hour.isClosed ? (
              <View style={styles.timePair}>
                <FormField label={`Giờ mở ${DAY_LABELS[hour.dayOfWeek]}`}>
                  <FormField.Control
                    value={hour.opensAt ?? '08:00'}
                    onChangeText={val => updateHour(hour.dayOfWeek, {opensAt: val})}
                    placeholder="08:00"
                    style={styles.timeInput}
                    maxLength={5}
                  />
                </FormField>
                <Text style={styles.dash}>-</Text>
                <FormField label={`Giờ đóng ${DAY_LABELS[hour.dayOfWeek]}`}>
                  <FormField.Control
                    value={hour.closesAt ?? '20:00'}
                    onChangeText={val => updateHour(hour.dayOfWeek, {closesAt: val})}
                    placeholder="20:00"
                    style={styles.timeInput}
                    maxLength={5}
                  />
                </FormField>
              </View>
            ) : (
              <Text style={styles.closedNote}>Nghỉ cả ngày</Text>
            )}
          </View>
        ))}
      </View>

      {notice ? (
        <Text accessibilityLiveRegion="polite" style={styles.error}>
          {notice}
        </Text>
      ) : null}

      {planBlocked ? (
        <Button label="Xem / Nâng cấp gói đăng ký" variant="secondary" onPress={onPlanLimitReached} />
      ) : null}

      <View style={styles.actions}>
        <Button label="Lưu chi nhánh" onPress={save} busy={busy} />
        <Button label="Hủy" variant="plain" onPress={onCancel} disabled={busy} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {gap: spacing.md},
  coordSection: {gap: spacing.sm},
  coordRow: {flexDirection: 'row', gap: spacing.sm},
  coordInput: {flex: 1},
  hoursBlock: {gap: spacing.sm},
  hoursTitle: {color: colors.text, fontSize: 14, fontWeight: '700'},
  hourRow: {flexDirection: 'row', alignItems: 'center', gap: spacing.sm},
  dayLabel: {width: 28, color: colors.text, fontWeight: '700'},
  toggleChip: {
    borderRadius: radii.pill,
    backgroundColor: colors.tint,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  closedChip: {backgroundColor: colors.dangerSurface},
  toggleText: {color: colors.text, fontSize: 12, fontWeight: '700'},
  timePair: {flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6},
  timeInput: {minHeight: 38, paddingVertical: 6, paddingHorizontal: 10, fontSize: 14, width: 76},
  dash: {color: colors.muted},
  closedNote: {color: colors.muted, fontSize: 13},
  error: {color: colors.danger, fontSize: 14},
  actions: {gap: spacing.xs},
});
