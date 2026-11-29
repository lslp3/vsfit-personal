# Mercado Pago Checkout Pro

## 1. Secrets no Supabase

Dashboard do projeto → **Project Settings → Edge Functions → Secrets** (em projetos antigos: **Settings → API → Secrets**).

Adicione:

```text
MP_ACCESS_TOKEN=APP_USR-...   # token de produção ou TEST-... para testes
MP_WEBHOOK_SECRET=...         # senha gerada em Suas integrações > Webhooks
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` já são injetados pelo Supabase nas Edge Functions.

Nunca coloque esses valores no app React Native. O frontend chama apenas a função `create-payment-preference`.

## 2. Deploy

```bash
supabase functions deploy create-payment-preference --no-verify-jwt
supabase functions deploy mp-webhook --no-verify-jwt
supabase functions deploy cancel-subscription --no-verify-jwt
```

Mesmo com `--no-verify-jwt`, `create-payment-preference` valida o JWT da sessão manualmente contra o Supabase Auth e exige que `userId` seja o titular do token.
`mp-webhook` precisa de `--no-verify-jwt` porque o Mercado Pago não envia um JWT do Supabase; a autenticidade é validada pela assinatura HMAC com `MP_WEBHOOK_SECRET`.

## 3. Webhook no Mercado Pago

Painel do Mercado Pago → **Desenvolvedores → Suas integrações → Webhooks → Configurar notificações**.

- URL de teste/produção:

```text
https://knnoerlkvztlggbeuwvl.supabase.co/functions/v1/mp-webhook
```

- Evento: **Pagamentos** (`payment`).

Copie a **assinatura secreta** gerada pelo Mercado Pago e use-a como `MP_WEBHOOK_SECRET`.

## 4. Deep links

O app registra o esquema `vsfit://`. O Checkout Pro retorna para:

```text
vsfit://payment/success
vsfit://payment/failure
vsfit://payment/pending
```

Em `/success`, o app aguarda o webhook gravar `profiles.subscription_tier` antes de liberar a navegação e exibir o toast **“Pagamento aprovado! Plano ativado.”**.

## 5. Migration

Rode novamente `supabase/migrations/20261129000000_subscriptions.sql` no SQL Editor. Ela cria `subscription_last_payment_id`, usada pelo webhook para evitar duplicar a ativação quando o Mercado Pago reenvia a mesma notificação.

## 6. Cancelamento

`cancel-subscription` valida o JWT (userId deve ser o titular do token) e faz PATCH em `profiles` com `subscription_tier = 'free'` e `subscription_expires_at = null`. O campo `subscription_last_payment_id` é preservado para idempotência do webhook. No app, o toast informa até quando o acesso pago é mantido.

## 7. Valores

`create-payment-preference` envia `unit_price` em reais (decimal) com `currency_id: "BRL"`:

- Pro: `49.9` (R$ 49,90)
- Premium: `99.9` (R$ 99,90)

O app envia `cycle: 'monthly' | 'yearly'` junto com `plan` e `userId`. No ciclo anual aplica 20% de desconto (`39.92` e `79.92`, cobrados como 12 parcelas mensais exibidas no app) e o webhook concede 365 dias; no mensal, concede 30 dias. O webhook converte os valores de referência de centavos (`4990`/`9990`) para reais antes de comparar com `transaction_amount` do Mercado Pago.
