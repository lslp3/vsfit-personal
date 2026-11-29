import React from 'react';
import { Image, Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as ImageManipulator from 'expo-image-manipulator';
import { useRoute } from '@react-navigation/native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { Avatar, Btn, Card, Empty, Field, Input, Kicker, Meter, Row, Screen, Select } from '../components/ui';
import { daysAgo, fmtVol, todayKey, weekday } from '../domain/library';
import { ProgressMeasurement, ProgressPhoto } from '../domain/types';
import { useApp } from '../state/appStore';
import { C, F, S, T, alpha } from '../theme';
import { openModal, toast } from '../state/uiStore';

type Tab = 'measures' | 'photos' | 'performance';
type MeasureMetric = 'weightKg' | 'waistCm' | 'hipCm';
type PerformanceMetric = 'load' | 'volume';

const measureMetrics: { value: MeasureMetric; label: string; short: string; unit: string }[] = [
  { value: 'weightKg', label: 'Peso', short: 'Peso', unit: 'kg' },
  { value: 'waistCm', label: 'Cintura', short: 'Cintura', unit: 'cm' },
  { value: 'hipCm', label: 'Quadril', short: 'Quadril', unit: 'cm' },
];

const dateLabel = (date: string) => new Date(`${date}T12:00:00`).toLocaleDateString('pt-BR');
const numberLabel = (value: number | null | undefined, decimals = 1) =>
  value == null ? '—' : value.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: decimals });
const parseNumber = (text: string) => {
  const value = Number(text.trim().replace(',', '.'));
  return text.trim() && Number.isFinite(value) && value > 0 ? value : null;
};

