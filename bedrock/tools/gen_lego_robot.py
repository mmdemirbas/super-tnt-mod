#!/usr/bin/env python3
"""Gercek Lego Robot (fotograflardan) 3B model, animasyon, doku, parcacik, ses ve ikon uretici.

Ciktilar bedrock/custom/ altina yazilir; bedrock/build.py bunlari pakete kopyalar.
Tekrar uretmek icin:

    python3 bedrock/tools/gen_lego_robot.py
    python3 bedrock/tools/gen_lego_robot.py --preview tmp/lego_preview.png
"""
import argparse
import json
import math
import os
import struct
import subprocess
import tempfile
import wave
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
BEDROCK = os.path.dirname(HERE)
CUSTOM = os.path.join(BEDROCK, "custom")
OUT_DIR = os.path.join(CUSTOM, "lego_robot")

TEX_W = 512
TEX_H = 512
SR = 44100


# ----------------------------------------------------------------- PNG / Canvas
def write_png_rgba(path, buf, w, h):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    stride = w * 4
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw.extend(buf[y * stride:(y + 1) * stride])

    def chunk(tag, data):
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    with open(path, "wb") as f:
        f.write(
            b"\x89PNG\r\n\x1a\n"
            + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
            + chunk(b"IDAT", zlib.compress(bytes(raw), 6))
            + chunk(b"IEND", b"")
        )


def clamp(v, lo=0, hi=255):
    return lo if v < lo else (hi if v > hi else int(v))


def lerp_c(c0, c1, t):
    if t <= 0.0:
        return c0
    if t >= 1.0:
        return c1
    return tuple(int(c0[i] + (c1[i] - c0[i]) * t + 0.5) for i in range(len(c0)))


def shade_rgb(rgb, f):
    return (clamp(rgb[0] * f), clamp(rgb[1] * f), clamp(rgb[2] * f))


class Canvas:
    def __init__(self, w, h, bg=(0, 0, 0, 255)):
        self.w = w
        self.h = h
        self.buf = bytearray(bytes(bg) * (w * h))

    def set_px(self, x, y, r, g, b, a=255):
        if 0 <= x < self.w and 0 <= y < self.h:
            idx = (y * self.w + x) * 4
            self.buf[idx] = clamp(r)
            self.buf[idx + 1] = clamp(g)
            self.buf[idx + 2] = clamp(b)
            self.buf[idx + 3] = clamp(a)

    def blend_px(self, x, y, r, g, b, a):
        if x < 0 or y < 0 or x >= self.w or y >= self.h or a <= 0:
            return
        idx = (y * self.w + x) * 4
        if a >= 255:
            self.buf[idx] = clamp(r)
            self.buf[idx + 1] = clamp(g)
            self.buf[idx + 2] = clamp(b)
            self.buf[idx + 3] = 255
            return
        da = self.buf[idx + 3]
        if da == 0:
            self.buf[idx] = clamp(r)
            self.buf[idx + 1] = clamp(g)
            self.buf[idx + 2] = clamp(b)
            self.buf[idx + 3] = clamp(a)
            return
        af = a / 255.0
        inv = 1.0 - af
        out_a = af + (da / 255.0) * inv
        if out_a <= 0:
            return
        self.buf[idx] = clamp((r * af + self.buf[idx] * (da / 255.0) * inv) / out_a)
        self.buf[idx + 1] = clamp((g * af + self.buf[idx + 1] * (da / 255.0) * inv) / out_a)
        self.buf[idx + 2] = clamp((b * af + self.buf[idx + 2] * (da / 255.0) * inv) / out_a)
        self.buf[idx + 3] = clamp(out_a * 255.0)

    def fill_rect(self, x0, y0, x1, y1, color, overwrite=True):
        x0 = max(0, int(x0))
        y0 = max(0, int(y0))
        x1 = min(self.w, int(x1))
        y1 = min(self.h, int(y1))
        if x0 >= x1 or y0 >= y1:
            return
        r, g, b = color[0], color[1], color[2]
        a = color[3] if len(color) > 3 else 255
        if overwrite or a == 255:
            row = bytes((clamp(r), clamp(g), clamp(b), clamp(a))) * (x1 - x0)
            stride = self.w * 4
            for y in range(y0, y1):
                i = y * stride + x0 * 4
                self.buf[i:i + len(row)] = row
        else:
            for y in range(y0, y1):
                for x in range(x0, x1):
                    self.blend_px(x, y, r, g, b, a)

    def aa_circle(self, cx, cy, r, color, overwrite=False):
        x0 = max(0, int(cx - r - 2))
        x1 = min(self.w, int(cx + r + 3))
        y0 = max(0, int(cy - r - 2))
        y1 = min(self.h, int(cy + r + 3))
        cr, cg, cb = color[0], color[1], color[2]
        ca = color[3] if len(color) > 3 else 255
        for y in range(y0, y1):
            for x in range(x0, x1):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if d <= r + 0.8:
                    cov = max(0.0, min(1.0, (r + 0.6 - d) / 1.2))
                    if overwrite:
                        if cov > 0.5:
                            self.set_px(x, y, cr, cg, cb, ca)
                    else:
                        self.blend_px(x, y, cr, cg, cb, int(ca * cov))

    def rounded_rect(self, x0, y0, x1, y1, rad, color):
        rad = min(rad, (x1 - x0) * 0.5, (y1 - y0) * 0.5)
        for y in range(max(0, int(y0)), min(self.h, int(y1) + 1)):
            for x in range(max(0, int(x0)), min(self.w, int(x1) + 1)):
                px, py = x + 0.5, y + 0.5
                dx = max(x0 + rad - px, 0.0, px - (x1 - rad))
                dy = max(y0 + rad - py, 0.0, py - (y1 - rad))
                d = math.hypot(dx, dy)
                if d <= rad + 0.7:
                    cov = max(0.0, min(1.0, (rad + 0.5 - d) / 1.0))
                    a = color[3] if len(color) > 3 else 255
                    self.blend_px(x, y, color[0], color[1], color[2], int(a * cov))


# ------------------------------------------------------- Lego Renk Paleti (fotograflardan)
# entity_emissive_alpha materyali: alpha=255 normal mat/parlak plastik,
# dusuk alpha (0..110) karanlikta parlar (isima).
PAL = {
    "maroon":     (102, 24, 24, 255),     # koyu bordo/kirmizi govde, sol bacak, sag ust bacak
    "maroon_br":  (102, 24, 24, 255),     # tugla cizgili bordo (sol bacak)
    "red":        (206, 26, 26, 255),     # parlak kirmizi (ust kollar, bel ustu, kalca mentese)
    "green":      (26, 168, 56, 255),     # parlak Lego yesili (sag on kol + goz cercevesi)
    "eye_green":  (28, 178, 60, 255),     # parlak yesil goz cercevesi (hafif canli)
    "eye_ruby":   (198, 18, 36, 95),      # yari saydam yakut kirmizi goz sapkasi (hafif parlar)
    "eye_purple": (132, 118, 245, 0),     # mor-mavi yuvarlak goz mercegi (TAM ISIMA!)
    "eye_core":   (210, 140, 255, 0),     # goz mercegi ici parlak mor isilti
    "orange":     (242, 128, 16, 255),    # parlak turuncu gogus kemeri
    "blue":       (30, 88, 198, 255),     # kraliyet mavisi kalca plakasi / sag omuz baglantisi
    "azure":      (16, 138, 214, 255),    # parlak acik mavi sirt ortasi
    "teal":       (16, 146, 134, 255),    # turkuaz sirt/yan ve kafa ustu 1x1
    "trans_blue": (32, 162, 242, 105),    # yari saydam gok mavisi kafa ustu 1x2 (hafif parlar)
    "powder":     (128, 174, 218, 255),   # acik pudra mavi sirt ucgenleri
    "coral":      (236, 124, 96, 255),    # mercan-somoni sirt takozu
    "yellow":     (246, 212, 48, 255),    # limon sarisi sirt + sol on kol ic plakasi
    "amber":      (236, 158, 12, 255),    # sicak sari-turuncu alt sirt
    "trans_amb":  (178, 92, 20, 185),     # sol kalca rafi yari saydam kehribar plaka
    "purple":     (102, 54, 136, 255),    # koyu mor bel detayi ve gogus alti
    "purple_sl":  (102, 54, 136, 255),    # yarikli koyu mor bel tuglasi
    "white":      (236, 238, 240, 255),   # parlak beyaz sag bacak + sag ayak
    "black":      (28, 30, 34, 255),      # siyah kafa ustu, sol ayak, sag dirsek
    "dgrey":      (84, 88, 94, 255),      # koyu gri sol on kol, sag on kol arkasi, menteseler
    "lgrey":      (148, 152, 158, 255),   # acik gri kucuk vurgu
    "brown":      (108, 66, 38, 255),     # orta kahve sirt
    "dbrown":     (76, 44, 28, 255),      # koyu kahve omuz/dirsek plakasi
    "tan":        (214, 194, 148, 255),   # bej/krem sag omuz ic seridi
    "hinge":      (102, 106, 114, 255),   # metalik koyu gri kalca mentese pimi
}


