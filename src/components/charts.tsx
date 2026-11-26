import React from 'react';
import { View, Text } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { C, T } from '../theme';
import { TECHS, TECH_KEYS, weekday } from '../domain/library';
import { Workout } from '../domain/types';
import { TechSig } from './ui';

export function WeekBars({ data }: { data: { key: string; n: number; d: Date }[] }) {
  const max = Math.max(1, ...data.map((d) => d.n));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 168, paddingTop: 20 }}>
      {data.map((d, i) => {
        const today = i === data.length - 1;
        const col = today ? C.volt : C.orange;
        return (
          <View key={d.key} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%', gap: 7 }}>
            <Text style={[T.mono, { fontSize: 11, color: C.mut }]}>{d.n}</Text>
            <View style={{ width: '100%', maxWidth: 42, height: `${Math.max(4, (d.n / max) * 100)}%`, borderRadius: 8, backgroundColor: col, minHeight: 4 }} />
            <Text style={[T.label, { color: today ? C.volt : C.dim, fontSize: 10 }]}>{weekday(d.d)}</Text>
          </View>
        );
      })}
    </View>
  );
}

export function TechDonut({ workouts }: { workouts: Workout[] }) {
  const counts = TECH_KEYS.map((t) => ({ t, n: workouts.reduce((a, w) => a + w.items.filter((i) => i.tech === t).length, 0) })).filter((x) => x.n > 0);
  const total = counts.reduce((a, x) => a + x.n, 0) || 1;
  const size = 150, stroke = 14, r = size / 2 - stroke, c = size / 2;
  const circ = 2 * Math.PI * r;
  let acc = 0;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Circle cx={c} cy={c} r={r} stroke="rgba(255,255,255,0.06)" strokeWidth={stroke} fill="none" />
          {counts.map(({ t, n }) => {
            const len = (n / total) * circ;
            const dash = `${Math.max(0, len - 2)} ${circ}`;
            const off = -acc; acc += len;
            return <Circle key={t} cx={c} cy={c} r={r} stroke={TECHS[t].color} strokeWidth={stroke} fill="none" strokeDasharray={dash} strokeDashoffset={off} transform={`rotate(-90 ${c} ${c})`} />;
          })}
        </Svg>
        <Text style={[T.num, { fontSize: 26 }]}>{total}</Text>
        <Text style={[T.label, { fontSize: 9 }]}>blocos</Text>
      </View>
      <View style={{ flex: 1, minWidth: 150, gap: 8 }}>
        {counts.map(({ t, n }) => (
          <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 9 }}>
            <TechSig tech={t} w={28} />
            <Text style={[T.small, { flex: 1 }]}>{TECHS[t].short}</Text>
            <Text style={[T.monoB, { color: C.tx }]}>{n}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
