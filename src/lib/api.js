"use client";

/**
 * Mijoz tomondagi API yordamchisi.
 * Telegram initData avtomatik sarlavhaga qo'shiladi.
 * Lokal dev rejimida (NEXT_PUBLIC_ENABLE_DEV_AUTH=true) soxta foydalanuvchi ishlatiladi.
 */

export function getTelegram() {
  if (typeof window === "undefined") return null;
  return window.Telegram?.WebApp || null;
}

export function getInitData() {
  const tg = getTelegram();
  return tg?.initData || "";
}

export function devAuthEnabled() {
  return process.env.NEXT_PUBLIC_ENABLE_DEV_AUTH === "true";
}

export function authHeaders() {
  const headers = {};
  const initData = getInitData();
  if (initData) {
    headers["x-telegram-init-data"] = initData;
  } else if (devAuthEnabled()) {
    headers["x-dev-telegram-id"] = process.env.NEXT_PUBLIC_DEV_TELEGRAM_ID || "999001";
    headers["x-dev-username"] = "lua_dev";
    headers["x-dev-first-name"] = "Mehmon";
  }
  return headers;
}

export async function apiRequest(path, { method = "GET", body } = {}) {
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: {
        "content-type": "application/json",
        ...authHeaders(),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
    });
  } catch {
    throw new Error("Internetga ulanib bo'lmadi. Aloqani tekshirib, qayta urining.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      data?.error ||
      (res.status === 401
        ? "Kirish talab qilinadi. Ilovani Telegram orqali oching."
        : res.status === 403
          ? "Bu amal uchun ruxsat yo'q."
          : res.status === 404
            ? "Topilmadi."
            : "So'rov bajarilmadi. Qayta urining.");
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function haptic(kind = "light") {
  try {
    const tg = getTelegram();
    if (tg?.HapticFeedback) tg.HapticFeedback.impactOccurred(kind);
  } catch {}
}
