"""Sarmalix ikonlarını üretir (sarmal/spiral motifi). Kullanım: python3 scripts/make_icons.py"""
import math, os
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SS = 4  # süper-örnekleme


def gradient(size, c1=(91, 108, 255), c2=(139, 92, 246)):
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * size - 2)
            px[x, y] = tuple(int(c1[i] + (c2[i] - c1[i]) * t) for i in range(3))
    return img


def spiral_layer(size, scale=0.62):
    """Şeffaf zemin üzerinde beyaz sarmal."""
    big = size * SS
    layer = Image.new("RGBA", (big, big), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    cx = cy = big / 2
    max_r = big * scale / 2
    turns = 2.6
    steps = 900
    pts = []
    for i in range(steps + 1):
        t = i / steps
        ang = t * turns * 2 * math.pi - math.pi / 2
        r = max_r * (0.08 + 0.92 * t)
        pts.append((cx + r * math.cos(ang), cy + r * math.sin(ang), t))
    for (x1, y1, t1), (x2, y2, _) in zip(pts, pts[1:]):
        w = big * (0.022 + 0.05 * t1)
        d.line([(x1, y1), (x2, y2)], fill=(255, 255, 255, 255), width=int(w))
        d.ellipse([x2 - w / 2, y2 - w / 2, x2 + w / 2, y2 + w / 2], fill=(255, 255, 255, 255))
    # merkez nokta (yeşil vurgu)
    r0 = big * 0.035
    d.ellipse([cx - r0, cy - r0, cx + r0, cy + r0], fill=(16, 185, 129, 255))
    return layer.resize((size, size), Image.LANCZOS)


def rounded_mask(size, radius_ratio):
    big = size * SS
    m = Image.new("L", (big, big), 0)
    ImageDraw.Draw(m).rounded_rectangle([0, 0, big - 1, big - 1], radius=int(big * radius_ratio), fill=255)
    return m.resize((size, size), Image.LANCZOS)


def circle_mask(size):
    big = size * SS
    m = Image.new("L", (big, big), 0)
    ImageDraw.Draw(m).ellipse([0, 0, big - 1, big - 1], fill=255)
    return m.resize((size, size), Image.LANCZOS)


def compose(size, shape, scale=0.62):
    base = gradient(size).convert("RGBA")
    base.alpha_composite(spiral_layer(size, scale))
    if shape == "round":
        base.putalpha(rounded_mask(size, 0.22))
    elif shape == "circle":
        base.putalpha(circle_mask(size))
    return base


def save(img, *parts):
    path = os.path.join(ROOT, *parts)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, optimize=True)


# Web / PWA
save(compose(512, "round"), "web", "icon-512.png")
save(compose(192, "round"), "web", "icon-192.png")
save(compose(512, "full", scale=0.5), "web", "icon-maskable-512.png")  # güvenli alan için daha küçük sarmal

# Google Play mağaza ikonu: kare, tam dolu (Play köşeleri kendisi yuvarlar)
save(compose(512, "full", scale=0.6), "store", "icon-512.png")

# Android launcher ikonları
legacy = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}
fg = {"mdpi": 108, "hdpi": 162, "xhdpi": 216, "xxhdpi": 324, "xxxhdpi": 432}
for dens, px in legacy.items():
    save(compose(px, "round"), "resources", "android", f"mipmap-{dens}", "ic_launcher.png")
    save(compose(px, "circle"), "resources", "android", f"mipmap-{dens}", "ic_launcher_round.png")
for dens, px in fg.items():
    layer = spiral_layer(px, scale=0.44)  # adaptif ikon güvenli alanı (merkez %66)
    save(layer, "resources", "android", f"mipmap-{dens}", "ic_launcher_foreground.png")
print("ikonlar üretildi")
