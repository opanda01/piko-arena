# Piko Arena — Oyun İçi Satın Alım (IAP) ve Monetizasyon Planı

> **Temel İlke:** %100 Adil Rekabet (**Sıfır Pay-to-Win**) & Çocuk Dostu (COPPA / GDPR-K / Google Play Families Policy uyumlu). Hiçbir satın alım savaş gücü, ekstra can, yüksek hasar veya eşleştirme avantajı vermez.

---

## 1. Ürün Kataloğu & SKU Planı

### A. Kozmetik Sikke Paketleri (Consumable)
Temalar, 3D kahraman kostümleri, kaide efektleri ve ifadeler için ortak kozmetik para birimi. Oyuncular maç sandıklarından ücretsiz de sikke kazanır; satın alım yalnızca kozmetik açılımını hızlandırır.

| SKU ID | Ürün Adı | İçerik | Önerilen Fiyat (TR) | Önerilen Fiyat (USD) |
| :--- | :--- | :--- | :--- | :--- |
| `piko_coins_250` | Küçük Sikke Kesesi | 250 Sikke | ₺39,99 | $0.99 |
| `piko_coins_700` | Orta Sikke Sandığı | 700 Sikke (+%12 bonus) | ₺99,99 | $2.49 |
| `piko_coins_1600` | Büyük Sikke Hazinesi | 1.600 Sikke (+%28 bonus) | ₺199,99 | $4.99 |
| `piko_coins_3500` | Kraliyet Sikke Kasası | 3.500 Sikke (+%40 bonus) | ₺349,99 | $9.99 |

### B. Başlangıç Paketi (Non-Consumable — Hesap Başına 1 Kez)
| SKU ID | Ürün Adı | İçerik | Önerilen Fiyat (TR) | Önerilen Fiyat (USD) |
| :--- | :--- | :--- | :--- | :--- |
| `piko_starter_pack` | Arena Başlangıç Paketi | 1 Arena Teması (`autumn`) + 500 Sikke + 1 Özel Emote | ₺59,99 | $1.99 |

### C. Sezon Bileti — Piko Pass (Sadece Kozmetik, 30 Günlük)
| SKU ID | Ürün Adı | İçerik | Önerilen Fiyat (TR) | Önerilen Fiyat (USD) |
| :--- | :--- | :--- | :--- | :--- |
| `piko_season_pass` | Piko Pass (Kozmetik Sezon) | 30 günlük kupa/maç görevleriyle: 1 Özel 3D Kahraman Kostümü + 1 Özel Arena Teması + 2 Animasyonlu Emote + Altın Kürsü Çerçevesi | ₺99,99 | $2.99 |

### D. Savaş İfadesi (Emote) Paketleri
| SKU ID | Ürün Adı | İçerik | Önerilen Fiyat (TR) | Önerilen Fiyat (USD) |
| :--- | :--- | :--- | :--- | :--- |
| `piko_emotes_pack_1` | Şampiyon İfadeleri (4'lü) | Sesli & animasyonlu 4 güvenli savaş ifadesi (Taç, Şaşkın, Alkış, Yıldırım) | ₺49,99 / 250 Sikke | $1.49 |

### E. Sikke ile Açılan Kozmetikler (Oyun İçi Mağaza)
- **Arena Temaları:** `meadow` (Ücretsiz), `autumn` (180), `frost` (360), `volcano` (450), `sakura` (520), `galaxy` (680)
- **3D Kahraman Kostümleri (Skinler):** *Altın Şövalye, Siber Taş Golem, Ejderha Alev Topu, Ninja Gölge Kedi* (300–600 Sikke; farklı 3D görünüm + özel saldırı efekt rengi)
- **3D Kaide & Zafer Efektleri:** Lobi 3D kaide halkaları (Alev, Yıldız Tozu, Buz Kristali) ve maç sonu zafer konfetisi/havai fişekleri (200–400 Sikke)

---

## 2. Çocuk Güvenliği & Mağaza Politikaları (Play Store / App Store)

1. **13 Yaş Altı Modu (`age_bracket = 'under_13'`):**
   - Agresif zamanlayıcı ("Son 5 dk!"), FOMO pop-up'ı veya rastgele ganimet kutusu (lootbox) satışı **kesinlikle yoktur**. Tüm ürünlerin içeriği ve fiyatı satın alma öncesi şeffafça gösterilir.
   - Gerçek parayla satın alma ekranına girmeden önce **Ebeveyn Kapısı (Parental Gate)** (ör. basit çarpma/doğrulama) gösterilir.
2. **Sıfır Pay-to-Win Garantisi:**
   - Savaş simülatörü (`packages/core`) hiçbir kozmetik veya satın alım alanını okumaz; kozmetikler yalnızca görsel/ses katmanında çalışır.

---

## 3. Teknik Uygulama Mimarisi (Sunucu Yetkili)

1. **İstemci (Capacitor):**
   - Android: **Google Play Billing Library** (Capacitor IAP eklentisi, ör. RevenueCat veya `@capgo/native-purchases`)
   - iOS: **Apple StoreKit 2**
2. **Sunucu Doğrulama (`supabase/functions/verify-purchase`):**
   - İstemci satın alma token'ını/makbuzunu Edge Function'a gönderir.
   - Sunucu Google Play Developer API / App Store Server API ile makbuzu doğrular.
   - `public.purchase_receipts` tablosunda `transaction_id` benzersiz (idempotent) kontrolü yapılır — aynı makbuz iki kez işlenemez.
   - Atomik `FOR UPDATE` RPC ile `public.profiles.coins` veya `unlocked_*` güncellenir.
3. **Geri Yükleme (Restore Purchases):**
   - Ayarlar → Hesap ekranında non-consumable ürünler için **"Satın Alımları Geri Yükle"** butonu bulunur (App Store zorunlu kuralı).