# ------------------------------------------------------- UV Atlas Yerlesimi (512x512)
# Her renk icin 48x48 parlak Lego plastik karosu (4px kenar tasmasiyla sifir kanama).
TILE = 48
STEP = 56
UV = {}
_keys = list(PAL.keys())
for _idx, _k in enumerate(_keys):
    _col = _idx % 9
    _row = _idx // 9
    UV[_k] = (8 + _col * STEP, 8 + _row * STEP, TILE, TILE)

# Ozel cok-renkli / ayrintili yuzler alt satirlarda (y >= 240)
UV["face_front"] = (8, 240, 96, 48)       # bordo kafa on yuzu + ince tugla derzleri
UV["chest_front"] = (112, 240, 96, 40)    # bordo gogus bandi + hafif plastik parilti
UV["left_leg_m"] = (216, 240, 64, 96)     # sol bacak tugla desenli bordo (3 sira yatay + dikey derz)
UV["white_shin"] = (288, 240, 64, 64)     # sag bacak 2 beyaz tugla derzli
UV["eye_bezel"] = (360, 240, 64, 64)      # parlak yesil 2x2 goz cercevesi + orta golge halkasi
UV["eye_lens"] = (432, 240, 64, 64)       # parlayan mor-mavi yuvarlak lazer mercegi (emissive!)
UV["purple_slot"] = (8, 300, 48, 48)      # bel ortasi koyu mor yarikli technic tuglasi
UV["stud_top_b"] = (8, 356, 48, 48)       # siyah Lego cikintisi ust halkasi
UV["stud_top_g"] = (64, 356, 48, 48)      # yesil Lego cikintisi ust halkasi
UV["stud_top_r"] = (120, 356, 48, 48)     # kirmizi Lego cikintisi ust halkasi
UV["stud_top_dg"] = (176, 356, 48, 48)    # koyu gri Lego cikintisi ust halkasi
UV["stud_top_w"] = (232, 356, 48, 48)     # beyaz Lego cikintisi ust halkasi
UV["stud_top_m"] = (288, 356, 48, 48)     # bordo Lego cikintisi ust halkasi
UV["stud_top_t"] = (344, 356, 48, 48)     # turkuaz Lego cikintisi ust halkasi
UV["stud_top_tb"] = (400, 356, 48, 48)    # yari saydam mavi Lego cikintisi ust halkasi
UV["back_waist"] = (8, 416, 80, 80)       # sirt orta bolum: mavi + turkuaz + tugla cizgileri
UV["chest_sides"] = (96, 416, 80, 64)     # govde yanlari (bordo + siyah arka kose)


def paint_lego_tile(cv, u, v, w, h, rgba, seam_rows=1):
    """Parlak ABS Lego plastigi: hafif kenar pahı, ic isik gradyani, yatay tugla cizgisi."""
    r, g, b, a = rgba
    # 2px bleed kenar
    cv.fill_rect(u - 2, v - 2, u + w + 2, v + h + 2, (r, g, b, a), overwrite=True)
    for y in range(h):
        ty = y / max(1, h - 1)
        # Yukaridan hafif parlama, asagida hafif derinlik
        vf = 1.07 - 0.14 * ty
        for x in range(w):
            tx = x / max(1, w - 1)
            # Kose pahi (Lego kenari keskin ama hafif isik kirar)
            edge = min(x, w - 1 - x, y, h - 1 - y)
            if edge == 0:
                ef = 0.80
            elif edge == 1:
                ef = 1.10 if (y <= 1 or x <= 1) else 0.90
            else:
                ef = 1.0
            # Yatay parlak plastik yansimasi
            spec = 1.05 if (0.18 <= ty <= 0.32 and 0.15 <= tx <= 0.85) else 1.0
            f = vf * ef * spec
            cv.set_px(u + x, v + y, r * f, g * f, b * f, a)
    if seam_rows > 1:
        for i in range(1, seam_rows):
            sy = v + int(h * i / seam_rows)
            cv.fill_rect(u + 1, sy, u + w - 1, sy + 1, (*shade_rgb((r, g, b), 0.58), a), overwrite=True)
            cv.fill_rect(u + 1, sy + 1, u + w - 1, sy + 2, (*shade_rgb((r, g, b), 1.12), a), overwrite=True)


def paint_stud_top(cv, u, v, w, h, rgba):
    """Lego stud (cikinti) ust yuzu: parlak dairesel kenar + hafif kabartma halka."""
    r, g, b, a = rgba
    cv.fill_rect(u - 2, v - 2, u + w + 2, v + h + 2, (r, g, b, a), overwrite=True)
    cx, cy = u + w * 0.5, v + h * 0.5
    rad = min(w, h) * 0.44
    for y in range(v, v + h):
        for x in range(u, u + w):
            dx = x + 0.5 - cx
            dy = y + 0.5 - cy
            d = math.hypot(dx, dy)
            if d > rad:
                f = 0.78
            elif d > rad * 0.80:
                # Kenar isik halkasi (ust-sol parlak, alt-sag golgeli)
                f = 1.18 if (dx + dy < 0) else 0.84
            elif d > rad * 0.52:
                f = 1.06
            else:
                # Orta "LEGO" kabartma parlakligi
                f = 1.12 if ((int(x + y) % 5) == 0) else 1.02
            cv.set_px(x, y, r * f, g * f, b * f, a)


