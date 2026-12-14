import { requireAuth, serializeUser } from "@/lib/auth";
import { jsonOk, jsonError, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/**
 * GET /api/admin/me — "adminmanmi?" tekshiruvi (UI uchun).
 * Oddiy foydalanuvchiga 403 bermaydi, isAdmin=false qaytaradi.
 * Haqiqiy himoya har bir admin endpointdagi requireAdmin() orqali amalga oshadi.
 */
export async function GET(request) {
  try {
    const user = await requireAuth(request);
    return jsonOk({
      ok: true,
      isAdmin: user.role === "admin",
      user: serializeUser(user),
    });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Admin tekshiruvi");
  }
}
