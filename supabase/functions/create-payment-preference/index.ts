import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { plan, userId } = await req.json();
    if (!plan || !userId) throw new Error("Plan and userId required");

    // CORREÇÃO: Usar valores decimais (Reais) em vez de centavos
    const prices: Record<string, number> = { pro: 49.90, premium: 99.90 };
    const price = prices[plan];
    if (!price) throw new Error("Invalid plan");

    const token = Deno.env.get("MP_ACCESS_TOKEN");
    if (!token) throw new Error("Token missing");

    const mpRes = await fetch("https://api.mercadopago.com/checkout/preferences", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        items: [{ 
          id: plan, 
          title: `VSFIT ${plan.toUpperCase()}`, 
          quantity: 1, 
          unit_price: price, // Envia 49.90
          currency_id: "BRL" 
        }],
        metadata: { user_id: userId, plan_tier: plan },
        back_urls: { 
          success: "vsfit://payment/success", 
          failure: "vsfit://payment/failure", 
          pending: "vsfit://payment/pending" 
        },
        auto_return: "approved"
      })
    });

    if (!mpRes.ok) {
      const err = await mpRes.text();
      throw new Error(`MP API Error: ${err}`);
    }

    const data = await mpRes.json();

    return new Response(JSON.stringify({ init_point: data.init_point }), { 
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 
    });

  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: e.message }), { 
      headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 
    });
  }
});
