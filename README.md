# Odatlar — oylik va yillik odatlar kuzatuvi

O‘zbek tilidagi bepul **ko‘p foydalanuvchili PWA ilova**: ro‘yxatdan o‘ting, odatlaringizni o‘zingizga moslab sozlang, har kuni belgilang va natijalarni foiz hamda grafikda kuzatib boring. Ma’lumotlar **Supabase** hisobingizga sinxronlanadi — Windows va Android’da bir xil ishlaydi, internetsiz ham ochiladi.

## Imkoniyatlar

- **Ro‘yxatdan o‘tish va kirish** (email + parol): har bir foydalanuvchining ma’lumotlari alohida saqlanadi (PostgreSQL Row Level Security bilan himoyalangan). Parolni tiklash ham mavjud.
- **Bulut sinxronizatsiyasi**: bir qurilmada kiritilgan o‘zgarish boshqa qurilmada avtomatik paydo bo‘ladi (oyna faollashganda, internet qaytganda va har 25 soniyada tekshiriladi).
- **Oflayn rejim**: internet bo‘lmasa oxirgi ma’lumot qurilmadagi keshdan ochiladi, o‘zgarishlar internet qaytganda bulutga yuboriladi.
- **Odatlarni sozlash** (“Odatlarni sozlash” tugmasi): har bir foydalanuvchi odatlarni qo‘shishi, nomini o‘zgartirishi, tartibini almashtirishi, kunlarini tanlashi (har kuni yoki Dushanba–Shanba) va o‘chirishi mumkin. 12 ta asl odat — boshlang‘ich namuna.
- **Oylik odatlar sahifasi**:
  - Oyning barcha kunlari uchun katakchalar (checkbox), kunlarni yoqish/o‘chirish (“Kunlarni yoqish yoki o‘chirish”) — o‘chirilgan kunlar hisobga olinmaydi.
  - Kunlik foizlar, rangli ustunlar (≥80% yashil, 50–79% sariq, <50% to‘q sariq), umumiy oy foizi va progress bar.
  - Haftalar 1-hafta (1–7-kun), 2-hafta (8–14-kun) va hokazo tarzda guruhlangan.
  - **Kunlik natija grafigi** (0–125% shkala, silliq chiziq, har bir nuqtada foiz).
  - **Oylik maqsadlar** — 3 ta tahrirlanadigan maqsad.
  - Oldingi/keyingi oy tugmalari va “Bugun” tugmasi.
- **Yillik maqsadlar sahifasi**:
  - 6 ta yo‘nalish kartasi (Jismoniy harakat, Ovqatlanish, Ruhiy salomatlik, Shaxsiy rivojlanish, Munosabatlar, Kasbiy rivojlanish) — har birida 5 tadan checkbox + matn.
  - O‘ng tomonda “Yo‘nalish | Maqsadlar | Kundalik odatlar” jadvali — har bir yo‘nalish uchun 5 tadan yillik maqsad va 5 tadan kundalik odat.
- **Zaxira**: “Zaxira olish” — barcha ma’lumotlarni (odatlar ro‘yxati bilan birga) JSON fayl qilib saqlaydi; “Yuklash” — shu fayldan tiklaydi (mavjud ma’lumot almashtiriladi). Eski bir foydalanuvchili versiyadagi zaxira fayllar ham qabul qilinadi.
- **Offline (PWA)**: service worker va manifest — internet bo‘lmasa ham ochiladi; Chrome/Edge’da “Ilovani o‘rnatish” mumkin.
- Barcha interfeys **o‘zbek tilida**.

## Boshlang‘ich 12 ta odat

| # | Odat | Kunlar |
|---|------|--------|
| 1 | Besh vaqt namoz | Har kuni |
| 2 | Qur’on o‘qish | Har kuni |
| 3 | Qur’on yodlash | Har kuni |
| 4 | Zikr va istig‘for | Har kuni |
| 5 | Kitob o‘qish | Har kuni |
| 6 | Ingliz tili o‘rganish | Har kuni |
| 7 | Jismoniy mashqlar | Dushanba–Shanba |
| 8 | Sartarosh amaliyoti | Dushanba–Shanba |
| 9 | Ertalab tish yuvish | Har kuni |
| 10 | Kechqurun tish yuvish | Har kuni |
| 11 | Kunlik tahlil | Har kuni |
| 12 | Shaxsiy tozalik | Har kuni |

**Yakshanba — dam olish kuni:** “Jismoniy mashqlar” va “Sartarosh amaliyoti” uchun yakshanba katakchalari “–” bilan ko‘rsatiladi, ular kliklanmaydi va oy foiziga hamda grafikka kirmaydi. Har bir odat uchun kunlarni “Odatlarni sozlash” oynasida o‘zgartirish mumkin (kamida bitta odat qolishi shart, ko‘pi bilan 30 ta odat).

## Foizlar qanday hisoblanadi

