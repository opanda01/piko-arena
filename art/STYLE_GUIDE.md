# Piko Arena çizim rehberi

Google Flow (veya başka bir araç) ile çizim üretmek için hazır komutlar. Her komut tek başına yeterlidir: kopyala, yapıştır, üret.

## Nasıl yapılır

1. Komutun yanında bir **referans** yazıyorsa o görseli de ekle. Kahramanlar `apps/game/public/assets/units/` klasöründe.
2. Komutu olduğu gibi yapıştır, 4 seçenek üret, en temizini seç.
3. En yüksek çözünürlükte PNG indir ve yazan **dosya adıyla** `art/incoming/` klasörüne koy.
4. Bana "çizimler hazır" de. Arka planı silme, kırpma, küçültme ve oyuna ekleme bende.

Önce yalnızca `island_meadow` ve `emote_wave` üret. Tarz oturduysa beğendiğin sonucu sonraki komutlara referans olarak ekle, böylece hepsi aynı elden çıkmış gibi durur.

## Tarz kuralları

| Konu | Kural |
| --- | --- |
| Çizgi | Kalın, koyu lacivert dış çizgi (`#1B2436`). Siyah değil. |
| Gölge | İki ton ve tek parlama. Yumuşak bulanık geçiş yok. |
| Işık | Hep sol üstten. |
| Biçim | Tombul ve basit. Telefonda 60 piksele inince bile ne olduğu anlaşılmalı. |
| Renk | Canlı ve doygun. Lacivert zemin üzerinde duracak, soluk renk kaybolur. |
| Arka plan | Tek düz renk (macenta ya da yeşil). Sonradan temiz kesebilmem için şart. |

**Şunlardan biri varsa o sonucu kullanma:** okunmayan yazı, 6 parmak, iki farklı çizgi kalınlığı, referanstan farklı yüz, kenardan taşan parça, arka planda desen.

**Yapma:** Başka bir oyunun adını ya da karakterini komuta yazma. "Clash Royale tarzı" gibi bir ifade hem hak sorunu çıkarır hem mağazada reddedilme sebebi olur.

**Yayından önce:** Kullandığın aracın o günkü şartlarında ticari kullanıma izin verdiğini kontrol et ve sayfanın ekran görüntüsünü sakla.

## 1. Arena adaları (ana sayfa ve mağaza)

Sahanın ortası **boş** kalmalı, kahramanlar oyunda üstüne geliyor. Nehir ve iki köprü her adada aynı yerde olmalı; bu yüzden her adada `art/reference/island_layout.png` dosyasını yerleşim örneği olarak ekle.

### `island_meadow.png`

Oran: **1:1** · Referans: `art/reference/island_layout.png`

```text
A floating island with a small battle arena on top, themed as a sunny meadow. Seen from the front and slightly above, symmetrical. The top is a large flat rectangular field in gentle perspective with a low stone border, divided by a river that runs horizontally across the middle; two short bridges cross the river, one left and one right of the centre. The field itself is completely empty: no characters, no objects. Decorations stand only along the outer edge. Under the field hangs a chunky rock base that tapers downwards, and small waterfalls drop where the river leaves the island. Details: bright green checkered grass, round leafy trees, small flowers, clear blue river, wooden bridges, warm brown rock. Match the camera angle, proportions, field size, river and bridge positions of the layout reference image exactly, but redraw everything with far richer detail. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `island_autumn.png`

Oran: **1:1** · Referans: `art/reference/island_layout.png` ve beğendiğin `island_meadow.png`

```text
A floating island with a small battle arena on top, themed as an autumn grove. Seen from the front and slightly above, symmetrical. The top is a large flat rectangular field in gentle perspective with a low stone border, divided by a river that runs horizontally across the middle; two short bridges cross the river, one left and one right of the centre. The field itself is completely empty: no characters, no objects. Decorations stand only along the outer edge. Under the field hangs a chunky rock base that tapers downwards, and small waterfalls drop where the river leaves the island. Details: golden checkered grass, orange and red round trees, fallen leaves, pumpkins, teal river, wooden bridges, brown rock. Match the camera angle, proportions, field size, river and bridge positions of the layout reference image exactly, but redraw everything with far richer detail. Use the same drawing style as the second reference image. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `island_frost.png`

Oran: **1:1** · Referans: `art/reference/island_layout.png` ve beğendiğin `island_meadow.png`