export default function Progress() {
  const {
    role, students, sessions, progressMeasurements, progressPhotos, activeStudentId,
    addProgressMeasurement, addProgressPhoto, removeProgressPhoto,
  } = useApp();
  const route = useRoute<any>();
  const [selectedId, setSelectedId] = React.useState(
    route.params?.studentId ?? activeStudentId ?? students[0]?.id ?? '',
  );
  const [tab, setTab] = React.useState<Tab>('measures');
  const [measureMetric, setMeasureMetric] = React.useState<MeasureMetric>('weightKg');
  const [performanceMetric, setPerformanceMetric] = React.useState<PerformanceMetric>('load');
  const [exerciseId, setExerciseId] = React.useState('');
  const [formOpen, setFormOpen] = React.useState(false);
  const [showHistory, setShowHistory] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [photoSaving, setPhotoSaving] = React.useState(false);
  const [photoDeleting, setPhotoDeleting] = React.useState(false);
  const [selectedPhoto, setSelectedPhoto] = React.useState<ProgressPhoto | null>(null);
  const [weightInput, setWeightInput] = React.useState('');
  const [waistInput, setWaistInput] = React.useState('');
  const [hipInput, setHipInput] = React.useState('');
  const [targetInput, setTargetInput] = React.useState('');
  const subscriptionTier = useApp((s) => s.coach.subscriptionTier);
  const canSeeLoadHistory = subscriptionTier === 'pro' || subscriptionTier === 'premium';
  const { width: screenWidth } = useWindowDimensions();

  React.useEffect(() => {
    if (role === 'coach' && !students.some((student) => student.id === selectedId)) {
      setSelectedId(students[0]?.id ?? '');
    }
  }, [role, selectedId, students]);

  const studentId = role === 'student' ? activeStudentId : selectedId;
  const student = students.find((item) => item.id === studentId);
  const measurements = progressMeasurements
    .filter((entry) => entry.studentId === studentId)
    .sort((a, b) => a.measuredOn.localeCompare(b.measuredOn));
  const studentPhotos = progressPhotos
    .filter((photo) => photo.studentId === studentId)
    .sort((a, b) => b.measuredOn.localeCompare(a.measuredOn));
  const currentMeasure = measurements[measurements.length - 1];
  const previousMeasure = measurements.length > 1 ? measurements[measurements.length - 2] : undefined;
  const mine = sessions
    .filter((session) => session.studentId === studentId)
    .sort((a, b) => a.ts - b.ts);
  const exerciseOptions = Array.from(new Map(
    mine.flatMap((session) => session.logs.map((log) => [log.exId, log.exName] as const)),
  )).map(([id, name]) => ({ value: id, label: name }));

  React.useEffect(() => {
    if (exerciseId && !exerciseOptions.some((option) => option.value === exerciseId)) setExerciseId('');
  }, [exerciseId, exerciseOptions]);

  const selectedExercise = exerciseId || exerciseOptions[0]?.value || '';
  const selectedLogs = mine.flatMap((session) => {
    const logs = session.logs.filter((log) => log.exId === selectedExercise);
    if (!logs.length) return [];
    return [{
      id: session.id,
      date: session.date,
      title: session.title,
      load: Math.max(...logs.map((log) => log.load)),
      volume: logs.reduce((sum, log) => sum + log.load * log.reps, 0),
    }];
  });
  const totalVolume = mine.reduce((sum, session) => sum + session.volume, 0);
  const week = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    return {
      date,
      count: sessions.filter((session) => session.studentId === studentId && session.date === daysAgo(6 - index)).length,
    };
  });
  const maxWeek = Math.max(1, ...week.map((entry) => entry.count));

  const saveMeasurement = async () => {
    const measurement = {
      weightKg: parseNumber(weightInput),
      waistCm: parseNumber(waistInput),
      hipCm: parseNumber(hipInput),
      targetWeightKg: parseNumber(targetInput) ?? currentMeasure?.targetWeightKg ?? null,
    };
    if (!studentId) {
      toast('Selecione um aluno antes de salvar.', 'err');
      return;
    }
    if (measurement.weightKg == null && measurement.waistCm == null && measurement.hipCm == null) {
      toast('Informe pelo menos uma medida corporal.', 'err');
      return;
    }
    setSaving(true);
    try {
      await addProgressMeasurement({ studentId, measuredOn: todayKey(), ...measurement });
      setWeightInput('');
      setWaistInput('');
      setHipInput('');
      setTargetInput('');
      setFormOpen(false);
      toast('Avaliação corporal registrada.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível registrar a avaliação.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const choosePhoto = async () => {
    if (!studentId || photoSaving) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        toast('Autorize o acesso às fotos para escolher uma imagem de evolução.', 'err');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: false,
        quality: 0.75,
        exif: false,
      });
      if (result.canceled || !result.assets[0]) return;

      const asset = result.assets[0];
      if (asset.fileSize != null && asset.fileSize > 30 * 1024 * 1024) {
        toast('A imagem original deve ter no máximo 30 MB.', 'err');
        return;
      }
      setPhotoSaving(true);
      const optimized = await ImageManipulator.manipulateAsync(
        asset.uri,
        asset.width > 1600 ? [{ resize: { width: 1600 } }] : [],
        { compress: 0.78, format: ImageManipulator.SaveFormat.JPEG },
      );
      await addProgressPhoto(studentId, optimized.uri, 'image/jpeg');
      toast('Foto de evolução adicionada.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível adicionar a foto.', 'err');
    } finally {
      setPhotoSaving(false);
    }
  };

  const deleteSelectedPhoto = async () => {
    if (!selectedPhoto || photoDeleting) return;
    setPhotoDeleting(true);
    try {
      await removeProgressPhoto(selectedPhoto);
      setSelectedPhoto(null);
      toast('Foto removida.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível remover a foto.', 'err');
    } finally {
      setPhotoDeleting(false);
    }
  };

  return (
    <Screen>
      <Kicker>acompanhamento personalizado</Kicker>

      {role === 'coach' && students.length > 0 && (
        <View style={{ marginTop: S.md }}>
          <Select
            value={selectedId}
            onChange={(value) => {
              setSelectedId(value);
              setExerciseId('');
              setFormOpen(false);
              setShowHistory(false);
            }}
            options={students.map((item) => ({ value: item.id, label: item.name }))}
            placeholder="Selecione um aluno"
          />
        </View>
      )}

      {student ? (
        <>
          <Card style={{ marginTop: S.md, padding: 12 }}>
            <Row gap={11}>
              <Avatar name={student.name} id={student.id} size={62} />
              <View style={{ flex: 1 }}>
                <Row gap={6}>
                  <Text style={[T.h3, { flexShrink: 1 }]} numberOfLines={1}>{student.name}</Text>
                  <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: student.status === 'ativo' ? C.green : C.dim }} />
                </Row>
                <Text style={[T.tiny, { marginTop: 3 }]}>Aluno desde {dateLabel(student.since)}</Text>
                <Pressable
                  onPress={() => {
                    if (!canSeeLoadHistory) { openModal({ type: 'loadHistoryPaywall' }); return; }
                    setShowHistory((visible) => !visible);
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canSeeLoadHistory }}
                  style={lhp.historyButton}
                >
                  <Row gap={5}>
                    <Ionicons name={canSeeLoadHistory ? 'calendar-outline' : 'lock-closed'} size={13} color={canSeeLoadHistory ? C.orange : C.brand} />
                    <Text style={[lhp.historyLabel, !canSeeLoadHistory && lhp.historyLabelLocked]}>
                      {canSeeLoadHistory
                        ? (showHistory ? 'Ocultar histórico' : 'Ver Histórico Completo')
                        : 'Desbloquear Performance'}
                    </Text>
                  </Row>
                </Pressable>
              </View>
            </Row>
          </Card>

          <Row gap={5} style={{ marginTop: S.md, padding: 4, borderRadius: 14, backgroundColor: C.s1, borderWidth: 1, borderColor: C.line }}>
            <TabButton label="Medidas" icon="body-outline" selected={tab === 'measures'} onPress={() => setTab('measures')} />
            <TabButton label="Fotos" icon="images-outline" selected={tab === 'photos'} onPress={() => setTab('photos')} />
            <TabButton label="Performance" icon="stats-chart-outline" selected={tab === 'performance'} onPress={() => setTab('performance')} />
          </Row>

          {tab === 'measures' && (
            <>
              <SectionTitle icon="fitness-outline" title="Medidas Corporais" />
              {currentMeasure ? (
                <>
                  <Row gap={8} style={{ alignItems: 'stretch' }}>
                    <MeasureCard title="Anterior" entry={previousMeasure} />
                    <MeasureCard title="Agora" entry={currentMeasure} />
                  </Row>
                  {previousMeasure && currentMeasure.weightKg != null && previousMeasure.weightKg != null && (
                    <View style={{ alignItems: 'center', marginTop: -4 }}>
                      <ChangeBadge value={currentMeasure.weightKg - previousMeasure.weightKg} />
                    </View>
                  )}
                  {currentMeasure.targetWeightKg != null && currentMeasure.weightKg != null && (
                    <GoalCard
                      current={currentMeasure.weightKg}
                      target={currentMeasure.targetWeightKg}
                      start={measurements.find((entry) => entry.weightKg != null)?.weightKg ?? currentMeasure.weightKg}
                    />
                  )}
                  <SectionTitle icon="stats-chart-outline" title="Gráficos de Evolução" compact />
                  <MetricChips
                    options={measureMetrics}
                    value={measureMetric}
                    onChange={setMeasureMetric}
                  />
                  <Card style={{ marginTop: 9, padding: 12 }}>
                    <Text style={[T.tiny, { marginBottom: 8 }]}>
                      {measureMetrics.find((item) => item.value === measureMetric)?.label} · histórico de avaliações
                    </Text>
                    <TrendChart
                      values={measurements.flatMap((entry) => {
                        const value = entry[measureMetric];
                        return value == null ? [] : [{ value, label: dateLabel(entry.measuredOn) }];
                      })}
                      unit={measureMetrics.find((item) => item.value === measureMetric)?.unit ?? ''}
                      width={Math.min(screenWidth - 68, 560)}
                    />
                  </Card>
                </>
              ) : (
                <Card style={{ marginTop: 8, paddingVertical: 6 }}>
                  <Empty
                    icon="body-outline"
                    title="Ainda sem medidas registradas"
                    body="Registre peso, cintura ou quadril para acompanhar as mudanças entre avaliações."
                  />
                </Card>
              )}
              <Btn
                label={formOpen ? 'Fechar avaliação' : 'Registrar medidas'}
                icon={formOpen ? 'close' : 'add'}
                variant={formOpen ? 'quiet' : 'orange'}
                style={{ marginTop: S.md }}
                onPress={() => setFormOpen((open) => !open)}
              />
              {formOpen && <MeasurementForm
                weight={weightInput} waist={waistInput} hip={hipInput} target={targetInput}
                onWeight={setWeightInput} onWaist={setWaistInput} onHip={setHipInput} onTarget={setTargetInput}
                onSave={() => { void saveMeasurement(); }} saving={saving}
              />}
            </>
          )}

          {tab === 'photos' && (
            <>
              <Row style={{ justifyContent: 'space-between', marginTop: S.lg, marginBottom: 9 }}>
                <Row gap={7}>
                  <Ionicons name="images-outline" size={17} color={C.orange} />
                  <Text style={[T.h3, { fontSize: 13.5 }]}>Fotos de Evolução</Text>
                </Row>
                <Text style={[T.tiny, { fontSize: 9.5 }]}>Privadas · só você e seu personal</Text>
              </Row>
              <Btn
                label={photoSaving ? 'Enviando foto...' : 'Adicionar foto'}
                icon={photoSaving ? 'hourglass-outline' : 'camera-outline'}
                variant="orange"
                disabled={photoSaving}
                onPress={() => { void choosePhoto(); }}
              />
              {studentPhotos.length ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: S.md }}>
                  {studentPhotos.map((photo) => (
                    <Pressable key={photo.id} onPress={() => setSelectedPhoto(photo)} style={{ width: '48%', flexGrow: 1, maxWidth: '49%' }}>
                      <Image source={{ uri: photo.imageUrl }} resizeMode="cover" style={{ width: '100%', aspectRatio: 0.82, borderRadius: 13, backgroundColor: C.s2, borderWidth: 1, borderColor: C.line2 }} />
                      <Text style={[T.tiny, { marginTop: 5, textAlign: 'center' }]}>{dateLabel(photo.measuredOn)}</Text>
                    </Pressable>
                  ))}
                </View>
              ) : (
                <Card style={{ marginTop: S.md }}>
                  <Empty icon="camera-outline" title="Nenhuma foto registrada" body="Adicione uma foto para acompanhar a evolução visual do aluno. As imagens ficam privadas e acessíveis apenas ao aluno e ao personal vinculado." />
                </Card>
              )}
            </>
          )}

          {tab === 'performance' && (
            <>
              <SectionTitle icon="bar-chart-outline" title="Performance nos Treinos" />
              <Row gap={9} style={{ marginTop: 8 }}>
                <SummaryCard label="Sessões" value={String(mine.length)} icon="barbell-outline" />
                <SummaryCard label="Volume total" value={`${fmtVol(totalVolume)} kg`} icon="trending-up-outline" />
              </Row>
              <Card style={{ marginTop: 9 }}>
                <Text style={T.h3}>Frequência · últimos 7 dias</Text>
                <Row gap={6} style={{ height: 122, alignItems: 'flex-end', marginTop: 15 }}>
                  {week.map(({ date, count }, index) => (
                    <View key={date.toISOString()} style={{ flex: 1, height: '100%', alignItems: 'center', justifyContent: 'flex-end', gap: 6 }}>
                      <Text style={[T.mono, { fontSize: 9, color: C.mut }]}>{count || ''}</Text>
                      <View style={{
                        width: '100%', maxWidth: 34, minHeight: 4, height: `${Math.max(4, (count / maxWeek) * 100)}%`,
                        borderRadius: 6, backgroundColor: count ? C.orange : C.s3,
                      }} />
                      <Text style={[T.label, { fontSize: 8, color: index === 6 ? C.orange : C.dim }]}>{weekday(date)}</Text>
                    </View>
                  ))}
                </Row>
              </Card>
              {!canSeeLoadHistory ? (
                <Card style={lhp.card}>
                  <View style={lhp.iconBox}>
                    <Ionicons name="lock-closed" size={23} color="#E8112D" />
                  </View>
                  <Text style={lhp.title}>Histórico de cargas</Text>
                  <Text style={lhp.body}>
                    Desbloqueie o histórico de cargas para acompanhar a evolução dos seus alunos.
                  </Text>
                  <Row gap={8} style={{ marginTop: 14, flexWrap: 'wrap' }}>
                    <View style={lhp.benefit}>
                      <Ionicons name="checkmark-circle" size={14} color="#22C55E" />
                      <Text style={lhp.benefitLabel}>Progressão por exercício</Text>
                    </View>
                    <View style={lhp.benefit}>
                      <Ionicons name="checkmark-circle" size={14} color="#22C55E" />
                      <Text style={lhp.benefitLabel}>Volume por sessão</Text>
                    </View>
                  </Row>
                  <Pressable
                    onPress={() => openModal({ type: 'loadHistoryPaywall' })}
                    accessibilityRole="button"
                    style={({ pressed }) => [lhp.button, pressed && lhp.buttonPressed]}
                  >
                    <Text style={lhp.buttonLabel}>Fazer Upgrade</Text>
                    <Ionicons name="arrow-forward" size={14} color="#FFFFFF" />
                  </Pressable>
                </Card>
              ) : exerciseOptions.length > 0 ? (
                <Card style={{ marginTop: 9 }}>
                  <Text style={T.h3}>Progressão por exercício</Text>
                  <View style={{ marginTop: 10 }}>
                    <Select value={selectedExercise} onChange={setExerciseId} options={exerciseOptions} placeholder="Selecione um exercício" />
                  </View>
                  <MetricChips
                    options={[
                      { value: 'load' as const, label: 'Carga', short: 'Carga', unit: 'kg' },
                      { value: 'volume' as const, label: 'Volume', short: 'Volume', unit: 'kg' },
                    ]}
                    value={performanceMetric}
                    onChange={setPerformanceMetric}
                  />
                  <TrendChart
                    values={selectedLogs.map((entry) => ({
                      value: entry[performanceMetric],
                      label: dateLabel(entry.date),
                    }))}
                    unit="kg"
                    width={Math.min(screenWidth - 68, 560)}
                  />
                </Card>
              ) : (
                <Card style={{ marginTop: 9 }}>
                  <Empty icon="barbell-outline" title="Ainda sem dados de carga" body="A progressão dos exercícios aparecerá quando houver sessões registradas." />
                </Card>
              )}
            </>
          )}

          {showHistory && canSeeLoadHistory && (
            <Card style={{ marginTop: S.md }}>
              <Text style={T.h3}>Histórico de treinos</Text>
              {mine.length ? mine.slice().reverse().map((session) => (
                <Row key={session.id} style={{ justifyContent: 'space-between', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={[T.body, { fontSize: 12 }]} numberOfLines={1}>{session.title}</Text>
                    <Text style={T.tiny}>{dateLabel(session.date)}</Text>
                  </View>
                  <Text style={[T.monoB, { fontSize: 11 }]}>{fmtVol(session.volume)} kg</Text>
                </Row>
              )) : <Text style={[T.small, { marginTop: 10 }]}>Nenhuma sessão registrada.</Text>}
            </Card>
          )}
        </>
      ) : (
        <Card style={{ marginTop: S.lg }}>
          <Empty icon="people-outline" title="Nenhum aluno disponível" body="Adicione ou vincule um aluno para acompanhar a evolução." />
        </Card>
      )}
      <Modal
        visible={selectedPhoto != null}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPhoto(null)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.94)', justifyContent: 'center', padding: S.lg }}>
          <Pressable onPress={() => setSelectedPhoto(null)} style={{ position: 'absolute', top: 45, right: 20, zIndex: 1, padding: 8 }}>
            <Ionicons name="close" size={27} color="#fff" />
          </Pressable>
          {selectedPhoto && (
            <>
              <Image source={{ uri: selectedPhoto.imageUrl }} resizeMode="contain" style={{ width: '100%', height: '72%' }} />
              <Text style={{ color: '#fff', textAlign: 'center', fontFamily: F.bodyS, marginTop: 10 }}>
                Foto de evolução · {dateLabel(selectedPhoto.measuredOn)}
              </Text>
              <Row gap={10} style={{ justifyContent: 'center', marginTop: 18 }}>
                <Btn label="Fechar" variant="quiet" onPress={() => setSelectedPhoto(null)} />
                <Btn label={photoDeleting ? 'Removendo...' : 'Excluir foto'} icon="trash-outline" variant="danger" disabled={photoDeleting} onPress={() => { void deleteSelectedPhoto(); }} />
              </Row>
            </>
          )}
        </View>
      </Modal>
    </Screen>
  );
}

