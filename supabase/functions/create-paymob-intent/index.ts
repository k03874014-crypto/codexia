import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: corsHeaders });

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const paymobSecretKey = Deno.env.get("PAYMOB_SECRET_KEY")!;
    const paymobPublicKey = Deno.env.get("PAYMOB_PUBLIC_KEY")!;
    const integrationIds = (Deno.env.get("PAYMOB_INTEGRATION_IDS") || "")
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
    const siteUrl = Deno.env.get("SITE_URL") || "https://k03874014-crypto.github.io/codexia/";

    const authClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: { user }, error: userError } = await authClient.auth.getUser();
    if (userError || !user) return new Response(JSON.stringify({ error: "Invalid user" }), { status: 401, headers: corsHeaders });

    const { courseId } = await req.json();
    if (!courseId) return new Response(JSON.stringify({ error: "courseId required" }), { status: 400, headers: corsHeaders });

    const admin = createClient(supabaseUrl, serviceKey);
    const { data: priceRow } = await admin
      .from("course_prices")
      .select("course_id, amount_cents, currency, active")
      .eq("course_id", courseId)
      .single();

    if (!priceRow || !priceRow.active || priceRow.amount_cents <= 0) {
      return new Response(JSON.stringify({ error: "Course is not configured for paid checkout" }), { status: 400, headers: corsHeaders });
    }

    const invoiceNumber = `INV-${Date.now().toString().slice(-6)}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
    const res = await fetch("https://accept.paymob.com/v1/intention/", {
      method: "POST",
      headers: {
        Authorization: `Token ${paymobSecretKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        amount: priceRow.amount_cents,
        currency: priceRow.currency.toUpperCase(),
        payment_methods: integrationIds,
        items: [{ name: `Codexia Course: ${courseId}`, amount: priceRow.amount_cents, quantity: 1 }],
        billing_data: {
          first_name: user.user_metadata?.full_name || "Student",
          last_name: "Codexia",
          email: user.email || "student@codexia.edu",
          phone_number: user.user_metadata?.phone || "+201000000000",
        },
        special_reference: invoiceNumber,
        extras: { user_id: user.id, course_id: courseId, invoice_number: invoiceNumber },
        redirection_url: `${siteUrl}?checkout=success&course=${encodeURIComponent(courseId)}`,
      }),
    });

    const data = await res.json();
    if (!res.ok || !data?.client_secret) {
      return new Response(JSON.stringify({ error: "Paymob intention failed", details: data }), { status: 400, headers: corsHeaders });
    }

    await admin.from("invoices").insert({
      invoice_number: invoiceNumber,
      user_id: user.id,
      course_id: courseId,
      amount_cents: priceRow.amount_cents,
      currency: priceRow.currency.toUpperCase(),
      provider: "paymob",
      provider_session_id: String(data.id || invoiceNumber),
      status: "pending",
    });

    const checkoutUrl = `https://accept.paymob.com/unifiedcheckout/?publicKey=${encodeURIComponent(paymobPublicKey)}&clientSecret=${encodeURIComponent(data.client_secret)}`;
    return new Response(JSON.stringify({ checkoutUrl, invoiceNumber }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
