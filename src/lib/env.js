import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Oddiy .env loader (bot/seed kabi mustaqil Node skriptlari uchun).
 * Next.js .env.local ni o'zi yuklaydi, lekin `node bot/bot.js` yuklamaydi —
 * shuning uchun shu yordamchi .env.local / .env fayllarini o'qiydi.
 * Allaqachon o'rnatilgan process.env qiymatlari ustiga yozilmaydi.
 */
export function loadEnvLocal() {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  for (const name of [".env.local", ".env"]) {
    const file = path.join(root, name);
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    for (const rawLine of text.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  }
}
