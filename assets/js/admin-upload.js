import * as tus from "https://esm.sh/tus-js-client@4";

const form = document.querySelector("#uploadForm");
const button = document.querySelector("#uploadButton");
const message = document.querySelector("#message");
const progressBar = document.querySelector("#progressBar");
const episodeList = document.querySelector("#episodeList");

const setMessage = (text) => { message.textContent = text; };

async function loadEpisodes() {
  try {
    const response = await fetch("/api/admin/episodes", { credentials: "same-origin", cache: "no-store" });
    if (!response.ok) throw new Error("تعذر تحميل الحلقات. تحقق من تسجيل الدخول وإعداد قاعدة البيانات.");
    const data = await response.json();
    episodeList.replaceChildren();
    if (!data.episodes?.length) {
      episodeList.textContent = "لا توجد حلقات مضافة بعد.";
      return;
    }
    for (const item of data.episodes) {
      const row = document.createElement("div");
      row.className = "episode";
      const title = document.createElement("strong");
      title.textContent = `${item.anime_title} — الموسم ${item.season_number} — الحلقة ${item.episode_number}: ${item.title}`;
      const state = document.createElement("div");
      state.className = "state";
      const labels = { pending_upload: "بانتظار الرفع", processing: "قيد المعالجة", ready: "جاهزة للمشاهدة", error: "تعذر المعالجة" };
      state.textContent = `الحالة: ${labels[item.upload_status] || item.upload_status} · المعالجة: ${Math.round(item.processing_percent || 0)}%`;
      row.append(title, state);
      episodeList.append(row);
    }
  } catch (error) {
    episodeList.textContent = error.message;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = document.querySelector("#video").files?.[0];
  if (!file) return setMessage("اختر ملف فيديو أولاً.");

  const metadata = {
    animeTitle: document.querySelector("#animeTitle").value.trim(),
    animeSlug: document.querySelector("#animeSlug").value.trim(),
    seasonNumber: Number(document.querySelector("#season").value),
    episodeNumber: Number(document.querySelector("#episode").value),
    episodeTitle: document.querySelector("#episodeTitle").value.trim(),
    filename: file.name,
    filetype: file.type || ""
  };
  const encoded = btoa(unescape(encodeURIComponent(JSON.stringify(metadata))));
  const endpoint = `/api/admin/upload-url?m=${encodeURIComponent(encoded)}`;

  button.disabled = true;
  progressBar.style.width = "0%";
  setMessage("جارٍ تجهيز رابط الرفع الآمن...");

  const upload = new tus.Upload(file, {
    endpoint,
    chunkSize: 50 * 1024 * 1024,
    retryDelays: [0, 3000, 5000, 10000, 20000],
    metadata: { filename: file.name, filetype: file.type || "application/octet-stream" },
    onError(error) {
      setMessage(`تعذر إكمال الرفع: ${error.message}. يمكنك اختيار الملف نفسه والمحاولة مجدداً لاستكمال الرفع إذا كان سجل الاستكمال ما زال محفوظاً.`);
      button.disabled = false;
      loadEpisodes();
    },
    onProgress(bytesUploaded, bytesTotal) {
      const percent = Math.floor((bytesUploaded / bytesTotal) * 100);
      progressBar.style.width = `${percent}%`;
      setMessage(`تم رفع ${percent}% من الملف.`);
    },
    onSuccess() {
      progressBar.style.width = "100%";
      setMessage("اكتمل رفع الملف. ستظهر الحلقة للزوار بعد انتهاء معالجة الفيديو بالكامل.");
      button.disabled = false;
      form.reset();
      loadEpisodes();
    }
  });

  try {
    const previous = await upload.findPreviousUploads();
    if (previous.length) upload.resumeFromPreviousUpload(previous[0]);
    upload.start();
  } catch (error) {
    setMessage(`تعذر بدء الرفع: ${error.message}`);
    button.disabled = false;
  }
});

loadEpisodes();
window.setInterval(loadEpisodes, 15000);
