import React from 'react';
import { Pressable, StyleSheet, Switch, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { F } from '../theme';
import { closeModal, toast } from '../state/uiStore';
import { generateUUID, useApp } from '../state/appStore';
import { dKey } from '../domain/library';
import { DEFAULT_PROGRAM_SETTINGS, studentProfileId } from '../domain/programs';
import { Program } from '../domain/types';
import { WEB } from '../components/dashboard';
import { navigate } from '../navigationRef';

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

function dateLabel(value: Date): string {
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }).format(value);
}

export default function CreateProgramModalWeb({ id }: { id?: string }) {
  const { width } = useWindowDimensions();
  const isMobile = width < 640;
  const programs = useApp((state) => state.programs);
  const students = useApp((state) => state.students);
  const upsertProgram = useApp((state) => state.upsertProgram);
  const existing = id ? programs.find((program) => program.id === id) : undefined;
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
  const [startDate, setStartDate] = React.useState(initialStart);
  const [endDate, setEndDate] = React.useState(initialEnd);
  const [studentId, setStudentId] = React.useState(existing?.studentId ?? '');
  const [allowPdf, setAllowPdf] = React.useState(existing?.settings.allow_pdf_download ?? DEFAULT_PROGRAM_SETTINGS.allow_pdf_download);
  const [autoDelete, setAutoDelete] = React.useState(existing?.settings.auto_delete_expired ?? DEFAULT_PROGRAM_SETTINGS.auto_delete_expired);
  const [saving, setSaving] = React.useState(false);
  const [studentMenuOpen, setStudentMenuOpen] = React.useState(false);

  const nameError = !name.trim() ? 'Informe o nome do programa.' : null;
  const dateError = dKey(endDate) < dKey(startDate)
    ? 'A data fim deve ser igual ou posterior à data início.'
    : null;
  const error = nameError ?? dateError;

  const save = async () => {
    if (error || saving) return;
    setSaving(true);
    const program: Program = {
      id: existing?.id ?? generateUUID(),
      coachId: existing?.coachId ?? '',
      studentId: studentId || null,
      name: name.trim(),
      startDate: dKey(startDate),
      endDate: dKey(endDate),
      settings: { allow_pdf_download: allowPdf, auto_delete_expired: autoDelete },
      createdAt: existing?.createdAt ?? Date.now(),
    };
    try {
      await upsertProgram(program);
      toast(existing ? 'Programa atualizado.' : 'Programa criado.', 'ok');
      closeModal();
      navigate('ProgramDetail', { programId: program.id });
    } catch (saveError) {
      toast(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o programa.', 'err');
      setSaving(false);
    }
  };

  const studentOptions = [
    { value: '', label: 'Modelo (sem aluno)' },
    ...students.map((student) => ({ value: studentProfileId(student), label: student.name })),
  ];
  const currentStudent = studentOptions.find((option) => option.value === studentId)?.label ?? 'Selecione uma aluna';

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.heading}>
          <Text style={styles.kicker}>PROGRAMAS / CONFIGURAÇÃO</Text>
          <Text style={styles.title}>{existing ? 'Editar programa' : 'Novo programa'}</Text>
          <Text style={styles.subtitle}>Defina o período, a aluna e as regras de acesso aos treinos.</Text>
        </View>
        <Pressable
          onPress={closeModal}
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          style={({ hovered, pressed }: any) => [
            styles.closeButton,
            (hovered || pressed) && styles.closeButtonHover,
          ]}
        >
          <Ionicons name="close" size={18} color={WEB.muted} />
        </Pressable>
      </View>

      <View style={[styles.section, studentMenuOpen && styles.sectionDropdownOpen]}>
        <View style={styles.sectionHeading}>
          <View style={styles.sectionIcon}><Ionicons name="create-outline" size={15} color={WEB.redSoft} /></View>
          <Text style={styles.sectionTitle}>Informações do programa</Text>
        </View>

        <View style={styles.field}>
          <Text style={styles.label}>NOME DO PROGRAMA</Text>
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.currentTarget.value)}
            placeholder="Ex.: Hipertrofia — Fase 1"
            aria-label="Nome do programa"
            style={{
              width: '100%',
              height: 42,
              boxSizing: 'border-box',
              padding: '0 12px',
              color: WEB.text,
              backgroundColor: '#0A0B0E',
              border: `1px solid ${nameError ? WEB.red : WEB.border}`,
              borderRadius: 9,
              outline: 'none',
              fontFamily: 'Inter, sans-serif',
              fontSize: 13,
            }}
          />
          {nameError && <Text style={styles.fieldError}>{nameError}</Text>}
        </View>

        <View style={[styles.dateRow, isMobile && styles.dateRowMobile]}>
          <DateField
            label="DATA DE INÍCIO"
            value={startDate}
            onChange={setStartDate}
          />
          <DateField
            label="DATA DE TÉRMINO"
            value={endDate}
            error={!!dateError}
            onChange={setEndDate}
          />
        </View>
        {dateError && <Text style={styles.fieldError}>{dateError}</Text>}

        <View style={[styles.field, styles.studentField]}>
          <Text style={styles.label}>ALUNA VINCULADA</Text>
          <View style={[styles.studentSelect, studentMenuOpen && styles.studentSelectOpen]}>
            <Pressable
              onPress={() => setStudentMenuOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityState={{ expanded: studentMenuOpen }}
              style={styles.studentSelectButton}
            >
              <View style={styles.selectedStudentIcon}>
                <Ionicons name={studentId ? 'person' : 'people-outline'} size={14} color={WEB.muted} />
              </View>
              <Text style={styles.studentSelectText} numberOfLines={1}>{currentStudent}</Text>
              <Ionicons name={studentMenuOpen ? 'chevron-up' : 'chevron-down'} size={14} color={WEB.dim} />
            </Pressable>
            {studentMenuOpen && (
              <View style={styles.studentDropdown}>
                {studentOptions.map((option) => (
                  <Pressable
                    key={option.value || 'template'}
                    onPress={() => { setStudentId(option.value); setStudentMenuOpen(false); }}
                    style={({ hovered, pressed }: any) => [
                      styles.studentOption,
                      option.value === studentId && styles.studentOptionSelected,
                      (hovered || pressed) && styles.studentOptionHover,
                    ]}
                  >
                    <Text style={[styles.studentOptionText, option.value === studentId && styles.studentOptionTextSelected]}>
                      {option.label}
                    </Text>
                    {option.value === studentId && <Ionicons name="checkmark" size={14} color={WEB.redSoft} />}
                  </Pressable>
                ))}
              </View>
            )}
          </View>
          <Text style={styles.fieldHint}>Você também pode criar um modelo sem vincular a uma aluna.</Text>
        </View>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <View style={styles.sectionIcon}><Ionicons name="shield-checkmark-outline" size={15} color={WEB.redSoft} /></View>
          <Text style={styles.sectionTitle}>Regras e permissões</Text>
        </View>
        <View style={[styles.settingsGrid, isMobile && styles.settingsGridMobile]}>
          <SettingCard
            icon="document-text-outline"
            title="Download em PDF"
            description="Permite que a aluna exporte o resumo do programa."
            value={allowPdf}
            onChange={setAllowPdf}
            accessibilityLabel="Permitir download em PDF"
          />
          <SettingCard
            icon="time-outline"
            title="Remover após o vencimento"
            description="Remove os treinos vinculados quando o período terminar."
            value={autoDelete}
            onChange={setAutoDelete}
            accessibilityLabel="Apagar treinos automaticamente após vencimento"
          />
        </View>
      </View>

      <View style={[styles.footer, isMobile && styles.footerMobile]}>
        <Text style={styles.footerHint}>
          {existing ? `Criado em ${new Intl.DateTimeFormat('pt-BR').format(existing.createdAt)}` : 'As datas podem ser ajustadas depois.'}
        </Text>
        <View style={[styles.footerActions, isMobile && styles.footerActionsMobile]}>
          <Pressable
            onPress={closeModal}
            accessibilityRole="button"
            style={({ hovered, pressed }: any) => [
              styles.cancelButton,
              (hovered || pressed) && styles.cancelButtonHover,
            ]}
          >
            <Text style={styles.cancelText}>Cancelar</Text>
          </Pressable>
          <Pressable
            onPress={() => { void save(); }}
            disabled={!!error || saving}
            accessibilityRole="button"
            accessibilityState={{ disabled: !!error || saving, busy: saving }}
            style={({ hovered, pressed }: any) => [
              styles.saveButton,
              (hovered || pressed) && !error && !saving && styles.saveButtonHover,
              (!!error || saving) && styles.saveButtonDisabled,
            ]}
          >
            <Ionicons name={existing ? 'checkmark' : 'add'} size={16} color="#FFFFFF" />
            <Text style={styles.saveButtonText}>
              {saving ? 'Salvando...' : existing ? 'Salvar alterações' : 'Criar programa'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

function DateField({ label, value, onChange, error = false }: {
  label: string;
  value: Date;
  onChange: (date: Date) => void;
  error?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.dateInputWrap, error && styles.dateInputError]}>
        <Ionicons name="calendar-outline" size={15} color={WEB.dim} />
        <input
          type="date"
          value={dKey(value)}
          onChange={(event) => {
            const date = dateFromISO(event.currentTarget.value);
            if (date) onChange(date);
          }}
          aria-label={label}
          style={{
            width: '100%',
            minWidth: 0,
            height: 40,
            color: WEB.text,
            colorScheme: 'dark',
            backgroundColor: 'transparent',
            border: 0,
            outline: 'none',
            fontFamily: 'Inter, sans-serif',
            fontSize: 12,
          }}
        />
      </View>
      <Text style={styles.dateCaption}>{dateLabel(value)}</Text>
    </View>
  );
}

