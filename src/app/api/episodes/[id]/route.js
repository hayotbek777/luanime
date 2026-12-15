import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Episode, Season, WatchHistory } from "@/lib/models";
import { requireAuth, requireAdmin } from "@/lib/auth";
import { validateEpisodeBody, videoTypeOf } from "@/lib/validate";
import { jsonOk, jsonError, readJson, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/episodes/[id] — tomosha uchun to'liq epizod (video havolasi bilan).
 * Faqat autentifikatsiyalangan foydalanuvchi oladi; mehmonlarga 401.
 */
export async function GET(request, { params }) {
  try {
    await connectDB();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return jsonError("Epizod topilmadi.", 404);
    const episode = await Episode.findById(id)
      .populate("animeId", "title slug posterUrl bannerUrl")
      .populate("seasonId", "seasonNumber title")
      .lean();
    if (!episode) return jsonError("Epizod topilmadi.", 404);

    const user = await requireAuth(request); // video havolasi faqat kirgan foydalanuvchiga

    const history = await WatchHistory.findOne({
      userId: user._id,
      episodeId: episode._id,
    }).lean();

    return jsonOk({
      ok: true,
      episode: {
        ...episode,
        videoType: videoTypeOf(episode.videoUrl),
        resumeSeconds: history && !history.completed ? history.progressSeconds : 0,
      },
    });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Epizod ma'lumoti");
  }
}

/** PUT /api/episodes/[id] — faqat administrator. */
export async function PUT(request, { params }) {
  try {
    await requireAdmin(request);
    await connectDB();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return jsonError("Epizod topilmadi.", 404);
    const episode = await Episode.findById(id);
    if (!episode) return jsonError("Epizod topilmadi.", 404);

    const body = await readJson(request);
    if (!body) return jsonError("Yuborilgan ma'lumotlar noto'g'ri.", 400);
    const v = validateEpisodeBody(body, { partial: true });
    if (!v.ok) return jsonError(v.error, 400);
    delete v.data._videoType;

    // Mavsumni o'zgartirish (ixtiyoriy): seasonId=null/"" — film, ObjectId — o'sha mavsum
    let targetSeasonId = episode.seasonId || null;
    const seasonChanged = Object.prototype.hasOwnProperty.call(body, "seasonId");
    if (seasonChanged) {
      if (body.seasonId === null || body.seasonId === "") {
        targetSeasonId = null;
      } else if (mongoose.isValidObjectId(body.seasonId)) {
        const season = await Season.findById(body.seasonId);
        if (!season) return jsonError("Mavsum topilmadi.", 404);
        if (String(season.animeId) !== String(episode.animeId)) {
          return jsonError("Tanlangan mavsum bu animega tegishli emas.", 400);
        }
        targetSeasonId = season._id;
      } else {
        return jsonError("Mavsum identifikatori noto'g'ri.", 400);
      }
    }

    const targetEpisodeNumber = v.data.episodeNumber ?? episode.episodeNumber;
    if (targetEpisodeNumber !== episode.episodeNumber || seasonChanged) {
      const filter = {
        animeId: episode.animeId,
        episodeNumber: targetEpisodeNumber,
        _id: { $ne: episode._id },
      };
      if (targetSeasonId) filter.seasonId = targetSeasonId;
      else filter.seasonId = null;
      if (await Episode.exists(filter)) {
        return jsonError("Bu mavsumda bunday epizod raqami allaqachon mavjud.", 409);
      }
    }
    Object.assign(episode, v.data);
    if (seasonChanged) episode.seasonId = targetSeasonId;
    await episode.save();
    return jsonOk({ ok: true, episode: episode.toObject() });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Epizod yangilash");
  }
}

/** DELETE /api/episodes/[id] — faqat administrator. */
export async function DELETE(request, { params }) {
  try {
    await requireAdmin(request);
    await connectDB();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return jsonError("Epizod topilmadi.", 404);
    const episode = await Episode.findById(id);
    if (!episode) return jsonError("Epizod topilmadi.", 404);
    await WatchHistory.deleteMany({ episodeId: episode._id });
    await episode.deleteOne();
    return jsonOk({ ok: true, deleted: true });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Epizod o'chirish");
  }
}
