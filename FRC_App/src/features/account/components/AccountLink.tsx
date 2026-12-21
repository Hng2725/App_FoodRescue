import type {ReactNode} from 'react';
import {Pressable, StyleSheet, Text} from 'react-native';
import ChevronRight from '@frc-icons/chevron-right';
import {colors} from '../../../shared/theme/tokens';

export function AccountLink({label, icon, onPress}: {label: string; icon: ReactNode; onPress(): void}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({pressed}) => [styles.link, pressed && styles.pressed]}>
    {icon}<Text style={styles.label}>{label}</Text><ChevronRight color={colors.muted} size={16} />
  </Pressable>;
}

const styles = StyleSheet.create({
  link: {minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border},
  pressed: {backgroundColor: colors.tint},
  label: {flex: 1, color: colors.text, fontSize: 15, fontWeight: '600'},
});
