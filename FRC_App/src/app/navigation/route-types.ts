import type {NavigatorScreenParams} from '@react-navigation/native';
import type {CatalogFilters} from '../../features/discovery/discovery-api';

export type MainTabsParamList = {
  Explore: CatalogFilters | undefined;
  Cart: {offerId?: string} | undefined;
  Orders: undefined;
  Account: undefined;
  Settings: undefined;
};

export type RootParamList = {
  Main: NavigatorScreenParams<MainTabsParamList> | undefined;
  Login: undefined;
  Register: undefined;
  EditProfile: undefined;
  ForgotPassword: undefined;
  Verification: {token?: string} | undefined;
  ResetPassword: {token?: string} | undefined;
  OfferDetail: {offerId: string};
  StoreDetail: {storeId: string};
  StoreReviews: {storeId: string};
  Stores: undefined;
  Favorites: undefined;
  Notifications: undefined;
  OrderDetail: {orderId: string};
  StoreOrders: {storeId: string};
  Merchant: undefined;
  MerchantOnboarding: undefined;
  Admin: undefined;
  StaffInvitation: {token: string};
  NotFound: undefined;
};
