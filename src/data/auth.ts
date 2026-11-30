import { Platform } from 'react-native';
import { AUTH_FLOW_TYPE, supabase } from './client';
import { LEGAL_VERSION } from '../legal/documents';
import { SubscriptionTier } from '../domain/types';
import { unregisterPushNotifications } from '../services/native';

export type AuthRole = 'coach' | 'student';

// Redirect de recuperação por plataforma. O esquema registrado no app é `vsfit`;
// `vsfit-personal` é apenas o slug do Expo e não está registrado no Android/iOS.
const NATIVE_RECOVERY_REDIRECT = 'vsfit://reset-password';
const WEB_RECOVERY_REDIRECT = 'https://vsfit-personal-preview-9hj8lhzrw-lslp3s-projects.vercel.app/reset-password';

export const RECOVERY_REDIRECT = Platform.OS === 'web' ? WEB_RECOVERY_REDIRECT : NATIVE_RECOVERY_REDIRECT;

const EXPECTED_RECOVERY_URL = new URL(RECOVERY_REDIRECT);

export function isRecoveryUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === EXPECTED_RECOVERY_URL.protocol &&
      parsed.host === EXPECTED_RECOVERY_URL.host &&
      parsed.pathname === EXPECTED_RECOVERY_URL.pathname &&
      parsed.username === '' &&
      parsed.password === ''
    );
  } catch {
    return false;
  }
}

export const INVALID_RECOVERY_LINK_MESSAGE =
  'Este link de recuperação é inválido, expirou ou já foi usado. Solicite um novo link.';

// Parâmetros sensíveis observados no callback do auth-js (query ou fragmento):
// access_token, refresh_token, provider_token, provider_refresh_token, token,
// code, sb_flow_id, type, expires_in, expires_at, token_type, error, error_code,
// error_description. Nenhum parâmetro de callback é necessário após o parse.

export type RecoveryResult = { ok: true } | { ok: false; message: string };

// Token em memória da recuperação atual. Nunca é persistido nem logado.
let recoveryAccessToken: string | null = null;

type ErrorLike = {
  message?: unknown;
  code?: unknown;
  status?: unknown;
  statusCode?: unknown;
  name?: unknown;
};

function errorText(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  const candidate = error as ErrorLike | null;
  return typeof candidate?.message === 'string' ? candidate.message : '';
}

function errorCode(error: unknown): string {
  const candidate = error as ErrorLike | null;
  return [candidate?.code, candidate?.name].filter((value): value is string => typeof value === 'string').join(' ');
}

function errorStatus(error: unknown): number {
  const candidate = error as ErrorLike | null;
  const raw = candidate?.status ?? candidate?.statusCode;
  const status = typeof raw === 'number' ? raw : Number(raw);
  return Number.isFinite(status) ? status : 0;
}

/** Traduz erros comuns sem expor detalhes técnicos nem mensagens em inglês. */
export function getAuthErrorMessage(error: unknown, fallback: string): string {
  const text = errorText(error).toLowerCase();
  const code = errorCode(error).toLowerCase();
  const status = errorStatus(error);
  const combined = `${text} ${code}`;

  if (/fetch|network|offline|timeout|timed out|connection|conectividade/.test(combined)) {
    return 'Sem conexão com a internet. Verifique sua rede e tente novamente.';
  }
  if (status === 429 || /429|too many requests|rate limit|muitas tentativas/.test(combined)) {
    return 'Muitas tentativas em pouco tempo. Aguarde alguns minutos e tente novamente.';
  }
  if ((status >= 500 && status < 600) || /5\d\d|unavailable|internal server error|service unavailable/.test(combined)) {
    return 'O serviço está indisponível no momento. Tente novamente em instantes.';
  }
  if (
    status === 400 || status === 401 || status === 403 || status === 404 ||
    /expired|invalid|otp|token|code|session|jwt|pkce|verifier|already used|reused|not found|unauthorized|forbidden/.test(combined)
  ) {
    return INVALID_RECOVERY_LINK_MESSAGE;
  }
  return fallback;
}

