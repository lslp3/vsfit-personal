import React from 'react';
import { View, Text, Modal, Pressable, ScrollView, StyleSheet, Share, Platform, Image, FlatList, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { C, F, R, S, T, alpha } from '../theme';
import { useUI, closeModal, toast } from '../state/uiStore';
import { useApp, sessionsOf, streakOf, workoutsOf } from '../state/appStore';
import { useExec } from '../state/execStore';
import { GOALS, GROUPS, LIB, TECHS, TECH_KEYS, estMinutes, exById, flowText, fmtDate, fmtKg, fmtVol, mmss, newItem } from '../domain/library';
import { Student, StudentStatus, Technique } from '../domain/types';
import { Avatar, Btn, Card, Chip, Empty, Field, IconBtn, Input, Kicker, Row, Select, Spacer, TechBadge, TechSig } from '../components/ui';
import { DemoPlayer } from '../components/DemoPlayer';
import { TempoStrip } from '../components/TempoStrip';
import { PhaseKey } from '../domain/rigs';
import { useBuilder } from '../state/builderStore';
import { haptic } from '../services/native';
import { getVideoUrl, getImageUrl } from '../data/videoMap';
import { goBack, navigate } from '../navigationRef';

export default function ModalHost() {
  const modal = useUI((s) => s.modal);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  if (!modal) return null;
  const isExercisePicker = modal.type === 'picker' || modal.type === 'partnerPicker';

  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeModal}>
      <Pressable style={[ms.scrim, isExercisePicker && ms.centeredScrim]} onPress={closeModal}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          style={[
            ms.sheet,
            { paddingBottom: isExercisePicker ? 16 : Math.max(insets.bottom, 16) + 16 },
            isExercisePicker && { height: Math.min(height * 0.88, 760), borderRadius: R.xl },
          ]}
        >
          <Animated.View entering={FadeInDown.duration(260)} style={isExercisePicker ? { flex: 1, minHeight: 0 } : undefined}>
            {modal.type === 'picker' ? (
              <Picker />
            ) : modal.type === 'partnerPicker' ? (
              <PartnerPicker itemIndex={modal.itemIndex} />
            ) : (
              <ScrollView style={{ maxHeight: 620 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                {modal.type === 'studentForm' && <StudentForm id={modal.id} />}
                {modal.type === 'invite' && <Invite id={modal.id} />}
                {modal.type === 'studentDetail' && <StudentDetail id={modal.id} />}
                {modal.type === 'demo' && <Demo exId={modal.exId} itemIndex={modal.itemIndex} workoutId={modal.workoutId} />}
                {modal.type === 'guide' && <Guide />}
                {modal.type === 'plans' && <Plans />}
                {modal.type === 'session' && <SessionDetail id={modal.id} />}
                {modal.type === 'message' && <Message />}
                {modal.type === 'confirm' && <Confirm {...modal} />}
                {modal.type === 'unsaved' && <Unsaved />}
              </ScrollView>
            )}
          </Animated.View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Head({ title, sub }: { title: string; sub?: string }) {
  return (
    <Row gap={10} style={{ marginBottom: 16, alignItems: 'flex-start' }}>
      <View style={{ flex: 1 }}>
        <Text style={T.h2}>{title}</Text>
        {!!sub && <Text style={[T.small, { marginTop: 3 }]}>{sub}</Text>}
      </View>
      <IconBtn name="close" onPress={closeModal} />
    </Row>
  );
}

function StudentForm({ id }: { id?: string }) {
  const upsert = useApp((s) => s.upsertStudent);
  const existing = useApp((s) => s.students.find((x) => x.id === id));
  const [name, setName] = React.useState(existing?.name ?? '');
  const [email, setEmail] = React.useState(existing?.email ?? '');
  const [goal, setGoal] = React.useState(existing?.goal ?? GOALS[0]);
  const [status, setStatus] = React.useState<StudentStatus>(existing?.status ?? 'pendente');
  const [notes, setNotes] = React.useState(existing?.notes ?? '');
  const [guardianConfirmed, setGuardianConfirmed] = React.useState(Boolean(existing?.guardianConsentAt));

  const submit = async () => {
    if (!name.trim()) { toast('Informe o nome do aluno.', 'err'); return; }
    if (!existing?.guardianConsentAt && !guardianConfirmed) {
      toast('Confirme a maioridade do aluno ou a autorização do responsável legal.', 'err');
      return;
    }
    const s = await upsert({
      id, name: name.trim(), email, goal, status, notes,
      guardianConsentAt: existing?.guardianConsentAt ?? (guardianConfirmed ? new Date().toISOString() : null),
    });
    closeModal();
    if (!id) setTimeout(() => useUI.getState().open({ type: 'invite', id: s.id }), 260);
    else toast('Dados atualizados.', 'ok');
  };

  return (
    <View>
      <Head title={id ? 'Editar aluno' : 'Convidar novo aluno'} sub={id ? undefined : 'Um código de convite será gerado automaticamente.'} />
      <View style={{ gap: 12 }}>
        <Field label="Nome completo *"><Input value={name} onChangeText={setName} placeholder="Ex.: Paula Ribeiro" /></Field>
        <Field label="E-mail"><Input value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" placeholder="aluno@email.com" /></Field>
        <Field label="Objetivo"><Select value={goal} onChange={setGoal} options={GOALS.map((g) => ({ value: g, label: g }))} /></Field>
        <Field label="Status"><Select<StudentStatus> value={status} onChange={setStatus} options={[{ value: 'pendente', label: 'Convite pendente' }, { value: 'ativo', label: 'Ativo' }, { value: 'pausado', label: 'Pausado' }]} /></Field>
        <Field label="Notas do coach"><Input value={notes} onChangeText={setNotes} multiline placeholder="Lesões, preferências, restrições…" style={{ minHeight: 76, textAlignVertical: 'top' }} /></Field>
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
      <Row gap={10} style={{ marginTop: 20, justifyContent: 'flex-end' }}>
        <Btn label="Cancelar" variant="quiet" onPress={closeModal} />
        <Btn label={id ? 'Salvar alterações' : 'Gerar convite'} icon={id ? 'checkmark' : 'link'} variant="orange" onPress={submit} />
      </Row>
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
      <Head title={'Convite de ' + s.name.split(' ')[0]} sub="Compartilhe o código ou o link. Ao aceitar, o aluno entra como ativo." />
      <Text style={[T.tiny, { color: s.guardianConsentAt ? C.green : C.amber, marginBottom: 10 }]}>
        {s.guardianConsentAt
          ? `Maioridade/autorização do responsável confirmada em ${new Date(s.guardianConsentAt).toLocaleDateString('pt-BR')}.`
          : 'Confirmação de maioridade/autorização não registrada para este convite.'}
      </Text>
      <View style={ms.code}><Text style={{ fontFamily: F.monoB, fontSize: 26, color: C.orange, letterSpacing: 3 }}>{s.code}</Text></View>
      <Row gap={8} style={ms.linkBox}>
        <Ionicons name="link" size={15} color={C.mut} />
        <Text style={[T.mono, { flex: 1, color: C.mut }]} numberOfLines={1}>{link}</Text>
      </Row>
      <View style={{ gap: 9, marginTop: 16 }}>
        {['Você envia o convite por WhatsApp ou e-mail.', s.name.split(' ')[0] + ' cria a conta e cai direto no treino que você montar.', 'Cada série executada volta pra você no painel.'].map((t, i) => (
          <Row key={i} gap={11} style={{ alignItems: 'flex-start' }}>
            <View style={ms.stepNum}><Text style={[T.monoB, { color: C.orange, fontSize: 11 }]}>{i + 1}</Text></View>
            <Text style={[T.small, { flex: 1 }]}>{t}</Text>
          </Row>
        ))}
      </View>
      <Row gap={10} style={{ marginTop: 20, justifyContent: 'flex-end' }}>
        <Btn label="Copiar código" icon="copy-outline" onPress={() => { copy(s.code); toast('Código copiado.', 'ok'); }} />
        <Btn label="Compartilhar" icon="share-social-outline" variant="orange" onPress={share} />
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
        <Btn label="Editar" icon="create-outline" size="sm" onPress={() => useUI.getState().open({ type: 'studentForm', id })} />
        <Btn label={s.status === 'pausado' ? 'Reativar' : 'Pausar'} icon={s.status === 'pausado' ? 'play' : 'pause'} size="sm" onPress={() => toggleStudentStatus(id)} />
        <Spacer />
        <Btn label="Excluir" icon="trash-outline" size="sm" variant="danger" onPress={() => { deleteStudents([id]); closeModal(); }} />
      </Row>
    </View>
  );
}

/* ===== Picker com thumbnail da biblioteca ===== */
function Picker() {
  const [q, setQ] = React.useState('');
  const [g, setG] = React.useState('Todos');
  const d = useBuilder((s) => s.draft);
  const addExercise = useBuilder((s) => s.addExercise);
  const list = LIB.filter((e) => (g === 'Todos' || e.group === g) && (!q || e.name.toLowerCase().includes(q.toLowerCase())));

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <Head title="Adicionar exercícios" sub="O vídeo toca automaticamente da biblioteca — nada de colar URL." />
      <View>
        <Ionicons name="search" size={16} color={C.dim} style={{ position: 'absolute', left: 12, top: 13, zIndex: 1 }} />
        <Input value={q} onChangeText={setQ} placeholder="Buscar exercício…" style={{ paddingLeft: 36 }} />
      </View>
      <Row gap={6} style={{ marginTop: 10, flexWrap: 'wrap' }}>
        {GROUPS.map((x) => (
          <Pressable key={x} onPress={() => setG(x)} style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: R.pill, borderWidth: 1, borderColor: g === x ? C.orange : C.line, backgroundColor: g === x ? C.orange : C.s1 }}>
            <Text style={{ fontFamily: F.bodyS, fontSize: 12, color: g === x ? C.bg : C.mut }}>{x}</Text>
          </Pressable>
        ))}
      </Row>
      <FlatList
        style={{ flex: 1, minHeight: 0, marginTop: 12, borderWidth: 1, borderColor: C.line, borderRadius: R.md }}
        contentContainerStyle={{ flexGrow: 1 }}
        data={list}
        extraData={d?.items}
        contentOffset={{ x: 0, y: 0 }}
        keyExtractor={(item) => item.id}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
        showsVerticalScrollIndicator
        ListEmptyComponent={<Empty icon="search-outline" title="Nada encontrado" />}
        renderItem={({ item: e }) => {
          const n = d?.items.filter((i) => i.exId === e.id).length ?? 0;
          return (
            <Row key={e.id} gap={11} style={{ padding: 11, borderBottomWidth: 1, borderBottomColor: C.line }}>
              <Thumb exId={e.id} />
              <View style={{ flex: 1, minWidth: 90 }}>
                <Row gap={7}>
                  <Text style={[T.h3, { fontSize: 13.5, flex: 1 }]} numberOfLines={1}>{e.name}</Text>
                  {!!n && <Chip label={'×' + n} color={C.green} filled />}
                </Row>
                <Text style={[T.label, { marginTop: 2, fontSize: 9 }]}>{e.group + ' · ' + e.equip}</Text>
              </View>
              <IconBtn name="videocam-outline" size={30} onPress={() => useUI.getState().open({ type: 'demo', exId: e.id })} />
              <Btn label="Add" icon="add" size="sm" variant="orange" onPress={() => {
                if (!addExercise(newItem(e.id))) {
                  toast('Não foi possível adicionar: o rascunho do treino não está disponível.', 'err');
                  return;
                }
                toast(e.name + ' adicionado.', 'ok');
              }} />
            </Row>
          );
        }}
      />
      <Row style={{ justifyContent: 'flex-end', marginTop: 16 }}>
        <Btn label="Concluir" icon="checkmark" variant="orange" onPress={closeModal} />
      </Row>
    </View>
  );
}

