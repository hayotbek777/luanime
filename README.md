# LUA ANIME 🎬

Telegram Mini App: anime filmlar va seriallar katalogi. **100% bepul** — obuna, to'lov va premium rejalar yo'q. Kontentni administrator qo'lda qo'shadi (poster, tavsif, `.mp4` / `.m3u8` video havolalari, ixtiyoriy o'zbekcha `.vtt` subtitr).

Interfeys tili: **o'zbek**. Xato xabarlari ham o'zbek tilida.

## Imkoniyatlar

- 🏠 Bosh sahifa: tanlangan anime (featured), katalog, qidiruv va filtrlar (janr, yil, holat, saralash)
- 🎞 Anime sahifasi: mavsumlar va epizodlar ro'yxati, sevimlilarga qo'shish
- ▶ Tomosha: MP4 + HLS (hls.js), o'zbekcha subtitr, **davom etgan joydan davom ettirish (resume)**, epizod almashtirish
- ❤️ Sevimlilar, 🕘 tomosha tarixi ("Tomoshani davom ettiring" bosh sahifada ham bor)
- 👤 Profil: Telegram profili sinxronlanadi (ism, username, foto), ro'l (user/admin)
- 🛠 Admin panel (`/admin`): anime / mavsum / epizod to'liq CRUD (faqat `ADMIN_TELEGRAM_IDS` dagi foydalanuvchilar uchun, har bir endpoint serverda alohida tekshiriladi)
- 🔒 Telegram `initData` har bir so'rovda HMAC-SHA256 bilan serverda tekshiriladi; eskirgan (7 kundan eski) ma'lumot rad etiladi
- Video havolalari ro'yxatlarda yashiriladi — faqat kirgan foydalanuvchiga, epizod sahifasida beriladi

## Texnologiyalar

| Qatlam | Texnologiya |
|---|---|
| Frontend + API | Next.js 15 (App Router, bitta deploy) |
| Baza | MongoDB + Mongoose modellar (`User`, `Anime`, `Season`, `Episode`, `Favorite`, `WatchHistory`) |
| Video | Native `<video>` (MP4) + hls.js (HLS), `.vtt` subtitle track |
| Telegram | WebApp SDK (`telegram-web-app.js`), bot: polling skript yoki webhook |
| Deploy | Vercel + MongoDB Atlas |

## Papka tuzilishi

```text
bot/                 Telegram bot: bot.js (polling), set-webapp.js (menyu tugmasi/webhook)
scripts/             seed.mjs (demo ma'lumotlar), e2e.mjs (integratsiya testi)
src/app/             sahifalar: /, /anime/[slug], /watch/[slug]/[episodeId],
                     /favorites, /history, /profile, /admin
src/app/api/         route handlerlar (auth, anime, seasons, episodes, favorites, history, webhook)
src/lib/             db.js, models.js, telegram.js (HMAC), auth.js, validate.js, api.js, http.js
src/components/      AuthProvider, Player, AnimeCard, BottomNav, StatusViews
.env.example         muhit o'zgaruvchilari namunasi (maxfiy kalitlarni GitHub'ga yuklamang!)
docker-compose.yml   lokal MongoDB (ixtiyoriy)
```

## Talablar

- Node.js ≥ 18.17 (tavsiya: 20+)
- MongoDB: Atlas cluster **yoki** lokal (Docker) **yoki** hech biri — lokal dev'da avtomatik xotiradagi MongoDB ishlaydi (`mongodb-memory-server`, ma'lumot server to'xtaganda o'chadi; production'da ishlamaydi)
- Telegram bot tokeni (BotFather'dan) — faqat server tomonda

---

## 1) Lokal ishga tushirish

```bash
npm install
cp .env.example .env.local   # Windows PowerShell: Copy-Item .env.example .env.local
```

`.env.local` ni tahrirlang (qiymatlar pastdagi jadvalda):

### Variant A — tez start (hech qanday Mongo kerak emas)

`ENABLE_DEV_AUTH=true` va `NEXT_PUBLIC_ENABLE_DEV_AUTH=true` qo'yib, `npm run dev` qiling — xotiradagi MongoDB avtomatik ko'tariladi, brauzerdan Telegram'siz ham kirish mumkin (soxta admin: `NEXT_PUBLIC_DEV_TELEGRAM_ID`, standart `999001`). Uni `ADMIN_TELEGRAM_IDS` ga ham qo'shsangiz, `/admin` panel ochiladi.

> ⚠️ Dev-auth faqat `NODE_ENV=development` da ishlaydi. Production (Vercel) da **har doim `false`**.

### Variant B — doimiy baza (Docker)

```bash
docker compose up -d
# .env.local: MONGODB_URI=mongodb://127.0.0.1:27017/lua-anime
npm run seed     # ixtiyoriy: demo animelar (test video havolalari bilan)
npm run dev
```

Keyin brauzerda http://localhost:3000 ni oching.

### Botni lokal ishga tushirish (ixtiyoriy)

```bash
npm run bot      # polling: /start xabariga Mini App tugmasini yuboradi, menyu tugmasini o'rnatadi
```

Eslatma: `APP_URL` https bo'lishi kerak. Lokal `http://localhost:3000` bilan menyu tugmasi ba'zi Telegram klientlarida ishlamasligi mumkin — to'liq tekshirish uchun Vercel domeni (yoki ngrok kabi https tunnel) kerak.

---

## 2) MongoDB Atlas sozlash

1. https://cloud.mongodb.com da ro'yxatdan o'ting → **Create Project** → **Build a Database** → **M0 Free** tanlang.
2. **Authentication**: Database Access bo'limida foydalanuvchi yarating (kuchli parol — uni `.env` ga yozasiz).
3. **Network Access**: Vercel serverlarining IP manzili dinamik bo'lgani uchun `0.0.0.0/0` ruxsat bering (faqat shu klaster uchun parol himoyasi borligiga ishonch hosil qiling).
4. **Connect → Drivers**: connection stringni oling, parol va baza nomini (`lua-anime`) almashtiring:

   ```text
   mongodb+srv://USER:PAROL@cluster0.xxxxx.mongodb.net/lua-anime?retryWrites=true&w=majority
   ```

5. `.env.local` / Vercel Environment ga `MONGODB_URI` sifatida qo'ying.
6. Tekshirish: `GET /api/health` → `{"ok":true,...}` qaytishi kerak.

Demo ma'lumotlar bilan to'ldirish (ixtiyoriy):

```bash
npm run seed     # bazada ma'lumot bo'lmasa 2 ta demo anime qo'shadi (test oqimlari bilan)
```

Demo yozuvlardagi video havolalari ochiq test oqimlari (Big Buck Bunny, Apple bipbop namunasi) — ko'rib bo'lgach admin panelidan o'chirib, o'z kontentingizni qo'shing.

---

## 3) Telegram botni ulash

1. **@BotFather** da `/newbot` → bot nomi va username → tokenni oling. Tokenni **faqat** server muhitiga yozing (`TELEGRAM_BOT_TOKEN`) — frontendga (`NEXT_PUBLIC_*`) hech qachon qo'ymang.
2. Ilova domenini (Vercel HTTPS manzili) tayyorlang, masalan `https://lua-anime.vercel.app`. Uni `APP_URL` va `NEXT_PUBLIC_APP_URL` ga yozing.
3. **Menyu tugmasi** (bot chatida pastdagi "🎬 LUA ANIME" tugmasi) — ikkita yo'ldan biri:
   - BotFather: `/mybots` → botingiz → **Bot Settings → Menu Button → Configure menu button** → URLni kiriting.
   - Yoki skript bilan (muhit o'zgaruvchilari bilan): `npm run bot:set-menu`
4. **/start tugmasi uchun** bitta rejim tanlang:
   - **Vercel (tavsiya): webhook** — `npm run bot:set-menu -- --webhook` ( `TELEGRAM_WEBHOOK_SECRET` o'rnatilgan bo'lsa avtomatik qo'shiladi). `/api/telegram/webhook` endpointi `/start` ga Web App tugmasi bilan javob beradi.
   - **Lokal/VPS: polling** — `npm run bot` ni doimiy ishlab turadigan qilib ishga tushiring.
   - ⚠️ Ikkalasini birdan yoqmang: webhook o'rnatilgan bo'lsa polling ishlamaydi.
5. **Admin ID**: botni ochib `/start` yozing... o'z Telegram IDingizni bilish uchun `@userinfobot` ga yozing yoki oddiy hisob bilan ilovaga kirib `/admin` sahifasidagi "Ruxsat yo'q" xabarini qarang — u yerda IDingiz chiqadi. Uni serverdagi `ADMIN_TELEGRAM_IDS` ga qo'shib, deploy'ni yangilang (Vercel'da env o'zgargach **Redeploy** kerak).

---

## 4) Vercelga deploy

1. Loyihani GitHub'ga yuklang (`.env.local` `.gitignore` da — GitHub'ga ketmaydi, tekshirib oling).
2. Vercel'da **Add New → Project** → repozitoriyani import qiling (framework avtomatik: Next.js).
3. **Environment Variables** bo'limiga quyidagilarni qo'shing (barchasi Production uchun):

   | O'zgaruvchi | Qiymat |
   |---|---|
   | `MONGODB_URI` | Atlas connection string |
   | `TELEGRAM_BOT_TOKEN` | BotFather tokeni |
   | `ADMIN_TELEGRAM_IDS` | Admin Telegram IDlari (vergul bilan) |
   | `NEXT_PUBLIC_APP_URL` | `https://<domeningiz>` |
   | `APP_URL` | `https://<domeningiz>` (bir xil) |
   | `TELEGRAM_WEBHOOK_SECRET` | Tasodifiy uzun satr (tavsiya etiladi) |
   | `ENABLE_DEV_AUTH` | `false` |
   | `NEXT_PUBLIC_ENABLE_DEV_AUTH` | `false` |

4. **Deploy**. Tayyor bo'lgach:
   - `https://<domen>/api/health` ni tekshiring.
   - `npm run bot:set-menu -- --webhook` ni lokalda shu domenning env'i bilan ishga tushiring (qarang: 3-bo'lim).
   - Telegramda botni ochib menyu tugmasini bosing — kiring, katalogni, admin panelni tekshiring.

---

## 5) Admin paneldan foydalanish

`/admin` sahifasi (faqat admin ID bilan kirgan Telegram hisobga ochiladi):

1. **Anime**: sarlavha (slug avtomatik), poster/banner havolasi (https), janrlar (vergul bilan), yil, reyting, holat, "Tanlangan" belgisi.
2. **Mavsum**: anime tanlab, mavsum raqami + nomi (film uchun mavsum kerak emas).
3. **Epizod**: mavsum (yoki "Mavsum yo'q — film"), raqami, nomi, **video havolasi** (`.mp4` yoki `.m3u8`, https), ixtiyoriy **o'zbekcha subtitr** (`.vtt`), davomiylik (soniya).

Faqat ruxsat etilgan video manbalarini qo'shing. Barcha amallar serverda qayta tekshiriladi — oddiy foydalanuvchi API'ni to'g'ridan-to'g'ri chaqirsa ham 403 oladi.

> Eslatma: epizodni tahrirlashda video havolasi xavfsizlik uchun formaga to'ldirilmaydi (ro'yxatda ham ko'rsatilmaydi) — uni qayta kiritishingiz kerak.

---

## 6) Buyruqlar

```bash
npm run dev            # lokal dev server (http://localhost:3000)
npm run build          # production build
npm run start          # production serverni ishga tushirish
npm run seed           # demo ma'lumotlar (MONGODB_URI kerak)
npm run bot            # Telegram bot (polling rejimi)
npm run bot:check      # bot tokeni va ulanishni tekshirish (tokenni chiqarmaydi)
npm run bot:set-menu   # menyu tugmasini o'rnatish (-- --webhook bilan webhook ham)
npm run test:e2e:prod  # to'liq integratsiya testi (xotiradagi Mongo + production server)
npm run test:e2e       # shu test dev server bilan
```

## Testlar

`npm run test:e2e:prod` xotiradagi MongoDB va production serverda 59 ta tekshiruvni o'tkazadi: health, Telegram HMAC kirishi (shu jumladan soxta hash va eskirgan initData rad etilishi), foydalanuvchi/admin yaratilishi, admin endpointlari himoyasi (401/403), anime/mavsum/epizod CRUD, URL validatsiyasi, slug/mavsum/epizod takrorlari (409), qidiruv va filtrlar, video havolasi faqat kirganda berilishi, sevimlilar, tarix/progress va resume, bloklangan foydalanuvchi (403), webhook secret, cascade o'chirish.

Albatta muvaffaqiyatli bo'lgan asosiy tekshiruvlar lokalda bajarildi; haqiqiy Telegram tokeni va BotFather sozlamalari sizning hisobingizda takror tekshirilishi kerak.

## Xavfsizlik eslatmalari

- `TELEGRAM_BOT_TOKEN` faqat serverda qoladi; `NEXT_PUBLIC_*` ga maxfiy qiymat qo'ymang.
- `ADMIN_TELEGRAM_IDS` bo'lmasa hech kim admin bo'la olmaydi (xavfsiz standart).
- `ENABLE_DEV_AUTH` production'da `false` bo'lishi shart — kod uni ishlab chiqarish rejimida baribir rad etadi.
- Haqiqiy maxfiy kalitlarni gitga yuklamang: `.env.local` `.gitignore` da.

## Keng tarqalgan muammolar

- **"Telegram orqali kiring" / 401**: ilova Telegram ichidan emas, oddiy brauzerdan ochilgan. Bot menyu tugmasidan oching (yoki lokal dev uchun `ENABLE_DEV_AUTH=true`).
- **Menyu tugmasi yo'q**: BotFather → Menu Button URLni tekshiring yoki `npm run bot:set-menu` ni ishga tushiring. URL https bo'lishi kerak.
- **Video ochilmaydi**: havola `.mp4`/`.m3u8` va https bo'lishi, manba CORS ruxsat berishi kerak. Player'da o'zbekcha xato xabari va "Qayta urinish" tugmasi chiqadi.
- **Bazaga ulanmaydi**: Atlas paroli, `0.0.0.0/0` tarmoq ruxsati va stringdagi baza nomini tekshiring; `/api/health` aniq xabar beradi.
