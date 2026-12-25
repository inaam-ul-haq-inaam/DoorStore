/**
 * ManagerNavigator — Order Manager app ke bottom tabs (client mockup):
 * Live Order, Riders, Shops, Zone, Set Price.
 */
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { ManagerProvider, useManager } from './ManagerContext';
import { ManagerHomeScreen } from './ManagerHomeScreen';
import { ManagerRidersScreen } from './ManagerRidersScreen';
import { ManagerShopsScreen } from './ManagerShopsScreen';
import { ManagerZoneScreen } from './ManagerZoneScreen';
import { ManagerSetPriceScreen } from './ManagerSetPriceScreen';

export type ManagerTabParamList = {
  'Live Order': undefined;
  Riders: undefined;
  Shops: undefined;
  Zone: undefined;
  'Set Price': undefined;
};

const Tab = createBottomTabNavigator<ManagerTabParamList>();

const ManagerTabs = () => {
  const insets = useSafeAreaInsets();
  const { counts } = useManager();
  const newCount = counts.new;

  return (
    <Tab.Navigator
      initialRouteName="Live Order"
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
          const icons: Record<keyof ManagerTabParamList, [string, string]> = {
            'Live Order': ['cart', 'cart-outline'],
            Riders: ['bicycle', 'bicycle-outline'],
            Shops: ['storefront', 'storefront-outline'],
            Zone: ['location', 'location-outline'],
            'Set Price': ['pricetag', 'pricetag-outline'],
          };
          const pair = icons[route.name as keyof ManagerTabParamList] || ['home', 'home-outline'];
          return (
            <View>
              <Icon name={focused ? pair[0] : pair[1]} size={size - 2} color={color} />
              {route.name === 'Live Order' && newCount > 0 && (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{newCount > 9 ? '9+' : newCount}</Text>
                </View>
              )}
            </View>
          );
        },
      })}
    >
      <Tab.Screen name="Live Order" component={ManagerHomeScreen} />
      <Tab.Screen name="Riders" component={ManagerRidersScreen} />
      <Tab.Screen name="Shops" component={ManagerShopsScreen} />
      <Tab.Screen name="Zone" component={ManagerZoneScreen} />
      <Tab.Screen name="Set Price" component={ManagerSetPriceScreen} />
    </Tab.Navigator>
  );
};

export const ManagerNavigator = () => (
  <ManagerProvider>
    <ManagerTabs />
  </ManagerProvider>
);

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    elevation: 8,
    paddingTop: 6,
  },
  tabLabel: { fontSize: 10.5, fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -4,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
});
