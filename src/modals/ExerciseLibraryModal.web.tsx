import React from 'react';
import {
  FlatList, Image, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { F } from '../theme';
import { WEB } from '../components/dashboard';
import { useBuilder } from '../state/builderStore';
import { toast } from '../state/uiStore';
import { GROUPS, newItem } from '../domain/library';
import { Exercise } from '../domain/types';
import { getImageUrl, getVideoUrl } from '../data/videoMap';

/* -------------------------------------------------------------------------- */
/* Filtros                                                                     */
/* -------------------------------------------------------------------------- */

const EQUIPMENTS = ['Todos', 'Halteres', 'Barra', 'Máquina', 'Cabo', 'Peso corporal'];

function equipMatches(filter: string, equip: string): boolean {
  if (filter === 'Todos') return true;
  if (filter === 'Barra') return equip === 'Barra' || equip === 'Barra W';
  if (filter === 'Peso corporal') {
    return equip === 'Peso corporal' || equip === 'Solo' || equip === 'Banco';
  }
  return equip === filter;
}

/* -------------------------------------------------------------------------- */
/* Select com label                                                            */
/* -------------------------------------------------------------------------- */

function FilterSelect({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [hovered, setHovered] = React.useState(false);

  return (
    <View style={[s.filterItem, open && s.filterItemOpen]}>
      <Text style={s.filterLabel}>{label}</Text>
      <Pressable
        onPress={() => setOpen((current) => !current)}
        onHoverIn={() => setHovered(true)}
        onHoverOut={() => setHovered(false)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`Filtrar por ${label.toLowerCase()}`}
        style={[s.filterBox, (hovered || open) && s.filterBoxHover]}
      >
        <Text style={s.filterValue} numberOfLines={1}>{value}</Text>
        <Ionicons
          name={open ? 'chevron-up' : 'chevron-down'}
          size={15}
          color={open ? WEB.text : WEB.muted}
        />
      </Pressable>

      {open && (
        <View style={s.filterMenu}>
          <ScrollView
            style={s.filterScroll}
            nestedScrollEnabled
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {options.map((option) => {
              const active = option === value;
              return (
                <Pressable
                  key={option}
                  onPress={() => { onChange(option); setOpen(false); }}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed, hovered: optionHovered }: any) => [
                    s.filterOption,
                    (pressed || optionHovered) && s.filterOptionHover,
                    active && s.filterOptionActive,
                  ]}
                >
                  <Text style={[s.filterOptionLabel, active && s.filterOptionLabelActive]} numberOfLines={1}>
                    {option}
                  </Text>
                  {active && <Ionicons name="checkmark" size={14} color={WEB.redSoft} />}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* Card da biblioteca                                                          */
/* -------------------------------------------------------------------------- */

function LibraryRow({ exercise, selected, added, onToggle }: {
  exercise: Exercise;
  selected: boolean;
  added: boolean;
  onToggle: () => void;
}) {
  const [hovered, setHovered] = React.useState(false);
  const [imageFailed, setImageFailed] = React.useState(false);
  const image = getImageUrl(exercise.id);
  const hasVideo = !!getVideoUrl(exercise.id);

  return (
    <Pressable
      onPress={onToggle}
      disabled={added}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected || added, disabled: added }}
      accessibilityLabel={added ? `${exercise.name} já está no treino` : `Selecionar ${exercise.name}`}
      style={({ pressed }: any) => [
        s.row,
        hovered && !selected && !added && s.rowHover,
        selected && s.rowSelected,
        added && s.rowAdded,
        pressed && !added && s.rowPressed,
      ]}
    >
      <View style={s.thumbShell}>
        <View style={s.thumb}>
          {image && !imageFailed ? (
            <Image
              source={{ uri: image }}
              style={s.thumbImage}
              resizeMode="cover"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <Ionicons name="image-outline" size={18} color={WEB.dim} />
          )}
        </View>
        {hasVideo && (
          <View style={s.playBadge}>
            <Ionicons name="play-circle" size={18} color="#E11D48" />
          </View>
        )}
      </View>

      <View style={s.rowCopy}>
        <Text style={[s.rowName, added && s.rowNameDim]} numberOfLines={1}>{exercise.name}</Text>
        <Text style={s.rowMeta} numberOfLines={1}>
          {[exercise.group, exercise.equip].filter(Boolean).join(' • ')}
        </Text>
      </View>

      <View style={[s.check, (selected || added) && s.checkOn, added && s.checkAdded]}>
        {(selected || added) && (
          <Ionicons name="checkmark" size={15} color={added ? '#6B7280' : '#FFFFFF'} />
        )}
      </View>
    </Pressable>
  );
}

/* -------------------------------------------------------------------------- */
/* Modal                                                                       */
/* -------------------------------------------------------------------------- */

export default function ExerciseLibraryModal({ visible, onClose, catalog }: {
  visible: boolean;
  onClose: () => void;
  catalog: Exercise[];
}) {
  const { width, height } = useWindowDimensions();
  const compact = width < 640;

  const draft = useBuilder((state) => state.draft);
  const addExercise = useBuilder((state) => state.addExercise);

  const [query, setQuery] = React.useState('');
  const [group, setGroup] = React.useState('Todos');
  const [equipment, setEquipment] = React.useState('Todos');
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [searchFocused, setSearchFocused] = React.useState(false);
  const [closeHovered, setCloseHovered] = React.useState(false);
  const [cancelHovered, setCancelHovered] = React.useState(false);
  const [addHovered, setAddHovered] = React.useState(false);

  React.useEffect(() => {
    if (!visible) return;
    setSelected(new Set());
    setQuery('');
    setSearchFocused(false);
  }, [visible]);

  const addedIds = React.useMemo(
    () => new Set((draft?.items ?? []).map((item) => item.exId)),
    [draft?.items],
  );

  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR');
  const list = catalog.filter((exercise) => (
    (group === 'Todos' || exercise.group === group)
    && equipMatches(equipment, exercise.equip)
    && (!normalizedQuery || exercise.name.toLocaleLowerCase('pt-BR').includes(normalizedQuery))
  ));

  const toggle = (id: string) => {
    if (addedIds.has(id)) {
      toast('Este exercício já está no treino.', 'warn');
      return;
    }
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const addSelected = () => {
    const candidates = [...selected].filter((id) => !addedIds.has(id));
    if (!candidates.length) {
      toast('Selecione ao menos um exercício.', 'warn');
      return;
    }

    let added = 0;
    candidates.forEach((id) => { if (addExercise(newItem(id))) added++; });
    const skipped = candidates.length - added;

    if (!added) {
      toast('Não foi possível adicionar: o rascunho do treino não está disponível.', 'warn');
      setSelected(new Set());
      return;
    }

    toast(
      `${added} exercício(s) adicionado(s).${skipped ? ` ${skipped} já estava(m) no treino.` : ''}`,
      skipped ? 'warn' : 'ok',
    );
    setSelected(new Set());
    onClose();
  };

  const count = selected.size;
  const cardWidth = Math.min(720, width - 32);
  const cardMaxHeight = Math.round(height * 0.85);
  const listMaxHeight = Math.round(height * 0.55);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.overlay}>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Fechar biblioteca"
          style={[StyleSheet.absoluteFill, s.backdrop]}
        />

        <View style={[s.card, { width: cardWidth, maxHeight: cardMaxHeight }]}>
          {/* Header ------------------------------------------------------- */}
          <View style={s.header}>
            <View style={s.headerCopy}>
              <Text style={s.title}>Adicionar exercícios</Text>
              <Text style={s.subtitle}>Selecione um ou mais da biblioteca.</Text>
            </View>
            <Pressable
              onPress={onClose}
              onHoverIn={() => setCloseHovered(true)}
              onHoverOut={() => setCloseHovered(false)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              style={[s.closeButton, closeHovered && s.closeButtonHover]}
            >
              <Ionicons name="close-outline" size={22} color={closeHovered ? WEB.text : WEB.muted} />
            </Pressable>
          </View>

          {/* Busca e filtros ---------------------------------------------- */}
          <View style={s.controls}>
            <View style={[s.searchBox, searchFocused && s.searchBoxFocused]}>
              <Ionicons name="search-outline" size={18} color="#6B7280" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setSearchFocused(false)}
                placeholder="Buscar exercício..."
                placeholderTextColor={WEB.dim}
                accessibilityLabel="Buscar exercício"
                style={s.searchInput}
              />
              {!!query && (
                <Pressable
                  onPress={() => setQuery('')}
                  accessibilityRole="button"
                  accessibilityLabel="Limpar busca"
                  hitSlop={8}
                >
                  <Ionicons name="close-circle" size={15} color={WEB.dim} />
                </Pressable>
              )}
            </View>

            <View style={s.filters}>
              <FilterSelect label="Grupo muscular" value={group} options={GROUPS} onChange={setGroup} />
              <FilterSelect label="Equipamento" value={equipment} options={EQUIPMENTS} onChange={setEquipment} />
            </View>
          </View>

          {/* Lista -------------------------------------------------------- */}
          <FlatList
            key={compact ? 'exercise-cards-single' : 'exercise-cards-double'}
            style={[s.list, { maxHeight: listMaxHeight }]}
            contentContainerStyle={s.listContent}
            data={list}
            numColumns={compact ? 1 : 2}
            columnWrapperStyle={compact ? undefined : s.gridRow}
            extraData={[draft?.items, selected]}
            keyExtractor={(exercise) => exercise.id}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator
            ListEmptyComponent={(
              <View style={s.empty}>
                <Ionicons name="search-outline" size={48} color="#4B5563" />
                <Text style={s.emptyTitle}>Nenhum exercício encontrado</Text>
                <Text style={s.emptyBody}>Tente outro termo ou ajuste os filtros.</Text>
              </View>
            )}
            renderItem={({ item: exercise }) => (
              <LibraryRow
                exercise={exercise}
                selected={selected.has(exercise.id)}
                added={addedIds.has(exercise.id)}
                onToggle={() => toggle(exercise.id)}
              />
            )}
          />

          {/* Rodapé ------------------------------------------------------- */}
          <View style={s.footer}>
            <Pressable
              onPress={onClose}
              onHoverIn={() => setCancelHovered(true)}
              onHoverOut={() => setCancelHovered(false)}
              accessibilityRole="button"
              style={s.cancelButton}
            >
              <Text style={[s.cancelLabel, cancelHovered && s.cancelLabelHover]}>Cancelar</Text>
            </Pressable>

            <Pressable
              onPress={addSelected}
              onHoverIn={() => setAddHovered(true)}
              onHoverOut={() => setAddHovered(false)}
              disabled={!count}
              accessibilityRole="button"
              accessibilityState={{ disabled: !count }}
              accessibilityLabel={`Adicionar ${count} ${count === 1 ? 'selecionado' : 'selecionados'}`}
              style={[
                s.addButton,
                !count && s.addButtonDisabled,
                count > 0 && addHovered && s.addButtonHover,
                Platform.select({ web: { cursor: count ? 'pointer' : 'not-allowed' } as any, default: {} }),
              ]}
            >
              <Text style={[s.addButtonLabel, !count && s.addButtonLabelDisabled]}>
                {`Adicionar ${count} ${count === 1 ? 'selecionado' : 'selecionados'}`}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

/* -------------------------------------------------------------------------- */
/* Estilos                                                                     */
/* -------------------------------------------------------------------------- */

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  backdrop: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    ...Platform.select({ web: { backdropFilter: 'blur(6px)' } as any, default: {} }),
  },
  card: {
    backgroundColor: '#13151A',
    borderWidth: 1,
    borderColor: '#1E2128',
    borderRadius: 20,
    paddingBottom: 0,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.5,
    shadowRadius: 36,
    elevation: 18,
    ...Platform.select({ web: { boxShadow: '0 24px 48px rgba(0,0,0,0.4)' } as any, default: {} }),
  },

  /* Header ------------------------------------------------------------------ */
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 16,
  },
  headerCopy: { flex: 1, minWidth: 0 },
  title: {
    color: WEB.text,
    fontFamily: F.disp,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  subtitle: { color: WEB.muted, fontFamily: F.body, fontSize: 13, marginTop: 4 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -4,
    marginRight: -4,
  },
  closeButtonHover: { backgroundColor: '#1E2128' },

  /* Controles --------------------------------------------------------------- */
  controls: {
    position: 'relative',
    zIndex: 50,
    paddingHorizontal: 20,
  },
  searchBox: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: WEB.bg,
    borderWidth: 1,
    borderColor: '#1E2128',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  searchBoxFocused: { borderColor: 'rgba(225,29,72,0.55)' },
  searchInput: {
    flex: 1,
    minWidth: 0,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 13.5,
    paddingVertical: 0,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  filters: {
    position: 'relative',
    zIndex: 50,
    flexDirection: 'row',
    gap: 12,
    marginTop: 14,
    marginBottom: 12,
  },
  filterItem: { position: 'relative', flex: 1, minWidth: 0, zIndex: 1 },
  filterItemOpen: { zIndex: 60 },
  filterLabel: {
    color: WEB.dim,
    fontFamily: F.bodyB,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  filterBox: {
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: WEB.bg,
    borderWidth: 1,
    borderColor: '#1E2128',
    borderRadius: 10,
    paddingHorizontal: 12,
  },
  filterBoxHover: { borderColor: '#2A2B30' },
  filterValue: { flex: 1, minWidth: 0, color: WEB.text, fontFamily: F.body, fontSize: 13.5 },
  filterMenu: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    marginTop: 6,
    zIndex: 70,
    backgroundColor: '#16181E',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 10,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.45,
    shadowRadius: 20,
    elevation: 12,
  },
  filterScroll: { maxHeight: 180 },
  filterOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  filterOptionHover: { backgroundColor: '#1A1D24' },
  filterOptionActive: { backgroundColor: 'rgba(225,29,72,0.08)' },
  filterOptionLabel: { flex: 1, minWidth: 0, color: '#D1D5DB', fontFamily: F.body, fontSize: 13 },
  filterOptionLabelActive: { color: WEB.redSoft, fontFamily: F.bodyB },

  /* Lista ------------------------------------------------------------------- */
  list: {
    flex: 1,
    minHeight: 120,
    ...Platform.select({
      web: {
        position: 'relative',
        zIndex: 0,
        scrollbarWidth: 'thin',
        scrollbarColor: '#2A2B30 transparent',
      } as any,
      default: {},
    }),
  },
  listContent: { flexGrow: 1, paddingHorizontal: 12, paddingVertical: 8, gap: 12 },
  gridRow: { gap: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E2128',
    backgroundColor: '#13151A',
    borderRadius: 12,
  },
  rowHover: { backgroundColor: '#1A1D24' },
  rowSelected: {
    backgroundColor: 'rgba(225,29,72,0.08)',
    borderWidth: 2,
    borderColor: '#E11D48',
  },
  rowAdded: { opacity: 0.55 },
  rowPressed: { opacity: 0.85 },
  thumbShell: { position: 'relative', width: 52, height: 52, flexShrink: 0 },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 10,
    backgroundColor: WEB.bg,
    borderWidth: 1,
    borderColor: '#1E2128',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  thumbImage: { width: '100%', height: '100%' },
  playBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
  },
  rowCopy: { flex: 1, minWidth: 0 },
  rowName: { color: WEB.text, fontFamily: F.bodyB, fontSize: 14, fontWeight: '600' },
  rowNameDim: { color: WEB.dim },
  rowMeta: { color: WEB.muted, fontFamily: F.body, fontSize: 12, marginTop: 2 },
  check: {
    width: 20,
    height: 20,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkOn: { backgroundColor: '#22C55E', borderColor: '#22C55E' },
  checkAdded: { backgroundColor: '#1E2128', borderColor: '#2A2B30' },

  /* Vazio ------------------------------------------------------------------- */
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 48, paddingHorizontal: 24 },
  emptyTitle: {
    color: WEB.text,
    fontFamily: F.bodyB,
    fontSize: 14,
    fontWeight: '600',
    marginTop: 12,
    textAlign: 'center',
  },
  emptyBody: { color: WEB.muted, fontFamily: F.body, fontSize: 12.5, marginTop: 4, textAlign: 'center' },

  /* Rodapé ------------------------------------------------------------------ */
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#1E2128',
  },
  cancelButton: { paddingHorizontal: 8, paddingVertical: 10, borderRadius: 8 },
  cancelLabel: { color: WEB.muted, fontFamily: F.bodyS, fontSize: 13.5 },
  cancelLabelHover: { color: WEB.text },
  addButton: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 10,
    backgroundColor: WEB.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonHover: { backgroundColor: '#BE1236' },
  addButtonDisabled: { backgroundColor: '#1E2128' },
  addButtonLabel: { color: WEB.text, fontFamily: F.bodyB, fontSize: 13.5, fontWeight: '600' },
  addButtonLabelDisabled: { color: WEB.dim },
});
