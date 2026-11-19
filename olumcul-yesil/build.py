#!/usr/bin/env python3
"""Olumcul Yesil — Minecraft Bedrock davranis paketi ureticisi.

    python3 olumcul-yesil/build.py      # -> olumcul-yesil/out/OlumculYesil.mcaddon

Super TNT'den BAGIMSIZ bir paket: kendi kimlikleri, kendi surumu. Ikisi ayni
dunyada birlikte de, ayri ayri da acilabilir. Yalniz davranis paketi vardir
(kaynak paketi yok): yeni blok ya da doku eklemiyor, yalniz bir kural koyuyor.

Kural src/main.js'te; HANGI bloklarin yesil sayildigi burada, YESIL tablosunda.
olumcul_yesil_BP/ ve out/ URETILIR — onlari degil bu dosyayi duzenle.
"""
import json
import shutil
import struct
import zipfile
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
BP = HERE / "olumcul_yesil_BP"
OUT = HERE / "out" / "OlumculYesil.mcaddon"
VANILLA = HERE.parent / "bedrock" / "tools" / "vanilla_ids.json"

# Minecraft ice aktarmayi kimlik + surume gore tekiller: tablete giden HER
# derlemede artir, yoksa "zaten var" der ve eskisi calismaya devam eder.
VERSION = [1, 3, 1]
# getBiome @minecraft/server 2.3.0 ile geldi; o da Minecraft 1.21.120 ister.
MIN_ENGINE = [1, 21, 120]
SERVER_API = "2.3.0"

# Sabit kalmali: degisirse Minecraft bunu baska bir paket sanar.
BP_UUID = "6579b3f7-0535-4862-a56f-de79bc311cb1"
BP_DATA_UUID = "8a4cee86-8ceb-4b42-893f-bf744db082b2"
BP_SCRIPT_UUID = "1980d638-0519-4e5d-a964-886bc6925df6"

AGAC = ["oak", "spruce", "birch", "jungle", "acacia", "dark_oak"]
BOYALI = ["wool", "concrete", "concrete_powder", "terracotta", "glazed_terracotta",
          "stained_glass", "stained_glass_pane", "shulker_box"]

# Sekil -> bloklar. Sekillerin anlami src/main.js'teki SEKIL tablosunda:
#   dolu  — kati blok; ustunde durmak, yanina yaslanmak, basini carpmak degmektir
#   yassi — yerde ince bir tabaka (nilufer, hali)
#   bitki — icinden yurunen; hucresine girmek degmektir
# Bataklik suyu listede yok: blok degil, biyom meselesi (main.js'te ele alinir).
#
# Bilerek DISARIDA: cicekler (govdesi yesil ama cicek yesil degil), yosunlu
# taslar (cogu gri), kiraz ve soluk mese yapraklari (pembe, gri), carpik
# (warped) bloklar (turkuaz), oksitlenmis bakir (turkuaz).
YESIL = {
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


def yesil_tablosu():
    """{'minecraft:grass_block': 'dolu', ...}; her kimlik gercek bir Bedrock
    blogu olmali. Yanlis yazilmis bir kimlik hata vermez, yalnizca o blok
    oldurmez — bu yuzden burada durduruyoruz."""
    bilinen = set(json.loads(VANILLA.read_text())["blocks"])
    tablo, hatali = {}, []
    for sekil, adlar in YESIL.items():
        for ad in adlar:
            kimlik = f"minecraft:{ad}"
            if kimlik not in bilinen:
                hatali.append(kimlik)
            if kimlik in tablo:
                raise SystemExit(f"YESIL: {kimlik} iki kez yazilmis")
            tablo[kimlik] = sekil
    if hatali:
        raise SystemExit("YESIL: Bedrock'ta boyle blok yok: " + ", ".join(hatali))
    return tablo


def png(pikseller):
    """RGB satirlarindan PNG (Pillow'suz; simge icin yeter)."""
    h, w = len(pikseller), len(pikseller[0])
    ham = b"".join(b"\x00" + bytes(c for px in satir for c in px) for satir in pikseller)

    def parca(tur, veri):
        return (struct.pack(">I", len(veri)) + tur + veri
                + struct.pack(">I", zlib.crc32(tur + veri) & 0xFFFFFFFF))

    return (b"\x89PNG\r\n\x1a\n" + parca(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0))
            + parca(b"IDAT", zlib.compress(ham, 9)) + parca(b"IEND", b""))


