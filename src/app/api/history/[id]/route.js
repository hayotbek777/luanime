import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { WatchHistory } from "@/lib/models";
import { requireAuth } from "@/lib/auth";
import { jsonOk, jsonError, handleError } from "@/lib/http";

export const dynamic = "force-dynamic";

/** DELETE /api/history/[id] — bitta yozuvni o'chirish (faqat o'z egasi). */
export async function DELETE(request, { params }) {
  try {
    const user = await requireAuth(request);
    await connectDB();
    const { id } = await params;
    if (!mongoose.isValidObjectId(id)) return jsonError("Tarix yozuvi topilmadi.", 404);
    const deleted = await WatchHistory.deleteOne({ _id: id, userId: user._id });
    if (!deleted.deletedCount) return jsonError("Tarix yozuvi topilmadi.", 404);
    return jsonOk({ ok: true, deleted: true });
  } catch (err) {
    if (err?.status && err.status < 500) return jsonError(err.message, err.status);
    return handleError(err, "Tarix yozuvini o'chirish");
  }
}
