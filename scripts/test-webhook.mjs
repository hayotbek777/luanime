#!/usr/bin/env node
/**
 * LUA ANIME — Webhook fail-closed testi (lokal production server).
 * TELEGRAM_WEBHOOK_SECRET bo'sh + NODE_ENV=production bo'lganda
 * barcha POST lar 503 bilan rad etilishini tekshiradi.
 *
 * Ishga tushirish: avval `npm run build`, keyin `npm run test:webhook`
 */
import crypto from "node:crypto";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = 3213;
const BASE = `http://127.0.0.1:${PORT}`;

let failures = 0;
let checks = 0;
function check(name, cond, extra = "") {
  checks += 1;
  if (cond) console.log(`  ✔ ${name}`);
  else { failures += 1; console.log(`  ✘ ${name}${extra ? ` — ${extra}` : ""}`); }
}

async function main() {
  console.log("\n=== Webhook fail-closed (production, secret yo'q) ===\n");
  const nextBin = path.join(root, "node_modules", "next", "dist", "bin", "next");
  const logs = { buf: "", exited: false };
  const child = spawn(process.execPath, [nextBin, "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: root,
    env: {
      ...process.env,
      NODE_ENV: "production",
      TELEGRAM_BOT_TOKEN: `123456789:${crypto.randomBytes(24).toString("hex")}`,
      TELEGRAM_WEBHOOK_SECRET: "",
      APP_URL: BASE,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (d) => { logs.buf = (logs.buf + d).slice(-3000); });
  child.stderr.on("data", (d) => { logs.buf = (logs.buf + d).slice(-3000); });
  child.on("exit", () => { logs.exited = true; });

  try {
    let ready = false;
    const start = Date.now();
    while (Date.now() - start < 60000) {
      try {
        const r = await fetch(`${BASE}/api/telegram/webhook`);
        if (r.ok) { ready = true; break; }
      } catch {}
      if (logs.exited) break;
      await new Promise((r) => setTimeout(r, 1000));
    }
    if (!ready) throw new Error("Server ishga tushmadi (build qilinganmi?): " + logs.buf.slice(-1200));
    console.log("Server tayyor (secret ataylab bo'sh).\n");

    const post = async (body, headers = {}) => {
      const res = await fetch(`${BASE}/api/telegram/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify(body),
      });
      return res.status;
    };

    check("bo'sh update ham 503 (fail-closed)", (await post({})) === 503);
    check("secret sarlavhali so'rov ham 503", (await post({}, { "x-telegram-bot-api-secret-token": "whatever" })) === 503);
    check("/start update ham 503 (Telegramga xabar ketmaydi)", (await post({ message: { chat: { id: 1 }, text: "/start" } })) === 503);
    check("GET webhook 200 (health uchun ochiq)", (await (await fetch(`${BASE}/api/telegram/webhook`)).status) === 200);

    console.log(`\nNatija: ${checks - failures}/${checks} tekshiruv o'tdi.`);
  } finally {
    try { child.kill("SIGTERM"); } catch {}
    await new Promise((r) => setTimeout(r, 800));
    try { child.kill("SIGKILL"); } catch {}
  }
  process.exit(failures ? 1 : 0);
}

main().catch((err) => {
  console.error("Test xatosi:", err?.message || err);
  process.exit(1);
});
