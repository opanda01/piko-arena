# Piko Arena — Supabase Backend & Auth Kurulumu

Piko Arena **tamamen sunucu otoriteli (Online-only)** kimlik ve ekonomi mimarisi kullanır. Kupa, altın, tema sahipliği, yaş kapısı (`age_bracket`) ve maç sonuçları yalnızca Supabase veritabanı + Edge Function'lar tarafından yazılır.

## 1. Sunucuyu yayınlama

Elle bir şey göndermek gerekmez. `supabase/` altında bir değişiklik `main` dalına girince **Deploy server** iş akışı önce sunucu testlerini çalıştırır, hepsi geçerse canlıya gönderir:

1. Eksik migration'lar (`supabase/migrations`)
2. Denge verisi ve botlar (`supabase/seed.sql`, `data/` klasöründen üretilir)
3. Edge Function'lar

Aynı iş akışı Actions sayfasından elle de başlatılabilir.

### Erişim anahtarı (bir kez)

1. [Supabase → Account → Access Tokens](https://supabase.com/dashboard/account/tokens) sayfasında yeni bir anahtar oluştur. Yalnızca bu projeyi seç ve şu izinleri ver:

   | İzin | Yetki |
   | --- | --- |
   | Database | Read and write |
   | Edge Functions | Read and write |
   | Connection pooling | Read only |
   | Project settings | Read only |

2. GitHub'da **Settings → Environments → production → Add environment secret** ile `SUPABASE_ACCESS_TOKEN` adıyla kaydet. Veritabanı şifresi gerekmez.

Anahtar süreli ise bitiş tarihini not et; süresi dolunca iş akışı durur ve yenisi eklenir.

### Migration geçmişi uyuşmuyorsa

İlk yayında "Remote migration versions not found" hatası çıkarsa canlı veritabanı daha önce başka bir yolla kurulmuştur. Hatada yazan sürümler bir kez işaretlenir, sonra iş akışı yeniden çalıştırılır. Migration'lar tekrar çalıştırılmaya uygun yazılmıştır, veri silmezler.

```bash
supabase migration repair <sürüm> --status reverted --remote=<proje-ref>
```

### Yerelde deneme

Docker ve [Supabase CLI](https://supabase.com/docs/guides/local-development) ile:

```bash
supabase start
supabase status -o env    # API_URL, PUBLISHABLE_KEY ve SERVICE_ROLE_KEY değerlerini ortama aktar
pnpm test:server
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

## 3. Edge Function ayarları

> **ÖNEMLİ (Public Repo Güvenliği):** `SUPABASE_SERVICE_ROLE_KEY`, `APPLE_CLIENT_SECRET` ve `.p8` dosyaları **asla** git reposuna eklenmez.

```bash
# İzin verilen web adresleri (CORS kilidi). Telefondaki uygulama için gerekmez.
supabase secrets set ALLOWED_ORIGINS="https://your-domain.com"

# iOS App Store hesap silme sırasında Apple token iptali için (opsiyonel ama iOS yayını öncesi zorunlu)
# supabase secrets set APPLE_CLIENT_ID="com.yourcompany.pikoarena"
# supabase secrets set APPLE_CLIENT_SECRET="<jwt-client-secret>"
```

Oyuncu sayıları için SQL Editor: `select * from play_stats_report;` (kimliksiz günlük sayaçlar). Çökme raporları: `select * from client_errors order by created_at desc;` (30 günden eskiler kendiliğinden silinir).

## 4. İstemci `.env` (Yalnızca Public Değerler)

`apps/game/.env` dosyasına sadece public Publishable Key koyun (`service_role` **asla** istemciye konmaz):
```env
VITE_SUPABASE_URL=https://<proje-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_<key>
```
