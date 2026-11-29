import { supabase } from './client';
import { LEGAL_VERSION } from '../legal/documents';
import { SubscriptionTier } from '../domain/types';
import { unregisterPushNotifications } from '../services/native';

export type AuthRole = 'coach' | 'student';

const legalConsentMetadata = (acceptedAt: string, role: AuthRole) => ({
  legal_terms_version: LEGAL_VERSION,
  legal_accepted_at: acceptedAt,
  ...(role === 'student' ? { health_data_consent_at: acceptedAt } : {}),
});

export async function signUp(email: string, password: string, name: string, role: AuthRole, acceptedAt: string) {
  const { data, error } = await supabase!.auth.signUp({
    email, password,
    options: { data: { name, role, ...legalConsentMetadata(acceptedAt, role) } },
  });
  if (error) throw error;
  return data.user;
}

export async function signUpWithInvite(email: string, password: string, name: string, inviteCode: string, acceptedAt: string) {
  const { data: authData, error: authErr } = await supabase!.auth.signUp({
    email, password,
    options: { data: {
      name, role: 'student', invite_code: inviteCode.trim().toUpperCase(),
      ...legalConsentMetadata(acceptedAt, 'student'),
    } },
  });
  if (authErr) {
    throw new Error(authErr.message || 'Falha ao criar conta.');
  }
  if (!authData.user) throw new Error('Falha ao criar conta.');

  return authData.user;
}

export async function linkStudentWithInvite(inviteCode: string) {
  const { error } = await supabase!.rpc('link_student_with_invite', {
    p_invite_code: inviteCode.trim().toUpperCase(),
  });
  if (error) throw new Error(error.message || 'Não foi possível vincular o convite.');
}

export async function acceptStudentInvite(
  email: string,
  password: string,
  name: string,
  inviteCode: string,
  acceptedAt: string,
) {
  try {
    const user = await signIn(email, password);
    const { error: consentError } = await supabase!.auth.updateUser({
      data: legalConsentMetadata(acceptedAt, 'student'),
    });
    if (consentError) throw consentError;
    await linkStudentWithInvite(inviteCode);
    return { user, needsEmailConfirmation: false };
  } catch (signInError) {
    if ((signInError as { code?: string })?.code !== 'invalid_credentials') {
      throw signInError;
    }

    if (!name.trim()) {
      throw new Error('Conta não encontrada. Se ainda não tem conta, informe seu nome para criá-la com o convite.');
    }

    const user = await signUpWithInvite(email, password, name, inviteCode, acceptedAt);
    if (user.identities?.length === 0) {
      throw new Error('Esta conta já existe. Confira a senha ou use a opção de entrar com seus dados.');
    }

    const { data, error } = await supabase!.auth.getSession();
    if (error) throw error;
    if (!data.session) return { user, needsEmailConfirmation: true };

    await linkStudentWithInvite(inviteCode);
    return { user, needsEmailConfirmation: false };
  }
}

export async function signIn(email: string, password: string) {
  const { data, error } = await supabase!.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

export async function requestPasswordReset(email: string) {
  const { error } = await supabase!.auth.resetPasswordForEmail(email.trim(), {
    redirectTo: 'vsfit-personal://reset-password',
  });
  if (error) throw error;
}

export async function updatePassword(password: string) {
  const { error } = await supabase!.auth.updateUser({ password });
  if (error) throw error;
}

export async function restorePasswordRecovery(url: string) {
  const query = url.split('?')[1]?.split('#')[0] ?? '';
  const fragment = url.split('#')[1] ?? '';
  const params = new URLSearchParams(`${query}&${fragment}`);
  const code = params.get('code');

  if (code) {
    const { error } = await supabase!.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }

  const accessToken = params.get('access_token');
  const refreshToken = params.get('refresh_token');
  if (params.get('type') !== 'recovery' || !accessToken || !refreshToken) return false;

  const { error } = await supabase!.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) throw error;
  return true;
}

export async function signOut() {
  try {
    await unregisterPushNotifications();
  } catch {}
  const { error } = await supabase!.auth.signOut();
  if (error) throw error;
}

export function onAuthChange(cb: (user: any, event: string) => void) {
  const { data: { subscription } } = supabase!.auth.onAuthStateChange((event, session) => {
    cb(session?.user ?? null, event);
  });
  return () => subscription.unsubscribe();
}

export async function getCurrentUser() {
  const { data } = await supabase!.auth.getUser();
  return data.user;
}

/** Lê o plano direto de profiles para travar o onboarding e mostrar o plano atual. */
export async function getSubscriptionProfile(userId?: string): Promise<{
  tier: SubscriptionTier | null;
  expiresAt: string | null;
  lastPaymentId: string | null;
}> {
  const id = userId ?? (await getCurrentUser())?.id;
  if (!id) return { tier: null, expiresAt: null, lastPaymentId: null };
  const { data, error } = await supabase!
    .from('profiles')
    .select('subscription_tier, subscription_expires_at, subscription_last_payment_id')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return {
    tier: (data?.subscription_tier as SubscriptionTier | null) ?? null,
    expiresAt: data?.subscription_expires_at ?? null,
    lastPaymentId: data?.subscription_last_payment_id ?? null,
  };
}
