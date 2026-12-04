import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import BuilderMobile from './BuilderMobile';
import BuilderDesktop from './BuilderDesktop';

export default function BuilderWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <BuilderDesktop /> : <BuilderMobile />;
}