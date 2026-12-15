import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Episode, WatchHistory } from "@/lib/models";
import { requireAuth, rateLimitUser } from "@/lib/auth";
import { jsonOk, jsonError, readJson, handleError, paginationParams } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /api/history — tomosha tarixi (populated anime/epizod bilan). */
export async function GET(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();
    const { limit, skip } = paginationParams(request, { defLimit: 30, maxLimit: 100 });
    const items = await WatchHistory.find({ userId: user._id })
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("animeId", "title slug posterUrl bannerUrl")
      .populate("episodeId", "episodeNumber title duration seasonId")
      .lean();
    return jsonOk({
      ok: true,
      items: items
        .filter((h) => h.episodeId && h.animeId)
        .map((h) => ({
          id: String(h._id),
          progressSeconds: h.progressSeconds,
          completed: h.completed,
          updatedAt: h.updatedAt,
          anime: h.animeId,
          episode: {
            _id: String(h.episodeId._id),
            episodeNumber: h.episodeId.episodeNumber,
            title: h.episodeId.title,
            duration: h.episodeId.duration,
            seasonId: h.episodeId.seasonId ? String(h.episodeId.seasonId) : null,
          },
        })),
    });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Tomosha tarixi");
  }
}

/**
 * PUT /api/history — progressni saqlash (resume uchun).
 * Body: { episodeId, progressSeconds, durationSeconds?, completed? }
 * 95% ga yetganda avtomatik "completed" belgilanadi.
 */
export async function PUT(request) {
  try {
    const user = await requireAuth(request);
    rateLimitUser(user, "history", 180);
    await connectDB();
    const body = await readJson(request);
    if (!body || !mongoose.isValidObjectId(body.episodeId || "")) {
      return jsonError("Epizod tanlanmagan yoki identifikator noto'g'ri.", 400);
    }
    const progress = Number(body.progressSeconds);
    if (!Number.isFinite(progress) || progress < 0) {
      return jsonError("Progress (soniya) noto'g'ri. Musbat son kiriting.", 400);
    }
    const episode = await Episode.findById(body.episodeId);
    if (!episode) return jsonError("Epizod topilmadi.", 404);

    const duration =
      Number(body.durationSeconds) > 0 ? Number(body.durationSeconds) : episode.duration || 0;
    let completed = Boolean(body.completed);
    if (!completed && duration > 0 && progress >= duration * 0.95) completed = true;

    const history = await WatchHistory.findOneAndUpdate(
      { userId: user._id, episodeId: episode._id },
      {
        $set: {
          animeId: episode.animeId,
          progressSeconds: Math.floor(progress),
          completed,
        },
      },
      { upsert: true, new: true }
    ).lean();

    return jsonOk({ ok: true, history });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Progressni saqlash");
  }
}

/** DELETE /api/history — butun tarixni tozalash. */
export async function DELETE(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();
    await WatchHistory.deleteMany({ userId: user._id });
    return jsonOk({ ok: true, cleared: true });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Tarixni tozalash");
  }
}
