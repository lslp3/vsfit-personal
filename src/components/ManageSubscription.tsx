import React from 'react';
import {
  ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions,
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
  const { width: windowWidth } = useWindowDimensions();
  const [plansWidth, setPlansWidth] = React.useState(0);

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

  if (Platform.OS === 'web') {
    const currentPlanName = SUBSCRIPTION_PLANS.find((plan) => plan.tier === currentTier)?.name ?? 'Free';
    const planColumns = windowWidth >= 1120 ? 3 : windowWidth >= 720 ? 2 : 1;
    const planGap = 16;
    const planCardWidth = plansWidth
      ? (plansWidth - planGap * (planColumns - 1)) / planColumns
      : undefined;

    return (
      <View style={webStyles.content}>
        <View style={webStyles.currentPlan}>
          <View style={webStyles.currentPlanIcon}>
            <Ionicons name="sparkles-outline" size={19} color="#FB7185" />
          </View>
          <View style={webStyles.currentPlanCopy}>
            <Text style={webStyles.eyebrow}>SEU PLANO ATUAL</Text>
            <Text style={webStyles.currentPlanName}>{currentPlanName}</Text>
            {!!profile?.expiresAt && (
              <Text style={webStyles.currentPlanMeta}>Acesso até {formatDate(profile.expiresAt)}</Text>
            )}
          </View>
          <View style={webStyles.activeTag}>
            <View style={webStyles.activeDot} />
            <Text style={webStyles.activeTagText}>{loading ? 'CARREGANDO' : 'ATIVO'}</Text>
          </View>
        </View>

        <View style={[webStyles.billingHeader, windowWidth < 640 && webStyles.billingHeaderStack]}>
          <View>
            <Text style={webStyles.sectionTitle}>Escolha seu plano</Text>
            <Text style={webStyles.sectionSubtitle}>Mais estrutura para cada etapa do seu negócio.</Text>
          </View>
          <View style={[webStyles.billingToggle, windowWidth < 640 && webStyles.billingToggleMobile]}>
            {(['monthly', 'yearly'] as const).map((value) => {
              const active = cycle === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => setCycle(value)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ hovered, pressed }: any) => [
                    webStyles.billingOption,
                    active && webStyles.billingOptionActive,
                    (hovered || pressed) && !active && webStyles.billingOptionHover,
                  ]}
                >
                  <Text style={[webStyles.billingOptionText, active && webStyles.billingOptionTextActive]}>
                    {value === 'monthly' ? 'Mensal' : 'Anual'}
                  </Text>
                  {value === 'yearly' && <Text style={webStyles.billingDiscount}>-20%</Text>}
                </Pressable>
              );
            })}
          </View>
        </View>

        {!!message && (
          <View style={webStyles.messageBox}>
            <Ionicons name="information-circle-outline" size={16} color="#22C55E" />
            <Text style={webStyles.messageText}>{message}</Text>
          </View>
        )}

        {confirmCancel && (
          <View style={webStyles.confirmBox}>
            <View style={webStyles.confirmHeading}>
              <Ionicons name="alert-circle-outline" size={19} color="#FB7185" />
              <Text style={webStyles.confirmTitle}>Cancelar assinatura?</Text>
            </View>
            <Text style={webStyles.confirmBody}>
              {`O plano ${cancelPlanName} será alterado para o gratuito agora. Este app não cancela cobranças recorrentes do Mercado Pago; se houver uma assinatura recorrente ativa, cancele-a no painel do Mercado Pago.`}
            </Text>
            <View style={webStyles.confirmActions}>
              <Pressable
                onPress={() => setConfirmCancel(false)}
                disabled={cancelling}
                accessibilityRole="button"
                style={({ hovered, pressed }: any) => [
                  webStyles.cancelBackButton,
                  (hovered || pressed) && webStyles.buttonHover,
                ]}
              >
                <Text style={webStyles.cancelBackText}>Voltar</Text>
              </Pressable>
              <Pressable
                onPress={() => { setConfirmCancel(false); void cancel(); }}
                disabled={cancelling}
                accessibilityRole="button"
                style={({ pressed }: any) => [webStyles.cancelConfirmButton, pressed && webStyles.buttonPressed]}
              >
                {cancelling
                  ? <ActivityIndicator size="small" color="#FFFFFF" />
                  : <Text style={webStyles.cancelConfirmText}>Cancelar assinatura</Text>}
              </Pressable>
            </View>
          </View>
        )}

        {loading && (
          <View style={webStyles.loading}>
            <ActivityIndicator color="#E11D48" />
            <Text style={webStyles.loadingText}>Sincronizando sua assinatura...</Text>
          </View>
        )}

        <View
          style={[webStyles.plans, { gap: planGap }]}
          onLayout={(event) => {
            const nextWidth = Math.round(event.nativeEvent.layout.width);
            if (nextWidth !== plansWidth) setPlansWidth(nextWidth);
          }}
        >
          {SUBSCRIPTION_PLANS.map((plan) => {
            const price = planMonthlyPrice(plan, cycle);
            const isCurrent = currentTier === plan.tier;
            const isLoading = busy === plan.tier;
            const isUpgrade = currentTier
              ? TIER_ORDER.indexOf(plan.tier) > TIER_ORDER.indexOf(currentTier)
              : plan.tier !== 'free';
            const actionLabel = isCurrent
              ? plan.tier === 'free' ? 'Plano atual' : 'Cancelar assinatura'
              : plan.tier === 'free'
                ? 'Voltar ao Free'
                : isUpgrade ? 'Fazer upgrade' : 'Assinar agora';
            const disabled = loading || !!busy || cancelling || (isCurrent && plan.tier === 'free');
            const onAction = () => {
              if (isCurrent && plan.tier !== 'free') askCancel();
              else void selectPlan(plan.tier);
            };
            const description = plan.tier === 'free'
              ? 'O essencial para começar com organização.'
              : plan.tier === 'pro'
                ? 'Mais recursos para acompanhar seus alunos.'
                : 'Experiência completa para sua consultoria.';

            return (
              <View
                key={plan.tier}
                style={[
                  webStyles.planCard,
                  { width: planCardWidth ?? '100%' },
                  plan.recommended && webStyles.planCardRecommended,
                  isCurrent && webStyles.planCardCurrent,
                ]}
              >
                <View style={webStyles.planCardHeader}>
                  <View style={webStyles.planNameBlock}>
                    <Text style={webStyles.planName}>{plan.name}</Text>
                    <Text style={webStyles.planDescription}>{description}</Text>
                  </View>
                  {isCurrent ? (
                    <View style={webStyles.currentBadge}>
                      <Text style={webStyles.currentBadgeText}>PLANO ATUAL</Text>
                    </View>
                  ) : plan.recommended ? (
                    <View style={webStyles.recommendedBadge}>
                      <Ionicons name="star" size={10} color="#FFFFFF" />
                      <Text style={webStyles.recommendedBadgeText}>MAIS POPULAR</Text>
                    </View>
                  ) : null}
                </View>

                <View style={webStyles.priceRow}>
                  <Text style={webStyles.price}>{formatBRL(price)}</Text>
                  <Text style={webStyles.period}>/ mês</Text>
                </View>
                {cycle === 'yearly' && plan.tier !== 'free' && (
                  <Text style={webStyles.yearlyNote}>
                    {formatBRL(price * 12)} cobrados anualmente
                  </Text>
                )}

                <View style={webStyles.planMetaRow}>
                  <View style={webStyles.limitPill}>
                    <Ionicons name="people-outline" size={14} color="#22C55E" />
                    <Text style={webStyles.limitText}>{studentLimitLabel(plan.studentLimit)}</Text>
                  </View>
                  <Text style={webStyles.billingCaption}>
                    {cycle === 'yearly' && plan.tier !== 'free' ? 'cobrança anual' : 'sem fidelidade'}
                  </Text>
                </View>

                <View style={webStyles.benefits}>
                  {plan.benefits.map((benefit) => (
                    <View key={benefit} style={webStyles.benefitRow}>
                      <View style={webStyles.checkIcon}>
                        <Ionicons name="checkmark" size={10} color="#22C55E" />
                      </View>
                      <Text style={webStyles.benefit}>{benefit}</Text>
                    </View>
                  ))}
                </View>

                <Pressable
                  onPress={onAction}
                  disabled={disabled}
                  accessibilityRole="button"
                  accessibilityState={{ disabled, busy: isLoading || (isCurrent && cancelling) }}
                  style={({ hovered, pressed }: any) => [
                    webStyles.planButton,
                    plan.tier === 'free' && webStyles.planButtonFree,
                    plan.tier !== 'free' && webStyles.planButtonPaid,
                    isCurrent && plan.tier === 'free' && webStyles.planButtonCurrent,
                    isCurrent && plan.tier !== 'free' && webStyles.planButtonCancel,
                    disabled && webStyles.planButtonDisabled,
                    (hovered || pressed) && !disabled && plan.tier !== 'free' && !isCurrent && webStyles.planButtonPaidHover,
                    pressed && !disabled && webStyles.buttonPressed,
                  ]}
                >
                  {isLoading || (isCurrent && cancelling)
                    ? <ActivityIndicator size="small" color={isCurrent ? '#FB7185' : '#FFFFFF'} />
                    : (
                      <>
                        <Text style={[
                          webStyles.planButtonText,
                          plan.tier === 'free' && webStyles.planButtonTextFree,
                          isCurrent && webStyles.planButtonTextCurrent,
                          isCurrent && plan.tier !== 'free' && webStyles.planButtonTextCancel,
                        ]}>
                          {actionLabel}
                        </Text>
                        {!isCurrent && plan.tier !== 'free' && (
                          <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
                        )}
                      </>
                    )}
                </Pressable>
              </View>
            );
          })}
        </View>

        <View style={webStyles.footer}>
          <Ionicons name="shield-checkmark-outline" size={14} color="#6B7280" />
          <Text style={webStyles.footerText}>Cancele quando quiser. Sem fidelidade.</Text>
        </View>
      </View>
    );
  }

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

