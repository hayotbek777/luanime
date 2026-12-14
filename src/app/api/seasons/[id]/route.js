import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Season, Episode, WatchHistory } from "@/lib/models";
import { requireAdmin } from "@/lib/auth";
import { validateSeasonBody } from "@/lib/validate";
import { jsonOk, jsonError, readJson, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** PUT /api/seasons/[id] — faqat administrator. */
export async function PUT(request, { params }) {
  try {
    await requireAdmin(request);
    await connectDB();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return jsonError("Mavsum topilmadi.", 404);
    const season = await Season.findById(id);
    if (!season) return jsonError("Mavsum topilmadi.", 404);

    const body = await readJson(request);
    if (!body) return jsonError("Yuborilgan ma'lumotlar noto'g'ri.", 400);
    const v = validateSeasonBody(body, { partial: true });
    if (!v.ok) return jsonError(v.error, 400);

    if (v.data.seasonNumber && v.data.seasonNumber !== season.seasonNumber) {
      const exists = await Season.exists({
        animeId: season.animeId,
        seasonNumber: v.data.seasonNumber,
        _id: { $ne: season._id },
      });
      if (exists) return jsonError("Bu anime uchun bunday mavsum raqami allaqachon mavjud.", 409);
    }
    Object.assign(season, v.data);
    await season.save();
    return jsonOk({ ok: true, season: season.toObject() });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Mavsum yangilash");
  }
}

/** DELETE /api/seasons/[id] — faqat administrator; epizodlari va tarixi ham tozalanadi. */
export async function DELETE(request, { params }) {
  try {
    await requireAdmin(request);
    await connectDB();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return jsonError("Mavsum topilmadi.", 404);
    const season = await Season.findById(id);
    if (!season) return jsonError("Mavsum topilmadi.", 404);

    const episodeIds = await Episode.find({ seasonId: season._id }).distinct("_id");
    await Promise.all([
      Episode.deleteMany({ seasonId: season._id }),
      WatchHistory.deleteMany({ episodeId: { $in: episodeIds } }),
    ]);
    await season.deleteOne();
    return jsonOk({ ok: true, deleted: true });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Mavsum o'chirish");
  }
}
