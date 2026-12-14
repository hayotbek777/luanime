import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Anime, Season, Episode, Favorite, WatchHistory } from "@/lib/models";
import { optionalAuth, requireAdmin } from "@/lib/auth";
import { validateAnimeBody } from "@/lib/validate";
import { jsonOk, jsonError, readJson, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

async function findAnime(param) {
  if (mongoose.isValidObjectId(param)) {
    const byId = await Anime.findById(param);
    if (byId) return byId;
  }
  return Anime.findOne({ slug: param });
}

/** Epizodlar ro'yxatidan video havolasini yashiramiz — u faqat tomosha sahifasida beriladi. */
function publicEpisode(ep) {
  const { videoUrl, subtitleUrl, ...rest } = ep;
  return rest;
}

/** GET /api/anime/[slug] — batafsil ma'lumot, mavsumlar va epizodlar. */
export async function GET(request, { params }) {
  try {
    await connectDB();
    const { slug } = await params;
    const anime = await findAnime(decodeURIComponent(slug));
    if (!anime) return jsonError("Anime topilmadi.", 404);

    const [seasons, looseEpisodes] = await Promise.all([
      Season.find({ animeId: anime._id }).sort({ seasonNumber: 1 }).lean(),
      Episode.find({ animeId: anime._id, seasonId: null })
        .sort({ episodeNumber: 1 })
        .lean(),
    ]);

    let episodesBySeason = new Map();
    if (seasons.length) {
      const eps = await Episode.find({ animeId: anime._id, seasonId: { $ne: null } })
        .sort({ episodeNumber: 1 })
        .lean();
      for (const ep of eps) {
        const key = String(ep.seasonId);
        if (!episodesBySeason.has(key)) episodesBySeason.set(key, []);
        episodesBySeason.get(key).push(publicEpisode(ep));
      }
    }

    const user = await optionalAuth(request);
    let isFavorite = false;
    if (user) {
      isFavorite = Boolean(
        await Favorite.exists({ userId: user._id, animeId: anime._id })
      );
    }

    return jsonOk({
      ok: true,
      anime: anime.toObject(),
      isFavorite,
      seasons: seasons.map((s) => ({
        ...s,
        episodes: episodesBySeason.get(String(s._id)) || [],
      })),
      // Mavsumi yo'q epizodlar (film uchun)
      episodes: looseEpisodes.map(publicEpisode),
    });
  } catch (err) {
    return handleError(err, "Anime tafsiloti");
  }
}

/** PUT /api/anime/[slug] — faqat administrator. */
export async function PUT(request, { params }) {
  try {
    await requireAdmin(request);
    await connectDB();
    const { slug } = await params;
    const anime = await findAnime(decodeURIComponent(slug));
    if (!anime) return jsonError("Anime topilmadi.", 404);

    const body = await readJson(request);
    if (!body) return jsonError("Yuborilgan ma'lumotlar noto'g'ri.", 400);
    const v = validateAnimeBody(body, { partial: true });
    if (!v.ok) return jsonError(v.error, 400);

    if (v.data.slug && v.data.slug !== anime.slug) {
      const exists = await Anime.exists({ slug: v.data.slug, _id: { $ne: anime._id } });
      if (exists) return jsonError("Bu manzilda (slug) anime allaqachon mavjud. Boshqa slug tanlang.", 409);
    }
    Object.assign(anime, v.data);
    await anime.save();
    return jsonOk({ ok: true, anime: anime.toObject() });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Anime yangilash");
  }
}

/** DELETE /api/anime/[slug] — faqat administrator, bog'liq yozuvlar bilan o'chiriladi. */
export async function DELETE(request, { params }) {
  try {
    await requireAdmin(request);
    await connectDB();
    const { slug } = await params;
    const anime = await findAnime(decodeURIComponent(slug));
    if (!anime) return jsonError("Anime topilmadi.", 404);

    await Promise.all([
      Season.deleteMany({ animeId: anime._id }),
      Episode.deleteMany({ animeId: anime._id }),
      Favorite.deleteMany({ animeId: anime._id }),
      WatchHistory.deleteMany({ animeId: anime._id }),
    ]);
    await anime.deleteOne();
    return jsonOk({ ok: true, deleted: true });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Anime o'chirish");
  }
}
