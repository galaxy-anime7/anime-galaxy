import { listTitles, json } from "./_shared.js";

export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return json({ error: "Method not allowed." }, 405);
  }
  return listTitles(request, env, "movies", [
    "id", "title_ar", "title_original", "synopsis", "genres",
    "release_year", "cover_url", "rating", "runtime_minutes", "created_at", "updated_at"
  ]);
}
