import { requireAdmin, json, type Env } from "../../_lib/auth";

interface Metadata {
  animeSlug: string;
  animeTitle: string;
  seasonNumber: number;
  episodeNumber: number;
  episodeTitle: string;
  filename: string;
  filetype: string;
}

function decodeMetadata(value: string | null): Metadata | null {
  if (!value || value.length > 5000) return null;
  try {
    const parsed = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(value), (char) => char.charCodeAt(0)))) as Partial<Metadata>;
    if (
      typeof parsed.animeSlug !== "string" ||
      !/^[a-z0-9-]{2,80}$/.test(parsed.animeSlug) ||
      typeof parsed.animeTitle !== "string" || !parsed.animeTitle.trim() ||
      !Number.isInteger(parsed.seasonNumber) || Number(parsed.seasonNumber) < 1 ||
      !Number.isInteger(parsed.episodeNumber) || Number(parsed.episodeNumber) < 1 ||
      typeof parsed.episodeTitle !== "string" || !parsed.episodeTitle.trim() ||
      typeof parsed.filename !== "string" || !parsed.filename.trim() ||
      typeof parsed.filetype !== "string" || !parsed.filetype.startsWith("video/")
    ) return null;
    return parsed as Metadata;
  } catch {
    return null;
  }
}

function base64(value: string): string {
  return btoa(unescape(encodeURIComponent(value)));
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  if (!env.CLOUDFLARE_ACCOUNT_ID || !env.CLOUDFLARE_API_TOKEN || !env.DB) {
    return json({ error: "إعداد Cloudflare أو قاعدة البيانات غير مكتمل." }, 503);
  }

  const fileSize = Number(request.headers.get("Upload-Length"));
  const tusVersion = request.headers.get("Tus-Resumable");
  const metadata = decodeMetadata(new URL(request.url).searchParams.get("m"));

  if (!metadata || !Number.isSafeInteger(fileSize) || fileSize <= 0 || tusVersion !== "1.0.0") {
    return json({ error: "بيانات الرفع غير مكتملة أو غير صحيحة." }, 400);
  }

  const safeName = metadata.filename.replace(/[\r\n]/g, "").slice(0, 180);
  const uploadExpiry = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const streamMetadata = [
    `maxDurationSeconds ${base64("14400")}`,
    `expiry ${base64(uploadExpiry)}`,
    `name ${base64(safeName)}`,
    `filetype ${base64(metadata.filetype.slice(0, 100))}`
  ].join(",");

  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/stream?direct_user=true`;
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}`,
      "Tus-Resumable": "1.0.0",
      "Upload-Length": String(fileSize),
      "Upload-Metadata": streamMetadata
    }
  });

  if (!upstream.ok) {
    return json({ error: "تعذر إنشاء رابط الرفع من Cloudflare Stream." }, 502);
  }

  const location = upstream.headers.get("Location");
  const uid = upstream.headers.get("stream-media-id");
  if (!location || !uid) return json({ error: "استجابة الرفع من Cloudflare غير مكتملة." }, 502);

  try {
    await env.DB.prepare(
      "INSERT INTO anime (slug, title) VALUES (?, ?) ON CONFLICT(slug) DO UPDATE SET title = excluded.title"
    ).bind(metadata.animeSlug, metadata.animeTitle.trim()).run();

    const anime = await env.DB.prepare("SELECT id FROM anime WHERE slug = ?")
      .bind(metadata.animeSlug).first<{ id: number }>();
    if (!anime) throw new Error("Anime record missing");

    await env.DB.prepare(
      `INSERT INTO episodes
       (anime_id, season_number, episode_number, title, original_filename, stream_uid, upload_status, stream_state)
       VALUES (?, ?, ?, ?, ?, ?, 'pending_upload', 'pendingupload')`
    ).bind(
      anime.id,
      metadata.seasonNumber,
      metadata.episodeNumber,
      metadata.episodeTitle.trim(),
      safeName,
      uid
    ).run();
  } catch {
    await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.CLOUDFLARE_ACCOUNT_ID}/stream/${uid}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${env.CLOUDFLARE_API_TOKEN}` }
    }).catch(() => undefined);
    return json({ error: "تعذر حفظ بيانات الحلقة. لم يبدأ الرفع." }, 500);
  }

  return new Response(null, {
    status: 201,
    headers: {
      Location: location,
      "Tus-Resumable": "1.0.0",
      "Cache-Control": "no-store"
    }
  });
};