```text
A floating island with a small battle arena on top, themed as an icy summit. Seen from the front and slightly above, symmetrical. The top is a large flat rectangular field in gentle perspective with a low stone border, divided by a river that runs horizontally across the middle; two short bridges cross the river, one left and one right of the centre. The field itself is completely empty: no characters, no objects. Decorations stand only along the outer edge. Under the field hangs a chunky rock base that tapers downwards, and small waterfalls drop where the river leaves the island. Details: pale snowy checkered ground, snow-covered pine trees, ice crystals, bright blue river, wooden bridges with snow, grey-blue rock with icicles. Match the camera angle, proportions, field size, river and bridge positions of the layout reference image exactly, but redraw everything with far richer detail. Use the same drawing style as the second reference image. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `island_volcano.png`

Oran: **1:1** · Referans: `art/reference/island_layout.png` ve beğendiğin `island_meadow.png`

```text
A floating island with a small battle arena on top, themed as a volcano fortress. Seen from the front and slightly above, symmetrical. The top is a large flat rectangular field in gentle perspective with a low stone border, divided by a river that runs horizontally across the middle; two short bridges cross the river, one left and one right of the centre. The field itself is completely empty: no characters, no objects. Decorations stand only along the outer edge. Under the field hangs a chunky rock base that tapers downwards, and small waterfalls drop where the river leaves the island. Details: dark basalt checkered ground, charred spiky rocks, small lava cracks, glowing orange lava river, dark stone bridges, black-brown rock dripping lava. Match the camera angle, proportions, field size, river and bridge positions of the layout reference image exactly, but redraw everything with far richer detail. Use the same drawing style as the second reference image. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `island_sakura.png`

Oran: **1:1** · Referans: `art/reference/island_layout.png` ve beğendiğin `island_meadow.png`

```text
A floating island with a small battle arena on top, themed as a cherry blossom garden. Seen from the front and slightly above, symmetrical. The top is a large flat rectangular field in gentle perspective with a low stone border, divided by a river that runs horizontally across the middle; two short bridges cross the river, one left and one right of the centre. The field itself is completely empty: no characters, no objects. Decorations stand only along the outer edge. Under the field hangs a chunky rock base that tapers downwards, and small waterfalls drop where the river leaves the island. Details: soft green checkered grass, pink cherry blossom trees, stone lanterns, light blue river with petals, red-brown wooden bridges, warm rock. Match the camera angle, proportions, field size, river and bridge positions of the layout reference image exactly, but redraw everything with far richer detail. Use the same drawing style as the second reference image. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid green (#00FF00) background, nothing touching the image edges, no cast shadow on the background.
```

### `island_galaxy.png`

Oran: **1:1** · Referans: `art/reference/island_layout.png` ve beğendiğin `island_meadow.png`

```text
A floating island with a small battle arena on top, themed as a starlit arena in space. Seen from the front and slightly above, symmetrical. The top is a large flat rectangular field in gentle perspective with a low stone border, divided by a river that runs horizontally across the middle; two short bridges cross the river, one left and one right of the centre. The field itself is completely empty: no characters, no objects. Decorations stand only along the outer edge. Under the field hangs a chunky rock base that tapers downwards, and small waterfalls drop where the river leaves the island. Details: deep violet checkered floor, glowing purple crystals, tiny stars, neon cyan energy river, purple metal bridges, dark violet rock with glowing veins. Match the camera angle, proportions, field size, river and bridge positions of the layout reference image exactly, but redraw everything with far richer detail. Use the same drawing style as the second reference image. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid green (#00FF00) background, nothing touching the image edges, no cast shadow on the background.
```

## 2. İfadeler (12 adet)

Referans kahramanı **mutlaka** ekle. Yazı üretme; "GG", "!!" gibi yazıları oyunda ben ekliyorum.

### `emote_wave.png`

Oran: **1:1** · Referans: `sifaci.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: waving hello with one raised hand and a warm open smile. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_clap.png`

Oran: **1:1** · Referans: `okcu.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: clapping both hands with sparkling, impressed eyes. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_smile.png`

Oran: **1:1** · Referans: `alev_topu.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: laughing out loud with eyes squeezed shut and one tiny tear of joy. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_fire.png`

Oran: **1:1** · Referans: `golge_kedi.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: leaning forward with a fierce confident grin and a clenched fist, small flames around the fist. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid green (#00FF00) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_gg.png`

Oran: **1:1** · Referans: `sovalye.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: giving a respectful thumbs up with a friendly nod. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_wow.png`

