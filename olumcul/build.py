#!/usr/bin/env python3
"""Olumcul <Renk> — Minecraft Bedrock davranis paketleri ureticisi.

    python3 olumcul/build.py            # butun renkler
    python3 olumcul/build.py gri        # yalniz biri -> olumcul/out/OlumculGri.mcaddon

Her renk AYRI bir paket: kendi kimlikleri, kendi surumu, kendi .mcaddon'u.
Hepsi ayni betikten (src/main.js) uretilir; aralarindaki tek fark RENKLER
tablosundaki satirdir: hangi bloklar ve moblar o renkten sayiliyor.
Paketler Super TNT'den bagimsizdir ve yalniz davranis paketidir (kaynak
paketi yok): yeni blok ya da doku eklemiyorlar, yalniz bir kural koyuyorlar.

olumcul_*_BP/ ve out/ URETILIR — onlari degil bu dosyayi duzenle.
"""
import json
import re
import shutil
import struct
import sys
import zipfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
VANILLA = HERE.parent / "bedrock" / "tools" / "vanilla_ids.json"

# getBiome @minecraft/server 2.3.0 ile geldi; o da Minecraft 1.21.120 ister.
MIN_ENGINE = [1, 21, 120]
SERVER_API = "2.3.0"

AGAC = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak"]
BOYALI = ["wool", "concrete", "concrete_powder", "terracotta", "glazed_terracotta",
          "stained_glass", "stained_glass_pane", "shulker_box"]

# ---- yesil -----------------------------------------------------------------
# Sekil -> bloklar. Sekillerin anlami src/main.js'teki SEKIL tablosunda:
#   dolu  — kati blok; ustunde durmak, yanina yaslanmak, basini carpmak degmektir
#   yassi — yerde ince bir tabaka (nilufer, hali)
#   bitki — icinden yurunen; hucresine girmek degmektir
# Bataklik suyu listede yok: blok degil, biyom meselesi (main.js'te ele alinir).
#
# Bilerek DISARIDA: cicekler (govdesi yesil ama cicek yesil degil), yosunlu
# taslar (cogu gri), kiraz ve soluk mese yapraklari (pembe, gri), carpik
# (warped) bloklar (turkuaz), oksitlenmis bakir (turkuaz).
YESIL_BLOKLAR = {
    "dolu": [
        "grass_block", "moss_block",
        *[f"{a}_leaves" for a in AGAC],
        "mangrove_leaves", "azalea_leaves", "azalea_leaves_flowered",
        "azalea", "flowering_azalea",
        "cactus", "bamboo", "melon_block", "slime", "emerald_block",
        "dried_kelp_block", "verdant_froglight",
        *[f"{renk}_{b}" for renk in ("green", "lime") for b in BOYALI],
    ],
    "yassi": ["waterlily", "moss_carpet", "green_carpet", "lime_carpet"],
    "bitki": [
        "short_grass", "tall_grass", "fern", "large_fern", "bush", "firefly_bush",
        "vine", "cave_vines", "cave_vines_body_with_berries", "cave_vines_head_with_berries",
        *[f"{a}_sapling" for a in AGAC],
        "mangrove_propagule", "bamboo_sapling",
        "wheat", "carrots", "potatoes", "beetroot", "melon_stem", "pumpkin_stem",
        "pitcher_crop", "sweet_berry_bush", "reeds",
        "kelp", "seagrass", "sea_pickle",
        "big_dripleaf", "small_dripleaf_block",
    ],
}
# Mob -> [en, boy] (yetiskin govde kutusu). Bilerek DISARIDA: bogulmus (drowned,
# turkuaz), zombilesmis piglin (yarisi pembe), papagan ve kurbaga (yalniz bir
# turleri yesil). Koyun ayri: rengi yunundedir, RENKLER'deki "yun" ile secilir.
YESIL_MOBLAR = {
    "zombie": [0.6, 1.9], "zombie_villager_v2": [0.6, 1.9], "creeper": [0.6, 1.8],
    "slime": [1.04, 1.04], "turtle": [1.2, 0.4],
    "zombie_horse": [1.4, 1.6], "bogged": [0.6, 1.9],
}

