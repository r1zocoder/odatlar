# Odatlar — oylik va yillik odatlar kuzatuvi

O‘zbek tilidagi bepul **ko‘p foydalanuvchili PWA ilova**: ro‘yxatdan o‘ting, odatlaringizni o‘zingizga moslab sozlang, har kuni belgilang va natijalarni foiz hamda grafikda kuzatib boring. Ma’lumotlar **Supabase** hisobingizga sinxronlanadi — Windows va Android’da bir xil ishlaydi, internetsiz ham ochiladi.

- **Jonli sayt:** https://odatlar-uz.netlify.app
- **Manba kodi (GitHub):** https://github.com/r1zocoder/odatlar

## Imkoniyatlar

- **Ro‘yxatdan o‘tish va kirish** (email + parol): har bir foydalanuvchining ma’lumotlari alohida saqlanadi (PostgreSQL Row Level Security bilan himoyalangan). Parolni tiklash ham mavjud.
- **Bulut sinxronizatsiyasi**: bir qurilmada kiritilgan o‘zgarish boshqa qurilmada avtomatik paydo bo‘ladi (oyna faollashganda, internet qaytganda va har 25 soniyada tekshiriladi).
- **Oflayn rejim**: internet bo‘lmasa oxirgi ma’lumot qurilmadagi keshdan ochiladi, o‘zgarishlar internet qaytganda bulutga yuboriladi.
- **Odatlarni sozlash**: “Sozlash” tugmasi oylik jadvalning chap ustunida — “Odatlar” sarlavhasi yonida, “+ Yangi odat” tugmasi esa odat nomlari ro‘yxati tagida joylashgan. Har bir foydalanuvchi odatlarni o‘zi qo‘shadi, nomini o‘zgartiradi, tartibini almashtiradi, kunlarini tanlaydi (har kuni yoki Dushanba–Shanba) va o‘chirishi mumkin. **Yangi hisob butunlay bo‘sh boshlanadi — tayyor odatlar avtomatik qo‘shilmaydi.**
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

## Odatlar qanday qo‘shiladi

Yangi hisob **bo‘sh boshlanadi**: ilova 12 ta tayyor odatni avtomatik yuklamaydi. O‘rniga bo‘sh sahifada “Hali odatlaringiz yo‘q” oynasi va **“+ Birinchi odatni qo‘shish”** tugmasi ko‘rinadi.

- Odat qo‘shish uchun “+ Birinchi odatni qo‘shish”, “Odatlar” sarlavhasi yonidagi **“Sozlash”** yoki ro‘yxat tagidagi **“+ Yangi odat”** tugmasini bosing, nomini yozing va kunlarini tanlang.
- Har bir odat uchun **Har kuni** yoki **Dushanba–Shanba (Yakshanba dam)** rejimini tanlash mumkin; mavjud odatlarni “Sozlash” oynasida yuqoriga/pastga surish, qayta nomlash va o‘chirish mumkin.
- Odatlar soni **0 tadan 30 tagacha** bo‘lishi mumkin — barcha odatlarni o‘chirib, bo‘sh ro‘yxatni saqlash ham mumkin.
- **Yakshanba — dam olish kuni:** Dushanba–Shanba rejimidagi odatlar uchun yakshanba katakchalari “–” bilan ko‘rsatiladi, ular kliklanmaydi va oy foiziga hamda grafikka kirmaydi.
- Eski (v1) mahalliy ma’lumotlar avtomatik ko‘chirilganda, avvalgi 12 ta standart odat nomlari saqlanib qoladi — bu faqat eski foydalanuvchilar uchun.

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
3. **Project Settings → API** bo‘limidan **Project URL** va **Publishable key** (eski nomi **anon public**) kalitini nusxalab, `config.js` fayliga yozing:

   ```js
   window.ODATLAR_CONFIG = {
     supabaseUrl: 'https://sizning-loyihangiz.supabase.co',
     supabaseAnonKey: 'sb_publishable_...'
   };
   ```

   > Publishable/anon kalit faqat RLS yoqilgan bo‘lsa ochiq turishi xavfsiz. **Secret key / `service_role` kalitini hech qachon `config.js` ga yozmang** — u RLS ni chetlab o‘tadi!
