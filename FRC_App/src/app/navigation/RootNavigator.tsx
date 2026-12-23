import { useCallback, useEffect, useRef } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { NavigationContainer, DefaultTheme, useNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackScreenProps } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import type { LucideIcon } from 'lucide-react-native';
import Compass from '@frc-icons/compass';
import ReceiptText from '@frc-icons/receipt-text';
import Settings from '@frc-icons/settings';
import ShoppingBag from '@frc-icons/shopping-bag';
import UserRound from '@frc-icons/user-round';
import { AccountScreen } from '../../features/account/screens/AccountScreen';
import { EditProfileScreen } from '../../features/account/screens/EditProfileScreen';
import { SettingsScreen } from '../../features/account/screens/SettingsScreen';
import { AdminScreen } from '../../features/admin/screens/AdminScreen';
import { AuthScreen } from '../../features/auth/screens/AuthScreen';
import { CartScreen } from '../../features/cart/screens/CartScreen';
import { ExploreScreen } from '../../features/discovery/ExploreScreen';
import { OfferDetailScreen } from '../../features/discovery/OfferDetailScreen';
import { FavoritesScreen } from '../../features/discovery/FavoritesScreen';
import { StoreDetailScreen } from '../../features/discovery/StoreDetailScreen';
import { StoresScreen } from '../../features/discovery/StoresScreen';
import { MyReportsScreen } from '../../features/engagement/screens/MyReportsScreen';
import { ReportFormScreen } from '../../features/engagement/screens/ReportFormScreen';
import { ReviewEditorScreen } from '../../features/engagement/screens/ReviewEditorScreen';
import { StoreReviewsScreen } from '../../features/engagement/screens/StoreReviewsScreen';
import { EditOfferScreen } from '../../features/merchant/screens/EditOfferScreen';
import { MerchantCancellationPoliciesScreen } from '../../features/merchant/screens/MerchantCancellationPoliciesScreen';
import { MerchantDashboardScreen } from '../../features/merchant/screens/MerchantDashboardScreen';
import { MerchantOffersScreen } from '../../features/merchant/screens/MerchantOffersScreen';
import { MerchantOnboardingScreen } from '../../features/merchant/screens/MerchantOnboardingScreen';
import { StaffInvitationScreen } from '../../features/merchant/screens/StaffInvitationScreen';
import { SubmitSubscriptionPaymentScreen } from '../../features/subscriptions/screens/SubmitSubscriptionPaymentScreen';
import { SubscriptionScreen } from '../../features/subscriptions/screens/SubscriptionScreen';
import { useNotificationDeviceSync } from '../../features/notifications/hooks/useNotificationDeviceSync';
import { NotificationInboxScreen } from '../../features/notifications/screens/NotificationInboxScreen';
import { CheckoutScreen } from '../../features/orders/screens/CheckoutScreen';
import { OrderDetailScreen } from '../../features/orders/screens/OrderDetailScreen';
import { OrderListScreen } from '../../features/orders/screens/OrderListScreen';
import { StoreOrderDetailScreen } from '../../features/orders/screens/StoreOrderDetailScreen';
import { StoreOrdersScreen } from '../../features/orders/screens/StoreOrdersScreen';
import { env } from '../../shared/config/env';
import { useTheme } from '../../shared/theme/ThemeProvider';
import { colors as themeColors } from '../../shared/theme/tokens';
import { ErrorState, Screen } from '../../shared/ui/components';
import { parseAppLink } from './linking';
import type { MainTabsParamList, RootParamList } from './route-types';

const Root = createNativeStackNavigator<RootParamList>();
const Tabs = createBottomTabNavigator<MainTabsParamList>();
function tabIcon(Icon: LucideIcon) {
  return ({ color, size, focused }: { color: string; size: number; focused: boolean }) => (
    <View style={[styles.tabIcon, focused && styles.activeTabIcon]}>
      <Icon color={color} size={Math.min(22, size)} />
    </View>
  );
}
const tabIcons = {
  Explore: tabIcon(Compass), Cart: tabIcon(ShoppingBag), Orders: tabIcon(ReceiptText),
  Account: tabIcon(UserRound), Settings: tabIcon(Settings),
};
const tabNames = { Explore: 'Khám phá', Cart: 'Giỏ', Orders: 'Đơn', Account: 'Tài khoản', Settings: 'Cài đặt' };

