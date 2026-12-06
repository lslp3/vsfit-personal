import React from 'react';
import { Image, Pressable, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { alpha, F } from '../theme';
import { useBrandTheme } from '../hooks/useBrandTheme';
import type { AttentionEntry } from '../domain/attention';
import type { Message, Student } from '../domain/types';
import { Avatar } from './ui';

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

export function MetricCard({ label, value, hint, tone = 'default', compact, dense, centered, style }: {
  label: string;
  value: string;
  hint?: string;
  tone?: Tone;
  compact?: boolean;
  dense?: boolean;
  centered?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { primary } = useBrandTheme();
  return (
    <View style={[
      s.card,
      s.metricCard,
      compact && s.cardCompact,
      dense && s.metricCardDense,
      centered && s.metricCardCentered,
      centered && dense && s.metricCardCenteredDense,
      style,
    ]}>
      <Text style={[
        s.metricLabel,
        dense && s.metricLabelDense,
        centered && s.metricLabelCentered,
        centered && dense && s.metricLabelCenteredDense,
      ]}>
        {label}
      </Text>
      <Text
        style={[
          s.metricValue,
          compact && s.metricValueCompact,
          dense && s.metricValueDense,
          centered && s.metricValueCentered,
          centered && dense && s.metricValueCenteredDense,
          tone === 'green' && { color: D.green },
          tone === 'red' && { color: primary },
          tone === 'amber' && { color: D.amber },
        ]}
        numberOfLines={centered ? 1 : undefined}
        adjustsFontSizeToFit={centered}
      >
        {value}
      </Text>
      {!!hint && <Text style={[s.metricHint, dense && s.metricHintDense]}>{hint}</Text>}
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
  const { primary } = useBrandTheme();
  const plotHeight = compact ? 104 : 132;
  const viewBoxWidth = Math.max(1, days.length) * 100;
  const plotTop = 14;
  const plotBottom = plotHeight - 14;
  const points = days.map((day, index) => {
    const pct = Math.max(0, Math.min(100, day.pct));
    return {
      day,
      x: days.length === 1 ? viewBoxWidth / 2 : index * 100 + 50,
      y: plotBottom - (pct / 100) * (plotBottom - plotTop),
    };
  });
  const linePath = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`)
    .join(' ');

  return (
    <View style={[s.card, s.chartCard, compact && s.cardCompact]}>
      <View style={s.cardHead}>
        <View style={s.cardHeadCopy}>
          <Text style={s.cardTitle}>Consistência que vira resultado</Text>
          <Text style={s.cardSub}>Adesão média dos alunos · semana atual</Text>
        </View>
        <View style={s.averageBlock}>
          <Text style={s.averageValue}>{average}%</Text>
          <Text style={s.averageLabel}>média no período</Text>
        </View>
      </View>

      <View style={[s.chart, compact && s.chartCompact]}>
        <View style={[s.chartPlot, { height: plotHeight }]}>
          <Svg
            width="100%"
            height={plotHeight}
            viewBox={`0 0 ${viewBoxWidth} ${plotHeight}`}
            preserveAspectRatio="none"
          >
            {[plotTop, (plotTop + plotBottom) / 2, plotBottom].map((y) => (
              <Line
                key={y}
                x1={0}
                y1={y}
                x2={viewBoxWidth}
                y2={y}
                stroke={D.bar}
                strokeWidth={1}
              />
            ))}
            {linePath ? (
              <Path
                d={linePath}
                fill="none"
                stroke={primary}
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : null}
            {points.map(({ day, x, y }, index) => (
              <Circle
                key={`${day.label}-${index}`}
                cx={x}
                cy={y}
                r={day.isToday ? 5 : 4}
                fill={day.isToday ? primary : D.card}
                stroke={primary}
                strokeWidth={2}
              />
            ))}
          </Svg>
          <View pointerEvents="none" style={s.chartPointLabels}>
            {points.map(({ day, y }, index) => (
              <View key={`${day.label}-${index}`} style={s.chartPointLabelCell}>
                <Text
                  style={[
                    s.chartPct,
                    day.isToday && s.chartPctToday,
                    day.isToday && { color: primary },
                    { top: y < 24 ? y + 8 : y - 22 },
                  ]}
                >
                  {day.pct}%
                </Text>
              </View>
            ))}
          </View>
        </View>
        <View style={s.chartLabels}>
          {days.map((day, index) => (
            <Text
              key={`${day.label}-${index}`}
              style={[s.chartLabel, day.isToday && s.chartLabelToday, day.isToday && { color: primary }]}
              numberOfLines={1}
            >
              {day.label}
            </Text>
          ))}
        </View>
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

export function TodaySchedule({ entries, subtitle, compact, dense, onOpen }: {
  entries: AgendaEntry[];
  subtitle: string;
  compact?: boolean;
  dense?: boolean;
  onOpen: (studentId: string, workoutId: string) => void;
}) {
  const { primary } = useBrandTheme();
  return (
    <View style={[s.card, s.sideCard, compact && s.cardCompact, dense && s.agendaCardDense]}>
      <Text style={[s.cardTitle, dense && s.agendaTitleDense]}>Seu dia em movimento</Text>
      <Text style={[s.cardSub, dense && s.agendaSubDense]}>{subtitle}</Text>

      <View style={[s.agendaList, dense && s.agendaListDense]}>
        {entries.map((entry, index) => (
          <Pressable
            key={entry.id}
            onPress={() => onOpen(entry.studentId, entry.workoutId)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${entry.name}`}
            style={({ pressed, hovered }: any) => [
              s.agendaRow,
              dense && s.agendaRowDense,
              index > 0 && s.rowDivider,
              (hovered || pressed) && s.rowHover,
            ]}
          >
            <Text style={[s.agendaTime, dense && s.agendaTimeDense, { color: primary }]}>{entry.time}</Text>
            <View style={s.agendaCopy}>
              <Text style={[s.agendaName, dense && s.agendaNameDense]} numberOfLines={1}>{entry.name}</Text>
              <Text style={[s.agendaWorkout, dense && s.agendaWorkoutDense]} numberOfLines={1}>{entry.workout}</Text>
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

export function AttentionList({ entries, total, compact, dense, hideEmptyIcon, onReview }: {
  entries: AttentionEntry[];
  total: number;
  compact?: boolean;
  dense?: boolean;
  hideEmptyIcon?: boolean;
  onReview: (studentId: string) => void;
}) {
  const { primary } = useBrandTheme();
  return (
    <View style={[s.card, s.attentionCard, compact && s.cardCompact, dense && s.attentionCardDense]}>
      <View style={s.attentionHead}>
        <Text style={[s.cardTitle, s.attentionTitle]}>Precisam da sua atenção</Text>
        {total > 0 && (
          <View style={[s.badge, { backgroundColor: alpha(primary, 0.14), borderColor: alpha(primary, 0.38) }]}>
            <Text style={[s.badgeText, { color: primary }]}>{total} {total === 1 ? 'aluno' : 'alunos'}</Text>
          </View>
        )}
      </View>

      <View style={[s.attentionList, dense && s.attentionListDense]}>
        {entries.map((entry, index) => (
          <Pressable
            key={entry.id}
            onPress={() => onReview(entry.studentId)}
            accessibilityRole="button"
            accessibilityLabel={`Ver ${entry.studentName}: ${entry.meta}`}
            style={({ pressed, hovered }: any) => [
              s.attentionRow,
              dense && s.attentionRowDense,
              index > 0 && s.rowDivider,
              (hovered || pressed) && s.rowHover,
            ]}
          >
            <Text style={s.attentionNumber}>{String(index + 1).padStart(2, '0')}</Text>
            <View style={s.attentionCopy}>
              <Text style={s.attentionItemTitle} numberOfLines={1}>{entry.studentName}</Text>
              <Text style={s.attentionMeta} numberOfLines={1}>{entry.meta}</Text>
            </View>
            <Text style={[s.reviewLink, { color: primary }]}>Ver aluno →</Text>
          </Pressable>
        ))}

        {!entries.length && (
          <View style={[s.empty, dense && s.emptyDense]}>
            {!hideEmptyIcon && <Ionicons name="checkmark-circle-outline" size={24} color={D.green} />}
            <Text style={s.emptyText}>Nenhum treino previsto ficou pendente nos últimos 7 dias.</Text>
          </View>
        )}
      </View>
    </View>
  );
}

export function CoachChatCard({ compact, student, latestMessage, unreadCount, onOpenStudent, onOpenMessages }: {
  compact?: boolean;
  student: Student | null;
  latestMessage?: Message;
  unreadCount: number;
  onOpenStudent: (studentId: string) => void;
  onOpenMessages: () => void;
}) {
  const { primary } = useBrandTheme();
  const messageText = latestMessage?.text.trim();
  const preview = messageText
    ? `${latestMessage?.senderRole === 'coach' ? 'Você: ' : ''}${messageText}`
    : latestMessage?.attachment
      ? `📎 ${latestMessage.attachment.name}`
      : student
        ? 'Dúvidas sobre treino, carga ou evolução? Converse diretamente.'
        : 'Adicione um aluno para começar a conversar.';

  return (
    <View>
      <Text style={s.chatSectionTitle}>Chat</Text>
      <View style={[s.chatCard, compact && s.chatCardCompact]}>
        {student ? (
          <Pressable
            onPress={() => onOpenStudent(student.id)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir chat com ${student.name}`}
            style={({ pressed }) => [s.chatStudent, pressed && s.chatPressed]}
          >
            {student.avatarUrl ? (
              <Image source={{ uri: student.avatarUrl }} style={s.chatAvatar} />
            ) : (
              <Avatar name={student.name} id={student.id} size={46} />
            )}
            <View style={s.chatStudentCopy}>
              <Text style={s.chatStudentName} numberOfLines={1}>{student.name}</Text>
              <Text style={s.chatStudentMeta} numberOfLines={1}>
                {latestMessage ? 'Conversa recente · toque para abrir' : 'Toque para iniciar uma conversa'}
              </Text>
            </View>
            {!!unreadCount && (
              <View style={[s.chatUnread, { backgroundColor: primary }]}>
                <Text style={s.chatUnreadLabel}>{unreadCount > 9 ? '9+' : unreadCount} nova{unreadCount === 1 ? '' : 's'}</Text>
              </View>
            )}
            <Ionicons name="chevron-forward" size={17} color={D.dim} />
          </Pressable>
        ) : (
          <Text style={s.chatPreview}>{preview}</Text>
        )}

        {!!student && <Text style={s.chatPreview} numberOfLines={2}>{preview}</Text>}

        <Pressable
          onPress={onOpenMessages}
          accessibilityRole="button"
          accessibilityLabel="Abrir mensagens de todos os alunos"
          style={({ pressed }) => [s.chatButton, pressed && s.chatPressed]}
        >
          <Ionicons name="chatbubble-outline" size={16} color={D.text} />
          <Text style={s.chatButtonLabel}>Mensagens</Text>
        </Pressable>
      </View>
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
  metricCardCentered: {
    minHeight: 92,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 12,
  },
  metricCardCenteredDense: { minHeight: 70, paddingHorizontal: 4, paddingVertical: 6 },
  metricLabel: {
    color: D.muted,
    fontFamily: F.bodyM,
    fontSize: 12.5,
  },
  metricLabelCentered: { textAlign: 'center', lineHeight: 15 },
  metricLabelCenteredDense: { fontSize: 10.5, lineHeight: 12 },
  metricValue: {
    color: D.text,
    fontFamily: F.disp,
    fontSize: 34,
    fontWeight: '700',
    letterSpacing: -0.8,
    marginTop: 10,
  },
  metricValueCompact: { fontSize: 20, lineHeight: 22, marginTop: 2, letterSpacing: -0.2 },
  metricValueCentered: {
    fontFamily: F.dispX,
    fontSize: 28,
    lineHeight: 33,
    fontWeight: '800',
    letterSpacing: -0.5,
    marginTop: 5,
  },
  metricValueCenteredDense: { fontSize: 20, lineHeight: 22, letterSpacing: -0.3, marginTop: 2 },
  metricCardDense: { padding: 6, borderRadius: 12 },
  metricLabelDense: { fontSize: 12, lineHeight: 14 },
  metricValueDense: { fontSize: 24, lineHeight: 27, letterSpacing: -0.3, marginTop: 4 },
  metricHint: {
    color: D.dim,
    fontFamily: F.body,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },
  metricHintDense: { fontSize: 10.5, lineHeight: 13, marginTop: 3 },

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
    marginTop: 26,
  },
  chartCompact: { marginTop: 18 },
  chartPlot: { position: 'relative', width: '100%' },
  chartPointLabels: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
  },
  chartPointLabelCell: { flex: 1, position: 'relative', alignItems: 'center' },
  chartPct: {
    position: 'absolute',
    color: D.muted,
    fontFamily: F.bodyM,
    fontSize: 11.5,
  },
  chartPctToday: { color: D.redSoft, fontFamily: F.bodyS },
  chartLabels: { flexDirection: 'row', marginTop: 6 },
  chartLabel: {
    flex: 1,
    color: D.dim,
    fontFamily: F.bodyS,
    fontSize: 10.5,
    letterSpacing: 0.9,
    textAlign: 'center',
  },
  chartLabelToday: { color: D.redSoft },

  /* Agenda ---------------------------------------------------------------- */
  sideCard: { minWidth: 0 },
  agendaCardDense: { padding: 8, borderRadius: 12 },
  agendaTitleDense: { fontSize: 16 },
  agendaSubDense: { fontSize: 12.5, lineHeight: 16, marginTop: 2 },
  agendaList: { marginTop: 8 },
  agendaListDense: { marginTop: 2 },
  agendaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 10,
  },
  agendaRowDense: { gap: 8, paddingVertical: 4, paddingHorizontal: 6, marginHorizontal: -6 },
  rowDivider: { borderTopWidth: 1, borderTopColor: D.divider },
  rowHover: { backgroundColor: D.hover },
  agendaTime: {
    width: 50,
    color: D.red,
    fontFamily: F.bodyS,
    fontSize: 13.5,
  },
  agendaTimeDense: { width: 42, fontSize: 13 },
  agendaCopy: { flex: 1, minWidth: 0 },
  agendaName: {
    color: D.text,
    fontFamily: F.bodyS,
    fontSize: 14,
  },
  agendaNameDense: { fontSize: 14 },
  agendaWorkout: {
    color: D.muted,
    fontFamily: F.body,
    fontSize: 12.5,
    marginTop: 2,
  },
  agendaWorkoutDense: { fontSize: 12.5, marginTop: 1 },

  /* Revisões -------------------------------------------------------------- */
  attentionCard: { minWidth: 0 },
  attentionCardDense: { padding: 14, borderRadius: 14 },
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
  attentionListDense: { marginTop: 2 },
  attentionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
    marginHorizontal: -8,
    borderRadius: 10,
  },
  attentionRowDense: { gap: 10, paddingVertical: 9 },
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

  /* Chat ------------------------------------------------------------------ */
  chatSectionTitle: { color: D.text, fontFamily: F.disp, fontSize: 18, fontWeight: '700', marginBottom: 10 },
  chatCard: {
    minWidth: 0, backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 16,
  },
  chatCardCompact: { padding: 16, borderRadius: 12 },
  chatStudent: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderRadius: 10 },
  chatAvatar: { width: 46, height: 46, borderRadius: 23, backgroundColor: D.card },
  chatStudentCopy: { flex: 1, minWidth: 0 },
  chatStudentName: { color: D.text, fontFamily: F.disp, fontSize: 15 },
  chatStudentMeta: { color: D.muted, fontFamily: F.body, fontSize: 12, marginTop: 3 },
  chatUnread: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 999 },
  chatUnreadLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 10.5, fontWeight: '700' },
  chatPreview: { color: D.muted, fontFamily: F.body, fontSize: 13, lineHeight: 18, marginTop: 14 },
  chatButton: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8, marginTop: 14, borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: '#1C1D22',
  },
  chatButtonLabel: { color: '#E0E0E0', fontFamily: F.bodyS, fontSize: 14 },
  chatPressed: { opacity: 0.82 },

  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 26,
  },
  emptyDense: {
    paddingVertical: 10,
  },
  emptyText: {
    color: D.dim,
    fontFamily: F.body,
    fontSize: 12.5,
    textAlign: 'center',
  },
});
