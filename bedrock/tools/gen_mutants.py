#!/usr/bin/env python3
"""Dort mutant mob'un (Zombi, Creeper, Iskelet, Enderman) OZGUN 3B modeli,
yuruyus animasyonu ve dokusu.

Ciktilar bedrock/custom/ altina yazilir; bedrock/build.py bunlari MONSTERS'taki
custom_dir yoluyla pakete kopyalar (Lego Robot'un yolu):

    custom/<id>.geo.json          geometry.stnt_<id>
    custom/<id>.animation.json    animation.stnt_<id>.move
    custom/<id>/<id>.png          256x256 doku

Tekrar uretmek ve modeli gormek icin:

    python3 bedrock/tools/gen_mutants.py
    python3 bedrock/tools/gen_mutants.py --preview tmp/mutantlar.png

KAYNAK: hicbir sey baska bir paketten kopyalanmadi. Cocuklarin bildigi
ucuncu parti "Mutant Creatures" paketinin modeli, dokusu ve sesi LISANSLI ve
bu repo herkese acik; Super TNT baska bir pakete de bagli olmamali. Modeller
burada kutularla, dokular piksel piksel kodla cizilir. Tanidik gelmesi icin
tarif ettigimiz bicim:
  Mutant Zombi    — iri, kambur, yere degen uzun kollar
  Mutant Creeper  — dort bacakli, dev kafali
  Mutant Iskelet  — uzun boylu, kaburga kafesi gorunen, elinde yay
  Mutant Enderman — cok uzun, iki cift kol

YURUYUS: animasyon query.modified_distance_moved ile surulur (Lego Robot ve
vanilla Warden'in yolu). Bu sorgu hem mob'da hem donusmus OYUNCUDA vardir;
ayni animasyon iki bicimde de kol/bacak sallatir. Kemik adlari bilerek
rightArm/leftArm/rightLeg/leftLeg DEGIL: o adlari oyuncunun kendi yuruyusu da
oynatir ve donusmus oyuncuda iki salinim ust uste binerdi. Kafa kemigi "head":
oyuncunun bakis animasyonu onu cevirir (vanilla morph'lardaki gibi).

Birim piksel (16 = 1 blok). Model -z'ye bakar; x < 0 modelin SAG yani.
Yalniz stdlib.
"""
from __future__ import annotations

import argparse
import json
import math
import os
import random
import struct
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
CUSTOM = os.path.join(os.path.dirname(HERE), "custom")

TEX = 256          # doku kenari
TILE = 64          # bir malzeme karosu; yuz basina 1 teksel/birim (Minecraft yogunlugu)
FACES = ("north", "south", "east", "west", "up", "down")


# ------------------------------------------------------------------ PNG
def write_png(path: str, buf: bytearray, w: int, h: int) -> None:
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        raw.extend(buf[y * w * 4:(y + 1) * w * 4])

    def chunk(tag: bytes, data: bytes) -> bytes:
        return (struct.pack(">I", len(data)) + tag + data
                + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF))

    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(bytes(raw), 9))
           + chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(png)


class Canvas:
    def __init__(self, w: int, h: int, bg=(0, 0, 0, 0)):
        self.w, self.h = w, h
        self.buf = bytearray(bytes(bg) * (w * h))

    def px(self, x: int, y: int, c) -> None:
        if 0 <= x < self.w and 0 <= y < self.h:
            i = (y * self.w + x) * 4
            a = c[3] if len(c) > 3 else 255
            self.buf[i:i + 4] = bytes((_cl(c[0]), _cl(c[1]), _cl(c[2]), _cl(a)))

    def get(self, x: int, y: int):
        i = (y * self.w + x) * 4
        return tuple(self.buf[i:i + 4])


def _cl(v: float) -> int:
    return max(0, min(255, int(round(v))))


def mul(c, f: float):
    return (c[0] * f, c[1] * f, c[2] * f) + tuple(c[3:])


