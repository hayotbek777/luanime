#!/usr/bin/env node
/**
 * LUA ANIME — demo ma'lumotlar (seed).
 *
 * Ishga tushirish:  npm run seed
 * MONGODB_URI o'rnatilgan bo'lishi kerak (Atlas yoki lokal Docker Mongo).
 * Aks holda xotiradagi bazaga yoziladi va server qayta boshlanganda o'chadi —
 * shuning uchun doimiy baza bilan ishlatish tavsiya etiladi.
 *
 * DIQQAT: Bu yerdagi video havolalari ochiq test oqimlari (Big Buck Bunny va
 * Apple bipbop namunasi) — faqat namoyish uchun. Haqiqiy katalogni admin
 * panelidan o'zingiz qo'shasiz.
 */
import mongoose from "mongoose";
import { loadEnvLocal } from "../src/lib/env.js";

loadEnvLocal();
import { connectDB } from "../src/lib/db.js";
import { Anime, Season, Episode } from "../src/lib/models.js";

const DEMO = [
  {
    title: "Katta Sayohat (Demo)",
    slug: "katta-sayohat-demo",
    description:
      "Demo film: quvnoq quyonning katta sayohati haqida multfilm. Bu namuna yozuv — admin panelidan o'chirib, o'zingizning animelaringizni qo'shing.",
    genres: ["Sarguzasht", "Komediya"],
    releaseYear: 2008,
    rating: 8.5,
    status: "tugallangan",
    featured: true,
    posterUrl: "",
    bannerUrl: "",
    episodes: [
      {
        episodeNumber: 1,
        title: "To'liq film",
        videoUrl:
          "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4",
        duration: 596,
      },
    ],
  },
  {
    title: "Yulduzlar Akademiyasi (Demo)",
    slug: "yulduzlar-akademiyasi-demo",
    description:
      "Demo serial: HLS oqimi qanday ishlashini tekshirish uchun namuna. Ikki qismdan iborat.",
    genres: ["Fantastika", "Drama"],
    releaseYear: 2024,
    rating: 8.9,
    status: "davom-etmoqda",
    featured: true,
    posterUrl: "",
    bannerUrl: "",
    seasons: [
      {
        seasonNumber: 1,
        title: "1-mavsum",
        episodes: [
          {
            episodeNumber: 1,
            title: "Boshlanish",
            videoUrl:
              "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8",
            duration: 60,
          },
          {
            episodeNumber: 2,
            title: "Davomi",
            videoUrl:
              "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4",
            subtitleUrl: "",
            duration: 653,
          },
        ],
      },
    ],
    episodes: [],
  },
];

async function main() {
  await connectDB();
  const existing = await Anime.countDocuments();
  if (existing > 0) {
    console.log(`Bazada allaqachon ${existing} ta anime bor — seed o'tkazib yuborildi.`);
    await mongoose.disconnect();
    return;
  }

  for (const demo of DEMO) {
    const { seasons, episodes, ...animeData } = demo;
    const anime = await Anime.create(animeData);

    for (const ep of episodes || []) {
      await Episode.create({ ...ep, animeId: anime._id, seasonId: null });
    }
    for (const seasonData of seasons || []) {
      const { episodes: seasonEpisodes, ...sData } = seasonData;
      const season = await Season.create({ ...sData, animeId: anime._id });
      for (const ep of seasonEpisodes) {
        await Episode.create({ ...ep, animeId: anime._id, seasonId: season._id });
      }
    }
    console.log("✓ Qo'shildi:", anime.title);
  }

  console.log("Seed tugadi. Endi: npm run dev");
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error("Seed xatosi:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