const lhp = StyleSheet.create({
  historyButton: { marginTop: 7, alignSelf: 'flex-start' },
  historyLabel: { color: '#E8112D', fontFamily: F.bodyS, fontSize: 10.5 },
  historyLabelLocked: { color: '#E8112D' },
  card: {
    marginTop: 9, padding: 16, borderRadius: 16,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
  },
  iconBox: {
    width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(232, 17, 45, 0.12)', borderWidth: 1, borderColor: '#E8112D',
  },
  title: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 17, fontWeight: '700', marginTop: 12 },
  body: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, lineHeight: 19, marginTop: 7 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  benefitLabel: { color: '#FFFFFF', fontFamily: F.body, fontSize: 11 },
  button: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    alignSelf: 'flex-start', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10,
    backgroundColor: '#E8112D',
  },
  buttonPressed: { opacity: 0.85 },
  buttonLabel: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 12, fontWeight: '600' },
});

function TabButton({ label, icon, selected, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; selected: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{
      flex: 1, minHeight: 38, borderRadius: 11, backgroundColor: selected ? C.orange : 'transparent',
      alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4, paddingHorizontal: 3,
    }}>
      <Ionicons name={icon} size={13} color={selected ? '#fff' : C.mut} />
      <Text numberOfLines={1} style={{ color: selected ? '#fff' : C.mut, fontFamily: F.bodyS, fontSize: 10.5 }}>{label}</Text>
    </Pressable>
  );
}

