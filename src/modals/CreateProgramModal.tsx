import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { C, F } from '../theme';
import { Btn, Field, Input, Select } from '../components/ui';
import DatePickerModal from '../components/DatePickerModal';
import { closeModal, toast } from '../state/uiStore';
import { generateUUID, useApp } from '../state/appStore';
import { dKey } from '../domain/library';
import { DEFAULT_PROGRAM_SETTINGS, studentProfileId } from '../domain/programs';
import { Program } from '../domain/types';

const DATE_FORMAT = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });

function dateFromISO(value?: string): Date | null {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + days);
  return next;
}

function DateFieldButton({ label, value, error, onPress }: {
  label: string;
  value: Date;
  error?: boolean;
  onPress: () => void;
}) {
  return (
    <View style={cp.dateField}>
      <Text style={cp.dateLabel}>{label}</Text>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [cp.dateButton, !!error && cp.dateButtonError, pressed && cp.pressed]}
      >
        <Text style={cp.dateValue}>{DATE_FORMAT.format(value)}</Text>
        <Text style={cp.calendarIcon}>📅</Text>
      </Pressable>
    </View>
  );
}

export default function CreateProgramModal({ id }: { id?: string }) {
  const programs = useApp((s) => s.programs);
  const students = useApp((s) => s.students);
  const upsertProgram = useApp((s) => s.upsertProgram);
  const existing = id ? programs.find((p) => p.id === id) : undefined;
  const today = React.useMemo(() => new Date(), []);
  const initialStart = React.useMemo(
    () => dateFromISO(existing?.startDate) ?? new Date(today.getFullYear(), today.getMonth(), today.getDate()),
    [existing?.startDate, today],
  );
  const initialEnd = React.useMemo(
    () => dateFromISO(existing?.endDate) ?? addDays(initialStart, 30),
    [existing?.endDate, initialStart],
  );

  const [name, setName] = React.useState(existing?.name ?? '');
  const [startDate, setStartDate] = React.useState<Date>(initialStart);
  const [endDate, setEndDate] = React.useState<Date>(initialEnd);
  const [picker, setPicker] = React.useState<'start' | 'end' | null>(null);
  const [studentId, setStudentId] = React.useState(existing?.studentId ?? '');
  const [allowPdf, setAllowPdf] = React.useState(existing?.settings.allow_pdf_download ?? DEFAULT_PROGRAM_SETTINGS.allow_pdf_download);
  const [autoDelete, setAutoDelete] = React.useState(existing?.settings.auto_delete_expired ?? DEFAULT_PROGRAM_SETTINGS.auto_delete_expired);
  const [saving, setSaving] = React.useState(false);
  const [saveError, setSaveError] = React.useState<string | null>(null);

  const nameError = !name.trim() ? 'Informe o nome do programa.' : null;
  const dateError = dKey(endDate) < dKey(startDate)
    ? 'A data fim deve ser igual ou posterior à data início.'
    : null;
  const error = nameError ?? dateError;

  const save = async () => {
    if (error || saving) return;
    setSaveError(null);
    setSaving(true);
    const program: Program = {
      id: existing?.id ?? generateUUID(),
      // coach_id e preenchido pelo repo remoto com a sessao autenticada.
      coachId: existing?.coachId ?? '',
      studentId: studentId || null,
      name: name.trim(),
      startDate: dKey(startDate),
      endDate: dKey(endDate),
      settings: { allow_pdf_download: allowPdf, auto_delete_expired: autoDelete },
      createdAt: existing?.createdAt ?? Date.now(),
      publishedAt: studentId
        ? existing?.studentId === studentId
          ? existing.publishedAt ?? existing.createdAt
          : Date.now()
        : null,
    };
    try {
      await upsertProgram(program);
      toast(existing ? 'Programa atualizado.' : 'Programa criado.', 'ok');
      closeModal();
    } catch (e: unknown) {
      const message = e instanceof Error
        ? e.message
        : typeof e === 'object' && e !== null && 'message' in e && typeof e.message === 'string'
          ? e.message
          : 'Não foi possível salvar o programa.';
      setSaveError(message);
      toast(message, 'err');
      setSaving(false);
    }
  };

  const studentOptions = [
    { value: '', label: 'Modelo (sem aluno)' },
    ...students.map((s) => ({ value: studentProfileId(s), label: s.name })),
  ];

  return (
    <View style={cp.scroll}>
      <View style={cp.header}>
        <View style={cp.headerCopy}>
          <Text style={cp.title}>{existing ? 'Editar Programa' : 'Novo Programa'}</Text>
          <Text style={cp.subtitle}>Agrupe treinos com período e aluno definidos.</Text>
        </View>
        <Pressable onPress={closeModal} accessibilityRole="button" accessibilityLabel="Fechar" style={cp.close}>
          <Ionicons name="close" size={22} color={C.muted} />
        </Pressable>
      </View>

      <Field label="Nome do programa">
        <Input
          value={name}
          onChangeText={setName}
          placeholder="Ex.: Hipertrofia Fase 1"
          placeholderTextColor="#8E8E93"
          accessibilityLabel="Nome do programa"
        />
      </Field>

      <View style={cp.dateStack}>
        <DateFieldButton
          label="DATA INÍCIO"
          value={startDate}
          onPress={() => setPicker('start')}
        />
        <View>
          <DateFieldButton
            label="DATA FIM"
            value={endDate}
            error={!!dateError}
            onPress={() => setPicker('end')}
          />
          {!!dateError && <Text style={cp.dateError}>{dateError}</Text>}
        </View>
      </View>

      <DatePickerModal
        visible={picker === 'start'}
        value={startDate}
        title="Data início"
        onChange={setStartDate}
        onClose={() => setPicker(null)}
      />
      <DatePickerModal
        visible={picker === 'end'}
        value={endDate}
        title="Data fim"
        onChange={setEndDate}
        onClose={() => setPicker(null)}
      />

      <Field label="Aluno">
        <Select value={studentId} options={studentOptions} onChange={setStudentId} placeholder="Selecione" />
      </Field>

      <View style={cp.switchCard}>
        <View style={cp.switchCopy}>
          <Text style={cp.switchTitle}>Permitir download em PDF</Text>
          <Text style={cp.switchHint}>O resumo do programa poderá ser exportado em PDF.</Text>
        </View>
        <Switch
          value={allowPdf}
          onValueChange={setAllowPdf}
          accessibilityLabel="Permitir download em PDF"
          trackColor={{ false: '#2A2B30', true: '#E8112D' }}
          thumbColor="#FFFFFF"
        />
      </View>

      <View style={cp.switchCard}>
        <View style={cp.switchCopy}>
          <Text style={cp.switchTitle}>Apagar treinos após vencimento</Text>
          <Text style={cp.switchHint}>Esconde os treinos do aluno depois da data fim.</Text>
        </View>
        <Switch
          value={autoDelete}
          onValueChange={setAutoDelete}
          accessibilityLabel="Apagar treinos automaticamente após vencimento"
          trackColor={{ false: '#2A2B30', true: '#E8112D' }}
          thumbColor="#FFFFFF"
        />
      </View>

      {!!nameError && <Text style={cp.error}>{nameError}</Text>}
      {!!saveError && <Text accessibilityRole="alert" style={cp.saveError}>{saveError}</Text>}

      <Btn
        label={existing ? 'Salvar Programa' : 'Criar Programa'}
        icon={existing ? 'checkmark' : 'add'}
        full
        onPress={save}
        disabled={!!error}
        loading={saving}
      />
    </View>
  );
}

