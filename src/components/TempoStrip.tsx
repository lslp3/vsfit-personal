import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { C, F, PHASE_COLOR, R, T, alpha } from '../theme';
import { PHASE_LABEL, PhaseKey } from '../domain/rigs';
import { Tempo } from '../domain/types';

const ORDER: PhaseKey[] = ['E', 'P', 'C', 'R'];

/** Guia "3-1-2-0" com destaque ao vivo da fase que o vídeo está executando. */
export function TempoStrip({ tempo, phase }: { tempo: Tempo; phase: PhaseKey | null }) {
  return (
    <View style={ts.wrap}>
      <View style={ts.nums}>
        {ORDER.map((k, i) => (
          <React.Fragment key={k}>
            <Text style={[ts.num, { color: PHASE_COLOR[k], opacity: !phase || phase === k ? 1 : 0.32, transform: [{ scale: phase === k ? 1.12 : 1 }] }]}>
              {tempo[i]}
            </Text>
            {i < 3 && <Text style={[ts.num, { color: C.dim, opacity: 0.5 }]}>-</Text>}
          </React.Fragment>
        ))}
      </View>
      <View style={ts.labels}>
        {ORDER.map((k, i) => (
          <Text key={k} style={[ts.label, { color: PHASE_COLOR[k], opacity: !phase || phase === k ? 1 : 0.35 }]}>
            {PHASE_LABEL[k]}
          </Text>
        ))}
      </View>
      <View style={ts.bars}>
        {ORDER.map((k, i) => (
          <View key={k} style={ts.group}>
            {Array.from({ length: Math.max(1, tempo[i]) }).map((_, j) => (
              <View
                key={j}
                style={{
                  width: 7, height: 8 + j * 5, borderRadius: 3,
                  backgroundColor: alpha(PHASE_COLOR[k], !phase || phase === k ? (j === 0 ? 1 : 0.6) : 0.2),
                }}
              />
            ))}
          </View>
        ))}
      </View>
      <Text style={[T.label, { textAlign: 'center', marginTop: 10, color: phase ? PHASE_COLOR[phase] : C.dim }]}>
        {phase ? `Fase atual: ${PHASE_LABEL[phase]}` : 'Ritmo de execução'}
      </Text>
    </View>
  );
}

const ts = StyleSheet.create({
  wrap: { width: '100%', backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.lg, padding: 15 },
  nums: { flexDirection: 'row', justifyContent: 'center', alignItems: 'baseline', gap: 6 },
  num: { fontFamily: F.dispX, fontSize: 34, lineHeight: 38 },
  labels: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 2, flexWrap: 'wrap' },
  label: { fontFamily: F.bodyS, fontSize: 10.5 },
  bars: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 12, height: 34, marginTop: 10 },
  group: { flexDirection: 'row', alignItems: 'flex-end', gap: 3 },
});