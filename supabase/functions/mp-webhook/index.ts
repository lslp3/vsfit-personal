// Edge Function: webhook do Mercado Pago. Ativa o plano após pagamento aprovado.
// Deploy: supabase functions deploy mp-webhook --no-verify-jwt
// Secrets: MP_ACCESS_TOKEN, MP_WEBHOOK_SECRET, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

type PlanTier = 'pro' | 'premium';
type BillingCycle = 'monthly' | 'yearly';
type Row = Record<string, any>;

const MP_API = 'https://api.mercadopago.com';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SB_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN') ?? '';
const MP_WEBHOOK_SECRET = Deno.env.get('MP_WEBHOOK_SECRET') ?? '';

const BASE_PRICES: Record<PlanTier, number> = {
  pro: 4990,
  premium: 9990,
};
const YEARLY_DISCOUNT = 0.2;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** O Mercado Pago exige uma resposta rápida e 2xx; qualquer falha é ignorada com log. */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}

function ignored(reason: string) {
  return json({ ok: true, ignored: true, reason });
}

function authHeaders() {
  return {
    apikey: SERVICE_KEY,
    Authorization: `Bearer ${SERVICE_KEY}`,
    Accept: 'application/json',
  };
}

function priceFor(plan: PlanTier, cycle: BillingCycle): number {
  return cycle === 'yearly'
    ? Math.round(BASE_PRICES[plan] * (1 - YEARLY_DISCOUNT))
    : BASE_PRICES[plan];
}

function parseSignatureHeader(header: string): { ts?: string; hash?: string } {
  let ts: string | undefined;
  let hash: string | undefined;
  for (const part of header.split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim().toLowerCase();
    const value = part.slice(eq + 1).trim();
    if (!value) continue;
    if (key === 'ts') ts = value;
    else if (/^v\d+$/.test(key) && !hash) hash = value;
  }
  return { ts, hash };
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**Manifest documentado: id:<data.id>;request-id:<x-request-id>;ts:<ts>; */
async function isValidWebhookSignature(request: Request, dataId: string): Promise<boolean> {
  const { ts, hash } = parseSignatureHeader(request.headers.get('x-signature') ?? '');
  const requestId = (request.headers.get('x-request-id') ?? '').trim();
  if (!ts || !/^\d+$/.test(ts) || !hash || !requestId) return false;

  const manifest = `id:${dataId};request-id:${requestId};ts:${ts};`;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(MP_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(manifest));
  const computed = Array.from(new Uint8Array(signature))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  return constantTimeEquals(computed, hash.toLowerCase());
}

async function fetchPayment(paymentId: string): Promise<Row> {
  const response = await fetch(`${MP_API}/v1/payments/${encodeURIComponent(paymentId)}`, {
    headers: {
      Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
      'Content-Type': 'application/json',
    },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(`Mercado Pago ${response.status}: ${raw}`);
  return JSON.parse(raw) as Row;
}

async function currentPaymentId(userId: string): Promise<string | null> {
  const response = await fetch(
    `${SB_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}&select=subscription_last_payment_id`,
    { headers: authHeaders() },
  );
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
  const rows: Row[] = await response.json();
  return rows[0]?.subscription_last_payment_id ?? null;
}

async function activatePlan(
  userId: string,
  plan: PlanTier,
  cycle: BillingCycle,
  paymentId: string,
): Promise<void> {
  // Mensal: 30 dias. Anual: 365 dias (mantém o desconto de 20% da UI).
  const days = cycle === 'yearly' ? 365 : 30;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();

  const response = await fetch(`${SB_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    headers: {
      ...authHeaders(),
      'Content-Type': 'application/json',
      Prefer: 'return=minimal',
    },
    body: JSON.stringify({
      subscription_tier: plan,
      subscription_expires_at: expiresAt,
      subscription_last_payment_id: paymentId,
    }),
  });
  if (!response.ok) throw new Error(`Supabase ${response.status}: ${await response.text()}`);
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  // Resposta sempre 2xx: o MP não reenvia a notificação e a latência é mínima.
  if (request.method !== 'POST') return ignored('método não é POST');

  if (!SB_URL || !SERVICE_KEY || !MP_ACCESS_TOKEN || !MP_WEBHOOK_SECRET) {
    console.error('Configuração ausente: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, MP_ACCESS_TOKEN ou MP_WEBHOOK_SECRET.');
    return ignored('função não configurada');
  }

  const url = new URL(request.url);
  let payload: Row = {};
  try {
    payload = await request.json();
  } catch {
    console.error('Webhook recebeu body inválido.');
    return ignored('body inválido');
  }

  const dataId = url.searchParams.get('data.id') ?? payload?.data?.id ?? payload?.data_id;
  if (!dataId) {
    console.error('Webhook sem data.id.');
    return ignored('data.id ausente');
  }

  try {
    if (!(await isValidWebhookSignature(request, String(dataId)))) {
      console.error('Assinatura inválida no webhook do Mercado Pago.');
      return ignored('assinatura inválida');
    }
  } catch (error) {
    console.error('Falha ao validar assinatura do webhook:', error);
    return ignored('assinatura inválida');
  }

  const topic = payload?.type ?? url.searchParams.get('topic');
  if (topic !== 'payment') return ignored('topic não é payment');

  try {
    const payment = await fetchPayment(String(dataId));
    if (payment?.status !== 'approved') {
      return ignored(`status=${payment?.status ?? 'unknown'}`);
    }

    const metadata = payment?.metadata ?? {};
    const userId = String(metadata.user_id ?? '');
    const plan = String(metadata.plan_tier ?? '') as PlanTier;
    const cycle = (metadata.billing_cycle === 'yearly' ? 'yearly' : 'monthly') as BillingCycle;

    if (!UUID_RE.test(userId) || (plan !== 'pro' && plan !== 'premium')) {
      console.error('Metadata sem usuário ou plano válido:', metadata);
      return ignored('metadata inválida');
    }

    const expectedAmount = priceFor(plan, cycle) / 100;
    const paidAmount = Number(payment.transaction_amount ?? 0);
    if (payment.currency_id !== 'BRL' || Math.abs(paidAmount - expectedAmount) > 0.001) {
      console.error('Valor/currency divergente do plano:', { plan, cycle, expectedAmount, paidAmount, currency: payment.currency_id });
      return ignored('valor divergente do plano');
    }

    const paymentId = String(payment.id ?? dataId);
    if ((await currentPaymentId(userId)) === paymentId) {
      return json({ ok: true, duplicate: true });
    }

    await activatePlan(userId, plan, cycle, paymentId);
    return json({ ok: true, activated: { userId, plan, cycle, paymentId } });
  } catch (error) {
    console.error('Falha ao processar webhook do Mercado Pago:', error);
    return ignored('erro ao processar pagamento');
  }
});
