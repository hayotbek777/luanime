/** @type {import('next').NextConfig} */
const nextConfig = {
  // Rasmlar oddiy <img> orqali yuklanadi (admin qo'shgan istalgan HTTPS manbadan),
  // shuning uchun next/image remote pattern sozlamasi talab qilinmaydi.
  poweredByHeader: false,

  // Xavfsizlik sarlavhalari.
  // ATAYLAB yo'q: X-Frame-Options / CSP frame-ancestors — Telegram Web
  // Mini App'ni iframe orqali ochishi mumkin, qat'iy cheklov uni buzadi.
  // CSP (script-src va h.k.) ham hozircha yo'q: tashqi video manbalar va
  // Telegram skripti bilan moslikni buzmaslik uchun alohida sinab keyin.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
