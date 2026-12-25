# Piko Arena çizim rehberi

Oyundaki bütün çizimler aynı elden çıkmış gibi durmalı. Yeni bir çizim gerektiğinde bu sayfadaki metinler ve kurallar kullanılır. Şimdiye kadarki 43 çizim Google Flow ile (Nano Banana 3, 2K) yapıldı.

## Yeni çizim nasıl eklenir

1. Komutu yaz: **çizimin kendi metni** + **ortak tarz metni** + **arka plan metni** (hepsi aşağıda).
2. Tabloda yazan referans görseli ekle. Kahramanlar `apps/game/public/assets/units/` klasöründe.
3. En yüksek ücretsiz çözünürlükte indir ve tablodaki **adla** `art/incoming/` klasörüne koy (bu klasör git'e girmez).
4. İçeri al. Arka planı silme, kırpma, küçültme ve doğru klasöre koyma otomatiktir:

```bash
python tools/art-import/import_art.py emote_wave box_rare
python tools/art-import/import_icon.py
```

İkinci komut yalnızca uygulama simgesi ve mağaza görselleri içindir. İkisi de Python ile `numpy` ve `Pillow` ister.

## Tarz kuralları

| Konu | Kural |
| --- | --- |
| Çizgi | Kalın, koyu lacivert dış çizgi (`#1B2436`). Siyah değil. |
| Gölge | İki ton ve tek parlama. Yumuşak bulanık geçiş yok. |
| Işık | Hep sol üstten. |
| Biçim | Tombul ve basit. 48 pikselde bile ne olduğu anlaşılmalı. |
| Renk | Canlı ve doygun. Lacivert zemin üzerinde duracak, soluk renk kaybolur. |

**Şunlardan biri varsa o sonucu kullanma:** yanlış yazı, 6 parmak, iki farklı çizgi kalınlığı, referanstan farklı yüz, kenardan taşan parça, arka planda desen.

**Yapma:** Başka bir oyunun adını ya da karakterini komuta yazma. Hem hak sorunu çıkarır hem mağazada reddedilme sebebi olur.

**Yayından önce:** Aracın o günkü şartlarında ticari kullanıma izin verdiğini kontrol et ve sayfanın ekran görüntüsünü sakla.

## Ortak metinler

Ortak tarz metni (her komutta):

```text
Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface.
```

Arka plan metni (tanıtım görselleri hariç):

```text
Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

Çizimde pembe, mor ya da kırmızı çoksa `green (#00FF00)`, hem kırmızı hem yeşil varsa `blue (#0000FF)` yaz. Arka plan rengi çizimin içinde bulunmamalı.

## Öğrendiklerimiz

- **Aynı şekil gerekiyorsa** (kutu renkleri, açık ve kapalı hâl, adalar) ilk beğenilen çizimi referans ver ve "Keep the shape, angle, size identical to the reference image" yaz.
- **Işık ve duman saydam çizilir**, arka plan rengini içine alır. İçeri alma aracı sandık ışığını ve yanardağ dumanını temizler; başka yerde saydam ışık isteme.
- **Adalara bayrak ve kahraman çizdirme.** Onları oyun, oyuncunun seçimine göre üstüne koyar.
- **Yazıyı çizime koydurma.** Oyun iki dilli. Tek istisna logo.

## 1. Arena adaları

Oran 1:1. Referans: `art/reference/island_layout.png`; meadow dışındakilerde ayrıca `island_meadow`.

```text
A floating island with a small battle arena on top, themed as {TEMA}. Seen from the front and slightly above, symmetrical. The top is a large flat rectangular field in gentle perspective with a low stone border, divided by a river that runs horizontally across the middle; two short bridges cross the river, one left and one right of the centre. The field itself is completely empty: no characters, no objects, no flags. Decorations stand only along the outer edge. Under the field hangs a chunky rock base that tapers downwards, and small waterfalls drop where the river leaves the island. Details: {AYRINTI}. Match the camera angle, proportions, field size, river and bridge positions of the layout reference image exactly, but redraw everything with far richer detail.
```

| Ad | Tema | Ayrıntı |
| --- | --- | --- |
| `island_meadow` | a sunny meadow | bright green checkered grass, round leafy trees, small flowers, clear blue river, wooden bridges, warm brown rock |
| `island_autumn` | an autumn grove | golden checkered grass, orange and red round trees, fallen leaves, teal river, wooden bridges, brown rock |
| `island_frost` | an icy summit | pale snowy checkered ground, snow-covered pine trees, ice crystals, bright blue river, wooden bridges, grey-blue rock with icicles |
| `island_volcano` | a volcano fortress | warm basalt checkered ground, charred trees, small volcanoes, glowing orange lava river, dark stone bridges, black-brown rock dripping lava |
| `island_sakura` | a cherry blossom garden | pale pink checkered ground, pink cherry blossom trees, light blue river with petals, red wooden bridges, warm rock |
| `island_galaxy` | a starlit arena in space | light violet checkered floor, glowing purple crystals and trees, neon cyan energy river, crystal bridges, dark violet rock with glowing veins |

Yeni ada sahayla **birebir** örtüşmeli: içeri aldıktan sonra ana sayfada kahramanların karelerin ortasında durduğuna bak.

## 2. İfadeler

Oran 1:1. Referans: tablodaki kahraman, mutlaka.

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: {İFADE}. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame.
```

| Ad | Kahraman | İfade |
| --- | --- | --- |
| `emote_wave` | `sifaci` | waving hello with one raised hand and a warm open smile |
| `emote_clap` | `okcu` | clapping both hands with sparkling, impressed eyes |
| `emote_smile` | `alev_topu` | laughing out loud with eyes squeezed shut and one tiny tear of joy |
| `emote_fire` | `golge_kedi` | leaning forward with a fierce confident grin and a clenched fist, small flames around the fist |
| `emote_gg` | `sovalye` | giving a respectful thumbs up with a friendly nod |
| `emote_wow` | `buz_buyucusu` | amazed, with huge round eyes, open mouth and both hands on the cheeks |
| `emote_think` | `kalkanli_baykus` | thinking, with one wing under the chin, one raised eyebrow and eyes looking up |
| `emote_heart` | `sifaci` | hugging a big glossy red heart with closed happy eyes |
| `emote_sleep` | `tas_golem` | fast asleep with a drooping head and a small snot bubble |
| `emote_cry` | `zehirli_kurbaga` | crying comically with two big streams of tears and a trembling lip |
| `emote_angry` | `bomba_robot` | furious, with a red glowing face, steam puffs from both sides and gritted teeth |
| `emote_crown` | `keskin_nisanci` | proudly wearing an oversized golden crown, chin up, with a smug smile |

## 3. Kutular, sandıklar, armalar, sikkeler

Oran 1:1. Kapalı ve açık hâl aynı çerçeveye oturur, bu yüzden açık olanı her zaman kapalı çizimden üret.

| Ad | Metin | Referans |
| --- | --- | --- |
| `box_common` | A single closed cube-shaped treasure gift box seen from a three-quarter view slightly above, with a thick overlapping lid, rounded corners and one big embossed star on the front. Colour: light steel blue with silver trim. | yok |
| `box_rare`, `box_epic`, `box_legendary` | Aynı metin; renk: warm orange with bronze trim / rich violet with gold trim and pink gems / shining gold with white pearl trim | `box_common` |
| `box_*_open` | The same box, now open: the lid floats above it, golden light and small stars burst out. | o rengin kapalı kutusu |
| `chest_bronze`, `chest_silver`, `chest_gold` | A closed treasure chest with a round crown emblem as lock. Wood with bronze / blue with silver / red with gold and gems. | `box_common`, sonra `chest_bronze` |
| `chest_*_open` | The same chest, now open and full of gold coins with short rays of golden light. | o sandığın kapalı hâli |
| `league_bronz`, `league_gumus`, `league_altin`, `league_elmas` | A shield-shaped league crest with a crown. Plain bronze / silver with laurel / gold and red with wings / diamond with crystal wings. | bir önceki lig |
| `coins_few`, `coins_many` | Three gold coins with a crown emblem / A heap of the same coins with two small gems. | `chest_gold_open` |

## 4. Logo, simge ve tanıtım

| Ad | Oran | Metin | Referans |
| --- | --- | --- | --- |
| `logo` | 1:1 | Game title logo reading exactly "Piko" and "Arena" on two lines, big chunky letters, gold and white, one shared thick navy outline, small tilted crown on the P. | `coins_few` |
| `icon_fox` | 1:1 | A fox wearing a golden crown with a fierce battle cry, head and shoulders, running out of the bottom edge. | kahramanlar |
| `icon_knight` | 1:1 | Aynı duruşta şövalye. Kullanılmıyor, simge için yedek. | `sovalye` |
| `keyart_portrait` | 9:16 | The four characters from the reference images, kept exactly on model, charge together towards the viewer across a sunny green arena. The upper third is calm sky and stays empty for a title. | `sovalye`, `okcu`, `alev_topu`, `golge_kedi` |
| `keyart_wide` | 16:9 | The same four stand on the right two thirds as a confident team on a floating green island. The left third is calm sky and stays empty for a title. | aynı dördü |

Google Play görselleri `art/store/` klasöründe: 512 piksel simge ve 1024 × 500 tanıtım görseli.