Oran: **1:1** · Referans: `buz_buyucusu.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: amazed, with huge round eyes, open mouth and both hands on the cheeks. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_think.png`

Oran: **1:1** · Referans: `kalkanli_baykus.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: thinking, with one wing under the chin, one raised eyebrow and eyes looking up. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_heart.png`

Oran: **1:1** · Referans: `sifaci.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: hugging a big glossy red heart with closed happy eyes. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid green (#00FF00) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_sleep.png`

Oran: **1:1** · Referans: `tas_golem.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: fast asleep with a drooping head and a small snot bubble. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_cry.png`

Oran: **1:1** · Referans: `zehirli_kurbaga.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: crying comically with two big streams of tears and a trembling lip. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_angry.png`

Oran: **1:1** · Referans: `bomba_robot.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: furious, with a red glowing face, steam puffs from both sides and gritted teeth. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid green (#00FF00) background, nothing touching the image edges, no cast shadow on the background.
```

### `emote_crown.png`

Oran: **1:1** · Referans: `keskin_nisanci.png`

```text
The exact same character as in the reference image, shown from the chest up as a game emote sticker: proudly wearing an oversized golden crown, chin up, with a smug smile. Keep the character's face, colours, clothing and proportions identical to the reference. The expression is exaggerated and readable at a very small size. The head fills most of the frame. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

## 3. Piko Kutusu (4 renk)

Kutu dokundukça renk değiştiriyor, bu yüzden dördünün şekli **birebir aynı** olmalı. Önce `box_common` üret, diğerlerinde onu referans ver.

### `box_common.png`

Oran: **1:1** · Referans: yok

```text
A single closed cube-shaped treasure gift box seen from a three-quarter view slightly above, with a thick overlapping lid, rounded corners and one big embossed star on the front. Colour: light steel blue with silver trim. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `box_rare.png`

Oran: **1:1** · Referans: `box_common.png`

```text
A single closed cube-shaped treasure gift box seen from a three-quarter view slightly above, with a thick overlapping lid, rounded corners and one big embossed star on the front. Colour: warm orange with bronze trim. Keep the shape, angle, size and star identical to the reference image; change only the colours and trim. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

### `box_epic.png`

Oran: **1:1** · Referans: `box_common.png`

```text
A single closed cube-shaped treasure gift box seen from a three-quarter view slightly above, with a thick overlapping lid, rounded corners and one big embossed star on the front. Colour: rich violet with purple gem corners. Keep the shape, angle, size and star identical to the reference image; change only the colours and trim. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid green (#00FF00) background, nothing touching the image edges, no cast shadow on the background.
```

### `box_legendary.png`

Oran: **1:1** · Referans: `box_common.png`

```text
A single closed cube-shaped treasure gift box seen from a three-quarter view slightly above, with a thick overlapping lid, rounded corners and one big embossed star on the front. Colour: shining gold with white pearl trim and a faint golden glow. Keep the shape, angle, size and star identical to the reference image; change only the colours and trim. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface. Isolated on a perfectly flat solid magenta (#FF00FF) background, nothing touching the image edges, no cast shadow on the background.
```

## 4. Tanıtım görselleri

Mağaza sayfası ve açılış için. Oyunun adını ben ekliyorum, üstte boş yer kalmalı.

### `keyart_portrait.png`

Oran: **9:16** · Referans: `sovalye.png`, `okcu.png`, `alev_topu.png`, `golge_kedi.png`

```text
Mobile game key art. The four characters from the reference images, kept exactly on model, charge together towards the viewer across a sunny green arena with a blue river and wooden bridges behind them: the armoured knight in front with his shield, the archer and the fireball at his sides, the ninja cat leaping above. Dynamic low camera, big happy energy, a few sparks and leaves. The upper third is calm blue sky with soft clouds and stays empty for a title. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface.
```

### `keyart_wide.png`

Oran: **16:9** · Referans: `sovalye.png`, `okcu.png`, `alev_topu.png`, `golge_kedi.png`

```text
Wide mobile game banner. The four characters from the reference images, kept exactly on model, stand on the right two thirds as a confident team on a floating green arena island: armoured knight, archer, fireball and ninja cat. The left third is calm blue sky with soft clouds and stays empty for a title. Everything important stays away from the edges. Polished mobile game art in a chunky toy-like cartoon style: thick clean dark navy outlines (#1B2436), simple rounded shapes, two-step cel shading with one soft highlight, light from the upper left, saturated friendly colours, crisp edges. No text, no letters, no logo, no watermark, no border, no user interface.
```