# ---- gri -------------------------------------------------------------------
# Gri bloklar aile aile gelir (tas, tugla, basamak, yarim blok, duvar...); tek
# tek yazmak yerine Bedrock'un blok listesinden desenle secilir. Yeni bir
# Minecraft surumu aileye blok eklerse liste kendiliginden buyur.
GRI_DESEN = re.compile(
    r"^(stone|cobblestone|gravel|bedrock|clay|furnace|lit_furnace|dispenser|dropper"
    r"|observer|stonecutter_block|anvil|chipped_anvil|damaged_anvil|cauldron|hopper"
    r"|grindstone|lodestone|iron_block|iron_bars|iron_door|iron_trapdoor"
    r"|heavy_weighted_pressure_plate|piston|sticky_piston|silver_glazed_terracotta"
    r"|.*_ore|lit_redstone_ore|lit_deepslate_redstone_ore)$"
    r"|andesite|deepslate|tuff|cobblestone|stone_brick|^stone_|smooth_stone"
    r"|normal_stone|^(hard_)?(light_)?gray_|basalt")
# Gri DEGIL: kumtasi (sari), karatas (siyah), yosunlu taslar (yesilimsi), nether
# ve altin cevherleri (kirmizi, sari zemin), mumlar ve dugme (cok kucuk).
GRI_DEGIL = re.compile(r"sandstone|blackstone|mossy|nether|quartz_ore|ancient|candle"
                       r"|end_stone|^gold_ore$|button")
GRI_YASSI = re.compile(r"carpet$|pressure_plate$")
# Bilerek DISARIDA: solmus iskelet (siyah), yarasa (kahverengi), esek (kahverengi).
GRI_MOBLAR = {
    "skeleton": [0.6, 1.9], "stray": [0.6, 1.9], "silverfish": [0.4, 0.3],
    "wolf": [0.6, 0.8], "iron_golem": [1.4, 2.9], "ravager": [1.95, 2.2],
    "vex": [0.4, 0.8], "phantom": [0.9, 0.5], "dolphin": [0.9, 0.6],
    "elder_guardian": [1.99, 1.99], "pillager": [0.6, 1.9], "vindicator": [0.6, 1.9],
    "evocation_illager": [0.6, 1.9],
}


def gri_bloklar(bilinen):
    adlar = sorted(k.split(":")[1] for k in bilinen)
    secilen = [a for a in adlar if GRI_DESEN.search(a) and not GRI_DEGIL.search(a)]
    return {"dolu": [a for a in secilen if not GRI_YASSI.search(a)],
            "yassi": [a for a in secilen if GRI_YASSI.search(a)]}


# ---- paketler --------------------------------------------------------------
# Kimlikler sabit kalmali: degisirse Minecraft bunu baska bir paket sanar.
# Surum: Minecraft ice aktarmayi kimlik + surume gore tekiller; tablete giden
# HER derlemede o paketin surumunu artir, yoksa "zaten var" der ve eskisi
# calismaya devam eder. Betik (src/main.js) degistiyse IKISINI de artir.
#
# Simge: blogun dokusu (cimen | tas), gozlerin isigi, kemigin golge tonu.
RENKLER = {
    "yesil": {
        "surum": [1, 6, 1],
        "kimlik": ("6579b3f7-0535-4862-a56f-de79bc311cb1",
                   "8a4cee86-8ceb-4b42-893f-bf744db082b2",
                   "1980d638-0519-4e5d-a964-886bc6925df6"),
        "dosya": "OlumculYesil",
        "bloklar": lambda bilinen: YESIL_BLOKLAR,
        "moblar": YESIL_MOBLAR,
        "yun": [5, 13],                # koyun yunu: acik yesil, yesil
        "su": True,
        "dokundu": "yeşile dokundu",
        "vurgu": "§a",
        "simge": {"malzeme": "cimen", "isik": (150, 255, 60), "golge": (40, 110, 20)},
        "dil": {
            "en_US": ("Deadly Green",
                      "Touch anything green, block or mob, and you die. "
                      "Digging it from a distance is safe."),
            "tr_TR": ("Ölümcül Yeşil",
                      "Yeşil bir şeye, bloğa ya da moba dokunursan ölürsün. "
                      "Değmeden uzaktan kazmak serbest."),
        },
    },
    "gri": {
        "surum": [1, 2, 1],
        "kimlik": ("fa20fd3e-1233-4147-b9ed-9db3df80f679",
                   "9358fff9-68a5-4eb1-bbf9-ae4de98bd498",
                   "3ac0a3dc-e3be-4ff3-8ef7-058f7df4e912"),
        "dosya": "OlumculGri",
        "bloklar": gri_bloklar,
        "moblar": GRI_MOBLAR,
        "yun": [7, 8],                 # koyun yunu: gri, acik gri (dogada da cikar)
        "su": False,
        "dokundu": "griye dokundu",
        "vurgu": "§7",
        "simge": {"malzeme": "tas", "isik": (225, 230, 245), "golge": (70, 70, 80)},
        "dil": {
            "en_US": ("Deadly Gray",
                      "Touch anything gray, block or mob, and you die. "
                      "Digging it from a distance is safe."),
            "tr_TR": ("Ölümcül Gri",
                      "Gri bir şeye, bloğa ya da moba dokunursan ölürsün. "
                      "Değmeden uzaktan kazmak serbest."),
        },
    },
}


