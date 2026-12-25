import React, { useEffect, useState } from 'react';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { colors } from '../theme/colors';
import { useAuth } from '../context/AuthContext';

import { CustomerNavigator } from '../customer/navigation/CustomerNavigator';
import { AdminNavigator } from '../admin/navigation/AdminNavigator';
import { ManagerNavigator } from '../manager/ManagerNavigator';
import { RiderNavigator } from '../rider/RiderNavigator';
import { AuthNavigator } from '../auth/navigation/AuthNavigator';

import { OnboardingScreen } from '../onboarding/screens/OnboardingScreen';
import { SplashScreen } from '../splash/SplashScreen';

import { RootStackParamList } from './types';
import { navigationRef } from './navigationRef';
import { attachPushListeners, configurePushNotifications } from '../services/notifications';

const Stack = createNativeStackNavigator<RootStackParamList>();

export const AppNavigator = () => {
  const [isFirstLaunch, setIsFirstLaunch] = useState<boolean | null>(null);
  const [isSplashAnimationDone, setIsSplashAnimationDone] = useState(false);
  const { user, userProfile, loading: authLoading } = useAuth();

  useEffect(() => {
    const checkFirstLaunch = async () => {
      try {
        const hasLaunched = await AsyncStorage.getItem('@has_launched');
        if (hasLaunched === null) {
          setIsFirstLaunch(true);
        } else {
          setIsFirstLaunch(false);
        }
      } catch (error) {
        console.error('Error checking first launch:', error);
        setIsFirstLaunch(false); 
      }
    };

    checkFirstLaunch();
  }, []);

  // FCM listeners app lifetime me sirf ek baar attach hote hain.
  useEffect(() => {
    attachPushListeners();
  }, []);

  // Sirf admin ke liye device token register/remove hota hai (role/uid change par dobara).
  useEffect(() => {
    configurePushNotifications({ uid: user?.uid ?? null, role: userProfile?.role });
  }, [user?.uid, userProfile?.role]);

  if (isFirstLaunch === null || authLoading || !isSplashAnimationDone) {
    return <SplashScreen onAnimationComplete={() => setIsSplashAnimationDone(true)} />;
  }

  return (
    <NavigationContainer ref={navigationRef}>
      <Stack.Navigator 
        screenOptions={{ headerShown: false, animation: 'fade' }}
        initialRouteName={isFirstLaunch ? "Onboarding" : (!user || !userProfile?.full_name) ? "AuthStack" : userProfile?.role === 'manager' ? "ManagerApp" : userProfile?.role === 'rider' ? "RiderApp" : (userProfile?.role === 'admin' || userProfile?.role === 'shopkeeper') ? "AdminApp" : "CustomerApp"}
      >

        {(!user || !userProfile?.full_name) && (
          <>
            <Stack.Screen name="Onboarding" component={OnboardingScreen} />
            <Stack.Screen name="AuthStack" component={AuthNavigator} />
          </>
        )}

        {user && userProfile?.full_name && (userProfile.role === 'admin' || userProfile.role === 'shopkeeper') && (
          <Stack.Screen name="AdminApp" component={AdminNavigator} />
        )}
        {user && userProfile?.full_name && userProfile.role === 'manager' && (
          <Stack.Screen name="ManagerApp" component={ManagerNavigator} />
        )}
        {user && userProfile?.full_name && userProfile.role === 'rider' && (
          <Stack.Screen name="RiderApp" component={RiderNavigator} />
        )}
        {user && userProfile?.full_name && (userProfile.role !== 'admin' && userProfile.role !== 'shopkeeper' && userProfile.role !== 'manager') && (
          <Stack.Screen name="CustomerApp" component={CustomerNavigator} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
};

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.background,
  },
});
