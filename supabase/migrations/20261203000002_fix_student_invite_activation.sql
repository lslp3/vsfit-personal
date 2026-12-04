create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  provided_invite_code text := upper(trim(coalesce(new.raw_user_meta_data->>'invite_code', '')));
  linked_student_id uuid;
begin
  insert into public.profiles (id, role, name, email)
  values (
    new.id,
    case when provided_invite_code <> '' then 'student' else coalesce(new.raw_user_meta_data->>'role', 'coach') end,
    coalesce(new.raw_user_meta_data->>'name', 'Personal'),
    new.email
  )
  on conflict (id) do nothing;

  if provided_invite_code <> '' then
    update public.students as st
    set profile_id = new.id, status = 'ativo', email = new.email
    where upper(st.invite_code) = provided_invite_code
      and st.guardian_consent_at is not null
      and (st.profile_id is null or st.profile_id = new.id)
    returning id into linked_student_id;

    if linked_student_id is null then
      raise exception 'Código de convite inválido, já utilizado ou sem confirmação de idade/autorização do responsável.';
    end if;

    update public.profiles set role = 'student' where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function public.link_student_with_invite(p_invite_code text)
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  current_user_id uuid := auth.uid();
  linked_student_id uuid;
  account_email text;
begin
  if current_user_id is null then
    raise exception 'Entre na sua conta antes de vincular o convite.';
  end if;

  select email into account_email from auth.users where id = current_user_id;

  update public.students as st
  set profile_id = current_user_id, status = 'ativo', email = account_email
  where upper(st.invite_code) = upper(trim(coalesce(p_invite_code, '')))
    and st.guardian_consent_at is not null
    and (st.profile_id is null or st.profile_id = current_user_id)
  returning id into linked_student_id;

  if linked_student_id is null then
    raise exception 'Código de convite inválido, já utilizado ou sem confirmação de idade/autorização do responsável.';
  end if;

  update public.profiles set role = 'student' where id = current_user_id;
end;
$$;

revoke all on function public.link_student_with_invite(text) from public;
grant execute on function public.link_student_with_invite(text) to authenticated;

update public.students as st
set status = 'ativo'
from public.profiles as p
where p.id = st.profile_id
  and p.role = 'student'
  and st.status = 'pendente'
  and st.guardian_consent_at is not null;

notify pgrst, 'reload schema';
