#!/usr/bin/env node
/**
 * LUA ANIME — integratsiya (e2e) testi.
 *
 * Xotiradagi MongoDB'ni ko'taradi, Next serverni test muhit o'zgaruvchilari
 * bilan ishga tushiradi va quyidagilarni HTTP orqali tekshiradi:
 *   health, Telegram initData (HMAC) kirishi, foydalanuvchi yaratilishi,
 *   oddiy foydalanuvchi admin endpointiga kira olmasligi (401/403),
 *   admin anime/mavsum/epizod CRUD, URL validatsiyasi, slug to'qnashuvi,
 *   qidiruv/filtr, epizodda video havolasi faqat kirganda berilishi,
 *   sevimlilar, tomosha tarixi/progress, bloklangan foydalanuvchi (403),
 *   webhook secret tekshiruvi, cascade o'chirish.
 *
 * Ishga tushirish:
 *   npm run test:e2e          (dev server)
 *   npm run test:e2e:prod     (oldin `npm run build` qilingan bo'lsin)
 */
import crypto from "node:crypto";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const prod = process.argv.includes("--prod");
const PORT = 3210;
const BASE = `http://127.0.0.1:${PORT}`;

// Tasodifiy test tokeni (haqiqiy bot tokeni emas, faqat lokal test uchun)
const BOT_TOKEN = `123456789:${crypto.randomBytes(24).toString("hex")}`;
const WEBHOOK_SECRET = crypto.randomBytes(16).toString("hex");
const ADMIN_ID = 777001;
const USER_ID = 424242;

