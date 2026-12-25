import React from 'react';
import { RiderProvider } from './RiderContext';
import { RiderHomeScreen } from './RiderHomeScreen';

export const RiderNavigator = () => (
  <RiderProvider>
    <RiderHomeScreen />
  </RiderProvider>
);