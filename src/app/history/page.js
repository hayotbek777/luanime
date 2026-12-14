"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest } from "@/lib/api";
import { LoadingBlock, ErrorBlock, EmptyBlock, TelegramRequired } from "@/components/StatusViews";
import { formatDuration } from "@/lib/validate";

function formatDate(value) {
  try {
    return new Intl.DateTimeFormat("uz-UZ", {
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(value));
  } catch {
    return "";
  }
}

export default function HistoryPage() {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/history?limit=50");
      setItems(data.items || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (user) load();
    else if (!authLoading) setLoading(false);
  }, [user, authLoading, load]);

  const removeOne = async (id) => {
    setBusyId(id);
    try {
      await apiRequest(`/api/history/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((h) => h.id !== id));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId("");
    }
  };

  const clearAll = async () => {
    setBusyId("all");
    try {
      await apiRequest("/api/history", { method: "DELETE" });
      setItems([]);
      setConfirmClear(false);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusyId("");
    }
  };

  if (authLoading) return <LoadingBlock text="Yuklanmoqda..." />;
  if (!user) return <TelegramRequired text="Tomosha tarixini ko'rish uchun ilovani Telegram orqali oching." />;
  if (loading) return <LoadingBlock text="Tarix yuklanmoqda..." />;
  if (error && items.length === 0) return <ErrorBlock message={error} onRetry={load} />;

  if (items.length === 0) {
    return (
      <EmptyBlock
        title="Tarix bo'sh"
        text="Hozircha hech narsa ko'rmagansiz. Animeni tanlab, tomoshani boshlang — joy shu yerda saqlanadi."
      />
    );
  }

  return (
    <div>
      <div className="row-wrap" style={{ justifyContent: "space-between" }}>
        <h1 className="section-title">🕘 Tomosha tarixi</h1>
        {!confirmClear ? (
          <button type="button" className="btn btn--danger btn--small" onClick={() => setConfirmClear(true)}>
            Hammasini tozalash
          </button>
        ) : (
          <span className="row-wrap">
            <span className="small muted">Ishonchingiz komilmi?</span>
            <button type="button" className="btn btn--danger btn--small" disabled={busyId === "all"} onClick={clearAll}>
              Ha, tozalash
            </button>
            <button type="button" className="btn btn--small" onClick={() => setConfirmClear(false)}>
              Bekor qilish
            </button>
          </span>
        )}
      </div>

      {error ? <p className="alert alert--error">{error}</p> : null}

      {items.map((h) => {
        const pct =
          h.episode.duration > 0
            ? Math.min(100, Math.round((h.progressSeconds / h.episode.duration) * 100))
            : 0;
        const poster = h.anime.bannerUrl || h.anime.posterUrl;
        return (
          <div key={h.id} className="history-row">
            <Link href={`/watch/${h.anime.slug}/${h.episode._id}`} className="history-row__thumb">
              {poster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={poster} alt={h.anime.title} loading="lazy" />
              ) : null}
            </Link>
            <div className="history-row__body">
              <h4>{h.anime.title}</h4>
              <p>
                {h.episode.episodeNumber}-epizod{h.episode.title ? `: ${h.episode.title}` : ""}
                {h.completed
                  ? " · ✅ Tugallangan"
                  : pct > 0
                    ? ` · ${pct}% ko'rilgan (${formatDuration(h.progressSeconds)})`
                    : ""}
                {" · "}
                {formatDate(h.updatedAt)}
              </p>
              <div className="progress-track" aria-hidden="true">
                <div className="progress-track__bar" style={{ width: `${pct}%` }} />
              </div>
            </div>
            <div className="row-wrap">
              <Link href={`/watch/${h.anime.slug}/${h.episode._id}`} className="btn btn--primary btn--small">
                ▶ Davom etish
              </Link>
              <button
                type="button"
                className="btn btn--ghost btn--small"
                disabled={busyId === h.id}
                onClick={() => removeOne(h.id)}
                aria-label="Tarixdan o'chirish"
              >
                ✕
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
