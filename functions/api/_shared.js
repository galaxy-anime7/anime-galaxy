const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "public, max-age=30, s-maxage=60",
  "x-content-type-options": "nosniff"
};

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: JSON_HEADERS
  });
}

function escapeLike(value) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function listTitles(request, env, table, columns) {
  if (!env.DB) {
    return json({ error: "Database binding DB is not configured." }, 503);
  }

  const url = new URL(request.url);
  const params = [];
  const where = [];
  const q = (url.searchParams.get("q") || "").trim().slice(0, 100);
  const year = url.searchParams.get("year");

  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where.push("(title_ar LIKE ? ESCAPE '\\\\' OR title_original LIKE ? ESCAPE '\\\\' OR synopsis LIKE ? ESCAPE '\\\\')");
    params.push(pattern, pattern, pattern);
  }

  if (year && /^\\d{4}$/.test(year)) {
    where.push("release_year = ?");
    params.push(Number(year));
  }

  const requestedLimit = Number.parseInt(url.searchParams.get("limit") || "20", 10);
  const requestedOffset = Number.parseInt(url.searchParams.get("offset") || "0", 10);
  const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(requestedLimit, 1), 100) : 20;
  const offset = Number.isFinite(requestedOffset) ? Math.max(requestedOffset, 0) : 0;
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  try {
    const count = await env.DB.prepare(
      `SELECT COUNT(*) AS total FROM ${table} ${whereSql}`
    ).bind(...params).first();

    const result = await env.DB.prepare(
      `SELECT ${columns.join(", ")} FROM ${table} ${whereSql}
       ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`
    ).bind(...params, limit, offset).all();

    return json({
      data: result.results || [],
      pagination: {
        total: count?.total || 0,
        limit,
        offset
      }
    });
  } catch {
    return json({ error: "Unable to read records from the database." }, 500);
  }
}
