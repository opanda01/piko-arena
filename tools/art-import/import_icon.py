"""Builds every app icon and launch picture from art/incoming/icon_fox.jpg.

    python tools/art-import/import_icon.py

Writes the Android launcher icons, the iOS icon and launch image and the web icon, and for
the store page (art/store) the 512 px icon and the 1024 x 500 feature graphic, which also
needs keyart_wide.jpg and the imported logo. The blue backdrop of the Android icon is a vector
(drawable/ic_launcher_background.xml); the same backdrop is painted here for the others.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from cutout import cut_out, resize

ROOT = Path(__file__).resolve().parents[2]
RES = ROOT / "apps/game/android/app/src/main/res"
IOS = ROOT / "apps/game/ios/App/App/Assets.xcassets"
STORE = ROOT / "art/store"
DENSITIES = {"mdpi": 1, "hdpi": 1.5, "xhdpi": 2, "xxhdpi": 3, "xxxhdpi": 4}

INNER, OUTER = (88, 190, 255), (20, 74, 176)  # same colours as the vector backdrop
LAUNCH_BLUE = (31, 79, 148)  # @color/launch


def backdrop(size: int) -> Image.Image:
    """Bright centre with 9 light rays."""
    side = size * 2
    y, x = np.mgrid[0:side, 0:side].astype(np.float32)
    dx, dy = x - side / 2, y - side * 0.55
    far = np.clip(np.hypot(dx, dy) / (side * 0.75), 0, 1)
    ray = np.floor((np.arctan2(dy, dx) / np.pi + 1) * 9) % 2 == 0
    colour = np.array(INNER) * (1 - far[..., None]) + np.array(OUTER) * far[..., None]
    colour += (ray * 0.16 * (1 - far))[..., None] * 255
    return Image.fromarray(colour.clip(0, 255).astype(np.uint8)).resize((size, size), Image.Resampling.LANCZOS)


def scaled(fox: Image.Image, size: int) -> Image.Image:
    return resize(fox, (size, size), (0, 0, fox.width, fox.height))


def full_icon(fox: Image.Image, size: int) -> Image.Image:
    icon = backdrop(size).convert("RGBA")
    icon.alpha_composite(scaled(fox, size))
    return icon.convert("RGB")


def android_foreground(fox: Image.Image, size: int) -> Image.Image:
    """Launchers show the middle 72 of 108 units and move the layer a little, so the jacket is
    carried on to the lower edge."""
    fox_size, foot = round(size * 70 / 108), round(size * 92 / 108)
    layer = Image.new("RGBA", (size, size))
    figure = scaled(fox, fox_size)
    x = (size - fox_size) // 2
    layer.paste(figure, (x, foot - fox_size))
    hem = figure.crop((0, fox_size - 2, fox_size, fox_size - 1)).resize((fox_size, size - foot + 1))
    layer.paste(hem, (x, foot - 1))
    return layer


def rounded(icon: Image.Image, radius: float) -> Image.Image:
    mask = Image.new("L", (icon.width * 4, icon.height * 4))
    ImageDraw.Draw(mask).rounded_rectangle((0, 0, mask.width - 1, mask.height - 1), mask.width * radius, fill=255)
    out = icon.convert("RGBA")
    out.putalpha(mask.resize(icon.size, Image.Resampling.LANCZOS))
    return out


def feature_graphic() -> Image.Image:
    """Key art with the logo in the empty sky on its left."""
    art = Image.open(ROOT / "art/incoming/keyart_wide.jpg").convert("RGB")
    height = round(art.width * 500 / 1024)
    top = round((art.height - height) * 0.45)
    art = art.crop((0, top, art.width, top + height)).resize((1024, 500), Image.Resampling.LANCZOS)
    logo = Image.open(ROOT / "apps/game/public/assets/logo.webp").convert("RGBA")
    logo = scaled_to_width(logo, 372)
    art.paste(logo, (34, 46), logo)
    return art


def scaled_to_width(image: Image.Image, width: int) -> Image.Image:
    size = (width, round(image.height * width / image.width))
    return resize(image, size, (0, 0, image.width, image.height))


def main() -> None:
    fox = cut_out(Image.open(ROOT / "art/incoming/icon_fox.jpg"))
    for density, scale in DENSITIES.items():
        folder = RES / f"mipmap-{density}"
        android_foreground(fox, round(108 * scale)).save(folder / "ic_launcher_foreground.png", optimize=True)
        icon = full_icon(fox, round(48 * scale))
        rounded(icon, 0.22).save(folder / "ic_launcher.png", optimize=True)
        rounded(icon, 0.5).save(folder / "ic_launcher_round.png", optimize=True)

    full_icon(fox, 1024).save(IOS / "AppIcon.appiconset/AppIcon-512@2x.png", optimize=True)
    launch = Image.new("RGB", (1366, 1366), LAUNCH_BLUE)
    badge = rounded(full_icon(fox, 300), 0.22)
    launch.paste(badge, (533, 533), badge)
    for name in ("", "-1", "-2"):
        launch.save(IOS / f"Splash.imageset/splash-2732x2732{name}.png", optimize=True)

    rounded(full_icon(fox, 192), 0.22).save(ROOT / "apps/game/public/assets/icon.webp", quality=88, method=6)
    STORE.mkdir(exist_ok=True)
    full_icon(fox, 512).save(STORE / "icon-512.png", optimize=True)
    feature_graphic().save(STORE / "feature-1024x500.png", optimize=True)


if __name__ == "__main__":
    main()
