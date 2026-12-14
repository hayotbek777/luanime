/** Server API yordamchilari (faqat route handler'larida ishlatiladi). */

export function jsonOk(data, status = 200) {
  return Response.json(data, { status });
}

export function jsonError(message, status = 400, code) {
  return Response.json({ ok: false, error: message, ...(code ? { code } : {}) }, { status });
}

export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function paginationParams(request, { defLimit = 24, maxLimit = 60 } = {}) {
  const { searchParams } = new URL(request.url);
  let limit = Number(searchParams.get("limit") || defLimit);
  if (!Number.isFinite(limit) || limit < 1) limit = defLimit;
  limit = Math.min(Math.trunc(limit), maxLimit);
  let page = Number(searchParams.get("page") || 1);
  if (!Number.isFinite(page) || page < 1) page = 1;
  page = Math.trunc(page);
  return { page, limit, skip: (page - 1) * limit };
}

export function handleError(err, requestHint = "So'rov") {
  console.error(`[LUA ANIME] ${requestHint} xatosi:`, err);
  const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
  if (status >= 400 && status < 500 && err?.message) {
    return jsonError(err.message, status);
  }
  // Ichki xato tafsilotlarini foydalanuvchiga bermaymiz
  return jsonError("Serverda xatolik yuz berdi. Birozdan keyin qayta urining.", 500);
}
