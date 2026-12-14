"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest } from "@/lib/api";
import Player from "@/components/Player";
import { LoadingBlock, ErrorBlock, TelegramRequired } from "@/components/StatusViews";
import { formatDuration } from "@/lib/validate";

export default function WatchPage() {
  const router = useRouter();
  const params = useParams();
  const slug = String(params?.slug || "");
  const episodeId = String(params?.episodeId || "");
  const { user, loading: authLoading } = useAuth();

  const [episodeData, setEpisodeData] = useState(null);
  const [animeData, setAnimeData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const saveTimer = useRef(null);
  const lastSaved = useRef(0);

  const loadEpisode = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [epRes, animeRes] = await Promise.all([
        apiRequest(`/api/episodes/${episodeId}`),
        apiRequest(`/api/anime/${encodeURIComponent(slug)}`),
      ]);
      setEpisodeData(epRes.episode);
      setAnimeData(animeRes);
    } catch (e) {
      setError(e.message);
      setEpisodeData(null);
    } finally {
      setLoading(false);
    }
  }, [episodeId, slug]);

  useEffect(() => {
    if (episodeId && slug) loadEpisode();
  }, [episodeId, slug, loadEpisode]);

  /** Player’dan progress: juda tez-tez (har soniya) yozmaymiz — 5 soniyalik throttle. */
  const handleProgress = useCallback((seconds, completed, duration) => {
    const now = Date.now();
    if (!completed && now - lastSaved.current < 4000) return;
    lastSaved.current = now;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      apiRequest("/api/history", {
        method: "PUT",
        body: {
          episodeId,
          progressSeconds: Math.floor(seconds || 0),
          durationSeconds: Math.floor(duration || 0),
          completed: Boolean(completed),
        },
      }).catch(() => {
        /* offline holatda progress saqlanmasa ham tomosha davom etadi */
      });
    }, completed ? 0 : 300);
  }, [episodeId]);

  // Flat epizodlar ro'yxati (tartib bo'yicha) — oldingi/keyingi uchun
  const flatEpisodes = useMemo(() => {
    if (!animeData) return [];
    const list = [];
    for (const ep of animeData.episodes || []) {
      list.push({ ...ep, seasonLabel: "Film" });
    }
    for (const season of animeData.seasons || []) {
      for (const ep of season.episodes || []) {
        list.push({ ...ep, seasonLabel: season.title || `${season.seasonNumber}-mavsum` });
      }
    }
    return list;
  }, [animeData]);

  const currentIndex = flatEpisodes.findIndex((e) => String(e._id) === episodeId);
  const prevEp = currentIndex > 0 ? flatEpisodes[currentIndex - 1] : null;
  const nextEp =
    currentIndex >= 0 && currentIndex < flatEpisodes.length - 1
      ? flatEpisodes[currentIndex + 1]
      : null;

  const goToEpisode = (id) => {
    if (!id || String(id) === episodeId) return;
    router.replace(`/watch/${slug}/${id}`);
  };

  if (loading || authLoading) return <LoadingBlock text="Video tayyorlanmoqda..." />;

  if (!user && !episodeData) {
    return (
      <TelegramRequired text="Videoni ko'rish uchun ilovani Telegram bot orqali oching. Katalogni ko'rish ham mumkin — o'shanda sevimlilar va tarix ham ishlaydi." />
    );
  }

  if (error || !episodeData) {
    return <ErrorBlock message={error || "Epizod topilmadi."} onRetry={loadEpisode} />;
  }

  const ep = episodeData;
  const anime = animeData?.anime || ep.animeId || {};
  const playerEpisode = {
    ...ep,
    posterUrl: anime.posterUrl || anime.bannerUrl || "",
  };

  return (
    <div>
      <p className="small muted mb-16">
        <Link href={`/anime/${slug}`}>← {anime.title || "Animega qaytish"}</Link>
      </p>

      <h1 className="section-title" style={{ marginTop: 0 }}>
        {ep.episodeNumber}-epizod{ep.title ? `: ${ep.title}` : ""}
      </h1>
      <p className="muted small">
        {anime.title}
        {ep.seasonId ? ` · ${ep.seasonId.title || `${ep.seasonId.seasonNumber}-mavsum`}` : " · Film"}
        {ep.duration ? ` · ${formatDuration(ep.duration)}` : ""}
        {ep.subtitleUrl ? " · 🇺🇿 O'zbekcha subtitr bor" : ""}
      </p>

      <Player key={ep._id} episode={playerEpisode} onProgress={handleProgress} />

      <div className="watch-nav">
        <button
          type="button"
          className="btn"
          disabled={!prevEp}
          onClick={() => prevEp && goToEpisode(prevEp._id)}
        >
          ⏮ Oldingi
        </button>

        {flatEpisodes.length > 1 ? (
          <select
            className="select"
            value={episodeId}
            onChange={(e) => goToEpisode(e.target.value)}
            aria-label="Epizod tanlash"
          >
            {flatEpisodes.map((e) => (
              <option key={e._id} value={e._id}>
                {e.seasonLabel} — {e.episodeNumber}-epizod{e.title ? `: ${e.title}` : ""}
              </option>
            ))}
          </select>
        ) : null}

        <button
          type="button"
          className="btn btn--primary"
          disabled={!nextEp}
          onClick={() => nextEp && goToEpisode(nextEp._id)}
        >
          Keyingi ⏭
        </button>
      </div>

      {ep.description ? <p className="detail-desc">{ep.description}</p> : null}

      <div className="mt-16 row-wrap">
        <Link href={`/anime/${slug}`} className="btn btn--ghost btn--small">
          Barcha epizodlar
        </Link>
        <Link href="/history" className="btn btn--ghost btn--small">
          Tomosha tarixi
        </Link>
      </div>
    </div>
  );
}
