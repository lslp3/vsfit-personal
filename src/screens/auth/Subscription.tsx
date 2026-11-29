import React from 'react';
import {
  ActivityIndicator, Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { C, F } from '../../theme';
import Legal from '../Legal';
import { LegalDocumentKey } from '../../legal/documents';
import { BillingCycle, SubscriptionCheckout, SubscriptionTier } from '../../domain/types';
import { formatBRL, planMonthlyPrice, studentLimitLabel, SUBSCRIPTION_PLANS } from '../../domain/subscriptions';
import { useApp } from '../../state/appStore';
import { toast } from '../../state/uiStore';
import { getCurrentUser, getSubscriptionProfile } from '../../data/auth';
import { supabase } from '../../data/client';

export default function Subscription({ onDone }: { onDone: () => void }) {
  const chooseSubscriptionPlan = useApp((s) => s.chooseSubscriptionPlan);
  const beginSubscriptionCheckout = useApp((s) => s.beginSubscriptionCheckout);
  const [cycle, setCycle] = React.useState<BillingCycle>('monthly');
  const [busy, setBusy] = React.useState<SubscriptionTier | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [paymentMessage, setPaymentMessage] = React.useState<string | null>(null);
  const [legalDoc, setLegalDoc] = React.useState<LegalDocumentKey | null>(null);
  const [currentTier, setCurrentTier] = React.useState<SubscriptionTier | null>(
    useApp.getState().coach.subscriptionTier ?? null,
  );
  const [checking, setChecking] = React.useState(true);
  const onDoneRef = React.useRef(onDone);
  onDoneRef.current = onDone;

  React.useEffect(() => {
    let active = true;
    (async () => {
      try {
        const profile = await getSubscriptionProfile();
        if (!active) return;
        setCurrentTier(profile.tier);
        const state = useApp.getState();
        useApp.setState({
          coach: {
            ...state.coach,
            subscriptionTier: profile.tier,
            subscriptionExpiresAt: profile.expiresAt,
          },
        });
      } catch {
        // Mantém o plano já carregado no store se a leitura falhar.
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => { active = false; };
  }, []);

  // O webhook do Mercado Pago é a fonte da verdade. Após o deep link de sucesso,
  // aguardamos o profile refletir a aprovação antes de liberar a navegação.
  React.useEffect(() => {
    let active = true;

    const waitForApproval = async () => {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        try {
          const profile = await getSubscriptionProfile();
          if (!active) return false;
          if (profile.tier) {
            const state = useApp.getState();
            useApp.setState({
              coach: {
                ...state.coach,
                subscriptionTier: profile.tier,
                subscriptionExpiresAt: profile.expiresAt,
              },
              subscriptionCheckout: state.subscriptionCheckout
                ? { ...state.subscriptionCheckout, status: 'approved' }
                : null,
            });
            setCurrentTier(profile.tier);
            setPaymentMessage(null);
            setError(null);
            toast('Pagamento aprovado! Plano ativado.', 'ok');
            onDoneRef.current();
            return true;
          }
        } catch {
          // Tenta novamente até o webhook gravar o plano.
        }
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
      return false;
    };

    const handleUrl = ({ url }: { url: string }) => {
      if (!/^vsfit:\/\/payment\//i.test(url)) return;
      void (async () => {
        if (url.includes('/success')) {
          setPaymentMessage('Pagamento recebido. Aguardando confirmação do Mercado Pago...');
          const ok = await waitForApproval();
          if (active && !ok) {
            setPaymentMessage(null);
            setError('Pagamento recebido, mas a confirmação ainda não chegou. Seu plano será ativado automaticamente assim que o Mercado Pago confirmar.');
          }
        } else if (url.includes('/failure')) {
          setPaymentMessage(null);
          setError('Pagamento não concluído. Tente novamente ou escolha outro plano.');
          toast('Pagamento não concluído.', 'err');
        } else if (url.includes('/pending')) {
          setPaymentMessage(null);
          setError('Pagamento pendente. Assim que for aprovado, seu plano será ativado automaticamente.');
          toast('Pagamento pendente.', 'warn');
        }
      })();
    };

    const subscription = Linking.addEventListener('url', handleUrl);
    void Linking.getInitialURL()
      .then((url) => { if (url) handleUrl({ url }); })
      .catch(() => {});
    return () => { active = false; subscription.remove(); };
  }, []);

  const startCheckout = async (tier: SubscriptionTier) => {
    const user = await getCurrentUser();
    if (!user) throw new Error('Sessão expirada — entre novamente.');
    if (!supabase) throw new Error('Pagamentos disponíveis apenas com Supabase configurado.');

    const { data, error: invokeError } = await supabase.functions.invoke('create-payment-preference', {
      body: { plan: tier, userId: user.id, cycle },
    });
    if (invokeError) throw new Error(invokeError.message || 'Não foi possível iniciar o pagamento.');

    const initPoint = data?.init_point;
    if (typeof initPoint !== 'string' || !initPoint) {
      throw new Error('O Mercado Pago não retornou um link de pagamento válido.');
    }

    beginSubscriptionCheckout({
      provider: 'mercadopago',
      status: 'pending',
      transactionId: data?.preference_id ? String(data.preference_id) : undefined,
      raw: { initPoint, plan: tier, cycle },
    });

    // ✅ Abertura isolada para evitar conflito de sessão com app nativo MP
    if (Platform.OS === 'android') {
      await WebBrowser.openBrowserAsync(initPoint, {
        showTitle: true,
        toolbarColor: '#0A0B0E',
        enableBarCollapsing: false,
      });
    } else {
      await WebBrowser.openBrowserAsync(initPoint);
    }
    
    setPaymentMessage('Pagamento aberto no Mercado Pago. Volte ao app após concluir.');
  };

  const selectPlan = async (tier: SubscriptionTier) => {
    if (checking) return;
    if (currentTier === tier) {
      onDone();
      return;
    }
    setError(null);
    setPaymentMessage(null);
    setBusy(tier);
    try {
      if (tier === 'free') {
        const checkout: SubscriptionCheckout = {
          provider: 'simulated',
          status: 'simulated',
          transactionId: `sim-free-${Date.now()}`,
          raw: { cycle },
        };
        await chooseSubscriptionPlan(tier, cycle, checkout);
        setCurrentTier(tier);
        onDone();
        return;
      }
      await startCheckout(tier);
    } catch (e: any) {
      const message = e?.message || 'Não foi possível iniciar o pagamento. Tente novamente.';
      setError(message);
      Alert.alert('Não foi possível iniciar o pagamento', message);
    } finally {
      setBusy(null);
    }
  };

  if (legalDoc) return <Legal documentKey={legalDoc} onBack={() => setLegalDoc(null)} />;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Escolha seu plano de crescimento</Text>
        <Text style={styles.subtitle}>Comece grátis ou desbloqueie todo o potencial.</Text>
        {checking && <Text style={styles.checking}>Carregando seu plano...</Text>}
        {paymentMessage && <Text style={styles.checking}>{paymentMessage}</Text>}
        {error && <Text style={styles.error}>{error}</Text>}

        <View style={styles.toggle}>
          <Pressable
            onPress={() => setCycle('monthly')}
            accessibilityRole="button"
            style={[styles.segment, cycle === 'monthly' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, cycle === 'monthly' && styles.segmentTextActive]}>Mensal</Text>
          </Pressable>
          <Pressable
            onPress={() => setCycle('yearly')}
            accessibilityRole="button"
            style={[styles.segment, cycle === 'yearly' && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, cycle === 'yearly' && styles.segmentTextActive]}>Anual</Text>
          </Pressable>
        </View>
        {cycle === 'yearly' && <Text style={styles.savings}>Economize 20%</Text>}

        <View style={styles.plans}>
          {SUBSCRIPTION_PLANS.map((plan) => {
            const price = planMonthlyPrice(plan, cycle);
            const isFree = plan.tier === 'free';
            const isLoading = busy === plan.tier;
            const isCurrent = currentTier === plan.tier;

            return (
              <View
                key={plan.tier}
                style={[
                  styles.card,
                  plan.recommended && styles.cardRecommended,
                  isCurrent && styles.cardCurrent,
                ]}
              >
                {!!plan.recommended && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>MAIS POPULAR</Text>
                  </View>
                )}
                {isCurrent && (
                  <View style={styles.currentBadge}>
                    <Text style={styles.currentBadgeText}>PLANO ATUAL</Text>
                  </View>
                )}

                <Text style={styles.planName}>{plan.name}</Text>
                <View style={styles.priceRow}>
                  <Text style={styles.price}>{formatBRL(price)}</Text>
                  <Text style={styles.period}>/mês</Text>
                </View>
                {cycle === 'yearly' && !isFree && (
                  <Text style={styles.yearlyNote}>{formatBRL(price * 12)} cobrados anualmente</Text>
                )}

                <View style={styles.limitRow}>
                  <Ionicons name="people-outline" size={20} color="#22C55E" />
                  <Text style={styles.limit}>{studentLimitLabel(plan.studentLimit)}</Text>
                </View>

                <View style={styles.benefits}>
                  {plan.benefits.map((benefit) => (
                    <View key={benefit} style={styles.benefitRow}>
                      <Ionicons name="checkmark-circle" size={17} color="#22C55E" />
                      <Text style={styles.benefit}>{benefit}</Text>
                    </View>
                  ))}
                </View>

                <Pressable
                  onPress={() => { void selectPlan(plan.tier); }}
                  disabled={checking || !!busy}
                  accessibilityRole="button"
                  style={[
                    styles.button,
                    isFree ? styles.buttonFree : styles.buttonPaid,
                    isCurrent && styles.buttonCurrent,
                    isLoading && styles.buttonDisabled,
                  ]}
                >
                  {isLoading ? (
                    <ActivityIndicator size="small" color="#22C55E" />
                  ) : (
                    <Text style={[
                      styles.buttonText,
                      isFree && styles.buttonTextFree,
                      isCurrent && styles.buttonTextCurrent,
                    ]}>
                      {isCurrent ? 'Gerenciar Plano' : isFree ? 'Começar Grátis' : 'Assinar Agora'}
                    </Text>
                  )}
                </Pressable>
              </View>
            );
          })}
        </View>

        <Text style={styles.footer}>Cancele a qualquer momento. Sem fidelidade.</Text>
        <View style={styles.links}>
          <Text onPress={() => setLegalDoc('terms')} style={styles.link}>Termos de Uso</Text>
          <Text style={styles.linkDivider}> | </Text>
          <Text onPress={() => setLegalDoc('privacy')} style={styles.link}>Política de Privacidade</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0A0B0E' },
  content: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 40 },
  title: {
    color: '#FFFFFF', fontFamily: F.disp, fontSize: 28, fontWeight: '700',
    lineHeight: 34, letterSpacing: -0.4,
  },
  subtitle: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, lineHeight: 20, marginTop: 8 },
  checking: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 12, marginTop: 10 },
  toggle: {
    flexDirection: 'row', backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 4, marginTop: 24,
  },
  segment: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: '#2A2B30' },
  segmentText: { color: '#8E8E93', fontFamily: F.bodyS, fontSize: 13 },
  segmentTextActive: { color: '#FFFFFF' },
  savings: {
    color: '#22C55E', fontFamily: F.bodyB, fontSize: 12, textAlign: 'right', marginTop: 8,
  },
  plans: { gap: 16, marginTop: 16 },
  card: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 20, padding: 24,
  },
  cardRecommended: { borderWidth: 2, borderColor: '#E8112D' },
  cardCurrent: { borderColor: '#22C55E' },
  badge: {
    alignSelf: 'flex-start', backgroundColor: '#E8112D', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 5, marginBottom: 14,
  },
  badgeText: { color: '#FFFFFF', fontFamily: F.monoB, fontSize: 10, letterSpacing: 1 },
  currentBadge: {
    alignSelf: 'flex-start', backgroundColor: '#22C55E', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 5, marginBottom: 14,
  },
  currentBadgeText: { color: '#0A0B0E', fontFamily: F.monoB, fontSize: 10, letterSpacing: 1 },
  planName: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 6 },
  price: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 32, fontWeight: '800', lineHeight: 38 },
  period: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginBottom: 5 },
  yearlyNote: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 4 },
  limitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18 },
  limit: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 18 },
  benefits: { gap: 10, marginTop: 18 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefit: { flex: 1, color: '#D1D5DB', fontFamily: F.body, fontSize: 14 },
  button: {
    height: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    marginTop: 22,
  },
  buttonFree: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#8E8E93' },
  buttonPaid: { backgroundColor: '#E8112D' },
  buttonCurrent: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#22C55E' },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: '#FFFFFF', fontFamily: F.dispS, fontSize: 15 },
  buttonTextFree: { color: '#D1D5DB' },
  buttonTextCurrent: { color: '#22C55E' },
  error: { color: C.red, fontFamily: F.body, fontSize: 13, marginTop: 16, textAlign: 'center' },
  footer: {
    color: '#8E8E93', fontFamily: F.body, fontSize: 12, textAlign: 'center', marginTop: 28,
  },
  links: { flexDirection: 'row', justifyContent: 'center', marginTop: 8 },
  link: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, textDecorationLine: 'underline' },
  linkDivider: { color: '#8E8E93', fontFamily: F.body, fontSize: 12 },
});