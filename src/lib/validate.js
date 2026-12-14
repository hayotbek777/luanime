/**
 * Umumiy validatsiya (server + mijoz formalarida ishlatiladi).
 * Xato xabarlari o'zbek tilida.
 */

export const ANIME_STATUS_LABELS = {
  "davom-etmoqda": "Davom etmoqda",
  tugallangan: "Tugallangan",
  "tez-kunda": "Tez kunda",
};

export function slugify(title) {
  const s = String(title || "")
    .replace(/[‘’ʼ´`]/g, "'")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ʻ/g, "'")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return s || "anime";
}

export function isValidSlug(slug) {
  return /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/.test(String(slug || ""));
}

function parseHttpUrl(value) {
  try {
    const u = new URL(String(value).trim());
    if (!["http:", "https:"].includes(u.protocol)) return null;
    return u;
  } catch {
    return null;
  }
}

function isLocalhost(u) {
  return ["localhost", "127.0.0.1", "::1"].includes(u.hostname);
}

/** Rasm (poster/banner) havolasi: https (yoki lokal http). */
export function validateImageUrl(value) {
  if (!value || !String(value).trim()) return { ok: true, value: "" };
  const u = parseHttpUrl(value);
  if (!u) return { ok: false, error: "Rasm havolasi noto'g'ri. To'liq havolani kiriting (https://...)." };
  if (u.protocol !== "https:" && !isLocalhost(u)) {
    return { ok: false, error: "Rasm havolasi https bo'lishi kerak." };
  }
  return { ok: true, value: String(value).trim() };
}

/** Video havolasi: .mp4 yoki .m3u8 (HLS), https (yoki lokal http). */
export function validateVideoUrl(value) {
  if (!value || !String(value).trim()) {
    return { ok: false, error: "Video havolasi kiritilishi shart." };
  }
  const u = parseHttpUrl(value);
  if (!u) return { ok: false, error: "Video havolasi noto'g'ri. To'liq havolani kiriting (https://...)." };
  if (u.protocol !== "https:" && !isLocalhost(u)) {
    return { ok: false, error: "Video havolasi https bo'lishi kerak." };
  }
  const path = u.pathname.toLowerCase();
  if (path.endsWith(".mp4")) return { ok: true, value: String(value).trim(), type: "mp4" };
  if (path.endsWith(".m3u8")) return { ok: true, value: String(value).trim(), type: "hls" };
  return {
    ok: false,
    error: "Faqat .mp4 yoki .m3u8 (HLS) video havolalari qo'llab-quvvatlanadi.",
  };
}

/** Subtitr havolasi: .vtt (o'zbekcha subtitr), ixtiyoriy maydon. */
export function validateSubtitleUrl(value) {
  if (!value || !String(value).trim()) return { ok: true, value: "" };
  const u = parseHttpUrl(value);
  if (!u) return { ok: false, error: "Subtitr havolasi noto'g'ri. To'liq havolani kiriting (https://...)." };
  if (u.protocol !== "https:" && !isLocalhost(u)) {
    return { ok: false, error: "Subtitr havolasi https bo'lishi kerak." };
  }
  if (!u.pathname.toLowerCase().endsWith(".vtt")) {
    return { ok: false, error: "Subtitr faqat .vtt formatida bo'lishi mumkin." };
  }
  return { ok: true, value: String(value).trim() };
}

export function cleanGenres(input) {
  let list = [];
  if (Array.isArray(input)) list = input;
  else if (typeof input === "string") list = input.split(/[,\n]/);
  return [...new Set(list.map((g) => String(g).trim()).filter(Boolean))].slice(0, 20);
}

function toIntOrNull(v) {
  if (v === "" || v == null) return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : NaN;
}

/**
 * Anime yaratish/tahrirlash uchun body'ni tekshiradi.
 * @returns {{ok:true,data:object}|{ok:false,error:string}}
 */
export function validateAnimeBody(body, { partial = false } = {}) {
  const b = body || {};
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);

  if (!partial || has("title")) {
    const title = String(b.title || "").trim();
    if (!title) return { ok: false, error: "Anime nomi (sarlavha) kiritilishi shart." };
    if (title.length > 200) return { ok: false, error: "Sarlavha juda uzun (200 belgidan oshmasin)." };
    data.title = title;
  }
  if (has("slug")) {
    const slug = String(b.slug || "").trim();
    if (slug) {
      if (!isValidSlug(slug)) {
        return { ok: false, error: "Slug faqat kichik harf, raqam va tire (-) dan iborat bo'lishi kerak." };
      }
      data.slug = slug;
    }
  }
  if (has("description")) data.description = String(b.description || "").trim().slice(0, 5000);
  if (has("posterUrl")) {
    const r = validateImageUrl(b.posterUrl);
    if (!r.ok) return r;
    data.posterUrl = r.value;
  }
  if (has("bannerUrl")) {
    const r = validateImageUrl(b.bannerUrl);
    if (!r.ok) return r;
    data.bannerUrl = r.value;
  }
  if (has("genres")) data.genres = cleanGenres(b.genres).map((g) => g.slice(0, 40));
  if (has("releaseYear")) {
    const y = toIntOrNull(b.releaseYear);
    if (Number.isNaN(y) || (y !== null && (y < 1900 || y > 2100))) {
      return { ok: false, error: "Chiqarilgan yili 1900–2100 oralig'ida bo'lishi kerak." };
    }
    data.releaseYear = y;
  }
  if (has("rating")) {
    const r = b.rating === "" || b.rating == null ? 0 : Number(b.rating);
    if (!Number.isFinite(r) || r < 0 || r > 10) {
      return { ok: false, error: "Reyting 0 dan 10 gacha bo'lishi kerak." };
    }
    data.rating = Math.round(r * 10) / 10;
  }
  if (has("status")) {
    if (!Object.prototype.hasOwnProperty.call(ANIME_STATUS_LABELS, b.status)) {
      return { ok: false, error: "Holat noto'g'ri tanlangan." };
    }
    data.status = b.status;
  }
  if (has("featured")) data.featured = Boolean(b.featured);
  return { ok: true, data };
}

export function validateSeasonBody(body, { partial = false } = {}) {
  const b = body || {};
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);
  if (!partial || has("seasonNumber")) {
    const n = Number(b.seasonNumber);
    if (!Number.isInteger(n) || n < 1 || n > 100) {
      return { ok: false, error: "Mavsum raqami 1–100 oralig'ida butun son bo'lishi kerak." };
    }
    data.seasonNumber = n;
  }
  if (has("title")) data.title = String(b.title || "").trim().slice(0, 120);
  return { ok: true, data };
}

export function validateEpisodeBody(body, { partial = false } = {}) {
  const b = body || {};
  const data = {};
  const has = (k) => Object.prototype.hasOwnProperty.call(b, k);

  if (!partial || has("episodeNumber")) {
    const n = Number(b.episodeNumber);
    if (!Number.isInteger(n) || n < 1 || n > 10000) {
      return { ok: false, error: "Epizod raqami musbat butun son bo'lishi kerak." };
    }
    data.episodeNumber = n;
  }
  if (has("title")) data.title = String(b.title || "").trim().slice(0, 200);
  if (has("description")) data.description = String(b.description || "").trim().slice(0, 3000);
  if (!partial || has("videoUrl")) {
    const r = validateVideoUrl(b.videoUrl);
    if (!r.ok) return r;
    data.videoUrl = r.value;
    data._videoType = r.type;
  }
  if (has("subtitleUrl")) {
    const r = validateSubtitleUrl(b.subtitleUrl);
    if (!r.ok) return r;
    data.subtitleUrl = r.value;
  }
  if (has("duration")) {
    const d = toIntOrNull(b.duration);
    if (Number.isNaN(d) || (d !== null && d < 0)) {
      return { ok: false, error: "Davomiylik (soniya) manfiy bo'lmasligi kerak." };
    }
    data.duration = d || 0;
  }
  return { ok: true, data };
}

export function videoTypeOf(url) {
  try {
    const path = new URL(String(url)).pathname.toLowerCase();
    if (path.endsWith(".m3u8")) return "hls";
    if (path.endsWith(".mp4")) return "mp4";
  } catch {}
  return "unknown";
}

export function formatDuration(seconds) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  if (!s) return "";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return `${m}:${String(sec).padStart(2, "0")}`;
}
