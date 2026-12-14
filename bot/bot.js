#!/usr/bin/env node
/**
 * LUA ANIME — Telegram bot (polling rejimi, lokal / VPS uchun).
 *
 * Ishga tushirish:  npm run bot
 * Kerakli muhit:    TELEGRAM_BOT_TOKEN, NEXT_PUBLIC_APP_URL (yoki APP_URL)
 *
 * Bot:
 * - /start buyrug'iga Mini App tugmasi bilan xush kelibsiz xabarini yuboradi
 * - Ishga tushganda menyu tugmasini (Menu Button) Web App sifatida o'rnatadi
 *
 * Vercel'da polling ishlamaydi — u yerda /api/telegram/webhook ishlatiladi.
 * Token faqat serverda saqlanadi, frontendga berilmaydi.
 */

import { loadEnvLocal } from "../src/lib/env.js";

loadEnvLocal();

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const APP_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");

if (!TOKEN) {
  console.error("XATO: TELEGRAM_BOT_TOKEN belgilanmagan. .env.local faylini to'ldiring.");
  process.exit(1);
}
if (!/^https:\/\//i.test(APP_URL)) {
  console.error(
    "XATO: APP_URL / NEXT_PUBLIC_APP_URL https manzil bo'lishi kerak (Telegram Web App shart). Hozirgi qiymat: " +
      (APP_URL || "(bo'sh)")
  );
  process.exit(1);
}

const API = `https://api.telegram.org/bot${TOKEN}`;

async function call(method, body) {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.ok) {
    throw new Error(`${method} xatosi: ${data.description || res.status}`);
  }
  return data.result;
}

async function setupMenuButton() {
  await call("setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "🎬 LUA ANIME",
      web_app: { url: APP_URL },
    },
  });
  console.log("✓ Menyu tugmasi o'rnatildi:", APP_URL);
}

function webAppKeyboard() {
  return {
    inline_keyboard: [
      [{ text: "🎬 LUA ANIME ni ochish", web_app: { url: APP_URL } }],
    ],
  };
}

async function handleMessage(message) {
  const chatId = message.chat?.id;
  if (!chatId) return;
  const text = String(message.text || "").trim();
  const name = message.from?.first_name ? `, ${message.from.first_name}` : "";

  if (text.startsWith("/start")) {
    await call("sendMessage", {
      chat_id: chatId,
      text: `Assalomu alaykum${name}! 👋\n<b>LUA ANIME</b> ga xush kelibsiz — anime filmlar va seriallar mutlaqo bepul.\n\nKo'rishni boshlash uchun quyidagi tugmani bosing:`,
      parse_mode: "HTML",
      reply_markup: webAppKeyboard(),
    });
  } else if (text.startsWith("/help")) {
    await call("sendMessage", {
      chat_id: chatId,
      text: "Yordam:\n🎬 <b>LUA ANIME</b> — menyu tugmasidan ilovani oching.\n🔎 Qidiruv — kerakli animeni toping.\n❤️ Sevimlilar — yoqqan animelarni saqlang.\n🕘 Tarix — tomosha davom etgan joydan davom eting.",
      parse_mode: "HTML",
    });
  } else {
    await call("sendMessage", {
      chat_id: chatId,
      text: "Buyruq tushunilmadi. Ilovani ochish uchun pastdagi menyu tugmasini bosing yoki /start yozing.",
      reply_markup: webAppKeyboard(),
    });
  }
}

async function main() {
  await setupMenuButton();
  console.log("🤖 LUA ANIME bot ishga tushdi (polling). To'xtatish: Ctrl+C");

  let offset = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      const updates = await call("getUpdates", {
        offset,
        timeout: 30,
        allowed_updates: ["message"],
      });
      for (const update of updates) {
        offset = update.update_id + 1;
        if (update.message) {
          await handleMessage(update.message).catch((e) =>
            console.error("Xabar ishlov xatosi:", e.message)
          );
        }
      }
    } catch (err) {
      console.error("Polling xatosi (10 soniyadan keyin davom etiladi):", err.message);
      await new Promise((r) => setTimeout(r, 10000));
    }
  }
}

main().catch((err) => {
  console.error("Bot ishga tushmadi:", err.message);
  process.exit(1);
});