function SectionTitle({ icon, title, compact = false }: { icon: keyof typeof Ionicons.glyphMap; title: string; compact?: boolean }) {
  return (
    <Row gap={7} style={{ marginTop: compact ? S.md : S.lg, marginBottom: compact ? 7 : 9 }}>
      <Ionicons name={icon} size={17} color={C.orange} />
      <Text style={[T.h3, { fontSize: 13.5 }]}>{title}</Text>
    </Row>
  );
}

function MeasureCard({ title, entry }: { title: string; entry?: ProgressMeasurement }) {
  return (
    <Card style={{ flex: 1, minWidth: 0, padding: 11, backgroundColor: C.s1 }}>
      <Text style={[T.tiny, { textAlign: 'center' }]}>{title}</Text>
      <Text style={[T.label, { textAlign: 'center', marginTop: 2, fontSize: 8 }]}>{entry ? dateLabel(entry.measuredOn) : 'Sem avaliação anterior'}</Text>
      <Text style={{ fontFamily: F.dispX, fontSize: 18, color: C.tx, textAlign: 'center', marginTop: 8 }}>
        {numberLabel(entry?.weightKg)} <Text style={{ fontFamily: F.body, fontSize: 10, color: C.mut }}>kg</Text>
      </Text>
      <Text style={[T.tiny, { textAlign: 'center', fontSize: 9 }]}>Peso</Text>
      <Row style={{ justifyContent: 'space-between', marginTop: 9 }}>
        <MeasureValue label="Cintura" value={entry?.waistCm} />
        <MeasureValue label="Quadril" value={entry?.hipCm} />
      </Row>
    </Card>
  );
}