def paint_atlas():
    cv = Canvas(TEX_W, TEX_H, (28, 30, 34, 255))
    for k, rgba in PAL.items():
        u, v, w, h = UV[k]
        paint_lego_tile(cv, u, v, w, h, rgba)

    # Kafa on yuzu (bordo, 2 kat tugla derzi)
    u, v, w, h = UV["face_front"]
    paint_lego_tile(cv, u, v, w, h, PAL["maroon"], seam_rows=2)

    # Gogus bandi (bordo, ince plastik parilti + orta ek cizgisi)
    u, v, w, h = UV["chest_front"]
    paint_lego_tile(cv, u, v, w, h, PAL["maroon"], seam_rows=1)
    cv.fill_rect(u + w // 2, v + 2, u + w // 2 + 1, v + h - 2, (*shade_rgb(PAL["maroon"][:3], 0.68), 255))

    # Sol bacak tugla-desenli bordo (IMG_8565, IMG_8571'deki o gercek Lego masonry cizgileri!)
    u, v, w, h = UV["left_leg_m"]
    paint_lego_tile(cv, u, v, w, h, PAL["maroon"], seam_rows=3)
    dark_m = (*shade_rgb(PAL["maroon"][:3], 0.52), 255)
    for row in range(6):
        ry0 = v + int(h * row / 6)
        ry1 = v + int(h * (row + 1) / 6)
        if row > 0:
            cv.fill_rect(u + 1, ry0, u + w - 1, ry0 + 2, dark_m)
        mx = u + (w // 2 if row % 2 == 0 else w // 4)
        cv.fill_rect(mx, ry0 + 1, mx + 2, ry1, dark_m)
        if row % 2 == 1:
            mx2 = u + (3 * w) // 4
            cv.fill_rect(mx2, ry0 + 1, mx2 + 2, ry1, dark_m)

    # Sag bacak beyaz tugla (2 yatay tugla derzi)
    u, v, w, h = UV["white_shin"]
    paint_lego_tile(cv, u, v, w, h, PAL["white"], seam_rows=2)

    # Yesil 2x2 goz cercevesi (ortada mercek golgesi + keskin Lego yesil kenari)
    u, v, w, h = UV["eye_bezel"]
    paint_lego_tile(cv, u, v, w, h, PAL["eye_green"], seam_rows=1)
    cv.aa_circle(u + w * 0.5, v + h * 0.5, w * 0.29, (12, 92, 30, 255), overwrite=False)

    # Mor-mavi yuvarlak lazer goz mercegi (TAM ISIMA: alpha=0!)
    u, v, w, h = UV["eye_lens"]
    cv.fill_rect(u - 2, v - 2, u + w + 2, v + h + 2, (112, 98, 224, 0), overwrite=True)
    cx, cy = u + w * 0.5, v + h * 0.5
    for y in range(v, v + h):
        for x in range(u, u + w):
            dx, dy = x + 0.5 - cx, y + 0.5 - cy
            d = math.hypot(dx, dy) / (w * 0.5)
            if d < 0.35:
                c = lerp_c((232, 185, 255), (156, 130, 255), d / 0.35)
                a = 0
            elif d < 0.78:
                c = lerp_c((156, 130, 255), (96, 86, 214), (d - 0.35) / 0.43)
                a = 0
            else:
                c = (72, 62, 178)
                a = 20
            # Ust-sol cam parlamasi
            if math.hypot(dx + w * 0.14, dy + h * 0.14) < w * 0.12:
                c = (246, 232, 255)
                a = 0
            cv.set_px(x, y, c[0], c[1], c[2], a)

    # Bel ortasi yarikli koyu mor technic tuglasi (IMG_8565, IMG_8571)
    u, v, w, h = UV["purple_slot"]
    paint_lego_tile(cv, u, v, w, h, PAL["purple"], seam_rows=1)
    cv.fill_rect(u + 8, v + 14, u + 28, v + 34, (44, 34, 58, 255))
    cv.fill_rect(u + 11, v + 18, u + 25, v + 30, (24, 18, 34, 255))
    cv.fill_rect(u + 15, v + 22, u + 21, v + 26, (132, 96, 168, 255))

    # Stud ust yuzleri
    for key, pkey in (
        ("stud_top_b", "black"),
        ("stud_top_g", "green"),
        ("stud_top_r", "red"),
        ("stud_top_dg", "dgrey"),
        ("stud_top_w", "white"),
        ("stud_top_m", "maroon"),
        ("stud_top_t", "teal"),
        ("stud_top_tb", "trans_blue"),
    ):
        u, v, w, h = UV[key]
        paint_stud_top(cv, u, v, w, h, PAL[pkey])

    # Sirt orta bolumu (IMG_8568: 2 sira yatay tugla derzli acik mavi)
    u, v, w, h = UV["back_waist"]
    paint_lego_tile(cv, u, v, w, h, PAL["azure"], seam_rows=2)

    # Kafa/govde yan yuzleri (on taraf bordo, arka kose siyah - IMG_8570, IMG_8573)
    u, v, w, h = UV["chest_sides"]
    paint_lego_tile(cv, u, v, w, h, PAL["maroon"], seam_rows=2)
    cv.fill_rect(u + int(w * 0.62), v, u + w, v + h, PAL["black"], overwrite=True)
    paint_lego_tile(cv, u + int(w * 0.62), v, w - int(w * 0.62), h, PAL["black"], seam_rows=1)

    return cv


# ------------------------------------------------------- 3B Geometri Yardimcilari
def uv_rect(key):
    u, v, w, h = UV[key]
    return {"uv": [u, v], "uv_size": [w, h]}


def box(origin, size, faces, pivot=None, rotation=None):
    """Per-face UV kutusu. faces tek anahtar (tum yuzler) veya dict olabilir."""
    if isinstance(faces, str):
        fdict = {fn: faces for fn in ("north", "south", "east", "west", "up", "down")}
    else:
        default = faces.get("*", "black")
        fdict = {fn: faces.get(fn, default) for fn in ("north", "south", "east", "west", "up", "down")}
    c = {
        "origin": [round(x, 3) for x in origin],
        "size": [round(x, 3) for x in size],
        "uv": {fn: uv_rect(fk) for fn, fk in fdict.items()},
    }
    if pivot is not None:
        c["pivot"] = [round(x, 3) for x in pivot]
    if rotation is not None:
        c["rotation"] = [round(x, 3) for x in rotation]
    return c


def stud_up(cx, y_base, cz, color_key, top_key, h=0.65, s=1.45):
    """+Y yonune bakan 3B Lego cikintisi."""
    return box(
        [cx - s * 0.5, y_base, cz - s * 0.5],
        [s, h, s],
        {"*": color_key, "up": top_key},
    )


def stud_x(x_base, cy, cz, sign, color_key, top_key, piv, rot, h=0.65, s=1.45):
    """-X (sign=-1) veya +X (sign=+1) yonune bakan 3B Lego cikintisi (kol stud'lari)."""
    ox = x_base - h if sign < 0 else x_base
    face = "east" if sign < 0 else "west"
    return box(
        [ox, cy - s * 0.5, cz - s * 0.5],
        [h, s, s],
        {"*": color_key, face: top_key},
        pivot=piv,
        rotation=rot,
    )


def build_geometry():
    """Gercek Lego Robot 3B geometrisi.

    Olcek: 1 Lego plakasi = 1.0 birim (px), 1 Lego stud = 2.5 birim (px).
    Tam boy: 32.0 px (~2.0 blok, mob olcegi 1.5 ile ~3.0 blok, morph 1.15 ile ~2.15 blok).
    Eksenler: -Z on (goz), +Z arka (sirt), -X robotun sagi (beyaz bacak, yesil kol),
              +X robotun solu (bordo bacak, gri/sari kol).
    """
    bones = []

    # 1. Kok kemik
    bones.append({"name": "root", "pivot": [0, 0, 0]})

    # 2. SAG BACAK (-X, beyaz alt bacak + beyaz 2x3 ayak + bordo ust bacak + kirmizi/gri mentese)
    rl_cubes = [
        # Beyaz 2x3 ayak plakasi (one 1 stud tasan parmak ucu)
        box([-7.5, 0.0, -5.0], [5.0, 1.2, 7.5], "white"),
        stud_up(-6.25, 1.2, -3.75, "white", "stud_top_w"),
        stud_up(-3.75, 1.2, -3.75, "white", "stud_top_w"),
        # Beyaz alt bacak (2 tugla = 6 px)
        box([-7.5, 1.2, -2.5], [5.0, 6.0, 5.0], {"*": "white_shin", "up": "white", "down": "white"}),
        # Bordo ust bacak (1 tugla = 3 px)
        box([-7.5, 7.2, -2.5], [5.0, 3.0, 5.0], "maroon"),
        # Kirmizi kalca mentese plakasi + iki kirmizi catal + koyu gri pim
        box([-7.5, 10.2, -2.5], [5.0, 0.9, 5.0], "red"),
        box([-7.3, 10.9, -1.6], [1.3, 1.2, 3.0], "red"),
        box([-4.0, 10.9, -1.6], [1.3, 1.2, 3.0], "red"),
        box([-6.0, 11.0, -1.3], [2.0, 1.1, 2.4], "hinge"),
    ]
    bones.append({
        "name": "robot_right_leg",
        "parent": "root",
        "pivot": [-5.0, 11.6, 0.0],
        "cubes": rl_cubes,
    })

    # 3. SOL BACAK (+X, siyah 2x3 ayak + tugla desenli bordo bacak + kirmizi/gri mentese)
    ll_cubes = [
        # Siyah 2x3 ayak plakasi (one 1 stud tasan parmak ucu)
        box([2.5, 0.0, -5.0], [5.0, 1.2, 7.5], "black"),
        stud_up(3.75, 1.2, -3.75, "black", "stud_top_b"),
        stud_up(6.25, 1.2, -3.75, "black", "stud_top_b"),
        # Bordo tugla desenli bacak (3 tugla = 9 px)
        box([2.5, 1.2, -2.5], [5.0, 9.0, 5.0], {"*": "left_leg_m", "up": "maroon", "down": "maroon"}),
        # Kirmizi kalca mentese plakasi + iki kirmizi catal + koyu gri pim
        box([2.5, 10.2, -2.5], [5.0, 0.9, 5.0], "red"),
        box([2.7, 10.9, -1.6], [1.3, 1.2, 3.0], "red"),
        box([6.0, 10.9, -1.6], [1.3, 1.2, 3.0], "red"),
        box([4.0, 11.0, -1.3], [2.0, 1.1, 2.4], "hinge"),
    ]
    bones.append({
        "name": "robot_left_leg",
        "parent": "root",
        "pivot": [5.0, 11.6, 0.0],
        "cubes": ll_cubes,
    })

    # 4. GOVDE + KAFA + GOZ + SIRT PAKETI (robot_body)
    body = [
        # --- Kalca (6 stud genislik, kraliyet mavisi plaka + sag siyah + sol kehribar rafi)
        box([-7.5, 12.0, -3.6], [15.0, 1.3, 6.2], "blue"),
        # Sag kalca rafinda siyah 1x2 tugla + 2 stud (IMG_8565, IMG_8566)
        box([-7.5, 13.3, -3.5], [2.5, 2.1, 4.8], "black"),
        stud_up(-6.25, 15.4, -2.2, "black", "stud_top_b"),
        stud_up(-6.25, 15.4, 0.2, "black", "stud_top_b"),
        # Sol kalca rafinda yari saydam kehribar 1x2 plaka (IMG_8571, IMG_8573)
        box([5.0, 13.3, -3.5], [2.5, 1.2, 4.8], "trans_amb"),

        # --- Dar bel (4 stud genislik: x=-5..+5, on yuz bordo + yarikli mor, ustte parlak kirmizi)
        box([-5.0, 13.3, -3.0], [5.0, 3.0, 5.0], "maroon"),
        box([0.0, 13.3, -3.0], [5.0, 3.0, 5.0], {"*": "purple", "north": "purple_slot"}),
        box([-5.0, 16.3, -3.0], [10.0, 3.0, 5.0], "red"),

        # --- Renkli alt/orta sirt paketi (+Z, IMG_8567, IMG_8568, IMG_8576)
        # Bacaklarin arasina kadar inen sicak sari-turuncu alt sirt tuglasi
        box([-5.0, 9.6, 2.0], [10.0, 3.7, 4.4], "amber"),
        # Limon sarisi orta-alt sirt tuglasi
        box([-5.0, 13.3, 2.0], [10.0, 3.0, 4.4], "yellow"),
        # Parlak acik mavi orta sirt + iki yanda turkuaz sutunlar (IMG_8568)
        box([-2.5, 16.3, 2.0], [5.0, 5.0, 4.4], {"*": "azure", "south": "back_waist"}),
        box([-5.0, 16.3, 2.0], [2.5, 5.0, 4.4], "teal"),
        box([2.5, 16.3, 2.0], [2.5, 5.0, 4.4], "teal"),

        # --- Gogus turuncu kemer (6 stud genislik, one tasan parlak turuncu plaka - IMG_8565, IMG_8576)
        box([-7.5, 19.3, -5.5], [15.0, 1.3, 11.8], "orange"),

        # --- Ust gogus bandi (bordo, sol yanda turkuaz, sag yanda mavi/mor omuz yuvasi)
        box([-7.5, 20.6, -5.5], [15.0, 3.6, 11.2], {"*": "maroon", "north": "chest_front"}),
        # Sol yan goguste gorunen turkuaz serit (IMG_8570, IMG_8573)
        box([6.4, 20.6, 0.5], [1.2, 3.6, 4.8], "teal"),
        # Sag yan omuz alti koyu mavi + mor baglanti tuglalari (IMG_8565, IMG_8574)
        box([-7.7, 20.6, -2.8], [1.4, 4.6, 4.8], "blue"),
        box([-7.6, 23.0, 1.5], [1.3, 3.0, 3.6], "purple"),

        # --- Goz altindaki ince renkli seritler (mor, acik gri, turuncu - IMG_8572, IMG_8573)
        box([-4.8, 24.2, -5.4], [5.2, 1.0, 2.8], "purple"),
        box([0.8, 24.2, -5.2], [2.2, 1.0, 2.4], "lgrey"),
        box([3.0, 24.2, -5.4], [4.4, 1.0, 3.2], "orange"),
        box([-7.5, 24.2, -2.6], [15.0, 1.0, 8.2], "maroon"),

        # --- Ust kafa / yuz blogu (6x5 stud, on bordo, arka koseler siyah - IMG_8570, IMG_8573)
        box([-7.5, 25.2, -5.5], [15.0, 5.0, 11.2], {
            "north": "face_front", "south": "black",
            "east": "chest_sides", "west": "chest_sides",
            "up": "black", "down": "maroon",
        }),

        # --- Ust sirt zirhi / omuz paketi (+Z, IMG_8567, IMG_8568, IMG_8569)
        # Sol-arka sicak sari-turuncu + altinda ince krem serit
        box([0.2, 21.3, 5.4], [5.2, 3.4, 3.0], "amber"),
        box([0.2, 20.6, 5.4], [5.2, 0.8, 2.8], "tan"),
        # Sag-arka orta kahve blok + altinda ince kahve serit
        box([-4.8, 21.3, 5.4], [5.0, 3.4, 3.0], "brown"),
        box([-4.8, 20.6, 5.4], [5.0, 0.8, 2.8], "dbrown"),
        # Koyu gri yatay sirt bari
        box([-5.0, 24.7, 5.4], [10.4, 1.5, 3.0], "dgrey"),
        # Mercan-somoni kucuk egik takoz (sol-arka, IMG_8568, IMG_8569)
        box([2.8, 24.7, 6.2], [2.4, 1.7, 2.1], "coral", pivot=[4.0, 24.7, 7.2], rotation=[25, 0, 0]),
        # Turkuaz ust sirt tuglasi (IMG_8567, IMG_8568)
        box([-4.8, 26.2, 5.4], [9.6, 2.6, 3.0], "teal"),
        # Iki adet pudra-mavi egik takoz (sag-arka kenar, IMG_8567, IMG_8568)
        box([-6.0, 26.1, 6.0], [1.9, 2.2, 2.2], "powder", pivot=[-5.0, 27.2, 7.1], rotation=[0, 0, -22]),
        box([-5.8, 21.8, 5.8], [1.7, 2.5, 2.2], "powder", pivot=[-5.0, 23.0, 6.9], rotation=[0, 0, -18]),
        # Siyah ust sirt taci (IMG_8567, IMG_8568)
        box([-4.8, 28.8, 5.4], [9.6, 1.4, 2.8], "black"),

        # --- Kafa ustu mozaigi (6x5 stud, IMG_8573, IMG_8574, IMG_8575 birebir!)
        # Ana siyah kapak (sol-on ve sol-arka disi)
        box([-7.5, 30.2, -5.5], [12.5, 1.2, 11.2], "black"),
        # Arka-sol (+X, +Z) bordo 2x2 plaka + 2 bordo stud
        box([2.5, 30.2, 0.7], [5.0, 1.2, 5.0], "maroon"),
        stud_up(3.75, 31.4, 2.0, "maroon", "stud_top_m"),
        stud_up(3.75, 31.4, 4.4, "maroon", "stud_top_m"),
        # On-sol (+X, -Z) yari saydam gok mavisi 1x2 plaka + 2 parlak mavi stud
        box([5.0, 30.2, -5.5], [2.5, 1.4, 6.2], "trans_blue"),
        stud_up(6.25, 31.6, -4.1, "trans_blue", "stud_top_tb"),
        stud_up(6.25, 31.6, -1.6, "trans_blue", "stud_top_tb"),
        # Arka-sag (-X, +Z) parlak turkuaz 1x1 plaka + stud
        box([-5.0, 31.2, 3.0], [2.5, 0.45, 2.5], "teal"),
        stud_up(-3.75, 31.65, 4.25, "teal", "stud_top_t"),
        # On-sag (-X, -Z) bordo 1x1 plaka + stud ve on kosede siyah 1x1 stud
        box([-7.5, 31.2, -2.8], [2.5, 0.45, 2.5], "maroon"),
        stud_up(-6.25, 31.65, -1.55, "maroon", "stud_top_m"),
        stud_up(-6.25, 31.4, -4.2, "black", "stud_top_b"),
        # Orta-arka siyah 2x4 stud izgarasi (8 siyah stud, IMG_8574, IMG_8575)
        stud_up(-1.25, 31.4, -0.5, "black", "stud_top_b"),
        stud_up(1.25, 31.4, -0.5, "black", "stud_top_b"),
        stud_up(-1.25, 31.4, 1.9, "black", "stud_top_b"),
        stud_up(1.25, 31.4, 1.9, "black", "stud_top_b"),
        stud_up(-1.25, 31.4, 4.3, "black", "stud_top_b"),
        stud_up(1.25, 31.4, 4.3, "black", "stud_top_b"),
        # Sirt ustundeki siyah studlar
        stud_up(-1.25, 30.2, 6.8, "black", "stud_top_b"),
        stud_up(1.25, 30.2, 6.8, "black", "stud_top_b"),

        # --- IKONIK TEK LAZER GOZU (-Z on merkez, IMG_8565, IMG_8572, IMG_8574)
        # 1) Yari saydam yakut kirmizi 2x2 goz govdesi (one cikan)
        box([-2.4, 25.1, -9.2], [4.8, 4.8, 3.8], "eye_ruby"),
        # 2) Parlak yesil 2x2 kare on cerceve
        box([-2.6, 24.9, -10.4], [5.2, 5.2, 1.3], {"*": "eye_green", "north": "eye_bezel"}),
        # 3) Parlayan mor-mavi yuvarlak lazer mercegi (sekizgen govde + on duz daire mercek, TAM ISIMA!)
        box([-1.25, 26.25, -11.38], [2.5, 2.5, 1.05], {"*": "eye_purple", "north": "eye_lens"},
            pivot=[0.0, 27.5, -10.85], rotation=[0, 0, 45]),
        box([-1.30, 26.20, -11.50], [2.6, 2.6, 1.15], {"*": "eye_purple", "north": "eye_lens"}),
    ]
    bones.append({
        "name": "robot_body",
        "parent": "root",
        "pivot": [0.0, 12.0, 0.0],
        "cubes": body,
    })

    # 5. SAG KOL (-X: kirmizi ust kol + bej ic serit + siyah dirsek + uzun parlak yesil on kol + koyu gri arka)
    # Ust kol +38 deg egik (asagi-arkaya), on kol -52 deg (tam 90 deg dirsek, IMG_8566!).
    ra_piv = [-9.2, 26.5, -0.2]
    ra_rot = [38, 0, 0]
    ra_cubes = [
        # Bej/krem ic serit (omuzla kirmizi blok arasinda, IMG_8565, IMG_8566, IMG_8574)
        box([-9.2, 16.5, -2.3], [1.3, 10.6, 4.8], "tan", pivot=ra_piv, rotation=ra_rot),
        # Parlak kirmizi ust kol tuglasi
        box([-11.8, 21.0, -2.5], [2.6, 6.2, 5.0], "red", pivot=ra_piv, rotation=ra_rot),
        # Siyah dirsek tuglasi (kirmizinin hemen altinda, 8 siyah stud ile, IMG_8566, IMG_8567)
        box([-12.0, 15.8, -2.5], [2.8, 5.3, 5.0], "black", pivot=ra_piv, rotation=ra_rot),
        # Koyu kahve dirsek arka destek plakasi (IMG_8567)
        box([-11.7, 15.8, 2.3], [2.5, 5.0, 1.2], "dbrown", pivot=ra_piv, rotation=ra_rot),
    ]
    # Kirmizi ust kol ve siyah dirsek uzerindeki dis (-X) 3B stud'lar
    for cy in (25.6, 23.1):
        for cz in (-1.2, 1.2):
            ra_cubes.append(stud_x(-11.8, cy, cz, -1, "red", "stud_top_r", ra_piv, ra_rot))
    for cy in (19.8, 17.3):
        for cz in (-1.2, 1.2):
            ra_cubes.append(stud_x(-12.0, cy, cz, -1, "black", "stud_top_b", ra_piv, ra_rot))

    bones.append({
        "name": "robot_right_arm",
        "parent": "robot_body",
        "pivot": [-8.2, 25.8, -0.2],
        "cubes": ra_cubes,
    })

    # Sag on kol (dirsekten tam 90 deg aciyla asagi-one -52 deg uzanan uzun yesil + koyu gri kol!)
    # Ust kolun alt merkezi (y=15.8, z=0) +38 deg donunce -> (y=18.2, z=6.6)
    rf_piv = [-10.0, 18.2, 6.6]
    rf_rot = [-52, 0, 0]
    rf_cubes = [
        # Parlak yesil 2x6 on kol tuglasi (IMG_8565, IMG_8566, IMG_8567)
        box([-11.7, 3.6, 4.1], [2.6, 15.6, 5.0], "green", pivot=rf_piv, rotation=rf_rot),
        # Koyu gri ic destek plakasi (yesil tuglanin ic yuzunde, IMG_8565, IMG_8566)
        box([-9.1, 3.6, 4.1], [1.3, 15.6, 5.0], "dgrey", pivot=rf_piv, rotation=rf_rot),
    ]
    # 10 adet yesil Lego stud (2 sira x 5, dirsekle cakismadan tam hizali)
    for idx in range(5):
        cy = 5.0 + idx * 2.45
        for cz in (5.4, 7.8):
            rf_cubes.append(stud_x(-11.7, cy, cz, -1, "green", "stud_top_g", rf_piv, rf_rot))

    bones.append({
        "name": "robot_right_forearm",
        "parent": "robot_right_arm",
        "pivot": [-10.0, 18.2, 6.6],
        "cubes": rf_cubes,
    })

    # 6. SOL KOL (+X: koyu kahve ic destek + kirmizi 2x4 ust kol + koyu gri 2x6 on kol + sari ic plaka)
    la_piv = [9.2, 26.5, -0.2]
    la_rot = [38, 0, 0]
    la_cubes = [
        # Koyu kahve ic destek plakasi (IMG_8568, IMG_8573)
        box([7.9, 16.5, -2.4], [1.3, 10.5, 4.9], "dbrown", pivot=la_piv, rotation=la_rot),
        # Parlak kirmizi 2x4 ust kol tuglasi (IMG_8569, IMG_8570, IMG_8571)
        box([9.2, 16.5, -2.5], [2.6, 10.5, 5.0], "red", pivot=la_piv, rotation=la_rot),
    ]
    # 8 adet parlak kirmizi Lego stud (+X dis yuzde)
    for idx in range(4):
        cy = 18.0 + idx * 2.45
        for cz in (-1.2, 1.2):
            la_cubes.append(stud_x(11.8, cy, cz, +1, "red", "stud_top_r", la_piv, la_rot))

    bones.append({
        "name": "robot_left_arm",
        "parent": "robot_body",
        "pivot": [8.2, 25.8, -0.2],
        "cubes": la_cubes,
    })

    # Sol on kol (koyu gri 2x6 tugla + parlak sari ic plaka, tam 90 deg dirsek -52 deg, IMG_8570!)
    lf_piv = [10.0, 18.2, 6.6]
    lf_rot = [-52, 0, 0]
    lf_cubes = [
        # Koyu gri 2x6 on kol tuglasi
        box([9.1, 3.6, 4.1], [2.6, 15.6, 5.0], "dgrey", pivot=lf_piv, rotation=lf_rot),
        # Parlak sari/kehribar ic plaka (IMG_8565, IMG_8566, IMG_8570, IMG_8571)
        box([7.8, 3.6, 4.1], [1.3, 15.6, 5.0], "amber", pivot=lf_piv, rotation=lf_rot),
    ]
    # 10 adet koyu gri Lego stud (+X dis yuzde, kirmizi dirsekle tam hizali)
    for idx in range(5):
        cy = 5.0 + idx * 2.45
        for cz in (5.4, 7.8):
            lf_cubes.append(stud_x(11.7, cy, cz, +1, "dgrey", "stud_top_dg", lf_piv, lf_rot))

    bones.append({
        "name": "robot_left_forearm",
        "parent": "robot_left_arm",
        "pivot": [10.0, 18.2, 6.6],
        "cubes": lf_cubes,
    })

    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.stnt_lego_robot",
                    "texture_width": TEX_W,
                    "texture_height": TEX_H,
                    "visible_bounds_width": 4,
                    "visible_bounds_height": 5,
                    "visible_bounds_offset": [0, 1.5, 0],
                },
                "bones": bones,
            }
        ],
    }