let failures = 0;
let checks = 0;
function check(name, condition, extra = "") {
  checks += 1;
  if (condition) {
    console.log(`  ✔ ${name}`);
  } else {
    failures += 1;
    console.log(`  ✘ ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

/** Telegram initData'ni rasman algoritm bo'yicha imzolaymiz (test uchun mustaqil amalga oshirish). */
function signInitData(user, { authAgeSeconds = 0, tamper = false } = {}) {
  const params = new URLSearchParams();
  params.set("auth_date", String(Math.floor(Date.now() / 1000) - authAgeSeconds));
  params.set("query_id", "AAEtest-" + crypto.randomBytes(4).toString("hex"));
  params.set("user", JSON.stringify(user));
  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  let hash = crypto.createHmac("sha256", secret).update(checkString).digest("hex");
  if (tamper) hash = "0".repeat(64);
  params.set("hash", hash);
  return params.toString();
}

const adminInit = () =>
  signInitData({ id: ADMIN_ID, first_name: "Admin", username: "lua_admin", photo_url: "" });
const userInit = () =>
  signInitData({ id: USER_ID, first_name: "Test", username: "tester", photo_url: "" });

async function req(pathname, { method = "GET", initData, body, headers = {} } = {}) {
  const h = { "content-type": "application/json", ...headers };
  if (initData) h["x-telegram-init-data"] = initData;
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: h,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}

async function waitForHealth(childLogs, timeoutMs = 90000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return true;
    } catch {}
    if (childLogs.exited) return false;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function main() {
  console.log(`\n=== LUA ANIME e2e (${prod ? "production" : "development"}) ===\n`);
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri("lua-anime-e2e");
  console.log("Xotiradagi MongoDB tayyor.");

  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const childLogs = { buf: "", exited: false };
  const args = prod
    ? [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"]
    : [nextBin, "dev", "-p", String(PORT), "-H", "127.0.0.1"];
  const child = spawn(process.execPath, args, {
    cwd: root,
    env: {
      ...process.env,
      MONGODB_URI: uri,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: String(ADMIN_ID),
      TELEGRAM_WEBHOOK_SECRET: WEBHOOK_SECRET,
      ENABLE_DEV_AUTH: "false",
      NEXT_PUBLIC_ENABLE_DEV_AUTH: "false",
      APP_URL: BASE,
      NEXT_PUBLIC_APP_URL: BASE,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (d) => { childLogs.buf = (childLogs.buf + d).slice(-4000); });
  child.stderr.on("data", (d) => { childLogs.buf = (childLogs.buf + d).slice(-4000); });
  child.on("exit", () => { childLogs.exited = true; });

  try {
    const healthy = await waitForHealth(childLogs);
    if (!healthy) {
      console.error("Server ishga tushmadi. Log:\n", childLogs.buf);
      throw new Error("Server start bo'lmadi");
    }
    console.log("Server tayyor.\n");

    // ------------------------------------------------------------ Health
    console.log("— Health —");
    let r = await req("/api/health");
    check("GET /api/health 200", r.status === 200 && r.json?.ok === true);

    // ------------------------------------------------------------ Auth
    console.log("\n— Telegram autentifikatsiya —");
    r = await req("/api/auth/telegram", { method: "POST", body: { initData: "user={}&hash=abc" } });
    check("noto'g'ri initData rad etiladi (401)", r.status === 401);

    r = await req("/api/auth/telegram", {
      method: "POST",
      body: { initData: signInitData({ id: USER_ID, first_name: "X" }, { tamper: true }) },
    });
    check("soxta hash rad etiladi (401)", r.status === 401);

    r = await req("/api/auth/telegram", {
      method: "POST",
      body: { initData: signInitData({ id: USER_ID, first_name: "X" }, { authAgeSeconds: 8 * 24 * 3600 }) },
    });
    check("esKirgan initData rad etiladi (401)", r.status === 401);

    r = await req("/api/auth/telegram", { method: "POST", body: { initData: userInit() } });
    check("foydalanuvchi kirishi 200 + role=user", r.status === 200 && r.json?.user?.role === "user", JSON.stringify(r.json));
    check("foydalanuvchi bazada yaratildi (id bor)", Boolean(r.json?.user?.id));

    r = await req("/api/auth/telegram", { method: "POST", body: { initData: adminInit() } });
    check("admin kirishi 200 + role=admin", r.status === 200 && r.json?.user?.role === "admin");
    check("admin isAdmin=true", r.json?.user?.isAdmin === true);

    // Dev header production/dev-serverda ENABLE_DEV_AUTH=false bo'lsa rad etilishi kerak
    r = await req("/api/me", { headers: { "x-dev-telegram-id": "999001" } });
    check("dev-header bilan kirish rad etiladi (401)", r.status === 401);

    // ------------------------------------------------------------ Admin himoyasi
    console.log("\n— Admin himoyasi —");
    const validAnime = {
      title: "Temir Odamlar",
      description: "Qahramonlar haqida serial",
      genres: "Jang, Drama",
      releaseYear: 2024,
      rating: 8.7,
      status: "davom-etmoqda",
      featured: true,
      posterUrl: "",
      bannerUrl: "",
    };
    r = await req("/api/anime", { method: "POST", body: validAnime });
    check("authsiz anime yaratish rad etiladi (401)", r.status === 401);

    r = await req("/api/anime", { method: "POST", initData: userInit(), body: validAnime });
    check("oddiy foydalanuvchi anime yarata olmaydi (403)", r.status === 403);

    r = await req("/api/anime", {
      method: "POST", initData: adminInit(),
      body: { ...validAnime, posterUrl: "http://insecure.example.com/p.jpg" },
    });
    check("http poster havolasi rad etiladi (400, o'zbekcha xabar)", r.status === 400 && typeof r.json?.error === "string" && r.json.error.length > 0);

    // ------------------------------------------------------------ Anime CRUD
    console.log("\n— Anime CRUD —");
    r = await req("/api/anime", { method: "POST", initData: adminInit(), body: validAnime });
    check("admin anime yaratadi (201)", r.status === 201, JSON.stringify(r.json));
    const anime = r.json?.anime;
    check("slug avtomatik yasaldi (temir-odamlar)", anime?.slug === "temir-odamlar", anime?.slug);
    const animeId = anime?._id;

    r = await req("/api/anime", {
      method: "POST", initData: adminInit(),
      body: { ...validAnime, title: "Boshqa", slug: "temir-odamlar" },
    });
    check("takror slug 409 beradi", r.status === 409);

    r = await req("/api/anime", {
      method: "POST", initData: adminInit(),
      body: { title: "Demo Film", genres: ["Komediya"], releaseYear: 2023, status: "tugallangan", featured: false },
    });
    check("ikkinchi (film) anime yaratiladi", r.status === 201);
    const film = r.json?.anime;

    // ------------------------------------------------------------ Mavsum + Epizod
    console.log("\n— Mavsum va epizod —");
    r = await req("/api/seasons", { method: "POST", initData: adminInit(), body: { animeId, seasonNumber: 1, title: "1-mavsum" } });
    check("admin mavsum yaratadi (201)", r.status === 201);
    const season = r.json?.season;

    r = await req("/api/seasons", { method: "POST", initData: adminInit(), body: { animeId, seasonNumber: 1 } });
    check("takror mavsum raqami 409", r.status === 409);

    r = await req("/api/seasons", { method: "POST", initData: userInit(), body: { animeId, seasonNumber: 2 } });
    check("foydalanuvchi mavsum yarata olmaydi (403)", r.status === 403);

    const ep1Body = {
      animeId, seasonId: season._id, episodeNumber: 1, title: "Boshlanish",
      videoUrl: "https://example.com/videos/ep1.mp4", subtitleUrl: "https://example.com/uz/ep1.vtt", duration: 1440,
    };
    r = await req("/api/episodes", { method: "POST", initData: adminInit(), body: ep1Body });
    check("admin MP4 epizod yaratadi (201)", r.status === 201, JSON.stringify(r.json));
    const ep1 = r.json?.episode;

    r = await req("/api/episodes", { method: "POST", initData: adminInit(), body: ep1Body });
    check("takror epizod raqami 409", r.status === 409);

    r = await req("/api/episodes", {
      method: "POST", initData: adminInit(),
      body: { ...ep1Body, episodeNumber: 2, videoUrl: "https://example.com/video.avi" },
    });
    check("qo'llab-quvvatlanmaydigan video formati rad etiladi (400)", r.status === 400);

    r = await req("/api/episodes", {
      method: "POST", initData: adminInit(),
      body: { ...ep1Body, episodeNumber: 2, subtitleUrl: "https://example.com/uz.srt" },
    });
    check("subtitr .vtt bo'lmasa rad etiladi (400)", r.status === 400);

    r = await req("/api/episodes", {
      method: "POST", initData: adminInit(),
      body: { ...ep1Body, episodeNumber: 2, title: "Davomi", videoUrl: "https://example.com/hls/ep2.m3u8", subtitleUrl: "" },
    });
    check("admin HLS epizod yaratadi (201)", r.status === 201);
    const ep2 = r.json?.episode;

    r = await req("/api/episodes", {
      method: "POST", initData: adminInit(),
      body: { animeId: film._id, episodeNumber: 1, title: "To'liq film", videoUrl: "https://example.com/movie.mp4", duration: 3600 },
    });
    check("mavsumsiZ film epizodi yaratiladi (201)", r.status === 201);

    // ------------------------------------------------------------ Katalog: qidiruv / filtr
    console.log("\n— Katalog —");
    r = await req("/api/anime?q=temir");
    check("qidiruv 'temir' topadi", r.status === 200 && r.json.items.some((a) => a.slug === "temir-odamlar"));
    r = await req("/api/anime?q=RAMZLEHACKMER");
    check("qidiruv bo'sh natija beradi", r.status === 200 && r.json.items.length === 0);
    r = await req("/api/anime?genre=Komediya");
    check("janr filtri ishlaydi", r.status === 200 && r.json.items.every((a) => (a.genres || []).includes("Komediya")) && r.json.items.length >= 1);
    r = await req("/api/anime?status=tugallangan");
    check("holat filtri ishlaydi", r.status === 200 && r.json.items.length === 1);
    r = await req("/api/anime?featured=true");
    check("featured filtri ishlaydi", r.status === 200 && r.json.items.every((a) => a.featured));

    // ------------------------------------------------------------ Detail: videoUrl yashirilgan
    console.log("\n— Anime tafsiloti —");
    r = await req("/api/anime/temir-odamlar", { initData: userInit() });
    check("tafsilot 200 + mavsumlar/epizodlar bor", r.status === 200 && r.json.seasons.length === 1 && r.json.seasons[0].episodes.length === 2);
    check("ro'yxatda videoUrl oshkor qilinmaydi", !r.text.includes("videos/ep1.mp4") && !r.text.includes(".m3u8"));
    check("tafsilotda isFavorite=false (hali qo'shmadik)", r.json.isFavorite === false);

    r = await req("/api/anime/mavjud-emas");
    check("mavjud bo'lmagan anime 404", r.status === 404);

    // ------------------------------------------------------------ Tomosha: video faqat kirganda
    console.log("\n— Video berilishi —");
    r = await req(`/api/episodes/${ep1._id}`);
    check("authsiz epizod videosi berilmaydi (401)", r.status === 401 && !r.text.includes("ep1.mp4"));

    r = await req(`/api/episodes/${ep1._id}`, { initData: userInit() });
    check("kirgan foydalanuvchi MP4 havolasini oladi", r.status === 200 && r.json.episode.videoUrl.endsWith("ep1.mp4") && r.json.episode.videoType === "mp4");
    check("o'zbekcha subtitr havolasi keladi", Boolean(r.json.episode.subtitleUrl));

    r = await req(`/api/episodes/${ep2._id}`, { initData: userInit() });
    check("HLS epizod videoType=hls", r.status === 200 && r.json.episode.videoType === "hls");

    // ------------------------------------------------------------ Sevimlilar
    console.log("\n— Sevimlilar —");
    r = await req("/api/favorites", { method: "POST", initData: userInit(), body: { animeId } });
    check("sevimliga qo'shiladi (201)", r.status === 201);
    r = await req("/api/favorites", { method: "POST", initData: userInit(), body: { animeId } });
    check("takror qo'shish idempotent (200)", r.status === 200);
    r = await req("/api/favorites", { initData: userInit() });
    check("sevimlilar ro'yxatida anime bor", r.status === 200 && r.json.items.length === 1);
    r = await req("/api/anime/temir-odamlar", { initData: userInit() });
    check("tafsilotda isFavorite=true", r.json.isFavorite === true);

    // ------------------------------------------------------------ Tarix / progress
    console.log("\n— Tomosha tarixi —");
    r = await req("/api/history", {
      method: "PUT", initData: userInit(),
      body: { episodeId: ep1._id, progressSeconds: 300, durationSeconds: 1440 },
    });
    check("progress saqlanadi", r.status === 200 && r.json.history.progressSeconds === 300 && r.json.history.completed === false);

    r = await req(`/api/episodes/${ep1._id}`, { initData: userInit() });
    check("resumeSeconds=300 qaytadi", r.json.episode.resumeSeconds === 300);

    r = await req("/api/history", {
      method: "PUT", initData: userInit(),
      body: { episodeId: ep1._id, progressSeconds: -5 },
    });
    check("manfiy progress rad etiladi (400)", r.status === 400);

    r = await req("/api/history", {
      method: "PUT", initData: userInit(),
      body: { episodeId: ep1._id, progressSeconds: 1420, durationSeconds: 1440 },
    });
    check("95% dan keyin completed=true", r.json.history.completed === true);

    r = await req("/api/history", { initData: userInit() });
    check("tarix ro'yxati keladi", r.status === 200 && r.json.items.length === 1 && r.json.items[0].anime.slug === "temir-odamlar");

    // ------------------------------------------------------------ Bloklangan foydalanuvchi
    console.log("\n— Bloklangan foydalanuvchi —");
    {
      const mongoose = (await import("mongoose")).default;
      const conn = await mongoose.createConnection(uri).asPromise();
      await conn.collection("users").updateOne({ telegramId: USER_ID }, { $set: { blocked: true } });
      const blocked = await req("/api/auth/telegram", { method: "POST", body: { initData: userInit() } });
      check("bloklangan foydalanuvchi kirishi 403", blocked.status === 403);
      await conn.collection("users").updateOne({ telegramId: USER_ID }, { $set: { blocked: false } });
      const unblocked = await req("/api/auth/telegram", { method: "POST", body: { initData: userInit() } });
      check("blokdan chiqarilgach kirish tiklanadi", unblocked.status === 200);
      await conn.close();
    }

    // ------------------------------------------------------------ Webhook
    console.log("\n— Telegram webhook —");
    r = await req("/api/telegram/webhook", { method: "POST", body: { message: { chat: { id: 1 }, text: "/start" } } });
    check("secret'siz webhook rad etiladi (401)", r.status === 401);
    r = await req("/api/telegram/webhook", {
      method: "POST",
      headers: { "x-telegram-bot-api-secret-token": WEBHOOK_SECRET },
      body: { message: { chat: { id: 1 }, from: { first_name: "Test" }, text: "/start" } },
    });
    check("to'g'ri secret bilan webhook 200", r.status === 200);

    // ------------------------------------------------------------ Mavsum/Epizod PUT/DELETE + ko'chirish
    console.log("\n— Mavsum/epizod yangilash, ko'chirish, o'chirish —");
    r = await req("/api/seasons", { method: "POST", initData: adminInit(), body: { animeId, seasonNumber: 2, title: "2-mavsum" } });
    check("2-mavsum yaratiladi (201)", r.status === 201);
    const season2 = r.json?.season;
    r = await req("/api/seasons", { method: "POST", initData: adminInit(), body: { animeId: film._id, seasonNumber: 1, title: "Film mavsumi" } });
    check("boshqa animega mavsum yaratiladi (201)", r.status === 201);
    const filmSeason = r.json?.season;

    r = await req(`/api/seasons/${season2._id}`, { method: "PUT", initData: adminInit(), body: { title: "Ikkinchi mavsum" } });
    check("admin mavsumni yangilaydi (200)", r.status === 200 && r.json.season.title === "Ikkinchi mavsum");
    r = await req(`/api/seasons/${season._id}`, { method: "PUT", initData: adminInit(), body: { seasonNumber: 2 } });
    check("mavsum raqami dublikatida 409", r.status === 409);

    r = await req(`/api/episodes/${ep2._id}`, { method: "PUT", initData: adminInit(), body: { seasonId: season2._id } });
    check("epizod 2-mavsumga ko'chiriladi (200)", r.status === 200 && String(r.json.episode.seasonId) === String(season2._id));
    r = await req(`/api/episodes/${ep1._id}`, { method: "PUT", initData: adminInit(), body: { seasonId: season2._id, episodeNumber: 2 } });
    check("ko'chirishda dublikat raqam 409", r.status === 409);
    r = await req(`/api/episodes/${ep1._id}`, { method: "PUT", initData: adminInit(), body: { seasonId: season2._id } });
    check("ep1 ham 2-mavsumga o'tadi (200)", r.status === 200);
    r = await req(`/api/episodes/${ep2._id}`, { method: "PUT", initData: adminInit(), body: { seasonId: filmSeason._id } });
    check("boshqa animening mavsumiga ko'chirish 400", r.status === 400);
    r = await req(`/api/episodes/${ep2._id}`, { method: "PUT", initData: adminInit(), body: { seasonId: null } });
    check("epizod film (mavsumssiz) qilinadi (200)", r.status === 200 && !r.json.episode.seasonId);
    r = await req(`/api/episodes/${ep2._id}`, { method: "PUT", initData: adminInit(), body: { title: "Davomi (yangilandi)" } });
    check("admin epizod sarlavhasini yangilaydi (200)", r.status === 200 && String(r.json.episode.title).includes("yangilandi"));

    r = await req("/api/episodes", { method: "POST", initData: adminInit(), body: { animeId, seasonId: season2._id, episodeNumber: 99, title: "O'chiriladigan", videoUrl: "https://example.com/temp.mp4" } });
    check("vaqtinchalik epizod yaratiladi (201)", r.status === 201);
    const epTemp = r.json?.episode;
    r = await req(`/api/episodes/${epTemp._id}`, { method: "DELETE", initData: adminInit() });
    check("admin epizodni o'chiradi (200)", r.status === 200);
    r = await req(`/api/episodes/${epTemp._id}`, { initData: userInit() });
    check("o'chirilgan epizod 404", r.status === 404);

    r = await req("/api/seasons", { method: "POST", initData: adminInit(), body: { animeId, seasonNumber: 3, title: "O'chiriladigan mavsum" } });
    const season3 = r.json?.season;
    r = await req("/api/episodes", { method: "POST", initData: adminInit(), body: { animeId, seasonId: season3._id, episodeNumber: 1, title: "Mavsum epizodi", videoUrl: "https://example.com/s3e1.mp4" } });
    check("3-mavsum epizodi yaratiladi (201)", r.status === 201);
    const epSeason3 = r.json?.episode;
    r = await req(`/api/seasons/${season3._id}`, { method: "DELETE", initData: adminInit() });
    check("admin mavsumni o'chiradi (200)", r.status === 200);
    r = await req(`/api/episodes/${epSeason3._id}`, { initData: userInit() });
    check("cascade: mavsum epizodi ham o'chdi (404)", r.status === 404);
    r = await req(`/api/seasons?animeId=${animeId}`, { initData: adminInit() });
    check("cascade: mavsum ro'yxatda yo'q", r.status === 200 && !r.json.items.some((s) => String(s._id) === String(season3._id)));

    // ------------------------------------------------------------ Yangilash va o'chirish (cascade)
    console.log("\n— Yangilash / cascade o'chirish —");
    r = await req("/api/anime/temir-odamlar", {
      method: "PUT", initData: adminInit(), body: { rating: 9.1 },
    });
    check("admin anime reytingini yangilaydi", r.status === 200 && r.json.anime.rating === 9.1);

    r = await req(`/api/episodes/${ep2._id}`, { method: "DELETE", initData: userInit() });
    check("foydalanuvchi epizod o'chira olmaydi (403)", r.status === 403);

    r = await req(`/api/anime/${animeId}`, { method: "DELETE", initData: adminInit() });
    check("admin anime o'chiradi (200)", r.status === 200);

    r = await req("/api/anime/temir-odamlar");
    check("o'chirilgan anime 404", r.status === 404);
    r = await req("/api/favorites", { initData: userInit() });
    check("cascade: sevimlilar tozalandi", r.json.items.length === 0);
    r = await req("/api/history", { initData: userInit() });
    check("cascade: tarix tozalandi", r.json.items.length === 0);
    r = await req(`/api/episodes/${ep1._id}`, { initData: userInit() });
    check("cascade: epizod topilmaydi (404)", r.status === 404);

    r = await req("/api/history", { method: "DELETE", initData: userInit() });
    check("tarixni tozalash 200", r.status === 200);

    console.log(`\nNatija: ${checks - failures}/${checks} tekshiruv o'tdi.`);
    if (failures > 0) {
      console.log("Server logining oxiri:\n", childLogs.buf.slice(-2000));
    }
  } finally {
    try { child.kill("SIGTERM"); } catch {}
    await new Promise((r) => setTimeout(r, 800));
    try { child.kill("SIGKILL"); } catch {}
    await mongo.stop().catch(() => {});
  }

  process.exit(failures > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("E2E xatosi:", err);
  process.exit(1);
});