function MeasureValue({ label, value }: { label: string; value?: number | null }) {
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontFamily: F.bodyS, fontSize: 12, color: C.tx }}>{numberLabel(value, 0)} <Text style={{ fontFamily: F.body, fontSize: 9, color: C.mut }}>cm</Text></Text>
      <Text style={[T.tiny, { fontSize: 8 }]}>{label}</Text>
    </View>
  );
}

function ChangeBadge({ value }: { value: number }) {
  const sign = value > 0 ? '+' : '';
  return (
    <View style={{ minWidth: 80, paddingHorizontal: 11, paddingVertical: 6, borderRadius: 15, backgroundColor: C.orange, alignItems: 'center' }}>
      <Text style={{ color: '#fff', fontFamily: F.bodyS, fontSize: 11 }}>{sign}{numberLabel(value)} kg</Text>
      <Text style={{ color: '#fff', fontFamily: F.body, fontSize: 8.5 }}>desde a avaliação anterior</Text>
    </View>
  );
}

function GoalCard({ current, target, start }: { current: number; target: number; start: number }) {
  const progress = Math.max(0, Math.min(100, start === target ? 100 : ((start - current) / (start - target)) * 100));
  const isComplete = progress >= 100;
  return (
    <Card style={{ marginTop: 9, padding: 12 }}>
      <Row gap={8}>
        <Ionicons name="locate-outline" size={17} color={C.orange} />
        <Text style={[T.body, { flex: 1, fontSize: 12 }]}>Meta do Aluno</Text>
        <Text style={T.tiny}>{numberLabel(target)} kg</Text>
      </Row>
      <Row gap={9} style={{ marginTop: 7 }}>
        <Meter value={progress} height={5} />
        <Text style={{ color: C.tx, fontFamily: F.bodyS, fontSize: 11 }}>{numberLabel(current)} kg</Text>
      </Row>
      <View style={{ marginTop: 9, borderRadius: 9, padding: 6, backgroundColor: isComplete ? alpha(C.green, 0.12) : alpha(C.orange, 0.1), alignItems: 'center' }}>
              <Text style={{ color: isComplete ? C.green : C.orange, fontFamily: F.bodyS, fontSize: 10 }}>
          {isComplete ? 'Meta atingida!' : `${Math.round(progress)}% do caminho até a meta`}
        </Text>
      </View>
    </Card>
  );
}