def build_hud_geometry():
    """Morphed oyuncunun ejderha-tarzi can bari icin gorunmez (0 kup) geometri."""
    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [
            {
                "description": {
                    "identifier": "geometry.stnt_lego_robot_hud",
                    "texture_width": 16,
                    "texture_height": 16,
                    "visible_bounds_width": 1,
                    "visible_bounds_height": 1,
                    "visible_bounds_offset": [0, 0, 0],
                },
                "bones": [{"name": "root", "pivot": [0, 0, 0]}],
            }
        ],
    }


def build_animation():
    """Hem bagimsiz Lego Robot mob'u hem de donusmus oyuncu icin kol/bacak yuruyus + vurus animasyonu.

    query.modified_distance_moved & query.modified_move_speed hem ozel mob'larda
    hem minecraft:player'da dogrudan calisir (dururken bacak/kol hayalet gibi kaymaz).
    """
    stride = "math.cos(query.modified_distance_moved * 38.17) * math.min(1.0, query.modified_move_speed * 2.6)"
    sin_s = "math.sin(query.modified_distance_moved * 38.17) * math.min(1.0, query.modified_move_speed * 2.6)"
    return {
        "format_version": "1.8.0",
        "animations": {
            "animation.stnt_lego_robot.move": {
                "loop": True,
                "bones": {
                    "robot_right_leg": {
                        "rotation": [f"({stride}) * 42.0", 0, 0],
                    },
                    "robot_left_leg": {
                        "rotation": [f"-({stride}) * 42.0", 0, 0],
                    },
                    "robot_right_arm": {
                        "rotation": [
                            f"-({stride}) * 40.0 - math.sin((variable.attack_time ?? 0) * 180.0) * 72.0",
                            0,
                            "math.sin(query.life_time * 95.0) * 2.5",
                        ],
                    },
                    "robot_left_arm": {
                        "rotation": [
                            f"({stride}) * 40.0 - math.sin((variable.attack_time ?? 0) * 180.0) * 32.0",
                            0,
                            "-math.sin(query.life_time * 95.0) * 2.5",
                        ],
                    },
                    "robot_right_forearm": {
                        "rotation": [
                            f"-math.abs({sin_s}) * 14.0 - math.sin((variable.attack_time ?? 0) * 180.0) * 18.0",
                            0,
                            0,
                        ],
                    },
                    "robot_left_forearm": {
                        "rotation": [
                            f"-math.abs({stride}) * 14.0",
                            0,
                            0,
                        ],
                    },
                    "robot_body": {
                        "rotation": [
                            f"math.abs({stride}) * 3.0",
                            f"({sin_s}) * 4.5",
                            0,
                        ],
                    },
                },
            }
        },
    }


