"""Draw the Rasd brand images (app icon, Android adaptive parts, splash, favicon, in-app logo).

The mark is a scope reticle: a ring, four ticks outside it and a dot in the middle. Everything is
drawn 4x larger and scaled down, so edges are smooth. Run from the repo root:

    python scripts/brand_assets.py [preview.jpg]
"""
import sys

from PIL import Image, ImageDraw, ImageFilter

ORANGE = (255, 106, 19, 255)    # signal orange, the brand colour (matches tokens.ts `signal`)
ASPHALT = (20, 19, 17, 255)     # the dark background (tokens.ts `asphalt850`)
WHITE = (255, 255, 255, 255)
SS = 4                          # supersampling


def mark(size, radius_frac, color, bg=None, glow=False):
    """A square image with the reticle centred; radius_frac = outer tick end / image width."""
    big = size * SS
    img = Image.new("RGBA", (big, big), bg or (0, 0, 0, 0))
    layer = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    c = big / 2
    R = radius_frac * big
    stroke = 0.15 * R
    ring = 0.60 * R
    d.ellipse([c - ring - stroke / 2, c - ring - stroke / 2, c + ring + stroke / 2, c + ring + stroke / 2], fill=color)
    inner = ring - stroke / 2
    d.ellipse([c - inner, c - inner, c + inner, c + inner], fill=(0, 0, 0, 0))
    # Ticks: from just outside the ring to R, with round ends.
    t0, t1 = 0.80 * R, R - stroke / 2
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        x0, y0 = c + dx * t0, c + dy * t0
        x1, y1 = c + dx * t1, c + dy * t1
        d.line([x0, y0, x1, y1], fill=color, width=round(stroke))
        for x, y in ((x0, y0), (x1, y1)):
            d.ellipse([x - stroke / 2, y - stroke / 2, x + stroke / 2, y + stroke / 2], fill=color)
    dot = 0.17 * R
    d.ellipse([c - dot, c - dot, c + dot, c + dot], fill=color)
    if glow:
        halo = layer.copy()
        halo.putalpha(halo.getchannel("A").point(lambda a: a * 0.55))
        img.alpha_composite(halo.filter(ImageFilter.GaussianBlur(0.06 * R)))
    img.alpha_composite(layer)
    return img.resize((size, size), Image.LANCZOS)


def save(img, path, mode="RGBA"):
    img.convert(mode).save(path, optimize=True)
    print("wrote", path, img.size)


outputs = {
    # iOS and the store: full square, no transparency.
    "assets/icon.png": (mark(1024, 0.34, ORANGE, bg=ASPHALT), "RGB"),
    # Android adaptive icon: the mark inside the 66% safe circle, on a flat background.
    "assets/android-icon-foreground.png": (mark(512, 0.30, ORANGE), "RGBA"),
    "assets/android-icon-background.png": (Image.new("RGBA", (512, 512), ASPHALT), "RGBA"),
    "assets/android-icon-monochrome.png": (mark(432, 0.30, WHITE), "RGBA"),
    # Splash: the mark alone; the background colour comes from app.config.ts.
    "assets/splash-icon.png": (mark(1024, 0.46, ORANGE), "RGBA"),
    "assets/favicon.png": (mark(48, 0.40, ORANGE, bg=ASPHALT), "RGBA"),
    # In-app logo (Brand.tsx): a soft glow on dark, plain on light.
    "assets/images/logo.png": (mark(720, 0.44, ORANGE, glow=True), "RGBA"),
    "assets/images/logo-light.png": (mark(720, 0.44, ORANGE), "RGBA"),
}
for path, (img, mode) in outputs.items():
    save(img, path, mode)

if len(sys.argv) > 1:
    # One picture to look at: each image on light and on dark, plus a round-cropped adaptive icon.
    tiles = []
    fg = Image.open("assets/android-icon-foreground.png").convert("RGBA")
    adaptive = Image.open("assets/android-icon-background.png").convert("RGBA")
    adaptive.alpha_composite(fg)
    circle = Image.new("L", adaptive.size, 0)
    ImageDraw.Draw(circle).ellipse([0, 0, *adaptive.size], fill=255)
    round_icon = Image.new("RGBA", adaptive.size, (0, 0, 0, 0))
    round_icon.paste(adaptive, (0, 0), circle)
    for path in ["assets/icon.png", None, "assets/splash-icon.png", "assets/images/logo.png", "assets/images/logo-light.png", "assets/android-icon-monochrome.png"]:
        tiles.append(round_icon if path is None else Image.open(path).convert("RGBA"))
    H = 220
    sheet = Image.new("RGBA", (len(tiles) * (H + 10) + 10, 2 * H + 30), (246, 245, 242, 255))
    ImageDraw.Draw(sheet).rectangle([0, H + 15, sheet.width, sheet.height], fill=(15, 15, 14, 255))
    for i, t in enumerate(tiles):
        t = t.resize((H, H), Image.LANCZOS)
        for row in (0, 1):
            sheet.alpha_composite(t, (10 + i * (H + 10), 10 + row * (H + 10)))
    small = Image.new("RGBA", (200, 60), (246, 245, 242, 255))
    for i, s in enumerate((48, 32, 24)):
        small.alpha_composite(Image.open("assets/icon.png").convert("RGBA").resize((s, s), Image.LANCZOS), (10 + i * 60, 6))
    sheet.alpha_composite(small, (10, 2 * H + 30 - 62))
    sheet.convert("RGB").save(sys.argv[1], quality=88)
    print("preview", sys.argv[1])
