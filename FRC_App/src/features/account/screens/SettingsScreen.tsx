import {useNavigation} from '@react-navigation/native';
import type {NativeStackNavigationProp} from '@react-navigation/native-stack';
import Bell from '@frc-icons/bell';
import Flag from '@frc-icons/flag';
import Heart from '@frc-icons/heart';
import ShieldCheck from '@frc-icons/shield-check';
import Store from '@frc-icons/store';
import type {RootParamList} from '../../../app/navigation/route-types';
import {useSession} from '../../../shared/session/session-store';
import {colors} from '../../../shared/theme/tokens';
import {EmptyState, Screen} from '../../../shared/ui/components';
import {AccountLink} from '../components/AccountLink';

export function SettingsScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootParamList>>();
  const user = useSession(state => state.user);

  if (!user) return <Screen>
    <EmptyState title="Đăng nhập để mở cài đặt tài khoản" actionLabel="Đăng nhập"
      onAction={() => navigation.navigate('Login')} />
  </Screen>;

  return <Screen>
    <AccountLink label="Thông báo" icon={<Bell size={19} color={colors.notification} />}
      onPress={() => navigation.navigate('Notifications')} />
    {user.roles.includes('BUYER') ? <AccountLink label="Yêu thích" icon={<Heart size={19} color={colors.rose} />}
      onPress={() => navigation.navigate('Favorites')} /> : null}
    <AccountLink label="Báo cáo của tôi" icon={<Flag size={19} color={colors.primary} />}
      onPress={() => navigation.navigate('MyReports')} />
    {user.roles.includes('MERCHANT') ? <AccountLink label="Quản lý cửa hàng" icon={<Store size={19} color={colors.success} />}
      onPress={() => navigation.navigate('Merchant')} />
      : user.roles.includes('BUYER') && !user.roles.includes('ADMIN') ? <AccountLink label="Đăng ký cửa hàng"
        icon={<Store size={19} color={colors.success} />} onPress={() => navigation.navigate('MerchantOnboarding')} /> : null}
    {user.roles.includes('ADMIN') ? <AccountLink label="Mở quản trị" icon={<ShieldCheck size={19} color={colors.violet} />}
      onPress={() => navigation.navigate('Admin')} /> : null}
  </Screen>;
}
