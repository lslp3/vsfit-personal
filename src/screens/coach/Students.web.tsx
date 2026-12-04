import React from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { DESKTOP_BREAKPOINT } from '../../hooks/useIsDesktop';
import StudentsMobile from './StudentsMobile';
import StudentsDesktop from './StudentsDesktop';

export default function StudentsWeb() {
  const { width } = useWindowDimensions();
  const isDesktop = Platform.OS === 'web' && width > DESKTOP_BREAKPOINT;
  return isDesktop ? <StudentsDesktop /> : <StudentsMobile />;
}