# ------------------------------------------------------------ karolar
# Her karo TILE x TILE; yuzler karonun sol ust kosesinden yuz boyu kadar
# (birim basina bir teksel) ornekler. Yuzu tarif eden karolar (zombi yuzu,
# creeper yuzu, kafatasi, enderman gozleri) o yuzun TAM boyunda cizilir:
# FACE_SIZE'daki boyu modeldeki kup yuzuyle check() esler.
def noise(cv, u, v, rnd, base, var=0.10, spots=None, w=TILE, h=TILE):
    for y in range(h):
        for x in range(w):
            c = mul(base, 1.0 + rnd.uniform(-var, var))
            if spots:
                for col, p in spots:
                    if rnd.random() < p:
                        c = mul(col, 1.0 + rnd.uniform(-var, var))
            cv.px(u + x, v + y, c)


def creeper_skin(cv, u, v, rnd, dark=1.0):
    pal = [(94, 182, 79), (77, 153, 64), (114, 204, 98), (60, 124, 50), (150, 205, 140)]
    wts = [30, 30, 18, 16, 6]
    for y in range(TILE):
        for x in range(TILE):
            cv.px(u + x, v + y, mul(rnd.choices(pal, wts)[0], dark))


def zombie_face(cv, u, v, rnd, w, h):
    noise(cv, u, v, rnd, (95, 140, 70), 0.12, [((72, 110, 54), 0.15)])
    dark, mouth = (18, 26, 18), (48, 22, 22)
    for (ex, ey) in ((2, 3), (6, 3)):
        for dy in range(2):
            for dx in range(2):
                cv.px(u + ex + dx, v + ey + dy, dark)
        cv.px(u + ex + 1, v + ey + 1, (120, 20, 20))          # kirmizi bebek
    for x in range(2, 8):
        cv.px(u + x, v + 2, (60, 90, 45))                       # kas
    for x in (4, 5):
        cv.px(u + x, v + 5, (62, 95, 48))                       # burun
    for x in range(2, 8):
        cv.px(u + x, v + 7, mouth)                              # agiz
    for x in (2, 4, 6):
        cv.px(u + x, v + 8, (210, 205, 170))                    # disler
    for x in (3, 5, 7):
        cv.px(u + x, v + 8, mouth)


CREEPER_8 = [
    "........",
    "........",
    ".XX..XX.",
    ".XX..XX.",
    "...XX...",
    "..XXXX..",
    "..XXXX..",
    "..X..X..",
]