- **Kunlik foiz** = o‘sha kuni bajarilgan odatlar soni ÷ o‘sha kuni faol (dam olish bo‘lmagan) odatlar soni × 100, butun songa yaxlitlanadi.
- **Oylik umumiy foiz** = oy bo‘yicha bajarilgan barcha belgilar ÷ oy bo‘yicha barcha faol katakchalar × 100, bir xona aniqlikda.
- O‘chirilgan kunlar (kun yonidagi checkbox olib tashlangan) na kunlik, na umumiy foizga qo‘shiladi; grafikda o‘sha kunlar uzilish bilan ko‘rsatiladi.

## Fayllar

```
habit-tracker/
├── index.html              # Sahifa tuzilishi (kirish ekrani, oylik + yillik, odatlar oynasi)
├── styles.css              # Dizayn (to‘q yashil #1a3b28, oq fon, checkbox’lar)
├── app.js                  # Mantiq: holat, foizlar, grafik, saqlash, sinxronizatsiya, import/export
├── config.js               # Supabase manzili va anon kaliti (bo‘sh bo‘lsa — mahalliy rejim)
├── vendor/supabase.js      # Supabase JS kutubxonasi (lokal nusxa, internetsiz ham yuklanadi)
├── supabase/schema.sql     # Supabase uchun jadval, RLS siyosatlari va trigger
├── manifest.webmanifest    # PWA manifest
├── sw.js                   # Service worker (offline kesh)
├── icons/                  # 192px, 512px va maskable ikonkalar
├── serve.py                # Windows uchun kichik localhost server
├── start-windows.bat       # Windows’da bir bosishda ishga tushirish
└── README.md
```

## 1) Supabase’ni sozlash (bulut va hisoblar uchun, bepul)

