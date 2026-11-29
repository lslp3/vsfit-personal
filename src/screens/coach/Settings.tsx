import React from 'react';
import { Image, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as FileSystem from 'expo-file-system';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { F, S, initials } from '../../theme';
import { useApp } from '../../state/appStore';
import { DATA_MODE } from '../../data/client';
import { Screen } from '../../components/ui';
import { openModal, toast } from '../../state/uiStore';
import { signOut } from '../../data/auth';
import { SUBSCRIPTION_LIMITS, SUBSCRIPTION_PLANS, formatBRL, isUnlimitedStudents } from '../../domain/subscriptions';

const AVATAR_FILE = () => FileSystem.documentDirectory
  ? `${FileSystem.documentDirectory}coach-avatar.jpg`
  : null;

type PreferenceIcon = keyof typeof Ionicons.glyphMap;

export default function Settings() {
  const { coach, students, settings, updateSettings, updateCoach } = useApp();
  const coachAvatarUri = useApp((s) => s.coachAvatarUri);
  const setCoachAvatar = useApp((s) => s.setCoachAvatar);
  const insets = useSafeAreaInsets();
  const [name, setName] = React.useState(coach.name);
  const [email, setEmail] = React.useState(coach.email);
  const [cref, setCref] = React.useState(coach.cref);
  const [avatarSaving, setAvatarSaving] = React.useState(false);

  const tier = coach.subscriptionTier ?? 'free';
  const plan = SUBSCRIPTION_PLANS.find((item) => item.tier === tier) ?? SUBSCRIPTION_PLANS[0];
  const studentLimit = SUBSCRIPTION_LIMITS[tier];
  const planPrice = tier === 'free' ? 'Grátis' : `${formatBRL(plan.monthlyPrice)} / mês`;
  const planValidity = coach.subscriptionExpiresAt
    ? `Válido até ${new Date(coach.subscriptionExpiresAt).toLocaleDateString('pt-BR')}`
    : 'Sem data de expiração';

  const activeCount = students.filter((student) => student.status === 'ativo').length;
  const limitText = isUnlimitedStudents(studentLimit)
    ? `${activeCount} alunos • ilimitados`
    : `${activeCount} de ${studentLimit} alunos`;
  const usage = isUnlimitedStudents(studentLimit)
    ? 0
    : Math.max(0, Math.min(100, Math.round((activeCount / studentLimit) * 100)));
  const usageFill = React.useMemo(
    () => StyleSheet.create({ fill: { width: `${usage}%` } }).fill,
    [usage],
  );

  const preferences: { key: string; label: string; icon: PreferenceIcon; value: boolean; onChange: (v: boolean) => void }[] = [
    { key: 'sound', label: 'Sons e bipes do timer', icon: 'volume-high-outline', value: settings.sound, onChange: (v) => updateSettings({ sound: v }) },
    { key: 'haptics', label: 'Vibração ao trocar de fase', icon: 'phone-portrait-outline', value: settings.haptics, onChange: (v) => updateSettings({ haptics: v }) },
    { key: 'autoflow', label: 'Auto-avançar ao fim dos timers', icon: 'play-forward-outline', value: settings.autoflow, onChange: (v) => updateSettings({ autoflow: v }) },
    { key: 'keepAwake', label: 'Manter tela acesa durante o treino', icon: 'sunny-outline', value: settings.keepAwake, onChange: (v) => updateSettings({ keepAwake: v }) },
  ];

  const pickAvatar = async () => {
    if (avatarSaving) return;
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        toast('Autorize o acesso às fotos para escolher sua imagem.', 'err');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        exif: false,
      });
      if (result.canceled || !result.assets?.[0]) return;

      setAvatarSaving(true);
      const optimized = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 512 } }],
        { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG },
      );
      await setCoachAvatar(optimized.uri);
      toast('Foto do perfil atualizada.', 'ok');
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível atualizar a foto.', 'err');
    } finally {
      setAvatarSaving(false);
    }
  };

  const removeAvatar = async () => {
    if (avatarSaving) return;
    try {
      setAvatarSaving(true);
      await setCoachAvatar(null);
      // Remove tambem o arquivo legado do modo demo.
      const destination = AVATAR_FILE();
      if (destination) await FileSystem.deleteAsync(destination, { idempotent: true }).catch(() => {});
      toast('Foto do perfil removida.', 'info');
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível remover a foto.', 'err');
    } finally {
      setAvatarSaving(false);
    }
  };

  const saveProfile = () => {
    updateCoach({ name, email, cref });
    toast('Perfil atualizado.', 'ok');
  };

  const doLogout = async () => {
    try {
      await signOut();
      toast('Desconectado com sucesso.', 'ok');
    } catch (e: any) {
      toast(e.message || 'Erro ao sair.', 'err');
    }
  };

  return (
    <Screen padTop={insets.top + S.sm} floatingTabs>
      <Text style={ss.title}>Ajustes</Text>
      <Text style={ss.subtitle}>Sua conta. Seu jeito de treinar.</Text>

      <View style={ss.card}>
        <View style={ss.photoRow}>
          <Pressable
            onPress={pickAvatar}
            disabled={avatarSaving}
            accessibilityRole="button"
            accessibilityLabel={coachAvatarUri ? 'Alterar foto do perfil' : 'Adicionar foto do perfil'}
            style={({ pressed }) => [ss.avatarButton, pressed && ss.pressed]}
          >
            <View style={ss.avatarPreview}>
              {coachAvatarUri ? (
                <Image key={coachAvatarUri} source={{ uri: coachAvatarUri }} style={ss.avatarImage} />
              ) : (
                <Text style={ss.avatarInitials}>{initials(name)}</Text>
              )}
            </View>
            <View style={ss.avatarBadge}>
              <Ionicons name="camera" size={12} color="#FFFFFF" />
            </View>
          </Pressable>

          <View style={ss.photoCopy}>
            <Text style={ss.photoTitle}>Foto do perfil</Text>
            <Text style={ss.photoHint}>
              Sua foto aparece no perfil e no início do app.
            </Text>
            <View style={ss.photoActions}>
              <Pressable onPress={pickAvatar} disabled={avatarSaving} hitSlop={6}>
                <Text style={ss.photoAction}>
                  {avatarSaving ? 'Salvando...' : coachAvatarUri ? 'Alterar foto' : 'Adicionar foto'}
                </Text>
              </Pressable>
              {coachAvatarUri ? (
                <Pressable onPress={removeAvatar} hitSlop={6}>
                  <Text style={ss.photoRemove}>Remover</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </View>

        <TextInput
          value={name}
          onChangeText={setName}
          accessibilityLabel="Nome do personal"
          style={ss.nameInput}
        />
        <TextInput
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          accessibilityLabel="E-mail do personal"
          style={ss.emailInput}
        />

        <View style={ss.fieldBlock}>
          <Text style={ss.fieldLabel}>CREF</Text>
          <TextInput
            value={cref}
            onChangeText={setCref}
            accessibilityLabel="CREF"
            style={ss.crefInput}
          />
        </View>

        <View style={ss.cardActions}>
          <Pressable
            onPress={saveProfile}
            accessibilityRole="button"
            style={({ pressed }) => [ss.saveButton, pressed && ss.pressed]}
          >
            <Text style={ss.saveButtonLabel}>Salvar perfil</Text>
          </Pressable>
          {DATA_MODE === 'supabase' && (
            <Pressable
              onPress={doLogout}
              accessibilityRole="button"
              hitSlop={8}
              style={({ pressed }) => [ss.logoutLink, pressed && ss.pressed]}
            >
              <Text style={ss.logoutLabel}>Sair</Text>
            </Pressable>
          )}
        </View>
      </View>

      <View style={ss.card}>
        <View style={ss.planBadge}>
          <Text style={ss.planBadgeLabel}>{plan.name}</Text>
        </View>
        <Text style={ss.planPrice}>{planPrice}</Text>
        <Text style={ss.planRenewal}>{planValidity}</Text>

        <View style={ss.usageBlock}>
          <Text style={ss.usageLabel}>{limitText}</Text>
          <View style={ss.usageTrack}>
            <View style={[ss.usageFill, usageFill]} />
          </View>
        </View>

        <View style={ss.benefits}>
          {plan.benefits.map((benefit) => (
            <View key={benefit} style={ss.benefitRow}>
              <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
              <Text style={ss.benefitText}>{benefit}</Text>
            </View>
          ))}
        </View>

        <Pressable
          onPress={() => openModal({ type: 'plans' })}
          accessibilityRole="button"
          style={({ pressed }) => [ss.manageButton, pressed && ss.pressed]}
        >
          <Text style={ss.manageButtonLabel}>Gerenciar assinatura</Text>
        </Pressable>
      </View>

      <Text style={ss.sectionTitle}>Execução</Text>
      <View style={ss.preferences}>
        {preferences.map((item) => (
          <View key={item.key} style={ss.preferenceRow}>
            <Ionicons name={item.icon} size={18} color="#8E8E93" />
            <Text style={ss.preferenceLabel}>{item.label}</Text>
            <Switch
              value={item.value}
              onValueChange={item.onChange}
              trackColor={{ false: '#2A2B30', true: '#E8112D' }}
              thumbColor="#FFFFFF"
              ios_backgroundColor="#2A2B30"
            />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const ss = StyleSheet.create({
  title: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 24,
    fontWeight: '700',
  },
  subtitle: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 14,
    marginTop: 4,
  },
  card: {
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 16,
    padding: 16,
    marginTop: 14,
  },
  photoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  avatarButton: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center' },
  avatarPreview: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 68, height: 68, borderRadius: 34 },
  avatarInitials: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 22,
    fontWeight: '700',
  },
  avatarBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#141519',
  },
  photoCopy: { flex: 1, minWidth: 0 },
  photoTitle: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 15,
    fontWeight: '700',
  },
  photoHint: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 3,
  },
  photoActions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 6 },
  photoAction: {
    color: '#E8112D',
    fontFamily: F.bodyS,
    fontSize: 13,
    fontWeight: '600',
  },
  photoRemove: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
  },
  nameInput: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 20,
    fontWeight: '700',
    padding: 0,
  },
  emailInput: {
    color: '#D1D5DB',
    fontFamily: F.body,
    fontSize: 14,
    padding: 0,
    marginTop: 4,
  },
  fieldBlock: { marginTop: 12 },
  fieldLabel: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
    marginBottom: 6,
  },
  crefInput: {
    backgroundColor: '#0A0B0E',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 8,
    padding: 10,
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 14,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
  },
  saveButton: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2A2B30',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveButtonLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyS,
    fontSize: 14,
  },
  logoutLink: {
    width: 112,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutLabel: {
    color: '#E8112D',
    fontFamily: F.bodyS,
    fontSize: 14,
  },
  planBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
    backgroundColor: 'rgba(232, 17, 45, 0.15)',
  },
  planBadgeLabel: {
    color: '#E8112D',
    fontFamily: F.bodyB,
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  planPrice: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 24,
    fontWeight: '700',
    marginTop: 8,
  },
  planRenewal: {
    color: '#8E8E93',
    fontFamily: F.body,
    fontSize: 12,
    marginTop: 4,
  },
  usageBlock: { marginTop: 12 },
  usageLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 12,
    fontWeight: '700',
  },
  usageTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#2A2B30',
    marginTop: 6,
    overflow: 'hidden',
  },
  usageFill: {
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E8112D',
  },
  benefits: { gap: 6, marginTop: 12 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  benefitText: {
    color: '#D1D5DB',
    fontFamily: F.body,
    fontSize: 12,
  },
  manageButton: {
    height: 44,
    borderRadius: 8,
    backgroundColor: '#E8112D',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  manageButtonLabel: {
    color: '#FFFFFF',
    fontFamily: F.bodyB,
    fontSize: 14,
    fontWeight: '700',
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontFamily: F.disp,
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 8,
    marginTop: 6,
  },
  preferences: { gap: 6 },
  preferenceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#141519',
    borderWidth: 1,
    borderColor: '#2A2B30',
    borderRadius: 12,
    padding: 12,
  },
  preferenceLabel: {
    color: '#FFFFFF',
    fontFamily: F.body,
    fontSize: 14,
    flex: 1,
  },
  pressed: { opacity: 0.82 },
});