function MetricChips<T extends string>({
  options, value, onChange,
}: {
  options: { value: T; label: string; short: string; unit: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <Row gap={5} style={{ marginTop: 9, flexWrap: 'wrap' }}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable key={option.value} onPress={() => onChange(option.value)} style={{
            paddingHorizontal: 11, paddingVertical: 6, borderRadius: 99,
            backgroundColor: selected ? C.orange : C.s2, borderWidth: 1, borderColor: selected ? C.orange : C.line2,
          }}>
            <Text style={{ color: selected ? '#fff' : C.mut, fontFamily: F.bodyS, fontSize: 10 }}>{option.short}</Text>
          </Pressable>
        );
      })}
    </Row>
  );
}

function TrendChart({ values, unit, width }: { values: { value: number; label: string }[]; unit: string; width: number }) {
  const height = 152;
  const left = 35;
  const right = 9;
  const top = 14;
  const bottom = 25;
  if (!values.length) {
    return <View style={{ height: 105, alignItems: 'center', justifyContent: 'center' }}><Text style={T.tiny}>Registre mais avaliações para visualizar a tendência.</Text></View>;
  }
  const numbers = values.map((entry) => entry.value);
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const range = max - min || Math.max(max * 0.08, 1);
  const chartWidth = Math.max(80, width - left - right);
  const chartHeight = height - top - bottom;
  const points = values.map((entry, index) => ({
    x: left + (values.length === 1 ? chartWidth / 2 : (index / (values.length - 1)) * chartWidth),
    y: top + ((max + range * 0.08 - entry.value) / (range * 1.16)) * chartHeight,
  }));
  const linePath = points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const fillPath = `${linePath} L ${points[points.length - 1].x} ${height - bottom} L ${points[0].x} ${height - bottom} Z`;
  const axisValues = [max, (max + min) / 2, min];

  return (
    <View>
      <Svg width={width} height={height}>
        {axisValues.map((value, index) => {
          const y = top + (index / 2) * chartHeight;
          return <Line key={index} x1={left} y1={y} x2={width - right} y2={y} stroke={C.line2} strokeDasharray="3 4" />;
        })}
        <Path d={fillPath} fill={alpha(C.orange, 0.13)} />
        <Path d={linePath} fill="none" stroke={C.orange} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        {points.map((point, index) => <Circle key={index} cx={point.x} cy={point.y} r={3.5} fill={C.orange} stroke={C.bg} strokeWidth={1.5} />)}
      </Svg>
      <View style={{ position: 'absolute', top: 8, bottom: 28, left: 0, justifyContent: 'space-between' }}>
        {axisValues.map((value, index) => <Text key={index} style={{ color: C.mut, fontFamily: F.mono, fontSize: 8 }}>{numberLabel(value)} {unit}</Text>)}
      </View>
      <Row style={{ justifyContent: 'space-between', paddingLeft: left, paddingRight: right }}>
        <Text style={[T.tiny, { fontSize: 8 }]}>{values[0].label}</Text>
        {values.length > 1 && <Text style={[T.tiny, { fontSize: 8 }]}>{values[values.length - 1].label}</Text>}
      </Row>
    </View>
  );
}

