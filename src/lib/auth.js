import { connectDB } from "./db";
import { User } from "./models";
import {
  validateInitData,
  isAdminId,
  isDevAuthEnabled,
  TelegramAuthError,
} from "./telegram";
import { enforceRateLimit } from "./rateLimit";

/**
 * Server tomondagi autentifikatsiya.
 * - Har bir so'rovda Telegram initData HMAC bilan tekshiriladi.
 * - Foydalanuvchi bazada upsert qilinadi (profil sinxronlanadi).
 * - Rol faqat ADMIN_TELEGRAM_IDS muhit o'zgaruvchisidan olinadi —
 *   mijoz yuborgan rol hech qachon ishonchga olinmaydi.
 */

export class AuthError extends Error {
  constructor(message, status = 401) {
    super(message);
    this.name = "AuthError";
    this.status = status;
  }
}

function devUserFromRequest(request) {
  const id = Number(
    request.headers.get("x-dev-telegram-id") ||
      process.env.NEXT_PUBLIC_DEV_TELEGRAM_ID ||
      999001
  );
  if (!Number.isFinite(id) || id <= 0) return null;
  return {
    id,
    username: request.headers.get("x-dev-username") || "lua_dev",
    firstName: request.headers.get("x-dev-first-name") || "Mehmon",
    photoUrl: "",
  };
}

/** initData (yoki dev header) asosida Telegram foydalanuvchisini ajratadi. */
export function telegramUserFromRequest(request, initDataOverride) {
  const initData =
    initDataOverride != null
      ? initDataOverride
      : request.headers.get("x-telegram-init-data") ||
        (request.headers.get("authorization") || "").replace(/^Bearer\s+/i, "") ||
        null;

  if (initData) {
    return validateInitData(initData, process.env.TELEGRAM_BOT_TOKEN);
  }
  if (isDevAuthEnabled()) {
    const dev = devUserFromRequest(request);
    if (dev) return dev;
  }
  throw new AuthError(
    "Kirish rad etildi. Ilovani Telegram orqali oching.",
    401
  );
}

async function upsertUser(tgUser) {
  await connectDB();
  const role = isAdminId(tgUser.id) ? "admin" : "user";
  // Atomik upsert: parallel birinchi kirishlarda ham bitta yozuv yaratiladi.
  // `blocked` maydoni $set ga kiritilmaydi — mavjud qiymat saqlanadi,
  // yangi yozuvda schema default (false) ishlaydi.
  const update = { $set: { role } };
  if (tgUser.username != null) update.$set.username = tgUser.username;
  if (tgUser.firstName) update.$set.firstName = tgUser.firstName;
  if (tgUser.photoUrl) update.$set.photoUrl = tgUser.photoUrl;
  const options = { new: true, upsert: true, setDefaultsOnInit: true };
  try {
    return await User.findOneAndUpdate({ telegramId: tgUser.id }, update, options);
  } catch (err) {
    // Juda kam holatda ikkita parallel insert unique indeksga urilishi mumkin —
    // yozuv endi mavjud bo'lgani uchun ikkinchi urinish yangilash sifatida o'tadi.
    if (err && err.code === 11000) {
      return User.findOneAndUpdate({ telegramId: tgUser.id }, update, options);
    }
    throw err;
  }
}

/** Majburiy autentifikatsiya: foydalanuvchini baza yozuvi bilan qaytaradi. */
export async function requireAuth(request, { initData } = {}) {
  try {
    const tgUser = telegramUserFromRequest(request, initData);
    const user = await upsertUser(tgUser);
    if (user.blocked) {
      throw new AuthError(
        "Hisobingiz bloklangan. Davom etish uchun administratorga murojaat qiling.",
        403
      );
    }
    return user;
  } catch (err) {
    if (err instanceof TelegramAuthError) {
      throw new AuthError(err.message, err.status || 401);
    }
    throw err;
  }
}

/** Ixtiyoriy autentifikatsiya: xato bo'lsa null (katalog kabi ochiq sahifalar uchun). */
export async function optionalAuth(request) {
  try {
    return await requireAuth(request);
  } catch {
    return null;
  }
}

/** Foydalanuvchi bo'yicha bucket limiti (history/favorites kabi endpointlar uchun). */
export function rateLimitUser(user, bucket, limit) {
  enforceRateLimit(`${bucket}:${user.telegramId}`, limit, 60000);
}

/** Har bir admin endpoint shaxsan shu tekshiruvdan o'tishi shart. */
export async function requireAdmin(request, opts) {
  const user = await requireAuth(request, opts);
  if (user.role !== "admin") {
    throw new AuthError("Bu amal faqat administratorlar uchun.", 403);
  }
  rateLimitUser(user, "admin", 180);
  return user;
}

export function serializeUser(user) {
  if (!user) return null;
  const u = typeof user.toObject === "function" ? user.toObject() : user;
  return {
    id: String(u._id),
    telegramId: u.telegramId,
    username: u.username || "",
    firstName: u.firstName || "",
    photoUrl: u.photoUrl || "",
    role: u.role,
    blocked: Boolean(u.blocked),
    isAdmin: u.role === "admin",
    createdAt: u.createdAt,
  };
}
