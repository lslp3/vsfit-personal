// Edge Function: cancela a assinatura do Personal e volta para o plano free.
// Deploy: supabase functions deploy cancel-subscription --no-verify-jwt
// Secrets: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (injetados pelo Supabase).

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const SB_URL = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
const ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'content-type': 'application/json' },
  });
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

  if (!SB_URL || !ANON_KEY || !SERVICE_KEY) {
    console.error('Configuração ausente: SUPABASE_URL, SUPABASE_ANON_KEY ou SUPABASE_SERVICE_ROLE_KEY.');
    return json({ error: 'Função não configurada.' }, 500);
  }

  let body: { userId?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body inválido.' }, 400);
  }

  const userId = String(body.userId ?? '');
  if (!userId) return json({ error: 'userId é obrigatório.' }, 400);

  const authUserId = await authenticatedUserId(request);
  if (!authUserId) return json({ error: 'Sessão expirada — entre novamente.' }, 401);
  if (authUserId !== userId) return json({ error: 'Usuário não autorizado.' }, 403);

  try {
    const response = await fetch(
      `${SB_URL}/rest/v1/profiles?id=eq.${encodeURIComponent(userId)}`,
      {
        method: 'PATCH',
        headers: {
          apikey: SERVICE_KEY,
          Authorization: `Bearer ${SERVICE_KEY}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Prefer: 'return=minimal',
        },
        body: JSON.stringify({
          subscription_tier: 'free',
          subscription_expires_at: null,
        }),
      },
    );

    if (!response.ok) {
      const detail = await response.text();
      console.error(`Supabase ${response.status}: ${detail}`);
      return json({ error: 'Não foi possível cancelar a assinatura.' }, 502);
    }

    return json({ success: true, message: 'Assinatura cancelada' });
  } catch (error) {
    console.error('Falha ao cancelar assinatura:', error);
    return json({ error: 'Não foi possível cancelar a assinatura.' }, 502);
  }
});
