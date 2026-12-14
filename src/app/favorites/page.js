"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { apiRequest } from "@/lib/api";
import AnimeCard from "@/components/AnimeCard";
import { LoadingGrid, LoadingBlock, ErrorBlock, EmptyBlock, TelegramRequired } from "@/components/StatusViews";

export default function FavoritesPage() {
  const { user, loading: authLoading } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/favorites");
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

  if (authLoading) return <LoadingBlock text="Yuklanmoqda..." />;
  if (!user) return <TelegramRequired text="Sevimlilar ro'yxatini ko'rish uchun ilovani Telegram orqali oching." />;
  if (loading) return <LoadingGrid count={4} />;
  if (error) return <ErrorBlock message={error} onRetry={load} />;
  if (items.length === 0) {
    return (
      <EmptyBlock
        title="Sevimlilar bo'sh"
        text="Anime sahifasidagi «Sevimlilarga qo'shish» tugmasini bosib, sevimli animelaringizni shu yerga saqlang."
      />
    );
  }

  return (
    <div>
      <h1 className="section-title">❤️ Sevimlilar</h1>
      <div className="anime-grid">
        {items.map((item) => (
          <AnimeCard key={item.favoriteId} anime={item.anime} />
        ))}
      </div>
    </div>
  );
}
