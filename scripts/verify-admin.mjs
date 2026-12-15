#!/usr/bin/env node
/**
 * LUA ANIME — birinchi kirish admin tekshiruvi (lokal, memory MongoDB).
 *
 * NODE_ENV=production serverni vaqtincha ko'taradi va tekshiradi:
 * - ADMIN_TELEGRAM_IDS dagi ID birinchi marta kirganda role=admin bilan bazaga saqlanadi
 * - ikkinchi kirishda dublikat yaratilmaydi
 * - oddiy foydalanuvchi admin endpointlariga kira olmaydi (403), mehmon — 401
 * - /admin sahifasi yuklanadi (haqiqiy himoya API tomonda)
 *
 * Ishga tushirish: avval `npm run build`, keyin `npm run verify:admin`
 * Deploy qilmaydi, .env fayllarini o'zgartirmaydi (test env faqat child jarayonga).
 */
import crypto from "node:crypto";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { MongoMemoryServer } from "mongodb-memory-server";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3212;
const BASE = `http://127.0.0.1:${PORT}`;
const ADMIN_ID = Number(process.env.VERIFY_ADMIN_ID || 8549154448);
const NORMAL_ID = 111222333;
const BOT_TOKEN = `123456789:${crypto.randomBytes(24).toString("hex")}`;

let failures = 0;
let checks = 0;
function check(name, cond, extra = "") {
  checks += 1;
  if (cond) console.log(`  ✔ ${name}`);
  else { failures += 1; console.log(`  ✘ ${name}${extra ? ` — ${extra}` : ""}`); }
}

function sign(user) {
  const params = new URLSearchParams();
  params.set("auth_date", String(Math.floor(Date.now() / 1000)));
  params.set("query_id", "AAEverify-" + crypto.randomBytes(4).toString("hex"));
  params.set("user", JSON.stringify(user));
  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(BOT_TOKEN).digest();
  params.set("hash", crypto.createHmac("sha256", secret).update(checkString).digest("hex"));
  return params.toString();
}

const adminInit = () => sign({ id: ADMIN_ID, first_name: "Xayotbek", username: "hayotbek12", photo_url: "" });
const normalInit = () => sign({ id: NORMAL_ID, first_name: "Oddiy", username: "oddiy_test", photo_url: "" });

async function req(pathname, { method = "GET", initData, body } = {}) {
  const headers = { "content-type": "application/json" };
  if (initData) headers["x-telegram-init-data"] = initData;
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text };
}

