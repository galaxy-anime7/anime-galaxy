import { json, type Env } from "../../../_lib/auth";

export const onRequestGet: PagesFunction<Env> = async ({ params, env }) => {
  const slug = String(params.slug || "");
  if (!/^[a-z0-9-]{2,80}$/.test(slug)) return json({ error: "عنوان غير صالح" }, 400);

  const result = await env.DB.prepare(
    `SELECT a.title AS anime_title, a.slug AS anime_slug,
            e.season_number, e.episode_number, e.title, e.stream_uid
       FROM episodes e JOIN anime a ON a.id = e.anime_id
      WHERE a.slug = ? AND e.upload_status = 'ready'
        AND e.stream_state = 'ready' AND e.processing_percent >= 100
      ORDER BY e.season_number, e.episode_number`
  ).bind(slug).all();

  return json({ episodes: result.results || [] });
};
