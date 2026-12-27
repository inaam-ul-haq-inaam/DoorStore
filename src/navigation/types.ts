import { NavigatorScreenParams, CompositeNavigationProp } from '@react-navigation/native';
import type { FirebaseAuthTypes } from '@react-native-firebase/auth';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { DrawerNavigationProp } from '@react-navigation/drawer';

export type MainTabParamList = {
  Home: undefined;
  Cart: undefined;
  Orders: undefined;
  Profile: undefined;
};

export type CustomerStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  ProductDetails: { productId: string };
  Checkout: {
    deliveryFee: number;
    distance: number;
    deliveryFeePending?: boolean;
    latitude?: number;
    longitude?: number;
    /** Cart ne resolve kiya hua store — checkout order par stamp karta hai */
    storeId?: string;
  } | undefined;
  OrderSuccess: { orderId: string };
  CustomerChat: undefined;
  Policy: undefined;
};

export type AdminDrawerParamList = {
  Dashboard: undefined;
  AddProduct: undefined;
  EditProduct: { productId: string };
  Inventory: undefined;
  Categories: undefined;
  OrdersList: { status: string };
  OrderDetail: { orderId: string };
  Inbox: undefined;
  // Per-store chat thread: `storeId` chat doc id ka prefix hai (`{storeId}_{customerId}`).
  AdminChat: { customerId: string, customerName: string, storeId?: string };
  DeliverySettings: undefined;
  AdminReviews: undefined;
  UsersList: undefined;
  UserDetails: { userId: string };
  Cities: undefined;
  Sellers: undefined;
  ShopkeeperPanel: undefined;
};

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
  CompleteProfile: undefined;
  ForgotPassword: undefined;
  Otp: { phone: string; confirmation: FirebaseAuthTypes.ConfirmationResult };
};

export type RootStackParamList = {
  Onboarding: undefined;
  AuthStack: NavigatorScreenParams<AuthStackParamList>;
  CustomerApp: NavigatorScreenParams<CustomerStackParamList>;
  AdminApp: NavigatorScreenParams<AdminDrawerParamList>;
  ManagerApp: undefined;
  RiderApp: undefined;
};

export type RootStackNavigationProp = NativeStackNavigationProp<RootStackParamList>;
export type CustomerStackNavigationProp = NativeStackNavigationProp<CustomerStackParamList>;
export type AdminDrawerNavigationProp = DrawerNavigationProp<AdminDrawerParamList>;

export type MainTabNavigationProp<T extends keyof MainTabParamList> = CompositeNavigationProp<
  BottomTabNavigationProp<MainTabParamList, T>,
  NativeStackNavigationProp<CustomerStackParamList>
>;
