#!/usr/bin/env node
/**
 * LUA ANIME — Telegram bot ulanishini tekshirish (tokenni bosib chiqarmaydi).
 *
 * Ishga tushirish:  npm run bot:check
 * .env.local dagi TELEGRAM_BOT_TOKEN bilan getMe / getWebhookInfo /
 * getChatMenuButton chaqiradi. Kutilayotgan (pending) xabarlar bo'lsa,
 * ularning yuboruvchilarini ko'rsatadi (offset tasdiqlanmaydi — xabarlar qoladi).
 */
import { loadEnvLocal } from "../src/lib/env.js";

loadEnvLocal();

const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const APP_URL = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").replace(/\/+$/, "");

if (!TOKEN) {
  console.error("XATO: TELEGRAM_BOT_TOKEN belgilanmagan (.env.local ga yozing).");
  process.exit(1);
}

const API = `https://api.telegram.org/bot${TOKEN}`;

async function call(method, body) {
  const res = await fetch(`${API}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  return { http: res.status, ok: Boolean(data.ok), result: data.result, description: data.description };
}

async function main() {
  console.log("APP_URL:", APP_URL || "(bo'sh)", /^https:\/\//i.test(APP_URL) ? "✓ https" : "⚠ https emas — menyu tugmasi uchun https domen kerak");
  console.log("ADMIN_TELEGRAM_IDS:", process.env.ADMIN_TELEGRAM_IDS || "(bo'sh — admin hali belgilanmagan)");

  const me = await call("getMe");
  if (!me.ok) {
    console.error(`✘ getMe xatosi (${me.http}): ${me.description || "noma'lum"}`);
    console.error("Token noto'g'ri bo'lishi mumkin. BotFather'da /revoke qilib yangisini oling.");
    process.exit(1);
  }
  console.log(`\n✓ Bot ulandi: @${me.result.username} — "${me.result.first_name}" (id: ${me.result.id})`);
  console.log(`  can_join_groups: ${me.result.can_join_groups}, can_read_all_group_messages: ${me.result.can_read_all_group_messages}`);

  const menu = await call("getChatMenuButton");
  console.log("\nJoriy menyu tugmasi:", menu.ok ? JSON.stringify(menu.result) : `xato: ${menu.description}`);

  const hook = await call("getWebhookInfo");
  if (hook.ok) {
    console.log(
      hook.result.url
        ? `\n⚠ Webhook o'rnatilgan: ${hook.result.url} (polling ishlaydi — webhook bo'lsa getUpdates 409 beradi)`
        : "\n✓ Webhook o'rnatilmagan (polling rejimi ishlashi mumkin)"
    );
  } else {
    console.log("\ngetWebhookInfo xatosi:", hook.description);
  }

  const updates = await call("getUpdates", { timeout: 0, limit: 10, allowed_updates: ["message"] });
  if (updates.ok) {
    const msgs = updates.result || [];
    console.log(`\nKutilayotgan xabarlar: ${msgs.length} ta`);
    const seen = new Map();
    for (const u of msgs) {
      const from = u.message?.from;
      if (from) seen.set(from.id, from);
    }
    for (const [id, from] of seen) {
      console.log(`  - Telegram ID ${id} (${from.first_name || ""}${from.username ? " @" + from.username : ""})`);
    }
    if (msgs.length) {
      console.log("Maslahat: yuqoridagi ID o'zingiz bo'lsa, ADMIN_TELEGRAM_IDS ga shu ID ni yozing.");
    }
  } else {
    console.log("\ngetUpdates:", updates.description || "xato", "(webhook faol bo'lsa shu kutilgan holat)");
  }
}

main().catch((err) => {
  console.error("Tekshiruv xatosi:", err.message);
  process.exit(1);
});
