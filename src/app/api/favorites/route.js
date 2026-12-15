import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { Anime, Favorite } from "@/lib/models";
import { requireAuth, rateLimitUser } from "@/lib/auth";
import { jsonOk, jsonError, readJson, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /api/favorites — foydalanuvchining sevimli animelari. */
export async function GET(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();
    const favorites = await Favorite.find({ userId: user._id })
      .sort({ createdAt: -1 })
      .populate("animeId")
      .lean();
    const items = favorites
      .filter((f) => f.animeId)
      .map((f) => ({ favoriteId: String(f._id), addedAt: f.createdAt, anime: f.animeId }));
    return jsonOk({ ok: true, items });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Sevimlilar");
  }
}

/**
 * POST /api/favorites — sevimlilarga qo'shish.
 * Body: { animeId, toggle?: boolean }
 * toggle=true bo'lsa holatni almashtiradi. Qo'shish idempotent (takror xato bermaydi).
 */
export async function POST(request) {
  try {
    const user = await requireAuth(request);
    rateLimitUser(user, "fav-write", 120);
    await connectDB();
    const body = await readJson(request);
    if (!body || !mongoose.isValidObjectId(body.animeId || "")) {
      return jsonError("Anime tanlanmagan yoki identifikator noto'g'ri.", 400);
    }
    const anime = await Anime.findById(body.animeId);
    if (!anime) return jsonError("Anime topilmadi.", 404);

    const existing = await Favorite.findOne({ userId: user._id, animeId: anime._id });
    if (body.toggle && existing) {
      await existing.deleteOne();
      return jsonOk({ ok: true, favorite: false });
    }
    if (!existing) {
      await Favorite.create({ userId: user._id, animeId: anime._id });
    }
    return jsonOk({ ok: true, favorite: true }, existing ? 200 : 201);
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Sevimlilarga qo'shish");
  }
}

/**
 * DELETE /api/favorites — sevimlilardan olib tashlash.
 * Body: { animeId }  yoki  ?all=true — hammasini tozalash.
 */
export async function DELETE(request) {
  try {
    const user = await requireAuth(request);
    rateLimitUser(user, "fav-write", 120);
    await connectDB();
    const { searchParams } = new URL(request.url);
    if (searchParams.get("all") === "true") {
      await Favorite.deleteMany({ userId: user._id });
      return jsonOk({ ok: true, favorite: false, cleared: true });
    }
    const body = (await readJson(request)) || {};
    const animeId = body.animeId || searchParams.get("animeId");
    if (!mongoose.isValidObjectId(animeId || "")) {
      return jsonError("Anime tanlanmagan yoki identifikator noto'g'ri.", 400);
    }
    await Favorite.deleteOne({ userId: user._id, animeId });
    return jsonOk({ ok: true, favorite: false });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Sevimlilardan olib tashlash");
  }
}
