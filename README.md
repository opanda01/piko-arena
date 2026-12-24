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

## Play Store Paketi

1. Yükleme anahtarını bir kez oluştur ve yedekle (`keytool -genkeypair -v -keystore piko-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`). Anahtarı asla repoya ekleme.
2. GitHub secrets: `UPLOAD_KEYSTORE_BASE64`, `UPLOAD_KEYSTORE_PASS`, `UPLOAD_KEY_ALIAS`, `UPLOAD_KEY_PASS`.
3. Actions → **Android Release Bundle** iş akışını çalıştır; imzalı `.aab` dosyası artifact olarak iner.

## Lisans

Bu proje özel lisans altındadır; tüm hakları saklıdır (`All Rights Reserved`). Ayrıntılar için [LICENSE](LICENSE) dosyasına bakın.
