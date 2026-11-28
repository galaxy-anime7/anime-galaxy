import { requireAdmin, json, type Env } from "../../_lib/auth";

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const denied = await requireAdmin(request, env);
  if (denied) return denied;

  const result = await env.DB.prepare(
    `SELECT e.id, a.title AS anime_title, a.slug AS anime_slug,
            e.season_number, e.episode_number, e.title, e.original_filename,
            e.upload_status, e.stream_state, e.processing_percent,
            e.error_code, e.created_at
       FROM episodes e JOIN anime a ON a.id = e.anime_id
      ORDER BY e.created_at DESC LIMIT 100`
  ).all();

  return json({ episodes: result.results || [] });
};
