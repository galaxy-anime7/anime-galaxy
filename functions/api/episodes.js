const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" }
});

const positiveInt = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : 0;
};

async function episodeColumns(db) {
  const rows = await db.prepare("PRAGMA table_info(episodes)").all();
  return new Set((rows.results || []).map(row => row.name));
}

function selectColumns(columns) {
  return [
    "id", "anime_id",
    columns.has("season_number") ? "COALESCE(season_number, 1) AS season_number" : "1 AS season_number",
    "episode_number", "title",
    columns.has("synopsis") ? "COALESCE(synopsis, '') AS synopsis" : "'' AS synopsis",
    "video_url", "created_at"
  ].join(", ");
}

export async function onRequest({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة DB غير مربوطة." }, 500);
  const url = new URL(request.url);

  try {
    const columns = await episodeColumns(env.DB);
    const selected = selectColumns(columns);

    if (request.method === "GET") {
      const episodeId = positiveInt(url.searchParams.get("id"));
      if (episodeId) {
        const item = await env.DB.prepare(`SELECT ${selected} FROM episodes WHERE id = ?`).bind(episodeId).first();
        return item ? json({ item }) : json({ error: "الحلقة غير موجودة." }, 404);
      }

      if (url.searchParams.get("summary") === "1") {
        const total = await env.DB.prepare("SELECT COUNT(*) AS total FROM episodes").first();
        return json({ count: Number(total?.total || 0) });
      }

      const animeId = positiveInt(url.searchParams.get("anime_id"));
      if (!animeId) return json({ error: "anime_id غير صحيح." }, 400);
      const order = columns.has("season_number") ? "season_number, episode_number" : "episode_number";
      const { results = [] } = await env.DB.prepare(
        `SELECT ${selected} FROM episodes WHERE anime_id = ? ORDER BY ${order}, id`
      ).bind(animeId).all();
      return json({ items: results });
    }

    if (!["POST", "PUT", "DELETE"].includes(request.method)) {
      return json({ error: "طريقة غير مدعومة." }, 405);
    }
    if (!env.ADMIN_API_KEY) return json({ error: "ADMIN_API_KEY غير مضبوط." }, 503);
    if (request.headers.get("X-Admin-Key") !== env.ADMIN_API_KEY) {
      return json({ error: "مفتاح الإدارة غير صحيح." }, 401);
    }

    if (request.method === "DELETE") {
      const id = positiveInt(url.searchParams.get("id"));
      if (!id) return json({ error: "رقم الحلقة غير صحيح." }, 400);
      const result = await env.DB.prepare("DELETE FROM episodes WHERE id = ?").bind(id).run();
      return json({ success: true, changes: result.meta?.changes || 0 });
    }

    let body;
    try { body = await request.json(); }
    catch { return json({ error: "صيغة JSON غير صحيحة." }, 400); }

    const anime_id = positiveInt(body.anime_id);
    const season_number = positiveInt(body.season_number || 1);
    const episode_number = positiveInt(body.episode_number);
    const title = String(body.title || "").trim();
    const video_url = String(body.video_url || "").trim();
    const synopsis = String(body.synopsis || "").trim();

    if (!anime_id || !season_number || !episode_number || !title || !video_url) {
      return json({ error: "تحقق من الأنمي والموسم ورقم الحلقة والعنوان ورابط الفيديو." }, 400);
    }
    if (!/^https?:\/\//i.test(video_url)) {
      return json({ error: "رابط الفيديو يجب أن يبدأ بـ https:// أو http://." }, 400);
    }

    const anime = await env.DB.prepare("SELECT id FROM anime WHERE id = ?").bind(anime_id).first();
    if (!anime) return json({ error: "الأنمي المحدد غير موجود." }, 404);

    const fields = ["anime_id", "episode_number", "title", "video_url"];
    const values = [anime_id, episode_number, title, video_url];
    if (columns.has("season_number")) {
      fields.splice(1, 0, "season_number");
      values.splice(1, 0, season_number);
    }
    if (columns.has("synopsis")) {
      fields.push("synopsis");
      values.push(synopsis);
    }

    if (request.method === "POST") {
      const placeholders = fields.map(() => "?").join(", ");
      const result = await env.DB.prepare(
        `INSERT INTO episodes (${fields.join(", ")}) VALUES (${placeholders})`
      ).bind(...values).run();
      return json({
        success: true,
        id: result.meta?.last_row_id,
        compatibility: {
          season_saved: columns.has("season_number"),
          synopsis_saved: columns.has("synopsis")
        }
      }, 201);
    }

    const id = positiveInt(url.searchParams.get("id"));
    if (!id) return json({ error: "رقم الحلقة غير صحيح." }, 400);
    const assignments = fields.map(field => `${field} = ?`).join(", ");
    const result = await env.DB.prepare(
      `UPDATE episodes SET ${assignments} WHERE id = ?`
    ).bind(...values, id).run();
    return json({
      success: true,
      changes: result.meta?.changes || 0,
      compatibility: {
        season_saved: columns.has("season_number"),
        synopsis_saved: columns.has("synopsis")
      }
    });
  } catch (error) {
    return json({ error: "تعذر تنفيذ عملية الحلقات.", detail: error.message }, 500);
  }
}
