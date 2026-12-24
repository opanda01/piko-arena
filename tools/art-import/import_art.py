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
EMOTE_SIZE = 288
BOX_SIZE = 480
BOX_FRAME = (330, 345, 1716, 1731)  # one frame for all four, so they swap without a jump


def save(image: Image.Image, folder: str, name: str, quality: int) -> str:
    target = ASSETS / folder / f"{name}.webp"
    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target, quality=quality, method=6, alpha_quality=95)
    return f"{target.relative_to(ROOT)} {image.width}x{image.height} {target.stat().st_size // 1024} KB"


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
    cut = round_off_bottom(cut_out(Image.open(source)))
    left, top, right, bottom = cut.getbbox()
    side = max(right - left, bottom - top) * 1.04
    x, y = (left + right - side) / 2, (top + bottom - side) / 2
    # The square may reach past the drawing, so it is laid out on a larger empty sheet first
    pad = int(side)
    sheet = Image.new("RGBA", (cut.width + 2 * pad, cut.height + 2 * pad))
    sheet.paste(cut, (pad, pad))
    frame = (x + pad, y + pad, x + pad + side, y + pad + side)
    return save(resize(sheet, (EMOTE_SIZE, EMOTE_SIZE), frame), "emotes", name, 88)


def import_box(source: Path, rarity: str) -> str:
    return save(resize(cut_out(Image.open(source)), (BOX_SIZE, BOX_SIZE), BOX_FRAME), "boxes", rarity, 88)


def import_keyart(source: Path, name: str) -> str:
    size = (1080, 1920) if name == "portrait" else (1920, 1080)
    return save(Image.open(source).convert("RGB").resize(size, Image.Resampling.LANCZOS), "keyart", name, 80)


KINDS = {"island": import_island, "emote": import_emote, "box": import_box, "keyart": import_keyart}


def import_file(source: Path) -> str:
    kind, _, rest = source.stem.partition("_")
    if kind not in KINDS:
        return f"skipped {source.name}: unknown kind"
    return KINDS[kind](source, source.stem if kind == "emote" else rest)


def main() -> None:
    wanted = set(sys.argv[1:])
    files = [f for f in sorted(INCOMING.glob("*.*")) if not wanted or f.stem in wanted]
    with ProcessPoolExecutor(max_workers=4) as pool:
        for line in pool.map(import_file, files):
            print(line)


if __name__ == "__main__":
    main()
