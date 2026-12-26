/* ============================================================
   Odatlar — Supabase ulanish sozlamalari

   Supabase loyihangizdan oling:
     Supabase Dashboard → Project Settings → API
       • Project URL          → supabaseUrl
       • Publishable key      → supabaseAnonKey
         (eski nomi: anon public key)

   Ikkala qiymat ham bo‘sh qoldirilsa, ilova hisobsiz (faqat shu
   qurilmada) rejimda ishlaydi. Maxfiy kalitlarni ("Secret key" /
   "service_role") bu yerga HECH QACHON yozmang — ular serverda
   qolishi kerak. Publishable/anon kalit ochiq bo‘lishi xavfsiz,
   chunki jadval Row Level Security bilan himoyalangan.
   ============================================================ */
window.ODATLAR_CONFIG = {
  supabaseUrl: 'https://eimakonwskjasnltwhcm.supabase.co',
  supabaseAnonKey: 'sb_publishable__rlMw0PVR_cYCJ-ye4fhDQ_IFHzpP6-'
};
