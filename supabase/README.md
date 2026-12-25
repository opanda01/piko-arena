# Piko Arena — Supabase Backend & Auth Kurulumu

Piko Arena **tamamen sunucu otoriteli (Online-only)** kimlik ve ekonomi mimarisi kullanır. Kupa, altın, tema sahipliği, yaş kapısı (`age_bracket`) ve maç sonuçları yalnızca Supabase veritabanı + Edge Function'lar tarafından yazılır.

## 1. Sunucuyu yayınlama

Elle bir şey göndermek gerekmez. `main` dalına her gönderimde **Deploy server** iş akışı önce sunucu testlerini çalıştırır, hepsi geçerse canlıya gönderir:

1. Eksik migration'lar (`supabase/migrations`)
2. Edge Function'lar; oyun kuralları, denge ve botlar bunların içindedir (`functions/_shared/rules`)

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

### Yerelde deneme

Docker ve [Supabase CLI](https://supabase.com/docs/guides/local-development) ile:

```bash
supabase start
supabase status -o env    # API_URL, PUBLISHABLE_KEY ve SERVICE_ROLE_KEY değerlerini ortama aktar
pnpm test:server
```

## 2. Google ile giriş

Oyuncu telefonun kendi hesap penceresinden Google hesabını seçer. Google oyuna imzalı bir kimlik (ID token) verir, Supabase bunu kendisi doğrular. Tarayıcı, yönlendirme adresi ve **istemci gizli anahtarı (client secret) kullanılmaz**; öyle bir anahtarı hiçbir yere yazma.

Kurulum bir kez yapılır. Bitene kadar oyunda Google düğmesi görünmez, her şey misafir hesabıyla çalışır.

1. **[Google Cloud → Google Auth Platform](https://console.cloud.google.com/auth/overview)**
   * Bir proje aç. **Branding:** uygulama adı `Piko Arena`, destek e-postası, [ana sayfa](https://opanda01.github.io/piko-arena/) ve [gizlilik politikası](https://opanda01.github.io/piko-arena/privacy.html). Ana sayfa olmadan **Publish app** düğmesi açılmaz. **Audience:** External, sonra **Publish app**.
   * **Clients → Create client** ile şunları oluştur:

     | Tür | Paket adı | SHA-1 |
     | --- | --- | --- |
     | Web application | – | – |
     | Android | `com.pikoarena.game.review` | Android Review APK iş akışının özetinde yazar |
     | Android | `com.pikoarena.game` | Play Console → Test and release → App integrity → **App signing key** |
     | Android | `com.pikoarena.game` | Android Bundle (AAB) iş akışının özetinde yazar (yükleme anahtarı) |

2. **Supabase → Authentication → Sign In / Providers**
   * **Google:** aç, **Client IDs** alanına *Web application* istemcisinin kimliğini yaz. Client Secret boş kalır, **Skip nonce checks** kapalı kalır.
   * **Allow manual linking:** açık. Misafirin oyununu Google hesabına bağlamak için gerekir.
   * **Allow anonymous sign-ins:** açık. Misafir hesapları için gerekir.
3. **GitHub → Settings → Secrets and variables → Actions → Variables:** `VITE_GOOGLE_CLIENT_ID` adıyla aynı *Web application* kimliğini ekle. Sonraki Android derlemesinde düğme görünür.

Telefonda hesap seçildikten sonra `[16] Account reauth failed` hatası çıkıyorsa paket adı ile SHA-1 eşleşmiyordur.

iPhone sürümü için aynı eklentinin Swift hali ve Apple ile giriş gerekir; ikisi de henüz yok.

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
VITE_GOOGLE_CLIENT_ID=<web-istemci-kimligi>.apps.googleusercontent.com
```
