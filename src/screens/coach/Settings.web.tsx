import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import SettingsMobile from './SettingsMobile';
import SettingsDesktop from './SettingsDesktop';

export default function SettingsWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <SettingsDesktop /> : <SettingsMobile />;
}