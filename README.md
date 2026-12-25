# Piko Arena

4 slotlu, asenkron PvP (hayalet rakip) mantığına dayalı, aile dostu otomatik savaş oyunu.

## Teknoloji Yığını

- **Çekirdek Motor (`packages/core`)**: Saf TypeScript, deterministik tick tabanlı savaş simülatörü, tahta topolojisi (`1x4` ve `2x2`), ekonomi, birleştirme ve kupa/lig mantığı (DOM/Node bağımsız).
- **Görsel İstemci (`apps/game`)**: Phaser 3 + Vite + TypeScript (Capacitor ile Android/iOS paketlemeye hazır). Arena ve lobi sahneleri kodla çizilir (`src/view/scenery.ts`).
- **Veri ve Denge Araçları (`tools/sheet-import`, `tools/sim-cli`)**: Google Sheets CSV → JSON şema doğrulama ve 10.000 maçlık toplu denge/A-B simülasyon CLI'ı.

## Hızlı Başlangıç

```bash
pnpm install
pnpm dev
```

## Komutlar

```bash
# Denge tablosunu (data/units.csv) JSON'a aktar ve güç bütçesini kontrol et
pnpm import:sheet

# Çekirdek birim testleri ve determinizm hash testi
pnpm test

# ESLint (packages/core izolasyon kuralları dahil)
pnpm lint

# Tüm paketleri derle
pnpm build

# Toplu denge simülasyonları
pnpm sim:matrix
pnpm sim:random
pnpm --filter @piko-arena/sim-cli start -- random-lineups --n 10000 --layout 2x2
pnpm sim:merge-ab
```

## Kuralları değiştirmek

Sunucu her maçı oyuncunun hamlelerinden baştan oynatır, bu yüzden oyunla aynı kuralları bilmek zorundadır. Kuralların sunucu kopyası `supabase/functions/_shared/rules` klasöründedir ve `pnpm build:edge` ile üretilir. Kopya eskiyse CI hata verir.

- **Denge sayıları** (`data/`): tabloyu değiştir, `pnpm import:sheet` ve `pnpm build:edge` çalıştır, `main`'e birleştir. Uygulamayı güncellemeye gerek yoktur; her maç kendi denge verisiyle gelir.
- **Yeni kahraman ya da değişen savaş, dükkân veya birleştirme kodu**: `packages/core/src/run/replay.ts` içindeki `RULES_VERSION` sayısını bir artır, sonra `pnpm build:edge` çalıştır. Eski sürümün dosyası (`rules/1.js` gibi) durduğu sürece uygulamasını güncellemeyen oyuncular eski kurallarla oynamaya devam eder. Yeni sürüm yayıldıktan sonra eski dosyayı silip yeniden üret; o oyunculara "Güncelleme gerekli" ekranı çıkar.

Yüklü uygulamaları bozacak bir değişiklikte `RULES_VERSION` unutulursa `replay.test.ts` hata verir.

## GitHub Actions

| İş akışı | Ne zaman çalışır | Ne yapar |
| --- | --- | --- |
| **CI** | Her PR ve `main` | Gizli bilgi denetimi, lint, testler, derleme, sunucudaki kural kopyasının güncelliği |
| **Server tests** | Sunucu ya da oyun kuralı değişen PR'lar | Gerçek bir Supabase açar, tüm migration'ları uygular ve sunucuya karşı oynar |
| **Deploy server** | `main`'e her gönderim, ya da elle | Testler geçerse migration'ları ve işlevleri canlıya gönderir |
| **Android Bundle (AAB)** | Oyun değişen PR'lar (imzasız deneme), elle (imzalı) | Play Store'a yüklenecek paketi üretir |
| **Android Review APK** | Elle | Telefona doğrudan kurulabilen deneme sürümü |
| **Website** | `site/` klasörü `main`'de değişince, ya da elle | [Gizlilik politikası](https://opanda01.github.io/piko-arena/privacy.html) ve [hesap silme](https://opanda01.github.io/piko-arena/delete-account.html) sayfalarını yayınlar |

### İlk kurulum (bir kez)

1. `gh auth login` ile GitHub'a giriş yap.
2. `node tools/setup-github.mjs` çalıştır. `production` ve `google-play` ortamlarını yalnızca `main` dalına açar, Play yükleme anahtarını oluşturur ve gizli bilgi olarak kaydeder. Anahtarın kopyası `piko-arena-keys` klasöründe kalır; onu yedekle, repoya koyma.
3. Sunucu için Supabase erişim anahtarını ekle: [supabase/README.md](supabase/README.md).

### Play Store paketi almak

Actions → **Android Bundle (AAB)** → **Run workflow** → sürümü yaz (örneğin `1.0.0`). İmzalı `.aab` dosyası çalışmanın sayfasından iner. Sürüm kodu her seferinde kendiliğinden artar.

## Lisans

Bu proje özel lisans altındadır; tüm hakları saklıdır (`All Rights Reserved`). Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.

Yazı tipleri (Baloo 2 ve Nunito) SIL Open Font License 1.1 ile gelir: [OFL.txt](apps/game/public/assets/fonts/OFL.txt).
