import { connectDB } from "@/lib/db";
import { Anime } from "@/lib/models";
import { requireAdmin } from "@/lib/auth";
import { validateAnimeBody, slugify } from "@/lib/validate";
import { ANIME_STATUSES } from "@/lib/models";
import {
  jsonOk, jsonError, readJson, handleError, escapeRegex, paginationParams,
} from "@/lib/http";

export const dynamic = "force-dynamic";

const SORTS = {
  newest: { createdAt: -1 },
  rating: { rating: -1, createdAt: -1 },
  year: { releaseYear: -1, createdAt: -1 },
  title: { title: 1 },
};

/** GET /api/anime — katalog: qidiruv, filtrlar, saralash, pagination. */
export async function GET(request) {
  try {
    await connectDB();
    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") || searchParams.get("search") || "").trim();
    const genre = (searchParams.get("genre") || "").trim();
    const year = Number(searchParams.get("year") || 0);
    const status = (searchParams.get("status") || "").trim();
    const featured = searchParams.get("featured");
    const sort = searchParams.get("sort") || "newest";
    const { page, limit, skip } = paginationParams(request);

    const filter = {};
    if (q) {
      filter.$or = [
        { title: new RegExp(escapeRegex(q), "i") },
        { description: new RegExp(escapeRegex(q), "i") },
      ];
    }
    if (genre) filter.genres = genre;
    if (year) filter.releaseYear = year;
    if (status && ANIME_STATUSES.includes(status)) filter.status = status;
    if (featured === "true") filter.featured = true;

    const [items, total] = await Promise.all([
      Anime.find(filter).sort(SORTS[sort] || SORTS.newest).skip(skip).limit(limit).lean(),
      Anime.countDocuments(filter),
    ]);

    return jsonOk({
      ok: true,
      items,
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  } catch (err) {
    return handleError(err, "Anime ro'yxati");
  }
}

/** POST /api/anime — faqat administrator. */
export async function POST(request) {
  try {
    await requireAdmin(request);
    await connectDB();
    const body = await readJson(request);
    if (!body) return jsonError("Yuborilgan ma'lumotlar noto'g'ri.", 400);

    const v = validateAnimeBody(body);
    if (!v.ok) return jsonError(v.error, 400);

    let slug = v.data.slug;
    if (slug) {
      const exists = await Anime.exists({ slug });
      if (exists) return jsonError("Bu manzilda (slug) anime allaqachon mavjud. Boshqa slug tanlang.", 409);
    } else {
      slug = slugify(v.data.title);
      let candidate = slug;
      let i = 2;
      // Avto-slug to'qnashuvida raqam qo'shamiz: nomi, nomi-2, ...
      while (await Anime.exists({ slug: candidate })) {
        candidate = `${slug}-${i++}`;
      }
      slug = candidate;
    }

    const anime = await Anime.create({ ...v.data, slug });
    return jsonOk({ ok: true, anime: anime.toObject() }, 201);
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Anime yaratish");
  }
}
