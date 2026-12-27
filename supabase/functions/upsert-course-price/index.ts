import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-owner-secret",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const expectedSecret = Deno.env.get("OWNER_SYNC_SECRET") || "";
    const providedSecret = req.headers.get("x-owner-secret") || "";
    if (!expectedSecret || providedSecret !== expectedSecret) {
      return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: corsHeaders });
    }

    const { courseId, amountCents, currency, active } = await req.json();
    const cents = Math.max(0, Math.round(Number(amountCents ?? 0)));
    const cur = String(currency || "USD").toUpperCase();
    const isActive = typeof active === "boolean" ? active : cents > 0;
    if (!courseId) return new Response(JSON.stringify({ error: "courseId required" }), { status: 400, headers: corsHeaders });

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { error } = await admin.from("course_prices").upsert(
      { course_id: String(courseId), amount_cents: cents, currency: cur, active: isActive },
      { onConflict: "course_id" }
    );
    if (error) return new Response(JSON.stringify({ error: error.message }), { status: 400, headers: corsHeaders });

    return new Response(JSON.stringify({ ok: true, courseId, amountCents: cents, currency: cur, active: isActive }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), { status: 500, headers: corsHeaders });
  }
});
