"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest } from "@/lib/api";
import { LoadingBlock, TelegramRequired } from "@/components/StatusViews";
import {
  ANIME_STATUS_LABELS,
  validateAnimeBody,
  validateEpisodeBody,
  validateVideoUrl,
} from "@/lib/validate";

const emptyAnimeForm = {
  title: "",
  slug: "",
  description: "",
  posterUrl: "",
  bannerUrl: "",
  genres: "",
  releaseYear: "",
  rating: "",
  status: "davom-etmoqda",
  featured: false,
};

const emptySeasonForm = { seasonNumber: "1", title: "" };

const emptyEpisodeForm = {
  episodeNumber: "1",
  title: "",
  description: "",
  videoUrl: "",
  subtitleUrl: "",
  duration: "",
};

function genresToText(genres) {
  return Array.isArray(genres) ? genres.join(", ") : genres || "";
}

export default function AdminPage() {
  const { user, loading: authLoading, isAdmin } = useAuth();
  const [notice, setNotice] = useState({ type: "", text: "" });
  const [busy, setBusy] = useState(false);

  // ---- Umumiy ro'yxatlar ----
  const [animes, setAnimes] = useState([]);
  const [selectedAnimeId, setSelectedAnimeId] = useState("");
  const [seasons, setSeasons] = useState([]);
  const [episodes, setEpisodes] = useState([]);
  const [detail, setDetail] = useState(null);

  // ---- Formalar ----
  const [animeForm, setAnimeForm] = useState(emptyAnimeForm);
  const [editingAnimeId, setEditingAnimeId] = useState("");
  const [seasonForm, setSeasonForm] = useState(emptySeasonForm);
  const [editingSeasonId, setEditingSeasonId] = useState("");
  const [episodeForm, setEpisodeForm] = useState(emptyEpisodeForm);
  const [episodeSeasonId, setEpisodeSeasonId] = useState("");
  const [editingEpisodeId, setEditingEpisodeId] = useState("");

  const say = (type, text) => setNotice({ type, text });

  const loadAnimes = useCallback(async () => {
    try {
      const data = await apiRequest("/api/anime?limit=100&sort=title");
      setAnimes(data.items || []);
      setSelectedAnimeId((prev) =>
        prev || (data.items?.length ? data.items[0]._id : "")
      );
    } catch (e) {
      say("error", e.message);
    }
  }, []);

  useEffect(() => {
    if (user && isAdmin) loadAnimes();
  }, [user, isAdmin, loadAnimes]);

  const loadDetail = useCallback(async (animeId) => {
    if (!animeId) {
      setSeasons([]);
      setEpisodes([]);
      setDetail(null);
      return;
    }
    try {
      const anime = animes.find((a) => String(a._id) === String(animeId));
      if (!anime) return;
      const d = await apiRequest(`/api/anime/${encodeURIComponent(anime.slug)}`);
      setDetail(d);
      setSeasons(d.seasons || []);
      const flat = [...(d.episodes || [])];
      for (const s of d.seasons || []) flat.push(...(s.episodes || []));
      setEpisodes(flat);
    } catch (e) {
      say("error", e.message);
    }
  }, [animes]);

  useEffect(() => {
    if (selectedAnimeId) loadDetail(selectedAnimeId);
  }, [selectedAnimeId, loadDetail]);

  // ---------------- Anime ----------------
  const submitAnime = async (e) => {
    e.preventDefault();
    setBusy(true);
    say("", "");
    const payload = {
      title: animeForm.title,
      slug: animeForm.slug || undefined,
      description: animeForm.description,
      posterUrl: animeForm.posterUrl,
      bannerUrl: animeForm.bannerUrl,
      genres: genresToText(animeForm.genres),
      releaseYear: animeForm.releaseYear === "" ? null : Number(animeForm.releaseYear),
      rating: animeForm.rating === "" ? 0 : Number(animeForm.rating),
      status: animeForm.status,
      featured: animeForm.featured,
    };
    const v = validateAnimeBody(payload, { partial: Boolean(editingAnimeId) });
    if (!v.ok) {
      say("error", v.error);
      setBusy(false);
      return;
    }
    try {
      if (editingAnimeId) {
        await apiRequest(`/api/anime/${editingAnimeId}`, { method: "PUT", body: payload });
        say("success", "Anime yangilandi.");
      } else {
        const res = await apiRequest("/api/anime", { method: "POST", body: payload });
        say("success", `Yangi anime qo'shildi: ${res.anime.title} (/${res.anime.slug})`);
        setSelectedAnimeId(res.anime._id);
      }
      setAnimeForm(emptyAnimeForm);
      setEditingAnimeId("");
      await loadAnimes();
    } catch (err) {
      say("error", err.message);
    } finally {
      setBusy(false);
    }
  };

  const editAnime = (anime) => {
    setEditingAnimeId(anime._id);
    setAnimeForm({
      title: anime.title || "",
      slug: anime.slug || "",
      description: anime.description || "",
      posterUrl: anime.posterUrl || "",
      bannerUrl: anime.bannerUrl || "",
      genres: genresToText(anime.genres),
      releaseYear: anime.releaseYear ?? "",
      rating: anime.rating ?? "",
      status: anime.status || "davom-etmoqda",
      featured: Boolean(anime.featured),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const deleteAnime = async (anime) => {
    if (!confirm(`«${anime.title}» va uning barcha mavsum/epizodlari o'chiriladi. Davom etasizmi?`)) return;
    setBusy(true);
    try {
      await apiRequest(`/api/anime/${anime._id}`, { method: "DELETE" });
      say("success", "Anime o'chirildi.");
      if (editingAnimeId === anime._id) {
        setAnimeForm(emptyAnimeForm);
        setEditingAnimeId("");
      }
      if (selectedAnimeId === anime._id) setSelectedAnimeId("");
      await loadAnimes();
    } catch (err) {
      say("error", err.message);
    } finally {
      setBusy(false);
    }
  };

  // ---------------- Mavsum ----------------
  const submitSeason = async (e) => {
    e.preventDefault();
    if (!selectedAnimeId) return say("error", "Avval anime tanlang.");
    setBusy(true);
    say("", "");
    try {
      const body = {
        seasonNumber: Number(seasonForm.seasonNumber),
        title: seasonForm.title,
      };
      if (editingSeasonId) {
        await apiRequest(`/api/seasons/${editingSeasonId}`, { method: "PUT", body });
        say("success", "Mavsum yangilandi.");
      } else {
        await apiRequest("/api/seasons", {
          method: "POST",
          body: { ...body, animeId: selectedAnimeId },
        });
        say("success", "Mavsum qo'shildi.");
      }
      setSeasonForm(emptySeasonForm);
      setEditingSeasonId("");
      await loadDetail(selectedAnimeId);
    } catch (err) {
      say("error", err.message);
    } finally {
      setBusy(false);
    }
  };

  const deleteSeason = async (season) => {
    if (!confirm(`«${season.title || `${season.seasonNumber}-mavsum`}» va uning epizodlari o'chiriladi. Davom etasizmi?`)) return;
    setBusy(true);
    try {
      await apiRequest(`/api/seasons/${season._id}`, { method: "DELETE" });
      say("success", "Mavsum o'chirildi.");
      await loadDetail(selectedAnimeId);
    } catch (err) {
      say("error", err.message);
    } finally {
      setBusy(false);
    }
  };

  // ---------------- Epizod ----------------
  const submitEpisode = async (e) => {
    e.preventDefault();
    if (!selectedAnimeId) return say("error", "Avval anime tanlang.");
    const videoCheck = validateVideoUrl(episodeForm.videoUrl);
    if (!videoCheck.ok) return say("error", videoCheck.error);
    setBusy(true);
    say("", "");
    try {
      const body = {
        episodeNumber: Number(episodeForm.episodeNumber),
        title: episodeForm.title,
        description: episodeForm.description,
        videoUrl: episodeForm.videoUrl.trim(),
        subtitleUrl: episodeForm.subtitleUrl.trim(),
        duration: episodeForm.duration === "" ? 0 : Number(episodeForm.duration),
      };
      const v = validateEpisodeBody(body, { partial: Boolean(editingEpisodeId) });
      if (!v.ok) throw new Error(v.error);

      if (editingEpisodeId) {
        await apiRequest(`/api/episodes/${editingEpisodeId}`, {
          method: "PUT",
          body: { ...body, seasonId: episodeSeasonId || null },
        });
        say("success", "Epizod yangilandi.");
      } else {
        await apiRequest("/api/episodes", {
          method: "POST",
          body: {
            ...body,
            animeId: selectedAnimeId,
            seasonId: episodeSeasonId || undefined,
          },
        });
        say("success", "Epizod qo'shildi.");
      }
      setEpisodeForm(emptyEpisodeForm);
      setEditingEpisodeId("");
      await loadDetail(selectedAnimeId);
    } catch (err) {
      say("error", err.message);
    } finally {
      setBusy(false);
    }
  };

  const editEpisode = (ep) => {
    setEditingEpisodeId(ep._id);
    setEpisodeSeasonId(ep.seasonId ? String(ep.seasonId) : "");
    setEpisodeForm({
      episodeNumber: String(ep.episodeNumber || 1),
      title: ep.title || "",
      description: ep.description || "",
      videoUrl: "", // xavfsizlik: mavjud havola ro'yxatda yashiriladi — yangisi kiritiladi
      subtitleUrl: "",
      duration: ep.duration ? String(ep.duration) : "",
    });
    say("info", "Tahrirlashda video havolasini qayta kiriting (ro'yxatda havola ko'rsatilmaydi).");
  };

  const deleteEpisode = async (ep) => {
    if (!confirm(`${ep.episodeNumber}-epizod o'chiriladi. Davom etasizmi?`)) return;
    setBusy(true);
    try {
      await apiRequest(`/api/episodes/${ep._id}`, { method: "DELETE" });
      say("success", "Epizod o'chirildi.");
      await loadDetail(selectedAnimeId);
    } catch (err) {
      say("error", err.message);
    } finally {
      setBusy(false);
    }
  };

  // ---------------- Himoya holatlari (UI) ----------------
  if (authLoading) return <LoadingBlock text="Kirish tekshirilmoqda..." />;
  if (!user) {
    return <TelegramRequired text="Admin panelga kirish uchun ilovani Telegramdagi admin hisobingiz bilan oching." />;
  }
  if (!isAdmin) {
    return (
      <div className="state-block">
        <div className="state-block__icon" aria-hidden="true">🔒</div>
        <h3>Ruxsat yo'q</h3>
        <p>
          Bu sahifa faqat administratorlar uchun. Sizning Telegram ID raqamingiz:{" "}
          <strong>{user.telegramId}</strong>. Loyiha egasi uni serverdagi{" "}
          <code>ADMIN_TELEGRAM_IDS</code> ro'yxatiga qo'shsa, panel ochiladi.
        </p>
      </div>
    );
  }

  const selectedAnime = animes.find((a) => String(a._id) === String(selectedAnimeId));

  return (
    <div>
      <h1 className="section-title">🛠 Admin panel</h1>
      <p className="muted small mb-16">
        Faqat ruxsat etilgan video manbalarini qo'shing. Barcha amallar serverda
        administrator sifatida tekshiriladi.
      </p>

      {notice.text ? (
        <div className={`alert alert--${notice.type || "info"}`} role={notice.type === "error" ? "alert" : "status"}>
          {notice.text.split("\n").map((line, i) => (
            <div key={i}>{line}</div>
          ))}
        </div>
      ) : null}

      {/* ===== Anime CRUD ===== */}
      <section className="admin-panel">
        <h2>{editingAnimeId ? "Animeni tahrirlash" : "Yangi anime qo'shish"}</h2>
        <form onSubmit={submitAnime}>
          <div className="field">
            <label htmlFor="a-title">Sarlavha *</label>
            <input id="a-title" className="input" value={animeForm.title} onChange={(e) => setAnimeForm({ ...animeForm, title: e.target.value })} placeholder="Masalan: Temir odamlar" required />
          </div>
          <div className="form-grid form-grid--2">
            <div className="field">
              <label htmlFor="a-slug">Slug (ixtiyoriy)</label>
              <input id="a-slug" className="input" value={animeForm.slug} onChange={(e) => setAnimeForm({ ...animeForm, slug: e.target.value })} placeholder="bo'sh bo'lsa avtomatik olinadi" />
              <span className="field__hint">Kichik harf, raqam, tire. Masalan: temir-odamlar</span>
            </div>
            <div className="field">
              <label htmlFor="a-status">Holati</label>
              <select id="a-status" className="select" value={animeForm.status} onChange={(e) => setAnimeForm({ ...animeForm, status: e.target.value })}>
                {Object.entries(ANIME_STATUS_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>{l}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="a-poster">Poster havolasi (https)</label>
              <input id="a-poster" className="input" value={animeForm.posterUrl} onChange={(e) => setAnimeForm({ ...animeForm, posterUrl: e.target.value })} placeholder="https://example.com/poster.jpg" inputMode="url" />
            </div>
            <div className="field">
              <label htmlFor="a-banner">Banner havolasi (https)</label>
              <input id="a-banner" className="input" value={animeForm.bannerUrl} onChange={(e) => setAnimeForm({ ...animeForm, bannerUrl: e.target.value })} placeholder="https://example.com/banner.jpg" inputMode="url" />
            </div>
            <div className="field">
              <label htmlFor="a-genres">Janrlar (vergul bilan)</label>
              <input id="a-genres" className="input" value={animeForm.genres} onChange={(e) => setAnimeForm({ ...animeForm, genres: e.target.value })} placeholder="Jang, Sarguzasht, Drama" />
            </div>
            <div className="form-grid form-grid--2">
              <div className="field">
                <label htmlFor="a-year">Yili</label>
                <input id="a-year" className="input" type="number" min="1900" max="2100" value={animeForm.releaseYear} onChange={(e) => setAnimeForm({ ...animeForm, releaseYear: e.target.value })} placeholder="2024" />
              </div>
              <div className="field">
                <label htmlFor="a-rating">Reyting (0–10)</label>
                <input id="a-rating" className="input" type="number" step="0.1" min="0" max="10" value={animeForm.rating} onChange={(e) => setAnimeForm({ ...animeForm, rating: e.target.value })} placeholder="8.5" />
              </div>
            </div>
          </div>
          <div className="field">
            <label htmlFor="a-desc">Tavsif</label>
            <textarea id="a-desc" className="textarea" value={animeForm.description} onChange={(e) => setAnimeForm({ ...animeForm, description: e.target.value })} placeholder="Anime haqida qisqacha..." />
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={animeForm.featured} onChange={(e) => setAnimeForm({ ...animeForm, featured: e.target.checked })} />
            Tanlangan (bosh sahifada birinchi bo'lib ko'rsatiladi)
          </label>
          <div className="row-wrap">
            <button type="submit" className="btn btn--primary" disabled={busy}>
              {busy ? "Saqlanmoqda..." : editingAnimeId ? "Saqlash" : "Anime qo'shish"}
            </button>
            {editingAnimeId ? (
              <button type="button" className="btn" onClick={() => { setEditingAnimeId(""); setAnimeForm(emptyAnimeForm); }}>
                Bekor qilish
              </button>
            ) : null}
          </div>
        </form>

        <h3 className="mt-16">Mavjud animelar ({animes.length})</h3>
        {animes.length === 0 ? (
          <p className="muted">Hozircha anime yo'q. Yuqoridagi formadan birinchisini qo'shing.</p>
        ) : (
          animes.map((anime) => (
            <div key={anime._id} className="admin-list-row">
              <div className="admin-list-row__info">
                <strong>{anime.title}</strong>
                <span>/{anime.slug} · {ANIME_STATUS_LABELS[anime.status] || anime.status}{anime.featured ? " · ⭐ Tanlangan" : ""}</span>
              </div>
              <button type="button" className="btn btn--small" onClick={() => setSelectedAnimeId(anime._id)}>
                Mavsum/epizod
              </button>
              <button type="button" className="btn btn--small" onClick={() => editAnime(anime)}>
                Tahrirlash
              </button>
              <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => deleteAnime(anime)}>
                O'chirish
              </button>
            </div>
          ))
        )}
      </section>

      {/* ===== Mavsum + Epizod ===== */}
      <section className="admin-panel">
        <h2>Mavsumlar va epizodlar</h2>
        <div className="field">
          <label htmlFor="sel-anime">Anime tanlang</label>
          <select
            id="sel-anime"
            className="select"
            value={selectedAnimeId}
            onChange={(e) => {
              setSelectedAnimeId(e.target.value);
              setEditingEpisodeId("");
              setEditingSeasonId("");
              setEpisodeSeasonId("");
            }}
          >
            <option value="">— tanlanmagan —</option>
            {animes.map((a) => (
              <option key={a._id} value={a._id}>{a.title}</option>
            ))}
          </select>
        </div>

        {selectedAnime ? (
          <>
            <p className="small muted">
              Tanlangan: <strong>{selectedAnime.title}</strong>{" "}
              (<Link href={`/anime/${selectedAnime.slug}`} style={{ color: "var(--accent)" }}>sahifani ko'rish</Link>)
            </p>

            <form onSubmit={submitSeason} className="mt-16">
              <div className="form-grid form-grid--2">
                <div className="field">
                  <label htmlFor="s-num">Mavsum raqami *</label>
                  <input id="s-num" className="input" type="number" min="1" max="100" value={seasonForm.seasonNumber} onChange={(e) => setSeasonForm({ ...seasonForm, seasonNumber: e.target.value })} required />
                </div>
                <div className="field">
                  <label htmlFor="s-title">Mavsum nomi (ixtiyoriy)</label>
                  <input id="s-title" className="input" value={seasonForm.title} onChange={(e) => setSeasonForm({ ...seasonForm, title: e.target.value })} placeholder="1-mavsum" />
                </div>
              </div>
              <div className="row-wrap mb-16">
                <button type="submit" className="btn btn--primary btn--small" disabled={busy}>
                  {editingSeasonId ? "Mavsumni saqlash" : "Mavsum qo'shish"}
                </button>
                {editingSeasonId ? (
                  <button type="button" className="btn btn--small" onClick={() => { setEditingSeasonId(""); setSeasonForm(emptySeasonForm); }}>
                    Bekor qilish
                  </button>
                ) : null}
              </div>
            </form>

            {seasons.map((season) => (
              <div key={season._id} className="admin-list-row">
                <div className="admin-list-row__info">
                  <strong>{season.title || `${season.seasonNumber}-mavsum`}</strong>
                  <span>{season.episodes?.length || 0} ta epizod</span>
                </div>
                <button
                  type="button"
                  className="btn btn--small"
                  onClick={() => {
                    setEditingSeasonId(season._id);
                    setSeasonForm({ seasonNumber: String(season.seasonNumber), title: season.title || "" });
                  }}
                >
                  Tahrirlash
                </button>
                <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => deleteSeason(season)}>
                  O'chirish
                </button>
              </div>
            ))}
            {seasons.length === 0 ? (
              <p className="muted small">Mavsumlar yo'q. Film bo'lsa — mavsum qo'shmay, epizodni to'g'ridan-to'g'ri qo'shing.</p>
            ) : null}

            <form onSubmit={submitEpisode} className="mt-16">
              <h3>{editingEpisodeId ? "Epizodni tahrirlash" : "Yangi epizod / film qo'shish"}</h3>
              <div className="form-grid form-grid--2">
                <div className="field">
                  <label htmlFor="e-season">Mavsum</label>
                  <select id="e-season" className="select" value={episodeSeasonId} onChange={(e) => setEpisodeSeasonId(e.target.value)}>
                    <option value="">Mavsum yo'q (film)</option>
                    {seasons.map((s) => (
                      <option key={s._id} value={s._id}>{s.title || `${s.seasonNumber}-mavsum`}</option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="e-num">Epizod raqami *</label>
                  <input id="e-num" className="input" type="number" min="1" value={episodeForm.episodeNumber} onChange={(e) => setEpisodeForm({ ...episodeForm, episodeNumber: e.target.value })} required />
                </div>
                <div className="field">
                  <label htmlFor="e-title">Epizod nomi</label>
                  <input id="e-title" className="input" value={episodeForm.title} onChange={(e) => setEpisodeForm({ ...episodeForm, title: e.target.value })} placeholder="Boshlanish" />
                </div>
                <div className="field">
                  <label htmlFor="e-dur">Davomiylik (soniya, ixtiyoriy)</label>
                  <input id="e-dur" className="input" type="number" min="0" value={episodeForm.duration} onChange={(e) => setEpisodeForm({ ...episodeForm, duration: e.target.value })} placeholder="1440" />
                </div>
              </div>
              <div className="field">
                <label htmlFor="e-video">Video havolasi (.mp4 yoki .m3u8) *</label>
                <input id="e-video" className="input" value={episodeForm.videoUrl} onChange={(e) => setEpisodeForm({ ...episodeForm, videoUrl: e.target.value })} placeholder="https://example.com/video.mp4" inputMode="url" required />
                <span className="field__hint">Faqat ruxsat etilgan manbalardan. HLS uchun .m3u8 havolasini kiriting.</span>
              </div>
              <div className="field">
                <label htmlFor="e-sub">O'zbekcha subtitr havolasi (.vtt, ixtiyoriy)</label>
                <input id="e-sub" className="input" value={episodeForm.subtitleUrl} onChange={(e) => setEpisodeForm({ ...episodeForm, subtitleUrl: e.target.value })} placeholder="https://example.com/uz.vtt" inputMode="url" />
              </div>
              <div className="field">
                <label htmlFor="e-desc">Epizod tavsifi</label>
                <textarea id="e-desc" className="textarea" value={episodeForm.description} onChange={(e) => setEpisodeForm({ ...episodeForm, description: e.target.value })} />
              </div>
              <div className="row-wrap">
                <button type="submit" className="btn btn--primary" disabled={busy}>
                  {busy ? "Saqlanmoqda..." : editingEpisodeId ? "Epizodni saqlash" : "Epizod qo'shish"}
                </button>
                {editingEpisodeId ? (
                  <button type="button" className="btn" onClick={() => { setEditingEpisodeId(""); setEpisodeForm(emptyEpisodeForm); }}>
                    Bekor qilish
                  </button>
                ) : null}
              </div>
            </form>

            <h3 className="mt-16">Epizodlar ({episodes.length})</h3>
            {episodes.length === 0 ? (
              <p className="muted">Bu animega epizodlar hali qo'shilmagan.</p>
            ) : (
              episodes.map((ep) => (
                <div key={ep._id} className="admin-list-row">
                  <div className="admin-list-row__info">
                    <strong>{ep.episodeNumber}-epizod{ep.title ? `: ${ep.title}` : ""}</strong>
                    <span>{ep.seasonId ? "Mavsumli" : "Film"}{ep.duration ? ` · ${ep.duration}s` : ""}{ep.subtitleUrl ? " · 🇺🇿 subtitr" : ""}</span>
                  </div>
                  <button type="button" className="btn btn--small" onClick={() => editEpisode(ep)}>
                    Tahrirlash
                  </button>
                  <button type="button" className="btn btn--small btn--danger" disabled={busy} onClick={() => deleteEpisode(ep)}>
                    O'chirish
                  </button>
                </div>
              ))
            )}
            {detail?.anime ? (
              <p className="small muted mt-16">
                Sahifa: <Link href={`/anime/${detail.anime.slug}`} style={{ color: "var(--accent)" }}>/anime/{detail.anime.slug}</Link>
              </p>
            ) : null}
          </>
        ) : (
          <p className="muted">Avval yuqoridan anime tanlang yoki yangi anime qo'shing.</p>
        )}
      </section>
    </div>
  );
}
