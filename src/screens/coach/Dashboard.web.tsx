import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import DashboardMobile from './DashboardMobile';
import DashboardDesktop from './DashboardDesktop';

export default function DashboardWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <DashboardDesktop /> : <DashboardMobile />;
}