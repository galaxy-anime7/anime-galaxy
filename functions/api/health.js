const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});

export async function onRequest({ request, env }) {
  if (request.method !== "GET") return json({ error: "طريقة الطلب غير مدعومة." }, 405);
  if (!env.DB) return json({ ok: false, error: "قاعدة البيانات غير مربوطة باسم DB." }, 503);

  try {
    const [anime, movies] = await Promise.all([
      env.DB.prepare("SELECT COUNT(*) AS total FROM anime").first(),
      env.DB.prepare("SELECT COUNT(*) AS total FROM movies").first()
    ]);
    return json({
      ok: true,
      database: "connected",
      catalogs: {
        anime: Number(anime?.total || 0),
        movies: Number(movies?.total || 0)
      }
    });
  } catch (error) {
    return json({ ok: false, error: "تعذر التحقق من جدولي الأنميات والأفلام.", detail: error.message }, 500);
  }
}
