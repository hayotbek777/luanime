import { jsonOk, jsonError, readJson } from "@/lib/http";
import { checkRateLimit, clientIp } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/**
 * Telegram Bot webhook'i (Vercel rejimi).
 * BotFather'da yoki `npm run bot:set-menu -- --webhook` bilan o'rnatiladi:
 *   POST https://DOME N/api/telegram/webhook
 * Himoya: TELEGRAM_WEBHOOK_SECRET o'rnatilgan bo'lsa,
 * X-Telegram-Bot-Api-Secret-Token sarlavhasi tekshiriladi.
 * Bot tokeni faqat serverda ishlatiladi — frontendga hech qachon berilmaydi.
 */

function appUrl() {
  return (
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    ""
  ).replace(/\/+$/, "");
}

async function sendMessage(chatId, text, withWebAppButton = false) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token || !chatId) return false;
  const body = { chat_id: chatId, text, parse_mode: "HTML" };
  const url = appUrl();
  if (withWebAppButton && /^https:\/\//i.test(url)) {
    body.reply_markup = {
      inline_keyboard: [
        [{ text: "🎬 LUA ANIME ni ochish", web_app: { url } }],
      ],
    };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch (err) {
    console.error("[LUA ANIME] Telegramga xabar yuborib bo'lmadi:", err?.message);
    return false;
  }
}

export async function POST(request) {
  const rl = checkRateLimit({ key: `webhook:${clientIp(request)}`, limit: 120, windowMs: 60000 });
  if (!rl.ok) {
    return Response.json(
      { ok: false, error: `Juda ko'p so'rov yuborildi. ${rl.retryAfterSec} soniyadan keyin qayta urining.` },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (secret) {
    const provided = request.headers.get("x-telegram-bot-api-secret-token");
    if (provided !== secret) {
      return jsonError("Ruxsat etilmagan webhook so'rovi.", 401);
    }
  } else if (process.env.NODE_ENV === "production") {
    // Fail-closed: production'da secret bo'lmasa hech qanday POST qabul qilinmaydi.
    // (Aks holda har kim botga soxta update yuborib, xabar jo'natishga majbur qilishi mumkin.)
    console.error("[LUA ANIME] Webhook: TELEGRAM_WEBHOOK_SECRET production'da belgilanmagan — so'rov rad etildi.");
    return jsonError("Server sozlanmagan: webhook secret'i kiritilmagan.", 503);
  }

  const update = await readJson(request);
  const message = update?.message;
  if (!message?.chat?.id) {
    // Callback / boshqa update turlari — e'tiborsiz qoldiramiz
    return jsonOk({ ok: true });
  }

  const text = String(message.text || "").trim();
  if (text.startsWith("/start")) {
    const name = message.from?.first_name ? `, ${message.from.first_name}` : "";
    await sendMessage(
      message.chat.id,
      `Assalomu alaykum${name}! 👋\n<b>LUA ANIME</b> ga xush kelibsiz — anime filmlar va seriallar mutlaqo bepul.\n\nKo'rishni boshlash uchun quyidagi tugmani bosing:`,
      true
    );
  } else if (text.startsWith("/help")) {
    await sendMessage(
      message.chat.id,
      "Yordam:\n🎬 <b>LUA ANIME</b> — menyu tugmasidan ilovani oching.\n🔎 Qidiruv — kerakli animeni toping.\n❤️ Sevimlilar — yoqqan animelarni saqlang.\n🕘 Tarix — tomosha davom etgan joydan davom eting."
    );
  }

  return jsonOk({ ok: true });
}

export async function GET() {
  return jsonOk({ ok: true, service: "LUA ANIME Telegram webhook" });
}