1. [supabase.com](https://supabase.com) saytida bepul hisob yarating va **New project** tugmasini bosing (nom va parolni o‘zingiz tanlaysiz).
2. Loyiha ochilgach, chap menyudan **SQL Editor → New query** ni tanlang, `supabase/schema.sql` faylining butun mazmunini qo‘yib, **Run** ni bosing. Bu `public.user_data` jadvalini, `updated_at` triggerini va Row Level Security siyosatlarini yaratadi (har kim faqat o‘z yozuvini ko‘ra va o‘zgartira oladi).
3. **Project Settings → API** bo‘limidan **Project URL** va **anon public** kalitini nusxalab, `config.js` fayliga yozing:

   ```js
   window.ODATLAR_CONFIG = {
     supabaseUrl: 'https://sizning-loyihangiz.supabase.co',
     supabaseAnonKey: 'eyJhbGciOi...anon...'
   };
   ```

   > `anon public` kalit faqat RLS yoqilgan bo‘lsa ochiq turishi xavfsiz. **`service_role` kalitini hech qachon `config.js` ga yozmang!**
4. **Authentication → Providers → Email**: ro‘yxatdan o‘tishni darhol faollashtirish uchun **Confirm email** ni o‘chirib qo‘yish tavsiya etiladi (yoqilgan bo‘lsa, foydalanuvchi pochtasiga kelgan havolani bosishi kerak — ilova buni tushuntiradi).
5. Sayt joylashtirilgach, **Authentication → URL Configuration** bo‘limida:
   - **Site URL**: `https://sizning-saytingiz.netlify.app`
   - **Redirect URLs**: `https://sizning-saytingiz.netlify.app/**` (parolni tiklash havolasi shu manzilga qaytadi). Mahalliy sinov uchun `http://127.0.0.1:8765/**` va `http://localhost:8765/**` ni ham qo‘shishingiz mumkin.

### `config.js` bo‘sh bo‘lsa nima bo‘ladi?

Ilova **mahalliy rejimda** ishlaydi: kirish ekrani chiqmaydi, ma’lumotlar faqat shu brauzerda (`localStorage`) saqlanadi. Bu sinov va internetsiz ishlash uchun qulay. Supabase sozlamalari kiritilgach, hisoblar va sinxronizatsiya yoqiladi.

## 2) Windows’da ishga tushirish

**1-usul (tavsiya etiladi) — to‘liq PWA rejimi:**

1. `start-windows.bat` faylini ikki marta bosing.
2. Qora oyna ochiladi va brauzer avtomatik `http://127.0.0.1:8765/` manzilini ochadi (agar Python o‘rnatilgan bo‘lsa).
3. Chrome yoki Edge’da manzil satridagi “O‘rnatish” belgisini yoki yuqoridagi “Ilovani o‘rnatish” tugmasini bosing — ilova alohida oynada ishlaydi.

> `start-windows.bat` ishlamasa: `serve.py` ni `python serve.py` bilan qo‘lda ishga tushirish mumkin. Python bo‘lmasa, bat `index.html` ni to‘g‘ridan-to‘g‘ri brauzerda ochadi — bunda funksiyalar ishlaydi, lekin “O‘rnatish”, offline kesh va Supabase orqali kirish faqat localhost yoki HTTPS’da to‘liq ishlaydi.

## 3) GitHub va Netlify’ga joylashtirish

Repo tayyor: **https://github.com/r1zocoder/odatlar** (barcha fayllar `main` tarmog‘ida).

### Netlify (statik sayt, bepul, HTTPS)

**A usul — GitHub’dan import (tavsiya etiladi):**

1. [app.netlify.com](https://app.netlify.com) da GitHub hisobi bilan kiring.
2. **Add new site → Import an existing project → GitHub** → `r1zocoder/odatlar` repozitoriyasini tanlang.
3. Sozlamalar: **Build command** — bo‘sh qoldiring, **Publish directory** — `.` (nuqta). **Deploy site** ni bosing.
4. 20–40 soniyada `https://<nom>.netlify.app` havolasi paydo bo‘ladi. Endi Supabase’ning **Site URL** va **Redirect URLs** bo‘limiga shu havolani yozing (yuqoridagi 5-band).

**B usul — Netlify Drop:** `https://app.netlify.com/drop` sahifasiga `habit-tracker` papkasini (ichida `index.html` bo‘lgan papkani) sudrab tashlang.

**C usul — buyruq satri:** `npx netlify-cli deploy --prod --dir .` (avval `npx netlify-cli login` yoki `NETLIFY_AUTH_TOKEN` kerak).

Har qanday usulda `config.js` ga Supabase manzili va anon kaliti yozilgan bo‘lishi kerak — aks holda sayt mahalliy rejimda (hisobsiz) ochiladi.

### Android’ga o‘rnatish

1. Telefonda **Chrome**’da sayt havolasini (`https://...netlify.app`) oching va hisobingizga kiring.
2. Chrome menyusi → **“Add to Home screen” / “Install app”** (“Bosh ekranga qo‘shish” / “Ilovani o‘rnatish”).
3. Ilova bosh ekranda ikonka bo‘lib turadi, internetsiz ham ochiladi va internet qaytganda sinxronlanadi.

## Ma’lumotlar qayerda saqlanadi

- **Bulut rejimida** (Supabase sozlangan): har bir foydalanuvchi ma’lumoti `public.user_data` jadvalida bitta JSON hujjat sifatida saqlanadi. RLS tufayli boshqa foydalanuvchilar uni o‘qiy ham, o‘zgartira ham olmaydi. Brauzerda tezkor kesh (`odatlar-cache-v2:<hisob id>`) saqlanadi; chiqishda kesh o‘chiriladi.
- **Sinxronlash mantig‘i**: o‘zgarishdan ~0,7 soniya o‘tgach bulutga yoziladi; oyna faollashganda, internet qaytganda, sahifa yopilayotganda va har 25 soniyada yangilanish tekshiriladi. Bir vaqtda ikki joyda o‘zgartirilsa, oxirgi saqlangan to‘liq hujjat ustunlik qiladi.
- **Oflayn**: internet yo‘qligida o‘zgarishlar qurilmada saqlanadi va internet qaytganda avtomatik yuboriladi.
- **Mahalliy rejimda**: ma’lumotlar `localStorage` (`odatlar-tracker-v2`) da saqlanadi. Eski `odatlar-tracker-v1` ma’lumoti birinchi ochilishda avtomatik yangi formatga o‘tkaziladi. Hisobga birinchi kirishda mahalliy ma’lumot bo‘sh hisobga ko‘chiriladi.
- Brauzer xotirasini tozalash keshni o‘chiradi, lekin hisob ma’lumotlari bulutda qoladi. Vaqti-vaqti bilan “Zaxira olish” orqali JSON nusxa olib turish tavsiya etiladi.

### Ma’lumot modeli (v2, qisqacha)

```json
{
  "version": 2,
  "habits": [{ "id": "namoz", "name": "Besh vaqt namoz", "days": [0, 1, 2, 3, 4, 5, 6] }],
  "months": {
    "2026-12": {
      "inactive": { "9": true },
      "checks": { "2026-12-01": { "namoz": 1 } },
      "goals": ["Kitob o‘qish", "", ""]
    }
  },
  "yearly": {
    "2026": {
      "cards": { "harakat": [{ "done": false, "text": "" }] },
      "table": { "harakat": { "goals": [], "habits": [] } }
    }
  }
}
```

`days`: 0 = Dushanba, 1 = Seshanba, …, 6 = Yakshanba.

## Eslatmalar

- “Zaxira olish” tugmasi `odatlar-zaxira-YYYY-MM-DD.json` faylini yuklab oladi.
- “Yuklash” mavjud ma’lumotlarni (odatlar ro‘yxati bilan birga) fayldagiga **almashtiradi** — avvalgi holatni saqlab qolmoqchi bo‘lsangiz, oldin zaxira oling.
- Odat o‘chirilsa, uning barcha oylardagi belgilari ham o‘chadi (tasdiqlash so‘raladi).
- Oylik maqsadlar maydonlari bo‘sh bo‘lsa, namuna matnlar xira ko‘rinadi; bosib yozsangiz, saqlanadi. Xuddi shu yillik maqsadlar uchun ham.
- Checkbox’larni klaviatura bilan ham boshqarish mumkin (`Tab` + `Space`), modal oynani `Escape` bilan yopish mumkin.
