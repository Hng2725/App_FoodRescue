import type {ReactNode} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Bell from '@frc-icons/bell';
import ChevronRight from '@frc-icons/chevron-right';
import Flag from '@frc-icons/flag';
import Heart from '@frc-icons/heart';
import ShieldCheck from '@frc-icons/shield-check';
import Store from '@frc-icons/store';
import type {RootParamList} from '../../../app/navigation/route-types';
import {useSession} from '../../../shared/session/session-store';
import {colors, spacing} from '../../../shared/theme/tokens';
import {EmptyState, Screen} from '../../../shared/ui/components';

interface MenuItem {
  key: string;
  label: string;
  sub: string;
  icon: ReactNode;
  tint: string;
  onPress(): void;
}

function MenuGroup({title, items}: {title: string; items: MenuItem[]}) {
  if (items.length === 0) return null;
  return (
    <View style={styles.groupWrap}>
      <Text style={styles.groupLabel}>{title}</Text>
      <View style={styles.groupCard}>
        {items.map((item, idx) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            onPress={item.onPress}
            style={({pressed}) => [styles.row, idx > 0 && styles.divider, pressed && styles.pressed]}>
            <View style={[styles.iconTile, {backgroundColor: item.tint}]}>{item.icon}</View>
            <View style={styles.copy}>
              <Text style={styles.label}>{item.label}</Text>
              <Text style={styles.sub}>{item.sub}</Text>
            </View>
            <ChevronRight size={17} color={colors.muted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const user = useSession(state => state.user);

  if (!user) {
    return (
      <Screen>
        <EmptyState
          title="Đăng nhập để mở cài đặt tài khoản"
          actionLabel="Đăng nhập"
          onAction={() => navigation.navigate('Login')}
        />
      </Screen>
    );
  }

  const personalItems: MenuItem[] = [
    {
      key: 'notifications',
      label: 'Thông báo',
      sub: 'Cập nhật đơn và ưu đãi',
      icon: <Bell size={20} color={colors.notification} />,
      tint: colors.warningSurface,
      onPress: () => navigation.navigate('Notifications'),
    },
    ...(user.roles.includes('BUYER') ? [{
      key: 'favorites',
      label: 'Yêu thích',
      sub: 'Món và cửa hàng đã lưu',
      icon: <Heart size={20} color={colors.rose} />,
      tint: colors.roseSurface,
      onPress: () => navigation.navigate('Favorites'),
    }] : []),
    {
      key: 'reports',
      label: 'Báo cáo của tôi',
      sub: 'Theo dõi phản ánh đã gửi',
      icon: <Flag size={20} color={colors.primary} />,
      tint: colors.tint,
      onPress: () => navigation.navigate('MyReports'),
    },
  ];

  const workspaceItems: MenuItem[] = [
    ...(user.roles.includes('MERCHANT') ? [{
      key: 'merchant',
      label: 'Quản lý cửa hàng',
      sub: 'Chi nhánh, suất ăn, nhân viên & gói',
      icon: <Store size={20} color={colors.success} />,
      tint: colors.successSurface,
      onPress: () => navigation.navigate('Merchant'),
    }] : user.roles.includes('BUYER') && !user.roles.includes('ADMIN') ? [{
      key: 'onboarding',
      label: 'Đăng ký cửa hàng',
      sub: 'Mở kênh bán suất ăn giải cứu',
      icon: <Store size={20} color={colors.success} />,
      tint: colors.successSurface,
      onPress: () => navigation.navigate('MerchantOnboarding'),
    }] : []),
    ...(user.roles.includes('ADMIN') ? [{
      key: 'admin',
      label: 'Mở quản trị',
      sub: 'Duyệt gói, chi nhánh & kiểm duyệt',
      icon: <ShieldCheck size={20} color={colors.violet} />,
      tint: colors.violetSurface,
      onPress: () => navigation.navigate('Admin'),
    }] : []),
  ];

  return (
    <Screen style={styles.screen}>
      <MenuGroup title="HOẠT ĐỘNG CÁ NHÂN" items={personalItems} />
      <MenuGroup title="CỬA HÀNG & HỆ THỐNG" items={workspaceItems} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: {gap: spacing.lg},
  groupWrap: {gap: spacing.sm},
  groupLabel: {fontSize: 12, fontWeight: '800', letterSpacing: 0.7, color: colors.muted},
  groupCard: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
  },
  row: {flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13},
  divider: {borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border},
  pressed: {opacity: 0.7},
  iconTile: {width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center'},
  copy: {flex: 1, gap: 2},
  label: {fontSize: 15, fontWeight: '700', color: colors.text},
  sub: {fontSize: 12, color: colors.muted},
});
