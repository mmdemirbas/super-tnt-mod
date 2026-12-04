#!/usr/bin/env python3
"""Gercekci Sari Murat 131 (34 MRT 131) 3B model, animasyon, doku ve ikon uretici.

Ciktilar bedrock/custom/ altina yazilir; bedrock/build.py bunlari pakete
kopyalar (derleme hizli kalir). Tekrar uretmek icin:

    python3 bedrock/tools/gen_sari_araba.py
    python3 bedrock/tools/gen_sari_araba.py --preview tmp/araba/preview_3d.png
"""
import argparse
import json
import math
import os
import struct
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
BEDROCK = os.path.dirname(HERE)
CUSTOM = os.path.join(BEDROCK, "custom")

TEX_W = 1024
TEX_H = 1024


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


class Canvas:
    def __init__(self, w, h, bg=(0, 0, 0, 0)):
        self.w = w
        self.h = h
        self.buf = bytearray(bytes(bg) * (w * h))

    def blend_px(self, x, y, r, g, b, a):
        if x < 0 or y < 0 or x >= self.w or y >= self.h or a <= 0:
            return
        idx = (y * self.w + x) * 4
        if a >= 255:
            self.buf[idx] = r
            self.buf[idx + 1] = g
            self.buf[idx + 2] = b
            self.buf[idx + 3] = 255
            return
        da = self.buf[idx + 3]
        if da == 0:
            self.buf[idx] = r
            self.buf[idx + 1] = g
            self.buf[idx + 2] = b
            self.buf[idx + 3] = a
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

    def set_px(self, x, y, r, g, b, a=255):
        if 0 <= x < self.w and 0 <= y < self.h:
            idx = (y * self.w + x) * 4
            self.buf[idx] = r
            self.buf[idx + 1] = g
            self.buf[idx + 2] = b
            self.buf[idx + 3] = a

    def fill_rect(self, x0, y0, x1, y1, color):
        x0 = max(0, int(x0))
        y0 = max(0, int(y0))
        x1 = min(self.w, int(x1))
        y1 = min(self.h, int(y1))
        if x0 >= x1 or y0 >= y1:
            return
        r, g, b = color[0], color[1], color[2]
        a = color[3] if len(color) > 3 else 255
        if a == 255:
            row = bytes((r, g, b, 255)) * (x1 - x0)
            stride = self.w * 4
            for y in range(y0, y1):
                i = y * stride + x0 * 4
                self.buf[i:i + len(row)] = row
        else:
            for y in range(y0, y1):
                for x in range(x0, x1):
                    self.blend_px(x, y, r, g, b, a)

    def vgrad(self, x0, y0, x1, y1, stops):
        """stops: [(t, (r,g,b[,a])), ...] t in 0..1"""
        x0 = max(0, int(x0))
        y0 = max(0, int(y0))
        x1 = min(self.w, int(x1))
        y1 = min(self.h, int(y1))
        if x0 >= x1 or y0 >= y1:
            return
        span = max(1, y1 - y0 - 1)
        stride = self.w * 4
        n = x1 - x0
        for y in range(y0, y1):
            t = (y - y0) / span
            c = sample_stops(stops, t)
            a = c[3] if len(c) > 3 else 255
            row = bytes((c[0], c[1], c[2], a)) * n
            i = y * stride + x0 * 4
            self.buf[i:i + len(row)] = row

    def hgrad(self, x0, y0, x1, y1, stops):
        x0 = max(0, int(x0))
        y0 = max(0, int(y0))
        x1 = min(self.w, int(x1))
        y1 = min(self.h, int(y1))
        if x0 >= x1 or y0 >= y1:
            return
        span = max(1, x1 - x0 - 1)
        row = bytearray((x1 - x0) * 4)
        for dx in range(x1 - x0):
            c = sample_stops(stops, dx / span)
            a = c[3] if len(c) > 3 else 255
            j = dx * 4
            row[j:j + 4] = bytes((c[0], c[1], c[2], a))
        stride = self.w * 4
        for y in range(y0, y1):
            i = y * stride + x0 * 4
            self.buf[i:i + len(row)] = row

    def stroke_rect(self, x0, y0, x1, y1, t, color):
        self.fill_rect(x0, y0, x1, y0 + t, color)
        self.fill_rect(x0, y1 - t, x1, y1, color)
        self.fill_rect(x0, y0, x0 + t, y1, color)
        self.fill_rect(x1 - t, y0, x1, y1, color)

    def rounded_rect(self, x0, y0, x1, y1, rad, color):
        r, g, b = color[0], color[1], color[2]
        a = color[3] if len(color) > 3 else 255
        ix0, iy0 = max(0, int(x0) - 1), max(0, int(y0) - 1)
        ix1, iy1 = min(self.w, int(x1) + 2), min(self.h, int(y1) + 2)
        cx0, cy0 = x0 + rad, y0 + rad
        cx1, cy1 = x1 - rad, y1 - rad
        for y in range(iy0, iy1):
            py = y + 0.5
            dy = 0.0
            if py < cy0:
                dy = cy0 - py
            elif py > cy1:
                dy = py - cy1
            for x in range(ix0, ix1):
                px = x + 0.5
                dx = 0.0
                if px < cx0:
                    dx = cx0 - px
                elif px > cx1:
                    dx = px - cx1
                dist = math.hypot(dx, dy) - rad
                if dist <= -0.5:
                    self.blend_px(x, y, r, g, b, a)
                elif dist < 0.5:
                    cov = 0.5 - dist
                    self.blend_px(x, y, r, g, b, clamp(a * cov))

    def aa_circle(self, cx, cy, rad, color):
        r, g, b = color[0], color[1], color[2]
        a = color[3] if len(color) > 3 else 255
        ix0, iy0 = max(0, int(cx - rad - 2)), max(0, int(cy - rad - 2))
        ix1, iy1 = min(self.w, int(cx + rad + 3)), min(self.h, int(cy + rad + 3))
        for y in range(iy0, iy1):
            dy = y + 0.5 - cy
            for x in range(ix0, ix1):
                dx = x + 0.5 - cx
                dist = math.hypot(dx, dy) - rad
                if dist <= -0.5:
                    self.blend_px(x, y, r, g, b, a)
                elif dist < 0.5:
                    self.blend_px(x, y, r, g, b, clamp(a * (0.5 - dist)))

    def aa_ring(self, cx, cy, r_out, r_in, color):
        r, g, b = color[0], color[1], color[2]
        a = color[3] if len(color) > 3 else 255
        ix0, iy0 = max(0, int(cx - r_out - 2)), max(0, int(cy - r_out - 2))
        ix1, iy1 = min(self.w, int(cx + r_out + 3)), min(self.h, int(cy + r_out + 3))
        for y in range(iy0, iy1):
            dy = y + 0.5 - cy
            for x in range(ix0, ix1):
                dx = x + 0.5 - cx
                d = math.hypot(dx, dy)
                co = min(1.0, max(0.0, r_out + 0.5 - d))
                ci = min(1.0, max(0.0, d - (r_in - 0.5)))
                cov = co * ci
                if cov > 0.0:
                    self.blend_px(x, y, r, g, b, clamp(a * cov))

    def aa_line(self, x0, y0, x1, y1, thick, color):
        r, g, b = color[0], color[1], color[2]
        a = color[3] if len(color) > 3 else 255
        hr = thick * 0.5
        ix0 = max(0, int(min(x0, x1) - hr - 2))
        iy0 = max(0, int(min(y0, y1) - hr - 2))
        ix1 = min(self.w, int(max(x0, x1) + hr + 3))
        iy1 = min(self.h, int(max(y0, y1) + hr + 3))
        vx, vy = x1 - x0, y1 - y0
        l2 = vx * vx + vy * vy
        for y in range(iy0, iy1):
            py = y + 0.5
            for x in range(ix0, ix1):
                px = x + 0.5
                if l2 < 1e-6:
                    d = math.hypot(px - x0, py - y0)
                else:
                    t = max(0.0, min(1.0, ((px - x0) * vx + (py - y0) * vy) / l2))
                    d = math.hypot(px - (x0 + t * vx), py - (y0 + t * vy))
                cov = min(1.0, max(0.0, hr + 0.5 - d))
                if cov > 0.0:
                    self.blend_px(x, y, r, g, b, clamp(a * cov))

    def aa_poly(self, pts, color):
        r, g, b = color[0], color[1], color[2]
        a = color[3] if len(color) > 3 else 255
        xs = [p[0] for p in pts]
        ys = [p[1] for p in pts]
        ix0, iy0 = max(0, int(min(xs)) - 1), max(0, int(min(ys)) - 1)
        ix1, iy1 = min(self.w, int(max(xs)) + 2), min(self.h, int(max(ys)) + 2)
        n = len(pts)
        # 2x2 supersampling for smooth edges
        subs = ((0.25, 0.25), (0.75, 0.25), (0.25, 0.75), (0.75, 0.75))
        for y in range(iy0, iy1):
            for x in range(ix0, ix1):
                hits = 0
                for sx, sy in subs:
                    px, py = x + sx, y + sy
                    inside = False
                    j = n - 1
                    for i in range(n):
                        xi, yi = pts[i]
                        xj, yj = pts[j]
                        if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi + 1e-12) + xi):
                            inside = not inside
                        j = i
                    if inside:
                        hits += 1
                if hits:
                    self.blend_px(x, y, r, g, b, clamp(a * hits / 4.0))


