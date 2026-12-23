import type {NavigatorScreenParams} from '@react-navigation/native';
import type {CatalogFilters} from '../../features/discovery/discovery-api';
import type {ManagedOffer} from '../../features/merchant/api/offers-api';
import type {SubscriptionPlan} from '../../features/subscriptions/api/subscriptions-api';

export type MainTabsParamList = {
  Explore: CatalogFilters | undefined;
  Cart: {offerId?: string} | undefined;
  Orders: undefined;
  Account: undefined;
  Settings: undefined;
};

export type ReportTargetParams =
  | {reportedUserId: string; storeId?: never; offerId?: never; orderId?: never; reviewId?: never; targetLabel?: string}
  | {storeId: string; reportedUserId?: never; offerId?: never; orderId?: never; reviewId?: never; targetLabel?: string}
  | {offerId: string; reportedUserId?: never; storeId?: never; orderId?: never; reviewId?: never; targetLabel?: string}
  | {orderId: string; reportedUserId?: never; storeId?: never; offerId?: never; reviewId?: never; targetLabel?: string}
  | {reviewId: string; reportedUserId?: never; storeId?: never; offerId?: never; orderId?: never; targetLabel?: string};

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
  Checkout: undefined;
  OrderDetail: {orderId: string; initialPickupCode?: string};
  StoreOrders: {storeId: string};
  StoreOrderDetail: {storeId: string; orderId: string};
  ReviewEditor: {orderId: string; storeId?: string; reviewId?: string; initialRating?: number; initialComment?: string | null};
  ReportForm: ReportTargetParams;
  MyReports: undefined;
  Merchant: undefined;
  MerchantCancellationPolicies: undefined;
  MerchantOnboarding: undefined;
  MerchantOffers: {merchantId: string; storeId: string; storeName?: string};
  EditOffer: {merchantId: string; storeId: string; offer?: ManagedOffer};
  Subscription: {merchantId: string; merchantName?: string};
  SubmitSubscriptionPayment: {merchantId: string; plan: SubscriptionPlan};
  Admin: undefined;
  StaffInvitation: {token: string};
  NotFound: undefined;
};