const webStyles = StyleSheet.create({
  content: { width: '100%', maxWidth: 1480, alignSelf: 'center', paddingBottom: 24 },
  currentPlan: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#14171D', borderWidth: 1, borderColor: '#292D37',
    borderRadius: 14, padding: 13, marginBottom: 18,
  },
  currentPlanIcon: {
    width: 38, height: 38, borderRadius: 11,
    backgroundColor: 'rgba(225, 29, 72, 0.12)',
    alignItems: 'center', justifyContent: 'center',
  },
  currentPlanCopy: { flex: 1, minWidth: 0 },
  eyebrow: { color: '#7C8492', fontFamily: F.bodyB, fontSize: 8, letterSpacing: 1.1 },
  currentPlanName: { color: '#FFFFFF', fontFamily: F.dispS, fontSize: 14, marginTop: 3 },
  currentPlanMeta: { color: '#9CA3AF', fontFamily: F.body, fontSize: 10, marginTop: 3 },
  activeTag: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: 'rgba(34, 197, 94, 0.1)', borderRadius: 20,
    paddingHorizontal: 8, paddingVertical: 5,
  },
  activeDot: { width: 5, height: 5, borderRadius: 3, backgroundColor: '#22C55E' },
  activeTagText: { color: '#4ADE80', fontFamily: F.bodyB, fontSize: 8, letterSpacing: 0.4 },
  billingHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 18, marginBottom: 14 },
  billingHeaderStack: { flexDirection: 'column', alignItems: 'stretch', gap: 12 },
  sectionTitle: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 16 },
  sectionSubtitle: { color: '#8B93A1', fontFamily: F.body, fontSize: 10, marginTop: 4 },
  savingsTag: {
    backgroundColor: 'rgba(34, 197, 94, 0.1)', borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.25)', borderRadius: 20,
    paddingHorizontal: 8, paddingVertical: 5,
  },
  savingsTagText: { color: '#4ADE80', fontFamily: F.bodyB, fontSize: 8, letterSpacing: 0.4 },
  billingToggle: {
    flexDirection: 'row', gap: 4, padding: 4, width: 250,
    backgroundColor: '#111318', borderWidth: 1, borderColor: '#242832', borderRadius: 11,
  },
  billingToggleMobile: { width: '100%' },
  billingOption: {
    flex: 1, minHeight: 36, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 7, borderRadius: 8,
  },
  billingOptionActive: { backgroundColor: '#272B34' },
  billingOptionHover: { backgroundColor: '#1C2028' },
  billingOptionText: { color: '#89909D', fontFamily: F.bodyM, fontSize: 11 },
  billingOptionTextActive: { color: '#FFFFFF', fontFamily: F.bodyB },
  billingDiscount: { color: '#4ADE80', fontFamily: F.bodyB, fontSize: 8 },
  messageBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: 'rgba(34, 197, 94, 0.07)', borderWidth: 1,
    borderColor: 'rgba(34, 197, 94, 0.18)', borderRadius: 10,
    padding: 10, marginTop: 12,
  },
  messageText: { flex: 1, color: '#BBF7D0', fontFamily: F.body, fontSize: 10, lineHeight: 15 },
  confirmBox: {
    backgroundColor: '#191419', borderWidth: 1, borderColor: 'rgba(225, 29, 72, 0.5)',
    borderRadius: 12, padding: 13, marginTop: 12,
  },
  confirmHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  confirmTitle: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 12 },
  confirmBody: { color: '#A1A1AA', fontFamily: F.body, fontSize: 10, lineHeight: 15, marginTop: 7 },
  confirmActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 12 },
  cancelBackButton: {
    minHeight: 34, justifyContent: 'center', paddingHorizontal: 12,
    borderWidth: 1, borderColor: '#30343E', borderRadius: 8,
  },
  cancelBackText: { color: '#D1D5DB', fontFamily: F.bodyM, fontSize: 10 },
  cancelConfirmButton: {
    minWidth: 135, minHeight: 34, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 12, backgroundColor: '#E11D48', borderRadius: 8,
  },
  cancelConfirmText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 10 },
  loading: {
    flexDirection: 'row', alignItems: 'center', gap: 9,
    paddingVertical: 10, marginTop: 9,
  },
  loadingText: { color: '#9CA3AF', fontFamily: F.body, fontSize: 10 },
  plans: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', marginTop: 2 },
  planCard: {
    backgroundColor: '#13151A', borderWidth: 1, borderColor: '#272B34',
    borderRadius: 16, padding: 18, minHeight: 350, flexShrink: 0,
  },
  planCardRecommended: {
    backgroundColor: '#17151A', borderColor: 'rgba(225, 29, 72, 0.72)',
  },
  planCardCurrent: {
    backgroundColor: 'rgba(34, 197, 94, 0.035)', borderColor: 'rgba(34, 197, 94, 0.62)',
  },
  planCardHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10 },
  planNameBlock: { flex: 1, minWidth: 0 },
  planName: { color: '#FFFFFF', fontFamily: F.disp, fontSize: 16 },
  planDescription: { color: '#8B93A1', fontFamily: F.body, fontSize: 9.5, marginTop: 3 },
  currentBadge: {
    backgroundColor: '#22C55E', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4,
  },
  currentBadgeText: { color: '#052E16', fontFamily: F.monoB, fontSize: 7.5, letterSpacing: 0.5 },
  recommendedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#E11D48', borderRadius: 20, paddingHorizontal: 8, paddingVertical: 4,
  },
  recommendedBadgeText: { color: '#FFFFFF', fontFamily: F.monoB, fontSize: 7, letterSpacing: 0.35 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 11 },
  price: { color: '#FFFFFF', fontFamily: F.dispX, fontSize: 27, lineHeight: 33 },
  period: { color: '#9CA3AF', fontFamily: F.body, fontSize: 10 },
  yearlyNote: { color: '#7C8492', fontFamily: F.body, fontSize: 9, marginTop: 1 },
  planMetaRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 8, marginTop: 8,
  },
  limitPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(34, 197, 94, 0.08)', borderRadius: 20,
    paddingHorizontal: 8, paddingVertical: 5,
  },
  limitText: { color: '#4ADE80', fontFamily: F.bodyB, fontSize: 9.5 },
  billingCaption: { color: '#6B7280', fontFamily: F.body, fontSize: 8.5 },
  benefits: { gap: 7, marginTop: 12, paddingTop: 11, borderTopWidth: 1, borderTopColor: '#232630' },
  benefitRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  checkIcon: {
    width: 15, height: 15, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(34, 197, 94, 0.13)',
  },
  benefit: { flex: 1, color: '#C4C9D2', fontFamily: F.body, fontSize: 10 },
  planButton: {
    minHeight: 38, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, borderRadius: 9, marginTop: 13, paddingHorizontal: 12,
  },
  planButtonFree: { backgroundColor: '#1B1E25', borderWidth: 1, borderColor: '#343944' },
  planButtonPaid: { backgroundColor: '#E11D48' },
  planButtonPaidHover: { backgroundColor: '#BE123C' },
  planButtonCurrent: {
    backgroundColor: 'transparent', borderWidth: 1, borderColor: 'rgba(34, 197, 94, 0.65)',
  },
  planButtonCancel: {
    backgroundColor: 'rgba(225, 29, 72, 0.08)', borderWidth: 1, borderColor: 'rgba(225, 29, 72, 0.45)',
  },
  planButtonDisabled: { opacity: 0.55 },
  planButtonText: { color: '#FFFFFF', fontFamily: F.bodyB, fontSize: 10.5 },
  planButtonTextFree: { color: '#D1D5DB' },
  planButtonTextCurrent: { color: '#4ADE80' },
  planButtonTextCancel: { color: '#FB7185' },
  buttonHover: { backgroundColor: '#242832' },
  buttonPressed: { opacity: 0.78 },
  footer: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7,
    marginTop: 16, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#20232B',
  },
  footerText: { color: '#6B7280', fontFamily: F.body, fontSize: 9 },
});
