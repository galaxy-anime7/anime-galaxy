const TYPES = new Set(["anime", "movies"]);
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

function validPayload(body, type) {
  const title_ar = String(body.title_ar || "").trim();
  if (!title_ar) return { error: "العنوان العربي مطلوب." };
  const rating = body.rating === "" || body.rating == null ? 0 : Number(body.rating);
  const release_year = body.release_year === "" || body.release_year == null ? null : Number(body.release_year);
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) return { error: "التقييم يجب أن يكون بين 0 و10." };
  if (release_year !== null && (!Number.isInteger(release_year) || release_year < 1900 || release_year > 2100)) return { error: "سنة الإصدار غير صحيحة." };
  const result = {
    title_ar,
    title_original: String(body.title_original || "").trim(),
    synopsis: String(body.synopsis || "").trim(),
    genres: Array.isArray(body.genres) ? JSON.stringify(body.genres) : String(body.genres || "[]"),
    release_year,
    cover_url: String(body.cover_url || "").trim(),
    rating
  };
  if (type === "anime") result.status = String(body.status || "unknown");
  if (type === "movies") {
    const runtime = body.runtime_minutes === "" || body.runtime_minutes == null ? null : Number(body.runtime_minutes);
    if (runtime !== null && (!Number.isInteger(runtime) || runtime < 1 || runtime > 1000)) return { error: "مدة الفيلم بالدقائق غير صحيحة." };
    result.runtime_minutes = runtime;
  }
  return result;
}

export async function onRequest({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة باسم DB." }, 500);
  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "anime";
  if (!TYPES.has(type)) return json({ error: "نوع المحتوى غير صالح." }, 400);

  if (request.method === "GET") {
    const q = (url.searchParams.get("q") || "").trim();
    const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 100);
    try {
      const columns = type === "anime"
        ? "id, title_ar, title_original, synopsis, genres, release_year, cover_url, rating, status, created_at, updated_at"
        : "id, title_ar, title_original, synopsis, genres, release_year, cover_url, rating, runtime_minutes, created_at, updated_at";
      let sql = `SELECT ${columns} FROM ${type}`;
      const values = [];
      if (q) {
        sql += " WHERE title_ar LIKE ? OR title_original LIKE ? OR synopsis LIKE ?";
        const term = `%${q}%`;
        values.push(term, term, term);
      }
      sql += " ORDER BY updated_at DESC, id DESC LIMIT ?";
      values.push(limit);
      const countSql = `SELECT COUNT(*) AS total FROM ${type}${q ? " WHERE title_ar LIKE ? OR title_original LIKE ? OR synopsis LIKE ?" : ""}`;
      const countValues = q ? [`%${q}%`, `%${q}%`, `%${q}%`] : [];
      const totalRow = await env.DB.prepare(countSql).bind(...countValues).first();
      const { results = [] } = await env.DB.prepare(sql).bind(...values).all();
      return json({ items: results, count: Number(totalRow?.total || 0), type });
    } catch (error) {
      return json({ error: "تعذر تحميل المحتوى من قاعدة البيانات.", detail: error.message }, 500);
    }
  }

  if (!["POST", "PUT", "DELETE"].includes(request.method)) return json({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (!env.ADMIN_API_KEY) return json({ error: "لم يتم ضبط ADMIN_API_KEY في إعدادات Cloudflare Pages." }, 503);
  if (request.headers.get("X-Admin-Key") !== env.ADMIN_API_KEY) return json({ error: "مفتاح الإدارة غير صحيح." }, 401);

  try {
    if (request.method === "DELETE") {
      const id = Number(url.searchParams.get("id"));
      if (!Number.isInteger(id) || id < 1) return json({ error: "رقم العنصر غير صحيح." }, 400);
      const result = await env.DB.prepare(`DELETE FROM ${type} WHERE id = ?`).bind(id).run();
      return json({ success: true, changes: result.meta?.changes || 0 });
    }

    const body = await request.json();
    const data = validPayload(body, type);
    if (data.error) return json(data, 400);
    const fields = Object.keys(data);
    if (request.method === "POST") {
      const placeholders = fields.map(() => "?").join(", ");
      const result = await env.DB.prepare(
        `INSERT INTO ${type} (${fields.join(", ")}) VALUES (${placeholders})`
      ).bind(...fields.map(key => data[key])).run();
      return json({ success: true, id: result.meta?.last_row_id }, 201);
    }

    const id = Number(url.searchParams.get("id"));
    if (!Number.isInteger(id) || id < 1) return json({ error: "رقم العنصر غير صحيح." }, 400);
    const assignments = fields.map(key => `${key} = ?`).join(", ");
    const result = await env.DB.prepare(
      `UPDATE ${type} SET ${assignments}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).bind(...fields.map(key => data[key]), id).run();
    return json({ success: true, changes: result.meta?.changes || 0 });
  } catch (error) {
    return json({ error: "تعذر تنفيذ العملية.", detail: error.message }, 500);
  }
}