function PartnerPicker({ itemIndex }: { itemIndex: number }) {
  const [q, setQ] = React.useState('');
  const [g, setG] = React.useState('Todos');
  const { height } = useWindowDimensions();
  const list = LIB.filter((e) => (g === 'Todos' || e.group === g) && (!q || e.name.toLowerCase().includes(q.toLowerCase())));

  return (
    <View style={{ flex: 1, minHeight: 0 }}>
      <Head title="Selecionar exercício A2" sub="Escolha o segundo exercício do combinado." />
      <View>
        <Ionicons name="search" size={16} color={C.dim} style={{ position: 'absolute', left: 12, top: 13, zIndex: 1 }} />
        <Input value={q} onChangeText={setQ} placeholder="Buscar exercício…" style={{ paddingLeft: 36 }} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, marginTop: 10 }}>
        <Row gap={6}>
          {GROUPS.map((group) => (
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

function Demo({ exId, itemIndex, workoutId }: { exId: string; itemIndex?: number; workoutId?: string }) {
  const ex = exById(exId);
  const item = workoutId
    ? useApp.getState().workouts.find((w) => w.id === workoutId)?.items[itemIndex ?? 0]
    : itemIndex != null ? useBuilder.getState().draft?.items[itemIndex] : null;
  const [phase, setPhase] = React.useState<PhaseKey | null>(null);
  const tempo = item?.tempo ?? [3, 1, 2, 0];
  return (
    <View>
      <Head title={ex.name} sub={ex.group + ' · ' + ex.equip + ' · tempo ' + tempo.join('-')} />
      <DemoPlayer exId={exId} item={item} onPhase={(p) => setPhase(p)} />
      <View style={{ marginTop: 12 }}><TempoStrip tempo={tempo as any} phase={phase} /></View>
      <Card style={{ marginTop: 12, padding: 14 }}>
        <Row gap={7} style={{ marginBottom: 6 }}>
          <Ionicons name="locate-outline" size={13} color={C.dim} /><Text style={T.label}>execução</Text>
        </Row>
        <Text style={T.small}>{ex.cue}</Text>
      </Card>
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

function Plans() {
  return (
    <View>
      <Head title="Assinaturas em configuração" sub="Esta tela não realiza cobranças nem altera planos." />
      <Card>
        <Text style={[T.body, { lineHeight: 22 }]}>
          O provedor de pagamento, os planos, os preços e as regras de cobrança serão definidos antes de ativar esta funcionalidade. Nenhuma assinatura está ativa no momento.
        </Text>
      </Card>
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
        <Btn label="Salvar" icon="checkmark" variant="orange" onPress={() => {
          const d = draft;
          if (!d?.title.trim() || !d.items.length) { toast('Preencha nome e ao menos um exercício.', 'err'); return; }
          d.updatedAt = Date.now(); upsert({ ...d }); setDirty(false);
          closeModal(); goBack(); toast('Treino salvo.', 'ok');
        }} />
      </Row>
    </View>
  );
}

function copy(text: string) {
  if (Platform.OS === 'web' && navigator?.clipboard) navigator.clipboard.writeText(text).catch(() => {});
  else Share.share({ message: text }).catch(() => {});
}

const ms = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: C.scrim, justifyContent: 'flex-end', alignItems: 'center' },
  centeredScrim: { justifyContent: 'center' },
  sheet: { width: '100%', maxWidth: 560, backgroundColor: C.s1, borderTopLeftRadius: R.xl, borderTopRightRadius: R.xl, borderWidth: 1, borderColor: C.line2, padding: 20 },
  code: { alignItems: 'center', padding: 16, backgroundColor: alpha(C.orange, 0.07), borderWidth: 1, borderStyle: 'dashed', borderColor: alpha(C.orange, 0.4), borderRadius: R.md },
  linkBox: { backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2, borderRadius: R.sm + 1, padding: 11 },
  stepNum: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: alpha(C.orange, 0.4), alignItems: 'center', justifyContent: 'center' },
  tg: { flexGrow: 1, minWidth: 90, backgroundColor: C.s1, borderWidth: 1, borderColor: C.line, borderRadius: R.md, padding: 11, alignItems: 'center' },
  planRow: { borderWidth: 1, borderColor: C.line, borderRadius: R.md, padding: 14, marginBottom: 10 },
});

const pk = StyleSheet.create({
  thumb: { width: 52, height: 52, borderRadius: R.sm, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