def tablolar(ad, renk, vanilla):
    """({'minecraft:stone': 'dolu', ...}, {'minecraft:zombie': [en, boy], ...});
    her kimlik gercek bir Bedrock blogu ya da varligi olmali. Yanlis yazilmis
    bir kimlik hata vermez, yalnizca oldurmez — bu yuzden burada durduruyoruz."""
    bloklar_bilinen, moblar_bilinen = set(vanilla["blocks"]), set(vanilla["entities"])
    bloklar, hatali = {}, []
    for sekil, adlar in renk["bloklar"](bloklar_bilinen).items():
        for blok in adlar:
            kimlik = f"minecraft:{blok}"
            if kimlik not in bloklar_bilinen:
                hatali.append(kimlik)
            if kimlik in bloklar:
                raise SystemExit(f"{ad}: {kimlik} iki kez yazilmis")
            bloklar[kimlik] = sekil
    moblar = {}
    for mob, olcu in renk["moblar"].items():
        kimlik = f"minecraft:{mob}"
        if kimlik not in moblar_bilinen:
            hatali.append(kimlik)
        moblar[kimlik] = olcu
    if hatali:
        raise SystemExit(f"{ad}: Bedrock'ta boyle blok ya da mob yok: " + ", ".join(hatali))
    return bloklar, moblar


def png(pikseller):
    """RGB satirlarindan PNG (Pillow'suz; simge icin yeter)."""
    h, w = len(pikseller), len(pikseller[0])
    ham = b"".join(b"\x00" + bytes(c for px in satir for c in px) for satir in pikseller)

    def parca(tur, veri):
        return (struct.pack(">I", len(veri)) + tur + veri
                + struct.pack(">I", zlib.crc32(tur + veri) & 0xFFFFFFFF))

    return (b"\x89PNG\r\n\x1a\n" + parca(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + parca(b"IDAT", zlib.compress(ham, 9)) + parca(b"IEND", b""))


# ---- simge ------------------------------------------------------------------
# 128x128, Super TNT'nin simgesiyle ayni boyda ve ayni yaklasimla: buyutulmus
# bir izgara degil, tam cozunurlukte cizilmis bir resim. Izometrik bir blok
# (yesilde cimen, gride tas), ustune oturmus golgeli bir kurukafa, gozlerinde
# o rengin isigi. Iki paketi ayiran yalniz RENKLER[...]["simge"] satiri.
# Rastgelelik yok: doku gurultusu konumdan hesaplanir, ayni kaynak ayni
# baytlari verir.
Renk = tuple[int, int, int]
Tuval = list[list["Renk | None"]]       # None: henuz bos (zemin en son boyanir)
N = 128
ZEMIN = (16, 18, 28)
CIZGI = (14, 10, 16)
KEMIK = (236, 230, 208)

# Kurukafanin sol yarisi; sag yarisi aynasi.  # kemik  o goz cukuru
# n burun  m dis arasi / agiz
KURUKAFA_YARIM = """
.....########
...##########
..###########
.############
.############
#############
#############
#############
##oooooo#####
#oooooooo####
#oooooooo####
#oooooooo####
##oooooo####n
###oooo####nn
.##########nn
..###########
...##########
....#########
....#m##m##m#
....mmmmmmmmm
....#m##m##m#
.....########
""".split()
KURUKAFA = [s + s[::-1] for s in KURUKAFA_YARIM]


def carp(c: Renk, k: float) -> Renk:
    return (min(255, max(0, round(c[0] * k))), min(255, max(0, round(c[1] * k))),
            min(255, max(0, round(c[2] * k))))


def karistir(a: Renk, b: Renk, t: float) -> Renk:
    return (round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t),
            round(a[2] + (b[2] - a[2]) * t))


