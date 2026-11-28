import { listTitles, json } from "./_shared.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed." }, 405);
  }
  return listTitles(request, env, "anime", [
    "id", "title_ar", "title_original", "synopsis", "genres",
    "release_year", "cover_url", "rating", "status", "created_at", "updated_at"
  ]);
}
