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
# Simge renkleri: zemin, benek, kemik, goz.
RENKLER = {
    "yesil": {
        "surum": [1, 6, 0],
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
        "simge": [(76, 153, 0), (51, 115, 0), (240, 240, 232), (20, 40, 0)],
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
        "surum": [1, 2, 0],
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
        "simge": [(128, 128, 128), (96, 96, 96), (240, 240, 232), (30, 30, 30)],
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


# 16x16 simge: renkli zemin, ortada kurukafa.  . zemin  , koyu benek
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


def simge(renkler, olcek=8):
    palet = dict(zip(".,#o", renkler))
    satirlar = []
    for satir in SIMGE:
        genis = [palet[c] for c in satir for _ in range(olcek)]
        satirlar.extend([genis] * olcek)
    return png(satirlar)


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
