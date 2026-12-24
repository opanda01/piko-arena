# Piko Arena — Supabase Backend & Auth Kurulumu

Piko Arena **tamamen sunucu otoriteli (Online-only)** kimlik ve ekonomi mimarisi kullanır. Kupa, altın, tema sahipliği, yaş kapısı (`age_bracket`) ve maç sonuçları yalnızca Supabase veritabanı + Edge Function'lar tarafından yazılır.

## 1. Veritabanı Migration'larını Uygula

```bash
supabase db push
```
Sırayla uygulanır:
1. `supabase/migrations/001_initial_schema.sql`
2. `supabase/migrations/002_auth_and_server_authority.sql` (`private` şeması, sıkılaştırılmış RLS, `service_role`-only atomik yardımcılar, `handle_new_user` trigger, `match_ghost_opponent` v2)
3. `supabase/migrations/003_trophy_leaderboard.sql`, `004_unlock_theme_rpc.sql`
4. `supabase/migrations/005_client_errors.sql` (kişisel veri içermeyen hata raporları; 30 günden eskiler yeni rapor geldikçe silinir)
5. `supabase/migrations/006_player_progress.sql` (Kupa Yolu, ustalık, Piko Kutusu, görevler ve kozmetikler; yalnızca `service_role` yazar)
6. `supabase/migrations/007_play_stats.sql` (kimliksiz günlük sayaçlar; sonuçlar için SQL Editor: `select * from play_stats_report;`)

Ardından güvenlik kontrollerini doğrulayın:
```bash
supabase db advisors
```

## 2. Supabase Dashboard Auth Ayarları

* **Authentication → Providers:**
  * **Anonymous Sign-Ins:** Aktif
  * **Google:** Aktif (Web Client ID + Android/iOS ID'leri)
  * **Apple:** Aktif (Services ID + `.p8` key, 6 aylık secret yenileme takvimiyle)
* **Authentication → Settings:**
  * **Enable Manual Linking:** **Aktif** (Misafir → Google/Apple hesap bağlama için zorunlu)
  * **JWT Expiry:** `3600` sn (veya `1800` sn) + **Refresh Token Rotation** açık
  * **Attack Protection (CAPTCHA):** Cloudflare Turnstile aktif (Web anonim kayıt koruması)
* **Authentication → URL Configuration:**
  * Redirect URLs: Production web domain + `pikoarena://auth/callback`

## 3. Edge Function Secrets & Yayınlama

> **ÖNEMLİ (Public Repo Güvenliği):** `SUPABASE_SERVICE_ROLE_KEY`, `APPLE_CLIENT_SECRET` ve `.p8` dosyaları **asla** git reposuna eklenmez.

```bash
# İzin verilen origin listesi (CORS kilidi)
supabase secrets set ALLOWED_ORIGINS="https://your-domain.com"

# iOS App Store hesap silme sırasında Apple token iptali için (opsiyonel ama iOS yayını öncesi zorunlu)
# supabase secrets set APPLE_CLIENT_ID="com.yourcompany.pikoarena"
# supabase secrets set APPLE_CLIENT_SECRET="<jwt-client-secret>"

# Tüm 9 Edge Function'ı yayınla
supabase functions deploy start-run
supabase functions deploy verify-run
supabase functions deploy claim-chest
supabase functions deploy claim-reward
supabase functions deploy unlock-theme
supabase functions deploy resolve-account-conflict
supabase functions deploy delete-account
supabase functions deploy report-client-error
supabase functions deploy count-stat
```

## 4. İstemci `.env` (Yalnızca Public Değerler)

`apps/game/.env` dosyasına sadece public Publishable Key koyun (`service_role` **asla** istemciye konmaz):
```env
VITE_SUPABASE_URL=https://<proje-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<key>
```
