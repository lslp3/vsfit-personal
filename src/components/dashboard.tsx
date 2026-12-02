import React from 'react';
import { Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { F } from '../theme';

/** Paleta das telas web (Figma) — compartilhada entre Dashboard e Alunos. */
export const WEB = {
  bg: '#0A0B0E',
  card: '#13151A',
  border: '#1E2128',
  divider: '#1E2128',
  text: '#FFFFFF',
  muted: '#9CA3AF',
  dim: '#6B7280',
  red: '#E11D48',
  redSoft: '#FB7185',
  green: '#22C55E',
  amber: '#F59E0B',
  bar: '#262A33',
  hover: 'rgba(255, 255, 255, 0.03)',
  input: '#0F1115',
};

const D = WEB;

type Tone = 'default' | 'green' | 'red' | 'amber';

export function MetricCard({ label, value, hint, tone = 'default', compact, style }: {
  label: string;
  value: string;
  hint: string;
  tone?: Tone;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[s.card, s.metricCard, compact && s.cardCompact, style]}>
      <Text style={s.metricLabel}>{label}</Text>
      <Text
        style={[
          s.metricValue,
          compact && s.metricValueCompact,
          tone === 'green' && { color: D.green },
          tone === 'red' && { color: D.red },
          tone === 'amber' && { color: D.amber },
        ]}
      >
        {value}
      </Text>
      <Text style={s.metricHint}>{hint}</Text>
    </View>
  );
}

export interface ConsistencyDay {
  label: string;
  pct: number;
  isToday: boolean;
}

