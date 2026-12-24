"""Cuts a drawing off its flat key colour (magenta, green or blue) without a coloured fringe."""

import numpy as np
from PIL import Image

BAND = 5  # pixels around the background whose colour is mixed with it (JPG chroma bleeds this far)
KEY_DISTANCE = 100  # closer to the key colour than this is certainly background


def _grow(mask: np.ndarray, steps: int) -> np.ndarray:
    for step in range(steps):
        m = mask.copy()
        m[1:] |= mask[:-1]
        m[:-1] |= mask[1:]
        m[:, 1:] |= mask[:, :-1]
        m[:, :-1] |= mask[:, 1:]
        if step % 2:  # every second step also grows diagonally, which keeps the shape round
            m[1:, 1:] |= mask[:-1, :-1]
            m[:-1, :-1] |= mask[1:, 1:]
            m[1:, :-1] |= mask[:-1, 1:]
            m[:-1, 1:] |= mask[1:, :-1]
        mask = m
    return mask


def _shift(a: np.ndarray, dy: int, dx: int) -> np.ndarray:
    out = np.zeros_like(a)
    h, w = a.shape[:2]
    out[max(dy, 0) : h + min(dy, 0), max(dx, 0) : w + min(dx, 0)] = a[
        max(-dy, 0) : h + min(-dy, 0), max(-dx, 0) : w + min(-dx, 0)
    ]
    return out


def _spread(colour: np.ndarray, known: np.ndarray, steps: int) -> np.ndarray:
    """Carries the drawing's own colours outwards over the mixed pixels next to it."""
    colour = np.where(known[..., None], colour, 0)
    weight = known.astype(np.float32)
    around = [(0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)]
    for _ in range(steps):
        total = sum(_shift(colour * weight[..., None], *d) for d in around)
        count = sum(_shift(weight, *d) for d in around)
        fill = (weight == 0) & (count > 0)
        colour[fill] = total[fill] / count[fill][:, None]
        weight[fill] = 1
    return colour


def cut_out(image: Image.Image) -> Image.Image:
    c = np.asarray(image.convert("RGB"), np.float32)
    edge = np.concatenate([c[:6].reshape(-1, 3), c[:, :6].reshape(-1, 3), c[:, -6:].reshape(-1, 3)])
    key = np.median(edge, axis=0)
    background = np.linalg.norm(c - key, axis=2) < KEY_DISTANCE
    solid = ~_grow(background, BAND)
    own = _spread(c, solid, BAND + 3)

    toward_key = key - own
    mixed = ((c - own) * toward_key).sum(2) / np.maximum((toward_key**2).sum(2), 1)
    alpha = np.where(solid, 1, np.where(background, 0, np.clip(1 - mixed, 0, 1)))
    # A last trace of the key colour is noise, not drawing
    alpha = np.where(alpha < 0.08, 0, alpha)
    rgba = np.dstack([np.where(solid[..., None], c, own), alpha * 255])
    return Image.fromarray(rgba.round().clip(0, 255).astype(np.uint8), "RGBA")


def resize(image: Image.Image, size: tuple[int, int], box: tuple[float, float, float, float]) -> Image.Image:
    """Scales with premultiplied alpha, so transparent pixels do not bleed into the outline."""
    a = np.asarray(image, np.float32)
    alpha = a[..., 3:] / 255
    channels = [
        np.asarray(Image.fromarray(ch, "F").resize(size, Image.Resampling.LANCZOS, box))
        for ch in np.moveaxis(np.dstack([a[..., :3] * alpha, a[..., 3:]]), 2, 0)
    ]
    out = np.dstack(channels)
    shown = np.clip(out[..., 3:], 0, 255)
    rgb = np.where(shown > 0.5, out[..., :3] / np.maximum(shown / 255, 1e-3), 0)
    return Image.fromarray(np.dstack([rgb, shown]).round().clip(0, 255).astype(np.uint8), "RGBA")
