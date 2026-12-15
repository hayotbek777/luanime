#!/usr/bin/env node
/**
 * LUA ANIME — sof-logika unit testlari (DB/server kerak emas):
 * - Telegram auth_date: majburiy + kelajak/eskirgan rad etiladi
 * - Rate limiter va clientIp
 * - Next xavfsizlik headerlari (Telegram mosligi: X-Frame/CSP ataylab yo'q)
 */
import crypto from "node:crypto";
import { validateInitData } from "../src/lib/telegram.js";
import { createRateLimiter, clientIp } from "../src/lib/rateLimit.js";
import nextConfig from "../next.config.mjs";

const TOKEN = "123456789:" + crypto.randomBytes(24).toString("hex");
let failures = 0;
let checks = 0;
function check(name, cond, extra = "") {
  checks += 1;
  if (cond) console.log(`  ✔ ${name}`);
  else { failures += 1; console.log(`  ✘ ${name}${extra ? ` — ${extra}` : ""}`); }
}

function sign(fields) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(fields)) params.set(k, v);
  const checkString = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");
  const secret = crypto.createHmac("sha256", "WebAppData").update(TOKEN).digest();
  params.set("hash", crypto.createHmac("sha256", secret).update(checkString).digest("hex"));
  return params.toString();
}
const userJson = JSON.stringify({ id: 8549154448, first_name: "T" });
const now = Math.floor(Date.now() / 1000);

console.log("\n— auth_date —");
try {
  const u = validateInitData(sign({ auth_date: String(now), user: userJson }), TOKEN);
  check("yangi auth_date o'tadi", u.id === 8549154448);
} catch (e) { check("yangi auth_date o'tadi", false, e.message); }

for (const [name, fields] of [
  ["auth_date yo'q bo'lsa rad etiladi", { user: userJson }],
  ["kelajakdagi auth_date rad etiladi", { auth_date: String(now + 7200), user: userJson }],
  ["esKirgan auth_date rad etiladi", { auth_date: String(now - 8 * 86400), user: userJson }],
]) {
  try {
    validateInitData(sign(fields), TOKEN);
    check(name, false, "xato tashlanmadi");
  } catch {
    check(name, true);
  }
}
try {
  validateInitData(sign({ auth_date: String(now), user: userJson }).replace(/hash=[0-9a-f]+/, "hash=" + "0".repeat(64)), TOKEN);
  check("soxta hash rad etiladi", false, "xato tashlanmadi");
} catch { check("soxta hash rad etiladi", true); }

console.log("\n— rate-limit —");
{
  const limit = createRateLimiter();
  const t = 100000;
  check("1-so'rov o'tadi", limit({ key: "a", limit: 2, windowMs: 1000, now: t }).ok);
  check("2-so'rov o'tadi", limit({ key: "a", limit: 2, windowMs: 1000, now: t + 10 }).ok);
  const blocked = limit({ key: "a", limit: 2, windowMs: 1000, now: t + 20 });
  check("3-so'rov bloklanadi (429 sababi)", blocked.ok === false && blocked.retryAfterSec >= 1);
  check("boshqa kalit bloklanmaydi", limit({ key: "b", limit: 2, windowMs: 1000, now: t + 20 }).ok);
  check("oyna tugagach yana o'tadi", limit({ key: "a", limit: 2, windowMs: 1000, now: t + 1100 }).ok);
  const ipReq = { headers: new Headers({ "x-forwarded-for": "1.2.3.4, 5.6.7.8" }) };
  check("clientIp XFF birinchi manzil", clientIp(ipReq) === "1.2.3.4");
  const cfReq = { headers: new Headers({ "cf-connecting-ip": "9.9.9.9", "x-forwarded-for": "1.2.3.4" }) };
  check("clientIp CF ustunligi", clientIp(cfReq) === "9.9.9.9");
}

console.log("\n— xavfsizlik headerlari —");
{
  const groups = await nextConfig.headers();
  const all = Object.fromEntries(groups.flatMap((g) => g.headers).map((h) => [h.key.toLowerCase(), h.value]));
  check("nosniff o'rnatilgan", all["x-content-type-options"] === "nosniff");
  check("referrer no-referrer", all["referrer-policy"] === "no-referrer");
  check("permissions-policy camera/mic/geo yopiq", (all["permissions-policy"] || "").includes("camera=()"));
  check("X-Frame-Options yo'q (Telegram Web mosligi)", !("x-frame-options" in all));
  check("CSP yo'q (video/Telegram mosligi uchun ataylab)", !("content-security-policy" in all));
}

console.log(`\nNatija: ${checks - failures}/${checks} tekshiruv o'tdi.`);
process.exit(failures ? 1 : 0);
