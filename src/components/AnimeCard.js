import Link from "next/link";
import { ANIME_STATUS_LABELS } from "@/lib/validate";

export default function AnimeCard({ anime }) {
  const statusLabel = ANIME_STATUS_LABELS[anime.status] || anime.status;
  return (
    <Link href={`/anime/${anime.slug}`} className="anime-card">
      <div className="anime-card__poster">
        {anime.posterUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={anime.posterUrl} alt={anime.title} loading="lazy" />
        ) : (
          <div className="poster-placeholder" aria-hidden="true">
            <span>{(anime.title || "?").trim().charAt(0).toUpperCase()}</span>
          </div>
        )}
        {anime.rating > 0 ? (
          <span className="badge badge--rating">★ {Number(anime.rating).toFixed(1)}</span>
        ) : null}
        {anime.featured ? <span className="badge badge--featured">Tanlangan</span> : null}
      </div>
      <div className="anime-card__body">
        <h3 className="anime-card__title">{anime.title}</h3>
        <p className="anime-card__meta">
          {anime.releaseYear ? `${anime.releaseYear} · ` : ""}
          {statusLabel}
        </p>
        {anime.genres?.length ? (
          <p className="anime-card__genres">{anime.genres.slice(0, 3).join(" · ")}</p>
        ) : null}
      </div>
    </Link>
  );
}