function MissingScreen({ navigation }: NativeStackScreenProps<RootParamList, 'NotFound'>) {
  return <Screen><ErrorState title="Không tìm thấy màn hình" message="Liên kết này không có đích trong app."
    actionLabel="Về Khám phá" onAction={() => navigation.popTo('Main', { screen: 'Explore' })} /></Screen>;
}

function MainTabs() {
  const { colors } = useTheme();
  return <Tabs.Navigator screenOptions={({ route }) => ({
    title: tabNames[route.name],
    headerShown: route.name !== 'Explore',
    headerStyle: { backgroundColor: colors.surface },
    headerTintColor: colors.text,
    headerShadowVisible: false,
    lazy: true,
    tabBarActiveTintColor: colors.primary,
    tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border },
    tabBarLabelStyle: { fontSize: 11, fontWeight: '700' },
    tabBarIcon: tabIcons[route.name],
  })}>
    <Tabs.Screen name="Explore" component={ExploreScreen} />
    <Tabs.Screen name="Cart" component={CartScreen} />
    <Tabs.Screen name="Orders" component={OrderListScreen} />
    <Tabs.Screen name="Account" component={AccountScreen} />
    <Tabs.Screen name="Settings" component={SettingsScreen} />
  </Tabs.Navigator>;
}