def sample_stops(stops, t):
    if t <= stops[0][0]:
        return stops[0][1]
    for i in range(len(stops) - 1):
        t0, c0 = stops[i]
        t1, c1 = stops[i + 1]
        if t <= t1:
            return lerp_c(c0, c1, (t - t0) / max(1e-6, t1 - t0))
    return stops[-1][1]


# Temiz vektor yazi (34 MRT 131 ve MURAT 131 icin)
STROKES = {
    "0": [((0.15, 0.1), (0.85, 0.1)), ((0.85, 0.1), (0.85, 0.9)), ((0.85, 0.9), (0.15, 0.9)), ((0.15, 0.9), (0.15, 0.1))],
    "1": [((0.30, 0.28), (0.55, 0.1)), ((0.55, 0.1), (0.55, 0.9)), ((0.25, 0.9), (0.85, 0.9))],
    "3": [((0.15, 0.12), (0.82, 0.12)), ((0.82, 0.12), (0.82, 0.48)), ((0.28, 0.48), (0.82, 0.48)),
          ((0.82, 0.48), (0.82, 0.88)), ((0.15, 0.88), (0.82, 0.88))],
    "4": [((0.72, 0.1), (0.15, 0.62)), ((0.15, 0.62), (0.88, 0.62)), ((0.72, 0.1), (0.72, 0.9))],
    "A": [((0.12, 0.9), (0.5, 0.1)), ((0.5, 0.1), (0.88, 0.9)), ((0.26, 0.62), (0.74, 0.62))],
    "M": [((0.1, 0.9), (0.1, 0.1)), ((0.1, 0.1), (0.5, 0.56)), ((0.5, 0.56), (0.9, 0.1)), ((0.9, 0.1), (0.9, 0.9))],
    "R": [((0.15, 0.9), (0.15, 0.1)), ((0.15, 0.1), (0.78, 0.1)), ((0.78, 0.1), (0.78, 0.5)),
          ((0.78, 0.5), (0.15, 0.5)), ((0.48, 0.5), (0.85, 0.9))],
    "T": [((0.1, 0.12), (0.9, 0.12)), ((0.5, 0.12), (0.5, 0.9))],
    "U": [((0.15, 0.1), (0.15, 0.86)), ((0.15, 0.86), (0.85, 0.86)), ((0.85, 0.86), (0.85, 0.1))],
    " ": [],
}


def draw_text(cv, cx, cy, text, cw, ch, gap, thick, color):
    total_w = len(text) * cw + max(0, len(text) - 1) * gap
    x = cx - total_w * 0.5
    y = cy - ch * 0.5
    for ch_c in text:
        for (ax, ay), (bx, by) in STROKES.get(ch_c, []):
            cv.aa_line(x + ax * cw, y + ay * ch, x + bx * cw, y + by * ch, thick, color)
        x += cw + gap


# --------------------------------------------------------------- 1024x1024 Atlas
# UV bolgeleri (pixel cinsinden [u, v, uw, vh]):
# Her bolge cizilirken 2px kenar payi (bleed) icerir, boylece mipmap/filtreleme
# kenarlarda siyah cizgi yapmaz.
UV = {
    "yellow_solid":  (16, 16, 112, 112),       # parlak sari metalik boya (genel)
    "yellow_dark":   (144, 16, 112, 112),      # golgeli sari (alt/ic kenarlar)
    "black_trim":    (272, 16, 112, 112),      # mat siyah tampon / marspiyel
    "interior":      (400, 16, 112, 112),      # koyu antrasit koltuk/torpido
    "chrome":        (528, 16, 112, 112),      # parlak krom jant kapagi / detay
    "mirror_glass":  (656, 16, 96, 96),        # yan ayna yansimasi
    "tire_tread":    (768, 16, 224, 112),      # siyah lastik disi (oluklu)
    "hood_top":      (16, 152, 320, 200),      # kaput ustu (hava kanallari + parlama)
    "roof_top":      (352, 152, 300, 188),     # tavan ustu (metalik gunes parlamasi)
    "trunk_top":     (668, 152, 320, 180),     # bagaj ustu (derz + parlama)
    "side_doors":    (16, 396, 512, 180),      # yan kapilar (bel cizgisi + kapi araliklari)
    "front_grille":  (544, 356, 448, 148),     # on panjur + dikdortgen farlar
    "front_bumper":  (544, 516, 448, 64),      # on tampon + turuncu/beyaz sinyaller
    "rear_fascia":   (16, 596, 480, 180),      # arka panel + stoplar + 34 MRT 131 + MURAT 131
    "plate_front":   (512, 596, 224, 68),      # on plaka (34 MRT 131)
    "c_pillar":      (512, 680, 144, 196),     # C diregi + siyah ucgen izgarali yuvarlak amblem
    "dashboard":     (672, 680, 320, 120),     # gosterge paneli (hiz/devir saatleri)
    "wheel_face":    (16, 792, 216, 216),      # yuvarlak lastik yanagi + beyaz jant + krom kapak
    "glass_wind":    (256, 792, 240, 192),     # on/arka cam (yari saydam + diyagonal parlama)
    "glass_side":    (512, 892, 240, 116),     # yan arka cam (yari saydam)
    "fender_side":   (768, 820, 224, 180),     # camurluk yan yuzleri (parlak sari + kemer)
}

# 8 klasik Murat 131 metalik renk paleti:
# (hi, mid, warm, deep, seam, sheen) — RGBA degil RGB; alpha cizimde eklenir.
CAR_PALETTES = {
    "sari_araba":    ((255, 198, 28),  (244, 168, 8),   (224, 146, 4),   (182, 114, 4),   (118, 72, 4),   (255, 222, 108)),
    "kirmizi_araba": ((240, 62, 54),   (202, 26, 24),   (168, 18, 18),   (122, 10, 12),   (72, 6, 8),     (255, 142, 132)),
    "mavi_araba":    ((84, 168, 250),  (32, 114, 218),  (22, 88, 184),   (14, 58, 132),   (8, 34, 82),    (162, 216, 255)),
    "beyaz_araba":   ((252, 253, 255), (236, 239, 244), (214, 218, 226), (176, 182, 192), (118, 124, 136),(255, 255, 255)),
    "siyah_araba":   ((86, 92, 104),   (44, 48, 56),    (30, 33, 40),    (18, 20, 25),    (8, 9, 12),     (156, 164, 182)),
    "yesil_araba":   ((78, 208, 112),  (34, 160, 68),   (24, 130, 52),   (16, 88, 34),    (10, 52, 20),   (154, 242, 174)),
    "pembe_araba":   ((255, 142, 198), (238, 84, 156),  (206, 58, 128),  (156, 36, 92),   (96, 20, 56),   (255, 198, 228)),
    "mor_araba":     ((186, 116, 250), (136, 60, 216),  (108, 40, 182),  (74, 24, 134),   (44, 14, 82),   (224, 180, 255)),
}


def rgba(rgb, a=255):
    return (rgb[0], rgb[1], rgb[2], a)


