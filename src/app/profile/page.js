"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest } from "@/lib/api";
import { LoadingBlock, ErrorBlock, TelegramRequired } from "@/components/StatusViews";

export default function ProfilePage() {
  const { user, loading: authLoading, error: authError } = useAuth();
  const [stats, setStats] = useState({ favorites: 0, history: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) {
      if (!authLoading) setLoading(false);
      return;
    }
    let cancelled = false;
    apiRequest("/api/me")
      .then((data) => {
        if (cancelled) return;
        setStats({
          favorites: data.favoritesCount || 0,
          history: data.historyCount || 0,
        });
      })
      .catch((e) => !cancelled && setError(e.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [user, authLoading]);

  if (authLoading || loading) return <LoadingBlock text="Profil yuklanmoqda..." />;
  if (!user) {
    return authError ? (
      <ErrorBlock message={authError} />
    ) : (
      <TelegramRequired text="Profilingizni ko'rish uchun ilovani Telegram bot orqali oching." />
    );
  }
  if (error) return <ErrorBlock message={error} />;

  const isAdmin = user.role === "admin";
  const initial = (user.firstName || user.username || "?").trim().charAt(0).toUpperCase();

  return (
    <div>
      <h1 className="section-title">👤 Profil</h1>

      <div className="profile-card">
        <div className="avatar" aria-hidden="true">
          {user.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={user.photoUrl} alt="" />
          ) : (
            initial
          )}
        </div>
        <div>
          <h2 style={{ margin: "0 0 4px" }}>{user.firstName || "Foydalanuvchi"}</h2>
          <p className="muted small" style={{ margin: 0 }}>
            {user.username ? `@${user.username} · ` : ""}
            Telegram ID: {user.telegramId}
          </p>
          <p className="mt-8">
            <span className={`chip ${isAdmin ? "chip--accent" : ""}`}>
              {isAdmin ? "🛠 Administrator" : "👤 Oddiy foydalanuvchi"}
            </span>
          </p>
        </div>
      </div>

      <div className="stat-grid mb-16">
        <Link href="/favorites" className="stat-box">
          <strong>{stats.favorites}</strong>
          <span>❤️ Sevimlilar</span>
        </Link>
        <Link href="/history" className="stat-box">
          <strong>{stats.history}</strong>
          <span>🕘 Ko'rilgan epizodlar</span>
        </Link>
      </div>

      {isAdmin ? (
        <div className="alert alert--info">
          Siz administrator sifatida kirdingiz.{" "}
          <Link href="/admin" style={{ color: "var(--accent)", fontWeight: 700 }}>
            Admin panelni ochish →
          </Link>
        </div>
      ) : (
        <p className="muted small">
          LUA ANIME hamma uchun mutlaqo bepul — obuna va to'lovlar yo'q.
        </p>
      )}
    </div>
  );
}
