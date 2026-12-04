import React from 'react';
import { Pressable, ScrollView, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { F, initials } from '../theme';
import { Student, StudentStatus } from '../domain/types';
import { WEB } from './dashboard';

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

/** Aceita 92 ou 0.92 e devolve sempre 0-100. */
export function adherencePct(student: Student) {
  const raw = student.adherence;
  if (raw == null || raw <= 0) return 0;
  const value = raw <= 1 ? raw * 100 : raw;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/** Texto relativo da ultima sessao, no formato usado pela tabela. */
export function lastWorkoutLabel(ts: number | null) {
  if (!ts) return 'Ainda não treinou';
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((startOfDay(new Date()) - startOfDay(new Date(ts))) / 864e5);
  if (days <= 0) return 'Hoje';
  if (days === 1) return 'Há 1 dia';
  return `Há ${days} dias`;
}

const STATUS: Record<StudentStatus, { label: string; color: string; bg: string; border: string }> = {
  ativo: { label: 'Ativo', color: WEB.green, bg: 'rgba(34, 197, 94, 0.12)', border: 'rgba(34, 197, 94, 0.28)' },
  pendente: { label: 'Pendente', color: WEB.amber, bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(245, 158, 11, 0.3)' },
  pausado: { label: 'Pausado', color: WEB.muted, bg: 'rgba(156, 163, 175, 0.1)', border: 'rgba(156, 163, 175, 0.24)' },
};

export function StatusBadge({ status }: { status: StudentStatus }) {
  const tone = STATUS[status] ?? STATUS.pausado;
  return (
    <View style={[s.statusBadge, { backgroundColor: tone.bg, borderColor: tone.border }]}>
      <View style={[s.statusDot, { backgroundColor: tone.color }]} />
      <Text style={[s.statusLabel, { color: tone.color }]} numberOfLines={1}>{tone.label}</Text>
    </View>
  );
}

export function AdherenceMeter({ pct, compact }: { pct: number; compact?: boolean }) {
  const color = pct >= 70 ? WEB.green : pct > 0 ? WEB.muted : WEB.dim;
  return (
    <View style={[s.meterRow, compact && s.meterRowCompact]}>
      <View style={[s.meterTrack, compact && s.meterTrackCompact]}>
        <View style={[s.meterFill, { width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: color }]} />
      </View>
      <Text style={[s.meterLabel, { color }]}>{pct}%</Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Filtro por objetivo                                                         */
/* -------------------------------------------------------------------------- */

export interface GoalOption {
  value: string;
  label: string;
}

export function GoalSelect({ value, options, onChange, style }: {
  value: string;
  options: GoalOption[];
  onChange: (value: string) => void;
  style?: StyleProp<ViewStyle>;
}) {
  const [open, setOpen] = React.useState(false);
  const current = options.find((option) => option.value === value);

  return (
    <View style={[s.selectWrap, open && s.selectWrapOpen, style]}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Filtrar por objetivo"
        accessibilityState={{ expanded: open }}
        style={({ pressed, hovered }: any) => [s.selectButton, (hovered || pressed) && s.selectHover, open && s.selectOpen]}
      >
        <Text style={s.selectLabel} numberOfLines={1}>Objetivo: {current?.label ?? 'todos'}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={15} color={WEB.muted} />
      </Pressable>

      {open && (
        <View style={s.selectMenu}>
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                onPress={() => { onChange(option.value); setOpen(false); }}
                accessibilityRole="button"
                style={({ pressed, hovered }: any) => [
                  s.selectOption,
                  (hovered || pressed) && s.selectOptionHover,
                  selected && s.selectOptionActive,
                ]}
              >
                <Text style={[s.selectOptionLabel, selected && s.selectOptionLabelActive]}>
                  {option.label}
                </Text>
                {selected && <Ionicons name="checkmark" size={15} color={WEB.red} />}
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabs de status (underline)                                                  */
/* -------------------------------------------------------------------------- */

export interface StatusTab {
  key: string;
  label: string;
  count: number;
}

export function StatusTabs({ value, tabs, onChange, compact }: {
  value: string;
  tabs: StatusTab[];
  onChange: (key: string) => void;
  compact?: boolean;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={s.tabsScroller}
      contentContainerStyle={s.tabs}
    >
      {tabs.map((tab) => {
        const active = tab.key === value;
        return (
          <Pressable
            key={tab.key}
            onPress={() => onChange(tab.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={({ pressed, hovered }: any) => [
              s.tab,
              compact && s.tabCompact,
              active && s.tabActive,
              hovered && !active && s.tabHover,
              pressed && { opacity: 0.75 },
            ]}
          >
            <Text style={[s.tabLabel, active && s.tabLabelActive]}>
              {tab.label} ({tab.count})
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/* -------------------------------------------------------------------------- */
/* Tabela (desktop)                                                            */
/* -------------------------------------------------------------------------- */

export interface StudentTableRow {
  student: Student;
  adherence: number;
  lastSessionTs: number | null;
}

export type StudentSort = 'nome' | 'adesao' | 'recente';

export function StudentsTable({
  rows, selected, selectMode, allSelected, sort,
  onToggle, onToggleAll, onOpen, onCreateWorkout, onMessage, onSort,
}: {
  rows: StudentTableRow[];
  selected: Set<string>;
  selectMode: boolean;
  allSelected: boolean;
  sort: StudentSort;
  onToggle: (studentId: string) => void;
  onToggleAll: () => void;
  onOpen: (studentId: string) => void;
  onCreateWorkout: (studentId: string) => void;
  onMessage: (studentId: string) => void;
  onSort: (sort: StudentSort) => void;
}) {
  const sortIcon = (key: StudentSort) => (
    <Ionicons
      name={sort === key ? 'chevron-up' : 'swap-vertical'}
      size={11}
      color={sort === key ? WEB.text : WEB.dim}
    />
  );

  return (
    <View>
      <View style={s.tableHead}>
        <View style={s.checkCol}>
          <Pressable
            onPress={onToggleAll}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: allSelected }}
            accessibilityLabel={allSelected ? 'Desmarcar todos os alunos' : 'Selecionar todos os alunos'}
            hitSlop={6}
          >
            <Ionicons
              name={allSelected ? 'checkbox' : 'square-outline'}
              size={19}
              color={allSelected ? WEB.red : WEB.dim}
            />
          </Pressable>
        </View>
        <Pressable style={[s.colStudent, s.headButton]} onPress={() => onSort('nome')}>
          <Text style={s.headLabel}>Aluno</Text>
          {sortIcon('nome')}
        </Pressable>
        <View style={s.colGoal}><Text style={s.headLabel}>Objetivo</Text></View>
        <View style={s.colStatus}><Text style={s.headLabel}>Status</Text></View>
        <Pressable style={[s.colAdherence, s.headButton]} onPress={() => onSort('adesao')}>
          <Text style={s.headLabel}>Adesão</Text>
          {sortIcon('adesao')}
        </Pressable>
        <View style={s.colLast}><Text style={s.headLabel}>Último treino</Text></View>
        <View style={s.colActions}><Text style={[s.headLabel, s.headLabelRight]}>Ações</Text></View>
      </View>

      {rows.map((row, index) => {
        const isSelected = selected.has(row.student.id);
        return (
          <Pressable
            key={row.student.id}
            onPress={() => onOpen(row.student.id)}
            accessibilityRole="button"
            accessibilityLabel={`Abrir ${row.student.name}`}
            style={({ pressed, hovered }: any) => [
              s.row,
              index > 0 && s.rowDivider,
              (hovered || pressed) && s.rowHover,
              isSelected && s.rowSelected,
            ]}
          >
            <View style={s.checkCol}>
              <Pressable
                onPress={(event: any) => { event?.stopPropagation?.(); onToggle(row.student.id); }}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={`Selecionar ${row.student.name}`}
                hitSlop={6}
              >
                <Ionicons
                  name={isSelected ? 'checkbox' : 'square-outline'}
                  size={19}
                  color={isSelected ? WEB.red : selectMode ? WEB.muted : '#3A3D46'}
                />
              </Pressable>
            </View>

            <View style={[s.colStudent, s.studentCell]}>
              <View style={s.rowAvatar}>
                <Text style={s.rowAvatarText}>{initials(row.student.name)}</Text>
              </View>
              <View style={s.studentCopy}>
                <Text style={s.rowName} numberOfLines={1}>{row.student.name}</Text>
                <Text style={s.rowEmail} numberOfLines={1}>{row.student.email}</Text>
              </View>
            </View>

            <View style={s.colGoal}>
              <Text style={s.rowText} numberOfLines={1}>{row.student.goal}</Text>
            </View>

            <View style={s.colStatus}>
              <StatusBadge status={row.student.status} />
            </View>

            <View style={s.colAdherence}>
              <AdherenceMeter pct={row.adherence} />
            </View>

            <View style={s.colLast}>
              <Text style={[s.rowText, !row.lastSessionTs && s.rowTextMuted]} numberOfLines={1}>
                {lastWorkoutLabel(row.lastSessionTs)}
              </Text>
            </View>

            <View style={[s.colActions, s.rowActions]}>
              <RowAction
                icon="eye-outline"
                label={`Ver visão geral de ${row.student.name}`}
                onPress={() => onOpen(row.student.id)}
              />
              <RowAction
                icon="add"
                label={`Criar treino para ${row.student.name}`}
                onPress={() => onCreateWorkout(row.student.id)}
              />
              <RowAction
                icon="chatbubble-outline"
                label={`Conversar com ${row.student.name}`}
                onPress={() => onMessage(row.student.id)}
              />
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

function RowAction({ icon, label, onPress }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={(event: any) => { event?.stopPropagation?.(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed, hovered }: any) => [s.rowAction, (hovered || pressed) && s.rowActionHover]}
    >
      <Ionicons name={icon} size={17} color={WEB.muted} />
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Paginacao                                                                   */
/* -------------------------------------------------------------------------- */

function pageWindow(page: number, count: number): (number | '…')[] {
  if (count <= 7) return Array.from({ length: count }, (_, index) => index + 1);
  const wanted = [...new Set([1, page - 1, page, page + 1, count])]
    .filter((n) => n >= 1 && n <= count)
    .sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  wanted.forEach((n, index) => {
    if (index > 0 && n - wanted[index - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
}

export function StudentsPagination({ page, pageSize, total, onPage }: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
}) {
  if (!total) return null;
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), pageCount);
  const shown = Math.min(pageSize, total - (safePage - 1) * pageSize);

  return (
    <View style={s.pagination}>
      <Text style={s.paginationLabel}>Mostrando {shown} de {total} alunos</Text>

      <View style={s.paginationActions}>
        <Pressable
          onPress={() => onPage(safePage - 1)}
          disabled={safePage <= 1}
          accessibilityRole="button"
          accessibilityLabel="Página anterior"
          style={({ pressed, hovered }: any) => [
            s.pageStep,
            (hovered || pressed) && safePage > 1 && s.pageHover,
            safePage <= 1 && s.pageDisabled,
          ]}
        >
          <Text style={[s.pageStepLabel, safePage <= 1 && s.pageLabelDisabled]}>← Anterior</Text>
        </Pressable>

        {pageWindow(safePage, pageCount).map((item, index) => item === '…' ? (
          <Text key={`gap-${index}`} style={s.pageGap}>…</Text>
        ) : (
          <Pressable
            key={item}
            onPress={() => onPage(item)}
            accessibilityRole="button"
            accessibilityState={{ selected: item === safePage }}
            accessibilityLabel={`Página ${item}`}
            style={({ pressed, hovered }: any) => [
              s.pageNumber,
              item === safePage && s.pageNumberActive,
              (hovered || pressed) && item !== safePage && s.pageHover,
            ]}
          >
            <Text style={[s.pageNumberLabel, item === safePage && s.pageNumberLabelActive]}>{item}</Text>
          </Pressable>
        ))}

        <Pressable
          onPress={() => onPage(safePage + 1)}
          disabled={safePage >= pageCount}
          accessibilityRole="button"
          accessibilityLabel="Próxima página"
          style={({ pressed, hovered }: any) => [
            s.pageStep,
            (hovered || pressed) && safePage < pageCount && s.pageHover,
            safePage >= pageCount && s.pageDisabled,
          ]}
        >
          <Text style={[s.pageStepLabel, safePage >= pageCount && s.pageLabelDisabled]}>Próximo →</Text>
        </Pressable>
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* CTA inferior                                                                */
/* -------------------------------------------------------------------------- */

export function InviteCta({ atLimit, onInvite, compact }: {
  atLimit: boolean;
  onInvite: () => void;
  compact?: boolean;
}) {
  return (
    <View style={[s.cta, compact && s.ctaCompact]}>
      <View style={s.ctaCopy}>
        <Text style={s.ctaTitle}>O próximo resultado começa com um convite.</Text>
        <Text style={s.ctaSub}>
          Compartilhe o link de acesso. O aluno recebe os treinos e você acompanha cada etapa.
        </Text>
      </View>

      <Pressable
        onPress={onInvite}
        accessibilityRole="button"
        accessibilityLabel={atLimit ? 'Limite de alunos atingido' : 'Convidar aluno'}
        style={({ pressed, hovered }: any) => [s.ctaButton, (hovered || pressed) && s.ctaButtonHover]}
      >
        <Ionicons name={atLimit ? 'lock-closed' : 'person-add-outline'} size={17} color={WEB.text} />
        <Text style={s.ctaButtonLabel}>{atLimit ? 'Limite atingido' : 'Convidar aluno'}</Text>
      </Pressable>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Estilos                                                                     */
/* -------------------------------------------------------------------------- */

const s = StyleSheet.create({
  /* Status ------------------------------------------------------------------ */
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { fontFamily: F.bodyS, fontSize: 11.5 },

  /* Adesao ------------------------------------------------------------------ */
  meterRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meterRowCompact: { width: '100%' },
  meterTrack: {
    width: 76,
    height: 6,
    borderRadius: 3,
    backgroundColor: WEB.bar,
    overflow: 'hidden',
  },
  meterTrackCompact: { flex: 1, minWidth: 0, width: 'auto' },
  meterFill: { height: 6, borderRadius: 3 },
  meterLabel: { fontFamily: F.bodyS, fontSize: 12, minWidth: 34 },

  /* Select ------------------------------------------------------------------ */
  selectWrap: { position: 'relative', width: 200, zIndex: 10 },
  selectWrapOpen: { zIndex: 60 },
  selectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  selectHover: { borderColor: '#333741' },
  selectOpen: { borderColor: 'rgba(225, 29, 72, 0.55)' },
  selectLabel: { flex: 1, minWidth: 0, color: WEB.text, fontFamily: F.body, fontSize: 13.5 },
  selectMenu: {
    position: 'absolute',
    top: 46,
    left: 0,
    right: 0,
    padding: 5,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: '#16181D',
    shadowColor: '#000',
    shadowOpacity: 0.45,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  selectOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 7,
  },
  selectOptionHover: { backgroundColor: WEB.hover },
  selectOptionActive: { backgroundColor: 'rgba(225, 29, 72, 0.1)' },
  selectOptionLabel: { color: WEB.muted, fontFamily: F.body, fontSize: 13 },
  selectOptionLabelActive: { color: WEB.text, fontFamily: F.bodyS },

  /* Tabs -------------------------------------------------------------------- */
  tabsScroller: { minWidth: 0, marginTop: 22, borderBottomWidth: 1, borderBottomColor: WEB.border },
  tabs: { gap: 0 },
  tab: {
    paddingVertical: 12,
    paddingHorizontal: 2,
    marginRight: 26,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabCompact: { marginRight: 12 },
  tabActive: { borderBottomColor: WEB.red },
  tabHover: { borderBottomColor: '#333741' },
  tabLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 13 },
  tabLabelActive: { color: WEB.text, fontFamily: F.bodyS },

  /* Tabela ------------------------------------------------------------------ */
  tableHead: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: WEB.border,
  },
  headLabel: {
    color: WEB.dim,
    fontFamily: F.bodyB,
    fontSize: 10.5,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
  },
  headLabelRight: { textAlign: 'right' },
  headButton: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  checkCol: { width: 32, alignItems: 'flex-start' },
  colStudent: { flexGrow: 2.6, flexBasis: 0, minWidth: 0 },
  colGoal: { flexGrow: 1.1, flexBasis: 0, minWidth: 0, paddingRight: 12 },
  colStatus: { width: 112, paddingRight: 12 },
  colAdherence: { flexGrow: 1.4, flexBasis: 0, minWidth: 0 },
  colLast: { width: 132 },
  colActions: { width: 112 },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 14,
    minHeight: 66,
  },
  rowDivider: { borderTopWidth: 1, borderTopColor: WEB.divider },
  rowHover: { backgroundColor: WEB.hover },
  rowSelected: { backgroundColor: 'rgba(225, 29, 72, 0.06)' },
  studentCell: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingRight: 12 },
  rowAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: WEB.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowAvatarText: { color: WEB.text, fontFamily: F.bodyB, fontSize: 12.5, fontWeight: '700' },
  studentCopy: { flex: 1, minWidth: 0 },
  rowName: { color: WEB.text, fontFamily: F.bodyS, fontSize: 14 },
  rowEmail: { color: WEB.dim, fontFamily: F.body, fontSize: 12, marginTop: 3 },
  rowText: { color: WEB.muted, fontFamily: F.body, fontSize: 13 },
  rowTextMuted: { color: WEB.dim },
  rowActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 4 },
  rowAction: {
    width: 30,
    height: 30,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowActionHover: { backgroundColor: 'rgba(255, 255, 255, 0.06)' },

  /* Paginacao --------------------------------------------------------------- */
  pagination: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    flexWrap: 'wrap',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderTopWidth: 1,
    borderTopColor: WEB.border,
  },
  paginationLabel: { color: WEB.dim, fontFamily: F.body, fontSize: 12.5 },
  paginationActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pageStep: { paddingHorizontal: 8, paddingVertical: 6, borderRadius: 7 },
  pageStepLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12 },
  pageLabelDisabled: { color: '#3F434B' },
  pageNumber: {
    minWidth: 30,
    height: 30,
    paddingHorizontal: 6,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageNumberActive: { backgroundColor: WEB.red },
  pageNumberLabel: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 12 },
  pageNumberLabelActive: { color: WEB.text, fontFamily: F.bodyS },
  pageHover: { backgroundColor: WEB.hover },
  pageDisabled: { opacity: 0.45 },
  pageGap: { color: WEB.dim, fontFamily: F.body, fontSize: 12, paddingHorizontal: 4 },

  /* CTA --------------------------------------------------------------------- */
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 24,
    marginTop: 20,
    padding: 24,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: WEB.border,
    backgroundColor: WEB.card,
  },
  ctaCompact: { flexDirection: 'column', alignItems: 'stretch', gap: 18, padding: 18 },
  ctaCopy: { flex: 1, minWidth: 0 },
  ctaTitle: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  ctaSub: {
    color: WEB.muted,
    fontFamily: F.body,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    maxWidth: 620,
  },
  ctaButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    alignSelf: 'flex-start',
    height: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: WEB.red,
    flexShrink: 0,
  },
  ctaButtonHover: { backgroundColor: '#BE123C' },
  ctaButtonLabel: { color: WEB.text, fontFamily: F.bodyS, fontSize: 13.5 },
});
