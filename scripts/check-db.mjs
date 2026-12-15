#!/usr/bin/env node
/**
 * LUA ANIME — MongoDB ulanishini tekshirish (maxfiy qiymatlarni chiqarmaydi).
 *
 * Ishga tushirish:
 *   npm run db:check                                  (lokal .env.local bilan)
 *   NODE_ENV=production node scripts/check-db.mjs     (haqiqiy URI tekshiruvi;
 *                                                      bo'sh bo'lsa aniq xato beradi)
 *
 * URI to'ldirilgan bo'lsa faqat protokol/host/baza nomi ko'rsatiladi —
 * foydalanuvchi nomi va parol hech qachon chop etilmaydi.
 */
import mongoose from "mongoose";
import { loadEnvLocal } from "../src/lib/env.js";

loadEnvLocal();

function sanitize(text) {
  return String(text || "")
    .replace(/(mongodb(?:\+srv)?:\/\/)[^@\s/]+@[^/\s]+/g, "$1***@***")
    .replace(/_mongodb\._tcp\.[^\s]+/gi, "_mongodb._tcp.***")
    .replace(/[a-z0-9.-]+\.mongodb\.net/gi, "***.mongodb.net");
}

function reportEnv() {
  const uri = process.env.MONGODB_URI || "";
  console.log("NODE_ENV:", process.env.NODE_ENV || "(Belgilanmagan — dev deb hisoblanadi)");
  console.log("ADMIN_TELEGRAM_IDS:", process.env.ADMIN_TELEGRAM_IDS || "(bo'sh)");
  console.log("APP_URL:", process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "(bo'sh)");
  console.log("TELEGRAM_BOT_TOKEN:", process.env.TELEGRAM_BOT_TOKEN ? "****** (to'ldirilgan)" : "BO'SH");
  if (!uri) {
    console.log("MONGODB_URI: BO'SH");
    if (process.env.NODE_ENV === "production") {
      console.log("→ Production rejimda memory-fallback yo'q: URI majburiy.");
    } else {
      console.log("→ Dev rejim: vaqtincha xotiradagi MongoDB ishlatiladi (ma'lumot saqlanmaydi).");
    }
    return;
  }
  try {
    const u = new URL(uri);
    console.log(`MONGODB_URI: to'ldirilgan | protocol=${u.protocol} host=*** (yashirilgan) db=${u.pathname || "/"}`);
  } catch {
    console.log("MONGODB_URI: to'ldirilgan, lekin URL sifatida o'qib bo'lmadi — formatni tekshiring.");
  }
}

async function main() {
  reportEnv();
  if (process.argv.includes("--env-only")) process.exit(0);
  const { connectDB } = await import("../src/lib/db.js");
  const { User, Anime } = await import("../src/lib/models.js");

  try {
    await connectDB();
  } catch (err) {
    console.error("\n✘ Bazaga ulanib bo'lmadi:", sanitize(err?.message));
    process.exit(1);
  }

  const conn = mongoose.connection;
  console.log(`\n✔ Ulangan: db=${conn.name} holat=${conn.readyState} (1= tayyor)`);
  try {
    const collections = (await conn.db.listCollections().toArray()).map((c) => c.name);
    console.log("Kolleksiyalar:", collections.length ? collections.join(", ") : "(hali yo'q — birinchi yozuvdan keyin yaratiladi)");
    console.log(`users: ${await User.countDocuments()} ta | anime: ${await Anime.countDocuments()} ta`);
  } catch (err) {
    console.error("Kolleksiya tekshiruvi xatosi:", sanitize(err?.message));
  }
  await mongoose.disconnect().catch(() => {});
  // Memory-fallback rejimida mongod jarayoni event loopni ushlab qolishi mumkin — aniq yakunlaymiz
  process.exit(0);
}

main().catch(async (err) => {
  console.error("Tekshiruv xatosi:", sanitize(err?.message));
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