def paint_atlas(pal=None):
    if pal is None:
        pal = CAR_PALETTES["sari_araba"]
    hi_r, mid_r, warm_r, deep_r, seam_r, sheen_r = pal
    Y_HI = rgba(hi_r)
    Y_MID = rgba(mid_r)
    Y_WARM = rgba(warm_r)
    Y_DEEP = rgba(deep_r)
    Y_SEAM = rgba(seam_r)
    Y_EDGE = rgba(lerp_c(deep_r, seam_r, 0.45))
    Y_VENT = rgba(lerp_c(seam_r, (14, 16, 20), 0.55), 220)
    Y_DOOR_GAP = rgba(lerp_c(seam_r, (16, 18, 22), 0.35), 235)

    cv = Canvas(TEX_W, TEX_H, (0, 0, 0, 0))

    # 1. Duz/gradyanli malzemeler
    u, v, w, h = UV["yellow_solid"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2, [(0.0, Y_HI), (0.35, Y_MID), (1.0, Y_WARM)])

    u, v, w, h = UV["yellow_dark"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2, [(0.0, Y_WARM), (1.0, Y_DEEP)])

    u, v, w, h = UV["black_trim"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, (56, 58, 62, 255)), (0.3, (36, 38, 42, 255)), (1.0, (22, 23, 26, 255))])

    u, v, w, h = UV["interior"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, (58, 56, 56, 255)), (0.5, (38, 37, 38, 255)), (1.0, (24, 24, 26, 255))])
    # Koltuk dikis cizgileri
    for dx in range(18, w - 12, 22):
        cv.fill_rect(u + dx, v + 8, u + dx + 3, v + h - 8, (28, 27, 29, 255))

    u, v, w, h = UV["chrome"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, (245, 248, 252, 255)), (0.35, (196, 204, 214, 255)),
              (0.65, (124, 132, 144, 255)), (1.0, (220, 226, 234, 255))])

    u, v, w, h = UV["mirror_glass"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, (195, 214, 232, 255)), (0.5, (145, 168, 188, 255)), (1.0, (92, 108, 124, 255))])
    cv.aa_line(u + 14, v + h - 14, u + w - 18, v + 14, 8, (240, 248, 255, 140))

    # 2. Lastik disi (gercekci kauçuk oluklar)
    u, v, w, h = UV["tire_tread"]
    cv.fill_rect(u - 2, v - 2, u + w + 2, v + h + 2, (26, 27, 30, 255))
    for gx in range(0, w, 16):
        cv.fill_rect(u + gx, v, u + gx + 4, v + h, (16, 17, 19, 255))
        cv.fill_rect(u + gx + 5, v + 10, u + gx + 12, v + h - 10, (36, 38, 42, 255))
    # 3 cevresel yagmur kanali
    for gy in (int(h * 0.28), int(h * 0.50), int(h * 0.72)):
        cv.fill_rect(u, v + gy - 2, u + w, v + gy + 3, (14, 15, 17, 255))

    # 3. Kaput ustu (IMG_8553, IMG_8556: metalik boya + iki yan ve orta hava izgaralari)
    u, v, w, h = UV["hood_top"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, Y_WARM), (0.35, Y_MID), (0.72, Y_HI), (1.0, Y_MID)])
    # Hafif dikey parlama seridi
    cv.fill_rect(u + int(w * 0.16), v + 18, u + int(w * 0.24), v + h - 22, rgba(sheen_r, 70))
    # Kenar kaput derzi
    cv.fill_rect(u + 14, v + 6, u + 17, v + h - 4, Y_SEAM)
    cv.fill_rect(u + w - 17, v + 6, u + w - 14, v + h - 4, Y_SEAM)
    cv.fill_rect(u + 14, v + 6, u + w - 14, v + 9, Y_SEAM)
    # Sol & sag kaput hava izgaralari (cama yakin, alt kenar = cam tarafi)
    for lx0 in (u + 26, u + w - 82):
        for sx in range(0, 56, 8):
            cv.rounded_rect(lx0 + sx, v + h - 52, lx0 + sx + 4, v + h - 16, 1.5, Y_VENT)
            cv.fill_rect(lx0 + sx + 4, v + h - 50, lx0 + sx + 5, v + h - 18, rgba(sheen_r, 145))
    # Orta on cam onundeki ince hava yariklari
    for sx in range(u + 104, u + w - 104, 8):
        cv.rounded_rect(sx, v + h - 30, sx + 4, v + h - 10, 1.5, Y_VENT)

    # 4. Tavan ustu (metalik parlak boya, kenarlara dogru hafif kavis golgesi)
    u, v, w, h = UV["roof_top"]
    cv.hgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, Y_WARM), (0.14, Y_MID), (0.45, Y_HI), (0.75, Y_MID), (1.0, Y_WARM)])
    cv.rounded_rect(u + 46, v + 24, u + 118, v + h - 24, 18, rgba(sheen_r, 72))

    # 5. Bagaj ustu (IMG_8554, IMG_8556)
    u, v, w, h = UV["trunk_top"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, Y_MID), (0.45, Y_HI), (0.85, Y_MID), (1.0, Y_WARM)])
    cv.stroke_rect(u + 16, v + 10, u + w - 16, v + h - 10, 3, Y_SEAM)
    for dy in (v + 28, v + h - 30):
        cv.fill_rect(u + 24, dy, u + w - 24, dy + 2, rgba(sheen_r, 110))

    # 6. Yan kapilar (IMG_8558, IMG_8559: metalik omuz parlamasi + bel cizgisi + kapi yariklari)
    u, v, w, h = UV["side_doors"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, Y_HI), (0.16, Y_MID), (0.28, rgba(lerp_c(hi_r, sheen_r, 0.5))),
              (0.34, Y_WARM), (0.78, Y_MID), (0.94, Y_DEEP), (1.0, Y_EDGE)])
    cv.fill_rect(u, v + int(h * 0.29), u + w, v + int(h * 0.315), rgba(sheen_r, 180))
    cv.fill_rect(u, v + int(h * 0.315), u + w, v + int(h * 0.34), rgba(deep_r, 175))
    for fx in (0.04, 0.56, 0.96):
        dx = u + int(w * fx)
        cv.fill_rect(dx - 2, v + 4, dx + 2, v + h - 4, Y_DOOR_GAP)
        cv.fill_rect(dx + 2, v + 4, dx + 4, v + h - 4, rgba(sheen_r, 130))
    cv.fill_rect(u + 18, v + h - 8, u + w - 18, v + h - 5, Y_DOOR_GAP)

    # 7. Camurluk yan yuzleri
    u, v, w, h = UV["fender_side"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, Y_HI), (0.25, Y_MID), (0.35, rgba(lerp_c(hi_r, sheen_r, 0.5))),
              (0.42, Y_WARM), (0.85, Y_MID), (1.0, Y_DEEP)])
    cv.fill_rect(u, v + int(h * 0.34), u + w, v + int(h * 0.37), rgba(sheen_r, 170))
    cv.fill_rect(u, v + int(h * 0.37), u + w, v + int(h * 0.40), rgba(deep_r, 165))

    # 8. On panjur ve dikdortgen farlar (IMG_8553, IMG_8555)
    u, v, w, h = UV["front_grille"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, (42, 44, 48, 255)), (0.5, (24, 25, 28, 255)), (1.0, (16, 17, 20, 255))])
    # Panjur ust/alt ince krom cerceve
    cv.fill_rect(u + 6, v + 6, u + w - 6, v + 11, (186, 194, 204, 255))
    cv.fill_rect(u + 6, v + h - 11, u + w - 6, v + h - 6, (148, 156, 166, 255))
    # 5 yatay krom panjur citasi (orta kisim)
    gx0, gx1 = u + 122, u + w - 122
    for i in range(5):
        gy = v + 22 + i * 24
        cv.vgrad(gx0, gy, gx1, gy + 8,
                 [(0.0, (238, 242, 248, 255)), (0.5, (172, 180, 190, 255)), (1.0, (92, 98, 108, 255))])
    # Orta kucuk Tofas/Murat armasi
    mx, my = u + w // 2, v + h // 2
    cv.rounded_rect(mx - 18, my - 18, mx + 18, my + 18, 4, (196, 204, 214, 255))
    cv.rounded_rect(mx - 13, my - 13, mx + 13, my + 13, 3, (148, 28, 28, 255))
    cv.aa_line(mx - 8, my + 6, mx + 8, my - 6, 3.2, (236, 240, 246, 255))
    # Sol ve sag dikdortgen farlar (cam mercek + ic reflektor + parlama)
    for hx0 in (u + 16, u + w - 108):
        hx1 = hx0 + 92
        hy0, hy1 = v + 20, v + h - 20
        cv.rounded_rect(hx0 - 4, hy0 - 4, hx1 + 4, hy1 + 4, 6, (160, 168, 178, 255))
        cv.rounded_rect(hx0, hy0, hx1, hy1, 5, (72, 78, 86, 255))
        # Reflektor ic cam gradyani
        cv.vgrad(hx0 + 4, hy0 + 4, hx1 - 4, hy1 - 4,
                 [(0.0, (212, 224, 236, 255)), (0.45, (162, 176, 190, 255)), (1.0, (112, 122, 134, 255))])
        # Dikey cam mercek cizgileri
        for lx in range(hx0 + 12, hx1 - 8, 9):
            cv.fill_rect(lx, hy0 + 6, lx + 2, hy1 - 6, (235, 244, 252, 95))
        # Merkez ampul parlamasi
        cv.aa_circle((hx0 + hx1) * 0.5, (hy0 + hy1) * 0.5, 22, (255, 252, 236, 185))
        cv.aa_circle((hx0 + hx1) * 0.5, (hy0 + hy1) * 0.5, 10, (255, 255, 250, 245))

    # 9. On tampon (mat siyah + iki yanda turuncu/beyaz sinyaller, IMG_8555)
    u, v, w, h = UV["front_bumper"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, (66, 68, 72, 255)), (0.28, (34, 36, 40, 255)),
              (0.75, (24, 25, 28, 255)), (1.0, (16, 17, 19, 255))])
    # Ust ince krom/parlak serit
    cv.fill_rect(u + 4, v + 8, u + w - 4, v + 12, (108, 112, 120, 170))
    # Sol & sag tampon sinyalleri (disi turuncu, ici beyaz park lambasi)
    for sx0, orange_left in ((u + 34, True), (u + w - 98, False)):
        cv.rounded_rect(sx0 - 2, v + 18, sx0 + 66, v + h - 14, 4, (14, 15, 17, 255))
        if orange_left:
            cv.rounded_rect(sx0, v + 20, sx0 + 36, v + h - 16, 3, (238, 136, 18, 255))
            cv.rounded_rect(sx0 + 38, v + 20, sx0 + 64, v + h - 16, 3, (232, 238, 244, 255))
        else:
            cv.rounded_rect(sx0, v + 20, sx0 + 26, v + h - 16, 3, (232, 238, 244, 255))
            cv.rounded_rect(sx0 + 28, v + 20, sx0 + 64, v + h - 16, 3, (238, 136, 18, 255))

    # 10. On plaka (34 MRT 131 — IMG_8555)
    u, v, w, h = UV["plate_front"]
    cv.fill_rect(u - 2, v - 2, u + w + 2, v + h + 2, (236, 238, 242, 255))
    cv.stroke_rect(u + 3, v + 3, u + w - 3, v + h - 3, 4, (28, 30, 34, 255))
    draw_text(cv, u + w * 0.5, v + h * 0.5, "34 MRT 131", 15, 34, 4, 3.2, (22, 24, 28, 255))

    # 11. Arka panel (IMG_8554: sari govde + kirmizi/turuncu stoplar + 34 MRT 131 + MURAT 131)
    u, v, w, h = UV["rear_fascia"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, Y_HI), (0.25, Y_MID), (0.82, Y_WARM), (1.0, Y_DEEP)])
    # Bagaj alt derzi + siyah anahtar deligi
    cv.fill_rect(u + 88, v + 14, u + w - 88, v + 17, Y_SEAM)
    cv.aa_circle(u + w * 0.5, v + 26, 6, (44, 46, 50, 255))
    cv.aa_circle(u + w * 0.5, v + 26, 3.2, (168, 174, 184, 255))
    # Sol & sag Murat 131 stoplari (dikdortgen, 3 bolmeli: ust kirmizi, orta kirmizi/beyaz, alt turuncu)
    for tx0 in (u + 16, u + w - 92):
        tx1 = tx0 + 76
        ty0, ty1 = v + 32, v + h - 22
        cv.rounded_rect(tx0 - 4, ty0 - 4, tx1 + 4, ty1 + 4, 5, (36, 32, 30, 255))
        # Ust kirmizi fren lambasi
        cv.vgrad(tx0, ty0, tx1, ty0 + 54, [(0.0, (214, 36, 26, 255)), (1.0, (162, 18, 14, 255))])
        # Alt solda beyaz geri vites, yanda turuncu sinyal
        cv.fill_rect(tx0, ty0 + 54, tx1, ty0 + 58, (30, 26, 26, 255))
        cv.vgrad(tx0, ty0 + 58, tx0 + 36, ty1, [(0.0, (232, 134, 18, 255)), (1.0, (186, 94, 10, 255))])
        cv.vgrad(tx0 + 38, ty0 + 58, tx1, ty1, [(0.0, (226, 232, 238, 255)), (1.0, (172, 180, 188, 255))])
        # Yatay mercek parlamasi
        cv.fill_rect(tx0 + 4, ty0 + 10, tx1 - 4, ty0 + 15, (255, 168, 148, 110))
    # Orta arka plaka yuvasi + 2 satirli "34 MRT" / "131" (IMG_8554)
    px0, py0, px1, py1 = u + 178, v + 44, u + 302, v + 148
    cv.rounded_rect(px0 - 5, py0 - 5, px1 + 5, py1 + 5, 4, Y_SEAM)
    cv.rounded_rect(px0, py0, px1, py1, 3, (238, 240, 244, 255))
    cv.stroke_rect(px0 + 3, py0 + 3, px1 - 3, py1 - 3, 3, (34, 36, 40, 255))
    draw_text(cv, (px0 + px1) * 0.5, py0 + 34, "34 MRT", 14, 32, 4, 3.0, (22, 24, 28, 255))
    draw_text(cv, (px0 + px1) * 0.5, py0 + 78, "131", 16, 34, 6, 3.2, (22, 24, 28, 255))
    # Sagda kucuk siyah "MURAT 131" yazisi (IMG_8554)
    bx0, by0, bx1, by1 = u + 312, v + 126, u + 382, v + 150
    cv.rounded_rect(bx0, by0, bx1, by1, 2, (28, 30, 34, 255))
    draw_text(cv, (bx0 + bx1) * 0.5, (by0 + by1) * 0.5, "MURAT 131", 5.8, 12, 1.4, 1.3, (222, 226, 232, 255))

    # 12. C-diregi (IMG_8558, IMG_8559: sari direk + siyah ucgen izgarali yuvarlak altin amblem)
    u, v, w, h = UV["c_pillar"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, Y_HI), (0.4, Y_MID), (1.0, Y_WARM)])
    # Siyah C-diregi havalandirma paneli (alt kismi genisleyen yamuk/ucgen)
    cv.aa_poly([
        (u + int(w * 0.52), v + 14),
        (u + int(w * 0.84), v + 14),
        (u + int(w * 0.92), v + h - 18),
        (u + int(w * 0.14), v + h - 18),
    ], (24, 26, 30, 255))
    # Altin/krom halkali yuvarlak C-diregi amblemi
    ex, ey = u + int(w * 0.56), v + int(h * 0.72)
    cv.aa_circle(ex, ey, 22, (230, 198, 112, 255))
    cv.aa_circle(ex, ey, 17, (28, 30, 34, 255))
    cv.aa_circle(ex, ey, 11, (56, 60, 66, 255))

    # 13. Torpido / gosterge paneli (hiz + devir kadranlari)
    u, v, w, h = UV["dashboard"]
    cv.vgrad(u - 2, v - 2, u + w + 2, v + h + 2,
             [(0.0, (54, 54, 58, 255)), (0.5, (32, 33, 36, 255)), (1.0, (20, 21, 24, 255))])
    # Surucu tarafi kadranlar
    for gx in (u + 68, u + 126):
        gy = v + 58
        cv.aa_circle(gx, gy, 24, (140, 146, 156, 255))
        cv.aa_circle(gx, gy, 20, (18, 20, 24, 255))
        cv.aa_line(gx, gy, gx + 12, gy - 11, 2.5, (235, 76, 48, 255))
        cv.aa_circle(gx, gy, 3.5, (220, 224, 232, 255))
    # Orta radyo / havalandirma izgarasi
    cv.rounded_rect(u + 172, v + 34, u + 242, v + 86, 4, (18, 19, 22, 255))
    for ry in range(v + 44, v + 80, 9):
        cv.fill_rect(u + 180, ry, u + 234, ry + 3, (68, 72, 78, 255))

    # 14. Yuvarlak tekerlek yuzu (IMG_8558: siyah lastik yanagi + beyaz jant + 4 bijon + parlak krom kapak)
    u, v, w, h = UV["wheel_face"]
    cx, cy = u + w * 0.5, v + h * 0.5
    rad = w * 0.49
    # Siyah lastik yanagi (koyu -> yumusak kauçuk gecis)
    cv.aa_circle(cx, cy, rad, (22, 23, 26, 255))
    cv.aa_ring(cx, cy, rad - 4, rad - 16, (38, 40, 45, 255))
    cv.aa_ring(cx, cy, rad - 22, rad - 26, (56, 58, 64, 160))
    # Beyaz celik jant (IMG_8553, IMG_8558'deki belirgin parlak beyaz jant!)
    rim_r = rad * 0.65
    cv.aa_circle(cx, cy, rim_r, (232, 238, 244, 255))
    cv.aa_ring(cx, cy, rim_r, rim_r - 5, (188, 196, 206, 255))
    cv.aa_circle(cx, cy, rim_r * 0.86, (242, 246, 250, 255))
    # Jant sogutma delikleri + 4 bijon somunu
    for k in range(8):
        ang = k * math.pi / 4.0
        hx = cx + math.cos(ang) * (rim_r * 0.72)
        hy = cy + math.sin(ang) * (rim_r * 0.72)
        cv.aa_circle(hx, hy, 4.5, (132, 140, 150, 255))
    # Parlak krom orta jant kapagi
    hub_r = rad * 0.34
    cv.aa_circle(cx, cy, hub_r + 3, (118, 126, 136, 255))
    cv.aa_circle(cx, cy, hub_r, (206, 214, 224, 255))
    cv.aa_circle(cx - 5, cy - 6, hub_r * 0.68, (244, 248, 255, 210))
    cv.aa_circle(cx + 6, cy + 7, hub_r * 0.45, (124, 134, 146, 170))
    cv.aa_circle(cx, cy, hub_r * 0.28, (234, 240, 248, 255))

    # 15. Yari saydam on/arka cam (entity_alphablend)
    u, v, w, h = UV["glass_wind"]
    cv.vgrad(u, v, u + w, v + h,
             [(0.0, (176, 208, 228, 110)), (0.45, (128, 162, 186, 76)), (1.0, (92, 120, 142, 92))])
    # Cam ustunde gercekci diyagonal yansima seritleri
    cv.aa_poly([(u + 26, v + h - 10), (u + 66, v + h - 10), (u + 132, v + 10), (u + 92, v + 10)],
               (236, 246, 255, 95))
    cv.aa_poly([(u + 138, v + h - 10), (u + 154, v + h - 10), (u + 216, v + 10), (u + 200, v + 10)],
               (236, 246, 255, 70))
    # Siyah cam fitili cercevesi
    cv.stroke_rect(u, v, u + w, v + h, 8, (22, 24, 28, 235))

    # 16. Yari saydam yan arka cam (entity_alphablend)
    u, v, w, h = UV["glass_side"]
    cv.vgrad(u, v, u + w, v + h,
             [(0.0, (172, 204, 224, 108)), (0.5, (122, 154, 178, 72)), (1.0, (86, 112, 134, 90))])
    cv.aa_poly([(u + 34, v + h - 8), (u + 68, v + h - 8), (u + 116, v + 8), (u + 82, v + 8)],
               (236, 246, 255, 90))
    cv.stroke_rect(u, v, u + w, v + h, 6, (22, 24, 28, 225))

    return cv