async function main() {
  console.log(`\n=== Admin birinchi kirish tekshiruvi (ADMIN_ID=${ADMIN_ID}) ===\n`);
  const mongo = await MongoMemoryServer.create();
  const uri = mongo.getUri("lua-anime-verify-admin");

  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const logs = { buf: "", exited: false };
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: "production",
      MONGODB_URI: uri,
      TELEGRAM_BOT_TOKEN: BOT_TOKEN,
      ADMIN_TELEGRAM_IDS: String(ADMIN_ID),
      ENABLE_DEV_AUTH: "false",
      NEXT_PUBLIC_ENABLE_DEV_AUTH: "false",
      APP_URL: BASE,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (d) => { logs.buf = (logs.buf + d).slice(-4000); });
  child.stderr.on("data", (d) => { logs.buf = (logs.buf + d).slice(-4000); });
  child.on("exit", () => { logs.exited = true; });

  try {
    let healthy = false;
    const start = Date.now();
    while (Date.now() - start < 90000) {
      try {
        const r = await fetch(`${BASE}/api/health`);
        if (r.ok) { healthy = true; break; }
      } catch {}
      if (logs.exited) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!healthy) throw new Error("Server ishga tushmadi. Avval `npm run build` qiling. Log: " + logs.buf.slice(-1500));
    console.log("Lokal production server tayyor (memory Mongo).\n");

    console.log("— Birinchi kirish (admin) —");
    let r = await req("/api/auth/telegram", { method: "POST", body: { initData: adminInit() } });
    check("birinchi kirish 200", r.status === 200, JSON.stringify(r.json));
    check("role = admin", r.json?.user?.role === "admin");
    check("isAdmin = true", r.json?.user?.isAdmin === true);
    check("telegramId to'g'ri saqlandi", r.json?.user?.telegramId === ADMIN_ID);
    const firstUserId = r.json?.user?.id;

    // Bazada haqiqatan saqlanganini to'g'ridan-to'g'ri tekshiramiz
    const mongoose = (await import("mongoose")).default;
    const conn = await mongoose.createConnection(uri).asPromise();
    const saved = await conn.collection("users").findOne({ telegramId: ADMIN_ID });
    check("bazada user yozuvi bor", Boolean(saved));
    check("bazada role=admin", saved?.role === "admin");

    r = await req("/api/auth/telegram", { method: "POST", body: { initData: adminInit() } });
    check("ikkinchi kirish ham admin", r.status === 200 && r.json?.user?.role === "admin");
    check("ikkinchi kirishda shu user (dublikat yo'q)", r.json?.user?.id === firstUserId);
    const count = await conn.collection("users").countDocuments({ telegramId: ADMIN_ID });
    check("bazada bitta yozuv", count === 1, `count=${count}`);

    // Parallel birinchi kirishlar — atomik upsert tekshiruvi
    const raceInit = sign({ id: 222333444, first_name: "Race", username: "race_test", photo_url: "" });
    const raceResults = await Promise.all(
      Array.from({ length: 5 }, () =>
        req("/api/auth/telegram", { method: "POST", body: { initData: raceInit } })
      )
    );
    check("parallel 5 kirish hammasi 200", raceResults.every((x) => x.status === 200), raceResults.map((x) => x.status).join(","));
    check("parallel kirishlar bitta user", new Set(raceResults.map((x) => x.json?.user?.id)).size === 1);
    const raceCount = await conn.collection("users").countDocuments({ telegramId: 222333444 });
    check("parallel kirishda bazada bitta yozuv", raceCount === 1, `count=${raceCount}`);
    await conn.close();

    console.log("\n— /admin himoyasi —");
    r = await req("/api/admin/me", { initData: adminInit() });
    check("admin /api/admin/me isAdmin=true", r.status === 200 && r.json?.isAdmin === true);

    r = await req("/api/auth/telegram", { method: "POST", body: { initData: normalInit() } });
    check("oddiy user role=user", r.json?.user?.role === "user");
    r = await req("/api/admin/me", { initData: normalInit() });
    check("oddiy user isAdmin=false", r.status === 200 && r.json?.isAdmin === false);

    const animeBody = { title: "Admin Test Anime", genres: "Drama", status: "tugallangan" };
    r = await req("/api/anime", { method: "POST", initData: normalInit(), body: animeBody });
    check("oddiy user anime yarata olmaydi (403)", r.status === 403);
    r = await req("/api/anime", { method: "POST", body: animeBody });
    check("mehmon anime yarata olmaydi (401)", r.status === 401);
    r = await req("/api/episodes", {
      method: "POST", initData: normalInit(),
      body: { animeId: "000000000000000000000001", episodeNumber: 1, videoUrl: "https://example.com/a.mp4" },
    });
    check("oddiy user epizod yarata olmaydi (403)", r.status === 403);

    r = await req("/api/anime", { method: "POST", initData: adminInit(), body: animeBody });
    check("admin anime yarata oladi (201)", r.status === 201);
    const animeId = r.json?.anime?._id;
    if (animeId) {
      r = await req(`/api/anime/${animeId}`, { method: "DELETE", initData: adminInit() });
      check("admin o'chira oladi (200)", r.status === 200);
    }

    r = await req("/admin");
    check("/admin sahifasi yuklanadi (himoya API + UI gate)", r.status === 200);

    console.log(`\nNatija: ${checks - failures}/${checks} tekshiruv o'tdi.`);
    if (failures) console.log("Log oxiri:\n" + logs.buf.slice(-1500));
  } finally {
    try { child.kill("SIGTERM"); } catch {}
    await new Promise((r) => setTimeout(r, 800));
    try { child.kill("SIGKILL"); } catch {}
    await mongo.stop().catch(() => {});
  }
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error("Tekshiruv xatosi:", err?.message || err);
  process.exit(1);
});
