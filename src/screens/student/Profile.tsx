import React from 'react';
import {
  ActivityIndicator, Image, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F, initials } from '../../theme';
import { useBrandTheme } from '../../hooks/useBrandTheme';
import { Btn } from '../../components/ui';
import { useApp } from '../../state/appStore';
import { monthShort } from '../../domain/library';
import { signOut } from '../../data/auth';
import { toast } from '../../state/uiStore';

function dayStart(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function MetricCard({ value, label }: { value: string; label: string }) {
  return (
    <View style={sp.metricCard}>
      <Text style={sp.metricValue} numberOfLines={1}>{value}</Text>
      <Text style={sp.metricLabel} numberOfLines={2}>{label}</Text>
    </View>
  );
}

export default function StudentProfile() {
  const insets = useSafeAreaInsets();
  const { primary, secondary } = useBrandTheme();
  const {
    students, sessions, workouts, programs, settings, updateSettings,
    coach, activeStudentId, setStudentAvatar,
  } = useApp();
  const [sheet, setSheet] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [loggingOut, setLoggingOut] = React.useState(false);

  const student = students.find((s) => s.id === activeStudentId) ?? students[0];
  const mySessions = React.useMemo(
    () => (student ? sessions.filter((s) => s.studentId === student.id) : []),
    [sessions, student?.id],
  );
  const myWorkouts = React.useMemo(
    () => (student ? workouts.filter((w) => w.studentId === student.id || !!w.programId) : []),
    [workouts, student?.id],
  );

  const stats = React.useMemo(() => {
    const days = Array.from(new Set(mySessions.map((s) => dayStart(s.ts)))).sort((a, b) => a - b);
    let best = 0;
    let run = 0;
    let prev: number | null = null;
    days.forEach((day) => {
      run = prev != null && day - prev === 86400000 ? run + 1 : 1;
      best = Math.max(best, run);
      prev = day;
    });
    const volume = mySessions.reduce((sum, s) => sum + s.volume, 0);
    return {
      total: myWorkouts.length,
      volume: `${(volume / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} t`,
      streak: best,
      trainedDays: days.length,
    };
  }, [mySessions, myWorkouts]);

  const sinceLabel = React.useMemo(() => {
    if (!student?.since) return '—';
    const d = new Date(`${student.since}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '—';
    return `${String(d.getDate()).padStart(2, '0')} ${monthShort(d).toLowerCase()} ${d.getFullYear()}`;
  }, [student?.since]);

  const pickAvatar = async (source: 'camera' | 'library') => {
    setSheet(false);
    if (saving || !student) return;
    try {
      const permission = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        toast(source === 'camera' ? 'Autorize o uso da câmera para tirar a foto.' : 'Autorize o acesso às fotos para escolher sua imagem.', 'err');
        return;
      }
      const options = {
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1] as [number, number],
        quality: 0.85,
        exif: false,
      };
      const result = source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets?.[0]) return;

      setSaving(true);
      const optimized = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 512 } }],
        { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG },
      );
      await setStudentAvatar(student.id, optimized.uri);
      toast('Foto do perfil atualizada.', 'ok');
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível atualizar a foto.', 'err');
    } finally {
      setSaving(false);
    }
  };

  const logout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await signOut();
      toast('Você saiu da sua conta.', 'ok');
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível sair da conta.', 'err');
    } finally {
      setLoggingOut(false);
    }
  };

  const preferences: {
    key: keyof typeof settings;
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    { key: 'sound', label: 'Sons de execução', icon: 'volume-high-outline' },
    { key: 'haptics', label: 'Vibração ao finalizar série', icon: 'phone-portrait-outline' },
    { key: 'autoflow', label: 'Avanço automático dos timers', icon: 'play-forward-outline' },
    { key: 'keepAwake', label: 'Manter tela acesa no treino', icon: 'sunny-outline' },
  ];

  if (!student) {
    return (
      <View style={[sp.root, { backgroundColor: secondary }]}>
        <View style={[sp.header, { paddingTop: insets.top + 12 }]}>
          <Text style={sp.title}>Seu perfil</Text>
          <Text style={sp.subtitle}>Seu compromisso com você.</Text>
        </View>
        <View style={sp.missing}>
          <Text style={sp.missingLabel}>Não encontramos os dados do seu perfil. Saia e entre novamente ou peça ajuda ao seu personal.</Text>
          <Btn label={loggingOut ? 'Saindo...' : 'Sair da conta'} icon="log-out-outline" variant="danger" onPress={() => void logout()} disabled={loggingOut} />
        </View>
      </View>
    );
  }

  return (
    <View style={[sp.root, { backgroundColor: secondary }]}>
      <ScrollView contentContainerStyle={[sp.content, sp.contentBottom]}>
        <View style={[sp.header, { paddingTop: insets.top + 12 }]}>
          <Text style={sp.title}>Seu perfil</Text>
          <Text style={sp.subtitle}>Seu compromisso com você.</Text>
        </View>

        <View style={sp.identityCard}>
          <Pressable
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel="Alterar foto de perfil"
            style={({ pressed }) => [sp.avatarWrap, pressed && sp.pressed]}
          >
            {student.avatarUrl ? (
              <Image key={student.avatarUrl} source={{ uri: student.avatarUrl }} style={sp.avatar} resizeMode="cover" />
            ) : (
              <View style={[sp.avatar, sp.avatarFallback]}>
                <Text style={sp.initials}>{initials(student.name) || 'AL'}</Text>
              </View>
            )}
            {saving && (
              <View style={sp.avatarLoading}>
                <ActivityIndicator size="small" color="#FFFFFF" />
              </View>
            )}
            <View style={[sp.cameraBadge, { backgroundColor: primary }]}>
              <Ionicons name="camera-outline" size={12} color="#FFFFFF" />
            </View>
          </Pressable>

          <View style={sp.identityInfo}>
            <Text style={sp.name} numberOfLines={2}>{student.name}</Text>
            <Text style={sp.email} numberOfLines={1}>{student.email || 'E-mail não informado'}</Text>
            <Text style={sp.goal} numberOfLines={1}>Objetivo: {student.goal || 'Não informado'}</Text>
            <Text style={sp.link} numberOfLines={1}>
              Com {coach?.brandName || coach?.name || 'seu personal'} desde {sinceLabel}
            </Text>
          </View>
        </View>

        <View style={sp.metricGrid}>
          <MetricCard value={String(stats.total)} label="Treinos no total" />
          <MetricCard value={stats.volume} label="Volume acumulado" />
          <MetricCard value={`${stats.streak} dias`} label="Maior sequência" />
          <MetricCard value={String(stats.trainedDays)} label="Dias treinados" />
        </View>

        <Text style={sp.sectionTitle}>Preferências</Text>
        <View style={sp.prefList}>
          {preferences.map((item) => (
            <View key={String(item.key)} style={sp.prefCard}>
              <View style={sp.prefIcon}>
                <Ionicons name={item.icon} size={16} color="#8E8E93" />
              </View>
              <Text style={sp.prefLabel}>{item.label}</Text>
              <Switch
                value={!!settings[item.key]}
                onValueChange={(v) => { void updateSettings({ [item.key]: v }); }}
                trackColor={{ false: '#2A2B30', true: primary }}
                thumbColor="#FFFFFF"
                ios_backgroundColor="#2A2B30"
              />
            </View>
          ))}
        </View>

        <View style={sp.logoutCard}>
          <Text style={sp.logoutText}>Pronto por hoje? Você pode sair com segurança.</Text>
          <Btn
            label={loggingOut ? 'Saindo...' : 'Sair da conta'}
            icon="log-out-outline"
            variant="danger"
            full
            onPress={() => void logout()}
            disabled={loggingOut}
          />
        </View>
      </ScrollView>

      <Modal visible={sheet} transparent animationType="fade" onRequestClose={() => setSheet(false)}>
        <Pressable style={sp.scrim} onPress={() => setSheet(false)}>
          <Pressable style={sp.sheet} onPress={() => {}} accessibilityRole="alert">
            <Text style={sp.sheetTitle}>Foto do perfil</Text>
            <Pressable onPress={() => void pickAvatar('camera')} style={sp.sheetOption}>
              <Ionicons name="camera-outline" size={19} color="#D1D5DB" />
              <Text style={sp.sheetOptionLabel}>Tirar Foto</Text>
            </Pressable>
            <Pressable onPress={() => void pickAvatar('library')} style={sp.sheetOption}>
              <Ionicons name="images-outline" size={19} color="#D1D5DB" />
              <Text style={sp.sheetOptionLabel}>Escolher da Galeria</Text>
            </Pressable>
            <Pressable onPress={() => setSheet(false)} style={[sp.sheetOption, sp.sheetCancel]}>
              <Text style={[sp.sheetOptionLabel, sp.sheetCancelLabel]}>Cancelar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const sp = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0A0B0E' },
  content: { paddingHorizontal: 16 },
  contentBottom: { paddingBottom: 90 },
  header: { marginBottom: 24, paddingTop: 0 },
  title: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, fontWeight: '700', lineHeight: 30 },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  identityCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 20, marginBottom: 24,
  },
  avatarWrap: { width: 64, height: 64 },
  avatar: { width: 64, height: 64, borderRadius: 32 },
  avatarFallback: { backgroundColor: '#2A2B30', alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 20 },
  avatarLoading: {
    ...StyleSheet.absoluteFillObject, borderRadius: 32,
    backgroundColor: 'rgba(10,11,14,0.6)', alignItems: 'center', justifyContent: 'center',
  },
  cameraBadge: {
    position: 'absolute', right: -2, bottom: -2,
    width: 24, height: 24, borderRadius: 12,
    backgroundColor: '#E8112D', borderWidth: 2, borderColor: '#141519',
    alignItems: 'center', justifyContent: 'center',
  },
  identityInfo: { flex: 1, minWidth: 0 },
  name: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 18, fontWeight: '700' },
  email: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginTop: 4 },
  goal: { color: '#D1D5DB', fontFamily: F.body, fontSize: 12, marginTop: 4 },
  link: { color: '#6B7280', fontFamily: F.body, fontSize: 10, marginTop: 2 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginBottom: 24 },
  metricCard: {
    width: '48%', minHeight: 92, justifyContent: 'center',
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 16,
  },
  metricValue: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 24, fontWeight: '700' },
  metricLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 11, marginTop: 6 },
  sectionTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 18, fontWeight: '700', marginBottom: 12 },
  prefList: { gap: 12 },
  prefCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 14,
  },
  prefIcon: {
    width: 32, height: 32, borderRadius: 10, backgroundColor: '#2A2B30',
    alignItems: 'center', justifyContent: 'center',
  },
  prefLabel: { flex: 1, color: '#FFFFFF', fontFamily: F.body, fontSize: 14 },
  logoutCard: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 16, marginTop: 24,
  },
  logoutText: { color: '#8E8E93', fontFamily: F.body, fontSize: 13, marginBottom: 14 },
  missing: { flex: 1, padding: 20, justifyContent: 'center', gap: 16 },
  missingLabel: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, textAlign: 'center' },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,0.68)', justifyContent: 'flex-end', padding: 16 },
  sheet: {
    backgroundColor: '#1C1D22', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 16, padding: 12,
  },
  sheetTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 15, paddingHorizontal: 12, paddingBottom: 10 },
  sheetOption: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: 12, borderRadius: 10,
  },
  sheetOptionLabel: { color: '#FFFFFF', fontFamily: F.body, fontSize: 14 },
  sheetCancel: { justifyContent: 'center', marginTop: 6, borderTopWidth: 1, borderTopColor: '#2A2B30', borderRadius: 0 },
  sheetCancelLabel: { color: '#8E8E93' },
  pressed: { opacity: 0.82 },
});