/** Remove query e fragmento do callback, mantendo a rota e o estado do histórico. */
export function clearRecoveryParamsFromUrl(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    if (url.search || url.hash) {
      url.search = '';
      url.hash = '';
      window.history.replaceState(window.history.state, '', url.pathname);
    }
  } catch {
    // Nunca logar a URL: ela pode conter tokens de recuperação.
  }
}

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
    redirectTo: RECOVERY_REDIRECT,
  });
  if (error) {
    throw new Error(getAuthErrorMessage(error, 'Não foi possível enviar o link. Verifique sua conexão e tente novamente.'));
  }
}

export async function updatePassword(password: string) {
  const { error } = await supabase!.auth.updateUser({ password });
  if (error) {
    throw new Error(getAuthErrorMessage(error, 'Não foi possível atualizar a senha. Verifique sua conexão e tente novamente.'));
  }
}

export async function restorePasswordRecovery(url: string): Promise<RecoveryResult> {
  try {
    const parsed = new URL(url);
    const query = parsed.search.replace(/^\?/, '');
    const fragment = parsed.hash.replace(/^#/, '');
    const params = new URLSearchParams(`${query}&${fragment}`);

    if (params.get('error') || params.get('error_code') || params.get('error_description')) {
      return { ok: false, message: INVALID_RECOVERY_LINK_MESSAGE };
    }

    // O client está em implicit. Não trocar um `code` gerado por outro fluxo/client.
    if (AUTH_FLOW_TYPE === 'pkce') {
      const code = params.get('code');
      if (!code) return { ok: false, message: INVALID_RECOVERY_LINK_MESSAGE };
      const flowId = params.get('sb_flow_id') ?? undefined;
      const { data, error } = await supabase!.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
      if (error) {
        return { ok: false, message: getAuthErrorMessage(error, INVALID_RECOVERY_LINK_MESSAGE) };
      }
      recoveryAccessToken = data.session?.access_token ?? null;
      return { ok: true };
    }

    if (params.get('code')) {
      return { ok: false, message: INVALID_RECOVERY_LINK_MESSAGE };
    }
    if (params.get('type') !== 'recovery') {
      return { ok: false, message: INVALID_RECOVERY_LINK_MESSAGE };
    }

    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const expiresIn = Number(params.get('expires_in'));
    const expiresAt = Number(params.get('expires_at'));
    const tokenType = params.get('token_type');
    if (
      !accessToken || !refreshToken || !tokenType ||
      !Number.isFinite(expiresIn) || expiresIn <= 0 ||
      (params.has('expires_at') && (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)))
    ) {
      return { ok: false, message: INVALID_RECOVERY_LINK_MESSAGE };
    }

    // Valida o access token da URL diretamente no Auth. Passar o JWT evita o
    // caminho de refresh do setSession e rejeita token expirado/reutilizado.
    const { data: userData, error: userError } = await supabase!.auth.getUser(accessToken);
    if (userError || !userData.user) {
      return { ok: false, message: getAuthErrorMessage(userError, INVALID_RECOVERY_LINK_MESSAGE) };
    }

    // Após a validação, o token não está expirado; setSession apenas persiste a sessão.
    const { data: sessionData, error: sessionError } = await supabase!.auth.setSession({
      access_token: accessToken,
      refresh_token: refreshToken,
    });
    if (sessionError || !sessionData.session) {
      return { ok: false, message: getAuthErrorMessage(sessionError, INVALID_RECOVERY_LINK_MESSAGE) };
    }
    recoveryAccessToken = accessToken;
    return { ok: true };
  } catch (error) {
    return { ok: false, message: getAuthErrorMessage(error, INVALID_RECOVERY_LINK_MESSAGE) };
  } finally {
    clearRecoveryParamsFromUrl();
  }
}

/** Valida novamente o token da URL antes de liberar a troca de senha, sem refresh. */
export async function hasRecoverySession(): Promise<boolean> {
  if (!recoveryAccessToken) return false;
  const { data, error } = await supabase!.auth.getUser(recoveryAccessToken);
  return !error && !!data.user;
}

export async function signOut() {
  recoveryAccessToken = null;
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
