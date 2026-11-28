import { json, type Env } from "../_lib/auth";

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  const result = await env.DB.prepare(
    `SELECT a.title, a.slug, COUNT(e.id) AS episode_count
       FROM anime a
       JOIN episodes e ON e.anime_id = a.id
      WHERE e.upload_status = 'ready'
        AND e.stream_state = 'ready'
        AND e.processing_percent >= 100
      GROUP BY a.id, a.title, a.slug
      ORDER BY a.title COLLATE NOCASE`
  ).all();

  return json({ anime: result.results || [] });
};
