const TYPES = new Set(["anime", "movies"]);
const json = (data, status = 200) => Response.json(data, {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  }
});

function validPayload(body, type) {
  const title_ar = String(body.title_ar || "").trim();
  if (!title_ar) return { error: "العنوان العربي مطلوب." };

  const rating = body.rating === "" || body.rating == null ? 0 : Number(body.rating);
  const release_year = body.release_year === "" || body.release_year == null ? null : Number(body.release_year);
  if (!Number.isFinite(rating) || rating < 0 || rating > 10) return { error: "التقييم يجب أن يكون بين 0 و10." };
  if (release_year !== null && (!Number.isInteger(release_year) || release_year < 1900 || release_year > 2100)) {
    return { error: "سنة الإصدار غير صحيحة." };
  }

  let genres = body.genres;
  if (Array.isArray(genres)) genres = JSON.stringify(genres.map(value => String(value).trim()).filter(Boolean));
  else if (typeof genres !== "string") genres = "[]";

  const result = {
    title_ar,
    title_original: String(body.title_original || "").trim(),
    synopsis: String(body.synopsis || "").trim(),
    genres,
    release_year,
    cover_url: String(body.cover_url || "").trim(),
    rating
  };

  if (type === "anime") {
    const allowedStatuses = new Set(["unknown", "ongoing", "completed", "upcoming"]);
    const status = String(body.status || "unknown");
    if (!allowedStatuses.has(status)) return { error: "حالة الأنمي غير صالحة." };
    result.status = status;
  }

  if (type === "movies") {
    const runtime = body.runtime_minutes === "" || body.runtime_minutes == null ? null : Number(body.runtime_minutes);
    if (runtime !== null && (!Number.isInteger(runtime) || runtime < 1 || runtime > 1000)) {
      return { error: "مدة الفيلم بالدقائق غير صحيحة." };
    }
    result.runtime_minutes = runtime;
  }

  return result;
}

function positiveInteger(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

export async function onRequest({ request, env }) {
  if (!env.DB) return json({ error: "قاعدة البيانات غير مربوطة باسم DB." }, 500);

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "anime";
  if (!TYPES.has(type)) return json({ error: "نوع المحتوى غير صالح." }, 400);

  if (request.method === "GET") {
    const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const limit = Math.min(positiveInteger(url.searchParams.get("limit"), 50), 100);
    const offset = Math.max(Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0, 0);
    try {
      const columns = type === "anime"
        ? "id, title_ar, title_original, synopsis, genres, release_year, cover_url, rating, status, created_at, updated_at"
        : "id, title_ar, title_original, synopsis, genres, release_year, cover_url, rating, runtime_minutes, created_at, updated_at";

      const values = [];
      let where = "";
      if (q) {
        const escaped = q.replace(/[\\%_]/g, "\\$&");
        where = " WHERE title_ar LIKE ? ESCAPE '\\' OR title_original LIKE ? ESCAPE '\\' OR synopsis LIKE ? ESCAPE '\\'";
        const term = `%${escaped}%`;
        values.push(term, term, term);
      }

      const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM ${type}${where}`)
        .bind(...values).first();
      const { results = [] } = await env.DB.prepare(
        `SELECT ${columns} FROM ${type}${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`
      ).bind(...values, limit, offset).all();

      return json({
        items: results,
        count: Number(totalRow?.total || 0),
        type,
        pagination: { limit, offset, total: Number(totalRow?.total || 0) }
      });
    } catch (error) {
      return json({ error: "تعذر تحميل المحتوى من قاعدة البيانات.", detail: error.message }, 500);
    }
  }

  if (!["POST", "PUT", "DELETE"].includes(request.method)) {
    return json({ error: "طريقة الطلب غير مدعومة." }, 405);
  }
  if (!env.ADMIN_API_KEY) return json({ error: "لم يتم ضبط ADMIN_API_KEY في إعدادات Cloudflare Pages." }, 503);
  if (request.headers.get("X-Admin-Key") !== env.ADMIN_API_KEY) return json({ error: "مفتاح الإدارة غير صحيح." }, 401);

  try {
    if (request.method === "DELETE") {
      const id = positiveInteger(url.searchParams.get("id"), 0);
      if (!id) return json({ error: "رقم العنصر غير صحيح." }, 400);

      // لا نسمح بحذف أنمي مرتبط بحلقات حتى لا تتأثر مكتبة الحلقات الحالية.
      if (type === "anime") {
        const linked = await env.DB.prepare("SELECT COUNT(*) AS total FROM episodes WHERE anime_id = ?").bind(id).first();
        if (Number(linked?.total || 0) > 0) {
          return json({ error: "لا يمكن حذف هذا الأنمي لأنه مرتبط بحلقات. احذف/انقل ارتباط الحلقات يدوياً أولاً." }, 409);
        }
      }

      const result = await env.DB.prepare(`DELETE FROM ${type} WHERE id = ?`).bind(id).run();
      return json({ success: true, changes: result.meta?.changes || 0 });
    }

    let body;
    try { body = await request.json(); }
    catch { return json({ error: "صيغة JSON غير صحيحة." }, 400); }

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

    const id = positiveInteger(url.searchParams.get("id"), 0);
    if (!id) return json({ error: "رقم العنصر غير صحيح." }, 400);
    const assignments = fields.map(key => `${key} = ?`).join(", ");
    const result = await env.DB.prepare(
      `UPDATE ${type} SET ${assignments}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`
    ).bind(...fields.map(key => data[key]), id).run();
    return json({ success: true, changes: result.meta?.changes || 0 });
  } catch (error) {
    return json({ error: "تعذر تنفيذ العملية.", detail: error.message }, 500);
  }
}
