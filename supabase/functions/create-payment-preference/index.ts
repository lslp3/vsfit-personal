// Edge Function: cria preferência do Mercado Pago Checkout Pro (REST puro).
// Deploy: supabase functions deploy create-payment-preference --no-verify-jwt
// Secrets: MP_ACCESS_TOKEN (SUPABASE_URL e SUPABASE_ANON_KEY são injetados pelo Supabase).

type PlanTier = 'pro' | 'premium';
type BillingCycle = 'monthly' | 'yearly';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SB_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN') ?? '';

// Valores em REAIS (decimal), como a API do Mercado Pago espera para BRL.
const BASE_PRICES: Record<PlanTier, number> = { pro: 49.9, premium: 99.9 };
const YEARLY_DISCOUNT = 0.2;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function priceFor(plan: PlanTier, cycle: BillingCycle): number {
  const price = cycle === 'yearly' ? BASE_PRICES[plan] * (1 - YEARLY_DISCOUNT) : BASE_PRICES[plan];
  return Number(price.toFixed(2));
}

/** Mesmo com --no-verify-jwt, validamos o JWT contra o Supabase Auth. */
async function authenticatedUserId(request: Request): Promise<string | null> {
  const auth = request.headers.get('authorization') ?? '';
  const token = auth.replace(/^Bearer\s+/i, '').trim();
  if (!token || !SB_URL || !ANON_KEY) return null;

  const response = await fetch(`${SB_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!response.ok) return null;

  const user = await response.json();
  return typeof user?.id === 'string' ? user.id : null;
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  if (!MP_ACCESS_TOKEN || !SB_URL || !ANON_KEY) {
    console.error('Configuração ausente: MP_ACCESS_TOKEN, SUPABASE_URL ou SUPABASE_ANON_KEY.');
    return json({ error: 'Pagamentos não configurados.' }, 500);
  }

  let body: { plan?: unknown; userId?: unknown; cycle?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body inválido.' }, 400);
  }

  const plan = body.plan as PlanTier;
  const userId = String(body.userId ?? '');
  const cycle = (body.cycle === 'yearly' ? 'yearly' : 'monthly') as BillingCycle;

  if (plan !== 'pro' && plan !== 'premium') {
    return json({ error: 'Plano inválido. Use pro ou premium.' }, 400);
  }
  if (!userId) return json({ error: 'userId é obrigatório.' }, 400);

  const authUserId = await authenticatedUserId(request);
  if (!authUserId) return json({ error: 'Sessão expirada — entre novamente.' }, 401);
  if (authUserId !== userId) return json({ error: 'Usuário não autorizado para este plano.' }, 403);

  try {
    const response = await fetch('https://api.mercadopago.com/checkout/preferences', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${MP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        items: [{
          id: plan,
          title: `VSFIT ${plan.toUpperCase()}`,
          quantity: 1,
          currency_id: 'BRL',
          unit_price: priceFor(plan, cycle),
        }],
        external_reference: userId,
        metadata: { user_id: userId, plan_tier: plan, billing_cycle: cycle },
        back_urls: {
          success: 'vsfit://payment/success',
          failure: 'vsfit://payment/failure',
          pending: 'vsfit://payment/pending',
        },
        auto_return: 'approved',
      }),
    });

    const raw = await response.text();
    if (!response.ok) {
      console.error(`Mercado Pago ${response.status}: ${raw}`);
      return json({ error: 'Não foi possível iniciar o pagamento.' }, 502);
    }

    const data = JSON.parse(raw);
    if (typeof data?.init_point !== 'string' || !data.init_point) {
      console.error('Resposta do Mercado Pago sem init_point:', raw);
      return json({ error: 'O Mercado Pago não retornou um link de pagamento.' }, 502);
    }

    return json({ init_point: data.init_point });
  } catch (error) {
    console.error('Falha ao criar preferência no Mercado Pago:', error);
    return json({ error: 'Não foi possível iniciar o pagamento.' }, 502);
  }
});
