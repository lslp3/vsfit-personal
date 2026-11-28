// Edge Function: cria uma preferência do Mercado Pago Checkout Pro via REST puro.
// Deploy: supabase functions deploy create-payment-preference --no-verify-jwt
// Secrets: MP_ACCESS_TOKEN (SUPABASE_URL e SUPABASE_ANON_KEY são injetados pelo Supabase).

type PlanTier = 'pro' | 'premium';
type BillingCycle = 'monthly' | 'yearly';

const MP_API = 'https://api.mercadopago.com';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SB_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const MP_ACCESS_TOKEN = Deno.env.get('MP_ACCESS_TOKEN') ?? '';

// Valores em CENTAVOS inteiros, conforme o catálogo do app.
const BASE_PRICES: Record<PlanTier, number> = {
  pro: 4990,
  premium: 9990,
};
const YEARLY_DISCOUNT = 0.2;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
}

function priceFor(plan: PlanTier, cycle: BillingCycle): number {
  return cycle === 'yearly'
    ? Math.round(BASE_PRICES[plan] * (1 - YEARLY_DISCOUNT))
    : BASE_PRICES[plan];
}

/** Mesmo com --no-verify-jwt, validamos o JWT do Supabase manualmente. */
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

  // Nunca chamar a API do Mercado Pago sem token configurado.
  if (!MP_ACCESS_TOKEN) {
    console.error('MP_ACCESS_TOKEN não configurado.');
    return json({ error: 'Pagamentos não configurados.' }, 500);
  }
  if (!SB_URL || !ANON_KEY) {
    console.error('SUPABASE_URL ou SUPABASE_ANON_KEY não configurados.');
    return json({ error: 'Autenticação não configurada.' }, 500);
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
    const response = await fetch(`${MP_API}/checkout/preferences`, {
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
          // currency_id explícito garante a exibição em R$ na tela do checkout.
          currency_id: 'BRL',
          unit_price: priceFor(plan, cycle),
        }],
        external_reference: userId,
        metadata: {
          user_id: userId,
          plan_tier: plan,
          billing_cycle: cycle,
        },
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

    const preference = JSON.parse(raw);
    if (typeof preference?.init_point !== 'string' || !preference.init_point) {
      console.error('Resposta do Mercado Pago sem init_point:', raw);
      return json({ error: 'O Mercado Pago não retornou um link de pagamento.' }, 502);
    }

    return json({ init_point: preference.init_point });
  } catch (error) {
    console.error('Falha ao criar preferência no Mercado Pago:', error);
    return json({ error: 'Não foi possível iniciar o pagamento.' }, 502);
  }
});