# ------------------------------------------------------- Mor Lazer Parcacigi
def build_purple_laser_particle():
    """Parlak mor lazer isini parcacigi (particles_add -> parlak neon mor cekirdek)."""
    return {
        "format_version": "1.10.0",
        "particle_effect": {
            "description": {
                "identifier": "stnt:purple_laser",
                "basic_render_parameters": {
                    "material": "particles_add",
                    "texture": "textures/particle/stnt_purple_laser",
                },
            },
            "components": {
                "minecraft:emitter_rate_instant": {
                    "num_particles": 2,
                },
                "minecraft:emitter_lifetime_once": {
                    "active_time": 0.1,
                },
                "minecraft:emitter_shape_point": {
                    "offset": [0, 0, 0],
                },
                "minecraft:particle_lifetime_expression": {
                    "max_lifetime": 0.32,
                },
                "minecraft:particle_initial_speed": 0.0,
                "minecraft:particle_appearance_billboard": {
                    "size": [
                        "0.22 * (1.0 - variable.particle_age / variable.particle_lifetime * 0.65)",
                        "0.22 * (1.0 - variable.particle_age / variable.particle_lifetime * 0.65)",
                    ],
                    "facing_camera_mode": "lookat_xyz",
                    "uv": {
                        "texture_width": 32,
                        "texture_height": 32,
                        "uv": [0, 0],
                        "uv_size": [32, 32],
                    },
                },
                "minecraft:particle_appearance_tinting": {
                    "color": [0.88, 0.30, 1.0, 1.0],
                },
            },
        },
    }


