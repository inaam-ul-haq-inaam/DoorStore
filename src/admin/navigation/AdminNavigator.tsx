import React from 'react';
import { createDrawerNavigator } from '@react-navigation/drawer';
import Icon from 'react-native-vector-icons/Ionicons';
import { colors } from '../../theme/colors';

import { AdminDashboardScreen } from '../screens/DashboardScreen';
import { InventoryScreen } from '../screens/InventoryScreen';
import { CategoriesScreen } from '../screens/CategoriesScreen';
import { AddProductScreen } from '../screens/AddProductScreen';
import { EditProductScreen } from '../screens/EditProductScreen';
import { OrderDetailsScreen } from '../screens/OrderDetailsScreen';
import { OrdersScreen } from '../screens/OrdersScreen';
import { InboxScreen } from '../screens/InboxScreen';
import { AdminChatScreen } from '../screens/AdminChatScreen';
import { DeliverySettingsScreen } from '../screens/DeliverySettingsScreen';
import { AdminReviewsScreen } from '../screens/AdminReviewsScreen';
import { UsersListScreen } from '../screens/UsersListScreen';
import { UserDetailsScreen } from '../screens/UserDetailsScreen';
import { CitiesScreen } from '../screens/CitiesScreen';
import { SellersScreen } from '../screens/SellersScreen';
import { useAuth } from '../../context/AuthContext';
import { SellerNavigator } from '../../seller/SellerNavigator';

import { AdminDrawerParamList } from '../../navigation/types';
import { useDeliveryConfigSync } from '../../hooks/useDeliveryConfigSync';

const Drawer = createDrawerNavigator<AdminDrawerParamList>();

export const AdminNavigator = () => {
  // Shop location / delivery fees ko shared settings/delivery doc mein
  // mirror karta hai taake customer app fee calculate kar sake.
  useDeliveryConfigSync();
  const { userProfile } = useAuth();

  // Shopkeeper ka apna seller app: Home / Orders / Wallet / Profile tabs.
  if (userProfile?.role === 'shopkeeper') {
    return <SellerNavigator />;
  }

  return (
    <Drawer.Navigator
      initialRouteName="Dashboard"
      screenOptions={{
        headerStyle: {
          backgroundColor: colors.primaryDark,
        },
        headerTintColor: colors.surface,
        drawerActiveTintColor: colors.primaryDark,
        drawerInactiveTintColor: colors.textMuted,
      }}
    >
      <Drawer.Screen 
        name="Dashboard" 
        component={AdminDashboardScreen} 
        options={{
          title: 'Admin Dashboard',
          drawerIcon: ({ color, size }) => (
            <Icon name="stats-chart" size={size} color={color} />
          ),
        }}
      />
      <Drawer.Screen 
        name="Inventory" 
        component={InventoryScreen} 
        options={{
          title: 'Inventory',
          drawerIcon: ({ color, size }) => (
            <Icon name="layers" size={size} color={color} />
          ),
        }}
      />
      <Drawer.Screen 
        name="Categories" 
        component={CategoriesScreen} 
        options={{
          title: 'Categories',
          drawerIcon: ({ color, size }) => (
            <Icon name="pricetags-outline" size={size} color={color} />
          ),
        }}
      />
      <Drawer.Screen 
        name="AddProduct" 
        component={AddProductScreen} 
        options={{
          title: 'Product Management',
          drawerIcon: ({ color, size }) => (
            <Icon name="cube" size={size} color={color} />
          ),
        }}
      />
      <Drawer.Screen 
        name="Inbox" 
        component={InboxScreen} 
        options={{
          title: 'Messages',
          headerShown: false,
          drawerIcon: ({ color, size }) => (
            <Icon name="chatbubbles-outline" size={size} color={color} />
          ),
        }}
      />
      <Drawer.Screen
        name="EditProduct"
        component={EditProductScreen}
        options={{
          title: 'Edit Product',
          headerShown: false,
          drawerItemStyle: { display: 'none' },
        }}
      />
      <Drawer.Screen 
        name="OrderDetail" 
        component={OrderDetailsScreen}
        options={{
          drawerItemStyle: { display: 'none' } 
        }}
      />
      <Drawer.Screen 
        name="OrdersList" 
        component={OrdersScreen} 
        options={{
          title: 'Orders',
          drawerItemStyle: { display: 'none' },
        }}
      />
      <Drawer.Screen 
        name="AdminChat" 
        component={AdminChatScreen} 
        options={{
          title: 'Chat',
          headerShown: false,
          drawerItemStyle: { display: 'none' },
        }}
      />
      <Drawer.Screen 
        name="DeliverySettings" 
        component={DeliverySettingsScreen} 
        options={{
          headerShown: false,
          drawerItemStyle: { display: 'none' },
        }}
      />
      <Drawer.Screen 
        name="AdminReviews" 
        component={AdminReviewsScreen} 
        options={{
          title: 'Customer Reviews',
        }}
      />
      <Drawer.Screen 
        name="UsersList" 
        component={UsersListScreen} 
        options={{
          title: 'Customers',
          drawerIcon: ({ color, size }) => (
            <Icon name="people-outline" size={size} color={color} />
          ),
        }}
      />
            <Drawer.Screen 
        name="UserDetails"
        component={UserDetailsScreen}
        options={{
          title: 'User Details',
          headerShown: false,
          drawerItemStyle: { display: 'none' },
        }}
      />
      <Drawer.Screen 
        name="Cities"
        component={CitiesScreen}
        options={{
          title: 'Cities',
          drawerIcon: ({ color, size }) => (
            <Icon name="location-outline" size={size} color={color} />
          ),
        }}
      />
      <Drawer.Screen
        name="Sellers"
        component={SellersScreen}
        options={{
          title: 'Shopkeepers',
          headerShown: false,
          drawerIcon: ({ color, size }) => (
            <Icon name="storefront-outline" size={size} color={color} />
          ),
        }}
      />
    </Drawer.Navigator>
  );
};
