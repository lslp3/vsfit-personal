import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import WorkoutsMobile from './WorkoutsMobile';
import WorkoutsDesktop from './WorkoutsDesktop';

export default function WorkoutsWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <WorkoutsDesktop /> : <WorkoutsMobile />;
}