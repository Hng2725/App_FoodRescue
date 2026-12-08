import type {NavigatorScreenParams} from '@react-navigation/native';

export type MainTabsParamList = {
  Explore: {query?: string; city?: string} | undefined;
  Cart: undefined;
  Orders: undefined;
  Account: undefined;
};

export type RootParamList = {
  Main: NavigatorScreenParams<MainTabsParamList> | undefined;
  Login: undefined;
  Register: undefined;
  ForgotPassword: undefined;
  Verification: {token?: string} | undefined;
  ResetPassword: {token?: string} | undefined;
  OfferDetail: {offerId: string};
  OrderDetail: {orderId: string};
  StoreOrders: {storeId: string};
  Merchant: undefined;
  MerchantOnboarding: undefined;
  Admin: undefined;
  StaffInvitation: {token: string};
  NotFound: undefined;
};
