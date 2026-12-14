"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest } from "@/lib/api";
import AnimeCard from "@/components/AnimeCard";
import { LoadingGrid, ErrorBlock, EmptyBlock } from "@/components/StatusViews";
import { ANIME_STATUS_LABELS } from "@/lib/validate";

const SORT_OPTIONS = [
  { value: "newest", label: "Eng yangi" },
  { value: "rating", label: "Reyting bo'yicha" },
  { value: "year", label: "Yil bo'yicha" },
  { value: "title", label: "Nomi (A–Z)" },
];

export default function HomePage() {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("newest");
  const [allGenres, setAllGenres] = useState([]);
  const [continueItems, setContinueItems] = useState([]);
  const hasFilters = Boolean(debouncedQuery || genre || year || status);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 400);
    return () => clearTimeout(t);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ limit: "60", sort });
      if (debouncedQuery) params.set("q", debouncedQuery);
      if (genre) params.set("genre", genre);
      if (year) params.set("year", year);
      if (status) params.set("status", status);
      const data = await apiRequest(`/api/anime?${params.toString()}`);
      setItems(data.items || []);
      // Janrlar ro'yxatini filtrlashdan oldingi to'liq javobdan yig'amiz
      if (!hasFilters) {
        const genres = [...new Set((data.items || []).flatMap((a) => a.genres || []))].sort();
        setAllGenres(genres);
      }
    } catch (e) {
      setError(e.message);
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [debouncedQuery, genre, year, status, sort, hasFilters]);

  useEffect(() => {
    load();
  }, [load]);

  // "Tomoshani davom ettirish" — kirgan foydalanuvchi uchun
  useEffect(() => {
    if (!user) {
      setContinueItems([]);
      return;
    }
    let cancelled = false;
    apiRequest("/api/history?limit=12")
      .then((data) => {
        if (cancelled) return;
        setContinueItems((data.items || []).filter((h) => !h.completed));
      })
      .catch(() => !cancelled && setContinueItems([]));
    return () => {
      cancelled = true;
    };
  }, [user]);

  const featured = useMemo(
    () => (!hasFilters ? items.find((a) => a.featured) : undefined),
    [items, hasFilters]
  );
  const years = useMemo(
    () =>
      [...new Set(items.map((a) => a.releaseYear).filter(Boolean))].sort((a, b) => b - a),
    [items]
  );

  const clearFilters = () => {
    setQuery("");
    setDebouncedQuery("");
    setGenre("");
    setYear("");
    setStatus("");
  };

  const progressPct = (h) => {
    const d = Number(h.episode?.duration || 0);
    const p = Number(h.progressSeconds || 0);
    return d > 0 ? Math.min(100, Math.round((p / d) * 100)) : 0;
  };

  return (
    <div>
      {featured ? (
        <section className="hero" aria-label="Tanlangan anime">
          {(featured.bannerUrl || featured.posterUrl) ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              className="hero__img"
              src={featured.bannerUrl || featured.posterUrl}
              alt={featured.title}
            />
          ) : null}
          <div className="hero__body">
            <span className="chip chip--accent">⭐ Tanlangan</span>
            <h1>{featured.title}</h1>
            <p>{featured.description || "Tomosha qilish uchun bosing."}</p>
            <Link href={`/anime/${featured.slug}`} className="btn btn--primary">
              ▶ Ko'rish
            </Link>
          </div>
        </section>
      ) : null}

      {user && continueItems.length > 0 ? (
        <section aria-label="Tomoshani davom ettirish">
          <h2 className="section-title">Tomoshani davom ettiring</h2>
          <div className="rail">
            {continueItems.map((h) => (
              <Link
                key={h.id}
                href={`/watch/${h.anime.slug}/${h.episode._id}`}
                className="rail-card"
              >
                <div className="rail-card__thumb">
                  {(h.anime.bannerUrl || h.anime.posterUrl) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={h.anime.bannerUrl || h.anime.posterUrl} alt={h.anime.title} loading="lazy" />
                  ) : null}
                  <span className="rail-card__play" aria-hidden="true">▶</span>
                </div>
                <div className="rail-card__body">
                  <h4>{h.anime.title}</h4>
                  <p className="muted small">
                    {h.episode.episodeNumber}-epizod{h.episode.title ? `: ${h.episode.title}` : ""}
                  </p>
                  <div className="progress-track" aria-hidden="true">
                    <div
                      className="progress-track__bar"
                      style={{ width: `${progressPct(h)}%` }}
                    />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <h2 className="section-title" id="qidiruv">Katalog</h2>

      <div className="search-box">
        <span className="search-box__icon" aria-hidden="true">🔎</span>
        <input
          className="input"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Anime nomini qidiring…"
          aria-label="Anime qidiruv"
        />
      </div>

      <div className="filters">
        <select className="select" value={genre} onChange={(e) => setGenre(e.target.value)} aria-label="Janr">
          <option value="">Barcha janrlar</option>
          {allGenres.map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <select className="select" value={year} onChange={(e) => setYear(e.target.value)} aria-label="Yil">
          <option value="">Barcha yillar</option>
          {years.map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
        <select className="select" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Holati">
          <option value="">Holat: barchasi</option>
          {Object.entries(ANIME_STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <select className="select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Saralash">
          {SORT_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </div>

      {hasFilters ? (
        <div className="row-wrap mb-16">
          <button type="button" className="btn btn--small btn--ghost" onClick={clearFilters}>
            ✕ Filterni tozalash
          </button>
        </div>
      ) : null}

      {loading ? (
        <LoadingGrid />
      ) : error ? (
        <ErrorBlock message={error} onRetry={load} />
      ) : items.length === 0 ? (
        <EmptyBlock
          title={hasFilters ? "Hech narsa topilmadi" : "Hozircha katalog bo'sh"}
          text={
            hasFilters
              ? "Boshqa so'z bilan qidirib ko'ring yoki filterni tozalang."
              : "Administrator tez orada animelar qo'shadi. Birozdan keyin qayta tekshiring."
          }
          action={
            hasFilters ? (
              <button type="button" className="btn btn--primary" onClick={clearFilters}>
                Filterni tozalash
              </button>
            ) : null
          }
        />
      ) : (
        <div className="anime-grid">
          {items.map((anime) => (
            <AnimeCard key={anime._id} anime={anime} />
          ))}
        </div>
      )}

      {!authLoading && !user ? (
        <p className="muted small text-center mt-16">
          Sevimlilar va tomosha tarixi faqat Telegram orqali kirganda ishlaydi.
        </p>
      ) : null}
    </div>
  );
}
