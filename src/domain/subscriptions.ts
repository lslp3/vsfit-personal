import { BillingCycle, SubscriptionTier } from './types';

export interface SubscriptionPlan {
  tier: SubscriptionTier;
  name: string;
  monthlyPrice: number;
  studentLimit: number;
  benefits: string[];
  recommended?: boolean;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlan[] = [
  {
    tier: 'free',
    name: 'Free',
    monthlyPrice: 0,
    studentLimit: 1,
    benefits: ['Treinos ilimitados', 'Funcionalidades básicas'],
  },
  {
    tier: 'pro',
    name: 'Pro',
    monthlyPrice: 49.9,
    studentLimit: 15,
    recommended: true,
    benefits: ['Treinos ilimitados', 'Exportação em PDF', 'Histórico completo', 'Vídeos HD'],
  },
  {
    tier: 'premium',
    name: 'Premium',
    monthlyPrice: 99.9,
    studentLimit: 50,
    benefits: ['Tudo do Pro incluso', 'Branding personalizado', 'Suporte VIP'],
  },
];

export const SUBSCRIPTION_LIMITS: Record<SubscriptionTier, number> = {
  free: 1,
  pro: 15,
  premium: 50,
};

export const YEARLY_DISCOUNT = 0.2;

export function planMonthlyPrice(plan: SubscriptionPlan, cycle: BillingCycle) {
  return cycle === 'yearly' ? Number((plan.monthlyPrice * (1 - YEARLY_DISCOUNT)).toFixed(2)) : plan.monthlyPrice;
}

export function formatBRL(value: number) {
  return `R$ ${value.toFixed(2).replace('.', ',')}`;
}

export function subscriptionExpiry(cycle: BillingCycle, tier: SubscriptionTier) {
  if (tier === 'free') return null;
  const days = cycle === 'yearly' ? 365 : 30;
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}
