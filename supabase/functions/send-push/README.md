# Push notifications (Expo + Supabase Edge Function)

Envia notificação de sistema mesmo com o app fechado para:

- nova mensagem (aluno → personal e personal → aluno);
- treino finalizado (aluno → personal);
- novo treino avulso ou programa atribuído (personal → aluno).

## 1. Banco de dados

Execute `supabase/migrations/20261128000000_push_notifications.sql` e
`supabase/migrations/20261203000001_student_publication_push.sql` no SQL Editor
(ou `supabase db push`). Eles criam `push_tokens`, as RPCs de token e os triggers
em `messages`, `sessions`, `workouts` e `programs`.

Enquanto `function_url` ou `webhook_secret` estiverem vazios em `push_webhook_config`, os triggers simplesmente não disparam nada.

## 2. Edge Function

Gere um segredo e configure no Supabase:

```bash
supabase secrets set PUSH_WEBHOOK_SECRET=SEU_SEGREDO_ALEATORIO
supabase functions deploy send-push --no-verify-jwt
```

Depois informe a URL da função e o mesmo segredo no banco:

```sql
update public.push_webhook_config
set function_url = 'https://SEU-PROJETO.supabase.co/functions/v1/send-push',
    webhook_secret = 'SEU_SEGREDO_ALEATORIO',
    updated_at = now()
where id = 1;
```

A URL aparece no painel do Supabase em **Edge Functions → send-push**. O segredo precisa ser idêntico ao usado em `supabase secrets set`.

## 3. App Expo

1. `eas init` (ou crie o projeto no EAS) e copie o **Project ID**.
2. Coloque esse ID no `.env`:

```env
EXPO_PUBLIC_EXPO_PROJECT_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
```

3. Configure as credenciais de push:

```bash
eas credentials
```

4. Gere um build de produção (push não funciona de forma confiável no Expo Go):

```bash
eas build -p android --profile production
eas build -p ios --profile production
```

O app pede permissão ao abrir e salva o token do Expo em `push_tokens` para o perfil logado. No logout, o token é removido.

## 4. Teste

- Feche o app no dispositivo do aluno e envie uma mensagem: o personal deve receber o push.
- Atribua um treino avulso ou programa ao aluno: ele deve receber o push no celular.
- Feche o app no dispositivo do personal e finalize um treino no aluno: o personal deve receber “<aluno> finalizou o treino”.
- Toque na notificação: o app abre a conversa, o treino ou a lista de programas.

Se nada chegar, verifique:

```bash
supabase functions logs send-push
```

e confirme que `push_webhook_config` está preenchido e que o perfil destinatário tem pelo menos um token em `public.push_tokens`.
