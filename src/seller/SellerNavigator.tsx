/**
 * SellerNavigator — shopkeeper app ke bottom tabs (client mockup):
 * Home, Orders (badge), Wallet, Profile.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { SellerProvider, useSeller } from './SellerContext';
import { SellerHomeScreen } from './SellerHomeScreen';
import { SellerOrdersScreen } from './SellerOrdersScreen';
import { SellerWalletScreen } from './SellerWalletScreen';
import { SellerProfileScreen } from './SellerProfileScreen';

type SellerTabParamList = {
  Home: undefined;
  Orders: undefined;
  Wallet: undefined;
  Profile: undefined;
};

const Tab = createBottomTabNavigator<SellerTabParamList>();

const SellerTabs = () => {
  const insets = useSafeAreaInsets();
  const { newSections } = useSeller();
  const newCount = newSections.length;

  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: '#16A34A',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarLabelStyle: styles.tabLabel,
        tabBarStyle: [
          styles.tabBar,
          { height: 62 + insets.bottom, paddingBottom: insets.bottom + 6 },
        ],
        tabBarIcon: ({ focused, color, size }) => {
          let iconName = 'home';
          if (route.name === 'Home') iconName = focused ? 'home' : 'home-outline';
          else if (route.name === 'Orders') iconName = focused ? 'receipt' : 'receipt-outline';
          else if (route.name === 'Wallet') iconName = focused ? 'wallet' : 'wallet-outline';
          else if (route.name === 'Profile') iconName = focused ? 'person' : 'person-outline';
          return (
            <View>
              <Icon name={iconName} size={size - 2} color={color} />
              {route.name === 'Orders' && newCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{newCount > 9 ? '9+' : newCount}</Text>
                </View>
              )}
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="Home" component={SellerHomeScreen} options={{ title: 'Home' }} />
      <Tab.Screen name="Orders" component={SellerOrdersScreen} options={{ title: 'Orders' }} />
      <Tab.Screen name="Wallet" component={SellerWalletScreen} options={{ title: 'Wallet' }} />
      <Tab.Screen name="Profile" component={SellerProfileScreen} options={{ title: 'Profile' }} />
    </Tab.Navigator>
  );
};

export const SellerNavigator = () => (
  <SellerProvider>
    <SellerTabs />
  </SellerProvider>
);

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    elevation: 8,
    paddingTop: 6,
  },
  tabLabel: { fontSize: 11, fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -9,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
});