export function ConsistencyChart({ days, average, compact }: {
  days: ConsistencyDay[];
  average: number;
  compact?: boolean;
}) {
  return (
    <View style={[s.card, s.chartCard, compact && s.cardCompact]}>
      <View style={s.cardHead}>
        <View style={s.cardHeadCopy}>
          <Text style={s.cardTitle}>Consistência que vira resultado</Text>
          <Text style={s.cardSub}>Adesão média dos alunos · últimos 7 dias</Text>
        </View>
        <View style={s.averageBlock}>
          <Text style={s.averageValue}>{average}%</Text>
          <Text style={s.averageLabel}>média no período</Text>
        </View>
      </View>

      <View style={[s.chart, compact && s.chartCompact]}>
        {days.map((day, index) => (
          <View key={`${day.label}-${index}`} style={s.chartCol}>
            <View style={[s.chartTrack, compact && s.chartTrackCompact]}>
              <View
                style={[
                  s.chartBar,
                  { height: `${Math.max(6, Math.min(100, day.pct))}%` },
                  day.isToday && s.chartBarToday,
                ]}
              />
            </View>
            <Text style={[s.chartPct, day.isToday && s.chartPctToday]}>{day.pct}%</Text>
            <Text style={s.chartLabel}>{day.label}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

export interface AgendaEntry {
  id: string;
  studentId: string;
  workoutId: string;
  time: string;
  name: string;
  workout: string;
}

export function TodaySchedule({ entries, subtitle, compact, onOpen }: {
  entries: AgendaEntry[];
  subtitle: string;
  compact?: boolean;
  onOpen: (studentId: string, workoutId: string) => void;
}) {
  return (
    <View style={[s.card, s.sideCard, compact && s.cardCompact]}>
      <Text style={s.cardTitle}>Seu dia em movimento</Text>
      <Text style={s.cardSub}>{subtitle}</Text>

      <View style={s.agendaList}>
        {entries.map((entry, index) => (
          <Pressable
            key={entry.id}
            onPress={() => onOpen(entry.studentId, entry.workoutId)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${entry.name}`}
            style={({ pressed, hovered }: any) => [
              s.agendaRow,
              index > 0 && s.rowDivider,
              (hovered || pressed) && s.rowHover,
            ]}
          >
            <Text style={s.agendaTime}>{entry.time}</Text>
            <View style={s.agendaCopy}>
              <Text style={s.agendaName} numberOfLines={1}>{entry.name}</Text>
              <Text style={s.agendaWorkout} numberOfLines={1}>{entry.workout}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={D.dim} />
          </Pressable>
        ))}

        {!entries.length && (
          <View style={s.empty}>
            <Ionicons name="calendar-outline" size={24} color={D.dim} />
            <Text style={s.emptyText}>Nenhum treino na agenda de hoje.</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export interface AttentionEntry {
  id: string;
  workoutId: string;
  title: string;
  meta: string;
}

export function AttentionList({ entries, total, compact, onReview }: {
  entries: AttentionEntry[];
  total: number;
  compact?: boolean;
  onReview: (workoutId: string) => void;
}) {
  return (
    <View style={[s.card, s.attentionCard, compact && s.cardCompact]}>
      <View style={s.attentionHead}>
        <Text style={[s.cardTitle, s.attentionTitle]}>Precisam da sua atenção</Text>
        {total > 0 && (
          <View style={s.badge}>
            <Text style={s.badgeText}>{total} {total === 1 ? 'revisão' : 'revisões'}</Text>
          </View>
        )}
      </View>

      <View style={s.attentionList}>
        {entries.map((entry, index) => (
          <Pressable
            key={entry.id}
            onPress={() => onReview(entry.workoutId)}
            accessibilityRole="button"
            accessibilityLabel={`Revisar ${entry.title}`}
            style={({ pressed, hovered }: any) => [
              s.attentionRow,
              index > 0 && s.rowDivider,
              (hovered || pressed) && s.rowHover,
            ]}
          >
            <Text style={s.attentionNumber}>{String(index + 1).padStart(2, '0')}</Text>
            <View style={s.attentionCopy}>
              <Text style={s.attentionItemTitle} numberOfLines={1}>{entry.title}</Text>
              <Text style={s.attentionMeta} numberOfLines={1}>{entry.meta}</Text>
            </View>
            <Text style={s.reviewLink}>Revisar →</Text>
          </Pressable>
        ))}

        {!entries.length && (
          <View style={s.empty}>
            <Ionicons name="checkmark-circle-outline" size={24} color={D.green} />
            <Text style={s.emptyText}>Nenhum treino precisa de revisão agora.</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export function NextStepsCard({ compact, onInvite, onAgenda }: {
  compact?: boolean;
  onInvite: () => void;
  onAgenda: () => void;
}) {
  return (
    <View style={[s.card, s.nextCard, compact && s.cardCompact]}>
      <Text style={s.cardTitle}>Menos tarefas. Mais evolução.</Text>
      <Text style={s.cardSub}>Tudo o que você precisa para seguir.</Text>

      <View style={s.nextButtons}>
        <Pressable
          onPress={onInvite}
          accessibilityRole="button"
          style={({ pressed, hovered }: any) => [s.nextButton, (hovered || pressed) && s.nextButtonHover]}
        >
          <Ionicons name="person-add-outline" size={17} color={D.text} />
          <Text style={s.nextButtonLabel}>Convidar aluno</Text>
        </Pressable>
        <Pressable
          onPress={onAgenda}
          accessibilityRole="button"
          style={({ pressed, hovered }: any) => [s.nextButton, (hovered || pressed) && s.nextButtonHover]}
        >
          <Ionicons name="calendar-outline" size={17} color={D.text} />
          <Text style={s.nextButtonLabel}>Abrir agenda</Text>
        </Pressable>
      </View>

      <Text style={s.nextFooter}>Treinos que guiam de verdade.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    backgroundColor: D.card,
    borderWidth: 1,
    borderColor: D.border,
    borderRadius: 16,
    padding: 22,
  },
  cardCompact: { padding: 16, borderRadius: 14 },

  cardHead: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardHeadCopy: { flex: 1, minWidth: 0 },
  cardTitle: {
    color: D.text,
    fontFamily: F.disp,
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  cardSub: {
    color: D.muted,
    fontFamily: F.body,
    fontSize: 12.5,
    lineHeight: 18,
    marginTop: 4,
  },

  /* Métricas -------------------------------------------------------------- */
  metricCard: { justifyContent: 'flex-start' },
  metricLabel: {
    color: D.muted,
    fontFamily: F.bodyM,
    fontSize: 12.5,
  },
  metricValue: {
    color: D.text,
    fontFamily: F.disp,
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 10,
  },
  metricValueCompact: { fontSize: 28, marginTop: 8 },
  metricHint: {
    color: D.dim,
    fontFamily: F.body,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },

  /* Gráfico --------------------------------------------------------------- */
  chartCard: { minWidth: 0 },
  averageBlock: { alignItems: 'flex-end' },
  averageValue: {
    color: D.text,
    fontFamily: F.disp,
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  averageLabel: {
    color: D.dim,
    fontFamily: F.body,
    fontSize: 11,
    marginTop: 2,
  },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    marginTop: 26,
  },
  chartCompact: { marginTop: 18, gap: 6 },
  chartCol: { flex: 1, alignItems: 'center', gap: 8, minWidth: 0 },
  chartTrack: {
    width: '100%',
    height: 132,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  chartTrackCompact: { height: 104 },
  chartBar: {
    width: '58%',
    maxWidth: 46,
    minHeight: 6,
    borderRadius: 6,
    backgroundColor: D.bar,
  },
  chartBarToday: { backgroundColor: D.red },
  chartPct: {
    color: D.muted,
    fontFamily: F.bodyM,
    fontSize: 11.5,
  },
  chartPctToday: { color: D.redSoft, fontFamily: F.bodyS },
  chartLabel: {
    color: D.dim,
    fontFamily: F.bodyS,
    fontSize: 10.5,
    letterSpacing: 0.9,
  },

  /* Agenda ---------------------------------------------------------------- */
  sideCard: { minWidth: 0 },
  agendaList: { marginTop: 8 },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 10,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: D.divider },
  rowHover: { backgroundColor: D.hover },
  agendaTime: {
    width: 50,
    color: D.red,
    fontFamily: F.bodyS,
    fontSize: 13.5,
  },
  agendaCopy: { flex: 1, minWidth: 0 },
  agendaName: {
    color: D.text,
    fontFamily: F.bodyS,
    fontSize: 14,
  },
  agendaWorkout: {
    color: D.muted,
    fontFamily: F.body,
    fontSize: 12.5,
    marginTop: 2,
  },

  /* Revisões -------------------------------------------------------------- */
  attentionCard: { minWidth: 0 },
  attentionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
  },
  attentionTitle: { flexShrink: 1 },
  badge: {
    backgroundColor: 'rgba(225, 29, 72, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.38)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: {
    color: D.redSoft,
    fontFamily: F.bodyS,
    fontSize: 11,
  },
  attentionList: { marginTop: 8 },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 10,
  },
  attentionNumber: {
    color: D.dim,
    fontFamily: F.mono,
    fontSize: 12,
    minWidth: 20,
  },
  attentionCopy: { flex: 1, minWidth: 0 },
  attentionItemTitle: {
    color: D.text,
    fontFamily: F.bodyS,
    fontSize: 14,
  },
  attentionMeta: {
    color: D.muted,
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 3,
  },
  reviewLink: {
    color: D.red,
    fontFamily: F.bodyS,
    fontSize: 12.5,
  },

  /* Próximos passos ------------------------------------------------------- */
  nextCard: { minWidth: 0 },
  nextButtons: { gap: 10, marginTop: 18 },
  nextButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: 'transparent',
  },
  nextButtonHover: { backgroundColor: D.hover, borderColor: '#3A3D46' },
  nextButtonLabel: {
    color: D.text,
    fontFamily: F.bodyM,
    fontSize: 13.5,
  },
  nextFooter: {
    color: D.dim,
    fontFamily: F.body,
    fontSize: 11.5,
    marginTop: 18,
  },

  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 26,
  },
  emptyText: {
    color: D.dim,
    fontFamily: F.body,
    fontSize: 12.5,
    textAlign: 'center',
  },
});