# --------------------------------------------------------------- 3B Geometri
def face_uv(key, flip_u=False, flip_v=False):
    u, v, w, h = UV[key]
    if flip_u:
        u, w = u + w, -w
    if flip_v:
        v, h = v + h, -h
    return {"uv": [u, v], "uv_size": [w, h]}


def box_uv(default="yellow_solid", **faces):
    """6 yuze ayri per-face UV verir (piksel degil puruzsuz yuksek cozunurluk)."""
    out = {}
    for f in ("north", "south", "east", "west", "up", "down"):
        val = faces.get(f, default)
        if isinstance(val, tuple):
            out[f] = face_uv(*val)
        else:
            out[f] = face_uv(val)
    return out


def make_cube(origin, size, uv, pivot=None, rotation=None):
    c = {"origin": [round(x, 3) for x in origin],
         "size": [round(x, 3) for x in size],
         "uv": uv}
    if pivot is not None:
        c["pivot"] = [round(x, 3) for x in pivot]
    if rotation is not None:
        c["rotation"] = [round(x, 3) for x in rotation]
    return c


def make_wheel_bone(name, cx, cy, cz, is_left):
    """12 kenarli yuvarlak lastik + beyaz jant + 3B krom orta kapak."""
    cubes = []
    width = 4.6
    x0 = cx - width * 0.5
    r = 5.5
    # 6 adet 30'ar derece donmus dilim -> puruzsuz 12 kenarli silindir
    # Her dilimin kesiti: kalinlik = 2 * r * tan(15 deg) ~= 2.95, boy = 2 * r = 11.0
    chord = 2.0 * r * math.tan(math.radians(15.0))
    for deg in (0, 30, 60, 90, 120, 150):
        cubes.append(make_cube(
            [x0, cy - r, cz - chord * 0.5],
            [width, 2.0 * r, chord],
            box_uv("tire_tread", east="black_trim", west="black_trim"),
            pivot=[cx, cy, cz],
            rotation=[deg, 0, 0],
        ))
    # Dis ve ic yuvarlak jant+lastik yanak diski (alpha_test yuvarlak maske)
    outer_x = x0 + width - 0.05 if is_left else x0 - 0.25
    inner_x = x0 - 0.25 if is_left else x0 + width - 0.05
    disc_uv = box_uv("black_trim", east="wheel_face", west="wheel_face")
    cubes.append(make_cube([outer_x, cy - r, cz - r], [0.3, 2.0 * r, 2.0 * r], disc_uv))
    cubes.append(make_cube([inner_x, cy - r, cz - r], [0.3, 2.0 * r, 2.0 * r], disc_uv))
    # Disa cikik 3B krom orta kapak (6 kenarli prizma)
    hub_r = 1.8
    hub_ch = 2.0 * hub_r * math.tan(math.radians(30.0))
    hx0 = (x0 + width + 0.05) if is_left else (x0 - 0.65)
    for deg in (0, 60, 120):
        cubes.append(make_cube(
            [hx0, cy - hub_r, cz - hub_ch * 0.5],
            [0.6, 2.0 * hub_r, hub_ch],
            box_uv("chrome"),
            pivot=[cx, cy, cz],
            rotation=[deg, 0, 0],
        ))
    return {"name": name, "parent": "root", "pivot": [cx, cy, cz], "cubes": cubes}


