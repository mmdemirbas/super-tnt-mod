#!/usr/bin/env python3
"""Hepsi Benim — Minecraft Bedrock davranis paketi ureticisi.

    python3 hepsibenim/build.py            # -> hepsibenim/out/HepsiBenim.mcaddon

Kural: bir blogu kiran oyuncu, o turun dunyadaki butun bloklarini alir.
Paket Super TNT'den ve Olumcul paketlerinden bagimsizdir ve yalniz davranis
paketidir (kaynak paketi yok): yeni blok ya da doku eklemiyor, yalniz bir kural
koyuyor. Kuralin kendisi src/main.js'te.

hepsi_benim_BP/ ve out/ URETILIR — onlari degil bu dosyayi ve src/main.js'i duzenle.
"""
import json
import shutil
import struct
import zipfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Tablete giden her derlemede artir; yoksa Minecraft "zaten var" der.
VERSION = [1, 0, 1]
# fillBlocks'un blockFilter'li bicimi, isChunkLoaded ve worldLoad 2.x hattinda;
# Olumcul paketleriyle ayni surum (Minecraft 1.21.120 ister).
MIN_ENGINE = [1, 21, 120]
SERVER_API = "2.3.0"
SERVER_UI_API = "2.0.0"          # @minecraft/server ^2.0.0'in es surumu (depo formu)

# Paket, veri modulu, betik modulu. Baska hicbir paketle paylasilmaz.
KIMLIK = ("33705d22-e0a3-421b-985b-1827e7d32996",
          "c41ba0a7-3431-4a4d-8207-1897b66ee20b",
          "ebcc937f-3a35-4f4b-955d-01a49302637c")

DIL = {
    "en_US": ("All Mine",
              "Break a block and every block of that kind in the world vanishes and becomes yours. "
              "One stack lands in your hand, the rest waits in the depot (use the book)."),
    "tr_TR": ("Hepsi Benim",
              "Bir bloğu kır: o türün dünyadaki bütün blokları yok olur ve senin olur. "
              "Bir yığını eline gelir, gerisi depoda bekler (kitabı kullan)."),
}

# ---- simge ------------------------------------------------------------------
# 128x128, Super TNT'nin simgesiyle ayni boyda ve ayni yaklasimla: buyutulmus
# bir izgara degil, tam cozunurlukte cizilmis bir resim. Ortada kazmanin
# vurdugu, catlamis bir elmas cevheri; dunyanin oteki ucundaki kopyalari
# yerlerinde kesik cizgili bir hayalet birakip altin bir izle oyuncunun eline
# (sag alt kose, birinci sahis gorunumunde elin durdugu yer) ucuyor.
# Rastgelelik yok: doku gurultusu konumdan hesaplanir, ayni kaynak ayni
# baytlari verir.
Renk = tuple[int, int, int]
Tuval = list[list["Renk | None"]]       # None: henuz bos (zemin en son boyanir)
N = 128
ZEMIN = (18, 20, 34)
ALTIN = (255, 210, 80)
CIZGI = (16, 14, 20)

# Elmas cevheri: tasin icinde elmas kumeleri.  D parlak  d elmas  k koyu  . tas
ELMAS_CEVHERI = """
................
.DDd............
.Dddk.......Dd..
..dk.......Dddk.
...........ddk..
.....Dd.....k...
....Dddk........
....ddkk........
.....k......Dd..
...........Dddk.
.Dd.........dk..
Dddk............
.dk.....Ddd.....
........ddk.....
.........k......
................
""".split()
# Kirilma catlaklari (Minecraft'in kazma asamalarindaki gibi), doku uzerine.
CATLAK = """
................
.......#........
.......#....#...
......#....#....
..##..#...#.....
....###..#......
.......##.......
......#..##.....
.....#.....##...
...##.......#...
..#..........#..
.............#..
................
................
................
................
""".split()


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


