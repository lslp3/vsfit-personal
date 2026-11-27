import React from 'react';
import { View, Text } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { C, T, alpha } from '../theme';
import { mmss } from '../domain/library';

export function TimerRing({ left, total, color, size = 236, running, label, premium = false, strokeWidth, labelStyle, format = 'mmss' }: {
  left: number; total: number; color: string; size?: number; running: boolean; label?: string; premium?: boolean; strokeWidth?: number; labelStyle?: StyleProp<TextStyle>; format?: 'mmss' | 'sec';
}) {
  const stroke = strokeWidth ?? Math.max(6, size * (premium ? 0.035 : 0.045));
  const radius = size / 2 - stroke;
  const circ = 2 * Math.PI * radius;
  const frac = total > 0 ? Math.max(0, Math.min(1, left / total)) : 0;
  const c = size / 2;
  return (
    <View style={{
      width: size, height: size, alignItems: 'center', justifyContent: 'center',
      borderRadius: size / 2,
      backgroundColor: premium ? alpha(C.s1, 0.78) : 'transparent',
      borderWidth: premium ? 1 : 0,
      borderColor: premium ? alpha(color, 0.16) : 'transparent',
    }}>
      {premium && <View style={{
        position: 'absolute', width: size * 0.78, height: size * 0.78,
        borderRadius: size, backgroundColor: alpha(color, 0.055),
      }} />}
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={c} cy={c} r={radius} stroke={premium ? alpha(C.tx, 0.08) : 'rgba(255,255,255,0.07)'} strokeWidth={stroke} fill="none" />
        <Circle cx={c} cy={c} r={radius} stroke={color} strokeWidth={stroke} fill="none"
          strokeDasharray={`${circ * frac} ${circ}`} strokeLinecap="round"
          transform={`rotate(-90 ${c} ${c})`} />
      </Svg>
      <Text style={[T.timer, {
        fontSize: size * (premium ? 0.205 : 0.2),
        lineHeight: size * 0.22,
        letterSpacing: premium ? -1.5 : undefined,
        color: premium ? C.tx : T.timer.color,
        opacity: running || left <= 0 ? 1 : 0.45,
      }]}>{format === 'sec' ? `${Math.ceil(left)}s` : mmss(Math.ceil(left))}</Text>
      <Text style={[T.mono, { color: premium ? alpha(C.tx, 0.52) : C.dim, fontSize: premium ? 10 : 11, marginTop: premium ? 7 : 2 }]}>
        {premium ? `TEMPO TOTAL  ${mmss(total)}` : `de ${mmss(total)}`}
      </Text>
      <Text style={[T.label, {
        color: running ? color : C.amber,
        marginTop: premium ? 12 : 6,
        fontSize: premium ? 9 : 10,
        letterSpacing: premium ? 2 : undefined,
      }, labelStyle]}>{label ?? (running ? 'valendo' : left <= 0 ? 'pronto?' : 'pausado')}</Text>
    </View>
  );
}
