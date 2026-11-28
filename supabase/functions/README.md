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

## 6. Valores

Valores base em centavos inteiros, enviados com `currency_id: "BRL"` para exibir R$ corretamente no checkout:

- Pro: `4990` (R$ 49,90)
- Premium: `9990` (R$ 99,90)

Quando o ciclo anual é selecionado, o app aplica 20% de desconto (`3992` e `7992`) e o webhook concede 365 dias. No ciclo mensal, o webhook concede 30 dias.