const styles = StyleSheet.create({
  tabIcon: { width: 42, height: 27, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  activeTabIcon: { backgroundColor: themeColors.tint },
});

const Login = ({ navigation }: NativeStackScreenProps<RootParamList, 'Login'>) => <AuthScreen mode="login" navigation={navigation} />;
const Register = ({ navigation }: NativeStackScreenProps<RootParamList, 'Register'>) => <AuthScreen mode="register" navigation={navigation} />;
const Forgot = ({ navigation }: NativeStackScreenProps<RootParamList, 'ForgotPassword'>) => <AuthScreen mode="forgot" navigation={navigation} />;
const Verify = ({ navigation, route }: NativeStackScreenProps<RootParamList, 'Verification'>) =>
  <AuthScreen key={route.params?.token} mode="verify" token={route.params?.token} navigation={navigation} />;
const Reset = ({ navigation, route }: NativeStackScreenProps<RootParamList, 'ResetPassword'>) =>
  <AuthScreen key={route.params?.token} mode="reset" token={route.params?.token} navigation={navigation} />;
const Admin = ({ navigation }: NativeStackScreenProps<RootParamList, 'Admin'>) =>
  <AdminScreen onLogin={() => navigation.navigate('Login')} />;
const CancellationPolicies = ({ navigation }: NativeStackScreenProps<RootParamList, 'MerchantCancellationPolicies'>) =>
  <MerchantCancellationPoliciesScreen
    onLogin={() => navigation.navigate('Login')}
    onOpenOrders={storeId => navigation.navigate('StoreOrders', { storeId })}
  />;
const Inbox = ({ navigation }: NativeStackScreenProps<RootParamList, 'Notifications'>) =>
  <NotificationInboxScreen onOpenOrder={orderId => navigation.navigate('OrderDetail', { orderId })} />;

export function RootNavigator() {
  const { colors } = useTheme();
  const nav = useNavigationContainerRef<RootParamList>();
  const pending = useRef<string | undefined>(undefined);
  const openInbox = useCallback(() => {
    if (nav.isReady()) nav.navigate('Notifications');
  }, [nav]);
  useNotificationDeviceSync(openInbox);

  useEffect(() => {
    let active = true;
    function receive(url: string) {
      if (!active) return;
      if (nav.isReady()) openLink(url);
      else pending.current = url;
    }
    function openLink(url: string) {
      const target = parseAppLink(url, env.appLinkOrigin, __DEV__);
      if (!target) { nav.navigate('NotFound'); return; }
      if (target.screen === 'Explore') nav.navigate('Main', { screen: 'Explore', params: target.params });
      else if (target.screen === 'OfferDetail') nav.navigate('OfferDetail', target.params);
      else if (target.screen === 'StaffInvitation') nav.navigate('StaffInvitation', target.params);
      else if (target.screen === 'Verification') nav.navigate('Verification', target.params);
      else nav.navigate('ResetPassword', target.params);
    }
    if (pending.current && nav.isReady()) {
      openLink(pending.current);
      pending.current = undefined;
    }
    const ready = nav.addListener('ready', () => {
      if (!pending.current) return;
      openLink(pending.current);
      pending.current = undefined;
    });
    const subscription = Linking.addEventListener('url', ({ url }) => receive(url));
    Linking.getInitialURL().then(url => { if (url) receive(url); }).catch(() => undefined);
    return () => { active = false; ready(); subscription.remove(); };
  }, [nav]);

  return <NavigationContainer ref={nav} theme={{
    ...DefaultTheme,
    colors: { ...DefaultTheme.colors, primary: colors.primary, background: colors.background, card: colors.surface, text: colors.text, border: colors.border },
  }}>
    <Root.Navigator screenOptions={{ headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text, headerShadowVisible: false }}>
      <Root.Screen name="Main" component={MainTabs} options={{ headerShown: false }} />
      <Root.Screen name="Login" component={Login} options={{ title: '' }} />
      <Root.Screen name="Register" component={Register} options={{ title: '' }} />
      <Root.Screen name="ForgotPassword" component={Forgot} options={{ title: '' }} />
      <Root.Screen name="Verification" component={Verify} options={{ title: '' }} />
      <Root.Screen name="ResetPassword" component={Reset} options={{ title: '' }} />
      <Root.Screen name="EditProfile" component={EditProfileScreen} options={{ title: 'Chỉnh sửa hồ sơ' }} />
      <Root.Screen name="OfferDetail" component={OfferDetailScreen} options={{ title: 'Chi tiết phần ăn' }} />
      <Root.Screen name="Stores" component={StoresScreen} options={{ title: 'Cửa hàng' }} />
      <Root.Screen name="StoreDetail" component={StoreDetailScreen} options={{ title: 'Chi tiết cửa hàng' }} />
      <Root.Screen name="StoreReviews" component={StoreReviewsScreen} options={{ title: 'Đánh giá cửa hàng' }} />
      <Root.Screen name="Favorites" component={FavoritesScreen} options={{ title: 'Yêu thích' }} />
      <Root.Screen name="Notifications" component={Inbox} options={{ title: 'Thông báo' }} />
      <Root.Screen name="Checkout" component={CheckoutScreen} options={{ title: 'Đặt đơn' }} />
      <Root.Screen name="OrderDetail" component={OrderDetailScreen} options={{ title: 'Chi tiết đơn' }} />
      <Root.Screen name="ReviewEditor" component={ReviewEditorScreen} options={{ title: 'Đánh giá' }} />
      <Root.Screen name="ReportForm" component={ReportFormScreen} options={{ title: 'Gửi báo cáo' }} />
      <Root.Screen name="MyReports" component={MyReportsScreen} options={{ title: 'Báo cáo của tôi' }} />
      <Root.Screen name="Merchant" component={MerchantDashboardScreen} options={{ title: 'Cửa hàng' }} />
      <Root.Screen name="MerchantCancellationPolicies" component={CancellationPolicies} options={{ title: 'Hạn hủy đơn' }} />
      <Root.Screen name="MerchantOnboarding" component={MerchantOnboardingScreen} options={{ title: 'Đăng ký cửa hàng' }} />
      <Root.Screen name="MerchantOffers" component={MerchantOffersScreen} options={{ title: 'Suất ăn chi nhánh' }} />
      <Root.Screen name="EditOffer" component={EditOfferScreen} options={{ title: 'Thông tin suất ăn' }} />
      <Root.Screen name="Subscription" component={SubscriptionScreen} options={{ title: 'Gói đăng ký' }} />
      <Root.Screen name="SubmitSubscriptionPayment" component={SubmitSubscriptionPaymentScreen} options={{ title: 'Nộp thanh toán gói' }} />
      <Root.Screen name="StoreOrders" component={StoreOrdersScreen} options={{ title: 'Đơn chi nhánh' }} />
      <Root.Screen name="StoreOrderDetail" component={StoreOrderDetailScreen} options={{ title: 'Xử lý đơn' }} />
      <Root.Screen name="StaffInvitation" component={StaffInvitationScreen} options={{ title: 'Lời mời nhân viên' }} />
      <Root.Screen name="Admin" component={Admin} options={{ title: 'Quản trị' }} />
      <Root.Screen name="NotFound" component={MissingScreen} options={{ title: 'Không tìm thấy' }} />
    </Root.Navigator>
  </NavigationContainer>;
}