def build_geometry():
    body_cubes = []

    # ---- 1. Alt sasi ve marspiyeller (mat siyah, tampon altina gizli)
    body_cubes.append(make_cube([-15.8, 4.2, -35.0], [31.6, 1.5, 70.0], box_uv("black_trim")))
    # Sol & sag siyah marspiyel (tekerlekler arasi, IMG_8558)
    for sx in (16.4, -18.8):
        body_cubes.append(make_cube([sx, 3.8, -18.2], [2.4, 2.0, 34.4], box_uv("black_trim")))
    # Tekerlek yuvalari ic koyu astar (arabanin altindan obur taraf gorunmesin)
    for sx in (12.8, -16.2):
        body_cubes.append(make_cube([sx, 4.8, -33.2], [3.4, 8.2, 15.6], box_uv("black_trim")))
        body_cubes.append(make_cube([sx, 4.8, 15.6], [3.4, 8.2, 15.6], box_uv("black_trim")))

    # ---- 2. Yan govde: kapilar, camurluklar ve tekerlek kemerleri
    for side in (1, -1):  # +1 = sol (surucu), -1 = sag
        x_out = 16.0 if side == 1 else -18.8
        x_in = 15.6 if side == 1 else -18.6
        # Ana on + arka kapi paneli (z: -18 .. +16)
        side_face = "east" if side == 1 else "west"
        door_uv = box_uv("yellow_solid", **{side_face: ("side_doors", side == -1, False),
                                            "down": "yellow_dark"})
        body_cubes.append(make_cube([x_out, 5.7, -18.2], [2.8, 11.8, 34.4], door_uv))

        # On camurluk (tekerlek onu + ustu + yumusak ic kemer pahlar)
        fend_uv = box_uv("yellow_solid", **{side_face: "fender_side", "down": "yellow_dark"})
        body_cubes.append(make_cube([x_in, 5.2, -39.4], [3.0, 11.0, 7.2], fend_uv))
        body_cubes.append(make_cube([x_in, 12.1, -32.6], [3.0, 4.5, 14.6], fend_uv))
        body_cubes.append(make_cube([x_in + (0.15 if side == 1 else 0.15), 10.6, -32.2], [2.7, 2.2, 2.2],
                                    box_uv("yellow_solid"), pivot=[x_in + 1.5, 11.7, -31.1], rotation=[45, 0, 0]))
        body_cubes.append(make_cube([x_in + (0.15 if side == 1 else 0.15), 10.6, -20.8], [2.7, 2.2, 2.2],
                                    box_uv("yellow_solid"), pivot=[x_in + 1.5, 11.7, -19.7], rotation=[45, 0, 0]))

        # Arka camurluk (tekerlek ustu + arkasi + yumusak ic kemer pahlar)
        body_cubes.append(make_cube([x_in, 12.1, 16.0], [3.0, 4.9, 14.8], fend_uv))
        body_cubes.append(make_cube([x_in, 5.2, 30.4], [3.0, 11.6, 9.0], fend_uv))
        body_cubes.append(make_cube([x_in + (0.15 if side == 1 else 0.15), 10.6, 16.2], [2.7, 2.2, 2.2],
                                    box_uv("yellow_solid"), pivot=[x_in + 1.5, 11.7, 17.3], rotation=[45, 0, 0]))
        body_cubes.append(make_cube([x_in + (0.15 if side == 1 else 0.15), 10.6, 27.8], [2.7, 2.2, 2.2],
                                    box_uv("yellow_solid"), pivot=[x_in + 1.5, 11.7, 28.9], rotation=[45, 0, 0]))

        # 4 kapi kolu (govde renginde cikinti, IMG_8558)
        hx = 18.7 if side == 1 else -19.4
        body_cubes.append(make_cube([hx, 14.3, -2.5], [0.7, 1.0, 3.4], box_uv("yellow_dark")))
        body_cubes.append(make_cube([hx, 14.3, 11.2], [0.7, 1.0, 3.4], box_uv("yellow_dark")))

        # On camurluk yan sinyal (kucuk kabarik nokta)
        body_cubes.append(make_cube([hx + (0.0 if side == 1 else 0.2), 13.0, -19.8], [0.5, 0.9, 1.6],
                                    box_uv("yellow_dark")))

        # Yan aynalar (govde rengi, on kapinin onunde, IMG_8553, IMG_8555)
        mx_stalk = 18.4 if side == 1 else -19.8
        mx_head = 19.2 if side == 1 else -21.8
        body_cubes.append(make_cube([mx_stalk, 17.8, -14.0], [1.4, 1.1, 1.0], box_uv("yellow_dark")))
        body_cubes.append(make_cube([mx_head, 18.0, -14.5], [2.6, 2.3, 1.4],
                                    box_uv("yellow_solid", south="mirror_glass")))

    # ---- 3. Motor kaputu ve on govde (hafif one egimli: Bedrock +rx = +Y -> -Z)
    body_cubes.append(make_cube([-15.8, 5.4, -39.0], [31.6, 10.4, 22.0], box_uv("yellow_solid")))
    body_cubes.append(make_cube(
        [-17.4, 15.6, -39.5], [34.8, 1.9, 22.8],
        box_uv("yellow_solid", up=("hood_top", False, True)),
        pivot=[0, 17.4, -16.8], rotation=[3.2, 0, 0],
    ))
    # On kaput yan camurluk ust kenar cikintisi (keskin Murat 131 hatti)
    for sx in (16.4, -18.7):
        body_cubes.append(make_cube(
            [sx, 15.8, -39.4], [2.3, 1.7, 22.6],
            box_uv("yellow_solid"),
            pivot=[0, 17.4, -16.8], rotation=[3.2, 0, 0],
        ))

    # ---- 4. On panjur, dikdortgen farlar, siyah tampon ve on plaka (IMG_8555)
    body_cubes.append(make_cube(
        [-17.8, 8.7, -40.2], [35.6, 6.9, 1.3],
        box_uv("black_trim", north="front_grille"),
    ))
    # Tampon altindaki sari on etek
    body_cubes.append(make_cube([-16.8, 5.0, -40.0], [33.6, 2.0, 1.4], box_uv("yellow_dark")))
    # Mat siyah on tampon + sarilan yan uclar
    body_cubes.append(make_cube(
        [-19.2, 6.1, -42.4], [38.4, 2.7, 2.8],
        box_uv("black_trim", north="front_bumper"),
    ))
    for sx in (18.2, -19.5):
        body_cubes.append(make_cube([sx, 6.1, -42.1], [1.3, 2.7, 5.8], box_uv("black_trim")))
    # On plaka (34 MRT 131, tamponun alt ortasinda)
    body_cubes.append(make_cube(
        [-5.8, 4.4, -42.3], [11.6, 2.0, 0.6],
        box_uv("black_trim", north="plate_front"),
    ))

    # ---- 5. Arka bagaj, stoplar, arka tampon ve 34 MRT 131 + MURAT 131 (IMG_8554)
    body_cubes.append(make_cube([-15.8, 5.4, 25.0], [31.6, 10.6, 14.2], box_uv("yellow_solid")))
    body_cubes.append(make_cube(
        [-17.4, 15.6, 25.2], [34.8, 1.7, 14.4],
        box_uv("yellow_solid", up="trunk_top"),
        pivot=[0, 17.2, 25.4], rotation=[-2.4, 0, 0],
    ))
    # Arka yuz (stoplar + 34 MRT 131 plaka + MURAT 131 yazisi)
    body_cubes.append(make_cube(
        [-18.0, 8.6, 38.9], [36.0, 7.7, 1.2],
        box_uv("yellow_solid", south="rear_fascia"),
    ))
    # Arka tampon alti sari etek
    body_cubes.append(make_cube([-16.8, 5.0, 38.5], [33.6, 2.0, 1.4], box_uv("yellow_dark")))
    # Mat siyah arka tampon + sarilan yan uclar
    body_cubes.append(make_cube([-19.2, 6.1, 39.5], [38.4, 2.7, 2.8], box_uv("black_trim")))
    for sx in (18.2, -19.5):
        body_cubes.append(make_cube([sx, 6.1, 36.2], [1.3, 2.7, 5.8], box_uv("black_trim")))

    # ---- 6. Kabin ust yapisi: egimli A/C direkleri, B diregi, tavan, silecekler
    # On cam alt fitil citasi
    body_cubes.append(make_cube([-17.4, 17.1, -17.4], [34.8, 1.1, 1.4], box_uv("black_trim")))
    # Egimli A-direkleri (Bedrock: -rx = geriye +Z, -rz*side = ice tavana dogru)
    for side in (1, -1):
        px = 16.6 if side == 1 else -18.2
        body_cubes.append(make_cube(
            [px, 17.4, -17.3], [1.6, 14.5, 1.7],
            box_uv("yellow_solid"),
            pivot=[17.4 * side, 17.5, -16.8],
            rotation=[-33.0, 0, -7.0 * side],
        ))
    # Iki ince siyah silecek (IMG_8553, IMG_8555 — on camla ayni -33 derece egim)
    for wx in (2.5, -9.5):
        body_cubes.append(make_cube(
            [wx, 18.5, -17.6], [10.5, 0.65, 0.5],
            box_uv("black_trim"),
            pivot=[wx, 18.5, -17.3],
            rotation=[-33.0, 0, -12.0],
        ))

    # B-direkleri (on acik pencere ile arka cam arasi)
    for side in (1, -1):
        px = 16.4 if side == 1 else -18.0
        body_cubes.append(make_cube(
            [px, 17.4, 1.8], [1.6, 12.4, 1.8],
            box_uv("yellow_solid"),
            pivot=[17.2 * side, 17.5, 2.7],
            rotation=[0, 0, -7.0 * side],
        ))
        # Arka kapi cam bolme ince dikmesi (IMG_8558'deki kelebek cami bolen cubuk)
        body_cubes.append(make_cube(
            [px + (0.2 if side == 1 else 0.0), 17.5, 13.4], [1.2, 12.1, 1.1],
            box_uv("yellow_solid"),
            pivot=[17.0 * side, 17.5, 14.0],
            rotation=[0, 0, -7.0 * side],
        ))

    # Egimli C-direkleri (Bedrock: +rx = one -Z tavana dogru, -rz*side = ice dogru)
    for side in (1, -1):
        px = 16.2 if side == 1 else -18.2
        side_face = "east" if side == 1 else "west"
        cp_uv = box_uv("yellow_solid", **{side_face: ("c_pillar", side == -1, False)})
        body_cubes.append(make_cube(
            [px, 17.4, 21.4], [2.0, 14.5, 4.6],
            cp_uv,
            pivot=[17.2 * side, 17.5, 25.4],
            rotation=[33.0, 0, -7.0 * side],
        ))

    # Tavan (hafif bombeli: ana tavan y=29.2..30.9 + yan kavis raylari)
    body_cubes.append(make_cube(
        [-15.2, 29.2, -9.2], [30.4, 1.7, 26.8],
        box_uv("yellow_solid", up="roof_top", down="interior"),
    ))
    for side in (1, -1):
        rx = 14.4 if side == 1 else -16.8
        body_cubes.append(make_cube(
            [rx, 28.8, -9.5], [2.4, 1.5, 27.4],
            box_uv("yellow_solid"),
            pivot=[15.4 * side, 29.6, 4.0],
            rotation=[0, 0, 14.0 * side],
        ))
    # On ve arka cam ust header citasi
    body_cubes.append(make_cube([-16.4, 28.8, -10.1], [32.8, 1.3, 1.5], box_uv("yellow_solid")))
    body_cubes.append(make_cube([-16.4, 28.8, 17.0], [32.8, 1.3, 1.6], box_uv("yellow_solid")))
    # Ic dikiz aynasi
    body_cubes.append(make_cube([-2.2, 26.8, -10.8], [4.4, 1.2, 0.8], box_uv("black_trim")))

    # ---- 7. Kabin ici: torpido, solda direksiyon, on koltuklar, arka koltuk
    # Torpido + gosterge paneli (arka yuz = south -> surucuye bakar)
    body_cubes.append(make_cube(
        [-16.0, 12.2, -17.2], [32.0, 5.1, 4.8],
        box_uv("interior", south="dashboard"),
    ))
    # Orta vites konsolu + vites kolu
    body_cubes.append(make_cube([-2.2, 5.4, -12.6], [4.4, 3.6, 13.5], box_uv("black_trim")))
    body_cubes.append(make_cube([-0.4, 8.8, -7.8], [0.8, 4.4, 0.8], box_uv("chrome"),
                                pivot=[0, 8.8, -7.4], rotation=[-14, 0, 0]))
    body_cubes.append(make_cube([-0.9, 12.6, -8.8], [1.8, 1.6, 1.8], box_uv("black_trim")))

    # Sol tarafta (x = +7.5, surucu!) direksiyon kolonu ve 8 kenarli 3B simit
    swx, swy, swz = 7.5, 16.4, -10.4
    body_cubes.append(make_cube(
        [swx - 0.7, swy - 0.8, swz - 3.6], [1.4, 1.4, 4.0],
        box_uv("black_trim"), pivot=[swx, swy, swz], rotation=[24, 0, 0],
    ))
    # Direksiyon simidi (4 kenar + orta gobek + 2 kol)
    body_cubes.append(make_cube([swx - 1.2, swy - 1.1, swz - 0.5], [2.4, 2.2, 1.0],
                                box_uv("black_trim"), pivot=[swx, swy, swz], rotation=[24, 0, 0]))
    body_cubes.append(make_cube([swx - 3.6, swy - 0.5, swz - 0.4], [7.2, 1.0, 0.8],
                                box_uv("black_trim"), pivot=[swx, swy, swz], rotation=[24, 0, 0]))
    for deg in (0, 45, 90, 135):
        # Simit halkasi 2 karsilikli parca olarak
        for sign in (1, -1):
            body_cubes.append(make_cube(
                [swx - 1.5, swy + sign * 3.1 - 0.45, swz - 0.45], [3.0, 0.9, 0.9],
                box_uv("black_trim"), pivot=[swx, swy, swz], rotation=[24, 0, deg],
            ))

    # Iki on koltuk (surucu x=+7.5, yolcu x=-7.5)
    for sx in (7.5, -7.5):
        body_cubes.append(make_cube([sx - 5.2, 5.4, -9.2], [10.4, 3.0, 10.2], box_uv("interior")))
        body_cubes.append(make_cube(
            [sx - 5.0, 8.0, 0.2], [10.0, 10.5, 2.4],
            box_uv("interior"), pivot=[sx, 8.2, 1.2], rotation=[-12, 0, 0],
        ))
        body_cubes.append(make_cube([sx - 2.6, 18.2, 1.8], [5.2, 2.8, 1.8], box_uv("interior")))

    # Arka koltuk sirasi
    body_cubes.append(make_cube([-15.0, 5.4, 9.2], [30.0, 3.4, 9.6], box_uv("interior")))
    body_cubes.append(make_cube(
        [-15.0, 8.4, 18.4], [30.0, 11.4, 2.6],
        box_uv("interior"), pivot=[0, 8.4, 19.6], rotation=[-12, 0, 0],
    ))

    # ---- 8. Yari saydam cam kemigi (glass_cabin -> Material.glass = entity_alphablend)
    glass_cubes = [
        # Egimli on cam (Bedrock: -33 derece geriye +Z tavana yatar)
        make_cube(
            [-16.0, 17.6, -16.9], [32.0, 13.8, 0.35],
            box_uv("glass_wind"),
            pivot=[0, 17.5, -16.8], rotation=[-33.0, 0, 0],
        ),
        # Egimli arka cam (Bedrock: +33 derece one -Z tavana yatar)
        make_cube(
            [-16.0, 17.6, 25.0], [32.0, 13.8, 0.35],
            box_uv("glass_wind"),
            pivot=[0, 17.5, 25.4], rotation=[33.0, 0, 0],
        ),
    ]
    # Sol & sag arka kapi cami + kucuk kelebek cami (C-direginden hic tasmaz!)
    for side in (1, -1):
        gx = 16.8 if side == 1 else -17.2
        glass_cubes.append(make_cube(
            [gx, 17.7, 3.6], [0.35, 11.6, 10.0],
            box_uv("glass_side"),
            pivot=[17.0 * side, 17.5, 8.6], rotation=[0, 0, -7.0 * side],
        ))
        glass_cubes.append(make_cube(
            [gx, 17.7, 14.3], [0.35, 10.6, 3.4],
            box_uv("glass_side"),
            pivot=[17.0 * side, 17.5, 16.0], rotation=[0, 0, -7.0 * side],
        ))

    bones = [
        {"name": "root", "pivot": [0, 0, 0]},
        {"name": "body", "parent": "root", "pivot": [0, 0, 0], "cubes": body_cubes},
        make_wheel_bone("wheel_fl", 16.5, 5.5, -25.5, is_left=True),
        make_wheel_bone("wheel_fr", -16.5, 5.5, -25.5, is_left=False),
        make_wheel_bone("wheel_rl", 16.5, 5.5, 23.5, is_left=True),
        make_wheel_bone("wheel_rr", -16.5, 5.5, 23.5, is_left=False),
        {"name": "glass_cabin", "parent": "root", "pivot": [0, 0, 0], "cubes": glass_cubes},
    ]

    return {
        "format_version": "1.12.0",
        "minecraft:geometry": [{
            "description": {
                "identifier": "geometry.stnt_sari_araba",
                "texture_width": TEX_W,
                "texture_height": TEX_H,
                "visible_bounds_width": 6,
                "visible_bounds_height": 3,
                "visible_bounds_offset": [0, 1.2, 0],
            },
            "bones": bones,
        }],
    }


