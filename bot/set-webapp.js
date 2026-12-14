#!/usr/bin/env node
/**
 * LUA ANIME — menyu tugmasi va (ixtiyoriy) webhook'ni bir martalik o'rnatish.
 *
 * Ishga tushirish:
 *   npm run bot:set-menu
 *   npm run bot:set-menu -- --webhook
 *
 * --webhook: APP_URL asosida https://DOMEN/api/telegram/webhook manziliga
 * webhook o'rnatadi. TELEGRAM_WEBHOOK_SECRET bo'lsa u ham yuboriladi.
 * Eslatma: webhook o'rnatilgan bo'lsa polling (npm run bot) ishlamaydi —
 * faqat bittasini tanlang: Vercel uchun webhook, lokal uchun polling.
 */

import { loadEnvLocal } from "../src/lib/env.js";

loadEnvLocal();

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const APP_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");
const withWebhook = process.argv.includes("--webhook");

if (!TOKEN) {
  console.error("XATO: TELEGRAM_BOT_TOKEN belgilanmagan.");
  process.exit(1);
}
if (!/^https:\/\//i.test(APP_URL)) {
  console.error("XATO: APP_URL https manzil bo'lishi kerak. Hozirgi qiymat:", APP_URL || "(bo'sh)");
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
    throw new Error(`${method}: ${data.description || res.status}`);
  }
  return data.result;
}

async function main() {
  await call("setChatMenuButton", {
    menu_button: {
      type: "web_app",
      text: "🎬 LUA ANIME",
      web_app: { url: APP_URL },
    },
  });
  console.log("✓ Menyu tugmasi o'rnatildi:", APP_URL);

  if (withWebhook) {
    const webhookUrl = `${APP_URL}/api/telegram/webhook`;
    const body = { url: webhookUrl, allowed_updates: ["message"] };
    if (process.env.TELEGRAM_WEBHOOK_SECRET) {
      body.secret_token = process.env.TELEGRAM_WEBHOOK_SECRET;
    }
    await call("setWebhook", body);
    console.log("✓ Webhook o'rnatildi:", webhookUrl);
  }

  const info = await call("getMe", {});
  console.log(`✓ Bot: @${info.username} (${info.first_name})`);
  console.log("Tayyor! Telegramda botni ochib /start yozib tekshiring.");
}

main().catch((err) => {
  console.error("XATO:", err.message);
  process.exit(1);
});
