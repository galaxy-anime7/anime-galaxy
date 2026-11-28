import { json, type Env } from "../../_lib/auth";

interface StreamWebhook {
  uid?: string;
  readyToStream?: boolean;
  status?: {
    state?: string;
    pctComplete?: string | number;
    errorReasonCode?: string;
    errorReasonText?: string;
  };
}

async function verifySignature(request: Request, rawBody: string, secret: string): Promise<boolean> {
  const header = request.headers.get("Webhook-Signature");
  if (!header) return false;

  const parts: Record<string, string> = {};
  for (const item of header.split(",")) {
    const [key, value] = item.trim().split("=", 2);
    if (key && value) parts[key] = value;
  }

  const timestamp = Number(parts.time);
  const signature = parts.sig1;
  if (!Number.isFinite(timestamp) || !signature || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return false;
  }

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const mac = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`${parts.time}.${rawBody}`)
  );
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (expected.length !== signature.length) return false;

  let mismatch = 0;
  for (let i = 0; i < expected.length; i++) mismatch |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return mismatch === 0;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const rawBody = await request.text();
  if (!env.STREAM_WEBHOOK_SECRET || !await verifySignature(request, rawBody, env.STREAM_WEBHOOK_SECRET)) {
    return json({ error: "توقيع الإشعار غير صالح" }, 401);
  }

  let event: StreamWebhook;
  try {
    event = JSON.parse(rawBody) as StreamWebhook;
  } catch {
    return json({ error: "بيانات الإشعار غير صالحة" }, 400);
  }
  if (!event.uid || !event.status?.state) return json({ ok: true });

  const state = event.status.state;
  const parsedPercent = Number(event.status.pctComplete || 0);
  const percent = Number.isFinite(parsedPercent) ? Math.max(0, Math.min(100, parsedPercent)) : 0;
  const isReady = state === "ready" && event.readyToStream === true && percent >= 100;
  const uploadStatus = isReady ? "ready" : state === "error" ? "error" : "processing";

  await env.DB.prepare(
    `UPDATE episodes
        SET upload_status = ?, stream_state = ?, processing_percent = ?,
            error_code = ?, error_message = ?, updated_at = CURRENT_TIMESTAMP
      WHERE stream_uid = ?
        AND (upload_status != 'ready' OR ? = 'ready')`
  ).bind(
    uploadStatus,
    state,
    percent,
    event.status.errorReasonCode || null,
    event.status.errorReasonText || null,
    event.uid,
    uploadStatus
  ).run();

  return json({ ok: true });
};
