import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import AgendaMobile from './AgendaMobile';
import AgendaDesktop from './AgendaDesktop';

export default function AgendaWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <AgendaDesktop /> : <AgendaMobile />;
}