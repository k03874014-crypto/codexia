import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyPaymobHmac(obj: Record<string, any>, receivedHmac: string, secret: string): Promise<boolean> {
  const fields = [
    obj.amount_cents,
    obj.created_at,
    obj.currency,
    obj.error_occured,
    obj.has_parent_transaction,
    obj.id,
    obj.integration_id,
    obj.is_3d_secure,
    obj.is_auth,
    obj.is_capture,
    obj.is_refunded,
    obj.is_standalone_payment,
    obj.is_voided,
    obj.order?.id,
    obj.owner,
    obj.pending,
    obj.source_data?.pan,
    obj.source_data?.sub_type,
    obj.source_data?.type,
    obj.success,
  ].map((v) => String(v ?? "")).join("");

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-512" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(fields));
  return toHex(sig).toLowerCase() === String(receivedHmac || "").toLowerCase();
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const hmac = url.searchParams.get("hmac") || "";
  const secret = Deno.env.get("PAYMOB_HMAC_SECRET") || "";
  const payload = await req.json();
  const obj = payload?.obj || {};

  if (!secret || !(await verifyPaymobHmac(obj, hmac, secret))) {
    return new Response("Invalid HMAC", { status: 401 });
  }

  if (obj.success === true) {
    const orderRef = String(obj.payment_key_claims?.extra?.invoice_number || obj.order?.merchant_order_id || "");
    const userId = String(obj.payment_key_claims?.extra?.user_id || "");
    const courseId = String(obj.payment_key_claims?.extra?.course_id || "");

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    if (orderRef) {
      await admin.from("invoices").update({ status: "paid", paid_at: new Date().toISOString() }).eq("invoice_number", orderRef);
    }
    if (userId && courseId) {
      await admin.from("user_course_unlocks").upsert(
        { user_id: userId, course_id: courseId, source: "paymob", invoice_number: orderRef || null },
        { onConflict: "user_id,course_id" }
      );
    }
  }

  return new Response(JSON.stringify({ received: true }), { headers: { "Content-Type": "application/json" } });
});