function SettingCard({ icon, title, description, value, onChange, accessibilityLabel }: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
  accessibilityLabel: string;
}) {
  return (
    <View style={styles.settingCard}>
      <View style={styles.settingIcon}><Ionicons name={icon} size={16} color={WEB.redSoft} /></View>
      <View style={styles.settingCopy}>
        <Text style={styles.settingTitle}>{title}</Text>
        <Text style={styles.settingDescription}>{description}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        accessibilityLabel={accessibilityLabel}
        trackColor={{ false: '#2A2D35', true: WEB.red }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: '100%', gap: 14 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, marginBottom: 2 },
  heading: { flex: 1, minWidth: 0 },
  kicker: { color: WEB.redSoft, fontFamily: F.bodyB, fontSize: 8.5, letterSpacing: 1.1, marginBottom: 5 },
  title: { color: WEB.text, fontFamily: F.disp, fontSize: 20, fontWeight: '700' },
  subtitle: { color: WEB.muted, fontFamily: F.body, fontSize: 10, lineHeight: 15, marginTop: 5 },
  closeButton: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0A0B0E', borderWidth: 1, borderColor: WEB.border, borderRadius: 9 },
  closeButtonHover: { backgroundColor: '#20242C' },
  section: { padding: 15, backgroundColor: '#0F1115', borderWidth: 1, borderColor: WEB.border, borderRadius: 11 },
  sectionDropdownOpen: { position: 'relative', zIndex: 40, elevation: 40 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 14 },
  sectionIcon: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(225, 29, 72, 0.12)', borderRadius: 8 },
  sectionTitle: { color: WEB.text, fontFamily: F.bodyB, fontSize: 11 },
  field: { flex: 1, minWidth: 0 },
  label: { color: WEB.dim, fontFamily: F.bodyB, fontSize: 8, letterSpacing: 0.9, marginBottom: 6 },
  fieldError: { color: WEB.redSoft, fontFamily: F.body, fontSize: 9, marginTop: 5 },
  fieldHint: { color: WEB.dim, fontFamily: F.body, fontSize: 8.5, marginTop: 6 },
  dateRow: { flexDirection: 'row', gap: 12, marginTop: 13 },
  dateRowMobile: { flexDirection: 'column' },
  dateInputWrap: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10, backgroundColor: '#0A0B0E', borderWidth: 1, borderColor: WEB.border, borderRadius: 9 },
  dateInputError: { borderColor: WEB.red },
  dateCaption: { color: WEB.dim, fontFamily: F.body, fontSize: 8.5, marginTop: 5 },
  studentField: { marginTop: 13 },
  studentSelect: { position: 'relative', zIndex: 2 },
  studentSelectOpen: { zIndex: 30 },
  studentSelectButton: { minHeight: 42, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 10, backgroundColor: '#0A0B0E', borderWidth: 1, borderColor: WEB.border, borderRadius: 9 },
  selectedStudentIcon: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: '#1C1F26', borderRadius: 7 },
  studentSelectText: { flex: 1, color: WEB.text, fontFamily: F.body, fontSize: 10 },
  studentDropdown: { position: 'absolute', top: 46, left: 0, right: 0, zIndex: 100, elevation: 100, maxHeight: 220, overflow: 'scroll', padding: 4, backgroundColor: '#171A20', borderWidth: 1, borderColor: '#30343E', borderRadius: 9, boxShadow: '0 12px 28px rgba(0,0,0,0.35)' } as any,
  studentOption: { minHeight: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, paddingHorizontal: 9, borderRadius: 6 },
  studentOptionSelected: { backgroundColor: 'rgba(225, 29, 72, 0.1)' },
  studentOptionHover: { backgroundColor: '#20242C' },
  studentOptionText: { color: WEB.muted, fontFamily: F.body, fontSize: 9.5 },
  studentOptionTextSelected: { color: WEB.redSoft, fontFamily: F.bodyB },
  settingsGrid: { flexDirection: 'row', gap: 10 },
  settingsGridMobile: { flexDirection: 'column' },
  settingCard: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 9, padding: 11, backgroundColor: '#13151A', borderWidth: 1, borderColor: WEB.border, borderRadius: 9 },
  settingIcon: { width: 29, height: 29, alignItems: 'center', justifyContent: 'center', backgroundColor: '#20232B', borderRadius: 8 },
  settingCopy: { flex: 1, minWidth: 0 },
  settingTitle: { color: WEB.text, fontFamily: F.bodyB, fontSize: 9.5 },
  settingDescription: { color: WEB.muted, fontFamily: F.body, fontSize: 8, lineHeight: 12, marginTop: 3 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingTop: 3 },
  footerMobile: { flexDirection: 'column', alignItems: 'stretch' },
  footerHint: { color: WEB.dim, fontFamily: F.body, fontSize: 8.5 },
  footerActions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  footerActionsMobile: { width: '100%' },
  cancelButton: { minHeight: 38, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, borderRadius: 8 },
  cancelButtonHover: { backgroundColor: '#1A1D24' },
  cancelText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 9.5 },
  saveButton: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, paddingHorizontal: 15, backgroundColor: WEB.red, borderRadius: 9 },
  saveButtonHover: { backgroundColor: '#BE123C' },
  saveButtonDisabled: { opacity: 0.45 },
  saveButtonText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 9.5 },
});
