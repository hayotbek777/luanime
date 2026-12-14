import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Anime, Season } from "@/lib/models";
import { requireAdmin } from "@/lib/auth";
import { validateSeasonBody } from "@/lib/validate";
import { jsonOk, jsonError, readJson, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /api/seasons?animeId=... — mavsumlar ro'yxati. */
export async function GET(request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const animeId = searchParams.get("animeId");
    const filter = {};
    if (animeId) {
      if (!mongoose.isValidObjectId(animeId)) {
        return jsonError("Anime identifikatori noto'g'ri.", 400);
      }
      filter.animeId = animeId;
    }
    const seasons = await Season.find(filter).sort({ seasonNumber: 1 }).lean();
    return jsonOk({ ok: true, items: seasons });
  } catch (err) {
    return handleError(err, "Mavsumlar ro'yxati");
  }
}

/** POST /api/seasons — faqat administrator. */
export async function POST(request) {
  try {
    await requireAdmin(request);
    await connectDB();
    const body = await readJson(request);
    if (!body) return jsonError("Yuborilgan ma'lumotlar noto'g'ri.", 400);

    if (!mongoose.isValidObjectId(body.animeId || "")) {
      return jsonError("Anime tanlanmagan yoki identifikator noto'g'ri.", 400);
    }
    const anime = await Anime.findById(body.animeId);
    if (!anime) return jsonError("Anime topilmadi.", 404);

    const v = validateSeasonBody(body);
    if (!v.ok) return jsonError(v.error, 400);

    const exists = await Season.exists({
      animeId: anime._id,
      seasonNumber: v.data.seasonNumber,
    });
    if (exists) return jsonError("Bu anime uchun bunday mavsum raqami allaqachon mavjud.", 409);

    const season = await Season.create({
      animeId: anime._id,
      seasonNumber: v.data.seasonNumber,
      title: v.data.title || `${v.data.seasonNumber}-mavsum`,
    });
    return jsonOk({ ok: true, season: season.toObject() }, 201);
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Mavsum yaratish");
  }
}