# 16x16 simge: cim yesili zemin, ortada kurukafa.  . zemin  , koyu benek
# # kemik  o goz/burun
SIMGE = """
.,....,.....,...
....,......,...,
..,..######..,..
,...########....
...##########.,.
.,.##oo##oo##...
...##oo##oo##..,
...####oo####...
,...########..,.
..,.#.#..#.#....
....########.,..
.,...######....,
...,........,...
......,..,......
,..,.........,..
....,...,..,....
""".split()
RENK = {".": (76, 153, 0), ",": (51, 115, 0), "#": (240, 240, 232), "o": (20, 40, 0)}


def simge(olcek=8):
    satirlar = []
    for satir in SIMGE:
        genis = [RENK[c] for c in satir for _ in range(olcek)]
        satirlar.extend([genis] * olcek)
    return png(satirlar)


DIL = {
    "en_US": ("Deadly Green",
              "Touch anything green and you die; your items drop where you died. "
              "Digging it from a distance is safe."),
    "tr_TR": ("Ölümcül Yeşil",
              "Yeşil bir şeye dokunursan ölürsün, eşyaların öldüğün yere düşer. "
              "Değmeden uzaktan kazmak serbest."),
}


def build():
    tablo = yesil_tablosu()
    kaynak = (HERE / "src" / "main.js").read_text()
    if kaynak.count("__YESIL__") != 1:
        raise SystemExit("src/main.js icinde tam bir tane __YESIL__ olmali")
    betik = kaynak.replace("__YESIL__", json.dumps(tablo, indent=2))

    surum = ".".join(map(str, VERSION))
    shutil.rmtree(BP, ignore_errors=True)
    (BP / "scripts").mkdir(parents=True)
    (BP / "texts").mkdir()
    (BP / "scripts" / "main.js").write_text(betik)
    (BP / "pack_icon.png").write_bytes(simge())
    (BP / "texts" / "languages.json").write_text(json.dumps(list(DIL)))
    for dil, (ad, aciklama) in DIL.items():
        # Surum adin icinde: Minecraft ayni paketin iki surumunu listede yan yana
        # gosterir ve baska hicbir yerde hangisinin hangisi oldugunu soylemez.
        (BP / "texts" / f"{dil}.lang").write_text(
            f"pack.name={ad} v{surum}\npack.description={aciklama}\n")
    manifest = {
        "format_version": 2,
        "header": {"name": "pack.name", "description": "pack.description",
                   "uuid": BP_UUID, "version": VERSION, "min_engine_version": MIN_ENGINE},
        "modules": [
            {"type": "data", "uuid": BP_DATA_UUID, "version": VERSION},
            {"type": "script", "language": "javascript", "uuid": BP_SCRIPT_UUID,
             "version": VERSION, "entry": "scripts/main.js"},
        ],
        "dependencies": [{"module_name": "@minecraft/server", "version": SERVER_API}],
    }
    (BP / "manifest.json").write_text(json.dumps(manifest, indent=2))

    OUT.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED) as z:
        for dosya in sorted(BP.rglob("*")):
            if dosya.is_file():
                z.write(dosya, f"{BP.name}/{dosya.relative_to(BP)}")
    print(f"Olumcul Yesil {surum}: {len(tablo)} yesil blok + bataklik suyu")
    print(f"paket: {OUT}")


if __name__ == "__main__":
    build()
