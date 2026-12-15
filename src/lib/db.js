import mongoose from "mongoose";

/**
 * MongoDB ulanishi (serverless uchun cache'lanadi).
 *
 * - MONGODB_URI berilgan bo'lsa — shu bazaga ulanadi (production: Atlas).
 * - Berilmagan va NODE_ENV=production bo'lmasa — lokal dev uchun avtomatik
 *   xotiradagi MongoDB (mongodb-memory-server) ishlatiladi.
 * - Production'da MONGODB_URI bo'lmasa xato qaytadi (o'zbekcha xabar).
 */

global.__luaMongo = global.__luaMongo || { conn: null, promise: null, memory: null };

async function connectWithMemoryFallback() {
  // Faqat lokal ishlab chiqishda (devDependency — Vercel production'ga kirmaydi)
  const { MongoMemoryServer } = await import("mongodb-memory-server");
  if (!global.__luaMongo.memory) {
    global.__luaMongo.memory = await MongoMemoryServer.create();
  }
  const uri = global.__luaMongo.memory.getUri("lua-anime");
  return mongoose.connect(uri, { serverSelectionTimeoutMS: 20000, maxPoolSize: 10 });
}

export async function connectDB() {
  if (global.__luaMongo.conn && mongoose.connection.readyState === 1) {
    return global.__luaMongo.conn;
  }
  if (!global.__luaMongo.promise) {
    global.__luaMongo.promise = (async () => {
      const uri = process.env.MONGODB_URI;
      if (uri) {
        return mongoose.connect(uri, { serverSelectionTimeoutMS: 20000, maxPoolSize: 10 });
      }
      if (process.env.NODE_ENV === "production") {
        throw new Error(
          "Baza sozlanmagan: MONGODB_URI muhit o'zgaruvchisi belgilanmagan."
        );
      }
      console.warn(
        "[LUA ANIME] MONGODB_URI topilmadi — lokal dev uchun xotiradagi MongoDB ishlatilmoqda."
      );
      return connectWithMemoryFallback();
    })().catch((err) => {
      global.__luaMongo.promise = null;
      throw err;
    });
  }
  global.__luaMongo.conn = await global.__luaMongo.promise;
  return global.__luaMongo.conn;
}
