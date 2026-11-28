-- ============================================================
-- ASSINATURA DO PERSONAL · planos free/pro/premium
-- ============================================================

-- Sem DEFAULT 'free': NULL identifica o personal que ainda não passou pelo onboarding.
alter table public.profiles
  add column if not exists subscription_tier text
    check (subscription_tier in ('free', 'pro', 'premium')),
  add column if not exists subscription_expires_at timestamptz,
  add column if not exists subscription_last_payment_id text;

-- Seleção obrigatória do plano no onboarding. SECURITY DEFINER mantém o
-- cliente incapaz de gravar um tier fora da whitelist.
create or replace function public.select_subscription_plan(
  p_tier text,
  p_cycle text default 'monthly'
)
returns table (subscription_tier text, subscription_expires_at timestamptz)
language plpgsql
security definer
set search_path = public as $$
declare
  v_expires timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Entre na sua conta para escolher um plano.';
  end if;
  if p_tier not in ('free', 'pro', 'premium') then
    raise exception 'Plano inválido.';
  end if;
  if p_cycle not in ('monthly', 'yearly') then
    raise exception 'Ciclo de cobrança inválido.';
  end if;

  if p_tier = 'free' then
    v_expires := null;
  else
    v_expires := now() + case
      when p_cycle = 'yearly' then interval '1 year'
      else interval '1 month'
    end;
  end if;

  update public.profiles
  set subscription_tier = p_tier,
      subscription_expires_at = v_expires
  where id = auth.uid();

  return query select p_tier, v_expires;
end $$;

revoke all on function public.select_subscription_plan(text, text) from public;
grant execute on function public.select_subscription_plan(text, text) to authenticated;

-- O aluno também precisa enxergar o plano do personal (sem expor escrita).
-- Precisa de DROP: CREATE OR REPLACE não muda o tipo de retorno de uma função existente.
drop function if exists public.get_coach_profile_for_student();
create or replace function public.get_coach_profile_for_student()
returns table (
  id uuid, name text, email text, cref text, avatar_url text,
  subscription_tier text, subscription_expires_at timestamptz
)
language sql stable security definer set search_path = public as $$
  select p.id, p.name, p.email, p.cref, p.avatar_url,
         p.subscription_tier, p.subscription_expires_at
  from public.profiles p
  join public.students s on s.coach_id = p.id
  where s.profile_id = auth.uid()
  limit 1;
$$;
grant execute on function public.get_coach_profile_for_student() to authenticated;

notify pgrst, 'reload schema';