def build_animation():
    return {
        "format_version": "1.8.0",
        "animations": {
            "animation.stnt_sari_araba.drive": {
                "loop": True,
                "bones": {
                    "wheel_fl": {"rotation": ["variable.wheel_rot", 0, 0]},
                    "wheel_fr": {"rotation": ["variable.wheel_rot", 0, 0]},
                    "wheel_rl": {"rotation": ["variable.wheel_rot", 0, 0]},
                    "wheel_rr": {"rotation": ["variable.wheel_rot", 0, 0]},
                },
            }
        },
    }


# --------------------------------------------------------------- 64x64 Envanter Ikonu
def build_icon(pal=None):
    """64x64 puruzsuz yan profil Murat 131 envanter ikonu (saydam arkaplan)."""
    if pal is None:
        pal = CAR_PALETTES["sari_araba"]
    Y_HI = rgba(pal[0])
    Y_MID = rgba(pal[1])
    Y_WARM = rgba(pal[2])
    Y_DEEP = rgba(pal[3])
    Y_SEAM = rgba(pal[4])
    cv = Canvas(64, 64, (0, 0, 0, 0))
    # Hafif golge
    cv.rounded_rect(6, 46, 58, 50, 2, (16, 18, 22, 110))
    # Alt siyah marspiyel + tamponlar
    cv.rounded_rect(5, 39, 59, 44, 2, (28, 30, 34, 255))
    # Ana alt sari govde (klasik 3-kutu sedan silueti)
    cv.rounded_rect(7, 29, 57, 41, 3, Y_MID)
    cv.fill_rect(9, 29, 55, 32, Y_HI)
    cv.fill_rect(9, 34, 55, 35, Y_WARM)
    # Kabin (egimli on ve arka cam, tavan)
    cv.aa_poly([(18, 30), (24, 18), (44, 18), (50, 30)], Y_MID)
    cv.aa_poly([(24, 18), (44, 18), (43, 20), (25, 20)], Y_HI)
    # On acik pencere (koyu kabin ici + direksiyon)
    cv.aa_poly([(21, 29), (26, 20), (35, 20), (35, 29)], (34, 38, 44, 255))
    cv.aa_line(24, 28, 27, 24, 1.5, (18, 19, 22, 255))
    # Arka cam (hafif acik mavi cam + parlama)
    cv.aa_poly([(37, 29), (37, 20), (43, 20), (47, 29)], (134, 172, 196, 255))
    cv.aa_line(39, 28, 42, 21, 1.6, (224, 242, 255, 190))
    # C-diregi siyah havalandirma ucu
    cv.aa_poly([(45, 22), (47, 22), (50, 29), (47, 29)], (24, 26, 30, 255))
    # Kapi cizgisi + kapi kollari + yan ayna
    cv.fill_rect(35, 29, 36, 40, Y_SEAM)
    cv.fill_rect(22, 27, 25, 30, Y_HI)
    cv.fill_rect(31, 31, 34, 32, Y_DEEP)
    cv.fill_rect(41, 31, 44, 32, Y_DEEP)
    # On far + arka stop
    cv.rounded_rect(7, 31, 10, 36, 1, (220, 232, 242, 255))
    cv.rounded_rect(54, 31, 57, 36, 1, (206, 36, 26, 255))
    # Iki yuvarlak tekerlek (siyah lastik + beyaz jant + krom kapak)
    for wx in (17, 47):
        cv.aa_circle(wx, 42, 7.2, (24, 25, 28, 255))
        cv.aa_circle(wx, 42, 4.6, (238, 242, 248, 255))
        cv.aa_circle(wx, 42, 2.2, (168, 176, 186, 255))
        cv.aa_circle(wx - 0.6, 41.4, 1.0, (250, 252, 255, 255))
    return cv


