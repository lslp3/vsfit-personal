import React from 'react';
import { Dimensions, Keyboard, View, Text, TextInput, Modal, Pressable, ScrollView, StyleSheet, Share, Platform, Image, FlatList, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { C, F, R, S, T, TOUCH_TARGET, alpha } from '../theme';
import { useUI, closeModal, openModal, toast } from '../state/uiStore';
import { useApp, sessionsOf, streakOf, workoutsOf } from '../state/appStore';
import { useExec } from '../state/execStore';
import { GOALS, GROUPS, TECHS, TECH_KEYS, allExercises, estMinutes, exById, flowText, fmtDate, fmtKg, fmtVol, mmss, newItem, setExerciseCatalog, timeAgo, todayKey } from '../domain/library';
import { Student, Technique, WORKOUT_DAYS } from '../domain/types';
import { Avatar, Btn, Card, Chip, Empty, Field, IconBtn, Input, Kicker, Row, Select, Spacer, TechBadge, TechSig } from '../components/ui';
import { DemoPlayer } from '../components/DemoPlayer';
import { TempoStrip } from '../components/TempoStrip';
import CreateProgramModal from './CreateProgramModal';
import ManageSubscription from '../components/ManageSubscription';
import Subscription from '../screens/auth/Subscription';
import { PhaseKey } from '../domain/rigs';
import { buildStudentPublicationNotifications } from '../domain/studentNotifications';
import { useBuilder } from '../state/builderStore';
import { haptic } from '../services/native';
import { getVideoUrl, getImageUrl } from '../data/videoMap';
import { loadExerciseCatalog } from '../data/exerciseCatalog';
import { goBack, navigate } from '../navigationRef';

export default function ModalHost() {
  const modal = useUI((s) => s.modal);
  const insets = useSafeAreaInsets();
  const { height: windowHeight, width: windowWidth } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = React.useState(0);

  React.useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardHeight(0));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  if (!modal) return null;
  const isExercisePicker = modal.type === 'picker' || modal.type === 'partnerPicker';
  const isPlanManager = modal.type === 'plans';
  const isWebPlanManager = isPlanManager && Platform.OS === 'web';
  const isWebProgramForm = modal.type === 'programForm' && Platform.OS === 'web';
  const isSubscription = modal.type === 'subscription';
  const isFullScreen = isPlanManager || isSubscription;

  // Usa a altura fisica da tela para nao somar duas vezes o teclado no Android.
  const screenHeight = Math.min(windowHeight, Dimensions.get('screen').height);
  const sheetMaxHeight = Math.max(240, screenHeight - insets.top - insets.bottom - keyboardHeight - 48);
  const bottomPad = isExercisePicker ? 16 : Math.max(insets.bottom, 16) + 16;
  const contentMaxHeight = Math.max(160, sheetMaxHeight - 20 - bottomPad);
  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent={false} onRequestClose={closeModal}>
      <View style={[
        ms.scrim,
        isExercisePicker && ms.centeredScrim,
        isWebProgramForm && ms.centeredScrim,
        isWebPlanManager && ms.webPlanScrim,
      ]}>
        {/* Backdrop separado: o sheet nao intercepta o gesto do ScrollView. */}
        <Pressable
          onPress={closeModal}
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            ms.sheet,
            {
              maxHeight: isFullScreen ? undefined : sheetMaxHeight,
              paddingBottom: bottomPad,
            },
            isExercisePicker && { height: Math.min(sheetMaxHeight, 760), borderRadius: R.xl, backgroundColor: '#0A0B0E' },
            isWebProgramForm && {
              width: Math.min(windowWidth - 32, 760),
              maxWidth: 760,
              borderRadius: 18,
              backgroundColor: '#13151A',
              borderColor: '#1E2128',
              padding: windowWidth < 640 ? 16 : 24,
              paddingBottom: windowWidth < 640 ? 16 : 24,
            },
            // Tela cheia de verdade: nao depende de measure nem de teclado.
            isFullScreen && {
              position: 'absolute',
              top: 0, left: 0, right: 0, bottom: 0,
              maxWidth: undefined,
              borderTopLeftRadius: 0,
              borderTopRightRadius: 0,
              backgroundColor: C.bg,
              paddingTop: isSubscription ? 0 : insets.top + 12,
              paddingBottom: isSubscription ? 0 : bottomPad,
            },
            isWebPlanManager && {
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              maxWidth: '100%',
              borderRadius: 0,
              borderWidth: 0,
              padding: windowWidth < 640 ? 16 : 32,
              paddingTop: insets.top + (windowWidth < 640 ? 16 : 24),
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <Animated.View
            entering={isFullScreen ? undefined : FadeInDown.duration(260)}
            style={isExercisePicker || isFullScreen ? { flex: 1, minHeight: 0 } : { flexShrink: 1, minHeight: 0 }}
          >
            {isSubscription ? (
              <Subscription onDone={closeModal} />
            ) : modal.type === 'picker' ? (
              <Picker />
            ) : modal.type === 'partnerPicker' ? (
              <PartnerPicker itemIndex={modal.itemIndex} />
            ) : (
              <ScrollView
                key={`${modal.type}-${JSON.stringify(modal)}`}
                style={isPlanManager ? { flex: 1 } : { maxHeight: contentMaxHeight }}
                contentContainerStyle={isPlanManager ? { flexGrow: 1 } : undefined}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {modal.type === 'studentForm' && <StudentForm id={modal.id} />}
                {modal.type === 'programForm' && <CreateProgramModal id={modal.id} />}
                {modal.type === 'invite' && <Invite id={modal.id} />}
                {modal.type === 'studentDetail' && <StudentDetail id={modal.id} />}
                {modal.type === 'demo' && <Demo exId={modal.exId} itemIndex={modal.itemIndex} workoutId={modal.workoutId} />}
                {modal.type === 'workoutPreview' && <WorkoutPreview workoutId={modal.workoutId} />}
                {modal.type === 'guide' && <Guide />}
                {modal.type === 'plans' && (
                  <>
                    <Head title="Gerenciar assinatura" sub="Seu plano atual e opções de upgrade" />
                    <ManageSubscription />
                  </>
                )}
                {modal.type === 'techPaywall' && <TechPaywall />}
                {modal.type === 'studentLimit' && <StudentLimitPaywall />}
                {modal.type === 'notesPaywall' && <FeaturePaywall
                  title="Notas técnicas exclusivas do Pro"
                  body="Registre observações personalizadas para cada aluno e transforme cada treino em um plano realmente individual."
                />}
                {modal.type === 'loadHistoryPaywall' && <FeaturePaywall
                  title="Histórico completo Pro"
                  body="Desbloqueie o histórico completo de treinos e acompanhe a evolução dos seus alunos."
                />}
                {modal.type === 'session' && <SessionDetail id={modal.id} />}
                {modal.type === 'message' && <Message />}
                {modal.type === 'notifications' && <NotificationCenter />}
                {modal.type === 'confirm' && <Confirm {...modal} />}
                {modal.type === 'unsaved' && <Unsaved />}
              </ScrollView>
            )}
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

function Head({ title, sub }: { title: string; sub?: string }) {
  return (
    <Row gap={10} style={{ marginBottom: 16, alignItems: 'center' }}>
      <IconBtn name="chevron-back" size={28} color={C.tx} variant="ghost" onPress={closeModal} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={T.h2}>{title}</Text>
        {!!sub && <Text style={[T.small, { marginTop: 3 }]}>{sub}</Text>}
      </View>
      <IconBtn name="close" size={28} color={C.dim} variant="ghost" onPress={closeModal} />
    </Row>
  );
}

function StudentForm({ id }: { id?: string }) {
  const upsert = useApp((s) => s.upsertStudent);
  const existing = useApp((s) => s.students.find((x) => x.id === id));
  const canUseNotes = useApp((s) => s.coach.subscriptionTier === 'pro' || s.coach.subscriptionTier === 'premium');
  const [name, setName] = React.useState(existing?.name ?? '');
  const [email, setEmail] = React.useState(existing?.email ?? '');
  const [goal, setGoal] = React.useState(existing?.goal ?? GOALS[0]);
  const [notes, setNotes] = React.useState(existing?.notes ?? '');
  const [guardianConfirmed, setGuardianConfirmed] = React.useState(Boolean(existing?.guardianConsentAt));

  const submit = async () => {
    if (!name.trim()) { toast('Informe o nome do aluno.', 'err'); return; }
    if (!existing?.guardianConsentAt && !guardianConfirmed) {
      toast('Confirme a maioridade do aluno ou a autorização do responsável legal.', 'err');
      return;
    }
    let s: Student;
    try {
      s = await upsert({
        id, name: name.trim(), email, goal, notes,
        guardianConsentAt: existing?.guardianConsentAt ?? (guardianConfirmed ? new Date().toISOString() : null),
      });
    } catch (e: any) {
      const message = e?.message ?? 'Não foi possível salvar o aluno.';
      if (/upgrade|limite|permit/i.test(message)) {
        closeModal();
        openModal({ type: 'studentLimit' });
      } else {
        toast(message, 'err');
      }
      return;
    }
    closeModal();
    if (!id) setTimeout(() => useUI.getState().open({ type: 'invite', id: s.id }), 260);
    else toast('Dados atualizados.', 'ok');
  };

  return (
    <View>
      <Head title={id ? 'Editar aluno' : 'Convidar aluno'} sub={id ? undefined : 'Uma conexão. Muitas conquistas.'} />
      <View style={{ gap: 12 }}>
        <Field label="Nome completo *"><Input value={name} onChangeText={setName} placeholder="Ex.: Paula Ribeiro" /></Field>
        <Field label="E-mail"><Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="aluno@email.com" /></Field>
        <Field label="Objetivo"><Select value={goal} onChange={setGoal} options={GOALS.map((g) => ({ value: g, label: g }))} /></Field>
        <Field label="Notas do coach">
          {canUseNotes ? (
            <Input value={notes} onChangeText={setNotes} multiline placeholder="Lesões, preferências, restrições…" style={{ minHeight: 76, textAlignVertical: 'top' }} />
          ) : (
            <Pressable
              onPress={() => openModal({ type: 'notesPaywall' })}
              accessibilityRole="button"
              accessibilityLabel="Notas técnicas exclusivas do Pro"
              style={({ pressed }) => [sf.notesLocked, pressed && sf.notesLockedPressed]}
            >
              <View style={sf.notesLockedContent} pointerEvents="none">
                <Input value={notes} onChangeText={setNotes} multiline editable={false} placeholder="Lesões, preferências, restrições…" style={{ minHeight: 76, textAlignVertical: 'top' }} />
              </View>
              <View style={sf.notesLockedOverlay}>
                <Ionicons name="lock-closed" size={17} color="#E8112D" />
                <Text style={sf.notesLockedLabel}>Notas técnicas exclusivas do Pro</Text>
              </View>
            </Pressable>
          )}
        </Field>
        {!existing?.guardianConsentAt && (
          <Pressable
            onPress={() => setGuardianConfirmed(!guardianConfirmed)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: guardianConfirmed }}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 9 }}
          >
            <Ionicons name={guardianConfirmed ? 'checkbox' : 'square-outline'} size={19} color={guardianConfirmed ? C.orange : C.dim} />
            <Text style={[T.small, { flex: 1 }]}>
              Confirmo que o aluno é maior de idade ou que obtive autorização do responsável legal, inclusive para tratar dados de saúde que sejam necessários ao acompanhamento.
            </Text>
          </Pressable>
        )}
      </View>
      <Row gap={10} style={{ marginTop: 20, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Btn label="Cancelar" variant="quiet" onPress={closeModal} />
        <Btn label={id ? 'Salvar alterações' : 'Gerar convite'} icon={id ? 'checkmark' : 'link'} variant="orange" onPress={submit} />
      </Row>
      {!id && <Text style={[T.tiny, { marginTop: 10, color: C.dim }]}>O aluno recebe um código para se vincular a você.</Text>}
    </View>
  );
}

function Invite({ id }: { id: string }) {
  const s = useApp((st) => st.students.find((x) => x.id === id));
  if (!s) return null;
  const link = 'https://vsfit.app/convite/' + s.code;
  const share = async () => {
    try { await Share.share({ message: 'Seu convite VSFIT Personal: ' + s.code + '\n' + link }); } catch {}
  };
  return (
    <View>
      <Head title="Convite pronto" sub="Agora é só compartilhar com seu aluno." />
      <Text style={[T.h2, { marginBottom: 6 }]}>O próximo passo é de {s.name.split(' ')[0]}.</Text>
      <Text style={[T.small, { color: C.mut }]}>
        Envie o código abaixo para {s.name} começar a treinar.
      </Text>
      <Text style={[T.label, { marginTop: 20, marginBottom: 8, color: C.dim }]}>CÓDIGO DE CONVITE</Text>
      <View style={ms.code}><Text style={{ fontFamily: F.monoB, fontSize: 26, color: C.brand, letterSpacing: 3 }}>{s.code}</Text></View>
      <Row gap={8} style={ms.linkBox}>
        <Ionicons name="link" size={15} color={C.mut} />
        <Text style={[T.mono, { flex: 1, color: C.mut }]} numberOfLines={1}>{link}</Text>
      </Row>
      <Text style={[T.tiny, { color: s.guardianConsentAt ? C.green : C.amber, marginTop: 12 }]}>
        {s.guardianConsentAt
          ? `Maioridade/autorização do responsável confirmada em ${new Date(s.guardianConsentAt).toLocaleDateString('pt-BR')}.`
          : 'Confirmação de maioridade/autorização não registrada para este convite.'}
      </Text>
      <View style={{ gap: 9, marginTop: 16 }}>
        {['Você envia o convite por WhatsApp ou e-mail.', s.name.split(' ')[0] + ' cria a conta e cai direto no treino que você montar.', 'Cada série executada volta pra você no painel.'].map((t, i) => (
          <Row key={i} gap={11} style={{ alignItems: 'flex-start' }}>
            <View style={ms.stepNum}><Text style={[T.monoB, { color: C.brand, fontSize: 11 }]}>{i + 1}</Text></View>
            <Text style={[T.small, { flex: 1 }]}>{t}</Text>
          </Row>
        ))}
      </View>
      <Row gap={10} style={{ marginTop: 20, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Btn label="Copiar código" icon="copy-outline" onPress={() => { copy(s.code); toast('Código copiado.', 'ok'); }} />
        <Btn label="Compartilhar convite" icon="share-social-outline" variant="orange" onPress={share} />
      </Row>
    </View>
  );
}

function StudentDetail({ id }: { id: string }) {
  const { students, sessions, workouts, saveNotes, toggleStudentStatus, deleteStudents } = useApp();
  const s = students.find((x) => x.id === id);
  const [notes, setNotes] = React.useState(s?.notes ?? '');
  if (!s) return null;
  const ss = sessions.filter((x) => x.studentId === id);
  const ws = workouts.filter((w) => w.studentId === id);
  const m30 = ss.filter((x) => x.ts > Date.now() - 30 * 864e5).length;

  return (
    <View>
      <Row gap={14} style={{ marginBottom: 16 }}>
        <Avatar name={s.name} id={s.id} size={52} />
        <View style={{ flex: 1 }}>
          <Text style={T.h2}>{s.name}</Text>
          <Row gap={6} style={{ marginTop: 5, flexWrap: 'wrap' }}>
            <Chip label={s.goal} />
            <Chip label={s.status} color={s.status === 'ativo' ? C.green : s.status === 'pendente' ? C.amber : C.dim} filled />
          </Row>
        </View>
        <IconBtn name="close" onPress={closeModal} />
      </Row>

      <Row gap={9}>
        {[[s.adherence != null ? s.adherence + '%' : '—', 'Adesão'], [String(m30), 'Sessões 30d'], [streakOf(id, sessions) + 'd', 'Sequência']].map(([v, l]) => (
          <View key={l} style={ms.tg}><Text style={{ fontFamily: F.disp, fontSize: 18, color: C.tx }}>{v}</Text><Text style={[T.label, { marginTop: 2 }]}>{l}</Text></View>
        ))}
      </Row>

      {s.status === 'pendente' && (
        <Card accent={C.amber} style={{ marginTop: 14 }}>
          <Kicker>convite pendente</Kicker>
          <View style={[ms.code, { marginVertical: 10 }]}><Text style={{ fontFamily: F.monoB, fontSize: 20, color: C.orange, letterSpacing: 2 }}>{s.code}</Text></View>
          <Row gap={8}>
            <Btn label="Copiar link" icon="copy-outline" size="sm" onPress={() => { copy('https://vsfit.app/convite/' + s.code); toast('Link copiado.', 'ok'); }} />
            <Btn label="Detalhes" icon="send-outline" size="sm" onPress={() => useUI.getState().open({ type: 'invite', id })} />
          </Row>
        </Card>
      )}

      <Row style={{ justifyContent: 'space-between', marginTop: 18, marginBottom: 10 }}>
        <Text style={T.h3}>Treinos atribuídos</Text>
        <Btn label="Criar" icon="add" size="sm" variant="orange" onPress={() => { closeModal(); setTimeout(() => navigate('Builder', { studentId: id }), 240); }} />
      </Row>
      {ws.length ? ws.map((w) => (
        <Card key={w.id} style={{ padding: 13, marginBottom: 9 }} onPress={() => { closeModal(); setTimeout(() => navigate('Builder', { id: w.id }), 240); }}>
          <Text style={[T.h3, { fontSize: 14 }]}>{w.title}</Text>
          <Text style={[T.tiny, { marginTop: 3 }]}>{w.items.length} exercícios · ~{estMinutes(w.items)} min</Text>
        </Card>
      )) : <Text style={T.small}>Nenhum treino ainda.</Text>}

      <Text style={[T.h3, { marginTop: 18, marginBottom: 8 }]}>Notas do coach</Text>
      <Input value={notes} onChangeText={setNotes} multiline style={{ minHeight: 76, textAlignVertical: 'top' }} />
      <Btn label="Salvar notas" icon="checkmark" size="sm" style={{ marginTop: 8 }} onPress={() => saveNotes(id, notes)} />

      <Row gap={8} style={{ marginTop: 20, flexWrap: 'wrap' }}>
        <Btn label="Visão geral" icon="stats-chart-outline" size="sm" variant="quiet" onPress={() => { closeModal(); setTimeout(() => navigate('StudentDetail', { studentId: id }), 240); }} />
        <Btn label="Editar" icon="create-outline" size="sm" onPress={() => useUI.getState().open({ type: 'studentForm', id })} />
        {s.status !== 'pendente' && (
          <Btn
            label={s.status === 'pausado' ? 'Reativar' : 'Pausar'}
            icon={s.status === 'pausado' ? 'play' : 'pause'}
            size="sm"
            onPress={() => useUI.getState().open({
              type: 'confirm',
              title: s.status === 'pausado' ? 'Reativar aluno?' : 'Pausar aluno?',
              body: s.status === 'pausado'
                ? `${s.name} voltará a constar como ativo no acompanhamento.`
                : `${s.name} ficará marcado como pausado.`,
              confirmLabel: s.status === 'pausado' ? 'Reativar' : 'Pausar',
              onConfirm: () => toggleStudentStatus(id),
            })}
          />
        )}
        <Spacer />
        <Btn
          label="Excluir"
          icon="trash-outline"
          size="sm"
          variant="danger"
          onPress={() => useUI.getState().open({
            type: 'confirm',
            title: 'Excluir aluno?',
            body: `${s.name} será removido. Os treinos vinculados ficarão como modelos.`,
            confirmLabel: 'Excluir aluno',
            danger: true,
            onConfirm: async () => { await deleteStudents([id]); closeModal(); },
          })}
        />
      </Row>
    </View>
  );
}

/* ===== Picker com thumbnail da biblioteca ===== */
function Picker() {
  const [q, setQ] = React.useState('');
  const [g, setG] = React.useState('Todos');
  const [equip, setEquip] = React.useState('Todos');
  const [selected, setSelected] = React.useState<Set<string>>(new Set());
  const [catalog, setCatalog] = React.useState(allExercises());
  const d = useBuilder((s) => s.draft);
  const addExercise = useBuilder((s) => s.addExercise);

  React.useEffect(() => {
    let alive = true;
    loadExerciseCatalog().then((list) => {
      if (!alive) return;
      setExerciseCatalog(list);
      setCatalog(list);
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  // ID estavel: um exercicio ja presente no treino nunca é candidato a selecao.
  const addedIds = React.useMemo(
    () => new Set((d?.items ?? []).map((item) => item.exId)),
    [d?.items],
  );
  const groups = ['Todos', ...Array.from(new Set(catalog.map((e) => e.group)))];
  const equipment = ['Todos', ...Array.from(new Set(catalog.map((e) => e.equip)))];
  const list = catalog.filter((e) =>
    (g === 'Todos' || e.group === g)
    && (equip === 'Todos' || e.equip === equip)
    && (!q || e.name.toLocaleLowerCase('pt-BR').includes(q.toLocaleLowerCase('pt-BR'))));

  const toggle = (id: string) => {
    if (addedIds.has(id)) return;
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    setSelected(next);
  };

  // Unico caminho de selecao: checkbox, nome ou botao "+" todos atualizam o
  // mesmo Set. Antes o "+" inseria direto no draft e removia o ID da selecao,
  // fazendo o rodapé continuar em "0 selecionados".
  const select = (id: string) => {
    if (addedIds.has(id)) {
      toast('Este exercício já está no treino.', 'warn');
      return;
    }
    toggle(id);
  };

  const addSelected = () => {
    const candidates = [...selected].filter((id) => !addedIds.has(id));
    let added = 0;
    candidates.forEach((id) => { if (addExercise(newItem(id))) added++; });
    const skipped = candidates.length - added;
    if (!added) {
      toast(skipped ? 'Os exercícios selecionados já estão no treino.' : 'Não foi possível adicionar: o rascunho do treino não está disponível.', 'warn');
      setSelected(new Set());
      return;
    }
    toast(`${added} exercício(s) adicionado(s).${skipped ? ` ${skipped} já estava(m) no treino.` : ''}`, skipped ? 'warn' : 'ok');
    if (added === candidates.length) closeModal(); else setSelected(new Set());
  };

  return (
    <View style={pk.root}>
      <View style={pk.header}>
        <View style={pk.headerCopy}>
          <Text style={pk.title}>Adicionar exercícios</Text>
          <Text style={pk.subtitle}>Selecione um ou mais da biblioteca.</Text>
        </View>
        <Pressable
          onPress={closeModal}
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          hitSlop={8}
          style={({ pressed }) => [pk.closeButton, pressed && pk.pressed]}
        >
          <Ionicons name="close" size={22} color="#C7C7CC" />
        </Pressable>
      </View>

      <View style={pk.searchWrap}>
        <Ionicons name="search" size={18} color="#8E8E93" style={pk.searchIcon} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Buscar exercício"
          placeholderTextColor="#8E8E93"
          accessibilityLabel="Buscar exercício"
          style={pk.searchInput}
        />
      </View>

      <View style={pk.filters}>
        <View style={pk.filterItem}>
          <FilterDropdown value={g} options={groups} onChange={setG} accessibilityLabel="Filtrar por grupo" />
        </View>
        <View style={pk.filterItem}>
          <FilterDropdown value={equip} options={equipment} onChange={setEquip} accessibilityLabel="Filtrar por equipamento" />
        </View>
      </View>

      <FlatList
        style={pk.list}
        contentContainerStyle={pk.listContent}
        data={list}
        extraData={[d?.items, selected]}
        contentOffset={{ x: 0, y: 0 }}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator
        ListEmptyComponent={<Empty icon="search-outline" title="Nada encontrado" body="Ajuste a busca ou os filtros." />}
        renderItem={({ item: e }) => {
          const alreadyAdded = addedIds.has(e.id);
          const isSelected = selected.has(e.id);
          return (
            <View style={pk.item}>
              <Pressable
                onPress={() => useUI.getState().open({ type: 'demo', exId: e.id })}
                accessibilityRole="button"
                accessibilityLabel={`Prévia de ${e.name}`}
                style={({ pressed }) => [pk.thumbPress, pressed && pk.pressed]}
              >
                <Thumb exId={e.id} />
                <View style={pk.playBadge}>
                  <Ionicons name="play" size={9} color="#FFFFFF" />
                </View>
              </Pressable>

              <Pressable
                onPress={() => select(e.id)}
                accessibilityRole="button"
                style={({ pressed }) => [pk.itemCopy, pressed && pk.pressed]}
              >
                <Text style={[pk.itemName, alreadyAdded && pk.itemNameDim]} numberOfLines={1}>{e.name}</Text>
                <Text style={pk.itemMeta} numberOfLines={1}>{e.group + ' • ' + e.equip}</Text>
              </Pressable>

              <Pressable
                onPress={() => select(e.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                accessibilityLabel={isSelected ? 'Remover seleção' : 'Selecionar exercício'}
                hitSlop={8}
                style={({ pressed }) => [pk.check, isSelected && pk.checkOn, alreadyAdded && pk.checkAdded, pressed && pk.pressed]}
              >
                {isSelected || alreadyAdded ? (
                  <Ionicons name="checkmark" size={16} color={alreadyAdded ? '#6B7280' : '#FFFFFF'} />
                ) : null}
              </Pressable>
            </View>
          );
        }}
      />

      <View style={pk.footer}>
        <Pressable
          onPress={closeModal}
          accessibilityRole="button"
          style={({ pressed }) => [pk.cancelButton, pressed && pk.pressed]}
        >
          <Text style={pk.cancelLabel}>Cancelar</Text>
        </Pressable>
        <Pressable
          onPress={addSelected}
          disabled={!selected.size}
          accessibilityRole="button"
          accessibilityState={{ disabled: !selected.size }}
          style={({ pressed }) => [pk.addButton, !selected.size && pk.addButtonDisabled, pressed && pk.pressed]}
        >
          <Text style={[pk.addButtonLabel, !selected.size && pk.addButtonLabelDisabled]}>
            {`Adicionar ${selected.size} ${selected.size === 1 ? 'selecionado' : 'selecionados'}`}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function FilterDropdown({ value, options, onChange, accessibilityLabel }: {
  value: string;
  options: string[];
  onChange: (v: string) => void;
  accessibilityLabel: string;
}) {
  const [open, setOpen] = React.useState(false);
  return (
    <View style={[pk.filterWrap, open && pk.filterWrapOpen]}>
      <Pressable
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={accessibilityLabel}
        style={({ pressed }) => [pk.filterBox, pressed && pk.pressed]}
      >
        <Text style={pk.filterValue} numberOfLines={1}>{value}</Text>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color="#8E8E93" />
      </Pressable>
      {open && (
        <View style={pk.filterList}>
          <ScrollView style={pk.filterScroll} nestedScrollEnabled showsVerticalScrollIndicator={false}>
            {options.map((option) => (
              <Pressable
                key={option}
                onPress={() => { onChange(option); setOpen(false); }}
                accessibilityRole="button"
                style={({ pressed }) => [pk.filterOption, pressed && pk.pressed]}
              >
                <Text style={[pk.filterOptionLabel, option === value && pk.filterOptionLabelActive]} numberOfLines={1}>
                  {option}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

function PartnerPicker({ itemIndex }: { itemIndex: number }) {
  const [q, setQ] = React.useState('');
  const [g, setG] = React.useState('Todos');
  const { height } = useWindowDimensions();
  const catalog = allExercises();
  const groups = ['Todos', ...Array.from(new Set(catalog.map((e) => e.group)))];
  const list = catalog.filter((e) => (g === 'Todos' || e.group === g) && (!q || e.name.toLowerCase().includes(q.toLowerCase())));

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <Head title="Selecionar exercício A2" sub="Escolha o segundo exercício do combinado." />
      <View>
        <Ionicons name="search" size={16} color={C.dim} style={{ position: 'absolute', left: 12, top: 13, zIndex: 1 }} />
        <Input value={q} onChangeText={setQ} placeholder="Buscar exercício…" style={{ paddingLeft: 36 }} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginTop: 10 }}>
        <Row gap={6}>
          {groups.map((group) => (
            <Pressable
              key={group}
              onPress={() => setG(group)}
              style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: R.pill, borderWidth: 1, borderColor: g === group ? C.orange : C.line, backgroundColor: g === group ? C.orange : C.s1 }}
            >
              <Text style={{ fontFamily: F.bodyS, fontSize: 12, color: g === group ? C.bg : C.mut }}>{group}</Text>
            </Pressable>
          ))}
        </Row>
      </ScrollView>
      <FlatList
        style={{ flex: 1, minHeight: 0, height: Math.min(height * 0.55, 460), marginTop: 12, borderWidth: 1, borderColor: C.line, borderRadius: R.md }}
        data={list}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator
        ListEmptyComponent={<Empty icon="search-outline" title="Nada encontrado" />}
        renderItem={({ item: exercise }) => (
          <Pressable
            onPress={() => {
              useBuilder.getState().updateDraft((draft) => ({
                ...draft,
                items: draft.items.map((item, index) => index === itemIndex ? { ...item, partnerId: exercise.id } : item),
              }));
              closeModal();
            }}
          >
            <Row gap={11} style={{ padding: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <Thumb exId={exercise.id} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[T.h3, { fontSize: 13.5 }]} numberOfLines={1}>{exercise.name}</Text>
                <Text style={[T.label, { marginTop: 2, fontSize: 9 }]}>{exercise.group} · {exercise.equip}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={C.dim} />
            </Row>
          </Pressable>
        )}
      />
      <Row style={{ justifyContent: 'flex-end', marginTop: 12 }}>
        <Btn label="Cancelar" variant="quiet" onPress={closeModal} />
      </Row>
    </View>
  );
}

function Thumb({ exId }: { exId: string }) {
  const [err, setErr] = React.useState(false);
  const src = getImageUrl(exId);
  if (!src || err) {
    return (
      <View style={pk.thumb}>
        <Ionicons name="barbell-outline" size={20} color={C.dim} />
      </View>
    );
  }
  return <Image source={{ uri: src }} style={pk.thumb} resizeMode="cover" onError={() => setErr(true)} />;
}

/** Previa somente leitura do treino: nao chama useExec.start(). */
function WorkoutPreview({ workoutId }: { workoutId: string }) {
  const workout = useApp((state) => state.workouts.find((item) => item.id === workoutId));

  if (!workout) {
    return (
      <View>
        <Head title="Prévia do treino" sub="Treino não encontrado" />
        <Empty icon="barbell-outline" title="Treino indisponível" body="Selecione novamente um treino da lista." />
      </View>
    );
  }

  return (
    <View style={pw.container}>
      <Head title="Prévia do treino" sub="Somente leitura · a execução não foi iniciada" />

      <Card>
        <Text style={pw.title} numberOfLines={2}>{workout.title}</Text>
        <Text style={pw.focus}>{workout.focus || 'Treino'}</Text>
        <Row gap={6} style={pw.meta}>
          <Text style={pw.metaText}>{workout.items.length} exercícios</Text>
          <Text style={pw.metaDot}>•</Text>
          <Text style={pw.metaText}>~{estMinutes(workout.items)} min</Text>
        </Row>
      </Card>

      <View style={pw.list}>
        {workout.items.length ? workout.items.map((item) => (
          <View key={item.eid} style={pw.item}>
            <Thumb exId={item.exId} />
            <View style={pw.itemBody}>
              <Text style={pw.itemName} numberOfLines={2}>{exById(item.exId).name}</Text>
              <Text style={pw.itemFlow} numberOfLines={2}>{flowText(item)}</Text>
            </View>
          </View>
        )) : (
          <Text style={pw.emptyText}>Este treino ainda não possui exercícios.</Text>
        )}
      </View>

      <Btn label="Fechar" icon="checkmark" variant="orange" full onPress={closeModal} />
    </View>
  );
}

function Demo({ exId, itemIndex, workoutId }: { exId: string; itemIndex?: number; workoutId?: string }) {
  const ex = exById(exId);
  const item = workoutId
    ? useApp.getState().workouts.find((w) => w.id === workoutId)?.items[itemIndex ?? 0]
    : itemIndex != null ? useBuilder.getState().draft?.items[itemIndex] : null;
  const [phase, setPhase] = React.useState<PhaseKey | null>(null);
  const [partnerPhase, setPartnerPhase] = React.useState<PhaseKey | null>(null);
  const tempo = item?.tempo ?? [3, 1, 2, 0];
  const partnerExId = item && item.tech === 'bi' ? item.partnerId : null;
  const partner = partnerExId ? exById(partnerExId) : null;
  // O video e um por exId: nao repassamos o override do primeiro exercicio ao segundo.
  const partnerItem = item && partnerExId ? { ...item, exId: partnerExId, video: '' } : null;
  const steps = ex.cue.split('. ').map((s) => s.replace(/\.$/, '').trim()).filter(Boolean);
  const partnerSteps = partner ? partner.cue.split('. ').map((s) => s.replace(/\.$/, '').trim()).filter(Boolean) : [];

  return (
    <View>
      <Head title="Demonstração" sub={partner ? `${ex.name} + ${partner.name}` : ex.name} />
      <Text style={[T.label, { color: C.dim, marginBottom: 8 }]}>
        {partner ? 'VÍDEO 1 DE 2' : 'VÍDEO DA BIBLIOTECA'} · {ex.name.toUpperCase()}
      </Text>
      <DemoPlayer exId={exId} item={item} onPhase={setPhase} />
      <Text style={[T.label, { color: C.dim, marginTop: 14, marginBottom: 8 }]}>
        CADÊNCIA {tempo.join('-')}
      </Text>
      <TempoStrip tempo={tempo as any} phase={phase} />
      <Card style={{ marginTop: 12, padding: 14 }}>
        <Row gap={7} style={{ marginBottom: 8 }}>
          <Ionicons name="locate-outline" size={13} color={C.dim} /><Text style={T.label}>Execução guiada em vídeo</Text>
        </Row>
        {steps.length ? steps.map((step, i) => (
          <Row key={i} gap={10} style={{ alignItems: 'flex-start', marginBottom: 7 }}>
            <View style={ms.stepNum}><Text style={[T.monoB, { color: C.brand, fontSize: 11 }]}>{i + 1}</Text></View>
            <Text style={[T.small, { flex: 1 }]}>{step}</Text>
          </Row>
        )) : <Text style={T.small}>{ex.cue || 'Sem instrução cadastrada para este exercício.'}</Text>}
      </Card>

      {!!partner && !!partnerExId && !!partnerItem && (
        <View style={ms.partnerBlock}>
          <View style={ms.partnerDivider} />
          <Text style={[T.label, { color: C.orange, marginBottom: 8 }]}>
            VÍDEO 2 DE 2 · {partner.name.toUpperCase()}
          </Text>
          <DemoPlayer exId={partnerExId} item={partnerItem} onPhase={setPartnerPhase} />
          <Text style={[T.label, { color: C.dim, marginTop: 14, marginBottom: 8 }]}>
            CADÊNCIA {tempo.join('-')}
          </Text>
          <TempoStrip tempo={tempo as any} phase={partnerPhase} />
          <Card style={{ marginTop: 12, padding: 14 }}>
            <Row gap={7} style={{ marginBottom: 8 }}>
              <Ionicons name="locate-outline" size={13} color={C.dim} /><Text style={T.label}>Execução guiada em vídeo</Text>
            </Row>
            {partnerSteps.length ? partnerSteps.map((step, i) => (
              <Row key={i} gap={10} style={{ alignItems: 'flex-start', marginBottom: 7 }}>
                <View style={ms.stepNum}><Text style={[T.monoB, { color: C.brand, fontSize: 11 }]}>{i + 1}</Text></View>
                <Text style={[T.small, { flex: 1 }]}>{step}</Text>
              </Row>
            )) : <Text style={T.small}>{partner.cue || 'Sem instrução cadastrada para este exercício.'}</Text>}
          </Card>
        </View>
      )}
    </View>
  );
}

function TechPaywall() {
  const unlocked = [
    'Drop-set', 'Rest-pause', 'Exercício combinado', 'Isometria', 'AMRAP',
  ];
  return (
    <View>
      <Head title="Recurso Pro" sub="Técnicas avançadas" />
      <View style={tpw.card}>
        <View style={tpw.iconBox}>
          <Ionicons name="lock-closed" size={26} color="#E8112D" />
        </View>
        <Text style={tpw.title}>Treine com mais intensidade</Text>
        <Text style={tpw.body}>
          Técnicas avançadas (Drop-sets, Super-séries) são exclusivas do plano Pro. Faça upgrade para desbloquear.
        </Text>
        <View style={tpw.benefits}>
          {unlocked.map((label) => (
            <View key={label} style={tpw.benefitRow}>
              <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
              <Text style={tpw.benefitLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </View>
      <Row gap={10} style={{ justifyContent: 'flex-end', marginTop: 16, flexWrap: 'wrap' }}>
        <Btn label="Agora não" variant="quiet" onPress={closeModal} />
        <Btn label="Fazer Upgrade" icon="arrow-forward" variant="orange" onPress={() => openModal({ type: 'subscription' })} />
      </Row>
    </View>
  );
}

function StudentLimitPaywall() {
  return (
    <View>
      <Head title="Limite do plano" sub="Sua equipe está crescendo" />
      <View style={sl.card}>
        <View style={sl.iconBox}>
          <Ionicons name="lock-closed" size={26} color="#E8112D" />
        </View>
        <Text style={sl.title}>Mais alunos, mais resultados</Text>
        <Text style={sl.body}>
          Você atingiu o limite de alunos do seu plano. Faça upgrade para continuar crescendo.
        </Text>
        <View style={sl.benefits}>
          <View style={sl.benefitRow}>
            <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
            <Text style={sl.benefitLabel}>Pro: até 10 alunos ativos</Text>
          </View>
          <View style={sl.benefitRow}>
            <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
            <Text style={sl.benefitLabel}>Premium: alunos ilimitados</Text>
          </View>
        </View>
      </View>
      <Row gap={10} style={{ justifyContent: 'flex-end', marginTop: 16, flexWrap: 'wrap' }}>
        <Btn label="Agora não" variant="quiet" onPress={closeModal} />
        <Btn label="Fazer Upgrade" icon="arrow-forward" variant="orange" onPress={() => openModal({ type: 'subscription' })} />
      </Row>
    </View>
  );
}

function FeaturePaywall({ title, body }: { title: string; body: string }) {
  return (
    <View>
      <Head title="Recurso Pro" sub="Feito para ir mais longe" />
      <View style={sl.card}>
        <View style={sl.iconBox}>
          <Ionicons name="lock-closed" size={26} color="#E8112D" />
        </View>
        <Text style={sl.title}>{title}</Text>
        <Text style={sl.body}>{body}</Text>
        <View style={sl.benefits}>
          <View style={sl.benefitRow}>
            <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
            <Text style={sl.benefitLabel}>Personalização avançada de treinos</Text>
          </View>
          <View style={sl.benefitRow}>
            <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
            <Text style={sl.benefitLabel}>Evolução transformada em decisão</Text>
          </View>
        </View>
      </View>
      <Row gap={10} style={{ justifyContent: 'flex-end', marginTop: 16, flexWrap: 'wrap' }}>
        <Btn label="Agora não" variant="quiet" onPress={closeModal} />
        <Btn label="Fazer Upgrade" icon="arrow-forward" variant="orange" onPress={() => openModal({ type: 'subscription' })} />
      </Row>
    </View>
  );
}

function Guide() {
  return (
    <View>
      <Head title="Guia de técnicas" sub="Cada técnica muda o vídeo, o tempo e o fluxo da execução." />
      {TECH_KEYS.map((t) => (
        <Row key={t} gap={14} style={{ paddingVertical: 13, borderBottomWidth: 1, borderBottomColor: C.line, alignItems: 'flex-start' }}>
          <View style={{ width: 50, paddingTop: 3 }}><TechSig tech={t} w={46} /></View>
          <View style={{ flex: 1 }}>
            <Text style={[T.h3, { color: TECHS[t].color }]}>{TECHS[t].name}</Text>
            <Text style={[T.small, { marginTop: 3 }]}>{TECHS[t].desc}</Text>
            <Text style={[T.label, { marginTop: 6, fontSize: 9.5 }]}>{TECHS[t].example}</Text>
          </View>
        </Row>
      ))}
      <Row style={{ justifyContent: 'flex-end', marginTop: 16 }}>
        <Btn label="Entendi" icon="checkmark" variant="orange" onPress={closeModal} />
      </Row>
    </View>
  );
}

function SessionDetail({ id }: { id: string }) {
  const s = useApp((st) => st.sessions.find((x) => x.id === id));
  if (!s) return null;
  const groups: { ei: number; exId: string; name: string; tech: Technique; logs: typeof s.logs }[] = [];
  s.logs.forEach((l) => {
    const g = groups.find((x) => x.ei === l.ei && x.exId === l.exId);
    if (g) g.logs.push(l); else groups.push({ ei: l.ei, exId: l.exId, name: l.exName, tech: l.tech, logs: [l] });
  });
  return (
    <View>
      <Head title={s.title} sub={fmtDate(s.ts) + ' · ' + mmss(s.duration) + (s.partial ? ' · sessão parcial' : '')} />
      <Row gap={8} style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        {[[mmss(s.duration), 'Tempo'], [fmtVol(s.volume), 'Volume kg'], [String(s.sets), 'Séries'], [String(s.rpeAvg ?? '—'), 'RPE']].map(([v, l]) => (
          <View key={l} style={ms.tg}><Text style={{ fontFamily: F.disp, fontSize: 16, color: C.tx }}>{v}</Text><Text style={[T.label, { marginTop: 2 }]}>{l}</Text></View>
        ))}
      </Row>
      {groups.map((g, i) => (
        <View key={i} style={{ marginBottom: 10, borderWidth: 1, borderColor: C.line, borderRadius: R.md, overflow: 'hidden' }}>
          <Row gap={9} style={{ backgroundColor: C.s2, padding: 11 }}>
            <TechSig tech={g.tech} w={30} />
            <Text style={[T.h3, { flex: 1, fontSize: 13 }]} numberOfLines={1}>{g.name}</Text>
            <Text style={[T.label, { color: TECHS[g.tech].color }]}>{TECHS[g.tech].short}</Text>
          </Row>
          {g.logs.map((l, j) => (
            <Row key={j} gap={9} style={{ padding: 9, paddingHorizontal: 12, borderTopWidth: 1, borderTopColor: C.line, flexWrap: 'wrap' }}>
              <Text style={[T.mono, { color: TECHS[l.tech].color, minWidth: 88, fontSize: 11.5 }]}>{l.label}</Text>
              <Text style={[T.mono, { color: C.tx }]}>{l.tech === 'iso' ? l.secs + 's' : l.reps + ' reps'}</Text>
              {!!l.load && <Text style={[T.mono, { color: C.mut }]}>· {fmtKg(l.load)} kg</Text>}
              {!!l.rpe && <Text style={[T.mono, { color: C.mut }]}>· RPE {l.rpe}</Text>}
            </Row>
          ))}
        </View>
      ))}
    </View>
  );
}

/** Centro de notificacoes com eventos reais: mensagens, treinos finalizados e pendencias do dia. */
function NotificationCenter() {
  const {
    role,
    students,
    workouts,
    programs,
    sessions,
    messages,
    activeStudentId,
    notificationSeenAt,
    readSessionAlertIds,
    dismissedNotificationIds,
  } = useApp();
  const markMessagesRead = useApp((state) => state.markMessagesRead);
  const markSessionAlertsSeen = useApp((state) => state.markSessionAlertsSeen);
  const markSessionAlertRead = useApp((state) => state.markSessionAlertRead);
  const dismissNotifications = useApp((state) => state.dismissNotifications);
  const [busyAction, setBusyAction] = React.useState<'read' | 'clear' | null>(null);
  const today = WORKOUT_DAYS[(new Date().getDay() + 6) % 7];
  const todayDateKey = todayKey();
  const todayTimestamp = new Date().setHours(0, 0, 0, 0);
  const dismissedIds = new Set(dismissedNotificationIds);
  const studentName = (studentId?: string) => students.find((student) => student.id === studentId)?.name ?? 'Aluno';

  const workoutAlerts = students
    .filter((student) => student.status === 'ativo')
    .flatMap((student) => workoutsOf(student.id)
      .filter((workout) => workout.dayOfWeek === today.value
        && !sessions.some((session) => session.studentId === student.id
          && session.workoutId === workout.id
          && session.date === todayDateKey))
      .map((workout) => ({
        id: `w-${todayDateKey}-${student.id}-${workout.id}`,
        type: 'workout' as const,
        icon: 'calendar-outline' as const,
        color: C.brand,
        title: `${student.name} • ${workout.title}`,
        sub: 'Treino de hoje aguardando execução',
        ts: todayTimestamp,
        studentId: student.id,
        screen: 'StudentDetail' as const,
        unread: false,
      })));

  const activeStudent = students.find((student) => student.id === activeStudentId) ?? students[0];
  const publicationAlerts = role === 'student' && activeStudent
    ? buildStudentPublicationNotifications(
      activeStudent,
      workouts,
      programs,
      notificationSeenAt,
      readSessionAlertIds,
      dismissedNotificationIds,
    ).map((notification) => ({
      id: notification.id,
      type: 'publication' as const,
      icon: notification.kind === 'program' ? 'layers-outline' as const : 'barbell-outline' as const,
      color: C.brand,
      title: notification.title,
      sub: notification.sub,
      ts: notification.ts,
      studentId: undefined,
      workoutId: notification.workoutId,
      programId: notification.programId,
      screen: notification.kind === 'program' ? 'Plans' as const : 'WorkoutDetail' as const,
      unread: notification.unread,
    }))
    : [];

  const messageAlerts = messages
    .filter((message) => message.senderRole !== role)
    .slice()
    .sort((a, b) => b.ts - a.ts)
    .map((message) => ({
      id: `m-${message.id}`,
      type: 'message' as const,
      icon: 'chatbubble-ellipses-outline' as const,
      color: C.info,
      title: studentName(message.studentId),
      sub: message.text || (message.attachment ? `📎 ${message.attachment.name}` : 'Nova mensagem'),
      ts: message.ts,
      studentId: message.studentId,
      screen: 'ChatRoom' as const,
      unread: !message.readAt,
    }));

  const sessionAlerts = sessions
    .slice()
    .sort((a, b) => b.ts - a.ts)
    .map((session) => ({
      id: `s-${session.id}`,
      type: 'session' as const,
      icon: 'checkmark-circle-outline' as const,
      color: C.success,
      title: `${studentName(session.studentId)} finalizou o treino`,
      sub: `${session.title} · ${fmtVol(session.volume)} · ${mmss(session.duration)}`,
      ts: session.ts,
      sessionId: session.id,
      studentId: session.studentId,
      screen: 'ChatRoom' as const,
      unread: session.ts > notificationSeenAt && !readSessionAlertIds.includes(session.id),
    }));

  const allAlerts = [...messageAlerts, ...sessionAlerts, ...workoutAlerts, ...publicationAlerts]
    .sort((a, b) => b.ts - a.ts);
  const alerts = allAlerts.filter((alert) => !dismissedIds.has(alert.id)).slice(0, 10);
  const unreadCount = allAlerts.filter((alert) => alert.unread && !dismissedIds.has(alert.id)).length;

  const markAllAsRead = async () => {
    const unreadStudentIds = Array.from(new Set(messages
      .filter((message) => message.senderRole !== role && !message.readAt)
      .map((message) => message.studentId)));
    await Promise.all(unreadStudentIds.map((studentId) => markMessagesRead(studentId)));
    if (allAlerts.some((alert) => alert.unread && !dismissedIds.has(alert.id))) {
      await markSessionAlertsSeen();
    }
  };

  const showActionError = (action: string, error: unknown) => {
    console.warn(`Não foi possível ${action}:`, error);
    toast(error instanceof Error ? error.message : `Não foi possível ${action}.`, 'err');
  };

  const handleMarkAllAsRead = async () => {
    if (busyAction || unreadCount === 0) return;
    setBusyAction('read');
    try {
      await markAllAsRead();
      toast('Todas as notificações foram marcadas como lidas.', 'ok');
    } catch (error) {
      showActionError('marcar as notificações como lidas', error);
    } finally {
      setBusyAction(null);
    }
  };

  const handleClearAll = async () => {
    if (busyAction || alerts.length === 0) return;
    setBusyAction('clear');
    try {
      await markAllAsRead();
      await dismissNotifications(allAlerts.map((alert) => alert.id));
      toast('Notificações limpas.', 'ok');
    } catch (error) {
      showActionError('limpar as notificações', error);
    } finally {
      setBusyAction(null);
    }
  };

  const markAlertAsRead = async (alert: typeof allAlerts[number]) => {
    if (!alert.unread) return true;
    setBusyAction('read');
    try {
      if (alert.type === 'message' && alert.studentId) {
        await markMessagesRead(alert.studentId);
      } else if (alert.type === 'session' || alert.type === 'publication') {
        await markSessionAlertRead(alert.type === 'session' ? alert.sessionId : alert.id);
      }
      toast('Notificação marcada como lida.', 'ok');
      return true;
    } catch (error) {
      showActionError('marcar a notificação como lida', error);
      return false;
    } finally {
      setBusyAction(null);
    }
  };

  const openAlert = async (alert: typeof allAlerts[number]) => {
    if (!(await markAlertAsRead(alert))) return;
    closeModal();
    if (alert.screen === 'StudentDetail' && alert.studentId) {
      navigate('StudentDetail', { studentId: alert.studentId, tab: 'overview' });
      return;
    }
    if (alert.screen === 'WorkoutDetail' && alert.workoutId) {
      navigate('WorkoutDetail', { workoutId: alert.workoutId });
      return;
    }
    if (alert.screen === 'Plans') {
      navigate('Tabs', { screen: 'Plans' });
      return;
    }
    if (alert.studentId) navigate('ChatRoom', { studentId: alert.studentId });
    else navigate('Messages');
  };

  return (
    <View>
      <Head title="Notificações" sub="Mensagens, novos treinos e avisos importantes." />
      <View style={nc.toolbar}>
        <Text style={nc.unreadCount}>
          {unreadCount ? `${unreadCount} não lida${unreadCount === 1 ? '' : 's'}` : 'Tudo em dia'}
        </Text>
        <View style={nc.actions}>
          {unreadCount > 0 && (
            <Pressable
              onPress={() => { void handleMarkAllAsRead(); }}
              disabled={busyAction !== null}
              accessibilityRole="button"
              accessibilityLabel="Marcar todas as notificações como lidas"
              style={({ pressed }) => [nc.actionButton, pressed && nc.actionPressed, busyAction !== null && nc.disabled]}
            >
              <Ionicons name="checkmark-done-outline" size={15} color={C.info} />
              <Text style={[nc.actionLabel, { color: C.info }]}>Marcar lidas</Text>
            </Pressable>
          )}
          {alerts.length > 0 && (
            <Pressable
              onPress={() => { void handleClearAll(); }}
              disabled={busyAction !== null}
              accessibilityRole="button"
              accessibilityLabel="Limpar notificações"
              style={({ pressed }) => [nc.actionButton, pressed && nc.actionPressed, busyAction !== null && nc.disabled]}
            >
              <Ionicons name="trash-outline" size={14} color={C.danger} />
              <Text style={[nc.actionLabel, { color: C.danger }]}>Limpar</Text>
            </Pressable>
          )}
        </View>
      </View>
      {alerts.length ? (
        <View style={nc.list}>
          {alerts.map((alert) => (
            <View
              key={alert.id}
              style={nc.row}
            >
              <Pressable
                onPress={() => { void openAlert(alert); }}
                disabled={busyAction !== null}
                accessibilityRole="button"
                accessibilityLabel={`Abrir notificação: ${alert.title}`}
                style={({ pressed }) => [nc.openButton, pressed && nc.openPressed, busyAction !== null && nc.disabled]}
              >
                <View style={[nc.iconBox, { backgroundColor: alpha(alert.color, 0.12) }]}>
                  <Ionicons name={alert.icon} size={16} color={alert.color} />
                </View>
                <View style={nc.body}>
                  <View style={nc.titleRow}>
                    <Text style={nc.title} numberOfLines={1}>{alert.title}</Text>
                    {alert.unread && <View style={nc.unreadDot} />}
                  </View>
                  <Text style={nc.sub} numberOfLines={2}>{alert.sub}</Text>
                </View>
                <Text style={nc.time}>{timeAgo(alert.ts)}</Text>
              </Pressable>
              {alert.unread ? (
                <Pressable
                  onPress={() => { void markAlertAsRead(alert); }}
                  disabled={busyAction !== null}
                  accessibilityRole="button"
                  accessibilityLabel="Marcar notificação como lida"
                  hitSlop={6}
                  style={({ pressed }) => [nc.readButton, pressed && nc.actionPressed, busyAction !== null && nc.disabled]}
                >
                  <Ionicons name="checkmark-done" size={16} color={C.info} />
                </Pressable>
              ) : (
                <Ionicons name="chevron-forward" size={15} color={C.dim} />
              )}
            </View>
          ))}
        </View>
      ) : (
        <Empty
          icon="notifications-outline"
          title="Tudo em dia por aqui"
          body="Mensagens e publicações do seu personal aparecem neste painel."
        />
      )}
      <Btn label="Fechar" variant="quiet" full style={{ marginTop: 14 }} onPress={closeModal} />
    </View>
  );
}

function Message() {
  const coach = useApp((s) => s.coach);
  const send = useApp((s) => s.sendMessage);
  const [text, setText] = React.useState('');
  return (
    <View>
      <Head title={'Mensagem para ' + coach.name.split(' ')[0]} sub="Ele vê no painel e responde por aqui." />
      <Input value={text} onChangeText={setText} multiline placeholder="Ex.: coach, o drop-set de ontem foi pesado demais…" style={{ minHeight: 100, textAlignVertical: 'top' }} />
      <Row gap={10} style={{ marginTop: 18, justifyContent: 'flex-end' }}>
        <Btn label="Cancelar" variant="quiet" onPress={closeModal} />
        <Btn label="Enviar" icon="send" variant="orange" onPress={async () => {
          if (!text.trim()) { toast('Escreva a mensagem antes de enviar.', 'err'); return; }
          await send(text.trim()); closeModal(); toast('Mensagem enviada ✉️', 'ok');
        }} />
      </Row>
    </View>
  );
}

function Confirm({ title, body, confirmLabel, danger, onConfirm }: any) {
  return (
    <View>
      <Head title={title} sub={body} />
      <Row gap={10} style={{ justifyContent: 'flex-end' }}>
        <Btn label="Cancelar" variant="quiet" onPress={closeModal} />
        <Btn label={confirmLabel} variant={danger ? 'danger' : 'orange'} onPress={() => { onConfirm(); closeModal(); }} />
      </Row>
    </View>
  );
}

function Unsaved() {
  const upsert = useApp((s) => s.upsertWorkout);
  const draft = useBuilder((s) => s.draft);
  const setDirty = useBuilder((s) => s.setDirty);
  return (
    <View>
      <Head title="Alterações não salvas" sub={'O que fazer com “' + (draft?.title || 'treino sem nome') + '”?'} />
      <Row gap={9} style={{ justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <Btn label="Continuar editando" variant="quiet" onPress={closeModal} />
        <Btn label="Descartar" variant="danger" onPress={() => { setDirty(false); closeModal(); goBack(); }} />
        <Btn label="Salvar" icon="checkmark" variant="orange" onPress={async () => {
          const d = draft;
          if (!d?.title.trim() || !d.items.length) { toast('Preencha nome e ao menos um exercício.', 'err'); return; }
          try {
            d.updatedAt = Date.now(); await upsert({ ...d }); setDirty(false);
            closeModal(); goBack(); toast('Treino salvo.', 'ok');
          } catch (error: any) {
            toast(error?.code === '23503'
              ? 'Erro ao salvar: Um dos exercícios selecionados não foi encontrado no banco. Tente recarregar a biblioteca.'
              : error?.message || 'Não foi possível salvar o treino.', 'err');
          }
        }} />
      </Row>
    </View>
  );
}

function copy(text: string) {
  if (Platform.OS === 'web' && navigator?.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  else Share.share({ message: text }).catch(() => {});
}

const sf = StyleSheet.create({
  notesLocked: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: '#141519',
    overflow: 'hidden',
  },
  notesLockedPressed: { opacity: 0.8 },
  notesLockedContent: { opacity: 0.35 },
  notesLockedOverlay: {
    position: 'absolute', left: 0, right: 0, top: 0, bottom: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    backgroundColor: 'rgba(10, 11, 14, 0.55)',
  },
  notesLockedLabel: { color: '#E8112D', fontFamily: F.bodyB, fontSize: 12 },
});

const sl = StyleSheet.create({
  card: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 18,
  },
  iconBox: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(232, 17, 45, 0.12)', borderWidth: 1, borderColor: '#E8112D',
  },
  title: {
    color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, fontWeight: '700', marginTop: 14,
  },
  body: {
    color: '#D1D5DB', fontFamily: F.body, fontSize: 13, lineHeight: 20, marginTop: 8,
  },
  benefits: { gap: 8, marginTop: 16 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  benefitLabel: { color: '#FFFFFF', fontFamily: F.body, fontSize: 13 },
});

const tpw = StyleSheet.create({
  card: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 18,
  },
  iconBox: {
    width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(232, 17, 45, 0.12)', borderWidth: 1, borderColor: '#E8112D',
  },
  title: {
    color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, fontWeight: '700', marginTop: 14,
  },
  body: {
    color: '#D1D5DB', fontFamily: F.body, fontSize: 13, lineHeight: 20, marginTop: 8,
  },
  benefits: { gap: 8, marginTop: 16 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  benefitLabel: { color: '#FFFFFF', fontFamily: F.body, fontSize: 13 },
});

const ms = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: C.scrim, justifyContent: 'flex-end', alignItems: 'center' },
  centeredScrim: { justifyContent: 'center' },
  webPlanScrim: { justifyContent: 'flex-start', alignItems: 'stretch' },
  sheet: { width: '100%', maxWidth: 560, backgroundColor: C.s1, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, borderWidth: 1, borderColor: C.line2, padding: 20 },
  code: { alignItems: 'center', padding: 16, backgroundColor: alpha(C.orange, 0.07), borderWidth: 1, borderStyle: 'dashed', borderColor: alpha(C.orange, 0.4), borderRadius: R.md },
  linkBox: { backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2, borderRadius: R.sm + 1, padding: 11 },
  stepNum: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: alpha(C.orange, 0.4), alignItems: 'center', justifyContent: 'center' },
  tg: { flexGrow: 1, minWidth: 90, backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.md, padding: 11, alignItems: 'center' },
  planRow: { borderWidth: 1, borderColor: C.line, borderRadius: R.md, padding: 14, marginBottom: 10 },
  partnerBlock: { marginTop: 14 },
  partnerDivider: { height: 1, backgroundColor: C.line, marginBottom: 14 },
});

const nc = StyleSheet.create({
  list: { gap: 8 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  unreadCount: { color: C.mut, fontFamily: F.bodyS, fontSize: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: R.sm,
    backgroundColor: C.s2,
    borderWidth: 1,
    borderColor: C.line,
  },
  actionPressed: { opacity: 0.72 },
  actionLabel: { fontFamily: F.bodyS, fontSize: 11 },
  disabled: { opacity: 0.5 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.s2,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: R.md,
    padding: 12,
  },
  openButton: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 10 },
  openPressed: { opacity: 0.78 },
  readButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: R.sm,
    backgroundColor: C.s1,
    borderWidth: 1,
    borderColor: C.line,
  },
  iconBox: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: C.brand },
  title: { flex: 1, color: C.tx, fontFamily: F.bodyB, fontSize: 13 },
  sub: { color: C.mut, fontFamily: F.body, fontSize: 11, marginTop: 2 },
  time: { color: C.dim, fontFamily: F.body, fontSize: 10 },
});

const pw = StyleSheet.create({
  container: { gap: 12 },
  title: { color: C.tx, fontFamily: F.disp, fontSize: 18, fontWeight: '700' },
  focus: { color: C.mut, fontFamily: F.body, fontSize: 13, marginTop: 4 },
  meta: { marginTop: 10, alignItems: 'center' },
  metaText: { color: C.mut, fontFamily: F.body, fontSize: 12 },
  metaDot: { color: C.dim, fontFamily: F.body, fontSize: 12 },
  list: { gap: 8 },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: C.s2,
    borderWidth: 1,
    borderColor: C.line,
    borderRadius: R.md,
    padding: 12,
  },
  itemBody: { flex: 1, minWidth: 0 },
  itemName: { color: C.tx, fontFamily: F.bodyS, fontSize: 13 },
  itemFlow: { color: C.mut, fontFamily: F.body, fontSize: 11, marginTop: 3 },
  emptyText: { color: C.mut, fontFamily: F.body, fontSize: 13, textAlign: 'center', paddingVertical: 16 },
});

const pk = StyleSheet.create({
  root: { flex: 1, minHeight: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, fontWeight: '700' },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  closeButton: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  searchWrap: { position: 'relative' },
  searchIcon: { position: 'absolute', left: 12, top: 14, zIndex: 1 },
  searchInput: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 12,
    paddingLeft: 38,
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 14,
  },
  filters: { flexDirection: 'row', gap: 12, marginVertical: 16, zIndex: 5 },
  filterItem: { flex: 1, minWidth: 0 },
  filterWrap: { position: 'relative', zIndex: 1 },
  filterWrapOpen: { zIndex: 20 },
  filterBox: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  filterValue: { flex: 1, color: '#FFFFFF', fontFamily: F.body, fontSize: 14 },
  filterList: {
    position: 'absolute',
    top: '100%',
    left: 0,
    right: 0,
    zIndex: 20,
    marginTop: 4,
    backgroundColor: '#1C1D22',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    overflow: 'hidden',
  },
  filterScroll: { maxHeight: 200 },
  filterOption: { paddingHorizontal: 14, paddingVertical: 11 },
  filterOptionLabel: { color: '#D1D5DB', fontFamily: F.body, fontSize: 14 },
  filterOptionLabelActive: { color: '#E8112D', fontFamily: F.bodyB },
  list: { flex: 1, minHeight: 0 },
  listContent: { flexGrow: 1 },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2B30',
  },
  thumbPress: { position: 'relative' },
  playBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#1C1D22',
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  itemCopy: { flex: 1, minWidth: 0 },
  itemName: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 16, fontWeight: '600' },
  itemNameDim: { color: '#6B7280' },
  itemMeta: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 3 },
  check: {
    width: 24,
    height: 24,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: '#141519',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: '#E8112D', borderColor: '#E8112D' },
  checkAdded: { backgroundColor: '#2A2B30', borderColor: '#2A2B30' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#2A2B30',
  },
  cancelButton: { paddingHorizontal: 4, paddingVertical: 12 },
  cancelLabel: { color: '#8E8E93', fontFamily: F.bodyS, fontSize: 14 },
  addButton: {
    flex: 1,
    height: 50,
    borderRadius: 12,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonDisabled: { backgroundColor: '#2A2B30' },
  addButtonLabel: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15, fontWeight: '700' },
  addButtonLabelDisabled: { color: '#8E8E93' },
  pressed: { opacity: 0.82 },
});