def paint_purple_laser_tex():
    """32x32 parlayan mor lazer kuresi (ortasi beyaz-eflatun, cevresi neon mor hale)."""
    cv = Canvas(32, 32, (0, 0, 0, 0))
    for y in range(32):
        for x in range(32):
            d = math.hypot(x + 0.5 - 16.0, y + 0.5 - 16.0) / 15.5
            if d >= 1.0:
                continue
            core = max(0.0, 1.0 - d / 0.42) ** 1.6
            halo = max(0.0, 1.0 - d) ** 2.2
            r = clamp(255 * min(1.0, core * 1.0 + halo * 0.78))
            g = clamp(255 * min(1.0, core * 0.88 + halo * 0.14))
            b = clamp(255 * min(1.0, core * 1.0 + halo * 1.0))
            a = clamp(255 * min(1.0, core + halo * 0.92))
            cv.set_px(x, y, r, g, b, a)
    return cv


# ------------------------------------------------------- 64x64 Envanter Ikonu
def build_icon():
    """64x64 saydam arkaplanli Lego Robot envanter simgesi (yesil kare goz, mor mercek,
    turuncu kemer, yesil/gri asimetrik kollar, beyaz/bordo bacaklar)."""
    cv = Canvas(64, 64, (0, 0, 0, 0))
    # Bacaklar: sag beyaz (solda gorunen), sol bordo + siyah ayak (sagda gorunen)
    cv.rounded_rect(19, 44, 28, 57, 1, (236, 238, 242, 255))
    cv.fill_rect(18, 56, 29, 60, (244, 246, 248, 255))        # beyaz ayak
    cv.fill_rect(19, 41, 28, 45, (108, 26, 26, 255))          # bordo ust bacak
    cv.fill_rect(19, 39, 28, 42, (206, 28, 28, 255))          # kirmizi mentese

    cv.rounded_rect(36, 41, 45, 57, 1, (104, 26, 26, 255))    # bordo bacak
    cv.fill_rect(35, 56, 46, 60, (26, 28, 32, 255))           # siyah ayak
    cv.fill_rect(36, 39, 45, 42, (206, 28, 28, 255))          # kirmizi mentese

    # Mavi kalca bari + kirmizi/bordo/mor bel
    cv.fill_rect(17, 36, 47, 39, (30, 88, 198, 255))
    cv.fill_rect(22, 31, 32, 36, (104, 26, 26, 255))
    cv.fill_rect(32, 31, 42, 36, (102, 54, 136, 255))
    cv.fill_rect(22, 27, 42, 31, (206, 26, 26, 255))

    # Turuncu kemer + bordo gogus/kafa + siyah ust kapak + renkli ust studlar
    cv.fill_rect(17, 25, 47, 28, (242, 128, 16, 255))
    cv.rounded_rect(17, 10, 47, 25, 2, (104, 26, 26, 255))
    cv.fill_rect(17, 8, 47, 11, (28, 30, 34, 255))
    # Ust stud'lar (kirmizi, siyah, turkuaz, mavi)
    cv.fill_rect(19, 6, 23, 8, (132, 34, 34, 255))
    cv.fill_rect(26, 5, 36, 8, (46, 48, 54, 255))
    cv.fill_rect(41, 5, 46, 8, (32, 168, 246, 255))

    # Sag kol (ekranda sol: kirmizi ust + parlak yesil on kol + gri kenar)
    cv.rounded_rect(8, 13, 16, 28, 2, (206, 28, 28, 255))
    cv.rounded_rect(7, 27, 15, 48, 2, (26, 174, 58, 255))
    cv.fill_rect(14, 28, 17, 47, (84, 88, 94, 255))
    for sy in (30, 35, 40, 44):
        cv.aa_circle(10.5, sy, 1.5, (52, 214, 86, 255))

    # Sol kol (ekranda sag: kirmizi ust + koyu gri on kol + sari ic kenar)
    cv.rounded_rect(48, 13, 56, 28, 2, (206, 28, 28, 255))
    cv.rounded_rect(49, 27, 57, 48, 2, (84, 88, 94, 255))
    cv.fill_rect(47, 28, 50, 47, (240, 174, 22, 255))
    for sy in (30, 35, 40, 44):
        cv.aa_circle(53.5, sy, 1.5, (118, 122, 130, 255))

    # Ikonik yesil kare goz + yakut kenar + parlayan mor lazer mercegi!
    cv.fill_rect(25, 11, 39, 24, (186, 22, 38, 255))
    cv.rounded_rect(26, 11, 38, 23, 1, (28, 184, 62, 255))
    cv.aa_circle(32.0, 17.0, 4.6, (94, 72, 210, 255))
    cv.aa_circle(32.0, 17.0, 3.4, (164, 116, 255, 255))
    cv.aa_circle(31.2, 16.2, 1.5, (240, 218, 255, 255))
    return cv