# ------------------------------------------------------- Hizli 3B Onizleme (test icin)
def rot_pt(p, piv, rot):
    """Bedrock geo.json yerel donusleri: +rx (+Y->-Z one), +rz (+Y->+X disa)."""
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
    """4 acidan (On 3/4, Arka 3/4, Yan, Ust) gercek UV dokulu 3B onizleme cizer."""
    pw, ph = 320, 220
    full = Canvas(pw * 2, ph * 2, (34, 40, 48, 255))
    bones = geo["minecraft:geometry"][0]["bones"]

    quads = []
    for bone in bones:
        is_glass = bone["name"].startswith("glass")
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
                ("east",  (2, 6, 5, 1)),
                ("west",  (7, 3, 0, 4)),
                ("up",    (7, 6, 2, 3)),
                ("down",  (0, 1, 5, 4)),
            ]
            for fname, idxs in face_defs:
                pts = [corners[i] for i in idxs]
                ux, uy = pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]
                uz = pts[1][2] - pts[0][2]
                vx, vy, vz = pts[3][0] - pts[0][0], pts[3][1] - pts[0][1], pts[3][2] - pts[0][2]
                nx = uy * vz - uz * vy
                ny = uz * vx - ux * vz
                nz = ux * vy - uy * vx
                nl = math.hypot(nx, ny, nz) or 1.0
                quads.append((pts, uv_map[fname], is_glass, (nx / nl, ny / nl, nz / nl)))

    views = [
        (0, 0,   38,  22, 2.8),    # On-sol 3/4 ustten (IMG_8553)
        (pw, 0,  218, 22, 2.8),    # Arka-sag 3/4 ustten (IMG_8554)
        (0, ph,  90,   6, 3.0),    # Yan profil (IMG_8558)
        (pw, ph, 0,   78, 2.55),   # Ustten (IMG_8556)
    ]
    tex = atlas_cv.buf
    tw, th = atlas_cv.w, atlas_cv.h

    for ox_v, oy_v, yaw_d, pitch_d, sc in views:
        full.vgrad(ox_v, oy_v, ox_v + pw, oy_v + ph,
                   [(0.0, (54, 66, 82, 255)), (0.65, (38, 44, 54, 255)), (1.0, (28, 32, 38, 255))])
        yaw, pitch = math.radians(yaw_d), math.radians(pitch_d)
        cy, sy = math.cos(yaw), math.sin(yaw)
        cp, sp = math.cos(pitch), math.sin(pitch)
        zbuf = [-1e9] * (pw * ph)

        def proj(p):
            x, y, z = -p[0], p[1] - 13.0, p[2]
            x1 = x * cy - z * sy
            z1 = x * sy + z * cy
            y2 = y * cp - z1 * sp
            z2 = y * sp + z1 * cp
            persp = 240.0 / (240.0 - z2)
            return (ox_v + pw * 0.5 + x1 * sc * persp, oy_v + ph * 0.54 - y2 * sc * persp, z2)

        order = []
        for q in quads:
            pts, uv_r, is_g, nrm = q
            pp = [proj(p) for p in pts]
            avg_z = sum(p[2] for p in pp) * 0.25
            order.append((1 if is_g else 0, avg_z, pp, uv_r, nrm, is_g))
        order.sort(key=lambda item: (item[0], item[1]))

        lx, ly, lz = -0.35, 0.85, -0.40
        for _, _, pp, uv_r, nrm, is_g in order:
            u0, v0 = uv_r["uv"]
            uw, vh = uv_r["uv_size"]
            shade = 0.64 + 0.36 * max(0.0, abs(nrm[0] * lx + nrm[1] * ly + nrm[2] * lz) * 0.6 + max(0.0, nrm[1]) * 0.6)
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
                        if pz < zbuf[zi] - 0.15:
                            continue
                        tu = u0 + (w1 * ua[0] + w2 * ub[0] + w3 * uc[0]) * uw
                        tv = v0 + (w1 * ua[1] + w2 * ub[1] + w3 * uc[1]) * vh
                        tx = max(0, min(tw - 1, int(tu)))
                        ty = max(0, min(th - 1, int(tv)))
                        idx = (ty * tw + tx) * 4
                        ta = tex[idx + 3]
                        if ta < 8:
                            continue
                        if not is_g and ta >= 245:
                            zbuf[zi] = pz
                        full.blend_px(
                            x, y,
                            clamp(tex[idx] * shade),
                            clamp(tex[idx + 1] * shade),
                            clamp(tex[idx + 2] * shade),
                            ta,
                        )
    write_png_rgba(out_path, full.buf, full.w, full.h)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", help="4 acili 3B onizleme PNG yolu")
    args = ap.parse_args()

    os.makedirs(CUSTOM, exist_ok=True)
    # UV cakisimi kontrolu (2px bleed dahil)
    items_uv = list(UV.items())
    for i in range(len(items_uv)):
        k1, (u1, v1, w1, h1) = items_uv[i]
        assert 2 <= u1 and 2 <= v1 and u1 + w1 <= TEX_W - 2 and v1 + h1 <= TEX_H - 2, f"UV tasma: {k1}"
        for j in range(i + 1, len(items_uv)):
            k2, (u2, v2, w2, h2) = items_uv[j]
            if not (u1 + w1 + 4 <= u2 or u2 + w2 + 4 <= u1 or v1 + h1 + 4 <= v2 or v2 + h2 + 4 <= v1):
                raise AssertionError(f"UV cakisimi: {k1} <-> {k2}")
    araba_dir = os.path.join(CUSTOM, "araba")
    os.makedirs(araba_dir, exist_ok=True)
    geo = build_geometry()
    anim = build_animation()

    geo_path = os.path.join(CUSTOM, "sari_araba.geo.json")
    anim_path = os.path.join(CUSTOM, "sari_araba.animation.json")
    with open(geo_path, "w", encoding="utf-8") as f:
        json.dump(geo, f, indent=2, ensure_ascii=False)
    with open(anim_path, "w", encoding="utf-8") as f:
        json.dump(anim, f, indent=2, ensure_ascii=False)

    sari_atlas = None
    icons = []
    for cid, pal in CAR_PALETTES.items():
        atlas = paint_atlas(pal)
        if cid == "sari_araba":
            sari_atlas = atlas
        icon = build_icon(pal)
        icons.append((cid, icon))
        write_png_rgba(os.path.join(araba_dir, f"{cid}.png"), atlas.buf, TEX_W, TEX_H)
        write_png_rgba(os.path.join(araba_dir, f"{cid}_icon.png"), icon.buf, 64, 64)

    cube_count = sum(len(b.get("cubes", [])) for b in geo["minecraft:geometry"][0]["bones"])
    print(f"uretildi: {geo_path} ({cube_count} kup), {len(CAR_PALETTES)} renk -> {araba_dir}")

    if args.preview:
        render_preview(geo, sari_atlas, args.preview)
        # 8 ikonun yan yana onizleme sayfasi (4x2)
        sheet = Canvas(4 * 72 + 8, 2 * 72 + 8, (42, 48, 56, 255))
        for idx, (_cid, ic) in enumerate(icons):
            ox = 8 + (idx % 4) * 72
            oy = 8 + (idx // 4) * 72
            for y in range(64):
                for x in range(64):
                    i = (y * 64 + x) * 4
                    sheet.blend_px(ox + x, oy + y, ic.buf[i], ic.buf[i + 1], ic.buf[i + 2], ic.buf[i + 3])
        sheet_path = os.path.splitext(args.preview)[0] + "_icons.png"
        write_png_rgba(sheet_path, sheet.buf, sheet.w, sheet.h)
        print(f"onizleme: {args.preview} + {sheet_path}")


if __name__ == "__main__":
    main()
