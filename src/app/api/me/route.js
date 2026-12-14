import { requireAuth, serializeUser } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { Favorite, WatchHistory } from "@/lib/models";
import { jsonOk, jsonError, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** GET /api/me — joriy foydalanuvchi profili va hisoblagichlar. */
export async function GET(request) {
  try {
    const user = await requireAuth(request);
    await connectDB();
    const [favoritesCount, historyCount] = await Promise.all([
      Favorite.countDocuments({ userId: user._id }),
      WatchHistory.countDocuments({ userId: user._id }),
    ]);
    return jsonOk({
      ok: true,
      user: serializeUser(user),
      favoritesCount,
      historyCount,
    });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Profil");
  }
}
