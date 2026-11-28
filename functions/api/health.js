import { json } from "./_shared.js";

export async function onRequestGet({ env }) {
  if (!env.DB) {
    return json({ ok: false, database: "not_configured" }, 503);
  }

  try {
    const result = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('anime', 'movies') ORDER BY name"
    ).all();

    const tables = (result.results || []).map((row) => row.name);
    const ready = tables.includes("anime") && tables.includes("movies");

    return json({
      ok: ready,
      database: ready ? "connected" : "missing_tables",
      tables
    }, ready ? 200 : 503);
  } catch {
    return json({ ok: false, database: "query_failed" }, 503);
  }
}

export function onRequest({ request }) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed." }, 405);
  }
}
