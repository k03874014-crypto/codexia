import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

async function signPayload(secret: string, payload: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(payload));
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return jsonResponse({ ok: false, error: 'Method not allowed' }, 405);

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return jsonResponse({ ok: false, error: 'UNAUTHORIZED' }, 401);

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const signingSecret = Deno.env.get('CERT_SIGNING_SECRET') ?? '';
    const notifyWebhookUrl = Deno.env.get('CERT_NOTIFY_WEBHOOK_URL') ?? '';
    const verifyBaseUrl = Deno.env.get('CERT_VERIFY_BASE_URL') ?? '';

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) return jsonResponse({ ok: false, error: 'UNAUTHORIZED' }, 401);

    const body = await req.json().catch(() => ({}));
    const trackId = String(body?.track_id ?? body?.trackId ?? '').trim();
    const studentName = body?.student_name ? String(body.student_name).trim() : null;
    if (!trackId) return jsonResponse({ ok: false, error: 'INVALID_TRACK' }, 400);

    const { data: certRow, error: rpcErr } = await userClient.rpc('issue_verified_certificate', {
      p_track_id: trackId,
      p_student_name: studentName,
    });
    if (rpcErr || !certRow) return jsonResponse({ ok: false, error: rpcErr?.message || 'NOT_ELIGIBLE' }, 403);

    const verifyCode = String(certRow.verify_code || certRow.verification_code || '');
    const issuedAt = String(certRow.issued_at || new Date().toISOString());
    const scorePercent = Number(certRow.score_percent ?? 0);
    const trackTitle = String(certRow.track_title ?? trackId);
    const resolvedName = String(certRow.student_name ?? userData.user.email ?? 'طالب Codexia');
    const studentEmail = String(certRow.student_email ?? userData.user.email ?? '');

    let signature: string | null = null;
    if (signingSecret) {
      signature = await signPayload(signingSecret, `${verifyCode}|${studentEmail}|${trackId}|${scorePercent}|${issuedAt}`);
    }

    const verifyUrl = verifyBaseUrl ? `${verifyBaseUrl.replace(/\/+$/, '')}?verify=${encodeURIComponent(verifyCode)}` : null;

    if (serviceRoleKey && certRow.id && (signature || verifyUrl)) {
      const adminClient = createClient(supabaseUrl, serviceRoleKey);
      const nextMeta = {
        ...(typeof certRow.metadata === 'object' && certRow.metadata ? certRow.metadata : {}),
        signature,
        verify_url: verifyUrl,
        signed_at: new Date().toISOString(),
      };
      await adminClient.from('codexia_certificates').update({ metadata: nextMeta }).eq('id', certRow.id);
    }

    let notified = false;
    if (notifyWebhookUrl) {
      try {
        const resp = await fetch(notifyWebhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'certificate_issued',
            verify_code: verifyCode,
            verify_url: verifyUrl,
            signature,
            student_name: resolvedName,
            student_email: studentEmail,
            track_id: trackId,
            track_title: trackTitle,
            score_percent: scorePercent,
            issued_at: issuedAt,
          }),
        });
        notified = resp.ok;
      } catch (_) {
        notified = false;
      }
    }

    return jsonResponse({
      ok: true,
      cert: { ...certRow, verify_code: verifyCode, verification_code: verifyCode, signature, verify_url: verifyUrl },
      notified,
    });
  } catch (err) {
    return jsonResponse({ ok: false, error: (err as Error)?.message || 'Server error' }, 500);
  }
});