def gurultu(x: int, y: int, tohum: int) -> float:
    """[0, 1) arasinda, yalniz (x, y, tohum)'a bagli bir sayi: random yok."""
    h = (x * 374761393 + y * 668265263 + tohum * 2246822519) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65536


def tonla(c: Renk, deger: float) -> Renk:
    """Minecraft dokulari gibi birkac sabit ton: yumusak gecis degil, benekli."""
    tonlar = (0.74, 0.86, 0.97, 1.08)
    return carp(c, tonlar[min(3, int(deger * 4))])


def doku(malzeme: str, yuz: str) -> list[list[Renk]]:
    """16x16 blok dokusu. 'cimen': ustte cim, yanda cim sarkan toprak; 'tas': gri tas."""
    cim, toprak, tas = (92, 168, 50), (128, 90, 60), (128, 128, 128)
    sarkma = [4, 5, 3, 6, 4, 3, 5, 7, 4, 3, 5, 4, 6, 3, 4, 5]   # cimin yanda sarktigi derinlik
    tohum = {"ust": 7, "sol": 11, "sag": 17}[yuz]
    d = []
    for y in range(16):
        satir = []
        for x in range(16):
            n = gurultu(x, y, tohum)
            if malzeme == "tas":       # tasin yatay damarlari: kaba gurultu ince olanla karisir
                satir.append(tonla(tas, 0.5 * n + 0.5 * gurultu(x // 3, y // 2, tohum + 1)))
            elif yuz == "ust" or y < sarkma[x]:
                satir.append(tonla(cim, n))
            else:
                satir.append(tonla(toprak, n))
        d.append(satir)
    return d


def cizgi(g: Tuval, x0: float, y0: float, x1: float, y1: float, c: Renk) -> None:
    adim = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
    for i in range(adim + 1):
        x, y = int(x0 + (x1 - x0) * i / adim), int(y0 + (y1 - y0) * i / adim)
        if 0 <= x < N and 0 <= y < N:
            g[y][x] = c


def kup(g: Tuval, cx: int, y0: int, a: int, h: int, malzeme: str) -> None:
    """Izometrik blok: ust yuz 2a genisliginde, a yuksekliginde bir eskenar
    dortgen, yan yuzler h boyunda. Isik soldan ve ustten: ust yuz tam, sol yuz
    biraz, sag yuz daha cok kararir; on kenarlar acik bir cizgiyle keskinlesir."""
    T, R, F, L = (cx, y0), (cx + a, y0 + a / 2), (cx, y0 + a), (cx - a, y0 + a / 2)
    yuzler = [("ust", T, (R[0] - T[0], R[1] - T[1]), (L[0] - T[0], L[1] - T[1]), 1.0),
              ("sol", L, (F[0] - L[0], F[1] - L[1]), (0, h), 0.8),
              ("sag", F, (R[0] - F[0], R[1] - F[1]), (0, h), 0.6)]
    for yuz, o, e1, e2, isik in yuzler:
        tex = doku(malzeme, yuz)
        det = e1[0] * e2[1] - e1[1] * e2[0]
        xs = (o[0], o[0] + e1[0], o[0] + e2[0], o[0] + e1[0] + e2[0])
        ys = (o[1], o[1] + e1[1], o[1] + e2[1], o[1] + e1[1] + e2[1])
        for y in range(max(0, int(min(ys))), min(N, int(max(ys)) + 1)):
            for x in range(max(0, int(min(xs))), min(N, int(max(xs)) + 1)):
                px, py = x + 0.5 - o[0], y + 0.5 - o[1]
                u = (px * e2[1] - py * e2[0]) / det
                v = (e1[0] * py - e1[1] * px) / det
                if 0 <= u < 1 and 0 <= v < 1:
                    g[y][x] = carp(tex[int(v * 16)][int(u * 16)], isik)
    kenar = carp(doku(malzeme, "ust")[0][0], 1.5)
    cizgi(g, L[0], L[1], F[0], F[1] - 1, kenar)
    cizgi(g, F[0], F[1] - 1, R[0] - 1, R[1], kenar)
    cizgi(g, F[0], F[1], F[0], F[1] + h - 1, carp(kenar, 0.8))


def kurukafa(g: Tuval, x0: int, y0: int, k: int, p: dict) -> None:
    """KURUKAFA'yi k kat buyuterek (x0, y0)'a cizer, ama izgara gibi degil:
    golge ve parlaklik tam cozunurlukte, sol-ustten gelen isiga gore."""
    gen, boy = len(KURUKAFA[0]) * k, len(KURUKAFA) * k

    def hucre(x: int, y: int) -> str:
        if 0 <= x < gen and 0 <= y < boy:
            return KURUKAFA[y // k][x // k]
        return "."

    def kemik(x: int, y: int) -> bool:
        return hucre(x, y) == "#"

    for y in range(-3, boy + 3):               # dis cizgi: kemigin 2 piksel cevresi
        for x in range(-3, gen + 3):
            if hucre(x, y) == "." and any(kemik(x + i, y + j)
                                          for i in (-2, -1, 0, 1, 2) for j in (-2, -1, 0, 1, 2)):
                g[y0 + y][x0 + x] = CIZGI
    golge = karistir(carp(KEMIK, 0.55), p["golge"], 0.45)
    for y in range(boy):
        for x in range(gen):
            c = hucre(x, y)
            if c == ".":
                continue
            if c == "#":
                if any(not kemik(x + i, y + i) for i in (1, 2, 3)):
                    renk = golge                       # isiktan uzak kenar
                elif not kemik(x - 1, y - 1) or not kemik(x - 2, y - 2):
                    renk = (255, 253, 244)             # isiga bakan kenar
                else:                                  # yuvarlak kafatasi: isiktan uzaklastikca koyulasir
                    d = ((x / gen - 0.36) ** 2 + (y / boy - 0.28) ** 2) ** 0.5
                    renk = carp(KEMIK, (1.04, 0.95, 0.86, 0.77)[min(3, int(d * 5))])
            elif c == "o":                             # goz cukuru: ust kas golgede
                renk = karistir((40, 30, 36), (8, 6, 10), 1 - (y % (6 * k)) / (6 * k))
            else:
                renk = (34, 24, 30)
            g[y0 + y][x0 + x] = renk
    for gx in (4.6, len(KURUKAFA[0]) - 4.6):      # gozlerde rengin isigi
        cx, cy = x0 + gx * k, y0 + 10.9 * k
        for y in range(int(cy - 2 * k), int(cy + 2 * k) + 1):
            for x in range(int(cx - 2 * k), int(cx + 2 * k) + 1):
                d = ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2) ** 0.5 / k
                if d < 0.75:
                    g[y][x] = (255, 255, 255) if d < 0.3 else p["isik"]
                elif d < 1.5 and hucre(x - x0, y - y0) == "o":
                    g[y][x] = karistir(g[y][x], p["isik"], 0.45)


def simge(p: dict) -> bytes:
    """Paket simgesi: zemin, blok, blogun ustunde kurukafanin golgesi, kurukafa."""
    g: Tuval = [[None] * N for _ in range(N)]
    kup(g, 64, 42, 52, 56, p["malzeme"])
    for y in range(52, 78):                    # kurukafanin blok ustune dusen golgesi
        for x in range(30, 104):
            if g[y][x] is not None and ((x - 66) / 36) ** 2 + ((y - 66) / 11) ** 2 < 1:
                g[y][x] = carp(g[y][x], 0.55)
    kurukafa(g, 25, 4, 3, p)
    for y in range(N):                         # zemin: kurukafanin arkasinda rengin soluk isigi
        for x in range(N):
            if g[y][x] is None:
                d = ((x - 64) ** 2 + (y - 40) ** 2) ** 0.5 / 64
                g[y][x] = karistir(ZEMIN, p["isik"], (0.0, 0.06, 0.12, 0.2)[max(0, 3 - int(d * 4))])
    return png(g)


def build(ad):
    renk = RENKLER[ad]
    bloklar, moblar = tablolar(ad, renk, json.loads(VANILLA.read_text()))
    kaynak = (HERE / "src" / "main.js").read_text()
    if kaynak.count("__RENK__") != 2:      # biri aciklamada, biri atamada
        raise SystemExit("src/main.js icinde __RENK__ beklenen sayida degil")
    tablo = {"ad": ad, "dokundu": renk["dokundu"], "vurgu": renk["vurgu"],
             "yun": renk["yun"], "su": renk["su"], "bloklar": bloklar, "moblar": moblar}
    betik = kaynak.replace("const RENK = __RENK__;",
                           "const RENK = " + json.dumps(tablo, indent=2, ensure_ascii=False) + ";")

    bp = HERE / f"olumcul_{ad}_BP"
    out = HERE / "out" / f"{renk['dosya']}.mcaddon"
    surum = ".".join(map(str, renk["surum"]))
    bp_uuid, veri_uuid, betik_uuid = renk["kimlik"]
    shutil.rmtree(bp, ignore_errors=True)
    (bp / "scripts").mkdir(parents=True)
    (bp / "texts").mkdir()
    (bp / "scripts" / "main.js").write_text(betik)
    (bp / "pack_icon.png").write_bytes(simge(renk["simge"]))
    (bp / "texts" / "languages.json").write_text(json.dumps(list(renk["dil"])))
    for dil, (baslik, aciklama) in renk["dil"].items():
        # Surum adin icinde: Minecraft ayni paketin iki surumunu listede yan yana
        # gosterir ve baska hicbir yerde hangisinin hangisi oldugunu soylemez.
        (bp / "texts" / f"{dil}.lang").write_text(
            f"pack.name={baslik} v{surum}\npack.description={aciklama}\n")
    manifest = {
        "format_version": 2,
        "header": {"name": "pack.name", "description": "pack.description",
                   "uuid": bp_uuid, "version": renk["surum"], "min_engine_version": MIN_ENGINE},
        "modules": [
            {"type": "data", "uuid": veri_uuid, "version": renk["surum"]},
            {"type": "script", "language": "javascript", "uuid": betik_uuid,
             "version": renk["surum"], "entry": "scripts/main.js"},
        ],
        "dependencies": [{"module_name": "@minecraft/server", "version": SERVER_API}],
    }
    (bp / "manifest.json").write_text(json.dumps(manifest, indent=2))

    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for dosya in sorted(bp.rglob("*")):
            if dosya.is_file():
                z.write(dosya, f"{bp.name}/{dosya.relative_to(bp)}")
    baslik = renk["dil"]["tr_TR"][0]
    ek = " + bataklik suyu" if renk["su"] else ""
    print(f"{baslik} {surum}: {len(bloklar)} blok{ek}, {len(moblar)} mob")
    print(f"paket: {out}")


def kimlik_denetimi():
    """Iki paket ayni kimligi tasirsa Minecraft birini digerinin surumu sanar."""
    hepsi = [k for r in RENKLER.values() for k in r["kimlik"]]
    if len(set(hepsi)) != len(hepsi):
        raise SystemExit("RENKLER: ayni kimlik iki pakette kullanilmis")


if __name__ == "__main__":
    istenen = sys.argv[1:] or list(RENKLER)
    bilinmeyen = [a for a in istenen if a not in RENKLER]
    if bilinmeyen:
        raise SystemExit(f"bilinmeyen renk: {', '.join(bilinmeyen)}  (olanlar: {', '.join(RENKLER)})")
    kimlik_denetimi()
    for ad in istenen:
        build(ad)
