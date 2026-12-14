import mongoose from "mongoose";

/**
 * LUA ANIME — MongoDB modellari.
 * Har bir model global cache'da saqlanadi (serverless / HMR'da qayta ro'yxatdan o'tmaydi).
 */

const ANIME_STATUSES = ["davom-etmoqda", "tugallangan", "tez-kunda"];

function getModel(name, schema) {
  return mongoose.models[name] || mongoose.model(name, schema);
}

// ------------------------------------------------------------------ User
const userSchema = new mongoose.Schema(
  {
    telegramId: { type: Number, required: true, unique: true, index: true },
    username: { type: String, default: "", trim: true },
    firstName: { type: String, default: "", trim: true },
    photoUrl: { type: String, default: "" },
    role: { type: String, enum: ["user", "admin"], default: "user", index: true },
    blocked: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);
export const User = getModel("User", userSchema);

// ------------------------------------------------------------------ Anime
const animeSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, default: "", trim: true },
    posterUrl: { type: String, default: "" },
    bannerUrl: { type: String, default: "" },
    genres: { type: [String], default: [] },
    releaseYear: { type: Number, default: null, index: true },
    rating: { type: Number, default: 0, min: 0, max: 10 },
    status: {
      type: String,
      enum: ANIME_STATUSES,
      default: "davom-etmoqda",
      index: true,
    },
    featured: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);
animeSchema.index({ title: "text", description: "text" });
animeSchema.index({ genres: 1, releaseYear: -1 });
export const Anime = getModel("Anime", animeSchema);

// ------------------------------------------------------------------ Season
const seasonSchema = new mongoose.Schema(
  {
    animeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Anime",
      required: true,
      index: true,
    },
    seasonNumber: { type: Number, required: true, min: 1 },
    title: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);
seasonSchema.index({ animeId: 1, seasonNumber: 1 }, { unique: true });
export const Season = getModel("Season", seasonSchema);

// ------------------------------------------------------------------ Episode
const episodeSchema = new mongoose.Schema(
  {
    animeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Anime",
      required: true,
      index: true,
    },
    // Film uchun mavsum bo'lmasligi mumkin (null)
    seasonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Season",
      default: null,
      index: true,
    },
    episodeNumber: { type: Number, required: true, min: 1 },
    title: { type: String, default: "", trim: true },
    description: { type: String, default: "", trim: true },
    videoUrl: { type: String, required: true },
    subtitleUrl: { type: String, default: "" },
    duration: { type: Number, default: 0, min: 0 }, // soniya
  },
  { timestamps: true }
);
episodeSchema.index({ animeId: 1, seasonId: 1, episodeNumber: 1 });
episodeSchema.index({ seasonId: 1, episodeNumber: 1 });
export const Episode = getModel("Episode", episodeSchema);

// ------------------------------------------------------------------ Favorite
const favoriteSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    animeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Anime",
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);
favoriteSchema.index({ userId: 1, animeId: 1 }, { unique: true });
export const Favorite = getModel("Favorite", favoriteSchema);

// ------------------------------------------------------------------ WatchHistory
const watchHistorySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    animeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Anime",
      required: true,
      index: true,
    },
    episodeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Episode",
      required: true,
      index: true,
    },
    progressSeconds: { type: Number, default: 0, min: 0 },
    completed: { type: Boolean, default: false },
  },
  { timestamps: true }
);
watchHistorySchema.index({ userId: 1, episodeId: 1 }, { unique: true });
watchHistorySchema.index({ userId: 1, updatedAt: -1 });
export const WatchHistory = getModel("WatchHistory", watchHistorySchema);

export { ANIME_STATUSES };
