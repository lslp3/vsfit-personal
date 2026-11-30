import React from 'react';
import {
  ActivityIndicator, Alert, Linking, Pressable, StyleSheet, Text, View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { F } from '../theme';
import { Btn } from './ui';
import { formatBRL, planMonthlyPrice, studentLimitLabel, SUBSCRIPTION_PLANS } from '../domain/subscriptions';
import { BillingCycle, SubscriptionCheckout, SubscriptionTier } from '../domain/types';
import { getCurrentUser, getSubscriptionProfile } from '../data/auth';
import { supabase } from '../data/client';
import { useApp } from '../state/appStore';
import { toast } from '../state/uiStore';

type SubscriptionProfile = {
  tier: SubscriptionTier | null;
  expiresAt: string | null;
  lastPaymentId: string | null;
};

const TIER_ORDER: SubscriptionTier[] = ['free', 'pro', 'premium'];
const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('pt-BR') : null;

export default function ManageSubscription() {
  const chooseSubscriptionPlan = useApp((s) => s.chooseSubscriptionPlan);
  const beginSubscriptionCheckout = useApp((s) => s.beginSubscriptionCheckout);
  const [profile, setProfile] = React.useState<SubscriptionProfile | null>(null);
  const [cycle, setCycle] = React.useState<BillingCycle>('monthly');
  const [loading, setLoading] = React.useState(true);
  const [busy, setBusy] = React.useState<SubscriptionTier | null>(null);
  const [cancelling, setCancelling] = React.useState(false);
  const [confirmCancel, setConfirmCancel] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  const applyProfile = React.useCallback((next: SubscriptionProfile) => {
    setProfile(next);
    const state = useApp.getState();
    useApp.setState({
      coach: {
        ...state.coach,
        subscriptionTier: next.tier,
        subscriptionExpiresAt: next.expiresAt,
      },
    });
  }, []);

  const load = React.useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      applyProfile(supabase ? await getSubscriptionProfile() : fallbackProfile());
    } catch {
      applyProfile(fallbackProfile());
      if (!silent) toast('Não foi possível carregar os dados da assinatura.', 'err');
    } finally {
      setLoading(false);
    }
  }, [applyProfile]);

  React.useEffect(() => { void load(); }, [load]);

  // O webhook é a fonte da verdade: ao voltar do checkout, aguardamos a
  // confirmação do pagamento antes de atualizar o plano exibido.
  React.useEffect(() => {
    let active = true;

    const waitForApproval = async () => {
      for (let attempt = 0; attempt < 12; attempt += 1) {
        try {
          const next = await getSubscriptionProfile();
          if (!active) return false;
          if (next.tier) {
            applyProfile(next);
            setMessage(null);
            toast('Pagamento aprovado! Plano ativado.', 'ok');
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
          setMessage('Pagamento recebido. Aguardando confirmação do Mercado Pago...');
          const ok = await waitForApproval();
          if (active && !ok) {
            setMessage(null);
            toast('Pagamento recebido. Seu plano será ativado assim que for confirmado.', 'warn');
          }
        } else if (url.includes('/failure')) {
          setMessage(null);
          toast('Pagamento não concluído.', 'err');
        } else if (url.includes('/pending')) {
          setMessage(null);
          toast('Pagamento pendente. Avisaremos quando for aprovado.', 'warn');
        }
      })();
    };

    const subscription = Linking.addEventListener('url', handleUrl);
    void Linking.getInitialURL()
      .then((url) => { if (url) handleUrl({ url }); })
      .catch(() => {});
    return () => { active = false; subscription.remove(); };
  }, [applyProfile]);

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

    // Custom Tab: cartões de teste funcionam e os deep links de retorno continuam ativos.
    await WebBrowser.openBrowserAsync(initPoint);
    setMessage('Checkout aberto no Mercado Pago. Volte ao app após concluir.');
    toast('Checkout aberto no Mercado Pago.', 'info');
  };

  const cancel = async () => {
    if (!supabase) {
      toast('Cancelamento disponível apenas com Supabase configurado.', 'err');
      return;
    }
    setCancelling(true);
    try {
      const user = await getCurrentUser();
      if (!user) throw new Error('Sessão expirada — entre novamente.');

      const { data, error } = await supabase.functions.invoke('cancel-subscription', {
        body: { userId: user.id },
      });
      if (error) throw new Error(error.message || 'Não foi possível cancelar a assinatura.');
      if (data?.success !== true) throw new Error('O servidor não confirmou o cancelamento.');

      applyProfile({ tier: 'free', expiresAt: null, lastPaymentId: profile?.lastPaymentId ?? null });
      toast('Plano alterado para o gratuito.', 'ok');
      await load(true);
    } catch (e: any) {
      toast(e?.message ?? 'Não foi possível cancelar a assinatura.', 'err');
    } finally {
      setCancelling(false);
    }
  };

  const askCancel = () => {
    setConfirmCancel(true);
  };

  const chooseFree = async () => {
    const checkout: SubscriptionCheckout = {
      provider: 'simulated',
      status: 'simulated',
      transactionId: `sim-free-${Date.now()}`,
      raw: { cycle },
    };
    await chooseSubscriptionPlan(cycle, checkout);
    applyProfile({ tier: 'free', expiresAt: null, lastPaymentId: profile?.lastPaymentId ?? null });
    toast('Você está no plano gratuito.', 'ok');
  };

  const selectPlan = async (tier: SubscriptionTier) => {
    if (loading || busy || cancelling || confirmCancel) return;
    setMessage(null);

    setBusy(tier);
    try {
      if (tier === 'free') await chooseFree();
      else await startCheckout(tier);
    } catch (e: any) {
      const errorMessage = e?.message ?? 'Não foi possível iniciar o pagamento. Tente novamente.';
      toast(errorMessage, 'err');
      Alert.alert('Não foi possível iniciar o pagamento', errorMessage);
    } finally {
      setBusy(null);
    }
  };

  const currentTier = profile?.tier ?? null;
  const cancelPlanName = SUBSCRIPTION_PLANS.find((p) => p.tier === currentTier)?.name ?? 'atual';

  return (
    <View>
      <View style={styles.status}>
        <Text style={styles.statusText}>
          {currentTier
            ? `Você está no plano ${SUBSCRIPTION_PLANS.find((p) => p.tier === currentTier)?.name ?? currentTier}`
            : 'Você está no plano gratuito'}
        </Text>
        {currentTier && currentTier !== 'free' && (
          <Text style={styles.statusDetail}>
            {profile?.expiresAt
              ? `Acesso até ${formatDate(profile.expiresAt)}`
              : 'Sem data de expiração'}
            {!!profile?.lastPaymentId && ` · Último pagamento #${profile.lastPaymentId}`}
          </Text>
        )}
      </View>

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
      {!!message && <Text style={styles.message}>{message}</Text>}

      {confirmCancel && (
        <View style={styles.confirmBox}>
          <Text style={styles.confirmTitle}>Cancelar assinatura?</Text>
          <Text style={styles.confirmBody}>
            {`O plano ${cancelPlanName} será alterado para o gratuito agora. Este app não cancela cobranças recorrentes do Mercado Pago; se houver uma assinatura recorrente ativa, cancele-a no painel do Mercado Pago.`}
          </Text>
          <View style={styles.confirmActions}>
            <Btn label="Voltar" variant="quiet" size="sm" onPress={() => setConfirmCancel(false)} />
            <Btn
              label="Cancelar assinatura"
              variant="danger"
              size="sm"
              disabled={cancelling}
              loading={cancelling}
              onPress={() => { setConfirmCancel(false); void cancel(); }}
            />
          </View>
        </View>
      )}

      {loading && (
        <View style={styles.loading}>
          <ActivityIndicator color="#22C55E" />
          <Text style={styles.loadingText}>Carregando sua assinatura...</Text>
        </View>
      )}

      <View style={styles.plans}>
        {SUBSCRIPTION_PLANS.map((plan) => {
          const price = planMonthlyPrice(plan, cycle);
          const isCurrent = currentTier === plan.tier;
          const isLoading = busy === plan.tier;
          const isUpgrade = currentTier
            ? TIER_ORDER.indexOf(plan.tier) > TIER_ORDER.indexOf(currentTier)
            : plan.tier !== 'free';
          const actionLabel = isCurrent
            ? plan.tier === 'free' ? 'Plano atual' : 'Cancelar Assinatura'
            : plan.tier === 'free'
              ? 'Voltar ao Grátis'
              : isUpgrade ? 'Fazer Upgrade' : 'Assinar Agora';
          const onAction = () => {
            if (isCurrent && plan.tier !== 'free') askCancel();
            else void selectPlan(plan.tier);
          };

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
              {cycle === 'yearly' && plan.tier !== 'free' && (
                <Text style={styles.yearlyNote}>{formatBRL(price * 12)} cobrados anualmente</Text>
              )}

              <View style={styles.limitRow}>
                <Ionicons name="people-outline" size={18} color="#22C55E" />
                <Text style={styles.limit}>{studentLimitLabel(plan.studentLimit)}</Text>
              </View>

              <View style={styles.benefits}>
                {plan.benefits.map((benefit) => (
                  <View key={benefit} style={styles.benefitRow}>
                    <Ionicons name="checkmark-circle" size={16} color="#22C55E" />
                    <Text style={styles.benefit}>{benefit}</Text>
                  </View>
                ))}
              </View>

              <Pressable
                onPress={onAction}
                disabled={loading || !!busy || cancelling || (isCurrent && plan.tier === 'free')}
                accessibilityRole="button"
                style={[
                  styles.button,
                  plan.tier === 'free' ? styles.buttonFree : styles.buttonPaid,
                  isCurrent && plan.tier === 'free' && styles.buttonCurrent,
                  isCurrent && plan.tier !== 'free' && styles.buttonCancel,
                  (isLoading || cancelling) && styles.buttonDisabled,
                ]}
              >
                {isLoading || (isCurrent && cancelling) ? (
                  <ActivityIndicator size="small" color="#E8112D" />
                ) : (
                  <Text style={[
                    styles.buttonText,
                    plan.tier === 'free' && styles.buttonTextFree,
                    isCurrent && plan.tier === 'free' && styles.buttonTextCurrent,
                    isCurrent && plan.tier !== 'free' && styles.buttonTextCancel,
                  ]}>
                    {actionLabel}
                  </Text>
                )}
              </Pressable>
            </View>
          );
        })}
      </View>
      <Text style={styles.footer}>Cancele a qualquer momento. Sem fidelidade.</Text>
    </View>
  );
}

