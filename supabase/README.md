# Piko Arena — Supabase Backend Kurulumu

Oyun, `.env` dosyasında Supabase anahtarları **yokken** otomatik olarak çevrimdışı/yerel 40 bot modunda çalışır. Canlı asenkron PvP'yi açmak için 3 adım yeterlidir:

1. **Veritabanı şemasını yükle:**
   `supabase/migrations/001_initial_schema.sql` dosyasını Supabase SQL Editor'da çalıştır (veya `supabase db push`).
2. **Anonim Girişi aç:**
   Supabase Dashboard → *Authentication → Providers → Anonymous Sign-Ins* seçeneğini aktif et.
3. **Edge Function'ı yayınla ve `.env` ekle:**
   ```bash
   supabase functions deploy verify-run
   ```
   Ardından `apps/game/.env` dosyasına sadece anonim (public) değerleri koy (`service_role` anahtarını **asla** istemciye koyma):
   ```env
   VITE_SUPABASE_URL=https://<proje-id>.supabase.co
   VITE_SUPABASE_ANON_KEY=<anon-key>
   ```
