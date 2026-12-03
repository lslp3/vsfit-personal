import React from 'react';
import {
  Image, Platform, Pressable, StyleSheet, Text, TextInput, View, useWindowDimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImageManipulator from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { F } from '../../theme';
import { useApp } from '../../state/appStore';
import { DATA_MODE } from '../../data/client';
import { seedData } from '../../data/seed';
import { replaceLocalDemoData } from '../../data/local';
import { openModal, toast } from '../../state/uiStore';
import { signOut } from '../../data/auth';
import { SUBSCRIPTION_LIMITS, SUBSCRIPTION_PLANS, formatBRL, isUnlimitedStudents } from '../../domain/subscriptions';
import { Screen } from '../../components/ui';
import { Topbar } from '../../components/Topbar';
import { WEB } from '../../components/dashboard';
import { initials } from '../../theme';

type PreferenceKey = 'sound' | 'autoflow' | 'keepAwake';

function Toggle({ value, label, onChange }: { value: boolean; label: string; onChange: () => void }) {
  return (
    <Pressable
      onPress={onChange}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      style={({ pressed }: any) => [styles.toggle, value && styles.toggleOn, pressed && styles.togglePressed]}
    >
      <View style={[styles.toggleKnob, value && styles.toggleKnobOn]} />
    </Pressable>
  );
}

function Field({
  label, value, onChangeText, placeholder, email, onFocus, onBlur, focused,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  email?: boolean;
  onFocus: () => void;
  onBlur: () => void;
  focused: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={WEB.dim}
        autoCapitalize={email ? 'none' : 'words'}
        keyboardType={email ? 'email-address' : 'default'}
        accessibilityLabel={label}
        onFocus={onFocus}
        onBlur={onBlur}
        style={[styles.input, focused && styles.inputFocused]}
      />
    </View>
  );
}

export default function SettingsWeb() {
  const { width } = useWindowDimensions();
  const isWide = width >= 960;
  const {
    coach, students, settings, updateSettings, updateCoach, mode, programs, workouts,
    sessions, progressMeasurements, progressPhotos, messages,
  } = useApp();
  const coachAvatarUri = useApp((state) => state.coachAvatarUri);
  const [name, setName] = React.useState(coach.name);
  const [email, setEmail] = React.useState(coach.email);
  const [cref, setCref] = React.useState(coach.cref);
  const [focusedField, setFocusedField] = React.useState<string | null>(null);
  const [demoAction, setDemoAction] = React.useState<'load' | 'reset' | null>(null);
  const [brandName, setBrandName] = React.useState(coach.brandName ?? '');
  const [brandPrimaryColor, setBrandPrimaryColor] = React.useState(coach.brandPrimaryColor ?? '');
  const [brandSecondaryColor, setBrandSecondaryColor] = React.useState(coach.brandSecondaryColor ?? '');
  const [brandLogoSaving, setBrandLogoSaving] = React.useState(false);

  React.useEffect(() => {
    setName(coach.name);
    setEmail(coach.email);
    setCref(coach.cref);
  }, [coach.name, coach.email, coach.cref]);

  const tier = coach.subscriptionTier ?? (mode === 'demo' ? 'pro' : 'free');
  const canCustomizeBrand = coach.subscriptionTier === 'premium';
  const plan = SUBSCRIPTION_PLANS.find((item) => item.tier === tier) ?? SUBSCRIPTION_PLANS[0];
  const studentLimit = SUBSCRIPTION_LIMITS[tier];
  const studentCount = students.length;
  const limitLabel = isUnlimitedStudents(studentLimit)
    ? `${studentCount} alunos cadastrados · ilimitados`
    : `${studentCount} de ${studentLimit} vagas ocupadas`;
  const usage = isUnlimitedStudents(studentLimit)
    ? 100
    : Math.max(0, Math.min(100, Math.round((studentCount / studentLimit) * 100)));
  const planValidity = coach.subscriptionExpiresAt
    ? `Válido até ${new Date(coach.subscriptionExpiresAt).toLocaleDateString('pt-BR')}`
    : mode === 'demo' ? 'Plano ativo na demonstração' : 'Sem data de expiração';

  const preferences: { key: PreferenceKey; title: string; description: string; value: boolean }[] = [
    { key: 'sound', title: 'Sons de execução', description: 'Sinais sonoros durante as fases', value: settings.sound },
    { key: 'autoflow', title: 'Avançar automaticamente', description: 'Siga para a próxima fase sem interromper', value: settings.autoflow },
    { key: 'keepAwake', title: 'Manter tela acesa', description: 'Evite pausas na visualização do treino', value: settings.keepAwake },
  ];

  const saveProfile = async () => {
    try {
      await updateCoach({ name: name.trim(), email: email.trim(), cref: cref.trim() });
      toast('Perfil atualizado.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível salvar o perfil.', 'err');
    }
  };

  const pickBrandLogo = async () => {
    if (brandLogoSaving || !canCustomizeBrand) return;
    try {
      if (Platform.OS !== 'web') {
        const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permission.granted) {
          toast('Autorize o acesso às fotos para escolher o logo.', 'err');
          return;
        }
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Images,
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.85,
        exif: false,
      });
      if (result.canceled || !result.assets?.[0]) return;

      setBrandLogoSaving(true);
      const optimized = await ImageManipulator.manipulateAsync(
        result.assets[0].uri,
        [{ resize: { width: 1024 } }],
        { compress: 0.82, format: ImageManipulator.SaveFormat.JPEG },
      );
      await useApp.getState().uploadBrandLogo(optimized.uri, 'image/jpeg');
      toast('Logo da marca atualizado.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível atualizar o logo.', 'err');
    } finally {
      setBrandLogoSaving(false);
    }
  };

  const saveBranding = async () => {
    const colorPattern = /^#[\da-f]{6}$/i;
    if (brandPrimaryColor && !colorPattern.test(brandPrimaryColor.trim())) {
      toast('Informe a cor principal em hexadecimal, como #E11D48.', 'err');
      return;
    }
    if (brandSecondaryColor && !colorPattern.test(brandSecondaryColor.trim())) {
      toast('Informe a cor de fundo em hexadecimal, como #0A0B0E.', 'err');
      return;
    }
    try {
      await updateCoach({
        brandName: brandName.trim() || null,
        brandPrimaryColor: brandPrimaryColor.trim() || null,
        brandSecondaryColor: brandSecondaryColor.trim() || null,
      });
      toast('Identidade visual atualizada.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível salvar a identidade visual.', 'err');
    }
  };

  const exportData = () => {
    try {
      const payload = {
        exportedAt: new Date().toISOString(),
        version: 1,
        data: { coach, students, programs, workouts, sessions, progressMeasurements, progressPhotos, messages, settings },
      };
      const file = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = `vsfit-backup-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      toast('Arquivo JSON exportado.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível exportar os dados.', 'err');
    }
  };

  const replaceDemo = async (action: 'load' | 'reset') => {
    if (mode !== 'demo') {
      toast('Esta ação está disponível somente na demonstração local.', 'info');
      return;
    }
    const message = action === 'load'
      ? 'Os dados atuais serão substituídos pelos dados de exemplo. Seu perfil e suas preferências serão preservados. Deseja continuar?'
      : 'Todos os dados locais, incluindo perfil e preferências, serão substituídos pela demonstração original. Deseja continuar?';
    if (!window.confirm(message)) return;

    setDemoAction(action);
    try {
      const current = useApp.getState();
      const example = seedData();
      const next = action === 'load'
        ? { ...example, coach: current.coach, settings: current.settings }
        : example;
      await replaceLocalDemoData(next);
      if (action === 'reset') await current.setCoachAvatar(null);
      await useApp.getState().bootstrap();
      const bootstrapError = useApp.getState().error;
      if (bootstrapError) throw new Error(bootstrapError);
      toast(action === 'load' ? 'Dados de exemplo carregados.' : 'Demonstração redefinida.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Não foi possível atualizar a demonstração.', 'err');
    } finally {
      setDemoAction(null);
    }
  };

  const doLogout = async () => {
    try {
      await signOut();
      toast('Desconectado com sucesso.', 'ok');
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Erro ao sair.', 'err');
    }
  };

  return (
    <View style={styles.root}>
      <Screen pad={false}>
        <SafeAreaView style={styles.safeArea} edges={['top']}>
          <View style={[styles.content, { paddingHorizontal: width >= 768 ? 32 : 16 }]}>
            <Topbar current="Ajustes" />

            <View style={styles.pageHeader}>
              <Text style={styles.kicker}>CONTA E PREFERÊNCIAS</Text>
              <Text style={styles.pageTitle}>Sua conta. Seu jeito de treinar.</Text>
              <Text style={styles.pageSubtitle}>Mantenha seus dados e preferências sempre em dia.</Text>
            </View>

            <View style={[styles.columns, !isWide && styles.columnsStack]}>
              <View style={[styles.primaryColumn, !isWide && styles.fullColumn]}>
                <View style={styles.card}>
                  <View style={styles.cardHeading}>
                    <View>
                      <Text style={styles.cardTitle}>Perfil profissional</Text>
                      <Text style={styles.cardSubtitle}>As informações que acompanham sua prescrição.</Text>
                    </View>
                    {coachAvatarUri ? (
                      <View style={styles.avatar}>
                        <Image source={{ uri: coachAvatarUri }} style={styles.avatarImage} />
                      </View>
                    ) : (
                      <View style={styles.avatar}>
                        <Text style={styles.avatarText}>{initials(coach.name)}</Text>
                      </View>
                    )}
                  </View>

                  <View style={[styles.fieldsRow, width < 600 && styles.fieldsStack]}>
                    <Field
                      label="Nome completo"
                      value={name}
                      onChangeText={setName}
                      placeholder="Seu nome"
                      onFocus={() => setFocusedField('name')}
                      onBlur={() => setFocusedField(null)}
                      focused={focusedField === 'name'}
                    />
                    <Field
                      label="E-mail"
                      value={email}
                      onChangeText={setEmail}
                      placeholder="voce@exemplo.com"
                      email
                      onFocus={() => setFocusedField('email')}
                      onBlur={() => setFocusedField(null)}
                      focused={focusedField === 'email'}
                    />
                  </View>

                  <View style={[styles.fieldsRow, width < 600 && styles.fieldsStack]}>
                    <Field
                      label="CREF"
                      value={cref}
                      onChangeText={setCref}
                      placeholder="000000-G/UF"
                      onFocus={() => setFocusedField('cref')}
                      onBlur={() => setFocusedField(null)}
                      focused={focusedField === 'cref'}
                    />
                    {width >= 600 ? <View style={styles.field} /> : null}
                  </View>

                  <View style={styles.saveRow}>
                    <Pressable
                      onPress={() => { void saveProfile(); }}
                      accessibilityRole="button"
                      style={({ pressed, hovered }: any) => [
                        styles.primaryButton,
                        (pressed || hovered) && styles.primaryButtonHover,
                      ]}
                    >
                      <Text style={styles.primaryButtonText}>Salvar perfil</Text>
                    </Pressable>
                    <Text style={styles.privacyNote}>Suas informações estão protegidas.</Text>
                  </View>
                </View>

                <View style={styles.card}>
                  <View style={styles.cardHeading}>
                    <View>
                      <Text style={styles.cardTitle}>Experiência de treino</Text>
                      <Text style={styles.cardSubtitle}>Defina como os treinos são conduzidos.</Text>
                    </View>
                    <Ionicons name="options-outline" size={18} color={WEB.dim} />
                  </View>
                  <View style={styles.preferences}>
                    {preferences.map((item, index) => (
                      <View key={item.key} style={[styles.preferenceRow, index > 0 && styles.preferenceDivider]}>
                        <View style={styles.preferenceCopy}>
                          <Text style={styles.preferenceTitle}>{item.title}</Text>
                          <Text style={styles.preferenceDescription}>{item.description}</Text>
                        </View>
                        <Toggle
                          label={item.title}
                          value={item.value}
                          onChange={() => { void updateSettings({ [item.key]: !item.value }); }}
                        />
                      </View>
                    ))}
                  </View>
                </View>
              </View>

              <View style={[styles.sideColumn, !isWide && styles.fullColumn]}>
                <View style={styles.card}>
                  <View style={styles.planEyebrow}>
                    <Text style={styles.planEyebrowText}>SEU PLANO</Text>
                    <View style={styles.planBadge}>
                      <Text style={styles.planBadgeText}>{plan.name.toUpperCase()}</Text>
                    </View>
                  </View>
                  <Text style={styles.planName}>VSFIT {plan.name}</Text>
                  <Text style={styles.planPrice}>
                    {tier === 'free' ? 'Grátis' : `${formatBRL(plan.monthlyPrice)} / mês`}
                  </Text>
                  <Text style={styles.planValidity}>{planValidity}</Text>

                  <View style={styles.usageBlock}>
                    <Text style={styles.usageLabel}>{limitLabel}</Text>
                    <View style={styles.usageTrack}>
                      <View style={[styles.usageFill, { width: `${usage}%` }]} />
                    </View>
                  </View>

                  <View style={styles.benefits}>
                    {plan.benefits.slice(0, 3).map((benefit) => (
                      <View key={benefit} style={styles.benefitRow}>
                        <Ionicons name="checkmark" size={13} color={WEB.muted} />
                        <Text style={styles.benefitText}>{benefit}</Text>
                      </View>
                    ))}
                  </View>

                  <Pressable
                    onPress={() => openModal({ type: 'plans' })}
                    accessibilityRole="button"
                    style={({ pressed, hovered }: any) => [
                      styles.secondaryButton,
                      (pressed || hovered) && styles.secondaryButtonHover,
                    ]}
                  >
                    <Text style={styles.secondaryButtonText}>Gerenciar assinatura</Text>
                  </Pressable>
                </View>

                <View style={styles.card}>
                  <View style={styles.cardHeading}>
                    <View>
                      <Text style={styles.cardTitle}>Seus dados</Text>
                      <Text style={styles.cardSubtitle}>Controle e portabilidade.</Text>
                    </View>
                    <Ionicons name="shield-checkmark-outline" size={18} color={WEB.dim} />
                  </View>

                  <Pressable
                    onPress={exportData}
                    accessibilityRole="button"
                    style={({ pressed, hovered }: any) => [
                      styles.secondaryButton,
                      (pressed || hovered) && styles.secondaryButtonHover,
                    ]}
                  >
                    <Ionicons name="download-outline" size={15} color={WEB.muted} />
                    <Text style={styles.secondaryButtonText}>Exportar dados em JSON</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { void replaceDemo('load'); }}
                    disabled={demoAction !== null || mode !== 'demo'}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: demoAction !== null || mode !== 'demo' }}
                    style={({ pressed, hovered }: any) => [
                      styles.secondaryButton,
                      (pressed || hovered) && styles.secondaryButtonHover,
                      (demoAction !== null || mode !== 'demo') && styles.disabledButton,
                    ]}
                  >
                    <Ionicons name={demoAction === 'load' ? 'hourglass-outline' : 'sparkles-outline'} size={15} color={WEB.muted} />
                    <Text style={styles.secondaryButtonText}>
                      {demoAction === 'load' ? 'Carregando exemplo...' : 'Carregar exemplo'}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => { void replaceDemo('reset'); }}
                    disabled={demoAction !== null || mode !== 'demo'}
                    accessibilityRole="button"
                    accessibilityState={{ disabled: demoAction !== null || mode !== 'demo' }}
                    style={({ pressed }: any) => [
                      styles.resetButton,
                      pressed && styles.resetButtonPressed,
                      (demoAction !== null || mode !== 'demo') && styles.disabledButton,
                    ]}
                  >
                    <Text style={styles.resetButtonText}>
                      {demoAction === 'reset' ? 'Redefinindo demonstração...' : 'Redefinir demonstração'}
                    </Text>
                  </Pressable>
                  {mode !== 'demo' ? (
                    <Text style={styles.demoHint}>Ações de exemplo disponíveis somente no modo de demonstração.</Text>
                  ) : null}
                </View>
              </View>
            </View>

            <View style={styles.brandCard}>
              <View style={styles.brandHeading}>
                <View>
                  <Text style={styles.cardTitle}>Identidade Visual (Premium)</Text>
                  <Text style={styles.cardSubtitle}>Personalize a experiência dos seus alunos.</Text>
                </View>
                {!canCustomizeBrand ? <Ionicons name="lock-closed" size={16} color={WEB.muted} /> : null}
              </View>
              <View style={!canCustomizeBrand && styles.brandLocked}>
                <View style={[styles.fieldsRow, width < 600 && styles.fieldsStack]}>
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Nome da Marca</Text>
                    <TextInput
                      value={brandName}
                      onChangeText={setBrandName}
                      placeholder="Ex: Marcos Costa Personal"
                      placeholderTextColor={WEB.dim}
                      editable={canCustomizeBrand}
                      style={styles.input}
                    />
                  </View>
                </View>

                <View style={styles.brandLogoRow}>
                  {coach.brandLogoUrl ? (
                    <Image source={{ uri: coach.brandLogoUrl }} style={styles.brandLogoPreview} />
                  ) : (
                    <View style={styles.brandLogoPlaceholder}>
                      <Ionicons name="image-outline" size={20} color={WEB.dim} />
                    </View>
                  )}
                  <Pressable
                    onPress={() => { void pickBrandLogo(); }}
                    disabled={!canCustomizeBrand || brandLogoSaving}
                    accessibilityRole="button"
                    style={({ pressed, hovered }: any) => [
                      styles.secondaryButton,
                      (pressed || hovered) && styles.secondaryButtonHover,
                      styles.brandLogoButton,
                    ]}
                  >
                    <Text style={styles.secondaryButtonText}>{brandLogoSaving ? 'Enviando...' : 'Alterar Logo'}</Text>
                  </Pressable>
                </View>

                <View style={[styles.fieldsRow, width < 600 && styles.fieldsStack, styles.brandColorsRow]}>
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Cor Principal</Text>
                    <TextInput
                      value={brandPrimaryColor}
                      onChangeText={setBrandPrimaryColor}
                      placeholder="#E11D48"
                      placeholderTextColor={WEB.dim}
                      autoCapitalize="characters"
                      editable={canCustomizeBrand}
                      style={styles.input}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={styles.fieldLabel}>Cor de Fundo</Text>
                    <TextInput
                      value={brandSecondaryColor}
                      onChangeText={setBrandSecondaryColor}
                      placeholder="#0A0B0E"
                      placeholderTextColor={WEB.dim}
                      autoCapitalize="characters"
                      editable={canCustomizeBrand}
                      style={styles.input}
                    />
                  </View>
                </View>
                {canCustomizeBrand ? (
                  <Pressable
                    onPress={() => { void saveBranding(); }}
                    accessibilityRole="button"
                    style={({ pressed, hovered }: any) => [
                      styles.primaryButton,
                      (pressed || hovered) && styles.primaryButtonHover,
                      styles.brandSaveButton,
                    ]}
                  >
                    <Text style={styles.primaryButtonText}>Salvar identidade visual</Text>
                  </Pressable>
                ) : null}
              </View>
              {!canCustomizeBrand ? (
                <View style={styles.brandPaywall}>
                  <Text style={styles.brandPaywallText}>Recurso exclusivo do plano Premium.</Text>
                  <Pressable onPress={() => openModal({ type: 'plans' })} accessibilityRole="button">
                    <Text style={styles.brandUpgrade}>Fazer Upgrade</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>

            <View style={styles.footer}>
              <View>
                <Text style={styles.footerTitle}>VSFIT Personal · Versão 1.0.0</Text>
                <Text style={styles.footerSubtitle}>Treinos que guiam de verdade.</Text>
              </View>
              {DATA_MODE === 'supabase' ? (
                <Pressable
                  onPress={() => { void doLogout(); }}
                  accessibilityRole="button"
                  style={({ pressed, hovered }: any) => [
                    styles.logoutButton,
                    (pressed || hovered) && styles.secondaryButtonHover,
                  ]}
                >
                  <Ionicons name="log-out-outline" size={15} color={WEB.muted} />
                  <Text style={styles.secondaryButtonText}>Sair da conta</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </SafeAreaView>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: WEB.bg },
  safeArea: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 1280,
    alignSelf: 'center',
    paddingTop: 16,
    paddingBottom: 36,
  },
  pageHeader: { marginTop: 18, marginBottom: 18 },
  kicker: { color: WEB.red, fontFamily: F.bodyB, fontSize: 9, letterSpacing: 1.2, marginBottom: 7 },
  pageTitle: { color: WEB.text, fontFamily: F.disp, fontSize: 22, fontWeight: '700' },
  pageSubtitle: { color: WEB.muted, fontFamily: F.body, fontSize: 12, marginTop: 5 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: 16 },
  columnsStack: { flexDirection: 'column' },
  primaryColumn: { flex: 2, minWidth: 0, gap: 16 },
  sideColumn: { flex: 1, minWidth: 270, gap: 16 },
  fullColumn: { width: '100%', minWidth: 0, flex: 0 },
  card: {
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 12,
    padding: 16,
  },
  brandCard: {
    backgroundColor: WEB.card,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 12,
    padding: 16,
    marginTop: 16,
  },
  brandHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  brandLocked: { opacity: 0.5 },
  brandLogoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 2 },
  brandLogoPreview: { width: 48, height: 48, borderRadius: 8, backgroundColor: WEB.bg },
  brandLogoPlaceholder: {
    width: 48, height: 48, borderRadius: 8, backgroundColor: WEB.bg,
    borderWidth: 1, borderColor: WEB.border, alignItems: 'center', justifyContent: 'center',
  },
  brandLogoButton: { width: 132, marginTop: 0 },
  brandColorsRow: { marginTop: 14 },
  brandSaveButton: { alignSelf: 'flex-start', marginTop: 0 },
  brandPaywall: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 12 },
  brandPaywallText: { color: WEB.muted, fontFamily: F.body, fontSize: 10, flex: 1 },
  brandUpgrade: { color: WEB.redSoft, fontFamily: F.bodyB, fontSize: 10 },
  cardHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 16 },
  cardTitle: { color: WEB.text, fontFamily: F.bodyB, fontSize: 13, fontWeight: '700' },
  cardSubtitle: { color: WEB.muted, fontFamily: F.body, fontSize: 10.5, marginTop: 5 },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#1E2128',
    borderWidth: 1,
    borderColor: '#2A2B30',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: { width: 34, height: 34, borderRadius: 17 },
  avatarText: { color: WEB.text, fontFamily: F.bodyB, fontSize: 11 },
  fieldsRow: { flexDirection: 'row', gap: 16, marginBottom: 13 },
  fieldsStack: { flexDirection: 'column', gap: 12 },
  field: { flex: 1, minWidth: 0 },
  fieldLabel: { color: WEB.text, fontFamily: F.bodyB, fontSize: 9, marginBottom: 6 },
  input: {
    height: 40,
    backgroundColor: '#1A1D24',
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 8,
    paddingHorizontal: 10,
    color: WEB.text,
    fontFamily: F.body,
    fontSize: 12,
    outlineStyle: 'none',
  } as any,
  inputFocused: { borderColor: 'rgba(225, 29, 72, 0.65)' },
  saveRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 1 },
  primaryButton: {
    minWidth: 126,
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: 8,
    backgroundColor: WEB.red,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonHover: { backgroundColor: '#BE123C' },
  primaryButtonText: { color: WEB.text, fontFamily: F.bodyB, fontSize: 10.5, fontWeight: '700' },
  privacyNote: { color: WEB.dim, fontFamily: F.body, fontSize: 9 },
  preferences: { marginTop: -2 },
  preferenceRow: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 52, paddingVertical: 8 },
  preferenceDivider: { borderTopWidth: 1, borderTopColor: WEB.border },
  preferenceCopy: { flex: 1, minWidth: 0 },
  preferenceTitle: { color: WEB.text, fontFamily: F.bodyM, fontSize: 11 },
  preferenceDescription: { color: WEB.muted, fontFamily: F.body, fontSize: 9.5, marginTop: 3 },
  toggle: {
    width: 34,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#2A2B30',
    padding: 2,
    justifyContent: 'center',
  },
  toggleOn: { backgroundColor: WEB.red },
  togglePressed: { opacity: 0.8 },
  toggleKnob: { width: 16, height: 16, borderRadius: 8, backgroundColor: '#FFFFFF', transform: [{ translateX: 0 }] },
  toggleKnobOn: { transform: [{ translateX: 14 }] },
  planEyebrow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  planEyebrowText: { color: WEB.red, fontFamily: F.bodyB, fontSize: 8.5, letterSpacing: 1 },
  planBadge: { backgroundColor: 'rgba(225, 29, 72, 0.12)', borderRadius: 5, paddingVertical: 4, paddingHorizontal: 7 },
  planBadgeText: { color: WEB.redSoft, fontFamily: F.bodyB, fontSize: 8, letterSpacing: 0.7 },
  planName: { color: WEB.text, fontFamily: F.disp, fontSize: 15, fontWeight: '700', marginTop: 12 },
  planPrice: { color: WEB.text, fontFamily: F.bodyB, fontSize: 13, marginTop: 8 },
  planValidity: { color: WEB.muted, fontFamily: F.body, fontSize: 10, marginTop: 6 },
  usageBlock: { marginTop: 16 },
  usageLabel: { color: WEB.text, fontFamily: F.bodyM, fontSize: 10 },
  usageTrack: { height: 4, borderRadius: 2, backgroundColor: '#2A2B30', marginTop: 8, overflow: 'hidden' },
  usageFill: { height: 4, borderRadius: 2, backgroundColor: WEB.red },
  benefits: { gap: 5, marginTop: 14 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  benefitText: { flex: 1, color: WEB.muted, fontFamily: F.body, fontSize: 9 },
  secondaryButton: {
    minHeight: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 10,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 8,
    marginTop: 9,
  },
  secondaryButtonHover: { backgroundColor: '#1A1D24' },
  secondaryButtonText: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 9.5 },
  disabledButton: { opacity: 0.45 },
  resetButton: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', marginTop: 7 },
  resetButtonPressed: { opacity: 0.7 },
  resetButtonText: { color: WEB.red, fontFamily: F.bodyM, fontSize: 9.5 },
  demoHint: { color: WEB.dim, fontFamily: F.body, fontSize: 9, lineHeight: 14, marginTop: 3 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    marginTop: 24,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: WEB.border,
  },
  footerTitle: { color: WEB.muted, fontFamily: F.bodyM, fontSize: 9 },
  footerSubtitle: { color: WEB.dim, fontFamily: F.body, fontSize: 9, marginTop: 5 },
  logoutButton: {
    minWidth: 126,
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: WEB.border,
    borderRadius: 8,
  },
});
