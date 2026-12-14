import {useState} from 'react';
import {Modal, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import X from '@frc-icons/x';
import {useApiResource} from '../../shared/hooks/useApiResource';
import {colors} from '../../shared/theme/tokens';
import {Button, typography} from '../../shared/ui/components';
import {FormField} from '../../shared/ui/FormField';
import {CatalogIcon} from './CatalogActions';
import type {Allergen, CatalogFilters, DeviceLocation} from './discovery-api';
import {requestCatalogLocation} from './location';

export function CatalogFiltersPanel({current, location, onApply, onClose}: {
  current: CatalogFilters;
  location?: DeviceLocation;
  onApply(filters: CatalogFilters, nextLocation?: DeviceLocation): void;
  onClose(): void;
}) {
  const [city, setCity] = useState(current.city ?? '');
  const [minPrice, setMinPrice] = useState(String(current.minPriceVnd ?? ''));
  const [maxPrice, setMaxPrice] = useState(String(current.maxPriceVnd ?? ''));
  const [excluded, setExcluded] = useState(current.excludeAllergenIds ?? []);
  const [nearby, setNearby] = useState(location);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState('');
  const [priceError, setPriceError] = useState('');
  const {bottom} = useSafeAreaInsets();
  const allergens = useApiResource<{items: Allergen[]}>(['catalog-allergens'], '/offers/allergens', {auth: false});

  async function toggleLocation() {
    setLocationError('');
    if (nearby) {setNearby(undefined); return;}
    setLocating(true);
    try {
      setNearby(await requestCatalogLocation());
    } catch (error) {
      setLocationError(error instanceof Error ? error.message : 'Chưa lấy được vị trí.');
    } finally {
      setLocating(false);
    }
  }

  function apply() {
    const minimum = minPrice === '' ? undefined : Number(minPrice);
    const maximum = maxPrice === '' ? undefined : Number(maxPrice);
    if (!/^\d*$/.test(minPrice) || !/^\d*$/.test(maxPrice)
      || (maximum !== undefined && maximum < (minimum ?? 0))) {
      setPriceError('Nhập giá hợp lệ, với giá tối đa từ mức tối thiểu trở lên.');
      return;
    }
    onApply({query: current.query, city: city.trim() || undefined, minPriceVnd: minimum, maxPriceVnd: maximum,
      excludeAllergenIds: excluded}, nearby);
  }

  return <Modal transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable accessibilityLabel="Đóng bộ lọc" onPress={onClose} style={StyleSheet.absoluteFill} />
      <View style={[styles.panel, {paddingBottom: Math.max(12, bottom)}]} accessibilityViewIsModal>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={typography.section}>Bộ lọc</Text>
          <CatalogIcon label="Đóng" onPress={onClose}><X size={22} color={colors.primary} /></CatalogIcon>
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
          <FormField label="Thành phố">
            <FormField.Label />
            <FormField.Control value={city} onChangeText={setCity} placeholder="Tên thành phố" maxLength={100} />
          </FormField>
          <View style={styles.priceRow}>
            <View style={styles.priceField}><FormField label="Giá từ (đ)">
              <FormField.Label />
              <FormField.Control value={minPrice} onChangeText={setMinPrice} keyboardType="number-pad" maxLength={9} />
            </FormField></View>
            <View style={styles.priceField}><FormField label="Giá đến (đ)">
              <FormField.Label />
              <FormField.Control value={maxPrice} onChangeText={setMaxPrice} keyboardType="number-pad" maxLength={9} />
            </FormField></View>
          </View>
          {priceError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{priceError}</Text> : null}
          {allergens.isError ? <Button label="Thử tải lại danh sách dị nguyên" variant="plain"
            onPress={() => {allergens.refetch();}} /> : null}
          {allergens.data?.items.length ? <View style={styles.allergens}>
            <Text style={styles.label}>Loại trừ dị nguyên</Text>
            <View style={styles.chips}>
              {allergens.data.items.map(({id, name}) => {
                const selected = excluded.includes(id);
                return <Pressable key={id} accessibilityRole="checkbox" accessibilityState={{checked: selected}}
                  onPress={() => setExcluded(values => selected ? values.filter(value => value !== id) : [...values, id])}
                  style={[styles.chip, selected && styles.selected]}>
                  <Text style={[styles.label, selected && styles.selectedLabel]}>{name}</Text>
                </Pressable>;
              })}
            </View>
          </View> : null}
          <Button label={nearby ? 'Bỏ lọc gần tôi' : 'Gần tôi · 5 km'} variant="secondary"
            busy={locating} onPress={() => {toggleLocation();}} />
          {locationError ? <Text accessibilityLiveRegion="polite" style={styles.error}>{locationError}</Text> : null}
        </ScrollView>
        <View style={styles.buttons}>
          <Button label="Đặt lại" variant="plain" onPress={() => {
            setCity(''); setMinPrice(''); setMaxPrice(''); setExcluded([]); setNearby(undefined);
            setLocationError(''); setPriceError('');
          }} disabled={locating} />
          <View style={styles.apply}><Button label="Áp dụng" onPress={apply} disabled={locating} /></View>
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: {flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(16,30,44,0.35)'},
  panel: {backgroundColor: colors.surface, maxHeight: '86%', borderTopLeftRadius: 16,
    borderTopRightRadius: 16, paddingHorizontal: 20, paddingTop: 11},
  heading: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  form: {gap: 14, paddingVertical: 12},
  priceRow: {flexDirection: 'row', gap: 10},
  priceField: {flex: 1},
  allergens: {gap: 8},
  chips: {flexDirection: 'row', flexWrap: 'wrap', gap: 8},
  chip: {minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 8,
    borderWidth: 1, borderColor: colors.border},
  selected: {backgroundColor: colors.tint, borderColor: colors.primary},
  label: {color: colors.text, fontSize: 14, fontWeight: '600'},
  selectedLabel: {color: colors.primary},
  buttons: {flexDirection: 'row', gap: 12, paddingTop: 12},
  apply: {flex: 1},
  error: {color: colors.danger, lineHeight: 20},
});
