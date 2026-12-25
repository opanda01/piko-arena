"""Turns the raw drawings in art/incoming/ into the pictures the game ships.

    python tools/art-import/import_art.py            # everything in art/incoming/
    python tools/art-import/import_art.py emote_gg   # only the named ones

Needs Pillow and numpy. File names and prompts are described in art/STYLE_GUIDE.md.
"""

import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

from cutout import cut_out, resize

ROOT = Path(__file__).resolve().parents[2]
INCOMING = ROOT / "art" / "incoming"
ASSETS = ROOT / "apps" / "game" / "public" / "assets"

ISLAND_SIZE = (1080, 900)  # same frame as view/island.ts
ISLAND_TOP = 90 / 1080  # the layout reference holds that frame in the middle of a square
# Boxes and chests share one frame, so they swap without a jump. The opened ones are taller and
# wider: same scale and same foot, but 1.25 times the frame (see .reveal-container in celebrate.css).
CLOSED_SIZE, CLOSED_FRAME = 480, (331, 345, 1717, 1731)
OPEN_SIZE, OPEN_FRAME = 600, (158, -1, 1890, 1731)


def save(image: Image.Image, folder: str, name: str, quality: int) -> str:
    target = ASSETS / folder / f"{name}.webp"
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, quality=quality, method=6, alpha_quality=95)
    return f"{target.relative_to(ROOT)} {image.width}x{image.height} {target.stat().st_size // 1024} KB"


def framed(image: Image.Image, frame: tuple[float, float, float, float], size: int) -> Image.Image:
    """Crops to a square frame, which may reach past the drawing, and scales it."""
    pad = max(0, int(max(-frame[0], -frame[1], frame[2] - image.width, frame[3] - image.height)) + 1)
    sheet = Image.new("RGBA", (image.width + 2 * pad, image.height + 2 * pad))
    sheet.paste(image, (pad, pad))
    left, top, right, bottom = (edge + pad for edge in frame)
    return resize(sheet, (size, size), (left, top, right, bottom))


def fitted(image: Image.Image, size: int) -> Image.Image:
    """The drawing in the middle of a square that just holds it."""
    left, top, right, bottom = image.getbbox()
    half = max(right - left, bottom - top) * 0.52
    x, y = (left + right) / 2, (top + bottom) / 2
    return framed(image, (x - half, y - half, x + half, y + half), size)


def clear_smoke(image: Image.Image) -> Image.Image:
    """The volcanoes' smoke is grey and see-through; the magenta in it tells how much."""
    a = np.array(image, np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    tint = np.clip((r + b) / 2 - g, 0, 255)
    high_up = np.arange(image.height)[:, None] < image.height * 0.21
    smoke = high_up & (tint > 4) & (np.abs(r - b) < 40) & (np.minimum(r, b) > 110)
    cover = 1 - tint / 255
    grey = np.clip(g / np.maximum(cover, 0.05), 0, 255)
    # Smoke is always light, anything darker is a leftover of the cut
    a[smoke] = np.stack([grey, grey, grey, a[..., 3] * cover * (grey > 150)], axis=2)[smoke]
    return Image.fromarray(a.round().astype(np.uint8), "RGBA")


def import_island(source: Path, theme: str) -> str:
    cut = cut_out(Image.open(source))
    if theme == "volcano":
        cut = clear_smoke(cut)
    top = ISLAND_TOP * cut.height
    return save(resize(cut, ISLAND_SIZE, (0, top, cut.width, cut.height - top)), "islands", theme, 84)


def round_off_bottom(image: Image.Image) -> Image.Image:
    """A figure that runs into the lower edge gets the same curved base as the other emotes."""
    left, _, right, bottom = image.getbbox()
    if bottom < image.height:
        return image
    a = np.array(image)
    x = np.linspace(-1, 1, right - left)
    depth = (1 - np.sqrt(np.clip(1 - (x * 0.96) ** 2, 0, 1))) * (right - left) * 0.32
    rows = np.arange(image.height)[:, None]
    a[:, left:right, 3] = np.where(rows < bottom - depth[None], a[:, left:right, 3], 0)
    return Image.fromarray(a, "RGBA")


def import_emote(source: Path, name: str) -> str:
    return save(fitted(round_off_bottom(cut_out(Image.open(source))), 288), "emotes", f"emote_{name}", 88)


def clear_light(image: Image.Image, key: tuple[int, int, int]) -> Image.Image:
    """Golden light is drawn see-through. Takes the key colour out of it and makes it see-through again."""
    a = np.array(image, np.float32)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    bright = a[..., :3].max(2) > 130  # leaves the dark outlines alone
    if key[1] > 128:  # green; turquoise gems are green and blue
        lean, cover = np.where(b < g * 0.8, g - r, 0), r / 252
    elif key[0] < 128:  # blue
        lean, cover = b - np.maximum(r, g), r / 252
    else:  # magenta
        lean, cover = np.minimum(r, b) - g, g / 228
    tinted = np.where(bright, np.clip((lean - 6) / 20, 0, 1), 0)
    cover = np.clip(1 - tinted * (1 - np.clip(cover, 0, 1)), 0.02, 1)[..., None]
    a[..., :3] = np.clip((a[..., :3] - (1 - cover) * np.array(key, np.float32)) / cover, 0, 255)
    a[..., 3:] *= cover
    return Image.fromarray(a.round().astype(np.uint8), "RGBA")


def import_container(source: Path, name: str, folder: str) -> str:
    raw = Image.open(source).convert("RGB")
    cut = cut_out(raw)
    if not name.endswith("_open"):
        return save(framed(cut, CLOSED_FRAME, CLOSED_SIZE), folder, name, 86)
    return save(framed(clear_light(cut, raw.getpixel((8, 8))), OPEN_FRAME, OPEN_SIZE), folder, name, 86)


def import_box(source: Path, name: str) -> str:
    return import_container(source, name, "boxes")


def import_chest(source: Path, name: str) -> str:
    return import_container(source, name, "chests")


def import_league(source: Path, name: str) -> str:
    return save(fitted(cut_out(Image.open(source)), 480), "leagues", name, 86)


def import_coins(source: Path, name: str) -> str:
    return save(fitted(cut_out(Image.open(source)), 320), "coins", name, 86)


def import_logo(source: Path, _: str) -> str:
    cut = cut_out(Image.open(source))
    left, top, right, bottom = cut.getbbox()
    size = (900, round(900 * (bottom - top) / (right - left)))
    return save(resize(cut, size, (left, top, right, bottom)), "", "logo", 88)


def import_keyart(source: Path, name: str) -> str:
    if name != "portrait":
        return f"skipped {source.name}: only used by import_icon.py"
    picture = Image.open(source).convert("RGB").resize((1080, 1920), Image.Resampling.LANCZOS)
    return save(picture, "keyart", name, 80)


KINDS = {
    "island": import_island,
    "emote": import_emote,
    "box": import_box,
    "chest": import_chest,
    "league": import_league,
    "coins": import_coins,
    "logo": import_logo,
    "keyart": import_keyart,
}


def import_file(source: Path) -> str:
    kind, _, rest = source.stem.partition("_")
    if kind not in KINDS:
        return f"skipped {source.name}: unknown kind"
    return KINDS[kind](source, rest)


def main() -> None:
    wanted = set(sys.argv[1:])
    files = [f for f in sorted(INCOMING.glob("*.*")) if not wanted or f.stem in wanted]
    with ProcessPoolExecutor(max_workers=4) as pool:
        for line in pool.map(import_file, files):
            print(line)


if __name__ == "__main__":
    main()
