import { requireAuth, serializeUser } from "@/lib/auth";
import { jsonOk, jsonError, readJson, handleError } from "@/lib/http";
import { clientIp, enforceRateLimit } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/**
 * POST /api/auth/telegram
 * Body: { initData: string }
 * Server tomonida HMAC tekshiruvi amalga oshiriladi, foydalanuvchi
 * bazaga yoziladi/ yangilanadi, röl ADMIN_TELEGRAM_IDS orqali belgilanadi.
 */
export async function POST(request) {
  try {
    enforceRateLimit(`auth:${clientIp(request)}`, 60, 60000);
    const body = (await readJson(request)) || {};
    const user = await requireAuth(request, { initData: body.initData });
    return jsonOk({ ok: true, user: serializeUser(user) });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Telegram kirish");
  }
}
