const slugByTitle = {
  "دراغون بول": "dragon-ball",
  "فريレン": "frieren",
  "هجوم العمالقة": "attack-on-titan",
  "ون بيس": "one-piece",
  "سولو ليفلينغ": "solo-leveling"
};

const detail = document.querySelector("#detail");
const grid = document.querySelector("#grid");

if (detail && grid) {
  const style = document.createElement("style");
  style.textContent = `
    .episode-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;margin:14px 0}
    .episode-choice{background:#25233b;border:1px solid #45415d;border-radius:10px;padding:10px;color:#f5f3ff;font:600 13px Cairo;cursor:pointer}
    .episode-choice:hover{border-color:#a78bfa;background:#30284b}
    .episode-player{width:100%;aspect-ratio:16/9;border:1px solid #45415d;border-radius:14px;background:#05060b;margin-top:14px}
    .episode-message{color:#a6a6bf;font-size:13px;line-height:1.8}
  `;
  document.head.append(style);

  const area = document.createElement("section");
  area.id = "episodeArea";
  area.innerHTML = '<h4>الحلقات المتاحة</h4><p class="episode-message">اختر أنمي لعرض الحلقات المنشورة.</p><div class="episode-list"></div><div id="episodePlayer"></div>';
  const closeButton = document.querySelector("#close");
  detail.insertBefore(area, closeButton || null);

  function bindCard(card) {
    if (card.dataset.playerBound === "true") return;
    card.dataset.playerBound = "true";
    card.addEventListener("click", async () => {
      const slug = card.dataset.slug || slugByTitle[card.dataset.title];
      document.querySelector("#detail-title").textContent = card.dataset.title;
      detail.classList.add("open");
      detail.scrollIntoView({ behavior: "smooth" });

      const list = area.querySelector(".episode-list");
      const message = area.querySelector(".episode-message");
      const player = area.querySelector("#episodePlayer");
      list.replaceChildren();
      player.replaceChildren();

      if (!slug) {
        message.textContent = "لا تتوفر قائمة حلقات لهذا العمل حالياً.";
        return;
      }

      message.textContent = "جارٍ تحميل الحلقات المنشورة...";
      try {
        const response = await fetch(`/api/anime/${encodeURIComponent(slug)}/episodes`);
        if (!response.ok) throw new Error("تعذر تحميل الحلقات حالياً.");
        const data = await response.json();

        if (!data.episodes?.length) {
          message.textContent = "لا توجد حلقات منشورة لهذا الأنمي بعد.";
          return;
        }

        message.textContent = `الحلقات المتاحة: ${data.episodes.length}`;
        for (const episode of data.episodes) {
          const button = document.createElement("button");
          button.className = "episode-choice";
          button.type = "button";
          button.textContent = `الموسم ${episode.season_number} · الحلقة ${episode.episode_number} — ${episode.title}`;
          button.addEventListener("click", () => {
            player.replaceChildren();
            const frame = document.createElement("iframe");
            frame.className = "episode-player";
            frame.src = `https://iframe.videodelivery.net/${encodeURIComponent(episode.stream_uid)}`;
            frame.title = `${card.dataset.title} — ${episode.title}`;
            frame.allow = "accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture;";
            frame.allowFullscreen = true;
            frame.loading = "lazy";
            frame.referrerPolicy = "strict-origin-when-cross-origin";
            player.append(frame);
          });
          list.append(button);
        }
      } catch (error) {
        message.textContent = error.message || "حدث خطأ أثناء تحميل الحلقات.";
      }
    });
  }

  document.querySelectorAll(".card").forEach(bindCard);

  async function loadPublishedAnime() {
    try {
      const response = await fetch("/api/anime");
      if (!response.ok) return;
      const data = await response.json();
      for (const anime of data.anime || []) {
        if (grid.querySelector(`[data-slug="${CSS.escape(anime.slug)}"]`)) continue;
        const card = document.createElement("article");
        card.className = "card";
        card.dataset.title = anime.title;
        card.dataset.slug = anime.slug;
        card.dataset.tags = "";
        const poster = document.createElement("div");
        poster.className = "poster";
        const count = document.createElement("span");
        count.textContent = `${anime.episode_count} حلقة`;
        poster.append(count);
        const body = document.createElement("div");
        body.className = "card-body";
        const title = document.createElement("h3");
        title.textContent = anime.title;
        const meta = document.createElement("div");
        meta.className = "meta";
        meta.textContent = "حلقات منشورة";
        body.append(title, meta);
        card.append(poster, body);
        grid.append(card);
        bindCard(card);
      }
    } catch {
      // Keep the original catalog usable if the API is temporarily unavailable.
    }
  }

  loadPublishedAnime();
}
