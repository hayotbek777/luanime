import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Anime, Season, Episode } from "@/lib/models";
import { requireAdmin } from "@/lib/auth";
import { validateEpisodeBody } from "@/lib/validate";
import { jsonOk, jsonError, readJson, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

function publicEpisode(ep) {
  const { videoUrl, subtitleUrl, ...rest } = ep;
  return rest;
}

/** GET /api/episodes?animeId=&seasonId= — epizodlar (video havolasiz). */
export async function GET(request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const animeId = searchParams.get("animeId");
    const seasonId = searchParams.get("seasonId");
    const filter = {};
    if (animeId) {
      if (!mongoose.isValidObjectId(animeId)) return jsonError("Anime identifikatori noto'g'ri.", 400);
      filter.animeId = animeId;
    }
    if (seasonId === "none") filter.seasonId = null;
    else if (seasonId) {
      if (!mongoose.isValidObjectId(seasonId)) return jsonError("Mavsum identifikatori noto'g'ri.", 400);
      filter.seasonId = seasonId;
    }
    const items = await Episode.find(filter).sort({ episodeNumber: 1 }).lean();
    return jsonOk({ ok: true, items: items.map(publicEpisode) });
  } catch (err) {
    return handleError(err, "Epizodlar ro'yxati");
  }
}

async function findDuplicate({ animeId, seasonId, episodeNumber, excludeId }) {
  const filter = { animeId, episodeNumber };
  if (seasonId) filter.seasonId = seasonId;
  else filter.seasonId = null;
  if (excludeId) filter._id = { $ne: excludeId };
  return Episode.exists(filter);
}

/** POST /api/episodes — faqat administrator. Video havolasi tekshiriladi (.mp4 / .m3u8). */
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

    let seasonId = null;
    if (body.seasonId) {
      if (!mongoose.isValidObjectId(body.seasonId)) {
        return jsonError("Mavsum identifikatori noto'g'ri.", 400);
      }
      const season = await Season.findById(body.seasonId);
      if (!season) return jsonError("Mavsum topilmadi.", 404);
      if (String(season.animeId) !== String(anime._id)) {
        return jsonError("Tanlangan mavsum bu animega tegishli emas.", 400);
      }
      seasonId = season._id;
    }

    const v = validateEpisodeBody(body);
    if (!v.ok) return jsonError(v.error, 400);
    delete v.data._videoType;

    if (await findDuplicate({ animeId: anime._id, seasonId, episodeNumber: v.data.episodeNumber })) {
      return jsonError("Bu mavsumda bunday epizod raqami allaqachon mavjud.", 409);
    }

    const episode = await Episode.create({
      ...v.data,
      animeId: anime._id,
      seasonId,
      title: v.data.title || `${v.data.episodeNumber}-epizod`,
    });
    return jsonOk({ ok: true, episode: episode.toObject() }, 201);
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Epizod yaratish");
  }
}
