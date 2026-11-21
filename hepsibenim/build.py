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

# 16x16 simge: cim bloklarindan bir sira, biri kirilmis (kesik cizgili bosluk),
# ustunde ele gelen yigin.  . zemin  g cim  t toprak  o bosluk cizgisi  # yigin
SIMGE = """
................
.....######.....
.....#gggg#.....
.....#tttt#.....
.....#tttt#.....
.....######.....
................
................
ggggg.o.o.oggggg
ggggg......ggggg
tttttoo...ottttt
ttttt......ttttt
ttttto....ottttt
ttttt......ttttt
ttttt.o.o.ottttt
ttttt......ttttt
""".split()
RENKLER = {".": (24, 28, 44), "g": (96, 178, 72), "t": (134, 96, 67),
           "o": (236, 200, 80), "#": (250, 240, 200)}


def png(pikseller: list[list[tuple[int, int, int]]]) -> bytes:
    """RGB satirlarindan PNG (Pillow'suz; simge icin yeter)."""
    h, w = len(pikseller), len(pikseller[0])
    ham = b"".join(b"\x00" + bytes(c for px in satir for c in px) for satir in pikseller)

    def parca(tur: bytes, veri: bytes) -> bytes:
        return (struct.pack(">I", len(veri)) + tur + veri
                + struct.pack(">I", zlib.crc32(tur + veri) & 0xFFFFFFFF))

    return (b"\x89PNG\r\n\x1a\n" + parca(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + parca(b"IDAT", zlib.compress(ham, 9)) + parca(b"IEND", b""))


def simge(olcek: int = 8) -> bytes:
    satirlar: list[list[tuple[int, int, int]]] = []
    for satir in SIMGE:
        genis = [RENKLER[c] for c in satir for _ in range(olcek)]
        satirlar.extend([genis] * olcek)
    return png(satirlar)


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
    if any(len(satir) != 16 for satir in SIMGE) or len(SIMGE) != 16:
        raise SystemExit("SIMGE 16x16 olmali")
    build()