function SummaryCard({ label, value, icon }: { label: string; value: string; icon: keyof typeof Ionicons.glyphMap }) {
  return (
    <Card style={{ flex: 1, padding: 12 }}>
      <Row gap={7}>
        <Ionicons name={icon} size={15} color={C.orange} />
        <Text style={[T.tiny, { flex: 1, color: C.tx }]}>{label}</Text>
      </Row>
      <Text style={{ fontFamily: F.dispX, fontSize: 19, marginTop: 7, color: C.tx }}>{value}</Text>
    </Card>
  );
}

function MeasurementForm({
  weight, waist, hip, target, onWeight, onWaist, onHip, onTarget, onSave, saving,
}: {
  weight: string; waist: string; hip: string; target: string;
  onWeight: (value: string) => void; onWaist: (value: string) => void;
  onHip: (value: string) => void; onTarget: (value: string) => void;
  onSave: () => void; saving: boolean;
}) {
  return (
    <Card style={{ marginTop: S.md }}>
      <Text style={T.h3}>Nova avaliação · {dateLabel(todayKey())}</Text>
      <Text style={[T.tiny, { marginTop: 4 }]}>Preencha as medidas disponíveis. Pelo menos uma é necessária.</Text>
      <Row gap={9} style={{ marginTop: 14 }}>
        <Field label="Peso (kg)"><Input value={weight} onChangeText={onWeight} keyboardType="decimal-pad" placeholder="Ex.: 72,8" /></Field>
        <Field label="Cintura (cm)"><Input value={waist} onChangeText={onWaist} keyboardType="decimal-pad" placeholder="Ex.: 84" /></Field>
      </Row>
      <Row gap={9} style={{ marginTop: 11 }}>
        <Field label="Quadril (cm)"><Input value={hip} onChangeText={onHip} keyboardType="decimal-pad" placeholder="Ex.: 103" /></Field>
        <Field label="Meta de peso (kg)"><Input value={target} onChangeText={onTarget} keyboardType="decimal-pad" placeholder="Opcional" /></Field>
      </Row>
      <Btn label={saving ? 'Salvando...' : 'Salvar avaliação'} icon="checkmark" variant="orange" disabled={saving} style={{ marginTop: 14, alignSelf: 'stretch' }} onPress={onSave} />
    </Card>
  );
}
