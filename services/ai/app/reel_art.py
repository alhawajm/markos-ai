"""Layered editorial title scenes. Photos stay inside the canvas, with a separate light falloff."""
import math
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageOps

from app.contracts.video import MotionReelRequest

# Deep base, midtone, illuminated edge, secondary light.
COLORS = {
    "lagoon": ("#071D2C", "#10646D", "#85F5D8", "#4294FF"),
    "earth": ("#32170F", "#97482B", "#FFCB84", "#E88968"),
    "plum": ("#25142E", "#753555", "#FFD7BA", "#F477AC"),
}


def paint(root: Path, index: int, request: MotionReelRequest) -> None:
    ink, mid, rim, light = COLORS[request.palette]
    base = ImageOps.colorize(Image.linear_gradient("L").resize((900, 1520)), ink, mid)
    layer = Image.new("RGBA", base.size)
    glow = Image.new("L", (225, 380))
    ImageDraw.Draw(glow).ellipse((22 + index * 40, -100, 220 + index * 40, 105), fill=155)
    base.paste(light, (0, 0, *base.size), glow.filter(ImageFilter.GaussianBlur(56)).resize(base.size))
    draw = ImageDraw.Draw(layer)
    if request.artwork_style == "glow":
        # Diffused light drifts in the foreground. Leave the headline on a quiet field.
        haze = Image.new("RGBA", (225, 380))
        lights = ImageDraw.Draw(haze)
        x = 12 + 96 * index
        lights.ellipse((x - 97, 213, x + 115, 429), fill=light + "C8")
        lights.ellipse((64 - x, -48, 206 - x, 84), fill=rim + "A0")
        lights.ellipse((158 - x, 302, 333 - x, 442), fill=rim + "AF")
        layer = haze.filter(ImageFilter.GaussianBlur(32)).resize(base.size)
    elif request.artwork_style == "paper":
        # Offset paper edges and two parallel seams, well outside the reading area.
        fold = 170 + 240 * index
        draw.polygon([(0, 1210), (fold, 993), (900, 1220), (900, 1520), (0, 1520)], fill=ink + "CC")
        draw.polygon([(0, 935), (900, 1370), (900, 1520), (0, 1520)], fill=light + "A5")
        draw.polygon([(0, 1370), (900, 914), (900, 1520), (0, 1520)], fill=mid + "FF")
        draw.polygon([(0, 0), (900, 0), (900, 130), (0, 414)], fill=ink + "CC")
        draw.polygon([(0, 0), (fold, 0), (0, 460)], fill=light + "88")
        for inset in (0, 18):
            draw.line([(0, 1292 + inset), (900, 836 + inset)], fill=rim + "A8", width=2)
    else:
        for j in range(6):
            phase = j * 0.19 + index * 1.45
            points = []
            for x in range(-5, 910, 3):
                u = x / 900
                offset = 135 * math.sin(u * 4.4 + phase) + 56 * math.cos(u * 7 - phase)
                points.append((x, round(995 + j * 66 + offset)))
            draw.polygon([*points, (906, 1520), (-5, 1520)], fill=(mid, light, ink)[j % 3] + ("dc" if j % 3 == 2 else "90"))
            draw.line(points, fill=rim + ("dd" if j in (0, 3) else "60"), width=3)
        top = layer.transpose(Image.Transpose.ROTATE_180).resize((900, 820))
        layer.alpha_composite(top)
    if index == 1:
        layer = layer.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    base.save(root / f"{index}.jpg", quality=96)
    layer.save(root / f"plane{index}.png")


def photo_canvas(encoded: bytes, path: Path, has_copy: bool) -> None:
    # Overscan for the camera move. Protect the original, even for square and landscape artwork.
    with Image.open(BytesIO(encoded)) as art:
        wash = ImageOps.fit(art, (144, 256)).filter(ImageFilter.GaussianBlur(12))
        canvas = wash.resize((1440, 2560))
        canvas = Image.blend(canvas, Image.new("RGB", canvas.size, "#101418"), 0.26)
        fitted = ImageOps.contain(art, (1330, 2364), method=Image.Resampling.LANCZOS)
        canvas.paste(fitted, ((canvas.width - fitted.width) // 2, (canvas.height - fitted.height) // 2))
    if has_copy:
        shade = Image.new("L", (1, 256))
        shade.putdata([int(185 * min(1.0, max(0.0, (i - 121) / 61))) for i in range(256)])
        canvas.paste("#080E16", (0, 0, *canvas.size), shade.resize(canvas.size))
    canvas.save(path, quality=96, subsampling=0)