def build_held_block_icon():
    """64x64 Tutulan Blok (robot_blogu) ikonu: mor enerji halkasi icinde tas/lego blogu."""
    cv = Canvas(64, 64, (0, 0, 0, 0))
    # Mor enerji halesi
    cv.aa_circle(32, 32, 24, (148, 66, 232, 95))
    cv.aa_circle(32, 32, 19, (196, 120, 255, 130))
    # 3B gorunumlu Lego/tas blogu (ust, sol-on, sag-on yuz)
    cv.rounded_rect(16, 18, 48, 48, 3, (112, 118, 128, 255))
    cv.fill_rect(18, 20, 46, 28, (158, 166, 178, 255))        # ust yuz
    cv.fill_rect(18, 28, 32, 46, (124, 130, 140, 255))        # sol yuz
    cv.fill_rect(32, 28, 46, 46, (86, 92, 102, 255))          # sag yuz
    # Ustte 2 Lego stud cikintisi
    for sx in (24, 38):
        cv.rounded_rect(sx - 3, 14, sx + 5, 20, 2, (176, 184, 196, 255))
        cv.fill_rect(sx - 2, 14, sx + 4, 16, (216, 224, 236, 255))
    # Robotun iki taraftan tutan mor enerji pence cizgileri
    cv.rounded_rect(9, 24, 15, 42, 2, (178, 86, 255, 255))
    cv.rounded_rect(49, 24, 55, 42, 2, (178, 86, 255, 255))
    cv.fill_rect(11, 27, 14, 39, (236, 198, 255, 255))
    cv.fill_rect(50, 27, 53, 39, (236, 198, 255, 255))
    return cv


# ------------------------------------------------------- Ozel Robot Sesleri (OGG)
def save_ogg(samples, path):
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    pcm = bytearray()
    for s in samples:
        v = max(-1.0, min(1.0, s))
        pcm.extend(struct.pack("<h", int(v * 32767)))
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=False) as tf:
        wav_path = tf.name
    try:
        with wave.open(wav_path, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SR)
            wf.writeframes(bytes(pcm))
        subprocess.run(
            ["sndfile-convert", "-vorbis", wav_path, path],
            check=True,
        )
    finally:
        if os.path.exists(wav_path):
            os.remove(wav_path)


def generate_sounds():
    # 1. Mor lazer atesi (0.34 sn: keskin sci-fi lazer cizirtisi + mor enerji titreşimi)
    n_las = int(SR * 0.34)
    las = []
    ph1 = ph2 = 0.0
    for i in range(n_las):
        t = i / SR
        u = i / n_las
        env = min(1.0, t / 0.008) * math.exp(-5.8 * u)
        freq = 2100.0 * math.exp(-4.2 * u) + 290.0
        ph1 += 2.0 * math.pi * freq / SR
        ph2 += 2.0 * math.pi * (freq * 1.5 + 140.0 * math.sin(2.0 * math.pi * 65.0 * t)) / SR
        sig = (0.58 * math.sin(ph1) + 0.28 * math.sin(ph2)
               + 0.14 * math.sin(3.0 * ph1))
        # Hafif doygunluk (keskin lazer tınısı)
        las.append(math.tanh(sig * 1.8) * env * 0.85)
    save_ogg(las, os.path.join(OUT_DIR, "robot_laser.ogg"))

    # 2. Yari canda yenilenme sesi (0.65 sn: robotik yukselen kristal enerji akoru)
    n_heal = int(SR * 0.65)
    heal = []
    notes = [(0.00, 523.25), (0.11, 659.25), (0.22, 783.99), (0.33, 1046.50)]
    for i in range(n_heal):
        t = i / SR
        val = 0.0
        for t0, f0 in notes:
            if t >= t0:
                dt = t - t0
                e = min(1.0, dt / 0.015) * math.exp(-4.5 * dt)
                val += e * (0.65 * math.sin(2.0 * math.pi * f0 * dt)
                            + 0.25 * math.sin(2.0 * math.pi * f0 * 2.0 * dt)
                            + 0.10 * math.sin(2.0 * math.pi * f0 * 3.0 * dt))
        heal.append(max(-0.85, min(0.85, val * 0.45)))
    save_ogg(heal, os.path.join(OUT_DIR, "robot_heal.ogg"))


# ------------------------------------------------------- 6 Acili 3B Onizleme
def rot_pt(p, piv, rot):
    x, y, z = p[0] - piv[0], p[1] - piv[1], p[2] - piv[2]
    rx, ry, rz = [math.radians(a) for a in rot]
    if rx:
        c, s = math.cos(rx), math.sin(rx)
        y, z = y * c + z * s, -y * s + z * c
    if ry:
        c, s = math.cos(ry), math.sin(ry)
        x, z = x * c + z * s, -x * s + z * c
    if rz:
        c, s = math.cos(rz), math.sin(rz)
        x, y = x * c + y * s, -x * s + y * c
    return (x + piv[0], y + piv[1], z + piv[2])