def doku(tohum: int, catlak: bool) -> list[list[Renk]]:
    """16x16 elmas cevheri dokusu; catlak=True ise kirilma catlaklari ustunde."""
    elmas = {"D": (200, 255, 250), "d": (90, 222, 214), "k": (28, 140, 140)}
    tonlar = (0.74, 0.86, 0.97, 1.08)
    d = []
    for y in range(16):
        satir = []
        for x in range(16):
            n = 0.5 * gurultu(x, y, tohum) + 0.5 * gurultu(x // 3, y // 2, tohum + 1)
            c = elmas.get(ELMAS_CEVHERI[y][x]) or carp((128, 128, 128), tonlar[min(3, int(n * 4))])
            if catlak and CATLAK[y][x] == "#":
                c = carp(c, 0.25)
            satir.append(c)
        d.append(satir)
    return d


def cizgi(g: Tuval, x0: float, y0: float, x1: float, y1: float, c: Renk,
          kesik: tuple[int, int] = (1, 0)) -> None:
    """Duz cizgi; kesik=(dolu, bos) piksel sayisi verilirse kesik cizgi."""
    adim = int(max(abs(x1 - x0), abs(y1 - y0))) + 1
    for i in range(adim + 1):
        if i % sum(kesik) >= kesik[0]:
            continue
        x, y = int(x0 + (x1 - x0) * i / adim), int(y0 + (y1 - y0) * i / adim)
        if 0 <= x < N and 0 <= y < N:
            g[y][x] = c


def kose(cx: float, y0: float, a: float, h: float) -> dict[str, tuple[float, float]]:
    """Izometrik blogun gorunen koseleri: ust (T, R, F, L) ve alt (R2, F2, L2)."""
    return {"T": (cx, y0), "R": (cx + a, y0 + a / 2), "F": (cx, y0 + a), "L": (cx - a, y0 + a / 2),
            "R2": (cx + a, y0 + a / 2 + h), "F2": (cx, y0 + a + h), "L2": (cx - a, y0 + a / 2 + h)}


def kup(g: Tuval, cx: int, y0: int, a: int, h: int, catlak: bool = False) -> None:
    """Izometrik blok: ust yuz 2a genisliginde, a yuksekliginde bir eskenar
    dortgen, yan yuzler h boyunda. Isik soldan ve ustten: ust yuz tam, sol yuz
    biraz, sag yuz daha cok kararir; on kenarlar acik bir cizgiyle keskinlesir."""
    k = kose(cx, y0, a, h)
    T, R, F, L = k["T"], k["R"], k["F"], k["L"]
    yuzler = [(7, T, (R[0] - T[0], R[1] - T[1]), (L[0] - T[0], L[1] - T[1]), 1.0),
              (11, L, (F[0] - L[0], F[1] - L[1]), (0, h), 0.8),
              (17, F, (R[0] - F[0], R[1] - F[1]), (0, h), 0.6)]
    for tohum, o, e1, e2, isik in yuzler:
        tex = doku(tohum, catlak)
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
    kenar = (190, 190, 190)
    cizgi(g, L[0], L[1], F[0], F[1] - 1, kenar)
    cizgi(g, F[0], F[1] - 1, R[0] - 1, R[1], kenar)
    cizgi(g, F[0], F[1], F[0], F[1] + h - 1, carp(kenar, 0.75))


def hayalet(g: Tuval, cx: int, y0: int, a: int, h: int) -> None:
    """Yok olan blogun yerinde kalan kesik cizgili tel kafes; ici soluk elmas rengi."""
    k = kose(cx, y0, a, h)
    for y in range(int(y0), int(y0 + a + h)):
        for x in range(int(cx - a), int(cx + a)):
            dy = y + 0.5 - y0                  # blogun alti kenari icinde mi, ust kosesinin altinda mi
            yan = abs(x + 0.5 - cx) / 2
            if yan <= dy <= a + h - yan and 0 <= x < N and 0 <= y < N:
                g[y][x] = (34, 52, 66)
    for p, q in (("T", "R"), ("R", "F"), ("F", "L"), ("L", "T"), ("L", "L2"), ("F", "F2"),
                 ("R", "R2"), ("L2", "F2"), ("F2", "R2")):
        cizgi(g, *k[p], *k[q], (250, 236, 190), kesik=(3, 2))


Nokta = tuple[float, float]


def egri(p0: Nokta, p1: Nokta, p2: Nokta, t: float) -> Nokta:
    """p0'dan p2'ye p1'e dogru kivrilan egrinin t'deki noktasi (ikinci derece Bezier)."""
    return ((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0],
            (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])


def iz(g: Tuval, p0: Nokta, p1: Nokta, p2: Nokta) -> None:
    """Egri boyunca noktali altin iz; ele yaklastikca parlar ve kalinlasir."""
    for i in range(1, 16):
        t = i / 16
        x, y = egri(p0, p1, p2, t)
        r = 1 if t < 0.4 else 2
        c = karistir((120, 96, 40), ALTIN, t)
        for yy in range(int(y), int(y) + r):
            for xx in range(int(x), int(x) + r):
                if 0 <= xx < N and 0 <= yy < N:
                    g[yy][xx] = c


def parilti(g: Tuval, x: int, y: int, r: int) -> None:
    """Dort kollu parilti: beyaz merkez, altin kollar."""
    for i in range(-r, r + 1):
        c = (255, 255, 255) if abs(i) <= r // 3 else ALTIN
        g[y][x + i] = c
        g[y + i][x] = c


def kazma(g: Tuval, x0: int, y0: int, k: int) -> None:
    """16x16 hucrelik elmas kazma, k kat buyuk; basi sol ustte, sapi sag alta
    iner (birinci sahis gorunumunde eldeki kazma). Hucreler hesapla cikar:
    bas, merkezi sap ucunda olan bir ceyrek halka, sap kosegen bir serit."""
    hucre: dict[tuple[int, int], Renk] = {}
    for y in range(16):
        for x in range(16):
            dx, dy = 14.5 - (x + 0.5), 14.5 - (y + 0.5)
            r = (dx * dx + dy * dy) ** 0.5
            uc = abs(dx - dy) / max(1.0, dx + dy)          # 0 ortada, 1 uclarda
            if dx > 0 and dy > 0 and 12.6 - 2.6 * (1 - uc) <= r <= 12.6:
                hucre[(x, y)] = (200, 255, 250) if r > 11.6 else (60, 200, 196) if uc < 0.55 else (30, 140, 140)
            elif abs(x - y) <= 0.5 and 6 <= x <= 14:
                hucre[(x, y)] = (150, 110, 60) if x % 2 else (100, 70, 36)
            elif x - y == 1 and 6 <= x <= 15:
                hucre[(x, y)] = (80, 54, 28)
    cizili = {(x + i, y + j) for (x, y) in hucre for i in (-1, 0, 1) for j in (-1, 0, 1)}
    for (x, y) in cizili - hucre.keys():
        hucre[(x, y)] = CIZGI
    for (x, y), c in hucre.items():
        for j in range(k):
            for i in range(k):
                px, py = x0 + x * k + i, y0 + y * k + j
                if 0 <= px < N and 0 <= py < N:
                    g[py][px] = c


def simge() -> bytes:
    """Paket simgesi: hayaletler ve izler, kirilan blok, ucan kopyalar, kazma."""
    g: Tuval = [[None] * N for _ in range(N)]
    el: Nokta = (118, 116)
    # hayaletin ust kosesi, izin kivrildigi nokta, kopyanin izdeki yeri ve boyu
    ucanlar = [((13, 4), (92, 0), 0.4, 8), ((39, 2), (116, 12), 0.48, 11),
               ((65, 4), (120, 34), 0.56, 14)]
    for (hx, hy), bukum, _, _ in ucanlar:
        hayalet(g, hx, hy, 10, 11)
        iz(g, (hx + 6, hy + 18), bukum, el)
    kup(g, 40, 50, 32, 36, catlak=True)
    for (hx, hy), bukum, t, a in ucanlar:     # ele yaklastikca buyur: oyuncuya geliyor
        ux, uy = egri((hx + 6, hy + 18), bukum, el, t)
        kup(g, int(ux), int(uy - a), a, a + 1)
        parilti(g, int(ux - a - 3), int(uy - a), 2 + a // 4)
    kazma(g, 64, 64, 3)
    for y in range(N):                         # zemin: elin oldugu koseye dogru altin isik
        for x in range(N):
            if g[y][x] is None:
                d = ((x - el[0]) ** 2 + (y - el[1]) ** 2) ** 0.5 / 128
                g[y][x] = karistir(ZEMIN, ALTIN, (0.0, 0.05, 0.1, 0.16)[max(0, 3 - int(d * 4))])
    return png(g)


def png(pikseller: list[list[tuple[int, int, int]]]) -> bytes:
    """RGB satirlarindan PNG (Pillow'suz; simge icin yeter)."""
    h, w = len(pikseller), len(pikseller[0])
    ham = b"".join(b"\x00" + bytes(c for px in satir for c in px) for satir in pikseller)

    def parca(tur: bytes, veri: bytes) -> bytes:
        return (struct.pack(">I", len(veri)) + tur + veri
                + struct.pack(">I", zlib.crc32(tur + veri) & 0xFFFFFFFF))

    return (b"\x89PNG\r\n\x1a\n" + parca(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + parca(b"IDAT", zlib.compress(ham, 9)) + parca(b"IEND", b""))


def build() -> None:
    bp = HERE / "hepsi_benim_BP"
    out = HERE / "out" / "HepsiBenim.mcaddon"
    surum = ".".join(map(str, VERSION))
    bp_uuid, veri_uuid, betik_uuid = KIMLIK
    shutil.rmtree(bp, ignore_errors=True)
    (bp / "scripts").mkdir(parents=True)
    (bp / "texts").mkdir()
    shutil.copyfile(HERE / "src" / "main.js", bp / "scripts" / "main.js")
    (bp / "pack_icon.png").write_bytes(simge())
    (bp / "texts" / "languages.json").write_text(json.dumps(list(DIL)))
    for dil, (baslik, aciklama) in DIL.items():
        # Surum adin icinde: Minecraft ayni paketin iki surumunu listede yan yana
        # gosterir ve baska hicbir yerde hangisinin hangisi oldugunu soylemez.
        (bp / "texts" / f"{dil}.lang").write_text(
            f"pack.name={baslik} v{surum}\npack.description={aciklama}\n")
    manifest = {
        "format_version": 2,
        "header": {"name": "pack.name", "description": "pack.description",
                   "uuid": bp_uuid, "version": VERSION, "min_engine_version": MIN_ENGINE},
        "modules": [
            {"type": "data", "uuid": veri_uuid, "version": VERSION},
            {"type": "script", "language": "javascript", "uuid": betik_uuid,
             "version": VERSION, "entry": "scripts/main.js"},
        ],
        "dependencies": [{"module_name": "@minecraft/server", "version": SERVER_API},
                         {"module_name": "@minecraft/server-ui", "version": SERVER_UI_API}],
    }
    (bp / "manifest.json").write_text(json.dumps(manifest, indent=2))

    out.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
        for dosya in sorted(bp.rglob("*")):
            if dosya.is_file():
                z.write(dosya, f"{bp.name}/{dosya.relative_to(bp)}")
    print(f"{DIL['tr_TR'][0]} {surum}")
    print(f"paket: {out}")


if __name__ == "__main__":
    if any(len(s) != 16 for s in ELMAS_CEVHERI + CATLAK) or len(ELMAS_CEVHERI) != 16 or len(CATLAK) != 16:
        raise SystemExit("ELMAS_CEVHERI ve CATLAK 16x16 olmali")
    build()
