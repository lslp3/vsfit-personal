import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import ProgramsMobile from './ProgramsMobile';
import ProgramsDesktop from './ProgramsDesktop';

export default function ProgramsWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <ProgramsDesktop /> : <ProgramsMobile />;
}