const cp = StyleSheet.create({
  scroll: { width: '100%' },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 20 },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 24, fontWeight: '700' },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 6 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.78 },
  dateStack: { gap: 12, marginTop: 16 },
  dateField: { minWidth: 0 },
  dateLabel: { color: '#8E8E93', fontFamily: F.bodyS, fontSize: 10, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 6 },
  dateButton: {
    minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 8, paddingHorizontal: 12, paddingVertical: 12,
  },
  dateButtonError: { borderColor: '#E8112D' },
  dateValue: { color: '#FFFFFF', fontFamily: F.body, fontSize: 14 },
  calendarIcon: { color: '#D1D5DB', fontSize: 17 },
  dateError: { color: '#E8112D', fontFamily: F.body, fontSize: 11, marginTop: 5 },
  saveError: { color: '#E8112D', fontFamily: F.body, fontSize: 13, marginBottom: 12 },
  switchCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 14, padding: 14, marginTop: 12,
  },
  switchCopy: { flex: 1, minWidth: 0 },
  switchTitle: { color: '#FFFFFF', fontFamily: F.bodyS, fontSize: 14 },
  switchHint: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, lineHeight: 17, marginTop: 4 },
  error: { color: '#E8112D', fontFamily: F.body, fontSize: 13, marginBottom: 12 },
});
