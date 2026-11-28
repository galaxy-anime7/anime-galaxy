export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    return Response.json({ error: "قاعدة البيانات غير مربوطة. تحقق من إعداد Binding باسم DB." }, { status: 500 });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type") || "anime";
  const q = (url.searchParams.get("q") || "").trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit") || 50), 1), 100);

  if (!["anime", "movies"].includes(type)) {
    return Response.json({ error: "نوع المحتوى غير صالح." }, { status: 400 });
  }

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

    const { results = [] } = await env.DB.prepare(sql).bind(...values).all();
    return Response.json({ items: results, count: results.length, type }, {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=60",
        "Content-Type": "application/json; charset=utf-8"
      }
    });
  } catch (error) {
    return Response.json({ error: "تعذر تحميل المحتوى من قاعدة البيانات.", detail: error.message }, { status: 500 });
  }
}
