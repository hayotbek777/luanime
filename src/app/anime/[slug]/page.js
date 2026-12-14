"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest, haptic } from "@/lib/api";
import { LoadingBlock, ErrorBlock, EmptyBlock } from "@/components/StatusViews";
import { ANIME_STATUS_LABELS, formatDuration } from "@/lib/validate";

function EpisodeRow({ ep, slug, numberLabel }) {
  return (
    <div className="episode-row">
      <span className="episode-row__number" aria-hidden="true">{ep.episodeNumber}</span>
      <div className="episode-row__info">
        <h4>{ep.title || `${ep.episodeNumber}-epizod`}</h4>
        <p>
          {numberLabel}
          {ep.duration ? ` · ${formatDuration(ep.duration)}` : ""}
        </p>
      </div>
      <Link href={`/watch/${slug}/${ep._id}`} className="btn btn--primary btn--small">
        ▶ Ko'rish
      </Link>
    </div>
  );
}

export default function AnimeDetailPage() {
  const params = useParams();
  const slug = String(params?.slug || "");
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [favBusy, setFavBusy] = useState(false);
  const [favError, setFavError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const d = await apiRequest(`/api/anime/${encodeURIComponent(slug)}`);
      setData(d);
    } catch (e) {
      setError(e.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    if (slug) load();
  }, [slug, load, user?._id]);

  const toggleFavorite = async () => {
    if (!data) return;
    setFavBusy(true);
    setFavError("");
    haptic("medium");
    try {
      const res = await apiRequest("/api/favorites", {
        method: "POST",
        body: { animeId: data.anime._id, toggle: true },
      });
      setData((d) => ({ ...d, isFavorite: res.favorite }));
    } catch (e) {
      setFavError(e.message);
    } finally {
      setFavBusy(false);
    }
  };

  if (loading) return <LoadingBlock text="Anime yuklanmoqda..." />;
  if (error || !data) {
    return <ErrorBlock message={error || "Anime topilmadi."} onRetry={load} />;
  }

  const { anime, seasons, episodes, isFavorite } = data;
  const hasEpisodes = episodes.length > 0 || seasons.some((s) => s.episodes.length > 0);

  return (
    <div>
      <div className="detail-banner">
        {(anime.bannerUrl || anime.posterUrl) ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={anime.bannerUrl || anime.posterUrl} alt="" />
        ) : null}
        <div className="detail-head">
          <h1>{anime.title}</h1>
          <div className="meta-row">
            {anime.rating > 0 ? (
              <span className="chip chip--accent">★ {Number(anime.rating).toFixed(1)}</span>
            ) : null}
            {anime.releaseYear ? <span className="chip">{anime.releaseYear}</span> : null}
            <span className="chip">{ANIME_STATUS_LABELS[anime.status] || anime.status}</span>
            {(anime.genres || []).map((g) => (
              <span key={g} className="chip">{g}</span>
            ))}
          </div>
          <p className="detail-desc">
            {anime.description || "Tavsif hali qo'shilmagan."}
          </p>

          <div className="mt-16">
            {!authLoading && !user ? (
              <p className="muted small">Sevimlilarga qo'shish uchun Telegram orqali kiring.</p>
            ) : (
              <>
                <button
                  type="button"
                  className={`btn ${isFavorite ? "btn--primary" : ""}`}
                  onClick={toggleFavorite}
                  disabled={favBusy || !user}
                  aria-pressed={isFavorite}
                >
                  {isFavorite ? "❤️ Sevimlilarda" : "🤍 Sevimlilarga qo'shish"}
                </button>
                {favError ? <p className="small" style={{ color: "#fca5a5" }}>{favError}</p> : null}
              </>
            )}
          </div>
        </div>
      </div>

      {!hasEpisodes ? (
        <EmptyBlock
          title="Hozircha epizodlar qo'shilmagan"
          text="Bu anime uchun administrator hali video qo'shmadigan. Keyinroq qayta tekshiring."
        />
      ) : (
        <>
          {episodes.length > 0 ? (
            <section className="season-block" aria-label="Epizodlar">
              <h2 className="section-title">Film / epizodlar</h2>
              <div className="episode-list">
                {episodes.map((ep) => (
                  <EpisodeRow key={ep._id} ep={ep} slug={anime.slug} numberLabel="Film" />
                ))}
              </div>
            </section>
          ) : null}

          {seasons.map((season) => (
            <section key={season._id} className="season-block" aria-label={season.title || `${season.seasonNumber}-mavsum`}>
              <h2 className="section-title">
                {season.title || `${season.seasonNumber}-mavsum`}
              </h2>
              {season.episodes.length === 0 ? (
                <p className="muted">Bu mavsumga epizodlar hali qo'shilmagan.</p>
              ) : (
                <div className="episode-list">
                  {season.episodes.map((ep) => (
                    <EpisodeRow
                      key={ep._id}
                      ep={ep}
                      slug={anime.slug}
                      numberLabel={`${season.seasonNumber}-mavsum`}
                    />
                  ))}
                </div>
              )}
            </section>
          ))}
        </>
      )}

      <p className="mt-16">
        <Link href="/" className="btn btn--ghost btn--small">← Bosh sahifaga qaytish</Link>
      </p>
    </div>
  );
}
