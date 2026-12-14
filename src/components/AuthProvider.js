"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, getInitData, getTelegram, devAuthEnabled } from "@/lib/api";

const AuthContext = createContext({
  user: null,
  loading: true,
  error: "",
  isTelegram: false,
  isAdmin: false,
  refresh: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isTelegram, setIsTelegram] = useState(false);

  const authenticate = useCallback(async () => {
    const tg = getTelegram();
    const initData = getInitData();
    const inTelegram = Boolean(tg && initData);
    setIsTelegram(inTelegram);

    // Telegram SDK tayyorligini bildiramiz
    try {
      tg?.ready?.();
      tg?.expand?.();
    } catch {}

    if (!initData && !devAuthEnabled()) {
      setUser(null);
      setLoading(false);
      return;
    }

    try {
      const data = await apiRequest("/api/auth/telegram", {
        method: "POST",
        body: { initData },
      });
      setUser(data.user);
      setError("");
    } catch (e) {
      setUser(null);
      setError(e.message || "Kirishda xatolik yuz berdi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Telegram scripti sahifa yuklangach kelishi mumkin — qisqa kutib olamiz
    let cancelled = false;
    const tryInit = () => {
      if (cancelled) return;
      if (getInitData() || devAuthEnabled() || typeof window !== "undefined") {
        authenticate();
      } else {
        setTimeout(tryInit, 300);
      }
    };
    tryInit();
    return () => {
      cancelled = true;
    };
  }, [authenticate]);

  const refresh = useCallback(async () => {
    setLoading(true);
    await authenticate();
  }, [authenticate]);

  return (
    <AuthContext.Provider
      value={{ user, loading, error, isTelegram, isAdmin: user?.role === "admin", refresh }}
    >
      {children}
    </AuthContext.Provider>
  );
}
