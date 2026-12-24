"""Draws the app icon, Android adaptive icon layers, splash mark and favicon.

The mark is the green "o" from the Kudosay wordmark: a disc with a round
hole and a slot from the hole down to the edge. It's drawn from geometry
rather than cut from the wordmark artwork, which is too small for a 1024px
icon. Keep MARK in step with src/components/brand-mark.tsx.

    uv run --with pillow python -I scripts/brand-assets.py   (from mobile/)
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "assets" / "images"
GREEN = (0x1C, 0xBA, 0x79)
WHITE = (255, 255, 255)
SUPERSAMPLE = 4

# In a 100 x 100 box: the disc fills it; the hole sits a touch above centre,
# as in the wordmark; the slot runs from the hole's centre to the edge.
MARK = {"hole_cy": 49.0, "hole_r": 18.0, "slot_w": 18.0}


def mark_mask(size: int) -> Image.Image:
    """The mark as an L mask, `size` px square, antialiased."""
    big = size * SUPERSAMPLE
    s = big / 100
    m = Image.new("L", (big, big), 0)
    d = ImageDraw.Draw(m)
    d.ellipse((0, 0, big - 1, big - 1), fill=255)
    cy, r, w = MARK["hole_cy"], MARK["hole_r"], MARK["slot_w"]
    d.ellipse(((50 - r) * s, (cy - r) * s, (50 + r) * s, (cy + r) * s), fill=0)
    d.rectangle(((50 - w / 2) * s, cy * s, (50 + w / 2) * s, big), fill=0)
    return m.resize((size, size), Image.LANCZOS)


def place(canvas: Image.Image, colour, mark_size: int) -> Image.Image:
    """Paints the mark in `colour`, centred on `canvas`."""
    mask = mark_mask(mark_size)
    x = (canvas.width - mark_size) // 2
    y = (canvas.height - mark_size) // 2
    canvas.paste(Image.new(canvas.mode, (mark_size, mark_size), colour + ((255,) if canvas.mode == "RGBA" else ())),
                 (x, y), mask)
    return canvas


def rounded(size: int, colour, radius_ratio: float) -> Image.Image:
    big = size * SUPERSAMPLE
    m = Image.new("L", (big, big), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * radius_ratio), fill=255)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(Image.new("RGBA", (size, size), colour + (255,)), (0, 0), m.resize((size, size), Image.LANCZOS))
    return out


def main() -> None:
    # iOS and the store icon: full bleed, the system rounds the corners.
    place(Image.new("RGB", (1024, 1024), GREEN), WHITE, 512).save(OUT / "icon.png")

    # Android adaptive icon (108dp canvas). Launchers mask to as little as
    # the middle 66dp circle, so the mark stays inside it with room to spare.
    Image.new("RGB", (512, 512), GREEN).save(OUT / "android-icon-background.png")
    place(Image.new("RGBA", (512, 512), (0, 0, 0, 0)), WHITE, 184).save(OUT / "android-icon-foreground.png")
    # Themed icons tint this one layer, so it's the mark alone.
    place(Image.new("RGBA", (512, 512), (0, 0, 0, 0)), WHITE, 184).save(OUT / "android-icon-monochrome.png")

    # Splash: the green mark alone, on the splash background set in app.json.
    place(Image.new("RGBA", (1024, 1024), (0, 0, 0, 0)), GREEN, 1024).save(OUT / "splash-icon.png")

    # Web favicon: the icon in miniature, with its own rounded corners.
    place(rounded(48, GREEN, 0.225), WHITE, 26).save(OUT / "favicon.png")


if __name__ == "__main__":
    main()