def creeper_face(cv, u, v, rnd, w, h):
    creeper_skin(cv, u, v, rnd)
    for y in range(h):
        for x in range(w):
            if CREEPER_8[y * 8 // h][x * 8 // w] == "X":
                cv.px(u + x, v + y, (16 + rnd.randint(0, 10),) * 3)


def skull_face(cv, u, v, rnd, w, h):
    noise(cv, u, v, rnd, (214, 214, 205), 0.05, [((190, 190, 182), 0.2)])
    hole = (34, 32, 30)
    for (ex, ey) in ((1, 3), (6, 3)):
        for dy in range(3):
            for dx in range(3):
                cv.px(u + ex + dx, v + ey + dy, hole)
        # bebek hafifce PARLAR (entity_emissive_alpha: dusuk alpha = isik)
        cv.px(u + ex + 1, v + ey + 1, (230, 60, 40, 90))
    cv.px(u + 4, v + 6, hole)
    cv.px(u + 5, v + 6, hole)
    for x in range(1, 9):
        cv.px(u + x, v + 8, hole if x % 2 else (235, 232, 220))


def ender_face(cv, u, v, rnd, w, h):
    noise(cv, u, v, rnd, (22, 18, 28), 0.3)
    for (ex, ey) in ((1, 4), (6, 4)):
        for dx in range(3):
            # gozler TAM parlak (alpha 0) — karanlikta mor yanar
            cv.px(u + ex + dx, v + ey, (224, 121, 250, 0))
        cv.px(u + ex + 1, v + ey, (255, 205, 255, 0))
    for x in range(2, 8):
        cv.px(u + x, v + 7, (8, 6, 10))                          # agiz cizgisi


def bow_wood(cv, u, v, rnd):
    for y in range(TILE):
        for x in range(TILE):
            g = 0.82 if (x + (y // 7)) % 5 == 0 else 1.0
            cv.px(u + x, v + y, mul((122, 84, 46), g * (1 + rnd.uniform(-0.06, 0.06))))


TILES = {
    # Mutant Zombi
    "zskin": lambda cv, u, v, r: noise(cv, u, v, r, (95, 140, 70), 0.12,
                                       [((70, 108, 52), 0.18), ((120, 160, 90), 0.05)]),
    "zskin_dark": lambda cv, u, v, r: noise(cv, u, v, r, (68, 102, 50), 0.12, [((52, 80, 40), 0.2)]),
    "zshirt": lambda cv, u, v, r: noise(cv, u, v, r, (46, 118, 128), 0.10,
                                        [((95, 140, 70), 0.10), ((30, 84, 92), 0.10)]),
    "zpants": lambda cv, u, v, r: noise(cv, u, v, r, (64, 58, 140), 0.10, [((44, 40, 104), 0.18)]),
    "zface": lambda cv, u, v, r: zombie_face(cv, u, v, r, *FACE_SIZE["zface"]),
    # Mutant Creeper
    "cskin": lambda cv, u, v, r: creeper_skin(cv, u, v, r),
    "cdark": lambda cv, u, v, r: creeper_skin(cv, u, v, r, dark=0.62),
    "cface": lambda cv, u, v, r: creeper_face(cv, u, v, r, *FACE_SIZE["cface"]),
    # Mutant Iskelet
    "bone": lambda cv, u, v, r: noise(cv, u, v, r, (214, 214, 205), 0.05, [((190, 190, 182), 0.2)]),
    "bone_dark": lambda cv, u, v, r: noise(cv, u, v, r, (150, 150, 143), 0.07),
    "skull": lambda cv, u, v, r: skull_face(cv, u, v, r, *FACE_SIZE["skull"]),
    "wood": lambda cv, u, v, r: bow_wood(cv, u, v, r),
    "string": lambda cv, u, v, r: noise(cv, u, v, r, (236, 236, 236), 0.03),
    # Mutant Enderman
    "eskin": lambda cv, u, v, r: noise(cv, u, v, r, (22, 18, 28), 0.30, [((58, 30, 78), 0.04)]),
    "ehand": lambda cv, u, v, r: noise(cv, u, v, r, (44, 34, 54), 0.20, [((90, 50, 120), 0.06)]),
    "eface": lambda cv, u, v, r: ender_face(cv, u, v, r, *FACE_SIZE["eface"]),
}
# Yuz desenli karolarin cizildigi boy = modeldeki kup yuzunun boyu.
FACE_SIZE = {"zface": (10, 10), "cface": (20, 18), "skull": (10, 10), "eface": (10, 9)}


# --------------------------------------------------------------- model
class Model:
    """Bir mutantin kemikleri ve karolari. Kup yuzleri karonun sol ust
    kosesinden yuz boyunda ornekler (en fazla TILE)."""

    def __init__(self, mid: str, tiles: list[str]):
        self.id = mid
        self.slots = {t: ((i % (TEX // TILE)) * TILE, (i // (TEX // TILE)) * TILE)
                      for i, t in enumerate(tiles)}
        assert len(tiles) <= (TEX // TILE) ** 2, f"{mid}: karo sigmiyor"
        self.bones: list[dict] = [{"name": "root", "pivot": [0, 0, 0]}]
        self.cur: dict = self.bones[0]

    def bone(self, name, parent="root", pivot=(0, 0, 0), rotation=None):
        b = {"name": name, "parent": parent, "pivot": [round(p, 3) for p in pivot], "cubes": []}
        if rotation:
            b["rotation"] = [round(r, 3) for r in rotation]
        self.bones.append(b)
        self.cur = b
        return self

    def cube(self, origin, size, tile, faces=None, pivot=None, rotation=None):
        faces = faces or {}
        dims = {"north": (size[0], size[1]), "south": (size[0], size[1]),
                "east": (size[2], size[1]), "west": (size[2], size[1]),
                "up": (size[0], size[2]), "down": (size[0], size[2])}
        uv = {}
        for f in FACES:
            t = faces.get(f, tile)
            u, v = self.slots[t]
            fw, fh = dims[f]
            if t in FACE_SIZE:
                assert (round(fw), round(fh)) == FACE_SIZE[t], \
                    f"{self.id}: '{t}' yuzu {fw}x{fh}, karo {FACE_SIZE[t]} icin cizildi"
            uv[f] = {"uv": [u, v], "uv_size": [max(1, min(TILE, round(fw))),
                                               max(1, min(TILE, round(fh)))]}
        c = {"origin": [round(o, 3) for o in origin], "size": [round(s, 3) for s in size], "uv": uv}
        if pivot is not None:
            c["pivot"] = [round(p, 3) for p in pivot]
        if rotation is not None:
            c["rotation"] = [round(r, 3) for r in rotation]
        self.cur["cubes"].append(c)
        return self

    def mirror(self, name, src):
        """src kemiginin x'e gore aynasi (sag -> sol)."""
        s = next(b for b in self.bones if b["name"] == src)
        par = s["parent"]
        par = par.replace("_r", "_l") if par.endswith("_r") else par
        rot = s.get("rotation")
        self.bone(name, par, (-s["pivot"][0], s["pivot"][1], s["pivot"][2]),
                  (rot[0], -rot[1], -rot[2]) if rot else None)
        for c in s["cubes"]:
            o, sz = c["origin"], c["size"]
            nc = {"origin": [round(-o[0] - sz[0], 3), o[1], o[2]], "size": list(sz), "uv": c["uv"]}
            if "pivot" in c:
                nc["pivot"] = [-c["pivot"][0], c["pivot"][1], c["pivot"][2]]
            if "rotation" in c:
                r = c["rotation"]
                nc["rotation"] = [r[0], -r[1], -r[2]]
            self.cur["cubes"].append(nc)
        return self

    def geometry(self, bounds_w, bounds_h):
        bones = []
        for b in self.bones:
            b = dict(b)
            if not b.get("cubes"):
                b.pop("cubes", None)
            if b["name"] == "root":
                b.pop("parent", None)
            bones.append(b)
        return {"format_version": "1.12.0", "minecraft:geometry": [{
            "description": {"identifier": f"geometry.stnt_{self.id}",
                            "texture_width": TEX, "texture_height": TEX,
                            "visible_bounds_width": bounds_w, "visible_bounds_height": bounds_h,
                            "visible_bounds_offset": [0, bounds_h / 2 - 0.5, 0]},
            "bones": bones}]}

    def texture(self) -> Canvas:
        cv = Canvas(TEX, TEX, (0, 0, 0, 255))
        for t, (u, v) in self.slots.items():
            # karo basina sabit tohum: yeniden uretim ayni PNG'yi verir
            TILES[t](cv, u, v, random.Random(f"{self.id}:{t}"))
        return cv


def mirror_x(o, s):
    return (-o[0] - s[0], o[1], o[2])


# ------------------------------------------------------------- Zombi
def mutant_zombi() -> Model:
    m = Model("mutant_zombi", ["zskin", "zskin_dark", "zshirt", "zpants", "zface"])
    # bacaklar: kisa, kalin, yalin ayak
    m.bone("mz_leg_r", pivot=(-6, 15, 1))
    m.cube((-10, 3, -3), (8, 12, 8), "zpants")
    m.cube((-10.5, 0, -4), (9, 3, 9), "zskin_dark")
    m.mirror("mz_leg_l", "mz_leg_r")
    # govde: kalca dik, gogus one 32 derece egik (kambur)
    m.bone("mz_body", pivot=(0, 15, 1))
    m.cube((-11, 14, -4), (22, 8, 11), "zpants")
    m.bone("mz_chest", "mz_body", pivot=(0, 21, 1), rotation=(32, 0, 0))
    m.cube((-14, 21, -6), (28, 19, 14), "zshirt")
    m.cube((-10, 22, -7.5), (20, 10, 2), "zskin")                  # yirtik gomlekten gobek
    m.cube((-11, 36, -3), (22, 6, 10), "zskin")                    # sirt kamburu (kas)
    # kafa: omuzlarin arasina gomulu, one uzanmis
    m.bone("head", "mz_body", pivot=(0, 31, -14))
    m.cube((-5, 28, -25), (10, 10, 10), "zskin", {"north": "zface"})
    # kollar: omuzdan yere kadar; yumruklar yere deger (dort ayakli gibi yurur)
    m.bone("mz_arm_r", "mz_body", pivot=(-15, 35, -9), rotation=(0, 0, 6))
    m.cube((-22, 29, -14), (9, 9, 10), "zshirt")                   # omuz (kol yeni)
    m.cube((-20.5, 17, -12.5), (7, 13, 8), "zskin")                # pazu
    m.cube((-22, 6, -14), (10, 12, 11), "zskin")                   # kalin onkol
    m.cube((-22.5, 0, -14.5), (11, 6, 12), "zskin_dark")           # yumruk
    m.mirror("mz_arm_l", "mz_arm_r")
    return m


# ------------------------------------------------------------- Creeper
def mutant_creeper() -> Model:
    m = Model("mutant_creeper", ["cskin", "cdark", "cface"])
    m.bone("mc_body", pivot=(0, 14, 0))
    m.cube((-6, 13, -5), (12, 20, 10), "cskin")
    m.cube((-4, 31, -3), (8, 3, 6), "cdark")                       # boyun
    m.bone("head", "mc_body", pivot=(0, 33, 0))
    m.cube((-10, 33, -10), (20, 18, 20), "cskin", {"north": "cface"})
    # dort bacak, govdeden capraz disa acik (orumcek gibi basar)
    for name, sx, sz in (("mc_leg_fr", -1, -1), ("mc_leg_fl", 1, -1),
                         ("mc_leg_br", -1, 1), ("mc_leg_bl", 1, 1)):
        m.bone(name, "mc_body", pivot=(sx * 5, 15, sz * 4))
        hx = -10 if sx < 0 else 4
        hz = -9 if sz < 0 else 3
        m.cube((hx, 11, hz), (6, 5, 6), "cskin")                   # kalca
        fx = -12.5 if sx < 0 else 5.5
        fz = -12.5 if sz < 0 else 5.5
        m.cube((fx + 0.5, 3, fz + 0.5), (6, 10, 6), "cskin")       # bacak
        m.cube((fx, 0, fz), (7, 3, 7), "cdark")                    # ayak
    return m


# ------------------------------------------------------------- Iskelet
def mutant_iskelet() -> Model:
    m = Model("mutant_iskelet", ["bone", "bone_dark", "skull", "wood", "string"])
    m.bone("ms_leg_r", pivot=(-4, 26, 0))
    m.cube((-5.5, 15, -1.5), (3, 11, 3), "bone")                   # uyluk
    m.cube((-6, 12, -2), (4, 3, 4), "bone_dark")                   # diz
    m.cube((-5.5, 2, -1.5), (3, 10, 3), "bone")                    # incik
    m.cube((-6, 0, -3.5), (4, 2, 5.5), "bone_dark")                # ayak
    m.mirror("ms_leg_l", "ms_leg_r")
    m.bone("ms_body", pivot=(0, 26, 0))
    m.cube((-7, 25, -2.5), (14, 4, 5), "bone_dark")                # kalca kemigi
    m.cube((-1, 29, 1), (2, 16, 2), "bone_dark")                   # omurga
    m.cube((-1, 31, -5.5), (2, 11, 1.5), "bone")                   # gogus kemigi
    for i in range(5):                                             # kaburga kafesi
        y = 31.5 + i * 2.4
        m.cube((5.5, y, -5), (1.5, 1.5, 7.5), "bone")
        m.cube((-7, y, -5), (1.5, 1.5, 7.5), "bone")
        m.cube((1, y, -5), (4.5, 1.5, 1.5), "bone")
        m.cube((-5.5, y, -5), (4.5, 1.5, 1.5), "bone")
        m.cube((-7, y, 1.5), (14, 1.5, 1.5), "bone")
    m.cube((-9, 44, -2), (18, 3, 4), "bone")                       # omuzlar
    m.bone("head", "ms_body", pivot=(0, 47, 0))
    m.cube((-5, 47, -5.5), (10, 10, 10), "bone", {"north": "skull"})
    m.cube((-4, 45.5, -5), (8, 1.5, 7), "bone_dark")               # cene
    m.bone("ms_arm_r", "ms_body", pivot=(-9, 45, 0))
    m.cube((-10.5, 32, -1.5), (3, 13, 3), "bone")
    m.cube((-11, 30, -2), (4, 2.5, 4), "bone_dark")                # dirsek
    m.cube((-10.5, 18, -1.5), (3, 12, 3), "bone")
    m.cube((-11, 15, -2.5), (4, 3, 4.5), "bone_dark")              # el
    m.mirror("ms_arm_l", "ms_arm_r")
    # yay sol elde, one bakan dikey yay; kiris arkada
    m.bone("ms_bow", "ms_arm_l", pivot=(9, 16, -1))
    m.cube((8.5, 13, -4.5), (2, 6, 2), "wood")                     # kabza
    m.cube((8.75, 19, -5.5), (1.5, 9, 1.5), "wood")                # ust kol
    m.cube((8.75, 28, -4), (1.5, 5, 1.5), "wood")                  # ust uc
    m.cube((8.75, 4, -5.5), (1.5, 9, 1.5), "wood")                 # alt kol
    m.cube((8.75, 0, -4), (1.5, 4, 1.5), "wood")                   # alt uc
    m.cube((9.25, 1, -2.5), (0.5, 31, 0.5), "string")              # kiris
    return m


# ------------------------------------------------------------- Enderman
def mutant_enderman() -> Model:
    m = Model("mutant_enderman", ["eskin", "ehand", "eface"])
    m.bone("me_leg_r", pivot=(-3, 34, 0))
    m.cube((-4.5, 2, -1.5), (3, 32, 3), "eskin")
    m.cube((-5, 0, -3.5), (4, 2, 5), "ehand")                      # ayak
    m.mirror("me_leg_l", "me_leg_r")
    m.bone("me_body", pivot=(0, 34, 0))
    m.cube((-5, 34, -3), (10, 14, 6), "eskin")
    m.cube((-8.5, 46, -3), (17, 3, 6), "eskin")                    # omuzlar
    m.bone("head", "me_body", pivot=(0, 49, 0))
    m.cube((-5, 49, -5), (10, 9, 10), "eskin", {"north": "eface"})
    m.cube((-4.5, 47, -5.5), (9, 2, 9), "ehand")                   # acik cene
    # ust kol cifti: uzun, dizlerin altina sarkar
    m.bone("me_arm_r", "me_body", pivot=(-7, 47, 0))
    m.cube((-9.5, 16, -1.5), (3, 31, 3), "eskin")
    m.cube((-10.5, 11, -2.5), (5, 5, 5), "ehand")                  # pence
    m.mirror("me_arm_l", "me_arm_r")
    # alt kol cifti: govdenin ortasindan cikar, yana ve one acik
    m.bone("me_arm2_r", "me_body", pivot=(-5, 42, -1), rotation=(-18, 0, 28))
    m.cube((-6.5, 20, -2.25), (2.5, 22, 2.5), "eskin")
    m.cube((-7.25, 16, -3), (4, 4, 4), "ehand")
    m.mirror("me_arm2_l", "me_arm2_r")
    return m


# ------------------------------------------------------------ animasyon
# Hiz carpani Lego Robot'unki: dururken 0, yururken 1'e cikar.
SPD = "math.min(1.0, query.modified_move_speed * 2.6)"


def _sw(k, amp, sign=1, extra=""):
    s = "" if sign > 0 else "-"
    return f"{s}math.cos(query.modified_distance_moved * {k}) * {SPD} * {amp}{extra}"


def animation(mid: str) -> dict:
    idle = " + math.sin(query.life_time * 110) * 2.5"   # dururken de hafif salinim
    if mid == "mutant_zombi":
        k = 26
        bones = {"mz_leg_r": [_sw(k, 32), 0, 0], "mz_leg_l": [_sw(k, 32, -1), 0, 0],
                 "mz_arm_r": [_sw(k, 26, -1), 0, "math.sin(query.life_time * 110) * 2.5"],
                 "mz_arm_l": [_sw(k, 26), 0, "-math.sin(query.life_time * 110) * 2.5"],
                 "mz_chest": [f"math.sin(query.life_time * 90) * 1.5", 0, 0]}
    elif mid == "mutant_creeper":
        k = 38   # capraz yuruyus: on-sag ile arka-sol ayni fazda
        bones = {"mc_leg_fr": [_sw(k, 30), 0, 0], "mc_leg_bl": [_sw(k, 30), 0, 0],
                 "mc_leg_fl": [_sw(k, 30, -1), 0, 0], "mc_leg_br": [_sw(k, 30, -1), 0, 0],
                 "head": [f"math.sin(query.life_time * 80) * 1.5", 0, 0]}
    elif mid == "mutant_iskelet":
        k = 30
        bones = {"ms_leg_r": [_sw(k, 34), 0, 0], "ms_leg_l": [_sw(k, 34, -1), 0, 0],
                 "ms_arm_r": [_sw(k, 26, -1, idle), 0, 0],
                 "ms_arm_l": [_sw(k, 10, 1, idle), 0, 0]}
    elif mid == "mutant_enderman":
        k = 22
        bones = {"me_leg_r": [_sw(k, 28), 0, 0], "me_leg_l": [_sw(k, 28, -1), 0, 0],
                 "me_arm_r": [_sw(k, 22, -1, idle), 0, 0], "me_arm_l": [_sw(k, 22, 1, idle), 0, 0],
                 "me_arm2_r": [_sw(k, 18, 1), 0, 0], "me_arm2_l": [_sw(k, 18, -1), 0, 0]}
    else:
        raise KeyError(mid)
    return {"format_version": "1.8.0", "animations": {
        f"animation.stnt_{mid}.move": {"loop": True,
                                       "bones": {b: {"rotation": r} for b, r in bones.items()}}}}


MUTANTS = {"mutant_zombi": (mutant_zombi, 4, 4), "mutant_creeper": (mutant_creeper, 4, 4),
           "mutant_iskelet": (mutant_iskelet, 3, 5), "mutant_enderman": (mutant_enderman, 3, 5)}


# --------------------------------------------------------------- onizleme
def _rot(p, piv, rot):
    """Bedrock kemik/kup donusu (derece, once z, sonra y, sonra x)."""
    x, y, z = p[0] - piv[0], p[1] - piv[1], p[2] - piv[2]
    rx, ry, rz = (math.radians(a) for a in rot)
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


def quads(geo: dict, pose: dict | None = None):
    bones = {b["name"]: b for b in geo["minecraft:geometry"][0]["bones"]}
    pose = pose or {}
    out = []
    for b in bones.values():
        for c in b.get("cubes", []):
            (ox, oy, oz), (sx, sy, sz) = c["origin"], c["size"]
            cs = [(ox + dx, oy + dy, oz + dz) for dz in (0, sz) for dy in (0, sy) for dx in (0, sx)]
            if c.get("rotation"):
                cs = [_rot(p, c["pivot"], c["rotation"]) for p in cs]
            n = b
            while n:
                r = [a + d for a, d in zip(n.get("rotation", [0, 0, 0]), pose.get(n["name"], [0, 0, 0]))]
                if any(r):
                    cs = [_rot(p, n["pivot"], r) for p in cs]
                n = bones.get(n.get("parent"))
            # kose indisi: x + 2y + 4z. Yuz -> (sol ust, sag ust, sag alt, sol alt), disaridan bakinca
            fd = {"north": (3, 2, 0, 1), "south": (6, 7, 5, 4), "east": (7, 3, 1, 5),
                  "west": (2, 6, 4, 0), "up": (6, 7, 3, 2), "down": (0, 1, 5, 4)}
            for f, idx in fd.items():
                out.append(([cs[i] for i in idx], c["uv"][f]))
    return out


def render(geo, tex: Canvas, pose=None, views=(-30, 30, -90, 150), size=240) -> Canvas:
    qs = quads(geo, pose)
    ys = [p[1] for q, _ in qs for p in q]
    xs = [abs(c) for q, _ in qs for p in q for c in (p[0], p[2])]
    h = max(max(ys) - min(ys), 2 * max(xs))
    sc = size * 0.86 / h
    y_mid = (max(ys) + min(ys)) / 2
    out = Canvas(size * len(views), size, (52, 58, 68, 255))
    for vi, yaw_d in enumerate(views):
        yaw, pitch = math.radians(yaw_d), math.radians(12)
        zb = [-1e9] * (size * size)
        ox = vi * size

        def proj(p):
            x, y, z = p[0], p[1] - y_mid, p[2]
            x1 = x * math.cos(yaw) - z * math.sin(yaw)
            z1 = x * math.sin(yaw) + z * math.cos(yaw)
            y2 = y * math.cos(pitch) + z1 * math.sin(pitch)
            z2 = -y * math.sin(pitch) + z1 * math.cos(pitch)
            # kamera -z'de, +z'ye bakar: modelin sagi (x<0) izleyicinin solunda
            return (size / 2 - x1 * sc, size / 2 - y2 * sc, -z2)

        for pts, uv in qs:
            pp = [proj(p) for p in pts]
            ax, ay = pp[1][0] - pp[0][0], pp[1][1] - pp[0][1]
            bx, by = pp[3][0] - pp[0][0], pp[3][1] - pp[0][1]
            e1 = [pts[1][i] - pts[0][i] for i in range(3)]
            e2 = [pts[3][i] - pts[0][i] for i in range(3)]
            nrm = (e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0])
            nl = math.sqrt(sum(c * c for c in nrm)) or 1
            light = 0.55 + 0.45 * abs(nrm[1] / nl * 0.8 + nrm[0] / nl * 0.3 + nrm[2] / nl * 0.4)
            (u0, v0), (uw, vh) = uv["uv"], uv["uv_size"]
            minx = max(0, int(min(p[0] for p in pp)))
            maxx = min(size - 1, int(max(p[0] for p in pp)) + 1)
            miny = max(0, int(min(p[1] for p in pp)))
            maxy = min(size - 1, int(max(p[1] for p in pp)) + 1)
            det = ax * by - ay * bx
            if abs(det) < 1e-6:
                continue
            for y in range(miny, maxy + 1):
                for x in range(minx, maxx + 1):
                    dx, dy = x + 0.5 - pp[0][0], y + 0.5 - pp[0][1]
                    s = (dx * by - dy * bx) / det
                    t = (ax * dy - ay * dx) / det
                    if not (-0.001 <= s <= 1.001 and -0.001 <= t <= 1.001):
                        continue
                    z = pp[0][2] + s * (pp[1][2] - pp[0][2]) + t * (pp[3][2] - pp[0][2])
                    zi = y * size + x
                    if z < zb[zi]:
                        continue
                    zb[zi] = z
                    tx = min(TEX - 1, int(u0 + min(s, 0.999) * uw))
                    ty = min(TEX - 1, int(v0 + min(t, 0.999) * vh))
                    r, g, b, a = tex.get(tx, ty)
                    f = light if a == 255 else 1.25
                    out.px(ox + x, y, (r * f, g * f, b * f))
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--preview", help="dort mutantin 4 acidan dokulu onizlemesi (PNG)")
    ap.add_argument("--pose", default="", help="onizlemede adim pozu, ornek: 25 (derece)")
    args = ap.parse_args()
    rows = []
    for mid, (fn, bw, bh) in MUTANTS.items():
        m = fn()
        geo = m.geometry(bw, bh)
        tex = m.texture()
        with open(os.path.join(CUSTOM, f"{mid}.geo.json"), "w", encoding="utf-8") as f:
            json.dump(geo, f, indent=1)
            f.write("\n")
        with open(os.path.join(CUSTOM, f"{mid}.animation.json"), "w", encoding="utf-8") as f:
            json.dump(animation(mid), f, indent=1)
            f.write("\n")
        write_png(os.path.join(CUSTOM, mid, f"{mid}.png"), tex.buf, TEX, TEX)
        ys = [c["origin"][1] + c["size"][1] for b in geo["minecraft:geometry"][0]["bones"]
              for c in b.get("cubes", [])]
        n = sum(len(b.get("cubes", [])) for b in geo["minecraft:geometry"][0]["bones"])
        print(f"{mid}: {n} kup, boy {max(ys) / 16:.2f} blok")
        if args.preview:
            pose = None
            if args.pose:
                a = float(args.pose)
                pose = {b: [a if i % 2 else -a, 0, 0] for i, b in
                        enumerate(animation(mid)["animations"][f"animation.stnt_{mid}.move"]["bones"])}
            rows.append(render(geo, tex, pose))
    if rows:
        full = Canvas(rows[0].w, sum(r.h for r in rows))
        y0 = 0
        for r in rows:
            full.buf[y0 * full.w * 4:(y0 + r.h) * full.w * 4] = r.buf
            y0 += r.h
        write_png(args.preview, full.buf, full.w, full.h)
        print(f"onizleme: {args.preview}")


if __name__ == "__main__":
    main()