function fallbackProfile(): SubscriptionProfile {
  const coach = useApp.getState().coach;
  return {
    tier: coach.subscriptionTier ?? null,
    expiresAt: coach.subscriptionExpiresAt ?? null,
    lastPaymentId: null,
  };
}

// Espelha os estilos de Subscription.tsx para manter a mesma identidade visual.
const styles = StyleSheet.create({
  status: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 14, marginBottom: 14,
  },
  statusText: { color: '#FFFFFF', fontFamily: F.dispS, fontSize: 15 },
  statusDetail: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 4 },
  toggle: {
    flexDirection: 'row', backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 12, padding: 4,
  },
  segment: { flex: 1, height: 38, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  segmentActive: { backgroundColor: '#2A2B30' },
  segmentText: { color: '#8E8E93', fontFamily: F.bodyS, fontSize: 13 },
  segmentTextActive: { color: '#FFFFFF' },
  savings: {
    color: '#22C55E', fontFamily: F.bodyB, fontSize: 12, textAlign: 'right', marginTop: 8,
  },
  message: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 12, marginTop: 10 },
  confirmBox: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#E8112D',
    borderRadius: 12, padding: 14, marginTop: 12,
  },
  confirmTitle: { color: '#FFFFFF', fontFamily: F.dispS, fontSize: 15 },
  confirmBody: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, lineHeight: 18, marginTop: 6 },
  confirmActions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 },
  loadingText: { color: '#8E8E93', fontFamily: F.body, fontSize: 12 },
  plans: { gap: 14, marginTop: 16 },
  card: {
    backgroundColor: '#141519', borderWidth: 1, borderColor: '#2A2B30',
    borderRadius: 20, padding: 18,
  },
  cardRecommended: { borderWidth: 2, borderColor: '#E8112D' },
  cardCurrent: { borderColor: '#22C55E' },
  badge: {
    alignSelf: 'flex-start', backgroundColor: '#E8112D', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 5, marginBottom: 12,
  },
  badgeText: { color: '#FFFFFF', fontFamily: F.monoB, fontSize: 10, letterSpacing: 1 },
  currentBadge: {
    alignSelf: 'flex-start', backgroundColor: '#22C55E', borderRadius: 999,
    paddingHorizontal: 10, paddingVertical: 5, marginBottom: 12,
  },
  currentBadgeText: { color: '#0A0B0E', fontFamily: F.monoB, fontSize: 10, letterSpacing: 1 },
  planName: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 20, fontWeight: '700' },
  priceRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, marginTop: 6 },
  price: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 30, fontWeight: '800', lineHeight: 36 },
  period: { color: '#8E8E93', fontFamily: F.body, fontSize: 14, marginBottom: 5 },
  yearlyNote: { color: '#8E8E93', fontFamily: F.body, fontSize: 12, marginTop: 4 },
  limitRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14 },
  limit: { color: '#22C55E', fontFamily: F.bodyB, fontSize: 16 },
  benefits: { gap: 8, marginTop: 14 },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  benefit: { flex: 1, color: '#D1D5DB', fontFamily: F.body, fontSize: 13 },
  button: {
    height: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    marginTop: 18,
  },
  buttonFree: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#8E8E93' },
  buttonPaid: { backgroundColor: '#E8112D' },
  buttonCurrent: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#22C55E' },
  buttonCancel: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#E8112D' },
  buttonDisabled: { opacity: 0.65 },
  buttonText: { color: '#FFFFFF', fontFamily: F.dispS, fontSize: 14 },
  buttonTextFree: { color: '#D1D5DB' },
  buttonTextCurrent: { color: '#22C55E' },
  buttonTextCancel: { color: '#E8112D' },
  footer: {
    color: '#8E8E93', fontFamily: F.body, fontSize: 12, textAlign: 'center', marginTop: 22,
  },
});
