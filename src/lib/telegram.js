import crypto from "node:crypto";

/**
 * Telegram WebApp initData tekshiruvi (rasmiy algoritm):
 * 1) hash dan tashqari barcha maydonlardan "key=value" juftliklarini
 *    kalit bo'yicha tartiblab, '\n' bilan birlashtiramiz.
 * 2) secret = HMAC-SHA256("WebAppData", bot_token)
 * 3) kutilgan hash = HMAC-SHA256(secret, data_check_string)
 * 4) Doimiy vaqtli (timingSafeEqual) solishtirish.
 */
const MAX_AUTH_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 kun

export class TelegramAuthError extends Error {
  constructor(message) {
    super(message);
    this.name = "TelegramAuthError";
    this.status = 401;
  }
}

export function validateInitData(initData, botToken) {
  if (!initData || typeof initData !== "string") {
    throw new TelegramAuthError("Telegram ma'lumotlari topilmadi. Ilovani Telegram orqali oching.");
  }
  if (!botToken) {
    const err = new Error("Server sozlanmagan: Telegram bot tokeni belgilanmagan.");
    err.status = 500;
    throw err;
  }

  let params;
  try {
    params = new URLSearchParams(initData);
  } catch {
    throw new TelegramAuthError("Telegram ma'lumotlari noto'g'ri formatda.");
  }

  const hash = params.get("hash");
  if (!hash) {
    throw new TelegramAuthError("Telegram imzosi topilmadi.");
  }
  params.delete("hash");

  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();
  const expected = crypto
    .createHmac("sha256", secretKey)
    .update(checkString)
    .digest("hex");

  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(hash, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new TelegramAuthError("Telegram imzosi tekshiruvdan o'tmadi.");
  }

  // auth_date majburiy: yo'q bo'lsa ham, kelajakda bo'lsa ham rad etamiz
  const authDateRaw = params.get("auth_date");
  const authDate = Number(authDateRaw || 0);
  if (!authDateRaw || !Number.isFinite(authDate) || authDate <= 0) {
    throw new TelegramAuthError("Telegram kirish vaqti (auth_date) topilmadi.");
  }
  const now = Math.floor(Date.now() / 1000);
  if (authDate > now + 300) {
    // 5 daqiqa soat farqiga ruxsat, undan kelajak — shubhali
    throw new TelegramAuthError("Telegram kirish vaqti noto'g'ri (kelajakdagi).");
  }
  if (now - authDate > MAX_AUTH_AGE_SECONDS) {
    throw new TelegramAuthError(
      "Kirish muddati tugagan. Ilovani yopib, Telegramdan qayta oching."
    );
  }

  let user = null;
  try {
    user = JSON.parse(params.get("user") || "null");
  } catch {
    user = null;
  }
  if (!user || !Number.isFinite(Number(user.id))) {
    throw new TelegramAuthError("Telegram foydalanuvchi ma'lumotlari topilmadi.");
  }

  return {
    id: Number(user.id),
    username: user.username || "",
    firstName: user.first_name || user.firstName || "",
    photoUrl: user.photo_url || user.photoUrl || "",
  };
}

export function parseAdminIds(raw = process.env.ADMIN_TELEGRAM_IDS || "") {
  return new Set(
    String(raw)
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number)
      .filter((n) => Number.isFinite(n))
  );
}

export function isAdminId(telegramId, raw) {
  return parseAdminIds(raw).has(Number(telegramId));
}

/** Lokal dev rejimi: Telegram'siz brauzer uchun soxta foydalanuvchi. */
export function isDevAuthEnabled() {
  return (
    process.env.NODE_ENV !== "production" &&
    String(process.env.ENABLE_DEV_AUTH || "").toLowerCase() === "true"
  );
}
