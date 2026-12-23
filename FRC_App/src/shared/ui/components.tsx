import type {PropsWithChildren, ReactNode} from 'react';
import {ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import CircleAlert from '@frc-icons/circle-alert';
import Leaf from '@frc-icons/leaf';
import {colors, radii, spacing} from '../theme/tokens';

interface ScreenProps extends PropsWithChildren {
  scroll?: boolean;
  padding?: boolean;
  keyboard?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function Screen({children, scroll = true, padding = true, keyboard = false, style}: ScreenProps) {
  const content = scroll ? (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, padding && styles.padded, style]}>
      {children}
    </ScrollView>
  ) : <View style={[styles.fill, padding && styles.padded, style]}>{children}</View>;
  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      {keyboard ? <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>{content}</KeyboardAvoidingView> : content}
    </SafeAreaView>
  );
}

interface ButtonProps {
  label: string;
  icon?: ReactNode;
  onPress(): void;
  variant?: 'primary' | 'secondary' | 'plain' | 'destructive';
  busy?: boolean;
  disabled?: boolean;
}

export function Button({label, icon, onPress, variant = 'primary', busy, disabled}: ButtonProps) {
  const color = variant === 'primary' ? colors.surface : variant === 'destructive' ? colors.danger : colors.primary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{busy: Boolean(busy), disabled: Boolean(disabled || busy)}}
      disabled={disabled || busy}
      onPress={onPress}
      style={({pressed}) => [styles.button, variant === 'primary' ? styles.primary : variant === 'secondary' ? styles.secondary : styles.plain,
        (disabled || pressed) && styles.dimmed]}>
      {busy ? <ActivityIndicator color={color} /> : icon}
      <Text style={[styles.buttonText, {color}]}>{label}</Text>
    </Pressable>
  );
}

export function Card({children, style}: PropsWithChildren<{style?: StyleProp<ViewStyle>}>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export type BadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'muted';

const badgeTones: Record<BadgeTone, {bg: string; border: string; text: string}> = {
  primary: {bg: colors.tint, border: 'transparent', text: colors.primary},
  success: {bg: colors.successSurface, border: '#C5E6DA', text: colors.success},
  warning: {bg: colors.warningSurface, border: '#F1DFAF', text: colors.warning},
  danger: {bg: colors.dangerSurface, border: '#F2C9C3', text: colors.danger},
  muted: {bg: colors.background, border: colors.border, text: colors.muted},
};

export function StatusBadge({label, tone = 'primary'}: {label: string; tone?: BadgeTone}) {
  const palette = badgeTones[tone];
  return (
    <View style={[styles.badge, {backgroundColor: palette.bg, borderColor: palette.border}]}>
      <Text style={[styles.badgeText, {color: palette.text}]}>{label}</Text>
    </View>
  );
}

export function LoadingState({label = 'Đang tải…'}: {label?: string}) {
  return <View accessibilityLiveRegion="polite" style={styles.state}>
    <ActivityIndicator color={colors.primary} /><Text style={styles.stateBody}>{label}</Text>
  </View>;
}

interface StateProps {title: string; message?: string; actionLabel?: string; onAction?(): void}

function State({title, message, actionLabel, onAction, error}: StateProps & {error?: boolean}) {
  return <Card style={styles.state}>
    <View style={[styles.stateIcon, error && styles.errorIcon]}>
      {error ? <CircleAlert size={22} color={colors.danger} /> : <Leaf size={22} color={colors.primary} />}
    </View>
    <Text accessibilityRole="header" style={styles.stateTitle}>{title}</Text>
    {message && <Text style={styles.stateBody}>{message}</Text>}
    {actionLabel && onAction && <Button label={actionLabel} onPress={onAction} variant="secondary" />}
  </Card>;
}

export const EmptyState = (props: StateProps) => <State {...props} />;
export const ErrorState = (props: StateProps) => <State {...props} error />;

export const typography = StyleSheet.create({
  heading: {color: colors.text, fontSize: 27, fontWeight: '800', letterSpacing: -0.65},
  body: {color: colors.muted, fontSize: 15, lineHeight: 22},
  section: {color: colors.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.4},
});

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: colors.background},
  fill: {flex: 1},
  scroll: {flexGrow: 1, paddingBottom: spacing.xxl},
  padded: {paddingHorizontal: 20, paddingTop: spacing.lg},
  button: {minHeight: 48, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: spacing.sm, paddingHorizontal: 16, paddingVertical: 13, borderRadius: radii.medium},
  primary: {backgroundColor: colors.primary},
  secondary: {backgroundColor: colors.tint, borderWidth: 1, borderColor: colors.border},
  plain: {backgroundColor: 'transparent'},
  dimmed: {opacity: 0.67},
  buttonText: {fontSize: 15, fontWeight: '700', textAlign: 'center', flexShrink: 1},
  card: {backgroundColor: colors.surface, borderRadius: radii.medium, borderWidth: 1, borderColor: colors.border, padding: 16},
  badge: {alignSelf: 'flex-start', borderRadius: radii.pill, borderWidth: 1, backgroundColor: colors.tint, paddingHorizontal: 10, paddingVertical: 5},
  badgeText: {color: colors.primary, fontWeight: '700', fontSize: 12},
  state: {alignItems: 'center', justifyContent: 'center', gap: 9, paddingVertical: 24},
  stateIcon: {width: 44, height: 44, borderRadius: 22, backgroundColor: colors.tint, justifyContent: 'center', alignItems: 'center'},
  errorIcon: {backgroundColor: colors.dangerSurface},
  stateTitle: {textAlign: 'center', color: colors.text, fontWeight: '700', fontSize: 17},
  stateBody: {textAlign: 'center', color: colors.muted, fontSize: 14, lineHeight: 21},
});
