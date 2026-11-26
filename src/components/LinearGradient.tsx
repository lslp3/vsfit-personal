import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { LinearGradient as ExpoLinearGradient } from 'expo-linear-gradient';

export function LinearGradient({ colors, style, start = { x: 0, y: 0 }, end = { x: 1, y: 1 } }: {
  colors: readonly string[];
  style?: StyleProp<ViewStyle>;
  start?: { x: number; y: number };
  end?: { x: number; y: number };
}) {
  return <ExpoLinearGradient colors={colors as string[]} start={start} end={end} style={style} />;
}