def render_preview(geo, atlas_cv, out_path):
    """6 acidan (On 3/4, Arka 3/4, Sag Yan, Sol Yan, Ust, On Duz) UV dokulu onizleme."""
    pw, ph = 280, 280
    full = Canvas(pw * 3, ph * 2, (34, 40, 48, 255))
    bones = geo["minecraft:geometry"][0]["bones"]

    quads = []
    for bone in bones:
        for cube in bone.get("cubes", []):
            ox, oy, oz = cube["origin"]
            sx, sy, sz = cube["size"]
            piv = cube.get("pivot", bone.get("pivot", [0, 0, 0]))
            rot = cube.get("rotation", [0, 0, 0])
            corners = [
                (ox, oy, oz), (ox + sx, oy, oz), (ox + sx, oy + sy, oz), (ox, oy + sy, oz),
                (ox, oy, oz + sz), (ox + sx, oy, oz + sz), (ox + sx, oy + sy, oz + sz), (ox, oy + sy, oz + sz),
            ]
            if any(rot):
                corners = [rot_pt(p, piv, rot) for p in corners]
            uv_map = cube["uv"]
            face_defs = [
                ("north", (3, 2, 1, 0)),
                ("south", (6, 7, 4, 5)),
                ("west",  (2, 6, 5, 1)),
                ("east",  (7, 3, 0, 4)),
                ("up",    (7, 6, 2, 3)),
                ("down",  (0, 1, 5, 4)),
            ]
            for fname, idxs in face_defs:
                pts = [corners[i] for i in idxs]
                ux, uy, uz = pts[1][0] - pts[0][0], pts[1][1] - pts[0][1], pts[1][2] - pts[0][2]
                vx, vy, vz = pts[3][0] - pts[0][0], pts[3][1] - pts[0][1], pts[3][2] - pts[0][2]
                nx = uy * vz - uz * vy
                ny = uz * vx - ux * vz
                nz = ux * vy - uy * vx
                nl = math.hypot(nx, ny, nz) or 1.0
                quads.append((pts, uv_map[fname], (nx / nl, ny / nl, nz / nl)))

    views = [
        (0,      0,  -28, 16, 5.4),   # On-sag 3/4 (IMG_8565 acisi!)
        (pw,     0,   32, 16, 5.4),   # On-sol 3/4 (IMG_8571 acisi!)
        (pw * 2, 0,  155, 18, 5.4),   # Arka 3/4 (IMG_8567/8568 acisi!)
        (0,      ph, -82, 10, 5.4),   # Sag yan (yesil kol - IMG_8566)
        (pw,     ph,  82, 10, 5.4),   # Sol yan (gri/sari kol - IMG_8570)
        (pw * 2, ph,   0, 74, 5.0),   # Ustten (kafa stud mozaigi - IMG_8575)
    ]
    tex = atlas_cv.buf
    tw, th = atlas_cv.w, atlas_cv.h

    for ox_v, oy_v, yaw_d, pitch_d, sc in views:
        full.fill_rect(ox_v, oy_v, ox_v + pw, oy_v + ph, (42, 48, 58, 255), overwrite=True)
        yaw, pitch = math.radians(yaw_d), math.radians(pitch_d)
        cy, sy = math.cos(yaw), math.sin(yaw)
        cp, sp = math.cos(pitch), math.sin(pitch)
        zbuf = [-1e9] * (pw * ph)

        def proj(p):
            x, y, z = -p[0], p[1] - 16.0, p[2]
            x1 = x * cy - z * sy
            z1 = x * sy + z * cy
            y2 = y * cp - z1 * sp
            z2 = y * sp + z1 * cp
            persp = 200.0 / (200.0 - z2)
            return (ox_v + pw * 0.5 + x1 * sc * persp, oy_v + ph * 0.52 - y2 * sc * persp, z2)

        lx, ly, lz = -0.35, 0.82, -0.45
        for pts, uv_r, nrm in quads:
            pp = [proj(p) for p in pts]
            u0, v0 = uv_r["uv"]
            uw, vh = uv_r["uv_size"]
            shade = 0.62 + 0.38 * max(0.0, abs(nrm[0] * lx + nrm[1] * ly + nrm[2] * lz) * 0.55 + max(0.0, nrm[1]) * 0.65)
            for tri in ((0, 1, 2, (0, 0), (1, 0), (1, 1)), (0, 2, 3, (0, 0), (1, 1), (0, 1))):
                a, b, c = pp[tri[0]], pp[tri[1]], pp[tri[2]]
                ua, ub, uc = tri[3], tri[4], tri[5]
                minx = max(ox_v, int(min(a[0], b[0], c[0])))
                maxx = min(ox_v + pw - 1, int(max(a[0], b[0], c[0])) + 1)
                miny = max(oy_v, int(min(a[1], b[1], c[1])))
                maxy = min(oy_v + ph - 1, int(max(a[1], b[1], c[1])) + 1)
                denom = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
                if abs(denom) < 1e-4:
                    continue
                inv_d = 1.0 / denom
                for y in range(miny, maxy):
                    py = y + 0.5
                    rz = (y - oy_v) * pw - ox_v
                    for x in range(minx, maxx):
                        px = x + 0.5
                        w1 = ((b[1] - c[1]) * (px - c[0]) + (c[0] - b[0]) * (py - c[1])) * inv_d
                        if w1 < -0.001:
                            continue
                        w2 = ((c[1] - a[1]) * (px - c[0]) + (a[0] - c[0]) * (py - c[1])) * inv_d
                        if w2 < -0.001:
                            continue
                        w3 = 1.0 - w1 - w2
                        if w3 < -0.001:
                            continue
                        pz = w1 * a[2] + w2 * b[2] + w3 * c[2]
                        zi = rz + x
                        if pz < zbuf[zi] - 0.1:
                            continue
                        zbuf[zi] = pz
                        tu = u0 + (w1 * ua[0] + w2 * ub[0] + w3 * uc[0]) * uw
                        tv = v0 + (w1 * ua[1] + w2 * ub[1] + w3 * uc[1]) * vh
                        tx = max(0, min(tw - 1, int(tu)))
                        ty = max(0, min(th - 1, int(tv)))
                        idx = (ty * tw + tx) * 4
                        # Dusuk alpha entity_emissive_alpha'da PARLAR -> golgelenmez
                        emiss = 1.0 - (tex[idx + 3] / 255.0)
                        sh = shade * (1.0 - emiss) + 1.15 * emiss
                        full.set_px(x, y, tex[idx] * sh, tex[idx + 1] * sh, tex[idx + 2] * sh, 255)
    write_png_rgba(out_path, full.buf, full.w, full.h)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", help="6 acili 3B onizleme PNG yolu")
    args = ap.parse_args()

    os.makedirs(OUT_DIR, exist_ok=True)
    # UV cakisimi kontrolu (2px bleed dahil)
    items_uv = list(UV.items())
    for i in range(len(items_uv)):
        k1, (u1, v1, w1, h1) = items_uv[i]
        assert 2 <= u1 and 2 <= v1 and u1 + w1 <= TEX_W - 2 and v1 + h1 <= TEX_H - 2, f"UV tasma: {k1}"
        for j in range(i + 1, len(items_uv)):
            k2, (u2, v2, w2, h2) = items_uv[j]
            if not (u1 + w1 + 4 <= u2 or u2 + w2 + 4 <= u1 or v1 + h1 + 4 <= v2 or v2 + h2 + 4 <= v1):
                raise AssertionError(f"UV cakisimi: {k1} <-> {k2}")

    geo = build_geometry()
    hud_geo = build_hud_geometry()
    anim = build_animation()
    part = build_purple_laser_particle()
    atlas = paint_atlas()
    icon = build_icon()
    held_icon = build_held_block_icon()
    laser_tex = paint_purple_laser_tex()

    with open(os.path.join(CUSTOM, "lego_robot.geo.json"), "w", encoding="utf-8") as f:
        json.dump(geo, f, indent=2, ensure_ascii=False)
    with open(os.path.join(CUSTOM, "lego_robot_hud.geo.json"), "w", encoding="utf-8") as f:
        json.dump(hud_geo, f, indent=2, ensure_ascii=False)
    with open(os.path.join(CUSTOM, "lego_robot.animation.json"), "w", encoding="utf-8") as f:
        json.dump(anim, f, indent=2, ensure_ascii=False)
    with open(os.path.join(OUT_DIR, "purple_laser.particle.json"), "w", encoding="utf-8") as f:
        json.dump(part, f, indent=2, ensure_ascii=False)

    write_png_rgba(os.path.join(OUT_DIR, "lego_robot.png"), atlas.buf, TEX_W, TEX_H)
    write_png_rgba(os.path.join(OUT_DIR, "lego_robot_icon.png"), icon.buf, 64, 64)
    write_png_rgba(os.path.join(OUT_DIR, "robot_blogu_icon.png"), held_icon.buf, 64, 64)
    write_png_rgba(os.path.join(OUT_DIR, "stnt_purple_laser.png"), laser_tex.buf, 32, 32)
    generate_sounds()

    cube_count = sum(len(b.get("cubes", [])) for b in geo["minecraft:geometry"][0]["bones"])
    print(f"uretildi: lego_robot.geo.json ({cube_count} kup), animasyon, doku, parcacik, 2 ses -> {OUT_DIR}")

    if args.preview:
        render_preview(geo, atlas, args.preview)
        icon_prev = os.path.splitext(args.preview)[0] + "_icon.png"
        write_png_rgba(icon_prev, icon.buf, 64, 64)
        print(f"onizleme: {args.preview} + {icon_prev}")


if __name__ == "__main__":
    main()
