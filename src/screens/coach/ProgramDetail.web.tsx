import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import ProgramDetailMobile from './ProgramDetailMobile';
import ProgramDetailDesktop from './ProgramDetailDesktop';

export default function ProgramDetailWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <ProgramDetailDesktop /> : <ProgramDetailMobile />;
}