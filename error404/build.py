#!/usr/bin/env python3
"""Error 404 — Minecraft Bedrock davranis paketi ureticisi.

    python3 error404/build.py            # -> error404/out/Error404.mcaddon

Korku ve "glitch" paketi: her dort kirilan blokta rastgele bir olay, derinde
derin tas ustunde oyalanana uyari ve saldiri, Ender Ejderhasi'nin yerine
GLITCH_ENTITY_404 adli bir Warden. Super TNT'den ve oteki paketlerden
bagimsizdir ve yalniz davranis paketidir: yeni blok ya da doku eklemiyor,
oyunun kendi ses, parcacik ve bloklarini kullaniyor. Kurallar src/main.js'te.

error_404_BP/ ve out/ URETILIR — onlari degil bu dosyayi ve src/main.js'i duzenle.
"""
from __future__ import annotations

import json
import shutil
import struct
import zipfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent

# Tablete giden her derlemede artir; yoksa Minecraft "zaten var" der.
VERSION = [1, 0, 0]
# Hepsi Benim ve Olumcul paketleriyle ayni surum (Minecraft 1.21.120 ister).
MIN_ENGINE = [1, 21, 120]
SERVER_API = "2.3.0"

# Paket, veri modulu, betik modulu. Baska hicbir paketle paylasilmaz.
KIMLIK = ("d8eb89e9-e44e-4992-8bd3-8f97a2320dc7",
          "2805223c-54db-4c4f-a318-cd1af72a6cf9",
          "7fb4b564-d408-4719-aa66-1a600d8362ca")

DIL = {
    "en_US": ("Error 404",
              "Every 4th block you break, something glitches. Don't linger deep underground. "
              "The Ender Dragon is gone: GLITCH_ENTITY_404 waits in the End."),
    "tr_TR": ("Error 404",
              "Kırdığın her 4 blokta bir şey bozulur. Yerin derinlerinde oyalanma. "
              "Ender Ejderhası yok: End'de GLITCH_ENTITY_404 bekliyor."),
}

# ---- simge ------------------------------------------------------------------
# 128x128, oteki paketlerin simgeleriyle ayni boyda. Kara zemin ustunde "404":
# kirmizi ve camgobegi renk kaymasiyla, birkac yatay seridi yana kaymis (bozuk
# goruntu), altinda kucuk "ERROR"; kenarlarda mor "hata bloklari". Rastgelelik
# yok: ayni kaynak ayni baytlari verir.
Renk = tuple[int, int, int]
N = 128
ZEMIN = (12, 9, 16)
BEYAZ = (238, 236, 240)
KIRMIZI = (230, 28, 40)
CAMGOBEGI = (0, 210, 240)
MORLAR = ((106, 34, 150), (84, 26, 122), (128, 50, 170))

RAKAM = {   # 5x7
    "4": ["...#.", "..##.", ".#.#.", "#..#.", "#####", "...#.", "...#."],
    "0": [".###.", "#...#", "#..##", "#.#.#", "##..#", "#...#", ".###."],
}
HARF = {    # 3x5
    "E": ["###", "#..", "##.", "#..", "###"],
    "R": ["##.", "#.#", "##.", "#.#", "#.#"],
    "O": ["###", "#.#", "#.#", "#.#", "###"],
}
# Yana kayan seritler: (ilk satir, son satir, kayma)
SERITLER = ((34, 37, 4), (55, 57, -5), (88, 89, 3))
# Mor hata bloklari: (x, y, kenar)
MOR_BLOKLAR = ((6, 8, 10), (16, 4, 6), (108, 10, 12), (100, 104, 14), (114, 92, 8),
               (8, 102, 12), (22, 114, 6))

def gurultu(x: int, y: int) -> float:
    """[0, 1) arasinda, yalniz (x, y)'ye bagli bir sayi: random yok."""
    h = (x * 374761393 + y * 668265263) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((h ^ (h >> 16)) & 0xFFFF) / 65536

