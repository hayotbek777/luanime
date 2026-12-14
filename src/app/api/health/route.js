import { connectDB } from "@/lib/db";
import { jsonOk, jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await connectDB();
    return jsonOk({
      ok: true,
      service: "LUA ANIME",
      status: "Ishlayapti",
      time: new Date().toISOString(),
    });
  } catch (err) {
    console.error("[LUA ANIME] health tekshiruvi:", err?.message);
    return jsonError("Bazaga ulanib bo'lmadi. MONGODB_URI sozlamasini tekshiring.", 503);
  }
}
