/** @type {import('next').NextConfig} */
const nextConfig = {
  // Rasmlar oddiy <img> orqali yuklanadi (admin qo'shgan istalgan HTTPS manbadan),
  // shuning uchun next/image remote pattern sozlamasi talab qilinmaydi.
  poweredByHeader: false,
};

export default nextConfig;