def yaz(g: list[list[Renk]], metin: str, font: dict[str, list[str]], x0: int, y0: int,
        k: int, aralik: int, renk: Renk) -> None:
    """Metni piksel yazitipiyle, her hucre k x k olacak bicimde ciz."""
    x = x0
    for harf in metin:
        desen = font[harf]
        for j, satir in enumerate(desen):
            for i, c in enumerate(satir):
                if c != "#":
                    continue
                for yy in range(y0 + j * k, y0 + (j + 1) * k):
                    for xx in range(x + i * k, x + (i + 1) * k):
                        if 0 <= xx < N and 0 <= yy < N:
                            g[yy][xx] = renk
        x += len(desen[0]) * k + aralik

def genislik(metin: str, font: dict[str, list[str]], k: int, aralik: int) -> int:
    return sum(len(font[h][0]) * k for h in metin) + aralik * (len(metin) - 1)

def simge() -> bytes:
    def zemin(x: int, y: int) -> Renk:    # hafif gurultu ve tarama cizgileri
        k = (0.8 if y % 2 else 1.0) * (0.85 + 0.3 * gurultu(x // 2, y // 2))
        return (round(ZEMIN[0] * k), round(ZEMIN[1] * k), round(ZEMIN[2] * k))

    g = [[zemin(x, y) for x in range(N)] for y in range(N)]
    for bx, by, a in MOR_BLOKLAR:
        for y in range(by, by + a):
            for x in range(bx, bx + a):
                g[y][x] = MORLAR[int(gurultu(x // 2, y // 2) * 3)]
    k, ara = 6, 6
    x0 = (N - genislik("404", RAKAM, k, ara)) // 2
    y0 = 26
    yaz(g, "404", RAKAM, x0 - 3, y0, k, ara, CAMGOBEGI)   # renk kaymasi: once yanlar,
    yaz(g, "404", RAKAM, x0 + 3, y0, k, ara, KIRMIZI)     # en ustte beyaz
    yaz(g, "404", RAKAM, x0, y0, k, ara, BEYAZ)
    yaz(g, "ERROR", HARF, (N - genislik("ERROR", HARF, 3, 3)) // 2, 86, 3, 3, KIRMIZI)
    for ilk, son, kayma in SERITLER:
        for y in range(ilk, son + 1):
            g[y] = [g[y][(x - kayma) % N] for x in range(N)]
    return png(g)

def png(pikseller: list[list[Renk]]) -> bytes:
    """RGB satirlarindan PNG (Pillow'suz; simge icin yeter)."""
    h, w = len(pikseller), len(pikseller[0])
    ham = b"".join(b"\x00" + bytes(c for px in satir for c in px) for satir in pikseller)

    def parca(tur: bytes, veri: bytes) -> bytes:
        return (struct.pack(">I", len(veri)) + tur + veri
                + struct.pack(">I", zlib.crc32(tur + veri) & 0xFFFFFFFF))

    return (b"\x89PNG\r\n\x1a\n" + parca(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + parca(b"IDAT", zlib.compress(ham, 9)) + parca(b"IEND", b""))

def build() -> None:
    bp = HERE / "error_404_BP"
    out = HERE / "out" / "Error404.mcaddon"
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
            f"pack.name={baslik} v{surum}\npack.description={aciklama}\n", encoding="utf-8")
    manifest = {
        "format_version": 2,
        "header": {"name": "pack.name", "description": "pack.description",
                   "uuid": bp_uuid, "version": VERSION, "min_engine_version": MIN_ENGINE},
        "modules": [
            {"type": "data", "uuid": veri_uuid, "version": VERSION},
            {"type": "script", "language": "javascript", "uuid": betik_uuid,
             "version": VERSION, "entry": "scripts/main.js"},
        ],
        "dependencies": [{"module_name": "@minecraft/server", "version": SERVER_API}],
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
    if any(len(s) != 5 for d in RAKAM.values() for s in d) or any(len(d) != 7 for d in RAKAM.values()):
        raise SystemExit("RAKAM 5x7 olmali")
    if any(len(s) != 3 for d in HARF.values() for s in d) or any(len(d) != 5 for d in HARF.values()):
        raise SystemExit("HARF 3x5 olmali")
    build()