4. **Authentication → Sign In / Providers → Email**:
   - **Enable Email provider** — **ON** (majburiy);
   - **Confirm email** — **OFF** (bepul loyihada o‘rnatilgan SMTP begona manzillarga xat yubora olmaydi; o‘chirilmasa ro‘yxatdan o‘tish `email rate limit exceeded` xatosi bilan tugaydi). Agar tasdiqlashni yoqmoqchi bo‘lsangiz, avval o‘z SMTP serveringizni sozlashingiz kerak.
5. **Authentication → URL Configuration** bo‘limida:
   - **Site URL**: `https://odatlar-uz.netlify.app`
   - **Redirect URLs**: `https://odatlar-uz.netlify.app/**` (parolni tiklash havolasi shu manzilga qaytadi). Mahalliy sinov uchun `http://127.0.0.1:8765/**` va `http://localhost:8765/**` ni ham qo‘shishingiz mumkin.

### `config.js` bo‘sh bo‘lsa nima bo‘ladi?

Ilova **mahalliy rejimda** ishlaydi: kirish ekrani chiqmaydi, ma’lumotlar faqat shu brauzerda (`localStorage`) saqlanadi. Bu sinov va internetsiz ishlash uchun qulay. Supabase sozlamalari kiritilgach, hisoblar va sinxronizatsiya yoqiladi.

## 2) Windows’da ishga tushirish

**1-usul (tavsiya etiladi) — to‘liq PWA rejimi:**

1. `start-windows.bat` faylini ikki marta bosing.
2. Qora oyna ochiladi va brauzer avtomatik `http://127.0.0.1:8765/` manzilini ochadi (agar Python o‘rnatilgan bo‘lsa).
3. Chrome yoki Edge’da manzil satridagi “O‘rnatish” belgisini yoki yuqoridagi “Ilovani o‘rnatish” tugmasini bosing — ilova alohida oynada ishlaydi.

> `start-windows.bat` ishlamasa: `serve.py` ni `python serve.py` bilan qo‘lda ishga tushirish mumkin. Python bo‘lmasa, bat `index.html` ni to‘g‘ridan-to‘g‘ri brauzerda ochadi — bunda funksiyalar ishlaydi, lekin “O‘rnatish”, offline kesh va Supabase orqali kirish faqat localhost yoki HTTPS’da to‘liq ishlaydi.

## 3) GitHub va Netlify’ga joylashtirish

- **Repo:** https://github.com/r1zocoder/odatlar (barcha fayllar `main` tarmog‘ida)
- **Jonli sayt:** https://odatlar-uz.netlify.app (Netlify loyihasi: `odatlar-uz`, `ri2008zoxs` jamoasi)

### Kod yangilangach qayta joylashtirish

```bash
cd habit-tracker
npx netlify-cli deploy --prod --dir . --no-build --site odatlar-uz --message "yangilanish"
```

(Agar CLI hisobga kirmagan bo‘lsa: `npx netlify-cli login`.)

### GitHub’dan avtomatik deploy (ixtiyoriy)

1. [app.netlify.com](https://app.netlify.com) → loyiha → **Project configuration → Build & deploy → Link repository** → `r1zocoder/odatlar`, `main` tarmog‘i.
2. **Build command** — bo‘sh, **Publish directory** — `.` (nuqta).
3. Endi `main` tarmog‘iga har push qilinganda sayt o‘zi yangilanadi.

### Muhim eslatmalar

- `config.js` da Supabase URL va **publishable** kalit bo‘lishi shart — bo‘sh bo‘lsa sayt hisobsiz (mahalliy) rejimda ochiladi.
- Netlify’da loyiha **Access control / SSO login** bilan himoyalangan bo‘lsa, ochiq foydalanuvchilar 401 oladi. Loyiha sozlamalarida himoyani o‘chirib qo‘yish kerak (bizning loyihada o‘chirilgan, sayt hammaga ochiq).
- Maxfiy kalitlar (Supabase secret key, Netlify token) hech qachon repoga yoki `config.js` ga yozilmasin.

### Android’ga o‘rnatish

1. Telefonda **Chrome**’da sayt havolasini (`https://odatlar-uz.netlify.app`) oching va hisobingizga kiring.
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
  "habits": [{ "id": "h_a1b2c3d4e5f6", "name": "Kitob o‘qish", "days": [0, 1, 2, 3, 4, 5, 6] }],
  "months": {
    "2026-12": {
      "inactive": { "9": true },
      "checks": { "2026-12-01": { "h_a1b2c3d4e5f6": 1 } },
      "goals": ["4 ta kitob o‘qish", "", ""]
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
