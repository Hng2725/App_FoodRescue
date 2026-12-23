import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {create} from 'zustand';
import ChevronLeft from '@frc-icons/chevron-left';
import ChevronRight from '@frc-icons/chevron-right';
import {colors, radii} from '../theme/tokens';

export type PrototypeVariantKey = 'A' | 'B' | 'C';

export interface PrototypeVariantOption {
  key: PrototypeVariantKey;
  name: string;
}

interface PrototypeStore {
  selected: Record<string, PrototypeVariantKey>;
  setVariant(screenKey: string, variant: PrototypeVariantKey): void;
}

const usePrototypeStore = create<PrototypeStore>(set => ({
  selected: {},
  setVariant: (screenKey, variant) =>
    set(state => ({selected: {...state.selected, [screenKey]: variant}})),
}));

export function isPrototypeEnabled(): boolean {
  const proc = (globalThis as {process?: {env?: {JEST_WORKER_ID?: string}}}).process;
  return Boolean(__DEV__) && !proc?.env?.JEST_WORKER_ID;
}

export function usePrototypeVariant(screenKey: string): [PrototypeVariantKey, (v: PrototypeVariantKey) => void] {
  const current = usePrototypeStore(state => state.selected[screenKey] ?? 'A');
  const setVariant = usePrototypeStore(state => state.setVariant);
  return [current, next => setVariant(screenKey, next)];
}

/**
 * Dev-only floating variant switcher (Matt Pocock UI prototype pattern).
 * Renders nothing in production builds or automated test runners.
 */
export function PrototypeSwitcher({
  variants,
  current,
  onSelect,
  bottomOffset = 10,
}: {
  variants: readonly PrototypeVariantOption[];
  current: PrototypeVariantKey;
  onSelect(next: PrototypeVariantKey): void;
  bottomOffset?: number;
}) {
  const insets = useSafeAreaInsets();
  if (!isPrototypeEnabled()) return null;

  const index = Math.max(0, variants.findIndex(v => v.key === current));
  const active = variants[index] ?? variants[0];
  const prev = variants[(index - 1 + variants.length) % variants.length];
  const next = variants[(index + 1) % variants.length];

  return (
    <View pointerEvents="box-none" style={[styles.anchor, {bottom: insets.bottom + bottomOffset}]}>
      <View style={styles.pill} accessibilityRole="toolbar" accessibilityLabel="Chọn mẫu giao diện">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mẫu trước (${prev.key})`}
          onPress={() => onSelect(prev.key)}
          style={({pressed}) => [styles.arrow, pressed && styles.pressed]}>
          <ChevronLeft size={16} color={colors.surface} />
        </Pressable>
        <View style={styles.labelWrap}>
          <Text style={styles.badge}>MẪU {active.key}</Text>
          <Text style={styles.name} numberOfLines={1}>{active.name}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Mẫu tiếp theo (${next.key})`}
          onPress={() => onSelect(next.key)}
          style={({pressed}) => [styles.arrow, pressed && styles.pressed]}>
          <ChevronRight size={16} color={colors.surface} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 50,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#102436',
    borderRadius: radii.pill,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: '#2B4C6A',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 8,
    maxWidth: 340,
  },
  arrow: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {opacity: 0.65},
  labelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 4,
    flexShrink: 1,
  },
  badge: {
    color: '#7DD3FC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  name: {
    color: colors.surface,
    fontSize: 12,
    fontWeight: '700',
    flexShrink: 1,
  },
});
